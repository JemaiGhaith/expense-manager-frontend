import { Component, HostListener, inject, OnInit, ViewChild } from '@angular/core';
import { KeycloakService } from 'keycloak-angular';
import { ExpenseApiService } from '../../services/expense-api.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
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
import { ReimbursementService } from '../../services/reimbursement.service';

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
    ProjectDetailsPopupComponent,
    DepartmentDetailsPopupComponent,
    Chatbot,
    NotificationBellComponent
  ],
  templateUrl: './expense-notes.html',
  styleUrls: ['./expense-notes.scss']
})
export class ExpenseNotes implements OnInit {
  
  constructor(
    private keycloak: KeycloakService,
    private userService: UserApiService,
    private router: Router,   // ← Ajoutez cette ligne

  ) { }
  
  private authService = inject(AuthService);
  public expenseApi = inject(ExpenseApiService);
  public ui = inject(UiStateService);
  public categoryService = inject(CategoryService);
  private currencyService = inject(CurrencyService);
  private departmentService = inject(DepartmentAdminService);
  private projectService = inject(ProjectAdminService);
  private route = inject(ActivatedRoute);
  private highlightTimeout: any = null;
  private reimbursementService = inject(ReimbursementService);
  @ViewChild(DetailsPopup) detailsPopupComponent!: DetailsPopup;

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
  // Ajoutez cette ligne avec les autres propriétés (vers ligne 70)
  ExpenseStatus = ExpenseStatus;
  // Ajoutez ces propriétés avec les autres (vers ligne 70)
  public  reimbursedAmountsByNote: Map<number, number> = new Map();
  public  reimbursedAmountsLoaded: boolean = false;
  public  departmentNameCache: Map<number, string> = new Map();
  public  departmentLoadingMap: Map<number, boolean> = new Map();
  Number = Number;
  userDetails: Record<string, UserDto> = {};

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
budgetsLoaded = false;
  statusFilter: string = 'ALL';
  searchTerm: string = '';
  startDate: string = '';
  endDate: string = '';
  projectFilter: number | null = null;

  currentPage = 1;
  pageSize = 5;
  totalPages = 0;
  paginatedNotes: ExpenseNote[] = [];

  showRejectModal = false;
  rejectComment = '';

  downloadingFile: string | null = null;
  showDetailsPopup = false;
  showUserDetailsPopup = false;
  selectedUser: UserDto | null = null;
  loadingUserDetails = false;
  showProjectDetailsPopup = false;
  selectedProject: ProjectResponse | null = null;
  showDepartmentDetailsPopup = false;
  selectedDepartment: DepartmentResponse | null = null;
  loadingDepartmentDetails = false;
  isCurrentUserManager: boolean = true;
  projectStatusLabels = ProjectStatusLabels;
  showValidateModal = false;
  validateComment = '';
  showNewUserDetailsPopup = false;
  selectedUserForNewPopup: UserDto | null = null;

  projectBudgets: Map<number, number> = new Map();
  projectExpenseTotals: Map<number, number> = new Map();
  loadingBudgets: boolean = false;
  duplicateAlertsMap: Map<number, number> = new Map();
  private budgetsLoadingPromise: Promise<void> | null = null;

  // ⭐ NOUVEAU: Pour la prédiction de validation
  validationPrediction: any = null;
  projectValidatedTotals: Map<number, number> = new Map();
  isValidating = false;   // ← AJOUTER
  isRejecting = false;
  pendingHighlightId: number | null = null;
  projectGlobalTotals: Map<number, number> = new Map();
    // À côté des autres filtres
  filteredEmployeeId: string | null = null;
  filteredEmployeeName: string | null = null;
  // ==================== BUDGET PREDICTIF (NOUVELLES MÉTHODES) ====================
  employeeProjectStats: ProjectBudgetUsage[] = [];
  globalCriticalProjectsList: ProjectBudgetUsage[] = [];
  /**
   * Vérifie si la note individuelle dépasse le budget du projet (Expensify style)
   */
  noteExceedsProjectBudget(note: ExpenseNote): boolean {
    if (!note.projectId) return false;
    const budget = this.projectBudgets.get(Number(note.projectId));
    return budget ? (note.totalAmount || 0) > budget : false;
  }
async loadBudgetsAsync(): Promise<void> {
  if (this.budgetsLoaded) return;
  if (this.budgetsLoadingPromise) return this.budgetsLoadingPromise;

  this.budgetsLoadingPromise = new Promise((resolve) => {
    const projectIds = [...new Set(this.allNotes.map(n => Number(n.projectId)).filter(id => id && !isNaN(id)))];
    if (projectIds.length === 0) {
      this.budgetsLoaded = true;
      this.computeEmployeeProjectStats();
      resolve();
      return;
    }

    let completed = 0;
    projectIds.forEach(projectId => {
      this.projectService.getProjectById(projectId).subscribe({
        next: (project) => {
          if (project.budget) this.projectBudgets.set(projectId, project.budget);
          completed++;
          if (completed === projectIds.length) {
            this.budgetsLoaded = true;
            this.recalculateProjectTotals();
            this.getCriticalProjects();
            this.computeEmployeeProjectStats();
            this.computeGlobalCriticalProjects();
            resolve();
          }
        },
        error: (err) => {
          console.error(`Erreur budget projet ${projectId}:`, err);
          completed++;
          if (completed === projectIds.length) {
            this.budgetsLoaded = true;
            this.recalculateProjectTotals();
            this.getCriticalProjects();
            this.computeEmployeeProjectStats();
            this.computeGlobalCriticalProjects();
            resolve();
          }
        }
      });
    });
  });
  return this.budgetsLoadingPromise;
}

 projectTotalExceedsBudget(projectId: number): boolean {
  const budget = this.projectBudgets.get(projectId);
  if (!budget || budget === 0) return false;
  
  const consumedTotal = this.getTotalConsumedAmountForProject(projectId);
  
  return consumedTotal > budget;
}
/**
 * Niveau d'alerte budget - basé sur la VRAIE consommation
 * ⚠️ Inclut VALIDEES + REMBOURSEES (montants réels)
 */
getBudgetAlertLevel(projectId: number): 'OK' | 'WARNING' | 'CRITICAL' | 'EXCEEDED' {
  if (!projectId) return 'OK';
  
  // ✅ Utiliser le vrai total consommé (validées + remboursées réelles)
  const consumedTotal = this.getTotalConsumedAmountForProject(projectId);
  
  const budget = this.projectBudgets.get(projectId) || 0;
  if (!budget || budget === 0) return 'OK';
  
  const usage = (consumedTotal / budget) * 100;
  
  if (usage >= 100) return 'EXCEEDED';
  if (usage >= 85) return 'CRITICAL';
  if (usage >= 70) return 'WARNING';
  return 'OK';
}

 willValidationExceedBudget(note: ExpenseNote): {
  willExceed: boolean;
  currentTotal: number;
  newTotal: number;
  budget: number;
  overage: number;
  currentUsage: number;
  newUsage: number;
} {
  if (!note || !note.projectId) {
    return {
      willExceed: false,
      currentTotal: 0,
      newTotal: 0,
      budget: 0,
      overage: 0,
      currentUsage: 0,
      newUsage: 0
    };
  }
  
  const projectId = Number(note.projectId);
  const budget = this.projectBudgets.get(projectId) || 0;
  
  // ⭐ Calculer le total consommé AVANT (validées + remboursées réelles)
  const currentTotal = this.getGlobalTotalConsumedForProject(projectId);
  const currentNoteAmount = note.totalAmount || 0;
  const newTotal = currentTotal + currentNoteAmount;
  
  console.log(`📊 Prédiction budget Projet ${projectId}:`, {
    budget: budget,
    totalConsommé: currentTotal,
    montantNoteCourante: currentNoteAmount,
    nouveauTotalApresValidation: newTotal,
    vaDepasser: newTotal > budget,
    pourcentageActuel: budget > 0 ? (currentTotal / budget) * 100 : 0,
    pourcentageApres: budget > 0 ? (newTotal / budget) * 100 : 0
  });
  
  return {
    willExceed: newTotal > budget,
    currentTotal: currentTotal,
    newTotal: newTotal,
    budget: budget,
    overage: newTotal - budget,
    currentUsage: budget > 0 ? (currentTotal / budget) * 100 : 0,
    newUsage: budget > 0 ? (newTotal / budget) * 100 : 0
  };
}
  /**
   * Message d'alerte prévisionnel pour le manager
   */
  getPredictiveAlertMessage(note: ExpenseNote): string {
    const prediction = this.willValidationExceedBudget(note);
    
    if (!prediction.willExceed) {
      const remainingAfter = prediction.budget - prediction.newTotal;
      return `✅ Validation OK - Après validation, il restera ${this.formatAmount(remainingAfter, false)} TND (${Math.round(prediction.newUsage)}% utilisé)`;
    }
    
    return `⚠️ ATTENTION - Cette note de ${this.formatAmount(note.totalAmount || 0, false)} TND fera passer le projet de ${Math.round(prediction.currentUsage)}% à ${Math.round(prediction.newUsage)}%, dépassant le budget de ${this.formatAmount(prediction.overage, false)} TND`;
  }

  /**
   * Tooltip pour le niveau d'alerte
   */
  getBudgetLevelTooltip(note: ExpenseNote): string {
    const usage = this.getBudgetUsagePercentage(note.projectId);
    const budget = this.projectBudgets.get(Number(note.projectId)) || 0;
    const total = this.projectExpenseTotals.get(Number(note.projectId)) || 0;
    const remaining = budget - total;
    
    if (usage >= 85) {
      return `⚠️ CRITIQUE: ${Math.round(usage)}% du budget utilisé\nPlus que ${this.formatAmount(remaining, false)} TND restants`;
    }
    if (usage >= 70) {
      return `⚠️ ATTENTION: ${Math.round(usage)}% du budget utilisé\nReste: ${this.formatAmount(remaining, false)} TND`;
    }
    return '';
  }

  // ==================== FIN NOUVELLES MÉTHODES ====================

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

                    // ✅ CORRECTION : Inclure uniquement VALIDEE et REMBOURSEE (pas EN_ATTENTE)
                    const projectNotes = this.allNotes.filter(note =>
                        Number(note.projectId) === projectId &&
                        (note.status === ExpenseStatus.VALIDEE || note.status === ExpenseStatus.REMBOURSEE)
                    );

                    let total = 0;
                    for (const note of projectNotes) {
                        let amount = note.totalAmount || 0;
                        // Pour les remboursées, utiliser le montant réellement remboursé
                        if (note.status === ExpenseStatus.REMBOURSEE) {
                            const reimbursedAmount = this.getReimbursedAmountForNote(note.id!);
                            amount = reimbursedAmount > 0 ? reimbursedAmount : amount;
                        }
                        total += amount;
                    }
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

  hasBudgetDepassement(projectId: number): boolean {
    const budget = this.projectBudgets.get(projectId);
    const total = this.projectExpenseTotals.get(projectId) || 0;
    if (!budget) return false;
    return total > budget;
  }

  getBudgetDepassementAmount(projectId: number): number {
    const budget = this.projectBudgets.get(projectId);
    const total = this.projectExpenseTotals.get(projectId) || 0;
    if (!budget || total <= budget) return 0;
    return total - budget;
  }

  getBudgetUsagePercentage(projectId: number): number {
    const budget = this.projectBudgets.get(projectId);
    const total = this.projectExpenseTotals.get(projectId) || 0;
    if (!budget || budget === 0) return 0;
    return (total / budget) * 100;
  }
noteHasBudgetAlert(note: ExpenseNote): boolean {
  if (!note.projectId) return false;
  
  const projectId = Number(note.projectId);
  const budget = this.projectBudgets.get(projectId);
  if (!budget || budget === 0) return false;
  
  // ✅ Utiliser le vrai total consommé
  const consumedTotal = this.getTotalConsumedAmountForProject(projectId);
  
  const depasse = consumedTotal > budget;
  
  if (depasse) {
    console.log(`⚠️ ALERTE BUDGET DÉPASSÉ - Projet #${projectId}: Consommé ${consumedTotal} TND > Budget ${budget} TND`);
  }
  
  return depasse;
}
  getProjectBudget(projectId: number): number {
    return this.projectBudgets.get(projectId) || 0;
  }

  getTotalAlertCount(note: ExpenseNote): number {
    const plafondAlerts = this.getNbLignesDepassement(note);
    const budgetAlert = this.noteHasBudgetAlert(note) ? 1 : 0;
    return plafondAlerts + budgetAlert;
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
    const usage = this.getBudgetUsagePercentage(projectId);
    return usage >= 70;
  }

  getProjectStatusBadgeClassFromString(status: string): string {
    switch (status) {
      case 'ACTIF': return 'bg-success';
      case 'INACTIF': return 'bg-warning text-dark';
      case 'CLOTURE': return 'bg-secondary';
      default: return 'bg-light text-dark';
    }
  }

  getProjectStatusLabelFromString(status: string): string {
    switch (status) {
      case 'ACTIF': return 'Actif';
      case 'INACTIF': return 'Inactif';
      case 'CLOTURE': return 'Clôturé';
      default: return status;
    }
  }

  async openValidateModal(): Promise<void> {
  if (!this.selectedNote || this.selectedNote.status !== ExpenseStatus.EN_ATTENTE) return;

  const projectId = Number(this.selectedNote.projectId);
  // Charge le budget du projet si nécessaire
  await this.loadProjectBudget(projectId);
  
  // Recalcule les totaux globaux (tous employés)
  this.recalculateGlobalTotals();
  
  // Maintenant la prédiction utilise le budget chargé
  this.validationPrediction = this.willValidationExceedBudget(this.selectedNote);
  
  this.showValidateModal = true;
  this.validateComment = '';
}

  closeValidateModal(): void {
    this.showValidateModal = false;
    this.validateComment = '';
    this.validationPrediction = null;
  }
validateNoteWithComment(): void {
  if (!this.selectedNote) return;

  this.isValidating = true;

  const managerId = this.authService.getUserId() || '';
  const managerName = this.authService.getFullName() || 'Manager';

  // ✅ Get the currency and rate from the current selection
  const displayCurrency = this.currentCurrency?.code || 'TND';
  // If the current currency is TND, rate = 1.0; otherwise use the stored rate.
const exchangeRate = this.currencyService.getExchangeRate('TND', displayCurrency);
  this.expenseApi.managerValidateExpenseNote(
    this.selectedNote.id!,
    this.validateComment || '',
    managerId,
    managerName,
    displayCurrency,
    exchangeRate
  ).subscribe({
    next: (updatedNote) => {
      this.handleValidationSuccess(updatedNote);
      this.isValidating = false;
    },
    error: (err) => {
      console.error('Erreur validation:', err);
      this.showError('Erreur lors de la validation');
      this.isValidating = false;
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
    // ✅ Rafraîchir les données budgétaires pour les alertes
    this.recalculateGlobalTotals();      // totaux globaux (pour prédiction)
    this.recalculateProjectTotals();     // totaux filtrés (pour alertes et stats)
    this.getCriticalProjects();          // ← met à jour criticalProjectsList
    this.computeEmployeeProjectStats();  // si vous voulez aussi la conso par employé
    this.applyFilters();
  }

  async ngOnInit(): Promise<void> {
    await this.initializeUserData();
    await this.loadCategories();
    await this.loadDepartments();
    await this.loadProjects();
    this.loadNotes();
    this.checkForHighlight();
     this.route.queryParams.subscribe(params => {
    if (params['employeeId']) {
      this.filteredEmployeeId = params['employeeId'];
      this.filteredEmployeeName = params['employeeName'] || null;
      // Appliquer le filtre dans la recherche
      this.searchTerm = (this.filteredEmployeeName || this.filteredEmployeeId) ?? '';
      this.onFilterChange();
    }
  });
  }

  private async loadDepartments(): Promise<void> {
    try {
      this.departments = await this.departmentService.getAllDepartments().toPromise() || [];
      this.departments.forEach(dept => {
        this.departmentNameCache.set(dept.id, dept.name);
      });
      console.log('✅ Départements chargés:', this.departments.length);
    } catch (error) {
      console.error('❌ Erreur chargement départements:', error);
      this.departments = [];
    }
  }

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

  private loadDepartmentById(id: number): void {
    if (this.departmentLoadingMap.get(id)) return;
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

  viewDepartmentDetails(departmentId: number | undefined): void {
    if (!departmentId) return;
    console.log('🔍 Voir détails du département:', departmentId);
    this.loadingDepartmentDetails = true;
    const existingDept = this.departments.find(d => d.id === departmentId);
    if (existingDept) {
      this.selectedDepartment = existingDept;
      this.showDepartmentDetailsPopup = true;
      this.loadingDepartmentDetails = false;
      document.body.style.overflow = 'hidden';
    } else {
      this.departmentService.getDepartmentById(departmentId).subscribe({
        next: (department) => {
          this.selectedDepartment = department;
          this.showDepartmentDetailsPopup = true;
          this.loadingDepartmentDetails = false;
          document.body.style.overflow = 'hidden';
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

  closeDepartmentDetailsPopup(): void {
    this.showDepartmentDetailsPopup = false;
    this.selectedDepartment = null;
    document.body.style.overflow = 'auto';
  }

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

  getDepartmentColor(departmentId: number | undefined): string {
    if (!departmentId) return '#6c757d';
    const colors = ['#4299e1', '#48bb78', '#ed8936', '#9f7aea', '#f56565', '#667eea', '#38b2ac', '#ed64a6'];
    return colors[departmentId % colors.length];
  }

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
      case ProjectStatus.ACTIF: return 'badge-project-active';
      case ProjectStatus.INACTIF: return 'badge-project-inactive';
      case ProjectStatus.CLOTURE: return 'badge-project-closed';
      default: return 'badge bg-secondary';
    }
  }

  getProjectStatusIcon(status: ProjectStatus | null | undefined): string {
    switch (status) {
      case ProjectStatus.ACTIF: return 'icon-play';
      case ProjectStatus.INACTIF: return 'icon-pause';
      case ProjectStatus.CLOTURE: return 'icon-check-circle';
      default: return 'icon-help-circle';
    }
  }

  getProjectStatusLabel(status: ProjectStatus | null | undefined): string {
    if (!status) return 'Inconnu';
    return this.projectStatusLabels[status] || status;
  }

  getProjectStatusColor(status: ProjectStatus | null | undefined): string {
    switch (status) {
      case ProjectStatus.ACTIF: return 'linear-gradient(135deg, #28a745 0%, #8bc34a 100%)';
      case ProjectStatus.INACTIF: return 'linear-gradient(135deg, #ffc107 0%, #ff9800 100%)';
      case ProjectStatus.CLOTURE: return 'linear-gradient(135deg, #6c757d 0%, #495057 100%)';
      default: return 'linear-gradient(135deg, #de511a 0%, #fcc58b 100%)';
    }
  }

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
        this.applyFilters();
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
      this.selectedUserForNewPopup = this.userDetails[employeeId];
      this.showNewUserDetailsPopup = true;
      this.loadingUserDetails = false;
      document.body.style.overflow = 'hidden';
      return;
    }
    this.userService.getUserById(employeeId).subscribe({
      next: (user) => {
        this.userDetails[employeeId] = user;
        this.selectedUserForNewPopup = user;
        this.showNewUserDetailsPopup = true;
        this.loadingUserDetails = false;
        document.body.style.overflow = 'hidden';
      },
      error: (err) => {
        console.error('❌ Erreur chargement détails utilisateur:', err);
        this.loadingUserDetails = false;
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

  checkPlafondDepassement(line: ExpenseLine, categoryId: number): boolean {
    const category = this.categories.find(c => c.id === categoryId);
    if (!category || !category.plafond) return false;
    return (line.amount || 0) > category.plafond;
  }

  hasPlafondDepassement(note: any): boolean {
    if (!note.expenseLines || note.expenseLines.length === 0) {
      return false;
    }
    return note.expenseLines.some((line: ExpenseLine) => {
      return this.checkPlafondDepassement(line, line.categoryId);
    });
  }

  getNbLignesDepassement(note: any): number {
    if (!note.expenseLines || note.expenseLines.length === 0) return 0;
    return note.expenseLines.filter((line: ExpenseLine) =>
      this.checkPlafondDepassement(line, line.categoryId)
    ).length;
  }

  getProjectStatusBadgeClass(status: string): string {
    switch (status) {
      case 'ACTIF': return 'bg-success';
      case 'INACTIF': return 'bg-warning text-dark';
      case 'CLOTURE': return 'bg-secondary';
      default: return 'bg-light text-dark';
    }
  }

  isBudgetCritical(projectId: number): boolean {
    const usage = this.getBudgetUsagePercentage(projectId);
    return usage >= 80;
  }

  isBudgetExceeded(projectId: number): boolean {
    const usage = this.getBudgetUsagePercentage(projectId);
    return usage >= 100;
  }

  getProjectsWithBudgetUsage(): ProjectBudgetUsage[] {
  const projectsWithBudget: ProjectBudgetUsage[] = [];
  const relevantProjectIds = this.filteredEmployeeId
    ? [...new Set(this.allNotes
        .filter(n => n.employeeId === this.filteredEmployeeId && n.projectId)
        .map(n => Number(n.projectId)))]
    : this.projects.map(p => p.id);
  
  this.projects.forEach(project => {
    if (!relevantProjectIds.includes(project.id)) return;
    const budget = project.budget;
    if (!budget || budget <= 0) return;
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
  return projectsWithBudget.sort((a, b) => b.usage - a.usage);
}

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
    const departmentId = this.authService.getManagerDepartmentId();
    return new Promise((resolve) => {
      if (!departmentId) {
      console.warn('Manager sans département - liste des projets vide');
      this.projects = [];
      resolve();
      return;
    }
      this.projectService.getProjectsByDepartment(departmentId).subscribe({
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
  const departmentId = this.authService.getManagerDepartmentId();
  
  if (!departmentId) {
    console.warn('Manager sans département assigné - aucune note ne sera chargée');
    this.allNotes = [];
    this.expenseNotes = [];
    this.loading = false;
    this.applyHighlightAfterLoad();   // ← AJOUTER ICI
    this.applyFilters();
    this.loadDuplicateCountsForNotes();
    return;
  }
  
  this.expenseApi.getNotesByDepartment(departmentId).subscribe({
    next: (data) => {
      this.allNotes = data.sort((a, b) =>
        new Date(b.createdAt || '').getTime() - new Date(a.createdAt || '').getTime()
      );

      if (this.allNotes.length === 0) {
        this.expenseNotes = [];
        this.loadFilteredProjectBudgets();   // <-- Remplacer loadProjectBudgetsAndTotals()
        this.recalculateGlobalTotals();
        setTimeout(() => this.getCriticalProjects(), 1000);
        this.applyFilters();
        this.loading = false;
        this.applyHighlightAfterLoad();   // ← AJOUTER ICI
        return;
      }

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

          this.allNotes.forEach(note => {
            this.getEmployeeName(note.employeeId);
          });
          
          // ⭐ CHARGER LES MONTANTS REMBOURSÉS
          this.loadReimbursedAmounts().then(() => {
          this.loadFilteredProjectBudgets();   // charge budgets une fois
          this.recalculateGlobalTotals();
          this.applyFilters();
          this.loading = false;
          this.applyHighlightAfterLoad();
          this.loadDuplicateCountsForNotes();
        });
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

  hasDuplicateAlert(note: any): boolean {
    return (this.duplicateAlertsMap.get(note.id) || 0) > 0;
  }

  getNbDuplicateAlerts(note: any): number {
    return this.duplicateAlertsMap.get(note.id) || 0;
  }

  hasAnomalyDepense(note: any): boolean {
    if (!note.expenseLines || note.expenseLines.length === 0) return false;
    return note.expenseLines.some((line: any) => line.isAnomalyDepense === true);
  }

  getNbAnomalies(note: any): number {
    if (!note.expenseLines || note.expenseLines.length === 0) return 0;
    return note.expenseLines.filter((line: any) => line.isAnomalyDepense === true).length;
  }

  getAnomalyMessage(note: any): string {
    if (!note.expenseLines) return '';
    const anomalies = note.expenseLines
      .filter((line: any) => line.isAnomalyDepense === true)
      .map((line: any) => line.anomalyExpenseMessage);
    if (anomalies.length === 0) return '';
    if (anomalies.length === 1) return anomalies[0];
    return anomalies.join('\n\n');
  }

  getAnomalyBadgeClass(note: any): string {
    if (!this.hasAnomalyDepense(note)) return '';
    const nbAnomalies = this.getNbAnomalies(note);
    if (nbAnomalies >= 3) return 'bg-danger';
    if (nbAnomalies >= 2) return 'bg-warning text-dark';
    return 'bg-info';
  }

  get filteredNotesGetter(): ExpenseNote[] {
    let filtered = [...this.allNotes];

    if (this.statusFilter !== 'ALL') {
      filtered = filtered.filter(note => note.status === this.statusFilter);
    }

    if (this.projectFilter !== null) {
      filtered = filtered.filter(note => Number(note.projectId) === Number(this.projectFilter));
    }

    if (this.searchTerm) {
  const term = this.searchTerm.toLowerCase();
  filtered = filtered.filter(note => {
    const employeeName = this.users[note.employeeId] || '';
    return note.id?.toString().includes(term) ||
           note.employeeId?.toString().toLowerCase().includes(term) ||
           employeeName.toLowerCase().includes(term) ||
           this.getProjectName(note.projectId)?.toLowerCase().includes(term) ||
           note.noteDescription?.toLowerCase().includes(term) ||
           (note.totalAmount?.toString() || '').includes(term);
  });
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

  clearFilters(): void {
    this.statusFilter = 'ALL';
    this.projectFilter = null;
    this.searchTerm = '';
    this.startDate = '';
    this.endDate = '';
    this.onFilterChange();
  }
  clearEmployeeFilter(): void {
  this.filteredEmployeeId = null;
  this.filteredEmployeeName = null;
  this.searchTerm = '';
  this.onFilterChange();   // déclenche le recalcul
  this.router.navigate([], { queryParams: {}, replaceUrl: true });
}

  applyFilters(): void {
  this.filteredNotes = this.filteredNotesGetter;
  // Ne pas appeler recalculateProjectTotals ici (déjà fait dans onFilterChange)
  this.applyPagination();
}
recalculateProjectTotals(): void {
  const notesToUse = this.filteredEmployeeId 
    ? this.allNotes.filter(n => n.employeeId === this.filteredEmployeeId)
    : this.allNotes;
  
  this.projectExpenseTotals.clear();
  
  notesToUse.forEach(note => {
    if (note.projectId && (note.status === ExpenseStatus.VALIDEE || note.status === ExpenseStatus.REMBOURSEE)) {
      const projectId = Number(note.projectId);
      let amount = note.totalAmount || 0;
      if (note.status === ExpenseStatus.REMBOURSEE) {
        const reimbursedAmount = this.getReimbursedAmountForNote(note.id!);
        amount = reimbursedAmount > 0 ? reimbursedAmount : amount;
      }
      const current = this.projectExpenseTotals.get(projectId) || 0;
      this.projectExpenseTotals.set(projectId, current + amount);
    }
  });
}
  getCriticalProjects(): ProjectBudgetUsage[] {
  const criticalProjects: ProjectBudgetUsage[] = [];
  const SEUIL_CRITIQUE = 70;
  
  // Projets pertinents : ceux où l'employé a des notes (si filtré)
  const relevantProjectIds = this.filteredEmployeeId
    ? [...new Set(this.allNotes
        .filter(n => n.employeeId === this.filteredEmployeeId && n.projectId)
        .map(n => Number(n.projectId)))]
    : this.projects.map(p => p.id);
  
  this.projects.forEach(project => {
    if (!relevantProjectIds.includes(project.id)) return;
    
    const budget = project.budget;
    if (!budget || budget <= 0) return;
    
    const consumedTotal = this.projectExpenseTotals.get(project.id) || 0;
    const usage = Math.round((consumedTotal / budget) * 100);
    
    if (usage >= SEUIL_CRITIQUE) {
      const remaining = budget - consumedTotal;
      criticalProjects.push({
        id: project.id,
        name: project.name,
        code: project.code,
        status: project.status,
        budget: budget,
        totalExpenses: consumedTotal,
        usage: usage,
        remaining: remaining
      });
    }
  });
  
  this.criticalProjectsList = criticalProjects.sort((a, b) => b.usage - a.usage);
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
  this.applyFilters();          // met à jour filteredNotes
  this.recalculateProjectTotals(); // recalcule les totaux selon le filtre employé
  this.computeEmployeeProjectStats();
  this.getCriticalProjects();    // met à jour les alertes
}
loadFilteredProjectBudgets(): void {
  if (this.budgetsLoaded) {
    this.recalculateProjectTotals();
    this.getCriticalProjects();
    this.computeEmployeeProjectStats();   // ✅
    this.computeGlobalCriticalProjects(); // si vous voulez aussi les globaux
    return;
  }

  const projectIds = [...new Set(this.allNotes.map(n => Number(n.projectId)).filter(id => id && !isNaN(id)))];
  if (projectIds.length === 0) {
    this.budgetsLoaded = true;
    this.computeEmployeeProjectStats();   // ✅
    return;
  }

  let completed = 0;
  projectIds.forEach(projectId => {
    this.projectService.getProjectById(projectId).subscribe({
      next: (project) => {
        if (project.budget) this.projectBudgets.set(projectId, project.budget);
        completed++;
        if (completed === projectIds.length) {
          this.budgetsLoaded = true;
          this.recalculateProjectTotals();
          this.getCriticalProjects();
          this.computeEmployeeProjectStats();   // ✅
          this.computeGlobalCriticalProjects();
        }
      },
      error: (err) => {
        console.error(`Erreur budget projet ${projectId}:`, err);
        completed++;
        if (completed === projectIds.length) {
          this.budgetsLoaded = true;
          this.recalculateProjectTotals();
          this.getCriticalProjects();
          this.computeEmployeeProjectStats();   // ✅
          this.computeGlobalCriticalProjects();
        }
      }
    });
  });
}
  selectNote(note: ExpenseNote): void {
  this.selectedNote = note;
  const openPopup = () => {
    this.showDetailsPopup = true;
    setTimeout(() => {
      if (this.detailsPopupComponent) {
        this.detailsPopupComponent.refreshBudgets(this.projectBudgets, this.projectExpenseTotals);
      }
    }, 50);
  };
  if (!this.budgetsLoaded) {
    this.loadFilteredProjectBudgets(); // recharge si nécessaire
    const checkInterval = setInterval(() => {
      if (this.budgetsLoaded) {
        clearInterval(checkInterval);
        openPopup();
      }
    }, 100);
  } else {
    openPopup();
  }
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
    this.openValidateModal();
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
  this.isRejecting = true;

  const managerId = this.authService.getUserId() || '';
  const managerName = this.authService.getFullName() || 'Manager';
  const displayCurrency = this.currentCurrency?.code || 'TND';
  const exchangeRate = this.currencyService.getExchangeRate('TND', displayCurrency);

  this.expenseApi.managerRejectExpenseNote(
    this.selectedNote.id!,
    this.rejectComment,
    managerId,
    managerName,
    displayCurrency,
    exchangeRate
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
      this.recalculateGlobalTotals();
      this.applyFilters();
      this.isRejecting = false;
    },
    error: (err) => {
      console.error('Erreur refus:', err);
      this.showError('Erreur lors du refus');
      this.isRejecting = false;
    }
  });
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

  getStats() {
    const total = this.filteredNotes.length;
    const pending = this.filteredNotes.filter(n => n.status === ExpenseStatus.EN_ATTENTE).length;
    const validated = this.filteredNotes.filter(n => n.status === ExpenseStatus.VALIDEE).length;
    const rejected = this.filteredNotes.filter(n => n.status === ExpenseStatus.REFUSEE).length;
    const totalAmount = this.getConvertedTotalAmount(this.filteredNotes);
    const notesWithBudgetAlert = this.filteredNotes.filter(n => this.noteHasBudgetAlert(n)).length;
    return { total, pending, validated, rejected, totalAmount, notesWithBudgetAlert };
  }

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
    if (userId.includes(' ') || userId.length < 20) {
      return userId;
    }
    const startLength = 5;
    const endLength = 3;
    if (userId.length <= startLength + endLength) {
      return userId;
    }
    const start = userId.substring(0, startLength);
    const end = userId.substring(userId.length - endLength);
    return `${start}...${end}`;
  }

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

  @HostListener('document:keydown.escape')
  onEscapePress() {
    if (this.showUserDetailsPopup) {
      this.closeNewUserDetailsPopup();
    }
    if (this.showProjectDetailsPopup) {
      this.closeProjectDetailsPopup();
    }
    if (this.showDepartmentDetailsPopup) {
      this.closeDepartmentDetailsPopup();
    }
    if (this.showRejectModal) {
      this.closeRejectModal();
    }
    if (this.showDetailsPopup) {
      this.onDetailsPopupClose();
    }
  }

  onChatMessageSent(message: any): void {
    console.log('Message envoyé:', message);
  }
  
  onChatbotClosed(): void {
    console.log('Chatbot fermé');
  }

    // Modifier checkForHighlight() pour stocker l'ID sans l'appliquer tout de suite
  private checkForHighlight(): void {
    this.route.queryParams.subscribe(params => {
      const noteId = params['highlight'];
      if (noteId) {
        this.pendingHighlightId = Number(noteId);
      }
    });
  }

  // Nouvelle méthode : appliquer le highlight après chargement
  private applyHighlightAfterLoad(): void {
    if (this.pendingHighlightId !== null && !this.loading) {
      setTimeout(() => {
        this.scrollToAndHighlightNote(this.pendingHighlightId);
        this.pendingHighlightId = null;
      }, 300); // petit délai pour laisser le DOM se stabiliser
    }
  }


  scrollToAndHighlightNote(noteId: number | null): void {
    if (noteId === null) return;
    const note = this.allNotes.find(n => n.id === noteId);
    if (!note) return;
    const noteIndex = this.filteredNotes.findIndex(n => n.id === noteId);
    if (noteIndex !== -1) {
      const pageOfNote = Math.floor(noteIndex / this.pageSize) + 1;
      if (pageOfNote !== this.currentPage) {
        this.currentPage = pageOfNote;
        this.applyPagination();
      }
    }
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
    }, 100);
  }
  /**
 * Charge les montants réellement remboursés depuis les ordres de paiement
 * Utilise la table reimbursed_lines via l'API
 */
loadReimbursedAmounts(): Promise<void> {
  return new Promise((resolve) => {
    if (this.reimbursedAmountsLoaded) {
      resolve();
      return;
    }
    
    this.reimbursementService.getAllOrders().subscribe({
      next: (orders) => {
        orders.forEach(order => {
          // Pour chaque ordre PAYE, récupérer les montants remboursés
          if (order.status === 'PAYE' && order.expenseNoteId) {
            let totalReimbursedForNote = 0;
            
            // Parcourir les lignes remboursées de l'ordre
            if (order.reimbursedLines && order.reimbursedLines.length > 0) {
              order.reimbursedLines.forEach((reimbursedLine: any) => {
                totalReimbursedForNote += (reimbursedLine.reimbursedAmount || 0);
              });
            }
            
            // Stocker le montant total remboursé pour cette note
            const currentTotal = this.reimbursedAmountsByNote.get(order.expenseNoteId) || 0;
            this.reimbursedAmountsByNote.set(order.expenseNoteId, currentTotal + totalReimbursedForNote);
          }
        });
        
        this.reimbursedAmountsLoaded = true;
        console.log('💰 Montants remboursés chargés:', this.reimbursedAmountsByNote);
        resolve();
      },
      error: (err) => {
        console.error('❌ Erreur chargement montants remboursés:', err);
        resolve();
      }
    });
  });
}
/**
 * Récupère le montant réellement remboursé pour une note
 * (peut être différent du totalAmount si remboursement partiel)
 */
getReimbursedAmountForNote(expenseNoteId: number): number {
  return this.reimbursedAmountsByNote.get(expenseNoteId) || 0;
}

/**
 * Calcule le montant TOTAL consommé du budget pour un projet
 * = VALIDEE (totalAmount) + REMBOURSEE (reimbursedAmount réel)
 */
getTotalConsumedAmountForProject(projectId: number): number {
  const notesToUse = this.filteredEmployeeId 
    ? this.allNotes.filter(n => n.employeeId === this.filteredEmployeeId && Number(n.projectId) === projectId)
    : this.allNotes.filter(n => Number(n.projectId) === projectId);
  
  let total = 0;
  notesToUse.forEach(note => {
    if (note.status === ExpenseStatus.VALIDEE) {
      total += (note.totalAmount || 0);
    } else if (note.status === ExpenseStatus.REMBOURSEE) {
      const reimbursedAmount = this.getReimbursedAmountForNote(note.id!);
      total += reimbursedAmount > 0 ? reimbursedAmount : (note.totalAmount || 0);
    }
  });
  return total;
}
computeEmployeeProjectStats(): void {
  // Déterminer les projets à afficher
  let relevantProjectIds: number[] = [];
  
  if (this.filteredEmployeeId) {
    // Projets où l'employé a des notes
    relevantProjectIds = [...new Set(this.allNotes
      .filter(n => n.employeeId === this.filteredEmployeeId && n.projectId)
      .map(n => Number(n.projectId)))];
  } else {
    // Tous les projets du département (ou disponibles)
    relevantProjectIds = this.projects.map(p => p.id);
  }
  
  const stats: ProjectBudgetUsage[] = [];
  
  relevantProjectIds.forEach(projectId => {
    const project = this.projects.find(p => p.id === projectId);
    if (!project) return;
    
    const budget = project.budget || 0;
    const consumedTotal = this.projectExpenseTotals.get(projectId) || 0;
    const usage = budget > 0 ? Math.round((consumedTotal / budget) * 100) : 0;
    const remaining = budget - consumedTotal;
    
    stats.push({
      id: project.id,
      name: project.name,
      code: project.code,
      status: project.status,
      budget: budget,
      totalExpenses: consumedTotal,
      usage: usage,
      remaining: remaining
    });
  });
  
  // Trier par usage décroissant (optionnel)
  this.employeeProjectStats = stats.sort((a, b) => b.usage - a.usage);
}
computeGlobalCriticalProjects(): void {
  const criticalProjects: ProjectBudgetUsage[] = [];
  const SEUIL_CRITIQUE = 70;
  
  this.projects.forEach(project => {
    const budget = project.budget;
    if (!budget || budget <= 0) return;
    
    // Calculer le total consommé TOUS EMPLOYÉS
    let consumedTotal = 0;
    this.allNotes.forEach(note => {
      if (Number(note.projectId) !== project.id) return;
      if (note.status === ExpenseStatus.VALIDEE || note.status === ExpenseStatus.REMBOURSEE) {
        let amount = note.totalAmount || 0;
        if (note.status === ExpenseStatus.REMBOURSEE) {
          const reimbursedAmount = this.getReimbursedAmountForNote(note.id!);
          amount = reimbursedAmount > 0 ? reimbursedAmount : amount;
        }
        consumedTotal += amount;
      }
    });
    
    const usage = budget > 0 ? Math.round((consumedTotal / budget) * 100) : 0;
    
    if (usage >= SEUIL_CRITIQUE) {
      const remaining = budget - consumedTotal;
      criticalProjects.push({
        id: project.id,
        name: project.name,
        code: project.code,
        status: project.status,
        budget: budget,
        totalExpenses: consumedTotal,
        usage: usage,
        remaining: remaining
      });
    }
  });
  
  this.globalCriticalProjectsList = criticalProjects.sort((a, b) => b.usage - a.usage);
}
/**
 * Calcule les totaux consommés TOUS EMPLOYÉS pour chaque projet.
 * Utilisé uniquement pour la prédiction de validation.
 */
recalculateGlobalTotals(): void {
  this.projectGlobalTotals.clear();
  this.allNotes.forEach(note => {
    if (!note.projectId) return;
    const projectId = Number(note.projectId);
    if (note.status === ExpenseStatus.VALIDEE || note.status === ExpenseStatus.REMBOURSEE) {
      let amount = note.totalAmount || 0;
      if (note.status === ExpenseStatus.REMBOURSEE) {
        const reimbursedAmount = this.getReimbursedAmountForNote(note.id!);
        amount = reimbursedAmount > 0 ? reimbursedAmount : amount;
      }
      const current = this.projectGlobalTotals.get(projectId) || 0;
      this.projectGlobalTotals.set(projectId, current + amount);
    }
  });
  console.log('🌍 Totaux globaux:', this.projectGlobalTotals);
}
getGlobalTotalConsumedForProject(projectId: number): number {
  return this.projectGlobalTotals.get(projectId) || 0;
}
  async loadProjectBudget(projectId: number): Promise<void> {
  if (this.projectBudgets.has(projectId)) return;
  return new Promise((resolve) => {
    this.projectService.getProjectById(projectId).subscribe({
      next: (project) => {
        if (project.budget) {
          this.projectBudgets.set(projectId, project.budget);
        }
        resolve();
      },
      error: (err) => {
        console.error(`Erreur chargement budget projet ${projectId}:`, err);
        resolve();
      }
    });
  });
}
}