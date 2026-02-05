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
  styleUrls: ['./my-expense-notes.scss'],
})
export class MyExpenseNotes implements OnInit {
  private authService = inject(AuthService);
  private keycloakService = inject(KeycloakService);

  employeeId!: string;
  employeeName: string = '';
  notes: any[] = [];
  loading = true;
  categories: Category[] = [];
  
  // Pagination
  currentPage = 1;
  itemsPerPage = 5;
  totalPages = 1;
  pagesArray: number[] = [];

  // User profile and notifications
  notifications: any[] = [];
  notificationCount: number = 0;
  
  // UI State
  ui = { showLogoutConfirm: false };

  constructor(
    public uiState: UiStateService,
    private route: ActivatedRoute,
    private expenseService: ExpenseApiService
  ) {}

  selectedLines: any[] = [];
  showDetailsModal = false;

  async ngOnInit(): Promise<void> { 
    // Initialize user data
    await this.initializeUserData();
    
    this.loadCategories();
    this.loadNotes();
    this.generateNotifications();
  }

  private async initializeUserData(): Promise<void> {
    try {
      this.employeeId = this.authService.getEmployeeId() || localStorage.getItem('employeeId') || 'unknown';
      this.employeeName = this.authService.getFullName() || 'Utilisateur';
      
      console.log('Logged-in employeeId:', this.employeeId);
      console.log('Employee name:', this.employeeName);
    } catch (err) {
      console.error('Error loading user ID:', err);
      this.employeeId = 'fallback-id';
      this.employeeName = 'Utilisateur';
    }
  }

  // User profile methods
  getInitials(): string {
    if (!this.employeeName) return 'U';
    const names = this.employeeName.split(' ');
    if (names.length === 1) return names[0].charAt(0).toUpperCase();
    return (names[0].charAt(0) + names[names.length - 1].charAt(0)).toUpperCase();
  }

  // Notifications methods
  private generateNotifications(): void {
    this.notifications = [];
    
    // Check for rejected notes
    const rejectedCount = this.notes.filter(n => n.status === 'REFUSEE').length;
    if (rejectedCount > 0) {
      this.notifications.push({
        type: 'rejected',
        title: `${rejectedCount} note(s) rejetée(s)`,
        message: 'Veuillez vérifier les commentaires et apporter les corrections nécessaires',
        time: 'Aujourd\'hui',
        read: false
      });
    }
    
    // Check for pending notes
    const pendingCount = this.notes.filter(n => n.status === 'EN_ATTENTE').length;
    if (pendingCount > 0) {
      this.notifications.push({
        type: 'pending',
        title: `${pendingCount} note(s) en attente`,
        message: 'En attente de validation par votre manager',
        time: 'Cette semaine',
        read: false
      });
    }
    
    // Check for approved notes
    const approvedCount = this.notes.filter(n => n.status === 'VALIDEE').length;
    if (approvedCount > 0) {
      this.notifications.push({
        type: 'approved',
        title: `${approvedCount} note(s) validée(s)`,
        message: 'Vos notes ont été approuvées par le manager',
        time: 'Cette semaine',
        read: true
      });
    }
    
    // Add missing documents notification (mock for now)
    if (this.notes.some(note => note.status === 'EN_ATTENTE')) {
      this.notifications.push({
        type: 'missing_docs',
        title: 'Justificatifs manquants',
        message: 'Certaines notes nécessitent des justificatifs supplémentaires',
        time: 'Hier',
        read: false
      });
    }
    
    // Calculate unread notifications
    this.notificationCount = this.notifications.filter(n => !n.read).length;
  }

  // Note details methods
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

  loadNotes() {
    this.loading = true;
    this.expenseService.getNotesByEmployee(this.employeeId).subscribe({
      next: data => {
        this.notes = data;
        this.totalPages = Math.ceil(this.notes.length / this.itemsPerPage);
        this.pagesArray = Array.from({ length: this.totalPages }, (_, i) => i + 1);
        
        // Regenerate notifications after loading notes
        this.generateNotifications();
        
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  get paginatedNotes() {
    const start = (this.currentPage - 1) * this.itemsPerPage;
    return this.notes.slice(start, start + this.itemsPerPage);
  }

  goToPage(page: number) {
    if (page < 1 || page > this.totalPages) return;
    this.currentPage = page;
  }

  getStatusBadge(status: string) {
    return {
      'EN_ATTENTE': 'badge bg-warning',
      'VALIDEE': 'badge bg-success',
      'REFUSEE': 'badge bg-danger'
    }[status] || 'badge bg-secondary';
  }

  // Logout methods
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

  // Category methods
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

  // Pagination display methods
  getPagesForDisplay(): (number | string)[] {
    const pages: (number | string)[] = [];
    const total = this.totalPages;
    const current = this.currentPage;
    const maxVisible = 5;

    if (total <= maxVisible + 2) {
      for (let i = 1; i <= total; i++) pages.push(i);
    } else {
      pages.push(1);

      let start = Math.max(2, current - 1);
      let end = Math.min(total - 1, current + 1);

      if (start > 2) pages.push('...');
      for (let i = start; i <= end; i++) pages.push(i);
      if (end < total - 1) pages.push('...');

      pages.push(total);
    }

    return pages;
  }

  pageIsNumber(page: number | string): page is number {
    return typeof page === 'number';
  }
}