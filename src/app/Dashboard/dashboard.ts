// Angular imports
import { Component, OnInit, AfterViewInit, OnDestroy, inject, HostListener } from '@angular/core';
import { NavigationEnd, Router, RouterModule } from '@angular/router';

// Project imports
import { SpinnerComponent } from './theme/shared/components/spinner/spinner.component';
import { DashboardScriptLoaderService } from './dashboard-script-loader';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterModule, SpinnerComponent],
  templateUrl: './dashboard.html',
  styleUrls: ['./dashboard.css'],
})
export class Dashboard implements OnInit, AfterViewInit, OnDestroy {

  private router = inject(Router);
  private scriptLoader = inject(DashboardScriptLoaderService);

  ngOnInit(): void {
    // Scroll to top on navigation
    this.router.events.subscribe(evt => {
      if (evt instanceof NavigationEnd) {
        window.scrollTo(0, 0);
      }
    });
  }

  // ← Add this method here
  async ngAfterViewInit(): Promise<void> {
    if (!this.scriptLoader) return;

    try {
      // Wait until scripts load
      await this.scriptLoader.loadDashboardScripts();

      // Wait until DOM is fully rendered
      setTimeout(() => {
        this.attachSidebarListeners();
        this.attachProfileListeners();
      }, 100); // increase if necessary
    } catch (error) {
      console.error('Dashboard scripts failed to load:', error);
    }
  }

  // ← Add these two private methods below ngAfterViewInit
  private attachSidebarListeners(): void {
    const sidebar = document.querySelector('.messages-sidebar');
    if (sidebar) {
      sidebar.addEventListener('click', () => {
        sidebar.classList.toggle('open');
      });

      // Close sidebar if clicking outside
      document.addEventListener('click', (e) => {
        if (!sidebar.contains(e.target as Node)) {
          sidebar.classList.remove('open');
        }
      });
    }
  }

  private attachProfileListeners(): void {
    const profile = document.querySelector('.drp-user');
    if (profile) {
      profile.addEventListener('click', () => {
        const profileMenu = profile.querySelector('.profile-notification');
        profileMenu?.classList.toggle('show');
      });

      // Close profile if clicking outside
      document.addEventListener('click', (e) => {
        const profileMenu = profile.querySelector('.profile-notification');
        if (profileMenu && !profile.contains(e.target as Node)) {
          profileMenu.classList.remove('show');
        }
      });
    }
  }

  ngOnDestroy(): void {
    this.scriptLoader.cleanup();
  }
}
