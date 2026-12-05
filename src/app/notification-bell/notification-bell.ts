// src/app/components/notification-bell/notification-bell.component.ts
import { Component, inject, OnInit, OnDestroy, HostListener, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { NotificationServiceV2, NotificationV2 } from '../../services/notification-v2.service';
import { CurrencyService } from '../../services/currency.service';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-notification-bell',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="notification-bell-container" (click)="togglePanel()">
      <i class="bi bi-bell-fill notification-bell"></i>
      <span class="notification-badge" *ngIf="unreadCount > 0">
        {{ unreadCount > 99 ? '99+' : unreadCount }}
      </span>
    </div>

    <div class="notification-panel" *ngIf="showPanel" (click)="$event.stopPropagation()">
      <div class="notification-header">
        <h5><i class="bi bi-bell me-2"></i>Notifications</h5>
        <div class="header-actions">
          <button *ngIf="unreadCount > 0" class="btn-mark-all" (click)="markAllAsRead()">Tout marquer comme lu</button>
          <button class="btn-view-all" (click)="viewAllNotifications()">Voir tous</button>
          <button class="btn-close" (click)="closePanel()"><i class="bi bi-x-lg"></i></button>
        </div>
      </div>
      
      <div class="notification-list">
        <div *ngIf="loading" class="empty-state">Chargement...</div>
        <div *ngIf="!loading && notifications.length === 0" class="empty-state">
          <i class="bi bi-bell-slash"></i><p>Aucune notification</p>
        </div>
        
        <div *ngFor="let n of notifications" class="notification-item" [class.unread]="!n.read" (click)="onClick(n)">
          <div class="notification-icon">
            <i [class]="notificationV2.getIcon(n)"></i>
          </div>
          
          <div class="notification-content">
            <div class="notification-title">{{ n.title }}</div>
            <div class="notification-message">{{ formatMessage(n.message, n) }}</div>
            
            <!-- Afficher l'ID et le montant converti -->
            <div *ngIf="getExpenseId(n) !== null" class="notification-expense-info">
              <i class="bi bi-receipt"></i>
              <span class="expense-id">Note #{{ getExpenseId(n) }}</span>
              <span *ngIf="getExpenseAmount(n) !== null" class="expense-amount">
                {{ getFormattedExpenseAmount(n) }}
              </span>
            </div>
            
            <!-- Afficher le projet -->
            <div *ngIf="getProjectName(n) !== null" class="notification-project-info">
              <i class="bi bi-folder"></i>
              Projet: {{ getProjectName(n) }}
            </div>
            
            <!-- Afficher le budget restant converti -->
            <div *ngIf="getRemainingBudget(n) !== null" class="notification-budget-info" 
                 [class.budget-negative]="(getRemainingBudget(n) ?? 0) < 0">
              <i class="bi bi-graph-down"></i>
              Budget restant: {{ getFormattedRemainingBudget(n) }}
            </div>
            
            <!-- Bouton voir la note -->
            <div *ngIf="getExpenseId(n) !== null" class="notification-action-link">
              <button (click)="viewExpense($event, getExpenseId(n)!)" class="btn-view-expense">
                <i class="bi bi-eye"></i> Voir la note
                <i class="bi bi-arrow-right"></i>
              </button>
            </div>
            
            <div class="notification-time">
              <i class="bi bi-clock"></i>
              {{ notificationV2.getTimeAgo(n.createdAt) }}
            </div>
          </div>
          
          <div class="notification-actions">
            <button *ngIf="!n.read" (click)="markAsRead(n.id, $event)" title="Marquer comme lu">
              <i class="bi bi-check2"></i>
            </button>
            <button (click)="deleteNotification(n.id, $event)" title="Supprimer">
              <i class="bi bi-trash3"></i>
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    /* ===== STYLES (identical to your original – kept for completeness) ===== */
    .notification-bell-container {
      position: relative;
      cursor: pointer;
      width: 40px;
      height: 40px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      transition: all 0.3s ease;
    }
    .notification-bell-container:hover {
      background: rgba(222, 81, 26, 0.1);
      transform: translateY(-2px);
    }
    .notification-bell-container .notification-bell {
      font-size: 1.3rem;
      color: #ffffff;
      transition: all 0.25s ease;
      text-shadow: -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000;
    }
    .notification-bell-container:hover .notification-bell {
      text-shadow: -1px -1px 0 #de511a, 1px -1px 0 #de511a, -1px 1px 0 #de511a, 1px 1px 0 #de511a, 0 0 6px rgba(222, 81, 26, 0.6);
    }
    .notification-bell-container .notification-badge {
      position: absolute;
      top: 0;
      right: 0;
      background: linear-gradient(135deg, #de511a 0%, #f17815 100%);
      color: white;
      border-radius: 30px;
      padding: 2px 6px;
      font-size: 0.6rem;
      font-weight: 600;
      min-width: 18px;
      text-align: center;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
      animation: bellPulse 2s infinite;
    }
    .notification-panel {
      position: absolute;
      top: 50px;
      right: 0;
      width: 420px;
      max-width: calc(100vw - 20px);
      max-height: 550px;
      background: white;
      border-radius: 16px;
      box-shadow: 0 20px 40px rgba(0, 0, 0, 0.15), 0 0 0 1px rgba(0, 0, 0, 0.05);
      z-index: 1050;
      overflow: hidden;
      animation: panelSlideDown 0.25s ease;
    }
    .notification-panel .notification-header {
      padding: 16px 20px;
      background: linear-gradient(135deg, #f8fafc 0%, #ffffff 100%);
      border-bottom: 1px solid #e9ecef;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .notification-panel .notification-header h5 {
      margin: 0;
      font-size: 1rem;
      font-weight: 600;
      color: #2c3e50;
    }
    .notification-panel .notification-header h5 i {
      color: #de511a;
      font-size: 1.1rem;
    }
    .notification-panel .notification-header .btn-mark-all {
      background: none;
      border: none;
      color: #de511a;
      font-size: 0.75rem;
      font-weight: 500;
      cursor: pointer;
      transition: color 0.2s ease;
    }
    .notification-panel .notification-header .btn-mark-all:hover {
      color: #b84312;
      text-decoration: underline;
    }
    .notification-panel .notification-header .btn-close {
      background: none;
      border: none;
      font-size: 0.9rem;
      cursor: pointer;
      color: #adb5bd;
      padding: 4px 8px;
      border-radius: 6px;
      transition: all 0.2s ease;
    }
    .notification-panel .notification-header .btn-close i { font-size: 0.9rem; }
    .notification-panel .notification-header .btn-close:hover {
      background: #f1f5f9;
      color: #dc3545;
    }
    .notification-panel .notification-list {
      overflow-y: auto;
      max-height: 480px;
    }
    .notification-panel .notification-list::-webkit-scrollbar {
      width: 6px;
    }
    .notification-panel .notification-list::-webkit-scrollbar-track {
      background: #f1f5f9;
      border-radius: 10px;
    }
    .notification-panel .notification-list::-webkit-scrollbar-thumb {
      background: #cbd5e1;
      border-radius: 10px;
    }
    .notification-panel .notification-list::-webkit-scrollbar-thumb:hover {
      background: #94a3b8;
    }
    .empty-state {
      text-align: center;
      padding: 40px 20px;
      color: #94a3b8;
    }
    .empty-state i {
      font-size: 3rem;
      color: #cbd5e1;
      margin-bottom: 16px;
      display: block;
    }
    .empty-state p {
      font-size: 0.9rem;
      margin: 0;
    }
    .notification-item {
      display: flex;
      padding: 14px 20px;
      border-bottom: 1px solid #f0f0f0;
      cursor: pointer;
      position: relative;
      transition: all 0.2s ease;
    }
    .notification-item:hover {
      background: #f8fafc;
    }
    .notification-item:hover .notification-actions {
      opacity: 1;
    }
    .notification-item.unread {
      background: linear-gradient(90deg, #fff5f0 0%, #ffffff 100%);
    }
    .notification-item.unread::before {
      content: '';
      position: absolute;
      left: 0;
      top: 0;
      bottom: 0;
      width: 3px;
      background: linear-gradient(135deg, #de511a, #f17815);
    }
    .notification-icon {
      margin-right: 12px;
      width: 40px;
      height: 40px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 12px;
      flex-shrink: 0;
    }
    .notification-icon i {
      font-size: 1.2rem;
    }
    .notification-content {
      flex: 1;
      min-width: 0;
    }
    .notification-title {
      font-size: 0.9rem;
      font-weight: 600;
      color: #2c3e50;
      margin-bottom: 4px;
      line-height: 1.3;
    }
    .notification-message {
      font-size: 0.8rem;
      color: #6c757d;
      margin-bottom: 8px;
      line-height: 1.4;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .notification-expense-info {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: #f1f5f9;
      padding: 4px 10px;
      border-radius: 20px;
      font-size: 0.75rem;
      margin-bottom: 8px;
    }
    .notification-expense-info i {
      font-size: 0.7rem;
      color: #de511a;
    }
    .notification-expense-info .expense-id {
      font-weight: 600;
      color: #2c3e50;
    }
    .notification-expense-info .expense-amount {
      color: #059669;
      font-weight: 500;
    }
    .notification-project-info {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.7rem;
      color: #6c757d;
      margin-bottom: 4px;
    }
    .notification-project-info i {
      font-size: 0.65rem;
    }
    .notification-budget-info {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 0.7rem;
      padding: 4px 8px;
      border-radius: 6px;
      background: #fef3c7;
      color: #92400e;
      margin-bottom: 8px;
    }
    .notification-budget-info i {
      font-size: 0.65rem;
    }
    .notification-budget-info.budget-negative {
      background: #fee2e2;
      color: #991b1b;
    }
    .notification-action-link {
      margin: 8px 0;
    }
    .btn-view-expense {
      background: none;
      border: none;
      color: #de511a;
      font-size: 0.7rem;
      font-weight: 500;
      cursor: pointer;
      padding: 4px 0;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      transition: all 0.2s ease;
    }
    .btn-view-expense i {
      font-size: 0.65rem;
    }
    .btn-view-expense:hover {
      color: #b84312;
      gap: 8px;
    }
    .notification-time {
      font-size: 0.7rem;
      color: #adb5bd;
      display: flex;
      align-items: center;
      gap: 4px;
      margin-top: 6px;
    }
    .notification-time i {
      font-size: 0.6rem;
    }
    .notification-actions {
      display: flex;
      gap: 8px;
      opacity: 0;
      transition: opacity 0.2s ease;
    }
    .notification-actions button {
      background: none;
      border: none;
      cursor: pointer;
      padding: 6px;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.2s ease;
    }
    .notification-actions button i { font-size: 0.8rem; }
    .notification-actions button:first-child {
      color: #28a745;
    }
    .notification-actions button:first-child:hover {
      background: rgba(40, 167, 69, 0.1);
      transform: scale(1.05);
    }
    .notification-actions button:last-child {
      color: #dc3545;
    }
    .notification-actions button:last-child:hover {
      background: rgba(220, 53, 69, 0.1);
      transform: scale(1.05);
    }
    .header-actions {
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .btn-view-all {
      background: none;
      border: none;
      color: #0d6efd;
      font-size: 0.75rem;
      font-weight: 500;
      cursor: pointer;
      transition: color 0.2s ease;
    }
    .btn-view-all:hover {
      text-decoration: underline;
      color: #0a58ca;
    }
    @keyframes bellPulse {
      0%, 100% { transform: scale(1); }
      50% { transform: scale(1.1); }
    }
    @keyframes panelSlideDown {
      from {
        opacity: 0;
        transform: translateY(-10px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
    @media (max-width: 576px) {
      .notification-panel {
        position: fixed;
        top: 70px;
        right: 10px;
        left: 10px;
        width: auto;
        max-width: none;
      }
    }
      
  `]
})
export class NotificationBellComponent implements OnInit, OnDestroy {
  notificationV2 = inject(NotificationServiceV2);
  private router = inject(Router);
  private currencyService = inject(CurrencyService);
  private cdr = inject(ChangeDetectorRef);
  private authService = inject(AuthService);

  notifications: NotificationV2[] = [];
  unreadCount: number = 0;
  showPanel: boolean = false;
  loading: boolean = false;
  private subscription: Subscription | null = null;
  private currencySubscription: Subscription | null = null;

  ngOnInit(): void {
    this.loadNotifications();
    this.updateUnreadCount();
    this.subscription = this.notificationV2.newNotification$.subscribe(n => {
      this.notifications = [n, ...this.notifications];
      this.updateUnreadCount();
    });
    this.notificationV2.requestNotificationPermission();

    // Refresh view when currency changes
    this.currencySubscription = this.currencyService.currentCurrency$.subscribe(() => {
      this.cdr.markForCheck();
    });
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
    this.currencySubscription?.unsubscribe();
  }

  loadNotifications(): void {
    this.loading = true;
    this.notificationV2.getUserNotifications(20).subscribe({
      next: (n) => {
        this.notifications = n;
        this.loading = false;
      },
      error: () => this.loading = false
    });
  }

  updateUnreadCount(): void {
    this.notificationV2.getUnreadCount().subscribe(c => this.unreadCount = c);
  }

  togglePanel(): void {
    this.showPanel = !this.showPanel;
    if (this.showPanel) this.loadNotifications();
  }

  closePanel(): void {
    this.showPanel = false;
  }

  // ========== HELPERS ==========

  getExpenseId(notification: NotificationV2): number | null {
    return notification.data?.expenseId || null;
  }

  getProjectName(notification: NotificationV2): string | null {
    return notification.data?.projectName || null;
  }

  /**
   * Gets the raw amount and its original currency from the notification.
   * Priority: data.amount + data.currency, then parse from message.
   */
  private getAmountAndCurrency(notification: NotificationV2): { amount: number; currency: string } | null {
    // 1) Use data.amount if present
    if (notification.data?.amount != null && typeof notification.data.amount === 'number') {
      let currency = notification.data?.currency;
      if (!currency) {
        // Try to extract currency from message as fallback
        const match = notification.message.match(/\b([A-Z]{3})\b/);
        currency = match ? match[1] : 'EUR';
      }
      return { amount: notification.data.amount, currency };
    }

    // 2) Parse from message: extract number and currency code
    const match = notification.message.match(/(\d+(?:[.,]\d+)?)\s*([A-Z]{3})/);
    if (match) {
      const amount = parseFloat(match[1].replace(',', '.'));
      const currency = match[2];
      if (!isNaN(amount)) {
        return { amount, currency };
      }
    }
    return null;
  }

  getExpenseAmount(notification: NotificationV2): number | null {
    return this.getAmountAndCurrency(notification)?.amount ?? null;
  }

  getExpenseCurrency(notification: NotificationV2): string {
    return this.getAmountAndCurrency(notification)?.currency ?? 'EUR';
  }

  getRemainingBudget(notification: NotificationV2): number | null {
    return notification.data?.remainingBudget ?? null;
  }

  getBudgetCurrency(notification: NotificationV2): string {
    return notification.data?.budgetCurrency ?? this.getExpenseCurrency(notification);
  }

  // Formatted amount in user's selected currency
  getFormattedExpenseAmount(notification: NotificationV2): string {
    const info = this.getAmountAndCurrency(notification);
    if (!info) return '—';
    const fromCurrency = info.currency;
    const toCurrency = this.currencyService.getCurrentCurrency().code;
    const converted = this.currencyService.convertAmount(info.amount, fromCurrency, toCurrency);
    return this.currencyService.formatAmount(converted);
  }

  getFormattedRemainingBudget(notification: NotificationV2): string {
    const budget = this.getRemainingBudget(notification);
    if (budget === null) return '—';
    const fromCurrency = this.getBudgetCurrency(notification);
    const toCurrency = this.currencyService.getCurrentCurrency().code;
    const converted = this.currencyService.convertAmount(budget, fromCurrency, toCurrency);
    return this.currencyService.formatAmount(converted);
  }

  // Format the message by replacing the amount with the converted version
  formatMessage(message: string, notification?: NotificationV2): string {
    if (!notification) return message;

    const info = this.getAmountAndCurrency(notification);
    if (!info) return message;

    const fromCurrency = info.currency;
    const toCurrency = this.currencyService.getCurrentCurrency().code;
    const converted = this.currencyService.convertAmount(info.amount, fromCurrency, toCurrency);
    const formattedAmount = this.currencyService.formatAmount(converted);

    // Replace the number + currency code (e.g. "31,39 USD" or "26.85 EUR")
    const regex = /(\d+(?:[.,]\d+)?)\s*[A-Z]{3}/i;
    return message.replace(regex, formattedAmount);
  }

  // ========== ACTIONS ==========

    /**
   * Navigation centralisée vers la note selon le rôle
   */
  private navigateToExpense(expenseId: number): void {
    // Déterminer le rôle principal
    if (this.authService.hasRole('EMPLOYEE')) {
      // Employé → sa propre liste avec highlight
      this.router.navigate(['/Myexpense-notes'], {
        queryParams: { highlight: expenseId, scrollTo: expenseId }
      });
    } else if (this.authService.hasRole('MANAGER')) {
      // Manager → vue manager avec highlight
      this.router.navigate(['/expense-notes'], {
        queryParams: { highlight: expenseId, scrollTo: expenseId }
      });
    } else {
      // Fallback (admin, etc.) → on évite l’erreur
      console.warn('Rôle non supporté pour la redirection', this.authService.getUserRoles());
      this.router.navigate(['/']);
    }
  }

  /**
   * Action "Voir la note" depuis le bouton dédié
   */
  viewExpense(event: Event, expenseId: number): void {
    event.stopPropagation();
    this.closePanel();
    this.navigateToExpense(expenseId);
  }

  /**
   * Clic sur toute la notification
   */
  onClick(notification: NotificationV2): void {
    const expenseId = this.getExpenseId(notification);
    if (expenseId) {
      if (!notification.read) {
        this.notificationV2.markAsRead(notification.id).subscribe();
      }
      this.closePanel();
      this.navigateToExpense(expenseId);
    } else {
      if (!notification.read) {
        this.markAsRead(notification.id, new Event('click'));
      }
      this.closePanel();
    }
  }

  markAsRead(id: string, event: Event): void {
    event.stopPropagation();
    this.notificationV2.markAsRead(id).subscribe(() => {
      this.notifications = this.notifications.map(n =>
        n.id === id ? { ...n, read: true } : n
      );
      this.updateUnreadCount();
    });
  }

  markAllAsRead(): void {
    this.notificationV2.markAllAsRead().subscribe(() => {
      this.notifications = this.notifications.map(n => ({ ...n, read: true }));
      this.updateUnreadCount();
    });
  }

  deleteNotification(id: string, event: Event): void {
    event.stopPropagation();
    this.notificationV2.deleteNotification(id).subscribe(() => {
      this.notifications = this.notifications.filter(n => n.id !== id);
      this.updateUnreadCount();
    });
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (this.showPanel) {
      const target = event.target as HTMLElement;
      if (!target.closest('.notification-bell-container') && !target.closest('.notification-panel')) {
        this.closePanel();
      }
    }
  }

  viewAllNotifications(): void {
    this.closePanel();
    this.router.navigate(['/notifications']);
  }
}