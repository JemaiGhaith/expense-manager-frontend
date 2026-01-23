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

  console.log('🛡️ Auth Guard triggered for route:', route.url.map(u => u.path).join('/'));
  console.log('🔐 Authenticated:', authData.authenticated);
  console.log('🎭 Granted roles:', authData.grantedRoles);
  console.log('🌍 Realm roles:', authData.grantedRoles.realmRoles);
  console.log('📦 Resource roles:', authData.grantedRoles.resourceRoles);

  const requiredRole = route.data['role'];
  console.log('🎯 Required role:', requiredRole);

  if (!requiredRole) {
    console.warn('⚠️ No role defined on route');
    return false;
  }

  if (!authData.authenticated) {
    console.warn('🚫 User NOT authenticated → redirecting to login');

    sessionStorage.setItem(
      'redirectAfterLogin',
      '/' + route.url.map(u => u.path).join('/')
    );

    await keycloak.login({
      redirectUri: window.location.origin + '/add-note'
    });

    return false;
  }

  // 🔍 Load and log user profile
  try {
    const profile = await keycloak.loadUserProfile();
    console.log('👤 Keycloak profile:', profile);
  } catch (err) {
    console.error('❌ Failed to load Keycloak profile', err);
  }

  if (authData.grantedRoles.realmRoles?.includes(requiredRole)) {
    console.log('✅ Access GRANTED (role matched)');
    return true;
  }

  console.error('⛔ Access DENIED (role missing)');
  return router.parseUrl('/forbidden');
};

export const canActivateAuthRole: CanActivateFn =
  createAuthGuard(isAccessAllowed);
