import { Component, EventEmitter, Input, OnInit, Output, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CategoryService, Category, CategoryField, CategoryRequest, ColumnInfo } from '../../../../../../services/category.service';
import { Currency, CurrencyService } from '../../../../../../services/currency.service';

// Interface locale étendant CategoryField
interface ExtendedCategoryField extends CategoryField {
  readonly?: boolean;
  isNew?: boolean;
  original?: boolean;
}

@Component({
  selector: 'app-category-form-popup',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './category-form-popup.html',
  styleUrls: ['./category-form-popup.scss']
})
export class CategoryFormPopupComponent implements OnInit {
  
  @Input() category: Category | null = null;
  @Input() editMode = false;
  
  @Output() close = new EventEmitter<void>();
  @Output() saved = new EventEmitter<Category>();

  // Devises
  currencies: Currency[] = [];
  currentCurrency: Currency | null = null;
  displayPlafond: number | null = null;

  // Données du formulaire
  formData: CategoryRequest = {
    name: '',
    plafond: undefined,
    description: '',
    active: true,
    fields: []
  };

  // Champs du formulaire
  fields: ExtendedCategoryField[] = [];

  // Indices pour les sections
  originalIndices: number[] = [];
  newIndices: number[] = [];

  // Bibliothèque
  availableColumns: ColumnInfo[] = [];
  columnSearchTerm: string = '';
  filteredColumns: ColumnInfo[] = [];
  showColumnLibrary: boolean = false;

  // Auto-complétion
  showSuggestions: boolean = false;
  suggestions: ColumnInfo[] = [];
  activeSuggestionIndex: number = -1;

  // Types de champs
  fieldTypes = [
    { value: 'TEXT' as const, label: 'Texte court' },
    { value: 'TEXTAREA' as const, label: 'Zone de texte' },
    { value: 'NUMBER' as const, label: 'Nombre' },
    { value: 'DATE' as const, label: 'Date' },
    { value: 'SELECT' as const, label: 'Liste déroulante' }
  ];

  // Nouveau champ
  newFieldName: string = '';
  newFieldType: 'TEXT' | 'NUMBER' | 'DATE' | 'SELECT' | 'TEXTAREA' = 'TEXT';
  newFieldOptions: string = '';
  newFieldRequired: boolean = false;

  // États
  loading = false;
  submitting = false;
  error = '';
  fieldErrors: { [key: string]: string } = {};

  // Champs courants
  commonFields: string[] = [
    'date_debut', 'date_fin', 'lieu_depart', 'lieu_arrive',
    'nombre_personnes', 'type_transport', 'montant',
  ];

  // Sélections multiples
  selectedColumns: Set<string> = new Set();
  selectedFields: Set<number> = new Set();
  showAddField: boolean = false;
  selectedCommonFields: Set<string> = new Set();

  // Pagination
  commonPage: number = 1;
  commonItemsPerPage: number = 6;
  get paginatedCommonFields(): string[] {
    const start = (this.commonPage - 1) * this.commonItemsPerPage;
    return this.commonFields.slice(start, start + this.commonItemsPerPage);
  }
  get totalCommonPages(): number {
    return Math.ceil(this.commonFields.length / this.commonItemsPerPage);
  }
  get commonPages(): (number | string)[] {
    return this.getPaginationPages(this.commonPage, this.totalCommonPages, 4);
  }
  goToCommonPage(page: number): void {
    if (page >= 1 && page <= this.totalCommonPages) this.commonPage = page;
  }
  nextCommonPage(): void {
    if (this.commonPage < this.totalCommonPages) this.commonPage++;
  }
  previousCommonPage(): void {
    if (this.commonPage > 1) this.commonPage--;
  }

  columnPage: number = 1;
  columnItemsPerPage: number = 6;
  get paginatedFilteredColumns(): ColumnInfo[] {
    const start = (this.columnPage - 1) * this.columnItemsPerPage;
    return this.filteredColumns.slice(start, start + this.columnItemsPerPage);
  }
  get totalColumnPages(): number {
    return Math.ceil(this.filteredColumns.length / this.columnItemsPerPage);
  }
  get columnPages(): (number | string)[] {
    return this.getPaginationPages(this.columnPage, this.totalColumnPages, 4);
  }
  goToColumnPage(page: number): void {
    if (page >= 1 && page <= this.totalColumnPages) this.columnPage = page;
  }
  nextColumnPage(): void {
    if (this.columnPage < this.totalColumnPages) this.columnPage++;
  }
  previousColumnPage(): void {
    if (this.columnPage > 1) this.columnPage--;
  }

  getPaginationPages(currentPage: number, totalPages: number, maxPagesToShow: number = 5): (number | string)[] {
    if (totalPages <= maxPagesToShow) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: (number | string)[] = [];
    const half = Math.floor(maxPagesToShow / 2);
    let start = Math.max(1, currentPage - half);
    let end = Math.min(totalPages, currentPage + half);
    if (currentPage - half <= 1) end = Math.min(totalPages, maxPagesToShow);
    if (currentPage + half >= totalPages) start = Math.max(1, totalPages - maxPagesToShow + 1);
    if (start > 1) {
      pages.push(1);
      if (start > 2) pages.push('...');
    }
    for (let i = start; i <= end; i++) pages.push(i);
    if (end < totalPages) {
      if (end < totalPages - 1) pages.push('...');
      pages.push(totalPages);
    }
    return pages;
  }

  isNumber(value: number | string): value is number {
    return typeof value === 'number';
  }

  constructor(
    public categoryService: CategoryService,
    private currencyService: CurrencyService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.initializeCurrency();
    this.initializeForm();
    this.loadAvailableColumnsWithType();
  }

  // ==================== DEVISES ====================
  private initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencyService.currentCurrency$.subscribe(currency => {
      this.currentCurrency = currency;
    });
    const employeeId = localStorage.getItem('employeeId');
    if (employeeId) this.currencyService.loadUserPreference(employeeId);
  }

  changeCurrency(currencyCode: string): void {
    this.currencyService.setCurrentCurrency(currencyCode);
    const employeeId = localStorage.getItem('employeeId');
    if (employeeId) this.currencyService.saveUserPreference(employeeId, currencyCode);
    this.updateDisplayPlafond();
    setTimeout(() => {
      if (this.displayPlafond !== null && this.displayPlafond !== undefined) {
        const factor = Math.pow(10, this.currentCurrency?.decimalPlaces || 2);
        this.displayPlafond = Math.round(this.displayPlafond * factor) / factor;
      }
    });
  }

  getConvertedAmount(amount: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND' || !amount) return amount;
    return this.currencyService.convertAmount(amount, 'TND', this.currentCurrency.code);
  }

  formatAmount(amount: number | null | undefined, showSymbol: boolean = true): string {
    if (amount === null || amount === undefined) amount = 0;
    if (showSymbol) {
      const currency = this.currentCurrency !== null ? this.currentCurrency : undefined;
      return this.currencyService.formatAmount(amount, currency, 'TND');
    }
    return new Intl.NumberFormat(this.currentCurrency?.locale || 'fr-TN', {
      minimumFractionDigits: this.currentCurrency?.decimalPlaces || 3,
      maximumFractionDigits: this.currentCurrency?.decimalPlaces || 3
    }).format(amount);
  }

  updateDisplayPlafond(): void {
    if (this.formData.plafond !== undefined && this.formData.plafond !== null) {
      const converted = this.getConvertedAmount(this.formData.plafond);
      if (this.currentCurrency) {
        const factor = Math.pow(10, this.currentCurrency.decimalPlaces);
        this.displayPlafond = Math.round(converted * factor) / factor;
      } else {
        this.displayPlafond = converted;
      }
    } else {
      this.displayPlafond = null;
    }
  }

  onPlafondChange(): void {
    if (this.displayPlafond !== null && this.displayPlafond !== undefined) {
      let roundedDisplay = this.displayPlafond;
      if (this.currentCurrency) {
        const factor = Math.pow(10, this.currentCurrency.decimalPlaces);
        roundedDisplay = Math.round(this.displayPlafond * factor) / factor;
        this.displayPlafond = roundedDisplay;
      }
      if (this.currentCurrency && this.currentCurrency.code !== 'TND') {
        this.formData.plafond = this.currencyService.convertAmount(
          roundedDisplay, this.currentCurrency.code, 'TND'
        );
      } else {
        this.formData.plafond = roundedDisplay;
      }
    } else {
      this.formData.plafond = undefined;
    }
  }

  // ==================== INIT / CHARGEMENT ====================
  initializeForm(): void {
    if (this.editMode && this.category) {
      this.formData = {
        name: this.category.name,
        plafond: this.category.plafond,
        description: this.category.description || '',
        active: this.category.active,
        fields: this.category.fields ? [...this.category.fields] : []
      };
      this.fields = this.category.fields ? this.category.fields.map(f => ({ 
        ...f, 
        readonly: true,
        isNew: false,
        original: true
      })) : [];
      this.updateDisplayPlafond();
      this.updateIndices();
    } else {
      this.formData = this.categoryService.createEmptyCategory();
      this.fields = [];
      this.displayPlafond = null;
      this.updateIndices();
    }
  }

  // Met à jour les listes d'indices après chaque modification de `fields`
  private updateIndices(): void {
    this.originalIndices = this.fields
      .map((field, index) => ({ field, index }))
      .filter(item => item.field.original === true)
      .map(item => item.index);
    
    this.newIndices = this.fields
      .map((field, index) => ({ field, index }))
      .filter(item => item.field.isNew === true)
      .map(item => item.index);
  }

  loadAvailableColumnsWithType(): void {
    this.loading = true;
    this.categoryService.getAvailableColumnsWithType().subscribe({
      next: (columns) => {
        this.availableColumns = columns;
        this.filteredColumns = columns;
        this.loading = false;
        this.cdr.detectChanges();
        console.log('📚 Bibliothèque chargée:', columns.length);
        this.updateExistingFieldsTypes();
      },
      error: (err) => {
        console.error('❌ Erreur chargement colonnes avec type:', err);
        this.loadAvailableColumns();
      }
    });
  }

  loadAvailableColumns(): void {
    this.categoryService.getAvailableColumns().subscribe({
      next: (columns) => {
        this.availableColumns = columns.map(col => ({
          columnName: col,
          dataType: 'unknown',
          fieldType: this.categoryService.guessFieldType(col),
          usageCount: 0
        }));
        this.filteredColumns = this.availableColumns;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('❌ Erreur chargement colonnes:', err);
        this.loading = false;
      }
    });
  }

  updateExistingFieldsTypes(): void {
    this.fields.forEach(field => {
      const columnInfo = this.availableColumns.find(c => c.columnName === field.fieldName);
      if (columnInfo) {
        field.fieldType = columnInfo.fieldType;
        field.isExisting = true;
        if (columnInfo.fieldOptions) field.fieldOptions = columnInfo.fieldOptions;
      }
    });
    this.cdr.detectChanges();
  }

  filterColumns(): void {
    if (!this.columnSearchTerm) {
      this.filteredColumns = this.availableColumns;
    } else {
      const term = this.columnSearchTerm.toLowerCase();
      this.filteredColumns = this.availableColumns.filter(col => 
        col.columnName.toLowerCase().includes(term)
      );
    }
    this.columnPage = 1;
  }

  // ==================== AUTO-COMPLÉTION ====================
  onNewFieldNameChange(): void {
    const value = this.newFieldName?.trim().toLowerCase();
    if (!value || value.length < 2) {
      this.showSuggestions = false;
      this.suggestions = [];
      this.activeSuggestionIndex = -1;
      return;
    }

    // Inclure toutes les colonnes correspondantes, même si déjà ajoutées
    this.suggestions = this.availableColumns
      .filter(col => col.columnName.toLowerCase().includes(value))
      .slice(0, 5);

    this.showSuggestions = this.suggestions.length > 0;
    this.activeSuggestionIndex = -1;
  }

  onKeyDown(event: KeyboardEvent): void {
    if (!this.showSuggestions) return;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.activeSuggestionIndex = Math.min(this.activeSuggestionIndex + 1, this.suggestions.length - 1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.activeSuggestionIndex = Math.max(this.activeSuggestionIndex - 1, -1);
        break;
      case 'Enter':
        event.preventDefault();
        if (this.activeSuggestionIndex >= 0) this.selectSuggestion(this.suggestions[this.activeSuggestionIndex]);
        break;
      case 'Escape':
        this.showSuggestions = false;
        this.suggestions = [];
        this.activeSuggestionIndex = -1;
        break;
    }
  }

  onBlur(): void {
    setTimeout(() => this.showSuggestions = false, 200);
  }

  selectSuggestion(suggestion: ColumnInfo): void {
    // Empêcher l'ajout si déjà présent
    if (this.isFieldAlreadyAdded(suggestion.columnName)) {
      // Optionnel : afficher un message temporaire
      console.log('Champ déjà ajouté');
      return;
    }
    this.useExistingColumn(suggestion);
    this.newFieldName = '';
    this.newFieldType = 'TEXT';
    this.newFieldOptions = '';
    this.newFieldRequired = false;
    this.showSuggestions = false;
    this.suggestions = [];
    this.activeSuggestionIndex = -1;
  }

  getExistingColumnInfo(): ColumnInfo | null {
    if (!this.newFieldName?.trim()) return null;
    const fieldName = this.categoryService.toSnakeCase(this.newFieldName);
    return this.availableColumns.find(c => c.columnName === fieldName) || null;
  }

  isFieldAlreadyAdded(columnName: string, currentIndex: number = -1): boolean {
    if (!columnName) return false;
    const normalizedName = this.categoryService.toSnakeCase(columnName);
    return this.fields.some((f, idx) => idx !== currentIndex && f.fieldName === normalizedName);
  }

  isExistingFieldName(fieldName: string): boolean {
    if (!fieldName) return false;
    const normalizedName = this.categoryService.toSnakeCase(fieldName);
    return this.availableColumns.some(c => c.columnName === normalizedName);
  }

  useExistingFieldName(field: ExtendedCategoryField, index: number): void {
    const normalizedName = this.categoryService.toSnakeCase(field.fieldName);
    const columnInfo = this.availableColumns.find(c => c.columnName === normalizedName);
    if (columnInfo) {
      field.fieldName = columnInfo.columnName;
      field.fieldType = columnInfo.fieldType;
      field.fieldOptions = columnInfo.fieldOptions || 
        (columnInfo.fieldType === 'SELECT' ? JSON.stringify(this.categoryService.getDefaultOptionsForFieldType(columnInfo.columnName)) : undefined);
      field.isExisting = true;
      this.fields.forEach((f, idx) => f.displayOrder = idx + 1);
      this.updateFormFields();
    }
  }

  onFieldNameChange(field: ExtendedCategoryField, index: number): void {
    if (!field.fieldName) return;
    const normalizedName = this.categoryService.toSnakeCase(field.fieldName);
    field.fieldName = normalizedName;
    const columnInfo = this.availableColumns.find(c => c.columnName === normalizedName);
    if (columnInfo) {
      field.isExisting = true;
      if (!field.fieldType || field.fieldType === 'TEXT') field.fieldType = columnInfo.fieldType;
      if (columnInfo.fieldOptions && !field.fieldOptions) field.fieldOptions = columnInfo.fieldOptions;
    } else {
      field.isExisting = false;
    }
    this.updateFormFields();
  }

  useExistingColumn(column: ColumnInfo): void {
    if (this.isFieldAlreadyAdded(column.columnName)) {
      alert(`Le champ "${column.columnName}" est déjà ajouté !`);
      return;
    }
    this.addColumnToFields(column);
    this.fields.forEach((field, idx) => field.displayOrder = idx + 1);
    this.updateFormFields();
    this.showColumnLibrary = false;
    this.columnSearchTerm = '';
  }

  private addColumnToFields(column: ColumnInfo): void {
    const newField: ExtendedCategoryField = {
      fieldName: column.columnName,
      fieldType: column.fieldType,
      fieldOptions: column.fieldOptions || (column.fieldType === 'SELECT' ? JSON.stringify(this.categoryService.getDefaultOptionsForFieldType(column.columnName)) : undefined),
      required: false,
      displayOrder: this.fields.length + 1,
      isExisting: true,
      readonly: true,
      isNew: true,
      original: false
    };
    this.fields.push(newField);
    this.updateIndices();
  }

  // ==================== GESTION BIBLIOTHÈQUE ====================
  toggleColumnSelection(columnName: string, event: any): void {
    if (event.target.checked) this.selectedColumns.add(columnName);
    else this.selectedColumns.delete(columnName);
  }

  selectAllColumns(): void {
    this.filteredColumns.forEach(col => this.selectedColumns.add(col.columnName));
  }

  deselectAllColumns(): void {
    this.selectedColumns.clear();
  }

  addSelectedColumns(): void {
    const columnsToAdd = this.filteredColumns.filter(col => 
      this.selectedColumns.has(col.columnName) && !this.isFieldAlreadyAdded(col.columnName)
    );
    if (columnsToAdd.length === 0) {
      alert('Aucun nouveau champ à ajouter.');
      return;
    }
    columnsToAdd.forEach(col => this.addColumnToFields(col));
    this.fields.forEach((field, idx) => field.displayOrder = idx + 1);
    this.updateFormFields();
    columnsToAdd.forEach(col => this.selectedColumns.delete(col.columnName));
  }

  // ==================== SÉLECTION MULTIPLE DES CHAMPS ====================
  toggleFieldSelection(index: number, event: any): void {
    if (event.target.checked) this.selectedFields.add(index);
    else this.selectedFields.delete(index);
  }

  selectAllFields(): void {
    this.fields.forEach((_, idx) => this.selectedFields.add(idx));
  }

  deselectAllFields(): void {
    this.selectedFields.clear();
  }

  deleteSelectedFields(): void {
    if (this.selectedFields.size === 0) return;
    const indices = Array.from(this.selectedFields).sort((a, b) => b - a);
    indices.forEach(idx => this.fields.splice(idx, 1));
    this.selectedFields.clear();
    this.fields.forEach((field, idx) => field.displayOrder = idx + 1);
    this.updateFormFields();
    this.updateIndices();
  }

  // ==================== MÉTHODES UX ====================
  toggleAddField(): void {
    this.showAddField = !this.showAddField;
    if (!this.showAddField) {
      this.newFieldName = '';
      this.newFieldType = 'TEXT';
      this.newFieldOptions = '';
      this.newFieldRequired = false;
      this.showColumnLibrary = false;
    }
  }

  addSelectedCommonFields(): void {
    const toAdd = Array.from(this.selectedCommonFields).filter(field => !this.isCommonFieldAdded(field));
    if (toAdd.length === 0) {
      console.log('Tous les champs sélectionnés sont déjà présents.');
      this.selectedCommonFields.clear();
      return;
    }
    toAdd.forEach(field => this.addCommonField(field));
    this.selectedCommonFields.clear();
  }

  addCommonField(fieldName: string): void {
    const normalized = this.categoryService.toSnakeCase(fieldName);
    if (this.isFieldAlreadyAdded(normalized)) return;
    const existing = this.availableColumns.find(c => c.columnName === normalized);
    if (existing) {
      this.useExistingColumn(existing);
    } else {
      const defaultType = this.categoryService.guessFieldType(normalized);
      const newField: ExtendedCategoryField = {
        fieldName: normalized,
        fieldType: defaultType,
        fieldOptions: defaultType === 'SELECT' ? JSON.stringify(this.categoryService.getDefaultOptionsForFieldType(normalized)) : undefined,
        required: false,
        displayOrder: this.fields.length + 1,
        isExisting: false,
        readonly: true,
        isNew: true,
        original: false
      };
      this.fields.push(newField);
      this.updateFormFields();
      this.updateIndices();
    }
  }

  toggleCommonField(fieldName: string, event: any): void {
    if (event.target.checked) this.selectedCommonFields.add(fieldName);
    else this.selectedCommonFields.delete(fieldName);
  }

  isCommonFieldAdded(fieldName: string): boolean {
    const normalized = this.categoryService.toSnakeCase(fieldName);
    return this.isFieldAlreadyAdded(normalized);
  }

  getCommonFieldType(fieldName: string): string {
    const normalized = this.categoryService.toSnakeCase(fieldName);
    const existing = this.availableColumns.find(c => c.columnName === normalized);
    return existing ? existing.fieldType : this.categoryService.guessFieldType(normalized);
  }

  selectAllCommonFields(): void {
    this.commonFields.forEach(field => {
      if (!this.isCommonFieldAdded(field)) this.selectedCommonFields.add(field);
    });
  }

  deselectAllCommonFields(): void {
    this.selectedCommonFields.clear();
  }

  addFieldFromInput(): void {
    if (!this.newFieldName?.trim()) return;
    const normalized = this.categoryService.toSnakeCase(this.newFieldName);
    const existing = this.availableColumns.find(c => c.columnName === normalized);
    if (existing) {
      if (this.isFieldAlreadyAdded(normalized)) {
        alert(`Le champ "${normalized}" est déjà ajouté.`);
        return;
      }
      this.useExistingColumn(existing);
    } else {
      if (this.newFieldType === 'SELECT' && !this.newFieldOptions.trim()) {
        alert('Veuillez saisir les options pour la liste déroulante.');
        return;
      }
      const newField: ExtendedCategoryField = {
        fieldName: normalized,
        fieldType: this.newFieldType,
        fieldOptions: this.newFieldType === 'SELECT' ? JSON.stringify(this.newFieldOptions.split(',').map(opt => opt.trim())) : undefined,
        required: this.newFieldRequired,
        displayOrder: this.fields.length + 1,
        isExisting: false,
        readonly: false,
        isNew: true,
        original: false
      };
      this.fields.push(newField);
      this.updateFormFields();
      this.updateIndices();
    }
    this.newFieldName = '';
    this.newFieldType = 'TEXT';
    this.newFieldOptions = '';
    this.newFieldRequired = false;
    this.showSuggestions = false;
  }

  // ==================== GESTION DES CHAMPS ====================
  addField(): void {
    const newField: ExtendedCategoryField = {
      ...this.categoryService.createEmptyField(this.fields.length + 1),
      isExisting: false,
      readonly: false,
      isNew: true,
      original: false
    };
    this.fields.push(newField);
    this.updateFormFields();
    this.updateIndices();
  }

  removeField(index: number): void {
    if (this.fields.length > 0) {
      this.fields.splice(index, 1);
      this.fields.forEach((field, idx) => field.displayOrder = idx + 1);
      this.updateFormFields();
      this.selectedFields.delete(index);
      const newSelected = new Set<number>();
      this.selectedFields.forEach(idx => {
        if (idx > index) newSelected.add(idx - 1);
        else if (idx < index) newSelected.add(idx);
      });
      this.selectedFields = newSelected;
      this.updateIndices();
    }
  }

  moveFieldUp(index: number): void {
    if (index > 0) {
      [this.fields[index - 1], this.fields[index]] = [this.fields[index], this.fields[index - 1]];
      this.fields.forEach((field, idx) => field.displayOrder = idx + 1);
      this.updateFormFields();
      this.selectedFields.clear();
      this.updateIndices();
    }
  }

  moveFieldDown(index: number): void {
    if (index < this.fields.length - 1) {
      [this.fields[index], this.fields[index + 1]] = [this.fields[index + 1], this.fields[index]];
      this.fields.forEach((field, idx) => field.displayOrder = idx + 1);
      this.updateFormFields();
      this.selectedFields.clear();
      this.updateIndices();
    }
  }

  onFieldTypeChange(field: ExtendedCategoryField): void {
    if (field.fieldType !== 'SELECT') {
      field.fieldOptions = undefined;
    } else {
      field.fieldOptions = JSON.stringify(this.categoryService.getDefaultOptionsForFieldType(field.fieldName));
    }
  }

  updateFieldOptions(field: ExtendedCategoryField, optionsString: string): void {
    const options = optionsString.split(',').map(opt => opt.trim());
    field.fieldOptions = JSON.stringify(options);
  }

  updateFormFields(): void {
    this.formData.fields = [...this.fields];
  }

  // ==================== VALIDATION & SOUMISSION ====================
  validateForm(): boolean {
    this.fieldErrors = {};
    if (!this.formData.name || this.formData.name.trim() === '') {
      this.fieldErrors['name'] = 'Le nom de la catégorie est requis';
      return false;
    }
    if (this.formData.plafond !== undefined && this.formData.plafond !== null && this.formData.plafond < 0) {
      this.fieldErrors['plafond'] = 'Le plafond ne peut pas être négatif';
      return false;
    }
    for (let i = 0; i < this.fields.length; i++) {
      const field = this.fields[i];
      if (!field.fieldName || field.fieldName.trim() === '') {
        this.fieldErrors[`field_${i}_name`] = 'Le nom du champ est requis';
        return false;
      }
      if (field.fieldType === 'SELECT' && !field.fieldOptions) {
        this.fieldErrors[`field_${i}_options`] = 'Les options sont requises pour un champ SELECT';
        return false;
      }
    }
    return true;
  }

  onSubmit(): void {
    if (!this.validateForm()) return;
    this.submitting = true;
    this.error = '';
    this.updateFormFields();
    console.log('🔍 Champs avant envoi :', JSON.stringify(this.formData.fields));
    const action = this.editMode && this.category?.id
      ? this.categoryService.updateCategory(this.category.id, this.formData)
      : this.categoryService.createCategory(this.formData);
    action.subscribe({
      next: (response) => {
        this.submitting = false;
        this.saved.emit(response as Category);
      },
      error: (err) => {
        this.submitting = false;
        console.error('❌ Erreur sauvegarde:', err);
        this.error = err.error?.message || 'Erreur lors de la sauvegarde de la catégorie';
      }
    });
  }

  onCancel(): void {
    this.close.emit();
  }

  // ==================== UTILITAIRES ====================
  isSelectField(fieldType: string): boolean {
    return fieldType === 'SELECT';
  }

  parseFieldOptions(options?: string | null): string {
    if (!options) return '';
    try {
      const parsed = JSON.parse(options);
      return Array.isArray(parsed) ? parsed.join(', ') : '';
    } catch {
      return options;
    }
  }

  isExistingField(field: ExtendedCategoryField): boolean {
    if (field && field.isExisting === true) return true;
    return this.availableColumns.some(c => c.columnName === field.fieldName);
  }

  getColumnType(columnName: string): string {
    const column = this.availableColumns.find(c => c.columnName === columnName);
    return column ? column.fieldType : 'TEXT';
  }

  getCommonFieldOptions(fieldName: string): string | null {
    const column = this.availableColumns.find(col => col.columnName === fieldName);
    return column?.fieldOptions ?? null;
  }

  getColumnInfo(fieldName: string): ColumnInfo | null {
    const normalized = this.categoryService.toSnakeCase(fieldName);
    return this.availableColumns.find(c => c.columnName === normalized) || null;
  }

  getFieldOptions(fieldName: string): string | null {
    const column = this.getColumnInfo(fieldName);
    if (column && column.fieldType === 'SELECT' && column.fieldOptions) {
      return column.fieldOptions;
    }
    if (this.getCommonFieldType(fieldName) === 'SELECT') {
      const defaultOptions = this.categoryService.getDefaultOptionsForFieldType(fieldName);
      return JSON.stringify(defaultOptions);
    }
    return null;
  }

  // Méthodes pour les indices (plus utilisées dans le template)
  getOriginalFields(): ExtendedCategoryField[] {
    return this.fields.filter(f => f.original === true);
  }

  getNewlyAddedFields(): ExtendedCategoryField[] {
    return this.fields.filter(f => f.isNew === true);
  }

  getFieldIndex(field: ExtendedCategoryField): number {
    return this.fields.indexOf(field);
  }
}