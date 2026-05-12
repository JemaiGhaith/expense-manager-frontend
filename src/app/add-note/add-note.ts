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
    const allFields = [...new Set(['amount', 'expenseDate', 'description', ...categoryFields])];
    this.isExtractingFields = true;
    this.expenseApi.extractFieldsFromFile(file, allFields).subscribe({
      next: (result: any) => {
        this.isExtractingFields = false;
        const extractedFields: Record<string, string> = result?.fields || {};
        const ocrText = result?.ocrText || '';
        const structuredJson = result?.structured || null;
        if (ocrText && structuredJson) this.extractedDataPerLine.set(lineIndex, { ocrText, structuredJson });
        if (Object.keys(extractedFields).length > 0) {
          this.extractionResults.set(lineIndex, extractedFields);
          this.applyExtractedFields(lineIndex, extractedFields);
        }
      },
      error: (err) => { this.isExtractingFields = false; console.warn('Extraction IA indisponible:', err); }
    });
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
      return {
        index, categoryId, categoryName: category?.name || '',
        amount: lineGroup.get('amount')?.value,
        expenseDate: lineGroup.get('expenseDate')?.value,
        description: lineGroup.get('description')?.value,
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
  async onSubmit(): Promise<void> {
    console.log('🔵 onSubmit appelée !');
    this.showSubmitLoading = true;
    this.isSubmitting = true;
    this.submitLoadingMessage = 'Préparation des données...';
    this.markAllFormGroupsTouched(this.expenseNoteForm);
    if (!this.isAllJustificatifsPresent()) {
      this.showError('Veuillez ajouter un justificatif pour chaque ligne de frais'); this.showSubmitLoading = false; this.isSubmitting = false; return;
    }
    if (!this.editingNoteId && !this.accordFile) {
      this.showError('Veuillez ajouter l\'accord de la société'); this.showSubmitLoading = false; this.isSubmitting = false; return;
    }
    if (!this.areConfirmationsChecked) {
      this.showError('Veuillez cocher toutes les cases de confirmation'); this.showSubmitLoading = false; this.isSubmitting = false; return;
    }
    if (!this.expenseNoteForm.valid) {
      this.showError('Veuillez corriger les erreurs dans le formulaire'); this.showSubmitLoading = false; this.isSubmitting = false; return;
    }

    this.submitLoadingMessage = 'Vérification des doublons...';

    this.submitLoadingMessage = 'Analyse IA de l’accord...';
    try {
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
            projectDepartment,
            noteDescription: this.expenseNoteForm.get('noteDescription')?.value || '',
            expenseDates: this.getAllExpenseDates(),
            expenseLines: this.getExpenseLinesDetails()
          };
          const result = await this.expenseApi.compareAccordWithFormFull(accordFile, formData).toPromise();
          this.iaAnalysis = result;
          console.log('✅ Analyse IA terminée:', result);
        }
      }
      this.submitLoadingMessage = 'Envoi des données...';
      const formData = this.prepareFormDataForBackend();
      let request;
      if (this.editingNoteId) request = this.expenseApi.updateExpenseNoteWithFiles(this.editingNoteId, this.currentEmployeeId, formData);
      else request = this.expenseApi.submitExpenseNoteWithFiles(formData);

      request.subscribe({
        next: (response: any) => {
          this.showSubmitLoading = false;
          this.isSubmitting = false;
          const noteId = response?.id || this.editingNoteId;
          if (noteId && (this.duplicateWarnings.length > 0 || this.duplicateAccordWarning)) this.saveDuplicatesToBackend(noteId);
          this.showSuccess(this.editingNoteId ? '✅ Note modifiée avec succès!' : '✅ Note de frais soumise avec succès!');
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
        }
      });
    } catch (error) {
      this.showSubmitLoading = false;
      this.isSubmitting = false;
      console.error('Erreur analyse/soumission:', error);
      this.showError('Erreur lors de l\'analyse IA ou de la soumission');
    }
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
        amountInTND = this.convertFromCurrentToTND(line.get('amount')?.value);
        this.originalAmountsInTND.set(index, amountInTND);
      }
      const lineData: any = {
        id: line.get('id')?.value,
        categoryId,
        amount: amountInTND,
        expenseDate: line.get('expenseDate')?.value,
        description: line.get('description')?.value || '',
        originalCurrency: this.currentCurrency?.code || 'TND'
      };
      const extracted = this.extractedDataPerLine.get(index);
      if (extracted) { lineData.ocrText = extracted.ocrText; lineData.extractedJson = extracted.structuredJson; }
      fields.forEach(field => { lineData[field.fieldName] = line.get(field.fieldName)?.value || null; });
      return lineData;
    });
    formData.append('note', new Blob([JSON.stringify(note)], { type: 'application/json' }));
    formData.append('lines', new Blob([JSON.stringify(lines)], { type: 'application/json' }));
    if (this.accordFile) formData.append('accordFile', this.accordFile);
    if (!this.editingNoteId) this.lineFiles.forEach(f => formData.append('factureFiles', f));
    else this.lineFiles.forEach((f, idx) => formData.append('factureFile_' + idx, f));

    // *** AJOUT DES INFOS DE CHANGE ***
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
}