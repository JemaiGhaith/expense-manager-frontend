import { Component, EventEmitter, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { ReimbursementService } from '../../../../../../services/reimbursement.service';
import { ExpenseApiService } from '../../../../../../services/expense-api.service';
import { 
  ExpenseNote, 
  ExpenseLine, 
  ReimbursementLimit, 
  LineReimbursement, 
  PaymentMethod 
} from '../../../../../model/reimbursement.model'; // ✅ Utiliser le même modèle
import { ReimbursementLineItemComponent } from '../reimbursement-line-item/reimbursement-line-item';
import { PaymentConfirmationModalComponent } from '../payment-confirmation-modal/payment-confirmation-modal';

@Component({
  selector: 'app-reimbursement-form',
  templateUrl: './reimbursement-form.html',
  styleUrls: ['./reimbursement-form.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReimbursementLineItemComponent,
    PaymentConfirmationModalComponent
  ]
})
export class ReimbursementFormComponent implements OnInit {
  
  noteId!: number;
  note!: ExpenseNote;
  lines: ExpenseLine[] = [];
  @Output() orderCreated = new EventEmitter<number>();
  limits: Record<number, ReimbursementLimit> = {};
  lineReimbursements: Record<number, LineReimbursement> = {};
  loading = true;
  submitting = false;
  error: string | null = null;
  showPaymentModal = false;
  createdOrderId: number | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private reimbursementService: ReimbursementService,
    private expenseApiService: ExpenseApiService
  ) {}

  ngOnInit(): void {
    this.route.params.subscribe(params => {
      this.noteId = +params['noteId'];
      if (this.noteId) {
        this.loadNoteDetails();
      }
    });
  }

  loadNoteDetails(): void {
    this.loading = true;
    
    // ✅ Cast explicite vers le type attendu
    this.expenseApiService.getExpenseNoteById(this.noteId).subscribe({
      next: (note: any) => {
        this.note = note as ExpenseNote;
        
        this.expenseApiService.getExpenseNoteLines(this.noteId).subscribe({
          next: (lines: any) => {
            this.lines = lines as ExpenseLine[];
            this.loadLimits();
          },
          error: (err) => {
            console.error('❌ Erreur chargement lignes:', err);
            this.error = 'Erreur lors du chargement des lignes';
            this.loading = false;
          }
        });
      },
      error: (err) => {
        console.error('❌ Erreur chargement note:', err);
        this.error = 'Note non trouvée';
        this.loading = false;
      }
    });
  }

  private loadLimits(): void {
    this.reimbursementService.getReimbursementLimits(this.noteId).subscribe({
      next: (data) => {
        this.limits = data;
        this.lines.forEach(line => {
          this.lineReimbursements[line.id] = {
            lineId: line.id,
            reimbursedAmount: line.amount,
            comment: ''
          };
        });
        this.loading = false;
      },
      error: (err) => {
        this.error = 'Erreur lors du chargement des limites';
        console.error('❌', err);
        this.loading = false;
      }
    });
  }

  onLineChange(lineId: number, amount: number | null, comment: string): void {
    this.lineReimbursements[lineId] = {
      lineId,
      reimbursedAmount: amount,
      comment
    };
  }

  calculateTotal(): number {
    return Object.values(this.lineReimbursements).reduce((sum, line) => {
      return sum + (line.reimbursedAmount || 0);
    }, 0);
  }

  getSelectedLinesCount(): number {
    return Object.values(this.lineReimbursements).filter(
      line => line.reimbursedAmount && line.reimbursedAmount > 0
    ).length;
  }

  formatCurrency(amount: number): string {
    return this.reimbursementService.formatCurrency(amount);
  }

  onSubmit(): void {
    const selectedLines = Object.values(this.lineReimbursements).filter(
      line => line.reimbursedAmount && line.reimbursedAmount > 0
    );

    if (selectedLines.length === 0) {
      this.error = 'Veuillez sélectionner au moins une ligne à rembourser';
      return;
    }

    this.submitting = true;
    this.error = null;

    const request = {
      expenseNoteId: this.noteId,
      lines: selectedLines
    };

    this.reimbursementService.createPaymentOrder(request).subscribe({
      next: (order) => {
        this.createdOrderId = order.id;
        this.orderCreated.emit(order.id); // ✅ Émettre l'événement
        this.showPaymentModal = true;
        this.submitting = false;
      },
      error: (err) => {
        this.error = err.error?.message || 'Erreur lors de la création de l\'ordre';
        this.submitting = false;
      }
    });
  }

  onPaymentConfirm(event: { method: PaymentMethod; reference: string }): void {
    if (!this.createdOrderId) return;

    this.reimbursementService.confirmPayment(
      this.createdOrderId,
      event.method,
      event.reference
    ).subscribe({
      next: () => {
        this.showPaymentModal = false;
        this.router.navigate(['/dashboard/reimbursements-pending']);
      },
      error: (err) => {
        this.error = err.error?.message || 'Erreur lors de la confirmation du paiement';
      }
    });
  }

  onPaymentSkip(): void {
    this.showPaymentModal = false;
    this.router.navigate(['/dashboard/reimbursements-pending']);
  }

  onCancel(): void {
    this.router.navigate(['/dashboard/validated-notes']);
  }
}