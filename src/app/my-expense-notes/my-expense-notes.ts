import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { ExpenseApiService } from '../../services/expense-api.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { UiStateService } from '../../services/ui-state.service';
import { AuthService } from '../../services/auth.service';
import { KeycloakService } from 'keycloak-angular';
import { Category } from '../add-note/add-note';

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
categories: Category[] = [];

  constructor(
    public ui: UiStateService,
    private route: ActivatedRoute,
    private expenseService: ExpenseApiService
  ) {}
selectedLines: any[] = [];
showDetailsModal = false;

openDetails(noteId: number) {
  this.expenseService.getExpenseLines(noteId).subscribe({
    next: (lines) => {
      this.selectedLines = lines;
      this.showDetailsModal = true;
    },
    error: (err) => {
      console.error('Erreur chargement lignes', err);
    }
  });
}

closeModal() {
  this.showDetailsModal = false;
}

async ngOnInit(): Promise<void> { 

  this.loadCategories();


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


  categoryMap = new Map<number, string>();

loadCategories() {
  this.expenseService.getCategories().subscribe(data => {
data.forEach(c => {
  if (c.id !== undefined) {
    this.categoryMap.set(c.id, c.name);
  }
});
  });
}

getCategoryName(categoryId: number | null): string {
  return categoryId ? this.categoryMap.get(categoryId) || '—' : '—';
}

}
