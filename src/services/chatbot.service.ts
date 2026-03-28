// services/chatbot.service.ts
import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError, BehaviorSubject, lastValueFrom } from 'rxjs';
import { catchError, retry, tap } from 'rxjs/operators';

export interface ChatMessage {
  type: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  intent?: string;
  id?: string;
}

export interface ChatRequest {
  question: string;
  userId: string;
  userRole: string;
  sessionId?: string;
}

export interface ChatResponse {
  answer: string;
  sessionId: string;
  timestamp: string;
  quickReplies?: Array<{
    text: string;
    payload: string;
    icon?: string;
  }>;
  responseType?: string;
  intent?: string;
  processingTimeMs?: number;
}

export interface ChatSession {
  sessionToken: string;
  userId: string;
  userRole: string;
  status: string;
  createdAt: string;
  lastActivity: string;
}

@Injectable({
  providedIn: 'root'
})
export class ChatbotService {
  private readonly GATEWAY_URL = 'http://localhost:8888';
  private readonly BASE_URL = `${this.GATEWAY_URL}/api/chatbot`;

  // Session management
  private currentSessionSubject = new BehaviorSubject<ChatSession | null>(null);
  public currentSession$ = this.currentSessionSubject.asObservable();
  
  // Messages management
  private messagesSubject = new BehaviorSubject<ChatMessage[]>([]);
  public messages$ = this.messagesSubject.asObservable();
  
  private sessionStorageKey = 'chatbot_session_token';
  private sessionExpiryTimer: any;
  private isLoadingHistory = false;
  private pendingMessageId: string | null = null;

  constructor(private http: HttpClient) {
    this.initializeSession();
  }

  private getToken(): string {
    const token = localStorage.getItem('kc_token') || 
                  localStorage.getItem('token') || 
                  localStorage.getItem('access_token') || 
                  '';
    return token;
  }

  private getHeaders(): { headers: HttpHeaders } {
    const token = this.getToken();
    
    let headers = new HttpHeaders({
      'Content-Type': 'application/json'
    });
    
    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }
    
    return { headers };
  }

  private async initializeSession(): Promise<void> {
    const savedSessionToken = localStorage.getItem(this.sessionStorageKey);
    
    if (savedSessionToken) {
      try {
        const isValid = await lastValueFrom(this.validateSession(savedSessionToken));
        
        if (isValid) {
          console.log('✅ Restored existing session:', savedSessionToken);
          this.currentSessionSubject.next({
            sessionToken: savedSessionToken,
            userId: this.getUserId(),
            userRole: this.getUserRole(),
            status: 'ACTIVE',
            createdAt: new Date().toISOString(),
            lastActivity: new Date().toISOString()
          });
          this.startSessionExpiryTimer();
          // Load session history
          await this.loadSessionHistory(savedSessionToken);
          return;
        } else {
          console.log('⚠️ Session expired, creating new one');
          localStorage.removeItem(this.sessionStorageKey);
        }
      } catch (error) {
        console.log('⚠️ Session validation failed, creating new one');
        localStorage.removeItem(this.sessionStorageKey);
      }
    }
    
    await this.createNewSession();
  }

  async loadSessionHistory(sessionToken: string, limit: number = 50): Promise<void> {
    if (this.isLoadingHistory) {
      console.log('Already loading history, skipping...');
      return;
    }
    
    this.isLoadingHistory = true;
    
    console.log('📜 Loading session history for:', sessionToken);
    
    try {
      const history = await lastValueFrom(
        this.http.get<any[]>(
          `${this.BASE_URL}/sessions/${sessionToken}/history?limit=${limit}`,
          this.getHeaders()
        )
      );
      
      console.log(`📜 Loaded ${history.length} messages from session history`);
      
      const messages: ChatMessage[] = history
        .map(msg => ({
          type: msg.isUser ? 'user' as const : 'assistant' as const,
          content: msg.messageText,
          timestamp: new Date(msg.createdAt),
          intent: msg.intent,
          id: msg.id || `${msg.createdAt}_${Math.random()}`
        }))
        .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
      
      const currentMessages = this.messagesSubject.value;
      if (currentMessages.length === messages.length && 
          currentMessages.length > 0 && 
          currentMessages[currentMessages.length - 1]?.id === messages[messages.length - 1]?.id) {
        console.log('Messages already loaded, skipping duplicate update');
        this.isLoadingHistory = false;
        return;
      }
      
      this.messagesSubject.next(messages);
      console.log('📜 Messages emitted, total:', messages.length);
    } catch (err) {
      console.error('Error loading session history:', err);
    } finally {
      this.isLoadingHistory = false;
    }
  }

  addMessage(message: ChatMessage): void {
    const currentMessages = this.messagesSubject.value;
    const messageWithId = {
      ...message,
      id: message.id || `${Date.now()}_${Math.random()}`
    };
    
    this.messagesSubject.next([...currentMessages, messageWithId]);
    console.log('➕ Message added locally, total:', this.messagesSubject.value.length);
  }

  clearMessages(): void {
    this.messagesSubject.next([]);
  }

  async createNewSession(): Promise<ChatSession> {
    const userId = this.getUserId();
    const userRole = this.getUserRole();
    
    console.log('Creating new session for user:', userId, 'role:', userRole);
    
    try {
      const session = await lastValueFrom(
        this.http.post<ChatSession>(
          `${this.BASE_URL}/sessions`,
          { userId, userRole },
          this.getHeaders()
        ).pipe(
          tap(session => {
            localStorage.setItem(this.sessionStorageKey, session.sessionToken);
            this.currentSessionSubject.next(session);
            this.startSessionExpiryTimer();
            console.log('✅ New session created:', session.sessionToken);
            this.loadSessionHistory(session.sessionToken);
          }),
          catchError(this.handleError)
        )
      );
      return session;
    } catch (error) {
      console.error('Failed to create session:', error);
      throw error;
    }
  }

  validateSession(sessionToken: string): Observable<boolean> {
    return this.http.get<boolean>(
      `${this.BASE_URL}/sessions/${sessionToken}/validate`,
      this.getHeaders()
    ).pipe(
      catchError(() => {
        return throwError(() => new Error('Session validation failed'));
      })
    );
  }

  updateSessionContext(currentPage: string, metadata?: any): void {
    const session = this.currentSessionSubject.value;
    if (!session) return;
    
    this.http.patch(
      `${this.BASE_URL}/sessions/${session.sessionToken}/context`,
      {
        currentPage: currentPage,
        lastAction: 'page_navigation',
        metadata: { ...metadata, timestamp: new Date().toISOString() }
      },
      this.getHeaders()
    ).subscribe({
      next: () => console.log('✅ Session context updated:', currentPage),
      error: (err) => console.error('Error updating context:', err)
    });
  }

  private startSessionExpiryTimer(): void {
    if (this.sessionExpiryTimer) {
      clearInterval(this.sessionExpiryTimer);
    }
    
    this.sessionExpiryTimer = setInterval(() => {
      const session = this.currentSessionSubject.value;
      if (session) {
        this.extendSession(session.sessionToken);
      }
    }, 25000);
  }

  private extendSession(sessionToken: string): void {
    this.http.post(
      `${this.BASE_URL}/sessions/${sessionToken}/heartbeat`,
      {},
      this.getHeaders()
    ).subscribe({
      next: () => console.log('❤️ Session heartbeat sent'),
      error: (err) => console.error('Heartbeat error:', err)
    });
  }

  private getUserId(): string {
    const storedUserId = localStorage.getItem('employeeId');
    if (storedUserId) return storedUserId;
    
    const token = this.getToken();
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        return payload.sub || payload.userId || payload.employeeId || 'unknown';
      } catch (e) {
        console.error('Error parsing user ID from token:', e);
      }
    }
    
    return 'unknown';
  }

  private getUserRole(): string {
    const token = this.getToken();
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        const roles = payload.realm_access?.roles || payload.roles || [];
        
        if (roles.includes('ADMIN')) return 'ADMIN';
        if (roles.includes('MANAGER')) return 'MANAGER';
        if (roles.includes('EMPLOYEE')) return 'EMPLOYEE';
      } catch (e) {
        console.error('Error parsing role from token:', e);
      }
    }
    
    return 'EMPLOYEE';
  }

  /**
   * Send message - NO TIMEOUT, waits as long as needed
   */
  sendMessage(question: string, userId: string, userRole: string): Observable<ChatResponse> {
    const session = this.currentSessionSubject.value;
    
    if (!session) {
      console.log('No active session, creating one...');
      return new Observable(observer => {
        this.createNewSession().then(newSession => {
          const request: ChatRequest = {
            question: question,
            userId: userId,
            userRole: userRole,
            sessionId: newSession.sessionToken
          };
          
          this.http.post<ChatResponse>(
            `${this.BASE_URL}/ask`,
            request,
            this.getHeaders()
          ).pipe(
            tap(async (response) => {
              if (response.sessionId) {
                this.updateSessionContext('chat', { lastQuestion: question });
                setTimeout(async () => {
                  await this.loadSessionHistory(response.sessionId);
                }, 500);
              }
            }),
            catchError(this.handleError)
          ).subscribe({
            next: (response) => observer.next(response),
            error: (err) => observer.error(err),
            complete: () => observer.complete()
          });
        }).catch(err => observer.error(err));
      });
    }
    
    const request: ChatRequest = {
      question: question,
      userId: userId,
      userRole: userRole,
      sessionId: session.sessionToken
    };

    console.log('📤 Sending message with session:', session.sessionToken);
    console.log('⏳ Waiting for response from smart chatbot (no timeout)...');

    return this.http.post<ChatResponse>(
      `${this.BASE_URL}/ask`,
      request,
      this.getHeaders()
    ).pipe(
      tap(async (response) => {
        console.log('📥 Received response with session:', response.sessionId);
        
        setTimeout(async () => {
          await this.loadSessionHistory(session.sessionToken);
        }, 500);
        
        if (response.sessionId && response.sessionId !== session.sessionToken) {
          localStorage.setItem(this.sessionStorageKey, response.sessionId);
          const updatedSession = { ...session, sessionToken: response.sessionId };
          this.currentSessionSubject.next(updatedSession);
        }
      }),
      catchError(this.handleError)
    );
  }

  getCurrentSession(): ChatSession | null {
    return this.currentSessionSubject.value;
  }

  closeSession(): void {
    const session = this.currentSessionSubject.value;
    if (session) {
      this.http.delete(
        `${this.BASE_URL}/sessions/${session.sessionToken}`,
        this.getHeaders()
      ).subscribe({
        next: () => console.log('✅ Session closed'),
        error: (err) => console.error('Error closing session:', err)
      });
    }
    
    if (this.sessionExpiryTimer) {
      clearInterval(this.sessionExpiryTimer);
    }
    
    localStorage.removeItem(this.sessionStorageKey);
    this.currentSessionSubject.next(null);
    this.clearMessages();
  }

  getHealth(): Observable<any> {
    return this.http.get(`${this.BASE_URL}/health`, this.getHeaders()).pipe(
      catchError(this.handleError)
    );
  }
  
  getChatbotStatus(): Observable<any> {
    return this.http.get(`${this.BASE_URL}/stats`, this.getHeaders()).pipe(
      catchError(this.handleError)
    );
  }

  getCurrentMessages(): ChatMessage[] {
    return this.messagesSubject.value;
  }

  setMessages(messages: ChatMessage[]): void {
    this.messagesSubject.next(messages);
  }

  clearAllSessionData(): void {
    console.log('🧹 Clearing all chatbot session data');
    
    if (this.sessionExpiryTimer) {
      clearInterval(this.sessionExpiryTimer);
      this.sessionExpiryTimer = null;
    }
    
    this.clearMessages();
    this.currentSessionSubject.next(null);
    localStorage.removeItem(this.sessionStorageKey);
    this.isLoadingHistory = false;
    this.pendingMessageId = null;
  }

  private handleError(error: HttpErrorResponse) {
    console.error('Chatbot Service Error:', error);
    
    let errorMessage = 'An error occurred';
    if (error.error instanceof ErrorEvent) {
      errorMessage = error.error.message;
    } else {
      errorMessage = `Error Code: ${error.status}\nMessage: ${error.message}`;
    }
    
    if (error.status === 401) {
      errorMessage = '🔒 Session expired. Please refresh the page to reconnect.';
    }
    
    return throwError(() => new Error(errorMessage));
  }
}