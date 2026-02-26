import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-confirm-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="modal-overlay" (click)="onCancel()">
      <div class="modal-container" (click)="$event.stopPropagation()">
        
        <!-- Header -->
        <div class="modal-header">
          <div class="header-icon" [ngClass]="{'bg-warning': type === 'warning', 'bg-info': type === 'info'}">
            <i class="feather" [ngClass]="{
              'icon-alert-triangle': type === 'warning',
              'icon-help-circle': type === 'info',
              'icon-check-circle': type === 'success'
            }"></i>
          </div>
          <h3>{{ title }}</h3>
          <button class="btn-close" (click)="onCancel()">
            <i class="feather icon-x"></i>
          </button>
        </div>

        <!-- Body -->
        <div class="modal-body">
          <p class="message">{{ message }}</p>
          
          <div *ngIf="details" class="details-box">
            <i class="feather icon-info me-2"></i>
            <span>{{ details }}</span>
          </div>
        </div>

        <!-- Footer -->
        <div class="modal-footer">
          <button class="btn btn-outline-secondary" (click)="onCancel()">
            <i class="feather icon-x me-2"></i>Annuler
          </button>
          <button class="btn" [ngClass]="{
            'btn-danger': type === 'warning',
            'btn-primary': type === 'info',
            'btn-success': type === 'success'
          }" (click)="onConfirm()">
            <i class="feather" [ngClass]="{
              'icon-check-circle': type === 'success',
              'icon-check': type === 'info',
              'icon-alert-triangle': type === 'warning'
            }"></i>
            <span class="ms-2">{{ confirmText }}</span>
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

        &.bg-warning {
          background: #ffc107;
        }
        
        &.bg-info {
          background: #17a2b8;
        }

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
      
      .message {
        font-size: 1rem;
        color: #2c3e50;
        margin: 0 0 1rem 0;
        line-height: 1.5;
      }

      .details-box {
        background: #f8f9fa;
        border-left: 4px solid #de511a;
        border-radius: 8px;
        padding: 1rem;
        display: flex;
        align-items: center;
        gap: 0.5rem;
        color: #2c3e50;
        font-size: 0.9rem;
      }
    }

    .modal-footer {
      padding: 1rem 1.5rem 1.5rem;
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
    }

    .btn {
      padding: 0.5rem 1.2rem;
      border-radius: 8px;
      font-weight: 500;
      border: none;
      cursor: pointer;
      transition: all 0.2s;

      &-outline-secondary {
        border: 1px solid #ced4da;
        background: white;
        color: #6c757d;

        &:hover {
          background: #e9ecef;
        }
      }

      &-danger {
        background: #dc3545;
        color: white;

        &:hover {
          background: #c82333;
        }
      }

      &-primary {
        background: #2c3e50;
        color: white;

        &:hover {
          background: #1e2b38;
        }
      }

      &-success {
        background: #28a745;
        color: white;

        &:hover {
          background: #218838;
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
export class ConfirmModalComponent {
  @Input() title: string = 'Confirmation';
  @Input() message: string = 'Êtes-vous sûr de vouloir continuer ?';
  @Input() details?: string;
  @Input() confirmText: string = 'Confirmer';
  @Input() type: 'warning' | 'info' | 'success' = 'info';
  
  @Output() confirm = new EventEmitter<void>();
  @Output() cancel = new EventEmitter<void>();

  onConfirm(): void {
    this.confirm.emit();
  }

  onCancel(): void {
    this.cancel.emit();
  }
}