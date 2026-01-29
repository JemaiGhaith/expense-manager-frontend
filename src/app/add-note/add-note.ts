import { Component, inject, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, FormArray, FormControl, Validators, AbstractControl } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { KeycloakService } from 'keycloak-angular';
import { AuthService } from '../../services/auth.service';
import { formatDate } from '@angular/common';
import { UiStateService } from '../../services/ui-state.service';
import { ExpenseApiService } from '../../services/expense-api.service';

// ====================
// INTERFACES
// ====================
export interface Project {
  id?: number;
  name: string;
  code: string;
}

export interface Category {
  id?: number;
  name: string;
  plafond?: number;
  description?: string;
}

export interface ExpenseLine {
  id?: number;
  expenseNoteId?: number;
  categoryId: number;
  amount: number;
  expenseDate: string;
  description: string;
  justificatifPath?: string;
}

export enum ExpenseStatus {
  EN_ATTENTE = 'EN_ATTENTE',
  VALIDEE = 'VALIDEE',
  REFUSEE = 'REFUSEE',
  REMBOURSEE = 'REMBOURSEE'
}

export interface ExpenseNote {
  id?: number;
  employeeId: number;
  projectId: number;
  status?: ExpenseStatus;
  totalAmount?: number;
  managerComment?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface ExpenseLineForm {
  categoryId: FormControl<number | null>;
  amount: FormControl<number | null>;
  expenseDate: FormControl<string | null>;
  description: FormControl<string | null>;
  justificatifFile?: File;
}

// ====================
// COMPOSANT
// ====================
@Component({
  selector: 'app-add-note',
  templateUrl: './add-note.html',
  styleUrls: ['./add-note.scss'],
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink]
})
export class AddNote implements OnInit {
  private authService = inject(AuthService);
  private router = inject(Router);
  
  expenseNoteForm: FormGroup;
  isSubmitting = false;
  currentDate = new Date();
  today: string;
  maxDate: string;
  isDragOverArray: boolean[] = [];
  lineFiles: Map<number, File> = new Map();
  currentEmployeeId: number = 0;

  // Données avec plafonds
  projects: Project[] = [];
categories: Category[] = [];


  constructor(
    private fb: FormBuilder, 
    private keycloak: KeycloakService,
    public ui: UiStateService,
     private expenseApi: ExpenseApiService
  ) {
    const today = new Date();
    this.today = formatDate(today, 'yyyy-MM-dd', 'en');
    this.maxDate = today.toISOString().split('T')[0];

    this.expenseNoteForm = this.fb.group({
      projectId: ['', Validators.required],
      noteDescription: [''],
      expenseLines: this.fb.array([this.createExpenseLine()])
    });

    this.isDragOverArray = [false];
  }

  async ngOnInit(): Promise<void> {
    await this.loadCurrentUser();
     this.loadProjects();
  this.loadCategories();
  }
loadProjects(): void {
  this.expenseApi.getProjects().subscribe({
    next: (data) => {
      this.projects = data;
    },
    error: (err) => {
      console.error(err);
      this.showError('Erreur lors du chargement des projets');
    }
  });
}

loadCategories(): void {
  this.expenseApi.getCategories().subscribe({
    next: (data) => {
      this.categories = data;
    },
    error: (err) => {
      console.error(err);
      this.showError('Erreur lors du chargement des catégories');
    }
  });
}

  // ====================
  // FONCTIONS UTILITAIRES
  // ====================
  async loadCurrentUser(): Promise<void> {
  try {
    const profile = await this.authService.getUserProfile();
    const attributes: any = profile?.attributes;

    this.currentEmployeeId = attributes?.employeeId
      ? parseInt(attributes.employeeId[0])
      : 1;
  } catch (e) {
    console.error(e);
    this.currentEmployeeId = 1;
  }
}


  private showSuccess(message: string): void {
    alert(`✅ ${message}`);
  }

  private showError(message: string): void {
    alert(`❌ ${message}`);
  }

  private showInfo(message: string): void {
    alert(`ℹ️ ${message}`);
  }

  // ====================
  // GESTION DU FORMULAIRE
  // ====================
  get expenseLines(): FormArray {
    return this.expenseNoteForm.get('expenseLines') as FormArray;
  }

  private markAllAsTouched(): void {
    this.expenseNoteForm.markAllAsTouched();
    this.expenseLines.controls.forEach((line: AbstractControl) => {
      if (line instanceof FormGroup) {
        line.markAllAsTouched();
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
    const today = formatDate(new Date(), 'yyyy-MM-dd', 'en');
    
    return this.fb.group({
      categoryId: ['', Validators.required],
      amount: ['', [Validators.required, Validators.min(0.01)]],
      expenseDate: [today, Validators.required],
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

  // ====================
  // GESTION DES FICHIERS
  // ====================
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
      this.showError(`Le fichier "${file.name}" dépasse la taille maximale de 5MB`);
      return;
    }

    const validTypes = [
      'application/pdf',
      'image/jpeg',
      'image/jpg',
      'image/png'
    ];

    if (!validTypes.includes(file.type)) {
      this.showError(`Le format "${file.type}" n'est pas supporté`);
      return;
    }

    this.lineFiles.set(lineIndex, file);
    this.showSuccess(`Fichier "${file.name}" ajouté avec succès`);
  }

  getLineFile(lineIndex: number): File | undefined {
    return this.lineFiles.get(lineIndex);
  }

  removeLineFile(lineIndex: number): void {
    this.lineFiles.delete(lineIndex);
    const input = document.getElementById(`justificatif_${lineIndex}`) as HTMLInputElement;
    if (input) input.value = '';
    this.showInfo('Fichier supprimé');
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

  // ====================
  // CALCULS ET VALIDATIONS
  // ====================
  calculateTotalAmount(): number {
    return this.expenseLines.controls.reduce((total: number, line: AbstractControl) => {
      if (line instanceof FormGroup) {
        const amount = line.get('amount')?.value;
        return total + (amount ? parseFloat(amount) : 0);
      }
      return total;
    }, 0);
  }

  getCategoryPlafond(categoryId: number): number {
    const category = this.categories.find(c => c.id === categoryId);
    return category ? (category.plafond || 0) : 0;
  }

  checkCategoryLimit(lineIndex: number): boolean {
    const line = this.expenseLines.at(lineIndex);
    if (!(line instanceof FormGroup)) return false;

    const categoryId = line.get('categoryId')?.value;
    const amount = line.get('amount')?.value;

    if (!categoryId || !amount) return false;

    const plafond = this.getCategoryPlafond(categoryId);
    return amount > plafond;
  }

  isLineValid(lineIndex: number): boolean {
    const line = this.expenseLines.at(lineIndex);
    return line ? line.valid : false;
  }

  // ====================
  // SOUMISSION DU FORMULAIRE
  // ====================
  onSubmit(): void {
    if (this.expenseNoteForm.valid) {
      this.isSubmitting = true;
      this.markAllFormGroupsTouched(this.expenseNoteForm);

      const formData = this.prepareFormData();
      console.log('Données à envoyer:', formData);

      setTimeout(() => {
        this.isSubmitting = false;
        this.showSuccess('Note de frais soumise avec succès!');
        this.resetForm();
      }, 2000);
    } else {
      this.markAllAsTouched();
      this.showError('Veuillez corriger les erreurs dans le formulaire');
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

  // ====================
  // BROUILLON ET ANNULATION
  // ====================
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
      this.showSuccess('Brouillon enregistré avec succès!');
    } else {
      this.markAllAsTouched();
      this.showError('Veuillez corriger les erreurs avant de sauvegarder');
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

  // ====================
  // GESTION DES ERREURS
  // ====================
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

  // ====================
  // CHARGEMENT DE BROUILLON
  // ====================
  loadDraft(): void {
    const draftData = localStorage.getItem('expenseNoteDraft');
    if (!draftData) {
      this.showInfo('Aucun brouillon trouvé');
      return;
    }

    try {
      const draft = JSON.parse(draftData);
      
      if (confirm('Un brouillon a été trouvé. Voulez-vous le charger ?')) {
        this.expenseNoteForm.patchValue({
          projectId: draft.note.projectId,
          noteDescription: draft.note.noteDescription
        });

        // Vider les lignes existantes
        while (this.expenseLines.length !== 0) {
          this.expenseLines.removeAt(0);
        }

        // Ajouter les lignes du brouillon
        draft.lines.forEach((line: any) => {
          const newLine = this.createExpenseLine();
          newLine.patchValue({
            categoryId: line.categoryId,
            amount: line.amount,
            expenseDate: line.expenseDate,
            description: line.description
          });
          this.expenseLines.push(newLine);
        });

        this.isDragOverArray = new Array(this.expenseLines.length).fill(false);
        this.showSuccess('Brouillon chargé avec succès');
      }
    } catch (error) {
      console.error('Erreur lors du chargement du brouillon:', error);
      this.showError('Erreur lors du chargement du brouillon');
    }
  }

  // ====================
  // DÉCONNEXION
  // ====================
  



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