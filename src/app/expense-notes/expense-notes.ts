import { Component, inject, OnInit } from '@angular/core';
import { KeycloakService } from 'keycloak-angular';
import { ExpenseApiService } from '../../services/expense-api.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { Category, ExpenseNote, ExpenseStatus } from '../model/expense-note.model';
import { AuthService } from '../../services/auth.service';
import { NavGroupComponent } from '../Dashboard/theme/layout/admin/navigation/nav-content/nav-group/nav-group.component';
import { CardComponent } from '../Dashboard/theme/shared/components/card/card.component';
import { NgScrollbarModule } from 'ngx-scrollbar';
import { NavLeftComponent } from '../Dashboard/theme/layout/admin/nav-bar/nav-left/nav-left.component';
import { NavRightComponent } from '../Dashboard/theme/layout/admin/nav-bar/nav-right/nav-right.component';
import { SharedModule } from '../Dashboard/theme/shared/shared.module';
import { UiStateService } from '../../services/ui-state.service';
import { ExpenseLine, Project } from '../add-note/add-note';
import { UserApiService } from '../../services/user-api.service';
import { DetailsPopup } from '../details-popup/details-popup';
import { CategoryService } from '../../services/category.service';
import { CurrencyService, Currency } from '../../services/currency.service';
import { CurrencyConvertPipe } from '../pipes/currency-convert.pipe';

@Component({
  selector: 'app-expense-notes',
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
    DetailsPopup,
    CurrencyConvertPipe
  ],
  templateUrl: './expense-notes.html',
  styleUrls: ['./expense-notes.scss']
})
export class ExpenseNotes implements OnInit {

  private authService = inject(AuthService);
  public expenseApi = inject(ExpenseApiService);
  public ui = inject(UiStateService);
  public categoryService = inject(CategoryService);
  private currencyService = inject(CurrencyService);
  
  expenseNotes: ExpenseNote[] = [];
  allNotes: ExpenseNote[] = [];
  filteredNotes: ExpenseNote[] = [];
  selectedNote: ExpenseNote | null = null;
  categories: Category[] = [];
  projects: Project[] = [];
  users: Record<string, string> = {};

  // ✅ Propriétés pour les devises - avec valeur par défaut
  currencies: Currency[] = [];
  currentCurrency: Currency = this.currencyService?.getCurrencies()?.find(c => c.code === 'TND') || {
    code: 'TND',
    symbol: 'DT',
    name: 'Dinar Tunisien',
    rate: 3.38,
    decimalPlaces: 3,
    locale: 'fr-TN'
  };

  loading = true;
  error = false;
  
  // Filtres
  statusFilter: string = 'ALL';
  searchTerm: string = '';
  startDate: string = '';
  endDate: string = '';
  
  // Pagination
  currentPage = 1;
  pageSize = 5;
  totalPages = 0;
  paginatedNotes: ExpenseNote[] = [];

  // Pour le modal de refus
  showRejectModal = false;
  rejectComment = '';
  
  // Pour le téléchargement
  downloadingFile: string | null = null;

  // Details popup control
  showDetailsPopup = false;
  
  constructor(
    private keycloak: KeycloakService,
    private userService: UserApiService,
  ) {}
  
  async ngOnInit(): Promise<void> {
    await this.initializeUserData();
    await this.loadCategories();
    await this.loadProjects();
    this.loadNotes();
  }

  // ✅ Initialiser les données utilisateur et devise
  private async initializeUserData(): Promise<void> {
    const employeeId = localStorage.getItem('employeeId');
    if (employeeId) {
      this.initializeCurrency();
    }
  }

  // ✅ MÉTHODES DE DEVISE
  private initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    
    // Définir TND comme devise par défaut
    const tnd = this.currencies.find(c => c.code === 'TND');
    if (tnd) {
      this.currentCurrency = tnd;
    }
    
    this.currencyService.currentCurrency$.subscribe(currency => {
      this.currentCurrency = currency;
    });
    
    const employeeId = localStorage.getItem('employeeId');
    if (employeeId) {
      this.currencyService.loadUserPreference(employeeId);
    }
  }

  changeCurrency(currencyCode: string): void {
    this.currencyService.setCurrentCurrency(currencyCode);
    const employeeId = localStorage.getItem('employeeId');
    if (employeeId) {
      this.currencyService.saveUserPreference(employeeId, currencyCode);
    }
  }

  getConvertedAmount(amount: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND' || !amount) {
      return amount;
    }
    return this.currencyService.convertAmount(amount, 'TND', this.currentCurrency.code);
  }

  // ✅ VERSION CORRIGÉE - gère null → undefined
  formatAmount(amount: number | null | undefined, showSymbol: boolean = true): string {
    if (amount === null || amount === undefined) {
      amount = 0;
    }
    
    if (showSymbol) {
      // Convertir null en undefined
      const currency = this.currentCurrency !== null ? this.currentCurrency : undefined;
      return this.currencyService.formatAmount(amount, currency, 'TND');
    }
    
    return new Intl.NumberFormat(this.currentCurrency?.locale || 'fr-TN', {
      minimumFractionDigits: this.currentCurrency?.decimalPlaces || 3,
      maximumFractionDigits: this.currentCurrency?.decimalPlaces || 3
    }).format(amount);
  }

  getConvertedTotalAmount(notes: ExpenseNote[]): number {
    const total = notes.reduce((sum, note) => sum + (note.totalAmount || 0), 0);
    return this.getConvertedAmount(total);
  }

  // ✅ CHARGEMENT DES CATÉGORIES
  loadCategories(): Promise<void> {
    return new Promise((resolve) => {
      console.log('📥 ExpenseNotes - Chargement des catégories...');
      this.categoryService.getActiveCategoriesForEmployees().subscribe({
        next: (data) => {
          this.categories = data;
          console.log('✅ ExpenseNotes - Catégories chargées:', this.categories.length);
          resolve();
        },
        error: (err) => {
          console.error('❌ ExpenseNotes - Erreur chargement catégories:', err);
          this.expenseApi.getCategories().subscribe({
            next: (data) => {
              this.categories = data;
              console.log('⚠️ ExpenseNotes - Catégories chargées (fallback):', this.categories.length);
              resolve();
            },
            error: (err2) => {
              console.error('❌ ExpenseNotes - Erreur chargement catégories (fallback):', err2);
              resolve();
            }
          });
        }
      });
    });
  }

  getEmployeeName(id: string): void {
    if (!id) return;
    if (this.users[id]) return;

    this.userService.getUserById(id).subscribe({
      next: (user) => {
        this.users[id] = `${user.firstName} ${user.lastName}`;
      },
      error: (err) => {
        console.error('Erreur fetching user:', err);
        this.users[id] = `#${id}`;
      }
    });
  }

  getSelectedEmployeeName(): string {
    if (!this.selectedNote?.employeeId) {
      return 'Chargement…';
    }
    return this.users[this.selectedNote.employeeId] || 'Chargement…';
  }

  loadNotes(): void {
    this.loading = true;
    this.expenseApi.getAllExpenseNotes().subscribe({
      next: (data) => {
        this.allNotes = data.sort((a, b) => 
          new Date(b.createdAt || '').getTime() - new Date(a.createdAt || '').getTime()
        );
        this.expenseNotes = [...this.allNotes];

        this.allNotes.forEach(note => {
          this.getEmployeeName(note.employeeId);
        });
        
        this.applyFilters();
        this.loading = false;
      },
      error: (err) => {
        console.error('Erreur chargement notes:', err);
        this.error = true;
        this.loading = false;
      }
    });
  }
  
  loadProjects(): Promise<void> {
    return new Promise((resolve) => {
      this.expenseApi.getProjects().subscribe({
        next: (data) => {
          this.projects = data;
          console.log('Projects loaded for admin:', data.length);
          resolve();
        },
        error: (err) => {
          console.error('Erreur chargement projets admin:', err);
          resolve();
        }
      });
    });
  }

  // ====================
  // FILTRES
  // ====================
  get filteredNotesGetter(): ExpenseNote[] {
    let filtered = [...this.allNotes];
    
    if (this.statusFilter !== 'ALL') {
      filtered = filtered.filter(note => note.status === this.statusFilter);
    }
    
    if (this.searchTerm) {
      const term = this.searchTerm.toLowerCase();
      filtered = filtered.filter(note => 
        note.id?.toString().includes(term) ||
        note.employeeId?.toString().toLowerCase().includes(term) ||
        this.getProjectName(note.projectId)?.toLowerCase().includes(term) ||
        note.noteDescription?.toLowerCase().includes(term) ||
        (note.totalAmount?.toString() || '').includes(term)
      );
    }
    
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
    
    return filtered;
  }

  applyFilters(): void {
    this.filteredNotes = this.filteredNotesGetter;
    this.applyPagination();
  }

  applyPagination(): void {
    this.totalPages = Math.max(
      Math.ceil(this.filteredNotes.length / this.pageSize),
      1
    );

    const start = (this.currentPage - 1) * this.pageSize;
    this.paginatedNotes = this.filteredNotes.slice(start, start + this.pageSize);
  }

  onFilterChange(): void {
    this.currentPage = 1;
    this.applyFilters();
  }

  getProjectName(projectId: number): string {
    const project = this.projects.find(p => p.id === projectId);
    return project?.name || `Projet #${projectId}`;
  }
  
  getCategoryName(categoryId: number): string {
    const category = this.categories.find(c => c.id === categoryId);
    return category?.name || `Catégorie #${categoryId}`;
  }

  getCategoryColorClass(categoryId: number): string {
    const category = this.categories.find(c => c.id === categoryId);
    if (!category) return 'bg-secondary';
    
    const name = category.name.toLowerCase();
    
    if (name.includes('transport')) return 'bg-info';
    if (name.includes('hébergement') || name.includes('hebergement')) return 'bg-success';
    if (name.includes('restauration')) return 'bg-warning text-dark';
    if (name.includes('carburant')) return 'bg-secondary';
    if (name.includes('divers')) return 'bg-primary';
    
    return 'bg-secondary';
  }

  // ====================
  // GESTION DES NOTES
  // ====================
  selectNote(note: ExpenseNote): void {
    this.selectedNote = note;
    this.showDetailsPopup = true;
  }
  
  closeDetails(): void {
    this.showDetailsPopup = false;
    this.selectedNote = null;
  }

  onDetailsPopupClose(): void {
    this.showDetailsPopup = false;
    this.selectedNote = null;
  }

  onValidateNote(note: ExpenseNote): void {
    this.validateNote();
  }

  onRejectNote(note: ExpenseNote): void {
    this.openRejectModal();
  }

  onPreviewFile(filename: string): void {
    this.previewFile(filename);
  }

  // ====================
  // Pagination methods
  // ====================
  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
      this.applyPagination();
    }
  }

  nextPage(): void {
    if (this.currentPage < this.totalPages) {
      this.currentPage++;
      this.applyPagination();
    }
  }

  previousPage(): void {
    if (this.currentPage > 1) {
      this.currentPage--;
      this.applyPagination();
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

  // ====================
  // VALIDATION/REFUS
  // ====================
  validateNote(): void {
    if (!this.selectedNote || this.selectedNote.status !== ExpenseStatus.EN_ATTENTE) return;
    
    this.expenseApi.validateExpenseNote(this.selectedNote.id!).subscribe({
      next: (updatedNote) => {
        const index = this.allNotes.findIndex(n => n.id === updatedNote.id);
        if (index !== -1) {
          this.allNotes[index] = updatedNote;
          this.expenseNotes[index] = updatedNote;
        }
        this.selectedNote = updatedNote;
        this.showSuccess('Note validée avec succès !');
        this.applyFilters();
      },
      error: (err) => {
        console.error('Erreur validation:', err);
        this.showError('Erreur lors de la validation');
      }
    });
  }
  
  openRejectModal(): void {
    if (!this.selectedNote || this.selectedNote.status !== ExpenseStatus.EN_ATTENTE) return;
    this.showRejectModal = true;
    this.rejectComment = '';
  }
  
  closeRejectModal(): void {
    this.showRejectModal = false;
    this.rejectComment = '';
  }
  
  rejectNote(): void {
    if (!this.selectedNote || !this.rejectComment.trim()) return;
    
    this.expenseApi.refuseExpenseNote(this.selectedNote.id!, this.rejectComment).subscribe({
      next: (updatedNote) => {
        const index = this.allNotes.findIndex(n => n.id === updatedNote.id);
        if (index !== -1) {
          this.allNotes[index] = updatedNote;
          this.expenseNotes[index] = updatedNote;
        }
        this.selectedNote = updatedNote;
        this.showSuccess('Note refusée avec succès');
        this.closeRejectModal();
        this.applyFilters();
      },
      error: (err) => {
        console.error('Erreur refus:', err);
        this.showError('Erreur lors du refus');
      }
    });
  }

  // ====================
  // GESTION DES FICHIERS
  // ====================
  async previewFile(filename: string): Promise<void> {
    if (!filename) {
      this.showError('Aucun fichier disponible');
      return;
    }
    
    if (!this.selectedNote?.employeeId) {
      this.showError('Information employé manquante');
      return;
    }

    const employeeId = this.selectedNote.employeeId;
    this.downloadingFile = filename;

    try {
      if (this.expenseApi.isPreviewable(filename)) {
        await this.expenseApi.openFile(employeeId, filename);
        console.log('📂 Fichier ouvert avec succès');
      } else {
        await this.downloadJustificatif(filename);
      }
    } catch (error) {
      console.error('❌ Erreur preview fichier:', error);
      this.showError('Erreur lors de la prévisualisation du fichier');
    } finally {
      this.downloadingFile = null;
    }
  }

  downloadJustificatif(filename: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!filename || !this.selectedNote) {
        this.showError('Aucun fichier disponible');
        reject('Aucun fichier disponible');
        return;
      }

      const employeeId = this.selectedNote.employeeId;
      this.downloadingFile = filename;

      this.expenseApi.downloadFile(employeeId, filename).subscribe({
        next: (blob) => {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = this.expenseApi.getFileName(filename);
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.URL.revokeObjectURL(url);
          this.downloadingFile = null;
          this.showSuccess(`Fichier ${filename} téléchargé`);
          resolve();
        },
        error: (err) => {
          console.error('❌ Erreur téléchargement:', err);
          this.downloadingFile = null;
          this.showError('Erreur lors du téléchargement');
          reject(err);
        }
      });
    });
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
    if (filename.endsWith('.doc')) return 'Document Word';
    if (filename.endsWith('.docx')) return 'Document Word';
    
    return 'Fichier';
  }
  
  // ====================
  // STATISTIQUES
  // ====================
  getStats() {
    const total = this.filteredNotes.length;
    const pending = this.filteredNotes.filter(n => n.status === ExpenseStatus.EN_ATTENTE).length;
    const validated = this.filteredNotes.filter(n => n.status === ExpenseStatus.VALIDEE).length;
    const rejected = this.filteredNotes.filter(n => n.status === ExpenseStatus.REFUSEE).length;
    const totalAmount = this.getConvertedTotalAmount(this.filteredNotes);
    
    return { total, pending, validated, rejected, totalAmount };
  }
  
  // ====================
  // UTILITAIRES
  // ====================
  private showSuccess(message: string): void {
    alert(`✅ ${message}`);
  }
  
  private showError(message: string): void {
    alert(`❌ ${message}`);
  }
  
  getStatusClass(status?: ExpenseStatus): string {
    switch (status) {
      case ExpenseStatus.VALIDEE: return 'bg-success';
      case ExpenseStatus.REFUSEE: return 'bg-danger';
      case ExpenseStatus.EN_ATTENTE: return 'bg-warning text-dark';
      case ExpenseStatus.REMBOURSEE: return 'bg-info';
      default: return 'bg-secondary';
    }
  }
  
  getStatusText(status?: ExpenseStatus): string {
    switch (status) {
      case ExpenseStatus.VALIDEE: return 'Validée';
      case ExpenseStatus.REFUSEE: return 'Refusée';
      case ExpenseStatus.EN_ATTENTE: return 'En attente';
      case ExpenseStatus.REMBOURSEE: return 'Remboursée';
      default: return 'Inconnu';
    }
  }
    
  clearFilters(): void {
    this.statusFilter = 'ALL';
    this.searchTerm = '';
    this.startDate = '';
    this.endDate = '';
    this.onFilterChange();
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
  // TEMPLATE HELPERS
  // ====================
  isNumber(value: number | string): value is number {
    return typeof value === 'number';
  }

  getPagesForDisplay(): (number | string)[] {
    return this.pages;
  }

  pageIsNumber(page: number | string): page is number {
    return typeof page === 'number';
  }

  get isManager(): boolean {
    return true;
  }
}