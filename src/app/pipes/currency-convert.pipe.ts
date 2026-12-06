import { Pipe, PipeTransform, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { Currency, CurrencyService } from '../../services/currency.service';

@Pipe({
  name: 'currencyConvert',
  pure: false,
  standalone: true
})
export class CurrencyConvertPipe implements PipeTransform, OnDestroy {
  private currentCurrency: Currency;
  private subscription: Subscription;

  constructor(private currencyService: CurrencyService) {
    this.currentCurrency = this.currencyService.getCurrentCurrency();
    this.subscription = this.currencyService.currentCurrency$.subscribe(
      currency => this.currentCurrency = currency
    );
  }

transform(amount: number | null | undefined, fromCurrency: string = 'TND'): string {
  // ✅ Gestion des valeurs null/undefined
  if (amount === null || amount === undefined) {
    return `0 ${this.currentCurrency.symbol}`;
  }
  
  // Pass fromCurrency to formatAmount to avoid double conversion
  return this.currencyService.formatAmount(amount, this.currentCurrency, fromCurrency);
}

  ngOnDestroy(): void {
    if (this.subscription) {
      this.subscription.unsubscribe();
    }
  }
}