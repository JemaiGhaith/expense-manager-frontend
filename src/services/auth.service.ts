import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import Keycloak from 'keycloak-js';
import { ChatbotService } from './chatbot.service';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private keycloak = inject(Keycloak);
  private router = inject(Router);
  
  private isAuthenticated: boolean = false;
  private userProfile: any = null;
  private userRoles: string[] = [];
  private chatbotService = inject(ChatbotService); // Add this

  constructor() {
    this.initialize();
  }
  // auth.service.ts - Add this method
getEmail(): string {
  try {
    // Try to get from userProfile
    if (this.userProfile && this.userProfile.email) {
      return this.userProfile.email;
    }
    
    // Try to get from tokenParsed
    const tokenParsed = this.keycloak.tokenParsed;
    if (tokenParsed) {
      const email = tokenParsed['email'];
      if (email) return email;
    }
    
    // Fallback
    return '';
  } catch (e) {
    console.error('Error getting email:', e);
    return '';
  }
}
  private async initialize(): Promise<void> {
    try {
      this.isAuthenticated = await this.keycloak.init({
        onLoad: 'check-sso',
        silentCheckSsoRedirectUri: window.location.origin + '/assets/silent-check-sso.html',
        pkceMethod: 'S256'
      });

      if (this.isAuthenticated) {
        await this.initUser(); // ✅ UN SEUL APPEL
      } else {
        console.log('ℹ️ Auth initialized - User not authenticated');
      }
    } catch (error) {
      console.error('❌ Auth initialization failed:', error);
    }
  }

  // ✅ MÉTHODE UNIQUE POUR INITIALISER L'UTILISATEUR
  async initUser(): Promise<void> {
    try {
      this.isAuthenticated = this.keycloak.authenticated || false;
      
      if (this.isAuthenticated) {
        // 1️⃣ Sauvegarder le token
        const token = await this.keycloak.token;
        if (token) {
          localStorage.setItem('kc_token', token);
        }

        // 2️⃣ Récupérer LE TOKEN PARSÉ (c'est là que sont TOUS les attributs)
        const tokenParsed = this.keycloak.tokenParsed;
        if (!tokenParsed) return;

        console.log('🔹 Token parsed:', tokenParsed);

        // 3️⃣ Extraire les rôles
        this.userRoles = this.extractRolesFromToken(tokenParsed);

        // 4️⃣ ✅ EXTRAIRE employeeId (sub)
        const keycloakId = tokenParsed['sub'];
        if (keycloakId) {
          localStorage.setItem('employeeId', keycloakId);
          console.log('✅ Employee ID from token:', keycloakId);
        }

        // 5️⃣ ✅ EXTRAIRE departmentId DU TOKEN
        const departmentId = tokenParsed['departmentId'];
        if (departmentId) {
          localStorage.setItem('departmentId', departmentId.toString());
          console.log('✅ Department ID from token:', departmentId);
        } else {
          console.warn('⚠️ Department ID not found in token');
        }

        // 6️⃣ Charger le profil utilisateur (nom, prénom, email)
        this.userProfile = await this.keycloak.loadUserProfile();
        console.log('🔹 User profile loaded:', this.userProfile);
      }
    } catch (err) {
      console.error('❌ Error initializing user:', err);
    }
  }


  private extractRolesFromToken(token: any): string[] {
    const roles: string[] = [];
    
    if (token.realm_access?.roles) {
      roles.push(...token.realm_access.roles);
    }
    
    if (token.resource_access) {
      for (const client in token.resource_access) {
        if (token.resource_access[client]?.roles) {
          roles.push(...token.resource_access[client].roles);
        }
      }
    }
    
    return [...new Set(roles)];
  }

  // ==================== MÉTHODES D'AUTH ====================

  async login(): Promise<void> {
    try {
      const redirectUri = `${window.location.origin}`;
      
      if (this.isAuthenticated) {
        this.redirectBasedOnRole();
      } else {
        await this.keycloak.login({ redirectUri });
      }
    } catch (error) {
      console.error('Login error:', error);
      await this.keycloak.login();
    }
  }

   async logout(): Promise<void> {
    try {
      // ✅ Clear chatbot session data BEFORE logout
      console.log('🚪 Logging out - clearing chatbot session');
      this.chatbotService.clearAllSessionData();
      
      // Clear auth data
      this.isAuthenticated = false;
      this.userProfile = null;
      this.userRoles = [];
      
      // Clear localStorage items
      localStorage.removeItem('kc_token');
      localStorage.removeItem('employeeId');
      localStorage.removeItem('departmentId');
      
      const redirectUri = `${window.location.origin}`;
      await this.keycloak.logout({ redirectUri });
    } catch (error) {
      console.error('Logout error:', error);
      this.forceClearAndRedirect();
    }
  }

  private forceClearAndRedirect(): void {
    // ✅ Clear chatbot session data
    this.chatbotService.clearAllSessionData();
    
    this.isAuthenticated = false;
    this.userProfile = null;
    this.userRoles = [];
    
    localStorage.clear();
    sessionStorage.clear();
    
    document.cookie.split(';').forEach(cookie => {
      const cookieName = cookie.split('=')[0].trim();
      document.cookie = `${cookieName}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
    });
    
    window.location.href = '/';
  }

  private redirectBasedOnRole(): void {
    if (this.hasRole('ADMIN')) {
      this.router.navigate(['/dashboard']);
    } else if (this.hasRole('MANAGER')) {
      this.router.navigate(['/manager-home']);
    } else if (this.hasRole('EMPLOYEE')) {
      this.router.navigate(['/add-note']);
    } else {
      this.router.navigate(['/']);
    }
  }

  // ==================== GETTERS ====================

  hasRole(role: string): boolean {
    return this.userRoles.some(r => r.toUpperCase() === role.toUpperCase());
  }

  isAdmin(): boolean {
    return this.hasRole('ADMIN');
  }

  getToken(): string | undefined {
    return this.keycloak.token;
  }

  getIsAuthenticated(): boolean {
    return this.isAuthenticated;
  }

  getUserRoles(): string[] {
    return [...this.userRoles];
  }

  async getUserProfile() {
    return await this.keycloak.loadUserProfile();
  }

  // ✅ Récupérer departmentId
  getDepartmentId(): number | null {
    const stored = localStorage.getItem('departmentId');
    return stored ? parseInt(stored, 10) : null;
  }

  // ✅ Récupérer employeeId
  getEmployeeId(): string | null {
    return localStorage.getItem('employeeId');
  }

  getFullName(): string {
    const token = this.keycloak.tokenParsed;
    if (token) {
      const firstName = token['given_name'] ?? '';
      const lastName = token['family_name'] ?? '';
      const fullName = `${firstName} ${lastName}`.trim();
      if (fullName) return fullName;
    }

    if (this.userProfile) {
      const firstName = this.userProfile.firstName ?? '';
      const lastName = this.userProfile.lastName ?? '';
      const username = this.userProfile.username ?? 'Utilisateur';
      const fullName = `${firstName} ${lastName}`.trim();
      return fullName || username;
    }

    return 'Utilisateur';
  }

  getUserName(): string {
    return this.userProfile?.username || 
           this.userProfile?.email || 
           this.userProfile?.firstName || 
           'User';
  }

  // Debug
  debugAuthState(): void {
    console.log('=== AUTH DEBUG ===');
    console.log('Authenticated:', this.isAuthenticated);
    console.log('Token present:', !!this.keycloak.token);
    console.log('User Profile:', this.userProfile);
    console.log('User Roles:', this.userRoles);
    console.log('Token Parsed:', this.keycloak.tokenParsed);
    console.log('Department ID:', this.getDepartmentId());
    console.log('Employee ID:', this.getEmployeeId());
    console.log('==================');
  }



  getManagerDepartmentId(): number | null {
    try {
      const token = localStorage.getItem('kc_token');
      if (!token) return null;
      
      // Décoder le token JWT
      const payload = JSON.parse(atob(token.split('.')[1]));
      
      // Récupérer le département depuis les attributs
      // Le nom de l'attribut dépend de votre configuration Keycloak
      const departmentId = payload.departmentId || 
                          payload.department_id ||
                          payload['departmentId'] ||
                          payload['department_id'];
      
      return departmentId ? Number(departmentId) : null;
      
    } catch (e) {
      console.error('Erreur lors de la récupération du département:', e);
      return null;
    }
  }
  getUserId(): string | null {
  // Essayer d'abord depuis localStorage
  const employeeId = localStorage.getItem('employeeId');
  if (employeeId) {
    return employeeId;
  }
  
  // Sinon, essayer depuis le token
  const token = this.keycloak.tokenParsed;
  if (token && token['sub']) {
    return token['sub'];
  }
  
  return null;
}
  
}