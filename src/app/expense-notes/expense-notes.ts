import { Component, inject, OnInit } from '@angular/core';
import { KeycloakService } from 'keycloak-angular';
import { ExpenseApiService } from '../../services/expense-api.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ExpenseNote } from '../model/expense-note.model';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-expense-notes',
  imports: [    
    CommonModule,
    RouterModule,
    ReactiveFormsModule,
    FormsModule,
  ],
  templateUrl: './expense-notes.html',
  styleUrls: ['./expense-notes.scss']
})
export class ExpenseNotes implements OnInit {
  private authService = inject(AuthService);
  expenseNotes: ExpenseNote[] = [];
  loading = true;
  error = false;

  ui = {
    showLogoutConfirm: false
  };

  constructor(
    private expenseService: ExpenseApiService,
    private keycloak: KeycloakService
  ) {}

  ngOnInit(): void {
    this.loadAllNotes();
  }

  loadAllNotes(): void {
    this.expenseService.getAllExpenseNotes().subscribe({
      next: data => {
        this.expenseNotes = data;
        this.loading = false;
      },
      error: () => {
        this.error = true;
        this.loading = false;
      }
    });
  }

  getStatusClass(status?: string): string {
    switch (status) {
      case 'VALIDEE': return 'badge bg-success';
      case 'REFUSEE': return 'badge bg-danger';
      case 'EN_ATTENTE': return 'badge bg-warning text-dark';
      default: return 'badge bg-secondary';
    }
  }

  // ====================
  // DÉCONNEXION
  // ====================
  



  // 🔹 LOGOUT METHOD ADDED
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
