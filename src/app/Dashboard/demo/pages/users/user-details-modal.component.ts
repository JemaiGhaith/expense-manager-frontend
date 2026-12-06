import { Component, EventEmitter, Input, Output, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';

import { Subscription } from 'rxjs';
import { UserDto } from '../../../../../services/user-api.service';
import { ProjectResponseDTO } from '../../../../model/project.model';
import { ProjectAdminService } from '../../../../../services/project-admin.service';
import { DepartmentResponse } from '../../../../model/department.model';

@Component({
  selector: 'app-user-details-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="modal-overlay" (click)="onClose()">
      <div class="modal-container" (click)="$event.stopPropagation()">
        
        <!-- Header -->
        <div class="modal-header">
          <div class="header-icon">
            <i class="feather icon-user"></i>
          </div>
          <h3>Détails de l'utilisateur</h3>
          <button class="btn-close" (click)="onClose()">
            <i class="feather icon-x"></i>
          </button>
        </div>

        <!-- Body -->
        <div class="modal-body">
          
          <!-- Loading -->
          <div *ngIf="loading" class="loading-state">
            <div class="spinner-border text-primary" role="status"></div>
            <p>Chargement des informations...</p>
          </div>

          <!-- Contenu -->
          <ng-container *ngIf="!loading && user">
            
            <!-- Informations générales -->
            <div class="info-section">
              <h6 class="section-title">
                <i class="feather icon-info"></i>
                <span>Informations générales</span>
              </h6>
              
              <div class="info-grid">
                <div class="info-item">
                  <span class="info-label">Nom complet</span>
                  <span class="info-value">{{ user.firstName || '' }} {{ user.lastName || '' }}</span>
                </div>
                
                <div class="info-item">
                  <span class="info-label">Nom d'utilisateur</span>
                  <span class="info-value username">{{ user.username }}</span>
                </div>
                
                <!-- EMAIL SECTION WITH COPY AND OPEN BUTTONS -->
                <div class="info-item full-width">
                  <span class="info-label">Email</span>
                  <div class="info-value email-container">
                    <span class="email">{{ user.email }}</span>
                    <div class="email-actions">
                      <button class="btn-icon" (click)="copyEmailToClipboard(user.email)" title="Copier l'email">
                        <i class="feather icon-copy"></i>
                      </button>
                      <button class="btn-icon" (click)="openEmailClient(user.email)" title="Envoyer un email">
                        <i class="feather icon-mail"></i>
                      </button>
                    </div>
                  </div>
                </div>
                
                <div class="info-item">
                  <span class="info-label">Rôle</span>
                  <span class="info-value">
                    <span class="role-badge" [ngClass]="{
                      'role-admin': isAdmin(user),
                      'role-manager': isManager(user),
                      'role-employee': !isAdmin(user) && !isManager(user)
                    }">
                      <i class="feather" [ngClass]="{
                        'icon-shield': isAdmin(user),
                        'icon-users': isManager(user),
                        'icon-user': !isAdmin(user) && !isManager(user)
                      }"></i>
                      {{ getRoleDisplay(user) }}
                    </span>
                  </span>
                </div>
                
                <div class="info-item">
                  <span class="info-label">Statut</span>
                  <span class="info-value">
                    <span class="status-badge" [ngClass]="user.enabled ? 'status-active' : 'status-inactive'">
                      <i class="feather" [ngClass]="user.enabled ? 'icon-check-circle' : 'icon-x-circle'"></i>
                      {{ user.enabled ? 'Actif' : 'Inactif' }}
                    </span>
                  </span>
                </div>
                
                <!-- Département avec lien cliquable -->
                <div class="info-item full-width" *ngIf="user.departmentName || user.departmentId">
                  <span class="info-label">Département</span>
                  <span class="info-value">
                    <span class="department-link" (click)="viewDepartmentDetails(user.departmentId)" title="Voir les détails du département">
                      <i class="feather icon-grid"></i>
                      {{ user.departmentName || getDepartmentName(user.departmentId) || 'Non assigné' }}
                      <i class="feather icon-external-link ms-1" style="font-size: 0.7rem;"></i>
                    </span>
                  </span>
                </div>
              </div>
            </div>

            <!-- Identifiant Keycloak -->
            <div class="info-section keycloak-section">
              <h6 class="section-title">
                <i class="feather icon-key"></i>
                <span>Identifiant </span>
              </h6>
              
              <div class="keycloak-id">
                <code>{{ user.id }}</code>
                <button class="btn-copy" (click)="copyToClipboard(user.id)" title="Copier l'ID">
                  <i class="feather icon-copy"></i>
                </button>
              </div>
            </div>

            <!-- Projets assignés AVEC FILTRE -->
            <div class="info-section projects-section">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
                <h6 class="section-title" style="margin-bottom: 0; padding-bottom: 0; border-bottom: none;">
                  <i class="feather icon-briefcase"></i>
                  <span>Projets assignés ({{ filteredProjects.length }}/{{ projects.length }})</span>
                </h6>
                
                <!-- ✅ FILTRES PAR STATUT -->
                <div style="display: flex; gap: 0.5rem;">
                  <button 
                    (click)="setStatusFilter('ALL')"
                    [style.background]="statusFilter === 'ALL' ? '#de511a' : 'white'"
                    [style.color]="statusFilter === 'ALL' ? 'white' : '#2c3e50'"
                    [style.border]="'1px solid ' + (statusFilter === 'ALL' ? '#de511a' : '#e2e8f0')"
                    style="padding: 0.2rem 0.6rem; border-radius: 4px; font-size: 0.7rem; cursor: pointer; transition: all 0.2s;">
                    Tous
                  </button>
                  <button 
                    (click)="setStatusFilter('ACTIF')"
                    [style.background]="statusFilter === 'ACTIF' ? '#de511a' : 'white'"
                    [style.color]="statusFilter === 'ACTIF' ? 'white' : '#2c3e50'"
                    [style.border]="'1px solid ' + (statusFilter === 'ACTIF' ? '#de511a' : '#e2e8f0')"
                    style="padding: 0.2rem 0.6rem; border-radius: 4px; font-size: 0.7rem; cursor: pointer; transition: all 0.2s;">
                    Actifs
                  </button>
                  <button 
                    (click)="setStatusFilter('INACTIF')"
                    [style.background]="statusFilter === 'INACTIF' ? '#de511a' : 'white'"
                    [style.color]="statusFilter === 'INACTIF' ? 'white' : '#2c3e50'"
                    [style.border]="'1px solid ' + (statusFilter === 'INACTIF' ? '#de511a' : '#e2e8f0')"
                    style="padding: 0.2rem 0.6rem; border-radius: 4px; font-size: 0.7rem; cursor: pointer; transition: all 0.2s;">
                    Inactifs
                  </button>
                  <button 
                    (click)="setStatusFilter('CLOTURE')"
                    [style.background]="statusFilter === 'CLOTURE' ? '#de511a' : 'white'"
                    [style.color]="statusFilter === 'CLOTURE' ? 'white' : '#2c3e50'"
                    [style.border]="'1px solid ' + (statusFilter === 'CLOTURE' ? '#de511a' : '#e2e8f0')"
                    style="padding: 0.2rem 0.6rem; border-radius: 4px; font-size: 0.7rem; cursor: pointer; transition: all 0.2s;">
                    Clôturés
                  </button>
                </div>
              </div>
              
              <div *ngIf="loadingProjects" class="text-center py-3">
                <div class="spinner-border spinner-border-sm text-primary me-2"></div>
                <span class="text-muted">Chargement des projets...</span>
              </div>
              
              <div *ngIf="!loadingProjects && filteredProjects.length === 0" class="empty-state">
                <i class="feather icon-folder"></i>
                <p *ngIf="projects.length === 0">Aucun projet assigné</p>
                <p *ngIf="projects.length > 0">Aucun projet avec le statut "{{ getStatusLabel(statusFilter) }}"</p>
              </div>
              
              <div *ngIf="!loadingProjects && filteredProjects.length > 0" class="projects-list">
                <div *ngFor="let project of filteredProjects" class="project-card" [ngClass]="'status-' + (project.status || 'INACTIF').toLowerCase()">
                  <div class="project-header">
                    <h5 class="project-name">{{ project.name }}</h5>
                    <span class="project-code">{{ project.code }}</span>
                  </div>
                  
                  <div class="project-status">
                    <span class="status-badge-small" [ngClass]="{
                      'bg-success': project.status === 'ACTIF',
                      'bg-warning': project.status === 'INACTIF',
                      'bg-secondary': project.status === 'CLOTURE'
                    }">
                      <i class="feather" [ngClass]="{
                        'icon-play': project.status === 'ACTIF',
                        'icon-pause': project.status === 'INACTIF',
                        'icon-check-circle': project.status === 'CLOTURE'
                      }"></i>
                      {{ getStatusLabel(project.status) }}
                    </span>
                  </div>
                  
                  <div class="project-dates">
                    <div class="date-item" *ngIf="project.startDate">
                      <i class="feather icon-calendar"></i>
                      <span>Début: {{ project.startDate | date:'dd/MM/yyyy' }}</span>
                    </div>
                    <div class="date-item" *ngIf="project.endDate">
                      <i class="feather icon-calendar"></i>
                      <span>Fin: {{ project.endDate | date:'dd/MM/yyyy' }}</span>
                    </div>
                  </div>
                  
                  <div class="project-description" *ngIf="project.description">
                    <i class="feather icon-align-left"></i>
                    <p>{{ project.description }}</p>
                  </div>
                </div>
              </div>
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
      width: 600px;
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
        font-size: 1.2rem;
        font-weight: 600;
        color: #2c3e50;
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

    .info-section {
      margin-bottom: 2rem;

      &:last-child {
        margin-bottom: 0;
      }

      .section-title {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.9rem;
        font-weight: 600;
        color: #2c3e50;
        margin-bottom: 1rem;
        padding-bottom: 0.5rem;
        border-bottom: 1px solid #e2e8f0;

        i {
          color: #de511a;
        }
      }
    }

    .info-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 1rem;
      margin-left: 0.9rem;

      .info-item {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;

        &.full-width {
          grid-column: 1 / -1;
        }

        .info-label {
          font-size: 0.75rem;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.3px;
          color: #6c757d;
        }

        .info-value {
          font-size: 0.95rem;
          color: #2c3e50;
          font-weight: 500;

          &.username {
            font-family: 'SF Mono', 'Monaco', monospace;
            color: #de511a;
          }

          &.email-container {
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 0.5rem;

            .email {
              word-break: break-all;
              flex: 1;
            }

            .email-actions {
              display: flex;
              gap: 0.25rem;

              .btn-icon {
                background: transparent;
                border: none;
                width: 28px;
                height: 28px;
                border-radius: 4px;
                display: flex;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                color: #6c757d;
                transition: all 0.2s;
                padding: 0;

                &:hover {
                  background: #de511a;
                  color: white;
                }

                i {
                  font-size: 0.9rem;
                }
              }
            }
          }
        }
      }
    }

    .role-badge {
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

      &.role-admin {
        background: rgba(220, 53, 69, 0.1);
        color: #dc3545;
      }

      &.role-manager {
        background: rgba(255, 193, 7, 0.1);
        color: #b85e00;
      }

      &.role-employee {
        background: rgba(13, 110, 253, 0.1);
        color: #0d6efd;
      }
    }

    .status-badge {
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

      &.status-active {
        background: rgba(40, 167, 69, 0.1);
        color: #28a745;
      }

      &.status-inactive {
        background: rgba(108, 117, 125, 0.1);
        color: #6c757d;
      }
    }

    .department-link {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      padding: 0.25rem 0.75rem;
      background: rgba(23, 162, 184, 0.1);
      color: #17a2b8;
      border-radius: 30px;
      font-size: 0.85rem;
      cursor: pointer;
      transition: all 0.2s;

      i:first-child {
        font-size: 0.85rem;
      }

      i:last-child {
        font-size: 0.7rem;
        opacity: 0.7;
      }

      &:hover {
        background: rgba(23, 162, 184, 0.2);
        transform: translateY(-1px);
        box-shadow: 0 2px 5px rgba(23, 162, 184, 0.3);

        i:last-child {
          opacity: 1;
          transform: translateX(2px);
        }
      }
    }

    .keycloak-section {
      background: #f8f9fa;
      border-radius: 12px;
      padding: 1rem;
    }

    .keycloak-id {
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: white;
      padding: 0.5rem 1rem;
      border-radius: 8px;
      border: 1px solid #e2e8f0;
      font-family: 'SF Mono', 'Monaco', monospace;
      font-size: 0.8rem;

      code {
        color: #de511a;
        word-break: break-all;
      }

      .btn-copy {
        background: transparent;
        border: none;
        width: 32px;
        height: 32px;
        border-radius: 6px;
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
      }
    }

    .projects-list {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      max-height: 300px;
      overflow-y: auto;
      padding-right: 0.5rem;
    }

    .project-card {
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 1rem;
      transition: all 0.2s;
      border-left: 4px solid transparent;

      &.status-actif {
        border-left-color: #28a745;
        background: linear-gradient(135deg, #ffffff, #f8fff9);
      }

      &.status-inactif {
        border-left-color: #ffc107;
        background: linear-gradient(135deg, #ffffff, #fff9e6);
      }

      &.status-cloture {
        border-left-color: #6c757d;
        background: linear-gradient(135deg, #ffffff, #f8f9fa);
      }

      &:hover {
        transform: translateY(-2px);
        box-shadow: 0 8px 20px rgba(0, 0, 0, 0.08);
      }

      .project-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 0.75rem;

        .project-name {
          margin: 0;
          font-size: 1rem;
          font-weight: 600;
          color: #2c3e50;
        }

        .project-code {
          font-size: 0.7rem;
          color: #6c757d;
          background: #f8f9fa;
          padding: 0.2rem 0.5rem;
          border-radius: 4px;
        }
      }

      .project-status {
        margin-bottom: 0.75rem;
      }

      .status-badge-small {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
        padding: 0.2rem 0.5rem;
        border-radius: 4px;
        font-size: 0.7rem;
        font-weight: 500;

        i {
          font-size: 0.7rem;
        }

        &.bg-success {
          background: rgba(40, 167, 69, 0.1) !important;
          color: #28a745;
        }

        &.bg-warning {
          background: rgba(255, 193, 7, 0.1) !important;
          color: #b85e00;
        }

        &.bg-secondary {
          background: rgba(108, 117, 125, 0.1) !important;
          color: #6c757d;
        }
      }

      .project-dates {
        display: flex;
        gap: 1rem;
        margin-bottom: 0.75rem;

        .date-item {
          display: flex;
          align-items: center;
          gap: 0.25rem;
          font-size: 0.75rem;
          color: #6c757d;

          i {
            font-size: 0.7rem;
          }
        }
      }

      .project-description {
        display: flex;
        gap: 0.5rem;
        font-size: 0.8rem;
        color: #6c757d;
        padding-top: 0.5rem;
        border-top: 1px dashed #e2e8f0;

        i {
          font-size: 0.8rem;
          margin-top: 0.1rem;
          opacity: 0.5;
        }

        p {
          margin: 0;
          line-height: 1.4;
        }
      }
    }

    .empty-state {
      text-align: center;
      padding: 2rem;

      i {
        font-size: 2.5rem;
        color: #adb5bd;
        margin-bottom: 0.5rem;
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
export class UserDetailsModalComponent implements OnInit, OnDestroy {
  @Input() user: UserDto | null = null;
  @Input() departments: DepartmentResponse[] = []; // ✅ nouvelle propriété
  @Output() close = new EventEmitter<void>();
  @Output() viewDepartment = new EventEmitter<number>(); // ✅ Add Output for department click

  loading = false;
  projects: ProjectResponseDTO[] = [];
  filteredProjects: ProjectResponseDTO[] = [];
  loadingProjects = false;
  private subscriptions: Subscription = new Subscription();

  // ✅ FILTRE
  statusFilter: 'ALL' | 'ACTIF' | 'INACTIF' | 'CLOTURE' = 'ALL';

  constructor(private projectAdminService: ProjectAdminService) {}

  ngOnInit(): void {
    if (this.user?.id) {
      this.loadUserProjects(this.user.id);
    }
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  loadUserProjects(userId: string): void {
    this.loadingProjects = true;
    this.subscriptions.add(
      this.projectAdminService.getUserAllProjects(userId).subscribe({
        next: (projects) => {
          this.projects = projects;
          this.applyFilter();
          console.log('📋 Projets récupérés (tous statuts):', projects);
          this.loadingProjects = false;
        },
        error: (err) => {
          console.error('❌ Erreur chargement projets:', err);
          this.loadingProjects = false;
        }
      })
    );
  }

  // ✅ APPLIQUER LE FILTRE
  applyFilter(): void {
    if (this.statusFilter === 'ALL') {
      this.filteredProjects = this.projects;
    } else {
      this.filteredProjects = this.projects.filter(p => p.status === this.statusFilter);
    }
  }

  // ✅ CHANGER LE FILTRE
  setStatusFilter(filter: 'ALL' | 'ACTIF' | 'INACTIF' | 'CLOTURE'): void {
    this.statusFilter = filter;
    this.applyFilter();
  }

  isAdmin(user: UserDto): boolean {
    return user.roles?.some(r => r.toUpperCase() === 'ADMIN') || false;
  }

  isManager(user: UserDto): boolean {
    return user.roles?.some(r => r.toUpperCase() === 'MANAGER') && !this.isAdmin(user) || false;
  }

  getRoleDisplay(user: UserDto): string {
    if (this.isAdmin(user)) return 'Administrateur';
    if (this.isManager(user)) return 'Manager';
    return 'Employé';
  }

  getDepartmentName(departmentId: number | string | undefined): string {
  if (!departmentId) return '';

  // Convertit l'ID de l'utilisateur en nombre
  const targetId = typeof departmentId === 'string' ? parseInt(departmentId, 10) : departmentId;

  // Convertit l'ID du département en nombre pour la comparaison
  const dept = this.departments.find(d => {
    const deptId = typeof d.id === 'string' ? parseInt(d.id, 10) : d.id;
    return deptId === targetId;
  });

  return dept ? dept.name : `Département #${targetId}`;
}

  getStatusLabel(status: string | undefined): string {
    switch (status) {
      case 'ACTIF': return 'Actif';
      case 'INACTIF': return 'Inactif';
      case 'CLOTURE': return 'Clôturé';
      default: return status || 'Inconnu';
    }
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

  // NEW: Copy email to clipboard
  copyEmailToClipboard(email: string | undefined): void {
    if (!email) return;
    
    navigator.clipboard.writeText(email).then(() => {
      const btn = event?.target as HTMLElement;
      const originalHtml = btn?.innerHTML;
      
      if (btn) {
        btn.innerHTML = '<i class="feather icon-check"></i>';
        setTimeout(() => {
          btn.innerHTML = originalHtml || '<i class="feather icon-copy"></i>';
        }, 1500);
      }
    }).catch(err => {
      console.error('❌ Erreur copie email:', err);
    });
  }

  // NEW: Open email client with the user's email as recipient
  openEmailClient(email: string | undefined): void {
    if (!email) return;
    
    // Create mailto link
    const mailtoLink = `mailto:${email}`;
    
    // Open default email client
    window.location.href = mailtoLink;
    
    // Optional: Show feedback
    const btn = event?.target as HTMLElement;
    if (btn) {
      const originalHtml = btn.innerHTML;
      btn.innerHTML = '<i class="feather icon-check"></i>';
      setTimeout(() => {
        btn.innerHTML = originalHtml;
      }, 1000);
    }
  }

  // ✅ NEW: View department details
  viewDepartmentDetails(departmentId: number | undefined): void {
    if (!departmentId) return;
    this.viewDepartment.emit(departmentId);
  }

  onClose(): void {
    this.close.emit();
  }
}