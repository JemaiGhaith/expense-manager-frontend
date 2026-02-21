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
  imports: [CommonModule, ReactiveFormsModule, FormsModule]
})
export class ProjectFormModalComponent implements OnInit {

  @Input() project: ProjectResponse | null = null;
  @Input() editMode: boolean = false;
  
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
    this.populateForm(); // <-- Ajoutez cette ligne
  }
}

  // ==================== GESTION DES UTILISATEURS ====================

  loadUsers(): void {
    this.loadingUsers = true;
    this.userApiService.getAllUsers().subscribe({
      next: (data) => {
        this.users = data.filter(u => u.enabled);
        this.filterUsers();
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
  }

  toggleUserSelection(userId: string, event: any): void {
    if (event.target.checked) {
      this.selectedMemberIds.push(userId);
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
}