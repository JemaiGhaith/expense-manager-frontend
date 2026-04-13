import { Component, Input, Output, EventEmitter, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { PaymentMethod, PaymentMethodLabels } from '../../../../../model/reimbursement.model';
import { Currency, CurrencyService } from '../../../../../../services/currency.service';
import { Subscription } from 'rxjs';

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
export class PaymentConfirmationModalComponent implements OnInit, OnDestroy {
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

  // ==================== DEVISE ====================
  currencies: Currency[] = [];
  currentCurrency: Currency | null = null;
  private currencySubscription: Subscription | null = null;

  constructor(
    private fb: FormBuilder,
    private currencyService: CurrencyService
  ) {
    this.form = this.fb.group({
      method: [PaymentMethod.VIREMENT, Validators.required],
      reference: ['']
    });
  }

  ngOnInit(): void {
    this.initializeCurrency();
  }

  ngOnDestroy(): void {
    if (this.currencySubscription) {
      this.currencySubscription.unsubscribe();
    }
  }

  // ==================== MÉTHODES DE DEVISE ====================

  private initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencySubscription = this.currencyService.currentCurrency$.subscribe(currency => {
      this.currentCurrency = currency;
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

  getMethodLabel(method: PaymentMethod): string {
    return this.paymentMethodLabels[method] || method;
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