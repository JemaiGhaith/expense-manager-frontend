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

export interface PasswordChangeRequest {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

@Injectable({
  providedIn: 'root'
})
export class ProfileService {
  private readonly BASE_URL = 'http://localhost:8888/api/users';

  constructor(private http: HttpClient) {}

 // profile.service.ts
getMyProfile(): Observable<UserProfile> {
    const userId = this.getUserIdFromToken();
    if (!userId) {
        throw new Error('Utilisateur non authentifié');
    }
    
    const token = localStorage.getItem('kc_token');
    // ✅ UTILISER VOTRE API BACKEND
    return this.http.get<UserProfile>(`${this.BASE_URL}/${userId}`, {
        headers: { Authorization: `Bearer ${token || ''}` }
    });
}
updateProfile(profileData: any): Observable<any> {
  const userId = this.getUserIdFromToken();
  if (!userId) {
    throw new Error('Utilisateur non authentifié');
  }
  
  const token = localStorage.getItem('kc_token');
  
  // ✅ EXTRAIRE UNIQUEMENT LES CHAMPS MODIFIABLES
  const updateData: any = {
    firstName: profileData.firstName,
    lastName: profileData.lastName,
    email: profileData.email,
  };

  // Ajouter phone et location seulement s'ils existent
  if (profileData.phone !== undefined && profileData.phone !== null && profileData.phone !== '') {
    updateData.phone = profileData.phone;
  }
  if (profileData.location !== undefined && profileData.location !== null && profileData.location !== '') {
    updateData.location = profileData.location;
  }

  // ✅ NE PAS INCLURE enabled, emailVerified, username, departmentId, roles
  
  console.log('📤 Données envoyées au backend:', updateData); // Pour déboguer
  
  return this.http.put(`${this.BASE_URL}/${userId}`, updateData, {
    headers: {
      'Authorization': `Bearer ${token || ''}`,
      'Content-Type': 'application/json'
    }
  });
}


  // ✅ NOUVELLE MÉTHODE - Changer le mot de passe
 changePassword(passwordData: PasswordChangeRequest): Observable<any> {
    const userId = this.getUserIdFromToken();
    if (!userId) {
      throw new Error('Utilisateur non authentifié');
    }
    
    const token = localStorage.getItem('kc_token');
    
    return this.http.put(`${this.BASE_URL}/${userId}/password`, passwordData, {
      headers: {
        'Authorization': `Bearer ${token || ''}`,
        'Content-Type': 'application/json'
      }
    });
  }

   getUserIdFromToken(): string | null {
    const token = localStorage.getItem('kc_token');
    if (!token) return null;
    
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(base64));
      return payload.sub;
    } catch (e) {
      console.error('❌ Erreur décodage token:', e);
      return null;
    }
  }

  // Dans profile.service.ts

// ✅ NOUVELLE MÉTHODE SPÉCIFIQUE POUR LE PROFIL PERSONNEL
updateMyProfile(profileData: any): Observable<any> {
  const userId = this.getUserIdFromToken();
  if (!userId) {
    throw new Error('Utilisateur non authentifié');
  }
  
  const token = localStorage.getItem('kc_token');
  
  // ✅ Construire l'objet avec les champs autorisés
  const updateData: any = {
    firstName: profileData.firstName,
    lastName: profileData.lastName,
    email: profileData.email,
  };

  // Ajouter phone et location seulement s'ils existent
  if (profileData.phone) {
    updateData.phone = profileData.phone;
  }
  if (profileData.location) {
    updateData.location = profileData.location;
  }

  // ✅ PAS de enabled, emailVerified, etc.
  
  console.log('📤 Mise à jour profil personnel:', updateData);
  
  // ✅ Appel au nouvel endpoint /profile
  return this.http.put(`${this.BASE_URL}/${userId}/profile`, updateData, {
    headers: {
      'Authorization': `Bearer ${token || ''}`,
      'Content-Type': 'application/json'
    }
  });
}

// Dans profile.service.ts
checkPasswordStatus(): Observable<{ temporary: boolean }> {
  const userId = this.getUserIdFromToken();
  if (!userId) {
    throw new Error('Utilisateur non authentifié');
  }
  
  const token = localStorage.getItem('kc_token');
  return this.http.get<{ temporary: boolean }>(
    `${this.BASE_URL}/${userId}/password-status`,
    {
      headers: { Authorization: `Bearer ${token || ''}` }
    }
  );
}

}