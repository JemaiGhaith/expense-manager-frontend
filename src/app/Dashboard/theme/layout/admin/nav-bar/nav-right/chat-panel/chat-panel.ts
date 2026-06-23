import { Component, output, OnInit, OnDestroy, ChangeDetectorRef, AfterViewChecked, inject } from '@angular/core';
import { Subscription, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SharedModule } from '../../../../../shared/shared.module';
import { ExpenseApiService } from '../../../../../../../../services/expense-api.service';
import { AuthService } from '../../../../../../../../services/auth.service';
import { ChatUnreadService } from '../../../../../../../../services/ChatUnreadService';

interface ConversationItem {
  managerName: string;
  noteId: number;
  noteTitle: string;
  lastMessageDate: Date;
  hasNewMessage: boolean;
}

@Component({
  selector: 'app-chat-panel',
  standalone: true,
  imports: [SharedModule, CommonModule, FormsModule],
  templateUrl: './chat-panel.html',
  styleUrls: ['./chat-panel.scss']
})
export class ChatPanelComponent implements OnInit, OnDestroy, AfterViewChecked {
  close = output<void>();

  showList = true;

  conversations: ConversationItem[] = [];
  filteredConversations: ConversationItem[] = [];
  searchTerm = '';
  loadingConversations = false;

  selectedNoteId: number | null = null;
  selectedNoteTitle = '';
  messages: any[] = [];
  newMessage = '';
  loadingMessages = false;
  sending = false;
  private shouldScroll = false;

  private subscriptions = new Subscription();
  private expenseApi = inject(ExpenseApiService);
  private authService = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);
  private chatUnreadService = inject(ChatUnreadService);
  private currentUserId: string | null = null;

  ngOnInit() {
    this.currentUserId = this.authService.getUserId();
    this.loadConversations();
  }

  ngOnDestroy() {
    this.subscriptions.unsubscribe();
  }

  ngAfterViewChecked() {
    if (this.shouldScroll) {
      this.scrollToBottom();
      this.shouldScroll = false;
    }
  }

  // ===================== GESTION DES VUES =====================
  private getLastViewed(noteId: number): Date | null {
    const key = `chat_last_viewed_${noteId}`;
    const value = localStorage.getItem(key);
    return value ? new Date(value) : null;
  }

  private setLastViewed(noteId: number) {
    const key = `chat_last_viewed_${noteId}`;
    localStorage.setItem(key, new Date().toISOString());
  }

  // ===================== LISTE DES CONVERSATIONS =====================
  private loadConversations() {
    this.loadingConversations = true;
    this.subscriptions.add(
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
          const convs: ConversationItem[] = [];

          for (const { note, history } of results) {
            if (history.length === 0) continue;

            const lastMessage = history.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

            let managerName = '';
            const firstManager = history.find(e => e.authorRole === 'MANAGER');
            if (firstManager) {
              managerName = firstManager.authorName;
            } else {
              managerName = lastMessage.authorName;
            }

            const noteTitle = (note as any).noteDescription || (note as any).description || `Note #${note.id}`;
            const lastMessageDate = new Date(lastMessage.createdAt);

            const lastViewed = this.getLastViewed(note.id!);
            let hasNewMessage = false;
            if (lastViewed) {
              hasNewMessage = lastMessageDate > lastViewed;
            } else {
              hasNewMessage = true;
            }

            convs.push({
              managerName,
              noteId: note.id!,
              noteTitle,
              lastMessageDate,
              hasNewMessage
            });
          }

          this.conversations = convs.sort((a, b) => b.lastMessageDate.getTime() - a.lastMessageDate.getTime());
          this.filteredConversations = [...this.conversations];

          // Mise à jour du compteur global de messages non lus
          const unreadCount = this.conversations.filter(c => c.hasNewMessage).length;
          this.chatUnreadService.setUnreadCount(unreadCount);

          this.loadingConversations = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          console.error('Erreur chargement conversations', err);
          this.loadingConversations = false;
          this.cdr.detectChanges();
        }
      })
    );
  }

  filterConversations() {
    const term = this.searchTerm.toLowerCase().trim();
    if (!term) {
      this.filteredConversations = [...this.conversations];
    } else {
      this.filteredConversations = this.conversations.filter(conv =>
        conv.managerName.toLowerCase().includes(term) ||
        conv.noteTitle.toLowerCase().includes(term) ||
        `#${conv.noteId}`.includes(term)
      );
    }
  }

  openChat(conv: ConversationItem) {
    this.selectedNoteId = conv.noteId;
    this.selectedNoteTitle = conv.noteTitle;
    this.showList = false;
    this.setLastViewed(conv.noteId);
    conv.hasNewMessage = false;
    // Recalcul du compteur global
    const unreadCount = this.conversations.filter(c => c.hasNewMessage).length;
    this.chatUnreadService.setUnreadCount(unreadCount);
    this.loadMessages();
  }

  // ===================== CHAT =====================
  loadMessages() {
    if (!this.selectedNoteId) return;
    this.loadingMessages = true;
    this.subscriptions.add(
      this.expenseApi.getInternalHistory(this.selectedNoteId).subscribe({
        next: (history) => {
          this.messages = history.map((note: any) => ({
            msg: note.content,
            time: this.getRelativeDate(note.createdAt),
            authorName: note.authorName,
            authorRole: note.authorRole,
            authorId: note.authorId,
            isCurrentUser: String(note.authorId) === this.currentUserId
          }));
          this.loadingMessages = false;
          this.shouldScroll = true;
          this.cdr.detectChanges();
        },
        error: () => {
          this.loadingMessages = false;
          this.cdr.detectChanges();
        }
      })
    );
  }

  sendMessage() {
    if (!this.newMessage.trim() || !this.selectedNoteId || this.sending) return;
    this.sending = true;
    const authorName = this.authService.getFullName() || (this.authService.isAdmin() ? 'Admin' : 'Manager');
    const payload = { content: this.newMessage, authorName, authorId: this.currentUserId };

    this.subscriptions.add(
      this.expenseApi.addInternalNote(this.selectedNoteId, payload).subscribe({
        next: (newNote) => {
          this.messages.push({
            msg: newNote.content,
            time: 'à l\'instant',
            authorName: newNote.authorName,
            authorRole: newNote.authorRole,
            authorId: newNote.authorId,
            isCurrentUser: true
          });
          this.newMessage = '';
          this.sending = false;
          this.shouldScroll = true;
          this.cdr.detectChanges();

          // Recharger la liste des conversations pour mettre à jour le badge de nouveau message
          this.loadConversations();
        },
        error: () => {
          this.sending = false;
          this.cdr.detectChanges();
        }
      })
    );
  }

  backToList() {
    this.showList = true;
    this.selectedNoteId = null;
    this.messages = [];
    this.loadConversations(); // recharge pour rafraîchir les badges
  }

  closePanel() {
    this.close.emit();
  }

  private scrollToBottom() {
    const container = document.querySelector('.chat-messages-container');
    if (container) container.scrollTop = container.scrollHeight;
  }

  private getRelativeDate(dateStr: string): string {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMins = Math.floor((now.getTime() - date.getTime()) / 60000);
    if (diffMins < 1) return 'à l\'instant';
    if (diffMins < 60) return `il y a ${diffMins} min`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `il y a ${diffHours} h`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `il y a ${diffDays} j`;
    return date.toLocaleDateString('fr-FR');
  }

  getInitials(name: string): string {
    if (!name) return '?';
    const parts = name.trim().split(' ');
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  }
}