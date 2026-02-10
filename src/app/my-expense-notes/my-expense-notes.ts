import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { ExpenseApiService } from '../../services/expense-api.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { UiStateService } from '../../services/ui-state.service';
import { AuthService } from '../../services/auth.service';
import { KeycloakService } from 'keycloak-angular';
import { Category, Project } from '../add-note/add-note';
import { NotificationService, Notification } from '../../services/notification.service';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { DetailsPopup } from '../details-popup/details-popup';
import { ExpenseNote } from '../model/expense-note.model';

@Component({
  selector: 'app-my-expense-notes',
  standalone: true,
  imports: [    
    CommonModule,
    RouterModule,
    ReactiveFormsModule,
    FormsModule,
    DetailsPopup // Add DetailsPopup to imports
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
  notes: any[] = []; // Main array for template compatibility
  allNotes: any[] = []; // Store ALL notes for filtering
  filteredNotes: any[] = []; // Store filtered notes
  loading = true;
  categories: Category[] = [];
  projects: Project[] = []; // Add projects array for filtering
  
  // Pagination
  currentPage = 1;
  itemsPerPage = 5;
  totalPages = 1;
  pagesArray: number[] = [];

  // User profile and notifications
  notifications: Notification[] = [];
  notificationCount: number = 0;
  downloadingFile: string | null = null;

  // Filtres
  statusFilter: string = 'ALL';
  searchTerm: string = '';
  startDate: string = '';
  endDate: string = '';
  
  // UI State
  ui = { 
    showLogoutConfirm: false,
    showNotifications: false 
  };

  constructor(
    public uiState: UiStateService,
    private route: ActivatedRoute,
    public  expenseService: ExpenseApiService
  ) {}

  // Details popup properties (replaces the old modal logic)
  selectedNoteForPopup: ExpenseNote | null = null;
  showDetailsPopup = false;

  async ngOnInit(): Promise<void> { 
    await this.initializeUserData();

    this.route.queryParams.subscribe(params => {
      if (params['fromAdd'] === '1') {
        this.jumpToLastPage = true;
      }
    });

    // Chargez d'abord les catégories et les projets
    await this.loadCategories();
    await this.loadProjects();
    
    // Ensuite chargez les notes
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
  private generateNotifications(): void {
    this.notifications = this.notificationService.generateExpenseNotifications(this.allNotes, this.employeeId);
    this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.employeeId);
    // Removed missingDocsCount as it's handled by the notification service
    
    console.log('Generated notifications:', this.notifications);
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
      date = new Date(notification.createdAt);
      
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
      this.markAllNotificationsAsRead();
    }
  }

  // Check if has any notifications
  hasNotifications(): boolean {
    return this.notifications.length > 0;
  }

  // Note details methods - Updated to use the popup component
  openDetails(noteId: number) {
    const note = this.allNotes.find(n => n.id === noteId);
    if (!note) {
      console.error('Note introuvable pour l\'ID:', noteId);
      return;
    }

    this.selectedNoteForPopup = note;
    this.showDetailsPopup = true;
  }

  // Handle popup close
  onPopupClose() {
    this.showDetailsPopup = false;
    this.selectedNoteForPopup = null;
  }

  // Handle file preview/download from popup
  onPreviewFile(filename: string) {
    if (!filename || !this.selectedNoteForPopup) {
      alert('❌ Aucun fichier disponible');
      return;
    }

    const employeeId = this.selectedNoteForPopup.employeeId;

    this.downloadingFile = filename;

    this.expenseService.downloadFile(employeeId, filename).subscribe({
      next: (blob) => {
        if (/\.(pdf|jpg|jpeg|png)$/i.test(filename)) {
          const url = window.URL.createObjectURL(blob);
          window.open(url, '_blank');
        } else {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.URL.revokeObjectURL(url);
          alert(`✅ Fichier ${filename} téléchargé`);
        }
        this.downloadingFile = null;
      },
      error: () => {
        this.downloadingFile = null;
        alert('❌ Erreur lors du téléchargement');
      }
    });
  }

  loadNotes() {
    this.loading = true;
    this.expenseService.getNotesByEmployee(this.employeeId).subscribe({
      next: data => {
        this.allNotes = data; // Store all notes
        
        const notesWithExpenseLines$ = this.allNotes.map(note => 
          this.expenseService.getExpenseLines(note.id!).pipe(
            catchError(() => of([])),
            map((lines: any[]) => ({
              ...note,
              expenseLines: lines
            }))
          )
        );

        forkJoin(notesWithExpenseLines$).subscribe({
          next: (notesWithLines) => {
            this.allNotes = notesWithLines;
            this.allNotes.sort((a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );

            // For template compatibility
            this.notes = this.allNotes;
            
            // Apply initial filtering
            this.applyFilters();
            
            // Generate notifications with complete data
            this.generateNotifications();
            
            this.loading = false;
          },
          error: (err) => {
            console.error('Error loading expense lines:', err);
            this.allNotes.sort((a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
            this.notes = this.allNotes;
            this.applyFilters();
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

  // Load projects
  loadProjects(): Promise<void> {
    return new Promise((resolve) => {
      this.expenseService.getProjects().subscribe({
        next: (data) => {
          this.projects = data;
          console.log('Projects loaded:', data.length);
          resolve();
        },
        error: (err) => {
          console.error('Erreur chargement projets:', err);
          resolve();
        }
      });
    });
  }

  // Load categories from backend
  loadCategories(): Promise<void> {
    console.log('Loading categories from backend...');
    return new Promise((resolve) => {
      this.expenseService.getCategories().subscribe({
        next: (data) => {
          console.log('Categories received from API:', data);
          this.categories = data;
          
          // Remplissez aussi categoryMap pour la compatibilité
          data.forEach(c => {
            if (c.id !== undefined) {
              this.categoryMap.set(c.id, c.name);
            }
          });
          
          console.log('Categories array after assignment:', this.categories);
          console.log('Category map size:', this.categoryMap.size);
          resolve();
        },
        error: (err) => {
          console.error('Erreur détaillée chargement catégories:', err);
          console.error('Error status:', err.status);
          console.error('Error message:', err.message);
          resolve();
        }
      });
    });
  }

  // Get project name by ID
  getProjectName(projectId: number): string {
    const project = this.projects.find(p => p.id === projectId);
    return project?.name || `Projet #${projectId}`;
  }

  // ====================
  // FILTRES - SAME LOGIC AS ADMIN
  // ====================
  applyFilters(): void {
    let filtered = [...this.allNotes];
    
    // Filtre par statut
    if (this.statusFilter !== 'ALL') {
      filtered = filtered.filter(note => note.status === this.statusFilter);
    }
    
    // Filtre par recherche
    if (this.searchTerm) {
      const term = this.searchTerm.toLowerCase();
      filtered = filtered.filter(note => 
        note.id?.toString().includes(term) ||
        this.getProjectName(note.projectId)?.toLowerCase().includes(term) ||
        note.noteDescription?.toLowerCase().includes(term) ||
        this.getNoteTotal(note).toString().includes(term) ||
        this.getStatusText(note.status).toLowerCase().includes(term)
      );
    }
    
    // Filtre par date
    if (this.startDate) {
      const start = new Date(this.startDate);
      filtered = filtered.filter(note => {
        const noteDate = new Date(note.createdAt || '');
        return noteDate >= start;
      });
    }
    
    if (this.endDate) {
      const end = new Date(this.endDate);
      end.setHours(23, 59, 59, 999);
      filtered = filtered.filter(note => {
        const noteDate = new Date(note.createdAt || '');
        return noteDate <= end;
      });
    }
    
    this.filteredNotes = filtered;
    this.updatePagination();
  }

  onFilterChange(): void {
    this.currentPage = 1;
    this.applyFilters();
  }

  updatePagination(): void {
    this.totalPages = Math.max(
      Math.ceil(this.filteredNotes.length / this.itemsPerPage),
      1
    );

    // If jumpToLastPage is true, go to last page
    if (this.jumpToLastPage && this.totalPages > 0) {
      this.currentPage = this.totalPages;
      this.jumpToLastPage = false;
    }
    
    // Update notes array for template compatibility
    this.updatePaginatedNotes();
  }

  updatePaginatedNotes(): void {
    const start = (this.currentPage - 1) * this.itemsPerPage;
    this.notes = this.filteredNotes.slice(start, start + this.itemsPerPage);
  }

  get paginatedNotes() {
    const start = (this.currentPage - 1) * this.itemsPerPage;
    return this.filteredNotes.slice(start, start + this.itemsPerPage);
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
      this.updatePaginatedNotes();
    }
  }

  nextPage(): void {
    if (this.currentPage < this.totalPages) {
      this.currentPage++;
      this.updatePaginatedNotes();
    }
  }

  previousPage(): void {
    if (this.currentPage > 1) {
      this.currentPage--;
      this.updatePaginatedNotes();
    }
  }

  get pages(): (number | string)[] {
    const total = this.totalPages;
    const current = this.currentPage;
    const delta = 2; // combien de pages avant/après la page courante

    const range: (number | string)[] = [];
    const rangeWithDots: (number | string)[] = [];

    for (let i = 1; i <= total; i++) {
      if (i === 1 || i === total || (i >= current - delta && i <= current + delta)) {
        range.push(i);
      }
    }

    let last: number | undefined;
    for (const i of range) {
      if (last !== undefined) {
        if (typeof i === 'number' && i - last > 1) {
          rangeWithDots.push('...');
        }
      }
      rangeWithDots.push(i);
      if (typeof i === 'number') last = i;
    }

    return rangeWithDots;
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

  getCategoryName(categoryId: number | null): string {
    return categoryId ? this.categoryMap.get(categoryId) || '—' : '—';
  }

  // Pagination display methods (for backward compatibility)
  getPagesForDisplay(): (number | string)[] {
    return this.pages; // Use the new pages getter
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

  clearFilters(): void {
    this.statusFilter = 'ALL';
    this.searchTerm = '';
    this.startDate = '';
    this.endDate = '';
    this.onFilterChange();
  }
  
  // Statistics (for displaying filtered stats)
  getStats(): any {
    const total = this.filteredNotes.length;
    const pending = this.filteredNotes.filter(n => n.status === 'EN_ATTENTE').length;
    const validated = this.filteredNotes.filter(n => n.status === 'VALIDEE').length;
    const rejected = this.filteredNotes.filter(n => n.status === 'REFUSEE').length;
    const totalAmount = this.filteredNotes.reduce((sum, note) => sum + this.getNoteTotal(note), 0);
    
    return { total, pending, validated, rejected, totalAmount };
  }

  // Check if value is number for template
  isNumber(value: number | string): value is number {
    return typeof value === 'number';
  }
}