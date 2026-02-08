import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { ExpenseApiService } from '../../services/expense-api.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { UiStateService } from '../../services/ui-state.service';
import { AuthService } from '../../services/auth.service';
import { KeycloakService } from 'keycloak-angular';
import { Category, ExpenseNote } from '../add-note/add-note';
import { NotificationService, Notification } from '../../services/notification.service';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

@Component({
  selector: 'app-my-expense-notes',
  standalone: true,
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
  private notificationService = inject(NotificationService);
  private jumpToLastPage = false;

  employeeId!: string;
  employeeName: string = '';
  notes: any[] = [];
  loading = true;
  categories: Category[] = [];
  selectedNote: ExpenseNote | null = null;
  
  // Pagination
  currentPage = 1;
  itemsPerPage = 5;
  totalPages = 1;
  pagesArray: number[] = [];

  // User profile and notifications
  notifications: Notification[] = [];
  notificationCount: number = 0;
    downloadingFile: string | null = null;

  // UI State
  ui = { 
    showLogoutConfirm: false,
    showNotifications: false 
  };

  constructor(
    public uiState: UiStateService,
    private route: ActivatedRoute,
    private expenseService: ExpenseApiService
  ) {}

  selectedLines: any[] = [];
  showDetailsModal = false;
  missingDocsCount: number = 0;

async ngOnInit(): Promise<void> { 
  await this.initializeUserData();

  this.route.queryParams.subscribe(params => {
    if (params['fromAdd'] === '1') {
      this.jumpToLastPage = true;
    }
  });

  this.loadCategories();
  this.loadNotes();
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

  // Notifications methods using NotificationService
// Notifications methods using NotificationService
private generateNotifications(): void {
  // Use the NotificationService to generate notifications
  this.notifications = this.notificationService.generateExpenseNotifications(this.notes, this.employeeId);
  
  // Get the unread count for this employee
  this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.employeeId);
  
  // Get missing documents count
  this.missingDocsCount = this.notificationService.getMissingDocumentsCount(this.notes);
  
  // ❌ REMOVE THIS - Don't overwrite the times!
  // this.notifications.forEach(notification => {
  //   notification.time = this.notificationService.getTimeAgo(notification.createdAt);
  // });
  
  console.log('Generated notifications:', this.notifications);
  console.log('Missing docs count:', this.missingDocsCount);
}
// Helper method to format notification time
private formatNotificationTime(notification: Notification): string {
  if (!notification.createdAt) {
    return 'À l\'instant';
  }
  
  let date: Date;
  
  if (notification.createdAt instanceof Date) {
    date = notification.createdAt;
  } else if (typeof notification.createdAt === 'string') {
    // Parse the string date
    date = new Date(notification.createdAt);
    
    // If date is invalid, use current date
    if (isNaN(date.getTime())) {
      date = new Date();
    }
  } else {
    date = new Date();
  }
  
  return this.notificationService.getTimeAgo(date);
}

  // Mark notification as read
  markNotificationAsRead(notification: Notification, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.notificationService.markAsRead(notification.id);
    notification.read = true;
    this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.employeeId);
  }

  // Mark all notifications as read
  markAllNotificationsAsRead(): void {
    this.notificationService.markAllAsRead(this.employeeId);
    this.notifications.forEach(notification => {
      notification.read = true;
    });
    this.notificationCount = 0;
    this.ui.showNotifications = false;
  }

  // Remove a notification
  removeNotification(notificationId: string, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.notificationService.removeNotification(notificationId);
    this.notifications = this.notifications.filter(n => n.id !== notificationId);
    this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.employeeId);
  }

  // Toggle notifications dropdown
  toggleNotifications(): void {
    this.ui.showNotifications = !this.ui.showNotifications;
    if (!this.ui.showNotifications) {
      // Mark all as read when closing
      this.markAllNotificationsAsRead();
    }
  }

  // Check if has any notifications
  hasNotifications(): boolean {
    return this.notifications.length > 0;
  }

  // Note details methods
// Note details methods
openDetails(noteId: number) {
  // Find the note in the existing notes array
  const note = this.notes.find(n => n.id === noteId);
  if (!note) {
    console.error('Note introuvable pour l’ID:', noteId);
    return;
  }

  // Assign the selected note
  this.selectedNote = note;

  // Load expense lines for the selected note
  this.loading = true;
  this.expenseService.getExpenseLines(noteId).subscribe({
    next: (lines) => {
      this.selectedLines = lines;
      this.showDetailsModal = true;
      this.loading = false;
    },
    error: (err) => {
      console.error('Erreur chargement lignes', err);
      this.loading = false;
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
        
        // Load expense lines for each note before generating notifications
        const notesWithExpenseLines$ = this.notes.map(note => 
          this.expenseService.getExpenseLines(note.id!).pipe(
            catchError(() => of([])), // Handle errors gracefully
            map((lines: any[]) => ({
              ...note,
              expenseLines: lines
            }))
          )
        );

        // Combine all observables
        forkJoin(notesWithExpenseLines$).subscribe({
          next: (notesWithLines) => {
            this.notes = notesWithLines;
            this.totalPages = Math.ceil(this.notes.length / this.itemsPerPage);
            this.pagesArray = Array.from({ length: this.totalPages }, (_, i) => i + 1);
            if (this.jumpToLastPage) {
            this.currentPage = this.totalPages || 1;
            this.jumpToLastPage = false;

            // clean URL immediately
            window.history.replaceState({}, '', '/Myexpense-notes');
          }

            // Generate notifications with complete data (including expense lines)
            this.generateNotifications();
            
            this.loading = false;
          },
          error: (err) => {
            console.error('Error loading expense lines:', err);
            // Fallback: calculate without expense lines
            this.totalPages = Math.ceil(this.notes.length / this.itemsPerPage);
            this.pagesArray = Array.from({ length: this.totalPages }, (_, i) => i + 1);
            
            // Generate notifications without expense lines
            this.generateNotifications();
            
            this.loading = false;
          }
        });
      },
      error: (error) => {
        console.error('Error loading notes:', error);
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
      'REFUSEE': 'badge bg-danger',
      'REMBOURSEE': 'badge bg-info'
    }[status] || 'badge bg-secondary';
  }

  getStatusText(status: string): string {
    return {
      'EN_ATTENTE': 'En attente',
      'VALIDEE': 'Validée',
      'REFUSEE': 'Refusée',
      'REMBOURSEE': 'Remboursée'
    }[status] || status;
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

  // Helper method to get notification icon class
  getNotificationIconClass(notification: Notification): string {
    switch (notification.type) {
      case 'rejected': return 'bi-exclamation-triangle text-danger';
      case 'pending': return 'bi-clock text-warning';
      case 'approved': return 'bi-check-circle text-success';
      case 'reimbursed': return 'bi-cash text-info';
      case 'missing_docs': return 'bi-file-earmark-excel text-warning';
      default: return 'bi-bell text-secondary';
    }
  }

  // Get notification type in French
  getNotificationTypeText(type: string): string {
    switch (type) {
      case 'rejected': return 'Rejeté';
      case 'pending': return 'En attente';
      case 'approved': return 'Validé';
      case 'reimbursed': return 'Remboursé';
      case 'missing_docs': return 'Documents manquants';
      default: return 'Notification';
    }
  }

  // Refresh notifications (useful for manual refresh)
  refreshNotifications(): void {
    this.generateNotifications();
  }

  // Format date for display
  formatDate(dateString: string): string {
    const date = new Date(dateString);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  // Get total amount for a note
  getNoteTotal(note: any): number {
    if (!note.expenseLines || note.expenseLines.length === 0) return 0;
    return note.expenseLines.reduce((sum: number, line: any) => sum + (line.amount || 0), 0);
  }
  downloadJustificatif(filename: string): void {
  if (!filename || !this.selectedNote) {
    alert('❌ Aucun fichier disponible');
    return;
  }

  const employeeId = this.selectedNote.employeeId;

  this.downloadingFile = filename;

  this.expenseService.downloadFile(employeeId, filename).subscribe({
    next: (blob) => {
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      this.downloadingFile = null;
      alert(`✅ Fichier ${filename} téléchargé`);
    },
    error: () => {
      this.downloadingFile = null;
      alert('❌ Erreur lors du téléchargement');
    }
  });
}

previewFile(filename: string): void {
  if (!filename) {
    alert('❌ Aucun fichier disponible');
    return;
  }

  if (!this.selectedNote) return;

  // PDF or images open in a new tab
  if (/\.(pdf|jpg|jpeg|png)$/i.test(filename)) {
    const fileUrl = `http://localhost:8082/api/expenses/files/${this.selectedNote.employeeId}/${filename}`;
    window.open(fileUrl, '_blank');
  } else {
    // Other types are downloaded
    this.downloadJustificatif(filename);
  }
}

getFileIcon(filename: string): string {
  if (!filename) return 'bi bi-file-earmark';
  if (filename.endsWith('.pdf')) return 'bi bi-filetype-pdf text-danger';
  if (filename.endsWith('.jpg') || filename.endsWith('.jpeg')) return 'bi bi-filetype-jpg text-primary';
  if (filename.endsWith('.png')) return 'bi bi-filetype-png text-success';
  if (filename.endsWith('.doc') || filename.endsWith('.docx')) return 'bi bi-filetype-docx text-info';
  return 'bi bi-file-earmark';
}

getFileType(filename: string): string {
  if (!filename) return 'Fichier';
  if (filename.endsWith('.pdf')) return 'PDF';
  if (filename.endsWith('.jpg') || filename.endsWith('.jpeg')) return 'Image JPEG';
  if (filename.endsWith('.png')) return 'Image PNG';
  if (filename.endsWith('.doc') || filename.endsWith('.docx')) return 'Document Word';
  return 'Fichier';
}

}