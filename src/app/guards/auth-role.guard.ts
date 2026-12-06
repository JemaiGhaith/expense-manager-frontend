// auth-role.guard.ts
import { inject } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  Router,
  RouterStateSnapshot,
  UrlTree
} from '@angular/router';
import { AuthGuardData, createAuthGuard } from 'keycloak-angular';

const isAccessAllowed = async (
  route: ActivatedRouteSnapshot,
  __: RouterStateSnapshot,
  authData: AuthGuardData
): Promise<boolean | UrlTree> => {
    
  const { authenticated, grantedRoles } = authData;
  const requiredRole = route.data['role'];
  const router = inject(Router);

  console.log('🔐 Auth Guard Debug:');
  console.log('  - Authenticated:', authenticated);
  console.log('  - Required Role:', requiredRole);
  console.log('  - Granted Realm Roles:', grantedRoles.realmRoles);
  console.log('  - Granted Resource Roles:', grantedRoles.resourceRoles);

  if (!authenticated) {
    console.log('  ❌ Not authenticated - redirecting to forbidden');
    return router.parseUrl('/forbidden');
  }

  if (!requiredRole) {
    console.log('  ✅ No role required - allowing access');
    return true;
  }

  // Enhanced role checking
  const hasRequiredRole = (role: string): boolean => {
    // Check realm roles (case insensitive)
    if (grantedRoles.realmRoles && Array.isArray(grantedRoles.realmRoles)) {
      const hasRealmRole = grantedRoles.realmRoles.some(
        r => r.toUpperCase() === role.toUpperCase()
      );
      if (hasRealmRole) return true;
    }
    
    // Check resource roles (case insensitive)
    if (grantedRoles.resourceRoles) {
      for (const client in grantedRoles.resourceRoles) {
        const clientRoles = grantedRoles.resourceRoles[client];
        if (Array.isArray(clientRoles)) {
          const hasClientRole = clientRoles.some(
            r => r.toUpperCase() === role.toUpperCase()
          );
          if (hasClientRole) return true;
        }
      }
    }
    
    return false;
  };

  if (hasRequiredRole(requiredRole)) {
    console.log('  ✅ Access granted - user has required role');
    return true;
  }

  console.log('  ❌ Access denied - insufficient permissions');
  
  // Redirect admin users to dashboard instead of forbidden
  if (hasRequiredRole('ADMIN')) {
    console.log('  ⚠️ User is ADMIN, redirecting to dashboard');
    return router.parseUrl('/dashboard');
  }
  
  return router.parseUrl('/forbidden');
};

export const canActivateAuthRole: CanActivateFn = createAuthGuard(isAccessAllowed);