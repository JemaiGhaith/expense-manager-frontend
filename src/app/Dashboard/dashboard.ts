// Angular imports
import { Component, OnInit, AfterViewInit, OnDestroy, inject } from '@angular/core';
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
    this.router.events.subscribe(evt => {
      if (evt instanceof NavigationEnd) {
        window.scrollTo(0, 0);
      }
    });
  }

  async ngAfterViewInit(): Promise<void> {
    try {
      await this.scriptLoader.loadDashboardScripts();
    } catch (error) {
      console.error('Dashboard scripts failed to load:', error);
    }
  }

  ngOnDestroy(): void {
    // Optional cleanup (recommended if you re-enter dashboard often)
    this.scriptLoader.cleanup();
  }
}
