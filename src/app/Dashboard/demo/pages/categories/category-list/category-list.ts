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

@Component({
  selector: 'app-category-list',
  standalone: true,
  imports: [
    CommonModule, 
    RouterModule, 
    FormsModule,
    CategoryFormPopupComponent,
    NavBarComponent, NavigationComponent, BreadcrumbComponent, Footer
  ],
  templateUrl: './category-list.html',
  styleUrls: ['./category-list.scss']
})
export class CategoryListComponent implements OnInit {
  private layoutState = inject(LayoutStateService);
  categories: Category[] = [];
  filteredCategories: Category[] = [];
  loading = false;
  error = '';
  
  // Filtres
  searchTerm = '';
  showInactive = false;
  // public props
  navCollapsed!: boolean;
  navCollapsedMob: boolean;
  windowWidth: number;

  // Modal
  @ViewChild('deleteModal') deleteModal!: TemplateRef<any>;
  private modalRef: NgbModalRef | null = null;
  
  // Catégorie sélectionnée pour édition/suppression
  selectedCategory: Category | null = null;
  categoryToDelete: Category | null = null;
  
  // Popup form
  showFormPopup = false;
  editMode = false;
  
  constructor(
    private categoryService: CategoryService,
    private modalService: NgbModal
  ) {    this.windowWidth = window.innerWidth;
    this.navCollapsedMob = false;}

  ngOnInit(): void {
    this.loadCategories();
  }

  // ====================
  // CHARGEMENT DES DONNÉES
  // ====================
  loadCategories(): void {
    this.loading = true;
    this.error = '';
    
    this.categoryService.getAllCategories().subscribe({
      next: (data) => {
        this.categories = data;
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

  // ====================
  // FILTRES
  // ====================
  applyFilters(): void {
    let filtered = [...this.categories];
    
    // Filtre par recherche
    if (this.searchTerm) {
      const term = this.searchTerm.toLowerCase();
      filtered = filtered.filter(cat => 
        cat.name.toLowerCase().includes(term) ||
        cat.description?.toLowerCase().includes(term) ||
        cat.id?.toString().includes(term)
      );
    }
    
    // Filtre par statut (actif/inactif)
    if (!this.showInactive) {
      filtered = filtered.filter(cat => cat.active);
    }
    
    this.filteredCategories = filtered;
  }

  onFilterChange(): void {
    this.applyFilters();
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.showInactive = false;
    this.applyFilters();
  }

  // ====================
  // CRUD - OUVERTURE DES POPUPS
  // ====================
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

  // ====================
  // GESTION DU POPUP FORMULAIRE
  // ====================
  onFormPopupClose(): void {
    this.showFormPopup = false;
    this.selectedCategory = null;
    this.editMode = false;
  }

  onCategorySaved(category: Category): void {
    this.showFormPopup = false;
    this.loadCategories(); // Recharger la liste
    this.selectedCategory = null;
    this.editMode = false;
  }

  // ====================
  // SUPPRESSION
  // ====================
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
    
    this.categoryService.deleteCategory(this.categoryToDelete.id).subscribe({
      next: () => {
        this.modalRef?.close();
        this.categoryToDelete = null;
        this.loadCategories();
        this.showSuccess('Catégorie supprimée avec succès');
      },
      error: (err) => {
        console.error('❌ Erreur suppression:', err);
        this.showError('Erreur lors de la suppression');
        this.modalRef?.close();
      }
    });
  }

  cancelDelete(): void {
    this.modalRef?.close();
    this.categoryToDelete = null;
  }

  // ====================
  // CHANGEMENT DE STATUT (ACTIVER/DÉSACTIVER)
  // ====================
  toggleCategoryStatus(category: Category): void {
    if (!category.id) return;
    
    const request: CategoryRequest = {
      name: category.name,
      plafond: category.plafond,
      description: category.description,
      active: !category.active, // Inverser le statut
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

  // ====================
  // UTILITAIRES
  // ====================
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

  private showSuccess(message: string): void {
    // Vous pouvez utiliser votre propre système de notification
    alert(`✅ ${message}`);
  }

  private showError(message: string): void {
    alert(`❌ ${message}`);
  }
 @HostListener('window:resize', ['$event'])
  // eslint-disable-next-line
  onResize(event: any): void {
    this.windowWidth = event.target.innerWidth;
    if (this.windowWidth < 992) {
      document.querySelector('.pcoded-navbar')?.classList.add('menupos-static');
      if (document.querySelector('app-navigation.pcoded-navbar')?.classList.contains('navbar-collapsed')) {
        document.querySelector('app-navigation.pcoded-navbar')?.classList.remove('navbar-collapsed');
      }
    }
  }

  // public method
  navMobClick() {
    // if (this.windowWidth < 992) {
    //   if (this.navCollapsedMob && !document.querySelector('app-navigation.pcoded-navbar')?.classList.contains('mob-open')) {
    //     this.navCollapsedMob = !this.navCollapsedMob;
    //     setTimeout(() => {
    //       this.navCollapsedMob = !this.navCollapsedMob;
    //     }, 100);
    //   } else {
    //     this.navCollapsedMob = !this.navCollapsedMob;
    //   }
    // }
    this.layoutState.toggleNavCollapsedMob();
  }

  handleKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.closeMenu();
    }
  }

  closeMenu() {
    if (document.querySelector('app-navigation.pcoded-navbar')?.classList.contains('mob-open')) {
      document.querySelector('app-navigation.pcoded-navbar')?.classList.remove('mob-open');
    }
  }
}