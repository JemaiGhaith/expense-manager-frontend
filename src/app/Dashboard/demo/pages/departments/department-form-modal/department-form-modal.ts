import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { DepartmentAdminService } from '../../../../../../services/department-admin.service';
import { DepartmentResponse, DepartmentStatus, DepartmentRequest } from '../../../../../model/department.model';


@Component({
  selector: 'app-department-form-modal',
  templateUrl: './department-form-modal.html',
  styleUrls: ['./department-form-modal.scss'],
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule]
})
export class DepartmentFormModalComponent implements OnInit {

  @Input() department: DepartmentResponse | null = null;
  @Input() editMode: boolean = false;
  
  @Output() close = new EventEmitter<void>();
  @Output() saved = new EventEmitter<DepartmentResponse>();

  // Formulaire
  departmentForm: FormGroup;
  
  // États
  submitting: boolean = false;
  error: string = '';
  fieldErrors: { [key: string]: string } = {};

  // Constantes
  departmentStatuses = [
    { value: DepartmentStatus.ACTIF, label: 'Actif' },
    { value: DepartmentStatus.INACTIF, label: 'Inactif' }
  ];

  constructor(
    private fb: FormBuilder,
    private departmentAdminService: DepartmentAdminService
  ) {
    this.departmentForm = this.createForm();
  }

  ngOnInit(): void {
    if (this.editMode && this.department) {
      this.populateForm();
    }
  }

  // ==================== FORM INIT ====================
  
  private createForm(): FormGroup {
    return this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(100)]],
      code: ['', [Validators.required, Validators.maxLength(50)]],
      status: [DepartmentStatus.ACTIF, Validators.required],
      description: ['', Validators.maxLength(500)],
      email: ['', [Validators.email, Validators.maxLength(100)]],
      phone: ['', Validators.maxLength(20)],
      location: ['', Validators.maxLength(200)]
    });
  }

  private populateForm(): void {
    if (this.department) {
      this.departmentForm.patchValue({
        name: this.department.name,
        code: this.department.code,
        status: this.department.status,
        description: this.department.description || '',
        email: this.department.email || '',
        phone: this.department.phone || '',
        location: this.department.location || ''
      });
    }
  }

  // ==================== FORM ACTIONS ====================
  
  onSubmit(): void {
    this.departmentForm.markAllAsTouched();
    this.fieldErrors = {};
    this.error = '';

    if (this.departmentForm.invalid) {
      return;
    }

    this.submitting = true;

    const departmentData: DepartmentRequest = this.departmentForm.value;

    if (this.editMode && this.department?.id) {
      // UPDATE
      this.departmentAdminService.updateDepartment(this.department.id, departmentData).subscribe({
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
      // CREATE
      this.departmentAdminService.createDepartment(departmentData).subscribe({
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
    console.error('❌ Erreur formulaire département:', err);
    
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
    const control = this.departmentForm.get(fieldName);
    return control ? (control.invalid && (control.dirty || control.touched)) : false;
  }

  getErrorMessage(fieldName: string): string {
    const control = this.departmentForm.get(fieldName);
    if (!control) return '';
    
    if (control.hasError('required')) {
      return 'Ce champ est requis';
    }
    if (control.hasError('maxlength')) {
      const requiredLength = control.getError('maxlength').requiredLength;
      return `Maximum ${requiredLength} caractères`;
    }
    if (control.hasError('email')) {
      return 'Email invalide';
    }
    
    return '';
  }
}