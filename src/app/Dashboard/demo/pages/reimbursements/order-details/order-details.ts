import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';

import { ReimbursementService } from '../../../../../../services/reimbursement.service';
import { ExpenseApiService } from '../../../../../../services/expense-api.service';
import { PaymentOrder, PaymentMethod, PaymentOrderStatus, PaymentOrderStatusLabels } from '../../../../../model/reimbursement.model';
import { PaymentConfirmationModalComponent } from '../payment-confirmation-modal/payment-confirmation-modal';
import { UserApiService, UserDto } from '../../../../../../services/user-api.service';
import { CategoryService, Category, CategoryEventService } from '../../../../../../services/category.service';
import { Currency, CurrencyService } from '../../../../../../services/currency.service';
import { DetailsPopup } from '../../../../../details-popup/details-popup';
import { ExpenseNote, ExpenseStatus } from '../../../../../model/expense-note.model';
import { Project } from '../../../../../add-note/add-note';   // si nécessaire
import { ProjectAdminService } from '../../../../../../services/project-admin.service';
@Component({
  selector: 'app-order-details',
  templateUrl: './order-details.html',
  styleUrls: ['./order-details.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    PaymentConfirmationModalComponent,
    DetailsPopup   // ← AJOUTER CETTE LIGNE
  ]
})
export class OrderDetailsComponent implements OnInit, OnDestroy {
  orderId!: number;
  order: PaymentOrder | null = null;
  loading = false;
  error: string | null = null;
  showPaymentModal = false;

  allExpenseLines: any[] = [];
  reimbursedAmountsMap: Map<number, number> = new Map();
  reimbursedCommentsMap: Map<number, string> = new Map();

  categoryNames: Map<number, string> = new Map();
  categories: Category[] = [];

  paymentOrderStatusLabels = PaymentOrderStatusLabels;
  public employeeNames: Map<string, string> = new Map<string, string>();

  currencies: Currency[] = [];
  currentCurrency: Currency | null = null;
  showDetailsPopup = false;
  projects: any[] = [];               // ou Project[] selon ton modèle
  selectedNoteForPopup: ExpenseNote | null = null;
  reimbursedAmountsByNote = new Map<number, number>();
  projectBudgets = new Map<number, number>();
  projectExpenseTotals = new Map<number, number>();
  private categoriesSubscription: Subscription | null = null;
  public expenseApi: ExpenseApiService;
  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private location: Location,
    private reimbursementService: ReimbursementService,
    private expenseApiService: ExpenseApiService,
    private userService: UserApiService,
    private categoryService: CategoryService,
    private currencyService: CurrencyService,
    private categoryEventService: CategoryEventService,
    private cdr: ChangeDetectorRef,
    private projectAdminService: ProjectAdminService,
  ) {
    this.expenseApi = this.expenseApiService;
  }

  ngOnInit(): void {
    this.orderId = Number(this.route.snapshot.paramMap.get('id'));
    this.initializeCurrency();
    this.subscribeToCategories();
    this.loadOrder();
  }

  ngOnDestroy(): void {
    if (this.categoriesSubscription) {
      this.categoriesSubscription.unsubscribe();
    }
  }

  // ========== Devise ==========
  private initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencyService.currentCurrency$.subscribe(currency => {
      this.currentCurrency = currency;
      if (this.order) {
        this.order = { ...this.order };
      }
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

  // ========== Catégories ==========
  private subscribeToCategories(): void {
    const cached = this.categoryEventService.getCurrentCategories();
    if (cached && cached.length) {
      this.updateCategories(cached);
    }
    this.categoriesSubscription = this.categoryEventService.categoriesCache$.subscribe(
      categories => {
        if (categories && categories.length) {
          this.updateCategories(categories);
        }
      }
    );
  }

  private updateCategories(categories: Category[]): void {
    this.categories = categories;
    this.categoryNames.clear();
    categories.forEach(cat => {
      if (cat.id) {
        this.categoryNames.set(cat.id, cat.name);
      }
    });
    this.cdr.detectChanges();
  }

  // ========== Chargement ==========
  loadOrder(): void {
    this.loading = true;
    this.error = null;
    this.loadOrderData();
  }

  loadOrderData(): void {
    this.reimbursementService.getOrderById(this.orderId).subscribe({
      next: (data) => {
        this.order = data;
        this.loadEmployeeName(data.employeeId);
        this.loadAllExpenseLines(data.expenseNoteId);
      },
      error: (err) => {
        console.error('❌ Erreur chargement ordre:', err);
        this.error = 'Impossible de charger les détails de l\'ordre.';
        this.loading = false;
      }
    });
  }

  loadEmployeeName(employeeId: string): void {
    this.userService.getUserById(employeeId).subscribe({
      next: (user: UserDto) => {
        const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
        const employeeName = fullName || user.username || employeeId;
        if (this.order) {
          this.order.employeeName = employeeName;
        }
      },
      error: (err) => {
        console.error('❌ Erreur chargement employé:', err);
        if (this.order) {
          this.order.employeeName = employeeId;
        }
      }
    });
  }

  loadAllExpenseLines(expenseNoteId: number): void {
    this.expenseApiService.getExpenseNoteLines(expenseNoteId).subscribe({
      next: (lines: any[]) => {
        this.allExpenseLines = lines;
        if (this.order?.reimbursedLines) {
          this.order.reimbursedLines.forEach(reimbursed => {
            const lineId = (reimbursed as any).lineId || (reimbursed as any).id;
            if (lineId) {
              this.reimbursedAmountsMap.set(lineId, reimbursed.reimbursedAmount);
              if (reimbursed.adminComment) {
                this.reimbursedCommentsMap.set(lineId, reimbursed.adminComment);
              }
            }
          });
        }
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('❌ Erreur chargement lignes:', err);
        this.allExpenseLines = [];
        this.loading = false;
      }
    });
  }

  // ========== Méthodes pour les lignes ==========
  getLineId(line: any): number { return line.id ?? 0; }
  getReimbursedAmountForLine(line: any): number { return this.reimbursedAmountsMap.get(this.getLineId(line)) || 0; }
  getLineCommentForLine(line: any): string { return this.reimbursedCommentsMap.get(this.getLineId(line)) || '-'; }
  getLineTypeForLine(line: any): string {
    const reimbursed = this.getReimbursedAmountForLine(line);
    if (reimbursed === 0) return 'Non';
    if (reimbursed >= (line.amount || 0)) return 'Total';
    return 'Partiel';
  }
  getLineTypeBadgeClassForLine(line: any): string {
    const reimbursed = this.getReimbursedAmountForLine(line);
    if (reimbursed === 0) return 'bg-danger';
    if (reimbursed >= (line.amount || 0)) return 'bg-success';
    return 'bg-warning';
  }
  getLineDescription(line: any): string { return line.description || '-'; }
  getLineCategory(line: any): string {
    const catId = line.categoryId;
    return (catId && this.categoryNames.has(catId)) ? this.categoryNames.get(catId)! : '-';
  }
  getLineOriginalAmount(line: any): number { return line.amount || 0; }

  // ========== Actions ==========
  confirmPayment(): void { this.showPaymentModal = true; }

  onPaymentConfirm(event: { method: PaymentMethod; reference: string }): void {
    this.reimbursementService.confirmPayment(this.orderId, event.method, event.reference).subscribe({
      next: (updatedOrder) => {
        this.order = updatedOrder;
        this.showPaymentModal = false;
        // Après paiement, rediriger vers l'archive (car l'ordre n'est plus en attente)
        const page = this.route.snapshot.queryParamMap.get('page');
        this.router.navigate(['/dashboard/archive'], {
          queryParams: page ? { page: page } : {}
        });
      },
      error: (err) => { this.error = err.error?.message || 'Erreur lors de la confirmation'; }
    });
  }

  downloadPdf(): void {
    this.reimbursementService.downloadPdf(this.orderId).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ordre_${this.orderId}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      },
      error: (err) => console.error('❌ Erreur téléchargement PDF:', err)
    });
  }

  goBack(): void {
    const page = this.route.snapshot.queryParamMap.get('page');
    // Redirection selon le statut de l'ordre
    if (this.order?.status === 'EN_ATTENTE') {
      this.router.navigate(['/dashboard/reimbursements-pending'], {
        queryParams: page ? { page: page } : {}
      });
    } else {
      // PAYE ou ANNULE → archive
      this.router.navigate(['/dashboard/archive'], {
        queryParams: page ? { page: page } : {}
      });
    }
  }

  // ========== Utilitaires ==========
  formatDate(dateString?: string): string {
    return this.reimbursementService.formatDate(dateString);
  }

  getStatusBadgeClass(status: PaymentOrderStatus): string {
    switch (status) {
      case 'EN_ATTENTE': return 'bg-warning';
      case 'PAYE': return 'bg-success';
      case 'ANNULE': return 'bg-danger';
      default: return 'bg-secondary';
    }
  }

  getStatusLabel(status: PaymentOrderStatus): string {
    return this.reimbursementService.getStatusLabel(status);
  }

  getMethodLabel(method?: PaymentMethod): string {
    return this.reimbursementService.getMethodLabel(method);
  }
 // ========== POPUP DÉTAILS NOTE ==========
  openNoteDetails(noteId: number): void {
    this.expenseApiService.getExpenseNoteById(noteId).subscribe({
      next: (note) => {
        this.expenseApiService.getExpenseNoteLines(noteId).subscribe({
          next: (lines) => {
            (note as any).expenseLines = lines;
            this.selectedNoteForPopup = note;
            // Charger le projet ET l'employé avant d'ouvrir
            Promise.all([
              note.projectId ? this.loadProjectForNote(note.projectId) : Promise.resolve(),
              this.loadEmployeeForPopup(note.employeeId)
            ]).then(() => {
              this.showDetailsPopup = true;
              document.body.style.overflow = 'hidden';
            });
          },
          error: (err) => console.error('Erreur chargement lignes:', err)
        });
      },
      error: (err) => console.error('Erreur chargement note:', err)
    });
  }

  private loadEmployeeForPopup(employeeId: string): Promise<void> {
  return new Promise((resolve) => {
    if (!employeeId) { resolve(); return; }
    if (this.employeeNames.has(employeeId)) {
      console.log('Employé déjà en cache:', employeeId, this.employeeNames.get(employeeId));
      resolve();
      return;
    }
    this.userService.getUserById(employeeId).subscribe({
      next: (user) => {
        const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
        this.employeeNames.set(employeeId, fullName || user.username || employeeId);
        console.log('Employé chargé:', employeeId, this.employeeNames.get(employeeId));
        resolve();
      },
      error: (err) => {
        console.error('Erreur chargement employé:', err);
        this.employeeNames.set(employeeId, employeeId);
        resolve();
      }
    });
  });
}

getUsersObject(): Record<string, string> {
  const obj: Record<string, string> = {};
  this.employeeNames.forEach((value, key) => {
    obj[key] = value;
  });
  console.log('Users object construit:', obj);
  return obj;
}

  onPreviewFile(filename: string): void {
    console.log('📂 Preview fichier:', filename);
    if (this.selectedNoteForPopup) {
      this.expenseApiService.openFile(this.selectedNoteForPopup.employeeId, filename)
        .catch(err => console.error('Erreur preview:', err));
    }
  }
  closeDetailsPopup(): void {
    this.showDetailsPopup = false;
    this.selectedNoteForPopup = null;
    document.body.style.overflow = 'auto';
  }
  private loadProjectForNote(projectId: number): Promise<void> {
  return new Promise((resolve) => {
    if (!projectId) {
      resolve();
      return;
    }
    // Déjà chargé ?
    if (this.projects.some(p => p.id === projectId)) {
      resolve();
      return;
    }
    this.projectAdminService.getProjectById(projectId).subscribe({
      next: (project) => {
        this.projects.push(project);
        // ✅ Ajouter le budget dans la Map
        if (project.budget) {
          this.projectBudgets.set(project.id, project.budget);
        }
        console.log('Projet chargé avec budget:', project.id, project.budget);
        resolve();
      },
      error: (err) => {
        console.error('❌ Erreur chargement projet:', err);
        resolve();
      }
    });
  });
}
}