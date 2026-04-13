import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, FormControl } from '@angular/forms';
import { ExpenseLine, ReimbursementLimit } from '../../../../../model/reimbursement.model';
import { Currency, CurrencyService } from '../../../../../../services/currency.service';

type ReimbursementType = 'none' | 'partial' | 'full';

@Component({
  selector: 'app-reimbursement-line-item',
  templateUrl: './reimbursement-line-item.html',
  styleUrls: ['./reimbursement-line-item.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule
  ]
})
export class ReimbursementLineItemComponent implements OnInit {
  @Input() line!: ExpenseLine;
  @Input() limit!: ReimbursementLimit;
  @Input() initialAmount: number | null = null;
  @Input() initialComment: string = '';
  @Input() currentCurrency: Currency | null = null;

  @Output() reimbursementChange = new EventEmitter<{
    lineId: number;
    amount: number | null;
    comment: string;
  }>();

  form!: FormGroup;
  type: ReimbursementType = 'none';
  dynamicFields: { key: string; value: any }[] = [];

  constructor(private fb: FormBuilder, private currencyService: CurrencyService) {}

  ngOnInit() {
    this.initForm();
    this.extractDynamicFields();
    this.initializeType();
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
    // Ne pas reconvertir ! Juste formater
    return new Intl.NumberFormat(this.currentCurrency?.locale || 'fr-TN', {
      style: 'currency',
      currency: this.currentCurrency?.code || 'TND',
      minimumFractionDigits: this.currentCurrency?.decimalPlaces || 3,
      maximumFractionDigits: this.currentCurrency?.decimalPlaces || 3
    }).format(converted);
  }

  // ✅ Pour les montants déjà convertis (comme partialAmount)
  formatConvertedAmount(amount: number): string {
    return new Intl.NumberFormat(this.currentCurrency?.locale || 'fr-TN', {
      style: 'currency',
      currency: this.currentCurrency?.code || 'TND',
      minimumFractionDigits: this.currentCurrency?.decimalPlaces || 3,
      maximumFractionDigits: this.currentCurrency?.decimalPlaces || 3
    }).format(amount);
  }

  // ✅ Récupérer le plafond converti
  getConvertedMaxPartialAmount(): number {
    return this.convertAmount(this.limit?.maxPartialAmount || 0);
  }

  private initForm() {
    this.form = this.fb.group({
      type: ['none'],
      partialAmount: [{ value: this.getConvertedMaxPartialAmount(), disabled: true }],
      comment: ['']
    });

    this.form.get('type')?.valueChanges.subscribe(type => {
      this.type = type;
      if (type === 'partial') {
        this.form.get('partialAmount')?.enable();
      } else {
        this.form.get('partialAmount')?.disable();
      }
      this.emitChange();
    });

    this.form.get('partialAmount')?.valueChanges.subscribe(() => this.emitChange());
    this.form.get('comment')?.valueChanges.subscribe(() => this.emitChange());

    if (this.initialAmount !== null) {
      if (this.initialAmount === this.line.amount) {
        this.form.patchValue({ type: 'full' });
      } else if (this.initialAmount > 0) {
        // initialAmount est en TND, le convertir pour l'affichage
        this.form.patchValue({ 
          type: 'partial',
          partialAmount: this.convertAmount(this.initialAmount)
        });
      }
    }
    if (this.initialComment) {
      this.form.patchValue({ comment: this.initialComment });
    }
  }

  private extractDynamicFields() {
    this.dynamicFields = Object.entries(this.line)
      .filter(([key]) => ![
        'id', 'expenseNoteId', 'categoryId', 'amount', 
        'expenseDate', 'description', 'justificatifPath', 'categoryName'
      ].includes(key))
      .map(([key, value]) => ({ key, value }));
  }

  private initializeType() {
    if (this.initialAmount === null) {
      this.type = 'none';
    } else if (this.initialAmount === this.line.amount) {
      this.type = 'full';
    } else {
      this.type = 'partial';
    }
  }

  private emitChange() {
    const type = this.form.get('type')?.value;
    let amount: number | null = null;

    if (type === 'full') {
      amount = this.line.amount; // En TND
    } else if (type === 'partial') {
      const partialAmountInCurrent = this.form.get('partialAmount')?.value;
      if (partialAmountInCurrent) {
        // Convertir de la devise courante vers TND pour l'envoi
        if (this.currentCurrency && this.currentCurrency.code !== 'TND') {
          amount = this.currencyService.convertAmount(partialAmountInCurrent, this.currentCurrency.code, 'TND');
        } else {
          amount = partialAmountInCurrent;
        }
      }
    }

    this.reimbursementChange.emit({
      lineId: this.line.id,
      amount,
      comment: this.form.get('comment')?.value
    });
  }

  setType(type: ReimbursementType): void {
    this.form.patchValue({ type });
  }

  getLineTotal(): string {
    const type = this.form.get('type')?.value;
    if (type === 'full') return this.formatCurrency(this.line.amount);
    if (type === 'partial') {
      const partialValue = this.form.get('partialAmount')?.value || 0;
      return this.formatConvertedAmount(partialValue);
    }
    return this.formatCurrency(0);
  }

  getLineColor(): string {
    const type = this.form.get('type')?.value;
    switch (type) {
      case 'full': return 'text-success';
      case 'partial': return 'text-warning';
      default: return 'text-danger';
    }
  }

  getButtonClass(type: ReimbursementType): string {
    const currentType = this.form.get('type')?.value;
    const baseClass = 'btn flex-1 py-2 px-3 rounded-md text-sm font-medium';
    
    if (currentType === type) {
      switch (type) {
        case 'full': return `${baseClass} btn-success`;
        case 'partial': return `${baseClass} btn-warning text-white`;
        default: return `${baseClass} btn-danger`;
      }
    }
    return `${baseClass} btn-outline-secondary`;
  }

  getMaxPartialAmount(): number {
    return this.limit?.maxPartialAmount || 0;
  }

  getPartialAmountControl(): FormControl {
    return this.form.get('partialAmount') as FormControl;
  }

  getCommentControl(): FormControl {
    return this.form.get('comment') as FormControl;
  }
}