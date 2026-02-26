import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, interval } from 'rxjs';
import { switchMap, tap } from 'rxjs/operators';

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
  private apiUrl = 'https://api.frankfurter.app/latest?from=EUR';

  // Metadata (rates will be updated from API)
  // ⬇️ Moved this ABOVE currentCurrencySubject
  private currencyMetadata: Currency[] = [
    { code: 'EUR', symbol: '€', name: 'Euro', rate: 1, decimalPlaces: 2, locale: 'fr-FR' },
    { code: 'USD', symbol: '$', name: 'Dollar US', rate: 1.09, decimalPlaces: 2, locale: 'en-US' },
    { code: 'TND', symbol: 'DT', name: 'Dinar Tunisien', rate: 3.38, decimalPlaces: 3, locale: 'fr-TN' }
  ];

  // Private subjects – note: they never hold null
  private currenciesSubject = new BehaviorSubject<Currency[]>([]);
  private currentCurrencySubject = new BehaviorSubject<Currency>(this.currencyMetadata[0]); // ✅ Now metadata is defined

  // Public observables (same as before)
  currencies$ = this.currenciesSubject.asObservable();
  currentCurrency$ = this.currentCurrencySubject.asObservable();

  constructor(private http: HttpClient) {
    // 1. Set default currencies (metadata) immediately so the app has something to show
    this.currenciesSubject.next(this.currencyMetadata);
    
    // 2. Load saved preference (now currenciesSubject is not empty)
    this.loadSavedCurrency();
    
    // 3. Fetch live rates and start polling
    this.fetchRates();
    this.startPolling();
  }

  private fetchRates() {
    this.http.get<any>(this.apiUrl).pipe(
      tap(response => {
        // Merge API rates with metadata
        const updatedCurrencies = this.currencyMetadata.map(currency => ({
          ...currency,
          rate: response.rates[currency.code] || currency.rate
        }));
        this.currenciesSubject.next(updatedCurrencies);
        
        // Update current currency if its code exists in the new rates
        const currentCode = this.currentCurrencySubject.value.code;
        const updatedCurrent = updatedCurrencies.find(c => c.code === currentCode);
        if (updatedCurrent) {
          this.currentCurrencySubject.next(updatedCurrent);
        }
        
        // Cache in localStorage as fallback
        localStorage.setItem('cachedRates', JSON.stringify(updatedCurrencies));
      })
    ).subscribe({
      error: () => {
        // Use cached rates if API fails
        const cached = localStorage.getItem('cachedRates');
        if (cached) {
          this.currenciesSubject.next(JSON.parse(cached));
        } else {
          // Already have metadata, so do nothing
        }
      }
    });
  }

  private startPolling() {
    // Refresh every hour
    interval(3600000).pipe(
      switchMap(() => {
        this.fetchRates();
        return [];
      })
    ).subscribe();
  }

  // --- Public methods (identical signatures to your original) ---

  getCurrencies(): Currency[] {
    return this.currenciesSubject.value;
  }

  getCurrentCurrency(): Currency {
    return this.currentCurrencySubject.value; // never null
  }

  setCurrentCurrency(currencyCode: string): void {
    const currency = this.currenciesSubject.value.find(c => c.code === currencyCode);
    if (currency) {
      this.currentCurrencySubject.next(currency);
      localStorage.setItem('preferredCurrency', currencyCode);
    }
  }

  private loadSavedCurrency(): void {
    const saved = localStorage.getItem('preferredCurrency');
    if (saved) {
      // Try from current subject, fallback to metadata (subject already has metadata)
      const currency = this.currenciesSubject.value.find(c => c.code === saved) ||
                       this.currencyMetadata.find(c => c.code === saved);
      if (currency) {
        this.currentCurrencySubject.next(currency);
      }
    }
  }

  convertAmount(amount: number | null | undefined, fromCurrency: string, toCurrency: string): number {
    if (amount === null || amount === undefined) return 0;
    const currencies = this.currenciesSubject.value;
    const from = currencies.find(c => c.code === fromCurrency);
    const to = currencies.find(c => c.code === toCurrency);
    if (!from || !to) return amount;
    const amountInEUR = amount / from.rate;
    return amountInEUR * to.rate;
  }

  formatAmount(amount: number | null | undefined, currency?: Currency, fromCurrency?: string): string {
    if (amount === null || amount === undefined) amount = 0;
    const targetCurrency = currency || this.getCurrentCurrency(); // never null
    let displayAmount = amount;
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
    if (saved) this.setCurrentCurrency(saved);
  }
}