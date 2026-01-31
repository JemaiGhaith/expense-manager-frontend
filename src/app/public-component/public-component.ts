import { isPlatformBrowser } from '@angular/common';
import { AfterViewInit, Component, inject, Inject, OnInit, PLATFORM_ID } from '@angular/core';
import { RouterModule } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-public-component',
  standalone: true,
  imports: [RouterModule],
  templateUrl: './public-component.html',
  styleUrls: ['./public-component.css'],
})
export class PublicComponent implements OnInit, AfterViewInit {
  isBrowser: boolean;
  private authService = inject(AuthService);

  constructor(
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    this.isBrowser = isPlatformBrowser(this.platformId);
  }

  ngOnInit(): void {
    // Check if user is authenticated and redirect if needed
    if (this.isBrowser) {
      setTimeout(() => {
        if (this.isAuthenticated) {
          console.log('🔄 User is authenticated on home page, checking for redirect...');
          // The roleRedirectGuard will handle the redirect
        }
      }, 100);
    }
  }

  ngAfterViewInit(): void {
    if (this.isBrowser) {
      this.initializeThirdPartyLibraries();
    }
  }

  async login(): Promise<void> {
    console.log('🔐 Login button clicked');
    await this.authService.login();
  }

  async logout(): Promise<void> {
    await this.authService.logout();
  }

  get isAuthenticated(): boolean {
    return this.authService.getIsAuthenticated();
  }

  get userName(): string {
    return this.authService.getUserName();
  }

  // Add a method to debug auth state
  debugAuth(): void {
    console.log('=== DEBUG AUTH ===');
    this.authService.debugAuthState();
  }

  // Rest of your existing methods...
  private async initializeThirdPartyLibraries(): Promise<void> {
    try {
      await this.loadScript('assets/js/main.js');
      this.initializeAOS();
      this.initializeSwiper();
      this.initializePureCounter();
    } catch (error) {
      console.error('Failed to initialize third-party libraries:', error);
    }
  }

  private loadScript(src: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.isBrowser) {
        resolve();
        return;
      }

      const script = document.createElement('script');
      script.src = src;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error(`Failed to load script: ${src}`));
      document.head.appendChild(script);
    });
  }

  private initializeAOS(): void {
    if (typeof (window as any).AOS !== 'undefined') {
      (window as any).AOS.init({
        duration: 1000,
        easing: 'ease-in-out',
        once: true,
        mirror: false
      });
    }
  }

  private initializeSwiper(): void {
    const swiperElements = document.querySelectorAll('.init-swiper');
    swiperElements.forEach(element => {
      const configScript = element.querySelector('.swiper-config');
      if (configScript) {
        try {
          const config = JSON.parse(configScript.textContent || '{}');
          new (window as any).Swiper(element, config);
        } catch (e) {
          console.error('Failed to parse Swiper config:', e);
        }
      }
    });
  }

  private initializePureCounter(): void {
    if ((window as any).PureCounter) {
      new (window as any).PureCounter();
    }
  }
}