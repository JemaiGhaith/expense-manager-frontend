import { Injectable } from '@angular/core';
import { CanActivate, Router } from '@angular/router';

import { map, catchError, of } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { ProfileService } from '../../services/profile.service';

@Injectable({
  providedIn: 'root'
})
export class PasswordChangeGuard implements CanActivate {

  constructor(
    private authService: AuthService,
    private profileService: ProfileService,
    private router: Router
  ) {}

  canActivate() {
    if (!this.authService.getIsAuthenticated()) {
      return true;
    }

    return this.profileService.checkPasswordStatus().pipe(
      map(response => {
        if (response.temporary) {
          // Stocker l'URL pour y revenir après
          localStorage.setItem('redirectUrl', this.router.url);
          
          // Rediriger vers la page d'accueil avec paramètre
          this.router.navigate(['/'], { 
            queryParams: { forcePasswordChange: 'true' }
          });
          return false;
        }
        return true;
      }),
      catchError(() => {
        // En cas d'erreur, laisser passer
        return of(true);
      })
    );
  }
}