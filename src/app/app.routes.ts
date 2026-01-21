import { Routes } from '@angular/router';
import { PublicComponent } from './public-component/public-component';

export const routes: Routes = [
  {
    path: '',
    component: PublicComponent,  // SSR works here
  },
{
    path: 'dashboard',
    loadChildren: () => import('./Dashboard/dashboard-routing-wrapper.module')
      .then(m => m.DashboardRoutingModule)
  },
  { path: '**', redirectTo: '' }
];
