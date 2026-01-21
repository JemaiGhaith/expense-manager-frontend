import { isPlatformBrowser } from '@angular/common';
import { AfterViewInit, Component, Inject, OnInit, PLATFORM_ID } from '@angular/core';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-public-component',
  standalone: true,
  imports: [RouterModule], // <-- added RouterModule for routerLink
  templateUrl: './public-component.html',
  styleUrls:[ './public-component.css'],
})
export class PublicComponent implements OnInit, AfterViewInit {
  isBrowser: boolean;

  constructor(
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    this.isBrowser = isPlatformBrowser(this.platformId);
  }

  ngOnInit(): void {
    // Initialization logic that should run on both server and client
  }

  ngAfterViewInit(): void {
    if (this.isBrowser) {
      this.initializeThirdPartyLibraries();
    }
  }

  private async initializeThirdPartyLibraries(): Promise<void> {
    try {
      await this.loadScript('assets/js/main.js');
      
      // Initialize libraries that need DOM elements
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
    // Initialize Swiper sliders if they exist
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