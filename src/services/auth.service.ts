// auth.service.ts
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
  //  this.initialize();
  }

 /* private async initialize(): Promise<void> {
    try {
      this.isAuthenticated = await this.keycloak.init({
        onLoad: 'check-sso',
        silentCheckSsoRedirectUri: window.location.origin + '/assets/silent-check-sso.html',
        pkceMethod: 'S256'
      });

      if (this.isAuthenticated) {
        await this.loadUserInfo();
        console.log('Auth initialized - User authenticated');
      } else {
        console.log('Auth initialized - User not authenticated');
      }
    } catch (error) {
      console.error('Auth initialization failed:', error);
    }
  }
*/
  private async loadUserInfo(): Promise<void> {
    try {
      this.userProfile = await this.keycloak.loadUserProfile();
      console.log('User profile loaded:', this.userProfile);
      
      const token = this.keycloak.tokenParsed;
      console.log('Token parsed:', token);
      
      if (token) {
        this.userRoles = this.extractRolesFromToken(token);
        console.log('User roles extracted:', this.userRoles);
      }
    } catch (error) {
      console.error('Failed to load user info:', error);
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

  async login(): Promise<void> {
    console.log('🔐 Login initiated');
    
    try {
      // Always redirect to add-note after login
      const redirectUri = `${window.location.origin}/add-note`;
      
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
      // DO NOT clear localStorage/sessionStorage before logout
      // Let Keycloak handle the logout flow first
      
      // Get redirect URI
      const redirectUri = `${window.location.origin}`;
      
      console.log('Calling keycloak.logout()...');
      
      // Perform Keycloak logout - this will clear the Keycloak session
      await this.keycloak.logout({ redirectUri });
      
      // Keycloak will handle redirecting back to redirectUri
      // The session will be properly terminated
      
    } catch (error) {
      console.error('Logout error:', error);
      
      // If logout fails, fallback to clearing everything
      this.forceClearAndRedirect();
    }
  }

  private forceClearAndRedirect(): void {
    // Only use this as a fallback
    console.warn('Forcing clear and redirect...');
    
    // Clear local state
    this.isAuthenticated = false;
    this.userProfile = null;
    this.userRoles = [];
    
    // Clear storage
    localStorage.clear();
    sessionStorage.clear();
    
    // Clear cookies
    document.cookie.split(';').forEach(cookie => {
      const cookieName = cookie.split('=')[0].trim();
      document.cookie = `${cookieName}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
    });
    
    // Redirect to home
    window.location.href = '/';
  }

  private redirectBasedOnRole(): void {
    if (this.hasRole('ADMIN')) {
      console.log('Redirecting admin to dashboard');
      this.router.navigate(['/dashboard']);
    } else if (this.hasRole('EMPLOYEE')) {
      console.log('Redirecting user to add-note');
      this.router.navigate(['/add-note']);
    } else {
      console.log('No specific role, redirecting to home');
      this.router.navigate(['/']);
    }
  }

  // Helper methods
  hasRole(role: string): boolean {
    return this.userRoles.some(r => 
      r.toUpperCase() === role.toUpperCase()
    );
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
    console.log('User Profile:', this.userProfile);
    console.log('User Roles:', this.userRoles);
    console.log('==================');
  }



  async getUserProfile() {
    return await this.keycloak.loadUserProfile();
  }
}