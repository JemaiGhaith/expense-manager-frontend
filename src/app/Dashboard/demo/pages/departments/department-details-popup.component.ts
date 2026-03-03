import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DepartmentResponse } from '../../../../model/department.model';

@Component({
  selector: 'app-department-details-popup',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="department-details-popup-overlay" *ngIf="show" (click)="onClose()">
      <div class="modal-container" (click)="$event.stopPropagation()">

        <!-- Header -->
        <div class="modal-header">
          <div class="header-title">
            <i class="feather icon-grid"></i>
            <h3>{{ department?.name || 'Département' }}</h3>
            <span class="department-code" *ngIf="department?.code">{{ department?.code }}</span>
          </div>
          <button class="btn-close" (click)="onClose()">
            <i class="feather icon-x"></i>
          </button>
        </div>

        <!-- Body -->
        <div class="modal-body" *ngIf="department">

          <!-- Loading State -->
          <div *ngIf="loading" class="loading-state">
            <div class="spinner-border text-primary" role="status">
              <span class="visually-hidden">Chargement...</span>
            </div>
            <p>Chargement des détails du département...</p>
          </div>

          <!-- Content -->
          <ng-container *ngIf="!loading">

            <!-- Status Badge -->
            <div class="status-row">
              <span class="badge" [ngClass]="department.status === 'ACTIF' ? 'badge-active' : 'badge-inactive'">
                <i class="feather" [ngClass]="department.status === 'ACTIF' ? 'icon-check-circle' : 'icon-x-circle'"></i>
                {{ department.status === 'ACTIF' ? 'Actif' : 'Inactif' }}
              </span>
              <span class="dept-id">#{{ department.id }}</span>
            </div>

            <!-- Description -->
            <div class="info-row" *ngIf="department.description">
              <div class="info-label">
                <i class="feather icon-file-text"></i>
                <span>Description</span>
              </div>
              <div class="info-value description">
                {{ department.description }}
              </div>
            </div>

            <!-- Contact Email - AVEC ACTIONS COMPLÈTES -->
            <div class="info-row" *ngIf="department.email">
              <div class="info-label">
                <i class="feather icon-mail"></i>
                <span>Email</span>
              </div>
              <div class="info-value email-actions">
                <span class="email-text">{{ department.email }}</span>
                <div class="action-buttons">
                  <a [href]="'mailto:' + department.email" class="action-btn" title="Envoyer un email"
                    target="_blank">
                    <i class="feather icon-mail"></i>
                  </a>
                  <button class="action-btn" (click)="copyToClipboard(department.email ?? '')"
                    title="Copier l'adresse email">
                    <i class="feather icon-copy"></i>
                  </button>
                </div>
              </div>
            </div>

            <!-- Phone -->
            <div class="info-row" *ngIf="department.phone">
              <div class="info-label">
                <i class="feather icon-phone"></i>
                <span>Téléphone</span>
              </div>
              <div class="info-value">{{ department.phone }}</div>
            </div>

            <!-- Location -->
            <div class="info-row" *ngIf="department.location">
              <div class="info-label">
                <i class="feather icon-map-pin"></i>
                <span>Localisation</span>
              </div>
              <div class="info-value">{{ department.location }}</div>
            </div>

            <!-- Dates -->
            <div class="info-row" *ngIf="department.createdAt">
              <div class="info-label">
                <i class="feather icon-clock"></i>
                <span>Création</span>
              </div>
              <div class="info-value">{{ formatDate(department.createdAt) }}</div>
            </div>

            <div class="info-row" *ngIf="department.updatedAt">
              <div class="info-label">
                <i class="feather icon-edit-2"></i>
                <span>Modification</span>
              </div>
              <div class="info-value">{{ formatDate(department.updatedAt) }}</div>
            </div>

          </ng-container>
        </div>

        <!-- Footer -->
        <div class="modal-footer">
          <button class="btn-close-modal" (click)="onClose()">
            <i class="feather icon-x me-1"></i>Fermer
          </button>
        </div>

      </div>
    </div>
  `,
  styles: [`
  .department-details-popup-overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.5);
    backdrop-filter: blur(4px);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 11000; /* Higher than user modal (10000) */
    animation: fadeIn 0.2s ease;
  }

    .modal-container {
      width: 500px;
      max-width: 90%;
      background: white;
      border-radius: 20px;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
      overflow: hidden;
      animation: slideUp 0.3s ease;
      max-height: 85vh;
      display: flex;
      flex-direction: column;
    }

    .modal-header {
      padding: 1.5rem;
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: linear-gradient(135deg, #f8f9fa, #ffffff);

      .header-title {
        display: flex;
        align-items: center;
        gap: 0.75rem;

        i {
          font-size: 1.5rem;
          color: #de511a;
        }

        h3 {
          margin: 0;
          font-size: 1.2rem;
          font-weight: 600;
          color: #2c3e50;
        }

        .department-code {
          font-size: 0.8rem;
          color: #6c757d;
          background: #f8f9fa;
          padding: 0.2rem 0.5rem;
          border-radius: 4px;
        }
      }

      .btn-close {
        background: transparent;
        border: none;
        width: 32px;
        height: 32px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        color: #6c757d;
        transition: all 0.2s;

        &:hover {
          background: #f8f9fa;
          color: #dc3545;
          transform: rotate(90deg);
        }
      }
    }

    .modal-body {
      padding: 1.5rem;
      overflow-y: auto;
      flex: 1;

      &::-webkit-scrollbar {
        width: 6px;
      }

      &::-webkit-scrollbar-track {
        background: #f1f5f9;
      }

      &::-webkit-scrollbar-thumb {
        background: #94a3b8;
        border-radius: 10px;

        &:hover {
          background: #64748b;
        }
      }
    }

    .loading-state {
      text-align: center;
      padding: 2rem;

      .spinner-border {
        width: 2rem;
        height: 2rem;
        margin-bottom: 1rem;
      }

      p {
        color: #6c757d;
        margin: 0;
      }
    }

    .status-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1.5rem;

      .badge {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
        padding: 0.5rem 1rem;
        border-radius: 30px;
        font-size: 0.85rem;
        font-weight: 500;

        i {
          font-size: 0.9rem;
        }

        &.badge-active {
          background: rgba(40, 167, 69, 0.1);
          color: #28a745;
        }

        &.badge-inactive {
          background: rgba(108, 117, 125, 0.1);
          color: #6c757d;
        }
      }

      .dept-id {
        font-family: 'SF Mono', monospace;
        color: #6c757d;
        font-size: 0.8rem;
      }
    }

    .info-row {
      margin-bottom: 1.25rem;

      &:last-child {
        margin-bottom: 0;
      }

      .info-label {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.75rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.3px;
        color: #6c757d;
        margin-bottom: 0.5rem;

        i {
          font-size: 0.8rem;
          color: #de511a;
        }
      }

      .info-value {
        font-size: 0.95rem;
        color: #2c3e50;
        font-weight: 500;
        padding-left: 1.3rem;

        &.description {
          background: #f8f9fa;
          padding: 0.75rem 1rem;
          border-radius: 8px;
          line-height: 1.5;
        }

        &.email-actions {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 0.5rem;

          .email-text {
            word-break: break-all;
            flex: 1;
          }

          .action-buttons {
            display: flex;
            gap: 0.25rem;

            .action-btn {
              background: transparent;
              border: none;
              width: 32px;
              height: 32px;
              border-radius: 4px;
              display: flex;
              align-items: center;
              justify-content: center;
              cursor: pointer;
              color: #6c757d;
              transition: all 0.2s;
              text-decoration: none;

              &:hover {
                background: #de511a;
                color: white;
              }

              i {
                font-size: 1rem;
              }
            }
          }
        }
      }
    }

    .modal-footer {
      padding: 1rem 1.5rem 1.5rem;
      display: flex;
      justify-content: flex-end;

      .btn-close-modal {
        padding: 0.6rem 1.5rem;
        background: #f8f9fa;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        color: #495057;
        font-size: 0.9rem;
        font-weight: 500;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        transition: all 0.2s;

        &:hover {
          background: #e9ecef;
          transform: translateY(-1px);
        }
      }
    }

    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    @keyframes slideUp {
      from {
        opacity: 0;
        transform: translateY(20px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
  `]
})
export class DepartmentDetailsPopupComponent {
  @Input() department: DepartmentResponse | null = null;
  @Input() show = false;
  @Input() loading = false;
  @Output() close = new EventEmitter<void>();

  formatDate(date: string | null | undefined): string {
    if (!date) return '-';
    const d = new Date(date);
    return d.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  copyToClipboard(text: string): void {
    navigator.clipboard.writeText(text).then(() => {
      const btn = event?.target as HTMLElement;
      if (btn) {
        const originalHtml = btn.innerHTML;
        btn.innerHTML = '<i class="feather icon-check"></i>';
        setTimeout(() => {
          btn.innerHTML = originalHtml;
        }, 1500);
      }
    }).catch(err => {
      console.error('❌ Erreur copie:', err);
    });
  }

  onClose(): void {
    this.close.emit();
  }
}