import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Category, Project } from '../app/add-note/add-note';
import { ExpenseNote } from '../app/model/expense-note.model';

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


}
