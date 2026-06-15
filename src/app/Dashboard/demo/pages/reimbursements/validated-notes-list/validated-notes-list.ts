import { Component, OnInit, HostListener, inject, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ExpenseApiService } from '../../../../../../services/expense-api.service';
import { ReimbursementService } from '../../../../../../services/reimbursement.service';
import { ExpenseNote, ExpenseStatus } from '../../../../../model/expense-note.model';
import { Footer } from '../../../../theme/layout/admin/footer/footer';
import { NavBarComponent } from '../../../../theme/layout/admin/nav-bar/nav-bar.component';
import { NavigationComponent } from '../../../../theme/layout/admin/navigation/navigation.component';
import { LayoutStateService } from '../../../../theme/shared/service/layout-state.service';
import { BreadcrumbComponent } from '../../../ui-element/breadcrumb/breadcrumb.component';
import { ProjectResponse, ProjectStatus, ProjectStatusLabels } from '../../../../../model/project.model';
import { ProjectAdminService } from '../../../../../../services/project-admin.service';
import { DetailsPopup } from '../../../../../details-popup/details-popup';
import { UserApiService, UserDto } from '../../../../../../services/user-api.service';
import { UserDetailsModalComponent } from '../../users/user-details-modal.component';
import { DepartmentResponse } from '../../../../../model/department.model';
import { DepartmentAdminService } from '../../../../../../services/department-admin.service';
import { DepartmentDetailsPopupComponent } from '../../departments/department-details-popup.component';
import { Currency, CurrencyService } from '../../../../../../services/currency.service';
import { ProjectDetailsPopupComponent } from '../../projects/project-details-popup.component';
import { NotificationService } from '../../../../../../services/notification.service';
import { forkJoin } from 'rxjs';
import { Chatbot } from '../../../../../chatbot/chatbot';
import { AuthService } from '../../../../../../services/auth.service';

@Component({
  selector: 'app-validated-notes-list',
  templateUrl: './validated-notes-list.html',
  styleUrls: ['./validated-notes-list.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    NavBarComponent,
    NavigationComponent,
    BreadcrumbComponent,
    Footer,
    DetailsPopup,
    UserDetailsModalComponent,
    ProjectDetailsPopupComponent,    // ✅ ADDED
    DepartmentDetailsPopupComponent , // ✅ Ajouter le popup
    Chatbot
  ]
})
export class ValidatedNotesListComponent implements OnInit {

  private layoutState = inject(LayoutStateService);

  // ==================== POPUP ====================
  showDetailsPopup = false;
  selectedNote: ExpenseNote | null = null;
  // Department details popup - AJOUTÉ
  showDepartmentDetailsPopup = false;
  selectedDepartment: DepartmentResponse | null = null;
  loadingDepartmentDetails = false;
  departments: DepartmentResponse[] = [];
  // Ajoutez ces propriétés dans la classe
  private route = inject(ActivatedRoute);
  private highlightTimeout: any = null;
  highlightedNoteId: number | null = null;
  private departmentNameCache: Map<number, string> = new Map();
  private departmentLoadingMap: Map<number, boolean> = new Map();

  // ==================== USER DETAILS MODAL ====================
  showUserDetailsModal: boolean = false;
  selectedUserForModal: UserDto | null = null;
  loadingUserDetails: boolean = false;
  employeeNames: Record<string, string> = {};

  // ==================== NAVBAR PROPS ====================
  navCollapsed!: boolean;
  navCollapsedMob!: boolean;
  windowWidth: number;

  // ==================== DATA ====================
  notes: ExpenseNote[] = [];
  filteredNotes: ExpenseNote[] = [];
  paginatedNotes: ExpenseNote[] = [];

  // ==================== FILTERS ====================
  searchTerm: string = '';
  dateRange: { start: string | null; end: string | null } = {
    start: null,
    end: null
  };

  // Project details popup
  showProjectDetailsPopup = false;
  selectedProject: ProjectResponse | null = null;

  selectedProjectId: number | null = null;
  projects: ProjectResponse[] = [];
  projectStatusLabels = ProjectStatusLabels;

  // ==================== PAGINATION ====================
  currentPage: number = 1;
  itemsPerPage: number = 10;
  totalPages: number = 0;
  pageSizeOptions: number[] = [10, 20, 50, 100];

  // ==================== UI STATES ====================
  loading: boolean = false;
  error: string | null = null;

  // ==================== CONSTANTS ====================
  ExpenseStatus = ExpenseStatus;
  // ==================== DEVISE ====================
  currencies: Currency[] = [];
  currentCurrency: Currency | null = null;

  // ==================== MODAL DE REFUS ====================
  showRejectModal: boolean = false;
  selectedNoteForReject: ExpenseNote | null = null;
  rejectComment: string = '';
  isRejecting: boolean = false;
  downloadingFile: string | null = null;

  allBudgetNotes: ExpenseNote[] = [];
// ========== CHATBOT PROPERTIES ==========
  showChatbot = true;
  adminId: string = '';
  anomaliesMap: Map<number, { count: number; message: string }> = new Map();

  constructor(
    private expenseApiService: ExpenseApiService,
    private reimbursementService: ReimbursementService,
    private projectService: ProjectAdminService,
    private router: Router,
    private userService: UserApiService,  // ✅ Ajoutez cette ligne
    private currencyService: CurrencyService,
    private notificationService: NotificationService,  // ✅ AJOUTER
    private authService: AuthService,

  ) {
    this.windowWidth = window.innerWidth;
    this.navCollapsedMob = false;
  }
  private departmentService = inject(DepartmentAdminService);
  public expenseApi = inject(ExpenseApiService);

  ngOnInit(): void {
    this.initializeCurrency(); // ✅ AJOUTER CETTE LIGNE
  this.loadDepartments(); // ✅ Ajouter cette ligne
    this.initializeChatbot();  // ← AJOUTER CETTE LIGNE

    this.loadValidatedNotes();
    this.loadProjects();
      this.loadAllBudgetImpactNotes();  // ✅ AJOUTER CETTE LIGNE
      this.checkForHighlight(); // ✅ AJOUTER CETTE LIGNE

  }

  // ==================== NAVBAR METHODS ====================

  navMobClick(): void {
    this.layoutState.toggleNavCollapsedMob();
  }

  @HostListener('window:resize', ['$event'])
  onResize(event: any): void {
    this.windowWidth = event.target.innerWidth;
    if (this.windowWidth < 992) {
      document.querySelector('.pcoded-navbar')?.classList.add('menupos-static');
    }
  }

  handleKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.closeMenu();
      if (this.showDetailsPopup) {
        this.closeDetails();
      }
    }
  }

  closeMenu(): void {
    if (document.querySelector('app-navigation.pcoded-navbar')?.classList.contains('mob-open')) {
      document.querySelector('app-navigation.pcoded-navbar')?.classList.remove('mob-open');
    }
  }
  /**
   * Ouvre le modal de confirmation de refus
   */
  openRejectModal(note: ExpenseNote, event: Event): void {
    event.stopPropagation(); // Empêcher la propagation du clic
    this.selectedNoteForReject = note;
    this.rejectComment = '';
    this.showRejectModal = true;
    document.body.style.overflow = 'hidden'; // Empêcher le scroll
  }

  /**
   * Ferme le modal de refus
   */
  closeRejectModal(): void {
    this.showRejectModal = false;
    this.selectedNoteForReject = null;
    this.rejectComment = '';
    document.body.style.overflow = 'auto'; // Restaurer le scroll
  }

  /**
   * Confirme le refus et appelle l'API
   */
 // Dans validated-notes-list.component.ts - Modifier confirmReject()
confirmReject(): void {
    if (!this.selectedNoteForReject) return;

    const comment = this.rejectComment.trim();
    if (!comment) {
        this.showErrorNotification('Le commentaire est obligatoire pour le refus');
        return;
    }

    this.isRejecting = true;
    const note = this.selectedNoteForReject;

    // ✅ Get current currency and correct exchange rate (TND → target)
    const displayCurrency = this.currentCurrency?.code || 'TND';
    const exchangeRate = this.currencyService.getExchangeRate('TND', displayCurrency);

    this.expenseApiService.adminRejectExpenseNote(
        note.id!,
        comment,
        displayCurrency,
        exchangeRate
    ).subscribe({
        next: (updatedNote: ExpenseNote) => {
            this.isRejecting = false;
            this.closeRejectModal();
            this.loadValidatedNotes();

            // Notification
            this.notificationService.addDecisionNotification({
                employeeId: note.employeeId,
                noteId: note.id!,
                noteReference: `NOT-${note.id}`,
                amount: note.totalAmount || 0,
                decisionType: 'rejected',
                reason: comment,
                decisionBy: 'Admin'
            });

            this.router.navigate(['/dashboard/archive']);

            if (this.selectedNote?.id === note.id) {
                this.closeDetails();
            }

            this.showSuccessNotification(`Note #${note.id} refusée avec succès`);
        },
        error: (err) => {
            console.error('❌ Erreur rejet:', err);
            this.isRejecting = false;
            this.showErrorNotification(err.error?.error || 'Erreur lors du refus de la note');
        }
    });
}

// ✅ Nouvelle méthode pour le remboursement
reimburseNote(note: ExpenseNote, comment?: string): void {
  this.expenseApiService.adminReimburseExpenseNote(note.id!, comment).subscribe({
    next: (updatedNote) => {
      this.showSuccessNotification(`Note #${note.id} remboursée avec succès`);
      this.loadValidatedNotes();
    },
    error: (err) => {
      console.error('❌ Erreur remboursement:', err);
      this.showErrorNotification('Erreur lors du remboursement');
    }
  });
}
  /**
   * Affiche une notification de succès
   */
  showSuccessNotification(message: string): void {
    // Vous pouvez utiliser votre propre système de notification
    // Par exemple avec un toast ou une alerte élégante
    const notification = document.createElement('div');
    notification.className = 'toast-notification success';
    notification.innerHTML = `
    <i class="feather icon-check-circle"></i>
    <span>${message}</span>
  `;
    document.body.appendChild(notification);

    setTimeout(() => {
      notification.remove();
    }, 3000);
  }

  /**
   * Affiche une notification d'erreur
   */
  showErrorNotification(message: string): void {
    const notification = document.createElement('div');
    notification.className = 'toast-notification error';
    notification.innerHTML = `
    <i class="feather icon-alert-circle"></i>
    <span>${message}</span>
  `;
    document.body.appendChild(notification);

    setTimeout(() => {
      notification.remove();
    }, 3000);
  }
  // ==================== MÉTHODES POUR LES PROJETS ====================

  viewProjectDetails(projectId: number): void {
    if (!projectId) return;


    this.loadProjectById(projectId);

  }

  private loadProjectById(projectId: number): void {
    this.projectService.getProjectById(projectId).subscribe({
      next: (project) => {
        this.selectedProject = project;
        this.showProjectDetailsPopup = true;
        document.body.style.overflow = 'hidden';
      },
      error: (err) => {
        console.error('❌ Erreur chargement projet:', err);
      }
    });
  }

  closeProjectDetailsPopup(): void {
    this.showProjectDetailsPopup = false;
    this.selectedProject = null;
    document.body.style.overflow = 'auto';
  }

  getProjectStatusClass(status: ProjectStatus | null | undefined): string {
    switch (status) {
      case ProjectStatus.ACTIF:
        return 'badge-project-active';
      case ProjectStatus.INACTIF:
        return 'badge-project-inactive';
      case ProjectStatus.CLOTURE:
        return 'badge-project-closed';
      default:
        return 'badge bg-secondary';
    }
  }

  getProjectStatusIcon(status: ProjectStatus | null | undefined): string {
    switch (status) {
      case ProjectStatus.ACTIF:
        return 'icon-play';
      case ProjectStatus.INACTIF:
        return 'icon-pause';
      case ProjectStatus.CLOTURE:
        return 'icon-check-circle';
      default:
        return 'icon-help-circle';
    }
  }

  getProjectStatusLabel(status: ProjectStatus | null | undefined): string {
    if (!status) return 'Inconnu';
    return this.projectStatusLabels[status] || status;
  }

  getProjectStatusColor(status: ProjectStatus | null | undefined): string {
    switch (status) {
      case ProjectStatus.ACTIF:
        return 'linear-gradient(135deg, #28a745 0%, #8bc34a 100%)';
      case ProjectStatus.INACTIF:
        return 'linear-gradient(135deg, #ffc107 0%, #ff9800 100%)';
      case ProjectStatus.CLOTURE:
        return 'linear-gradient(135deg, #6c757d 0%, #495057 100%)';
      default:
        return 'linear-gradient(135deg, #de511a 0%, #fcc58b 100%)';
    }
  }


  // ==================== MÉTHODES DE DEVISE ====================

  private initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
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

  formatAmount(amount: number | null | undefined, showSymbol: boolean = true): string {
    if (amount === null || amount === undefined) {
      amount = 0;
    }

    if (showSymbol) {
      const currency = this.currentCurrency !== null ? this.currentCurrency : undefined;
      return this.currencyService.formatAmount(amount, currency, 'TND');
    }

    return new Intl.NumberFormat(this.currentCurrency?.locale || 'fr-TN', {
      minimumFractionDigits: this.currentCurrency?.decimalPlaces || 3,
      maximumFractionDigits: this.currentCurrency?.decimalPlaces || 3
    }).format(amount);
  }
  // ==================== LOAD DATA ====================

  // Dans loadValidatedNotes(), après avoir chargé les notes, chargez les lignes
loadValidatedNotes(): void {
  this.loading = true;
  this.error = null;

  this.expenseApiService.getNotesByStatus('VALIDEE').subscribe({
    next: async (data) => {
      const notesWithoutPending = await this.filterNotesWithoutPendingOrders(data);
      this.notes = notesWithoutPending;
      this.loadEmployeeNames();
      
      // ✅ NOUVEAU : Charger les anomalies pour toutes les notes
      await this.loadAnomaliesForNotes(this.notes);
      
      this.applyFilters();
      this.loading = false;
    },
    error: (err) => {
      console.error('❌ Erreur chargement notes validées:', err);
      this.error = 'Impossible de charger les notes validées.';
      this.loading = false;
    }
  });
}

// ✅ NOUVELLE MÉTHODE : Charger les anomalies pour toutes les notes
async loadAnomaliesForNotes(notes: ExpenseNote[]): Promise<void> {
  this.anomaliesMap.clear();
  
  for (const note of notes) {
    if (!note.id) continue;
    
    try {
      const lines = await this.expenseApiService.getExpenseNoteLines(note.id).toPromise();
      const anomalyLines = lines?.filter(line => line['isAnomalyDepense'] === true) || [];
      
      if (anomalyLines.length > 0) {
        const messages = anomalyLines.map(line => line['anomalyExpenseMessage']).filter(m => m);
        this.anomaliesMap.set(note.id, {
          count: anomalyLines.length,
          message: messages.join('\n\n')
        });
      }
    } catch (error) {
      console.error(`Erreur chargement anomalies pour note ${note.id}:`, error);
    }
  }
  
  console.log(`📊 Anomalies chargées: ${this.anomaliesMap.size} notes avec anomalies`);
}

// ✅ MÉTHODES POUR LE TEMPLATE (comme dans le manager)
hasAnomalyDepense(note: ExpenseNote): boolean {
  const anomaly = this.anomaliesMap.get(note.id!);
  return anomaly ? anomaly.count > 0 : false;
}

getNbAnomalies(note: ExpenseNote): number {
  const anomaly = this.anomaliesMap.get(note.id!);
  return anomaly ? anomaly.count : 0;
}

getAnomalyMessage(note: ExpenseNote): string {
  const anomaly = this.anomaliesMap.get(note.id!);
  return anomaly ? anomaly.message : '';
}

getAnomalyBadgeClass(note: ExpenseNote): string {
  const nbAnomalies = this.getNbAnomalies(note);
  if (nbAnomalies >= 3) return 'bg-danger';
  if (nbAnomalies >= 2) return 'bg-warning text-dark';
  return 'bg-info';
}
 loadProjects(): void {
  this.projectService.getAllProjects().subscribe({
    next: (data: ProjectResponse[]) => {
      // ✅ Garder toutes les données du projet
      this.projects = data.filter(p => p && p.id !== undefined);
      // Maintenant projects contient budget, code, status, etc.
    },
    error: (err) => console.error('❌ Erreur chargement projets:', err)
  });
}
  /**
   * Charge les noms des employés
   */
  loadEmployeeNames(): void {
    const uniqueEmployeeIds = [...new Set(this.notes.map(n => n.employeeId).filter(id => id))];

    uniqueEmployeeIds.forEach(employeeId => {
      if (!this.employeeNames[employeeId]) {
        this.userService.getUserById(employeeId).subscribe({
          next: (user) => {
            const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
            this.employeeNames[employeeId] = fullName || user.username || employeeId;
          },
          error: (err) => {
            console.error(`❌ Erreur chargement employé ${employeeId}:`, err);
            this.employeeNames[employeeId] = employeeId;
          }
        });
      }
    });
  }

  // ==================== MÉTHODES POUR LES DÉPARTEMENTS ====================
  /**
     * Voir les détails d'un département - OUVRE LE POPUP
     */
  viewDepartmentDetails(departmentId: number | undefined): void {
    if (!departmentId) return;

    console.log('🔍 Voir détails du département:', departmentId);

    this.loadingDepartmentDetails = true;

    // Chercher d'abord dans la liste existante
    const existingDept = this.departments.find(d => d.id === departmentId);

    if (existingDept) {
      this.selectedDepartment = existingDept;
      this.showDepartmentDetailsPopup = true;
      this.loadingDepartmentDetails = false;
      document.body.style.overflow = 'hidden';
    } else {
      // Charger depuis l'API si pas trouvé
      this.departmentService.getDepartmentById(departmentId).subscribe({
        next: (department) => {
          this.selectedDepartment = department;
          this.showDepartmentDetailsPopup = true;
          this.loadingDepartmentDetails = false;
          document.body.style.overflow = 'hidden';

          // Ajouter au cache
          if (!this.departments.find(d => d.id === department.id)) {
            this.departments.push(department);
          }
        },
        error: (err) => {
          console.error('❌ Erreur chargement détails département:', err);
          this.loadingDepartmentDetails = false;
        }
      });
    }
  }
  /**
   * Charge tous les départements et initialise le cache
   */
  private async loadDepartments(): Promise<void> {
    try {
      this.departments = await this.departmentService.getAllDepartments().toPromise() || [];

      // Initialiser le cache des noms de départements
      this.departments.forEach(dept => {
        this.departmentNameCache.set(dept.id, dept.name);
      });

      console.log('✅ Départements chargés:', this.departments.length);
    } catch (error) {
      console.error('❌ Erreur chargement départements:', error);
      this.departments = [];
    }
  }

  /**
   * Obtient le nom du département à partir de son ID
   */
  getDepartmentName(departmentId: number | string | null | undefined): string {
    if (!departmentId && departmentId !== 0) {
      return 'Non assigné';
    }

    const id = typeof departmentId === 'string' ? parseInt(departmentId, 10) : departmentId;

    if (this.departmentNameCache.has(id)) {
      return this.departmentNameCache.get(id)!;
    }

    const department = this.departments.find(d => d.id === id);
    if (department) {
      this.departmentNameCache.set(id, department.name);
      return department.name;
    }

    if (!this.departmentLoadingMap.get(id)) {
      this.loadDepartmentById(id);
    }

    return `Département #${id}`;
  }

  /**
   * Charge un département spécifique depuis l'API
   */
  private loadDepartmentById(id: number): void {
    if (this.departmentLoadingMap.get(id)) {
      return;
    }

    this.departmentLoadingMap.set(id, true);

    this.departmentService.getDepartmentById(id).subscribe({
      next: (department) => {
        if (department) {
          this.departmentNameCache.set(id, department.name);

          if (!this.departments.find(d => d.id === id)) {
            this.departments.push(department);
          }
        } else {
          this.departmentNameCache.set(id, `Département #${id}`);
        }
        this.departmentLoadingMap.set(id, false);
      },
      error: (err) => {
        console.error(`❌ Erreur chargement département ${id}:`, err);
        this.departmentNameCache.set(id, `Département #${id}`);
        this.departmentLoadingMap.set(id, false);
      }
    });
  }

  /**
   * Ferme le popup des détails du département
   */
  closeDepartmentDetailsPopup(): void {
    this.showDepartmentDetailsPopup = false;
    this.selectedDepartment = null;
    document.body.style.overflow = 'auto';
  }


  // ==================== FILTERS ====================

 // ==================== FILTERS ====================

applyFilters(): void {
  let filtered = [...this.notes];

  // 1️⃣ Filtre recherche
  if (this.searchTerm && this.searchTerm.trim() !== '') {
    const term = this.searchTerm.toLowerCase().trim();
    filtered = filtered.filter(n =>
      (n.id?.toString().includes(term) || false) ||
      (n.employeeId?.toLowerCase().includes(term) || false)
    );
  }

  // 2️⃣ Filtre projet
  if (this.selectedProjectId) {
    filtered = filtered.filter(n => n.projectId === this.selectedProjectId);
  }

  // 3️⃣ Filtre par intervalle de dates (utiliser decidedAt ou createdAt)
  if (this.dateRange.start || this.dateRange.end) {
    filtered = filtered.filter(n => {
      const dateToCheck = n.decidedAt || n.createdAt; // Priorité à decidedAt
      if (!dateToCheck) return false;

      const noteDate = new Date(dateToCheck);
      noteDate.setHours(0, 0, 0, 0);
      const noteTime = noteDate.getTime();

      if (this.dateRange.start) {
        const startDate = new Date(this.dateRange.start);
        startDate.setHours(0, 0, 0, 0);
        if (noteTime < startDate.getTime()) return false;
      }

      if (this.dateRange.end) {
        const endDate = new Date(this.dateRange.end);
        endDate.setHours(23, 59, 59, 999);
        if (noteTime > endDate.getTime()) return false;
      }

      return true;
    });
  }

  // ✅ NOUVEAU TRI : par date de décision (decidedAt) du plus récent au plus ancien
  // Les notes validées par le manager en dernier apparaissent en premier
  filtered.sort((a, b) => {
    // Utiliser decidedAt (date de validation/décision) ou fallback à createdAt
    const dateA = a.decidedAt ? new Date(a.decidedAt).getTime() : 
                  (a.createdAt ? new Date(a.createdAt).getTime() : 0);
    const dateB = b.decidedAt ? new Date(b.decidedAt).getTime() : 
                  (b.createdAt ? new Date(b.createdAt).getTime() : 0);
    return dateB - dateA; // Plus récent (dernier validé) en premier
  });

  this.filteredNotes = filtered;
  this.totalPages = Math.ceil(this.filteredNotes.length / this.itemsPerPage);
  this.currentPage = 1;
  this.updatePaginatedNotes();
}

  clearFilters(): void {
    this.searchTerm = '';
    this.selectedProjectId = null;
    this.dateRange = { start: null, end: null };
    this.applyFilters();
  }

  getActiveFiltersCount(): number {
    let count = 0;
    if (this.searchTerm) count++;
    if (this.selectedProjectId) count++;
    if (this.dateRange.start) count++;
    if (this.dateRange.end) count++;
    return count;
  }

  // ==================== PAGINATION ====================

  updatePaginatedNotes(): void {
    const startIndex = (this.currentPage - 1) * this.itemsPerPage;
    const endIndex = startIndex + this.itemsPerPage;
    this.paginatedNotes = this.filteredNotes.slice(startIndex, endIndex);
  }

  onPageChange(page: number): void {
    this.currentPage = page;
    this.updatePaginatedNotes();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  onItemsPerPageChange(): void {
    this.currentPage = 1;
    this.totalPages = Math.ceil(this.filteredNotes.length / this.itemsPerPage);
    this.updatePaginatedNotes();
  }

  getStartIndex(): number {
    return (this.currentPage - 1) * this.itemsPerPage + 1;
  }

  getEndIndex(): number {
    const end = this.currentPage * this.itemsPerPage;
    return end > this.filteredNotes.length ? this.filteredNotes.length : end;
  }

  // ==================== POPUP METHODS ====================

  viewNoteDetails(note: ExpenseNote): void {
    this.selectedNote = note;
    this.showDetailsPopup = true;
  }

  onDetailsPopupClose(): void {
    this.showDetailsPopup = false;
    this.selectedNote = null;
  }

  // ==================== ACTIONS ====================

  goToReimbursement(noteId: number | undefined): void {
    if (noteId) {
      this.router.navigate(['/dashboard/reimbursements-note', noteId]);
    }
  }

  // Remplacer la méthode rejectNote() par :

/**
 * Ouvre le modal de refus (peut être appelée avec ou sans événement)
 */
rejectNote(note: ExpenseNote, event?: Event): void {
  if (event) {
    event.stopPropagation();
  }
  this.openRejectModal(note, event || new MouseEvent('click'));
}

  reloadNotes(): void {
    this.loadValidatedNotes();
  }

  // ==================== STATISTIQUES ====================

  getTotalAmount(): number {
    return this.filteredNotes.reduce((sum, n) => sum + (n.totalAmount || 0), 0);
  }

  getUniqueEmployeesCount(): number {
    const uniqueEmployees = new Set(this.filteredNotes.map(n => n.employeeId).filter(id => id));
    return uniqueEmployees.size;
  }

  // ==================== UTILS ====================

  // ==================== UTILS ====================

  formatCurrency(amount: number): string {
    // Utiliser le service de devise si disponible, sinon fallback
    if (this.currentCurrency) {
      return this.formatAmount(amount);
    }
    // Fallback à l'ancienne méthode
    return this.reimbursementService.formatCurrency(amount);
  }

  formatDate(dateString?: string): string {
    return this.reimbursementService.formatDate(dateString);
  }

  getProjectName(projectId: number | undefined): string {
    if (!projectId) return 'Projet inconnu';
    const project = this.projects.find(p => p.id === projectId);
    return project ? project.name : `Projet #${projectId}`;
  }

  getStatusBadgeClass(status: ExpenseStatus | undefined): string {
    switch (status) {
      case ExpenseStatus.VALIDEE:
        return 'bg-success';
      case ExpenseStatus.EN_ATTENTE:
        return 'bg-warning text-dark';
      case ExpenseStatus.REFUSEE:
        return 'bg-danger';
      case ExpenseStatus.REMBOURSEE:
        return 'bg-info';
      default:
        return 'bg-secondary';
    }
  }

  getStatusText(status: ExpenseStatus | undefined): string {
    switch (status) {
      case ExpenseStatus.VALIDEE: return 'Validée';
      case ExpenseStatus.EN_ATTENTE: return 'En attente';
      case ExpenseStatus.REFUSEE: return 'Refusée';
      case ExpenseStatus.REMBOURSEE: return 'Remboursée';
      default: return 'Inconnu';
    }
  }

  formatUserId(userId: string | undefined): string {
    if (!userId) return '';
    if (userId.length < 20) return userId;
    return userId.substring(0, 8) + '...';
  }
  // Ces méthodes existent déjà dans votre code
  closeDetails(): void {
    console.log('🔵 closeDetails appelé');
    this.showDetailsPopup = false;
    this.selectedNote = null;
  }
  /**
   * Ouvre le modal des détails de l'utilisateur
   */
  openUserDetails(employeeId: string, event: Event): void {
    event.stopPropagation(); // Empêcher la sélection de la ligne

    this.loadingUserDetails = true;

    this.userService.getUserById(employeeId).subscribe({
      next: (user) => {
        this.selectedUserForModal = user;
        this.showUserDetailsModal = true;
        this.loadingUserDetails = false;
        document.body.style.overflow = 'hidden';

        // Mettre à jour le cache du nom
        const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
        this.employeeNames[employeeId] = fullName || user.username || employeeId;
      },
      error: (err) => {
        console.error('❌ Erreur chargement détails utilisateur:', err);
        this.loadingUserDetails = false;

        // Fallback avec utilisateur par défaut
        this.selectedUserForModal = {
          id: employeeId,
          username: employeeId,
          firstName: '',
          lastName: '',
          email: '',
          enabled: true,
          emailVerified: false,
          roles: []
        } as UserDto;
        this.showUserDetailsModal = true;
        document.body.style.overflow = 'hidden';
      }
    });
  }

  /**
   * Ferme le modal des détails utilisateur
   */
  closeUserDetailsModal(): void {
    this.showUserDetailsModal = false;
    this.selectedUserForModal = null;
    document.body.style.overflow = 'auto';
  }

  /**
   * Génère une couleur d'avatar basée sur l'ID de l'employé
   */
  getAvatarColor(employeeId: string): string {
    const colors = [
      'linear-gradient(135deg, #4361ee, #3a0ca3)',
      'linear-gradient(135deg, #f72585, #b5179e)',
      'linear-gradient(135deg, #06d6a0, #118ab2)',
      'linear-gradient(135deg, #ffbe0b, #fb8b24)',
      'linear-gradient(135deg, #ef476f, #ff6b6b)',
      'linear-gradient(135deg, #de511a, #f17815)',
      'linear-gradient(135deg, #7209b7, #b5179e)',
      'linear-gradient(135deg, #3a86ff, #00bbf9)'
    ];
    const index = (employeeId?.length || 0) % colors.length;
    return colors[index];
  }

  /**
   * Récupère les initiales du nom
   */
  getInitials(name: string): string {
    if (!name) return 'U';

    const parts = name.split(' ');
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();

    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  /**
   * Masque l'ID de l'employé pour l'affichage
   */
  maskEmployeeId(id?: string): string {
    if (!id || id.length <= 8) return id ?? '';
    return id.substring(0, 4) + '••••' + id.substring(id.length - 4);
  }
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
  onPreviewFile(filename: string): void {
    this.previewFile(filename);
  }
  private showError(message: string): void {
    alert(`❌ ${message}`);
  }
    private showSuccess(message: string): void {
    alert(`✅ ${message}`);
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
// ==================== HIGHLIGHT METHODS ====================

private checkForHighlight(): void {
  this.route.queryParams.subscribe(params => {
    const noteId = params['highlight'];
    if (noteId) {
      this.highlightedNoteId = Number(noteId);
      
      setTimeout(() => {
        if (this.highlightedNoteId !== null) {
          this.scrollToAndHighlightNote(this.highlightedNoteId);
        }
      }, 800);
    }
  });
}

// Méthode pour défiler et surligner la note
scrollToAndHighlightNote(noteId: number | null): void {
  if (noteId === null) return;
  
  // Trouver la note dans la liste filtrée
  const noteIndex = this.filteredNotes.findIndex(n => n.id === noteId);
  if (noteIndex !== -1) {
    const pageOfNote = Math.floor(noteIndex / this.itemsPerPage) + 1;
    if (pageOfNote !== this.currentPage) {
      this.currentPage = pageOfNote;
      this.updatePaginatedNotes();
    }
  }
  
  // Attendre que le DOM soit mis à jour
  setTimeout(() => {
    const targetRow = document.querySelector(`tr[data-note-id="${noteId}"]`);
    if (targetRow) {
      targetRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
      
      targetRow.classList.remove('note-highlight-flash', 'note-highlight-persistent');
      targetRow.classList.add('note-highlight-persistent');
      
      this.highlightedNoteId = noteId;
      
      const removeHighlightOnClick = (event: Event) => {
        const clickedRow = (event.target as HTMLElement).closest('tr');
        if (clickedRow === targetRow) {
          targetRow.classList.remove('note-highlight-persistent');
          targetRow.classList.add('note-highlight-visited');
          targetRow.removeEventListener('click', removeHighlightOnClick);
          const cells = targetRow.querySelectorAll('td');
          cells.forEach(cell => {
            cell.removeEventListener('click', removeHighlightOnClick);
          });
        }
      };
      
      targetRow.addEventListener('click', removeHighlightOnClick);
      
      const cells = targetRow.querySelectorAll('td');
      cells.forEach(cell => {
        cell.addEventListener('click', removeHighlightOnClick);
      });
    }
  }, 150);
}
// validated-notes-list.component.ts
loadAllBudgetImpactNotes(): void {
  forkJoin({
    enAttente: this.expenseApiService.getNotesByStatus('EN_ATTENTE'),
    validees: this.expenseApiService.getNotesByStatus('VALIDEE'),
    remboursee: this.expenseApiService.getNotesByStatus('REMBOURSEE')
  }).subscribe({
    next: ({ enAttente, validees, remboursee }) => {
      // ✅ Inclure EN_ATTENTE + VALIDEE + REMBOURSEE
      this.allBudgetNotes = [...enAttente, ...validees, ...remboursee];
      console.log(`📊 Notes impactant budget: ${this.allBudgetNotes.length}`);
      console.log(`   - En attente: ${enAttente.length}`);
      console.log(`   - Validées: ${validees.length}`);
      console.log(`   - Remboursées: ${remboursee.length}`);
    },
    error: (err) => {
      console.error('❌ Erreur chargement notes budget:', err);
      this.allBudgetNotes = [...this.notes];
    }
  });
}

// validated-notes-list.component.ts
calculateProjectExpenseTotals(): Map<number, number> {
  const totals = new Map<number, number>();
  
  // ✅ Utiliser allBudgetNotes au lieu de filteredNotes
  // allBudgetNotes contient EN_ATTENTE + VALIDEE + REMBOURSEE
  this.allBudgetNotes.forEach(note => {
    if (note.projectId && note.totalAmount) {
      const current = totals.get(note.projectId) || 0;
      totals.set(note.projectId, current + note.totalAmount);
    }
  });
  
  console.log('📊 Totaux budget par projet (Admin):', Array.from(totals.entries()));
  return totals;
}
/**
 * Récupère les budgets des projets
 */
getProjectBudgetsMap(): Map<number, number> {
  const budgets = new Map<number, number>();
  
  this.projects.forEach(project => {
    if (project.id && project.budget) {
      budgets.set(project.id, project.budget);
    }
  });
  
  return budgets;
}
// ✅ Vérifier si une note a un ordre de paiement en attente
async hasPendingPaymentOrder(noteId: number): Promise<boolean> {
  return new Promise((resolve) => {
    this.reimbursementService.checkPaymentOrderExists(noteId).subscribe({
      next: (result) => {
        // Si un ordre existe et qu'il est en attente (EN_ATTENTE)
        resolve(result.exists && result.status === 'EN_ATTENTE');
      },
      error: () => resolve(false)
    });
  });
}

// ✅ Filtrer les notes qui n'ont PAS d'ordre en attente
async filterNotesWithoutPendingOrders(notes: ExpenseNote[]): Promise<ExpenseNote[]> {
  const filteredNotes: ExpenseNote[] = [];
  
  for (const note of notes) {
    const hasPending = await this.hasPendingPaymentOrder(note.id!);
    if (!hasPending) {
      filteredNotes.push(note);
    }
  }
  
  return filteredNotes;
}
 // ========== CHATBOT METHODS ==========
  onChatMessageSent(message: any): void {
    console.log('📨 Message envoyé au chatbot:', message);
    // Optionnel: Recharger certaines données après interaction chatbot
  }
  
  onChatbotClosed(): void {
    console.log('🚪 Chatbot fermé');
    // Optionnel: Sauvegarder l'état de fermeture dans localStorage
    localStorage.setItem('chatbot_last_closed', new Date().toISOString());
  }
  
  // ========== INITIALISATION CHATBOT ==========
  private initializeChatbot(): void {
    // Récupérer l'ID de l'admin connecté
    this.adminId = this.authService.getEmployeeId() || 'admin_unknown';
    
    // Optionnel: Vérifier si le chatbot doit être automatiquement ouvert
    const lastClosed = localStorage.getItem('chatbot_last_closed');
    if (lastClosed) {
      const hoursSinceClosed = (Date.now() - new Date(lastClosed).getTime()) / (1000 * 3600);
      // Réouvrir automatiquement si plus de 24h
      if (hoursSinceClosed > 24) {
        this.showChatbot = true;
      }
    }
  }
}