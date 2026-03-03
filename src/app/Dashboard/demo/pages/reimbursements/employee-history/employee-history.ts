import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { ReimbursementService } from '../../../../../../services/reimbursement.service';
import { PaymentOrder, PaymentOrderStatus, PaymentOrderStatusLabels } from '../../../../../model/reimbursement.model';

@Component({
  selector: 'app-employee-history',
  templateUrl: './employee-history.html',
  styleUrls: ['./employee-history.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule
  ]
})
export class EmployeeHistoryComponent implements OnInit {
  employeeId: string = '';
  orders: PaymentOrder[] = [];
  filteredOrders: PaymentOrder[] = [];
  paginatedOrders: PaymentOrder[] = [];
  
  loading = false;
  error: string | null = null;
  
  filter: PaymentOrderStatus | 'ALL' = 'ALL';
  
  // Pagination
  currentPage: number = 1;
  itemsPerPage: number = 10;
  totalPages: number = 0;
  pageSizeOptions: number[] = [10, 20, 50, 100];

  paymentOrderStatusLabels = PaymentOrderStatusLabels;

  // ✅ Ajouter l'enum pour le template
  PaymentOrderStatus = PaymentOrderStatus;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private reimbursementService: ReimbursementService
  ) {}

  ngOnInit(): void {
    this.route.params.subscribe(params => {
      if (params['employeeId']) {
        this.employeeId = params['employeeId'];
        this.loadEmployeeHistory();
      }
    });
  }

  loadEmployeeHistory(): void {
    this.loading = true;
    this.error = null;

    this.reimbursementService.getOrdersByEmployee(this.employeeId, this.filter).subscribe({
      next: (data) => {
        this.orders = data;
        this.applyFilters();
        this.loading = false;
      },
      error: (err) => {
        console.error('❌ Erreur chargement historique:', err);
        this.error = 'Impossible de charger l\'historique des remboursements.';
        this.loading = false;
      }
    });
  }

  onFilterChange(filter: PaymentOrderStatus | 'ALL'): void {
    this.filter = filter;
    this.loadEmployeeHistory();
  }

  applyFilters(): void {
    let filtered = [...this.orders];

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
  
 // CORRIGER la navigation
viewOrder(orderId: number): void {
  this.router.navigate(['/dashboard/reimbursements-order', orderId]);
}

searchEmployee(): void {
  if (this.employeeId.trim()) {
    this.router.navigate(['/dashboard/reimbursements-employee', this.employeeId]);
  }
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
    return this.reimbursementService.getStatusBadgeClass(status);
  }

  getStatusLabel(status: PaymentOrderStatus): string {
    return this.reimbursementService.getStatusLabel(status);
  }

  getMethodLabel(method?: string): string {
    return this.reimbursementService.getMethodLabel(method as any);
  }
}