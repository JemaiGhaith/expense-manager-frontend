import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ProjectResponse, ProjectStatus } from '../../../../model/project.model';
import { DepartmentResponse } from '../../../../model/department.model';

@Component({
  selector: 'app-project-details-popup',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="project-details-popup-overlay" *ngIf="show" (click)="onClose()">
      <div class="project-details-popup" (click)="$event.stopPropagation()">

        <!-- En-tête -->
        <div class="popup-header" *ngIf="project">
          <div class="d-flex align-items-center">
            <div class="project-avatar me-3" [ngStyle]="{'background': getProjectStatusColor(project.status)}">
              <i class="feather icon-folder"></i>
            </div>
            <div>
              <h5 class="mb-1 fw-semibold">{{ project.name }}</h5>
              <p class="text-muted small mb-0">{{ project.code }}</p>
            </div>
          </div>
          <button class="btn-close" (click)="onClose()" aria-label="Fermer">
            <i class="feather icon-x"></i>
          </button>
        </div>

        <!-- Corps -->
        <div class="popup-body" *ngIf="project">

          <!-- Informations générales -->
          <div class="info-section">
            <h6 class="section-title">
              <i class="feather icon-info me-2"></i>Informations générales
            </h6>

            <div class="info-grid">
              <!-- Statut -->
              <div class="info-item">
                <span class="info-label">
                  <i class="feather icon-activity text-warning"></i>
                  Statut
                </span>
                <span class="info-value">
                  <span class="badge" [ngClass]="getProjectStatusClass(project.status)">
                    <i class="feather" [ngClass]="getProjectStatusIcon(project.status)"></i>
                    {{ getProjectStatusLabel(project.status) }}
                  </span>
                </span>
              </div>

              <!-- Description -->
              <div class="info-item full-width" *ngIf="project.description">
                <span class="info-label">
                  <i class="feather icon-align-left text-primary"></i>
                  Description
                </span>
                <div class="info-value description-text">
                  {{ project.description }}
                </div>
              </div>

              <!-- Département -->
              <div class="info-item full-width" *ngIf="project.departmentId">
                <span class="info-label">
                  <i class="feather icon-grid text-info"></i>
                  Département
                </span>
                <span class="info-value">
                  <span class="department-badge">
                    <i class="feather icon-grid me-1"></i>
                    {{ getDepartmentName(project.departmentId) }}
                  </span>
                  <button class="action-btn ms-2" (click)="onViewDepartment(project.departmentId)"
                    title="Voir les détails du département">
                    <i class="feather icon-external-link"></i>
                  </button>
                </span>
              </div>
            </div>
          </div>

          <!-- Budget et Dates -->
          <div class="info-section" *ngIf="project.budget || project.startDate || project.endDate">
            <h6 class="section-title">
              <i class="feather icon-dollar-sign me-2"></i>Budget et période
            </h6>

            <!-- Budget -->
            <div class="budget-row" *ngIf="project.budget">
              <div class="budget-item">
                <span class="info-label">
                  <i class="feather icon-dollar-sign text-success"></i>
                  Budget
                </span>
                <span class="info-value budget-value">
                  {{ convertAmount(project.budget) | number:'1.2-2' }} {{ currencySymbol }}
                </span>
              </div>
            </div>

            <!-- Dates -->
            <div class="dates-row" *ngIf="project.startDate || project.endDate">
              <div class="date-item" *ngIf="project.startDate">
                <span class="info-label">
                  <i class="feather icon-calendar text-primary"></i>
                  Date début
                </span>
                <span class="info-value">
                  {{ project.startDate | date:'dd/MM/yyyy' }}
                </span>
              </div>

              <div class="date-item" *ngIf="project.endDate">
                <span class="info-label">
                  <i class="feather icon-calendar text-danger"></i>
                  Date fin
                </span>
                <span class="info-value">
                  {{ project.endDate | date:'dd/MM/yyyy' }}
                </span>
              </div>
            </div>
          </div>

          <!-- Identifiants système -->
          <div class="info-section system-section">
            <h6 class="section-title">
              <i class="feather icon-hash me-2"></i>Identifiants système
            </h6>

            <div class="info-grid">
              <div class="info-item full-width">
                <span class="info-label">
                  <i class="feather icon-key text-danger"></i>
                  ID Projet
                </span>
                <div class="info-value code-value">
                  <code>{{ project.id }}</code>
                  <button class="action-btn ms-2" (click)="copyToClipboard(project.id.toString())" title="Copier l'ID">
                    <i class="feather icon-copy"></i>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Pied -->
        <div class="popup-footer">
          <button class="btn btn-outline-secondary" (click)="onClose()">
            Fermer
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .project-details-popup-overlay {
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
      z-index: 1050;
      animation: fadeIn 0.2s ease;
    }

    .project-details-popup {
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

    .popup-header {
      padding: 1.5rem;
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: linear-gradient(135deg, #f8f9fa, #ffffff);
      position: relative;

      .project-avatar {
        width: 48px;
        height: 48px;
        border-radius: 12px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: white;
        flex-shrink: 0;

        i {
          font-size: 1.5rem;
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


    .popup-body {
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

    .info-section {
      margin-bottom: 1.5rem;

      &:last-child {
        margin-bottom: 0;
      }

      .section-title {
        display: flex;
        align-items: center;
        font-size: 0.9rem;
        font-weight: 600;
        color: #2c3e50;
        margin-bottom: 1rem;
        padding-bottom: 0.5rem;
        border-bottom: 1px solid #e2e8f0;
      }
    }

    .info-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 1rem;

      .info-item {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;

        &.full-width {
          grid-column: 1 / -1;
        }

        .info-label {
          display: flex;
          align-items: center;
          gap: 0.25rem;
          font-size: 0.75rem;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.3px;
          color: #6c757d;

          i {
            font-size: 0.8rem;
          }
        }

        .info-value {
          font-size: 0.95rem;
          color: #2c3e50;
          font-weight: 500;

          &.description-text {
            background: #f8f9fa;
            padding: 0.75rem;
            border-radius: 8px;
            font-size: 0.9rem;
            line-height: 1.5;
          }

          &.code-value {
            display: flex;
            align-items: center;
            background: #f8f9fa;
            padding: 0.5rem 1rem;
            border-radius: 8px;
            font-family: 'SF Mono', monospace;

            code {
              color: #de511a;
              word-break: break-all;
              flex: 1;
            }
          }
        }
      }
    }

    .department-badge {
      display: inline-flex;
      align-items: center;
      padding: 0.25rem 0.75rem;
      background: rgba(23, 162, 184, 0.1);
      color: #17a2b8;
      border-radius: 30px;
      font-size: 0.85rem;
    }

    .budget-row {
      margin-bottom: 1rem;

      .budget-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0.5rem 1rem;
        background: #f8f9fa;
        border-radius: 8px;

        .budget-value {
          font-size: 1.1rem;
          font-weight: 600;
          color: #28a745;
        }
      }
    }

    .dates-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1rem;

      .date-item {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        padding: 0.5rem 1rem;
        background: #f8f9fa;
        border-radius: 8px;
      }
    }

    .action-btn {
      background: transparent;
      border: none;
      width: 28px;
      height: 28px;
      border-radius: 4px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      color: #6c757d;
      transition: all 0.2s;

      &:hover {
        background: #de511a;
        color: white;
      }

      i {
        font-size: 0.9rem;
      }
    }

    .popup-footer {
      padding: 1rem 1.5rem;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: flex-end;
      background: #f8f9fa;

      .btn-outline-secondary {
        padding: 0.5rem 1.5rem;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        background: white;
        color: #495057;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.2s;

        &:hover {
          background: #e9ecef;
          transform: translateY(-1px);
        }
      }
    }

    .badge {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      padding: 0.25rem 0.75rem;
      border-radius: 30px;
      font-size: 0.8rem;
      font-weight: 500;

      i {
        font-size: 0.85rem;
      }

      &.badge-success {
        background: rgba(40, 167, 69, 0.1);
        color: #28a745;
      }

      &.badge-warning {
        background: rgba(255, 193, 7, 0.1);
        color: #b85e00;
      }

      &.badge-secondary {
        background: rgba(108, 117, 125, 0.1);
        color: #6c757d;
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
export class ProjectDetailsPopupComponent {
  @Input() project: ProjectResponse | null = null;
  @Input() departments: DepartmentResponse[] = []; // ✅ nouvelle propriété
  @Input() show = false;
  @Input() currencySymbol = 'TND';
  @Input() departmentName: string = '';
  @Output() close = new EventEmitter<void>();
  @Output() viewDepartment = new EventEmitter<number>();

  getProjectStatusColor(status: ProjectStatus | string): string {
    switch (status) {
      case 'ACTIF': return '#28a745';
      case 'INACTIF': return '#ffc107';
      case 'CLOTURE': return '#6c757d';
      default: return '#de511a';
    }
  }

  getProjectStatusClass(status: ProjectStatus | string): string {
    switch (status) {
      case 'ACTIF': return 'badge-success';
      case 'INACTIF': return 'badge-warning';
      case 'CLOTURE': return 'badge-secondary';
      default: return 'badge-secondary';
    }
  }

  getProjectStatusIcon(status: ProjectStatus | string): string {
    switch (status) {
      case 'ACTIF': return 'icon-play';
      case 'INACTIF': return 'icon-pause';
      case 'CLOTURE': return 'icon-check-circle';
      default: return 'icon-help-circle';
    }
  }
getDepartmentName(departmentId: number | string | undefined): string {
    if (!departmentId) return '';

    const targetId = typeof departmentId === 'string' ? parseInt(departmentId, 10) : departmentId;
    const dept = this.departments.find(d => {
      const deptId = typeof d.id === 'string' ? parseInt(d.id, 10) : d.id;
      return deptId === targetId;
    });
    return dept ? dept.name : `Département #${targetId}`;
  }
  getProjectStatusLabel(status: ProjectStatus | string): string {
    switch (status) {
      case 'ACTIF': return 'Actif';
      case 'INACTIF': return 'Inactif';
      case 'CLOTURE': return 'Clôturé';
      default: return status?.toString() || 'Inconnu';
    }
  }

  convertAmount(amount: number | null | undefined): number {
    return amount || 0;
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

  onViewDepartment(departmentId: number): void {
    this.viewDepartment.emit(departmentId);
  }

  onClose(): void {
    this.close.emit();
  }
}