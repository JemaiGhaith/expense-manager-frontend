import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AdminComponent } from './theme/layout/admin/admin.component';
import { GuestComponent } from './theme/layout/guest/guest.component';
import { canActivateAuthRole } from '../guards/auth-role.guard';

const routes: Routes = [
  {
    path: '',
    component: AdminComponent,
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      
      // Dashboard
     /*  {
        path: 'analytics',
        loadComponent: () => import('./demo/dashboard/dash-analytics.component').then(c => c.DashAnalyticsComponent)
      }, */
      {
        path: 'component',
        loadChildren: () => import('./demo/ui-element/ui-basic.module').then(m => m.UiBasicModule)
      },
      {
        path: 'chart',
        loadComponent: () => import('./demo/chart-maps/core-apex.component').then(c => c.CoreApexComponent)
      },
      {
        path: 'forms',
        loadComponent: () => import('./demo/forms/form-elements/form-elements.component').then(c => c.FormElementsComponent)
      },
      {
        path: 'tables',
        loadComponent: () => import('./demo/tables/tbl-bootstrap/tbl-bootstrap.component').then(c => c.TblBootstrapComponent)
      },
      {
        path: 'sample-page',
        loadComponent: () => import('./demo/other/sample-page/sample-page.component').then(c => c.SamplePageComponent)
      },
{
        path: '',
        loadComponent: () => import('./demo/pages/admin-dashboard/admin-dashboard').then(c => c.AdminDashboard)
      },
      // ✅ GESTION DES REMBOURSEMENTS
      {
        path: 'validated-notes',
        loadComponent: () => import('./demo/pages/reimbursements/validated-notes-list/validated-notes-list').then(c => c.ValidatedNotesListComponent)
      },
      {
        path: 'reimbursements-pending',
        loadComponent: () => import('./demo/pages/reimbursements/reimbursement-list/reimbursement-list').then(c => c.ReimbursementListComponent)
      },
      {
        path: 'archive',
        loadComponent: () => import('./demo/pages/reimbursements/note-archive/note-archive').then(c => c.NoteArchiveComponent)
      },
      {
        path: 'reimbursements-order/:id',
        loadComponent: () => import('./demo/pages/reimbursements/order-details/order-details').then(c => c.OrderDetailsComponent)
      },
      {
        path: 'reimbursements-note/:noteId',
        loadComponent: () => import('./demo/pages/reimbursements/reimbursement-form/reimbursement-form').then(c => c.ReimbursementFormComponent)
      },

      // ✅ GESTION DES UTILISATEURS
      {
        path: 'users',
        loadComponent: () => import('./demo/pages/users/list-users/list-users.component').then(c => c.ListUsersComponent)
      },
      {
        path: 'add-users',
        loadComponent: () => import('./demo/pages/users/add-user-component/add-user-component').then(c => c.AddUserComponent)
      },
      {
        path: 'update-user/:id',
        loadComponent: () => import('./demo/pages/users/update-user-component/update-user-component').then(c => c.UpdateUserComponent)
      },

      // ✅ GESTION DES CATÉGORIES
      {
        path: 'categories',
        loadComponent: () => import('./demo/pages/categories/category-list/category-list').then(c => c.CategoryListComponent)
      },

      // ✅ GESTION DES PROJETS
      {
        path: 'projects',
        loadComponent: () => import('./demo/pages/projects/project-list/project-list').then(c => c.ProjectListComponent)
      },

      // ✅ GESTION DES DÉPARTEMENTS
      {
        path: 'departments',
        loadComponent: () => import('./demo/pages/departments/department-list/department-list').then(c => c.DepartmentListComponent)
      },

      // ✅ PROFIL ADMIN
      {
        path: 'admin-profile',
        loadComponent: () => import('./demo/pages/admin-profile/admin-profile').then(c => c.AdminProfileComponent)
      },
      {
        path: 'notifications',
        loadComponent: () => import('./theme/layout/admin/nav-bar/nav-right/admin-notification-history/admin-notification-history')
          .then(c => c.AdminNotificationHistoryComponent)
      },
      {
        path: 'projects-dashboard',
        loadComponent: () => import('./demo/pages/admin-project-dashboard/admin-project-dashboard')
          .then(c => c.AdminProjectDashboardComponent)
      },    ]
  },

  // Routes pour Guest (sans navigation)
  {
    path: 'auth',
    component: GuestComponent,
    children: [
      {
        path: 'register',
        loadComponent: () => import('./demo/pages/authentication/sign-up/sign-up.component').then(c => c.SignUpComponent)
      },
      {
        path: 'login',
        loadComponent: () => import('./demo/pages/authentication/sign-in/sign-in.component').then(c => c.SignInComponent)
      }
    ]
  },

  { path: '**', redirectTo: '' }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class DashboardRoutingModule {}