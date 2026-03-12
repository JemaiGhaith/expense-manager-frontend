import { Component, OnInit, ViewChild, TemplateRef, HostListener, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CategoryService, Category, CategoryField, CategoryRequest } from '../../../../../../services/category.service';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { CategoryFormPopupComponent } from '../category-form-popup/category-form-popup';
import { Footer } from '../../../../theme/layout/admin/footer/footer';
import { NavBarComponent } from '../../../../theme/layout/admin/nav-bar/nav-bar.component';
import { NavigationComponent } from '../../../../theme/layout/admin/navigation/navigation.component';
import { BreadcrumbComponent } from '../../../ui-element/breadcrumb/breadcrumb.component';
import { LayoutStateService } from '../../../../theme/shared/service/layout-state.service';
import { Currency, CurrencyService } from '../../../../../../services/currency.service';

// ==================== INTERFACE DATE RANGE ====================
interface DateRange {
  start: string | null;
  end: string | null;
}

@Component({
  selector: 'app-category-list',
  standalone: true,
  imports: [
    CommonModule, 
    RouterModule, 
    FormsModule,
    CategoryFormPopupComponent,
    NavBarComponent, 
    NavigationComponent, 
    BreadcrumbComponent, 
    Footer
  ],
  templateUrl: './category-list.html',
  styleUrls: ['./category-list.scss']
})
export class CategoryListComponent implements OnInit {
  private layoutState = inject(LayoutStateService);
  
  // ==================== NAVBAR PROPS ====================
  navCollapsed!: boolean;
  navCollapsedMob: boolean;
  windowWidth: number;

  // ==================== DATA ====================
  categories: Category[] = [];
  filteredCategories: Category[] = [];
  paginatedCategories: Category[] = [];
  
  // ==================== STATISTIQUES ====================
  totalCategories: number = 0;
  activeCategories: number = 0;
  inactiveCategories: number = 0;
  
  // ==================== FILTERS ====================
  searchTerm: string = '';
  showActive: boolean = false;
  showInactive: boolean = false;
  plafondMin: number | null = null;
  plafondMax: number | null = null;
  
  dateRange: DateRange = {
    start: null,
    end: null
  };
  
  // ==================== PAGINATION ====================
  currentPage: number = 1;
  itemsPerPage: number = 6;
  totalPages: number = 0;
  pageSizeOptions: number[] = [6, 12, 18, 24];
  
  // ==================== UI STATES ====================
  loading: boolean = false;
  error: string = '';
  
  // ==================== MODAL ====================
  @ViewChild('deleteModal') deleteModal!: TemplateRef<any>;
  private modalRef: NgbModalRef | null = null;
  
  // Catégorie sélectionnée pour édition/suppression
  selectedCategory: Category | null = null;
  categoryToDelete: Category | null = null;
  
  // Popup form
  showFormPopup: boolean = false;
  editMode: boolean = false;
    currencies: Currency[] = [];
  currentCurrency: Currency | null = null;

  constructor(
    private categoryService: CategoryService,
    private modalService: NgbModal,
    private currencyService: CurrencyService // AJOUTER
  ) {
    this.windowWidth = window.innerWidth;
    this.navCollapsedMob = false;
  }

  ngOnInit(): void {
    this.initializeCurrency(); // AJOUTER
    this.loadCategories();
  }

  // ==================== NAVBAR METHODS ====================
  
  navMobClick(): void {
    this.layoutState.toggleNavCollapsedMob();
  }

  @HostListener('window:resize', ['$event'])
  onResize(event: any): void {
    this.windowWidth = event.target.innerWidth;
    if (this.windowWidth < 992) {
      document.querySelector('.pcoded-navbar')?.classList.add('menupos-static');
      if (document.querySelector('app-navigation.pcoded-navbar')?.classList.contains('navbar-collapsed')) {
        document.querySelector('app-navigation.pcoded-navbar')?.classList.remove('navbar-collapsed');
      }
    }
  }

  handleKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.closeMenu();
    }
  }

  closeMenu(): void {
    if (document.querySelector('app-navigation.pcoded-navbar')?.classList.contains('mob-open')) {
      document.querySelector('app-navigation.pcoded-navbar')?.classList.remove('mob-open');
    }
  }

  // ==================== LOAD DATA ====================
  
  loadCategories(): void {
    this.loading = true;
    this.error = '';
    
    this.categoryService.getAllCategories().subscribe({
      next: (data) => {
        this.categories = data;
        this.calculateStats();
        this.applyFilters();
        this.loading = false;
        console.log('✅ Catégories chargées:', this.categories.length);
      },
      error: (err) => {
        this.error = 'Erreur lors du chargement des catégories';
        console.error('❌ Erreur:', err);
        this.loading = false;
      }
    });
  }

  // ==================== STATISTIQUES ====================
  
  calculateStats(): void {
    this.totalCategories = this.categories.length;
    this.activeCategories = this.categories.filter(c => c.active === true).length;
    this.inactiveCategories = this.categories.filter(c => c.active === false).length;
  }

  // ==================== FILTERS ====================
  
  onFilterChange(): void {
    this.applyFilters();
  }
  
  applyFilters(): void {
    let filtered = [...this.categories];
    
    // 1️⃣ Filtre recherche
    if (this.searchTerm && this.searchTerm.trim() !== '') {
      const term = this.searchTerm.toLowerCase().trim();
      filtered = filtered.filter(cat => 
        cat.name.toLowerCase().includes(term) ||
        (cat.description && cat.description.toLowerCase().includes(term)) ||
        cat.id?.toString().includes(term)
      );
    }
    
    // 2️⃣ Filtre statut - Checkboxes Actifs/Inactifs
    const hasStatusFilter = this.showActive || this.showInactive;
    
    if (hasStatusFilter) {
      filtered = filtered.filter(cat => {
        const isActive = cat.active === true;
        const isInactive = cat.active === false;
        
        if (this.showActive && this.showInactive) {
          return isActive || isInactive;
        } else if (this.showActive) {
          return isActive;
        } else if (this.showInactive) {
          return isInactive;
        }
        return true;
      });
    }
    
    // 3️⃣ Filtre par plafond
    if (this.plafondMin !== null) {
      filtered = filtered.filter(cat => 
        cat.plafond !== null && cat.plafond !== undefined && cat.plafond >= this.plafondMin!
      );
    }
    
    if (this.plafondMax !== null) {
      filtered = filtered.filter(cat => 
        cat.plafond !== null && cat.plafond !== undefined && cat.plafond <= this.plafondMax!
      );
    }
    
    // 4️⃣ Trier du plus récent au plus ancien (par ID décroissant)
    filtered.sort((a, b) => {
      const idA = a.id || 0;
      const idB = b.id || 0;
      return idB - idA;
    });
    
    this.filteredCategories = filtered;
    this.totalPages = Math.ceil(this.filteredCategories.length / this.itemsPerPage);
    this.currentPage = 1;
    this.updatePaginatedCategories();
  }
  
  clearFilters(): void {
    this.searchTerm = '';
    this.showActive = false;
    this.showInactive = false;
    this.plafondMin = null;
    this.plafondMax = null;
    this.dateRange = {
      start: null,
      end: null
    };
    this.applyFilters();
  }

  getActiveFiltersCount(): number {
    let count = 0;
    if (this.searchTerm) count++;
    if (this.showActive) count++;
    if (this.showInactive) count++;
    if (this.plafondMin !== null) count++;
    if (this.plafondMax !== null) count++;
    if (this.dateRange.start) count++;
    if (this.dateRange.end) count++;
    return count;
  }

  // ==================== PAGINATION ====================
  
  updatePaginatedCategories(): void {
    const startIndex = (this.currentPage - 1) * this.itemsPerPage;
    const endIndex = startIndex + this.itemsPerPage;
    this.paginatedCategories = this.filteredCategories.slice(startIndex, endIndex);
  }

  onPageChange(page: number): void {
    this.currentPage = page;
    this.updatePaginatedCategories();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  onItemsPerPageChange(): void {
    this.currentPage = 1;
    this.totalPages = Math.ceil(this.filteredCategories.length / this.itemsPerPage);
    this.updatePaginatedCategories();
  }

  getStartIndex(): number {
    return (this.currentPage - 1) * this.itemsPerPage + 1;
  }

  getEndIndex(): number {
    const end = this.currentPage * this.itemsPerPage;
    return end > this.filteredCategories.length ? this.filteredCategories.length : end;
  }

  // ==================== CRUD - OUVERTURE DES POPUPS ====================
  
  openAddCategory(): void {
    this.editMode = false;
    this.selectedCategory = null;
    this.showFormPopup = true;
  }

  openEditCategory(category: Category): void {
    this.editMode = true;
    this.selectedCategory = category;
    this.showFormPopup = true;
  }

  // ==================== GESTION DU POPUP FORMULAIRE ====================
  
  onFormPopupClose(): void {
    this.showFormPopup = false;
    this.selectedCategory = null;
    this.editMode = false;
  }

  onCategorySaved(category: Category): void {
    this.showFormPopup = false;
    this.loadCategories();
    this.selectedCategory = null;
    this.editMode = false;
  }

  // ==================== SUPPRESSION ====================
  
  confirmDelete(category: Category): void {
    this.categoryToDelete = category;
    this.modalRef = this.modalService.open(this.deleteModal, {
      centered: true,
      backdrop: 'static',
      size: 'md'
    });
  }

deleteCategory(): void {
  if (!this.categoryToDelete?.id) return;
  
  console.log('🗑️ Suppression catégorie ID:', this.categoryToDelete.id);
  
  this.categoryService.deleteCategory(this.categoryToDelete.id).subscribe({
    next: () => {
      console.log('✅ Suppression réussie');
      this.modalRef?.close();
      this.categoryToDelete = null;
      this.loadCategories();
      this.showSuccess('Catégorie supprimée avec succès');
    },
    error: (err) => {
      console.error('❌ Erreur suppression:', err);
      this.showError(err.error?.message || 'Erreur lors de la suppression');
      this.modalRef?.close();
      this.categoryToDelete = null;
    }
  });
}

  cancelDelete(): void {
    this.modalRef?.close();
    this.categoryToDelete = null;
  }

  // ==================== CHANGEMENT DE STATUT ====================
  
  toggleCategoryStatus(category: Category): void {
    if (!category.id) return;
    
    const request: CategoryRequest = {
      name: category.name,
      plafond: category.plafond,
      description: category.description,
      active: !category.active,
      fields: category.fields || []
    };
    
    this.categoryService.updateCategory(category.id, request).subscribe({
      next: (updated) => {
        this.loadCategories();
        this.showSuccess(`Catégorie ${updated.active ? 'activée' : 'désactivée'}`);
      },
      error: (err) => {
        console.error('❌ Erreur changement statut:', err);
        this.showError('Erreur lors du changement de statut');
      }
    });
  }
// AJOUTER LES MÉTHODES DE DEVISE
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
  // ==================== UTILITAIRES ====================
  
  getTotalFieldsCount(category: Category): number {
    return category.fields?.length || 0;
  }

  getRequiredFieldsCount(category: Category): number {
    return category.fields?.filter(f => f.required).length || 0;
  }

  getCategoryColorClass(category: Category): string {
    const name = category.name.toLowerCase();
    if (name.includes('transport')) return 'bg-info';
    if (name.includes('hébergement') || name.includes('hebergement')) return 'bg-success';
    if (name.includes('restauration')) return 'bg-warning text-dark';
    if (name.includes('carburant')) return 'bg-secondary';
    if (name.includes('divers')) return 'bg-primary';
    return 'bg-secondary';
  }

  formatDate(date: string | null | undefined): string {
    if (!date) return '-';
    return new Date(date).toLocaleDateString('fr-TN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  private showSuccess(message: string): void {
    alert(`✅ ${message}`);
  }

  private showError(message: string): void {
    alert(`❌ ${message}`);
  }
}