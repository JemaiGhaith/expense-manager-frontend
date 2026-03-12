import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { ReimbursementService } from '../../../../../../services/reimbursement.service';
import { PaymentOrder, PaymentMethod, PaymentOrderStatus, PaymentOrderStatusLabels } from '../../../../../model/reimbursement.model';
import { PaymentConfirmationModalComponent } from '../payment-confirmation-modal/payment-confirmation-modal';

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

  paymentOrderStatusLabels = PaymentOrderStatusLabels;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private reimbursementService: ReimbursementService
  ) {}

  ngOnInit(): void {
    this.orderId = Number(this.route.snapshot.paramMap.get('id'));
    this.loadOrder();
  }

  loadOrder(): void {
    this.loading = true;
    this.error = null;

    this.reimbursementService.getOrderById(this.orderId).subscribe({
      next: (data) => {
        this.order = data;
        this.loading = false;
      },
      error: (err) => {
        console.error('❌ Erreur chargement ordre:', err);
        this.error = 'Impossible de charger les détails de l\'ordre.';
        this.loading = false;
      }
    });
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
      this.router.navigate(['/dashboard/note-archive'], {
          queryParams: { 
            orderId: this.orderId,
            status: 'PAID',
            confirmed: 'true',
            timestamp: new Date().getTime() // Pour éviter le cache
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

// CORRIGER le bouton retour
goBack(): void {
  // ✅ URL correcte : /dashboard/reimbursements-pending
  this.router.navigate(['/dashboard/reimbursements-pending']);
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

  getMethodLabel(method?: PaymentMethod): string {
    return this.reimbursementService.getMethodLabel(method);
  }
}