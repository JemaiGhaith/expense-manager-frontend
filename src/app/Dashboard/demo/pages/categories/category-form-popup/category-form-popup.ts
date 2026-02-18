import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CategoryService, Category, CategoryField, CategoryRequest, ColumnInfo } from '../../../../../../services/category.service';
import { Currency, CurrencyService } from '../../../../../../services/currency.service';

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
  // ✅ AJOUTER LES PROPRIÉTÉS DE DEVISE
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
  fields: CategoryField[] = [];

  // ✅ BIBLIOTHÈQUE - Colonnes existantes AVEC LEUR TYPE
  availableColumns: ColumnInfo[] = [];
  columnSearchTerm: string = '';
  filteredColumns: ColumnInfo[] = [];
  showColumnLibrary: boolean = false;

  // ✅ AUTO-COMPLÉTION
  showSuggestions: boolean = false;
  suggestions: ColumnInfo[] = [];
  activeSuggestionIndex: number = -1;

  // Types de champs disponibles
  fieldTypes = [
    { value: 'TEXT' as const, label: 'Texte court' },
    { value: 'TEXTAREA' as const, label: 'Zone de texte' },
    { value: 'NUMBER' as const, label: 'Nombre' },
    { value: 'DATE' as const, label: 'Date' },
    { value: 'SELECT' as const, label: 'Liste déroulante' }
  ];

  // ✅ Nouveau champ
  newFieldName: string = '';
  newFieldType: 'TEXT' | 'NUMBER' | 'DATE' | 'SELECT' | 'TEXTAREA' = 'TEXT';

  // États
  loading = false;
  submitting = false;
  error = '';
  fieldErrors: { [key: string]: string } = {};

  constructor(public categoryService: CategoryService,private currencyService: CurrencyService
) {}

  ngOnInit(): void {
    this.initializeCurrency(); // AJOUTER
    this.initializeForm();
    this.loadAvailableColumnsWithType();
  }
 // ✅ AJOUTER LES MÉTHODES DE DEVISE
  private initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencyService.currentCurrency$.subscribe(currency => {
      this.currentCurrency = currency;
    });
    
    const employeeId = localStorage.getItem('employeeId');
    if (employeeId) {
      this.currencyService.loadUserPreference(employeeId);
    }
  }

changeCurrency(currencyCode: string): void {
  this.currencyService.setCurrentCurrency(currencyCode);
  const employeeId = localStorage.getItem('employeeId');
  if (employeeId) {
    this.currencyService.saveUserPreference(employeeId, currencyCode);
  }
  
  // ✅ Mettre à jour l'affichage quand la devise change
  this.updateDisplayPlafond();
  
  // ✅ Forcer la détection de changement
  setTimeout(() => {
    if (this.displayPlafond !== null && this.displayPlafond !== undefined) {
      const factor = Math.pow(10, this.currentCurrency?.decimalPlaces || 2);
      this.displayPlafond = Math.round(this.displayPlafond * factor) / factor;
    }
  });
}

  getConvertedAmount(amount: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND' || !amount) {
      return amount;
    }
    return this.currencyService.convertAmount(amount, 'TND', this.currentCurrency.code);
  }

  formatAmount(amount: number | null | undefined, showSymbol: boolean = true): string {
    if (amount === null || amount === undefined) {
      amount = 0;
    }
    
    if (showSymbol) {
      const currency = this.currentCurrency !== null ? this.currentCurrency : undefined;
      return this.currencyService.formatAmount(amount, currency, 'TND');
    }
    
    return new Intl.NumberFormat(this.currentCurrency?.locale || 'fr-TN', {
      minimumFractionDigits: this.currentCurrency?.decimalPlaces || 3,
      maximumFractionDigits: this.currentCurrency?.decimalPlaces || 3
    }).format(amount);
  }
  // ✅ Charger les colonnes existantes AVEC LEUR TYPE
  loadAvailableColumnsWithType(): void {
    this.loading = true;
    this.categoryService.getAvailableColumnsWithType().subscribe({
      next: (columns) => {
        this.availableColumns = columns;
        this.filteredColumns = columns;
        this.loading = false;
        console.log('📚 Bibliothèque chargée:', columns.length, 'colonnes avec types');
        
        // ✅ Mettre à jour les types des champs existants
        this.updateExistingFieldsTypes();
      },
      error: (err) => {
        console.error('❌ Erreur chargement colonnes avec type:', err);
        this.loadAvailableColumns();
      }
    });
  }

  // ✅ Fallback: charger sans type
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
      },
      error: (err) => {
        console.error('❌ Erreur chargement colonnes:', err);
        this.loading = false;
      }
    });
  }

  // ✅ Mettre à jour les types des champs existants
  updateExistingFieldsTypes(): void {
    this.fields.forEach(field => {
      const columnInfo = this.availableColumns.find(c => c.columnName === field.fieldName);
      if (columnInfo) {
        field.fieldType = columnInfo.fieldType;
        field.isExisting = true;
        if (columnInfo.fieldOptions) {
          field.fieldOptions = columnInfo.fieldOptions;
        }
      }
    });
  }

  // ✅ Filtrer les colonnes
  filterColumns(): void {
    if (!this.columnSearchTerm) {
      this.filteredColumns = this.availableColumns;
    } else {
      const term = this.columnSearchTerm.toLowerCase();
      this.filteredColumns = this.availableColumns.filter(col => 
        col.columnName.toLowerCase().includes(term)
      );
    }
  }

  // ====================
  // ✅ AUTO-COMPLÉTION
  // ====================
  
  onNewFieldNameChange(): void {
    const value = this.newFieldName?.trim().toLowerCase();
    
    if (!value || value.length < 2) {
      this.showSuggestions = false;
      this.suggestions = [];
      this.activeSuggestionIndex = -1;
      return;
    }

    this.suggestions = this.availableColumns
      .filter(col => 
        col.columnName.toLowerCase().includes(value) &&
        !this.fields.some(f => f.fieldName === col.columnName)
      )
      .slice(0, 5);

    this.showSuggestions = this.suggestions.length > 0;
    this.activeSuggestionIndex = -1;
  }

  onKeyDown(event: KeyboardEvent): void {
    if (!this.showSuggestions) return;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.activeSuggestionIndex = Math.min(
          this.activeSuggestionIndex + 1, 
          this.suggestions.length - 1
        );
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.activeSuggestionIndex = Math.max(this.activeSuggestionIndex - 1, -1);
        break;
      case 'Enter':
        event.preventDefault();
        if (this.activeSuggestionIndex >= 0) {
          this.selectSuggestion(this.suggestions[this.activeSuggestionIndex]);
        }
        break;
      case 'Escape':
        this.showSuggestions = false;
        this.suggestions = [];
        this.activeSuggestionIndex = -1;
        break;
    }
  }

  onBlur(): void {
    setTimeout(() => {
      this.showSuggestions = false;
    }, 200);
  }

  selectSuggestion(suggestion: ColumnInfo): void {
    this.useExistingColumn(suggestion);
    this.newFieldName = '';
    this.showSuggestions = false;
    this.suggestions = [];
    this.activeSuggestionIndex = -1;
  }

  getExistingColumnInfo(): ColumnInfo | null {
    if (!this.newFieldName?.trim()) return null;
    const fieldName = this.categoryService.toSnakeCase(this.newFieldName);
    return this.availableColumns.find(c => c.columnName === fieldName) || null;
  }

  // ✅ Vérifier si un champ est déjà ajouté (avec exclusion d'index)
  isFieldAlreadyAdded(columnName: string, currentIndex: number = -1): boolean {
    if (!columnName) return false;
    const normalizedName = this.categoryService.toSnakeCase(columnName);
    return this.fields.some((f, idx) => 
      idx !== currentIndex && f.fieldName === normalizedName
    );
  }

  // ✅ Vérifier si un nom de champ existe dans la bibliothèque
  isExistingFieldName(fieldName: string): boolean {
    if (!fieldName) return false;
    const normalizedName = this.categoryService.toSnakeCase(fieldName);
    return this.availableColumns.some(c => c.columnName === normalizedName);
  }

  // ✅ Utiliser un champ existant depuis la saisie
  useExistingFieldName(field: CategoryField, index: number): void {
    const normalizedName = this.categoryService.toSnakeCase(field.fieldName);
    const columnInfo = this.availableColumns.find(c => c.columnName === normalizedName);
    
    if (columnInfo) {
      field.fieldName = columnInfo.columnName;
      field.fieldType = columnInfo.fieldType;
      field.fieldOptions = columnInfo.fieldOptions || 
        (columnInfo.fieldType === 'SELECT' ? 
          JSON.stringify(this.categoryService.getDefaultOptionsForFieldType(columnInfo.columnName)) : 
          undefined);
      field.isExisting = true;
      
      this.fields.forEach((f, idx) => {
        f.displayOrder = idx + 1;
      });
      
      this.updateFormFields();
    }
  }

  // ✅ Gérer le changement du nom du champ
  onFieldNameChange(field: CategoryField, index: number): void {
    if (!field.fieldName) return;
    
    const normalizedName = this.categoryService.toSnakeCase(field.fieldName);
    field.fieldName = normalizedName;
    
    const columnInfo = this.availableColumns.find(c => c.columnName === normalizedName);
    
    if (columnInfo) {
      // ✅ Champ existant - informer mais ne pas bloquer
      field.isExisting = true;
      // Suggérer le type mais ne pas écraser si déjà défini
      if (!field.fieldType || field.fieldType === 'TEXT') {
        field.fieldType = columnInfo.fieldType;
      }
      if (columnInfo.fieldOptions && !field.fieldOptions) {
        field.fieldOptions = columnInfo.fieldOptions;
      }
    } else {
      // ✅ Nouveau champ
      field.isExisting = false;
    }
    
    this.updateFormFields();
  }

  // ✅ Utiliser une colonne EXISTANTE depuis la bibliothèque
  useExistingColumn(column: ColumnInfo): void {
    if (this.isFieldAlreadyAdded(column.columnName)) {
      alert(`Le champ "${column.columnName}" est déjà ajouté !`);
      return;
    }

    const newField: CategoryField = {
      fieldName: column.columnName,
      fieldType: column.fieldType,
      fieldOptions: column.fieldOptions || (column.fieldType === 'SELECT' ? 
        JSON.stringify(this.categoryService.getDefaultOptionsForFieldType(column.columnName)) : undefined),
      required: false,
      displayOrder: this.fields.length + 1,
      isExisting: true
    };

    this.fields.push(newField);
    this.updateFormFields();
    this.showColumnLibrary = false;
    this.columnSearchTerm = '';
  }

  // ✅ Ajouter un NOUVEAU champ
  addNewField(): void {
    if (!this.newFieldName?.trim()) {
      alert('Veuillez entrer un nom de champ');
      return;
    }

    const fieldName = this.categoryService.toSnakeCase(this.newFieldName);
    
    if (!fieldName) {
      alert('Nom de champ invalide');
      return;
    }

    if (this.fields.some(f => f.fieldName === fieldName)) {
      alert('Ce champ est déjà ajouté !');
      return;
    }

    const existingColumn = this.availableColumns.find(c => c.columnName === fieldName);
    
    if (existingColumn) {
      if (confirm(`Le champ "${fieldName}" existe déjà (type: ${existingColumn.fieldType}). Voulez-vous l'utiliser ?`)) {
        this.useExistingColumn(existingColumn);
      }
      this.newFieldName = '';
      return;
    }

    const newField: CategoryField = {
      fieldName: fieldName,
      fieldType: this.newFieldType,
      fieldOptions: this.newFieldType === 'SELECT' ? 
        '["Option1","Option2","Option3"]' : undefined,
      required: false,
      displayOrder: this.fields.length + 1,
      isExisting: false
    };

    this.fields.push(newField);
    this.updateFormFields();
    this.newFieldName = '';
    this.showSuggestions = false;
  }

  initializeForm(): void {
  if (this.editMode && this.category) {
    this.formData = {
      name: this.category.name,
      plafond: this.category.plafond, // ✅ Garde la valeur en TND
      description: this.category.description || '',
      active: this.category.active,
      fields: this.category.fields ? [...this.category.fields] : []
    };
    this.fields = this.category.fields ? [...this.category.fields] : [];
    
    // ✅ Initialiser l'affichage avec la valeur convertie
    this.updateDisplayPlafond();
    
    // Marquer les champs existants APRÈS chargement des colonnes
    setTimeout(() => {
      this.fields.forEach(field => {
        if (this.availableColumns.some(c => c.columnName === field.fieldName)) {
          field.isExisting = true;
        }
      });
    });
  } else {
    this.formData = this.categoryService.createEmptyCategory();
    this.fields = [];
    this.displayPlafond = null; // ✅ Initialiser à null
  }
}

// ✅ AJOUTER CETTE MÉTHODE
// ✅ MODIFIER CETTE MÉTHODE POUR ARRONDIR
updateDisplayPlafond(): void {
  if (this.formData.plafond !== undefined && this.formData.plafond !== null) {
    // Convertir et ARRONDIR selon les décimales de la devise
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
// ✅ AJOUTER CETTE MÉTHODE
// ✅ MODIFIER CETTE MÉTHODE
onPlafondChange(): void {
  if (this.displayPlafond !== null && this.displayPlafond !== undefined) {
    // ARRONDIR d'abord la valeur affichée
    let roundedDisplay = this.displayPlafond;
    if (this.currentCurrency) {
      const factor = Math.pow(10, this.currentCurrency.decimalPlaces);
      roundedDisplay = Math.round(this.displayPlafond * factor) / factor;
      // Mettre à jour l'affichage avec la valeur arrondie
      this.displayPlafond = roundedDisplay;
    }
    
    // Convertir de la devise d'affichage vers TND pour le stockage
    if (this.currentCurrency && this.currentCurrency.code !== 'TND') {
      this.formData.plafond = this.currencyService.convertAmount(
        roundedDisplay, 
        this.currentCurrency.code, 
        'TND'
      );
    } else {
      this.formData.plafond = roundedDisplay;
    }
  } else {
    this.formData.plafond = undefined;
  }
}

  // ====================
  // GESTION DES CHAMPS
  // ====================
  
  addField(): void {
    const newField = this.categoryService.createEmptyField(this.fields.length + 1);
    newField.isExisting = false; // ✅ S'assurer que le flag est false
    this.fields.push(newField);
    this.updateFormFields();
  }

  removeField(index: number): void {
    if (this.fields.length > 0) {
      this.fields.splice(index, 1);
      this.fields.forEach((field, idx) => {
        field.displayOrder = idx + 1;
      });
      this.updateFormFields();
    }
  }

  moveFieldUp(index: number): void {
    if (index > 0) {
      [this.fields[index - 1], this.fields[index]] = [this.fields[index], this.fields[index - 1]];
      this.fields.forEach((field, idx) => {
        field.displayOrder = idx + 1;
      });
      this.updateFormFields();
    }
  }

  moveFieldDown(index: number): void {
    if (index < this.fields.length - 1) {
      [this.fields[index], this.fields[index + 1]] = [this.fields[index + 1], this.fields[index]];
      this.fields.forEach((field, idx) => {
        field.displayOrder = idx + 1;
      });
      this.updateFormFields();
    }
  }

  onFieldTypeChange(field: CategoryField): void {
    if (field.fieldType !== 'SELECT') {
      field.fieldOptions = undefined;
    } else {
      field.fieldOptions = JSON.stringify(
        this.categoryService.getDefaultOptionsForFieldType(field.fieldName)
      );
    }
  }

  updateFieldOptions(field: CategoryField, optionsString: string): void {
    const options = optionsString.split(',').map(opt => opt.trim());
    field.fieldOptions = JSON.stringify(options);
  }

  updateFormFields(): void {
    this.formData.fields = [...this.fields];
  }

  // ====================
  // VALIDATION ET SOUMISSION
  // ====================
  
  validateForm(): boolean {
  this.fieldErrors = {};
  
  if (!this.formData.name || this.formData.name.trim() === '') {
    this.fieldErrors['name'] = 'Le nom de la catégorie est requis';
    return false;
  }
  
  // ✅ Utiliser formData.plafond pour la validation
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
    if (!this.validateForm()) {
      return;
    }

    this.submitting = true;
    this.error = '';

    this.updateFormFields();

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

  // ====================
  // UTILITAIRES
  // ====================
  
  isSelectField(fieldType: string): boolean {
    return fieldType === 'SELECT';
  }

  parseFieldOptions(options?: string): string {
    if (!options) return '';
    try {
      const parsed = JSON.parse(options);
      return Array.isArray(parsed) ? parsed.join(', ') : '';
    } catch {
      return options;
    }
  }

  isExistingField(field: CategoryField): boolean {
    // ✅ Priorité au flag explicite
    if (field && field.isExisting === true) {
      return true;
    }
    // ✅ Sinon vérifier dans la bibliothèque
    return this.availableColumns.some(c => c.columnName === field.fieldName);
  }

  getColumnType(columnName: string): string {
    const column = this.availableColumns.find(c => c.columnName === columnName);
    return column ? column.fieldType : 'TEXT';
  }
}