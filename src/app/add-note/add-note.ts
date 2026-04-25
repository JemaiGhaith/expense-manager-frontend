import { FormBuilder, FormGroup, FormArray, FormControl, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { CommonModule, formatDate } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { KeycloakService } from 'keycloak-angular';
import { AuthService } from '../../services/auth.service';
import { UiStateService } from '../../services/ui-state.service';
import { ExpenseApiService } from '../../services/expense-api.service';
import { NotificationService, Notification } from '../../services/notification.service';
import { CategoryService, Category, CategoryField } from '../../services/category.service';
import { Component, inject, OnInit } from '@angular/core';
import { forkJoin, Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { UserApiService } from '../../services/user-api.service';
import { CurrencyConvertPipe } from '../pipes/currency-convert.pipe';
import { Currency, CurrencyService } from '../../services/currency.service';
import { Chatbot } from '../chatbot/chatbot';
import { HttpHeaders } from '@angular/common/http';
import { DepartmentAdminService } from '../../services/department-admin.service';
interface IAAnalysisResult {
  global_assessment: string;
  recommendations: string[];
  risk_level: string;
  confidence: boolean;
}
// ====================
// INTERFACES
// ====================
export interface Project {
  id?: number;
  name: string;
  code: string;
}

export interface ExpenseLine {
  id?: number;
  expenseNoteId?: number;
  categoryId: number;
  amount: number;
  expenseDate: string;
  description: string;
  justificatifPath?: string;
  [key: string]: any;
}

export enum ExpenseStatus {
  EN_ATTENTE = 'EN_ATTENTE',
  VALIDEE = 'VALIDEE',
  REFUSEE = 'REFUSEE',
  REMBOURSEE = 'REMBOURSEE'
}

export interface ExpenseNote {
  id?: number;
  employeeId: string;
  projectId: number;
  status?: ExpenseStatus;
  totalAmount?: number;
  managerComment?: string;
  createdAt?: string;
  updatedAt?: string;
  noteDescription?: string;
  accordPath?: string;
  aiAnalysisResult?:string

}

@Component({
  selector: 'app-add-note',
  templateUrl: './add-note.html',
  styleUrls: ['./add-note.scss'],
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, CurrencyConvertPipe, Chatbot]
})
export class AddNote implements OnInit {

  private authService = inject(AuthService);
  private router = inject(Router);
  private notificationService = inject(NotificationService);
  private departmentService = inject(DepartmentAdminService)
  showChatbot = true; // Set to true to show the chatbot
  expenseNoteForm: FormGroup;
  isSubmitting = false;
  today: string;
  maxDate: string;
  isDragOverArray: boolean[] = [];
  lineFiles: Map<number, File> = new Map();
  currentEmployeeId: string = '';
  currentDepartmentId: number | null = null;

  // User profile and notifications
  employeeName: string = '';
  notifications: Notification[] = [];
  notificationCount = 0;

  projects: Project[] = [];
  categories: Category[] = [];

  // Currency properties
  currencies: Currency[] = [];
  currentCurrency: Currency | null = null;

  // Store original amounts in base currency (TND) for each line
  private originalAmountsInTND: Map<number, number> = new Map();

  // Flag to prevent conversion loops
  private isUpdatingAmount = false;

  // Fichiers pour l'accord
  accordFile: File | null = null;
  accordFileName: string = '';
  isAccordDragOver: boolean = false;

  // Checkboxes de confirmation
  justificatifsCheckboxes: FormGroup;

  // Mode édition
  editingNoteId: number | null = null;
  existingAccordPath: string | null = null;
  existingFacturePaths: string[] = [];

  // Nouveaux champs pour le brouillon (noms des fichiers)
  draftLineFiles: { index: number, fileName: string, fileType: string }[] = [];
  draftAccordFile: { fileName: string, fileType: string } | null = null;


  // Ajoutez avec les autres propriétés
showSubmitLoading: boolean = false;
submitLoadingMessage: string = 'Analyse IA en cours...';

  // ── Alertes doublons IA ──────────────────────────────────
  duplicateWarnings: {
    filename: string;
    matchedFile: string;
    matchedPath: string;    // ✅ chemin absolu
    confidence: number;
    score: number;
    reason: string;
  }[] = [];

  duplicateAccordWarning: {
    filename: string;
    matchedFile: string;
    matchedPath: string;    // ✅ chemin absolu
    confidence: number;
    score: number;
    reason: string;
  } | null = null;
  isCheckingDuplicate = false;

  isCheckingAccordDuplicate = false;
  private readonly TUNISIA_HOLIDAYS = [
    '01-01', '14-01', '20-03', '09-04', '01-05',
    '25-07', '13-08', '15-10', '17-12'
  ];

  constructor(
    private fb: FormBuilder,
    private keycloak: KeycloakService,
    public ui: UiStateService,
    private expenseApi: ExpenseApiService,
    public categoryService: CategoryService,
    private userApiService: UserApiService,
    private currencyService: CurrencyService,
    private route: ActivatedRoute,

  ) {
    const today = new Date();
    this.today = formatDate(today, 'yyyy-MM-dd', 'en');
    this.maxDate = today.toISOString().split('T')[0];

    // Initialisation des checkboxes de confirmation
    this.justificatifsCheckboxes = this.fb.group({
      accordAdded: [false, Validators.requiredTrue],
      accordReadable: [false, Validators.requiredTrue],
      facturesAdded: [false, Validators.requiredTrue],
      facturesReadable: [false, Validators.requiredTrue]
    });

    this.expenseNoteForm = this.fb.group({
      projectId: ['', Validators.required],
      noteDescription: [''],
      expenseLines: this.fb.array([this.createExpenseLine()]),
      justificatifsConfirmation: this.justificatifsCheckboxes
    });

    this.isDragOverArray = [false];
  }

  async ngOnInit(): Promise<void> {
    await this.loadCurrentUser();
    await this.loadCurrentUserDepartment();
    this.loadProjects();

    // Lire les queryParams pour définir le mode édition
    this.route.queryParams.subscribe(params => {
      const noteId = params['id'];
      if (noteId) {
        this.editingNoteId = +noteId;
      }
    });

    // Charger les catégories avant de restaurer le brouillon
    await this.loadCategories();

    // Restaurer le brouillon uniquement si on n'est pas en mode édition
    if (!this.editingNoteId) {
      this.loadDraft();
    }

    // Si en mode édition, charger la note
    if (this.editingNoteId) {
      this.loadNoteForEdit(this.editingNoteId);
    }

    this.loadMyNotesForNotifications();
  }

  loadDraft() {
    const saved = localStorage.getItem('expenseNoteDraft');
    if (!saved) return;

    try {
      const draft = JSON.parse(saved);

      // 1️⃣ Restaurer les champs principaux de la note
      this.expenseNoteForm.patchValue({
        projectId: draft.formData.projectId,
        noteDescription: draft.formData.noteDescription || ''
      });

      // 2️⃣ Restaurer la map des montants originaux en TND
      if (draft.originalAmountsInTND) {
        draft.originalAmountsInTND.forEach(([index, amount]: [number, number]) => {
          this.originalAmountsInTND.set(index, amount);
        });
      }

      // 3️⃣ Reconstruire les lignes de frais
      while (this.expenseLines.length > 0) {
        this.expenseLines.removeAt(0);
      }

      const linesData = draft.formData.expenseLines || [];
      linesData.forEach((lineData: any, index: number) => {
        const categoryId = lineData.categoryId;
        const lineGroup = this.createExpenseLine(categoryId);

        const patchValues: any = {
          amount: lineData.amount,
          expenseDate: lineData.expenseDate,
          description: lineData.description || ''
        };

        const fields = this.getCategoryFields(categoryId);
        fields.forEach(field => {
          const value = lineData[field.fieldName];
          if (value !== undefined) {
            patchValues[field.fieldName] = value;
          }
        });

        lineGroup.patchValue(patchValues);
        this.expenseLines.push(lineGroup);
      });

      // 4️⃣ Conserver les noms des fichiers pour les afficher
      if (draft.lineFiles) {
        this.draftLineFiles = draft.lineFiles;
      }
      if (draft.accordFile) {
        this.draftAccordFile = draft.accordFile;
      }

      // 5️⃣ Remettre les checkboxes à false (l'utilisateur doit re-confirmer)
      this.justificatifsCheckboxes.patchValue({
        accordAdded: false,
        accordReadable: false,
        facturesAdded: false,
        facturesReadable: false
      });

      this.showInfo('Brouillon chargé. Veuillez re-sélectionner les fichiers.');

    } catch (error) {
      console.error('Erreur lors du chargement du brouillon', error);
      this.showError('Impossible de charger le brouillon (données corrompues).');
      localStorage.removeItem('expenseNoteDraft');
    }
  }

  // ====================
  // UTILITAIRE POUR RÉCUPÉRER LE NOM D'UN FICHIER DU BROUILLON
  // ====================
  getDraftFileName(index: number): string | null {
    const found = this.draftLineFiles.find(item => item.index === index);
    return found ? found.fileName : null;
  }

  // ====================
  // CHARGEMENT NOTE POUR ÉDITION
  // ====================
  loadNoteForEdit(noteId: number): void {
    forkJoin({
      note: this.expenseApi.getExpenseNoteById(noteId),
      lines: this.expenseApi.getExpenseLines(noteId)
    }).subscribe({
      next: ({ note, lines }) => {
        this.expenseNoteForm.patchValue({
          projectId: note.projectId,
          noteDescription: note.noteDescription || ''
        });

        while (this.expenseLines.length > 0) {
          this.expenseLines.removeAt(0);
        }

        lines.forEach((line: any) => {
          const lineGroup = this.createExpenseLine(line.categoryId, line.id);

          const patchValues: any = {
            amount: this.convertFromTNDToCurrent(line.amount),
            expenseDate: line.expenseDate,
            description: line.description || ''
          };

          const fields = this.getCategoryFields(line.categoryId);

          // ✅ Meilleur mapping des champs dynamiques
          fields.forEach(field => {
            // Essayer différentes variantes du nom de champ
            const possibleKeys = [
              field.fieldName,                                   // camelCase
              field.fieldName.toLowerCase(),                     // lowercase
              field.fieldName.replace(/([A-Z])/g, '_$1').toLowerCase(), // snake_case
              field.fieldName.toLowerCase().replace(/[^a-z0-9]/g, '') // sans séparateurs
            ];

            for (const key of possibleKeys) {
              if (line[key] !== undefined) {
                patchValues[field.fieldName] = line[key];
                console.log(`✅ Mappé ${field.fieldName} =`, line[key]);
                break;
              }
            }
          });

          lineGroup.patchValue(patchValues);
          this.expenseLines.push(lineGroup);
          this.originalAmountsInTND.set(this.expenseLines.length - 1, line.amount);
        });

        if (note.accordPath) {
          this.existingAccordPath = note.accordPath;
          this.justificatifsCheckboxes.patchValue({
            accordAdded: true,
            accordReadable: true
          }, { emitEvent: false });
        }

        this.existingFacturePaths = lines
          .map((l: any) => l.justificatifPath)
          .filter((path: string) => path);

        if (this.existingFacturePaths.length > 0) {
          this.justificatifsCheckboxes.patchValue({
            facturesReadable: true
          }, { emitEvent: false });
        }

        this.updateFacturesAddedCheckbox();
      },
      error: (err) => {
        console.error('❌ Erreur chargement note pour édition:', err);
        this.showError('Impossible de charger la note pour modification');
        this.router.navigate(['/Myexpense-notes']);
      }
    });
  }
  // ====================
  // CURRENCY METHODS
  // ====================
  initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencyService.currentCurrency$.subscribe(currency => {
      const oldCurrency = this.currentCurrency;
      this.currentCurrency = currency;

      if (oldCurrency && oldCurrency.code !== currency.code) {
        this.updateAmountsForCurrencyChange();
      }
    });

    if (this.currentEmployeeId) {
      this.currencyService.loadUserPreference(this.currentEmployeeId);
    }
  }

  changeCurrency(currencyCode: string): void {
    this.currencyService.setCurrentCurrency(currencyCode);
    if (this.currentEmployeeId) {
      this.currencyService.saveUserPreference(this.currentEmployeeId, currencyCode);
    }
  }
  convertFromCurrentToTND(amountInCurrent: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND') {
      return amountInCurrent;
    }
    return this.currencyService.convertAmount(amountInCurrent, this.currentCurrency.code, 'TND');
  }

  onAmountInput(lineIndex: number, event: Event): void {
    if (this.isUpdatingAmount) return;

    const input = event.target as HTMLInputElement;
    const displayAmount = parseFloat(input.value);

    if (isNaN(displayAmount)) return;

    const amountInTND = this.convertFromCurrentToTND(displayAmount);
    this.originalAmountsInTND.set(lineIndex, amountInTND);
  }

  updateAmountsForCurrencyChange(): void {
    this.isUpdatingAmount = true;

    this.expenseLines.controls.forEach((line, index) => {
      const lineGroup = line as FormGroup;
      const currentDisplayValue = lineGroup.get('amount')?.value;

      if (currentDisplayValue) {
        let amountInTND = this.originalAmountsInTND.get(index);

        if (!amountInTND) {
          const previousCurrency = this.currentCurrency?.code || 'TND';
          amountInTND = this.currencyService.convertAmount(
            currentDisplayValue,
            previousCurrency,
            'TND'
          );
          this.originalAmountsInTND.set(index, amountInTND);
        }

        let newDisplayAmount = this.convertFromTNDToCurrent(amountInTND);

        if (this.currentCurrency) {
          const factor = Math.pow(10, this.currentCurrency.decimalPlaces);
          newDisplayAmount = Math.round(newDisplayAmount * factor) / factor;
        }

        lineGroup.get('amount')?.setValue(newDisplayAmount, { emitEvent: false });
      }
    });

    this.isUpdatingAmount = false;
  }

  getFormattedAmount(amount: number | null | undefined): string {
    if (amount === null || amount === undefined || amount === 0) {
      return '0.00';
    }

    if (!this.currentCurrency) {
      return amount.toFixed(2);
    }

    return amount.toFixed(this.currentCurrency.decimalPlaces);
  }

  getOriginalAmountInTND(lineIndex: number): number {
    return this.originalAmountsInTND.get(lineIndex) || 0;
  }

  getCategoryPlafondInCurrentCurrency(categoryId: number): number {
    const plafondInTND = this.getCategoryPlafond(categoryId);
    return this.convertFromTNDToCurrent(plafondInTND);
  }

  getDisplayAmountInCurrentCurrency(displayAmount: number, lineIndex: number): number {
    const amountInTND = this.originalAmountsInTND.get(lineIndex);
    if (amountInTND) {
      return this.convertFromTNDToCurrent(amountInTND);
    }
    return displayAmount;
  }

  calculateTotalAmountInCurrentCurrency(): number {
    let total = 0;
    this.expenseLines.controls.forEach((line, index) => {
      const lineGroup = line as FormGroup;
      const displayAmount = lineGroup.get('amount')?.value;

      if (displayAmount) {
        const amountInCurrent = this.getDisplayAmountInCurrentCurrency(displayAmount, index);
        total += amountInCurrent;
      }
    });
    return total;
  }

  calculateTotalAmountInTND(): number {
    let total = 0;
    this.expenseLines.controls.forEach((line, index) => {
      const lineGroup = line as FormGroup;
      const displayAmount = lineGroup.get('amount')?.value;

      if (displayAmount) {
        let amountInTND = this.originalAmountsInTND.get(index);
        if (!amountInTND) {
          amountInTND = this.convertFromCurrentToTND(displayAmount);
          this.originalAmountsInTND.set(index, amountInTND);
        }
        total += amountInTND;
      }
    });
    return total;
  }

  // ====================
  // VALIDATION DATES
  // ====================
  private isWeekend(date: Date): boolean {
    const day = date.getDay();
    return day === 0 || day === 6;
  }

  private isTunisianHoliday(date: Date): boolean {
    const formatted = formatDate(date, 'dd-MM', 'en');
    return this.TUNISIA_HOLIDAYS.includes(formatted);
  }

  private isForbiddenExpenseDate(dateStr: string): string | null {
    const date = new Date(dateStr);
    if (this.isWeekend(date)) return 'Les dépenses ne sont pas autorisées le week-end';
    if (this.isTunisianHoliday(date)) return 'Les dépenses ne sont pas autorisées pendant les jours fériés';
    return null;
  }

  expenseDateValidator = (control: AbstractControl): ValidationErrors | null => {
    if (!control.value) return null;
    const errorMessage = this.isForbiddenExpenseDate(control.value);
    return errorMessage ? { forbiddenDate: errorMessage } : null;
  };

  startDateValidator = (control: AbstractControl): ValidationErrors | null => {
    if (!control.value) return null;
    const errorMessage = this.isForbiddenExpenseDate(control.value);
    return errorMessage ? { forbiddenDate: errorMessage } : null;
  };

  endDateValidator = (control: AbstractControl): ValidationErrors | null => {
    if (!control.value) return null;
    const errorMessage = this.isForbiddenExpenseDate(control.value);
    return errorMessage ? { forbiddenDate: errorMessage } : null;
  };

  dateRangeValidator = (control: AbstractControl): ValidationErrors | null => {
    if (!(control instanceof FormGroup)) return null;

    const group = control as FormGroup;

    let startDateField: string | null = null;
    let endDateField: string | null = null;

    Object.keys(group.controls).forEach(key => {
      const lowerKey = key.toLowerCase();
      if (lowerKey.includes('debut') || lowerKey.includes('depart') ||
        lowerKey.includes('arrivee') || lowerKey.includes('start')) {
        startDateField = key;
      }
      if (lowerKey.includes('fin') || lowerKey.includes('retour') ||
        lowerKey.includes('end')) {
        endDateField = key;
      }
    });

    if (!startDateField || !endDateField) return null;

    const startDate = group.get(startDateField)?.value;
    const endDate = group.get(endDateField)?.value;

    if (startDate && endDate) {
      if (new Date(endDate) < new Date(startDate)) {
        return { dateRangeInvalid: 'La date de fin doit être postérieure à la date de début' };
      }
    }

    return null;
  };

  // ====================
  // USER PROFILE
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

      this.initializeCurrency();
    } catch {
      this.currentEmployeeId = 'unknown';
      this.employeeName = 'Utilisateur';
      this.initializeCurrency();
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
        const notesWithExpenseLines$ = notes.map(note =>
          this.expenseApi.getExpenseLines(note.id!).pipe(
            catchError(() => of([])),
            map((lines: any[]) => ({ ...note, expenseLines: lines }))
          )
        );
        forkJoin(notesWithExpenseLines$).subscribe({
          next: (notesWithLines) => {
            this.notifications = this.notificationService.generateExpenseNotifications(
              notesWithLines, this.currentEmployeeId
            );
            this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.currentEmployeeId);
          },
          error: () => {
            this.notifications = this.notificationService.generateExpenseNotifications(notes, this.currentEmployeeId);
            this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.currentEmployeeId);
          }
        });
      },
      error: () => {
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
    console.log('📡 Chargement des projets assignés à l’employé...');

    this.expenseApi.getProjects().subscribe({
      next: (data: any[]) => {
        this.projects = data
          .filter(project =>
            project.status?.toUpperCase() === 'ACTIF'
          )
          .map(({ id, name, code }) => ({ id, name, code }));

        console.log('✅ Projets assignés chargés:', this.projects.length);
      },
      error: (err) => {
        console.error('❌ Erreur chargement projets:', err);
        this.projects = [];
      }
    });
  }

  loadCategories(): Promise<void> {
    return new Promise((resolve) => {
      const observable = this.editingNoteId
        ? this.categoryService.getAllCategories()
        : this.categoryService.getActiveCategoriesForEmployees();

      observable.subscribe({
        next: (data) => {
          this.categories = data;
          console.log('✅ Catégories chargées:', this.categories.length);
          resolve();
        },
        error: (err) => {
          console.error('❌ Erreur chargement catégories:', err);
          resolve();
        }
      });
    });
  }

  getCategoryFields(categoryId: number): CategoryField[] {
    if (!categoryId) return [];
    const category = this.categories.find(c => c.id === +categoryId);
    if (!category?.fields) return [];
    return [...category.fields].sort((a, b) => a.displayOrder - b.displayOrder);
  }

  // ====================
  // GESTION DÉPARTEMENT
  // ====================
  async loadCurrentUserDepartment(): Promise<void> {
    this.currentDepartmentId = this.authService.getDepartmentId();

    if (this.currentDepartmentId) {
      console.log('✅ Département utilisateur:', this.currentDepartmentId);
    } else {
      console.warn('⚠️ Aucun département trouvé dans AuthService');
      await this.loadCurrentUserDepartmentAsync();
    }
  }

  async loadCurrentUserDepartmentAsync(): Promise<void> {
    const storedDeptId = localStorage.getItem('departmentId');
    if (storedDeptId) {
      this.currentDepartmentId = parseInt(storedDeptId, 10);
      return;
    }

    if (!this.currentEmployeeId || this.currentEmployeeId === 'unknown') {
      return;
    }

    try {
      const userData = await this.userApiService.getUserById(this.currentEmployeeId).toPromise();
      const departmentId = (userData as any).departmentId || (userData as any).department?.id;

      if (departmentId) {
        this.currentDepartmentId = departmentId;
        localStorage.setItem('departmentId', departmentId.toString());
      }
    } catch (error) {
      console.error('❌ Erreur récupération département:', error);
    }
  }

  // ====================
  // FONCTIONS UTILITAIRES
  // ====================
  private showSuccess(message: string): void { alert(`✅ ${message}`); }
  private showError(message: string): void { alert(`❌ ${message}`); }
  private showInfo(message: string): void { alert(`ℹ️ ${message}`); }

  // ====================
  // FORM METHODS
  // ====================
  get expenseLines(): FormArray {
    return this.expenseNoteForm.get('expenseLines') as FormArray;
  }

  get justificatifsConfirmation(): FormGroup {
    return this.expenseNoteForm.get('justificatifsConfirmation') as FormGroup;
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

  private getDateValidatorForField(fieldName: string, fieldType: string): any {
    if (fieldType !== 'DATE') return [];

    const lowerFieldName = fieldName.toLowerCase();

    if (lowerFieldName.includes('debut') || lowerFieldName.includes('arrivee') ||
      lowerFieldName.includes('depart') || lowerFieldName.includes('start')) {
      return this.startDateValidator;
    }

    if (lowerFieldName.includes('fin') || lowerFieldName.includes('retour') ||
      lowerFieldName.includes('end')) {
      return this.endDateValidator;
    }

    return this.expenseDateValidator;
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
      this.originalAmountsInTND.delete(index);
      // Décocher la case de lisibilité (car modification)
      this.justificatifsCheckboxes.patchValue({ facturesReadable: false }, { emitEvent: false });
    }
  }

  setupCategoryListener(lineIndex: number): void {
    const line = this.expenseLines.at(lineIndex);
    if (line) {
      line.get('categoryId')?.valueChanges.subscribe(categoryId => {
        if (categoryId) {
          this.onCategoryChange(lineIndex);
        }
      });
    }
  }

  onCategoryChange(lineIndex: number): void {
    const line = this.expenseLines.at(lineIndex) as FormGroup;
    const categoryId = line.get('categoryId')?.value;
    if (!categoryId) return;

    const fields = this.getCategoryFields(categoryId);
    const currentValues = { ...line.value };

    Object.keys(line.controls).forEach(key => {
      if (!['categoryId', 'amount', 'expenseDate', 'description'].includes(key)) {
        line.removeControl(key);
      }
    });

    fields.forEach(field => {
      const validators = [];
      if (field.required) {
        validators.push(Validators.required);
      }

      if (field.fieldType === 'DATE') {
        const dateValidator = this.getDateValidatorForField(field.fieldName, field.fieldType);
        if (dateValidator) {
          validators.push(dateValidator);
        }
      }

      if (field.fieldType === 'NUMBER') {
        validators.push(Validators.min(0));
      }

      line.addControl(
        field.fieldName,
        this.fb.control(currentValues[field.fieldName] || null, validators)
      );
    });

    const hasStartDate = fields.some(f =>
      f.fieldType === 'DATE' &&
      (f.fieldName.toLowerCase().includes('debut') ||
        f.fieldName.toLowerCase().includes('depart') ||
        f.fieldName.toLowerCase().includes('arrivee') ||
        f.fieldName.toLowerCase().includes('start'))
    );
    const hasEndDate = fields.some(f =>
      f.fieldType === 'DATE' &&
      (f.fieldName.toLowerCase().includes('fin') ||
        f.fieldName.toLowerCase().includes('retour') ||
        f.fieldName.toLowerCase().includes('end'))
    );

    if (hasStartDate && hasEndDate) {
      line.setValidators(this.dateRangeValidator);
    } else {
      line.setValidators(null);
    }

    line.updateValueAndValidity({ emitEvent: true });

    setTimeout(() => {
      Object.keys(currentValues).forEach(key => {
        const control = line.get(key);
        if (control && currentValues[key] !== null && currentValues[key] !== undefined && currentValues[key] !== '') {
          control.markAsTouched();
        }
      });
    });
  }

  createExpenseLine(categoryId?: number, existingId?: number): FormGroup {
    const groupConfig: any = {
      id: [existingId || null],
      categoryId: [categoryId || '', Validators.required],
      amount: ['', [Validators.required, Validators.min(0.01)]],
      expenseDate: [this.today, [Validators.required, this.expenseDateValidator]],
      description: ['', [Validators.required]]
    };

    if (categoryId) {
      const fields = this.getCategoryFields(categoryId);
      fields.forEach(field => {
        const validators = [];
        if (field.required) {
          validators.push(Validators.required);
        }

        if (field.fieldType === 'DATE') {
          const dateValidator = this.getDateValidatorForField(field.fieldName, field.fieldType);
          if (dateValidator) {
            validators.push(dateValidator);
          }
        }

        if (field.fieldType === 'NUMBER') {
          validators.push(Validators.min(0));
        }

        groupConfig[field.fieldName] = [null, validators];
      });

      const hasStartDate = fields.some(f =>
        f.fieldType === 'DATE' &&
        (f.fieldName.toLowerCase().includes('debut') ||
          f.fieldName.toLowerCase().includes('depart') ||
          f.fieldName.toLowerCase().includes('arrivee') ||
          f.fieldName.toLowerCase().includes('start'))
      );
      const hasEndDate = fields.some(f =>
        f.fieldType === 'DATE' &&
        (f.fieldName.toLowerCase().includes('fin') ||
          f.fieldName.toLowerCase().includes('retour') ||
          f.fieldName.toLowerCase().includes('end'))
      );

      if (hasStartDate && hasEndDate) {
        groupConfig.validator = this.dateRangeValidator;
      }
    }

    const group = this.fb.group(groupConfig);

    setTimeout(() => {
      const index = this.expenseLines.length - 1;
      this.setupCategoryListener(index);
    });

    return group;
  }

  // ====================
  // FILE METHODS FOR LINES
  // ====================
  getLineFile(index: number): File | null {
    return this.lineFiles.get(index) || null;
  }

  /*  removeLineFile(index: number): void {
      this.lineFiles.delete(index);
      this.updateFacturesAddedCheckbox();
      // Décocher la case de lisibilité (car modification)
      this.justificatifsCheckboxes.patchValue({ facturesReadable: false }, { emitEvent: false });
    }*/
  removeLineFile(index: number): void {
    const file = this.lineFiles.get(index);

    // Supprimer le warning IA associé si existant
    if (file) {
      this.duplicateWarnings = this.duplicateWarnings.filter(
        w => w.filename !== file.name
      );
    }

    this.lineFiles.delete(index);
    this.updateFacturesAddedCheckbox();
    this.justificatifsCheckboxes.patchValue(
      { facturesReadable: false }, { emitEvent: false }
    );
  }

  private updateFacturesAddedCheckbox(): void {
    const allFacturesPresent = this.expenseLines.controls.every((_, index) => {
      return this.lineFiles.has(index) || (this.editingNoteId && this.existingFacturePaths[index]);
    });
    this.justificatifsCheckboxes.patchValue({
      facturesAdded: allFacturesPresent
    }, { emitEvent: false });
  }

  formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  getFileIcon(fileType: string): string {
    if (fileType.includes('pdf')) return 'bi-file-earmark-pdf text-danger';
    if (fileType.includes('image')) return 'bi-file-earmark-image text-success';
    if (fileType.includes('word') || fileType.includes('document')) return 'bi-file-earmark-word text-primary';
    if (fileType.includes('excel') || fileType.includes('spreadsheet')) return 'bi-file-earmark-excel text-success';
    return 'bi-file-earmark text-secondary';
  }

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

  onFileSelected(event: Event, lineIndex: number): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      this.validateAndAddFile(file, lineIndex);
    }
  }

  /*private validateAndAddFile(file: File, lineIndex: number): void {
    const maxSize = 10 * 1024 * 1024;
    const validTypes = [
      'application/pdf', 'image/jpeg', 'image/jpg', 'image/png',
      'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];
    if (file.size > maxSize) {
      this.showError('Fichier trop volumineux. Taille max: 10MB');
      return;
    }
    if (!validTypes.includes(file.type)) {
      this.showError('Type de fichier non supporté. Formats acceptés: PDF, JPEG, PNG, DOC, DOCX');
      return;
    }
    this.lineFiles.set(lineIndex, file);
    this.updateFacturesAddedCheckbox();
    // Décocher la case de lisibilité (car nouveau fichier)
    this.justificatifsCheckboxes.patchValue({ facturesReadable: false }, { emitEvent: false });
  }
*/

  private validateAndAddFile(file: File, lineIndex: number): void {
    const maxSize = 10 * 1024 * 1024;
    const validTypes = [
      'application/pdf', 'image/jpeg', 'image/jpg', 'image/png',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];

    if (file.size > maxSize) {
      this.showError('Fichier trop volumineux. Taille max: 10MB');
      return;
    }
    if (!validTypes.includes(file.type)) {
      this.showError('Type de fichier non supporté. Formats acceptés: PDF, JPEG, PNG, DOC, DOCX');
      return;
    }

    // ✅ Supprimer le warning de l'ANCIEN fichier à cette ligne
    const oldFile = this.lineFiles.get(lineIndex);
    if (oldFile) {
      this.duplicateWarnings = this.duplicateWarnings.filter(
        w => w.filename !== oldFile.name
      );
    }

    // Ajouter le nouveau fichier
    this.lineFiles.set(lineIndex, file);
    this.updateFacturesAddedCheckbox();
    this.justificatifsCheckboxes.patchValue(
      { facturesReadable: false }, { emitEvent: false }
    );

    // Lancer la vérification IA pour le nouveau fichier
    this.checkDuplicateIA(file, lineIndex);
    // ✅ NOUVEAU — Lancer l'extraction automatique des champs
    // this.extractAndFillFields(file, lineIndex);

  }



  private checkDuplicateIA(file: File, lineIndex: number): void {
    this.isCheckingDuplicate = true;

    const oldFile = this.lineFiles.get(lineIndex);
    if (oldFile) {
      this.duplicateWarnings = this.duplicateWarnings.filter(
        w => w.filename !== oldFile.name
      );
    }

    this.expenseApi.checkDuplicateWithAI(file).subscribe({
      next: (result: any) => {
        this.isCheckingDuplicate = false;
        console.log('🤖 [IA] Résultat brut JSON:', JSON.stringify(result));

        const isDuplicate = result?.duplicate === true || result?.isDuplicate === true;
        const rawScore = result?.score;
        const score = (typeof rawScore === 'number' && !isNaN(rawScore)) ? rawScore : 0.0;

        const matchedFile = result?.matchedFile || result?.file || 'fichier inconnu';
        const matchedPath = result?.matchedPath || result?.path || matchedFile; // ✅ chemin absolu

        if (isDuplicate) {
          this.duplicateWarnings.push({
            filename: file.name,
            matchedFile: matchedFile,
            matchedPath: matchedPath,   // ✅ chemin absolu
            confidence: score,
            score: score,
            reason: score >= 1
              ? 'Fichier identique — déjà soumis précédemment'
              : `Score de similarité: ${(score * 100).toFixed(1)}%`
          });
          console.warn(`⚠️ DOUBLON: ${file.name} | score=${score} | path=${matchedPath}`);
        }
      },
      error: (err) => {
        this.isCheckingDuplicate = false;
        console.warn('⚠️ Service IA indisponible:', err.message);
      }
    });
  }


  // ====================
  // MÉTHODES POUR L'ACCORD
  // ====================
  onAccordDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isAccordDragOver = true;
  }

  onAccordDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isAccordDragOver = false;
  }

  onAccordDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isAccordDragOver = false;

    if (event.dataTransfer?.files.length) {
      const file = event.dataTransfer.files[0];
      this.validateAndAddAccordFile(file);
    }
  }

  onAccordFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      this.validateAndAddAccordFile(file);
    }
  }

  private validateAndAddAccordFile(file: File): void {
    const maxSize = 10 * 1024 * 1024;
    const validTypes = [
      'application/pdf', 'image/jpeg', 'image/jpg', 'image/png',
      'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];

    if (file.size > maxSize) {
      this.showError('Le fichier est trop volumineux. Taille max: 10MB');
      return;
    }

    if (!validTypes.includes(file.type)) {
      this.showError('Type de fichier non supporté. Formats acceptés: PDF, JPEG, PNG, DOC, DOCX');
      return;
    }
    // Supprimer l'ancien warning IA pour l'accord
    this.duplicateAccordWarning = null;

    this.accordFile = file;
    this.accordFileName = file.name;
    this.justificatifsCheckboxes.patchValue({
      accordAdded: true,
      accordReadable: false
    });

    this.checkDuplicateAccordIA(file);

  }
  private checkDuplicateAccordIA(file: File): void {
    this.isCheckingAccordDuplicate = true;
    this.duplicateAccordWarning = null;

    this.expenseApi.checkDuplicateWithAI(file).subscribe({
      next: (result: any) => {
        this.isCheckingAccordDuplicate = false;
        console.log('🤖 [IA] Résultat accord brut JSON:', JSON.stringify(result));

        const isDuplicate = result?.duplicate === true || result?.isDuplicate === true;
        const rawScore = result?.score;
        const score = (typeof rawScore === 'number' && !isNaN(rawScore)) ? rawScore : 0.0;
        const matchedFile = result?.matchedFile || result?.file || 'fichier inconnu';
        const matchedPath = result?.matchedPath || result?.path || matchedFile; // ✅

        if (isDuplicate) {
          this.duplicateAccordWarning = {
            filename: file.name,
            matchedFile: matchedFile,
            matchedPath: matchedPath,   // ✅ chemin absolu
            confidence: score,
            score: score,
            reason: score >= 1
              ? 'Fichier identique — déjà soumis précédemment'
              : `Score de similarité: ${(score * 100).toFixed(1)}%`
          };
          console.warn(`⚠️ DOUBLON accord: ${file.name} | path=${matchedPath}`);
        }
      },
      error: (err) => {
        this.isCheckingAccordDuplicate = false;
        console.warn('⚠️ Service IA indisponible accord:', err.message);
      }
    });
  }


  removeAccordFile(): void {
    this.accordFile = null;
    this.accordFileName = '';
    this.justificatifsCheckboxes.patchValue({
      accordAdded: false,
      accordReadable: false
    });
  }

  // ====================
  // ACTION METHODS
  // ====================
  onCancel(): void {
    if (confirm('Voulez-vous vraiment annuler ? Toutes les modifications non sauvegardées seront perdues.')) {
      localStorage.removeItem('expenseNoteDraft');
      this.router.navigate(['/Myexpense-notes']);
    }
  }

  onSaveDraft(): void {
    const draftData = {
      formData: this.expenseNoteForm.value,
      lineFiles: Array.from(this.lineFiles.entries()).map(([index, file]) => ({
        index,
        fileName: file.name,
        fileType: file.type
      })),
      accordFile: this.accordFile ? {
        fileName: this.accordFile.name,
        fileType: this.accordFile.type
      } : null,
      originalAmountsInTND: Array.from(this.originalAmountsInTND.entries()),
      savedAt: new Date().toISOString()
    };
    localStorage.setItem('expenseNoteDraft', JSON.stringify(draftData));
    this.showSuccess('Brouillon sauvegardé !');
  }

  // ====================
  // CALCULS ET VALIDATIONS
  // ====================
  calculateTotalAmount(): number {
    return this.calculateTotalAmountInTND();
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

    const amountInTND = this.originalAmountsInTND.get(lineIndex) || this.convertFromCurrentToTND(amount);
    const plafondInTND = this.getCategoryPlafond(categoryId);

    return amountInTND > plafondInTND;
  }

  isLineValid(lineIndex: number): boolean {
    const line = this.expenseLines.at(lineIndex);
    if (!line || !line.valid) return false;

    const categoryId = line.get('categoryId')?.value;
    if (!categoryId) return false;

    const fields = this.getCategoryFields(categoryId);

    for (const field of fields) {
      if (field.required) {
        const value = line.get(field.fieldName)?.value;
        if (!value || value.toString().trim() === '') {
          return false;
        }
      }
    }

    return true;
  }

  isAllJustificatifsPresent(): boolean {
    return this.expenseLines.controls.every((_, index) => {
      return this.lineFiles.has(index) || (this.editingNoteId && this.existingFacturePaths[index]);
    });
  }

  getCheckedConfirmationsCount(): number {
    let count = 0;
    const controls = this.justificatifsCheckboxes.controls;

    if (controls['accordAdded']?.value) count++;
    if (controls['accordReadable']?.value) count++;
    if (controls['facturesAdded']?.value) count++;
    if (controls['facturesReadable']?.value) count++;

    return count;
  }

  get areConfirmationsChecked(): boolean {
    return this.justificatifsCheckboxes.valid;
  }

  get isFormValid(): boolean {
    const noteValid = this.expenseNoteForm.valid;
    const allFilesPresent = this.isAllJustificatifsPresent();
    const allLinesValid = this.expenseLines.controls.every((_, index) => this.isLineValid(index));
    const accordOk = this.editingNoteId ? true : this.accordFile !== null;
    const confirmationsChecked = this.areConfirmationsChecked;

    return noteValid && allFilesPresent && allLinesValid && accordOk && confirmationsChecked;
  }


  /*async onSubmit(): Promise<void> {
    console.log('Début de la soumission...');
    console.log('Employee ID utilisé:', this.getEmployeeId());

    this.markAllFormGroupsTouched(this.expenseNoteForm);

    if (!this.isAllJustificatifsPresent()) {
      this.showError('Veuillez ajouter un justificatif pour chaque ligne de frais');
      return;
    }

    if (!this.editingNoteId && !this.accordFile) {
      this.showError('Veuillez ajouter l\'accord de la société');
      return;
    }

    if (!this.areConfirmationsChecked) {
      this.showError('Veuillez cocher toutes les cases de confirmation');
      return;
    }

    if (!this.expenseNoteForm.valid) {
      this.showError('Veuillez corriger les erreurs dans le formulaire');
      return;
    }

    // ✅ Vérification doublons AVANT isSubmitting
    if (this.duplicateWarnings.length > 0 || this.duplicateAccordWarning) {
      const lineWarnings = this.duplicateWarnings.map(w =>
        `• ${w.filename}\n  → Similaire à: "${w.matchedFile}"\n  → Confiance: ${Math.round(w.confidence * 100)}%\n  → ${w.reason}`
      );

      const accordWarning = this.duplicateAccordWarning
        ? [`• ${this.duplicateAccordWarning.filename} (Accord)\n  → Similaire à: "${this.duplicateAccordWarning.matchedFile}"\n  → Confiance: ${Math.round(this.duplicateAccordWarning.confidence * 100)}%`]
        : [];

      const allWarnings = [...lineWarnings, ...accordWarning].join('\n\n');


    }

    // ✅ isSubmitting = true UNE SEULE FOIS ici
    this.isSubmitting = true;

    try {
      const formData = this.prepareFormDataForBackend();

      let request;
      if (this.editingNoteId) {
        request = this.expenseApi.updateExpenseNoteWithFiles(
          this.editingNoteId,
          this.currentEmployeeId,
          formData
        );
      } else {
        request = this.expenseApi.submitExpenseNoteWithFiles(formData);
      }

      request.subscribe({
        next: (response: any) => {
          this.isSubmitting = false;

          // ✅ Sauvegarder les doublons en base après soumission réussie
          const noteId = response?.id || this.editingNoteId;
          if (noteId && (this.duplicateWarnings.length > 0 || this.duplicateAccordWarning)) {
            this.saveDuplicatesToBackend(noteId);
          }

          this.showSuccess(
            this.editingNoteId
              ? '✅ Note modifiée avec succès!'
              : '✅ Note de frais soumise avec succès!'
          );
          this.resetForm();
          this.loadMyNotesForNotifications();
          localStorage.removeItem('expenseNoteDraft');
          this.router.navigate(['/Myexpense-notes']);
        },
        error: (err) => {
          this.isSubmitting = false;
          console.error('Erreur lors de la soumission:', err);
          let errorMessage = 'Erreur lors de la soumission de la note';
          if (err.error?.message) errorMessage = err.error.message;
          else if (err.status === 413) errorMessage = 'La taille totale des fichiers dépasse la limite autorisée';
          else if (err.status === 415) errorMessage = 'Format de fichier non supporté';
          else if (err.status === 400) errorMessage = 'Données invalides: ' + (err.error || 'Vérifiez tous les champs');
          else if (err.status === 0) errorMessage = 'Impossible de se connecter au serveur backend';
          this.showError(errorMessage);
        }
      });
    } catch (error) {
      this.isSubmitting = false;
      console.error('Erreur lors de la préparation des données:', error);
      this.showError('Erreur lors de la préparation des données');
    }
  }

*/
  async onSubmit(): Promise<void> {
    this.showSubmitLoading = true;
  this.submitLoadingMessage = 'Préparation des données...';
    console.log('Début de la soumission...');
    console.log('Employee ID utilisé:', this.getEmployeeId());

    this.markAllFormGroupsTouched(this.expenseNoteForm);

    if (!this.isAllJustificatifsPresent()) {
      this.showError('Veuillez ajouter un justificatif pour chaque ligne de frais');
      return;
    }

    if (!this.editingNoteId && !this.accordFile) {
      this.showError('Veuillez ajouter l\'accord de la société');
      return;
    }

    if (!this.areConfirmationsChecked) {
      this.showError('Veuillez cocher toutes les cases de confirmation');
      return;
    }

    if (!this.expenseNoteForm.valid) {
      this.showError('Veuillez corriger les erreurs dans le formulaire');
      return;
    }
      this.submitLoadingMessage = 'Vérification des doublons...';

    // ✅ Vérification doublons
    if (this.duplicateWarnings.length > 0 || this.duplicateAccordWarning) {
      const lineWarnings = this.duplicateWarnings.map(w =>
        `• ${w.filename}\n  → Similaire à: "${w.matchedFile}"\n  → Confiance: ${Math.round(w.confidence * 100)}%\n  → ${w.reason}`
      );

      const accordWarning = this.duplicateAccordWarning
        ? [`• ${this.duplicateAccordWarning.filename} (Accord)\n  → Similaire à: "${this.duplicateAccordWarning.matchedFile}"\n  → Confiance: ${Math.round(this.duplicateAccordWarning.confidence * 100)}%`]
        : [];

      const allWarnings = [...lineWarnings, ...accordWarning].join('\n\n');
    }

    // ✅ ================== LANCER L'ANALYSE IA AVANT SOUMISSION ==================
    this.isSubmitting = true;

    try {
      // Exécuter l'analyse IA avant la soumission
      console.log('🤖 Lancement de l\'analyse IA avant soumission...');
      let analysisResult = null;

      if (this.accordFile || this.existingAccordPath) {
        const accordFile = this.accordFile || await this.fetchExistingAccordFile();
        if (accordFile) {
          const projectDepartment = await this.getSelectedProjectDepartment();
          const formData = {
            employeeId: this.currentEmployeeId,
            employeeName: this.employeeName,
            employeeMatricule: localStorage.getItem('employeeMatricule') || 'Non renseigné',
            projectId: this.expenseNoteForm.get('projectId')?.value,
            projectName: this.getSelectedProjectName(),
            projectDepartment: projectDepartment,
            noteDescription: this.expenseNoteForm.get('noteDescription')?.value || '',
            expenseDates: this.getAllExpenseDates(),
            expenseLines: this.getExpenseLinesDetails()
          };

          // Appel à l'API d'analyse
          analysisResult = await this.expenseApi.compareAccordWithFormFull(accordFile, formData).toPromise();
          this.iaAnalysis = analysisResult; // ✅ IMPORTANT
          console.log('✅ Analyse IA terminée:', analysisResult);
        }
      }

          this.submitLoadingMessage = 'Envoi des données...';

      // Préparer les données pour le backend (avec l'analyse incluse)
      const formData = this.prepareFormDataForBackend();

      
      let request;
      if (this.editingNoteId) {
        request = this.expenseApi.updateExpenseNoteWithFiles(
          this.editingNoteId,
          this.currentEmployeeId,
          formData
        );
      } else {
        request = this.expenseApi.submitExpenseNoteWithFiles(formData);
      }

      request.subscribe({
        next: (response: any) => {
          this.showSubmitLoading = false;
          this.isSubmitting = false;

          // Sauvegarder les doublons
          const noteId = response?.id || this.editingNoteId;
          if (noteId && (this.duplicateWarnings.length > 0 || this.duplicateAccordWarning)) {
            this.saveDuplicatesToBackend(noteId);
          }

          this.showSuccess(
            this.editingNoteId
              ? '✅ Note modifiée avec succès!'
              : '✅ Note de frais soumise avec succès!'
          );
          this.resetForm();
          this.loadMyNotesForNotifications();
          localStorage.removeItem('expenseNoteDraft');
          this.router.navigate(['/Myexpense-notes']);
        },
        error: (err) => {
          this.showSubmitLoading = false;
          this.isSubmitting = false;
          console.error('Erreur lors de la soumission:', err);
          let errorMessage = 'Erreur lors de la soumission de la note';
          if (err.error?.message) errorMessage = err.error.message;
          else if (err.status === 413) errorMessage = 'La taille totale des fichiers dépasse la limite autorisée';
          else if (err.status === 415) errorMessage = 'Format de fichier non supporté';
          else if (err.status === 400) errorMessage = 'Données invalides: ' + (err.error || 'Vérifiez tous les champs');
          else if (err.status === 0) errorMessage = 'Impossible de se connecter au serveur backend';
          this.showError(errorMessage);
        }
      });
    } catch (error) {
      this.showSubmitLoading = false;
      this.isSubmitting = false;
      console.error('Erreur lors de l\'analyse ou de la soumission:', error);
      this.showError('Erreur lors de l\'analyse IA ou de la soumission');
    }
  }

  // ✅ Sauvegarder les doublons détectés en base après soumission
  private saveDuplicatesToBackend(noteId: number): void {
    if (this.duplicateWarnings.length === 0 && !this.duplicateAccordWarning) return;

    // ✅ Fetcher les lignes réelles pour avoir leurs IDs et justificatifPath complets
    this.expenseApi.getExpenseLines(noteId).subscribe({
      next: (lines: any[]) => {
        const duplicatesToSave: {
          expenseLineId: number | null;
          uploadedFile: string;
          duplicateFile: string;
          similarity: number;
        }[] = [];

        // ── Doublons des justificatifs de lignes ─────────────
        this.duplicateWarnings.forEach((warning, index) => {
          const line = lines[index];

          // ✅ Utiliser le justificatifPath complet stocké en base
          // Format: "factures/filename.png" — même format que dans expense_lines
          const uploadedFilePath = line?.justificatifPath || warning.filename;

          duplicatesToSave.push({
            expenseLineId: line?.id || null,   // ✅ ID réel de la ligne
            uploadedFile: uploadedFilePath,     // ✅ chemin complet
            duplicateFile: warning.matchedPath,  // ✅ chemin absolu
            similarity: warning.score           // ✅ score du service IA
          });

          console.log(`📝 Ligne ${index}: lineId=${line?.id}, path=${uploadedFilePath}, score=${warning.score}`);
        });

        // ── Doublon de l'accord ──────────────────────────────
        if (this.duplicateAccordWarning) {
          // Pour l'accord, récupérer le path depuis la note
          this.expenseApi.getExpenseNoteById(noteId).subscribe({
            next: (note: any) => {
              // ✅ accordPath stocké en base: "accords/filename.png"
              const accordPath = note?.accordPath || this.accordFile?.name
                || this.duplicateAccordWarning!.filename;

              duplicatesToSave.push({
                expenseLineId: null,            // ✅ null pour l'accord
                uploadedFile: accordPath,        // ✅ chemin complet
                duplicateFile: this.duplicateAccordWarning!.matchedPath,  // ✅ chemin absolu
                similarity: this.duplicateAccordWarning!.score  // ✅ score IA
              });

              this.callSaveDuplicatesApi(noteId, duplicatesToSave);
            },
            error: () => {
              // Fallback sans le path de l'accord
              duplicatesToSave.push({
                expenseLineId: null,
                uploadedFile: this.accordFile?.name || this.duplicateAccordWarning!.filename,
                duplicateFile: this.duplicateAccordWarning!.matchedFile,
                similarity: this.duplicateAccordWarning!.score
              });
              this.callSaveDuplicatesApi(noteId, duplicatesToSave);
            }
          });
        } else {
          this.callSaveDuplicatesApi(noteId, duplicatesToSave);
        }
      },
      error: (err) => {
        console.warn('⚠️ Impossible de récupérer les lignes pour sauvegarder doublons:', err);
      }
    });
  }

  // ✅ Méthode utilitaire pour appeler l'API de sauvegarde
  private callSaveDuplicatesApi(noteId: number, duplicates: any[]): void {
    if (duplicates.length === 0) return;
    // ✅ Log pour vérifier les valeurs AVANT envoi
    console.log('📤 Doublons à sauvegarder:');
    duplicates.forEach((d, i) => {
      console.log(`  [${i}] lineId=${d.expenseLineId} | similarity=${d.similarity} | type=${typeof d.similarity} | file=${d.uploadedFile}`);
    });

    this.expenseApi.saveDuplicates(noteId, duplicates).subscribe({
      next: (res) => {
        console.log(`✅ ${res.saved} doublon(s) sauvegardé(s) en base pour note #${noteId}`);
        duplicates.forEach(d => {
          console.log(`  → lineId=${d.expenseLineId}, file=${d.uploadedFile}, score=${d.similarity}`);
        });
      },
      error: (err) => console.warn('⚠️ Erreur sauvegarde doublons:', err)
    });
  }

  private prepareFormDataForBackend(): FormData {
    const formData = new FormData();

    const note: ExpenseNote = {
      employeeId: this.currentEmployeeId,
      projectId: +this.expenseNoteForm.get('projectId')?.value,
      status: ExpenseStatus.EN_ATTENTE,
      totalAmount: this.calculateTotalAmountInTND(),
      noteDescription: this.expenseNoteForm.get('noteDescription')?.value || '',
aiAnalysisResult: this.iaAnalysis ? JSON.stringify(this.iaAnalysis) : undefined
    };

    const lines = this.expenseLines.controls.map((l: AbstractControl, index) => {
      const line = l as FormGroup;
      const categoryId = +line.get('categoryId')?.value;
      const fields = this.getCategoryFields(categoryId);

      let amountInTND = this.originalAmountsInTND.get(index);
      if (!amountInTND) {
        const displayAmount = line.get('amount')?.value;
        amountInTND = this.convertFromCurrentToTND(displayAmount);
        this.originalAmountsInTND.set(index, amountInTND);
      }

      const lineData: any = {
        id: line.get('id')?.value,
        categoryId: categoryId,
        amount: amountInTND,
        expenseDate: line.get('expenseDate')?.value,
        description: line.get('description')?.value || '',
        originalCurrency: this.currentCurrency?.code || 'TND'
      };

      fields.forEach(field => {
        const value = line.get(field.fieldName)?.value;
        console.log(`Ligne ${index} - champ ${field.fieldName} =`, value);
        lineData[field.fieldName] = value || null;
      });

      return lineData;
    });

    formData.append('note', new Blob([JSON.stringify(note)], { type: 'application/json' }));
    formData.append('lines', new Blob([JSON.stringify(lines)], { type: 'application/json' }));

    if (this.accordFile) {
      formData.append('accordFile', this.accordFile);
    }

    // ✅ POUR LA CRÉATION - utiliser 'factureFiles' (comme attendu par uploadExpense)
    if (!this.editingNoteId) {
      this.lineFiles.forEach((file) => {
        formData.append('factureFiles', file);
      });
    }
    // ✅ POUR LA MODIFICATION - utiliser 'factureFile_' + index (comme attendu par updateExpense)
    else {
      this.lineFiles.forEach((file, index) => {
        formData.append('factureFile_' + index, file);
      });
    }

    return formData;
  }

  private getEmployeeId(): string {
    const id = localStorage.getItem('employeeId');
    return id || this.currentEmployeeId.toString();
  }

  private resetForm(): void {
    this.expenseNoteForm.reset({
      projectId: '',
      noteDescription: '',
      justificatifsConfirmation: {
        accordAdded: false,
        accordReadable: false,
        facturesAdded: false,
        facturesReadable: false
      }
    });

    while (this.expenseLines.length !== 0) {
      this.expenseLines.removeAt(0);
    }
    this.expenseLines.push(this.createExpenseLine());

    this.lineFiles.clear();
    this.accordFile = null;
    this.accordFileName = '';
    this.isDragOverArray = [false];
    this.isAccordDragOver = false;
    this.originalAmountsInTND.clear();

    this.draftLineFiles = [];
    this.draftAccordFile = null;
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

  // ====================
  // UTILITAIRE POUR AFFICHER LE NOM DE FICHIER
  // ====================
  getFileNameFromPath(path: string): string {
    return this.expenseApi.getFileName(path);
  }
  // ====================
  // UTILITAIRES D'ARRONDI
  // ====================
  private roundToCurrency(amount: number): number {
    if (!this.currentCurrency) return amount;
    const factor = Math.pow(10, this.currentCurrency.decimalPlaces);
    return Math.round(amount * factor) / factor;
  }

  roundAmount(index: number): void {
    const line = this.expenseLines.at(index) as FormGroup;
    const amountControl = line.get('amount');
    if (amountControl && amountControl.value) {
      const rounded = this.roundToCurrency(amountControl.value);
      amountControl.setValue(rounded, { emitEvent: false });
      // Recalculer le TND si nécessaire
      const amountInTND = this.convertFromCurrentToTND(rounded);
      this.originalAmountsInTND.set(index, amountInTND);
    }
  }

  // Modifier convertFromTNDToCurrent
  convertFromTNDToCurrent(amountInTND: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND') {
      return this.roundToCurrency(amountInTND);
    }
    const converted = this.currencyService.convertAmount(amountInTND, 'TND', this.currentCurrency.code);
    return this.roundToCurrency(converted);
  }

  // Getter pour le titre du header
  get headerNavTitle(): string {
    return this.editingNoteId ? 'Modifier la note de frais' : 'Ajouter une note de frais';
  }
  get justificatifsProgress(): { completed: number; total: number; percentage: number } {
    const totalLines = this.expenseLines.length;
    // Total requis : fichiers des lignes + fichier accord + case accordReadable + case facturesReadable
    const totalRequired = totalLines + 3;
    let completed = 0;

    // Compter les lignes avec un justificatif (nouveau ou existant en édition)
    for (let i = 0; i < totalLines; i++) {
      if (this.lineFiles.has(i) || (this.editingNoteId && this.existingFacturePaths[i])) {
        completed++;
      }
    }

    // Compter le fichier accord (nouveau ou existant en édition)
    if (this.accordFile || (this.editingNoteId && this.existingAccordPath)) {
      completed++;
    }

    // Compter la case accordReadable
    if (this.justificatifsCheckboxes?.get('accordReadable')?.value) {
      completed++;
    }

    // Compter la case facturesReadable
    if (this.justificatifsCheckboxes?.get('facturesReadable')?.value) {
      completed++;
    }

    const percentage = totalRequired > 0 ? (completed / totalRequired) * 100 : 0;
    return { completed, total: totalRequired, percentage };
  }

  getDuplicateWarning(lineIndex: number): {
    filename: string;
    matchedFile: string;
    confidence: number;
    reason: string;
  } | null {
    const file = this.lineFiles.get(lineIndex);
    if (!file) return null;
    return this.duplicateWarnings.find(w => w.filename === file.name) || null;
  }
  // ✅ MÉTHODE APPELÉE QUAND UN MESSAGE EST ENVOYÉ
  onChatMessageSent(message: any): void {
    console.log('Message envoyé au chatbot:', message);
    // Vous pouvez ajouter ici une logique supplémentaire si nécessaire
  }

  // ✅ MÉTHODE APPELÉE QUAND LE CHATBOT EST FERMÉ
  onChatbotClosed(): void {
    console.log('Chatbot fermé');
    // Vous pouvez sauvegarder l'état ou effectuer des actions
  }




  // ── Auto-fill IA ─────────────────────────────────────────
  isExtractingFields = false;
  extractionResults: Map<number, Record<string, string>> = new Map();
  // ── Auto-fill : extraire et remplir les champs depuis un justificatif ──
  private extractAndFillFields(file: File, lineIndex: number): void {
    const line = this.expenseLines.at(lineIndex) as FormGroup;
    const categoryId = line.get('categoryId')?.value;

    if (!categoryId) {
      console.log('⏭️ [EXTRACT] Pas de catégorie sélectionnée, skip extraction');
      return;
    }

    // Récupérer les noms des champs de cette catégorie + champs standards
    const categoryFields = this.getCategoryFields(categoryId)
      .map(f => f.fieldName);

    const standardFields = ['amount', 'expenseDate', 'description'];
    const allFields = [...new Set([...standardFields, ...categoryFields])];

    console.log(`🤖 [EXTRACT] Extraction pour ligne ${lineIndex}, champs: ${allFields}`);
    this.isExtractingFields = true;

    this.expenseApi.extractFieldsFromFile(file, allFields).subscribe({
      next: (result: any) => {
        this.isExtractingFields = false;
        console.log('🤖 [EXTRACT] Résultat brut:', JSON.stringify(result));

        const extractedFields: Record<string, string> = result?.fields || {};

        if (Object.keys(extractedFields).length === 0) {
          console.log('⚠️ [EXTRACT] Aucun champ extrait');
          return;
        }

        // Stocker les résultats pour affichage dans le template
        this.extractionResults.set(lineIndex, extractedFields);

        // Remplir automatiquement les champs non vides
        this.applyExtractedFields(lineIndex, extractedFields);

        console.log(`✅ [EXTRACT] ${Object.keys(extractedFields).length} champ(s) extrait(s)`);

      },
      error: (err) => {
        this.isExtractingFields = false;
        console.warn('⚠️ [EXTRACT] Service IA indisponible:', err.message);
      }
    });

  }



  private applyExtractedFields(lineIndex: number, fields: Record<string, string>): void {
    const line = this.expenseLines.at(lineIndex) as FormGroup;
    if (!line) return;

    let filledCount = 0;
    const filledFields: Record<string, string> = {};

    Object.entries(fields).forEach(([fieldName, value]) => {
      if (!value || value.toString().trim() === '') return;

      // 🔥 NORMALISATION
      let normalized = this.normalizeFieldName(fieldName);
      let control = line.get(normalized);

      // 🔥 FALLBACK INTELLIGENT SI NOM DIFFÉRENT
      if (!control) {
        const keys = Object.keys(line.controls);

        const found = keys.find(k =>
          k.toLowerCase().includes(normalized.toLowerCase()) ||
          normalized.toLowerCase().includes(k.toLowerCase())
        );

        if (found) {
          control = line.get(found);
          normalized = found;
        }
      }

      if (!control) return;

      const currentValue = control.value;
      if (currentValue && currentValue.toString().trim() !== '') {
        return;
      }

      // ── MONTANT ──
      if (normalized === 'amount') {
        const cleaned = value.toString().replace(',', '.').replace(/[^\d.]/g, '');
        const numValue = parseFloat(cleaned);

        if (!isNaN(numValue) && numValue > 0) {
          const displayAmount = this.convertFromTNDToCurrent(numValue);
          control.setValue(displayAmount, { emitEvent: false });

          this.originalAmountsInTND.set(lineIndex, numValue);

          filledFields[normalized] = `${displayAmount}`;
          filledCount++;
        }
        return;
      }

      // ── DATE ──
      if (normalized.toLowerCase().includes('date')) {
        let d = value.toString().trim();

        const match = d.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})$/);
        if (match) {
          d = `${match[3]}-${match[2]}-${match[1]}`;
        }

        if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
          control.setValue(d, { emitEvent: false });
          filledFields[normalized] = d;
          filledCount++;
        }
        return;
      }

      // ── NOMBRE ──
      if (normalized.toLowerCase().includes('nuit') ||
        normalized.toLowerCase().includes('personne') ||
        normalized.toLowerCase().includes('km')) {

        const numVal = parseInt(value.replace(/[^\d]/g, ''), 10);
        if (!isNaN(numVal)) {
          control.setValue(numVal, { emitEvent: false });
          filledFields[normalized] = String(numVal);
          filledCount++;
        }
        return;
      }

      // ── TEXTE ──
      const textValue = value.toString().trim();
      if (textValue.length >= 2) {
        control.setValue(textValue, { emitEvent: false });
        filledFields[normalized] = textValue;
        filledCount++;
      }
    });

    if (filledCount > 0) {
      this.extractionResults.set(lineIndex, filledFields);
      line.markAsTouched();
    }
  }

  // Getter pour savoir si une ligne a des résultats d'extraction
  getExtractionResult(lineIndex: number): Record<string, string> | null {
    return this.extractionResults.get(lineIndex) || null;
  }

  // Effacer les résultats d'extraction d'une ligne
  clearExtractionResult(lineIndex: number): void {
    this.extractionResults.delete(lineIndex);
  }
  objectKeys(obj: Record<string, any>): string[] {
    return obj ? Object.keys(obj) : [];
  }

  objectEntries(obj: Record<string, any>): [string, any][] {
    return obj ? Object.entries(obj) : [];
  }

  private normalizeFieldName(field: string): string {
    const map: Record<string, string> = {
      montant: 'amount',
      total: 'amount',
      prix: 'amount',

      date_facture: 'expenseDate',
      date_achat: 'expenseDate',
      date_paiement: 'expenseDate',

      objet: 'description',
      motif: 'description',
      detail: 'description',
    };

    return map[field.toLowerCase()] || field;
  }



  // Ajoutez cette méthode
  // ── Vérification cohérence accord / formulaire ──
  isCheckingAccordConsistency: boolean = false;
  accordAnomalies: any[] = [];
  private showWarning(message: string): void { alert(`⚠️ ${message}`); }
  private async fetchExistingAccordFile(): Promise<File | null> {
    if (!this.editingNoteId || !this.existingAccordPath) return null;

    try {
      // Récupérer le blob du fichier depuis l'API
      const blob = await this.expenseApi.downloadFile(
        this.currentEmployeeId,
        this.existingAccordPath
      ).toPromise();

      if (!blob) return null;

      // Extraire le nom du fichier depuis le chemin
      const fileName = this.getFileNameFromPath(this.existingAccordPath);

      // Créer un objet File à partir du blob
      return new File([blob], fileName, { type: blob.type });
    } catch (error) {
      console.error('Erreur lors de la récupération de l\'accord existant:', error);
      return null;
    }
  }
  async checkAccordConsistency() {
    if (!this.accordFile && !this.existingAccordPath) return;

    const accordFile = this.accordFile || await this.fetchExistingAccordFile();
    if (!accordFile) return;

    // Récupérer les données du formulaire utiles
    const formData = {
      employeeId: this.currentEmployeeId,
      employeeName: this.employeeName,
      projectId: this.expenseNoteForm.get('projectId')?.value,
      projectName: this.projects.find(p => p.id === this.expenseNoteForm.get('projectId')?.value)?.name,
      noteDescription: this.expenseNoteForm.get('noteDescription')?.value,
      expenseDates: this.expenseLines.controls.map(line => line.get('expenseDate')?.value)
    };

    this.isCheckingAccordConsistency = true;
    this.expenseApi.compareAccordWithForm(accordFile, formData).subscribe({
      next: (result) => {
        this.accordAnomalies = result.anomalies;
        this.isCheckingAccordConsistency = false;
        // Afficher les anomalies dans un modal ou une zone d'alerte
        if (result.anomalies.length > 0) {
          this.showAccordAnomalies(result.anomalies);
        }
      },
      error: (err) => {
        this.isCheckingAccordConsistency = false;
        console.error('Erreur comparaison accord/formulaire', err);
      }
    });
  }



  checkLineAnomalies(line: FormGroup, categoryId: number, index: number): string[] {
    const anomalies: string[] = [];
    const category = this.categories.find(c => c.id === categoryId);
    if (!category) return anomalies;

    const fields = this.getCategoryFields(categoryId);
    const amount = line.get('amount')?.value;

    // Exemple pour transport : vérifier kilométrage vs montant
    if (category.name === 'Transport' && fields.some(f => f.fieldName === 'kilometrage')) {
      const km = line.get('kilometrage')?.value;
      if (km && amount) {
        const pricePerKm = amount / km;
        if (pricePerKm > 1.5) {
          anomalies.push(`Prix au kilomètre anormalement élevé : ${pricePerKm.toFixed(2)} TND/km (max attendu 1.5)`);
        }
      }
    }

    // Exemple pour hébergement : nombre de nuits vs montant
    if (category.name === 'Hébergement' && fields.some(f => f.fieldName === 'nombreNuits')) {
      const nights = line.get('nombreNuits')?.value;
      if (nights && amount) {
        const pricePerNight = amount / nights;
        if (pricePerNight > 200) {
          anomalies.push(`Prix par nuit trop élevé : ${pricePerNight.toFixed(2)} TND (max 200)`);
        }
      }
    }

    // Exemple pour restauration : nombre de personnes vs montant
    if (category.name === 'Restauration' && fields.some(f => f.fieldName === 'nombrePersonnes')) {
      const persons = line.get('nombrePersonnes')?.value;
      if (persons && amount) {
        const pricePerPerson = amount / persons;
        if (pricePerPerson > 50) {
          anomalies.push(`Coût par personne excessif : ${pricePerPerson.toFixed(2)} TND (max 50)`);
        }
      }
    }

    return anomalies;
  }




  private getExpenseLinesDetails(): any[] {
    return this.expenseLines.controls.map((line, index) => {
      const lineGroup = line as FormGroup;
      const categoryId = lineGroup.get('categoryId')?.value;
      // 🔥 CORRECTION : Convertir categoryId en nombre pour la comparaison
      const category = this.categories.find(c => c.id === Number(categoryId));
      const dynamicFields: any = {};

      // Récupérer tous les champs dynamiques
      if (categoryId) {
        const fields = this.getCategoryFields(Number(categoryId));
        fields.forEach(field => {
          const value = lineGroup.get(field.fieldName)?.value;
          if (value !== null && value !== undefined) {
            dynamicFields[field.fieldName] = value;
          }
        });
      }

      return {
        index: index,
        categoryId: categoryId,
        categoryName: category?.name || '',  // ✅ Maintenant le nom sera trouvé
        amount: lineGroup.get('amount')?.value,
        expenseDate: lineGroup.get('expenseDate')?.value,
        description: lineGroup.get('description')?.value,
        ...dynamicFields
      };
    });
  }



  // ====================
  // MÉTHODES DE TEST - Ajouter ces méthodes dans la classe AddNote
  // ====================

  // Récupérer le département du projet sélectionné
  private async getSelectedProjectDepartment(): Promise<string> {
    const projectId = this.expenseNoteForm.get('projectId')?.value;
    if (!projectId) return '';

    try {
      // Appeler l'API pour récupérer les détails du projet
      const project = await this.expenseApi.getProjectById(projectId).toPromise();

      // Le projet a un departmentId, il faut récupérer le nom du département
      if (project && (project as any).departmentId) {
        const departmentId = (project as any).departmentId;
        // Récupérer le département par son ID
        const department = await this.departmentService.getDepartmentById(departmentId).toPromise();
        return department?.name || '';
      }

      return '';
    } catch (error) {
      console.error('Erreur récupération département du projet:', error);
      return '';
    }
  }

  // Ajoutez cette propriété
  iaAnalysis: IAAnalysisResult | null = null;
  // Analyses
  accordVsFormAnomalies: any[] = [];
  formAnomalies: any[] = [];
  formAnalysis: any = null;
  // Ajouter ces propriétés avec les autres
  accordScore: number = 100;
  accordExtracted: any = null;
  // Test manuel de la comparaison Accord/Formulaire
  // Dans add-note.component.ts
  async testAccordComparison() {
    console.log('🧪 [TEST] Début du test de comparaison Accord/Formulaire (mode fusion)');

    if (this.categories.length === 0) {
      await this.loadCategories();
    }

    if (!this.accordFile && !this.existingAccordPath) {
      this.showError('Veuillez d\'abord uploader un accord');
      return;
    }

    const accordFile = this.accordFile || await this.fetchExistingAccordFile();
    if (!accordFile) {
      this.showError('Impossible de récupérer le fichier accord');
      return;
    }

    this.isCheckingAccordConsistency = true;
    const projectDepartment = await this.getSelectedProjectDepartment();
    const formData = {
      employeeId: this.currentEmployeeId,
      employeeName: this.employeeName,
      employeeMatricule: localStorage.getItem('employeeMatricule') || 'Non renseigné',
      projectId: this.expenseNoteForm.get('projectId')?.value,
      projectName: this.getSelectedProjectName(),
      projectDepartment: projectDepartment,  // ✅ AJOUTÉ

      noteDescription: this.expenseNoteForm.get('noteDescription')?.value || '',
      expenseDates: this.getAllExpenseDates(),
      expenseLines: this.getExpenseLinesDetails()
    };

    console.log('📤 formData:', formData);

    try {
      const result = await this.expenseApi.compareAccordWithFormFull(accordFile, formData).toPromise();

      this.isCheckingAccordConsistency = false;

      console.log('✅ RÉSULTAT COMPLET:', result);

      // ============================================================
      // 📊 SECTION 1 : ANALYSE DE L'ACCORD (NOUVEAU)
      // ============================================================
      if (result.accord_analysis) {
        console.log('📄 ACCORD ANALYSIS:', result.accord_analysis);

        // Stocker les anomalies de l'accord
        this.accordAnomalies = result.accord_analysis.issues || [];
        this.accordScore = result.accord_analysis.score;
        this.accordExtracted = result.accord_analysis.extracted;

        // Afficher un résumé dans la console
        console.log(`📊 Analyse accord: Score ${this.accordScore} - ${this.accordAnomalies.length} anomalie(s)`);

        // Optionnel : afficher une alerte si l'accord a des anomalies
        if (this.accordAnomalies.length > 0) {
          console.warn(`⚠️ L'accord contient ${this.accordAnomalies.length} anomalies`);
        }
      }

      // ============================================================
      // 📊 SECTION 2 : COMPARAISON (inchangée)
      // ============================================================
      if (result.comparison) {
        console.log('🔍 COMPARAISON:', result.comparison);

        // Mapping des anomalies de comparaison
        this.accordVsFormAnomalies = (result.comparison.anomalies_regles || []).map((a: any) => ({
          priority: a.priority || 'MEDIUM',
          title: a.description,
          description: a.description,
          details: a.details || '',
        }));

        this.formAnomalies = (result.comparison.anomalies_ia || []).map((a: any) => ({
          priority: a.priority || 'MEDIUM',
          title: a.probleme || a.description,
          description: a.pourquoi,
          field: a.champ,
          actual_value: a.valeur_trouvee,
          expected_max: a.valeur_attendue
        }));

        this.formAnalysis = {
          score: result.comparison.score || 0,
          summary: result.comparison.conclusion || '',
          recommendations: []
        };
      }

      const totalAnomalies = (result.comparison?.total_anomalies || 0) + (this.accordAnomalies?.length || 0);

      if (totalAnomalies > 0) {
        this.showError(`🚨 ${totalAnomalies} anomalie(s) détectée(s) !`);

        if (this.accordAnomalies?.length > 0) {
          this.showAccordAnomalies(this.accordAnomalies);
        }

        if (this.accordVsFormAnomalies?.length > 0) {
          this.showAccordVsFormAnomalies(this.accordVsFormAnomalies);
        }

        if (this.formAnomalies?.length > 0) {
          setTimeout(() => {
            this.showFormAnomalies(this.formAnomalies);
          }, 500);
        }
      } else {
        this.showSuccess('✅ Aucune anomalie détectée !');
      }

    } catch (err) {
      this.isCheckingAccordConsistency = false;
      console.error('❌ ERREUR:', err);
      this.showError('Erreur lors de l\'analyse');
    }
  }

  // ✅ Nouvelle méthode pour afficher les anomalies de l'accord
  showAccordAnomalies(anomalies: any[]) {
    const critical = anomalies.filter(a => a.severite === 'critique');
    const major = anomalies.filter(a => a.severite === 'majeure');
    const minor = anomalies.filter(a => a.severite === 'mineure');

    let message = '📄 ANOMALIES DANS L\'ACCORD:\n';

    if (critical.length) {
      message += `\n🔴 CRITIQUES (${critical.length}):\n`;
      critical.forEach(a => {
        message += `  - ${a.description}\n`;
        if (a.champ_concerne) message += `    Champ: ${a.champ_concerne}\n`;
      });
    }

    if (major.length) {
      message += `\n🟠 MAJEURES (${major.length}):\n`;
      major.forEach(a => {
        message += `  - ${a.description}\n`;
      });
    }

    if (minor.length) {
      message += `\n🟡 MINEURES (${minor.length}):\n`;
      minor.forEach(a => {
        message += `  - ${a.description}\n`;
      });
    }

    this.showWarning(message);
  }
  // Ajoutez ces méthodes d'affichage

  showAccordVsFormAnomalies(anomalies: any[]) {
    const critical = anomalies.filter(a => a.priority === 'CRITICAL');
    const high = anomalies.filter(a => a.priority === 'HIGH');

    let message = '🔍 ANOMALIES ACCORD vs FORMULAIRE:\n';

    if (critical.length) {
      message += `\n🔴 CRITIQUES (${critical.length}):\n`;
      critical.forEach(a => {
        message += `  - ${a.description}\n`;
      });
    }

    if (high.length) {
      message += `\n🟠 HAUTES (${high.length}):\n`;
      high.forEach(a => {
        message += `  - ${a.description}\n`;
      });
    }

    this.showError(message);
  }

  showFormAnomalies(anomalies: any[]) {
    let message = '🤖 ANOMALIES IA (Formulaire):\n';

    anomalies.forEach(a => {
      message += `\n  - [${a.priority}] ${a.title}`;

      if (a.actual_value) {
        message += `\n    Valeur: ${a.actual_value}`;
      }

      if (a.expected_max) {
        message += `\n    Attendu: ${a.expected_max}`;
      }
    });

    this.showWarning(message);
  }

  // Helper: Récupérer le nom du projet sélectionné
  private getSelectedProjectName(): string {
    const projectId = this.expenseNoteForm.get('projectId')?.value;
    const project = this.projects.find(p => p.id === Number(projectId));
    return project?.name || project?.code || 'Non sélectionné';
  }

  // Helper: Récupérer toutes les dates des dépenses
  private getAllExpenseDates(): string[] {
    const dates: string[] = [];
    this.expenseLines.controls.forEach(line => {
      const date = (line as FormGroup).get('expenseDate')?.value;
      if (date) {
        dates.push(date);
      }
    });
    return dates;
  }

  private displayTestSummary(result: any) {
    console.group('📊 [TEST] RÉSUMÉ DE L\'ANALYSE');
    console.log('🏷️ Type de document:', result.extracted_accord?.document_type || 'Non détecté');
    console.log('👤 Employé dans accord:', result.extracted_accord?.employe_nom || 'Non trouvé');
    console.log('🎯 Mission dans accord:', result.extracted_accord?.mission_intitule || 'Non trouvé');
    console.log('📅 Dates mission:', result.extracted_accord?.mission_date_debut, '->', result.extracted_accord?.mission_date_fin);
    console.log('✅ Signature présente:', result.extracted_accord?.signature_presente);
    console.log('📊 Score global:', result.score);
    console.log('🚨 Anomalie globale:', result.anomaly);
    console.log('🔍 Anomalies par règles:', result.rule_based_anomalies?.length || 0);
    console.log('🤖 Anomalies IA:', result.ia_anomalies?.length || 0);

    if (result.ia_analysis) {
      console.log('🤖 NIVEAU DE RISQUE IA:', result.ia_analysis.risk_level);
      console.log('🤖 ÉVALUATION IA:', result.ia_analysis.global_assessment);
      console.log('💡 RECOMMANDATIONS IA:', result.ia_analysis.recommendations);
    }

    console.groupEnd();
  }


  get totalAnomalies(): number {
    return this.accordVsFormAnomalies.length + this.formAnomalies.length;
  }

  getPriorityClass(priority: string): string {
    switch (priority) {
      case 'CRITICAL':
        return 'anomaly-critical';
      case 'HIGH':
        return 'anomaly-high';
      case 'MEDIUM':
        return 'anomaly-medium';
      default:
        return 'anomaly-low';
    }
  }
}