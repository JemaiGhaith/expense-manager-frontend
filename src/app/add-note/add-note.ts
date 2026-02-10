import { FormBuilder, FormGroup, FormArray, FormControl, Validators, AbstractControl } from '@angular/forms';
import { CommonModule, formatDate } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { KeycloakService } from 'keycloak-angular';
import { AuthService } from '../../services/auth.service';
import { UiStateService } from '../../services/ui-state.service';
import { ExpenseApiService } from '../../services/expense-api.service';
import { NotificationService, Notification } from '../../services/notification.service';
import { Component, inject, OnInit } from '@angular/core';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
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
  categoryId: number;      // Transport, Hébergement, etc.
  amount: number;
  expenseDate: string;
  description: string;
  justificatifPath?: string;

  // Champs spécifiques à chaque catégorie
  // Transport
  depart?: string | null;
  destination?: string | null;
  transportType?: string | null;

  // Hébergement
  nombreNuits?: number | null;
  hotelName?: string | null;

  // Restauration
  nombrePersonnes?: number | null;
  repasType?: string | null;

  // Carburant
  kilometrage?: number | null;
  vehicule?: string | null;

  // Divers
  detail?: string | null;
}


export enum ExpenseStatus {
  EN_ATTENTE = 'EN_ATTENTE',
  VALIDEE = 'VALIDEE',
  REFUSEE = 'REFUSEE',
  REMBOURSEE = 'REMBOURSEE'
}

export interface ExpenseNote {
  id?: number;
  employeeId: string; // Now string
  projectId: number;
  status?: ExpenseStatus;
  totalAmount?: number;
  managerComment?: string;
  createdAt?: string;
  updatedAt?: string;
  noteDescription?: string;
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
  private notificationService = inject(NotificationService);

  expenseNoteForm: FormGroup;
  isSubmitting = false;
  today: string;
  maxDate: string;
  isDragOverArray: boolean[] = [];
  lineFiles: Map<number, File> = new Map();
  currentEmployeeId: string = ''; // String

  // User profile and notifications
  employeeName: string = '';
  notifications: Notification[] = [];
  notificationCount = 0;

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
  async loadCurrentUser(): Promise<void> {
    try {
      const storedId = localStorage.getItem('employeeId');
      if (storedId) {
        this.currentEmployeeId = storedId;
      } else {
        const profile = await this.authService.getUserProfile();
        const attributes = (profile as any)?.attributes;
        
        if (attributes?.employeeId && Array.isArray(attributes.employeeId) && attributes.employeeId.length > 0) {
          this.currentEmployeeId = attributes.employeeId[0];
          localStorage.setItem('employeeId', this.currentEmployeeId);
        } else {
          this.currentEmployeeId = 'unknown';
        }
      }
      this.employeeName = this.authService.getFullName() || 'Utilisateur';
    } catch {
      this.currentEmployeeId = 'unknown';
      this.employeeName = 'Utilisateur';
    }
  }

  getInitials(): string {
    if (!this.employeeName) return 'U';
    const names = this.employeeName.split(' ');
    if (names.length === 1) return names[0].charAt(0).toUpperCase();
    return (names[0].charAt(0) + names[names.length - 1].charAt(0)).toUpperCase();
  }

  // ====================
  // NOTIFICATIONS
  // ====================

private loadMyNotesForNotifications(): void {
  if (!this.currentEmployeeId) return;

  this.expenseApi.getNotesByEmployee(this.currentEmployeeId).subscribe({
    next: (notes) => {
      // First get notes, then load expense lines for each note
      const notesWithExpenseLines$ = notes.map(note => 
        this.expenseApi.getExpenseLines(note.id!).pipe(
          catchError(() => of([])), // Handle errors
          map((lines: any[]) => ({
            ...note,
            expenseLines: lines
          }))
        )
      );

      // Combine all observables
      forkJoin(notesWithExpenseLines$).subscribe({
        next: (notesWithLines) => {
          console.log('Notes with expense lines:', notesWithLines);
          
          // Now generate notifications with complete data
          this.notifications = this.notificationService.generateExpenseNotifications(
            notesWithLines, 
            this.currentEmployeeId
          );
          
          this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.currentEmployeeId);
          console.log('Generated notifications:', this.notifications);
        },
        error: (err) => {
          console.error('Error loading expense lines:', err);
          // Fallback: generate notifications without expense lines
          this.notifications = this.notificationService.generateExpenseNotifications(
            notes, 
            this.currentEmployeeId
          );
          this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.currentEmployeeId);
        }
      });
    },
    error: (err) => {
      console.error('Error loading notifications:', err);
      this.notifications = [];
      this.notificationCount = 0;
    }
  });
}

  markNotificationAsRead(notification: Notification): void {
    this.notificationService.markAsRead(notification.id);
    this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.currentEmployeeId);
  }

  markAllNotificationsAsRead(): void {
    this.notificationService.markAllAsRead(this.currentEmployeeId);
    this.notificationCount = 0;
  }

  clearAllNotifications(): void {
    this.notificationService.clearForEmployee(this.currentEmployeeId);
    this.notifications = [];
    this.notificationCount = 0;
  }

  // ====================
  // DATA LOAD
  // ====================
  loadProjects(): void {
    this.expenseApi.getProjects().subscribe({
      next: (data) => this.projects = data,
      error: (err) => console.error(err)
    });
  }

  loadCategories(): void {
    this.expenseApi.getCategories().subscribe({
      next: (data) => this.categories = data,
      error: (err) => console.error(err)
    });
  }
  // ====================
  // FONCTIONS UTILITAIRES
  // ====================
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
  // FORM METHODS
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
    description: ['', [Validators.required]],

     // Tous les champs possibles
    depart: [null],
    destination: [null],
    transportType: [null],

    nombreNuits: [null],
    hotelName: [null],

    nombrePersonnes: [null],
    repasType: [null],

    kilometrage: [null],
    vehicule: [null],

    detail: [null]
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
  // VALIDATION METHODS (ADDED)
  // ====================
  
  // Get line file
  getLineFile(index: number): File | null {
    return this.lineFiles.get(index) || null;
  }

  // Remove line file
  removeLineFile(index: number): void {
    this.lineFiles.delete(index);
  }

  // Format file size
  formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  // Get file icon based on file type
  getFileIcon(fileType: string): string {
    if (fileType.includes('pdf')) return 'bi-file-earmark-pdf text-danger';
    if (fileType.includes('image')) return 'bi-file-earmark-image text-success';
    if (fileType.includes('word') || fileType.includes('document')) return 'bi-file-earmark-word text-primary';
    if (fileType.includes('excel') || fileType.includes('spreadsheet')) return 'bi-file-earmark-excel text-success';
    return 'bi-file-earmark text-secondary';
  }

// ====================
  // DRAG & DROP METHODS (ADDED)
  // ====================
  onDragOver(event: DragEvent, index: number): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOverArray[index] = true;
  }

  onDragLeave(event: DragEvent, index: number): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOverArray[index] = false;
  }

  onDrop(event: DragEvent, index: number): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOverArray[index] = false;
    
    if (event.dataTransfer?.files.length) {
      const file = event.dataTransfer.files[0];
      this.validateAndAddFile(file, index);
    }
  }
  // ====================
  // FILE METHODS
  // ====================
  onFileSelected(event: Event, lineIndex: number): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      this.validateAndAddFile(file, lineIndex);
    }
  }

  private validateAndAddFile(file: File, lineIndex: number): void {
    const maxSize = 10 * 1024 * 1024; // 10MB
    const validTypes = [
      'application/pdf', 
      'image/jpeg', 
      'image/jpg', 
      'image/png',
      'application/msword', 
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];
    
    if (file.size > maxSize) {
      console.error('File too large. Max size is 10MB');
      return;
    }
    
    if (!validTypes.includes(file.type)) {
      console.error('Invalid file type. Allowed: PDF, JPEG, PNG, DOC, DOCX');
      return;
    }
    
    this.lineFiles.set(lineIndex, file);
  }

  // ====================
  // ACTION METHODS (ADDED)
  // ====================
  onCancel(): void {
    if (confirm('Are you sure you want to cancel? All unsaved changes will be lost.')) {
      this.router.navigate(['/Myexpense-notes']);
    }
  }

  onSaveDraft(): void {
    // Save form data to localStorage as draft
    const draftData = {
      formData: this.expenseNoteForm.value,
      lineFiles: Array.from(this.lineFiles.entries()).map(([index, file]) => ({
        index,
        fileName: file.name,
        fileType: file.type
      })),
      savedAt: new Date().toISOString()
    };
    
    localStorage.setItem('expenseNoteDraft', JSON.stringify(draftData));
    alert('Draft saved successfully!');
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
        this.router.navigate(
          ['/Myexpense-notes'],
          { queryParams: { fromAdd: '1' } }
        );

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


  isCategory(line: AbstractControl, categoryName: string): boolean {
  const categoryId = line.get('categoryId')?.value;
  if (!categoryId) return false;

  const category = this.categories.find(c => c.id === +categoryId);
  return category ? category.name.toLowerCase() === categoryName.toLowerCase() : false;
}


 private prepareFormDataForBackend(): FormData {
  const formData = new FormData();

  const note: ExpenseNote = {
    employeeId: this.currentEmployeeId,
    projectId: +this.expenseNoteForm.get('projectId')?.value,
    status: ExpenseStatus.EN_ATTENTE,
    totalAmount: this.calculateTotalAmount(),
    noteDescription: this.expenseNoteForm.get('noteDescription')?.value || ''
  };

  const lines = this.expenseLines.controls.map((l: AbstractControl) => ({
    categoryId: +l.get('categoryId')?.value,
    amount: +l.get('amount')?.value,
    expenseDate: l.get('expenseDate')?.value,
    description: l.get('description')?.value || '',

    // Champs Transport
    depart: l.get('depart')?.value || null,
    destination: l.get('destination')?.value || null,
    transportType: l.get('transportType')?.value || null,

    // Champs Hébergement
    nombreNuits: l.get('nombreNuits')?.value || null,
    hotelName: l.get('hotelName')?.value || null,

    // Champs Restauration
    nombrePersonnes: l.get('nombrePersonnes')?.value || null,
    repasType: l.get('repasType')?.value || null,

    // Champs Carburant
    kilometrage: l.get('kilometrage')?.value || null,
    vehicule: l.get('vehicule')?.value || null,

    // Champs Divers
    detail: l.get('detail')?.value || null
  }));

  formData.append('note', new Blob([JSON.stringify(note)], { type: 'application/json' }));
  formData.append('lines', new Blob([JSON.stringify(lines)], { type: 'application/json' }));

  this.lineFiles.forEach(file => {
    formData.append('files', file);
  });

  return formData;
}





    private getEmployeeId(): string {
    const id = localStorage.getItem('employeeId');
    console.log('ID depuis localStorage:', id);
    console.log('Type de l\'ID:', typeof id);
    return id || this.currentEmployeeId.toString();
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
  // LOGOUT
  // ====================
  logout(): void { this.ui.showLogoutConfirm = true; }
  cancelLogout(): void { this.ui.showLogoutConfirm = false; }
  async confirmLogout(): Promise<void> {
    this.ui.showLogoutConfirm = false;
    await this.authService.logout();
  }
}