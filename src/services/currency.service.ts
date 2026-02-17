import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export interface Currency {
  code: string;
  symbol: string;
  name: string;
  rate: number;
  decimalPlaces: number;
  locale: string;
}

@Injectable({
  providedIn: 'root'
})
export class CurrencyService {
  private currencies: Currency[] = [
    { code: 'EUR', symbol: '€', name: 'Euro', rate: 1, decimalPlaces: 2, locale: 'fr-FR' },
    { code: 'USD', symbol: '$', name: 'Dollar US', rate: 1.09, decimalPlaces: 2, locale: 'en-US' },
    { code: 'TND', symbol: 'DT', name: 'Dinar Tunisien', rate: 3.38, decimalPlaces: 3, locale: 'fr-TN' }
  ];

  private currentCurrencySubject = new BehaviorSubject<Currency>(this.currencies[0]);
  currentCurrency$ = this.currentCurrencySubject.asObservable();

  constructor() {
    this.loadSavedCurrency();
  }

  getCurrencies(): Currency[] {
    return this.currencies;
  }

  getCurrentCurrency(): Currency {
    return this.currentCurrencySubject.value;
  }

  setCurrentCurrency(currencyCode: string): void {
    const currency = this.currencies.find(c => c.code === currencyCode);
    if (currency) {
      this.currentCurrencySubject.next(currency);
      localStorage.setItem('preferredCurrency', currencyCode);
    }
  }

  private loadSavedCurrency(): void {
    const saved = localStorage.getItem('preferredCurrency');
    if (saved) {
      const currency = this.currencies.find(c => c.code === saved);
      if (currency) {
        this.currentCurrencySubject.next(currency);
      }
    }
  }

  convertAmount(amount: number | null | undefined, fromCurrency: string, toCurrency: string): number {
    if (amount === null || amount === undefined) {
      return 0;
    }
    
    const from = this.currencies.find(c => c.code === fromCurrency);
    const to = this.currencies.find(c => c.code === toCurrency);
    
    if (!from || !to) return amount;
    
    const amountInEUR = amount / from.rate;
    return amountInEUR * to.rate;
  }

 formatAmount(amount: number | null | undefined, currency?: Currency, fromCurrency?: string): string {
  if (amount === null || amount === undefined) {
    amount = 0;
  }
  
  const targetCurrency = currency || this.getCurrentCurrency();
  let displayAmount = amount;
  
  // Only convert if fromCurrency is provided AND it's different from target currency
  if (fromCurrency && fromCurrency !== targetCurrency.code) {
    displayAmount = this.convertAmount(amount, fromCurrency, targetCurrency.code);
  }
  
  return new Intl.NumberFormat(targetCurrency.locale, {
    minimumFractionDigits: targetCurrency.decimalPlaces,
    maximumFractionDigits: targetCurrency.decimalPlaces
  }).format(displayAmount) + ' ' + targetCurrency.symbol;
}
  saveUserPreference(employeeId: string, currencyCode: string): void {
    localStorage.setItem(`user_currency_${employeeId}`, currencyCode);
  }

  loadUserPreference(employeeId: string): void {
    const saved = localStorage.getItem(`user_currency_${employeeId}`);
    if (saved) {
      this.setCurrentCurrency(saved);
    }
  }
}