import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { DepartmentResponse, DepartmentRequest, DepartmentStatus } from '../app/model/department.model';

@Injectable({
  providedIn: 'root'
})
export class DepartmentAdminService {

  private readonly BASE_URL = 'http://localhost:8888/api/admin/departments';

  constructor(private http: HttpClient) { }

  // ==================== UTILITAIRES TOKEN ====================
  
  private getHeaders(contentType: boolean = true): HttpHeaders {
    const token = localStorage.getItem('kc_token');
    let headers: any = {
      'Authorization': `Bearer ${token || ''}`
    };
    
    if (contentType) {
      headers['Content-Type'] = 'application/json';
    }
    
    return new HttpHeaders(headers);
  }

  // ==================== CRUD ====================

  getAllDepartments(): Observable<DepartmentResponse[]> {
    return this.http.get<DepartmentResponse[]>(
      `${this.BASE_URL}`,
      { headers: this.getHeaders(false) }
    );
  }

  getDepartmentById(id: number): Observable<DepartmentResponse> {
    return this.http.get<DepartmentResponse>(
      `${this.BASE_URL}/${id}`,
      { headers: this.getHeaders(false) }
    );
  }

  createDepartment(department: DepartmentRequest): Observable<DepartmentResponse> {
    console.log('Création département:', department);
    return this.http.post<DepartmentResponse>(
      `${this.BASE_URL}`,
      department,
      { headers: this.getHeaders(true) }
    );
  }

  updateDepartment(id: number, department: DepartmentRequest): Observable<DepartmentResponse> {
    console.log('Mise à jour département ID:', id, department);
    return this.http.put<DepartmentResponse>(
      `${this.BASE_URL}/${id}`,
      department,
      { headers: this.getHeaders(true) }
    );
  }

  deleteDepartment(id: number): Observable<void> {
    return this.http.delete<void>(
      `${this.BASE_URL}/${id}`,
      { headers: this.getHeaders(false) }
    );
  }

  // ==================== STATUS ====================

  updateDepartmentStatus(id: number, status: DepartmentStatus): Observable<DepartmentResponse> {
    return this.http.patch<DepartmentResponse>(
      `${this.BASE_URL}/${id}/status?status=${status}`,
      {},
      { headers: this.getHeaders(true) }
    );
  }

  // ==================== FILTERS ====================

  getDepartmentsByStatus(status: DepartmentStatus): Observable<DepartmentResponse[]> {
    return this.http.get<DepartmentResponse[]>(
      `${this.BASE_URL}/status/${status}`,
      { headers: this.getHeaders(false) }
    );
  }

  getActiveDepartments(): Observable<DepartmentResponse[]> {
    return this.http.get<DepartmentResponse[]>(
      `${this.BASE_URL}/active`,
      { headers: this.getHeaders(false) }
    );
  }

  searchDepartments(searchTerm: string): Observable<DepartmentResponse[]> {
    return this.http.get<DepartmentResponse[]>(
      `${this.BASE_URL}/search?q=${encodeURIComponent(searchTerm)}`,
      { headers: this.getHeaders(false) }
    );
  }
}