import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CategoryService, Category, CategoryField, CategoryRequest } from '../../../../../../services/category.service';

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

  // Types de champs disponibles
  fieldTypes = [
    { value: 'TEXT', label: 'Texte court' },
    { value: 'TEXTAREA', label: 'Zone de texte' },
    { value: 'NUMBER', label: 'Nombre' },
    { value: 'DATE', label: 'Date' },
    { value: 'SELECT', label: 'Liste déroulante' }
  ];

  // Noms de champs prédéfinis par catégorie
  predefinedFields: { value: string; label: string }[] = [];

  // États
  loading = false;
  submitting = false;
  error = '';
  fieldErrors: { [key: string]: string } = {};

  constructor(public categoryService: CategoryService) {}

  ngOnInit(): void {
    this.initializeForm();
    this.loadPredefinedFields();
  }

  initializeForm(): void {
    if (this.editMode && this.category) {
      // Mode édition
      this.formData = {
        name: this.category.name,
        plafond: this.category.plafond,
        description: this.category.description || '',
        active: this.category.active,
        fields: this.category.fields ? [...this.category.fields] : []
      };
      this.fields = this.category.fields ? [...this.category.fields] : [];
    } else {
      // Mode création
      this.formData = this.categoryService.createEmptyCategory();
      this.fields = [];
    }
  }

  loadPredefinedFields(): void {
    // Charger les champs prédéfinis basés sur le nom de la catégorie
    if (this.formData.name) {
      this.predefinedFields = this.categoryService.getFieldNamesByCategory(this.formData.name);
    }
  }

  onCategoryNameChange(): void {
    this.loadPredefinedFields();
  }

  // ====================
  // GESTION DES CHAMPS
  // ====================
  addField(): void {
    const newField = this.categoryService.createEmptyField(this.fields.length + 1);
    this.fields.push(newField);
    this.updateFormFields();
  }

  removeField(index: number): void {
    if (this.fields.length > 0) {
      this.fields.splice(index, 1);
      // Réordonner les displayOrder
      this.fields.forEach((field, idx) => {
        field.displayOrder = idx + 1;
      });
      this.updateFormFields();
    }
  }

  moveFieldUp(index: number): void {
    if (index > 0) {
      [this.fields[index - 1], this.fields[index]] = [this.fields[index], this.fields[index - 1]];
      // Mettre à jour les displayOrder
      this.fields.forEach((field, idx) => {
        field.displayOrder = idx + 1;
      });
      this.updateFormFields();
    }
  }

  moveFieldDown(index: number): void {
    if (index < this.fields.length - 1) {
      [this.fields[index], this.fields[index + 1]] = [this.fields[index + 1], this.fields[index]];
      // Mettre à jour les displayOrder
      this.fields.forEach((field, idx) => {
        field.displayOrder = idx + 1;
      });
      this.updateFormFields();
    }
  }

  onFieldTypeChange(field: CategoryField): void {
    // Réinitialiser les options si ce n'est pas un SELECT
    if (field.fieldType !== 'SELECT') {
      field.fieldOptions = undefined;
    } else {
      // Ajouter des options par défaut
      field.fieldOptions = JSON.stringify(this.categoryService.getDefaultOptionsForFieldType(field.fieldName));
    }
  }

  onPredefinedFieldSelect(field: CategoryField, event: any): void {
    const selectedValue = event.target.value;
    if (selectedValue) {
      field.fieldName = selectedValue;
      // Charger les options par défaut si c'est un SELECT
      if (field.fieldType === 'SELECT') {
        field.fieldOptions = JSON.stringify(this.categoryService.getDefaultOptionsForFieldType(selectedValue));
      }
    }
  }

  updateFieldOptions(field: CategoryField, optionsString: string): void {
    const options = optionsString.split(',').map(opt => opt.trim());
    field.fieldOptions = JSON.stringify(options);
  }

  // Mettre à jour formData.fields à partir de this.fields
  updateFormFields(): void {
    this.formData.fields = [...this.fields];
  }

  // ====================
  // VALIDATION ET SOUMISSION
  // ====================
  validateForm(): boolean {
    this.fieldErrors = {};
    
    // Validation du nom
    if (!this.formData.name || this.formData.name.trim() === '') {
      this.fieldErrors['name'] = 'Le nom de la catégorie est requis';
      return false;
    }
    
    // Validation du plafond
    if (this.formData.plafond && this.formData.plafond < 0) {
      this.fieldErrors['plafond'] = 'Le plafond ne peut pas être négatif';
      return false;
    }
    
    // Validation des champs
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

    // Mettre à jour formData.fields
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

  formatFieldOptions(options?: string): string {
    if (!options) return '';
    try {
      const parsed = JSON.parse(options);
      return Array.isArray(parsed) ? parsed.join(', ') : '';
    } catch {
      return options;
    }
  }
}