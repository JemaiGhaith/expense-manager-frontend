import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, BehaviorSubject, Subject } from 'rxjs';
import { tap } from 'rxjs/operators';
import { environment } from '../environments/environment.prod';

// ====================
// INTERFACES
// ====================

export interface CategoryField {
  id?: number;
  fieldName: string;
  fieldType: 'TEXT' | 'NUMBER' | 'DATE' | 'SELECT' | 'TEXTAREA';
  fieldOptions?: string;
  required: boolean;
  displayOrder: number;
  isExisting?: boolean;  // ✅ AJOUTÉ - Indique si le champ existe déjà dans la BD
}

export interface Category {
  id?: number;
  name: string;
  plafond?: number;
  description?: string;
  active: boolean;
  fields: CategoryField[];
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
export interface ColumnInfo {
  columnName: string;
  dataType: string;
  fieldType: 'TEXT' | 'NUMBER' | 'DATE' | 'SELECT' | 'TEXTAREA';
  hasOptions?: boolean;
  fieldOptions?: string;
  usageCount?: number;  // ✅ AJOUTÉ - Compteur d'utilisation
}
// ====================
// EVENT SERVICE POUR LES NOTIFICATIONS GLOBALES
// ====================
@Injectable({
  providedIn: 'root'
})
export class CategoryEventService {
  private categoriesUpdatedSource = new Subject<void>();
  categoriesUpdated$ = this.categoriesUpdatedSource.asObservable();
  
  private categoriesCacheSubject = new BehaviorSubject<Category[]>([]);
  categoriesCache$ = this.categoriesCacheSubject.asObservable();

  constructor() {
    console.log('✅ CategoryEventService initialized');
  }

  emitCategoriesUpdated(): void {
    console.log('📢 Événement: catégories mises à jour');
    this.categoriesUpdatedSource.next();
  }

  updateCategoriesCache(categories: Category[]): void {
    console.log(`📦 Cache mis à jour: ${categories.length} catégories`);
    this.categoriesCacheSubject.next(categories);
  }

  getCurrentCategories(): Category[] {
    return this.categoriesCacheSubject.getValue();
  }

  clearCache(): void {
    this.categoriesCacheSubject.next([]);
    console.log('🗑️ Cache vidé');
  }
}

@Injectable({
  providedIn: 'root'
})
export class CategoryService {

  private readonly EMPLOYEE_URL = `http://localhost:8888/api/categories/employee`;
  private readonly ADMIN_URL = `http://localhost:8888/api/categories/admin`;

  constructor(
    private http: HttpClient,
    private eventService: CategoryEventService
  ) {
    console.log('✅ CategoryService initialized');
    this.loadAllCategories().subscribe();
  }

  // ==================== MÉTHODES DE CHARGEMENT ====================

  loadAllCategories(): Observable<Category[]> {
    console.log('📥 Chargement de toutes les catégories...');
    const token = localStorage.getItem('kc_token');
    
    return this.http.get<Category[]>(this.ADMIN_URL, {
      headers: { Authorization: `Bearer ${token || ''}` }
    }).pipe(
      tap(categories => {
        console.log(`✅ ${categories.length} catégories chargées`);
        this.eventService.updateCategoriesCache(categories);
      })
    );
  }

  loadActiveCategories(): Observable<Category[]> {
    console.log('📥 Chargement des catégories actives...');
    const token = localStorage.getItem('kc_token');
    
    return this.http.get<Category[]>(`${this.EMPLOYEE_URL}/active`, {
      headers: { Authorization: `Bearer ${token || ''}` }
    }).pipe(
      tap(categories => {
        console.log(`✅ ${categories.length} catégories actives chargées`);
        this.eventService.updateCategoriesCache(categories);
      })
    );
  }

  // ==================== EMPLOYÉS ====================
  
  getActiveCategoriesForEmployees(): Observable<Category[]> {
    return this.loadActiveCategories();
  }

  // ==================== ADMIN - CRUD COMPLET ====================

  getAllCategories(): Observable<Category[]> {
    return this.loadAllCategories();
  }

  getCategoryById(id: number): Observable<Category> {
    console.log(`📥 Fetching category by ID: ${id}`);
    const token = localStorage.getItem('kc_token');
    
    return this.http.get<Category>(`${this.ADMIN_URL}/${id}`, {
      headers: { Authorization: `Bearer ${token || ''}` }
    });
  }

  createCategory(request: CategoryRequest): Observable<CategoryResponse> {
    console.log('📤 Création de catégorie:', request);
    const token = localStorage.getItem('kc_token');
    
    return this.http.post<CategoryResponse>(this.ADMIN_URL, request, {
      headers: { Authorization: `Bearer ${token || ''}` }
    }).pipe(
      tap(response => {
        console.log('✅ Catégorie créée avec succès:', response);
        this.loadAllCategories().subscribe();
        setTimeout(() => this.eventService.emitCategoriesUpdated(), 300);
      })
    );
  }

  updateCategory(id: number, request: CategoryRequest): Observable<CategoryResponse> {
    console.log(`📤 Mise à jour catégorie ${id}:`, request);
    const token = localStorage.getItem('kc_token');
    
    return this.http.put<CategoryResponse>(`${this.ADMIN_URL}/${id}`, request, {
      headers: { Authorization: `Bearer ${token || ''}` }
    }).pipe(
      tap(response => {
        console.log(`✅ Catégorie ${id} mise à jour:`, response);
        this.loadAllCategories().subscribe();
        setTimeout(() => this.eventService.emitCategoriesUpdated(), 300);
      })
    );
  }

  deleteCategory(id: number): Observable<void> {
    console.log(`🗑️ Suppression catégorie ${id}`);
    const token = localStorage.getItem('kc_token');
    
    return this.http.delete<void>(`${this.ADMIN_URL}/${id}`, {
      headers: { Authorization: `Bearer ${token || ''}` }
    }).pipe(
      tap(() => {
        console.log(`✅ Catégorie ${id} supprimée`);
        this.loadAllCategories().subscribe();
        setTimeout(() => this.eventService.emitCategoriesUpdated(), 300);
      })
    );
  }

  // ==================== MÉTHODES POUR LA BIBLIOTHÈQUE DE CHAMPS ====================

  /**
   * ✅ Récupère toutes les colonnes dynamiques existantes dans expense_lines
   */
  getAvailableColumns(): Observable<string[]> {
    const token = localStorage.getItem('kc_token');
    return this.http.get<string[]>(`${this.ADMIN_URL}/available-columns`, {
      headers: { Authorization: `Bearer ${token || ''}` }
    });
  }

  /**
   * ✅ Convertir en snake_case pour les noms de colonnes
   */
  toSnakeCase(str: string): string {
    if (!str) return '';
    return str
      .trim()
      .toLowerCase()
      .replace(/[^a-zA-Z0-9]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');
  }

  // ==================== MÉTHODES DE CACHE ====================

  getCachedCategories(): Category[] {
    return this.eventService.getCurrentCategories();
  }

  onCategoriesChanged(): Observable<Category[]> {
    return this.eventService.categoriesCache$;
  }

  onCategoriesUpdated(): Observable<void> {
    return this.eventService.categoriesUpdated$;
  }

  refreshCategories(): Observable<Category[]> {
    console.log('🔄 Rechargement forcé des catégories');
    return this.loadAllCategories();
  }

  // ==================== MÉTHODES UTILITAIRES ====================

  parseFieldOptions(options?: string): string[] {
    if (!options) return [];
    try {
      return JSON.parse(options);
    } catch (e) {
      console.error('❌ Error parsing fieldOptions:', e);
      return [];
    }
  }

  formatFieldOptions(options: string[]): string {
    return JSON.stringify(options);
  }

  getDefaultOptionsForFieldType(fieldName: string): string[] {
    const name = fieldName.toLowerCase();
    if (name.includes('transport') || name.includes('type_transport')) {
      return ['Train', 'Avion', 'Taxi', 'Voiture', 'Bus', 'Métro'];
    }
    if (name.includes('repas') || name.includes('type_repas')) {
      return ['Petit déjeuner', 'Déjeuner', 'Dîner', 'Collation'];
    }
    if (name.includes('etat') || name.includes('statut')) {
      return ['En attente', 'Validé', 'Refusé'];
    }
    return ['Option 1', 'Option 2', 'Option 3'];
  }

  isSelectField(fieldType: string): boolean {
    return fieldType === 'SELECT';
  }

  getAvailableFieldTypes(): { value: string; label: string }[] {
    return [
      { value: 'TEXT', label: 'Texte court' },
      { value: 'TEXTAREA', label: 'Zone de texte' },
      { value: 'NUMBER', label: 'Nombre' },
      { value: 'DATE', label: 'Date' },
      { value: 'SELECT', label: 'Liste déroulante' }
    ];
  }

  createEmptyCategory(): CategoryRequest {
    return {
      name: '',
      plafond: undefined,
      description: '',
      active: true,
      fields: []
    };
  }

  createEmptyField(displayOrder: number = 1): CategoryField {
    return {
      fieldName: '',
      fieldType: 'TEXT',
      fieldOptions: undefined,
      required: false,
      displayOrder: displayOrder
    };
  }

  validateField(field: CategoryField): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    
    if (!field.fieldName || field.fieldName.trim() === '') {
      errors.push('Le nom du champ est requis');
    } else if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(field.fieldName)) {
      errors.push('Le nom du champ doit commencer par une lettre et ne contenir que des lettres, chiffres et underscores');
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

  validateCategory(category: CategoryRequest): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    
    if (!category.name || category.name.trim() === '') {
      errors.push('Le nom de la catégorie est requis');
    }
    
    if (category.plafond && category.plafond < 0) {
      errors.push('Le plafond ne peut pas être négatif');
    }
    
    const fieldNames = category.fields.map(f => f.fieldName);
    const duplicates = fieldNames.filter((name, index) => 
      name && fieldNames.indexOf(name) !== index
    );
    
    if (duplicates.length > 0) {
      errors.push(`Noms de champs en double: ${duplicates.join(', ')}`);
    }
    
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

  toSnakeCase2(fieldName: string): string {
    return fieldName.replace(/([A-Z])/g, '_$1').toLowerCase();
  }

  toCamelCase(columnName: string): string {
    return columnName.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
  }

  cleanup(): void {
    this.eventService.clearCache();
    console.log('🧹 CategoryService nettoyé');
  }
  // AJOUTER cette méthode dans CategoryService
getAvailableColumnsWithType(): Observable<ColumnInfo[]> {
  const token = localStorage.getItem('kc_token');
  return this.http.get<ColumnInfo[]>(`${this.ADMIN_URL}/available-columns-with-type`, {
    headers: { Authorization: `Bearer ${token || ''}` }
  });
}

// MODIFIER la méthode guessFieldType pour qu'elle utilise le type réel si disponible
guessFieldType(columnName: string, existingType?: string): 'TEXT' | 'NUMBER' | 'DATE' | 'SELECT' | 'TEXTAREA' {
  // ✅ Si on a le type réel de la base de données, l'utiliser
  if (existingType) {
    if (existingType === 'NUMBER') return 'NUMBER';
    if (existingType === 'DATE') return 'DATE';
    if (existingType === 'SELECT') return 'SELECT';
    if (existingType === 'TEXTAREA') return 'TEXTAREA';
    if (existingType === 'TEXT') return 'TEXT';
  }
  
  // ✅ Sinon, deviner par le nom (fallback)
  const name = columnName.toLowerCase();
  if (name.includes('nuit') || name.includes('personne') || 
      name.includes('km') || name.includes('prix') || 
      name.includes('montant') || name.includes('cout') ||
      name.includes('plafond') || name.includes('nombre')) {
    return 'NUMBER';
  }
  if (name.includes('date')) {
    return 'DATE';
  }
  if (name.includes('type') || name.includes('categorie') || 
      name.includes('mode') || name.includes('option') ||
      name.includes('statut') || name.includes('etat')) {
    return 'SELECT';
  }
  if (name.includes('description') || name.includes('commentaire') || 
      name.includes('detail') || name.includes('remarque')) {
    return 'TEXTAREA';
  }
  return 'TEXT';
}

}