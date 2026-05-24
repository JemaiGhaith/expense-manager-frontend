import { ChangeDetectorRef, Component, EventEmitter, inject, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { ReimbursementService } from '../../../../../../services/reimbursement.service';
import { ExpenseApiService } from '../../../../../../services/expense-api.service';
import {
  ExpenseNote,
  ExpenseLine,
  ReimbursementLimit,
  LineReimbursement,
  PaymentMethod
} from '../../../../../model/reimbursement.model';
import { ReimbursementLineItemComponent } from '../reimbursement-line-item/reimbursement-line-item';
import { PaymentConfirmationModalComponent } from '../payment-confirmation-modal/payment-confirmation-modal';
import { UserApiService, UserDto } from '../../../../../../services/user-api.service';
import { ProjectResponse } from '../../../../../model/project.model';
import { ProjectAdminService } from '../../../../../../services/project-admin.service';
import { DepartmentDetailsPopupComponent } from '../../departments/department-details-popup.component';
import { UserDetailsModalComponent } from '../../users/user-details-modal.component';
import { ProjectDetailsPopupComponent } from '../../projects/project-details-popup.component';
import { DepartmentResponse } from '../../../../../model/department.model';
import { DepartmentAdminService } from '../../../../../../services/department-admin.service';
import { Currency, CurrencyService } from '../../../../../../services/currency.service';
import { NotificationService } from '../../../../../../services/notification.service';

@Component({
  selector: 'app-reimbursement-form',
  templateUrl: './reimbursement-form.html',
  styleUrls: ['./reimbursement-form.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReimbursementLineItemComponent,
    PaymentConfirmationModalComponent,
    UserDetailsModalComponent,
    ProjectDetailsPopupComponent,
    DepartmentDetailsPopupComponent
  ]
})
export class ReimbursementFormComponent implements OnInit {
  showDetailsPopup = false;
  selectedNote: ExpenseNote | null = null;
  showDepartmentDetailsPopup = false;
  selectedDepartment: DepartmentResponse | null = null;
  loadingDepartmentDetails = false;
  departments: DepartmentResponse[] = [];

  private departmentNameCache: Map<number, string> = new Map();
  private departmentLoadingMap: Map<number, boolean> = new Map();
  noteId!: number;
  note!: ExpenseNote;
  lines: ExpenseLine[] = [];
  @Output() orderCreated = new EventEmitter<number>();
  limits: Record<number, ReimbursementLimit> = {};
  lineReimbursements: Record<number, LineReimbursement> = {};
  loading = true;
  submitting = false;
  error: string | null = null;
  showPaymentModal = false;
  createdOrderId: number | null = null;

  showUserDetailsModal: boolean = false;
  selectedUserForModal: UserDto | null = null;
  loadingUserDetails: boolean = false;
  employeeNames: Record<string, string> = {};

  showProjectDetailsPopup = false;
  selectedProject: ProjectResponse | null = null;
  fullProjects: ProjectResponse[] = [];
  private departmentService = inject(DepartmentAdminService);
  
  // ==================== DEVISE ====================
  currencies: Currency[] = [];
  currentCurrency: Currency | null = null;

  // ==================== MODAL DE REFUS ====================
  showRejectModal: boolean = false;
  rejectComment: string = '';
  isRejecting: boolean = false;
  projectRemainingBudget: number = 0;   // budget restant (récupéré de l'API)
  budgetExceeded: boolean = false;      // true si total à rembourser > budget restant
  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private reimbursementService: ReimbursementService,
    private expenseApiService: ExpenseApiService,
    private userService: UserApiService,
    private projectService: ProjectAdminService,
    private currencyService: CurrencyService,
    private notificationService: NotificationService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.route.params.subscribe(params => {
      this.noteId = +params['noteId'];
      if (this.noteId) {
        this.initializeCurrency();
        this.loadNoteDetails();
      }
    });
  }

  // ==================== MÉTHODES DE DEVISE ====================
  private initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencyService.currentCurrency$.subscribe(currency => {
      this.currentCurrency = currency;
    });
    const employeeId = localStorage.getItem('employeeId');
    if (employeeId) {
      this.currencyService.loadUserPreference(employeeId);
    }
  }

  convertAmount(amountInTND: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND' || !amountInTND) {
      return amountInTND;
    }
    return this.currencyService.convertAmount(amountInTND, 'TND', this.currentCurrency.code);
  }

  formatCurrency(amountInTND: number): string {
    const converted = this.convertAmount(amountInTND);
    return new Intl.NumberFormat(this.currentCurrency?.locale || 'fr-TN', {
      style: 'currency',
      currency: this.currentCurrency?.code || 'TND',
      minimumFractionDigits: this.currentCurrency?.decimalPlaces || 3,
      maximumFractionDigits: this.currentCurrency?.decimalPlaces || 3
    }).format(converted);
  }

  // ==================== CHARGEMENT DES DONNÉES ====================
  loadNoteDetails(): void {
    this.loading = true;
    this.expenseApiService.getExpenseNoteById(this.noteId).subscribe({
      next: (note: any) => {
        this.note = note as ExpenseNote;
        this.loadEmployeeName();
        this.loadProjectName();
        this.expenseApiService.getExpenseNoteLines(this.noteId).subscribe({
          next: (lines: any) => {
            this.lines = lines as ExpenseLine[];
            this.loadLimits();
            this.loadProjectRemainingBudget();   // ← ajouter
          },
          error: (err) => {
            console.error('❌ Erreur chargement lignes:', err);
            this.error = 'Erreur lors du chargement des lignes';
            this.loading = false;
          }
        });
      },
      error: (err) => {
        console.error('❌ Erreur chargement note:', err);
        this.error = 'Note non trouvée';
        this.loading = false;
      }
    });
  }

  private loadLimits(): void {
    this.reimbursementService.getReimbursementLimits(this.noteId).subscribe({
      next: (data) => {
        this.limits = data;
        this.lines.forEach(line => {
          this.lineReimbursements[line.id] = {
            lineId: line.id,
            reimbursedAmount: line.amount,
            comment: ''
          };
        });
        this.updateBudgetExceeded();   // ← AJOUTER ICI (avant loading = false)
        this.loading = false;
      },
      error: (err) => {
        this.error = 'Erreur lors du chargement des limites';
        console.error('❌', err);
        this.loading = false;
      }
    });
  }
goToProjectBudget(): void {
  if (this.note?.projectId) {
    this.router.navigate(['/dashboard/projects-dashboard']);
  }
}
  onLineChange(lineId: number, amount: number | null, comment: string): void {
  this.lineReimbursements[lineId] = { lineId, reimbursedAmount: amount, comment };
  this.updateBudgetExceeded();   // ← AJOUTER CETTE LIGNE
}

  // ==================== CALCULS POUR LE BASCULEMENT ====================
  get totalReimbursedAmount(): number {
    return Object.values(this.lineReimbursements).reduce((sum, line) => {
      return sum + (line.reimbursedAmount || 0);
    }, 0);
  }

  get shouldRejectInsteadOfOrder(): boolean {
    return this.totalReimbursedAmount === 0;
  }

  calculateTotal(): number {
    return this.totalReimbursedAmount;
  }

  getSelectedLinesCount(): number {
    return Object.values(this.lineReimbursements).filter(
      line => line.reimbursedAmount && line.reimbursedAmount > 0
    ).length;
  }

  // ==================== GESTION DU REFUS (MODAL) ====================
openRejectModal(defaultComment: string): void {
  console.log('🟡 openRejectModal - avant :', this.showRejectModal);
  this.showRejectModal = true;
  console.log('🟢 openRejectModal - après :', this.showRejectModal);
  this.rejectComment = defaultComment;
  document.body.style.overflow = 'hidden';
  // Force la détection de changement
  this.cdr.detectChanges();
}

  closeRejectModal(): void {
    this.showRejectModal = false;
    this.rejectComment = '';
    this.isRejecting = false;
    document.body.style.overflow = 'auto';
  }

  confirmReject(): void {
    if (!this.note) return;

    const comment = this.rejectComment.trim();
    if (!comment) {
      this.showErrorNotification('Le commentaire est obligatoire pour le refus');
      return;
    }

    this.isRejecting = true;

    const displayCurrency = this.currentCurrency?.code || 'TND';
    const exchangeRate = this.currencyService.getExchangeRate('TND', displayCurrency);

    this.expenseApiService.adminRejectExpenseNote(
      this.note.id!,
      comment,
      displayCurrency,
      exchangeRate
    ).subscribe({
      next: () => {
        this.isRejecting = false;
        this.closeRejectModal();

        // Notification
        this.notificationService.addDecisionNotification({
          employeeId: this.note.employeeId,
          noteId: this.note.id!,
          noteReference: `NOT-${this.note.id}`,
          amount: this.note.totalAmount || 0,
          decisionType: 'rejected',
          reason: comment,
          decisionBy: 'Admin'
        });

        this.showSuccessNotification(`Note #${this.note.id} refusée avec succès`);
        // Redirection vers la liste des notes validées (qui ne contiendra plus cette note)
        this.router.navigate(['/dashboard/archive']);
      },
      error: (err) => {
        console.error('❌ Erreur rejet:', err);
        this.isRejecting = false;
        this.showErrorNotification(err.error?.error || 'Erreur lors du refus de la note');
      }
    });
  }

  private showSuccessNotification(message: string): void {
    const notification = document.createElement('div');
    notification.className = 'toast-notification success';
    notification.innerHTML = `<i class="feather icon-check-circle"></i><span>${message}</span>`;
    document.body.appendChild(notification);
    setTimeout(() => notification.remove(), 3000);
  }

  private showErrorNotification(message: string): void {
    const notification = document.createElement('div');
    notification.className = 'toast-notification error';
    notification.innerHTML = `<i class="feather icon-alert-circle"></i><span>${message}</span>`;
    document.body.appendChild(notification);
    setTimeout(() => notification.remove(), 3000);
  }

  // ==================== CRÉATION DE L'ORDRE ====================
onSubmit(): void {
  // 1️⃣ Cas prioritaire : aucun montant à rembourser → proposition de refus
  if (this.shouldRejectInsteadOfOrder) {
    this.openRejectModal('Aucun montant à rembourser pour toutes les lignes – refus automatique.');
    return;
  }

  // 2️⃣ Cas normal : création d’un ordre de paiement
  if (this.getSelectedLinesCount() === 0) {
    this.showErrorNotification('Veuillez sélectionner au moins une ligne à rembourser.');
    return;
  }

  this.createPaymentOrder();
}

  private createPaymentOrder(): void {
    const selectedLines = Object.values(this.lineReimbursements).filter(
      line => line.reimbursedAmount && line.reimbursedAmount > 0
    );

    const selectedCurrency = this.currentCurrency;
    const exchangeRate = selectedCurrency?.code === 'TND' ? 1 : 
      this.currencyService.getExchangeRate('TND', selectedCurrency?.code || 'TND');

    const request = {
      expenseNoteId: this.noteId,
      lines: selectedLines.map(line => ({
        lineId: line.lineId,
        reimbursedAmount: line.reimbursedAmount,
        comment: line.comment
      })),
      displayCurrency: selectedCurrency?.code || 'TND',
      exchangeRate: exchangeRate
    };

    this.submitting = true;
    this.reimbursementService.createPaymentOrder(request).subscribe({
      next: (order) => {
        this.createdOrderId = order.id;
        this.showPaymentModal = true;
        this.submitting = false;
      },
      error: (err) => {
        this.error = err.error?.message || 'Erreur lors de la création';
        this.submitting = false;
      }
    });
  }

  onPaymentConfirm(event: { method: PaymentMethod; reference: string }): void {
    if (!this.createdOrderId) return;

    this.reimbursementService.confirmPayment(
      this.createdOrderId,
      event.method,
      event.reference
    ).subscribe({
      next: () => {
        this.showPaymentModal = false;
        this.router.navigate(['/dashboard/archive'], {
          queryParams: {
            orderId: this.createdOrderId,
            confirmed: 'true',
            timestamp: new Date().getTime()
          }
        });
      },
      error: (err) => {
        this.error = err.error?.message || 'Erreur lors de la confirmation du paiement';
      }
    });
  }

  onPaymentSkip(): void {
    this.showPaymentModal = false;
    this.router.navigate(['/dashboard/reimbursements-pending']);
  }

  onCancel(): void {
    this.router.navigate(['/dashboard/validated-notes']);
  }

  // ==================== MODALS (UTILISATEUR, PROJET, DÉPARTEMENT) ====================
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
        this.employeeNames[employeeId] = fullName || user.username || employeeId;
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

  viewProjectDetails(projectId: number): void {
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

  getProjectName(projectId: number): string {
    return `Projet #${projectId}`;
  }

  viewDepartmentDetails(departmentId: number | undefined): void {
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

  loadEmployeeName(): void {
    if (!this.note?.employeeId) return;

    this.userService.getUserById(this.note.employeeId).subscribe({
      next: (user) => {
        const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
        this.employeeNames[this.note.employeeId] = fullName || user.username || this.note.employeeId;
      },
      error: (err) => {
        console.error('❌ Erreur chargement employé:', err);
        this.employeeNames[this.note.employeeId] = this.note.employeeId;
      }
    });
  }

  loadProjectName(): void {
    if (!this.note?.projectId) return;

    this.projectService.getProjectById(this.note.projectId).subscribe({
      next: (project) => {
        this.note.projectName = project.name;
      },
      error: (err) => {
        console.error('❌ Erreur chargement projet:', err);
      }
    });
  }
// 1. Méthode pour ouvrir le justificatif
viewReceipt(line: any) {
  const filePath = line['duplicate_matched_file'] || line['receiptUrl'];
  if (filePath) {
    window.open(filePath, '_blank');
  }
}

// 2. Méthode utilitaire pour récupérer le plafond (gère les types)
getLimitAmount(lineId: number | string): number {
  const id = typeof lineId === 'string' ? parseInt(lineId, 10) : lineId;
  const limit = this.limits[id];
  if (typeof limit === 'number') return limit;
  if (limit && typeof limit === 'object') {
    return (limit as any).amount ?? (limit as any).value ?? 0;
  }
  return 0;
}
/**
 * Ouvre ou télécharge le justificatif d'une ligne
 * @param line La ligne de frais (non utilisé ici mais peut servir)
 * @param filePath Chemin absolu ou relatif du fichier
 */
/**
 * Ouvre ou télécharge le justificatif d'une ligne
 * Utilise la même logique que DetailsPopup.onPreviewFile()
 */
/**
 * Ouvre ou télécharge le justificatif d'une ligne
 * Gère les chemins absolus (Windows) et les convertit en chemins relatifs
 * pour l'appel à l'API.
 */
/**
 * Ouvre ou télécharge le justificatif d'une ligne (identique à DetailsPopup.openDuplicateFile)
 */
onOpenReceipt(line: ExpenseLine, filePath: string): void {
  // 1. Extraire le nom du fichier et le type de dossier
  const fileName = filePath.split(/[\\/]/).pop() || '';
  const fileType = filePath.toLowerCase().includes('accords') ? 'accords' : 'factures';
  const relativePath = `${fileType}/${fileName}`;

  // 2. Déterminer l'employeeId (priorité à celui extrait du chemin)
  let employeeId = this.note.employeeId;
  const idMatch = filePath.match(/uploads[\\/]([a-f0-9-]+)[\\/]/i);
  if (idMatch && idMatch[1]) {
    employeeId = idMatch[1];
  }

  // 3. Appeler le service sans encodage manuel (il le fait déjà)
  if (this.expenseApiService.isPreviewable(relativePath)) {
    this.expenseApiService.openFile(employeeId, relativePath)
      .catch(err => console.error('Erreur ouverture justificatif:', err));
  } else {
    this.expenseApiService.downloadFile(employeeId, relativePath).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      },
      error: (err) => console.error('Erreur téléchargement justificatif:', err)
    });
  }
}
private loadProjectRemainingBudget(): void {
  if (!this.note?.projectId) {
    console.warn('Pas de projectId, budget restant non chargé');
    return;
  }
  console.log('Chargement budget restant pour projet', this.note.projectId);
  this.projectService.getProjectRemainingBudget(this.note.projectId).subscribe({
    next: (remaining) => {
      console.log('Budget restant reçu:', remaining);
      this.projectRemainingBudget = remaining;
      this.updateBudgetExceeded();
    },
    error: (err) => {
      console.error('Erreur chargement budget restant:', err);
      this.projectRemainingBudget = -1; // valeur impossible pour indiquer erreur
      this.updateBudgetExceeded();
    }
  });
}
private updateBudgetExceeded(): void {
  this.budgetExceeded = (this.totalReimbursedAmount > this.projectRemainingBudget);
}
}