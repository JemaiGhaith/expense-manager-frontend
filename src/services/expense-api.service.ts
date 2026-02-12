import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import {  ExpenseLine, Project } from '../app/add-note/add-note';
import { Category, ExpenseNote } from '../app/model/expense-note.model';

@Injectable({
  providedIn: 'root'
})
export class ExpenseApiService {

  private readonly BASE_URL = 'http://localhost:8888/api';

  constructor(private http: HttpClient) { }

  // =====================
  // PROJECTS
  // =====================
  getProjects(): Observable<Project[]> {
    const token = localStorage.getItem('kc_token'); // get the token
    return this.http.get<any[]>(
      `${this.BASE_URL}/projects`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}` // include token
        }
      }
    );
  }



  getProjectById(id: number): Observable<Project> {
    const token = localStorage.getItem('kc_token');

    return this.http.get<Project>(
      `${this.BASE_URL}/projects/${id}`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}`
        }
      }
    );
  }


  // =====================
  // CATEGORIES
  // =====================
  getCategories(): Observable<Category[]> {
    const token = localStorage.getItem('kc_token'); // get the token
    return this.http.get<any[]>(
      `${this.BASE_URL}/categories`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}` // include token
        }
      }
    );
  }

  getCategoryById(id: number): Observable<Category> {
    const token = localStorage.getItem('kc_token');

    return this.http.get<Project>(
      `${this.BASE_URL}/categories/${id}`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}`
        }
      }
    );
  }

 
  // =====================
  // EXPENSE NOTE (PLUS TARD)
  // =====================

submitExpenseNote(payload: any): Observable<any> {
    console.log('format envoyéééé !!!!!!',payload);

  return this.http.post(`${this.BASE_URL}/expenses`, payload, {
    headers: { 'Content-Type': 'application/json' }
  });
}

  // expense-api.service.ts
  getNotesByEmployee(employeeId: string) {
    const token = localStorage.getItem('kc_token'); // get the token

    return this.http.get<any[]>(
      `http://localhost:8888/api/expenses/employee/${employeeId}`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}` // include token
        }
      }
    );
  }

  getAllExpenseNotes(): Observable<ExpenseNote[]> {
    const token = localStorage.getItem('kc_token'); // get the token
    return this.http.get<any[]>(
      `${this.BASE_URL}/expenses`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}` // include token
        }
      }
    );
  }
getExpenseLines(noteId: number) {
  return this.http.get<any[]>(
    `http://localhost:8888/api/expenses/${noteId}/lines`
  );
}
  submitExpenseNoteWithFiles(formData: FormData): Observable<any> {
    console.log('Envoi FormData à:', `${this.BASE_URL}/expenses/upload`);
    
    // CORRECTION: Le bon endpoint est /expenses/upload (pas /upload)
    return this.http.post(`${this.BASE_URL}/expenses/upload`, formData, {
      reportProgress: true,
      observe: 'body',
      responseType: 'json'
    });
  }
// Dans expense-api.service.ts
downloadFile(employeeId: number | string, filename: string): Observable<Blob> {
      const token = localStorage.getItem('kc_token'); // get the token
  return this.http.get(
    `${this.BASE_URL}/expenses/files/${employeeId}/${filename}`,
    { responseType: 'blob',      
      headers: {
          Authorization: `Bearer ${token || ''}` // include token
      }
   }
  );
}

// expense-api.service.ts
getTotalSpentByDate(employeeId: string, date: string): Observable<number> {
  const token = localStorage.getItem('kc_token');
  return this.http.get<number>(
    `${this.BASE_URL}/expenses/total?employeeId=${employeeId}&date=${date}`,
    {
      headers: {
        Authorization: `Bearer ${token || ''}`
      }
    }
  );
}


getExpenseNoteLines(noteId: number): Observable<ExpenseLine[]> {
  return this.http.get<ExpenseLine[]>(`${this.BASE_URL}/expenses/${noteId}/lines`);
}

validateExpenseNote(noteId: number): Observable<ExpenseNote> {
  return this.http.put<ExpenseNote>(`${this.BASE_URL}/expenses/validate/${noteId}`, {});
}

refuseExpenseNote(noteId: number, comment: string): Observable<ExpenseNote> {
  return this.http.put<ExpenseNote>(`${this.BASE_URL}/expenses/refuse/${noteId}?comment=${encodeURIComponent(comment)}`, {});
}
}
