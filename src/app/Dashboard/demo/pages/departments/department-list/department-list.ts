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
import { DepartmentResponse, DepartmentStatusLabels, DepartmentStatus } from '../../../../../model/department.model';
import { DepartmentFormModalComponent } from '../department-form-modal/department-form-modal';

// ==================== INTERFACE DATE RANGE ====================
interface DateRange {
  start: string | null;
  end: string | null;
}

@Component({
  selector: 'app-department-list',
  templateUrl: './department-list.html',
  styleUrls: ['./department-list.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    DepartmentFormModalComponent,
    NavBarComponent,
    NavigationComponent,
    BreadcrumbComponent,
    Footer
  ]
})
export class DepartmentListComponent implements OnInit {
  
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
  departments: DepartmentResponse[] = [];
  filteredDepartments: DepartmentResponse[] = [];
  paginatedDepartments: DepartmentResponse[] = [];
  
  // ==================== STATISTIQUES ====================
  totalDepartments: number = 0;
  activeDepartments: number = 0;
  inactiveDepartments: number = 0;
  
  // ==================== FILTERS ====================
  searchTerm: string = '';
  showActive: boolean = false;
  showInactive: boolean = false;
  
  // ==================== PAGINATION ====================
  currentPage: number = 1;
  itemsPerPage: number = 6;
  totalPages: number = 0;
  pageSizeOptions: number[] = [6, 12, 18, 24];
  
  // ==================== UI STATES ====================
  loading: boolean = false;
  error: string | null = null;
  
  // ==================== MODAL ====================
  @ViewChild('departmentFormModal') departmentFormModal: any;
  selectedDepartment: DepartmentResponse | null = null;
  editMode: boolean = false;
  showFormPopup: boolean = false;
  
  // ==================== CONSTANTS ====================
  departmentStatusLabels = DepartmentStatusLabels;
  
  constructor(
    private departmentAdminService: DepartmentAdminService,
    private modalService: NgbModal,
    private router: Router
  ) {
    this.windowWidth = window.innerWidth;
    this.navCollapsedMob = false;
  }

  ngOnInit(): void {
    this.loadDepartments();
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
  
  loadDepartments(): void {
    this.loading = true;
    this.error = null;
    
    this.departmentAdminService.getAllDepartments().subscribe({
      next: (data) => {
        this.departments = data;
        this.calculateStats();
        this.applyFilters();
        this.loading = false;
        console.log('✅ Départements chargés:', this.departments.length);
      },
      error: (err) => {
        console.error('❌ Erreur chargement départements:', err);
        this.error = 'Impossible de charger les départements. Veuillez réessayer.';
        this.loading = false;
      }
    });
  }

  // ==================== STATISTIQUES ====================
  
  calculateStats(): void {
    this.totalDepartments = this.departments.length;
    this.activeDepartments = this.departments.filter(d => d.status === DepartmentStatus.ACTIF).length;
    this.inactiveDepartments = this.departments.filter(d => d.status === DepartmentStatus.INACTIF).length;
  }

  // ==================== FILTERS ====================
  
  onFilterChange(): void {
    this.applyFilters();
  }
  
  applyFilters(): void {
    let filtered = [...this.departments];
    
    //1️⃣ Filtre recherche
    if (this.searchTerm && this.searchTerm.trim() !== '') {
      const term = this.searchTerm.toLowerCase().trim();
      filtered = filtered.filter(d => 
        d.name.toLowerCase().includes(term) ||
        d.code.toLowerCase().includes(term) ||
        (d.description && d.description.toLowerCase().includes(term)) ||
        (d.email && d.email.toLowerCase().includes(term)) ||
        (d.location && d.location.toLowerCase().includes(term))
      );
    }
    
    // 2️⃣ Filtre statut - Checkboxes Actifs/Inactifs
    const hasStatusFilter = this.showActive || this.showInactive;
    
    if (hasStatusFilter) {
      filtered = filtered.filter(d => {
        const isActive = d.status === DepartmentStatus.ACTIF;
        const isInactive = d.status === DepartmentStatus.INACTIF;
        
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
    
    // 3️⃣ Filtre par date de création
    if (this.dateRange.start || this.dateRange.end) {
      filtered = filtered.filter(d => {
        if (!d.createdAt) {
          return !this.dateRange.start && !this.dateRange.end;
        }
        
        const deptDate = new Date(d.createdAt);
        deptDate.setHours(0, 0, 0, 0);
        const deptTime = deptDate.getTime();
        
        if (this.dateRange.start) {
          const startDate = new Date(this.dateRange.start);
          startDate.setHours(0, 0, 0, 0);
          if (deptTime < startDate.getTime()) return false;
        }
        
        if (this.dateRange.end) {
          const endDate = new Date(this.dateRange.end);
          endDate.setHours(23, 59, 59, 999);
          if (deptTime > endDate.getTime()) return false;
        }
        
        return true;
      });
    }
    
     // ✅ 4️⃣ TRI DU PLUS RÉCENT AU PLUS ANCIEN (avec gestion format français)
  filtered.sort((a, b) => {
    const timestampA = this.parseFrenchDate(a.createdAt);
    const timestampB = this.parseFrenchDate(b.createdAt);
    return timestampB - timestampA; // Décroissant : récent → ancien
  });
  
  this.filteredDepartments = filtered;
  this.totalPages = Math.ceil(this.filteredDepartments.length / this.itemsPerPage);
  this.currentPage = 1;
  this.updatePaginatedDepartments();
  }
  
  clearFilters(): void {
    this.searchTerm = '';
    this.showActive = false;
    this.showInactive = false;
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
    if (this.dateRange.start) count++;
    if (this.dateRange.end) count++;
    return count;
  }

  // ==================== PAGINATION ====================
  
  updatePaginatedDepartments(): void {
    const startIndex = (this.currentPage - 1) * this.itemsPerPage;
    const endIndex = startIndex + this.itemsPerPage;
    this.paginatedDepartments = this.filteredDepartments.slice(startIndex, endIndex);
  }

  onPageChange(page: number): void {
    this.currentPage = page;
    this.updatePaginatedDepartments();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  onItemsPerPageChange(): void {
    this.currentPage = 1;
    this.totalPages = Math.ceil(this.filteredDepartments.length / this.itemsPerPage);
    this.updatePaginatedDepartments();
  }

  getStartIndex(): number {
    return (this.currentPage - 1) * this.itemsPerPage + 1;
  }

  getEndIndex(): number {
    const end = this.currentPage * this.itemsPerPage;
    return end > this.filteredDepartments.length ? this.filteredDepartments.length : end;
  }

  // ==================== MODAL OPERATIONS ====================
  
  openAddDepartment(): void {
    this.selectedDepartment = null;
    this.editMode = false;
    this.showFormPopup = true;
  }
  
  openEditDepartment(department: DepartmentResponse): void {
    this.selectedDepartment = { ...department };
    this.editMode = true;
    this.showFormPopup = true;
  }
  
  onFormPopupClose(): void {
    this.showFormPopup = false;
    this.selectedDepartment = null;
    this.editMode = false;
  }
  
  onDepartmentSaved(department: DepartmentResponse): void {
    this.showFormPopup = false;
    this.selectedDepartment = null;
    this.editMode = false;
    this.loadDepartments();
  }

  // ==================== STATUS MANAGEMENT ====================
  
  toggleDepartmentStatus(department: DepartmentResponse): void {
    const newStatus = department.status === DepartmentStatus.ACTIF 
      ? DepartmentStatus.INACTIF 
      : DepartmentStatus.ACTIF;
    
    this.departmentAdminService.updateDepartmentStatus(department.id!, newStatus).subscribe({
      next: () => {
        this.loadDepartments();
      },
      error: (err) => {
        console.error('❌ Erreur changement statut:', err);
        this.error = 'Impossible de modifier le statut du département.';
      }
    });
  }

  // ==================== DELETE ====================
  
  confirmDelete(department: DepartmentResponse): void {
    if (confirm(`Êtes-vous sûr de vouloir supprimer le département "${department.name}" ?`)) {
      this.deleteDepartment(department);
    }
  }
  
  private deleteDepartment(department: DepartmentResponse): void {
    this.departmentAdminService.deleteDepartment(department.id!).subscribe({
      next: () => {
        this.loadDepartments();
      },
      error: (err) => {
        console.error('❌ Erreur suppression:', err);
        this.error = 'Impossible de supprimer le département.';
      }
    });
  }

  // ==================== UTILS ====================
  
  getStatusBadgeClass(status: DepartmentStatus): string {
    switch (status) {
      case DepartmentStatus.ACTIF:
        return 'badge-active';
      case DepartmentStatus.INACTIF:
        return 'badge-inactive';
      default:
        return 'badge-default';
    }
  }
  
  getStatusText(status: DepartmentStatus): string {
    return this.departmentStatusLabels[status] || status;
  }
/**
 * Convertit une date au format français (JJ/MM/AAAA HH:mm) en timestamp
 */
private parseFrenchDate(date: string | null | undefined): number {
  if (!date) return 0;
  
  try {
    // Format: "13/02/2026 11:21"
    const [datePart, timePart] = date.split(' ');
    const [day, month, year] = datePart.split('/').map(Number);
    
    if (timePart) {
      const [hours, minutes] = timePart.split(':').map(Number);
      return new Date(year, month - 1, day, hours || 0, minutes || 0).getTime();
    } else {
      return new Date(year, month - 1, day).getTime();
    }
  } catch (error) {
    console.warn('⚠️ Erreur parsing date:', date);
    return 0;
  }
}

/**
 * Formate une date pour l'affichage, gère le format français
 */
formatDate(date: string | null | undefined): string {
  if (!date) return '-';
  
  try {
    // Si c'est déjà au format JJ/MM/AAAA
    if (date.match(/^\d{2}\/\d{2}\/\d{4}/)) {
      return date.split(' ')[0]; // Prendre seulement la partie date
    }
    
    // Si c'est au format ISO
    if (date.match(/^\d{4}-\d{2}-\d{2}/)) {
      const [year, month, day] = date.split('-').map(Number);
      return `${day.toString().padStart(2, '0')}/${month.toString().padStart(2, '0')}/${year}`;
    }
    
    return date;
  } catch {
    return '-';
  }
}
}