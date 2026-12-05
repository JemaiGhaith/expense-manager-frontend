import { Routes } from '@angular/router';
import { PublicComponent } from './public-component/public-component';
import { SignInUp } from './sign-in-up/sign-in-up';
import { AddNote } from './add-note/add-note';
import { canActivateAuthRole } from './guards/auth-role.guard';
import { ForbiddenComponent } from './forbidden/forbidden.component';
import { MyExpenseNotes } from './my-expense-notes/my-expense-notes';
import { ExpenseNotes } from './expense-notes/expense-notes';
import { roleRedirectGuard } from './guards/role-redirect.guard'; // Add this import
import { ManagerHome } from './manager-home/manager-home';
import { EmployeeHome } from './employee-home/employee-home';
import { CategoryListComponent } from './Dashboard/demo/pages/categories/category-list/category-list';
import { ProjectListComponent } from './Dashboard/demo/pages/projects/project-list/project-list';
import { DepartmentListComponent } from './Dashboard/demo/pages/departments/department-list/department-list';
import { AdminProfileComponent } from './Dashboard/demo/pages/admin-profile/admin-profile';
import { ManagerProfileComponent } from './profiles/manager-profile/manager-profile';
import { EmployeeProfileComponent } from './profiles/employee-profile/employee-profile';

import { Rules } from './rules/rules';
import { PasswordChangeGuard } from './guards/password-change.guard';
import { EmployeeProjectsComponent } from './employee-projects.component/employee-projects.component';
import { Chatbot } from './chatbot/chatbot';
import { NotificationHistoryComponent } from './notification-history/notification-history';
import { EmployeeRulesComponent } from './rules/employee-rules/employee-rules';
import { ManagerRulesComponent } from './rules/manager-rules/manager-rules';

export const routes: Routes = [
  {
    path: '',
    component: PublicComponent,
    canActivate: [roleRedirectGuard] // Add guard to home page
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
    path: 'Myexpense-notes', 
    component: MyExpenseNotes 
  },
  
  { 
    path: 'my-projects', 
    component: EmployeeProjectsComponent 
  },
  { 
    path: 'manager-home', 
    component: ManagerHome,
    canActivate: [canActivateAuthRole,PasswordChangeGuard],
    data: { role: 'MANAGER' }
  },
  { 
    path: 'employee-home', 
    component: EmployeeHome,
     canActivate: [PasswordChangeGuard],
  },
  { 
    path: 'expense-notes', 
    component: ExpenseNotes,
    canActivate: [canActivateAuthRole],
    data: { role: 'MANAGER' }
  },
  {
    path: 'forbidden',
    component: ForbiddenComponent,
  },
    {
    path: 'rules',
    component: Rules,
  },
      {
    path: 'chatbot',
    component: Chatbot,
  },
    {
    path: 'category-list',
    component: CategoryListComponent,
  },
  {
    path: 'project-list',
    component: ProjectListComponent,
  },

   {
    path: 'department-list',
    component: DepartmentListComponent,
  },
  {
    path: 'notifications',
    component: NotificationHistoryComponent,
  },
  { path: 'employee-rules', component: EmployeeRulesComponent },
  { path: 'manager-rules', component: ManagerRulesComponent },
  {
    path: 'dashboard',
    canActivate: [canActivateAuthRole],
    data: { role: 'ADMIN' },
    loadChildren: () =>
      import('./Dashboard/dashboard-routing-wrapper.module')
        .then(m => m.DashboardRoutingModule)
  },
{
  path: 'manager-profile',
  component: ManagerProfileComponent,
  canActivate: [canActivateAuthRole],
  data: { role: 'MANAGER' }
},
{
  path: 'employee-profile',
  component: EmployeeProfileComponent,
  canActivate: [canActivateAuthRole],
  data: { role: 'EMPLOYEE' }
},
  { path: '**', redirectTo: '' }
];