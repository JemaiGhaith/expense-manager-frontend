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
    Footer
  ]
})
export class ReimbursementListComponent implements OnInit {
  
  private layoutState = inject(LayoutStateService);
  
  // ==================== NAVBAR PROPS ====================
  navCollapsed!: boolean;
  navCollapsedMob!: boolean;
  windowWidth: number;

  // ==================== DATA ====================
  orders: PaymentOrder[] = [];
  filteredOrders: PaymentOrder[] = [];
  paginatedOrders: PaymentOrder[] = [];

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
  // ✅ Ajouter l'enum pour le template
  PaymentOrderStatus = PaymentOrderStatus;

  constructor(
    private reimbursementService: ReimbursementService,
    private router: Router
  ) {
    this.windowWidth = window.innerWidth;
    this.navCollapsedMob = false;
  }

  ngOnInit(): void {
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

  // ==================== LOAD DATA ====================
  
  loadOrders(): void {
    this.loading = true;
    this.error = null;

    const observable = this.filter === 'ALL'
      ? this.reimbursementService.getAllOrders()
      : this.reimbursementService.getAllOrders({ status: this.filter });

    observable.subscribe({
      next: (data) => {
        this.orders = data;
        this.calculateStats();
        this.applyFilters();
        this.loading = false;
      },
      error: (err) => {
        console.error('❌ Erreur chargement ordres:', err);
        this.error = 'Impossible de charger les ordres de paiement. Veuillez réessayer.';
        this.loading = false;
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

    // 1️⃣ Filtre recherche
    if (this.searchTerm && this.searchTerm.trim() !== '') {
      const term = this.searchTerm.toLowerCase().trim();
      filtered = filtered.filter(o => 
        o.employeeName.toLowerCase().includes(term) ||
        o.employeeId.toLowerCase().includes(term) ||
        o.id.toString().includes(term)
      );
    }

    // 2️⃣ Filtre statut (déjà appliqué au niveau API)
    // Mais on garde le filtre local pour la recherche

    // 3️⃣ Filtre par intervalle de dates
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

    // 4️⃣ Tri (du plus récent au plus ancien)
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
  
// CORRIGER la méthode viewOrder
viewOrder(orderId: number): void {
  // ✅ URL correcte : /dashboard/reimbursements-order/1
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
  
  formatCurrency(amount: number): string {
    return this.reimbursementService.formatCurrency(amount);
  }

  formatDate(dateString?: string): string {
    return this.reimbursementService.formatDate(dateString);
  }

getStatusBadgeClass(status: PaymentOrderStatus): string {
  switch (status) {
    case PaymentOrderStatus.EN_ATTENTE:
      return 'bg-warning';  // ✅
    case PaymentOrderStatus.PAYE:
      return 'bg-success';   // ✅
    case PaymentOrderStatus.ANNULE:
      return 'bg-danger';    // ✅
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
}