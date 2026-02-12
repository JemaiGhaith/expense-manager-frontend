import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../environments/environment.prod';

// ====================
// INTERFACES
// ====================

export interface CategoryField {
  id?: number;
  fieldName: string;      // ✅ "depart", "destination", "transportType", etc.
  fieldType: 'TEXT' | 'NUMBER' | 'DATE' | 'SELECT' | 'TEXTAREA';
  fieldOptions?: string;  // ✅ JSON string pour les SELECT
  required: boolean;
  displayOrder: number;
}

export interface Category {
  id?: number;
  name: string;
  plafond?: number;
  description?: string;
  active: boolean;
  fields: CategoryField[];  // ✅ Les champs dynamiques !
}

export interface CategoryRequest {
  name: string;
  plafond?: number;
  description?: string;
  active: boolean;
  fields: CategoryField[];
}

export interface CategoryResponse {
  id?: number;
  name: string;
  plafond?: number;
  description?: string;
  active: boolean;
  fields: CategoryField[];
}

@Injectable({
  providedIn: 'root'
})
export class CategoryService {

  // ==================== URLs BACKEND ====================
  private readonly EMPLOYEE_URL = `http://localhost:8888/api/categories/employee`;
  private readonly ADMIN_URL = `http://localhost:8888/api/categories/admin`;

  constructor(private http: HttpClient) {
    console.log('✅ CategoryService initialized');
    console.log('🔗 Employee URL:', this.EMPLOYEE_URL);
    console.log('🔗 Admin URL:', this.ADMIN_URL);
  }
  // ==================== EMPLOYÉS ====================
  // ✅ GET /api/categories/employee/active
  getActiveCategoriesForEmployees(): Observable<Category[]> {
    const token = localStorage.getItem('kc_token'); // get the token
    console.log('📥 Fetching active categories for employees...');
    return this.http.get<Category[]>(`${this.EMPLOYEE_URL}/active`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}` // include token
        }
      });
  }

  // ==================== ADMIN - CRUD COMPLET ====================

  // ✅ GET /api/categories/admin
  getAllCategories(): Observable<Category[]> {
    console.log('📥 Fetching all categories for admin...');
    return this.http.get<Category[]>(this.ADMIN_URL);
  }

  // ✅ GET /api/categories/admin/{id}
  getCategoryById(id: number): Observable<Category> {
    console.log(`📥 Fetching category by ID: ${id}`);
    return this.http.get<Category>(`${this.ADMIN_URL}/${id}`);
  }

  // ✅ POST /api/categories/admin
  createCategory(request: CategoryRequest): Observable<CategoryResponse> {
    console.log('📤 Creating category:', request);
    return this.http.post<CategoryResponse>(this.ADMIN_URL, request);
  }

  // ✅ PUT /api/categories/admin/{id}
  updateCategory(id: number, request: CategoryRequest): Observable<CategoryResponse> {
    console.log(`📤 Updating category ${id}:`, request);
    return this.http.put<CategoryResponse>(`${this.ADMIN_URL}/${id}`, request);
  }

  // ✅ DELETE /api/categories/admin/{id}
  deleteCategory(id: number): Observable<void> {
    console.log(`🗑️ Deleting category ${id}`);
    return this.http.delete<void>(`${this.ADMIN_URL}/${id}`);
  }

  // ==================== MÉTHODES UTILITAIRES ====================

  // ✅ Parser les options JSON pour les SELECT
  parseFieldOptions(options?: string): string[] {
    if (!options) return [];
    try {
      return JSON.parse(options);
    } catch (e) {
      console.error('❌ Error parsing fieldOptions:', e);
      return [];
    }
  }

  // ✅ Générer des options par défaut pour les SELECT
  getDefaultOptionsForFieldType(fieldType: string): string[] {
    switch (fieldType) {
      case 'transportType':
        return ['Train', 'Avion', 'Taxi', 'Voiture', 'Bus', 'Métro'];
      case 'repasType':
        return ['Petit déjeuner', 'Déjeuner', 'Dîner', 'Collation'];
      default:
        return ['Option 1', 'Option 2', 'Option 3'];
    }
  }

  // ✅ Vérifier si un champ est un SELECT
  isSelectField(fieldType: string): boolean {
    return fieldType === 'SELECT';
  }

  // ✅ Obtenir les types de champs disponibles
  getAvailableFieldTypes(): { value: string; label: string }[] {
    return [
      { value: 'TEXT', label: 'Texte court' },
      { value: 'TEXTAREA', label: 'Zone de texte' },
      { value: 'NUMBER', label: 'Nombre' },
      { value: 'DATE', label: 'Date' },
      { value: 'SELECT', label: 'Liste déroulante' }
    ];
  }

  // ✅ Obtenir les noms de champs prédéfinis (colonnes dans expense_lines)
  getPredefinedFieldNames(): { value: string; label: string; category: string }[] {
    return [
      // Transport
      { value: 'depart', label: 'Départ', category: 'Transport' },
      { value: 'destination', label: 'Destination', category: 'Transport' },
      { value: 'transportType', label: 'Type de transport', category: 'Transport' },
      
      // Hébergement
      { value: 'nombreNuits', label: 'Nombre de nuits', category: 'Hébergement' },
      { value: 'hotelName', label: 'Nom de l\'hôtel', category: 'Hébergement' },
      
      // Restauration
      { value: 'nombrePersonnes', label: 'Nombre de personnes', category: 'Restauration' },
      { value: 'repasType', label: 'Type de repas', category: 'Restauration' },
      
      // Carburant
      { value: 'kilometrage', label: 'Kilométrage', category: 'Carburant' },
      { value: 'vehicule', label: 'Véhicule', category: 'Carburant' },
      
      // Divers
      { value: 'detail', label: 'Détail', category: 'Divers' }
    ];
  }

  // ✅ Filtrer les noms de champs par catégorie
  getFieldNamesByCategory(categoryName: string): { value: string; label: string }[] {
    return this.getPredefinedFieldNames()
      .filter(f => f.category === categoryName)
      .map(({ value, label }) => ({ value, label }));
  }

  // ✅ Créer une catégorie vide avec des valeurs par défaut
  createEmptyCategory(): CategoryRequest {
    return {
      name: '',
      plafond: undefined,
      description: '',
      active: true,
      fields: []
    };
  }

  // ✅ Créer un champ vide avec des valeurs par défaut
  createEmptyField(displayOrder: number = 1): CategoryField {
    return {
      fieldName: '',
      fieldType: 'TEXT',
      fieldOptions: undefined,
      required: false,
      displayOrder: displayOrder
    };
  }

  // ✅ Valider un champ avant envoi
  validateField(field: CategoryField): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    
    if (!field.fieldName || field.fieldName.trim() === '') {
      errors.push('Le nom du champ est requis');
    }
    
    if (!field.fieldType) {
      errors.push('Le type de champ est requis');
    }
    
    if (field.fieldType === 'SELECT' && !field.fieldOptions) {
      errors.push('Les options sont requises pour un champ de type SELECT');
    }
    
    if (field.displayOrder < 1) {
      errors.push("L'ordre d'affichage doit être supérieur à 0");
    }
    
    return {
      valid: errors.length === 0,
      errors
    };
  }

  // ✅ Valider une catégorie complète
  validateCategory(category: CategoryRequest): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    
    if (!category.name || category.name.trim() === '') {
      errors.push('Le nom de la catégorie est requis');
    }
    
    if (category.plafond && category.plafond < 0) {
      errors.push('Le plafond ne peut pas être négatif');
    }
    
    // Vérifier les noms de champs en double
    const fieldNames = category.fields.map(f => f.fieldName);
    const duplicates = fieldNames.filter((name, index) => 
      name && fieldNames.indexOf(name) !== index
    );
    
    if (duplicates.length > 0) {
      errors.push(`Noms de champs en double: ${duplicates.join(', ')}`);
    }
    
    // Valider chaque champ
    category.fields.forEach((field, index) => {
      const fieldValidation = this.validateField(field);
      if (!fieldValidation.valid) {
        errors.push(`Champ ${index + 1}: ${fieldValidation.errors.join(', ')}`);
      }
    });
    
    return {
      valid: errors.length === 0,
      errors
    };
  }
}