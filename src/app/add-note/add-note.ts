import { Component, inject, OnInit } from '@angular/core'; 
import { FormBuilder, FormGroup, FormArray, FormControl, Validators, AbstractControl } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { KeycloakService } from 'keycloak-angular';
import { App } from '../app';
import { AuthService } from '../../services/auth.service';
import { UiStateService } from '../../services/ui-state.service';

interface ExpenseLineForm {
  categoryId: FormControl<number | null>;
  amount: FormControl<number | null>;
  expenseDate: FormControl<string | null>;
  description: FormControl<string | null>;
  justificatifFile?: File;
}

interface Project {
  id: number;
  name: string;
  code: string;
}

interface ExpenseCategory {
  id: number;
  name: string;
  description: string;
}

@Component({
  selector: 'app-add-note',
  templateUrl: './add-note.html',
  styleUrls: ['./add-note.scss'],
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink]
})
export class AddNote implements OnInit {
  private authService = inject(AuthService); // Inject auth service
  expenseNoteForm: FormGroup;
  isSubmitting = false;
  currentDate = new Date();
  maxDate: string;
  isDragOverArray: boolean[] = [];
  lineFiles: Map<number, File> = new Map();

  // Données simulées
  projects: Project[] = [
    { id: 1, name: 'Projet Alpha', code: 'PRJ-001' },
    { id: 2, name: 'Projet Beta', code: 'PRJ-002' },
    { id: 3, name: 'Projet Gamma', code: 'PRJ-003' },
    { id: 4, name: 'Projet Delta', code: 'PRJ-004' }
  ];

  expenseCategories: ExpenseCategory[] = [
    { id: 1, name: 'Transport', description: 'Frais de transport' },
    { id: 2, name: 'Repas', description: 'Frais de restaurant' },
    { id: 3, name: 'Hébergement', description: 'Frais d\'hôtel' },
    { id: 4, name: 'Fournitures', description: 'Achat de fournitures' },
    { id: 5, name: 'Formation', description: 'Frais de formation' },
    { id: 6, name: 'Autre', description: 'Autres dépenses' }
  ];

  constructor(private fb: FormBuilder, private keycloak: KeycloakService,private app: App,public ui: UiStateService) {
    const today = new Date();
    this.maxDate = today.toISOString().split('T')[0];

    this.expenseNoteForm = this.fb.group({
      projectId: ['', Validators.required],
      noteDescription: [''],
      expenseLines: this.fb.array([this.createExpenseLine()])
    });

    this.isDragOverArray = [false];
  }

  ngOnInit(): void {
    // Initialisation si nécessaire
  }

  // Getters pour accéder facilement au FormArray
  get expenseLines(): FormArray {
    return this.expenseNoteForm.get('expenseLines') as FormArray;
  }

  private markAllAsTouched(): void {
    Object.keys(this.expenseNoteForm.controls).forEach(key => {
      const control = this.expenseNoteForm.get(key);
      if (control) control.markAsTouched();
    });

    this.expenseLines.controls.forEach((line: AbstractControl) => {
      if (line instanceof FormGroup) {
        Object.keys(line.controls).forEach(key => {
          const control = line.get(key);
          if (control) control.markAsTouched();
        });
      }
    });
  }

  private markAllFormGroupsTouched(formGroup: FormGroup): void {
    Object.values(formGroup.controls).forEach(control => {
      if (control instanceof FormGroup) {
        this.markAllFormGroupsTouched(control);
      } else if (control instanceof FormArray) {
        control.controls.forEach((arrayControl: AbstractControl) => {
          if (arrayControl instanceof FormGroup) {
            this.markAllFormGroupsTouched(arrayControl);
          } else {
            arrayControl.markAsTouched();
          }
        });
      } else {
        control.markAsTouched();
      }
    });
  }

  createExpenseLine(): FormGroup {
    return this.fb.group({
      categoryId: ['', Validators.required],
      amount: ['', [Validators.required, Validators.min(0.01)]],
      expenseDate: ['', Validators.required],
      description: ['', [Validators.required, Validators.minLength(5)]]
    });
  }

  addExpenseLine(): void {
    this.expenseLines.push(this.createExpenseLine());
    this.isDragOverArray.push(false);
  }

  removeExpenseLine(index: number): void {
    if (this.expenseLines.length > 1) {
      this.expenseLines.removeAt(index);
      this.isDragOverArray.splice(index, 1);
      this.lineFiles.delete(index);
    }
  }

  onFileSelected(event: Event, lineIndex: number): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      this.validateAndAddFile(file, lineIndex);
    }
  }

  onDragOver(event: DragEvent, lineIndex: number): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOverArray[lineIndex] = true;
  }

  onDragLeave(event: DragEvent, lineIndex: number): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOverArray[lineIndex] = false;
  }

  onDrop(event: DragEvent, lineIndex: number): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOverArray[lineIndex] = false;

    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      const file = event.dataTransfer.files[0];
      this.validateAndAddFile(file, lineIndex);
    }
  }

  private validateAndAddFile(file: File, lineIndex: number): void {
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      alert(`Le fichier "${file.name}" dépasse la taille maximale de 5MB`);
      return;
    }

    const validTypes = [
      'application/pdf',
      'image/jpeg',
      'image/jpg',
      'image/png'
    ];
    
    if (!validTypes.includes(file.type)) {
      alert(`Le format "${file.type}" n'est pas supporté`);
      return;
    }

    this.lineFiles.set(lineIndex, file);
  }

  getLineFile(lineIndex: number): File | undefined {
    return this.lineFiles.get(lineIndex);
  }

  removeLineFile(lineIndex: number): void {
    this.lineFiles.delete(lineIndex);
    const input = document.getElementById(`justificatif_${lineIndex}`) as HTMLInputElement;
    if (input) input.value = '';
  }

  calculateTotalAmount(): number {
    return this.expenseLines.controls.reduce((total: number, line: AbstractControl) => {
      if (line instanceof FormGroup) {
        const amount = line.get('amount')?.value;
        return total + (amount ? parseFloat(amount) : 0);
      }
      return total;
    }, 0);
  }

  onSubmit(): void {
    if (this.expenseNoteForm.valid) {
      this.isSubmitting = true;
      this.markAllFormGroupsTouched(this.expenseNoteForm);

      const formData = this.prepareFormData();
      console.log('Données à envoyer:', formData);

      setTimeout(() => {
        this.isSubmitting = false;
        alert('Note de frais soumise avec succès!');
        this.resetForm();
      }, 2000);
    } else {
      this.markAllAsTouched();
    }
  }

  private prepareFormData(): FormData {
    const formData = new FormData();
    
    const noteData = {
      projectId: this.expenseNoteForm.get('projectId')?.value,
      noteDescription: this.expenseNoteForm.get('noteDescription')?.value,
      totalAmount: this.calculateTotalAmount()
    };
    
    formData.append('note', JSON.stringify(noteData));
    
    const lines = this.expenseLines.controls.map((line: AbstractControl, index: number) => {
      if (line instanceof FormGroup) {
        return {
          categoryId: line.get('categoryId')?.value,
          amount: line.get('amount')?.value,
          expenseDate: line.get('expenseDate')?.value,
          description: line.get('description')?.value
        };
      }
      return null;
    }).filter(Boolean);
    
    formData.append('lines', JSON.stringify(lines));
    
    this.lineFiles.forEach((file, index) => {
      formData.append(`justificatif_${index}`, file);
    });
    
    return formData;
  }

  onSaveDraft(): void {
    if (this.expenseNoteForm.valid) {
      const draftData = {
        note: {
          projectId: this.expenseNoteForm.get('projectId')?.value,
          noteDescription: this.expenseNoteForm.get('noteDescription')?.value,
          totalAmount: this.calculateTotalAmount()
        },
        lines: this.expenseLines.controls.map((line: AbstractControl, index: number) => {
          if (line instanceof FormGroup) {
            return {
              categoryId: line.get('categoryId')?.value,
              amount: line.get('amount')?.value,
              expenseDate: line.get('expenseDate')?.value,
              description: line.get('description')?.value,
              hasJustificatif: this.lineFiles.has(index)
            };
          }
          return null;
        }).filter(Boolean),
        savedAt: new Date().toISOString()
      };

      console.log('Brouillon enregistré:', draftData);
      alert('Brouillon enregistré avec succès!');
    } else {
      this.markAllAsTouched();
    }
  }

  onCancel(): void {
    if (confirm('Voulez-vous vraiment annuler? Toutes les modifications non enregistrées seront perdues.')) {
      this.resetForm();
    }
  }

  private resetForm(): void {
    this.expenseNoteForm.reset({
      projectId: '',
      noteDescription: ''
    });
    
    while (this.expenseLines.length !== 0) {
      this.expenseLines.removeAt(0);
    }
    this.expenseLines.push(this.createExpenseLine());
    
    this.lineFiles.clear();
    this.isDragOverArray = [false];
  }

  getFileIcon(fileType: string): string {
    if (fileType.includes('pdf')) return 'bi bi-filetype-pdf';
    if (fileType.includes('image')) return 'bi bi-filetype-jpg';
    return 'bi bi-file-earmark';
  }

  formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  isLineValid(lineIndex: number): boolean {
    const line = this.expenseLines.at(lineIndex);
    return line ? line.valid : false;
  }

  getFormErrors(): string[] {
    const errors: string[] = [];
    
    if (this.expenseNoteForm.get('projectId')?.errors) {
      errors.push('Le projet est obligatoire');
    }
    
    this.expenseLines.controls.forEach((line: AbstractControl, index: number) => {
      if (line instanceof FormGroup) {
        if (line.get('categoryId')?.errors) errors.push(`Ligne ${index + 1}: La catégorie est obligatoire`);
        if (line.get('amount')?.errors) errors.push(`Ligne ${index + 1}: Le montant est invalide`);
        if (line.get('expenseDate')?.errors) errors.push(`Ligne ${index + 1}: La date est obligatoire`);
        if (line.get('description')?.errors) errors.push(`Ligne ${index + 1}: La description est trop courte`);
      }
    });
    
    return errors;
  }

  // 🔹 LOGOUT METHOD ADDED
logout(): void {
  console.log('Logout button clicked');
  this.ui.showLogoutConfirm = true;
}

cancelLogout(): void {
  console.log('Cancel clicked');
  this.ui.showLogoutConfirm = false;
}

async confirmLogout(): Promise<void> {
  console.log('Confirm clicked');
  this.ui.showLogoutConfirm = false;
  await this.authService.logout();
}



}
