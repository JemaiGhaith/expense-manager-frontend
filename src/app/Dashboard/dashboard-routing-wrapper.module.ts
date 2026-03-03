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
      { path: '', redirectTo: 'analytics', pathMatch: 'full' },
      {
        path: 'analytics',
        loadComponent: () =>
          import('./demo/dashboard/dash-analytics.component')
            .then(c => c.DashAnalyticsComponent)
      },
      {
        path: 'component',
        loadChildren: () =>
          import('./demo/ui-element/ui-basic.module')
            .then(m => m.UiBasicModule)
      },
      {
        path: 'chart',
        loadComponent: () =>
          import('./demo/chart-maps/core-apex.component')
            .then(c => c.CoreApexComponent)
      },
      {
        path: 'forms',
        loadComponent: () =>
          import('./demo/forms/form-elements/form-elements.component')
            .then(c => c.FormElementsComponent)
      },
      {
        path: 'tables',
        loadComponent: () =>
          import('./demo/tables/tbl-bootstrap/tbl-bootstrap.component')
            .then(c => c.TblBootstrapComponent)
      },
      {
        path: 'sample-page',
        loadComponent: () =>
          import('./demo/other/sample-page/sample-page.component')
            .then(c => c.SamplePageComponent)
      },
            // ✅ NOUVELLE ROUTE - À METTRE EN DEHORS DE reimbursements
      {
        path: 'validated-notes',
        loadComponent: () =>
          import('./demo/pages/reimbursements/validated-notes-list/validated-notes-list')
            .then(c => c.ValidatedNotesListComponent)
      },      // ==================== GESTION DES REMBOURSEMENTS ====================
      {
        path: 'reimbursements-pending',
        loadComponent: () =>
          import('./demo/pages/reimbursements/reimbursement-list/reimbursement-list')
            .then(c => c.ReimbursementListComponent)
      },
      {
        path: 'reimbursements-all',
        loadComponent: () =>
          import('./demo/pages/reimbursements/reimbursement-list/reimbursement-list')
            .then(c => c.ReimbursementListComponent)
      },
      {
        path: 'reimbursements-order/:id',
        loadComponent: () =>
          import('./demo/pages/reimbursements/order-details/order-details')
            .then(c => c.OrderDetailsComponent)
      },
      {
        path: 'reimbursements-note/:noteId',
        loadComponent: () =>
          import('./demo/pages/reimbursements/reimbursement-form/reimbursement-form')
            .then(c => c.ReimbursementFormComponent)
      },
      {
        path: 'reimbursements-employee/:employeeId',
        loadComponent: () =>
          import('./demo/pages/reimbursements/employee-history/employee-history')
            .then(c => c.EmployeeHistoryComponent)
      },
    ]
  },

  {
    path: 'auth',
    component: GuestComponent,
    children: [
      {
        path: 'register',
        loadComponent: () =>
          import('./demo/pages/authentication/sign-up/sign-up.component')
            .then(c => c.SignUpComponent)
      },
      {
        path: 'login',
        loadComponent: () =>
          import('./demo/pages/authentication/sign-in/sign-in.component')
            .then(c => c.SignInComponent)
      }
    ]
  },
    {
  path: 'users',
  loadComponent: () =>
    import('./demo/pages/users/list-users/list-users.component')
      .then(c => c.ListUsersComponent)
},
    {
  path: 'categories',
  loadComponent: () =>
    import('./demo/pages/categories/category-list/category-list')
      .then(c => c.CategoryListComponent)
},
 {
  path: 'projects',
  loadComponent: () =>
    import('./demo/pages/projects/project-list/project-list')
      .then(c => c.ProjectListComponent)
},
{
  path: 'departments',
  loadComponent: () =>
    import('./demo/pages/departments/department-list/department-list')
      .then(c => c.DepartmentListComponent)
},
{
  path: 'add-users',
  loadComponent: () =>
    import('./demo/pages/users/add-user-component/add-user-component')
      .then(c => c.AddUserComponent)
},
{
  path: 'update-user/:id',  // ✅ AJOUTER LE PARAMÈTRE :id
  loadComponent: () =>
    import('./demo/pages/users/update-user-component/update-user-component')
      .then(c => c.UpdateUserComponent)
},
{
  path: 'admin-profile',  // ✅ AJOUTER LE PARAMÈTRE :id
  loadComponent: () =>
    import('./demo/pages/admin-profile/admin-profile')
      .then(c => c.AdminProfileComponent)
},
  { path: '**', redirectTo: '' }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class DashboardRoutingModule {}
