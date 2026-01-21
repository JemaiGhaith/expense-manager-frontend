import { Routes } from '@angular/router';
import { PublicComponent } from './public-component/public-component';
import { SignInComponent } from './Dashboard/demo/pages/authentication/sign-in/sign-in.component';
import { SignInUp } from './sign-in-up/sign-in-up';
import { AddNote } from './add-note/add-note';

export const routes: Routes = [
  {
    path: '',
    component: PublicComponent,  
    // SSR works here

  },
  {
    path :'login',
    component : SignInUp
  },
  {
    path :'add-note',
    component : AddNote
  },
{
    path: 'dashboard',
    loadChildren: () => import('./Dashboard/dashboard-routing-wrapper.module')
      .then(m => m.DashboardRoutingModule)
  },
  { path: '**', redirectTo: '' }
];
