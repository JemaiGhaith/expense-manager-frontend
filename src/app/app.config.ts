/*import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { includeBearerTokenInterceptor } from 'keycloak-angular';
import { provideKeycloak } from 'keycloak-angular';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),

    provideRouter(routes),

    provideHttpClient(
      withInterceptors([includeBearerTokenInterceptor])
    ),

    provideKeycloak({
      config: {
        url: 'http://localhost:8090',
        realm: 'manel-realm',
        clientId: 'expense-app'
      },
      initOptions: {
        onLoad: 'check-sso',     // 🔥 login seulement via guard
        checkLoginIframe: false,
        pkceMethod: 'S256',
                enableLogging: true // Active les logs Keycloak

      }
    })
  ]
};
*/
import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideKeycloakAngular } from './keycloak.config';
import { includeBearerTokenInterceptor, KeycloakService } from 'keycloak-angular';
import { provideAnimations } from '@angular/platform-browser/animations';
import { CurrencyService } from '../services/currency.service';

export const appConfig: ApplicationConfig = {
providers: [
  provideKeycloakAngular(),
KeycloakService,
provideBrowserGlobalErrorListeners(),
provideZoneChangeDetection({ eventCoalescing: true }),
provideRouter(routes),
provideAnimations() ,// ✅ enables Angular animations
provideHttpClient(withInterceptors([includeBearerTokenInterceptor])
),
CurrencyService, // ✅ AJOUT DU SERVICE
]};