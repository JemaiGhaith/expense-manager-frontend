import { Component, EventEmitter, Input, Output } from '@angular/core'; // ✅ Ajouter Input
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule, AbstractControl, ValidationErrors } from '@angular/forms';

@Component({
  selector: 'app-password-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  template: `
    <div class="modal-overlay" (click)="onCancel()">
      <div class="modal-container" (click)="$event.stopPropagation()">
        
        <!-- Header -->
        <div class="modal-header">
          <div class="header-icon">
            <i class="feather icon-lock"></i>
          </div>
          <h3>Changer le mot de passe</h3>
          <button class="btn-close" (click)="onCancel()">
            <i class="feather icon-x"></i>
          </button>
        </div>

        <!-- Body -->
        <div class="modal-body">
          
          <div *ngIf="error" class="alert alert-danger">
            <i class="feather icon-alert-triangle me-2"></i>
            {{ error }}
          </div>

          <form [formGroup]="passwordForm" (ngSubmit)="onSubmit()">
            
            <div class="form-group mb-3">
              <label class="form-label">Mot de passe actuel</label>
              <input type="password" class="form-control" 
                     formControlName="currentPassword"
                     [class.is-invalid]="hasError('currentPassword')">
              <div class="invalid-feedback" *ngIf="hasError('currentPassword')">
                {{ getErrorMessage('currentPassword') }}
              </div>
            </div>

            <div class="form-group mb-3">
              <label class="form-label">Nouveau mot de passe</label>
              <input type="password" class="form-control" 
                     formControlName="newPassword"
                     [class.is-invalid]="hasError('newPassword')">
              <div class="invalid-feedback" *ngIf="hasError('newPassword')">
                {{ getErrorMessage('newPassword') }}
              </div>
              <small class="text-muted">Minimum 6 caractères</small>
            </div>

            <div class="form-group mb-3">
              <label class="form-label">Confirmer le mot de passe</label>
              <input type="password" class="form-control" 
                     formControlName="confirmPassword"
                     [class.is-invalid]="hasError('confirmPassword') || passwordForm.hasError('passwordMismatch')">
              <div class="invalid-feedback" *ngIf="hasError('confirmPassword')">
                {{ getErrorMessage('confirmPassword') }}
              </div>
              <div class="invalid-feedback" *ngIf="!hasError('confirmPassword') && passwordForm.hasError('passwordMismatch')">
                Les mots de passe ne correspondent pas
              </div>
            </div>

          </form>
        </div>

        <!-- Footer -->
        <div class="modal-footer">
          <button class="btn btn-outline-secondary" (click)="onCancel()">
            <i class="feather icon-x me-2"></i>Annuler
          </button>
          <button class="btn btn-primary" (click)="onSubmit()" [disabled]="passwordForm.invalid || submitting">
            <span *ngIf="submitting">
              <span class="spinner-border spinner-border-sm me-2"></span>
              Modification...
            </span>
            <span *ngIf="!submitting">
              <i class="feather icon-save me-2"></i>Changer le mot de passe
            </span>
          </button>
        </div>

      </div>
    </div>
  `,
  styles: [`
    .modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0, 0, 0, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 10000;
      backdrop-filter: blur(3px);
      animation: fadeIn 0.2s ease;
    }

    .modal-container {
      width: 450px;
      max-width: 90%;
      background: white;
      border-radius: 16px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
      overflow: hidden;
      animation: slideIn 0.3s ease;
    }

    .modal-header {
      padding: 1.25rem 1.5rem;
      background: #f8f9fa;
      border-bottom: 1px solid #dee2e6;
      display: flex;
      align-items: center;
      gap: 1rem;

      .header-icon {
        width: 40px;
        height: 40px;
        background: #2c3e50;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;

        i {
          font-size: 1.25rem;
          color: white;
        }
      }

      h3 {
        flex: 1;
        margin: 0;
        font-size: 1.1rem;
        font-weight: 600;
        color: #2c3e50;
      }

      .btn-close {
        background: transparent;
        border: none;
        font-size: 1.2rem;
        cursor: pointer;
        color: #6c757d;

        &:hover {
          color: #dc3545;
        }
      }
    }

    .modal-body {
      padding: 1.5rem;
    }

    .modal-footer {
      padding: 1rem 1.5rem 1.5rem;
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
    }

    .form-label {
      font-weight: 500;
      color: #495057;
      margin-bottom: 0.25rem;
    }

    .form-control {
      border: 1px solid #ced4da;
      border-radius: 8px;
      padding: 0.6rem 1rem;

      &:focus {
        border-color: #2c3e50;
        box-shadow: 0 0 0 3px rgba(44,62,80,0.1);
      }

      &.is-invalid {
        border-color: #dc3545;
      }
    }

    .invalid-feedback {
      font-size: 0.75rem;
      color: #dc3545;
      margin-top: 0.25rem;
    }

    .alert {
      padding: 0.75rem 1rem;
      border-radius: 8px;
      margin-bottom: 1rem;

      &.alert-danger {
        background: #f8d7da;
        border: 1px solid #f5c6cb;
        color: #721c24;
      }
    }

    .btn {
      padding: 0.5rem 1.2rem;
      border-radius: 8px;
      font-weight: 500;

      &-outline-secondary {
        border: 1px solid #ced4da;
        background: white;
        color: #6c757d;

        &:hover {
          background: #e9ecef;
        }
      }

      &-primary {
        background: #2c3e50;
        border: none;
        color: white;

        &:hover:not(:disabled) {
          background: #1e2b38;
        }

        &:disabled {
          opacity: 0.6;
        }
      }
    }

    .spinner-border {
      width: 1rem;
      height: 1rem;
      border-width: 2px;
    }

    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    @keyframes slideIn {
      from {
        opacity: 0;
        transform: translateY(-20px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
  `]
})
export class PasswordModalComponent {
  @Input() error: string = ''; // ✅ AJOUTER CETTE LIGNE
  @Output() close = new EventEmitter<void>();
  @Output() confirm = new EventEmitter<{currentPassword: string, newPassword: string}>();

  passwordForm: FormGroup;
  submitting = false;

  constructor(private fb: FormBuilder) {
    this.passwordForm = this.fb.group({
      currentPassword: ['', Validators.required],
      newPassword: ['', [Validators.required, Validators.minLength(6)]],
      confirmPassword: ['', Validators.required]
    }, { validators: this.passwordMatchValidator });
  }

  private passwordMatchValidator(control: AbstractControl): ValidationErrors | null {
    const newPassword = control.get('newPassword')?.value;
    const confirmPassword = control.get('confirmPassword')?.value;
    
    if (newPassword && confirmPassword && newPassword !== confirmPassword) {
      return { passwordMismatch: true };
    }
    return null;
  }

  onSubmit(): void {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }

    this.submitting = true;
    const formValue = this.passwordForm.value;
    this.confirm.emit({
      currentPassword: formValue.currentPassword,
      newPassword: formValue.newPassword
    });
  }

  onCancel(): void {
    this.close.emit();
  }

  hasError(field: string): boolean {
    const control = this.passwordForm.get(field);
    return control ? control.invalid && (control.dirty || control.touched) : false;
  }

  getErrorMessage(field: string): string {
    const control = this.passwordForm.get(field);
    if (!control) return '';

    if (control.hasError('required')) {
      return 'Ce champ est requis';
    }
    if (control.hasError('minlength')) {
      return 'Minimum 6 caractères';
    }
    return '';
  }
}