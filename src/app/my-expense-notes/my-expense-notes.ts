import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { ExpenseApiService } from '../../services/expense-api.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { UiStateService } from '../../services/ui-state.service';
import { AuthService } from '../../services/auth.service';
import { KeycloakService } from 'keycloak-angular';

@Component({
  selector: 'app-my-expense-notes',
  imports: [    
    CommonModule,
    RouterModule,
    ReactiveFormsModule,
    FormsModule,
  ],
  templateUrl: './my-expense-notes.html',
  styleUrls: ['./my-expense-notes.scss'], // <-- fixed typo
})
export class MyExpenseNotes implements OnInit {
  private authService = inject(AuthService);
  private keycloakService = inject(KeycloakService);

  employeeId!: string;  // <-- change from number to string
  notes: any[] = [];
  loading = true;

  constructor(
    public ui: UiStateService,
    private route: ActivatedRoute,
    private expenseService: ExpenseApiService
  ) {}

async ngOnInit(): Promise<void> { 
  try {
    // employeeId is now a string (Keycloak sub)
    this.employeeId = localStorage.getItem('employeeId')!; 
    
    console.log('Logged-in employeeId:', this.employeeId);
    
    this.loadNotes(); // load notes after setting the employeeId
  } catch (err) {
    console.error('Error loading user ID:', err);
    this.employeeId = 'fallback-id'; // fallback
    this.loadNotes();
  }
}


  loadNotes() {
    this.expenseService.getNotesByEmployee(this.employeeId).subscribe({
      next: data => {
        this.notes = data;
        this.loading = false;
      },
      error: () => this.loading = false
    });
  }

  getStatusBadge(status: string) {
    return {
      'EN_ATTENTE': 'badge bg-warning',
      'VALIDEE': 'badge bg-success',
      'REFUSEE': 'badge bg-danger'
    }[status] || 'badge bg-secondary';
  }

  logout(): void {
    console.log('Logout button clicked');
    this.ui.showLogoutConfirm = true;
  }

  cancelLogout(): void {
    console.log('Cancel clicked');
    this.ui.showLogoutConfirm = false;
  }

  async confirmLogout(): Promise<void> {
    console.log('Confirm clicked');
    this.ui.showLogoutConfirm = false;
    await this.authService.logout();
  }
}
