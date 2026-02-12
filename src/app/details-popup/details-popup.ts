import { Component, Input, Output, EventEmitter, OnInit, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ExpenseNote, ExpenseStatus } from '../model/expense-note.model';
import { ExpenseLine, Project } from '../add-note/add-note';
import { ExpenseApiService } from '../../services/expense-api.service';
import { CategoryService, Category, CategoryField } from '../../services/category.service';

@Component({
  selector: 'app-details-popup',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './details-popup.html',
  styleUrls: ['./details-popup.scss']
})
export class DetailsPopup implements OnInit, OnChanges {
  @Input() note: ExpenseNote | null = null;
  @Input() show: boolean = false;
  @Input() projects: Project[] = [];
  @Input() users: Record<string, string> = {};
  @Input() expenseApi!: ExpenseApiService;
  @Input() isManager: boolean = false;

  // ✅ PLUS BESOIN DE @Input() categories - on les charge nous-mêmes !
  categories: Category[] = [];

  @Output() close = new EventEmitter<void>();
  @Output() validate = new EventEmitter<ExpenseNote>();
  @Output() reject = new EventEmitter<ExpenseNote>();
  @Output() previewFile = new EventEmitter<string>();

  allLines: ExpenseLine[] = [];
  filteredLines: ExpenseLine[] = [];
  loading: boolean = false;
  loadingCategories: boolean = false;
  downloadingFile: string | null = null;

  // Filtres
  categoryFilter: string = 'ALL';
  searchTerm: string = '';
  minAmount: number | null = null;
  maxAmount: number | null = null;
  hasJustificatif: string = 'ALL';

  // Map pour stocker les champs par catégorie (cache)
  private fieldsCache: Map<number, CategoryField[]> = new Map();

  constructor(
    public categoryService: CategoryService,
    private expenseApiService: ExpenseApiService // ✅ Renommé pour éviter conflit
  ) {}

  ngOnInit(): void {
    this.resetFilters();
    this.loadCategories(); // ✅ CRITIQUE - Charger les catégories !
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['show'] && this.show) {
      // ✅ Recharger les catégories à chaque ouverture
      this.loadCategories();
    }
    if (changes['note'] && this.note && this.show) {
      this.loadNoteDetails();
    }
  }

  // ====================
  // CHARGEMENT DES DONNÉES
  // ====================

  // ✅ NOUVEAU - Charger les catégories comme dans AddNote
  loadCategories(): void {
    if (this.loadingCategories) return;
    
    this.loadingCategories = true;
    console.log('📥 DetailsPopup - Chargement des catégories...');
    
    this.categoryService.getActiveCategoriesForEmployees().subscribe({
      next: (data) => {
        this.categories = data;
        this.loadingCategories = false;
        console.log('✅ DetailsPopup - Catégories chargées:', this.categories.length);
        this.buildFieldsCache(); // ✅ Reconstruire le cache
      },
      error: (err) => {
        this.loadingCategories = false;
        console.error('❌ DetailsPopup - Erreur chargement catégories:', err);
      }
    });
  }

  loadNoteDetails(): void {
    if (!this.note?.id) return;
    
    this.loading = true;
    this.resetFilters();
    
    this.expenseApiService.getExpenseNoteLines(this.note.id).subscribe({
      next: (lines) => {
        this.allLines = lines;
        this.applyFilters();
        this.loading = false;
        console.log('✅ DetailsPopup - Lignes chargées:', lines.length);
      },
      error: (err) => {
        console.error('❌ Erreur chargement lignes:', err);
        this.loading = false;
      }
    });
  }

  onClose(): void {
    this.close.emit();
    this.resetFilters();
    this.allLines = [];
    this.filteredLines = [];
  }

  // ====================
  // GESTION DES CATÉGORIES ET CHAMPS
  // ====================

  private buildFieldsCache(): void {
    this.fieldsCache.clear();
    this.categories.forEach(category => {
      if (category.id && category.fields) {
        this.fieldsCache.set(category.id, [...category.fields].sort((a, b) => a.displayOrder - b.displayOrder));
      }
    });
    console.log('📦 DetailsPopup - Cache reconstruit:', this.fieldsCache.size, 'catégories');
  }

  getCategoryFields(categoryId: number): CategoryField[] {
    if (!categoryId) return [];
    const fields = this.fieldsCache.get(categoryId);
    if (!fields) {
      console.warn(`⚠️ Aucun champ trouvé pour la catégorie ${categoryId}`);
      return [];
    }
    return fields;
  }

  getCategoryName(categoryId: number): string {
    const category = this.categories.find(c => c.id === categoryId);
    return category?.name || `Catégorie #${categoryId}`;
  }

  getCategoryPlafond(categoryId: number): number {
    const category = this.categories.find(c => c.id === categoryId);
    return category?.plafond || 0;
  }

  isCategory(line: ExpenseLine, categoryName: string): boolean {
    const category = this.categories.find(c => c.id === line.categoryId);
    return category ? category.name.toLowerCase() === categoryName.toLowerCase() : false;
  }

  getFieldValue(line: ExpenseLine, fieldName: string): any {
    return (line as any)[fieldName];
  }

  showCategoryDetails(line: ExpenseLine): boolean {
    if (!line.categoryId) return false;
    
    const fields = this.getCategoryFields(line.categoryId);
    if (fields.length === 0) return false;
    
    return fields.some(field => {
      const value = this.getFieldValue(line, field.fieldName);
      return value !== null && value !== undefined && value !== '';
    });
  }

  formatFieldValue(field: CategoryField, line: ExpenseLine): string {
    const value = this.getFieldValue(line, field.fieldName);
    
    if (value === null || value === undefined || value === '') {
      return 'Non spécifié';
    }
    
    switch (field.fieldType) {
      case 'NUMBER':
        return typeof value === 'number' ? value.toFixed(2) : value.toString();
      case 'DATE':
        return new Date(value).toLocaleDateString('fr-TN');
      default:
        return value.toString();
    }
  }

  getPricePerNight(amount: number, nombreNuits: number | null | undefined): number {
    if (!nombreNuits || nombreNuits === 0) return amount;
    return amount / nombreNuits;
  }

  getPricePerPerson(amount: number, nombrePersonnes: number | null | undefined): number {
    if (!nombrePersonnes || nombrePersonnes === 0) return amount;
    return amount / nombrePersonnes;
  }

  getCostPerKm(amount: number, kilometrage: number | null | undefined): number {
    if (!kilometrage || kilometrage === 0) return amount;
    return amount / kilometrage;
  }

  // ====================
  // FILTRES
  // ====================
  resetFilters(): void {
    this.categoryFilter = 'ALL';
    this.searchTerm = '';
    this.minAmount = null;
    this.maxAmount = null;
    this.hasJustificatif = 'ALL';
  }

  applyFilters(): void {
    let filtered = [...this.allLines];
    
    if (this.categoryFilter !== 'ALL') {
      const categoryId = parseInt(this.categoryFilter, 10);
      filtered = filtered.filter(line => line.categoryId === categoryId);
    }
    
    if (this.searchTerm) {
      const term = this.searchTerm.toLowerCase();
      filtered = filtered.filter(line => 
        line.description?.toLowerCase().includes(term) ||
        this.getCategoryName(line.categoryId)?.toLowerCase().includes(term)
      );
    }
    
    if (this.minAmount !== null && this.minAmount !== undefined) {
      filtered = filtered.filter(line => line.amount >= this.minAmount!);
    }
    
    if (this.maxAmount !== null && this.maxAmount !== undefined) {
      filtered = filtered.filter(line => line.amount <= this.maxAmount!);
    }
    
    if (this.hasJustificatif !== 'ALL') {
      if (this.hasJustificatif === 'YES') {
        filtered = filtered.filter(line => line.justificatifPath && line.justificatifPath.trim() !== '');
      } else if (this.hasJustificatif === 'NO') {
        filtered = filtered.filter(line => !line.justificatifPath || line.justificatifPath.trim() === '');
      }
    }
    
    this.filteredLines = filtered;
  }

  onFilterChange(): void {
    this.applyFilters();
  }

  clearFilters(): void {
    this.resetFilters();
    this.applyFilters();
  }

  getUniqueCategories(): Category[] {
    if (!this.categories || !this.allLines) return [];
    
    const categoryIds = new Set(this.allLines.map(line => line.categoryId));
    return this.categories
      .filter(cat => cat.id && categoryIds.has(cat.id))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  getStats(): any {
    const total = this.filteredLines.length;
    const totalAmount = this.filteredLines.reduce((sum, line) => sum + (line.amount || 0), 0);
    const withJustificatif = this.filteredLines.filter(line => 
      line.justificatifPath && line.justificatifPath.trim() !== ''
    ).length;
    
    return { total, totalAmount, withJustificatif };
  }

  // ====================
  // UTILITAIRES
  // ====================
  getProjectName(projectId: number): string {
    const project = this.projects.find(p => p.id === projectId);
    return project?.name || `Projet #${projectId}`;
  }

  onPreviewFile(filename: string): void {
    this.previewFile.emit(filename);
  }

  onDownloadFile(filename: string): void {
    if (!filename || !this.note) {
      alert('❌ Aucun fichier disponible');
      return;
    }

    const employeeId = this.note.employeeId;
    this.downloadingFile = filename;

    this.expenseApiService.downloadFile(employeeId, filename).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = this.getFileName(filename);
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        this.downloadingFile = null;
      },
      error: () => {
        this.downloadingFile = null;
        alert('❌ Erreur lors du téléchargement');
      }
    });
  }

  getFileName(filePath: string): string {
    if (!filePath) return '';
    const parts = filePath.split(/[\/\\]/);
    return parts[parts.length - 1];
  }

  getFileIcon(filename: string): string {
    if (!filename) return 'bi bi-file-earmark';
    const ext = filename.toLowerCase().split('.').pop();
    switch (ext) {
      case 'pdf': return 'bi bi-file-earmark-pdf text-danger';
      case 'jpg': case 'jpeg': return 'bi bi-file-earmark-image text-primary';
      case 'png': return 'bi bi-file-earmark-image text-success';
      case 'doc': case 'docx': return 'bi bi-file-earmark-word text-info';
      default: return 'bi bi-file-earmark';
    }
  }
  
  getFileType(filename: string): string {
    if (!filename) return 'Fichier';
    const ext = filename.toLowerCase().split('.').pop();
    switch (ext) {
      case 'pdf': return 'PDF';
      case 'jpg': case 'jpeg': return 'JPEG';
      case 'png': return 'PNG';
      case 'doc': case 'docx': return 'Word';
      default: return 'Fichier';
    }
  }

  getStatusClass(status?: ExpenseStatus): string {
    switch (status) {
      case ExpenseStatus.VALIDEE: return 'bg-success';
      case ExpenseStatus.REFUSEE: return 'bg-danger';
      case ExpenseStatus.EN_ATTENTE: return 'bg-warning text-dark';
      case ExpenseStatus.REMBOURSEE: return 'bg-info';
      default: return 'bg-secondary';
    }
  }
  
  getStatusText(status?: ExpenseStatus): string {
    switch (status) {
      case ExpenseStatus.VALIDEE: return 'Validée';
      case ExpenseStatus.REFUSEE: return 'Refusée';
      case ExpenseStatus.EN_ATTENTE: return 'En attente';
      case ExpenseStatus.REMBOURSEE: return 'Remboursée';
      default: return 'Inconnu';
    }
  }

  getEmployeeName(): string {
    if (!this.note?.employeeId) return '';
    return this.users[this.note.employeeId] || `Employé ${this.note.employeeId}`;
  }
  // ====================
// COULEURS DYNAMIQUES POUR LES CATÉGORIES
// ====================
getCategoryColorClass(categoryId: number): string {
  const category = this.categories.find(c => c.id === categoryId);
  if (!category) return 'bg-secondary';
  
  const name = category.name.toLowerCase();
  
  if (name.includes('transport')) return 'bg-info';
  if (name.includes('hébergement') || name.includes('hebergement')) return 'bg-success';
  if (name.includes('restauration')) return 'bg-warning text-dark';
  if (name.includes('carburant')) return 'bg-secondary';
  if (name.includes('divers')) return 'bg-primary';
  
  return 'bg-secondary';
}

// ====================
// VÉRIFIER SI UN CHAMP EXISTE DANS LA CATÉGORIE
// ====================
hasField(categoryId: number, fieldName: string): boolean {
  const fields = this.getCategoryFields(categoryId);
  return fields.some(field => field.fieldName === fieldName);
}
}