import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { UserDto } from './user-api.service';
export interface UserCreateDTO {
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  password: string;
  enabled: boolean;              // ✅ AJOUTÉ
  emailVerified: boolean;         // ✅ AJOUTÉ
  departmentId?: number | null;
  realmRoles?: string[];
}

export interface UserCreateResponse {
  id: string;
  message: string;
  username: string;
}
export interface UserUpdateResponse {
  id: string;
  message: string;
  username: string;
}
export interface UserUpdateDTO {
  firstName: string;
  lastName: string;
  email: string;
  enabled: boolean;
  emailVerified: boolean;
  departmentId?: number | null;
  realmRoles?: string[];
  // Le mot de passe est optionnel en mise à jour
  password?: string;
}
export interface EmailCredentialsDTO {
  to: string;
  username: string;
  password: string;
  firstName: string;
  lastName: string;
  email: string;
  role?: string;
  departmentName?: string;
  loginUrl?: string;
}

@Injectable({
  providedIn: 'root'
})
export class UserAdminService {
  private readonly BASE_URL = 'http://localhost:8888/api/users';

  constructor(private http: HttpClient) {}

  /**
   * Crée un nouvel utilisateur dans Keycloak
   */
  createUser(userData: UserCreateDTO): Observable<UserCreateResponse> {
    const token = localStorage.getItem('kc_token');
    
    // Préparer le payload pour le backend
    const payload: any = {
      username: userData.username,
      email: userData.email,
      firstName: userData.firstName,
      lastName: userData.lastName,
      password: userData.password,
      enabled: userData.enabled,              // ✅ AJOUTÉ
      emailVerified: userData.emailVerified,    // ✅ AJOUTÉ
      realmRoles: userData.realmRoles || ['EMPLOYEE']
    };

    // Ajouter departmentId comme attribut si présent
    if (userData.departmentId) {
      payload.attributes = {
        departmentId: [userData.departmentId.toString()]
      };
    }

    return this.http.post<UserCreateResponse>(this.BASE_URL, payload, {
      headers: {
        Authorization: `Bearer ${token || ''}`,
        'Content-Type': 'application/json'
      }
    });
  }

  /**
   * Vérifie si un nom d'utilisateur est disponible
   */
  checkUsername(username: string): Observable<{ available: boolean }> {
    const token = localStorage.getItem('kc_token');
    return this.http.get<{ available: boolean }>(
      `${this.BASE_URL}/check-username/${username}`,
      { headers: { Authorization: `Bearer ${token || ''}` } }
    );
  }

  /**
   * Vérifie si un email est disponible
   */
  checkEmail(email: string): Observable<{ available: boolean }> {
    const token = localStorage.getItem('kc_token');
    return this.http.get<{ available: boolean }>(
      `${this.BASE_URL}/check-email/${email}`,
      { headers: { Authorization: `Bearer ${token || ''}` } }
    );
  }

   // ✅ RÉCUPÉRER UN UTILISATEUR PAR ID
  getUserById(id: string): Observable<UserDto> {
    const token = localStorage.getItem('kc_token');
    return this.http.get<UserDto>(`${this.BASE_URL}/${id}`, {
      headers: {
        Authorization: `Bearer ${token || ''}`
      }
    });
  }

  // ✅ METTRE À JOUR UN UTILISATEUR
  updateUser(id: string, userData: UserUpdateDTO): Observable<UserUpdateResponse> {
    const token = localStorage.getItem('kc_token');
    
    const payload: any = {
      firstName: userData.firstName,
      lastName: userData.lastName,
      email: userData.email,
      enabled: userData.enabled,
      emailVerified: userData.emailVerified,
      realmRoles: userData.realmRoles || ['EMPLOYEE']
    };

    // Ajouter le mot de passe seulement s'il est fourni
    if (userData.password && userData.password.trim() !== '') {
      payload.password = userData.password;
    }

    // Ajouter departmentId comme attribut si présent
    if (userData.departmentId) {
      payload.attributes = {
        departmentId: [userData.departmentId.toString()]
      };
    }

    return this.http.put<UserUpdateResponse>(`${this.BASE_URL}/${id}`, payload, {
      headers: {
        Authorization: `Bearer ${token || ''}`,
        'Content-Type': 'application/json'
      }
    });
  }

  // ✅ SUPPRIMER UN UTILISATEUR
deleteUser(id: string): Observable<any> {
  const token = localStorage.getItem('kc_token');
  return this.http.delete(`${this.BASE_URL}/${id}`, {
    headers: {
      Authorization: `Bearer ${token || ''}`
    }
  });
}

//=====================EMAIL==================================================
sendCredentialsEmail(credentials: EmailCredentialsDTO): Observable<any> {
  const token = localStorage.getItem('kc_token');
  return this.http.post(`${this.BASE_URL}/email/send-credentials`, credentials, {
    headers: {
      Authorization: `Bearer ${token || ''}`,
      'Content-Type': 'application/json'
    }
  });
}

}