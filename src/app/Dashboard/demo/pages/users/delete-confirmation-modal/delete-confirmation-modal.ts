import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-delete-confirmation-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="modal-overlay" (click)="onCancel()">
      <div class="modal-container" (click)="$event.stopPropagation()">
        
        <!-- Header -->
        <div class="modal-header">
          <div class="header-icon">
            <i class="feather icon-alert-triangle"></i>
          </div>
          <h3>Confirmer la suppression</h3>
          <button class="btn-close" (click)="onCancel()">
            <i class="feather icon-x"></i>
          </button>
        </div>

        <!-- Body -->
        <div class="modal-body">
          <p>Êtes-vous sûr de vouloir supprimer l'utilisateur</p>
          <p class="user-name"><strong>{{ userName }}</strong> ?</p>
          <p class="text-danger small">
            <i class="feather icon-info me-1"></i>
            Cette action est irréversible. L'utilisateur sera définitivement supprimé de Keycloak.
          </p>
        </div>

        <!-- Footer -->
        <div class="modal-footer">
          <button class="btn btn-secondary" (click)="onCancel()">
            <i class="feather icon-x me-2"></i>Annuler
          </button>
          <button class="btn btn-danger" (click)="onConfirm()" [disabled]="deleting">
            <span *ngIf="deleting">
              <span class="spinner-border spinner-border-sm me-2"></span>
              Suppression...
            </span>
            <span *ngIf="!deleting">
              <i class="feather icon-trash-2 me-2"></i>Confirmer la suppression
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
      animation: fadeIn 0.2s ease;
    }

    .modal-container {
      width: 400px;
      max-width: 90%;
      background: white;
      border-radius: 12px;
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
        background: #dc3545;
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
        font-size: 1.1rem;
        cursor: pointer;
        color: #6c757d;

        &:hover {
          color: #dc3545;
        }
      }
    }

    .modal-body {
      padding: 1.5rem;
      text-align: center;

      p {
        margin: 0.5rem 0;
        color: #495057;
      }

      .user-name {
        font-size: 1.1rem;
        margin: 1rem 0;
      }

      .text-danger {
        background: #f8d7da;
        border: 1px solid #f5c6cb;
        border-radius: 8px;
        padding: 0.75rem;
        margin-top: 1rem;
        text-align: left;
      }
    }

    .modal-footer {
      padding: 1rem 1.5rem;
      border-top: 1px solid #dee2e6;
      display: flex;
      justify-content: flex-end;
      gap: 0.5rem;

      .btn {
        padding: 0.5rem 1rem;
        border-radius: 6px;
        font-size: 0.875rem;
        cursor: pointer;
        border: none;

        &.btn-secondary {
          background: #e9ecef;
          color: #495057;

          &:hover {
            background: #dee2e6;
          }
        }

        &.btn-danger {
          background: #dc3545;
          color: white;

          &:hover:not(:disabled) {
            background: #c82333;
          }

          &:disabled {
            opacity: 0.6;
            cursor: not-allowed;
          }
        }
      }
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
export class DeleteConfirmationModalComponent {
  @Input() userName: string = '';
  @Input() userId: string = '';
  @Output() confirm = new EventEmitter<string>();
  @Output() cancel = new EventEmitter<void>();

  deleting = false;

  onConfirm(): void {
    this.deleting = true;
    this.confirm.emit(this.userId);
  }

  onCancel(): void {
    this.cancel.emit();
  }
}