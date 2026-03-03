import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { PaymentMethod, PaymentMethodLabels } from '../../../../../model/reimbursement.model';

@Component({
  selector: 'app-payment-confirmation-modal',
  templateUrl: './payment-confirmation-modal.html',
  styleUrls: ['./payment-confirmation-modal.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule
  ]
})
export class PaymentConfirmationModalComponent {
  @Input() isOpen = false;
  @Input() orderId: number | null = null;
  @Input() totalAmount = 0;

  @Output() onClose = new EventEmitter<void>();
  @Output() onConfirm = new EventEmitter<{ method: PaymentMethod; reference: string }>();
  @Output() onSkip = new EventEmitter<void>();

  form: FormGroup;
  paymentMethods = Object.values(PaymentMethod);
  paymentMethodLabels = PaymentMethodLabels;
  loading = false;

  constructor(private fb: FormBuilder) {
    this.form = this.fb.group({
      method: [PaymentMethod.VIREMENT, Validators.required],
      reference: ['']
    });
  }

  getMethodLabel(method: PaymentMethod): string {
    return this.paymentMethodLabels[method] || method;
  }

  formatCurrency(amount: number): string {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'EUR'
    }).format(amount);
  }

  onSubmit(): void {
    if (this.form.valid) {
      this.loading = true;
      this.onConfirm.emit({
        method: this.form.value.method,
        reference: this.form.value.reference
      });
    }
  }

  onSkipClick(): void {
    this.onSkip.emit();
  }

  onCloseClick(): void {
    this.onClose.emit();
  }
}