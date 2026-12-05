import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, interval } from 'rxjs';
import { tap } from 'rxjs/operators';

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

  // ✅ NEW API (USD BASE)
  private apiUrl = 'https://cdn.moneyconvert.net/api/latest.json';

  private currencyMetadata: Currency[] = [
    { code: 'USD', symbol: '$', name: 'Dollar US', rate: 1, decimalPlaces: 2, locale: 'en-US' },
    { code: 'EUR', symbol: '€', name: 'Euro', rate: 0.9, decimalPlaces: 2, locale: 'fr-FR' },
    { code: 'TND', symbol: 'DT', name: 'Dinar Tunisien', rate: 3.0, decimalPlaces: 3, locale: 'fr-TN' }
  ];

  private currenciesSubject = new BehaviorSubject<Currency[]>([]);
  private currentCurrencySubject = new BehaviorSubject<Currency>(this.currencyMetadata[0]);

  currencies$ = this.currenciesSubject.asObservable();
  currentCurrency$ = this.currentCurrencySubject.asObservable();

  constructor(private http: HttpClient) {
    this.currenciesSubject.next(this.currencyMetadata);
    this.loadSavedCurrency();
    this.fetchRates();
    this.startPolling();
  }

  private fetchRates() {
    this.http.get<any>(this.apiUrl).pipe(
      tap(response => {
        const updatedCurrencies = this.currencyMetadata.map(currency => ({
          ...currency,
          rate: currency.code === 'USD' ? 1 : response.rates[currency.code]
        }));

        this.currenciesSubject.next(updatedCurrencies);

        const currentCode = this.currentCurrencySubject.value.code;
        const updatedCurrent = updatedCurrencies.find(c => c.code === currentCode);
        if (updatedCurrent) {
          this.currentCurrencySubject.next(updatedCurrent);
        }

        localStorage.setItem('cachedRates', JSON.stringify(updatedCurrencies));
      })
    ).subscribe({
      error: () => {
        const cached = localStorage.getItem('cachedRates');
        if (cached) {
          this.currenciesSubject.next(JSON.parse(cached));
        }
      }
    });
  }

  private startPolling() {
    interval(3600000).subscribe(() => this.fetchRates()); // ✅ FIXED
  }

  getCurrencies(): Currency[] {
    return this.currenciesSubject.value;
  }

  getCurrentCurrency(): Currency {
    return this.currentCurrencySubject.value;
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
      const currency = this.currenciesSubject.value.find(c => c.code === saved);
      if (currency) {
        this.currentCurrencySubject.next(currency);
      }
    }
  }

  // ✅ FIXED conversion (USD base)
  convertAmount(amount: number | null | undefined, fromCurrency: string, toCurrency: string): number {
    if (amount == null) return 0;

    const currencies = this.currenciesSubject.value;
    const from = currencies.find(c => c.code === fromCurrency);
    const to = currencies.find(c => c.code === toCurrency);

    if (!from || !to) return amount;

    // Step 1: convert to USD
    const amountInUSD = from.code === 'USD' ? amount : amount / from.rate;

    // Step 2: USD → target
    return to.code === 'USD' ? amountInUSD : amountInUSD * to.rate;
  }

  formatAmount(amount: number | null | undefined, currency?: Currency, fromCurrency?: string): string {
    if (amount == null) amount = 0;

    const targetCurrency = currency || this.getCurrentCurrency();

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

  /**
 * Récupère le taux de change entre deux devises
 * @param fromCurrency Code devise source (ex: 'TND')
 * @param toCurrency Code devise cible (ex: 'EUR')
 * @returns Taux de change (ex: 0.30)
 */
getExchangeRate(fromCurrency: string, toCurrency: string): number {
    if (fromCurrency === toCurrency) return 1;
    
    const currencies = this.currenciesSubject.value;
    const from = currencies.find(c => c.code === fromCurrency);
    const to = currencies.find(c => c.code === toCurrency);
    
    if (!from || !to) return 1;
    
    // Convertir via USD (base API)
    const amountInUSD = 1 / from.rate;
    return amountInUSD * to.rate;
}
}