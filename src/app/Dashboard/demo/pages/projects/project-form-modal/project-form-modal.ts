import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { DepartmentAdminService } from '../../../../../../services/department-admin.service';
import { ProjectAdminService } from '../../../../../../services/project-admin.service';
import { DepartmentResponse } from '../../../../../model/department.model';
import { ProjectResponse, ProjectStatus, ProjectRequest } from '../../../../../model/project.model';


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

  // 🔴 NOUVEAU - Départements depuis la base de données
  departments: DepartmentResponse[] = [];
  loadingDepartments: boolean = false;

  constructor(
    private fb: FormBuilder,
    private projectAdminService: ProjectAdminService,
    private departmentAdminService: DepartmentAdminService // 🔴 AJOUTER
  ) {
    this.projectForm = this.createForm();
  }

  ngOnInit(): void {
    this.loadActiveDepartments(); // 🔴 CHARGER les départements actifs
    if (this.editMode && this.project) {
      this.populateForm();
    }
  }

  // 🔴 NOUVEAU - Charger les départements actifs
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

  // ==================== FORM INIT ====================
  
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

  // Validateur personnalisé pour les dates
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
    }
  }

  // ==================== FORM ACTIONS ====================
  
  onSubmit(): void {
    this.projectForm.markAllAsTouched();
    this.fieldErrors = {};
    this.error = '';

    if (this.projectForm.invalid) {
      return;
    }

    this.submitting = true;

    const projectData: ProjectRequest = this.projectForm.value;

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

  // ==================== ERROR HANDLING ====================
  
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

  // ==================== UTILS ====================
  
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

  // 🔴 NOUVEAU - Obtenir le nom du département par son ID
  getDepartmentName(departmentId: number): string {
    const dept = this.departments.find(d => d.id === departmentId);
    return dept ? `${dept.code} - ${dept.name}` : 'Département inconnu';
  }
}