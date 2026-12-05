import { Component, EventEmitter, Input, Output, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { forkJoin, Subscription } from 'rxjs';
import { UserDto } from '../../../../../services/user-api.service';
import { UserApiService } from '../../../../../services/user-api.service';
import { DepartmentAdminService } from '../../../../../services/department-admin.service';
import { ProjectAdminService } from '../../../../../services/project-admin.service';
import { DepartmentResponse } from '../../../../model/department.model';

@Component({
  selector: 'app-project-employees-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="modal-overlay" (click)="onClose()">
      <div class="modal-container" (click)="$event.stopPropagation()">
        
        <!-- Header -->
        <div class="modal-header">
          <div class="header-icon">
            <i class="feather icon-users"></i>
          </div>
          <h3>Employés du projet "{{ projectName }}"</h3>
          <button class="btn-close" (click)="onClose()">
            <i class="feather icon-x"></i>
          </button>
        </div>

        <!-- Body -->
        <div class="modal-body">
          
          <!-- Loading -->
          <div *ngIf="loading" class="loading-state">
            <div class="spinner-border text-primary" role="status"></div>
            <p>Chargement des employés...</p>
          </div>

          <!-- Contenu -->
          <ng-container *ngIf="!loading">
            
            <!-- Compteur -->
            <div class="counter-badge" *ngIf="employees.length > 0">
              {{ employees.length }} employé(s) assigné(s)
            </div>
            
            <!-- Liste des employés -->
            <div *ngIf="employees.length > 0" class="employees-list">
              <div *ngFor="let emp of employees" class="employee-card">
                <div class="employee-avatar" [style.background-color]="getUserColor(emp)">
                  {{ getInitials(emp) }}
                </div>
                <div class="employee-info">
                  <div class="employee-name">
                    {{ emp.firstName || '' }} {{ emp.lastName || '' }}
                    <span class="employee-username">&#64;{{ emp.username }}</span>
                  </div>
                  <div class="employee-id">
                    <span class="id-label">ID:</span>
                    <code>{{ emp.id }}</code>
                    <button class="btn-copy" (click)="copyToClipboard(emp.id)" title="Copier l'ID">
                      <i class="feather icon-copy"></i>
                    </button>
                  </div>
                  <div class="employee-department" *ngIf="emp.departmentName || emp.departmentId">
                    <i class="feather icon-grid"></i>
                    <span>{{ emp.departmentName || getDepartmentName(emp.departmentId) || 'Non assigné' }}</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Empty state -->
            <div *ngIf="employees.length === 0" class="empty-state">
              <i class="feather icon-user-x"></i>
              <p>Aucun employé assigné à ce projet</p>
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
    .modal-overlay {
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
      z-index: 10000;
      animation: fadeIn 0.2s ease;
    }

    .modal-container {
      width: 550px;
      max-width: 90%;
      background: white;
      border-radius: 20px;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
      overflow: hidden;
      animation: slideUp 0.3s ease;
      max-height: 80vh;
      display: flex;
      flex-direction: column;
    }

    .modal-header {
      padding: 1.5rem;
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      align-items: center;
      gap: 1rem;
      background: linear-gradient(135deg, #f8f9fa, #ffffff);

      .header-icon {
        width: 40px;
        height: 40px;
        background: #de511a;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;

        i {
          font-size: 1.2rem;
          color: white;
        }
      }

      h3 {
        flex: 1;
        margin: 0;
        font-size: 1.1rem;
        font-weight: 600;
        color: #2c3e50;
        word-break: break-word;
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

    .counter-badge {
      display: inline-block;
      padding: 0.3rem 1rem;
      background: #f1f5f9;
      color: #475569;
      border-radius: 30px;
      font-size: 0.85rem;
      font-weight: 500;
      margin-bottom: 1.5rem;
    }

    .employees-list {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .employee-card {
      display: flex;
      gap: 1rem;
      padding: 1rem;
      background: #f8fafc;
      border-radius: 12px;
      border: 1px solid #e2e8f0;
      transition: all 0.2s;

      &:hover {
        transform: translateY(-2px);
        box-shadow: 0 8px 20px rgba(0, 0, 0, 0.06);
        border-color: #de511a;
      }

      .employee-avatar {
        width: 48px;
        height: 48px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        color: white;
        font-weight: 600;
        font-size: 1rem;
        flex-shrink: 0;
      }

      .employee-info {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;

        .employee-name {
          font-weight: 600;
          color: #2c3e50;
          font-size: 1rem;
          display: flex;
          align-items: center;
          gap: 0.5rem;
          flex-wrap: wrap;

          .employee-username {
            font-size: 0.8rem;
            color: #6c757d;
            font-weight: normal;
            background: #e9ecef;
            padding: 0.2rem 0.5rem;
            border-radius: 4px;
          }
        }

        .employee-id {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          background: white;
          padding: 0.4rem 0.75rem;
          border-radius: 6px;
          border: 1px solid #e2e8f0;
          font-size: 0.8rem;

          .id-label {
            color: #6c757d;
            font-weight: 500;
          }

          code {
            color: #de511a;
            font-family: 'SF Mono', 'Monaco', monospace;
            font-size: 0.75rem;
            word-break: break-all;
            flex: 1;
          }

          .btn-copy {
            background: transparent;
            border: none;
            width: 24px;
            height: 24px;
            border-radius: 4px;
            display: flex;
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
              font-size: 0.85rem;
            }
          }
        }

        .employee-department {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          font-size: 0.85rem;
          color: #475569;

          i {
            color: #17a2b8;
            font-size: 0.85rem;
          }
        }
      }
    }

    .empty-state {
      text-align: center;
      padding: 2rem;

      i {
        font-size: 3rem;
        color: #adb5bd;
        margin-bottom: 1rem;
      }

      p {
        color: #6c757d;
        margin: 0;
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
export class ProjectEmployeesModalComponent implements OnInit, OnDestroy {
  @Input() projectId: number | undefined;
  @Input() departments: DepartmentResponse[] = []; // ✅ nouvelle propriété
  @Input() projectName: string = '';
  @Output() close = new EventEmitter<void>();

  employees: UserDto[] = [];
  loading = false;
  private subscriptions: Subscription = new Subscription();

  constructor(
    private userApiService: UserApiService,
    private departmentAdminService: DepartmentAdminService,
    private projectAdminService : ProjectAdminService
  ) {}

  ngOnInit(): void {
    if (this.projectId) {
      this.loadProjectEmployees(this.projectId);
    }
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  loadProjectEmployees(projectId: number): void {
    this.loading = true;
    
    // Appel au service pour récupérer les IDs des employés
    this.projectAdminService.getProjectEmployees(projectId).subscribe({
      next: (employeeIds) => {
        if (employeeIds.length === 0) {
          this.employees = [];
          this.loading = false;
          return;
        }

        // Charger les détails de chaque employé
        const userRequests = employeeIds.map(id => 
          this.userApiService.getUserById(id)
        );

        forkJoin(userRequests).subscribe({
          next: (users) => {
            this.employees = users;
            this.loading = false;
          },
          error: (err) => {
            console.error('❌ Erreur chargement détails employés:', err);
            this.loading = false;
          }
        });
      },
      error: (err) => {
        console.error('❌ Erreur chargement IDs employés:', err);
        this.loading = false;
      }
    });
  }

  getInitials(user: UserDto): string {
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
    const colors = ['#2c3e50', '#2e7d5e', '#b37b4b', '#b34a4a', '#4a6c7c', '#34495e'];
    const index = (user.id?.length || 0) % colors.length;
    return colors[index];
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

  copyToClipboard(text: string | undefined): void {
    if (!text) return;
    
    navigator.clipboard.writeText(text).then(() => {
      const btn = event?.target as HTMLElement;
      const originalHtml = btn?.innerHTML;
      
      if (btn) {
        btn.innerHTML = '<i class="feather icon-check"></i>';
        setTimeout(() => {
          btn.innerHTML = originalHtml || '<i class="feather icon-copy"></i>';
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