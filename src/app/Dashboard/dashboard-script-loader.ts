// src/app/services/dashboard-script-loader.service.ts
import { Injectable, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

@Injectable({
  providedIn: 'root'
})
export class DashboardScriptLoaderService {
  private isBrowser: boolean;
  private scriptsLoaded = false;

  constructor(@Inject(PLATFORM_ID) private platformId: Object) {
    this.isBrowser = isPlatformBrowser(this.platformId);
  }

  loadDashboardScripts(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.isBrowser) {
        resolve();
        return;
      }

      if (this.scriptsLoaded) {
        resolve();
        return;
      }

      // Load dashboard-specific styles
      this.loadDashboardStyles();
      
      // Load dashboard scripts with delay to ensure Angular is ready
      setTimeout(() => {
        this.loadScriptsSequentially()
          .then(() => {
            this.scriptsLoaded = true;
            resolve();
          })
          .catch(reject);
      }, 100);
    });
  }

  private loadDashboardStyles(): void {
    // Add dashboard-specific CSS
    const styles = [
      'assets/css/dashboard-styles.css'  // Add your dashboard CSS here
    ];

    styles.forEach(href => {
      if (!document.querySelector(`link[href="${href}"]`)) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        document.head.appendChild(link);
      }
    });
  }

  private loadScriptsSequentially(): Promise<void> {
    const scripts = [
      'assets/js/global-scripts.js',
      'assets/js/dashboard-scripts.js'
    ];

    let currentIndex = 0;
    
    const loadNextScript = (): Promise<void> => {
      if (currentIndex >= scripts.length) {
        return Promise.resolve();
      }

      const src = scripts[currentIndex];
      currentIndex++;

      return this.loadSingleScript(src)
        .then(() => {
          console.log(`Loaded: ${src}`);
          return loadNextScript();
        })
        .catch(error => {
          console.warn(`Failed to load ${src}:`, error);
          // Continue loading other scripts even if one fails
          return loadNextScript();
        });
    };

    return loadNextScript();
  }

  private loadSingleScript(src: string): Promise<void> {
    return new Promise((resolve, reject) => {
      // Check if already loaded
      if (document.querySelector(`script[src="${src}"]`)) {
        resolve();
        return;
      }

      const script = document.createElement('script');
      script.src = src;
      script.async = false; // Load sequentially
      
      // Wrap script in error handling
      const originalOnError = script.onerror;
      script.onerror = (error) => {
        console.error(`Script load error for ${src}:`, error);
        reject(error);
      };
      
      script.onload = () => {
        // Wait a bit for script to initialize
        setTimeout(resolve, 50);
      };

      document.body.appendChild(script); // Append to body, not head
    });
  }

  cleanup(): void {
    // Optional: Remove dashboard scripts when leaving dashboard
    if (this.isBrowser) {
      const dashboardScripts = document.querySelectorAll('script[src*="dashboard"], script[src*="global"]');
      dashboardScripts.forEach(script => script.remove());
      this.scriptsLoaded = false;
    }
  }
}