import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-success-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="modal-overlay" (click)="onClose()">
      <div class="modal-container" (click)="$event.stopPropagation()">
        
        <!-- Header -->
        <div class="modal-header">
          <div class="success-icon">
            <i class="feather icon-check-circle"></i>
          </div>
          <button class="btn-close" (click)="onClose()">
            <i class="feather icon-x"></i>
          </button>
        </div>

        <!-- Body -->
        <div class="modal-body">
          <h2>Succès !</h2>
          <p class="message">{{ message }}</p>
          
          <div class="success-details" *ngIf="details">
            <i class="feather icon-info"></i>
            <span>{{ details }}</span>
          </div>
        </div>

        <!-- Footer -->
        <div class="modal-footer">
          <button class="btn btn-primary" (click)="onClose()">
            <i class="feather icon-check me-2"></i>OK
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
      width: 400px;
      max-width: 90%;
      background: white;
      border-radius: 16px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
      overflow: hidden;
      animation: slideIn 0.3s ease;
    }

    .modal-header {
      padding: 1.5rem 1.5rem 0;
      display: flex;
      justify-content: space-between;
      align-items: center;

      .success-icon {
        width: 60px;
        height: 60px;
        background: linear-gradient(135deg, #28a745, #20c997);
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 0 auto;

        i {
          font-size: 2rem;
          color: white;
        }
      }

      .btn-close {
        background: transparent;
        border: none;
        font-size: 1.2rem;
        cursor: pointer;
        color: #6c757d;
        padding: 0.5rem;

        &:hover {
          color: #dc3545;
        }
      }
    }

    .modal-body {
      padding: 1.5rem;
      text-align: center;

      h2 {
        color: #28a745;
        font-size: 1.5rem;
        font-weight: 600;
        margin: 1rem 0 0.5rem;
      }

      .message {
        color: #6c757d;
        margin-bottom: 1.5rem;
      }

      .success-details {
        background: #d4edda;
        border: 1px solid #c3e6cb;
        border-radius: 8px;
        padding: 0.75rem 1rem;
        margin: 1rem 0;
        display: flex;
        align-items: center;
        gap: 0.5rem;
        color: #155724;
        text-align: left;
      }
    }

    .modal-footer {
      padding: 1rem 1.5rem 1.5rem;
      display: flex;
      justify-content: center;

      .btn-primary {
        padding: 0.6rem 2rem;
        background: linear-gradient(135deg, #2c3e50, #34495e);
        color: white;
        border: none;
        border-radius: 8px;
        font-weight: 500;
        cursor: pointer;

        &:hover {
          transform: translateY(-1px);
          box-shadow: 0 4px 12px rgba(44,62,80,0.2);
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
export class SuccessModalComponent {
  @Input() message: string = 'Opération réussie !';
  @Input() details?: string;
  @Output() close = new EventEmitter<void>();

  onClose(): void {
    this.close.emit();
  }
}