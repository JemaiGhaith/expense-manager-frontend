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

  constructor(private http: HttpClient) {}

  // =====================
  // PROJECTS
  // =====================
  getProjects(): Observable<Project[]> {
    return this.http.get<Project[]>(`${this.BASE_URL}/projects`);
  }

  getProjectById(id: number): Observable<Project> {
    return this.http.get<Project>(`${this.BASE_URL}/projects/${id}`);
  }

  // =====================
  // CATEGORIES
  // =====================
  getCategories(): Observable<Category[]> {
    return this.http.get<Category[]>(`${this.BASE_URL}/categories`);
  }

  getCategoryById(id: number): Observable<Category> {
    return this.http.get<Category>(`${this.BASE_URL}/categories/${id}`);
  }

  // =====================
  // EXPENSE NOTE (PLUS TARD)
  // =====================
  submitExpenseNote(formData: FormData): Observable<any> {
    return this.http.post(`${this.BASE_URL}/expenses`, formData);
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


}
