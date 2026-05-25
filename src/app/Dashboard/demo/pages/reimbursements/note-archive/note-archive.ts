import { Component, inject, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';

import { ReimbursementService } from '../../../../../../services/reimbursement.service';
import { ExpenseApiService } from '../../../../../../services/expense-api.service';
import { PaymentOrder, PaymentOrderStatus } from '../../../../../model/reimbursement.model';
import { ExpenseNote, ExpenseStatus } from '../../../../../model/expense-note.model';
import { UserApiService, UserDto } from '../../../../../../services/user-api.service';
import { ProjectAdminService } from '../../../../../../services/project-admin.service';
import { ProjectResponse, ProjectStatus, ProjectStatusLabels } from '../../../../../model/project.model';
import { Currency, CurrencyService } from '../../../../../../services/currency.service';
import { DepartmentAdminService } from '../../../../../../services/department-admin.service';
import { DepartmentResponse } from '../../../../../model/department.model';
import * as XLSX from 'xlsx';
// Import des popups
import { DetailsPopup } from '../../../../../details-popup/details-popup';
import { UserDetailsModalComponent } from '../../users/user-details-modal.component';
import { ProjectDetailsPopupComponent } from '../../projects/project-details-popup.component';
import { DepartmentDetailsPopupComponent } from '../../departments/department-details-popup.component';

interface ArchiveItem {
  id: number;
  type: 'ORDER' | 'NOTE';
  reference: string;
  employeeId: string;
  employeeName: string;
  expenseNoteId?: number;
  projectId?: number;
  projectName?: string;
  amount: number;
  status: PaymentOrderStatus | ExpenseStatus;
  statusLabel: string;
  statusClass: string;
  createdAt: Date | string;
  updatedAt?: Date | string;
  paymentDate?: Date | string;
  paymentMethod?: string;
  rejectionReason?: string;
  decisionBy?: string;
  decisionDate?: Date | string;
  originalItem: any;
  managerId?: string;
  managerName?: string;
  overallReimbursementStatus?: 'FULL' | 'PARTIAL' | 'NONE';
}

interface RejectionDetails {
  reason: string;
  rejectedBy: string;
  rejectedAt: Date;
}

@Component({
  selector: 'app-note-archive',
  templateUrl: './note-archive.html',
  styleUrls: ['./note-archive.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    DetailsPopup,
    UserDetailsModalComponent,
    ProjectDetailsPopupComponent,
    DepartmentDetailsPopupComponent
  ]
})
export class NoteArchiveComponent implements OnInit {
  private highlightTimeout: any = null;
  highlightedItemId: number | null = null;
  
  // ==================== POPUPS ====================
  showUserDetailsModal: boolean = false;
  selectedUserForModal: UserDto | null = null;
  loadingUserDetails: boolean = false;
  
  showProjectDetailsPopup = false;
  selectedProject: ProjectResponse | null = null;
  
  showDepartmentDetailsPopup = false;
  selectedDepartment: DepartmentResponse | null = null;
  loadingDepartmentDetails = false;
  departments: DepartmentResponse[] = [];
  
  private departmentNameCache: Map<number, string> = new Map();
  private departmentLoadingMap: Map<number, boolean> = new Map();
  
  // ==================== DATA ====================
  archiveItems: ArchiveItem[] = [];
  filteredItems: ArchiveItem[] = [];
  paginatedItems: ArchiveItem[] = [];
  filterReimbursement: 'ALL' | 'FULL' | 'PARTIAL' = 'ALL';

  // ==================== STATISTIQUES ====================
  totalItems: number = 0;
  totalPaid: number = 0;
  totalRejected: number = 0;
  totalAmount: number = 0;
  
  // ==================== FILTERS ====================
  searchTerm: string = '';
  filterStatus: 'ALL' | 'PAID' | 'REJECTED' = 'ALL';
  filterType: 'ALL' | 'ORDER' | 'NOTE' = 'ALL';
  dateRange: { start: string | null; end: string | null } = {
    start: null,
    end: null
  };
  selectedEmployeeId: string | null = null;
  selectedProjectId: number | null = null;
  
  // ==================== DROPDOWN DATA ====================
  employees: { id: string; name: string }[] = [];
  projects: { id: number; name: string; code: string; budget?: number; status?: string }[] = [];
  
  // ==================== PAGINATION ====================
  currentPage: number = 1;
  itemsPerPage: number = 10;
  totalPages: number = 0;
  pageSizeOptions: number[] = [10, 20, 50, 100];
  
  // ==================== UI STATES ====================
  loading: boolean = false;
  error: string | null = null;
  
  // ==================== CONSTANTS ====================
  PaymentOrderStatus = PaymentOrderStatus;
  ExpenseStatus = ExpenseStatus;
  projectStatusLabels = ProjectStatusLabels;
  
  // ==================== DEVISE ====================
  currencies: Currency[] = [];
  currentCurrency: Currency | null = null;
  
  // Cache pour les noms
  public employeeNames: Map<string, string> = new Map();
  private projectNames: Map<number, string> = new Map();
  private managerNamesCache: Map<string, string> = new Map();

  // Popup properties
  showDetailsPopup: boolean = false;
  selectedNoteForPopup: ExpenseNote | null = null;
  projectBudgets: Map<number, number> = new Map();
  projectExpenseTotals: Map<number, number> = new Map();

  public expenseApi: ExpenseApiService;

  private pendingRejections: Map<number, { reason: string, date: Date }> = new Map();
  public reimbursedAmountsByNote: Map<number, number> = new Map();
  public reimbursedAmountsLoaded: boolean = false;
  
  // ✅ Pour la restauration de la pagination
  private requestedPage: number | null = null;

  constructor(
    private reimbursementService: ReimbursementService,
    private expenseApiService: ExpenseApiService,
    private userService: UserApiService,
    private projectService: ProjectAdminService,
    private currencyService: CurrencyService,
    private departmentService: DepartmentAdminService,
    private router: Router,
    private route: ActivatedRoute,
  ) {
    this.expenseApi = expenseApiService;
  }

  ngOnInit(): void {
    this.initializeCurrency();
    this.loadDepartments();
    
    // ✅ Lecture du paramètre page dans l'URL et suppression immédiate
    this.route.queryParams.subscribe(params => {
      const page = params['page'];
      if (page && !isNaN(Number(page))) {
        this.requestedPage = Number(page);
        // Supprimer le paramètre 'page' de l'URL sans recharger la page
        window.history.replaceState({}, '', window.location.pathname);
      }
    });

    this.route.queryParams.subscribe(params => {
      if (params['noteId'] && params['rejected'] === 'true') {
        const noteId = parseInt(params['noteId']);
        this.pendingRejections.set(noteId, {
          reason: params['reason'] || 'Refusé sans commentaire',
          date: new Date()
        });
        
        setTimeout(() => {
          this.router.navigate([], {
            queryParams: { noteId: null, status: null, type: null, rejected: null, reason: null, timestamp: null },
            queryParamsHandling: 'merge'
          });
        }, 2000);
      }
    });
    
    this.loadArchiveData();
    this.loadEmployees();
    this.loadProjects();
    this.checkForHighlight();
  }

  // ==================== MÉTHODES POUR LES POPUPS ====================

  openUserDetails(employeeId: string, event: Event): void {
    event.stopPropagation();

    this.loadingUserDetails = true;

    this.userService.getUserById(employeeId).subscribe({
      next: (user) => {
        this.selectedUserForModal = user;
        this.showUserDetailsModal = true;
        this.loadingUserDetails = false;
        document.body.style.overflow = 'hidden';

        const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
        this.employeeNames.set(employeeId, fullName || user.username || employeeId);
      },
      error: (err) => {
        console.error('❌ Erreur chargement détails utilisateur:', err);
        this.loadingUserDetails = false;

        this.selectedUserForModal = {
          id: employeeId,
          username: employeeId,
          firstName: '',
          lastName: '',
          email: '',
          enabled: true,
          emailVerified: false,
          roles: []
        } as UserDto;
        this.showUserDetailsModal = true;
        document.body.style.overflow = 'hidden';
      }
    });
  }

  closeUserDetailsModal(): void {
    this.showUserDetailsModal = false;
    this.selectedUserForModal = null;
    document.body.style.overflow = 'auto';
  }

  viewProjectDetails(projectId: number | undefined, event: Event): void {
    event.stopPropagation();
    if (!projectId) return;

    this.projectService.getProjectById(projectId).subscribe({
      next: (project) => {
        this.selectedProject = project;
        this.showProjectDetailsPopup = true;
        document.body.style.overflow = 'hidden';
      },
      error: (err) => {
        console.error('❌ Erreur chargement projet:', err);
      }
    });
  }

  closeProjectDetailsPopup(): void {
    this.showProjectDetailsPopup = false;
    this.selectedProject = null;
    document.body.style.overflow = 'auto';
  }

  viewDepartmentDetails(departmentId: number | undefined, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    if (!departmentId) return;

    this.loadingDepartmentDetails = true;

    const existingDept = this.departments.find(d => d.id === departmentId);

    if (existingDept) {
      this.selectedDepartment = existingDept;
      this.showDepartmentDetailsPopup = true;
      this.loadingDepartmentDetails = false;
      document.body.style.overflow = 'hidden';
    } else {
      this.departmentService.getDepartmentById(departmentId).subscribe({
        next: (department) => {
          this.selectedDepartment = department;
          this.showDepartmentDetailsPopup = true;
          this.loadingDepartmentDetails = false;
          document.body.style.overflow = 'hidden';

          if (!this.departments.find(d => d.id === department.id)) {
            this.departments.push(department);
          }
        },
        error: (err) => {
          console.error('❌ Erreur chargement détails département:', err);
          this.loadingDepartmentDetails = false;
        }
      });
    }
  }

  closeDepartmentDetailsPopup(): void {
    this.showDepartmentDetailsPopup = false;
    this.selectedDepartment = null;
    document.body.style.overflow = 'auto';
  }

  private loadDepartments(): void {
    this.departmentService.getAllDepartments().subscribe({
      next: (departments) => {
        this.departments = departments;
        departments.forEach(dept => {
          this.departmentNameCache.set(dept.id, dept.name);
        });
      },
      error: (err) => {
        console.error('❌ Erreur chargement départements:', err);
        this.departments = [];
      }
    });
  }

  getDepartmentName(departmentId: number | string | null | undefined): string {
    if (!departmentId && departmentId !== 0) {
      return 'Non assigné';
    }

    const id = typeof departmentId === 'string' ? parseInt(departmentId, 10) : departmentId;

    if (this.departmentNameCache.has(id)) {
      return this.departmentNameCache.get(id)!;
    }

    const department = this.departments.find(d => d.id === id);
    if (department) {
      this.departmentNameCache.set(id, department.name);
      return department.name;
    }

    return `Département #${id}`;
  }

  getAvatarColor(employeeId: string): string {
    const colors = [
      'linear-gradient(135deg, #4361ee, #3a0ca3)',
      'linear-gradient(135deg, #f72585, #b5179e)',
      'linear-gradient(135deg, #06d6a0, #118ab2)',
      'linear-gradient(135deg, #ffbe0b, #fb8b24)',
      'linear-gradient(135deg, #ef476f, #ff6b6b)',
      'linear-gradient(135deg, #de511a, #f17815)',
      'linear-gradient(135deg, #7209b7, #b5179e)',
      'linear-gradient(135deg, #3a86ff, #00bbf9)'
    ];
    const index = (employeeId?.length || 0) % colors.length;
    return colors[index];
  }

  getInitials(name: string): string {
    if (!name) return 'U';

    const parts = name.split(' ');
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();

    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  // ==================== MÉTHODES POUR LE STATUT PROJET ====================

  getProjectStatusClass(status: ProjectStatus | null | undefined): string {
    switch (status) {
      case ProjectStatus.ACTIF:
        return 'badge-project-active';
      case ProjectStatus.INACTIF:
        return 'badge-project-inactive';
      case ProjectStatus.CLOTURE:
        return 'badge-project-closed';
      default:
        return 'badge bg-secondary';
    }
  }

  getProjectStatusIcon(status: ProjectStatus | null | undefined): string {
    switch (status) {
      case ProjectStatus.ACTIF:
        return 'icon-play';
      case ProjectStatus.INACTIF:
        return 'icon-pause';
      case ProjectStatus.CLOTURE:
        return 'icon-check-circle';
      default:
        return 'icon-help-circle';
    }
  }

  getProjectStatusLabel(status: ProjectStatus | null | undefined): string {
    if (!status) return 'Inconnu';
    return this.projectStatusLabels[status] || status;
  }

  getProjectStatusColor(status: ProjectStatus | null | undefined): string {
    switch (status) {
      case ProjectStatus.ACTIF:
        return 'linear-gradient(135deg, #28a745 0%, #8bc34a 100%)';
      case ProjectStatus.INACTIF:
        return 'linear-gradient(135deg, #ffc107 0%, #ff9800 100%)';
      case ProjectStatus.CLOTURE:
        return 'linear-gradient(135deg, #6c757d 0%, #495057 100%)';
      default:
        return 'linear-gradient(135deg, #de511a 0%, #fcc58b 100%)';
    }
  }

  // ==================== UTILITAIRE POUR LE TEMPLATE ====================
  getUsersObject(): Record<string, string> {
    const obj: Record<string, string> = {};
    this.employeeNames.forEach((value, key) => {
      obj[key] = value;
    });
    return obj;
  }

  // ==================== INITIALIZATION ====================
  private initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencyService.currentCurrency$.subscribe(currency => {
      this.currentCurrency = currency;
    });
  }

  // ==================== LOAD DATA ====================
  async loadArchiveData(): Promise<void> {
    this.loading = true;
    this.error = null;
    this.archiveItems = [];

    try {
      await Promise.all([
        this.loadPaidAndCancelledOrders(),
        this.loadRejectedNotes()
      ]);

      this.combineAndSortArchive();
      this.calculateStats();
      this.loadEmployeeNames();
      this.loadProjectNames();
      this.applyFilters();

      await this.loadReimbursedAmounts();

      this.loading = false;
    } catch (error) {
      console.error('❌ Erreur chargement archive:', error);
      this.error = 'Erreur lors du chargement des données d\'archive';
      this.loading = false;
    }
  }

  private loadPaidAndCancelledOrders(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.reimbursementService.getAllOrders().subscribe({
        next: (orders) => {
          const filteredOrders = orders.filter(order => 
            order.status === PaymentOrderStatus.PAYE || 
            order.status === PaymentOrderStatus.ANNULE
          );
          
          const loadPromises: Promise<void>[] = [];
          
          filteredOrders.forEach(order => {
            const item: ArchiveItem = {
              id: order.id,
              type: 'ORDER',
              reference: `ORD-${order.id}`,
              employeeId: order.employeeId,
              employeeName: order.employeeName || order.employeeId,
              expenseNoteId: order.expenseNoteId,
              amount: order.totalAmount || 0,
              status: order.status,
              statusLabel: this.getOrderStatusLabel(order.status),
              statusClass: this.getOrderStatusClass(order.status),
              createdAt: order.createdAt,
              updatedAt: order.createdAt,
              paymentDate: order.paymentDate,
              paymentMethod: order.paymentMethod,
              decisionBy: 'Admin',
              decisionDate: order.createdAt,
              originalItem: order
            };
            
            this.archiveItems.push(item);
            
            if (order.expenseNoteId) {
              const promise = firstValueFrom(this.expenseApiService.getExpenseNoteById(order.expenseNoteId))
                .then(note => {
                  const foundItem = this.archiveItems.find(i => i.id === order.id && i.type === 'ORDER');
                  if (foundItem) {
                    if (note.projectId) foundItem.projectId = note.projectId;
                    const orderAmount = order.totalAmount || 0;
                    const noteAmount = note.totalAmount || 0;
                    if (orderAmount >= noteAmount) {
                      foundItem.overallReimbursementStatus = 'FULL';
                    } else if (orderAmount > 0) {
                      foundItem.overallReimbursementStatus = 'PARTIAL';
                    } else {
                      foundItem.overallReimbursementStatus = 'NONE';
                    }
                  }
                })
                .catch(err => console.error(`❌ Erreur chargement note ${order.expenseNoteId}:`, err));
              loadPromises.push(promise);
            }
          });
          
          Promise.all(loadPromises).then(() => resolve()).catch(() => resolve());
        },
        error: (err) => reject(err)
      });
    });
  }

  private async loadRejectedNotes(): Promise<void> {
    try {
      const notes = await firstValueFrom(this.expenseApiService.getNotesByStatus('REFUSEE'));
      
      notes.forEach(note => {
        const noteAny = note as any;
        
        let managerId: string | undefined;
        let managerName: string | undefined;
        let decisionByDisplay = 'Administrateur';
        
        if (noteAny.decidedBy) {
          if (noteAny.decidedBy === 'Admin') {
            managerName = 'Admin';
            decisionByDisplay = 'Admin';
            managerId = undefined;
          }
          else if (noteAny.decidedBy.startsWith('M:')) {
            managerName = noteAny.decidedBy.substring(2);
            managerId = noteAny.managerId;
            decisionByDisplay = managerName + ' (Manager)';
          }
          else if (!noteAny.managerId) {
            managerName = noteAny.decidedBy;
            decisionByDisplay = managerName + ' (Manager)';
          }
          else if (noteAny.managerId) {
            managerName = noteAny.decidedBy;
            managerId = noteAny.managerId;
            decisionByDisplay = managerName + ' (Manager)';
          }
        }
        
        const item: ArchiveItem = {
          id: note.id!,
          type: 'NOTE',
          reference: `NOT-${note.id}`,
          employeeId: note.employeeId,
          employeeName: note.employeeId,
          projectId: note.projectId,
          amount: note.totalAmount || 0,
          status: ExpenseStatus.REFUSEE,
          statusLabel: 'Refusée',
          statusClass: 'bg-danger',
          createdAt: note.createdAt || new Date(),
          updatedAt: note.updatedAt || note.createdAt || new Date(),
          decisionDate: noteAny.decidedAt || note.updatedAt || note.createdAt || new Date(),
          rejectionReason: noteAny.decisionComment || 'Non spécifié',
          decisionBy: decisionByDisplay,
          managerId: managerId,
          managerName: managerName,
          originalItem: note
        };
        this.archiveItems.push(item);
      });
      
    } catch (error) {
      console.error('❌ Erreur chargement notes refusées:', error);
      throw error;
    }
  }

  parseDecidedBy(decidedBy: string): { role: string, name: string } {
    if (!decidedBy) return { role: 'Inconnu', name: '' };
    if (decidedBy.startsWith('M:')) {
      return { role: 'Manager', name: decidedBy.substring(2) };
    } else if (decidedBy === 'Admin') {
      return { role: 'Admin', name: 'Administrateur' };
    }
    return { role: 'Inconnu', name: decidedBy };
  }

  private extractRejectionDetails(note: ExpenseNote): RejectionDetails {
    const noteAny = note as any;
    const reason = noteAny.rejectionComment || noteAny.rejectionReason || noteAny.comment || noteAny.refusalReason || 'Non spécifié';
    const rejectedBy = noteAny.rejectedBy || noteAny.rejectionBy || noteAny.decisionBy || 'Administrateur';
    const rejectedAt = noteAny.rejectedAt || noteAny.rejectionDate || noteAny.decisionDate || note.updatedAt || note.createdAt || new Date();
    return { reason, rejectedBy, rejectedAt };
  }

  private loadEmployees(): void {
    this.userService.getAllUsers().subscribe({
      next: (users) => {
        this.employees = users
          .filter(user => user.id)
          .map(user => ({
            id: user.id!,
            name: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username
          }));
      },
      error: (err) => console.error('❌ Erreur chargement employés:', err)
    });
  }
  
  private loadProjects(): void {
    this.projectService.getAllProjects().subscribe({
      next: (projects: ProjectResponse[]) => {
        this.projects = projects
          .filter(p => p.id)
          .map(p => ({
            id: p.id!,
            name: p.name,
            code: p.code || '',
            budget: p.budget ?? undefined,
            status: p.status?.toString() || undefined
          }));
      },
      error: (err) => console.error('❌ Erreur chargement projets:', err)
    });
  }
  
  private loadEmployeeNames(): void {
    const uniqueEmployeeIds = [...new Set(this.archiveItems.map(item => item.employeeId))];
    uniqueEmployeeIds.forEach(employeeId => {
      if (!this.employeeNames.has(employeeId)) {
        this.userService.getUserById(employeeId).subscribe({
          next: (user) => {
            const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
            this.employeeNames.set(employeeId, fullName || user.username || employeeId);
            this.archiveItems.forEach(item => {
              if (item.employeeId === employeeId) {
                item.employeeName = this.employeeNames.get(employeeId)!;
              }
            });
          },
          error: () => {
            this.employeeNames.set(employeeId, employeeId);
          }
        });
      }
    });
  }
  
  private loadProjectNames(): void {
    const uniqueProjectIds = [...new Set(
      this.archiveItems
        .filter(item => item.projectId)
        .map(item => item.projectId!)
    )];
    
    uniqueProjectIds.forEach(projectId => {
      if (!this.projectNames.has(projectId)) {
        this.projectService.getProjectById(projectId).subscribe({
          next: (project) => {
            this.projectNames.set(projectId, project.name);
            this.archiveItems.forEach(item => {
              if (item.projectId === projectId) {
                item.projectName = project.name;
              }
            });
            this.applyFilters();
          },
          error: (err) => {
            console.error(`❌ Erreur chargement projet ${projectId}:`, err);
            this.projectNames.set(projectId, `Projet #${projectId}`);
          }
        });
      }
    });
  }
  
  private combineAndSortArchive(): void {
    this.archiveItems.sort((a, b) => {
      const dateA = new Date(a.decisionDate || a.createdAt).getTime();
      const dateB = new Date(b.decisionDate || b.createdAt).getTime();
      return dateB - dateA;
    });
  }
  
  calculateStats(): void {
    this.totalItems = this.archiveItems.length;
    this.totalPaid = this.archiveItems.filter(item => 
      item.type === 'ORDER' && item.status === PaymentOrderStatus.PAYE
    ).length;
    this.totalRejected = this.archiveItems.filter(item => 
      (item.type === 'ORDER' && item.status === PaymentOrderStatus.ANNULE) ||
      (item.type === 'NOTE' && item.status === ExpenseStatus.REFUSEE)
    ).length;
    this.totalAmount = this.archiveItems.reduce((sum, item) => sum + item.amount, 0);
  }
  
  // ==================== FILTRES ET PAGINATION ====================

  applyFilters(): void {
    let filtered = [...this.archiveItems];
    
    if (this.filterStatus !== 'ALL') {
      if (this.filterStatus === 'PAID') {
        filtered = filtered.filter(item => 
          item.type === 'ORDER' && item.status === PaymentOrderStatus.PAYE
        );
      } else if (this.filterStatus === 'REJECTED') {
        filtered = filtered.filter(item => 
          (item.type === 'ORDER' && item.status === PaymentOrderStatus.ANNULE) ||
          (item.type === 'NOTE' && item.status === ExpenseStatus.REFUSEE)
        );
      }
    }
    if (this.filterReimbursement !== 'ALL') {
      filtered = filtered.filter(item => {
        if (item.type === 'ORDER' && item.status === PaymentOrderStatus.PAYE) {
          return item.overallReimbursementStatus === this.filterReimbursement;
        }
        return this.filterReimbursement === 'ALL';
      });
    }
    if (this.filterType !== 'ALL') {
      filtered = filtered.filter(item => item.type === this.filterType);
    }
    if (this.searchTerm && this.searchTerm.trim() !== '') {
      const term = this.searchTerm.toLowerCase().trim();
      filtered = filtered.filter(item =>
        item.employeeName.toLowerCase().includes(term) ||
        item.employeeId.toLowerCase().includes(term) ||
        item.reference.toLowerCase().includes(term) ||
        item.id.toString().includes(term) ||
        (item.projectName && item.projectName.toLowerCase().includes(term))
      );
    }
    if (this.selectedEmployeeId) {
      filtered = filtered.filter(item => item.employeeId === this.selectedEmployeeId);
    }
    if (this.selectedProjectId) {
      filtered = filtered.filter(item => item.projectId === this.selectedProjectId);
    }
    if (this.dateRange.start || this.dateRange.end) {
      filtered = filtered.filter(item => {
        const itemDate = new Date(item.decisionDate || item.createdAt);
        itemDate.setHours(0, 0, 0, 0);
        const itemTime = itemDate.getTime();
        if (this.dateRange.start) {
          const startDate = new Date(this.dateRange.start);
          startDate.setHours(0, 0, 0, 0);
          if (itemTime < startDate.getTime()) return false;
        }
        if (this.dateRange.end) {
          const endDate = new Date(this.dateRange.end);
          endDate.setHours(23, 59, 59, 999);
          if (itemTime > endDate.getTime()) return false;
        }
        return true;
      });
    }
    
    this.filteredItems = filtered;
    this.totalPages = Math.max(Math.ceil(this.filteredItems.length / this.itemsPerPage), 1);
    
    // ✅ Restaurer la page demandée si elle existe et est valide
    if (this.requestedPage !== null && this.requestedPage >= 1 && this.requestedPage <= this.totalPages) {
      this.currentPage = this.requestedPage;
      this.requestedPage = null; // utilisé une seule fois
    } else if (this.currentPage > this.totalPages) {
      this.currentPage = 1;
    }
    
    this.updatePaginatedItems();
  }
  
  clearFilters(): void {
    this.searchTerm = '';
    this.filterStatus = 'ALL';
    this.filterType = 'ALL';
    this.filterReimbursement = 'ALL';
    this.selectedEmployeeId = null;
    this.selectedProjectId = null;
    this.dateRange = { start: null, end: null };
    this.requestedPage = null;
    this.applyFilters();
  }
  
  getActiveFiltersCount(): number {
    let count = 0;
    if (this.searchTerm) count++;
    if (this.filterStatus !== 'ALL') count++;
    if (this.filterType !== 'ALL') count++;
    if (this.filterReimbursement !== 'ALL') count++;
    if (this.selectedEmployeeId) count++;
    if (this.selectedProjectId) count++;
    if (this.dateRange.start) count++;
    if (this.dateRange.end) count++;
    return count;
  }
  
  updatePaginatedItems(): void {
    const startIndex = (this.currentPage - 1) * this.itemsPerPage;
    const endIndex = startIndex + this.itemsPerPage;
    this.paginatedItems = this.filteredItems.slice(startIndex, endIndex);
  }

  onPageChange(page: number): void {
    this.currentPage = page;
    this.updatePaginatedItems();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  onItemsPerPageChange(): void {
    this.currentPage = 1;
    this.totalPages = Math.ceil(this.filteredItems.length / this.itemsPerPage);
    this.updatePaginatedItems();
  }

  getStartIndex(): number {
    return (this.currentPage - 1) * this.itemsPerPage + 1;
  }

  getEndIndex(): number {
    const end = this.currentPage * this.itemsPerPage;
    return end > this.filteredItems.length ? this.filteredItems.length : end;
  }
  
  // ==================== ACTIONS ====================
  
  viewItemDetails(item: ArchiveItem): void {
    if (item.type === 'ORDER') {
      this.router.navigate(['/dashboard/reimbursements-order', item.id], {
        queryParams: { page: this.currentPage }
      });
    } else {
      this.openNoteDetails(item);
    }
  }

  viewOriginalNoteDetails(item: ArchiveItem, event: Event): void {
    event.stopPropagation();
    if (item.type === 'ORDER' && item.expenseNoteId) {
      this.expenseApiService.getExpenseNoteById(item.expenseNoteId).subscribe({
        next: (note) => {
          this.selectedNoteForPopup = note;
          this.showDetailsPopup = true;
          document.body.style.overflow = 'hidden';
        },
        error: (err) => {
          console.error('❌ Erreur chargement note originale:', err);
          this.showErrorNotification('Impossible de charger les détails de la note');
        }
      });
    } 
    else if (item.type === 'NOTE') {
      this.expenseApiService.getExpenseNoteById(item.id).subscribe({
        next: (note) => {
          this.selectedNoteForPopup = note;
          this.showDetailsPopup = true;
          document.body.style.overflow = 'hidden';
        },
        error: (err) => {
          console.error('❌ Erreur chargement note:', err);
          this.selectedNoteForPopup = item.originalItem as ExpenseNote;
          this.showDetailsPopup = true;
          document.body.style.overflow = 'hidden';
        }
      });
    } else {
      this.showErrorNotification('Impossible de charger les détails');
    }
  }

  private showErrorNotification(message: string): void {
    const notification = document.createElement('div');
    notification.className = 'toast-notification error';
    notification.innerHTML = `<i class="feather icon-alert-circle"></i><span>${message}</span>`;
    document.body.appendChild(notification);
    setTimeout(() => notification.remove(), 3000);
  }

  openNoteDetails(item: ArchiveItem): void {
    this.expenseApiService.getExpenseNoteById(item.id).subscribe({
      next: (note) => {
        this.selectedNoteForPopup = note;
        this.showDetailsPopup = true;
        document.body.style.overflow = 'hidden';
      },
      error: (err) => {
        console.error('❌ Erreur chargement note:', err);
        this.selectedNoteForPopup = item.originalItem as ExpenseNote;
        this.showDetailsPopup = true;
        document.body.style.overflow = 'hidden';
      }
    });
  }

  onPreviewFile(filename: string): void {
    console.log('📂 Preview fichier:', filename);
    if (this.selectedNoteForPopup) {
      this.expenseApi.openFile(this.selectedNoteForPopup.employeeId, filename)
        .catch(err => console.error('Erreur preview:', err));
    }
  }

  closeDetailsPopup(): void {
    this.showDetailsPopup = false;
    this.selectedNoteForPopup = null;
    document.body.style.overflow = 'auto';
  }
  
  downloadPdf(item: ArchiveItem, event: Event): void {
    event.stopPropagation();
    if (item.type === 'ORDER') {
      this.reimbursementService.downloadPdf(item.id).subscribe({
        next: (blob) => {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `ordre_${item.id}.pdf`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.URL.revokeObjectURL(url);
        },
        error: (err) => console.error('❌ Erreur téléchargement PDF:', err)
      });
    }
  }
  
  // ==================== UTILS ====================
  
  private getOrderStatusLabel(status: PaymentOrderStatus): string {
    switch (status) {
      case PaymentOrderStatus.PAYE: return 'Traité';
      case PaymentOrderStatus.ANNULE: return 'Annulé';
      default: return status;
    }
  }
  
  private getOrderStatusClass(status: PaymentOrderStatus): string {
    switch (status) {
      case PaymentOrderStatus.PAYE: return 'bg-success';
      case PaymentOrderStatus.ANNULE: return 'bg-danger';
      default: return 'bg-secondary';
    }
  }
  
  formatCurrency(amount: number): string {
    if (!this.currentCurrency) {
      return new Intl.NumberFormat('fr-TN', { minimumFractionDigits: 3 }).format(amount) + ' TND';
    }
    return this.currencyService.formatAmount(amount, this.currentCurrency, 'TND');
  }

  formatDate(dateString?: string | Date): string {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  getTypeIcon(type: 'ORDER' | 'NOTE'): string {
    return type === 'ORDER' ? 'icon-credit-card' : 'icon-file-text';
  }

  getTypeLabel(type: 'ORDER' | 'NOTE'): string {
    return type === 'ORDER' ? 'Ordre' : 'Note';
  }
  
  getEmployeeName(employeeId: string): string {
    return this.employeeNames.get(employeeId) || employeeId;
  }
  
  getProjectName(projectId?: number): string {
    if (!projectId) return '-';
    return this.projectNames.get(projectId) || `Projet #${projectId}`;
  }
  
  maskEmployeeId(id?: string): string {
    if (!id || id.length <= 8) return id ?? '';
    return id.substring(0, 4) + '••••' + id.substring(id.length - 4);
  }
  
  reload(): void {
    this.loadArchiveData();
  }

  public openManagerDetails(item: ArchiveItem, event: Event): void {
    event.stopPropagation();
    if (!item.managerId) {
      console.log('⚠️ Pas d\'ID disponible pour ce manager');
      return;
    }
    this.loadingUserDetails = true;
    this.userService.getUserById(item.managerId).subscribe({
      next: (user) => {
        this.selectedUserForModal = user;
        this.showUserDetailsModal = true;
        this.loadingUserDetails = false;
        document.body.style.overflow = 'hidden';
      },
      error: (err) => {
        console.error('❌ Erreur chargement détails manager:', err);
        this.loadingUserDetails = false;
      }
    });
  }

  // ==================== HIGHLIGHT METHODS ====================
  private checkForHighlight(): void {
    this.route.queryParams.subscribe(params => {
      const noteId = params['highlight'];
      if (noteId) {
        this.highlightedItemId = Number(noteId);
        setTimeout(() => {
          if (this.highlightedItemId !== null) {
            this.scrollToAndHighlightItem(this.highlightedItemId);
          }
        }, 800);
      }
    });
  }

  scrollToAndHighlightItem(itemId: number | null): void {
    if (itemId === null) return;
    const itemIndex = this.filteredItems.findIndex(item => item.id === itemId);
    if (itemIndex !== -1) {
      const pageOfItem = Math.floor(itemIndex / this.itemsPerPage) + 1;
      if (pageOfItem !== this.currentPage) {
        this.currentPage = pageOfItem;
        this.updatePaginatedItems();
      }
    }
    setTimeout(() => {
      const targetRow = document.querySelector(`tr[data-item-id="${itemId}"]`);
      if (targetRow) {
        targetRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
        targetRow.classList.remove('note-highlight-flash', 'note-highlight-persistent');
        targetRow.classList.add('note-highlight-persistent');
        this.highlightedItemId = itemId;
        const removeHighlightOnClick = (event: Event) => {
          const clickedRow = (event.target as HTMLElement).closest('tr');
          if (clickedRow === targetRow) {
            targetRow.classList.remove('note-highlight-persistent');
            targetRow.classList.add('note-highlight-visited');
            targetRow.removeEventListener('click', removeHighlightOnClick);
            const cells = targetRow.querySelectorAll('td');
            cells.forEach(cell => cell.removeEventListener('click', removeHighlightOnClick));
          }
        };
        targetRow.addEventListener('click', removeHighlightOnClick);
        const cells = targetRow.querySelectorAll('td');
        cells.forEach(cell => cell.addEventListener('click', removeHighlightOnClick));
      }
    }, 150);
  }

  private loadReimbursedAmounts(): Promise<void> {
    return new Promise((resolve) => {
      if (this.reimbursedAmountsLoaded) {
        resolve();
        return;
      }
      this.reimbursementService.getAllOrders().subscribe({
        next: (orders) => {
          orders.forEach(order => {
            if (order.status === 'PAYE' && order.expenseNoteId) {
              let totalReimbursedForNote = 0;
              if (order.reimbursedLines && order.reimbursedLines.length > 0) {
                order.reimbursedLines.forEach((line: any) => {
                  totalReimbursedForNote += (line.reimbursedAmount || 0);
                });
              }
              const currentTotal = this.reimbursedAmountsByNote.get(order.expenseNoteId) || 0;
              this.reimbursedAmountsByNote.set(order.expenseNoteId, currentTotal + totalReimbursedForNote);
            }
          });
          this.reimbursedAmountsLoaded = true;
          console.log('💰 Montants remboursés chargés (admin) :', this.reimbursedAmountsByNote);
          resolve();
        },
        error: (err) => {
          console.error('❌ Erreur chargement montants remboursés:', err);
          resolve();
        }
      });
    });
  }

  getReimbursementTooltip(item: ArchiveItem): string {
    if (item.overallReimbursementStatus === 'FULL') {
      return 'Toutes les lignes de la note sont intégralement remboursées.';
    } else if (item.overallReimbursementStatus === 'PARTIAL') {
      return 'Certaines lignes ne sont que partiellement remboursées (ou pas du tout). Voir le détail.';
    }
    return '';
  }


  exportToExcel(): void {
  if (this.filteredItems.length === 0) {
    this.showErrorNotification('Aucune donnée à exporter');
    return;
  }

  const data = this.filteredItems.map(item => ({
    'Type': item.type === 'ORDER' ? 'Ordre de paiement' : 'Note refusée',
    'Référence': item.reference,
    'Employé ID': item.employeeId,
    'Employé Nom': item.employeeName,
    'Projet ID': item.projectId || '',
    'Projet Nom': this.getProjectName(item.projectId),
    'Montant (TND)': item.amount,
    'Montant (converti)': this.formatCurrency(item.amount),
    'Décision': item.statusLabel,
    'Date décision': this.formatDateForExport(item.decisionDate || item.createdAt),
    'Statut remboursement': item.overallReimbursementStatus === 'FULL' ? 'Complet' : 
                           item.overallReimbursementStatus === 'PARTIAL' ? 'Partiel' : 
                           item.type === 'ORDER' ? 'Sans remboursement' : 'N/A',
    'Méthode paiement': item.paymentMethod || '',
    'Motif refus': item.rejectionReason || '',
    'Décidé par': item.decisionBy || '',
    'Manager': item.managerName || '',
    'Date création': this.formatDateForExport(item.createdAt),
    'Date paiement': this.formatDateForExport(item.paymentDate)
  }));

  const worksheet = XLSX.utils.json_to_sheet(data);

  // Ajustement des largeurs de colonnes
  const colWidths = [
    { wch: 18 }, // Type
    { wch: 15 }, // Référence
    { wch: 15 }, // Employé ID
    { wch: 25 }, // Employé Nom
    { wch: 10 }, // Projet ID
    { wch: 25 }, // Projet Nom
    { wch: 15 }, // Montant (TND)
    { wch: 15 }, // Montant (converti)
    { wch: 12 }, // Décision
    { wch: 15 }, // Date décision
    { wch: 18 }, // Statut remboursement
    { wch: 18 }, // Méthode paiement
    { wch: 30 }, // Motif refus
    { wch: 20 }, // Décidé par
    { wch: 20 }, // Manager
    { wch: 15 }, // Date création
    { wch: 15 }  // Date paiement
  ];
  worksheet['!cols'] = colWidths;

  // Mise en forme de l’en-tête (gras, fond gris clair)
  const headerRange = XLSX.utils.decode_range(worksheet['!ref'] || 'A1:A1');
  for (let C = headerRange.s.c; C <= headerRange.e.c; ++C) {
    const cellAddress = XLSX.utils.encode_cell({ r: headerRange.s.r, c: C });
    if (!worksheet[cellAddress]) continue;
    worksheet[cellAddress].s = {
      font: { bold: true, sz: 12 },
      fill: { fgColor: { rgb: "FFE0E0E0" } }
    };
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Archive Notes Frais');
  const fileName = `archive_notes_frais_${new Date().toISOString().slice(0,19).replace(/:/g, '-')}.xlsx`;
  XLSX.writeFile(workbook, fileName);

  this.showSuccessNotification(`Export Excel réussi (${this.filteredItems.length} lignes)`);
}
private showSuccessNotification(message: string): void {
    const notification = document.createElement('div');
    notification.className = 'toast-notification success';
    notification.innerHTML = `<i class="feather icon-check-circle"></i><span>${message}</span>`;
    document.body.appendChild(notification);
    setTimeout(() => notification.remove(), 3000);
}
private formatDateForExport(date: string | Date | undefined): string {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
}