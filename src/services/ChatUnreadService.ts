import { Injectable } from '@angular/core';
import { BehaviorSubject, forkJoin, of } from 'rxjs';
import { map, switchMap, catchError } from 'rxjs/operators';
import { ExpenseApiService } from './expense-api.service'; // adapte le chemin
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class ChatUnreadService {
  private unreadCountSubject = new BehaviorSubject<number>(0);
  public unreadCount$ = this.unreadCountSubject.asObservable();

  constructor(
    private expenseApi: ExpenseApiService,
    private authService: AuthService
  ) {}

  // Charge les conversations et met à jour le compteur (identique à ChatPanelComponent)
  loadUnreadCount(): void {
    this.expenseApi.getAllExpenseNotes().pipe(
      map(notes => notes.filter(note => note.id != null)),
      switchMap(notes => forkJoin(
        notes.map(note =>
          this.expenseApi.getInternalHistory(note.id!).pipe(
            map(history => ({ note, history })),
            catchError(() => of({ note, history: [] }))
          )
        )
      ))
    ).subscribe({
      next: (results) => {
        let unreadCount = 0;
        for (const { note, history } of results) {
          if (history.length === 0) continue;
          const lastMessage = history.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
          const lastViewed = this.getLastViewed(note.id!);
          let hasNewMessage = false;
          if (lastViewed) {
            hasNewMessage = new Date(lastMessage.createdAt) > lastViewed;
          } else {
            hasNewMessage = true;
          }
          if (hasNewMessage) unreadCount++;
        }
        this.setUnreadCount(unreadCount);
      },
      error: (err) => {
        console.error('Erreur chargement non lus', err);
        this.setUnreadCount(0);
      }
    });
  }

  private getLastViewed(noteId: number): Date | null {
    const key = `chat_last_viewed_${noteId}`;
    const value = localStorage.getItem(key);
    return value ? new Date(value) : null;
  }

  setUnreadCount(count: number) {
    this.unreadCountSubject.next(count);
  }

  increment() {
    this.unreadCountSubject.next(this.unreadCountSubject.value + 1);
  }

  decrement() {
    this.unreadCountSubject.next(Math.max(0, this.unreadCountSubject.value - 1));
  }
}