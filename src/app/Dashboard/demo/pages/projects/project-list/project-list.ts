import { Component, OnInit, ViewChild, HostListener, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';

import { NavBarComponent } from '../../../../theme/layout/admin/nav-bar/nav-bar.component';
import { NavigationComponent } from '../../../../theme/layout/admin/navigation/navigation.component';
import { BreadcrumbComponent } from '../../../ui-element/breadcrumb/breadcrumb.component';
import { Footer } from '../../../../theme/layout/admin/footer/footer';
import { LayoutStateService } from '../../../../theme/shared/service/layout-state.service';
import { DepartmentAdminService } from '../../../../../../services/department-admin.service';
import { ProjectAdminService } from '../../../../../../services/project-admin.service';
import { DepartmentResponse } from '../../../../../model/department.model';
import { ProjectResponse, ProjectStatusLabels, ProjectStatus } from '../../../../../model/project.model';
import { ProjectFormModalComponent } from '../project-form-modal/project-form-modal';
import { Currency, CurrencyService } from '../../../../../../services/currency.service';

// ==================== INTERFACE DATE RANGE ====================
interface DateRange {
  start: string | null;
  end: string | null;
}

@Component({
  selector: 'app-project-list',
  templateUrl: './project-list.html',
  styleUrls: ['./project-list.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    ProjectFormModalComponent,
    NavBarComponent,
    NavigationComponent,
    BreadcrumbComponent,
    Footer
  ]
})
export class ProjectListComponent implements OnInit {
  
  private layoutState = inject(LayoutStateService);
  
  // ==================== FILTRES ====================
  dateRange: DateRange = {
    start: null,
    end: null
  };

  // ==================== NAVBAR PROPS ====================
  navCollapsed!: boolean;
  navCollapsedMob!: boolean;
  windowWidth: number;

  // ==================== DATA ====================
  projects: ProjectResponse[] = [];
  filteredProjects: ProjectResponse[] = [];
  paginatedProjects: ProjectResponse[] = [];
  departments: DepartmentResponse[] = [];
  departmentMap: Map<number, string> = new Map();
  
  // ==================== STATISTIQUES ====================
  totalProjects: number = 0;
  activeProjects: number = 0;
  inactiveProjects: number = 0;
  closedProjects: number = 0;
  totalBudget: number = 0;
  
  // ==================== FILTERS ====================
  searchTerm: string = '';
  showActive: boolean = false;
  showInactive: boolean = false;
  showClosed: boolean = false; // ✅ AJOUTÉ
  
  // ==================== PAGINATION ====================
  currentPage: number = 1;
  itemsPerPage: number = 6;
  totalPages: number = 0;
  pageSizeOptions: number[] = [6, 12, 18, 24];
  
  // ==================== UI STATES ====================
  loading: boolean = false;
  error: string | null = null;
  
  // ==================== MODAL ====================
  @ViewChild('projectFormModal') projectFormModal: any;
  selectedProject: ProjectResponse | null = null;
  editMode: boolean = false;
  showFormPopup: boolean = false;
  
  // ==================== CONSTANTS ====================
  projectStatusLabels = ProjectStatusLabels;
  currencies: Currency[] = [];
  currentCurrency: Currency | null = null;
  constructor(
    private projectAdminService: ProjectAdminService,
    private departmentAdminService: DepartmentAdminService,
    private modalService: NgbModal,
    private router: Router,
    private currencyService: CurrencyService // AJOUTER

  ) {
    this.windowWidth = window.innerWidth;
    this.navCollapsedMob = false;
  }

  ngOnInit(): void {
    this.initializeCurrency(); // AJOUTER
    this.loadDepartments();
    this.loadProjects();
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

// ✅ MODIFIER formatCurrency pour utiliser la devise courante
formatCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return '-';
  
  const converted = this.getConvertedAmount(amount);
  
  if (this.currentCurrency) {
    return new Intl.NumberFormat(this.currentCurrency.locale, {
      style: 'currency',
      currency: this.currentCurrency.code,
      minimumFractionDigits: this.currentCurrency.decimalPlaces,
      maximumFractionDigits: this.currentCurrency.decimalPlaces
    }).format(converted);
  }
  
  // Fallback
  return new Intl.NumberFormat('fr-TN', { 
    style: 'currency', 
    currency: 'TND',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(amount);
}
  // ==================== LOAD DATA ====================
  
  loadDepartments(): void {
    this.departmentAdminService.getAllDepartments().subscribe({
      next: (data) => {
        this.departments = data;
        this.departmentMap.clear();
        data.forEach(dept => {
          this.departmentMap.set(dept.id, `${dept.code} - ${dept.name}`);
        });
      },
      error: (err) => {
        console.error('❌ Erreur chargement départements:', err);
      }
    });
  }
  
  loadProjects(): void {
    this.loading = true;
    this.error = null;
    
    this.projectAdminService.getAllProjects().subscribe({
      next: (data) => {
        this.projects = data;
        this.calculateStats();
        this.applyFilters();
        this.loading = false;
      },
      error: (err) => {
        console.error('❌ Erreur chargement projets:', err);
        this.error = 'Impossible de charger les projets. Veuillez réessayer.';
        this.loading = false;
      }
    });
  }

  // ==================== STATISTIQUES ====================
  
  calculateStats(): void {
    this.totalProjects = this.projects.length;
    this.activeProjects = this.projects.filter(p => p.status === ProjectStatus.ACTIF).length;
    this.inactiveProjects = this.projects.filter(p => p.status === ProjectStatus.INACTIF).length;
    this.closedProjects = this.projects.filter(p => p.status === ProjectStatus.CLOTURE).length;
    this.totalBudget = this.projects.reduce((sum, p) => sum + (p.budget || 0), 0);
  }

  // ==================== FILTERS ====================
  
  onFilterChange(): void {
    this.applyFilters();
  }
  
  applyFilters(): void {
    let filtered = [...this.projects];
    
    // 1️⃣ Filtre recherche
    if (this.searchTerm && this.searchTerm.trim() !== '') {
      const term = this.searchTerm.toLowerCase().trim();
      filtered = filtered.filter(p => 
        p.name.toLowerCase().includes(term) ||
        p.code.toLowerCase().includes(term) ||
        (p.description && p.description.toLowerCase().includes(term)) ||
        this.getDepartmentName(p.departmentId).toLowerCase().includes(term)
      );
    }
    
    // 2️⃣ ✅ FILTRE STATUT - TROIS ÉTATS DISTINCTS
    const hasStatusFilter = this.showActive || this.showInactive || this.showClosed;
    
    if (hasStatusFilter) {
      filtered = filtered.filter(p => {
        const isActive = p.status === ProjectStatus.ACTIF;
        const isInactive = p.status === ProjectStatus.INACTIF;
        const isClosed = p.status === ProjectStatus.CLOTURE;
        
        // Si plusieurs cochés, on garde tous ceux qui correspondent
        let keep = false;
        if (this.showActive && isActive) keep = true;
        if (this.showInactive && isInactive) keep = true;
        if (this.showClosed && isClosed) keep = true;
        
        return keep;
      });
    }
    
    // 3️⃣ Filtre par intervalle de dates
    if (this.dateRange.start || this.dateRange.end) {
      filtered = filtered.filter(p => {
        if (!p.startDate) {
          return !this.dateRange.start && !this.dateRange.end;
        }
        
        const projectDate = new Date(p.startDate);
        projectDate.setHours(0, 0, 0, 0);
        const projectTime = projectDate.getTime();
        
        if (this.dateRange.start) {
          const startDate = new Date(this.dateRange.start);
          startDate.setHours(0, 0, 0, 0);
          if (projectTime < startDate.getTime()) return false;
        }
        
        if (this.dateRange.end) {
          const endDate = new Date(this.dateRange.end);
          endDate.setHours(23, 59, 59, 999);
          if (projectTime > endDate.getTime()) return false;
        }
        
        return true;
      });
    }
    
    // 4️⃣ Trier du plus récent au plus ancien
    filtered.sort((a, b) => {
      const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return dateB - dateA;
    });
    
    this.filteredProjects = filtered;
    this.totalPages = Math.ceil(this.filteredProjects.length / this.itemsPerPage);
    this.currentPage = 1;
    this.updatePaginatedProjects();
  }
  
  clearFilters(): void {
    this.searchTerm = '';
    this.showActive = false;
    this.showInactive = false;
    this.showClosed = false; // ✅ AJOUTÉ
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
    if (this.showClosed) count++; // ✅ AJOUTÉ
    if (this.dateRange.start) count++;
    if (this.dateRange.end) count++;
    return count;
  }

  // ==================== PAGINATION ====================
  
  updatePaginatedProjects(): void {
    const startIndex = (this.currentPage - 1) * this.itemsPerPage;
    const endIndex = startIndex + this.itemsPerPage;
    this.paginatedProjects = this.filteredProjects.slice(startIndex, endIndex);
  }

  onPageChange(page: number): void {
    this.currentPage = page;
    this.updatePaginatedProjects();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  onItemsPerPageChange(): void {
    this.currentPage = 1;
    this.totalPages = Math.ceil(this.filteredProjects.length / this.itemsPerPage);
    this.updatePaginatedProjects();
  }

  getStartIndex(): number {
    return (this.currentPage - 1) * this.itemsPerPage + 1;
  }

  getEndIndex(): number {
    const end = this.currentPage * this.itemsPerPage;
    return end > this.filteredProjects.length ? this.filteredProjects.length : end;
  }

  // ==================== UTILS ====================
  
  getDepartmentName(departmentId: number): string {
    return this.departmentMap.get(departmentId) || `Département #${departmentId}`;
  }

  // ==================== MODAL OPERATIONS ====================
  
  openAddProject(): void {
    this.selectedProject = null;
    this.editMode = false;
    this.showFormPopup = true;
  }
  
  openEditProject(project: ProjectResponse): void {
    this.selectedProject = { ...project };
    this.editMode = true;
    this.showFormPopup = true;
  }
  
  onFormPopupClose(): void {
    this.showFormPopup = false;
    this.selectedProject = null;
    this.editMode = false;
  }
  
  onProjectSaved(project: ProjectResponse): void {
    this.showFormPopup = false;
    this.selectedProject = null;
    this.editMode = false;
    this.loadProjects();
  }

  // ==================== STATUS MANAGEMENT ====================
  
  // ✅ CYCLE COMPLET : ACTIF → INACTIF → CLOTURE → ACTIF
  toggleProjectStatus(project: ProjectResponse): void {
    let newStatus: ProjectStatus;
    
    switch (project.status) {
      case ProjectStatus.ACTIF:
        newStatus = ProjectStatus.INACTIF;
        break;
      case ProjectStatus.INACTIF:
        newStatus = ProjectStatus.CLOTURE;
        break;
      case ProjectStatus.CLOTURE:
        newStatus = ProjectStatus.ACTIF;
        break;
      default:
        newStatus = ProjectStatus.ACTIF;
    }
    
    this.projectAdminService.updateProjectStatus(project.id!, newStatus).subscribe({
      next: () => {
        this.loadProjects();
        this.showSuccess(`Projet ${project.name} marqué comme ${this.getStatusText(newStatus)}`);
      },
      error: (err) => {
        console.error('❌ Erreur changement statut:', err);
        this.error = 'Impossible de modifier le statut du projet.';
      }
    });
  }

  // ==================== DELETE ====================
  
  confirmDelete(project: ProjectResponse): void {
    if (confirm(`Êtes-vous sûr de vouloir supprimer le projet "${project.name}" ?`)) {
      this.deleteProject(project);
    }
  }
  
  private deleteProject(project: ProjectResponse): void {
    this.projectAdminService.deleteProject(project.id!).subscribe({
      next: () => {
        this.loadProjects();
      },
      error: (err) => {
        console.error('❌ Erreur suppression:', err);
        this.error = 'Impossible de supprimer le projet.';
      }
    });
  }

  // ==================== UTILS ====================
  
  getStatusBadgeClass(status: ProjectStatus): string {
    switch (status) {
      case ProjectStatus.ACTIF:
        return 'badge-active';
      case ProjectStatus.INACTIF:
        return 'badge-inactive';
      case ProjectStatus.CLOTURE:
        return 'badge-closed';
      default:
        return 'badge-default';
    }
  }
  
  getStatusText(status: ProjectStatus): string {
    switch (status) {
      case ProjectStatus.ACTIF:
        return 'En cours';
      case ProjectStatus.INACTIF:
        return 'Inactif';
      case ProjectStatus.CLOTURE:
        return 'Clôturé';
      default:
        return status;
    }
  }
  
  
  formatDate(date: string | null | undefined): string {
    if (!date) return '-';
    return new Date(date).toLocaleDateString('fr-TN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  // ✅ AJOUTÉ - Notification de succès
  private showSuccess(message: string): void {
    // Vous pouvez remplacer par votre système de notification
    console.log('✅', message);
    // alert(`✅ ${message}`);
  }
}