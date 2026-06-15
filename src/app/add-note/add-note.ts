import { FormBuilder, FormGroup, FormArray, AbstractControl, ValidationErrors, Validators } from '@angular/forms';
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
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { UserApiService } from '../../services/user-api.service';
import { CurrencyConvertPipe } from '../pipes/currency-convert.pipe';
import { Currency, CurrencyService } from '../../services/currency.service';
import { Chatbot } from '../chatbot/chatbot';
import { NotificationBellComponent } from '../notification-bell/notification-bell';
import { DepartmentAdminService } from '../../services/department-admin.service';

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
  aiAnalysisResult?: string;
}

export interface IAAnalysisResult {
  global_assessment: string;
  recommendations: string[];
  risk_level: string;
  confidence: boolean;
  accord_analysis?: any;
  comparison?: any;
}

@Component({
  selector: 'app-add-note',
  templateUrl: './add-note.html',
  styleUrls: ['./add-note.scss'],
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, CurrencyConvertPipe, Chatbot, NotificationBellComponent]
})
export class AddNote implements OnInit {

  private authService = inject(AuthService);
  private router = inject(Router);
  private notificationService = inject(NotificationService);
  private selectSynonyms: Record<string, string[]> = {
    'flight': ['Vol', 'Avion', 'Flight', 'Aérien', 'Avion ligne'],
    'train': ['Train', 'Ferroviaire', 'TGV', 'TER'],
    'car': ['Voiture', 'Véhicule', 'Car', 'Automobile', 'Berline'],
    'taxi': ['Taxi', 'VTC', 'Uber', 'Voiture de tourisme'],
    'bus': ['Bus', 'Car', 'Autocar', 'Navette']
    // Ajoute autant de règles que nécessaire pour tes catégories de transport ou autres
  };
  showChatbot = true;
  expenseNoteForm: FormGroup;
  isSubmitting = false;
  today: string;
  maxDate: string;
  isDragOverArray: boolean[] = [];
  lineFiles: Map<number, File> = new Map();
  currentEmployeeId: string = '';
  currentDepartmentId: number | null = null;

  employeeName: string = '';
  notifications: Notification[] = [];
  notificationCount = 0;

  projects: Project[] = [];
  categories: Category[] = [];

  currencies: Currency[] = [];
  currentCurrency: Currency | null = null;
  private originalAmountsInTND: Map<number, number> = new Map();
  extractedDataPerLine: Map<number, { ocrText: string; structuredJson: any }> = new Map();
  private isUpdatingAmount = false;

  accordFile: File | null = null;
  accordFileName: string = '';
  isAccordDragOver: boolean = false;

  justificatifsCheckboxes: FormGroup;

  editingNoteId: number | null = null;
  existingAccordPath: string | null = null;
  existingFacturePaths: string[] = [];

  draftLineFiles: { index: number, fileName: string, fileType: string }[] = [];
  draftAccordFile: { fileName: string, fileType: string } | null = null;

  duplicateWarnings: {
    filename: string;
    matchedFile: string;
    matchedPath: string;
    confidence: number;
    score: number;
    reason: string;
  }[] = [];

  duplicateAccordWarning: {
    filename: string;
    matchedFile: string;
    matchedPath: string;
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

  // ========== ACCORD ANALYSIS PROPERTIES ==========
  iaAnalysis: IAAnalysisResult | null = null;
  accordAnomalies: any[] = [];
  accordVsFormAnomalies: any[] = [];
  formAnomalies: any[] = [];
  formAnalysis: any = null;
  accordScore: number = 100;
  accordExtracted: any = null;
  isCheckingAccordConsistency: boolean = false;
  showSubmitLoading: boolean = false;
  submitLoadingMessage: string = 'Analyse IA en cours...';

  isExtractingFields = false;
  extractionResults: Map<number, Record<string, string>> = new Map();
  lineInvoiceCurrency: Map<number, string> = new Map();
  lineRateToTND: Map<number, number> = new Map();
  constructor(
    private fb: FormBuilder,
    private keycloak: KeycloakService,
    public ui: UiStateService,
    private expenseApi: ExpenseApiService,
    public categoryService: CategoryService,
    private userApiService: UserApiService,
    private currencyService: CurrencyService,
    private route: ActivatedRoute,
    private departmentService: DepartmentAdminService
  ) {
    const today = new Date();
    this.today = formatDate(today, 'yyyy-MM-dd', 'en');
    this.maxDate = today.toISOString().split('T')[0];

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

    this.route.queryParams.subscribe(params => {
      const noteId = params['id'];
      if (noteId) this.editingNoteId = +noteId;
    });

    await this.loadCategories();

    if (!this.editingNoteId) this.loadDraft();
    if (this.editingNoteId) this.loadNoteForEdit(this.editingNoteId);

    this.loadMyNotesForNotifications();
  }

  // ==================== LOAD DRAFT ====================
  loadDraft() {
    const saved = localStorage.getItem('expenseNoteDraft');
    if (!saved) return;
    try {
      const draft = JSON.parse(saved);
      this.expenseNoteForm.patchValue({
        projectId: draft.formData.projectId,
        noteDescription: draft.formData.noteDescription || ''
      });
      if (draft.originalAmountsInTND) {
        draft.originalAmountsInTND.forEach(([index, amount]: [number, number]) => {
          this.originalAmountsInTND.set(index, amount);
        });
      }
      while (this.expenseLines.length > 0) this.expenseLines.removeAt(0);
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
          if (value !== undefined) patchValues[field.fieldName] = value;
        });
        lineGroup.patchValue(patchValues);
        this.expenseLines.push(lineGroup);
      });
      if (draft.lineFiles) this.draftLineFiles = draft.lineFiles;
      if (draft.accordFile) this.draftAccordFile = draft.accordFile;
      this.justificatifsCheckboxes.patchValue({
        accordAdded: false, accordReadable: false, facturesAdded: false, facturesReadable: false
      });
      this.showInfo('Brouillon chargé. Veuillez re-sélectionner les fichiers.');
    } catch (error) {
      console.error('Erreur chargement brouillon', error);
      localStorage.removeItem('expenseNoteDraft');
    }
  }

  getDraftFileName(index: number): string | null {
    const found = this.draftLineFiles.find(item => item.index === index);
    return found ? found.fileName : null;
  }

  // ==================== LOAD NOTE FOR EDIT ====================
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
        while (this.expenseLines.length > 0) this.expenseLines.removeAt(0);
        lines.forEach((line: any) => {
          const lineGroup = this.createExpenseLine(line.categoryId, line.id);
          const patchValues: any = {
            amount: this.convertFromTNDToCurrent(line.amount),
            expenseDate: line.expenseDate,
            description: line.description || ''
          };
          const fields = this.getCategoryFields(line.categoryId);
          fields.forEach(field => {
            const possibleKeys = [
              field.fieldName,
              field.fieldName.toLowerCase(),
              field.fieldName.replace(/([A-Z])/g, '_$1').toLowerCase(),
              field.fieldName.toLowerCase().replace(/[^a-z0-9]/g, '')
            ];
            for (const key of possibleKeys) {
              if (line[key] !== undefined) {
                patchValues[field.fieldName] = line[key];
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
          this.justificatifsCheckboxes.patchValue({ accordAdded: true, accordReadable: true }, { emitEvent: false });
        }
        this.existingFacturePaths = lines.map((l: any) => l.justificatifPath).filter((path: string) => path);
        if (this.existingFacturePaths.length > 0) {
          this.justificatifsCheckboxes.patchValue({ facturesReadable: true }, { emitEvent: false });
        }
        this.updateFacturesAddedCheckbox();
      },
      error: (err) => {
        console.error('Erreur chargement note édition:', err);
        this.router.navigate(['/Myexpense-notes']);
      }
    });
  }

  // ==================== CURRENCY METHODS ====================
  initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencyService.currentCurrency$.subscribe(currency => {
      const oldCurrency = this.currentCurrency;
      this.currentCurrency = currency;
      if (oldCurrency && oldCurrency.code !== currency.code) this.updateAmountsForCurrencyChange();
    });
    if (this.currentEmployeeId) this.currencyService.loadUserPreference(this.currentEmployeeId);
  }

  changeCurrency(currencyCode: string): void {
    this.currencyService.setCurrentCurrency(currencyCode);
    if (this.currentEmployeeId) this.currencyService.saveUserPreference(this.currentEmployeeId, currencyCode);
  }

  convertFromCurrentToTND(amountInCurrent: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND') return amountInCurrent;
    return this.currencyService.convertAmount(amountInCurrent, this.currentCurrency.code, 'TND');
  }

  convertFromTNDToCurrent(amountInTND: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND') return this.roundToCurrency(amountInTND);
    const converted = this.currencyService.convertAmount(amountInTND, 'TND', this.currentCurrency.code);
    return this.roundToCurrency(converted);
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
          amountInTND = this.currencyService.convertAmount(currentDisplayValue, previousCurrency, 'TND');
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

  roundAmount(index: number): void {
    const line = this.expenseLines.at(index) as FormGroup;
    const amountControl = line.get('amount');
    if (amountControl && amountControl.value) {
      const rounded = this.roundToCurrency(amountControl.value);
      amountControl.setValue(rounded, { emitEvent: false });
      const amountInTND = this.convertFromCurrentToTND(rounded);
      this.originalAmountsInTND.set(index, amountInTND);
    }
  }

  private roundToCurrency(amount: number): number {
    if (!this.currentCurrency) return amount;
    const factor = Math.pow(10, this.currentCurrency.decimalPlaces);
    return Math.round(amount * factor) / factor;
  }

  getFormattedAmount(amount: number | null | undefined): string {
    if (!amount) return '0.00';
    if (!this.currentCurrency) return amount.toFixed(2);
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
    if (amountInTND) return this.convertFromTNDToCurrent(amountInTND);
    return displayAmount;
  }

  calculateTotalAmountInCurrentCurrency(): number {
    let total = 0;
    this.expenseLines.controls.forEach((line, index) => {
      const lineGroup = line as FormGroup;
      const displayAmount = lineGroup.get('amount')?.value;
      if (displayAmount) total += this.getDisplayAmountInCurrentCurrency(displayAmount, index);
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

  // ==================== DATE VALIDATION ====================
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
      if (lowerKey.includes('debut') || lowerKey.includes('depart') || lowerKey.includes('arrivee') || lowerKey.includes('start'))
        startDateField = key;
      if (lowerKey.includes('fin') || lowerKey.includes('retour') || lowerKey.includes('end'))
        endDateField = key;
    });
    if (!startDateField || !endDateField) return null;
    const startDate = group.get(startDateField)?.value;
    const endDate = group.get(endDateField)?.value;
    if (startDate && endDate && new Date(endDate) < new Date(startDate))
      return { dateRangeInvalid: 'La date de fin doit être postérieure à la date de début' };
    return null;
  };

  // ==================== USER PROFILE ====================
  async loadCurrentUser(): Promise<void> {
    try {
      const storedId = localStorage.getItem('employeeId');
      if (storedId) this.currentEmployeeId = storedId;
      else {
        const profile = await this.authService.getUserProfile();
        const attributes = (profile as any)?.attributes;
        if (attributes?.employeeId && Array.isArray(attributes.employeeId) && attributes.employeeId.length > 0) {
          this.currentEmployeeId = attributes.employeeId[0];
          localStorage.setItem('employeeId', this.currentEmployeeId);
        } else this.currentEmployeeId = 'unknown';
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

  async loadCurrentUserDepartment(): Promise<void> {
    const stored = localStorage.getItem('departmentId');
    if (stored) this.currentDepartmentId = parseInt(stored, 10);
    else if (this.currentEmployeeId && this.currentEmployeeId !== 'unknown') {
      try {
        const userData = await this.userApiService.getUserById(this.currentEmployeeId).toPromise();
        const departmentId = (userData as any).departmentId || (userData as any).department?.id;
        if (departmentId) {
          this.currentDepartmentId = departmentId;
          localStorage.setItem('departmentId', departmentId.toString());
        }
      } catch (error) { console.error('Erreur récupération département:', error); }
    }
  }

  // ==================== NOTIFICATIONS ====================
  private loadMyNotesForNotifications(): void {
    if (!this.currentEmployeeId) return;
    this.expenseApi.getNotesByEmployee(this.currentEmployeeId).subscribe({
      next: (notes) => {
        const notesWithExpenseLines$ = notes.map(note =>
          this.expenseApi.getExpenseLines(note.id!).pipe(catchError(() => of([])), map((lines: any[]) => ({ ...note, expenseLines: lines })))
        );
        forkJoin(notesWithExpenseLines$).subscribe({
          next: (notesWithLines) => {
            this.notifications = this.notificationService.generateExpenseNotifications(notesWithLines, this.currentEmployeeId);
            this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.currentEmployeeId);
          },
          error: () => {
            this.notifications = this.notificationService.generateExpenseNotifications(notes, this.currentEmployeeId);
            this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.currentEmployeeId);
          }
        });
      },
      error: () => { this.notifications = []; this.notificationCount = 0; }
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

  // ==================== DATA LOAD ====================
  loadProjects(): void {
    this.expenseApi.getProjects().subscribe({
      next: (data: any[]) => {
        this.projects = data.filter(p => p.status?.toUpperCase() === 'ACTIF').map(({ id, name, code }) => ({ id, name, code }));
      },
      error: (err) => { console.error('Erreur chargement projets:', err); this.projects = []; }
    });
  }

  loadCategories(): Promise<void> {
    return new Promise((resolve) => {
      const observable = this.editingNoteId ? this.categoryService.getAllCategories() : this.categoryService.getActiveCategoriesForEmployees();
      observable.subscribe({
        next: (data) => { this.categories = data; resolve(); },
        error: (err) => { console.error('Erreur chargement catégories:', err); resolve(); }
      });
    });
  }

  getCategoryFields(categoryId: number): CategoryField[] {
    if (!categoryId) return [];
    const category = this.categories.find(c => c.id === +categoryId);
    if (!category?.fields) return [];
    return [...category.fields].sort((a, b) => a.displayOrder - b.displayOrder);
  }

  // ==================== FORM METHODS ====================
  get expenseLines(): FormArray {
    return this.expenseNoteForm.get('expenseLines') as FormArray;
  }

  get justificatifsConfirmation(): FormGroup {
    return this.expenseNoteForm.get('justificatifsConfirmation') as FormGroup;
  }

  private markAllFormGroupsTouched(formGroup: FormGroup): void {
    Object.values(formGroup.controls).forEach(control => {
      if (control instanceof FormGroup) this.markAllFormGroupsTouched(control);
      else if (control instanceof FormArray) control.controls.forEach((ac: AbstractControl) => {
        if (ac instanceof FormGroup) this.markAllFormGroupsTouched(ac);
        else ac.markAsTouched();
      });
      else control.markAsTouched();
    });
  }

  private getDateValidatorForField(fieldName: string, fieldType: string): any {
    if (fieldType !== 'DATE') return [];
    const lower = fieldName.toLowerCase();
    if (lower.includes('debut') || lower.includes('arrivee') || lower.includes('depart') || lower.includes('start'))
      return this.startDateValidator;
    if (lower.includes('fin') || lower.includes('retour') || lower.includes('end'))
      return this.endDateValidator;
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
      this.justificatifsCheckboxes.patchValue({ facturesReadable: false }, { emitEvent: false });
    }
  }

  setupCategoryListener(lineIndex: number): void {
    const line = this.expenseLines.at(lineIndex);
    if (line) line.get('categoryId')?.valueChanges.subscribe(() => this.onCategoryChange(lineIndex));
  }

  onCategoryChange(lineIndex: number): void {
    const line = this.expenseLines.at(lineIndex) as FormGroup;
    const categoryId = line.get('categoryId')?.value;
    if (!categoryId) return;
    const fields = this.getCategoryFields(categoryId);
    const currentValues = { ...line.value };
    Object.keys(line.controls).forEach(key => {
      if (!['categoryId', 'amount', 'expenseDate', 'description'].includes(key)) line.removeControl(key);
    });
    fields.forEach(field => {
      const validators = [];
      if (field.required) validators.push(Validators.required);
      if (field.fieldType === 'DATE') {
        const dateValidator = this.getDateValidatorForField(field.fieldName, field.fieldType);
        if (dateValidator) validators.push(dateValidator);
      }
      if (field.fieldType === 'NUMBER') validators.push(Validators.min(0));
      line.addControl(field.fieldName, this.fb.control(currentValues[field.fieldName] || null, validators));
    });
    const hasStartDate = fields.some(f => f.fieldType === 'DATE' && (f.fieldName.toLowerCase().includes('debut') || f.fieldName.toLowerCase().includes('depart') || f.fieldName.toLowerCase().includes('arrivee') || f.fieldName.toLowerCase().includes('start')));
    const hasEndDate = fields.some(f => f.fieldType === 'DATE' && (f.fieldName.toLowerCase().includes('fin') || f.fieldName.toLowerCase().includes('retour') || f.fieldName.toLowerCase().includes('end')));
    if (hasStartDate && hasEndDate) line.setValidators(this.dateRangeValidator);
    else line.setValidators(null);
    line.updateValueAndValidity({ emitEvent: true });
    setTimeout(() => {
      Object.keys(currentValues).forEach(key => {
        const control = line.get(key);
        if (control && currentValues[key] !== null && currentValues[key] !== undefined && currentValues[key] !== '')
          control.markAsTouched();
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
        if (field.required) validators.push(Validators.required);
        if (field.fieldType === 'DATE') {
          const dateValidator = this.getDateValidatorForField(field.fieldName, field.fieldType);
          if (dateValidator) validators.push(dateValidator);
        }
        if (field.fieldType === 'NUMBER') validators.push(Validators.min(0));
        groupConfig[field.fieldName] = [null, validators];
      });
      const hasStartDate = fields.some(f => f.fieldType === 'DATE' && (f.fieldName.toLowerCase().includes('debut') || f.fieldName.toLowerCase().includes('depart') || f.fieldName.toLowerCase().includes('arrivee') || f.fieldName.toLowerCase().includes('start')));
      const hasEndDate = fields.some(f => f.fieldType === 'DATE' && (f.fieldName.toLowerCase().includes('fin') || f.fieldName.toLowerCase().includes('retour') || f.fieldName.toLowerCase().includes('end')));
      if (hasStartDate && hasEndDate) groupConfig.validator = this.dateRangeValidator;
    }
    const group = this.fb.group(groupConfig);
    setTimeout(() => { const index = this.expenseLines.length - 1; this.setupCategoryListener(index); });
    return group;
  }

  // ==================== FILE METHODS FOR LINES ====================
  getLineFile(index: number): File | null {
    return this.lineFiles.get(index) || null;
  }

  removeLineFile(index: number): void {
    const file = this.lineFiles.get(index);
    if (file) this.duplicateWarnings = this.duplicateWarnings.filter(w => w.filename !== file.name);
    this.lineFiles.delete(index);
    this.updateFacturesAddedCheckbox();
    this.justificatifsCheckboxes.patchValue({ facturesReadable: false }, { emitEvent: false });
  }

  private updateFacturesAddedCheckbox(): void {
    const allFacturesPresent = this.expenseLines.controls.every((_, index) => this.lineFiles.has(index) || (this.editingNoteId && this.existingFacturePaths[index]));
    this.justificatifsCheckboxes.patchValue({ facturesAdded: allFacturesPresent }, { emitEvent: false });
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

  onDragOver(event: DragEvent, index: number): void { event.preventDefault(); event.stopPropagation(); this.isDragOverArray[index] = true; }
  onDragLeave(event: DragEvent, index: number): void { event.preventDefault(); event.stopPropagation(); this.isDragOverArray[index] = false; }
  onDrop(event: DragEvent, index: number): void {
    event.preventDefault(); event.stopPropagation(); this.isDragOverArray[index] = false;
    if (event.dataTransfer?.files.length) this.validateAndAddFile(event.dataTransfer.files[0], index);
  }
  onFileSelected(event: Event, lineIndex: number): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) this.validateAndAddFile(input.files[0], lineIndex);
  }

  private validateAndAddFile(file: File, lineIndex: number): void {
    const maxSize = 10 * 1024 * 1024;
    const validTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (file.size > maxSize) { this.showError('Fichier trop volumineux. Taille max: 10MB'); return; }
    if (!validTypes.includes(file.type)) { this.showError('Type de fichier non supporté. Formats acceptés: PDF, JPEG, PNG, DOC, DOCX'); return; }
    const oldFile = this.lineFiles.get(lineIndex);
    if (oldFile) this.duplicateWarnings = this.duplicateWarnings.filter(w => w.filename !== oldFile.name);
    this.lineFiles.set(lineIndex, file);
    this.updateFacturesAddedCheckbox();
    this.justificatifsCheckboxes.patchValue({ facturesReadable: false }, { emitEvent: false });
    this.checkDuplicateIA(file, lineIndex);
    this.extractAndFillFields(file, lineIndex);
  }

  private checkDuplicateIA(file: File, lineIndex: number): void {
    this.isCheckingDuplicate = true;
    this.expenseApi.checkDuplicateWithAI(file).subscribe({
      next: (result: any) => {
        this.isCheckingDuplicate = false;
        const isDuplicate = result?.duplicate === true || result?.isDuplicate === true;
        const score = typeof result?.score === 'number' && !isNaN(result.score) ? result.score : 0.0;
        const matchedFile = result?.matchedFile || result?.file || 'fichier inconnu';
        const matchedPath = result?.matchedPath || result?.path || matchedFile;
        if (isDuplicate) {
          this.duplicateWarnings.push({
            filename: file.name, matchedFile, matchedPath, confidence: score, score,
            reason: score >= 1 ? 'Fichier identique — déjà soumis précédemment' : `Score de similarité: ${(score * 100).toFixed(1)}%`
          });
        }
      },
      error: (err) => { this.isCheckingDuplicate = false; console.warn('Service IA indisponible:', err.message); }
    });
  }

  // ==================== ACCORD FILE HANDLING ====================
  onAccordDragOver(event: DragEvent): void { event.preventDefault(); event.stopPropagation(); this.isAccordDragOver = true; }
  onAccordDragLeave(event: DragEvent): void { event.preventDefault(); event.stopPropagation(); this.isAccordDragOver = false; }
  onAccordDrop(event: DragEvent): void {
    event.preventDefault(); event.stopPropagation(); this.isAccordDragOver = false;
    if (event.dataTransfer?.files.length) this.validateAndAddAccordFile(event.dataTransfer.files[0]);
  }
  onAccordFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) this.validateAndAddAccordFile(input.files[0]);
  }

  private validateAndAddAccordFile(file: File): void {
    const maxSize = 10 * 1024 * 1024;
    const validTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (file.size > maxSize) { this.showError('Fichier trop volumineux. Taille max: 10MB'); return; }
    if (!validTypes.includes(file.type)) { this.showError('Type de fichier non supporté. Formats acceptés: PDF, JPEG, PNG, DOC, DOCX'); return; }
    this.duplicateAccordWarning = null;
    this.accordFile = file;
    this.accordFileName = file.name;
    this.justificatifsCheckboxes.patchValue({ accordAdded: true, accordReadable: false });
    this.checkDuplicateAccordIA(file);
  }

  // ========== ENHANCED ACCORD DUPLICATE CHECK (with reason & reference) ==========
  private checkDuplicateAccordIA(file: File): void {
    this.isCheckingAccordDuplicate = true;
    this.duplicateAccordWarning = null;

    // Utilise l'endpoint dédié aux accords
    this.expenseApi.checkDuplicateAccordWithAI(file).subscribe({
      next: (result: any) => {
        this.isCheckingAccordDuplicate = false;
        const isDuplicate = result?.duplicate === true || result?.isDuplicate === true;
        const score = typeof result?.score === 'number' && !isNaN(result.score) ? result.score : 0.0;
        const matchedFile = result?.matchedFile || result?.file || 'fichier inconnu';
        const matchedPath = result?.matchedPath || result?.path || matchedFile;
        const reason = result?.reason;
        const accordRef = result?.accord_reference;

        if (isDuplicate) {
          let reasonText = '';
          if (reason === 'exact_match') {
            reasonText = 'Fichier identique — déjà soumis précédemment';
          } else if (reason === 'same_reference') {
            reasonText = `Même référence d'accord détectée : ${accordRef}`;
          } else {
            reasonText = `Score de similarité: ${(score * 100).toFixed(1)}%`;
          }
          this.duplicateAccordWarning = {
            filename: file.name, matchedFile, matchedPath,
            confidence: score, score, reason: reasonText
          };
        }
      },
      error: (err) => {
        this.isCheckingAccordDuplicate = false;
        console.warn('Service IA indisponible pour accord:', err.message);
      }
    });
  }

  removeAccordFile(): void {
    this.accordFile = null;
    this.accordFileName = '';
    this.justificatifsCheckboxes.patchValue({ accordAdded: false, accordReadable: false });
  }

  // ==================== ACTION METHODS ====================
  onCancel(): void {
    if (confirm('Voulez-vous vraiment annuler ?')) {
      localStorage.removeItem('expenseNoteDraft');
      this.router.navigate(['/Myexpense-notes']);
    }
  }

  onSaveDraft(): void {
    const draftData = {
      formData: this.expenseNoteForm.value,
      lineFiles: Array.from(this.lineFiles.entries()).map(([index, file]) => ({ index, fileName: file.name, fileType: file.type })),
      accordFile: this.accordFile ? { fileName: this.accordFile.name, fileType: this.accordFile.type } : null,
      originalAmountsInTND: Array.from(this.originalAmountsInTND.entries()),
      savedAt: new Date().toISOString()
    };
    localStorage.setItem('expenseNoteDraft', JSON.stringify(draftData));
    this.showSuccess('Brouillon sauvegardé !');
  }

  // ==================== CALCULATIONS & VALIDATIONS ====================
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
        if (!value || value.toString().trim() === '') return false;
      }
    }
    return true;
  }

  isAllJustificatifsPresent(): boolean {
    return this.expenseLines.controls.every((_, index) => this.lineFiles.has(index) || (this.editingNoteId && this.existingFacturePaths[index]));
  }

  getCheckedConfirmationsCount(): number {
    const controls = this.justificatifsCheckboxes.controls;
    return (controls['accordAdded']?.value ? 1 : 0) + (controls['accordReadable']?.value ? 1 : 0) +
           (controls['facturesAdded']?.value ? 1 : 0) + (controls['facturesReadable']?.value ? 1 : 0);
  }

  get areConfirmationsChecked(): boolean {
    return this.justificatifsCheckboxes.valid;
  }

  get isFormValid(): boolean {
    return this.expenseNoteForm.valid && this.isAllJustificatifsPresent() &&
           this.expenseLines.controls.every((_, i) => this.isLineValid(i)) &&
           (this.editingNoteId ? true : this.accordFile !== null) && this.areConfirmationsChecked;
  }

  get justificatifsProgress(): { completed: number; total: number; percentage: number } {
    const totalLines = this.expenseLines.length;
    const totalRequired = totalLines + 3;
    let completed = 0;
    for (let i = 0; i < totalLines; i++) if (this.lineFiles.has(i) || (this.editingNoteId && this.existingFacturePaths[i])) completed++;
    if (this.accordFile || (this.editingNoteId && this.existingAccordPath)) completed++;
    if (this.justificatifsCheckboxes?.get('accordReadable')?.value) completed++;
    if (this.justificatifsCheckboxes?.get('facturesReadable')?.value) completed++;
    const percentage = totalRequired > 0 ? (completed / totalRequired) * 100 : 0;
    return { completed, total: totalRequired, percentage };
  }

  getDuplicateWarning(lineIndex: number): any | null {
    const file = this.lineFiles.get(lineIndex);
    return file ? this.duplicateWarnings.find(w => w.filename === file.name) || null : null;
  }

  // ==================== FIELD EXTRACTION ====================
  private extractAndFillFields(file: File, lineIndex: number): void {
  const line = this.expenseLines.at(lineIndex) as FormGroup;
  const categoryId = line.get('categoryId')?.value;
  if (!categoryId) return;
  
  const categoryFields = this.getCategoryFields(categoryId).map(f => f.fieldName);
  const allFields = [...new Set([
    'amount', 'expenseDate', 'description', 'currency',
    'invoice_date', 'date_facture',
    ...categoryFields
  ])];
  
  console.log('═══════════════════════════════════════════════════════════════');
  console.log(`🔍 [EXTRACTION] Ligne ${lineIndex} - ${allFields.length} champs demandés`);
  console.log(`📋 Champs:`, allFields);
  
  this.isExtractingFields = true;
  
  this.expenseApi.extractFieldsFromFile(file, allFields).subscribe({
    next: (result: any) => {
      this.isExtractingFields = false;
      
      this.extractedDataPerLine.set(lineIndex, {
        ocrText: result?.ocrText || '',
        structuredJson: result?.structured || null
      });
      
      this.applyExtractedFieldsGeneric(lineIndex, result?.fields || {});
      
      console.log(`✅ [EXTRACTION] Terminée pour ligne ${lineIndex}`);
    },
    error: (err) => {
      this.isExtractingFields = false;
      console.error(`❌ [EXTRACTION] Erreur ligne ${lineIndex}:`, err);
    }
  });
}
private applyExtractedFieldsEnhanced(lineIndex: number, fields: Record<string, string>): void {
  const line = this.expenseLines.at(lineIndex) as FormGroup;
  if (!line) return;

  let filledCount = 0;
  const filledFields: Record<string, string> = {};

  // Helper de normalisation
  const normalize = (str: string) =>
    str.toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');

  // Récupération des champs SELECT de la catégorie
  const categoryId = line.get('categoryId')?.value;
  let selectFieldsMap = new Map<string, string[]>();
  if (categoryId) {
    const categoryFields = this.getCategoryFields(categoryId);
    categoryFields.forEach(f => {
      if (f.fieldType === 'SELECT' && f.fieldOptions) {
        const options = this.categoryService.parseFieldOptions(f.fieldOptions);
        selectFieldsMap.set(f.fieldName, options);
      }
    });
  }

  // ✅ 1. Extraction PRIORITAIRE de la date de facture (pour la comparaison)
  let invoiceDate: string | null = null;
  
  // Chercher la date dans différents champs possibles
  const possibleDateFields = ['invoice_date', 'date_facture', 'facture_date', 'invoiceDate', 'dateInvoice'];
  for (const dateField of possibleDateFields) {
    if (fields[dateField]) {
      invoiceDate = this.parseDateFromString(fields[dateField]);
      if (invoiceDate) {
        console.log(`📅 [DATE EXTRACT] Date facture trouvée dans '${dateField}': ${invoiceDate}`);
        filledFields['invoice_date'] = invoiceDate;
        filledCount++;
        break;
      }
    }
  }
  
  // Si aucune date de facture trouvée, chercher dans le structured JSON
  const extractedData = this.extractedDataPerLine.get(lineIndex);
  if (!invoiceDate && extractedData?.structuredJson) {
    const structured = extractedData.structuredJson;
    for (const dateField of possibleDateFields) {
      if (structured[dateField]) {
        invoiceDate = this.parseDateFromString(structured[dateField]);
        if (invoiceDate) {
          console.log(`📅 [DATE EXTRACT] Date facture trouvée dans structured.${dateField}: ${invoiceDate}`);
          filledFields['invoice_date'] = invoiceDate;
          filledCount++;
          break;
        }
      }
    }
  }

  // ✅ 2. Détection de la devise
  let extractedCurrencyCode: string | null = null;
  for (const [key, val] of Object.entries(fields)) {
    const lowerKey = key.toLowerCase();
    if (lowerKey === 'currency' || lowerKey === 'devise' || lowerKey === 'monnaie') {
      extractedCurrencyCode = val.toString().trim().toUpperCase();
      delete fields[key];
      break;
    }
    const match = val.toString().match(/[\$€£¥]|TND|USD|EUR/);
    if (match) {
      const symbol = match[0];
      if (symbol === '€') extractedCurrencyCode = 'EUR';
      else if (symbol === '$') extractedCurrencyCode = 'USD';
      else if (symbol === '£') extractedCurrencyCode = 'GBP';
      else if (symbol === 'TND') extractedCurrencyCode = 'TND';
      else if (symbol === 'USD') extractedCurrencyCode = 'USD';
      else if (symbol === 'EUR') extractedCurrencyCode = 'EUR';
      if (extractedCurrencyCode) {
        delete fields[key];
        break;
      }
    }
  }

  // ✅ 3. Traitement du montant
  if (fields['amount']) {
    const amountRaw = fields['amount'];
    const cleaned = amountRaw.toString().replace(',', '.').replace(/[^\d.]/g, '');
    const extractedAmount = parseFloat(cleaned);
    if (!isNaN(extractedAmount) && extractedAmount > 0) {
      let displayAmount: number, amountInTND: number;
      if (extractedCurrencyCode && extractedCurrencyCode !== 'TND') {
        amountInTND = this.currencyService.convertAmount(extractedAmount, extractedCurrencyCode, 'TND');
        displayAmount = this.convertFromTNDToCurrent(amountInTND);
      } else if (extractedCurrencyCode === 'TND') {
        amountInTND = extractedAmount;
        displayAmount = this.convertFromTNDToCurrent(amountInTND);
      } else {
        displayAmount = extractedAmount;
        amountInTND = this.convertFromCurrentToTND(displayAmount);
      }
      const amountControl = line.get('amount');
      if (amountControl) {
        amountControl.setValue(displayAmount, { emitEvent: false });
        this.originalAmountsInTND.set(lineIndex, amountInTND);
        filledFields['amount'] = `${displayAmount} (${this.currentCurrency?.code})`;
        filledCount++;
      }
    }
    delete fields['amount'];
  }

  // ✅ 4. Traitement de la date de dépense (expenseDate) avec priorité à la date de facture si disponible
  if (fields['expenseDate'] || invoiceDate) {
    // Utiliser la date de facture comme date de dépense si disponible
    const dateToUse = invoiceDate || this.parseDateFromString(fields['expenseDate']);
    if (dateToUse) {
      const expenseDateControl = line.get('expenseDate');
      if (expenseDateControl) {
        expenseDateControl.setValue(dateToUse, { emitEvent: false });
        filledFields['expenseDate'] = dateToUse;
        filledCount++;
        
        // ✅ Ajouter un warning si les dates ne correspondent pas
        const formDate = line.get('expenseDate')?.value;
        if (formDate && formDate !== dateToUse) {
          console.warn(`⚠️ [DATE MISMATCH] Date formulaire: ${formDate} | Date facture: ${dateToUse}`);
          // Optionnel: Afficher un message à l'utilisateur
          this.showWarning(`La date de la facture (${dateToUse}) ne correspond pas à la date saisie (${formDate})`);
        }
      }
    }
    delete fields['expenseDate'];
  }

  // ✅ 5. Traitement des autres champs (inchangé)
  for (const [fieldName, value] of Object.entries(fields)) {
    if (!value || value.toString().trim() === '') continue;

    let targetControl: AbstractControl | null = null;
    let actualControlName: string | null = null;
    const exactMatch = Object.keys(line.controls).find(key => key.toLowerCase() === fieldName.toLowerCase());
    if (exactMatch) {
      targetControl = line.get(exactMatch);
      actualControlName = exactMatch;
    } else {
      const normTarget = normalize(fieldName);
      for (const key of Object.keys(line.controls)) {
        if (normalize(key) === normTarget) {
          targetControl = line.get(key);
          actualControlName = key;
          break;
        }
      }
      if (!targetControl) {
        for (const key of Object.keys(line.controls)) {
          if (normalize(key).includes(normTarget) || normTarget.includes(normalize(key))) {
            targetControl = line.get(key);
            actualControlName = key;
            break;
          }
        }
      }
    }
    if (!targetControl || !actualControlName) continue;

    const currentValue = targetControl.value;
    const rawValue = value.toString().trim();

    // Gestion SELECT
    if (selectFieldsMap.has(actualControlName)) {
      const allowedOptions = selectFieldsMap.get(actualControlName)!;
      let matchedOption: string | null = null;

      matchedOption = allowedOptions.find(opt => opt === rawValue) || null;
      if (!matchedOption) {
        matchedOption = allowedOptions.find(opt => opt.toLowerCase() === rawValue.toLowerCase()) || null;
      }
      if (!matchedOption) {
        for (const [iaValue, synonyms] of Object.entries(this.selectSynonyms)) {
          if (iaValue.toLowerCase() === rawValue.toLowerCase() ||
              synonyms.some(syn => syn.toLowerCase() === rawValue.toLowerCase())) {
            matchedOption = allowedOptions.find(opt =>
              opt.toLowerCase() === iaValue.toLowerCase() ||
              synonyms.some(syn => syn.toLowerCase() === opt.toLowerCase())
            ) || null;
            if (matchedOption) break;
          }
        }
      }
      if (!matchedOption) {
        matchedOption = allowedOptions.find(opt =>
          opt.toLowerCase().includes(rawValue.toLowerCase()) ||
          rawValue.toLowerCase().includes(opt.toLowerCase())
        ) || null;
      }

      if (matchedOption) {
        targetControl.setValue(matchedOption, { emitEvent: false });
        filledFields[actualControlName] = matchedOption;
        filledCount++;
      }
      continue;
    }

    // Gestion des dates
    if (actualControlName.toLowerCase().includes('date') && actualControlName !== 'expenseDate') {
      const isoDate = this.parseDateFromString(rawValue);
      if (isoDate && (!currentValue || currentValue === this.today)) {
        targetControl.setValue(isoDate, { emitEvent: false });
        filledFields[actualControlName] = isoDate;
        filledCount++;
      }
      continue;
    }

    // Gestion NUMBER
    if (actualControlName.toLowerCase().includes('nuit') ||
        actualControlName.toLowerCase().includes('personne') ||
        actualControlName.toLowerCase().includes('km')) {
      const numVal = parseInt(rawValue.replace(/[^\d]/g, ''), 10);
      if (!isNaN(numVal)) {
        targetControl.setValue(numVal, { emitEvent: false });
        filledFields[actualControlName] = String(numVal);
        filledCount++;
      }
      continue;
    }

    // Gestion TEXT par défaut
    if (rawValue.length >= 1) {
      targetControl.setValue(rawValue, { emitEvent: false });
      filledFields[actualControlName] = rawValue;
      filledCount++;
    }
  }

  if (filledCount > 0) {
    this.extractionResults.set(lineIndex, filledFields);
    line.markAsTouched();
  }
}
private parseDateFromString(dateStr: string): string | null {
  if (!dateStr) return null;
  
  // ✅ NETTOYER LA CHAÎNE : enlever les sauts de ligne et espaces multiples
  let cleaned = dateStr.toString().trim();
  cleaned = cleaned.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim();
  
  // Enlever les préfixes comme "Date :" ou "Date:"
  cleaned = cleaned.replace(/^Date\s*:\s*/i, '');
  
  // 📅 FORMAT FRANÇAIS: "Mercredi 20 mars 2024" ou "20 mars 2024"
  const frenchDateMatch = cleaned.match(/(?:[A-Za-z]+ )?(\d{1,2}) ([A-Za-zàâäéèêëîïôöùûüç]+) (\d{4})/i);
  if (frenchDateMatch) {
    const day = parseInt(frenchDateMatch[1], 10);
    const monthName = frenchDateMatch[2].toLowerCase();
    const year = parseInt(frenchDateMatch[3], 10);
    
    const frenchMonths: Record<string, string> = {
      'janvier': '01', 'février': '02', 'mars': '03', 'avril': '04',
      'mai': '05', 'juin': '06', 'juillet': '07', 'août': '08',
      'septembre': '09', 'octobre': '10', 'novembre': '11', 'décembre': '12'
    };
    
    const month = frenchMonths[monthName];
    if (month) {
      const result = `${year}-${month}-${String(day).padStart(2, '0')}`;
      console.log(`📅 [DATE PARSE] "${dateStr}" → ${result}`);
      return result;
    }
  }
  
  // Enlever l'heure SEULEMENT pour les autres formats (après avoir tenté le format français)
  cleaned = cleaned.split(' ')[0];
  
  // Format: JJ/MM/AAAA
  let slashMatch = cleaned.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    let day = parseInt(slashMatch[1], 10);
    let month = parseInt(slashMatch[2], 10);
    let year = parseInt(slashMatch[3], 10);
    if (month > 12) {
      const temp = day;
      day = month;
      month = temp;
    }
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  
  // Format: AAAA-MM-JJ
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    return cleaned;
  }
  
  // Format: JJ-MM-AAAA
  let dashMatch = cleaned.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (dashMatch) {
    let day = parseInt(dashMatch[1], 10);
    let month = parseInt(dashMatch[2], 10);
    let year = parseInt(dashMatch[3], 10);
    if (month > 12) {
      const temp = day;
      day = month;
      month = temp;
    }
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  
  // Format: MMM DD YYYY ou similaire
  const parsed = new Date(cleaned);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }
  
  console.warn(`⚠️ [DATE PARSE] Impossible de parser: "${dateStr}"`);
  return null;
}
// ✅ AJOUTER CETTE MÉTHODE (mettez-la après extractAndFillFields)
private detectCurrency(structured: any): string {
  // 1. Vérifier dans les champs explicites
  if (structured.currency) return structured.currency;
  if (structured.devise) return structured.devise;
  
  // 2. Vérifier dans TOUS les champs de montant possibles
  const amountFields = ['total', 'total_ttc', 'total_ht', 'amount', 'montant', 'subtotal'];
  
  for (const field of amountFields) {
    const value = structured[field];
    if (value) {
      const valueStr = value.toString();
      if (valueStr.includes('€') || valueStr.includes('EUR')) return 'EUR';
      if (valueStr.includes('$') || valueStr.includes('USD')) return 'USD';
      if (valueStr.includes('£')) return 'GBP';
    }
  }
  
  // 3. Vérifier dans les items
  const items = structured.items || [];
  for (const item of items) {
    const price = item.price?.toString() || '';
    if (price.includes('€') || price.includes('EUR')) return 'EUR';
    if (price.includes('$') || price.includes('USD')) return 'USD';
  }
  
  // 4. Défaut
  return 'TND';
}
private applyExtractedFieldsGeneric(lineIndex: number, fields: Record<string, string>): void {
  const line = this.expenseLines.at(lineIndex) as FormGroup;
  if (!line) return;

  let filledCount = 0;
  const filledFields: Record<string, string> = {};

  const extractedData = this.extractedDataPerLine.get(lineIndex);
  const ocrText = extractedData?.ocrText || '';
  const structuredJson = extractedData?.structuredJson || null;

  const allAvailableData: Record<string, any> = {};
  Object.assign(allAvailableData, fields);
  if (structuredJson && typeof structuredJson === 'object') {
    Object.assign(allAvailableData, structuredJson);
  }
  if (ocrText) {
    allAvailableData['_ocrText'] = ocrText;
  }
   // ✅ ========== AJOUTER CE BLOC ICI ==========
  // Traitement PRIORITAIRE de la devise (avant tout)
  let detectedCurrency: string | null = null;
  
  // 1. Chercher dans les champs explicites 'currency'
  if (fields['currency']) {
    detectedCurrency = fields['currency'].toString().trim().toUpperCase();
  }
  // 2. Chercher dans structuredJson
  else if (structuredJson?.currency) {
    detectedCurrency = structuredJson.currency.toString().trim().toUpperCase();
  }
  // 3. Chercher dans le total_ttc (ex: "142.00€")
  else if (structuredJson?.total_ttc) {
    const totalStr = structuredJson.total_ttc.toString();
    if (totalStr.includes('€') || totalStr.includes('EUR')) detectedCurrency = 'EUR';
    else if (totalStr.includes('$') || totalStr.includes('USD')) detectedCurrency = 'USD';
  }
  // 4. Chercher dans les items
  else if (structuredJson?.items && structuredJson.items.length > 0) {
    for (const item of structuredJson.items) {
      const price = item.price?.toString() || '';
      if (price.includes('€') || price.includes('EUR')) {
        detectedCurrency = 'EUR';
        break;
      }
      if (price.includes('$') || price.includes('USD')) {
        detectedCurrency = 'USD';
        break;
      }
    }
  }
  
  // Si une devise a été détectée
  if (detectedCurrency) {
    // Nettoyer la devise
    if (detectedCurrency.includes('€') || detectedCurrency.includes('EUR')) detectedCurrency = 'EUR';
    else if (detectedCurrency.includes('$') || detectedCurrency.includes('USD')) detectedCurrency = 'USD';
    else if (detectedCurrency.includes('£')) detectedCurrency = 'GBP';
    else if (detectedCurrency.includes('TND') || detectedCurrency.includes('DT')) detectedCurrency = 'TND';
    
    // STOCKER dans les Maps !!!
    this.lineInvoiceCurrency.set(lineIndex, detectedCurrency);
    
    // Calculer le taux de conversion
    if (detectedCurrency !== 'TND') {
      const rate = this.currencyService.getExchangeRate('TND', detectedCurrency);
      this.lineRateToTND.set(lineIndex, rate);
      console.log(`💰 [CURRENCY] Devise détectée: ${detectedCurrency}, taux: ${rate}`);
    } else {
      this.lineRateToTND.set(lineIndex, 1.0);
      console.log(`💰 [CURRENCY] Devise détectée: ${detectedCurrency}`);
    }
    
    filledFields['currency'] = detectedCurrency;
    filledCount++;
  } else {
    console.log(`⚠️ [CURRENCY] Aucune devise détectée pour ligne ${lineIndex}`);
  }
  // ✅ ENRICHISSEMENT AUTOMATIQUE
  this.enrichFromDocumentType(allAvailableData, structuredJson);
  this.enrichFromBooleanFields(allAvailableData, structuredJson);
  this.enrichFromOCR(allAvailableData, ocrText, structuredJson);
  this.enrichFromItems(allAvailableData, structuredJson);

  console.log(`📊 [GENERIC] Tous les champs disponibles (${Object.keys(allAvailableData).length}):`, 
              Object.keys(allAvailableData));

  // ==================== TRAITEMENT PRIORITAIRE DE LA DATE ====================
  // Traiter expenseDate séparément et en priorité pour éviter les faux positifs
  // ==================== TRAITEMENT PRIORITAIRE DE LA DATE ====================
const expenseDateControl = line.get('expenseDate');
if (expenseDateControl) {
  console.log(`🔄 [expenseDate] recherche prioritaire...`);
  let dateFound: any = null;
  
  // 1. Chercher dans les champs de date explicites (inclure check_in/check_out)
  const dateFields = ['invoice_date', 'date_facture', 'invoiceDate', 'dateInvoice', 'facture_date', 'date', 'check_in', 'check_out', 'arrival_date', 'departure_date'];
  for (const dateField of dateFields) {
    if (allAvailableData[dateField]) {
      dateFound = allAvailableData[dateField];
      console.log(`🔍 [expenseDate] trouvé dans ${dateField}: ${dateFound}`);
      break;
    }
  }
  
  // 2. Chercher dans structuredJson
  if (!dateFound && structuredJson) {
    for (const dateField of dateFields) {
      if (structuredJson[dateField]) {
        dateFound = structuredJson[dateField];
        console.log(`🔍 [expenseDate] trouvé dans structured.${dateField}: ${dateFound}`);
        break;
      }
    }
  }
  
  // 3. Chercher dans l'OCR avec des patterns améliorés
  if (!dateFound && ocrText) {
    const datePatterns = [
      /Date\s+d['']arrivée\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i,
      /Date\s+de\s+début\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i,
      /Arrivée\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i,
      /Check-in\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i,
      /Date\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i,
      /(\d{1,2}\/\d{1,2}\/\d{4})/,
      /(\d{4}-\d{2}-\d{2})/
    ];
    for (const pattern of datePatterns) {
      const match = ocrText.match(pattern);
      if (match && match[1]) {
        dateFound = match[1];
        console.log(`🔍 [expenseDate] trouvé dans OCR: ${dateFound}`);
        break;
      }
    }
  }
  
  // 4. Si trouvé, parser et assigner
  if (dateFound) {
    const parsedDate = this.parseDateFromString(dateFound.toString());
    if (parsedDate) {
      expenseDateControl.setValue(parsedDate, { emitEvent: false });
      filledFields['expenseDate'] = parsedDate;
      filledCount++;
      console.log(`✅ [expenseDate] = ${parsedDate}`);
    } else {
      console.log(`❌ [expenseDate] impossible de parser: ${dateFound}`);
    }
  } else {
    console.log(`❌ [expenseDate] aucune date trouvée`);
  }
}

  // ==================== TRAITEMENT DES AUTRES CHAMPS ====================
  Object.keys(line.controls).forEach(controlName => {
    // Ignorer categoryId et expenseDate (déjà traité)
    if (controlName === 'categoryId' || controlName === 'expenseDate') return;
    
    const control = line.get(controlName);
    if (!control) return;
    
    // Si déjà rempli, passer
    if (control.value && control.value !== '' && control.value !== 0 && control.value !== null) {
      console.log(`⏭️ [${controlName}] déjà rempli: ${control.value}`);
      return;
    }
    
    let foundValue: any = null;
    
    // Recherche par correspondance
    foundValue = this.findMatchingValue(controlName, allAvailableData);
    // Si rien trouvé, utiliser la nouvelle méthode générique
    if (foundValue === null || foundValue === undefined || foundValue === '') {
      foundValue = this.findGenericMatch(controlName, allAvailableData);
    }
    if (foundValue !== null && foundValue !== undefined && foundValue !== '') {
      const processedValue = this.processValueByType(controlName, foundValue, allAvailableData, lineIndex, control, filledFields);
      if (processedValue !== null && processedValue !== '' && processedValue !== 0) {
        filledCount++;
      }
    } else {
      console.log(`❌ [${controlName}] Aucune valeur trouvée`);
    }
  });
  
  // Traitement SELECT
  this.handleSelectFields(line, allAvailableData, filledFields);

  if (Object.keys(filledFields).length > 0) {
    this.extractionResults.set(lineIndex, filledFields);
    line.markAsTouched();
    console.log(`📊 [RÉSUMÉ] ${Object.keys(filledFields).length} champ(s) rempli(s):`, filledFields);
  }
}
private enrichFromDocumentType(allAvailableData: Record<string, any>, structuredJson: any): void {
  if (!structuredJson?.document_type) return;
  
  const docType = structuredJson.document_type.toLowerCase();
  
  const typeMapping: Record<string, string> = {
    'train_ticket': 'Train',
    'flight_ticket': 'Avion',
    'plane_ticket': 'Avion',
    'car_ticket': 'Voiture',
    'rental_car': 'Voiture',
    'bus_ticket': 'Bus',
    'taxi_ticket': 'Taxi',
    'fuel_receipt': 'Voiture',
    'hotel_receipt': 'Hébergement',
    'restaurant_receipt': 'Restauration'
  };
  
  if (typeMapping[docType] && !allAvailableData['transport_type']) {
    allAvailableData['transport_type'] = typeMapping[docType];
    console.log(`🔄 [ENRICH] transport_type = ${typeMapping[docType]} (basé sur document_type: ${docType})`);
  }
  
  // Ajouter tous les champs utiles du structured JSON
  const excludeKeys = ['document_type', 'merchant_name', 'items', '_ocrText'];
  for (const [key, value] of Object.entries(structuredJson)) {
    if (value !== null && value !== undefined && value !== '' && !excludeKeys.includes(key)) {
      if (!allAvailableData[key]) {
        allAvailableData[key] = value;
        console.log(`🔄 [ENRICH] ${key} = ${typeof value === 'object' ? JSON.stringify(value) : value}`);
      }
    }
  }
}

private enrichFromBooleanFields(allAvailableData: Record<string, any>, structuredJson: any): void {
  if (!structuredJson) return;
  
  const booleanFields = ['train_ticket', 'flight_ticket', 'bus_ticket', 'taxi_ticket'];
  const typeMap: Record<string, string> = {
    'train_ticket': 'Train',
    'flight_ticket': 'Avion',
    'bus_ticket': 'Bus',
    'taxi_ticket': 'Taxi'
  };
  
  for (const field of booleanFields) {
    if (structuredJson[field] === true && !allAvailableData['transport_type']) {
      allAvailableData['transport_type'] = typeMap[field];
      console.log(`🔄 [ENRICH] transport_type = ${typeMap[field]} (basé sur ${field}=true)`);
    }
  }
}

private enrichFromOCR(allAvailableData: Record<string, any>, ocrText: string, structuredJson: any): void {
  if (!ocrText) return;
  
  // Origin depuis OCR si non trouvé
  if (!allAvailableData['origin'] && !structuredJson?.origin) {
    const originMatch = ocrText.match(/de\s+([A-Za-zÀ-ÿ\s]+?)(?:\s+à|\n|$)/i);
    if (originMatch && originMatch[1]) {
      allAvailableData['origin'] = originMatch[1].trim();
      console.log(`🔄 [ENRICH] origin = ${allAvailableData['origin']} (depuis OCR)`);
    }
  }
  
  // Destination depuis OCR si non trouvée
  if (!allAvailableData['destination'] && !structuredJson?.destination) {
    const destMatch = ocrText.match(/à\s+([A-Za-zÀ-ÿ\s]+?)(?:\n|\.|$)/i);
    if (destMatch && destMatch[1]) {
      allAvailableData['destination'] = destMatch[1].trim();
      console.log(`🔄 [ENRICH] destination = ${allAvailableData['destination']} (depuis OCR)`);
    }
  }
}

// ==================== MÉTHODES HELPER ====================
private findMatchingValue(controlName: string, allAvailableData: Record<string, any>): any {
  // ✅ CORRECTION : Mapping explicite pour expenseDate
  if (controlName === 'expenseDate') {
    // Chercher dans les champs de date possibles
    const possibleDateFields = ['invoice_date', 'date_facture', 'invoiceDate', 'dateInvoice', 'facture_date'];
    for (const field of possibleDateFields) {
      if (allAvailableData[field]) {
        console.log(`🔍 [DATE MAPPING] expenseDate ← ${field} = ${allAvailableData[field]}`);
        return allAvailableData[field];
      }
    }
    // Chercher dans structuredJson
    const structured = allAvailableData['structuredJson'];
    if (structured) {
      for (const field of possibleDateFields) {
        if (structured[field]) {
          console.log(`🔍 [DATE MAPPING] expenseDate ← structured.${field} = ${structured[field]}`);
          return structured[field];
        }
      }
    }
  }
  // 1. Correspondance exacte
  if (allAvailableData[controlName] !== undefined) {
    return allAvailableData[controlName];
  }
  
  // ✅ AJOUT: Correspondance pour les variantes orthographiques
  const fieldVariants: Record<string, string[]> = {
    'vehicule': ['vehicle', 'car', 'voiture', 'auto'],
    'kilometrage': ['kilometerage', 'mileage', 'distance', 'km']
  };
  
  if (fieldVariants[controlName]) {
    for (const variant of fieldVariants[controlName]) {
      if (allAvailableData[variant] !== undefined) {
        console.log(`🔍 [VARIANT] ${controlName} = ${allAvailableData[variant]} (depuis ${variant})`);
        return allAvailableData[variant];
      }
    }
  }
  
  // 2. Correspondance insensible à la casse
  const lowerName = controlName.toLowerCase();
  for (const [key, value] of Object.entries(allAvailableData)) {
    if (key.toLowerCase() === lowerName && value) {
      return value;
    }
  }
  
  // 3. Correspondance normalisée
  const normalizedName = this.normalizeString(controlName);
  for (const [key, value] of Object.entries(allAvailableData)) {
    if (this.normalizeString(key) === normalizedName && value) {
      return value;
    }
  }
  
  // ✅ 4. EXTRACTION DYNAMIQUE DEPUIS L'OCR
  const ocrText = allAvailableData['_ocrText'] || '';
  if (ocrText) {
    // Pour les champs numériques (quantités, nombres)
    if (controlName.match(/nombre|quantite|qty|quantity|personnes|couverts|nb/i)) {
      // Chercher "MotClé : valeur" ou "MotClé valeur"
      const keywords = controlName.replace(/[_-]/g, ' ').split(' ');
      for (const keyword of keywords) {
        if (keyword.length > 2) {
          const pattern = new RegExp(`${keyword}\\s*:?\\s*(\\d+)`, 'i');
          const match = ocrText.match(pattern);
          if (match) {
            const value = parseInt(match[1], 10);
            console.log(`🔍 [OCR] ${controlName} = ${value} (trouvé via '${keyword}')`);
            return value;
          }
        }
      }
      
      // Chercher la plus grande quantité dans les lignes
      const quantityMatches = ocrText.match(/\n(\d+)\s*\n/g);
      if (quantityMatches && quantityMatches.length > 0) {
        const quantities = quantityMatches.map((match: string) => {
          const numMatch = match.match(/\d+/);
          return numMatch ? parseInt(numMatch[0], 10) : 0;
        });
        const maxQuantity = Math.max(...quantities);
        if (maxQuantity > 1 && maxQuantity < 20) {
          console.log(`🔍 [OCR] ${controlName} = ${maxQuantity} (plus grande quantité trouvée)`);
          return maxQuantity;
        }
      }
    }
    
    // Pour les champs de type (repas_type, transport_type, etc.)
    if (controlName.match(/type|category|kind/i)) {
      
      // ✅ PRIORITÉ 1: Chercher "Déjeuner", "Dîner", "Petit-déjeuner"
      const mealMatch = ocrText.match(/(Déjeuner|Dîner|Petit-déjeuner)(?:\s+d['’]affaires)?/i);
      if (mealMatch) {
        let mealType = mealMatch[1];
        if (ocrText.match(/d['’]affaires/)) {
          mealType = mealType + " d'affaires";
        }
        console.log(`🔍 [OCR] ${controlName} = ${mealType}`);
        return mealType;
      }
      
      // ✅ PRIORITÉ 2: Chercher le champ "Objet" ou "reason"
      const objetMatch = ocrText.match(/Objet\s*:?\s*([^\n]+)/i);
      if (objetMatch && objetMatch[1]) {
        let objet = objetMatch[1].trim();
        if (objet.toLowerCase().includes('repas')) {
          let cleanType = objet.replace(/[-–].*$/, '').trim();
          if (cleanType.length > 0 && cleanType.length < 50) {
            console.log(`🔍 [OCR] ${controlName} = ${cleanType}`);
            return cleanType;
          }
        }
      }
      
      // ✅ PRIORITÉ 3: Recherche générique
      const keywords = controlName.replace(/[_-]/g, ' ').split(' ');
      for (const keyword of keywords) {
        if (keyword.length > 2) {
          const pattern = new RegExp(`${keyword}\\s*:?\\s*([^\\n]{3,50})`, 'i');
          const match = ocrText.match(pattern);
          if (match && match[1]) {
            let value = match[1].trim();
            value = value.replace(/[-–].*$/, '').trim();
            if (value.length > 0 && value.length < 50) {
              console.log(`🔍 [OCR] ${controlName} = ${value}`);
              return value;
            }
          }
        }
      }
    }
    
    // Pour les champs texte génériques
    const textMatch = ocrText.match(new RegExp(`${controlName}\\s*:?\\s*([^\\n]{3,100})`, 'i'));
    if (textMatch && textMatch[1]) {
      const value = textMatch[1].trim();
      console.log(`🔍 [OCR] ${controlName} = ${value} (recherche directe)`);
      return value;
    }
    
    // ✅ AJOUT: Recherche spécifique pour kilometrage et vehicule dans l'OCR
    if (controlName === 'kilometrage' || controlName.match(/km|distance/i)) {
      const extracted = this.extractNumberFromOCR(ocrText, ['kilométrage', 'km', 'distance', 'kilometerage']);
      if (extracted !== null) return extracted;
    }
    
    if (controlName === 'vehicule' || controlName.match(/vehicle|car|voiture/i)) {
      const extracted = this.extractTextFromOCR(ocrText, ['véhicule', 'vehicle', 'voiture', 'immatriculation']);
      if (extracted !== null) return extracted;
    }
    
    if (controlName.toLowerCase().includes('date')) {
      const extractedDate = this.extractDateFromOCR(ocrText);
      if (extractedDate) {
        const parsedDate = this.parseDateFromString(extractedDate);
        if (parsedDate) return parsedDate;
      }
    }
  }
  
  // 5. Valeur par défaut intelligente basée sur le contexte
  if (controlName === 'repas_type' && allAvailableData['document_type'] === 'restaurant_receipt') {
    const defaultType = 'Déjeuner d\'affaires';
    console.log(`📝 [DEFAULT] ${controlName} = ${defaultType}`);
    return defaultType;
  }
  
  if (controlName === 'nombre_personnes' && allAvailableData['document_type'] === 'restaurant_receipt') {
    const defaultPersons = 1;
    console.log(`📝 [DEFAULT] ${controlName} = ${defaultPersons}`);
    return defaultPersons;
  }
  
  return null;
}
private enrichFromItems(allAvailableData: Record<string, any>, structuredJson: any): void {
  if (!structuredJson?.items || !Array.isArray(structuredJson.items)) return;
  
  // Parcourir tous les items pour extraire des informations
  for (const item of structuredJson.items) {
    const itemName = item.name?.toLowerCase() || '';
    const itemPrice = item.price?.toString() || '';
    
    // Détecter des quantités dans les noms d'items
    const quantityMatch = itemName.match(/^(\d+)\s*x\s*/) || itemName.match(/(\d+)\s*(?:personnes?|couverts?|repas)/);
    if (quantityMatch && !allAvailableData['nombre_personnes']) {
      const qty = parseInt(quantityMatch[1], 10);
      allAvailableData['nombre_personnes'] = qty;
      console.log(`🔄 [ITEMS] nombre_personnes = ${qty} (depuis item: ${item.name})`);
    }
    
    // Détecter le type de repas
    if (!allAvailableData['repas_type']) {
      if (itemName.includes('dejeuner') || itemName.includes('lunch')) {
        allAvailableData['repas_type'] = 'Déjeuner';
        console.log(`🔄 [ITEMS] repas_type = Déjeuner`);
      } else if (itemName.includes('diner') || itemName.includes('dinner')) {
        allAvailableData['repas_type'] = 'Dîner';
        console.log(`🔄 [ITEMS] repas_type = Dîner`);
      } else if (itemName.includes('petit-dejeuner') || itemName.includes('breakfast')) {
        allAvailableData['repas_type'] = 'Petit-déjeuner';
        console.log(`🔄 [ITEMS] repas_type = Petit-déjeuner`);
      }
    }
  }
  
  // Si plusieurs items avec la même quantité, c'est probablement le nombre de personnes
  if (!allAvailableData['nombre_personnes']) {
    const quantities = new Map<number, number>();
    for (const item of structuredJson.items) {
      const qtyMatch = item.name?.match(/^(\d+)/);
      if (qtyMatch) {
        const qty = parseInt(qtyMatch[1], 10);
        quantities.set(qty, (quantities.get(qty) || 0) + 1);
      }
    }
    
    // La quantité la plus fréquente est probablement le nombre de personnes
    let maxFreq = 0;
    let mostFrequentQty = 1;
    for (const [qty, freq] of quantities) {
      if (freq > maxFreq && qty > 0 && qty < 20) {
        maxFreq = freq;
        mostFrequentQty = qty;
      }
    }
    if (mostFrequentQty > 1) {
      allAvailableData['nombre_personnes'] = mostFrequentQty;
      console.log(`🔄 [ITEMS] nombre_personnes = ${mostFrequentQty} (quantité la plus fréquente)`);
    }
  }
}
private processValueByType(controlName: string, value: any, allAvailableData: Record<string, any>, 
                           lineIndex: number, control: AbstractControl, filledFields: Record<string, string>): any {
  // Cas du montant
  if (controlName === 'amount') {
    return this.processAmountValue(value, allAvailableData, lineIndex, control, filledFields);
  }
  
  // Cas des dates
  if (controlName.toLowerCase().includes('date')) {
    const date = this.parseDateFromString(String(value));
    if (date) {
      control.setValue(date, { emitEvent: false });
      filledFields[controlName] = date;
      console.log(`✅ [${controlName}] = ${date}`);
      return date;
    }
    return null;
  }
  
  // ✅ CAS SPÉCIAL POUR LES CHAMPS SELECT (avant de les traiter comme texte)
  // Vérifier si ce champ est un SELECT dans la catégorie
  const categoryId = (control.parent as FormGroup)?.get('categoryId')?.value;
  if (categoryId) {
    const categoryFields = this.getCategoryFields(categoryId);
    const isSelectField = categoryFields.some(f => f.fieldName === controlName && f.fieldType === 'SELECT');
    
    if (isSelectField) {
      // Pour les SELECT, on ne fait PAS setValue ici, on laisse handleSelectFields le faire
      // Mais on stocke la valeur pour qu'elle soit utilisée par handleSelectFields
      if (!allAvailableData[`_select_${controlName}`]) {
        allAvailableData[`_select_${controlName}`] = value;
      }
      console.log(`📋 [SELECT ${controlName}] Valeur brute stockée: "${value}" (sera traitée par handleSelectFields)`);
      return null; // Ne pas assigner maintenant
    }
  }
  
  // Cas des nombres
  if (typeof value === 'number' || !isNaN(parseFloat(String(value)))) {
    let numValue: number;
    if (typeof value === 'number') {
      numValue = value;
    } else {
      const cleaned = String(value).replace(',', '.').replace(/[^\d.-]/g, '');
      numValue = parseFloat(cleaned);
    }
    if (!isNaN(numValue)) {
      control.setValue(numValue, { emitEvent: false });
      filledFields[controlName] = String(numValue);
      console.log(`✅ [${controlName}] = ${numValue}`);
      return numValue;
    }
  }
  
  // Cas du texte
  if (typeof value === 'string' && value.trim().length > 0) {
    let processedValue = value.trim();
    if (processedValue.length > 255) processedValue = processedValue.substring(0, 255);
    control.setValue(processedValue, { emitEvent: false });
    filledFields[controlName] = processedValue;
    console.log(`✅ [${controlName}] = ${processedValue.substring(0, 50)}${processedValue.length > 50 ? '...' : ''}`);
    return processedValue;
  }
  
  return null;
}
private processAmountValue(value: any, allAvailableData: Record<string, any>, lineIndex: number, 
                           control: AbstractControl, filledFields: Record<string, string>): any {
  let numValue: number | null = null;
  
  if (typeof value === 'number') {
    numValue = value;
  } else if (typeof value === 'string') {
    let cleaned = value.replace(',', '.');
    cleaned = cleaned.replace(/[^\d.-]/g, '');
    numValue = parseFloat(cleaned);
  }
  
  if (numValue !== null && !isNaN(numValue) && numValue > 0) {
    let currencyCode = this.currentCurrency?.code || 'TND';
    if (allAvailableData['currency']) {
      currencyCode = allAvailableData['currency'].toString().toUpperCase();
    } else if (allAvailableData['devise']) {
      currencyCode = allAvailableData['devise'].toString().toUpperCase();
    }
    
    let displayAmount: number, amountInTND: number;
    if (currencyCode !== 'TND') {
      amountInTND = this.currencyService.convertAmount(numValue, currencyCode, 'TND');
      displayAmount = this.convertFromTNDToCurrent(amountInTND);
    } else {
      amountInTND = numValue;
      displayAmount = this.convertFromTNDToCurrent(amountInTND);
    }
    
    displayAmount = Math.round(displayAmount * 100) / 100;
    
    control.setValue(displayAmount, { emitEvent: false });
    this.originalAmountsInTND.set(lineIndex, amountInTND);
    filledFields['amount'] = `${displayAmount} (${currencyCode})`;
    console.log(`💰 [amount] = ${numValue} ${currencyCode} → ${displayAmount} ${this.currentCurrency?.code}`);
    return displayAmount;
  }
  
  return null;
}

private handleSelectFields(line: FormGroup, allAvailableData: Record<string, any>, filledFields: Record<string, string>): void {
  const categoryId = line.get('categoryId')?.value;
  if (!categoryId) return;
  
  const categoryFields = this.getCategoryFields(categoryId);
  for (const field of categoryFields) {
    if (field.fieldType === 'SELECT') {
      const selectControl = line.get(field.fieldName);
      if (selectControl && !selectControl.value) {
        // Chercher une valeur dans les données disponibles (y compris celle stockée par processValueByType)
        let valueToMatch = allAvailableData[`_select_${field.fieldName}`] || allAvailableData[field.fieldName];
        
        // Si pas trouvé, chercher dans l'OCR via findMatchingValue
        if (!valueToMatch) {
          valueToMatch = this.findMatchingValue(field.fieldName, allAvailableData);
        }
        
        if (valueToMatch) {
          const options = this.categoryService.parseFieldOptions(field.fieldOptions);
          const matchedOption = this.findBestMatchOption(valueToMatch, options);
          if (matchedOption) {
            selectControl.setValue(matchedOption, { emitEvent: false });
            filledFields[field.fieldName] = matchedOption;
            console.log(`✅ [SELECT ${field.fieldName}] "${valueToMatch}" → "${matchedOption}"`);
          } else {
            console.log(`❌ [SELECT ${field.fieldName}] Aucune correspondance pour "${valueToMatch}" parmi:`, options);
          }
        }
      }
    }
  }
}

// ✅ Méthode générique pour trouver la meilleure correspondance
private findBestMatchOption(value: any, options: string[]): string | null {
  if (!value || !options.length) return null;
  
  const searchStr = value.toString().toLowerCase().trim();
  
  // 1. Correspondance exacte (insensible à la casse)
  let match = options.find(opt => opt.toLowerCase() === searchStr);
  if (match) return match;
  
  // 2. La valeur contient l'option ou l'option contient la valeur
  for (const opt of options) {
    const optLower = opt.toLowerCase();
    if (searchStr.includes(optLower) || optLower.includes(searchStr)) {
      return opt;
    }
  }
  
  // 3. Correspondance sur les mots-clés (sépare par espaces, tirets, etc.)
  const searchWords = searchStr.split(/[\s\-_]+/);
  for (const opt of options) {
    const optLower = opt.toLowerCase();
    for (const word of searchWords) {
      if (word.length > 2 && (optLower.includes(word) || word.includes(optLower))) {
        return opt;
      }
    }
  }
  
  // 4. Correspondance sur le premier mot significatif
  // ✅ Correction : Ajouter le type explicitement
  const firstWord = searchWords.find((w: string) => w.length > 2);
  if (firstWord) {
    match = options.find(opt => opt.toLowerCase().includes(firstWord));
    if (match) return match;
  }
  
  // 5. Calcul du score de similarité (Levenshtein simplifié)
  let bestMatch: string | null = null;
  let bestScore = 0;
  
  for (const opt of options) {
    const score = this.calculateSimilarity(searchStr, opt.toLowerCase());
    if (score > bestScore && score > 0.6) { // Seuil de 60%
      bestScore = score;
      bestMatch = opt;
    }
  }
  
  return bestMatch;
}

// ✅ Calcule un score de similarité entre deux chaînes
private calculateSimilarity(str1: string, str2: string): number {
  if (!str1 || !str2) return 0;
  if (str1 === str2) return 1;
  
  // Compter les caractères communs
  let commonChars = 0;
  const used = new Set<number>();
  
  for (const char of str1) {
    for (let i = 0; i < str2.length; i++) {
      if (!used.has(i) && str2[i] === char) {
        commonChars++;
        used.add(i);
        break;
      }
    }
  }
  
  // Score = (2 * caractères communs) / (longueur totale)
  return (2 * commonChars) / (str1.length + str2.length);
}

private normalizeString(str: string): string {
  return str.toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

private extractNumberFromString(value: any): number | null {
  if (!value) return null;
  const str = value.toString();
  const match = str.match(/(\d+(?:[.,]\d+)?)/);
  if (match) {
    return parseFloat(match[1].replace(',', '.'));
  }
  return null;
}

private matchOptionWithSynonyms(value: any, options: string[]): string | null {
  if (!value || !options.length) return null;
  
  const searchStr = value.toString().toLowerCase().trim();
  
  let match = options.find(opt => opt.toLowerCase() === searchStr);
  if (match) return match;
  
  match = options.find(opt => 
    searchStr.includes(opt.toLowerCase()) || 
    opt.toLowerCase().includes(searchStr)
  );
  if (match) return match;
  
  const synonyms: Record<string, string[]> = {
    'voiture': ['voiture', 'car', 'vehicle', 'automobile'],
    'utilitaire': ['utilitaire', 'van', 'fourgon'],
    'moto': ['moto', 'motorcycle', 'scooter'],
    'essence': ['essence', 'sp95', 'sp98', 'gazole', 'diesel'],
    'electrique': ['electrique', 'electric', 'ev']
  };
  
  for (const [standard, synList] of Object.entries(synonyms)) {
    if (synList.some(syn => searchStr.includes(syn))) {
      const stdMatch = options.find(opt => opt.toLowerCase() === standard);
      if (stdMatch) return stdMatch;
    }
  }
  
  return null;
}
// ==================== MÉTHODES HELPER GÉNÉRIQUES ====================

private extractNumberFromOCR(ocrText: string, keywords: string[]): number | null {
  if (!ocrText) return null;
  
  for (const keyword of keywords) {
    // Pattern: "Keyword : 123" ou "Keyword: 123" ou "Keyword 123"
    const pattern = new RegExp(`${keyword}\\s*:?\\s*(\\d+(?:[\\s]?\\d+)?)`, 'i');
    const match = ocrText.match(pattern);
    if (match) {
      const numStr = match[1].replace(/\s/g, '');
      const num = parseInt(numStr, 10);
      if (!isNaN(num)) return num;
    }
  }
  return null;
}

private extractTextFromOCR(ocrText: string, keywords: string[]): string | null {
  if (!ocrText) return null;
  
  for (const keyword of keywords) {
    // Pattern: "Keyword : texte jusqu'à la fin de ligne"
    const pattern = new RegExp(`${keyword}\\s*:?\\s*([^\\n]+)`, 'i');
    const match = ocrText.match(pattern);
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  return null;
}

private extractDateFromOCR(ocrText: string): string | null {
  if (!ocrText) return null;
  
  // Patterns de dates courants
  const datePatterns = [
    /Date\s*:?\s*(\d{2}[/-]\d{2}[/-]\d{4})/i,
    /(\d{2}[/-]\d{2}[/-]\d{4})/,
    /(\d{4}-\d{2}-\d{2})/
  ];
  
  for (const pattern of datePatterns) {
    const match = ocrText.match(pattern);
    if (match && match[1]) {
      return match[1];
    }
  }
  return null;
}

  private applyExtractedFields(lineIndex: number, fields: Record<string, string>): void {
    const line = this.expenseLines.at(lineIndex) as FormGroup;
    if (!line) return;

    let filledCount = 0;
    const filledFields: Record<string, string> = {};

    // Helper de normalisation (supprime accents, met en minuscule, enlève caractères spéciaux)
    const normalize = (str: string) =>
      str.toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]/g, '');

    // --- 1. Récupération des champs SELECT de la catégorie ---
    const categoryId = line.get('categoryId')?.value;
    let selectFieldsMap = new Map<string, string[]>();
    if (categoryId) {
      const categoryFields = this.getCategoryFields(categoryId);
      categoryFields.forEach(f => {
        if (f.fieldType === 'SELECT' && f.fieldOptions) {
          const options = this.categoryService.parseFieldOptions(f.fieldOptions);
          selectFieldsMap.set(f.fieldName, options);
        }
      });
    }

    // --- 2. Détection de la devise ---
    let extractedCurrencyCode: string | null = null;
    for (const [key, val] of Object.entries(fields)) {
      const lowerKey = key.toLowerCase();
      if (lowerKey === 'currency' || lowerKey === 'devise' || lowerKey === 'monnaie') {
        extractedCurrencyCode = val.toString().trim().toUpperCase();
        delete fields[key];
        break;
      }
      const match = val.toString().match(/[\$€£¥]|TND|USD|EUR/);
      if (match) {
        const symbol = match[0];
        if (symbol === '€') extractedCurrencyCode = 'EUR';
        else if (symbol === '$') extractedCurrencyCode = 'USD';
        else if (symbol === '£') extractedCurrencyCode = 'GBP';
        else if (symbol === 'TND') extractedCurrencyCode = 'TND';
        else if (symbol === 'USD') extractedCurrencyCode = 'USD';
        else if (symbol === 'EUR') extractedCurrencyCode = 'EUR';
        if (extractedCurrencyCode) {
          delete fields[key];
          break;
        }
      }
    }

    // --- 3. Traitement du montant ---
    if (fields['amount']) {
      const amountRaw = fields['amount'];
      const cleaned = amountRaw.toString().replace(',', '.').replace(/[^\d.]/g, '');
      const extractedAmount = parseFloat(cleaned);
      if (!isNaN(extractedAmount) && extractedAmount > 0) {
        let displayAmount: number, amountInTND: number;
        if (extractedCurrencyCode && extractedCurrencyCode !== 'TND') {
          amountInTND = this.currencyService.convertAmount(extractedAmount, extractedCurrencyCode, 'TND');
          displayAmount = this.convertFromTNDToCurrent(amountInTND);
        } else if (extractedCurrencyCode === 'TND') {
          amountInTND = extractedAmount;
          displayAmount = this.convertFromTNDToCurrent(amountInTND);
        } else {
          displayAmount = extractedAmount;
          amountInTND = this.convertFromCurrentToTND(displayAmount);
        }
        const amountControl = line.get('amount');
        if (amountControl) {
          amountControl.setValue(displayAmount, { emitEvent: false });
          this.originalAmountsInTND.set(lineIndex, amountInTND);
          filledFields['amount'] = `${displayAmount} (${this.currentCurrency?.code})`;
          filledCount++;
        }
      }
      delete fields['amount'];
    }

    // --- 4. Traitement des autres champs ---
    for (const [fieldName, value] of Object.entries(fields)) {
      if (!value || value.toString().trim() === '') continue;

      // Trouver le contrôle correspondant (par correspondance exacte ou normalisée)
      let targetControl: AbstractControl | null = null;
      let actualControlName: string | null = null;
      const exactMatch = Object.keys(line.controls).find(key => key.toLowerCase() === fieldName.toLowerCase());
      if (exactMatch) {
        targetControl = line.get(exactMatch);
        actualControlName = exactMatch;
      } else {
        const normTarget = normalize(fieldName);
        for (const key of Object.keys(line.controls)) {
          if (normalize(key) === normTarget) {
            targetControl = line.get(key);
            actualControlName = key;
            break;
          }
        }
        if (!targetControl) {
          for (const key of Object.keys(line.controls)) {
            if (normalize(key).includes(normTarget) || normTarget.includes(normalize(key))) {
              targetControl = line.get(key);
              actualControlName = key;
              break;
            }
          }
        }
      }
      if (!targetControl || !actualControlName) continue;

      const currentValue = targetControl.value;
      const rawValue = value.toString().trim();

      // --- Gestion spécifique des SELECT ---
      if (selectFieldsMap.has(actualControlName)) {
        const allowedOptions = selectFieldsMap.get(actualControlName)!;
        let matchedOption: string | null = null;

        // 1. Correspondance exacte (y compris casse)
        matchedOption = allowedOptions.find(opt => opt === rawValue) || null;

        // 2. Correspondance insensible à la casse
        if (!matchedOption) {
          matchedOption = allowedOptions.find(opt => opt.toLowerCase() === rawValue.toLowerCase()) || null;
        }

        // 3. Correspondance via dictionnaire de synonymes
        if (!matchedOption) {
          for (const [iaValue, synonyms] of Object.entries(this.selectSynonyms)) {
            if (iaValue.toLowerCase() === rawValue.toLowerCase() ||
                synonyms.some(syn => syn.toLowerCase() === rawValue.toLowerCase())) {
              matchedOption = allowedOptions.find(opt =>
                opt.toLowerCase() === iaValue.toLowerCase() ||
                synonyms.some(syn => syn.toLowerCase() === opt.toLowerCase())
              ) || null;
              if (matchedOption) break;
            }
          }
        }

        // 4. Correspondance floue (contient)
        if (!matchedOption) {
          matchedOption = allowedOptions.find(opt =>
            opt.toLowerCase().includes(rawValue.toLowerCase()) ||
            rawValue.toLowerCase().includes(opt.toLowerCase())
          ) || null;
        }

        if (matchedOption) {
          targetControl.setValue(matchedOption, { emitEvent: false });
          filledFields[actualControlName] = matchedOption;
          filledCount++;
        } else {
          console.warn(`[Line ${lineIndex}] Aucune option trouvée pour "${rawValue}" (champ ${actualControlName}) parmi :`, allowedOptions);
        }
        continue;
      }

      // --- Gestion des dates ---
      if (actualControlName.toLowerCase().includes('date')) {
        let d = rawValue;
        d = d.split(' ')[0];
        let isoDate: string | null = null;
        const slashMatch = d.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (slashMatch) {
          let month = parseInt(slashMatch[1], 10);
          let day = parseInt(slashMatch[2], 10);
          let year = parseInt(slashMatch[3], 10);
          if (month > 12) { month = parseInt(slashMatch[2], 10); day = parseInt(slashMatch[1], 10); }
          isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        } else if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
          isoDate = d;
        } else {
          const dashMatch = d.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
          if (dashMatch) {
            let day = parseInt(dashMatch[1], 10);
            let month = parseInt(dashMatch[2], 10);
            let year = parseInt(dashMatch[3], 10);
            if (month > 12) { month = parseInt(dashMatch[2], 10); day = parseInt(dashMatch[1], 10); }
            isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          } else {
            const parsed = new Date(d);
            if (!isNaN(parsed.getTime())) isoDate = parsed.toISOString().split('T')[0];
          }
        }
        if (isoDate && (!currentValue || currentValue === this.today)) {
          targetControl.setValue(isoDate, { emitEvent: false });
          filledFields[actualControlName] = isoDate;
          filledCount++;
        }
        continue;
      }

      // --- Gestion des champs NUMBER (nuit, personne, km, etc.) ---
      if (actualControlName.toLowerCase().includes('nuit') ||
          actualControlName.toLowerCase().includes('personne') ||
          actualControlName.toLowerCase().includes('km')) {
        const numVal = parseInt(rawValue.replace(/[^\d]/g, ''), 10);
        if (!isNaN(numVal)) {
          targetControl.setValue(numVal, { emitEvent: false });
          filledFields[actualControlName] = String(numVal);
          filledCount++;
        }
        continue;
      }

      // --- Gestion des champs TEXT (par défaut) ---
      if (rawValue.length >= 1) {
        targetControl.setValue(rawValue, { emitEvent: false });
        filledFields[actualControlName] = rawValue;
        filledCount++;
      }
    }

    if (filledCount > 0) {
      this.extractionResults.set(lineIndex, filledFields);
      line.markAsTouched();
    }
  }

  getExtractionResult(lineIndex: number): Record<string, string> | null {
    return this.extractionResults.get(lineIndex) || null;
  }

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
      montant: 'amount', total: 'amount', prix: 'amount',
      date_facture: 'expenseDate', date_achat: 'expenseDate', date_paiement: 'expenseDate',
      objet: 'description', motif: 'description', detail: 'description'
    };
    return map[field.toLowerCase()] || field;
  }

  // ==================== ACCORD ANALYSIS NEW METHODS ====================
  private async fetchExistingAccordFile(): Promise<File | null> {
    if (!this.editingNoteId || !this.existingAccordPath) return null;
    try {
      const blob = await this.expenseApi.downloadFile(this.currentEmployeeId, this.existingAccordPath).toPromise();
      if (!blob) return null;
      const fileName = this.getFileNameFromPath(this.existingAccordPath);
      return new File([blob], fileName, { type: blob.type });
    } catch (error) { console.error('Erreur récupération accord existant:', error); return null; }
  }

  private async getSelectedProjectDepartment(): Promise<string> {
    const projectId = this.expenseNoteForm.get('projectId')?.value;
    if (!projectId) return '';
    try {
      const project = await this.expenseApi.getProjectById(projectId).toPromise();
      if (project && (project as any).departmentId) {
        const departmentId = (project as any).departmentId;
        if (this.departmentService) {
          const department = await this.departmentService.getDepartmentById(departmentId).toPromise();
          return department?.name || departmentId.toString();
        } else {
          return departmentId.toString();
        }
      }
      return '';
    } catch (error) { console.error('Erreur récupération département projet:', error); return ''; }
  }

  private getSelectedProjectName(): string {
    const projectId = this.expenseNoteForm.get('projectId')?.value;
    const project = this.projects.find(p => p.id === Number(projectId));
    return project?.name || project?.code || 'Non sélectionné';
  }

  private getAllExpenseDates(): string[] {
    const dates: string[] = [];
    this.expenseLines.controls.forEach(line => {
      const date = (line as FormGroup).get('expenseDate')?.value;
      if (date) dates.push(date);
    });
    return dates;
  }

  private getExpenseLinesDetails(): any[] {
  return this.expenseLines.controls.map((line, index) => {
    const lineGroup = line as FormGroup;
    const categoryId = lineGroup.get('categoryId')?.value;
    const category = this.categories.find(c => c.id === Number(categoryId));
    const dynamicFields: any = {};
    if (categoryId) {
      const fields = this.getCategoryFields(Number(categoryId));
      fields.forEach(field => {
        const value = lineGroup.get(field.fieldName)?.value;
        if (value !== null && value !== undefined) dynamicFields[field.fieldName] = value;
      });
    }
    
    const invoiceCurrency = this.lineInvoiceCurrency.get(index) || 'TND';
    const rateToTND = this.lineRateToTND.get(index) || 1.0;
    const expenseDate = lineGroup.get('expenseDate')?.value;
    
    const extractedData = this.extractedDataPerLine.get(index);
    let originalAmountInInvoiceCurrency: number | null = null;
    
    if (extractedData?.structuredJson) {
      const structured = extractedData.structuredJson;
      const amountFields = ['total_ttc', 'total', 'amount', 'montant_ttc', 'total_amount'];
      for (const field of amountFields) {
        if (structured[field]) {
          const cleaned = structured[field].toString().replace(',', '.').replace(/[^\d.-]/g, '');
          const amount = parseFloat(cleaned);
          if (!isNaN(amount) && amount > 0) {
            originalAmountInInvoiceCurrency = amount;
            break;
          }
        }
      }
    }
    
    console.log(`📊 [getExpenseLinesDetails] Ligne ${index}: currency=${invoiceCurrency}, rate=${rateToTND}, date=${expenseDate}`);
    
    return {
      index, 
      categoryId, 
      categoryName: category?.name || '',
      amount: lineGroup.get('amount')?.value,
      expenseDate: expenseDate,
      date: expenseDate,                    // ✅ AJOUTER CETTE LIGNE
      transaction_date: expenseDate,        // ✅ AJOUTER CETTE LIGNE
      invoice_date: expenseDate,            // ✅ AJOUTER CETTE LIGNE
      description: lineGroup.get('description')?.value,
      invoiceCurrency: invoiceCurrency,
      exchangeRateToTND: rateToTND,
      originalAmountInInvoiceCurrency: originalAmountInInvoiceCurrency,
      ...dynamicFields
    };
  });
}
  async testAccordComparison() {
    if (!this.accordFile && !this.existingAccordPath) { this.showError('Veuillez d\'abord uploader un accord'); return; }
    const accordFile = this.accordFile || await this.fetchExistingAccordFile();
    if (!accordFile) { this.showError('Impossible de récupérer le fichier accord'); return; }
    this.isCheckingAccordConsistency = true;
    const projectDepartment = await this.getSelectedProjectDepartment();
    const formData = {
      employeeId: this.currentEmployeeId,
      employeeName: this.employeeName,
      employeeMatricule: localStorage.getItem('employeeMatricule') || 'Non renseigné',
      projectId: this.expenseNoteForm.get('projectId')?.value,
      projectName: this.getSelectedProjectName(),
      projectDepartment,
      noteDescription: this.expenseNoteForm.get('noteDescription')?.value || '',
      expenseDates: this.getAllExpenseDates(),
      expenseLines: this.getExpenseLinesDetails()
    };
    try {
      const result = await this.expenseApi.compareAccordWithFormFull(accordFile, formData).toPromise();
      this.isCheckingAccordConsistency = false;
      if (result.accord_analysis) {
        this.accordAnomalies = result.accord_analysis.issues || [];
        this.accordScore = result.accord_analysis.score;
        this.accordExtracted = result.accord_analysis.extracted;
      }
      if (result.comparison) {
        this.accordVsFormAnomalies = (result.comparison.anomalies_regles || []).map((a: any) => ({
          priority: a.priority || 'MEDIUM', title: a.description, description: a.description, details: a.details || ''
        }));
        this.formAnomalies = (result.comparison.anomalies_ia || []).map((a: any) => ({
          priority: a.priority || 'MEDIUM', title: a.probleme || a.description, description: a.pourquoi,
          field: a.champ, actual_value: a.valeur_trouvee, expected_max: a.valeur_attendue
        }));
        this.formAnalysis = { score: result.comparison.score || 0, summary: result.comparison.conclusion || '', recommendations: [] };
      }
      const totalAnomalies = (result.comparison?.total_anomalies || 0) + (this.accordAnomalies?.length || 0);
      if (totalAnomalies > 0) this.showError(`🚨 ${totalAnomalies} anomalie(s) détectée(s) !`);
      else this.showSuccess('✅ Aucune anomalie détectée !');
    } catch (err) {
      this.isCheckingAccordConsistency = false;
      console.error('Erreur analyse:', err);
      this.showError('Erreur lors de l\'analyse');
    }
  }

  checkLineAnomalies(line: FormGroup, categoryId: number, index: number): string[] {
    const anomalies: string[] = [];
    const category = this.categories.find(c => c.id === categoryId);
    if (!category) return anomalies;

    const fields = this.getCategoryFields(categoryId);
    const amount = line.get('amount')?.value;

    if (category.name === 'Transport' && fields.some(f => f.fieldName === 'kilometrage')) {
      const km = line.get('kilometrage')?.value;
      if (km && amount) {
        const pricePerKm = amount / km;
        if (pricePerKm > 1.5) {
          anomalies.push(`Prix au kilomètre anormalement élevé : ${pricePerKm.toFixed(2)} TND/km (max attendu 1.5)`);
        }
      }
    }

    if (category.name === 'Hébergement' && fields.some(f => f.fieldName === 'nombreNuits')) {
      const nights = line.get('nombreNuits')?.value;
      if (nights && amount) {
        const pricePerNight = amount / nights;
        if (pricePerNight > 200) {
          anomalies.push(`Prix par nuit trop élevé : ${pricePerNight.toFixed(2)} TND (max 200)`);
        }
      }
    }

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

  get totalAnomalies(): number {
    return this.accordVsFormAnomalies.length + this.formAnomalies.length;
  }

  getPriorityClass(priority: string): string {
    switch (priority) {
      case 'CRITICAL': return 'anomaly-critical';
      case 'HIGH': return 'anomaly-high';
      case 'MEDIUM': return 'anomaly-medium';
      default: return 'anomaly-low';
    }
  }

  private showWarning(message: string): void { alert(`⚠️ ${message}`); }

  // ==================== FINAL onSubmit WITH AI ANALYSIS ====================
  // ==================== FINAL onSubmit (WITHOUT BLOCKING AI) ====================
async onSubmit(): Promise<void> {
  console.log('🔵 onSubmit appelée !');
  this.showSubmitLoading = true;
  this.isSubmitting = true;
  this.submitLoadingMessage = 'Préparation des données...';
  this.markAllFormGroupsTouched(this.expenseNoteForm);

  // --- Validations (unchanged) ---
  if (!this.isAllJustificatifsPresent()) {
    this.showError('Veuillez ajouter un justificatif pour chaque ligne de frais');
    this.showSubmitLoading = false;
    this.isSubmitting = false;
    return;
  }
  if (!this.editingNoteId && !this.accordFile) {
    this.showError('Veuillez ajouter l\'accord de la société');
    this.showSubmitLoading = false;
    this.isSubmitting = false;
    return;
  }
  if (!this.areConfirmationsChecked) {
    this.showError('Veuillez cocher toutes les cases de confirmation');
    this.showSubmitLoading = false;
    this.isSubmitting = false;
    return;
  }
  if (!this.expenseNoteForm.valid) {
    this.showError('Veuillez corriger les erreurs dans le formulaire');
    this.showSubmitLoading = false;
    this.isSubmitting = false;
    return;
  }

  // --- No AI analysis waiting anymore ---
  // The backend will process the accord asynchronously (OCR, FAISS, validation)
  this.submitLoadingMessage = 'Envoi des données...';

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
      console.error('Erreur soumission:', err);
      let errorMessage = 'Erreur lors de la soumission de la note';
      if (err.error?.message) errorMessage = err.error.message;
      else if (err.status === 413) errorMessage = 'La taille totale des fichiers dépasse la limite autorisée';
      else if (err.status === 415) errorMessage = 'Format de fichier non supporté';
      else if (err.status === 400) errorMessage = 'Données invalides: ' + (err.error || 'Vérifiez tous les champs');
      else if (err.status === 0) errorMessage = 'Impossible de se connecter au serveur backend';
      this.showError(errorMessage);
    },
  });
}

  // ==================== DUPLICATE SAVING ====================
  private saveDuplicatesToBackend(noteId: number): void {
    if (this.duplicateWarnings.length === 0 && !this.duplicateAccordWarning) return;
    this.expenseApi.getExpenseLines(noteId).subscribe({
      next: (lines: any[]) => {
        const duplicatesToSave: { expenseLineId: number | null; uploadedFile: string; duplicateFile: string; similarity: number; }[] = [];
        this.duplicateWarnings.forEach((warning, idx) => {
          const line = lines[idx];
          const uploadedFilePath = line?.justificatifPath || warning.filename;
          duplicatesToSave.push({ expenseLineId: line?.id || null, uploadedFile: uploadedFilePath, duplicateFile: warning.matchedPath, similarity: warning.score });
        });
        if (this.duplicateAccordWarning) {
          this.expenseApi.getExpenseNoteById(noteId).subscribe({
            next: (note: any) => {
              const accordPath = note?.accordPath || this.accordFile?.name || this.duplicateAccordWarning!.filename;
              duplicatesToSave.push({ expenseLineId: null, uploadedFile: accordPath, duplicateFile: this.duplicateAccordWarning!.matchedPath, similarity: this.duplicateAccordWarning!.score });
              this.callSaveDuplicatesApi(noteId, duplicatesToSave);
            },
            error: () => {
              duplicatesToSave.push({ expenseLineId: null, uploadedFile: this.accordFile?.name || this.duplicateAccordWarning!.filename, duplicateFile: this.duplicateAccordWarning!.matchedFile, similarity: this.duplicateAccordWarning!.score });
              this.callSaveDuplicatesApi(noteId, duplicatesToSave);
            }
          });
        } else {
          this.callSaveDuplicatesApi(noteId, duplicatesToSave);
        }
      },
      error: (err) => console.warn('Impossible de récupérer les lignes pour sauvegarder doublons:', err)
    });
  }

  private callSaveDuplicatesApi(noteId: number, duplicates: any[]): void {
    if (duplicates.length === 0) return;
    console.log('📤 Doublons à sauvegarder:', duplicates);
    this.expenseApi.saveDuplicates(noteId, duplicates).subscribe({
      next: (res) => console.log(`✅ ${res.saved} doublon(s) sauvegardé(s) pour note #${noteId}`),
      error: (err) => console.warn('Erreur sauvegarde doublons:', err)
    });
  }

  // Dans add-note.ts, trouvez la méthode prepareFormDataForBackend() (vers la fin du fichier)

private prepareFormDataForBackend(): FormData {
  const formData = new FormData();

  // ----- 1. Note principale (inchangé) -----
  const note: ExpenseNote = {
    employeeId: this.currentEmployeeId,
    projectId: +this.expenseNoteForm.get('projectId')?.value,
    status: ExpenseStatus.EN_ATTENTE,
    totalAmount: this.calculateTotalAmountInTND(),
    noteDescription: this.expenseNoteForm.get('noteDescription')?.value || '',
    aiAnalysisResult: this.iaAnalysis ? JSON.stringify(this.iaAnalysis) : undefined
  };

  // ----- 2. Lignes de frais (MODIFIER ICI) -----
  const lines = this.expenseLines.controls.map((ctrl: AbstractControl, index) => {
    const line = ctrl as FormGroup;
    const categoryId = +line.get('categoryId')?.value;
    const fields = this.getCategoryFields(categoryId);
    let amountInTND = this.originalAmountsInTND.get(index);
    if (!amountInTND) {
      amountInTND = this.convertFromCurrentToTND(line.get('amount')?.value);
      this.originalAmountsInTND.set(index, amountInTND);
    }

    const lineData: any = {
      id: line.get('id')?.value,
      categoryId,
      amount: amountInTND,
      expenseDate: line.get('expenseDate')?.value,
      description: line.get('description')?.value || '',
      originalCurrency: this.currentCurrency?.code || 'TND',
      
      // ✅ AJOUTER CES 2 LIGNES ICI
      invoiceCurrency: this.lineInvoiceCurrency.get(index) || 'TND',
      rateToTND: this.lineRateToTND.get(index) || 1.0
    };

    // Données OCR si disponibles
    const extracted = this.extractedDataPerLine.get(index);
    if (extracted) {
      lineData.ocrText = extracted.ocrText;
      lineData.extractedJson = extracted.structuredJson;
    }

    // Champs dynamiques (inchangé)
    fields.forEach(field => {
      const control = line.get(field.fieldName);
      if (control) {
        lineData[field.fieldName] = control.value ?? null;
      } else {
        lineData[field.fieldName] = null;
      }
    });

    return lineData;
  });

  formData.append('note', new Blob([JSON.stringify(note)], { type: 'application/json' }));
  formData.append('lines', new Blob([JSON.stringify(lines)], { type: 'application/json' }));

  // ----- 3. Fichier accord (inchangé) -----
  if (this.accordFile) {
    formData.append('accordFile', this.accordFile);
  }

  // ----- 4. Fichiers justificatifs (inchangé) -----
  if (!this.editingNoteId) {
    this.lineFiles.forEach(file => formData.append('factureFiles', file));
  } else {
    this.expenseLines.controls.forEach((_, idx) => {
      const file = this.lineFiles.get(idx);
      if (file) {
        formData.append(`factureFile_${idx}`, file);
      }
    });
  }

  // ----- 5. Devise et taux de change (inchangé) -----
  if (this.currentCurrency) {
    formData.append('displayCurrency', this.currentCurrency.code);
    const exchangeRate = this.currencyService.getExchangeRate('TND', this.currentCurrency.code);
    formData.append('exchangeRate', exchangeRate.toString());
  }

  return formData;
}
  private getEmployeeId(): string {
    return localStorage.getItem('employeeId') || this.currentEmployeeId.toString();
  }

  private resetForm(): void {
    this.expenseNoteForm.reset({
      projectId: '', noteDescription: '',
      justificatifsConfirmation: { accordAdded: false, accordReadable: false, facturesAdded: false, facturesReadable: false }
    });
    while (this.expenseLines.length !== 0) this.expenseLines.removeAt(0);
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

  // ==================== LOGOUT ====================
  logout(): void { this.ui.showLogoutConfirm = true; }
  cancelLogout(): void { this.ui.showLogoutConfirm = false; }
  async confirmLogout(): Promise<void> {
    this.ui.showLogoutConfirm = false;
    await this.authService.logout();
  }

  getFileNameFromPath(path: string): string {
    return this.expenseApi.getFileName(path);
  }

  get headerNavTitle(): string {
    return this.editingNoteId ? 'Modifier la note de frais' : 'Ajouter une note de frais';
  }

  onChatMessageSent(message: any): void { console.log('Message chatbot:', message); }
  onChatbotClosed(): void { console.log('Chatbot fermé'); }

  private showSuccess(message: string): void { alert(`✅ ${message}`); }
  private showError(message: string): void { alert(`❌ ${message}`); }
  private showInfo(message: string): void { alert(`ℹ️ ${message}`); }
  
  /**
 * 🚀 MÉTHODE GÉNÉRIQUE UNIVERSELLE
 * Parcourt TOUTES les données disponibles et trouve la meilleure correspondance
 * pour N'IMPORTE QUEL champ, sans aucun hardcode.
 * 
 * À AJOUTER dans la classe AddNote, après les méthodes existantes.
 */
private findGenericMatch(controlName: string, allAvailableData: Record<string, any>): any {
  // 1. Si la valeur est déjà présente exactement
  if (allAvailableData[controlName] !== undefined) {
    return allAvailableData[controlName];
  }
  
  const normalizedTarget = this.normalizeString(controlName);
  let bestMatch: { value: any; score: number; key: string } = { value: null, score: 0, key: '' };
  
  // 2. Parcourir TOUTES les données disponibles (fields, structuredJson, etc.)
  for (const [key, value] of Object.entries(allAvailableData)) {
    if (!value || key === '_ocrText') continue;
    
    const normalizedKey = this.normalizeString(key);
    let score = 0;
    
    // ✅ Correspondance exacte normalisée
    if (normalizedKey === normalizedTarget) {
      score = 100;
    }
    // ✅ Une clé contient l'autre (ex: "destination" ↔ "destination_ville")
    else if (normalizedKey.includes(normalizedTarget) || normalizedTarget.includes(normalizedKey)) {
      score = 80 - Math.abs(normalizedKey.length - normalizedTarget.length);
    }
    // ✅ Similarité Levenshtein-like
    else {
      const maxLen = Math.max(normalizedKey.length, normalizedTarget.length);
      const commonChars = this.countCommonChars(normalizedKey, normalizedTarget);
      score = (commonChars / maxLen) * 70;
    }
    
    // Bonus pour les correspondances sémantiques basées sur le type de champ
    if (controlName.match(/date|jour/i) && key.match(/date|jour|quand/i)) score += 15;
    if (controlName.match(/montant|prix|total|amount/i) && key.match(/montant|prix|total|amount|ttc|ht/i)) score += 15;
    if (controlName.match(/description|objet|motif/i) && key.match(/description|objet|motif|libellé/i)) score += 15;
    if (controlName.match(/type|catégorie|nature/i) && key.match(/type|catégorie|nature|kind/i)) score += 15;
    if (controlName.match(/origine|depart|de/i) && key.match(/origine|depart|from|de/i)) score += 15;
    if (controlName.match(/destination|arrivee|vers|à/i) && key.match(/destination|arrivee|vers|to|à/i)) score += 15;
    
    // Bonus si la valeur ressemble à ce qu'on attend (date, nombre, etc.)
    if (controlName.toLowerCase().includes('date') && this.looksLikeDate(value)) score += 10;
    if (controlName.toLowerCase().includes('montant') && this.looksLikeNumber(value)) score += 10;
    
    if (score > bestMatch.score && score > 30) { // Seuil minimum de confiance
      bestMatch = { value, score, key };
    }
  }
  
  // 3. Recherche OCR sémantique (dernier recours)
  if (!bestMatch.value) {
    const ocrText = allAvailableData['_ocrText'] || '';
    if (ocrText) {
      // Chercher dans l'OCR un pattern qui pourrait correspondre au champ
      const patterns = this.generateSearchPatterns(controlName);
      for (const pattern of patterns) {
        const match = ocrText.match(pattern);
        if (match && match[1]) {
          let value = match[1].trim();
          // Nettoyer la valeur
          value = value.split(/[\n\r]/)[0].trim();
          if (value.length > 0 && value.length < 200) {
            console.log(`🔍 [OCR GENERIC] ${controlName} = ${value} (via pattern: ${pattern})`);
            return value;
          }
        }
      }
    }
  }
  
  if (bestMatch.value) {
    console.log(`🎯 [GENERIC MATCH] ${controlName} ↔ ${bestMatch.key} (score: ${bestMatch.score}) = ${bestMatch.value}`);
    return bestMatch.value;
  }
  
  return null;
}

/**
 * Compte les caractères communs entre deux chaînes (ordre non requis)
 */
private countCommonChars(str1: string, str2: string): number {
  let count = 0;
  const used = new Set<number>();
  for (const char of str1) {
    for (let i = 0; i < str2.length; i++) {
      if (!used.has(i) && str2[i] === char) {
        count++;
        used.add(i);
        break;
      }
    }
  }
  return count;
}

/**
 * Vérifie si une valeur ressemble à une date
 */
private looksLikeDate(value: any): boolean {
  if (!value) return false;
  const str = value.toString();
  return /^\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}/.test(str) || 
         /^\d{4}-\d{2}-\d{2}/.test(str) ||
         /(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)/i.test(str);
}

/**
 * Vérifie si une valeur ressemble à un nombre/montant
 */
private looksLikeNumber(value: any): boolean {
  if (!value) return false;
  const str = value.toString();
  return /^[\d\s,.\-]+$/.test(str) && !/^[a-zA-Z]+$/.test(str);
}

/**
 * Génère des patterns de recherche pour l'OCR basés sur le nom du champ
 */
private generateSearchPatterns(controlName: string): RegExp[] {
  const patterns: RegExp[] = [];
  const normalized = this.normalizeString(controlName);
  const variations = [
    controlName,
    controlName.toLowerCase(),
    controlName.charAt(0).toUpperCase() + controlName.slice(1),
    normalized
  ];
  
  // Ajouter les variantes françaises courantes
  const frenchMap: Record<string, string[]> = {
    'origin': ['origine', 'depart', 'de', 'provenance'],
    'destination': ['destination', 'arrivee', 'vers', 'a'],
    'description': ['description', 'objet', 'motif', 'libelle'],
    'amount': ['montant', 'prix', 'total', 'somme'],
    'date': ['date', 'le', 'jour'],
    'type': ['type', 'nature', 'categorie']
  };
  
  for (const [en, fr] of Object.entries(frenchMap)) {
    if (normalized.includes(en) || fr.some(f => normalized.includes(f))) {
      variations.push(...fr);
      break;
    }
  }
  
  for (const variant of variations) {
    if (variant.length > 2) {
      patterns.push(new RegExp(`${variant}\\s*:?\\s*([^\\n]{2,100})`, 'i'));
    }
  }
  
  // Pattern générique de dernier recours
  patterns.push(new RegExp(`${normalized.substring(0, 4)}[a-z]*\\s*:?\\s*([^\\n]{2,100})`, 'i'));
  
  return patterns;
}
}