import { Component, OnInit, ViewChild, HostListener, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { NavBarComponent } from '../../../../theme/layout/admin/nav-bar/nav-bar.component';
import { NavigationComponent } from '../../../../theme/layout/admin/navigation/navigation.component';
import { BreadcrumbComponent } from '../../../ui-element/breadcrumb/breadcrumb.component';
import { Footer } from '../../../../theme/layout/admin/footer/footer';
import { LayoutStateService } from '../../../../theme/shared/service/layout-state.service';
import { ReimbursementService } from '../../../../../../services/reimbursement.service';
import { PaymentOrder, PaymentOrderStatus, PaymentOrderStatusLabels } from '../../../../../model/reimbursement.model';
import { UserApiService, UserDto } from '../../../../../../services/user-api.service';
import { UserDetailsModalComponent } from '../../users/user-details-modal.component';
import { DepartmentResponse } from '../../../../../model/department.model';
import { DepartmentDetailsPopupComponent } from '../../departments/department-details-popup.component';
import { ProjectDetailsPopupComponent } from '../../projects/project-details-popup.component';
import { DepartmentAdminService } from '../../../../../../services/department-admin.service';
import { Currency, CurrencyService } from '../../../../../../services/currency.service';

@Component({
  selector: 'app-reimbursement-list',
  templateUrl: './reimbursement-list.html',
  styleUrls: ['./reimbursement-list.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    NavBarComponent,
    NavigationComponent,
    BreadcrumbComponent,
    Footer,
    UserDetailsModalComponent,
    ProjectDetailsPopupComponent,
    DepartmentDetailsPopupComponent
  ]
})
export class ReimbursementListComponent implements OnInit {

  private layoutState = inject(LayoutStateService);
  // ==================== USER DETAILS MODAL ====================
  showUserDetailsModal: boolean = false;
  selectedUserForModal: UserDto | null = null;
  loadingUserDetails: boolean = false;
  private departmentNameCache: Map<number, string> = new Map();
  private departmentLoadingMap: Map<number, boolean> = new Map();
  // ==================== NAVBAR PROPS ====================
  navCollapsed!: boolean;
  navCollapsedMob!: boolean;
  windowWidth: number;

  // ==================== DATA ====================
  orders: PaymentOrder[] = [];
  filteredOrders: PaymentOrder[] = [];
  paginatedOrders: PaymentOrder[] = [];
  users: Record<string, string> = {};
  employeeNames: Record<string, string> = {};
  // Department details popup - AJOUTÉ
  showDepartmentDetailsPopup = false;
  selectedDepartment: DepartmentResponse | null = null;
  loadingDepartmentDetails = false;
  departments: DepartmentResponse[] = [];

  // ==================== STATISTIQUES ====================
  totalOrders: number = 0;
  pendingOrders: number = 0;
  paidOrders: number = 0;
  cancelledOrders: number = 0;
  totalAmount: number = 0;

  // ==================== FILTERS ====================
  searchTerm: string = '';
  filter: PaymentOrderStatus | 'ALL' = 'ALL';
  dateRange: { start: string | null; end: string | null } = {
    start: null,
    end: null
  };

  // ==================== PAGINATION ====================
  currentPage: number = 1;
  itemsPerPage: number = 10;
  totalPages: number = 0;
  pageSizeOptions: number[] = [10, 20, 50, 100];

  // ==================== UI STATES ====================
  loading: boolean = false;
  error: string | null = null;

  // ==================== CONSTANTS ====================
  paymentOrderStatusLabels = PaymentOrderStatusLabels;
  PaymentOrderStatus = PaymentOrderStatus;
  
  // ==================== DEVISE ====================
  currencies: Currency[] = [];
  currentCurrency: Currency | null = null;
  
  constructor(
    private reimbursementService: ReimbursementService,
    private router: Router,
    private userService: UserApiService,
    private currencyService: CurrencyService
  ) {
    this.windowWidth = window.innerWidth;
    this.navCollapsedMob = false;
  }
  private departmentService = inject(DepartmentAdminService);

  ngOnInit(): void {
    this.initializeCurrency();
    this.loadOrders();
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

  // ==================== MÉTHODES DE DEVISE SIMPLIFIÉES ====================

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

  // ✅ Conversion UNIQUE : du TND vers la devise courante
  convertAmount(amountInTND: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND' || !amountInTND) {
      return amountInTND;
    }
    return this.currencyService.convertAmount(amountInTND, 'TND', this.currentCurrency.code);
  }

  // ✅ Formatage SANS reconversion
  formatCurrency(amountInTND: number): string {
    const converted = this.convertAmount(amountInTND);
    return new Intl.NumberFormat(this.currentCurrency?.locale || 'fr-TN', {
      style: 'currency',
      currency: this.currentCurrency?.code || 'TND',
      minimumFractionDigits: this.currentCurrency?.decimalPlaces || 3,
      maximumFractionDigits: this.currentCurrency?.decimalPlaces || 3
    }).format(converted);
  }

  // ==================== LOAD DATA ====================

  loadOrders(): void {
    this.loading = true;
    this.error = null;

    this.reimbursementService.getAllOrders().subscribe({
      next: (data) => {
        this.orders = data.filter(order => order.status === PaymentOrderStatus.EN_ATTENTE);
        this.loadEmployeeNames();
        this.calculateStats();
        this.applyFilters();
        this.loading = false;
      },
      error: (err) => {
        console.error('❌ Erreur chargement ordres en attente:', err);
        this.error = 'Impossible de charger les ordres en attente.';
        this.loading = false;
      }
    });
  }

  loadEmployeeNames(): void {
    const uniqueEmployeeIds = [...new Set(this.orders.map(o => o.employeeId))];

    uniqueEmployeeIds.forEach(employeeId => {
      if (!this.employeeNames[employeeId]) {
        this.userService.getUserById(employeeId).subscribe({
          next: (user) => {
            const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
            this.employeeNames[employeeId] = fullName || user.username || employeeId;
          },
          error: (err) => {
            console.error(`❌ Erreur chargement employé ${employeeId}:`, err);
            this.employeeNames[employeeId] = employeeId;
          }
        });
      }
    });
  }

  // ==================== STATISTIQUES ====================

  calculateStats(): void {
    this.totalOrders = this.orders.length;
    this.pendingOrders = this.orders.filter(o => o.status === PaymentOrderStatus.EN_ATTENTE).length;
    this.paidOrders = this.orders.filter(o => o.status === PaymentOrderStatus.PAYE).length;
    this.cancelledOrders = this.orders.filter(o => o.status === PaymentOrderStatus.ANNULE).length;
    this.totalAmount = this.orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
  }

  // ==================== FILTERS ====================

  onFilterChange(filter: PaymentOrderStatus | 'ALL'): void {
    this.filter = filter;
    this.loadOrders();
  }

  applyFilters(): void {
    let filtered = [...this.orders];

    if (this.searchTerm && this.searchTerm.trim() !== '') {
      const term = this.searchTerm.toLowerCase().trim();
      filtered = filtered.filter(o =>
        o.employeeName.toLowerCase().includes(term) ||
        o.employeeId.toLowerCase().includes(term) ||
        o.id.toString().includes(term)
      );
    }

    if (this.dateRange.start || this.dateRange.end) {
      filtered = filtered.filter(o => {
        const orderDate = new Date(o.createdAt);
        orderDate.setHours(0, 0, 0, 0);
        const orderTime = orderDate.getTime();

        if (this.dateRange.start) {
          const startDate = new Date(this.dateRange.start);
          startDate.setHours(0, 0, 0, 0);
          if (orderTime < startDate.getTime()) return false;
        }

        if (this.dateRange.end) {
          const endDate = new Date(this.dateRange.end);
          endDate.setHours(23, 59, 59, 999);
          if (orderTime > endDate.getTime()) return false;
        }

        return true;
      });
    }

    filtered.sort((a, b) => {
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return dateB - dateA;
    });

    this.filteredOrders = filtered;
    this.totalPages = Math.ceil(this.filteredOrders.length / this.itemsPerPage);
    this.currentPage = 1;
    this.updatePaginatedOrders();
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.filter = 'ALL';
    this.dateRange = { start: null, end: null };
    this.loadOrders();
  }

  getActiveFiltersCount(): number {
    let count = 0;
    if (this.searchTerm) count++;
    if (this.filter !== 'ALL') count++;
    if (this.dateRange.start) count++;
    if (this.dateRange.end) count++;
    return count;
  }

  // ==================== PAGINATION ====================

  updatePaginatedOrders(): void {
    const startIndex = (this.currentPage - 1) * this.itemsPerPage;
    const endIndex = startIndex + this.itemsPerPage;
    this.paginatedOrders = this.filteredOrders.slice(startIndex, endIndex);
  }

  onPageChange(page: number): void {
    this.currentPage = page;
    this.updatePaginatedOrders();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  onItemsPerPageChange(): void {
    this.currentPage = 1;
    this.totalPages = Math.ceil(this.filteredOrders.length / this.itemsPerPage);
    this.updatePaginatedOrders();
  }

  getStartIndex(): number {
    return (this.currentPage - 1) * this.itemsPerPage + 1;
  }

  getEndIndex(): number {
    const end = this.currentPage * this.itemsPerPage;
    return end > this.filteredOrders.length ? this.filteredOrders.length : end;
  }

  // ==================== ACTIONS ====================

  viewOrder(orderId: number): void {
    this.router.navigate(['/dashboard/reimbursements-order', orderId]);
  }

  downloadPdf(orderId: number, event: Event): void {
    event.stopPropagation();
    this.reimbursementService.downloadPdf(orderId).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ordre_${orderId}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      },
      error: (err) => {
        console.error('❌ Erreur téléchargement PDF:', err);
      }
    });
  }

  // ==================== UTILS ====================

  formatDate(dateString?: string): string {
    return this.reimbursementService.formatDate(dateString);
  }

  getStatusBadgeClass(status: PaymentOrderStatus): string {
    switch (status) {
      case PaymentOrderStatus.EN_ATTENTE:
        return 'bg-warning';
      case PaymentOrderStatus.PAYE:
        return 'bg-success';
      case PaymentOrderStatus.ANNULE:
        return 'bg-danger';
      default:
        return 'bg-secondary';
    }
  }

  getStatusLabel(status: PaymentOrderStatus): string {
    return this.reimbursementService.getStatusLabel(status);
  }

  getMethodLabel(method?: string): string {
    return this.reimbursementService.getMethodLabel(method as any);
  }

  maskEmployeeId(id?: string): string {
    if (!id || id.length <= 5) return id ?? '';
    return id.substring(0, 3) + '••••' + id.substring(id.length - 2);
  }

  getAvatarColor(employeeId: string): string {
    const colors = [
      'linear-gradient(135deg, #4361ee, #3a0ca3)',
      'linear-gradient(135deg, #f72585, #b5179e)',
      'linear-gradient(135deg, #06d6a0, #118ab2)',
      'linear-gradient(135deg, #ffbe0b, #fb8b24)',
      'linear-gradient(135deg, #ef476f, #ff6b6b)',
      'linear-gradient(135deg, #de511a, #f17815)',
      'linear-gradient(135deg, #7209b7, #b5179e)',
      'linear-gradient(135deg, #3a86ff, #00bbf9)'
    ];
    const index = (employeeId?.length || 0) % colors.length;
    return colors[index];
  }

  openUserDetails(employeeId: string, event: Event): void {
    event.stopPropagation();

    this.loadingUserDetails = true;

    this.userService.getUserById(employeeId).subscribe({
      next: (user) => {
        this.selectedUserForModal = user;
        this.showUserDetailsModal = true;
        this.loadingUserDetails = false;
        document.body.style.overflow = 'hidden';
      },
      error: (err) => {
        console.error('❌ Erreur chargement détails utilisateur:', err);
        this.loadingUserDetails = false;

        const order = this.orders.find(o => o.employeeId === employeeId);
        this.selectedUserForModal = {
          id: employeeId,
          username: employeeId,
          firstName: order?.employeeName?.split(' ')[0] || '',
          lastName: order?.employeeName?.split(' ').slice(1).join(' ') || '',
          email: '',
          enabled: true,
          emailVerified: false,
          roles: []
        } as UserDto;
        this.showUserDetailsModal = true;
        document.body.style.overflow = 'hidden';
      }
    });
  }

  closeUserDetailsModal(): void {
    this.showUserDetailsModal = false;
    this.selectedUserForModal = null;
    document.body.style.overflow = 'auto';
  }

  viewDepartmentDetails(departmentId: number | undefined): void {
    if (!departmentId) return;

    this.loadingDepartmentDetails = true;

    const existingDept = this.departments.find(d => d.id === departmentId);

    if (existingDept) {
      this.selectedDepartment = existingDept;
      this.showDepartmentDetailsPopup = true;
      this.loadingDepartmentDetails = false;
      document.body.style.overflow = 'hidden';
    } else {
      this.departmentService.getDepartmentById(departmentId).subscribe({
        next: (department) => {
          this.selectedDepartment = department;
          this.showDepartmentDetailsPopup = true;
          this.loadingDepartmentDetails = false;
          document.body.style.overflow = 'hidden';

          if (!this.departments.find(d => d.id === department.id)) {
            this.departments.push(department);
          }
        },
        error: (err) => {
          console.error('❌ Erreur chargement détails département:', err);
          this.loadingDepartmentDetails = false;
        }
      });
    }
  }

  closeDepartmentDetailsPopup(): void {
    this.showDepartmentDetailsPopup = false;
    this.selectedDepartment = null;
    document.body.style.overflow = 'auto';
  }

  getInitials(fullName: string): string {
    if (!fullName) return 'U';

    const parts = fullName.split(' ');
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();

    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  private loadDepartments(): void {
    this.departmentService.getAllDepartments().subscribe({
      next: (departments) => {
        this.departments = departments;
        departments.forEach(dept => {
          this.departmentNameCache.set(dept.id, dept.name);
        });
      },
      error: (err) => console.error('❌ Erreur chargement départements:', err)
    });
  }

  getDepartmentName(departmentId: number | string | null | undefined): string {
    if (!departmentId && departmentId !== 0) return 'Non assigné';
    const id = typeof departmentId === 'string' ? parseInt(departmentId, 10) : departmentId;
    if (this.departmentNameCache.has(id)) return this.departmentNameCache.get(id)!;
    return `Département #${id}`;
  }
}