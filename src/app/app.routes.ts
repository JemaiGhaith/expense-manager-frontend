import { Routes } from '@angular/router';
import { PublicComponent } from './public-component/public-component';
import { SignInUp } from './sign-in-up/sign-in-up';
import { AddNote } from './add-note/add-note';
import { canActivateAuthRole } from './guards/auth-role.guard';
import { ForbiddenComponent } from './forbidden/forbidden.component';

export const routes: Routes = [
  {
    path: '',
    component: PublicComponent
  },
  {
    path: 'login',
    component: SignInUp
  },
  {
    path: 'add-note',
    component: AddNote,
    canActivate: [canActivateAuthRole],
    data: { role: 'EMPLOYEE' }
  },
  {
    path: 'forbidden',
    component: ForbiddenComponent,
  },
  {
    path: 'dashboard',
    canActivate: [canActivateAuthRole],
    data: { role: 'ADMIN' },
    loadChildren: () =>
      import('./Dashboard/dashboard-routing-wrapper.module')
        .then(m => m.DashboardRoutingModule)
  },
  { path: '**', redirectTo: '' }
];
