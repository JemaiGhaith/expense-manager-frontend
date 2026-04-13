import { Component, HostListener, inject, OnInit } from '@angular/core';
import { KeycloakService } from 'keycloak-angular';
import { ExpenseApiService } from '../../services/expense-api.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { Category, ExpenseNote, ExpenseStatus } from '../model/expense-note.model';
import { AuthService } from '../../services/auth.service';
import { NavGroupComponent } from '../Dashboard/theme/layout/admin/navigation/nav-content/nav-group/nav-group.component';
import { CardComponent } from '../Dashboard/theme/shared/components/card/card.component';
import { NgScrollbarModule } from 'ngx-scrollbar';
import { NavLeftComponent } from '../Dashboard/theme/layout/admin/nav-bar/nav-left/nav-left.component';
import { NavRightComponent } from '../Dashboard/theme/layout/admin/nav-bar/nav-right/nav-right.component';
import { SharedModule } from '../Dashboard/theme/shared/shared.module';
import { UiStateService } from '../../services/ui-state.service';
import { UserApiService, UserDto } from '../../services/user-api.service';
import { DetailsPopup } from '../details-popup/details-popup';
import { CategoryService } from '../../services/category.service';
import { CurrencyService, Currency } from '../../services/currency.service';
import { CurrencyConvertPipe } from '../pipes/currency-convert.pipe';
import { DepartmentAdminService } from '../../services/department-admin.service';
import { ProjectAdminService } from '../../services/project-admin.service';
import { ProjectResponse, ProjectStatus, ProjectStatusLabels, ProjectBudgetUsage } from '../model/project.model';
import { DepartmentResponse } from '../model/department.model';
import { ExpenseLine } from '../add-note/add-note';
import { catchError, forkJoin, of } from 'rxjs';
import { UserDetailsModalComponent } from '../Dashboard/demo/pages/users/user-details-modal.component';
import { ProjectDetailsPopupComponent } from '../Dashboard/demo/pages/projects/project-details-popup.component';
import { DepartmentDetailsPopupComponent } from '../Dashboard/demo/pages/departments/department-details-popup.component';
import { Chatbot } from '../chatbot/chatbot';
import { NotificationBellComponent } from '../notification-bell/notification-bell';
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
    CurrencyConvertPipe,
    UserDetailsModalComponent,
    ProjectDetailsPopupComponent,    // ✅ ADDED
    DepartmentDetailsPopupComponent,  // ✅ ADDED
    Chatbot, // ✅ AJOUTER LE CHATBOT DANS LES IMPORTS
    NotificationBellComponent 

  ],
  templateUrl: './expense-notes.html',
  styleUrls: ['./expense-notes.scss']
})
export class ExpenseNotes implements OnInit {
  
  constructor(
    private keycloak: KeycloakService,
    private userService: UserApiService,
  ) { }
  private authService = inject(AuthService);
  public expenseApi = inject(ExpenseApiService);
  public ui = inject(UiStateService);
  public categoryService = inject(CategoryService);
  private currencyService = inject(CurrencyService);
  private departmentService = inject(DepartmentAdminService);
  private projectService = inject(ProjectAdminService);
  private route = inject(ActivatedRoute); // N'oubliez pas d'importer ActivatedRoute
  private highlightTimeout: any = null;
  showChatbot = true;
  highlightedNoteId: number | null = null;

  expenseNotes: ExpenseNote[] = [];
  allNotes: ExpenseNote[] = [];
  filteredNotes: ExpenseNote[] = [];
  selectedNote: ExpenseNote | null = null;
  categories: Category[] = [];
  projects: ProjectResponse[] = [];
  users: Record<string, string> = {};
  departments: DepartmentResponse[] = [];
criticalProjectsList: ProjectBudgetUsage[] = [];

  // Cache pour les départements (ID -> Nom)
  private departmentNameCache: Map<number, string> = new Map();
  private departmentLoadingMap: Map<number, boolean> = new Map();
  Number = Number;
  // Données utilisateur pour le popup
  userDetails: Record<string, UserDto> = {};

  // ✅ Propriétés pour les devises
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
Math = Math;
  // Filtres
  statusFilter: string = 'ALL';
  searchTerm: string = '';
  startDate: string = '';
  endDate: string = '';
  projectFilter: number | null = null;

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

  // User details popup
  showUserDetailsPopup = false;
  selectedUser: UserDto | null = null;
  loadingUserDetails = false;

  // Project details popup
  showProjectDetailsPopup = false;
  selectedProject: ProjectResponse | null = null;

  // Department details popup - AJOUTÉ
  showDepartmentDetailsPopup = false;
  selectedDepartment: DepartmentResponse | null = null;
  loadingDepartmentDetails = false;

  // Propriété pour le template
  isCurrentUserManager: boolean = true;

  // Constantes
  projectStatusLabels = ProjectStatusLabels;
  // Ajoutez ces propriétés avec les autres (vers ligne 65-70)
  showValidateModal = false;
  validateComment = '';

  showNewUserDetailsPopup = false;
  selectedUserForNewPopup: UserDto | null = null;



  // Ajoutez ces propriétés dans la classe
  projectBudgets: Map<number, number> = new Map(); // Cache des budgets par projet
  projectExpenseTotals: Map<number, number> = new Map(); // Cache des totaux par projet
  loadingBudgets: boolean = false;

  // =================DOUBLONS IA =========================================
  duplicateAlertsMap: Map<number, number> = new Map(); // noteId → nombre de doublons

  /**
   * Charge les budgets des projets et calcule les totaux des notes
   */
 // expense-notes.ts - Modifier loadProjectBudgetsAndTotals()

loadProjectBudgetsAndTotals(): void {
  const projectIds = [...new Set(this.allNotes.map(note => Number(note.projectId)))];
  this.loadingBudgets = true;
  let completedRequests = 0;

  if (projectIds.length === 0) {
    this.loadingBudgets = false;
    return;
  }

  projectIds.forEach(projectId => {
    this.projectService.getProjectById(projectId).subscribe({
      next: (project) => {
        if (project.budget) {
          this.projectBudgets.set(projectId, project.budget);
          
          // ✅ INCLURE: EN_ATTENTE + VALIDEE + REMBOURSEE
          // ❌ EXCLURE: REFUSEE
          const projectNotes = this.allNotes.filter(note =>
            Number(note.projectId) === projectId &&
            note.status !== ExpenseStatus.REFUSEE  // Exclure seulement les refusées
          );
          
          const total = projectNotes.reduce((sum, note) => sum + (note.totalAmount || 0), 0);
          this.projectExpenseTotals.set(projectId, total);
          
          console.log(`📊 Projet ${projectId}: Budget=${project.budget}, Consommé=${total}, Reste=${project.budget - total}`);
        }
        
        completedRequests++;
        if (completedRequests === projectIds.length) {
          this.loadingBudgets = false;
          this.getCriticalProjects();
        }
      },
      error: (err) => {
        console.error(`❌ Erreur chargement budget projet ${projectId}:`, err);
        completedRequests++;
        if (completedRequests === projectIds.length) {
          this.loadingBudgets = false;
          this.getCriticalProjects();
        }
      }
    });
  });
}

  /**
   * Vérifie si le budget d'un projet est dépassé par ses notes
   */
  hasBudgetDepassement(projectId: number): boolean {
    const budget = this.projectBudgets.get(projectId);
    const total = this.projectExpenseTotals.get(projectId) || 0;

    if (!budget) return false;
    return total > budget;
  }

  /**
   * Calcule le montant du dépassement pour un projet
   */
  getBudgetDepassementAmount(projectId: number): number {
    const budget = this.projectBudgets.get(projectId);
    const total = this.projectExpenseTotals.get(projectId) || 0;

    if (!budget || total <= budget) return 0;
    return total - budget;
  }

  /**
   * Calcule le pourcentage d'utilisation du budget
   */
  getBudgetUsagePercentage(projectId: number): number {
    const budget = this.projectBudgets.get(projectId);
    const total = this.projectExpenseTotals.get(projectId) || 0;

    if (!budget || budget === 0) return 0;
    return (total / budget) * 100;
  }

  /**
   * Vérifie si une note spécifique est concernée par un dépassement de budget
   */
  /**
 * Vérifie si le montant total de la note dépasse le budget du projet
 * ✅ Comparaison directe : montant de la note > budget du projet
 */
  /**
 * Vérifie si le TOTAL des notes du projet dépasse le budget
 */
noteHasBudgetAlert(note: ExpenseNote): boolean {
  if (!note.projectId) return false;

  const projectId = Number(note.projectId);
  const budget = this.projectBudgets.get(projectId);
  // ✅ Utiliser le TOTAL du projet, pas le montant de la note
  const totalExpenses = this.projectExpenseTotals.get(projectId) || 0;

  if (!budget || budget === 0) return false;

  // ✅ Vérifier si le TOTAL dépasse le budget
  const depasse = totalExpenses > budget;

  if (depasse) {
    console.log(`⚠️ ALERTE - Projet #${projectId}: Total ${totalExpenses} TND > Budget ${budget} TND`);
  }

  return depasse;
}
  /**
   * Récupère le budget d'un projet (pour l'affichage)
   */
  getProjectBudget(projectId: number): number {
    return this.projectBudgets.get(projectId) || 0;
  }
  /**
   * Calcule le nombre total d'alertes pour une note (plafond + budget)
   */
  getTotalAlertCount(note: ExpenseNote): number {
    const plafondAlerts = this.getNbLignesDepassement(note);
    const budgetAlert = this.noteHasBudgetAlert(note) ? 1 : 0;

    return plafondAlerts + budgetAlert;
  }
/**
 * Récupère la liste des projets critiques (budget atteint ou proche d'être atteint)
 * ✅ Seuil : utilisation ≥ 70%
 */
getCriticalProjects(): ProjectBudgetUsage[] {
 const criticalProjects: ProjectBudgetUsage[] = [];
  const SEUIL_CRITIQUE = 70; // 70%
  
  this.projects.forEach(project => {
    const budget = project.budget;
    if (!budget || budget <= 0) return; // Ignorer les projets sans budget
    
    const totalExpenses = this.projectExpenseTotals.get(project.id) || 0;
    const usage = Math.round((totalExpenses / budget) * 100);
    
    // ✅ Ne garder que les projets avec usage ≥ 70%
    if (usage >= SEUIL_CRITIQUE) {
      const remaining = budget - totalExpenses;
      
      criticalProjects.push({
        id: project.id,
        name: project.name,
        code: project.code,
        status: project.status,
        budget: budget,
        totalExpenses: totalExpenses,
        usage: usage,
        remaining: remaining
      });
    }
  });
  
  // Trier par utilisation décroissante
  this.criticalProjectsList = criticalProjects.sort((a, b) => b.usage - a.usage);
  return this.criticalProjectsList;
}
getProjectsAboveThreshold(threshold: number = 70): ProjectBudgetUsage[] {
  const filteredProjects: ProjectBudgetUsage[] = [];
  
  this.projects.forEach(project => {
    const budget = project.budget;
    if (!budget || budget <= 0) return;
    
    const totalExpenses = this.projectExpenseTotals.get(project.id) || 0;
    const usage = Math.round((totalExpenses / budget) * 100);
    
    if (usage >= threshold) {
      filteredProjects.push({
        id: project.id,
        name: project.name,
        code: project.code,
        status: project.status,
        budget: budget,
        totalExpenses: totalExpenses,
        usage: usage,
        remaining: budget - totalExpenses
      });
    }
  });
  
  return filteredProjects.sort((a, b) => b.usage - a.usage);
}
isProjectCritical(projectId: number): boolean {
  const usage = this.getProjectBudgetUsage(projectId);
  return usage >= 70;
}



/**
 * Récupère la classe CSS pour le badge de statut du projet à partir d'une chaîne
 */
getProjectStatusBadgeClassFromString(status: string): string {
  switch (status) {
    case 'ACTIF':
      return 'bg-success';
    case 'INACTIF':
      return 'bg-warning text-dark';
    case 'CLOTURE':
      return 'bg-secondary';
    default:
      return 'bg-light text-dark';
  }
}

/**
 * Récupère le libellé du statut d'un projet à partir d'une chaîne
 */
getProjectStatusLabelFromString(status: string): string {
  switch (status) {
    case 'ACTIF':
      return 'Actif';
    case 'INACTIF':
      return 'Inactif';
    case 'CLOTURE':
      return 'Clôturé';
    default:
      return status;
  }
}
  // Ajoutez ces méthodes
  openValidateModal(): void {
    if (!this.selectedNote || this.selectedNote.status !== ExpenseStatus.EN_ATTENTE) return;
    this.showValidateModal = true;
    this.validateComment = '';
  }

  closeValidateModal(): void {
    this.showValidateModal = false;
    this.validateComment = '';
  }

 // Dans validateNoteWithComment()
// Dans validateNoteWithComment()
validateNoteWithComment(): void {
  if (!this.selectedNote) return;

  // ✅ Récupérer l'ID et le nom du manager connecté
  const managerId = this.authService.getUserId() || '';
  const managerName = this.authService.getFullName() || 'Manager';
  
  this.expenseApi.managerValidateExpenseNote(
    this.selectedNote.id!,
    this.validateComment || '',
    managerId,        // ✅ AJOUTER managerId
    managerName       // ✅ AJOUTER managerName
  ).subscribe({
    next: (updatedNote) => {
      this.handleValidationSuccess(updatedNote);
    },
    error: (err) => {
      console.error('Erreur validation:', err);
      this.showError('Erreur lors de la validation');
    }
  });
}
  private handleValidationSuccess(updatedNote: ExpenseNote): void {
    const index = this.allNotes.findIndex(n => n.id === updatedNote.id);
    if (index !== -1) {
      this.allNotes[index] = updatedNote;
      this.expenseNotes[index] = updatedNote;
    }
    this.selectedNote = updatedNote;
    this.showSuccess('Note validée avec succès !');
    this.closeValidateModal();
    this.applyFilters();
  }


  async ngOnInit(): Promise<void> {
    await this.initializeUserData();
    await this.loadCategories();
    await this.loadDepartments();
    await this.loadProjects();
    this.loadNotes();
      this.checkForHighlight();

  }

  // ==================== MÉTHODES POUR LES DÉPARTEMENTS ====================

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
   * Ferme le popup des détails du département
   */
  closeDepartmentDetailsPopup(): void {
    this.showDepartmentDetailsPopup = false;
    this.selectedDepartment = null;
    document.body.style.overflow = 'auto';
  }

  /**
   * Formate une date pour l'affichage
   */
  formatDate(date: string | null | undefined): string {
    if (!date) return '-';
    return new Date(date).toLocaleDateString('fr-TN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  /**
   * Obtient la couleur d'un département
   */
  getDepartmentColor(departmentId: number | undefined): string {
    if (!departmentId) return '#6c757d';

    const colors = [
      '#4299e1', '#48bb78', '#ed8936', '#9f7aea',
      '#f56565', '#667eea', '#38b2ac', '#ed64a6'
    ];

    return colors[departmentId % colors.length];
  }

  // ==================== MÉTHODES POUR LES PROJETS ====================

  viewProjectDetails(projectId: number): void {
    if (!projectId) return;

    const project = this.projects.find(p => p.id === projectId);
    if (project) {
      this.selectedProject = project;
      this.showProjectDetailsPopup = true;
      document.body.style.overflow = 'hidden';
    } else {
      this.loadProjectById(projectId);
    }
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

  // ==================== MÉTHODES POUR LES UTILISATEURS ====================

  getProjectName(projectId: number): string {
    const project = this.projects.find(p => p.id === projectId);
    return project?.name || `Projet #${projectId}`;
  }

  getEmployeeName(id: string): void {
    if (!id) return;
    if (this.users[id]) return;

    this.userService.getUserById(id).subscribe({
      next: (user) => {
        this.users[id] = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username || `#${id}`;
        this.userDetails[id] = user;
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

  openUserDetailsPopup(employeeId: string): void {
    if (!employeeId) return;

    this.loadingUserDetails = true;

    if (this.userDetails[employeeId]) {
      // ✅ Utiliser le nouveau modal
      this.selectedUserForNewPopup = this.userDetails[employeeId];
      this.showNewUserDetailsPopup = true;
      this.loadingUserDetails = false;
      document.body.style.overflow = 'hidden';
      return;
    }

    this.userService.getUserById(employeeId).subscribe({
      next: (user) => {
        this.userDetails[employeeId] = user;
        // ✅ Utiliser le nouveau modal
        this.selectedUserForNewPopup = user;
        this.showNewUserDetailsPopup = true;
        this.loadingUserDetails = false;
        document.body.style.overflow = 'hidden';
      },
      error: (err) => {
        console.error('❌ Erreur chargement détails utilisateur:', err);
        this.loadingUserDetails = false;

        // Fallback avec utilisateur par défaut
        const defaultUser: UserDto = {
          id: employeeId,
          username: this.users[employeeId] || `Employé #${employeeId}`,
          email: '',
          enabled: true,
          firstName: '',
          lastName: '',
          emailVerified: false,
          roles: []
        };

        this.selectedUserForNewPopup = defaultUser;
        this.showNewUserDetailsPopup = true;
        document.body.style.overflow = 'hidden';
      }
    });
  }

  closeNewUserDetailsPopup(): void {
    this.showNewUserDetailsPopup = false;
    this.selectedUserForNewPopup = null;
    document.body.style.overflow = 'auto';
  }

  getInitials(user: UserDto): string {
    if (!user) return 'U';

    if (user.firstName && user.lastName) {
      return (user.firstName[0] + user.lastName[0]).toUpperCase();
    }
    if (user.firstName) {
      return user.firstName.substring(0, 2).toUpperCase();
    }
    if (user.username) {
      return user.username.substring(0, 2).toUpperCase();
    }
    return 'U';
  }

  getUserColor(user: UserDto): string {
    const colors = ['#de511a', '#2c3e50', '#27ae60', '#e67e22', '#3498db', '#9b59b6', '#e74c3c'];
    const index = (user?.id?.length || 0) % colors.length;
    return colors[index];
  }

  isAdmin(user: UserDto): boolean {
    return user?.roles?.some(r => r.toUpperCase() === 'ADMIN') || false;
  }

  isUserManager(user: UserDto): boolean {
    return user?.roles?.some(r => r.toUpperCase() === 'MANAGER') && !this.isAdmin(user) || false;
  }

  getRoleDisplay(user: UserDto): string {
    if (this.isAdmin(user)) return 'Administrateur';
    if (this.isUserManager(user)) return 'Manager';
    return 'Employé';
  }

  copyToClipboard(text: string | number | undefined): void {
    if (!text) return;

    const textString = text.toString();
    navigator.clipboard.writeText(textString).then(() => {
      const btn = event?.target as HTMLElement;
      const originalHtml = btn?.innerHTML;

      if (btn) {
        btn.innerHTML = '<i class="feather icon-check"></i>';
        setTimeout(() => {
          btn.innerHTML = originalHtml || '<i class="feather icon-copy"></i>';
        }, 1500);
      }

      console.log('✅ Copié :', textString);
    }).catch(err => {
      console.error('❌ Erreur copie:', err);
    });
  }

  // ==================== MÉTHODES POUR LES CATÉGORIES ====================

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

  // ==================== MÉTHODES POUR LES DEVISES ====================

  private initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();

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

  getConvertedTotalAmount(notes: ExpenseNote[]): number {
    const total = notes.reduce((sum, note) => sum + (note.totalAmount || 0), 0);
    return this.getConvertedAmount(total);
  }
  // ==================== VÉRIFICATION DES PLAFONDS ====================

  /**
   * Vérifie si une ligne de frais dépasse le plafond de sa catégorie
   */
  checkPlafondDepassement(line: ExpenseLine, categoryId: number): boolean {
    const category = this.categories.find(c => c.id === categoryId);
    if (!category || !category.plafond) return false;

    // Comparaison directe (les montants sont déjà en TND dans la base)
    return (line.amount || 0) > category.plafond;
  }

  /**
   * Vérifie si une note a au moins une ligne en dépassement de plafond
   */
  hasPlafondDepassement(note: any): boolean {
    if (!note.expenseLines || note.expenseLines.length === 0) {
      console.log(`⚠️ Note #${note.id} - Pas de lignes de frais`);
      return false;
    }

    const hasDepassement = note.expenseLines.some((line: ExpenseLine) => {
      const depasse = this.checkPlafondDepassement(line, line.categoryId);
      if (depasse) {
        console.log(`✅ DÉPASSEMENT détecté sur note #${note.id}, ligne: ${line.amount} TND`);
      }
      return depasse;
    });

    return hasDepassement;
  }

  /**
   * Récupère le nombre de lignes en dépassement pour une note
   */
  getNbLignesDepassement(note: any): number {
    if (!note.expenseLines || note.expenseLines.length === 0) return 0;

    return note.expenseLines.filter((line: ExpenseLine) =>
      this.checkPlafondDepassement(line, line.categoryId)
    ).length;
  }


  /**
 * Récupère la liste des projets avec leur utilisation du budget
 */
getProjectsWithBudgetUsage(): ProjectBudgetUsage[] {
  const projectsWithBudget: ProjectBudgetUsage[] = [];
  
  this.projects.forEach(project => {
    const budget = project.budget;
    if (!budget || budget <= 0) return; // Ignorer les projets sans budget
    
    const totalExpenses = this.projectExpenseTotals.get(project.id) || 0;
    const usage = Math.round((totalExpenses / budget) * 100);
    const remaining = budget - totalExpenses;
    
    projectsWithBudget.push({
      id: project.id,
      name: project.name,
      code: project.code,
      status: project.status,
      budget: budget,
      totalExpenses: totalExpenses,
      usage: usage,
      remaining: remaining
    });
  });
  
  // Trier par utilisation décroissante
  return projectsWithBudget.sort((a, b) => b.usage - a.usage);
}

/**
 * Récupère la classe CSS pour le badge de statut du projet
 */
getProjectStatusBadgeClass(status: string): string {
  switch (status) {
    case 'ACTIF':
      return 'bg-success';
    case 'INACTIF':
      return 'bg-warning text-dark';
    case 'CLOTURE':
      return 'bg-secondary';
    default:
      return 'bg-light text-dark';
  }
}

/**
 * Vérifie si un projet a un budget critique (>= 80%)
 */
isBudgetCritical(projectId: number): boolean {
  const usage = this.getProjectBudgetUsage(projectId);
  return usage >= 80;
}

/**
 * Vérifie si un projet a dépassé son budget
 */
isBudgetExceeded(projectId: number): boolean {
  const usage = this.getProjectBudgetUsage(projectId);
  return usage >= 100;
}

/**
 * Récupère le pourcentage d'utilisation du budget d'un projet
 */
getProjectBudgetUsage(projectId: number): number {
  const budget = this.projectBudgets.get(projectId);
  const total = this.projectExpenseTotals.get(projectId) || 0;
  
  if (!budget || budget === 0) return 0;
  return Math.round((total / budget) * 100);
}
  // ==================== MÉTHODES DE CHARGEMENT ====================

  private async initializeUserData(): Promise<void> {
    const employeeId = localStorage.getItem('employeeId');
    if (employeeId) {
      this.initializeCurrency();
    }
  }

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

  loadProjects(): Promise<void> {
    return new Promise((resolve) => {
      this.projectService.getAllProjects().subscribe({
        next: (data: ProjectResponse[]) => {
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

 loadNotes(): void {
  this.loading = true;
  
  // Récupérer le département du manager connecté
  const departmentId = this.authService.getManagerDepartmentId();
  
  if (!departmentId) {
    console.warn('Manager sans département assigné - aucune note ne sera chargée');
    this.allNotes = [];
    this.expenseNotes = [];
    this.loading = false;
    this.applyFilters();
    this.loadDuplicateCountsForNotes();

    return;
  }
  
  // Appeler l'API avec le département du manager
  this.expenseApi.getNotesByDepartment(departmentId).subscribe({
    next: (data) => {
      this.allNotes = data.sort((a, b) =>
        new Date(b.createdAt || '').getTime() - new Date(a.createdAt || '').getTime()
      );

      // Si pas de notes, on termine directement
      if (this.allNotes.length === 0) {
        this.expenseNotes = [];
        this.loadProjectBudgetsAndTotals();
        setTimeout(() => this.getCriticalProjects(), 1000);
        this.applyFilters();
        this.loading = false;
        return;
      }

      // Pour chaque note, charger ses lignes
      const observables = this.allNotes.map(note =>
        this.expenseApi.getExpenseLines(note.id!).pipe(
          catchError(err => {
            console.error(`Erreur chargement lignes pour note ${note.id}:`, err);
            return of([]);
          })
        )
      );

      forkJoin(observables).subscribe({
        next: (linesArrays: any[]) => {
          this.allNotes.forEach((note, index) => {
            (note as any).expenseLines = linesArrays[index] || [];
          });
          this.expenseNotes = [...this.allNotes];

          // Charger les noms des employés
          this.allNotes.forEach(note => {
            this.getEmployeeName(note.employeeId);
          });
          
          // Charger les budgets des projets
          this.loadProjectBudgetsAndTotals();

          // Recalculer les projets critiques après chargement
          setTimeout(() => {
            this.getCriticalProjects();
          }, 1000);

          this.applyFilters();
          this.loading = false;
              this.loadDuplicateCountsForNotes();

        },
        error: (err) => {
          console.error('Erreur chargement lignes:', err);
          this.expenseNotes = [...this.allNotes];
          this.loading = false;
        }
      });
    },
    error: (err) => {
      console.error('Erreur chargement notes:', err);
      this.error = true;
      this.loading = false;
    }
  });
}

// Nouvelle méthode
private loadDuplicateCountsForNotes(): void {
  this.allNotes.forEach(note => {
    if (!note.id) return;
    this.expenseApi.getDuplicates(note.id).subscribe({
      next: (duplicates) => {
        if (duplicates.length > 0) {
          this.duplicateAlertsMap.set(note.id!, duplicates.length);
        }
      },
      error: () => {}
    });
  });
}

// Getter utilitaire pour le template
hasDuplicateAlert(note: any): boolean {
  return (this.duplicateAlertsMap.get(note.id) || 0) > 0;
}

getNbDuplicateAlerts(note: any): number {
  return this.duplicateAlertsMap.get(note.id) || 0;
}


//================================== ANOMALY DETECTION ==================================
// Ajoutez ces méthodes dans la classe ExpenseNotes

/**
 * Vérifie si une note a des lignes avec anomalie de dépense
 */
hasAnomalyDepense(note: any): boolean {
    if (!note.expenseLines || note.expenseLines.length === 0) return false;
    
    return note.expenseLines.some((line: any) => line.isAnomalyDepense === true);
}

/**
 * Récupère le nombre de lignes avec anomalie pour une note
 */
getNbAnomalies(note: any): number {
    if (!note.expenseLines || note.expenseLines.length === 0) return 0;
    
    return note.expenseLines.filter((line: any) => line.isAnomalyDepense === true).length;
}

/**
 * Récupère le message d'anomalie pour l'affichage (tooltip)
 */
getAnomalyMessage(note: any): string {
    if (!note.expenseLines) return '';
    
    const anomalies = note.expenseLines
        .filter((line: any) => line.isAnomalyDepense === true)
        .map((line: any) => line.anomalyExpenseMessage);
    
    if (anomalies.length === 0) return '';
    if (anomalies.length === 1) return anomalies[0];
    
    return anomalies.join('\n\n');
}

/**
 * Obtient la classe CSS pour le badge d'anomalie
 */
getAnomalyBadgeClass(note: any): string {
    if (!this.hasAnomalyDepense(note)) return '';
    
    const nbAnomalies = this.getNbAnomalies(note);
    if (nbAnomalies >= 3) return 'bg-danger';
    if (nbAnomalies >= 2) return 'bg-warning text-dark';
    return 'bg-info';
}


  // ==================== MÉTHODES DE FILTRAGE ====================

  get filteredNotesGetter(): ExpenseNote[] {
    let filtered = [...this.allNotes];

    if (this.statusFilter !== 'ALL') {
      filtered = filtered.filter(note => note.status === this.statusFilter);
    }

    // Filtre par projet
    if (this.projectFilter !== null) {
      filtered = filtered.filter(note => Number(note.projectId) === Number(this.projectFilter));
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

  // Mettez à jour clearFilters()
  clearFilters(): void {
    this.statusFilter = 'ALL';
    this.projectFilter = null;
    this.searchTerm = '';
    this.startDate = '';
    this.endDate = '';
    this.onFilterChange();
  }
  applyFilters(): void {
    this.filteredNotes = this.filteredNotesGetter;
    this.recalculateProjectTotals();
    this.applyPagination();
  }
  /**
   * Recalcule les totaux des projets après filtrage
   */
  recalculateProjectTotals(): void {
    this.projectExpenseTotals.clear();

    this.allNotes.forEach(note => {
      if (note.projectId &&
        (note.status === ExpenseStatus.VALIDEE || note.status === ExpenseStatus.EN_ATTENTE)) {
        const projectId = Number(note.projectId);
        const currentTotal = this.projectExpenseTotals.get(projectId) || 0;
        this.projectExpenseTotals.set(projectId, currentTotal + (note.totalAmount || 0));
      }
    });
 this.getCriticalProjects();
    // Déboguer les totaux après recalcul
    console.log('📊 Totaux des projets après recalcul:');
    this.projectExpenseTotals.forEach((total, projectId) => {
      console.log(`  Projet ${projectId}: ${total} TND`);
    });
  }

/**
 * Getter simple pour le template - retourne la liste déjà calculée
 */
get criticalProjects(): ProjectBudgetUsage[] {
  return this.criticalProjectsList;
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
  // ==================== MÉTHODES DE GESTION DES NOTES ====================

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
    this.openValidateModal(); // Au lieu de valider directement
  }

  onRejectNote(note: ExpenseNote): void {
    this.openRejectModal();
  }

  onPreviewFile(filename: string): void {
    this.previewFile(filename);
  }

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

  // ✅ Récupérer l'ID et le nom du manager connecté
  const managerId = this.authService.getUserId() || '';
  const managerName = this.authService.getFullName() || 'Manager';
  
  // ✅ Utiliser la nouvelle méthode avec les 4 paramètres
  this.expenseApi.managerRejectExpenseNote(
    this.selectedNote.id!, 
    this.rejectComment, 
    managerId,         // ✅ AJOUTER managerId
    managerName        // ✅ AJOUTER managerName
  ).subscribe({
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
  // ==================== MÉTHODES DE GESTION DES FICHIERS ====================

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

  // ==================== STATISTIQUES ====================

  getStats() {
    const total = this.filteredNotes.length;
    const pending = this.filteredNotes.filter(n => n.status === ExpenseStatus.EN_ATTENTE).length;
    const validated = this.filteredNotes.filter(n => n.status === ExpenseStatus.VALIDEE).length;
    const rejected = this.filteredNotes.filter(n => n.status === ExpenseStatus.REFUSEE).length;
    const totalAmount = this.getConvertedTotalAmount(this.filteredNotes);
    const notesWithBudgetAlert = this.filteredNotes.filter(n => this.noteHasBudgetAlert(n)).length;

    return { total, pending, validated, rejected, totalAmount, notesWithBudgetAlert };
  }

  // ==================== UTILITAIRES ====================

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
  formatUserId(userId: string): string {
    if (!userId) return '';

    // Si c'est déjà un nom d'utilisateur (contient des espaces ou est court)
    if (userId.includes(' ') || userId.length < 20) {
      return userId;
    }

    // Pour les longs IDs (UUID, etc.)
    const startLength = 5;
    const endLength = 3;

    // Adapter la longueur si l'ID est trop court
    if (userId.length <= startLength + endLength) {
      return userId;
    }

    const start = userId.substring(0, startLength);
    const end = userId.substring(userId.length - endLength);

    return `${start}...${end}`;
  }
  // ==================== PAGINATION ====================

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

  getPagesForDisplay(): (number | string)[] {
    return this.pages;
  }

  pageIsNumber(page: number | string): page is number {
    return typeof page === 'number';
  }

  isNumber(value: number | string): value is number {
    return typeof value === 'number';
  }

  // ==================== DÉCONNEXION ====================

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

  // ==================== GESTIONNAIRE D'ÉVÉNEMENTS ====================

  @HostListener('document:keydown.escape')
  onEscapePress() {
    if (this.showUserDetailsPopup) {
      this.closeNewUserDetailsPopup();
    }
    if (this.showProjectDetailsPopup) {
      this.closeProjectDetailsPopup();
    }
    if (this.showDepartmentDetailsPopup) { // AJOUTÉ
      this.closeDepartmentDetailsPopup();
    }
    if (this.showRejectModal) {
      this.closeRejectModal();
    }
    if (this.showDetailsPopup) {
      this.onDetailsPopupClose();
    }
  }
  //chatbot
    // ✅ Méthodes optionnelles pour écouter les événements du chatbot
  onChatMessageSent(message: any): void {
    console.log('Message envoyé:', message);
    // Vous pouvez ajouter des analytics, logging, etc.
  }
  
  onChatbotClosed(): void {
    console.log('Chatbot fermé');
    // Sauvegarder l'état si nécessaire
  }
// Ajoutez cette méthode après scrollToAndHighlightNote (ou avant)
private checkForHighlight(): void {
  this.route.queryParams.subscribe(params => {
    const noteId = params['highlight'];
    if (noteId) {
      this.highlightedNoteId = Number(noteId);
      
      // Attendre que les notes soient chargées
      setTimeout(() => {
        // ✅ Vérifier que highlightedNoteId n'est pas null avant d'appeler
        if (this.highlightedNoteId !== null) {
          this.scrollToAndHighlightNote(this.highlightedNoteId);
        }
      }, 500);
    }
  });
}
// Méthode pour défiler et surligner la note (version PERSISTANTE)
scrollToAndHighlightNote(noteId: number | null): void {
  if (noteId === null) return;
  
  // Trouver la note dans la liste
  const note = this.allNotes.find(n => n.id === noteId);
  if (!note) return;
  
  // Si la note n'est pas dans la page courante, ajuster la pagination
  const noteIndex = this.filteredNotes.findIndex(n => n.id === noteId);
  if (noteIndex !== -1) {
    const pageOfNote = Math.floor(noteIndex / this.pageSize) + 1;
    if (pageOfNote !== this.currentPage) {
      this.currentPage = pageOfNote;
      this.applyPagination();
    }
  }
  
  // Attendre que le DOM soit mis à jour
  setTimeout(() => {
    const targetRow = document.querySelector(`tr[data-note-id="${noteId}"]`);
    if (targetRow) {
      // Défiler jusqu'à la ligne
      targetRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
      
      // Supprimer toute classe existante
      targetRow.classList.remove('note-highlight-flash', 'note-highlight-persistent');
      
      // Ajouter la classe de surlignage PERSISTANT (infinie)
      targetRow.classList.add('note-highlight-persistent');
      
      // Stocker l'ID de la note surlignée
      this.highlightedNoteId = noteId;
      
      // Ajouter un écouteur de clic UNIQUE pour enlever le surlignage
      const removeHighlightOnClick = (event: Event) => {
        // Vérifier si on clique sur la ligne elle-même ou sur un élément à l'intérieur
        const clickedRow = (event.target as HTMLElement).closest('tr');
        if (clickedRow === targetRow) {
          targetRow.classList.remove('note-highlight-persistent');
          targetRow.classList.add('note-highlight-visited');
          targetRow.removeEventListener('click', removeHighlightOnClick);
          // Nettoyer aussi l'écouteur de la cellule
          const cells = targetRow.querySelectorAll('td');
          cells.forEach(cell => {
            cell.removeEventListener('click', removeHighlightOnClick);
          });
        }
      };
      
      // Ajouter l'écouteur sur la ligne entière
      targetRow.addEventListener('click', removeHighlightOnClick);
      
      // Ajouter aussi sur chaque cellule pour s'assurer que le clic est capturé
      const cells = targetRow.querySelectorAll('td');
      cells.forEach(cell => {
        cell.addEventListener('click', removeHighlightOnClick);
      });
    }
  }, 100);
}
}