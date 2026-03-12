import { Component, EventEmitter, inject, OnInit, Output } from '@angular/core';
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
} from '../../../../../model/reimbursement.model'; // ✅ Utiliser le même modèle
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
    ProjectDetailsPopupComponent,    // ✅ ADDED

    DepartmentDetailsPopupComponent
  ]
})
export class ReimbursementFormComponent implements OnInit {
  showDetailsPopup = false;
  selectedNote: ExpenseNote | null = null;
  // Department details popup - AJOUTÉ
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

  // ==================== USER DETAILS MODAL ====================
  showUserDetailsModal: boolean = false;
  selectedUserForModal: UserDto | null = null;
  loadingUserDetails: boolean = false;
  employeeNames: Record<string, string> = {};

  // ==================== PROJECT DETAILS POPUP ====================
  showProjectDetailsPopup = false;
  selectedProject: ProjectResponse | null = null;
  fullProjects: ProjectResponse[] = [];
  private departmentService = inject(DepartmentAdminService);
  // ==================== DEVISE ====================
  currencies: Currency[] = [];
  currentCurrency: Currency | null = null;
  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private reimbursementService: ReimbursementService,
    private expenseApiService: ExpenseApiService,
    private userService: UserApiService,
    private projectService: ProjectAdminService,
    private currencyService: CurrencyService


  ) { }

  ngOnInit(): void {
    this.route.params.subscribe(params => {
      this.noteId = +params['noteId'];
      if (this.noteId) {
        this.loadNoteDetails();
      }
    });
  }

  loadNoteDetails(): void {
    this.loading = true;

    // ✅ Cast explicite vers le type attendu
    this.expenseApiService.getExpenseNoteById(this.noteId).subscribe({
      next: (note: any) => {
        this.note = note as ExpenseNote;
        // Charger les noms
        this.loadEmployeeName();
        this.loadProjectName();
        this.expenseApiService.getExpenseNoteLines(this.noteId).subscribe({
          next: (lines: any) => {
            this.lines = lines as ExpenseLine[];
            this.loadLimits();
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
        this.loading = false;
      },
      error: (err) => {
        this.error = 'Erreur lors du chargement des limites';
        console.error('❌', err);
        this.loading = false;
      }
    });
  }

  onLineChange(lineId: number, amount: number | null, comment: string): void {
    this.lineReimbursements[lineId] = {
      lineId,
      reimbursedAmount: amount,
      comment
    };
  }

  calculateTotal(): number {
    return Object.values(this.lineReimbursements).reduce((sum, line) => {
      return sum + (line.reimbursedAmount || 0);
    }, 0);
  }

  getSelectedLinesCount(): number {
    return Object.values(this.lineReimbursements).filter(
      line => line.reimbursedAmount && line.reimbursedAmount > 0
    ).length;
  }

  formatCurrency(amount: number): string {
    return this.reimbursementService.formatCurrency(amount);
  }

  onSubmit(): void {
    const selectedLines = Object.values(this.lineReimbursements).filter(
      line => line.reimbursedAmount && line.reimbursedAmount > 0
    );

    if (selectedLines.length === 0) {
      this.error = 'Veuillez sélectionner au moins une ligne à rembourser';
      return;
    }

    this.submitting = true;
    this.error = null;

    const request = {
      expenseNoteId: this.noteId,
      lines: selectedLines
    };

    this.reimbursementService.createPaymentOrder(request).subscribe({
      next: (order) => {
        this.createdOrderId = order.id;
        this.orderCreated.emit(order.id); // ✅ Émettre l'événement
        this.showPaymentModal = true;
        this.submitting = false;
      },
      error: (err) => {
        this.error = err.error?.message || 'Erreur lors de la création de l\'ordre';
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
      this.router.navigate(['/dashboard/note-archive'], {
        queryParams: {
          orderId: this.createdOrderId,  // Optionnel: pour mettre en évidence l'ordre créé
          confirmed: 'true',              // Optionnel: pour afficher un message de succès
          timestamp: new Date().getTime() // Pour éviter le cache
        }
      });      },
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



  //================================= MODALS =====================================================
  /**
 * Ouvre le modal des détails de l'utilisateur
 */
  openUserDetails(employeeId: string, event: Event): void {
    event.stopPropagation();

    this.loadingUserDetails = true;

    this.userService.getUserById(employeeId).subscribe({
      next: (user) => {
        this.selectedUserForModal = user;
        this.showUserDetailsModal = true;
        this.loadingUserDetails = false;
        document.body.style.overflow = 'hidden';

        // Mettre à jour le cache du nom
        const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
        this.employeeNames[employeeId] = fullName || user.username || employeeId;
      },
      error: (err) => {
        console.error('❌ Erreur chargement détails utilisateur:', err);
        this.loadingUserDetails = false;

        // Fallback avec utilisateur par défaut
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

  /**
   * Ferme le modal des détails utilisateur
   */
  closeUserDetailsModal(): void {
    this.showUserDetailsModal = false;
    this.selectedUserForModal = null;
    document.body.style.overflow = 'auto';
  }

  /**
   * Affiche les détails du projet
   */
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

  /**
   * Ferme le popup des détails du projet
   */
  closeProjectDetailsPopup(): void {
    this.showProjectDetailsPopup = false;
    this.selectedProject = null;
    document.body.style.overflow = 'auto';
  }



  /**
   * Récupère le nom du projet
   */
  getProjectName(projectId: number): string {
    // À implémenter selon votre logique
    return `Projet #${projectId}`;
  }
  viewDepartmentDetails(departmentId: number | undefined): void {
    if (!departmentId) return;

    console.log('🔍 Voir détails du département:', departmentId);

    this.loadingDepartmentDetails = true;

    // Chercher d'abord dans la liste existante
    const existingDept = this.departments.find(d => d.id === departmentId);

    if (existingDept) {
      this.selectedDepartment = existingDept;
      this.showDepartmentDetailsPopup = true;
      this.loadingDepartmentDetails = false;
      document.body.style.overflow = 'hidden';
    } else {
      // Charger depuis l'API si pas trouvé
      this.departmentService.getDepartmentById(departmentId).subscribe({
        next: (department) => {
          this.selectedDepartment = department;
          this.showDepartmentDetailsPopup = true;
          this.loadingDepartmentDetails = false;
          document.body.style.overflow = 'hidden';

          // Ajouter au cache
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

  changeCurrency(currencyCode: string): void {
    this.currencyService.setCurrentCurrency(currencyCode);
    const employeeId = localStorage.getItem('employeeId');
    if (employeeId) {
      this.currencyService.saveUserPreference(employeeId, currencyCode);
    }
  }

  getConvertedAmount(amount: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND' || !amount) {
      return amount;
    }
    return this.currencyService.convertAmount(amount, 'TND', this.currentCurrency.code);
  }

  formatAmount(amount: number | null | undefined, showSymbol: boolean = true): string {
    if (amount === null || amount === undefined) {
      amount = 0;
    }

    if (showSymbol) {
      const currency = this.currentCurrency !== null ? this.currentCurrency : undefined;
      return this.currencyService.formatAmount(amount, currency, 'TND');
    }

    return new Intl.NumberFormat(this.currentCurrency?.locale || 'fr-TN', {
      minimumFractionDigits: this.currentCurrency?.decimalPlaces || 3,
      maximumFractionDigits: this.currentCurrency?.decimalPlaces || 3
    }).format(amount);
  }

  // ==================== CHARGEMENT DES NOMS ====================

  /**
   * Charge le nom de l'employé
   */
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

  /**
   * Charge le nom du projet
   */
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
  closeDepartmentDetailsPopup(): void {
    this.showDepartmentDetailsPopup = false;
    this.selectedDepartment = null;
    document.body.style.overflow = 'auto';
  }
}