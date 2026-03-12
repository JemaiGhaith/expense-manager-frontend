import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

// ✅ AMÉLIORER L'INTERFACE pour inclure departmentId
export interface UserDto {
  enabled: boolean;
  emailVerified :boolean;
  id?: string;
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  departmentId?: number;  // ✅ Si le département est un ID direct
  departmentName?: string;        
  department?: {                 // ✅ Si le département est un objet
    id: number;
    name: string;
    code: string;
  };
  // Ou selon la structure réelle de votre API
  attributes?: {                 // ✅ Si c'est dans les attributs Keycloak
    departmentId?: string[];
  };

  // ✅ AJOUTER LES RÔLES (si disponibles)
  roles?: string[];
}

@Injectable({ providedIn: 'root' })
export class UserApiService {
  private baseUrl = 'http://localhost:8888/api/users';

  constructor(private http: HttpClient) {}

  // ✅ MÉTHODE EXISTANTE - Déjà bonne
  getUserById(id: string): Observable<UserDto> {
    const token = localStorage.getItem('kc_token');
    return this.http.get<UserDto>(`${this.baseUrl}/${id}`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}`
        }
      });
  }

  // ✅ MÉTHODE EXISTANTE - Déjà bonne
  getAllUsers(): Observable<UserDto[]> {
    const token = localStorage.getItem('kc_token');
    return this.http.get<UserDto[]>(this.baseUrl, {
      headers: {
        Authorization: `Bearer ${token || ''}`,
      },
    });
  }

  // ==================== NOUVELLES MÉTHODES UTILES ====================

  // ✅ 1. Récupérer UNIQUEMENT le département d'un utilisateur
  getUserDepartment(id: string): Observable<number> {
    const token = localStorage.getItem('kc_token');
    return this.http.get<number>(`${this.baseUrl}/${id}/department`, {
      headers: {
        Authorization: `Bearer ${token || ''}`
      }
    });
  }

  // ✅ 2. Récupérer les détails COMPLETS de l'utilisateur (si besoin)
  getUserFullDetails(id: string): Observable<any> {
    const token = localStorage.getItem('kc_token');
    return this.http.get<any>(`${this.baseUrl}/${id}/details`, {
      headers: {
        Authorization: `Bearer ${token || ''}`
      }
    });
  }

  // ✅ 3. Récupérer le profil utilisateur depuis Keycloak directement
  getUserProfile(id: string): Observable<any> {
    const token = localStorage.getItem('kc_token');
    return this.http.get<any>(`${this.baseUrl}/${id}/profile`, {
      headers: {
        Authorization: `Bearer ${token || ''}`
      }
    });
  }

  // ✅ 4. Méthode utilitaire pour extraire departmentId (côté client)
  extractDepartmentId(userData: UserDto): number | null {
    // Cas 1: departmentId direct
    if (userData.departmentId) {
      return userData.departmentId;
    }
    
    // Cas 2: département en objet
    if (userData.department?.id) {
      return userData.department.id;
    }
    
    // Cas 3: dans les attributs Keycloak
    if (userData.attributes?.departmentId?.[0]) {
      return parseInt(userData.attributes.departmentId[0], 10);
    }
    
    return null;
  }
}