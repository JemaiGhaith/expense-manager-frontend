import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import Keycloak from 'keycloak-js';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private keycloak = inject(Keycloak);
  private router = inject(Router);
  
  private isAuthenticated: boolean = false;
  private userProfile: any = null;
  private userRoles: string[] = [];

  constructor() {
    this.initialize();
  }

  private async initialize(): Promise<void> {
    try {
      this.isAuthenticated = await this.keycloak.init({
        onLoad: 'check-sso',
        silentCheckSsoRedirectUri: window.location.origin + '/assets/silent-check-sso.html',
        pkceMethod: 'S256'
      });

      if (this.isAuthenticated) {
        await this.loadUserInfo();
        console.log('✅ Auth initialized - User authenticated');
        console.log('👤 User roles:', this.userRoles);
      } else {
        console.log('ℹ️ Auth initialized - User not authenticated');
      }
    } catch (error) {
      console.error('❌ Auth initialization failed:', error);
    }
  }

  async initUser(): Promise<void> {
    try {
      // Update auth state first
      this.isAuthenticated = this.keycloak.authenticated || false;
      
      if (this.isAuthenticated) {
        // Wait for token
        const token = await this.keycloak.token;
        if (token) {
          localStorage.setItem('kc_token', token);
          console.log('🔹 Keycloak token saved in localStorage');
        }

        // Parse token to get claims
        const tokenParsed = this.keycloak.tokenParsed;
        if (!tokenParsed) return;

        // Extract roles from token
        this.userRoles = this.extractRolesFromToken(tokenParsed);
        console.log('🎭 User roles extracted:', this.userRoles);

        const keycloakId = tokenParsed['sub'];
        if (!keycloakId) {
          console.error('❌ Keycloak ID is missing in token');
          return;
        }

        console.log('Keycloak ID from token:', keycloakId);
        localStorage.setItem('employeeId', keycloakId);
        console.log('Saved employeeId in localStorage:', keycloakId);

        // Load user profile for other info
        this.userProfile = await this.keycloak.loadUserProfile();
        console.log('🔹 User profile loaded:', this.userProfile);

      }
    } catch (err) {
      console.error('❌ Error initializing user in AuthService:', err);
    }
  }

  private async loadUserInfo(): Promise<void> {
    try {
      this.userProfile = await this.keycloak.loadUserProfile();
      console.log('User profile loaded:', this.userProfile);
      
      const token = this.keycloak.tokenParsed;
      console.log('Token parsed:', token);
      
      if (token) {
        this.userRoles = this.extractRolesFromToken(token);
        console.log('🎭 User roles extracted:', this.userRoles);
      }
    } catch (error) {
      console.error('Failed to load user info:', error);
    }
  }

  private extractRolesFromToken(token: any): string[] {
    const roles: string[] = [];
    
    console.log('🔍 Extracting roles from token:', token);
    
    if (token.realm_access?.roles) {
      console.log('📋 Realm roles:', token.realm_access.roles);
      roles.push(...token.realm_access.roles);
    }
    
    if (token.resource_access) {
      for (const client in token.resource_access) {
        if (token.resource_access[client]?.roles) {
          console.log(`📋 ${client} roles:`, token.resource_access[client].roles);
          roles.push(...token.resource_access[client].roles);
        }
      }
    }
    
    console.log('✅ All extracted roles:', roles);
    return [...new Set(roles)];
  }

  async login(): Promise<void> {
    console.log('🔐 Login initiated');
    
    try {
      // Redirect to home page after login - NOT to add-note
      const redirectUri = `${window.location.origin}`;
      
      if (this.isAuthenticated) {
        console.log('Already authenticated, redirecting...');
        this.redirectBasedOnRole();
      } else {
        console.log('Not authenticated, redirecting to Keycloak login...');
        await this.keycloak.login({ redirectUri });
      }
    } catch (error) {
      console.error('Login error:', error);
      // Fallback to simple login
      await this.keycloak.login();
    }
  }

  async logout(): Promise<void> {
    console.log('🚪 Logout initiated');
    
    try {
      // Get redirect URI
      const redirectUri = `${window.location.origin}`;
      
      console.log('Calling keycloak.logout()...');
      
      // Perform Keycloak logout
      await this.keycloak.logout({ redirectUri });
      
    } catch (error) {
      console.error('Logout error:', error);
      this.forceClearAndRedirect();
    }
  }

  private forceClearAndRedirect(): void {
    console.warn('Forcing clear and redirect...');
    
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
    console.log('🔄 Redirecting based on roles:', this.userRoles);
    
    // IMPORTANT: Check for highest privilege role first
    if (this.hasRole('ADMIN')) {
      console.log('✅ Redirecting admin to dashboard');
      this.router.navigate(['/dashboard']);
    } else if (this.hasRole('MANAGER')) {
      console.log('✅ Redirecting manager to manager home');
      this.router.navigate(['/manager-home']);
    } else if (this.hasRole('EMPLOYEE')) {
      console.log('✅ Redirecting employee to add-note');
      this.router.navigate(['/add-note']);
    } else {
      console.log('⚠️ No specific role, redirecting to home');
      this.router.navigate(['/']);
    }
  }

  // Helper methods
  hasRole(role: string): boolean {
    const hasRole = this.userRoles.some(r => 
      r.toUpperCase() === role.toUpperCase()
    );
    console.log(`🔍 Checking role ${role}: ${hasRole}`);
    return hasRole;
  }

  isAdmin(): boolean {
    return this.hasRole('ADMIN');
  }

  getUserName(): string {
    return this.userProfile?.username || 
           this.userProfile?.email || 
           this.userProfile?.firstName || 
           'User';
  }

  getIsAuthenticated(): boolean {
    return this.isAuthenticated;
  }

  getUserRoles(): string[] {
    return [...this.userRoles];
  }

  getToken(): string | undefined {
    return this.keycloak.token;
  }

  // Debug method
  debugAuthState(): void {
    console.log('=== AUTH DEBUG ===');
    console.log('Authenticated:', this.isAuthenticated);
    console.log('Keycloak token present:', !!this.keycloak.token);
    console.log('Keycloak authenticated:', this.keycloak.authenticated);
    console.log('User Profile:', this.userProfile);
    console.log('User Roles:', this.userRoles);
    console.log('==================');
  }

  async getUserProfile() {
    return await this.keycloak.loadUserProfile();
  }
  // =====================
// Additional helper methods
// =====================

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

  // Fallback to userProfile
  if (this.userProfile) {
    const firstName = this.userProfile.firstName ?? '';
    const lastName = this.userProfile.lastName ?? '';
    const username = this.userProfile.username ?? 'Utilisateur';
    const fullName = `${firstName} ${lastName}`.trim();
    return fullName || username;
  }

  return 'Utilisateur';
}


}