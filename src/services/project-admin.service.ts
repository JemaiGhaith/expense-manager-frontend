import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ProjectResponse, ProjectRequest, ProjectStatus } from '../app/model/project.model';

@Injectable({
  providedIn: 'root'
})
export class ProjectAdminService {

  private readonly BASE_URL = 'http://localhost:8888/api/admin/projects';

  constructor(private http: HttpClient) { }

  // ==================== UTILITAIRE TOKEN ====================
  
  private getHeaders(): HttpHeaders {
    const token = localStorage.getItem('kc_token');
    return new HttpHeaders({
      'Authorization': `Bearer ${token || ''}`,
      'Content-Type': 'application/json'
    });
  }

  private getHeadersNoContentType(): HttpHeaders {
    const token = localStorage.getItem('kc_token');
    return new HttpHeaders({
      'Authorization': `Bearer ${token || ''}`
    });
  }

  // ==================== CRUD ====================

  getAllProjects(): Observable<ProjectResponse[]> {
    const token = localStorage.getItem('kc_token');
    return this.http.get<ProjectResponse[]>(
      `${this.BASE_URL}`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}`
        }
      }
    );
  }

  getProjectById(id: number): Observable<ProjectResponse> {
    const token = localStorage.getItem('kc_token');
    return this.http.get<ProjectResponse>(
      `${this.BASE_URL}/${id}`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}`
        }
      }
    );
  }

  createProject(project: ProjectRequest): Observable<ProjectResponse> {
    const token = localStorage.getItem('kc_token');
    console.log('Création projet:', project);
    
    return this.http.post<ProjectResponse>(
      `${this.BASE_URL}`,
      project,
      {
        headers: {
          Authorization: `Bearer ${token || ''}`,
          'Content-Type': 'application/json'
        }
      }
    );
  }

  updateProject(id: number, project: ProjectRequest): Observable<ProjectResponse> {
    const token = localStorage.getItem('kc_token');
    console.log('Mise à jour projet ID:', id, project);
    
    return this.http.put<ProjectResponse>(
      `${this.BASE_URL}/${id}`,
      project,
      {
        headers: {
          Authorization: `Bearer ${token || ''}`,
          'Content-Type': 'application/json'
        }
      }
    );
  }

  deleteProject(id: number): Observable<void> {
    const token = localStorage.getItem('kc_token');
    return this.http.delete<void>(
      `${this.BASE_URL}/${id}`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}`
        }
      }
    );
  }

  // ==================== STATUS ====================

  updateProjectStatus(id: number, status: ProjectStatus): Observable<ProjectResponse> {
    const token = localStorage.getItem('kc_token');
    return this.http.patch<ProjectResponse>(
      `${this.BASE_URL}/${id}/status?status=${status}`,
      {}, // Body vide comme dans l'exemple
      {
        headers: {
          Authorization: `Bearer ${token || ''}`,
          'Content-Type': 'application/json'
        }
      }
    );
  }

  // ==================== FILTERS ====================

  getProjectsByStatus(status: ProjectStatus): Observable<ProjectResponse[]> {
    const token = localStorage.getItem('kc_token');
    return this.http.get<ProjectResponse[]>(
      `${this.BASE_URL}/status/${status}`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}`
        }
      }
    );
  }

  getProjectsByDepartment(departmentId: number): Observable<ProjectResponse[]> {
    const token = localStorage.getItem('kc_token');
    return this.http.get<ProjectResponse[]>(
      `${this.BASE_URL}/department/${departmentId}`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}`
        }
      }
    );
  }

  searchProjects(searchTerm: string): Observable<ProjectResponse[]> {
    const token = localStorage.getItem('kc_token');
    return this.http.get<ProjectResponse[]>(
      `${this.BASE_URL}/search?q=${encodeURIComponent(searchTerm)}`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}`
        }
      }
    );
  }
}