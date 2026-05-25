import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ExpenseApiService } from '../../services/expense-api.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { UiStateService } from '../../services/ui-state.service';
import { AuthService } from '../../services/auth.service';
import { KeycloakService } from 'keycloak-angular';
import { Project } from '../add-note/add-note';
import { NotificationService, Notification } from '../../services/notification.service';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize, map, switchMap } from 'rxjs/operators';
import { DetailsPopup } from '../details-popup/details-popup';
import { Category, ExpenseNote } from '../model/expense-note.model';
import { CategoryService } from '../../services/category.service'; // ✅ AJOUT IMPORTANT
import { CurrencyConvertPipe } from '../pipes/currency-convert.pipe';
import { Currency, CurrencyService } from '../../services/currency.service';
import { Chatbot } from '../chatbot/chatbot'; // ✅ AJOUTER L'IMPORT
import { NotificationBellComponent } from '../notification-bell/notification-bell';

@Component({
  selector: 'app-my-expense-notes',
  standalone: true,
  imports: [    
    CommonModule,
    RouterModule,
    ReactiveFormsModule,
    FormsModule,
    DetailsPopup,
    CurrencyConvertPipe ,// Add this
    Chatbot, // ✅ AJOUTER DANS LES IMPORTS
    NotificationBellComponent , // ADD THIS LINE
    
  ],
  templateUrl: './my-expense-notes.html',
  styleUrls: ['./my-expense-notes.scss'],
})
export class MyExpenseNotes implements OnInit {
  private authService = inject(AuthService);
  private keycloakService = inject(KeycloakService);
  private notificationService = inject(NotificationService);
  private categoryService = inject(CategoryService); // ✅ AJOUT
  private cdr = inject(ChangeDetectorRef);
  private jumpToLastPage = false;
  showChatbot = true;
  private pendingHighlightId: number | null = null;  // ⭐ à ajouter
  highlightedNoteId: number | null = null; 
  employeeId!: string;
  employeeName: string = '';
  notes: any[] = [];
  allNotes: any[] = [];
  filteredNotes: any[] = [];
  loading = true;
  categories: Category[] = [];
  projects: Project[] = [];
  paginatedNotes: any[] = [];   // à côté de notes, currentPage, totalPages...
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
  projectFilter: number | null = null;
  // Currency properties
  currencies: Currency[] = [];
  currentCurrency: Currency | null = null;
  // UI State
  ui = { 
    showLogoutConfirm: false,
    showNotifications: false 
  };
// Propriétés pour le modal de suppression
showDeleteModal = false;
selectedNoteForDelete: any = null;
isDeleting = false;
  constructor(
    public uiState: UiStateService,
    private route: ActivatedRoute,
    public expenseService: ExpenseApiService,
    private currencyService: CurrencyService, // Add this
    private router: Router,          // <-- Ajoutez cette ligne
  ) {}

  // Details popup properties
  selectedNoteForPopup: ExpenseNote | null = null;
  showDetailsPopup = false;

  // Category map
  categoryMap = new Map<number, string>();

  async ngOnInit(): Promise<void> {
    await this.initializeUserData();

    this.route.queryParams.subscribe(params => {
      if (params['fromAdd'] === '1') {
        this.jumpToLastPage = true;
      }
      if (params['project']) {
        const projectId = Number(params['project']);
        console.log('🔍 Filtrage par projet depuis les projets:', projectId);
        setTimeout(() => {
          this.projectFilter = projectId;
          this.onFilterChange();
        }, 1000);
      }

      // ⭐ NOUVEAU : récupérer l'ID de la note à surligner
      if (params['highlight']) {
        this.pendingHighlightId = Number(params['highlight']);
        console.log(`🔔 Note à surligner après chargement : ${this.pendingHighlightId}`);
      }
    });

    await this.loadCategories();
    await this.loadProjects();
    this.loadNotes();
  }

private async initializeUserData(): Promise<void> {
  try {
    this.employeeId = this.authService.getEmployeeId() || localStorage.getItem('employeeId') || 'unknown';
    this.employeeName = this.authService.getFullName() || 'Utilisateur';
    console.log('Logged-in employeeId:', this.employeeId);
    
    // Initialize currency after employeeId is set
    this.initializeCurrency();
  } catch (err) {
    console.error('Error loading user ID:', err);
    this.employeeId = 'fallback-id';
    this.employeeName = 'Utilisateur';
    this.initializeCurrency();
  }
}
// Currency methods
initializeCurrency(): void {
  this.currencies = this.currencyService.getCurrencies();
  this.currencyService.currentCurrency$.subscribe(currency => {
    this.currentCurrency = currency;
  });
  
  // Charger la préférence utilisateur
  if (this.employeeId) {
    this.currencyService.loadUserPreference(this.employeeId);
  }
}

changeCurrency(currencyCode: string): void {
  this.currencyService.setCurrentCurrency(currencyCode);
  if (this.employeeId) {
    this.currencyService.saveUserPreference(this.employeeId, currencyCode);
  }
}
  // ====================
  // CHARGEMENT DES DONNÉES
  // ====================

  // ✅ NOUVELLE VERSION - Utilise CategoryService
  loadCategories(): Promise<void> {
    return new Promise((resolve) => {
      console.log('📥 MyExpenseNotes - Chargement des catégories...');
      this.categoryService.getActiveCategoriesForEmployees().subscribe({
        next: (data) => {
          this.categories = data;
          console.log('✅ MyExpenseNotes - Catégories chargées:', this.categories.length);
          
          // Mettre à jour le categoryMap
          this.categories.forEach(c => {
            if (c.id !== undefined) {
              this.categoryMap.set(c.id, c.name);
            }
          });
          
          resolve();
        },
        error: (err) => {
          console.error('❌ MyExpenseNotes - Erreur chargement catégories:', err);
          
          // Fallback: utiliser l'ancienne méthode
          this.expenseService.getCategories().subscribe({
            next: (data) => {
              this.categories = data;
              console.log('⚠️ MyExpenseNotes - Catégories chargées (fallback):', this.categories.length);
              
              this.categories.forEach(c => {
                if (c.id !== undefined) {
                  this.categoryMap.set(c.id, c.name);
                }
              });
              resolve();
            },
            error: (err2) => {
              console.error('❌ MyExpenseNotes - Erreur chargement catégories (fallback):', err2);
              resolve();
            }
          });
        }
      });
    });
  }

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

  loadNotes() {
  this.loading = true;

  this.expenseService.getNotesByEmployee(this.employeeId).pipe(
    switchMap(notes => {
      this.allNotes = notes;
      if (notes.length === 0) {
        return of([]);
      }
      const notesWithExpenseLines$ = notes.map(note =>
        this.expenseService.getExpenseLines(note.id!).pipe(
          catchError(() => of([])),
          map(lines => ({
            ...note,
            expenseLines: lines,
            projectName: this.getProjectName(note.projectId)
          }))
        )
      );
      return forkJoin(notesWithExpenseLines$);
    }),
    finalize(() => {
      this.loading = false;
      // ✅ Appeler le surlignement APRÈS que loading soit false
      this.applyHighlightAfterLoad();
    })
  ).subscribe({
    next: (notesWithLines) => {
      try {
        this.allNotes = notesWithLines;
        this.allNotes.sort((a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        this.notes = this.allNotes;
        this.applyFilters();
        this.generateNotifications();
        // ❌ Supprimer l'appel ici
      } catch (e) {
        console.error('Exception dans le traitement des notes:', e);
      }
    },
    error: (err) => {
      console.error('Erreur lors du chargement des notes:', err);
    }
  });
}
private applyHighlightAfterLoad(): void {
  console.log('🌟 [highlight] pendingHighlightId =', this.pendingHighlightId, 'loading =', this.loading);
  if (this.pendingHighlightId !== null && !this.loading) {
    console.log('🌟 [highlight] Lancement du surlignement dans 300ms');
    setTimeout(() => {
      this.scrollToAndHighlightNote(this.pendingHighlightId);
      this.pendingHighlightId = null;
    }, 300);
  } else {
    console.log('🌟 [highlight] Condition non remplie, différé');
  }
}
scrollToAndHighlightNote(noteId: number | null): void {
  console.log('🔍 [scroll] Début avec noteId =', noteId);
  if (noteId === null) return;

  const note = this.allNotes.find(n => n.id === noteId);
  console.log('🔍 [scroll] Note trouvée dans allNotes ?', !!note);
  if (!note) return;

  const noteIndex = this.filteredNotes.findIndex(n => n.id === noteId);
  console.log('🔍 [scroll] Index dans filteredNotes =', noteIndex);
  if (noteIndex === -1) {
    console.warn('⚠️ Note non trouvée dans filteredNotes, tentative de réinitialisation des filtres');
    this.clearFilters();
    setTimeout(() => this.scrollToAndHighlightNote(noteId), 500);
    return;
  }

  const pageOfNote = Math.floor(noteIndex / this.itemsPerPage) + 1;
  console.log('🔍 [scroll] Page calculée =', pageOfNote, 'page actuelle =', this.currentPage);
  if (pageOfNote !== this.currentPage) {
    this.currentPage = pageOfNote;
    this.applyPagination();
    console.log('🔄 [scroll] Changement de page effectué');
  }

  setTimeout(() => {
    const selector = `tr[data-note-id="${noteId}"]`;
    console.log('🔍 [scroll] Recherche DOM avec sélecteur :', selector);
    const targetRow = document.querySelector(selector);
    console.log('🔍 [scroll] Élément trouvé ?', targetRow);
    if (targetRow) {
      console.log('✅ [scroll] Application de la classe note-highlight-persistent');
      targetRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
      targetRow.classList.remove('note-highlight-flash', 'note-highlight-persistent');
      targetRow.classList.add('note-highlight-persistent');
      // ... le reste
    } else {
      console.error('❌ [scroll] Aucun élément trouvé avec', selector);
      // Vérifions le contenu du DOM
      const allRows = document.querySelectorAll('tr');
      console.log('📋 [scroll] Toutes les lignes du tableau :', Array.from(allRows).map(row => row.getAttribute('data-note-id')));
    }
  }, 250);
}
private applyHighlight(element: HTMLElement, noteId: number): void {
  element.scrollIntoView({ behavior: 'smooth', block: 'center' });
  element.classList.remove('note-highlight-flash', 'note-highlight-persistent');
  element.classList.add('note-highlight-persistent');
  this.highlightedNoteId = noteId;

  const removeHighlight = () => {
    element.classList.remove('note-highlight-persistent');
    element.classList.add('note-highlight-visited');
    element.removeEventListener('click', removeHighlight);
  };
  element.addEventListener('click', removeHighlight);
}
  // ====================
  // NOTIFICATIONS
  // ====================
  private generateNotifications(): void {
    this.notifications = this.notificationService.generateExpenseNotifications(this.allNotes, this.employeeId);
    this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.employeeId);
    console.log('Generated notifications:', this.notifications);
  }

  markNotificationAsRead(notification: Notification, event?: Event): void {
    if (event) event.stopPropagation();
    this.notificationService.markAsRead(notification.id);
    notification.read = true;
    this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.employeeId);
  }

  markAllNotificationsAsRead(): void {
    this.notificationService.markAllAsRead(this.employeeId);
    this.notifications.forEach(notification => notification.read = true);
    this.notificationCount = 0;
    this.ui.showNotifications = false;
  }

  removeNotification(notificationId: string, event?: Event): void {
    if (event) event.stopPropagation();
    this.notificationService.removeNotification(notificationId);
    this.notifications = this.notifications.filter(n => n.id !== notificationId);
    this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.employeeId);
  }

  toggleNotifications(): void {
    this.ui.showNotifications = !this.ui.showNotifications;
    if (!this.ui.showNotifications) {
      this.markAllNotificationsAsRead();
    }
  }

  hasNotifications(): boolean {
    return this.notifications.length > 0;
  }

  // ====================
  // GESTION DES NOTES
  // ====================
  openDetails(noteId: number) {
    const note = this.allNotes.find(n => n.id === noteId);
    if (!note) {
      console.error('Note introuvable pour l\'ID:', noteId);
      return;
    }
    this.selectedNoteForPopup = note;
    this.showDetailsPopup = true;
  }

  onPopupClose() {
    this.showDetailsPopup = false;
    this.selectedNoteForPopup = null;
  }


 // ====================
  // GESTION DES FICHIERS - VERSION FINALE AVEC SERVICE
  // ====================

  /**
   * Prévisualisation unifiée - Délègue tout au service
   */
  async onPreviewFile(filename: string) {
    if (!filename || !this.selectedNoteForPopup) {
      alert('❌ Aucun fichier disponible');
      return;
    }

    const employeeId = this.selectedNoteForPopup.employeeId;
    this.downloadingFile = filename;

    try {
      if (this.expenseService.isPreviewable(filename)) {
        // ✅ PDF/Images -> Utilise openFile() du service avec fetch + token
        await this.expenseService.openFile(employeeId, filename);
        console.log('📂 Fichier ouvert avec succès');
      } else {
        // ✅ Autres fichiers -> Téléchargement via downloadFile()
        this.downloadFile(filename);
      }
    } catch (error) {
      console.error('❌ Erreur preview fichier:', error);
      alert('❌ Erreur lors de la prévisualisation du fichier');
    } finally {
      this.downloadingFile = null;
    }
  }

  /**
   * Téléchargement - Utilise downloadFile() du service
   */
  downloadFile(filename: string): void {
    if (!filename || !this.selectedNoteForPopup) {
      alert('❌ Aucun fichier disponible');
      return;
    }

    const employeeId = this.selectedNoteForPopup.employeeId;
    this.downloadingFile = filename;

    this.expenseService.downloadFile(employeeId, filename).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        
        // ✅ Utilise getFileName() du service
        a.download = this.expenseService.getFileName(filename);
        
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        
        this.downloadingFile = null;
        alert(`✅ Fichier ${filename} téléchargé`);
      },
      error: (err) => {
        console.error('❌ Erreur téléchargement:', err);
        this.downloadingFile = null;
        alert('❌ Erreur lors du téléchargement');
      }
    });
  }

  // ====================
  // FILTRES
  // ====================
applyFilters(): void {
  console.log('applyFilters – projectFilter =', this.projectFilter, 'type:', typeof this.projectFilter);
  let filtered = [...this.allNotes];

  if (this.statusFilter !== 'ALL') {
    filtered = filtered.filter(note => note.status === this.statusFilter);
  }

  if (this.projectFilter !== null) {
    console.log('Filtrage par projet avec la valeur :', this.projectFilter);
    filtered = filtered.filter(note => {
      console.log('note.projectId =', note.projectId, 'type:', typeof note.projectId);
      // Comparaison tolérante aux types
      return Number(note.projectId) === Number(this.projectFilter);
    });
  }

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

    if (this.startDate) {
      const start = new Date(this.startDate);
      filtered = filtered.filter(note => new Date(note.createdAt || '') >= start);
    }

    if (this.endDate) {
      const end = new Date(this.endDate);
      end.setHours(23, 59, 59, 999);
      filtered = filtered.filter(note => new Date(note.createdAt || '') <= end);
    }

    this.filteredNotes = filtered;
    this.updatePagination();
  }


  onFilterChange(): void {
    this.currentPage = 1;
    this.applyFilters();
  }

  clearFilters(): void {
    this.statusFilter = 'ALL';
    this.projectFilter = null;        // ← ajout
    this.searchTerm = '';
    this.startDate = '';
    this.endDate = '';
    this.onFilterChange();
  }

  // ====================
  // PAGINATION
  // ====================
  updatePagination(): void {
  this.totalPages = Math.max(Math.ceil(this.filteredNotes.length / this.itemsPerPage), 1);
  if (this.jumpToLastPage && this.totalPages > 0) {
    this.currentPage = this.totalPages;
    this.jumpToLastPage = false;
  }
  this.applyPagination();   // au lieu de updatePaginatedNotes()
}

  updatePaginatedNotes(): void {
    const start = (this.currentPage - 1) * this.itemsPerPage;
    this.notes = this.filteredNotes.slice(start, start + this.itemsPerPage);
  }
applyPagination(): void {
  const start = (this.currentPage - 1) * this.itemsPerPage;
  this.paginatedNotes = this.filteredNotes.slice(start, start + this.itemsPerPage);
  this.cdr.detectChanges();  // Force la mise à jour immédiate du DOM
}
 goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages) {
        this.currentPage = page;
        this.applyPagination();   // ← au lieu de updatePaginatedNotes()
    }
}

nextPage(): void {
    if (this.currentPage < this.totalPages) {
        this.currentPage++;
        this.applyPagination();   // ← au lieu de updatePaginatedNotes()
    }
}

previousPage(): void {
    if (this.currentPage > 1) {
        this.currentPage--;
        this.applyPagination();   // ← au lieu de updatePaginatedNotes()
    }
}

  get pages(): (number | string)[] {
    const total = this.totalPages;
    const current = this.currentPage;
    const delta = 2;
    const range: (number | string)[] = [];
    const rangeWithDots: (number | string)[] = [];

    for (let i = 1; i <= total; i++) {
      if (i === 1 || i === total || (i >= current - delta && i <= current + delta)) {
        range.push(i);
      }
    }

    let last: number | undefined;
    for (const i of range) {
      if (last !== undefined && typeof i === 'number' && i - last > 1) {
        rangeWithDots.push('...');
      }
      rangeWithDots.push(i);
      if (typeof i === 'number') last = i;
    }
    return rangeWithDots;
  }

  getPagesForDisplay(): (number | string)[] {
    return this.pages;
  }

  pageIsNumber(page: number | string): page is number {
    return typeof page === 'number';
  }

  // ====================
  // UTILITAIRES
  // ====================
  getInitials(): string {
    if (!this.employeeName) return 'U';
    const names = this.employeeName.split(' ');
    if (names.length === 1) return names[0].charAt(0).toUpperCase();
    return (names[0].charAt(0) + names[names.length - 1].charAt(0)).toUpperCase();
  }

  getProjectName(projectId: number): string {
    const project = this.projects.find(p => p.id === projectId);
    return project?.name || `Projet #${projectId}`;
  }

  getCategoryName(categoryId: number | null): string {
    return categoryId ? this.categoryMap.get(categoryId) || '—' : '—';
  }

  getStatusBadge(status: string): string {
    const badges: Record<string, string> = {
      'EN_ATTENTE': 'badge bg-warning text-dark',
      'VALIDEE': 'badge bg-success',
      'REFUSEE': 'badge bg-danger',
      'REMBOURSEE': 'badge bg-info'
    };
    return badges[status] || 'badge bg-secondary';
  }

  getStatusText(status: string): string {
    const texts: Record<string, string> = {
      'EN_ATTENTE': 'En attente',
      'VALIDEE': 'Validée',
      'REFUSEE': 'Refusée',
      'REMBOURSEE': 'Remboursée'
    };
    return texts[status] || status;
  }

  getNoteTotal(note: any): number {
    if (!note.expenseLines || note.expenseLines.length === 0) return 0;
    return note.expenseLines.reduce((sum: number, line: any) => sum + (line.amount || 0), 0);
  }

  getStats(): any {
    const total = this.filteredNotes.length;
    const pending = this.filteredNotes.filter(n => n.status === 'EN_ATTENTE').length;
    const validated = this.filteredNotes.filter(n => n.status === 'VALIDEE').length;
    const rejected = this.filteredNotes.filter(n => n.status === 'REFUSEE').length;
    const totalAmount = this.filteredNotes.reduce((sum, note) => sum + this.getNoteTotal(note), 0);
    return { total, pending, validated, rejected, totalAmount };
  }

  // ====================
  // DÉCONNEXION
  // ====================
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

  // ====================
  // NOTIFICATIONS - Méthodes supplémentaires
  // ====================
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

  refreshNotifications(): void {
    this.generateNotifications();
  }

  formatDate(dateString: string): string {
    const date = new Date(dateString);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  isNumber(value: number | string): value is number {
    return typeof value === 'number';
  }
 /* deleteNote(noteId: number): void {
  if (confirm('Êtes-vous sûr de vouloir supprimer cette note ?')) {
    this.expenseService.deleteNote(noteId, this.employeeId).subscribe({
      next: () => {
        alert('✅ Note supprimée avec succès');
        this.loadNotes(); // Recharger la liste
      },
      error: (err) => {
        console.error('❌ Erreur suppression:', err);
        const message = err.error?.message || 'Erreur inconnue';
        alert(`❌ Erreur lors de la suppression : ${message}`);
      }
    });
  }
}*/
deleteNote(noteId: number): void {
    const note = this.allNotes.find(n => n.id === noteId);
    if (!note) {
        alert('❌ Note introuvable');
        return;
    }
    this.selectedNoteForDelete = note;
    this.showDeleteModal = true;
}

closeDeleteModal(): void {
    this.showDeleteModal = false;
    this.selectedNoteForDelete = null;
    this.isDeleting = false;
}

confirmDeleteNote(): void {
    if (!this.selectedNoteForDelete) return;
    this.isDeleting = true;

    this.expenseService.deleteNote(this.selectedNoteForDelete.id, this.employeeId).subscribe({
        next: () => {
            this.closeDeleteModal();
            // Recharger la liste
            this.loadNotes();
            // Optionnel : afficher une notification de succès
            this.showSuccessNotification('Note supprimée avec succès');
        },
        error: (err) => {
            console.error('❌ Erreur suppression:', err);
            this.isDeleting = false;
            const message = err.error?.message || 'Erreur inconnue';
            this.showErrorNotification(`Erreur lors de la suppression : ${message}`);
        }
    });
}

private showSuccessNotification(message: string): void {
    const notification = document.createElement('div');
    notification.className = 'toast-notification success';
    notification.innerHTML = `<i class="feather icon-check-circle"></i><span>${message}</span>`;
    document.body.appendChild(notification);
    setTimeout(() => notification.remove(), 3000);
}

private showErrorNotification(message: string): void {
    const notification = document.createElement('div');
    notification.className = 'toast-notification error';
    notification.innerHTML = `<i class="feather icon-alert-circle"></i><span>${message}</span>`;
    document.body.appendChild(notification);
    setTimeout(() => notification.remove(), 3000);
}
editNote(noteId: number): void {
  // Redirige vers le composant d'ajout avec l'ID en paramètre
  this.router.navigate(['/add-note'], { queryParams: { id: noteId } });
}

  //chatbot
  // Méthode appelée quand un message est envoyé
  onChatMessageSent(message: any): void {
    console.log('📨 Message envoyé au chatbot depuis MyExpenseNotes:', message);
    // Vous pouvez ajouter des analytics ou logging ici
  }
  
  // Méthode appelée quand le chatbot est fermé
  onChatbotClosed(): void {
    console.log('🚪 Chatbot fermé depuis MyExpenseNotes');
    // Vous pouvez sauvegarder l'état ou effectuer des actions
  }
}