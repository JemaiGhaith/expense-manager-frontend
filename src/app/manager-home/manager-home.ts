import { Component, inject, OnInit, output } from '@angular/core';
import { KeycloakService } from 'keycloak-angular';
import { ExpenseApiService } from '../../services/expense-api.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ExpenseNote, ExpenseStatus } from '../model/expense-note.model';
import { AuthService } from '../../services/auth.service';
import { NavGroupComponent } from '../Dashboard/theme/layout/admin/navigation/nav-content/nav-group/nav-group.component';
import { CardComponent } from '../Dashboard/theme/shared/components/card/card.component';
import { NgScrollbarModule } from 'ngx-scrollbar';
import { NavLeftComponent } from '../Dashboard/theme/layout/admin/nav-bar/nav-left/nav-left.component';
import { NavRightComponent } from '../Dashboard/theme/layout/admin/nav-bar/nav-right/nav-right.component';
import { SharedModule } from '../Dashboard/theme/shared/shared.module';
import { UserApiService } from '../../services/user-api.service';
import { map, catchError, of, forkJoin } from 'rxjs';

@Component({
  selector: 'app-manager-home',
  standalone: true,
  imports: [
    CommonModule, 
    RouterModule, 
    ReactiveFormsModule, 
    FormsModule,    
    NgScrollbarModule,
    NavGroupComponent,
    CardComponent,
    SharedModule,
     NavLeftComponent,
     NavRightComponent, 
    
  ],
  templateUrl: './manager-home.html',
  styleUrl: './manager-home.scss',
})
export class ManagerHome implements OnInit {

  private authService = inject(AuthService);

  expenseNotes: ExpenseNote[] = [];
  selectedNote: ExpenseNote | null = null;

   // public props
  menuClass: boolean;
  collapseStyle: string;
  windowWidth: number;

  NavCollapse = output();
  NavCollapsedMob = output();
  loading = true;
  error = false;

  // ✅ expose enum to template
  ExpenseStatus = ExpenseStatus;

  ui = { showLogoutConfirm: false };

  constructor(
    private expenseService: ExpenseApiService,
    private keycloak: KeycloakService,
      private userService: UserApiService, // <-- inject

  ) {
    this.menuClass = false;
    this.collapseStyle = 'none';
    this.windowWidth = window.innerWidth;
  }

  ngOnInit(): void {
    this.loadAllNotes();
  }

loadAllNotes(): void {
  this.expenseService.getAllExpenseNotes().subscribe({
    next: notes => {
      console.log('Expense notes fetched:', notes);

      const observables = notes.map(note =>
        this.userService.getUserById(note.employeeId)
          .pipe(
            map(user => {
              console.log(`User fetched for employeeId ${note.employeeId}:`, user);
              note.employeeName = `${user.firstName} ${user.lastName}`;
              return note;
            }),
            catchError(err => {
              console.error(`Failed to fetch user for employeeId ${note.employeeId}:`, err);
              note.employeeName = 'Unknown';
              return of(note);
            })
          )
      );

      forkJoin(observables).subscribe({
        next: updatedNotes => {
          console.log('All notes after mapping users:', updatedNotes);
          this.expenseNotes = updatedNotes;
          this.loading = false;
        },
        error: err => {
          console.error('Error in forkJoin:', err);
          this.error = true;
          this.loading = false;
        }
      });
    },
    error: err => {
      console.error('Failed to fetch expense notes:', err);
      this.error = true;
      this.loading = false;
    }
  });
}



  // ✅ Add these helper methods for statistics
  getPendingCount(notes: ExpenseNote[]): number {
    return notes.filter(note => note.status === ExpenseStatus.EN_ATTENTE).length;
  }

  getValidatedCount(notes: ExpenseNote[]): number {
    return notes.filter(note => note.status === ExpenseStatus.VALIDEE).length;
  }

  getRejectedCount(notes: ExpenseNote[]): number {
    return notes.filter(note => note.status === ExpenseStatus.REFUSEE).length;
  }

  getTotalAmount(notes: ExpenseNote[]): number {
    return notes.reduce((total, note) => total + (note.totalAmount || 0), 0);
  }

  getStatusClass(status?: ExpenseStatus): string {
    switch (status) {
      case ExpenseStatus.VALIDEE: return 'badge bg-success';
      case ExpenseStatus.REFUSEE: return 'badge bg-danger';
      case ExpenseStatus.EN_ATTENTE: return 'badge bg-warning text-dark';
      case ExpenseStatus.REMBOURSEE: return 'badge bg-info';
      default: return 'badge bg-secondary';
    }
  }

  selectNote(note: ExpenseNote): void {
    this.selectedNote = note;
  }

  closeDetails(): void {
    this.selectedNote = null;
  }

  validate(note: ExpenseNote): void {
    if (note.status !== ExpenseStatus.EN_ATTENTE) return;
    note.status = ExpenseStatus.VALIDEE;
  }

  reject(note: ExpenseNote): void {
    if (note.status !== ExpenseStatus.EN_ATTENTE) return;
    note.status = ExpenseStatus.REFUSEE;
  }

  logout(): void {
    this.ui.showLogoutConfirm = true;
  }

  cancelLogout(): void {
    this.ui.showLogoutConfirm = false;
  }

  async confirmLogout(): Promise<void> {
    this.ui.showLogoutConfirm = false;
    await this.authService.logout();
  }

  navMob(): void {
    // Optional: logic for mobile menu
  }

  fireOutClick(): void {
    // Optional: logic when clicking outside sidebar
  }


  // public method
  toggleMobOption() {
    this.menuClass = !this.menuClass;
    this.collapseStyle = this.menuClass ? 'block' : 'none';
  }

  navCollapse() {
    if (this.windowWidth >= 992) {
      this.NavCollapse.emit();
    }
  }

  navCollapseMob() {
    if (this.windowWidth < 992) {
      this.NavCollapsedMob.emit();
    }
  }
  
}


