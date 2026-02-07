import { FormBuilder, FormGroup, FormArray, FormControl, Validators, AbstractControl } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { KeycloakService } from 'keycloak-angular';
import { AuthService } from '../../services/auth.service';
import { formatDate } from '@angular/common';
import { UiStateService } from '../../services/ui-state.service';
import { ExpenseApiService } from '../../services/expense-api.service';
import { Component, inject, OnInit } from '@angular/core';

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
  noteDescription?: string;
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
  
  // User profile and notifications
  employeeName: string = '';
  notifications: any[] = [];
  notificationCount: number = 0;
  myNotes: any[] = []; // For notification calculations

  // Données avec plafonds
  projects: Project[] = [];
  categories: Category[] = [];


  // ====================
// JOURS FÉRIÉS TUNISIE
// ====================
private readonly TUNISIA_HOLIDAYS = [
  '01-01', // Jour de l'An
  '14-01', // Révolution
  '20-03', // Indépendance
  '09-04', // Martyrs
  '01-05', // Travail
  '25-07', // République
  '13-08', // Femme
  '15-10', // Évacuation
  '17-12'  // Révolution
];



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
    this.loadMyNotesForNotifications();
  }

getDailyTotal(date: string | null): number {
  if (!date) return 0;

  return this.expenseLines.controls.reduce((total, ctrl) => {
    const fg = ctrl as FormGroup;
    if (fg.get('expenseDate')?.value === date) {
      return total + (+fg.get('amount')?.value || 0);
    }
    return total;
  }, 0);
}




  private isWeekend(date: Date): boolean {
  const day = date.getDay(); // 0 = dimanche, 6 = samedi
  return day === 0 || day === 6;
}

private isTunisianHoliday(date: Date): boolean {
  const formatted = formatDate(date, 'dd-MM', 'en');
  return this.TUNISIA_HOLIDAYS.includes(formatted);
}

private isForbiddenExpenseDate(dateStr: string): string | null {
  const date = new Date(dateStr);

  if (this.isWeekend(date)) {
    return 'Les dépenses ne sont pas autorisées le week-end';
  }

  if (this.isTunisianHoliday(date)) {
    return 'Les dépenses ne sont pas autorisées pendant les jours fériés';
  }

  return null;
}

expenseDateValidator = (control: AbstractControl) => {
  if (!control.value) return null;

  const errorMessage = this.isForbiddenExpenseDate(control.value);
  return errorMessage ? { forbiddenDate: errorMessage } : null;
};


  // ====================
  // USER PROFILE METHODS
  // ====================
  getInitials(): string {
    if (!this.employeeName) return 'U';
    const names = this.employeeName.split(' ');
    if (names.length === 1) return names[0].charAt(0).toUpperCase();
    return (names[0].charAt(0) + names[names.length - 1].charAt(0)).toUpperCase();
  }

  // ====================
  // NOTIFICATION METHODS
  // ====================
 // ====================
// NOTIFICATION METHODS
// ====================
private generateNotifications(): void {
  this.notifications = [];
  
  if (!this.myNotes || this.myNotes.length === 0) {
    this.notificationCount = 0;
    return;
  }
  
  // Check for rejected notes
  const rejectedCount = this.myNotes.filter(n => n.status === 'REFUSEE').length;
  if (rejectedCount > 0) {
    this.notifications.push({
      type: 'rejected',
      title: `${rejectedCount} note(s) rejetée(s)`,
      message: 'Veuillez vérifier les commentaires et apporter les corrections nécessaires',
      time: 'Aujourd\'hui',
      read: false,
      icon: 'bi-exclamation-triangle'
    });
  }
  
  // Check for pending notes
  const pendingCount = this.myNotes.filter(n => n.status === 'EN_ATTENTE').length;
  if (pendingCount > 0) {
    this.notifications.push({
      type: 'pending',
      title: `${pendingCount} note(s) en attente`,
      message: 'En attente de validation par votre manager',
      time: 'Cette semaine',
      read: false,
      icon: 'bi-clock'
    });
  }
  
  // Check for approved notes
  const approvedCount = this.myNotes.filter(n => n.status === 'VALIDEE').length;
  if (approvedCount > 0) {
    this.notifications.push({
      type: 'approved',
      title: `${approvedCount} note(s) validée(s)`,
      message: 'Vos notes ont été approuvées par le manager',
      time: 'Cette semaine',
      read: true,
      icon: 'bi-check-circle'
    });
  }

  // Check for reimbursed notes
  const reimbursedCount = this.myNotes.filter(n => n.status === 'REMBOURSEE').length;
  if (reimbursedCount > 0) {
    this.notifications.push({
      type: 'reimbursed',
      title: `${reimbursedCount} note(s) remboursée(s)`,
      message: 'Vos notes ont été remboursées',
      time: 'Ce mois',
      read: true,
      icon: 'bi-cash'
    });
  }
  
  // Add missing documents notification
  const notesWithMissingDocs = this.myNotes.filter(note => 
    note.status === 'EN_ATTENTE'
  ).length;
  
  if (notesWithMissingDocs > 0) {
    this.notifications.push({
      type: 'missing_docs',
      title: 'Justificatifs manquants',
      message: `${notesWithMissingDocs} note(s) nécessitent des justificatifs supplémentaires`,
      time: 'Hier',
      read: false,
      icon: 'bi-file-earmark-excel'
    });
  }
  
  // Calculate unread notifications
  this.notificationCount = this.notifications.filter(n => !n.read).length;
}
async getTotalWithExisting(date: string): Promise<number> {
  const alreadySpent = await this.expenseApi.getTotalSpentByDate(this.getEmployeeId(), date).toPromise();
  
  // Total des lignes locales pour cette date
  const localTotal = this.expenseLines.controls
    .filter(ctrl => ctrl.get('expenseDate')?.value === date)
    .reduce((sum, ctrl) => sum + (+ctrl.get('amount')?.value || 0), 0);

  return (alreadySpent || 0) + localTotal;
}


// Add these helper methods to the AddNote component:
markNotificationAsRead(index: number): void {
  if (index >= 0 && index < this.notifications.length) {
    this.notifications[index].read = true;
    this.notificationCount = this.notifications.filter(n => !n.read).length;
  }
}

markAllNotificationsAsRead(): void {
  this.notifications.forEach(notification => {
    notification.read = true;
  });
  this.notificationCount = 0;
}

clearAllNotifications(): void {
  this.notifications = [];
  this.notificationCount = 0;
}

  private loadMyNotesForNotifications(): void {
    if (!this.currentEmployeeId) return;
    
    this.expenseApi.getNotesByEmployee(this.currentEmployeeId.toString()).subscribe({
      next: (notes) => {
        this.myNotes = notes;
        this.generateNotifications();
      },
      error: (err) => {
        console.error('Error loading notes for notifications:', err);
      }
    });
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
      const idFromStorage = localStorage.getItem('employeeId');
      if (idFromStorage && !isNaN(+idFromStorage)) {
        this.currentEmployeeId = +idFromStorage;
      } else {
        const profile = await this.authService.getUserProfile();
        const attributes: any = profile?.attributes;
        this.currentEmployeeId = attributes?.employeeId && !isNaN(parseInt(attributes.employeeId[0]))
          ? parseInt(attributes.employeeId[0])
          : 0;
      }
      
      // Get employee name
      this.employeeName = this.authService.getFullName() || 'Utilisateur';
    } catch (e) {
      console.error('Erreur lors du chargement de l\'utilisateur', e);
      this.currentEmployeeId = 0;
      this.employeeName = 'Utilisateur';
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
    expenseDate: [
      today,
      [Validators.required, this.expenseDateValidator]
    ],
    description: ['', [Validators.required]]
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
  // GESTION DES FICHIERS (fusionnée du deuxième code)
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
    const maxSize = 10 * 1024 * 1024; // 10MB (augmenté du deuxième code)
    if (file.size > maxSize) {
      this.showError(`Le fichier "${file.name}" dépasse la taille maximale de 10MB`);
      return;
    }

    const validTypes = [
      'application/pdf',
      'image/jpeg',
      'image/jpg',
      'image/png',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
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
    if (fileType.includes('pdf')) return 'bi bi-filetype-pdf text-danger';
    if (fileType.includes('image')) return 'bi bi-filetype-jpg text-primary';
    if (fileType.includes('word') || fileType.includes('document')) return 'bi bi-filetype-docx text-info';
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

  getCategoryPlafond(categoryId: number | null): number {
    if (!categoryId) return 0;

    const category = this.categories.find(c => c.id === +categoryId);
    return category?.plafond ?? 0;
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
  // VALIDATION DU FORMULAIRE
  // ====================
  private validateFiles(): boolean {
    let allFilesPresent = true;

    this.expenseLines.controls.forEach((line: AbstractControl, index: number) => {
      if (!this.lineFiles.has(index)) {
        allFilesPresent = false;
        this.showError(`La ligne ${index + 1} nécessite un justificatif.`);
      }
    });

    return allFilesPresent;
  }

  isAllJustificatifsPresent(): boolean {
    return this.expenseLines.controls.every((_, index) =>
      this.lineFiles.has(index)
    );
  }

  get isFormValid(): boolean {
    const noteValid = this.expenseNoteForm.valid;
    const allFilesPresent = this.expenseLines.controls.every((_, index) =>
      this.lineFiles.has(index)
    );
    const allLinesValid = this.expenseLines.controls.every((line: AbstractControl) =>
      line.valid
    );
// ❌ nouveau contrôle plafond journalier
  const dates = this.expenseLines.controls
    .map(line => line.get('expenseDate')?.value)
    .filter(Boolean);


  return noteValid && allFilesPresent && allLinesValid ;
  }

  // ====================
  // SOUMISSION DU FORMULAIRE (fusionnée du deuxième code)
  // ====================
  async onSubmit(): Promise<void> {
    console.log('Début de la soumission...');
    console.log('Employee ID utilisé:', this.getEmployeeId());

    this.markAllFormGroupsTouched(this.expenseNoteForm);

    // Validation des fichiers
    if (this.lineFiles.size !== this.expenseLines.length) {
      this.showError('Veuillez ajouter un justificatif pour chaque ligne de frais');
      return;
    }

    if (!this.expenseNoteForm.valid) {
      this.showError('Veuillez corriger les erreurs dans le formulaire');
      return;
    }

    // Validation des plafonds
    if (!this.validatePlafonds()) return;

    this.isSubmitting = true;


    try {
      const formData = this.prepareFormDataForBackend();
      console.log('FormData préparé pour le backend');

      this.expenseApi.submitExpenseNoteWithFiles(formData).subscribe({
        next: (response) => {
          this.isSubmitting = false;
          console.log('Réponse du backend:', response);
          this.showSuccess('Note de frais soumise avec succès!');
          this.resetForm();

          // Reload notes for notifications after successful submission
          this.loadMyNotesForNotifications();

          // Rediriger vers la liste des notes
          setTimeout(() => {
            this.router.navigate(['/Myexpense-notes']);
          }, 1500);
        },
        error: (err) => {
          this.isSubmitting = false;
          console.error('Erreur lors de la soumission:', err);

          let errorMessage = 'Erreur lors de la soumission de la note';
          if (err.error?.message) {
            errorMessage = err.error.message;
          } else if (err.status === 413) {
            errorMessage = 'La taille totale des fichiers dépasse la limite autorisée';
          } else if (err.status === 415) {
            errorMessage = 'Format de fichier non supporté';
          } else if (err.status === 400) {
            errorMessage = 'Données invalides: ' + (err.error || 'Vérifiez tous les champs');
          } else if (err.status === 0) {
            errorMessage = 'Impossible de se connecter au serveur backend';
          }

          this.showError(errorMessage);
        }
      });
    } catch (error) {
      this.isSubmitting = false;
      console.error('Erreur lors de la préparation des données:', error);
      this.showError('Erreur lors de la préparation des données');
    }



  }

  private validatePlafonds(): boolean {
    let allOk = true;
    this.expenseLines.controls.forEach((line: AbstractControl, index: number) => {
      if (line instanceof FormGroup) {
        const categoryId = line.get('categoryId')?.value;
        const amount = parseFloat(line.get('amount')?.value);
        const plafond = this.getCategoryPlafond(categoryId);

        if (amount > plafond) {
          this.showError(`La ligne ${index + 1} dépasse le plafond de ${plafond}€ pour cette catégorie.`);
          allOk = false;
        }
      }
    });
    return allOk;
  }

  private prepareFormDataForBackend(): FormData {
    const formData = new FormData();

    // 1. Préparer la note
    const note = {
      employeeId: this.getEmployeeId(), // Utilise la méthode existante
      projectId: parseInt(this.expenseNoteForm.get('projectId')?.value),
      status: 'EN_ATTENTE',
      totalAmount: this.calculateTotalAmount(),
      noteDescription: this.expenseNoteForm.get('noteDescription')?.value || '',
      managerComment: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    console.log('Note à envoyer:', note);

    // 2. Préparer les lignes
    const lines = this.expenseLines.controls.map((line: AbstractControl, index: number) => {
      const fg = line as FormGroup;
      return {
        description: fg.get('description')?.value,
        amount: parseFloat(fg.get('amount')?.value),
        categoryId: parseInt(fg.get('categoryId')?.value),
        expenseDate: fg.get('expenseDate')?.value || this.today,
        justificatifPath: null // Sera rempli par le backend
      };
    });

    console.log('Lignes à envoyer:', lines);

    // 3. Ajouter les parties au FormData
    formData.append('note', new Blob([JSON.stringify(note)], {
      type: 'application/json'
    }));

    formData.append('lines', new Blob([JSON.stringify(lines)], {
      type: 'application/json'
    }));

    // 4. Ajouter les fichiers avec noms personnalisés
    this.lineFiles.forEach((file) => {
      formData.append('files', file); // NOM ORIGINAL
    });

    console.log('Nombre total de fichiers:', this.lineFiles.size);
    return formData;
  }

  private getEmployeeId(): string {
    const id = localStorage.getItem('employeeId');
    console.log('ID depuis localStorage:', id);
    console.log('Type de l\'ID:', typeof id);
    return id || this.currentEmployeeId.toString();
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

      localStorage.setItem('expenseNoteDraft', JSON.stringify(draftData));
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
      this.router.navigate(['/Myexpense-notes']);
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

    // Vérifier les fichiers
    this.expenseLines.controls.forEach((_, index: number) => {
      if (!this.lineFiles.has(index)) {
        errors.push(`Ligne ${index + 1}: Justificatif obligatoire`);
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
  logout(): void {
    this.ui.showLogoutConfirm = true;
  }
  
  cancelLogout(): void {
    this.ui.showLogoutConfirm = false;
  }
  
  async confirmLogout(): Promise<void> {
    this.ui.showLogoutConfirm = false;
    await this.authService.logout();
  }

}