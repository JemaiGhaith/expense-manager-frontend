import { Component, HostListener, inject, OnInit } from '@angular/core';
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
import { UserApiService, UserDto } from '../../services/user-api.service';
import { DetailsPopup } from '../details-popup/details-popup';
import { CategoryService } from '../../services/category.service';
import { CurrencyService, Currency } from '../../services/currency.service';
import { CurrencyConvertPipe } from '../pipes/currency-convert.pipe';
import { DepartmentAdminService } from '../../services/department-admin.service';
import { ProjectAdminService } from '../../services/project-admin.service';
import { ProjectResponse, ProjectStatus, ProjectStatusLabels } from '../model/project.model';
import { DepartmentResponse } from '../model/department.model';
import { ExpenseLine } from '../add-note/add-note';
import { catchError, forkJoin, of } from 'rxjs';
import { UserDetailsModalComponent } from '../Dashboard/demo/pages/users/user-details-modal.component';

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
    UserDetailsModalComponent 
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
  private departmentService = inject(DepartmentAdminService);
  private projectService = inject(ProjectAdminService);
  
  expenseNotes: ExpenseNote[] = [];
  allNotes: ExpenseNote[] = [];
  filteredNotes: ExpenseNote[] = [];
  selectedNote: ExpenseNote | null = null;
  categories: Category[] = [];
  projects: ProjectResponse[] = [];
  users: Record<string, string> = {};
  departments: DepartmentResponse[] = [];
  
  // Cache pour les départements (ID -> Nom)
  private departmentNameCache: Map<number, string> = new Map();
  private departmentLoadingMap: Map<number, boolean> = new Map();
  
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


  constructor(
    private keycloak: KeycloakService,
    private userService: UserApiService,
  ) {}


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

validateNoteWithComment(): void {
  if (!this.selectedNote) return;
  
  this.expenseApi.validateExpenseNoteWithComment(
    this.selectedNote.id!, 
    this.validateComment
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
  if (!note.expenseLines || note.expenseLines.length === 0) return false;
  
  return note.expenseLines.some((line: ExpenseLine) => 
    this.checkPlafondDepassement(line, line.categoryId)
  );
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
  this.expenseApi.getAllExpenseNotes().subscribe({
    next: (data) => {
      this.allNotes = data.sort((a, b) => 
        new Date(b.createdAt || '').getTime() - new Date(a.createdAt || '').getTime()
      );
      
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
          
          this.allNotes.forEach(note => {
            this.getEmployeeName(note.employeeId);
          });
          
          this.applyFilters();
          this.loading = false;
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
    
    return { total, pending, validated, rejected, totalAmount };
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
}