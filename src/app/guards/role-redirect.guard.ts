import { inject } from '@angular/core';
import {
  CanActivateFn,
  Router
} from '@angular/router';
import { AuthService } from '../../services/auth.service';

export const roleRedirectGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  
  console.log('🛂 Role redirect guard triggered');
  
  if (authService.getIsAuthenticated()) {
    const userRoles = authService.getUserRoles();
    console.log('User is authenticated, roles:', userRoles);
    
    // Check for highest privilege role first
    if (authService.hasRole('ADMIN')) {
      console.log('🔄 Redirecting ADMIN to dashboard');
      return router.parseUrl('/dashboard');
    } else if (authService.hasRole('MANAGER')) {
      console.log('🔄 Redirecting MANAGER to manager home');
      return router.parseUrl('/manager-home');
    } else if (authService.hasRole('EMPLOYEE')) {
      console.log('🔄 Redirecting EMPLOYEE to add-note');
      return router.parseUrl('/employee-home');
    } else {
      console.log('ℹ️ User has no specific role, staying on home');
      return true;
    }
  }
  
  // If not logged in, allow access to home page
  console.log('ℹ️ User not authenticated, allowing access to home');
  return true;
};