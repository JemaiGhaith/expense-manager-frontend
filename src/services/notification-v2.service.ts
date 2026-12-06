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
  
  private apiUrl = 'http://localhost:8888/api/notifications';
  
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
  
  private getAuthHeaders(): HttpHeaders {
    const token = localStorage.getItem('kc_token');
    
    let headers = new HttpHeaders({
      'Content-Type': 'application/json'
    });
    
    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }
    
    return headers;
  }
  
  private getUserId(): string | null {
    return this.authService.getEmployeeId();
  }
  
  private getSSEUrl(): string {
    const userId = this.getUserId();
    const token = localStorage.getItem('kc_token');
    
    let url = `${this.apiUrl}/stream?userId=${userId}`;
    
    if (token) {
      url += `&token=${encodeURIComponent(token)}`;
    }
    
    return url;
  }
  
  loadInitialNotifications(): void {
    const userId = this.getUserId();
    if (!userId) {
      console.warn('⚠️ [NotificationV2] No userId, cannot load notifications');
      return;
    }
    
    const headers = this.getAuthHeaders();
    console.log('📬 [V2] Loading notifications...');
    
    // ✅ CORRECTION: userId as query param
    this.http.get<NotificationV2[]>(`${this.apiUrl}?userId=${userId}&limit=50`, { headers }).subscribe({
      next: (notifications) => {
        this.notifications.set(notifications);
        console.log('📬 [V2] Loaded', notifications.length, 'notifications');
      },
      error: (error) => {
        console.error('❌ [V2] Failed to load notifications:', error);
      }
    });
  }
  
  private connectToSSE(): void {
    const userId = this.getUserId();
    if (!userId) {
      console.warn('⚠️ [V2] No userId, cannot connect to SSE');
      return;
    }
    
    if (this.eventSource) this.eventSource.close();
    
    try {
      const sseUrl = this.getSSEUrl();
      console.log('📡 [V2] Connecting to SSE:', sseUrl);
      
      this.eventSource = new EventSource(sseUrl);
      
      this.eventSource.addEventListener('notification', (event: any) => {
        try {
          const notification = JSON.parse(event.data);
          this.notifications.update(current => [notification, ...current]);
          this.newNotificationSubject.next(notification);
          this.showBrowserNotification(notification);
          console.log('🔔 [V2] New notification:', notification.title);
        } catch (error) {
          console.error('❌ [V2] Failed to parse notification:', error);
        }
      });
      
      this.eventSource.onerror = (error) => {
        console.error('❌ [V2] SSE error:', error);
        this.eventSource?.close();
        setTimeout(() => this.connectToSSE(), 5000);
      };
    } catch (error) {
      console.error('❌ [V2] Failed to create EventSource:', error);
      setTimeout(() => this.connectToSSE(), 5000);
    }
  }
  
  createNotification(request: CreateNotificationRequestV2): Observable<NotificationV2> {
    const headers = this.getAuthHeaders();
    return this.http.post<NotificationV2>(`${this.apiUrl}`, request, { headers });
  }
  
  getUserNotifications(limit: number = 50): Observable<NotificationV2[]> {
    const userId = this.getUserId();
    if (!userId) return of([]);
    
    const headers = this.getAuthHeaders();
    // ✅ CORRECTION: userId as query param
    return this.http.get<NotificationV2[]>(`${this.apiUrl}?userId=${userId}&limit=${limit}`, { headers });
  }
  
  getUnreadCount(): Observable<number> {
    const userId = this.getUserId();
    if (!userId) return of(0);
    
    const headers = this.getAuthHeaders();
    // ✅ CORRECTION: userId as query param
    return this.http.get<{count: number}>(`${this.apiUrl}/unread-count?userId=${userId}`, { headers })
      .pipe(map(r => r.count), catchError(() => of(0)));
  }
  
  markAsRead(notificationId: string): Observable<void> {
    const userId = this.getUserId();
    if (!userId) return of(void 0);
    
    const headers = this.getAuthHeaders();
    // ✅ CORRECTION: userId as query param
    return this.http.patch<void>(`${this.apiUrl}/${notificationId}/read?userId=${userId}`, {}, { headers })
      .pipe(map(() => {
        this.notifications.update(current =>
          current.map(n => n.id === notificationId ? { ...n, read: true } : n)
        );
      }));
  }
  
  markAllAsRead(): Observable<void> {
    const userId = this.getUserId();
    if (!userId) return of(void 0);
    
    const headers = this.getAuthHeaders();
    // ✅ CORRECTION: userId as query param
    return this.http.patch<void>(`${this.apiUrl}/read-all?userId=${userId}`, {}, { headers })
      .pipe(map(() => {
        this.notifications.update(current => current.map(n => ({ ...n, read: true })));
      }));
  }
  
  deleteNotification(notificationId: string): Observable<void> {
    const userId = this.getUserId();
    if (!userId) return of(void 0);
    
    const headers = this.getAuthHeaders();
    // ✅ CORRECTION: userId as query param
    return this.http.delete<void>(`${this.apiUrl}/${notificationId}?userId=${userId}`, { headers })
      .pipe(map(() => {
        this.notifications.update(current => current.filter(n => n.id !== notificationId));
      }));
  }
  
  // ✅ NOUVELLE MÉTHODE: Obtenir l'ID de la note
  getExpenseId(notification: NotificationV2): number | null {
    return notification.data?.expenseId || null;
  }
  
  // ✅ NOUVELLE MÉTHODE: Obtenir le lien vers la note
  getExpenseLink(notification: NotificationV2): string | null {
    const expenseId = this.getExpenseId(notification);
    return expenseId ? `/manager/expenses/${expenseId}` : null;
  }
  
  testNotification(): Observable<NotificationV2> {
    const userId = this.getUserId();
    const userEmail = this.getUserEmail();
    if (!userId) throw new Error('User not authenticated');
    
    return this.createNotification({
      userId: userId,
      userEmail: userEmail,
      type: 'SYSTEM_ALERT',
      title: '🧪 Test Notification V2',
      message: 'This is a test from the new notification system!',
      priority: 'HIGH',
      sendEmail: false,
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
  
  private getUserEmail(): string {
    try {
      const profile = this.authService['userProfile'];
      if (profile?.email) return profile.email;
      const tokenParsed = this.authService['keycloak']?.tokenParsed;
      if (tokenParsed?.['email']) return tokenParsed['email'];
      const employeeId = this.getUserId();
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
    'EXPENSE_CREATED': 'bi-plus-circle-fill text-success',
    'EXPENSE_APPROVED': 'bi-check-circle-fill text-success',
    'EXPENSE_REJECTED': 'bi-x-circle-fill text-danger',
    'EXPENSE_REIMBURSED': 'bi-cash-stack text-info',
    'EXPENSE_PENDING': 'bi-clock-fill text-warning',
    'DOCUMENTS_MISSING': 'bi-file-earmark-excel-fill text-danger',
    'SYSTEM_ALERT': 'bi-exclamation-triangle-fill text-warning',
    'BUDGET_LIMIT_EXCEEDED': 'bi-graph-up text-warning',
    'CATEGORY_LIMIT_EXCEEDED': 'bi-bar-chart-steps text-warning',
    'NOTES_READY_FOR_REIMBURSEMENT': 'bi-inbox-fill text-info',
    'EXPENSE_VALIDATED_BY_MANAGER': 'bi-check2-all text-success',
    'EXPENSE_VALIDATED_BY_ADMIN': 'bi-check2-square text-primary',
    'INTERNAL_NOTE_ADDED': 'bi-chat-text-fill text-secondary'   // ← AJOUT
  };
  return icons[notification.type] || 'bi-bell-fill text-primary';
}
}