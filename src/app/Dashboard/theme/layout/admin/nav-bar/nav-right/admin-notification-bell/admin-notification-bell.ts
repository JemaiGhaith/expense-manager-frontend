import { Component, inject, OnInit, OnDestroy, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { NotificationServiceV2, NotificationV2 } from '../../../../../../../../services/notification-v2.service';
import { NgbDropdown, NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';

@Component({
  selector: 'app-admin-notification-bell',
  standalone: true,
  imports: [CommonModule, RouterModule, NgbDropdownModule],
  template: `
<div class="dropdown" ngbDropdown #dropdown="ngbDropdown" (openChange)="onDropdownOpen($event)">

  <!-- 🔔 BELL -->
  <a ngbDropdownToggle href="javascript:" class="nav-link p-0 position-relative">
    <i class="icon feather icon-bell" style="font-size: 1.2rem;"></i>
    <span class="badge bg-danger notification-badge" *ngIf="unreadCount > 0">
      <span class="badge-number">{{ unreadCount > 9 ? '9+' : unreadCount }}</span>
    </span>
  </a>

  <!-- ✅ DROPDOWN PANEL -->
  <div ngbDropdownMenu class="dropdown-menu dropdown-menu-end notification p-0 fixed-position">
    <div class="notification-panel" (click)="$event.stopPropagation()">
      <div class="notification-header">
  <h5><i class="bi bi-bell me-2"></i>Notifications</h5>
  <div class="header-actions">
    <button *ngIf="unreadCount > 0" class="btn-mark-all" (click)="markAllAsRead()">
      Tout marquer comme lu
    </button>
    <button class="btn-view-all" (click)="viewAllNotifications()">
      Voir tous
    </button>
  </div>
</div>

      <div class="notification-list">
        <div *ngIf="loading" class="empty-state">Chargement...</div>
        <div *ngIf="!loading && notifications.length === 0" class="empty-state">
          <i class="bi bi-bell-slash"></i>
          <p>Aucune notification</p>
        </div>

        <div *ngFor="let n of notifications" class="notification-item" [class.unread]="!n.read" (click)="onClick(n)">
          <div class="notification-icon">
            <i [class]="notificationV2.getIcon(n)"></i>
          </div>

          <div class="notification-content">
            <div class="notification-title">{{ n.title }}</div>
            <div class="notification-message">{{ formatMessage(n.message) }}</div>

            <div *ngIf="getExpenseId(n) !== null" class="notification-expense-info">
              <i class="bi bi-receipt"></i>
              <span class="expense-id">Note #{{ getExpenseId(n) }}</span>
              <span *ngIf="getExpenseAmount(n) !== null" class="expense-amount">
                {{ getExpenseAmount(n) | number:'1.2-2' }} €
              </span>
            </div>

            <div *ngIf="getProjectName(n) !== null" class="notification-project-info">
              <i class="bi bi-folder"></i> Projet: {{ getProjectName(n) }}
            </div>

            <div *ngIf="getRemainingBudget(n) !== null" class="notification-budget-info"
                 [class.budget-negative]="(getRemainingBudget(n) ?? 0) < 0">
              <i class="bi bi-graph-down"></i>
              Budget restant: {{ getRemainingBudget(n) | number:'1.2-2' }} €
            </div>

            <div *ngIf="getExpenseId(n) !== null" class="notification-action-link">
              <button (click)="viewExpense($event, getExpenseId(n)!, n.type)" class="btn-view-expense">
                <i class="bi bi-eye"></i> Voir la note <i class="bi bi-arrow-right"></i>
              </button>
            </div>

            <div class="notification-time">
              <i class="bi bi-clock"></i> {{ notificationV2.getTimeAgo(n.createdAt) }}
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
  </div>
</div>
  `,
styles: [`
  /* Force ALL parent containers to allow overflow */
  *:has(> .dropdown) {
    overflow: visible !important;
  }
  
  /* Your theme's specific containers */
  .navbar-nav,
  .nav-item,
  .dropdown,
  .navbar,
  .navbar-collapse,
  .header-navbar,
  .pcoded-header,
  .pcoded-navbar,
  .pcoded-main-container,
  .pcoded-wrapper,
  .pcoded-content,
  .main-body,
  .page-wrapper,
  body,
  html {
    overflow: visible !important;
    clip: auto !important;
    clip-path: none !important;
  }

  /* 🔥 CRITICAL: Fixed positioning for dropdown */
  .dropdown-menu.fixed-position {
    position: fixed !important;
    top: 60px !important;
    right: 100px !important;
    left: auto !important;
    z-index: 99999 !important;
    transform: none !important;
    overflow: visible !important;
  }

  /* Rest of your styles... */
  .notification-badge {
    position: absolute;
    top: -5px;
    right: -8px;
    background: #dc3545;
    color: white;
    border-radius: 50%;
    width: 8px;
    height: 8px;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0;
    border: 1.5px solid white;
    z-index: 10;
  }

  .badge-number {
    font-size: 0;
  }

  .notification-badge:has(.badge-number:not(:empty)) {
    width: 16px;
    height: 16px;
    font-size: 0.6rem;
  }

  .notification-badge:has(.badge-number:not(:empty)) .badge-number {
    font-size: 0.6rem;
    font-weight: 700;
    line-height: 1;
  }

  .notification-panel {
    width: 400px;
    max-height: 500px;
    background: white;
    border-radius: 12px;
    overflow: hidden;
    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.15);
  }

  .empty-state {
    padding: 40px;
    text-align: center;
    color: #999;
  }

  .notification-header {
    padding: 16px 20px;
    background: linear-gradient(135deg, #f8fafc 0%, #ffffff 100%);
    border-bottom: 1px solid #e9ecef;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .notification-header h5 {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    color: #2c3e50;
  }

  .notification-header h5 i {
    color: #de511a;
    font-size: 1.1rem;
  }

  .btn-mark-all {
    background: none;
    border: none;
    color: #de511a;
    font-size: 0.75rem;
    font-weight: 500;
    cursor: pointer;
    transition: color 0.2s ease;
  }

  .btn-mark-all:hover {
    color: #b84312;
    text-decoration: underline;
  }

  .notification-list {
    overflow-y: auto;
    max-height: 440px;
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

  .expense-id {
    font-weight: 600;
    color: #2c3e50;
  }

  .expense-amount {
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

  .notification-item:hover .notification-actions {
    opacity: 1;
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

  .notification-actions button i {
    font-size: 0.8rem;
  }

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

  /* Smooth animation */
  .dropdown-menu {
    transition: opacity 0.2s ease;
  }.btn-view-all {
  background: none;
  border: none;
  color: #0d6efd;
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
  transition: color 0.2s ease;
  margin-left: 12px;
}

.btn-view-all:hover {
  text-decoration: underline;
  color: #0a58ca;
}

`]
})
export class AdminNotificationBellComponent implements OnInit, OnDestroy {
  notificationV2 = inject(NotificationServiceV2);
  private router = inject(Router);
  @ViewChild('dropdown') dropdown!: NgbDropdown;

  notifications: NotificationV2[] = [];
  unreadCount = 0;
  loading = false;
  isOpen = false;
  private sub!: Subscription;

  ngOnInit(): void {
    this.loadNotifications();
    this.updateUnreadCount();

    this.sub = this.notificationV2.newNotification$.subscribe(n => {
      this.notifications = [n, ...this.notifications];
      this.updateUnreadCount();
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  onDropdownOpen(isOpen: boolean): void {
    this.isOpen = isOpen;
  }

  // ... ALL your existing methods unchanged ...
  loadNotifications() {
    this.loading = true;
    this.notificationV2.getUserNotifications(20).subscribe({
      next: (res) => {
        this.notifications = res;
        this.loading = false;
      },
      error: () => this.loading = false
    });
  }

  updateUnreadCount() {
    this.notificationV2.getUnreadCount()
      .subscribe(c => this.unreadCount = c);
  }

  markAsRead(id: string, e: Event) {
    e.stopPropagation();
    this.notificationV2.markAsRead(id).subscribe(() => {
      this.notifications = this.notifications.map(n =>
        n.id === id ? { ...n, read: true } : n
      );
      this.updateUnreadCount();
    });
  }

  markAllAsRead() {
    this.notificationV2.markAllAsRead().subscribe(() => {
      this.notifications = this.notifications.map(n => ({ ...n, read: true }));
      this.updateUnreadCount();
    });
  }

  deleteNotification(id: string, e: Event) {
    e.stopPropagation();
    this.notificationV2.deleteNotification(id).subscribe(() => {
      this.notifications = this.notifications.filter(n => n.id !== id);
      this.updateUnreadCount();
    });
  }

  formatMessage(msg: string) {
    return msg;
  }

  onClick(n: NotificationV2) {
    const expenseId = this.getExpenseId(n);
    if (expenseId) {
      if (!n.read) {
        this.notificationV2.markAsRead(n.id).subscribe();
      }
      
      if (n.type === 'EXPENSE_REJECTED') {
        this.router.navigate(['/dashboard/note-archive'], { 
          queryParams: { highlight: expenseId }
        });
      } else {
        this.router.navigate(['/dashboard/validated-notes'], { 
          queryParams: { highlight: expenseId }
        });
      }
    }
  }

  getExpenseId(notification: NotificationV2): number | null {
    return notification.data?.expenseId || null;
  }

  getExpenseAmount(notification: NotificationV2): number | null {
    return notification.data?.amount || null;
  }

  getProjectName(notification: NotificationV2): string | null {
    return notification.data?.projectName || null;
  }

  getRemainingBudget(notification: NotificationV2): number | null {
    return notification.data?.remainingBudget || null;
  }

  viewExpense(event: Event, expenseId: number, notificationType?: string): void {
    event.stopPropagation();
    
    if (notificationType === 'EXPENSE_REJECTED') {
      this.router.navigate(['/dashboard/note-archive'], { 
        queryParams: { highlight: expenseId }
      });
    } else {
      this.router.navigate(['/dashboard/validated-notes'], { 
        queryParams: { highlight: expenseId }
      });
    }
  }
  viewAllNotifications(): void {
  this.dropdown?.close();
  this.router.navigate(['/dashboard/notifications']);  // ← ajout de /dashboard
}
}