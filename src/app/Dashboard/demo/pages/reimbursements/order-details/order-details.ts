import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { ReimbursementService } from '../../../../../../services/reimbursement.service';
import { ExpenseApiService } from '../../../../../../services/expense-api.service';
import { PaymentOrder, PaymentMethod, PaymentOrderStatus, PaymentOrderStatusLabels } from '../../../../../model/reimbursement.model';
import { PaymentConfirmationModalComponent } from '../payment-confirmation-modal/payment-confirmation-modal';
import { UserApiService, UserDto } from '../../../../../../services/user-api.service';
import { CategoryService, Category } from '../../../../../../services/category.service';
import { Currency, CurrencyService } from '../../../../../../services/currency.service';

@Component({
  selector: 'app-order-details',
  templateUrl: './order-details.html',
  styleUrls: ['./order-details.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    PaymentConfirmationModalComponent
  ]
})
export class OrderDetailsComponent implements OnInit {
  orderId!: number;
  order: PaymentOrder | null = null;
  loading = false;
  error: string | null = null;
  showPaymentModal = false;
  
  allExpenseLines: any[] = [];
  reimbursedAmountsMap: Map<number, number> = new Map();
  reimbursedCommentsMap: Map<number, string> = new Map();

  // ✅ Cache pour les noms des catégories
  categoryNames: Map<number, string> = new Map();
  // ✅ Liste complète des catégories
  categories: Category[] = [];

  paymentOrderStatusLabels = PaymentOrderStatusLabels;

  // ✅ DEVISE
  currencies: Currency[] = [];
  currentCurrency: Currency | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private reimbursementService: ReimbursementService,
    private expenseApiService: ExpenseApiService,
    private userService: UserApiService,
    private categoryService: CategoryService,
    private currencyService: CurrencyService
  ) {}

  ngOnInit(): void {
    this.orderId = Number(this.route.snapshot.paramMap.get('id'));
    this.initializeCurrency();
    this.loadOrder();
  }

  // ==================== MÉTHODES DE DEVISE ====================

  private initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencyService.currentCurrency$.subscribe(currency => {
      this.currentCurrency = currency;
      if (this.order) {
        this.order = { ...this.order };
      }
    });

    const employeeId = localStorage.getItem('employeeId');
    if (employeeId) {
      this.currencyService.loadUserPreference(employeeId);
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

  loadOrder(): void {
    this.loading = true;
    this.error = null;

    this.categoryService.getAllCategories().subscribe({
      next: (categories: Category[]) => {
        this.categories = categories;
        categories.forEach(cat => {
          if (cat.id) {
            this.categoryNames.set(cat.id, cat.name);
          }
        });
        console.log('✅ Catégories chargées:', this.categoryNames.size);
        this.loadOrderData();
      },
      error: (err) => {
        console.error('❌ Erreur chargement catégories:', err);
        this.loadOrderData();
      }
    });
  }

  loadOrderData(): void {
    this.reimbursementService.getOrderById(this.orderId).subscribe({
      next: (data) => {
        this.order = data;
        this.loadEmployeeName(data.employeeId);
        this.loadAllExpenseLines(data.expenseNoteId);
      },
      error: (err) => {
        console.error('❌ Erreur chargement ordre:', err);
        this.error = 'Impossible de charger les détails de l\'ordre.';
        this.loading = false;
      }
    });
  }

  loadEmployeeName(employeeId: string): void {
    this.userService.getUserById(employeeId).subscribe({
      next: (user: UserDto) => {
        const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
        const employeeName = fullName || user.username || employeeId;
        if (this.order) {
          this.order.employeeName = employeeName;
        }
      },
      error: (err) => {
        console.error('❌ Erreur chargement employé:', err);
        if (this.order) {
          this.order.employeeName = employeeId;
        }
      }
    });
  }

  loadAllExpenseLines(expenseNoteId: number): void {
    this.expenseApiService.getExpenseNoteLines(expenseNoteId).subscribe({
      next: (lines: any[]) => {
        console.log('📋 Lignes reçues:', lines);
        this.allExpenseLines = lines;
        
        if (this.order?.reimbursedLines) {
          this.order.reimbursedLines.forEach(reimbursed => {
            const lineId = (reimbursed as any).lineId || (reimbursed as any).id;
            if (lineId) {
              this.reimbursedAmountsMap.set(lineId, reimbursed.reimbursedAmount);
              if (reimbursed.adminComment) {
                this.reimbursedCommentsMap.set(lineId, reimbursed.adminComment);
              }
            }
          });
        }
        
        this.loading = false;
      },
      error: (err) => {
        console.error('❌ Erreur chargement lignes:', err);
        this.allExpenseLines = [];
        this.loading = false;
      }
    });
  }

  // ==================== MÉTHODES POUR LES LIGNES ====================

  getLineId(line: any): number {
    return line.id ?? 0;
  }

  getReimbursedAmountForLine(line: any): number {
    const lineId = this.getLineId(line);
    return this.reimbursedAmountsMap.get(lineId) || 0;
  }

  getLineCommentForLine(line: any): string {
    const lineId = this.getLineId(line);
    return this.reimbursedCommentsMap.get(lineId) || '-';
  }

  getLineTypeForLine(line: any): string {
    const reimbursedAmount = this.getReimbursedAmountForLine(line);
    if (reimbursedAmount === 0) return 'Non';
    if (reimbursedAmount >= (line.amount || 0)) return 'Total';
    return 'Partiel';
  }

  getLineTypeBadgeClassForLine(line: any): string {
    const reimbursedAmount = this.getReimbursedAmountForLine(line);
    if (reimbursedAmount === 0) return 'bg-danger';
    if (reimbursedAmount >= (line.amount || 0)) return 'bg-success';
    return 'bg-warning';
  }

  getLineDescription(line: any): string {
    return line.description || '-';
  }

  getLineCategory(line: any): string {
    const categoryId = line.categoryId;
    if (categoryId && this.categoryNames.has(categoryId)) {
      return this.categoryNames.get(categoryId)!;
    }
    return '-';
  }

  getLineOriginalAmount(line: any): number {
    return line.amount || 0;
  }

  confirmPayment(): void {
    this.showPaymentModal = true;
  }

  onPaymentConfirm(event: { method: PaymentMethod; reference: string }): void {
    this.reimbursementService.confirmPayment(
      this.orderId,
      event.method,
      event.reference
    ).subscribe({
      next: (updatedOrder) => {
        this.order = updatedOrder;
        this.showPaymentModal = false;
        this.router.navigate(['/dashboard/archive'], {
          queryParams: { 
            orderId: this.orderId,
            status: 'PAID',
            confirmed: 'true',
            timestamp: new Date().getTime()
          }
        });
      },
      error: (err) => {
        this.error = err.error?.message || 'Erreur lors de la confirmation';
      }
    });
  }

  downloadPdf(): void {
    this.reimbursementService.downloadPdf(this.orderId).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ordre_${this.orderId}.pdf`;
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

  goBack(): void {
    if (this.order?.status === 'EN_ATTENTE') {
      this.router.navigate(['/dashboard/reimbursements-pending']);
    } else {
      this.router.navigate(['/dashboard/archive']);
    }
  }

  formatDate(dateString?: string): string {
    return this.reimbursementService.formatDate(dateString);
  }

  getStatusBadgeClass(status: PaymentOrderStatus): string {
    switch (status) {
      case 'EN_ATTENTE':
        return 'bg-warning';
      case 'PAYE':
        return 'bg-success';
      case 'ANNULE':
        return 'bg-danger';
      default:
        return 'bg-secondary';
    }
  }

  getStatusLabel(status: PaymentOrderStatus): string {
    return this.reimbursementService.getStatusLabel(status);
  }

  getMethodLabel(method?: PaymentMethod): string {
    return this.reimbursementService.getMethodLabel(method);
  }
}