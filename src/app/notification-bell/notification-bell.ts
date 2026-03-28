// src/app/components/notification-bell/notification-bell.component.ts
import { Component, inject, OnInit, OnDestroy, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';
import { NotificationServiceV2, NotificationV2 } from '../../services/notification-v2.service';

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
        <button *ngIf="unreadCount > 0" class="btn-mark-all" (click)="markAllAsRead()">
          Tout marquer comme lu
        </button>
        <button class="btn-close" (click)="closePanel()"><i class="bi bi-x-lg"></i></button>
      </div>
      
      <div class="notification-list">
        <div *ngIf="loading" class="empty-state">Chargement...</div>
        <div *ngIf="!loading && notifications.length === 0" class="empty-state">
          <i class="bi bi-bell-slash"></i><p>Aucune notification</p>
        </div>
        
        <div *ngFor="let n of notifications" class="notification-item" [class.unread]="!n.read" (click)="onClick(n)">
          <div class="notification-icon"><i [class]="notificationV2.getIcon(n)"></i></div>
          <div class="notification-content">
            <div class="notification-title">{{ n.title }}</div>
            <div class="notification-message">{{ n.message }}</div>
            <div class="notification-time">{{ notificationV2.getTimeAgo(n.createdAt) }}</div>
          </div>
          <div class="notification-actions">
            <button *ngIf="!n.read" (click)="markAsRead(n.id, $event)"><i class="bi bi-check2"></i></button>
            <button (click)="deleteNotification(n.id, $event)"><i class="bi bi-trash3"></i></button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .notification-bell-container { position: relative; cursor: pointer; padding: 8px; border-radius: 50%; }
    .notification-bell-container:hover { background: rgba(102,126,234,0.1); }
    .notification-bell { font-size: 1.5rem; color: #6c757d; }
    .notification-bell-container:hover .notification-bell { color: #667eea; }
    .notification-badge { position: absolute; top: 0; right: 0; background: #dc3545; color: white; border-radius: 50%; padding: 2px 6px; font-size: 10px; min-width: 18px; text-align: center; }
    .notification-panel { position: absolute; top: 50px; right: 0; width: 380px; max-height: 500px; background: white; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.15); z-index: 1050; overflow: hidden; }
    .notification-header { padding: 15px 20px; border-bottom: 1px solid #eee; display: flex; justify-content: space-between; align-items: center; }
    .notification-header h5 { margin: 0; font-size: 1rem; }
    .btn-mark-all { background: none; border: none; color: #667eea; font-size: 12px; cursor: pointer; }
    .btn-close { background: none; border: none; font-size: 14px; cursor: pointer; color: #999; }
    .notification-list { overflow-y: auto; max-height: 450px; }
    .empty-state { text-align: center; padding: 40px; color: #999; }
    .notification-item { display: flex; padding: 15px 20px; border-bottom: 1px solid #f0f0f0; cursor: pointer; position: relative; }
    .notification-item:hover { background: #f8f9fa; }
    .notification-item.unread { background: #f0f7ff; }
    .notification-item.unread::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: #667eea; }
    .notification-icon { margin-right: 12px; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: rgba(102,126,234,0.1); }
    .notification-content { flex: 1; }
    .notification-title { font-size: 14px; font-weight: 500; margin-bottom: 4px; }
    .notification-message { font-size: 12px; color: #666; margin-bottom: 4px; }
    .notification-time { font-size: 11px; color: #999; }
    .notification-actions { display: flex; gap: 8px; opacity: 0; transition: opacity 0.2s; }
    .notification-item:hover .notification-actions { opacity: 1; }
    .notification-actions button { background: none; border: none; cursor: pointer; padding: 4px; border-radius: 4px; }
    .notification-actions button:first-child { color: #28a745; }
    .notification-actions button:last-child { color: #dc3545; }
    @media (max-width: 576px) { .notification-panel { position: fixed; top: 60px; right: 10px; left: 10px; width: auto; } }
  `]
})
export class NotificationBellComponent implements OnInit, OnDestroy {
  notificationV2 = inject(NotificationServiceV2);
  
  notifications: NotificationV2[] = [];
  unreadCount: number = 0;
  showPanel: boolean = false;
  loading: boolean = false;
  private subscription: Subscription | null = null;
  
  ngOnInit(): void {
    this.loadNotifications();
    this.updateUnreadCount();
    this.subscription = this.notificationV2.newNotification$.subscribe(n => {
      this.notifications = [n, ...this.notifications];
      this.updateUnreadCount();
    });
    this.notificationV2.requestNotificationPermission();
  }
  
  ngOnDestroy(): void { this.subscription?.unsubscribe(); }
  
  loadNotifications(): void {
    this.loading = true;
    this.notificationV2.getUserNotifications(20).subscribe({
      next: (n) => { this.notifications = n; this.loading = false; },
      error: () => this.loading = false
    });
  }
  
  updateUnreadCount(): void {
    this.notificationV2.getUnreadCount().subscribe(c => this.unreadCount = c);
  }
  
  togglePanel(): void { this.showPanel = !this.showPanel; if (this.showPanel) this.loadNotifications(); }
  closePanel(): void { this.showPanel = false; }
  
  markAsRead(id: string, event: Event): void {
    event.stopPropagation();
    this.notificationV2.markAsRead(id).subscribe(() => {
      this.notifications = this.notifications.map(n => n.id === id ? { ...n, read: true } : n);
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
  
  onClick(notification: NotificationV2): void {
    if (!notification.read) this.markAsRead(notification.id, new Event('click'));
    this.closePanel();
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
}