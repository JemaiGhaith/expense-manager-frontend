import { inject } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  Router,
  RouterStateSnapshot,
  UrlTree
} from '@angular/router';
import { AuthGuardData, createAuthGuard } from 'keycloak-angular';
import Keycloak from 'keycloak-js';

const isAccessAllowed = async (
  route: ActivatedRouteSnapshot,
  __: RouterStateSnapshot,
  authData: AuthGuardData
): Promise<boolean | UrlTree> => {

  const keycloak = inject(Keycloak);
  const router = inject(Router);

  const requiredRole = route.data['role'];

  if (!requiredRole) {
    return false;
  }

  if (!authData.authenticated) {
    await keycloak.login({
      redirectUri: window.location.origin + '/add-note'
    });
    return false;
  }

  if (authData.grantedRoles.realmRoles?.includes(requiredRole)) {
    return true;
  }

  return router.parseUrl('/forbidden');
};

export const canActivateAuthRole: CanActivateFn =
  createAuthGuard(isAccessAllowed);
