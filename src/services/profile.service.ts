import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface UserProfile {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  location?: string;
  departmentId?: string;
  departmentName?: string;
  enabled: boolean;
  emailVerified: boolean;
  roles: string[];
}

@Injectable({
  providedIn: 'root'
})
export class ProfileService {
  private readonly BASE_URL = 'http://localhost:8888/api/profile';

  constructor(private http: HttpClient) {}

  getMyProfile(): Observable<UserProfile> {
    const token = localStorage.getItem('kc_token');
    // Utiliser l'endpoint générique
    return this.http.get<UserProfile>(`${this.BASE_URL}/me`, {
      headers: { Authorization: `Bearer ${token || ''}` }
    });
  }

  updateProfile(profileData: any): Observable<any> {
    const token = localStorage.getItem('kc_token');
    return this.http.put(`${this.BASE_URL}/me`, profileData, {
      headers: {
        Authorization: `Bearer ${token || ''}`,
        'Content-Type': 'application/json'
      }
    });
  }
}