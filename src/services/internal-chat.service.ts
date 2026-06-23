import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class InternalChatService {
  private openChatSubject = new Subject<{ noteId: number; noteTitle: string }>();
  openChat$ = this.openChatSubject.asObservable();

  open(noteId: number, noteTitle: string) {
    this.openChatSubject.next({ noteId, noteTitle });
  }
}