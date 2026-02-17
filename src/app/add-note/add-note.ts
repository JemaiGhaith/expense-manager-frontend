import { FormBuilder, FormGroup, FormArray, FormControl, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { CommonModule, formatDate } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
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
  [key: string]: any;  // Pour les champs dynamiques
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
}

@Component({
  selector: 'app-add-note',
  templateUrl: './add-note.html',
  styleUrls: ['./add-note.scss'],
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, CurrencyConvertPipe]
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
    private currencyService: CurrencyService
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
    await this.loadCurrentUserDepartment();
    this.loadProjects();
    this.loadCategories();
    this.loadMyNotesForNotifications();
  }

  // ====================
  // CURRENCY METHODS
  // ====================
  initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencyService.currentCurrency$.subscribe(currency => {
      const oldCurrency = this.currentCurrency;
      this.currentCurrency = currency;
      
      // Update amounts when currency changes
      if (oldCurrency && oldCurrency.code !== currency.code) {
        this.updateAmountsForCurrencyChange();
      }
    });
    
    // Charger la préférence utilisateur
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

  /**
   * Convert amount from TND to current currency for display
   */
  convertFromTNDToCurrent(amountInTND: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND') {
      return amountInTND;
    }
    return this.currencyService.convertAmount(amountInTND, 'TND', this.currentCurrency.code);
  }

  /**
   * Convert amount from current currency to TND for storage
   */
  convertFromCurrentToTND(amountInCurrent: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND') {
      return amountInCurrent;
    }
    return this.currencyService.convertAmount(amountInCurrent, this.currentCurrency.code, 'TND');
  }

  /**
   * Handle amount input changes
   */
  onAmountInput(lineIndex: number, event: Event): void {
    if (this.isUpdatingAmount) return;
    
    const input = event.target as HTMLInputElement;
    const displayAmount = parseFloat(input.value);
    
    if (isNaN(displayAmount)) return;
    
    // Convert the displayed amount to TND for storage
    const amountInTND = this.convertFromCurrentToTND(displayAmount);
    
    // Store the original TND amount
    this.originalAmountsInTND.set(lineIndex, amountInTND);
  }

  /**
   * Update displayed amounts when currency changes
   */
/**
 * Update displayed amounts when currency changes
 */
updateAmountsForCurrencyChange(): void {
  this.isUpdatingAmount = true;
  
  this.expenseLines.controls.forEach((line, index) => {
    const lineGroup = line as FormGroup;
    const currentDisplayValue = lineGroup.get('amount')?.value;
    
    if (currentDisplayValue) {
      // Get the stored TND amount or convert current display value
      let amountInTND = this.originalAmountsInTND.get(index);
      
      if (!amountInTND) {
        // If no stored TND amount, assume current display is in previous currency
        // and convert it to TND
        const previousCurrency = this.currentCurrency?.code || 'TND';
        amountInTND = this.currencyService.convertAmount(
          currentDisplayValue, 
          previousCurrency, 
          'TND'
        );
        this.originalAmountsInTND.set(index, amountInTND);
      }
      
      // Convert TND to new current currency for display
      let newDisplayAmount = this.convertFromTNDToCurrent(amountInTND);
      
      // ARRONDIR SELON LES DÉCIMALES DE LA DEVISE (COMME DANS LE TOTAL)
      if (this.currentCurrency) {
        const factor = Math.pow(10, this.currentCurrency.decimalPlaces);
        newDisplayAmount = Math.round(newDisplayAmount * factor) / factor;
      }
      
      // Update the form control without triggering validation events
      lineGroup.get('amount')?.setValue(newDisplayAmount, { emitEvent: false });
    }
  });
  
  this.isUpdatingAmount = false;
}
  /**
 * Formater le montant pour l'affichage avec les décimales de la devise
 */
getFormattedAmount(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || amount === 0) {
    return '0.00';
  }
  
  if (!this.currentCurrency) {
    return amount.toFixed(2);
  }
  
  return amount.toFixed(this.currentCurrency.decimalPlaces);
}
/**
 * Récupère le montant original en TND pour une ligne
 */
getOriginalAmountInTND(lineIndex: number): number {
  return this.originalAmountsInTND.get(lineIndex) || 0;
}
  /**
   * Get category plafond in current currency
   */
  getCategoryPlafondInCurrentCurrency(categoryId: number): number {
    const plafondInTND = this.getCategoryPlafond(categoryId);
    return this.convertFromTNDToCurrent(plafondInTND);
  }

  /**
   * Get display amount in current currency
   */
  getDisplayAmountInCurrentCurrency(displayAmount: number, lineIndex: number): number {
    const amountInTND = this.originalAmountsInTND.get(lineIndex);
    if (amountInTND) {
      return this.convertFromTNDToCurrent(amountInTND);
    }
    return displayAmount;
  }

  /**
   * Calculate total amount in current currency for display
   */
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

  /**
   * Calculate total amount in TND for backend storage
   */
  calculateTotalAmountInTND(): number {
    let total = 0;
    this.expenseLines.controls.forEach((line, index) => {
      const lineGroup = line as FormGroup;
      const displayAmount = lineGroup.get('amount')?.value;
      
      if (displayAmount) {
        // Get stored TND amount or convert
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

  /**
   * Validateur pour la date principale de la dépense (expenseDate)
   */
  expenseDateValidator = (control: AbstractControl): ValidationErrors | null => {
    if (!control.value) return null;
    const errorMessage = this.isForbiddenExpenseDate(control.value);
    return errorMessage ? { forbiddenDate: errorMessage } : null;
  };

  /**
   * Validateur pour les dates de début de période
   */
  startDateValidator = (control: AbstractControl): ValidationErrors | null => {
    if (!control.value) return null;
    const errorMessage = this.isForbiddenExpenseDate(control.value);
    return errorMessage ? { forbiddenDate: errorMessage } : null;
  };

  /**
   * Validateur pour les dates de fin de période
   */
  endDateValidator = (control: AbstractControl): ValidationErrors | null => {
    if (!control.value) return null;
    const errorMessage = this.isForbiddenExpenseDate(control.value);
    return errorMessage ? { forbiddenDate: errorMessage } : null;
  };

  /**
   * Validateur pour vérifier que la date de fin est postérieure à la date de début
   */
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
      
      // Initialize currency after employeeId is set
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
    if (!this.currentDepartmentId) {
      console.warn('⚠️ Département non défini, chargement de tous les projets actifs');
      this.expenseApi.getProjects().subscribe({
        next: (data: any[]) => {
          this.projects = data
            .filter(project => project.status === 'ACTIF' || project.status === 'Actif')
            .map(({ id, name, code }) => ({ id, name, code }));
          console.log('✅ Projets actifs (fallback) chargés:', this.projects.length);
        },
        error: (err) => {
          console.error('❌ Erreur chargement projets:', err);
          this.projects = [];
        }
      });
      return;
    }

    console.log(`📡 Chargement des projets du département ${this.currentDepartmentId}...`);
    this.expenseApi.getProjectsByDepartment(this.currentDepartmentId).subscribe({
      next: (data: any[]) => {
        this.projects = data
          .filter(project => project.status === 'ACTIF' || project.status === 'Actif')
          .map(({ id, name, code }) => ({ id, name, code }));
        console.log(`✅ Projets du département ${this.currentDepartmentId} chargés:`, this.projects.length);
      },
      error: (err) => {
        console.error('❌ Erreur chargement projets par département:', err);
        this.projects = [];
      }
    });
  }

  loadCategories(): void {
    console.log('📥 Chargement des catégories pour employés...');
    this.categoryService.getActiveCategoriesForEmployees().subscribe({
      next: (data) => {
        this.categories = data;
        console.log('✅ Catégories chargées:', this.categories);

        this.categories.forEach(cat => {
          console.log(`📌 ${cat.name} (${cat.id}): ${cat.fields?.length || 0} champs`);
          if (cat.fields) {
            cat.fields.sort((a, b) => a.displayOrder - b.displayOrder)
              .forEach(f => console.log(`   - ${f.fieldName} (${f.fieldType}) ${f.required ? '*' : ''}`));
          }
        });
      },
      error: (err) => {
        console.error('❌ Erreur chargement catégories:', err);
        this.showError('Impossible de charger les catégories');
      }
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

  /**
   * Détermine quel validateur utiliser pour un champ date selon son nom
   */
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

  createExpenseLine(categoryId?: number): FormGroup {
    const today = formatDate(new Date(), 'yyyy-MM-dd', 'en');

    // Champs de base
    const groupConfig: any = {
      categoryId: [categoryId || '', Validators.required],
      amount: ['', [Validators.required, Validators.min(0.01)]],
      expenseDate: [today, [Validators.required, this.expenseDateValidator]],
      description: ['', [Validators.required]]
    };

    // Ajouter dynamiquement les champs de la catégorie
    if (categoryId) {
      const fields = this.getCategoryFields(categoryId);
      fields.forEach(field => {
        if (field.fieldType === 'DATE') {
          const dateValidator = this.getDateValidatorForField(field.fieldName, field.fieldType);
          groupConfig[field.fieldName] = [
            null,
            field.required ? [Validators.required, dateValidator] : [dateValidator]
          ];
        } else {
          groupConfig[field.fieldName] = [
            null,
            field.required ? Validators.required : []
          ];
        }
      });
    }

    const group = this.fb.group(groupConfig);

    // Ajouter le validateur de plage de dates si nécessaire
    if (categoryId) {
      const fields = this.getCategoryFields(categoryId);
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
        const existingValidators = group.validator ? [group.validator] : [];
        group.setValidators([...existingValidators, this.dateRangeValidator]);
      }
    }

    // Écouter les changements de catégorie
    setTimeout(() => {
      const index = this.expenseLines.length - 1;
      this.setupCategoryListener(index);
    });

    return group;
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
    const currentValues = line.value;

    // Reconstruire le groupe
    const newGroupConfig: any = {
      categoryId: [categoryId, Validators.required],
      amount: [currentValues.amount || '', [Validators.required, Validators.min(0.01)]],
      expenseDate: [currentValues.expenseDate || formatDate(new Date(), 'yyyy-MM-dd', 'en'),
                    [Validators.required, this.expenseDateValidator]],
      description: [currentValues.description || '', [Validators.required]]
    };

    fields.forEach(field => {
      if (field.fieldType === 'DATE') {
        const dateValidator = this.getDateValidatorForField(field.fieldName, field.fieldType);
        newGroupConfig[field.fieldName] = [
          currentValues[field.fieldName] || null,
          field.required ? [Validators.required, dateValidator] : [dateValidator]
        ];
      } else {
        newGroupConfig[field.fieldName] = [
          currentValues[field.fieldName] || null,
          field.required ? Validators.required : []
        ];
      }
    });

    const newGroup = this.fb.group(newGroupConfig);

    // Ajouter le validateur de plage de dates si nécessaire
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
      const existingValidators = newGroup.validator ? [newGroup.validator] : [];
      newGroup.setValidators([...existingValidators, this.dateRangeValidator]);
    }

    this.expenseLines.setControl(lineIndex, newGroup);
  }

  // ====================
  // FILE METHODS
  // ====================
  getLineFile(index: number): File | null {
    return this.lineFiles.get(index) || null;
  }

  removeLineFile(index: number): void {
    this.lineFiles.delete(index);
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

  private validateAndAddFile(file: File, lineIndex: number): void {
    const maxSize = 10 * 1024 * 1024;
    const validTypes = [
      'application/pdf', 'image/jpeg', 'image/jpg', 'image/png',
      'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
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
  // ACTION METHODS
  // ====================
  onCancel(): void {
    if (confirm('Voulez-vous vraiment annuler ? Toutes les modifications non sauvegardées seront perdues.')) {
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
    return this.calculateTotalAmountInTND(); // Pour la compatibilité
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
    
    // Convert amount to TND for comparison with plafond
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
    return this.expenseLines.controls.every((_, index) => this.lineFiles.has(index));
  }

  get isFormValid(): boolean {
    const noteValid = this.expenseNoteForm.valid;
    const allFilesPresent = this.isAllJustificatifsPresent();
    const allLinesValid = this.expenseLines.controls.every((_, index) => this.isLineValid(index));
    return noteValid && allFilesPresent && allLinesValid;
  }

  // ====================
  // SOUMISSION
  // ====================
  async onSubmit(): Promise<void> {
    console.log('Début de la soumission...');
    console.log('Employee ID utilisé:', this.getEmployeeId());

    this.markAllFormGroupsTouched(this.expenseNoteForm);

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
          this.showSuccess('Note de frais soumise avec succès!');
          this.resetForm();
          this.loadMyNotesForNotifications();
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

  private prepareFormDataForBackend(): FormData {
    const formData = new FormData();

    const note: ExpenseNote = {
      employeeId: this.currentEmployeeId,
      projectId: +this.expenseNoteForm.get('projectId')?.value,
      status: ExpenseStatus.EN_ATTENTE,
      totalAmount: this.calculateTotalAmountInTND(),
      noteDescription: this.expenseNoteForm.get('noteDescription')?.value || ''
    };

    const lines = this.expenseLines.controls.map((l: AbstractControl, index) => {
      const line = l as FormGroup;
      const categoryId = +line.get('categoryId')?.value;
      const fields = this.getCategoryFields(categoryId);
      
      // Get amount in TND
      let amountInTND = this.originalAmountsInTND.get(index);
      if (!amountInTND) {
        const displayAmount = line.get('amount')?.value;
        amountInTND = this.convertFromCurrentToTND(displayAmount);
        this.originalAmountsInTND.set(index, amountInTND);
      }

      const lineData: any = {
        categoryId: categoryId,
        amount: amountInTND,
        expenseDate: line.get('expenseDate')?.value,
        description: line.get('description')?.value || '',
        originalCurrency: this.currentCurrency?.code || 'TND'
      };

      fields.forEach(field => {
        lineData[field.fieldName] = line.get(field.fieldName)?.value || null;
      });

      return lineData;
    });

    formData.append('note', new Blob([JSON.stringify(note)], { type: 'application/json' }));
    formData.append('lines', new Blob([JSON.stringify(lines)], { type: 'application/json' }));

    this.lineFiles.forEach(file => {
      formData.append('files', file);
    });

    return formData;
  }

  private getEmployeeId(): string {
    const id = localStorage.getItem('employeeId');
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
    this.originalAmountsInTND.clear();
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