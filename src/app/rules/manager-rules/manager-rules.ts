import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NgScrollbarModule } from 'ngx-scrollbar';
import { AuthService } from '../../../services/auth.service';
import { CategoryService } from '../../../services/category.service';
import { CurrencyService, Currency } from '../../../services/currency.service';
import { UiStateService } from '../../../services/ui-state.service';
import { Chatbot } from '../../chatbot/chatbot';
import { NotificationBellComponent } from '../../notification-bell/notification-bell';
import { RulesContentComponent } from '../rules-content/rules-content';

@Component({
  selector: 'app-manager-rules',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, NgScrollbarModule, RulesContentComponent, NotificationBellComponent, Chatbot],
  templateUrl: './manager-rules.html',
  styleUrls: ['./manager-rules.scss']
})
export class ManagerRulesComponent implements OnInit {
  private authService = inject(AuthService);
  private currencyService = inject(CurrencyService);
  private categoryService = inject(CategoryService);
  public ui = inject(UiStateService);

  currentCurrency: Currency | null = null;
  currencies: Currency[] = [];
  categories: any[] = [];
  showChatbot = true;

  ngOnInit(): void {
    this.loadCurrencies();
    this.loadCategories();
  }

  private loadCurrencies(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencyService.currentCurrency$.subscribe(currency => {
      this.currentCurrency = currency;
    });
    const empId = this.authService.getEmployeeId();
    if (empId) this.currencyService.loadUserPreference(empId);
  }

  private loadCategories(): void {
    this.categoryService.getActiveCategoriesForEmployees().subscribe(data => {
      this.categories = data;
    });
  }

  changeCurrency(code: string): void {
    this.currencyService.setCurrentCurrency(code);
    const empId = this.authService.getEmployeeId();
    if (empId) this.currencyService.saveUserPreference(empId, code);
  }

  logout(): void {
    this.ui.showLogoutConfirm = true;
  }

  cancelLogout(): void {
    this.ui.showLogoutConfirm = false;
  }

  async confirmLogout(): Promise<void> {
    this.ui.showLogoutConfirm = false;
    await this.authService.logout();
  }

  onChatMessageSent(msg: any): void {}
  onChatbotClosed(): void {}
}