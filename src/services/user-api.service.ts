import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';

// ✅ AMÉLIORER L'INTERFACE pour inclure departmentId
export interface UserDto {
  enabled: boolean;
  emailVerified: boolean;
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

  // ✅ Helper method to get token
  private getAuthHeaders(): { Authorization: string } {
    const token = localStorage.getItem('kc_token');
    
    if (!token) {
      console.warn('⚠️ No token found in localStorage! User might not be authenticated.');
    }
    
    return {
      Authorization: `Bearer ${token || ''}`
    };
  }

  // ✅ MÉTHODE EXISTANTE - Now with token
  getUserById(id: string): Observable<UserDto> {
    const headers = this.getAuthHeaders();
    console.log(`📤 getUserById called for ${id}, token present:`, !!headers.Authorization);
    
    return this.http.get<UserDto>(`${this.baseUrl}/${id}`, { headers });
  }

  // ✅ MÉTHODE EXISTANTE - Now with token
  getAllUsers(): Observable<UserDto[]> {
    const headers = this.getAuthHeaders();
    console.log('📤 getAllUsers called, token present:', !!headers.Authorization);
    
    return this.http.get<UserDto[]>(this.baseUrl, { headers });
  }

  // ==================== NOUVELLES MÉTHODES UTILES ====================

  // ✅ 1. Récupérer UNIQUEMENT le département d'un utilisateur
  getUserDepartment(id: string): Observable<number> {
    const headers = this.getAuthHeaders();
    return this.http.get<number>(`${this.baseUrl}/${id}/department`, { headers });
  }

  // ✅ 2. Récupérer les détails COMPLETS de l'utilisateur (si besoin)
  getUserFullDetails(id: string): Observable<any> {
    const headers = this.getAuthHeaders();
    return this.http.get<any>(`${this.baseUrl}/${id}/details`, { headers });
  }

  // ✅ 3. Récupérer le profil utilisateur depuis Keycloak directement
  getUserProfile(id: string): Observable<any> {
    const headers = this.getAuthHeaders();
    return this.http.get<any>(`${this.baseUrl}/${id}/profile`, { headers });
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
    // ✅ Get user's preferred currency from backend
  getUserPreferredCurrency(userId: string): Observable<string> {
    const headers = this.getAuthHeaders();
    const url = `${this.baseUrl}/${userId}/preferred-currency`;
    return this.http.get(url, { headers, responseType: 'text' });
  }

  // ✅ Update user's preferred currency
  updatePreferredCurrency(userId: string, currencyCode: string): Observable<any> {
    const token = localStorage.getItem('kc_token');
    if (!token) {
      console.error('❌ No token found – cannot update currency');
      return throwError(() => new Error('Not authenticated'));
    }
    const headers = this.getAuthHeaders();
    const url = `${this.baseUrl}/${userId}/preferred-currency?currency=${currencyCode}`;
    return this.http.put(url, {}, { headers });
  }
}