// src/app/services/notification-v2.service.ts
import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, map, catchError, of, Subject } from 'rxjs';
import { AuthService } from './auth.service';

export interface NotificationV2 {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  data: any;
  read: boolean;
  priority: string;
  status: string;
  createdAt: string;
}

export interface CreateNotificationRequestV2 {
  userId: string;
  userEmail: string;
  type: string;
  title: string;
  message: string;
  data?: any;
  priority?: string;
  sourceService?: string;
  sourceEntityId?: string;
  sourceEntityType?: string;
  expiresInHours?: number;
  sendEmail?: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class NotificationServiceV2 {
  private http = inject(HttpClient);
  private authService = inject(AuthService);
  
  private apiUrl = 'http://localhost:8087/api/notifications';
  
  private eventSource: EventSource | null = null; 
  private newNotificationSubject = new Subject<NotificationV2>();
  private notifications = signal<NotificationV2[]>([]);
  
  unreadCount = computed(() => this.notifications().filter(n => !n.read).length);
  allNotifications = computed(() => this.notifications());
  newNotification$ = this.newNotificationSubject.asObservable();
  
  constructor() {
    setTimeout(() => {
      this.loadInitialNotifications();
      this.connectToSSE();
    }, 2000);
  }
  
  loadInitialNotifications(): void {
    const userId = this.authService.getEmployeeId();
    if (!userId) return;
    
    this.http.get<NotificationV2[]>(`${this.apiUrl}?limit=50`, {
      headers: this.getHeaders()
    }).subscribe({
      next: (notifications) => {
        this.notifications.set(notifications);
        console.log('📬 [V2] Loaded', notifications.length, 'notifications');
      },
      error: (error) => console.error('Failed to load V2 notifications:', error)
    });
  }
  
  private connectToSSE(): void {
    const userId = this.authService.getEmployeeId();
    if (!userId) return;
    
    if (this.eventSource) this.eventSource.close();
    
    try {
      this.eventSource = new EventSource(`${this.apiUrl}/stream?userId=${userId}`);
      
      this.eventSource.addEventListener('notification', (event: any) => {
        const notification = JSON.parse(event.data);
        this.notifications.update(current => [notification, ...current]);
        this.newNotificationSubject.next(notification);
        this.showBrowserNotification(notification);
      });
      
      this.eventSource.onerror = () => {
        this.eventSource?.close();
        setTimeout(() => this.connectToSSE(), 5000);
      };
    } catch (error) {
      setTimeout(() => this.connectToSSE(), 5000);
    }
  }
  
  createNotification(request: CreateNotificationRequestV2): Observable<NotificationV2> {
    return this.http.post<NotificationV2>(`${this.apiUrl}`, request, {
      headers: this.getHeaders()
    });
  }
  
  getUserNotifications(limit: number = 50): Observable<NotificationV2[]> {
    const userId = this.authService.getEmployeeId();
    if (!userId) return of([]);
    return this.http.get<NotificationV2[]>(`${this.apiUrl}?limit=${limit}`, {
      headers: this.getHeaders()
    });
  }
  
  getUnreadCount(): Observable<number> {
    const userId = this.authService.getEmployeeId();
    if (!userId) return of(0);
    return this.http.get<{count: number}>(`${this.apiUrl}/unread-count`, {
      headers: this.getHeaders()
    }).pipe(map(r => r.count), catchError(() => of(0)));
  }
  
  markAsRead(notificationId: string): Observable<void> {
    return this.http.patch<void>(`${this.apiUrl}/${notificationId}/read`, {}, {
      headers: this.getHeaders()
    }).pipe(map(() => {
      this.notifications.update(current =>
        current.map(n => n.id === notificationId ? { ...n, read: true } : n)
      );
    }));
  }
  
  markAllAsRead(): Observable<void> {
    return this.http.patch<void>(`${this.apiUrl}/read-all`, {}, {
      headers: this.getHeaders()
    }).pipe(map(() => {
      this.notifications.update(current => current.map(n => ({ ...n, read: true })));
    }));
  }
  
  deleteNotification(notificationId: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${notificationId}`, {
      headers: this.getHeaders()
    }).pipe(map(() => {
      this.notifications.update(current => current.filter(n => n.id !== notificationId));
    }));
  }
  
  testNotification(): Observable<NotificationV2> {
    const userId = this.authService.getEmployeeId();
    const userEmail = this.getUserEmail();
    if (!userId) throw new Error('User not authenticated');
    
    return this.createNotification({
      userId: userId,
      userEmail: userEmail,
      type: 'SYSTEM_ALERT',
      title: '🧪 Test Notification V2',
      message: 'This is a test from the new notification system!',
      priority: 'HIGH',
      sendEmail: true,
      data: { test: true, timestamp: new Date().toISOString() }
    });
  }
  
  private showBrowserNotification(notification: NotificationV2): void {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(notification.title, {
        body: notification.message,
        icon: '/assets/icons/notification.png',
        tag: notification.id
      });
    }
  }
  
  requestNotificationPermission(): void {
    if ('Notification' in window && Notification.permission !== 'denied') {
      Notification.requestPermission();
    }
  }
  
  private getHeaders(): HttpHeaders {
    const userId = this.authService.getEmployeeId();
    return new HttpHeaders({ 'X-User-Id': userId || '', 'Content-Type': 'application/json' });
  }
  
  private getUserEmail(): string {
    try {
      const profile = this.authService['userProfile'];
      if (profile?.email) return profile.email;
      const tokenParsed = this.authService['keycloak']?.tokenParsed;
      if (tokenParsed?.['email']) return tokenParsed['email'];
      const employeeId = this.authService.getEmployeeId();
      return employeeId ? `${employeeId}@coralio.com` : 'user@coralio.com';
    } catch { return 'user@coralio.com'; }
  }
  
  getTimeAgo(createdAt: string): string {
    const date = new Date(createdAt);
    const diffMs = Date.now() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);
    
    if (diffMins < 1) return 'À l\'instant';
    if (diffMins < 60) return `Il y a ${diffMins} min`;
    if (diffHours < 24) return `Il y a ${diffHours} h`;
    if (diffDays === 1) return 'Hier';
    if (diffDays < 7) return `Il y a ${diffDays} jours`;
    if (diffDays < 30) return `Il y a ${Math.floor(diffDays / 7)} semaines`;
    return date.toLocaleDateString('fr-FR');
  }
  
  getIcon(notification: NotificationV2): string {
    const icons: Record<string, string> = {
      'EXPENSE_APPROVED': 'bi-check-circle-fill text-success',
      'EXPENSE_REJECTED': 'bi-x-circle-fill text-danger',
      'EXPENSE_REIMBURSED': 'bi-cash-stack text-info',
      'EXPENSE_PENDING': 'bi-clock-fill text-warning',
      'DOCUMENTS_MISSING': 'bi-file-earmark-excel-fill text-danger'
    };
    return icons[notification.type] || 'bi-bell-fill text-primary';
  }
}