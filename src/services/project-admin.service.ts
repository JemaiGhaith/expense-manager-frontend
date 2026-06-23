import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, Observable, of } from 'rxjs';
import { ProjectResponse, ProjectRequest, ProjectStatus, ProjectResponseDTO } from '../app/model/project.model';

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
      {},
      {
        headers: {
          Authorization: `Bearer ${token || ''}`,
          'Content-Type': 'application/json'
        }
      }
    );
  }

  // ==================== FILTRES ====================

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

  // ==================== AFFECTATIONS INDIVIDUELLES ====================

  /**
   * Ajoute un employé à un projet
   */
  assignEmployeeToProject(employeeId: string, projectId: number): Observable<void> {
    const token = localStorage.getItem('kc_token');
    return this.http.post<void>(
      `${this.BASE_URL}/assignments?employeeId=${employeeId}&projectId=${projectId}`,
      {},
      {
        headers: {
          Authorization: `Bearer ${token || ''}`,
          'Content-Type': 'application/json'
        }
      }
    );
  }

  /**
   * Retire un employé d’un projet
   */
  unassignEmployeeFromProject(employeeId: string, projectId: number): Observable<void> {
    const token = localStorage.getItem('kc_token');
    return this.http.delete<void>(
      `${this.BASE_URL}/assignments?employeeId=${employeeId}&projectId=${projectId}`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}`
        }
      }
    );
  }

  /**
   * Récupère la liste des IDs des employés affectés à un projet
   */
  getProjectEmployees(projectId: number): Observable<string[]> {
    const token = localStorage.getItem('kc_token');
    return this.http.get<string[]>(
      `${this.BASE_URL}/${projectId}/employees`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}`
        }
      }
    );
  }

    /**
 * Récupère les projets actifs d'un employé
 */
/**
 * Récupère les projets actifs d'un employé
 */
getUserProjects(userId: string): Observable<ProjectResponseDTO[]> {
  const token = localStorage.getItem('kc_token');
  
  // ✅ Utiliser le nouvel endpoint
  return this.http.get<ProjectResponseDTO[]>(
    `${this.BASE_URL}/assignments/employee/${userId}/projects`,
    {
      headers: {
        Authorization: `Bearer ${token || ''}`
      }
    }
  ).pipe(
    catchError(err => {
      console.error('❌ Erreur récupération projets:', err);
      return of([]);
    })
  );
}

/**
 * Récupère TOUS les projets assignés à un employé (actifs, inactifs et clôturés)
 */
getUserAllProjects(userId: string): Observable<ProjectResponseDTO[]> {
  const token = localStorage.getItem('kc_token');
  
  // ✅ Nouvel endpoint pour tous les projets
  return this.http.get<ProjectResponseDTO[]>(
    `${this.BASE_URL}/assignments/employee/${userId}/all-projects`, // Nouvel endpoint
    {
      headers: {
        Authorization: `Bearer ${token || ''}`
      }
    }
  ).pipe(
    catchError(err => {
      console.error('❌ Erreur récupération tous les projets:', err);
      return of([]);
    })
  );
}
/**
 * Récupère le budget restant d'un projet (budget total - dépenses validées/remboursées)
 * @param projectId ID du projet
 */
getProjectRemainingBudget(projectId: number): Observable<number> {
  const token = localStorage.getItem('kc_token');
  // Endpoint public (non admin) mais avec token requis pour l'authentification
  return this.http.get<number>(`http://localhost:8888/api/projects/${projectId}/remaining-budget`, {
    headers: { Authorization: `Bearer ${token || ''}` }
  });
}

}