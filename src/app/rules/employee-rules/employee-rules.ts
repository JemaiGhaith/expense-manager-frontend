import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { Chatbot } from '../../chatbot/chatbot';
import { AuthService } from '../../../services/auth.service';
import { CategoryService } from '../../../services/category.service';
import { CurrencyService, Currency } from '../../../services/currency.service';
import { UiStateService } from '../../../services/ui-state.service';
import { NotificationBellComponent } from '../../notification-bell/notification-bell';
import { RulesContentComponent } from '../rules-content/rules-content';

@Component({
  selector: 'app-employee-rules',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, RulesContentComponent, NotificationBellComponent, Chatbot],
  templateUrl: './employee-rules.html',
  styleUrls: ['./employee-rules.scss']
})
export class EmployeeRulesComponent implements OnInit {
  private authService = inject(AuthService);
  private currencyService = inject(CurrencyService);
  private categoryService = inject(CategoryService);
  public ui = inject(UiStateService);

  employeeName = '';
  userRole = 'EMPLOYEE';
  currentCurrency: Currency | null = null;
  currencies: Currency[] = [];
  categories: any[] = [];
  showChatbot = true;

  ngOnInit(): void {
    this.loadUser();
    this.loadCurrencies();
    this.loadCategories();
  }

  private loadUser(): void {
    this.employeeName = this.authService.getFullName() || 'Employé';
    if (this.authService.isAdmin()) this.userRole = 'ADMIN';
    else if (this.authService.hasRole('MANAGER')) this.userRole = 'MANAGER';
    else this.userRole = 'EMPLOYEE';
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

  getInitials(): string {
    if (!this.employeeName) return 'E';
    const names = this.employeeName.split(' ');
    if (names.length === 1) return names[0].charAt(0).toUpperCase();
    return (names[0].charAt(0) + names[names.length - 1].charAt(0)).toUpperCase();
  }

  getProfileRoute(): string[] {
    return this.userRole === 'MANAGER' ? ['/manager/profile'] : ['/employee/profile'];
  }

  getSettingsRoute(): string[] {
    return this.userRole === 'MANAGER' ? ['/manager/settings'] : ['/employee/settings'];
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