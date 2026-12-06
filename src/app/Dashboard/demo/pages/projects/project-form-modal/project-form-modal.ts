import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { DepartmentAdminService } from '../../../../../../services/department-admin.service';
import { ProjectAdminService } from '../../../../../../services/project-admin.service';
import { DepartmentResponse } from '../../../../../model/department.model';
import { ProjectResponse, ProjectStatus, ProjectRequest } from '../../../../../model/project.model';
import { Currency, CurrencyService } from '../../../../../../services/currency.service';
import { UserApiService, UserDto } from '../../../../../../services/user-api.service';

@Component({
  selector: 'app-project-form-modal',
  templateUrl: './project-form-modal.html',
  styleUrls: ['./project-form-modal.scss'],
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  standalone: true
})
export class ProjectFormModalComponent implements OnInit {

  @Input() project: ProjectResponse | null = null;
  @Input() editMode: boolean = false;
  @Output() viewDepartment = new EventEmitter<number>();

  @Output() close = new EventEmitter<void>();
  @Output() saved = new EventEmitter<ProjectResponse>();
  
  currencies: Currency[] = [];
  currentCurrency: Currency | null = null;
  displayBudget: number | null = null;
  users: UserDto[] = [];
  loadingUsers = false;
  selectedMemberIds: string[] = []; // IDs des employés sélectionnés

  searchUserTerm: string = '';
  filteredUsers: UserDto[] = [];

  // Formulaire
  projectForm: FormGroup;
  
  // États
  submitting: boolean = false;
  error: string = '';
  fieldErrors: { [key: string]: string } = {};

  // Constantes
  projectStatuses = [
    { value: ProjectStatus.ACTIF, label: 'Actif' },
    { value: ProjectStatus.INACTIF, label: 'Inactif' },
    { value: ProjectStatus.CLOTURE, label: 'Clôturé' }
  ];

  // Départements
  departments: DepartmentResponse[] = [];
  loadingDepartments: boolean = false;

  // ==================== POPUP DÉTAILS UTILISATEUR ====================
  showUserDetailsPopup = false;
  selectedUserForPopup: UserDto | null = null;
  loadingUserProjects = false;
  userProjects: any[] = [];
  Math = Math; // Pour utiliser Math dans le template

  // Pagination
  currentPage = 1;
  pageSize = 6;
  totalPages = 0;

  constructor(
    private fb: FormBuilder,
    private projectAdminService: ProjectAdminService,
    private departmentAdminService: DepartmentAdminService,
    private currencyService: CurrencyService,
    private userApiService: UserApiService
  ) {
    this.projectForm = this.createForm();
  }

  ngOnInit(): void {
    this.initializeCurrency();
    this.loadActiveDepartments();
    this.loadUsers();
    if (this.editMode && this.project) {
      this.populateForm();
    }
  }

  // ==================== PAGINATION ====================

  get paginatedUsers(): UserDto[] {
    const startIndex = (this.currentPage - 1) * this.pageSize;
    const endIndex = startIndex + this.pageSize;
    return this.filteredUsers.slice(startIndex, endIndex);
  }

  get totalFilteredCount(): number {
    return this.filteredUsers.length;
  }

  updatePagination(): void {
    this.totalPages = Math.ceil(this.filteredUsers.length / this.pageSize);
    if (this.currentPage > this.totalPages) {
      this.currentPage = this.totalPages || 1;
    }
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
    }
  }

  nextPage(): void {
    if (this.currentPage < this.totalPages) {
      this.currentPage++;
    }
  }

  previousPage(): void {
    if (this.currentPage > 1) {
      this.currentPage--;
    }
  }

  /**
 * Génère la liste des pages à afficher avec gestion des ellipses
 * Exemple: 1, 2, 3, 4, 5, ..., 10
 */
getPageNumbers(): (number | string)[] {
  const pages: (number | string)[] = [];
  const total = this.totalPages;
  const current = this.currentPage;
  
  // Si moins de 6 pages, afficher toutes les pages
  if (total <= 6) {
    for (let i = 1; i <= total; i++) {
      pages.push(i);
    }
    return pages;
  }
  
  // Toujours afficher la première page
  pages.push(1);
  
  if (current > 3) {
    // Si on est loin du début, mettre ...
    pages.push('...');
  }
  
  // Calculer les pages autour de la page courante
  let start = Math.max(2, current - 1);
  let end = Math.min(total - 1, current + 1);
  
  // Ajuster pour avoir toujours 3 pages affichées au milieu si possible
  if (current <= 3) {
    start = 2;
    end = 4;
  } else if (current >= total - 2) {
    start = total - 3;
    end = total - 1;
  }
  
  // Ajouter les pages du milieu
  for (let i = start; i <= end; i++) {
    pages.push(i);
  }
  
  if (current < total - 2) {
    // Si on est loin de la fin, mettre ...
    pages.push('...');
  }
  
  // Toujours afficher la dernière page
  if (total > 1) {
    pages.push(total);
  }
  
  return pages;
}
/**
 * Vérifie si une valeur est un nombre (pour distinguer les pages des ellipses)
 */
isNumber(value: number | string): value is number {
  return typeof value === 'number';
}
  onSearchChange(): void {
    this.filterUsers();
    this.currentPage = 1;
  }

  clearSearch(): void {
    this.searchUserTerm = '';
    this.filterUsers();
    this.currentPage = 1;
  }

  // ==================== GESTION DES UTILISATEURS ====================

  loadUsers(): void {
    this.loadingUsers = true;
    this.userApiService.getAllUsers().subscribe({
      next: (data) => {
        this.users = data.filter(u => u.enabled);
this.filteredUsers = [...this.users]; // ✅ Initialiser filteredUsers
      this.updatePagination(); // ✅ Calculer la pagination
            this.loadingUsers = false;
        
        // Si en mode édition, charger les membres déjà affectés
        if (this.editMode && this.project) {
          this.loadProjectEmployees(this.project.id);
        }
      },
      error: (err) => {
        console.error('❌ Erreur chargement utilisateurs:', err);
        this.loadingUsers = false;
      }
    });
  }

  loadProjectEmployees(projectId: number): void {
    this.projectAdminService.getProjectEmployees(projectId).subscribe({
      next: (employeeIds) => {
        this.selectedMemberIds = employeeIds;
      },
      error: (err) => {
        console.error('❌ Erreur chargement des membres du projet:', err);
      }
    });
  }

  filterUsers(): void {
    const term = this.searchUserTerm.toLowerCase().trim();
    if (!term) {
      this.filteredUsers = this.users;
    } else {
      this.filteredUsers = this.users.filter(user => 
        user.firstName?.toLowerCase().includes(term) ||
        user.lastName?.toLowerCase().includes(term) ||
        user.email?.toLowerCase().includes(term) ||
        user.departmentName?.toLowerCase().includes(term)
      );
    }
    this.updatePagination();
  }

  toggleUserSelection(userId: string, event: any): void {
    if (event.target.checked) {
      if (!this.selectedMemberIds.includes(userId)) {
        this.selectedMemberIds.push(userId);
      }
    } else {
      this.selectedMemberIds = this.selectedMemberIds.filter(id => id !== userId);
    }
  }

  selectAllFiltered(): void {
    this.filteredUsers.forEach(user => {
      if (user.id && !this.selectedMemberIds.includes(user.id)) {
        this.selectedMemberIds.push(user.id);
      }
    });
  }

  deselectAllFiltered(): void {
    const filteredIds = this.filteredUsers.map(u => u.id).filter(id => id !== undefined) as string[];
    this.selectedMemberIds = this.selectedMemberIds.filter(id => !filteredIds.includes(id));
  }

  isUserSelected(userId: string): boolean {
    return this.selectedMemberIds.includes(userId);
  }

  // ==================== POPUP DÉTAILS UTILISATEUR ====================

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

  getUserRole(user: UserDto): string {
    if (user.roles?.includes('ADMIN')) return 'Administrateur';
    if (user.roles?.includes('MANAGER')) return 'Manager';
    return 'Employé';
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

  openUserDetails(event: MouseEvent, user: UserDto): void {
    event.preventDefault();
    event.stopPropagation();
    this.selectedUserForPopup = user;
    this.showUserDetailsPopup = true;
    this.loadUserProjects(user.id!);
  }

  closeUserDetailsPopup(): void {
    this.showUserDetailsPopup = false;
    this.selectedUserForPopup = null;
    this.userProjects = [];
  }

  loadUserProjects(userId: string): void {
    this.loadingUserProjects = true;
    this.projectAdminService.getUserProjects(userId).subscribe({
      next: (projects) => {
        this.userProjects = projects;
        this.loadingUserProjects = false;
      },
      error: (err) => {
        console.error('❌ Erreur chargement projets:', err);
        this.loadingUserProjects = false;
        this.userProjects = [];
      }
    });
  }

  copyToClipboard(text: string | number | undefined): void {
    if (!text) return;
    
    const textString = text.toString();
    navigator.clipboard.writeText(textString).then(() => {
      console.log('✅ Copié :', textString);
    }).catch(err => {
      console.error('❌ Erreur copie:', err);
    });
  }

  // ==================== DEVISE ====================
  
  private initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencyService.currentCurrency$.subscribe(currency => {
      const oldCurrency = this.currentCurrency;
      this.currentCurrency = currency;
      if (oldCurrency && oldCurrency.code !== currency.code) {
        this.updateDisplayBudget();
      }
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

  updateDisplayBudget(): void {
    const budgetValue = this.projectForm.get('budget')?.value;
    if (budgetValue !== null && budgetValue !== undefined && budgetValue !== '') {
      const numericValue = typeof budgetValue === 'string' ? parseFloat(budgetValue) : budgetValue;
      if (!isNaN(numericValue)) {
        const converted = this.getConvertedAmount(numericValue);
        if (this.currentCurrency) {
          const factor = Math.pow(10, this.currentCurrency.decimalPlaces);
          this.displayBudget = Math.round(converted * factor) / factor;
        } else {
          this.displayBudget = converted;
        }
      } else {
        this.displayBudget = null;
      }
    } else {
      this.displayBudget = null;
    }
  }

  onBudgetChange(): void {
    if (this.displayBudget !== null && this.displayBudget !== undefined && !isNaN(this.displayBudget)) {
      let roundedDisplay = this.displayBudget;
      if (this.currentCurrency) {
        const factor = Math.pow(10, this.currentCurrency.decimalPlaces);
        roundedDisplay = Math.round(this.displayBudget * factor) / factor;
        this.displayBudget = roundedDisplay;
      }
      
      if (this.currentCurrency && this.currentCurrency.code !== 'TND') {
        const budgetInTND = this.currencyService.convertAmount(
          roundedDisplay, 
          this.currentCurrency.code, 
          'TND'
        );
        this.projectForm.patchValue({ budget: budgetInTND });
      } else {
        this.projectForm.patchValue({ budget: roundedDisplay });
      }
    } else {
      this.projectForm.patchValue({ budget: null });
      this.displayBudget = null;
    }
  }

  // ==================== DÉPARTEMENTS ====================
  
  loadActiveDepartments(): void {
    this.loadingDepartments = true;
    this.departmentAdminService.getActiveDepartments().subscribe({
      next: (data) => {
        this.departments = data;
        this.loadingDepartments = false;
        console.log('✅ Départements actifs chargés:', this.departments.length);
      },
      error: (err) => {
        console.error('❌ Erreur chargement départements:', err);
        this.loadingDepartments = false;
      }
    });
  }

  // ==================== FORMULAIRE ====================
  
  private createForm(): FormGroup {
    return this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(100)]],
      code: ['', [Validators.required, Validators.maxLength(50)]],
      departmentId: ['', Validators.required],
      status: [ProjectStatus.ACTIF, Validators.required],
      description: ['', Validators.maxLength(500)],
      budget: [null, [Validators.min(0)]],
      startDate: [''],
      endDate: ['']
    }, { validators: this.dateRangeValidator });
  }

  private dateRangeValidator(group: FormGroup): { [key: string]: any } | null {
    const startDate = group.get('startDate')?.value;
    const endDate = group.get('endDate')?.value;
    if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
      return { dateRange: true };
    }
    return null;
  }

  private populateForm(): void {
    if (this.project) {
      this.projectForm.patchValue({
        name: this.project.name,
        code: this.project.code,
        departmentId: this.project.departmentId,
        status: this.project.status,
        description: this.project.description || '',
        budget: this.project.budget,
        startDate: this.project.startDate,
        endDate: this.project.endDate
      });
      
      setTimeout(() => {
        this.updateDisplayBudget();
      });
    }
  }

  // ==================== SOUMISSION ====================
  
  onSubmit(): void {
    this.projectForm.markAllAsTouched();
    this.fieldErrors = {};
    this.error = '';

    if (this.projectForm.invalid) {
      return;
    }

    this.submitting = true;

    const formValue = this.projectForm.value;
    const projectData: ProjectRequest = {
      ...formValue,
      employeeIds: this.selectedMemberIds.length > 0 ? this.selectedMemberIds : undefined
    };

    if (this.editMode && this.project?.id) {
      this.projectAdminService.updateProject(this.project.id, projectData).subscribe({
        next: (response) => {
          this.submitting = false;
          this.saved.emit(response);
        },
        error: (err) => {
          this.submitting = false;
          this.handleError(err);
        }
      });
    } else {
      this.projectAdminService.createProject(projectData).subscribe({
        next: (response) => {
          this.submitting = false;
          this.saved.emit(response);
        },
        error: (err) => {
          this.submitting = false;
          this.handleError(err);
        }
      });
    }
  }

  onCancel(): void {
    this.close.emit();
  }

  // ==================== GESTION DES ERREURS ====================
  
  private handleError(err: any): void {
    console.error('❌ Erreur formulaire projet:', err);
    
    if (err.error && typeof err.error === 'object') {
      if (err.error.error) {
        this.error = err.error.error;
      }
      if (err.error.fieldErrors) {
        this.fieldErrors = err.error.fieldErrors;
      }
    } else if (err.error && typeof err.error === 'string') {
      this.error = err.error;
    } else {
      this.error = 'Une erreur est survenue. Veuillez réessayer.';
    }
  }

  // ==================== UTILITAIRES ====================
  
  hasError(fieldName: string): boolean {
    const control = this.projectForm.get(fieldName);
    return control ? (control.invalid && (control.dirty || control.touched)) : false;
  }

  getErrorMessage(fieldName: string): string {
    const control = this.projectForm.get(fieldName);
    if (!control) return '';
    
    if (control.hasError('required')) {
      return 'Ce champ est requis';
    }
    if (control.hasError('maxlength')) {
      const requiredLength = control.getError('maxlength').requiredLength;
      return `Maximum ${requiredLength} caractères`;
    }
    if (control.hasError('min')) {
      return 'Le montant doit être positif';
    }
    
    return '';
  }

  hasDateRangeError(): boolean {
    return this.projectForm.hasError('dateRange') && 
           this.projectForm.get('startDate')!.touched &&
           this.projectForm.get('endDate')!.touched;
  }

  getDateRangeErrorMessage(): string {
    return 'La date de fin doit être postérieure à la date de début';
  }

  getDepartmentName(departmentId: number): string {
    const dept = this.departments.find(d => d.id === departmentId);
    return dept ? `${dept.code} - ${dept.name}` : 'Département inconnu';
  }
    onClose(): void {
    this.close.emit();
  }
}