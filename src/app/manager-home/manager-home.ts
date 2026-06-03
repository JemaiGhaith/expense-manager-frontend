import { Component, inject, OnInit, output, ViewChild, ChangeDetectorRef, Injectable } from '@angular/core';
import { KeycloakService } from 'keycloak-angular';
import { ExpenseApiService } from '../../services/expense-api.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ExpenseNote, ExpenseStatus, ExpenseLine } from '../model/expense-note.model';
import { AuthService } from '../../services/auth.service';
import { NavGroupComponent } from '../Dashboard/theme/layout/admin/navigation/nav-content/nav-group/nav-group.component';
import { CardComponent } from '../Dashboard/theme/shared/components/card/card.component';
import { NgScrollbarModule } from 'ngx-scrollbar';
import { NavLeftComponent } from '../Dashboard/theme/layout/admin/nav-bar/nav-left/nav-left.component';
import { NavRightComponent } from '../Dashboard/theme/layout/admin/nav-bar/nav-right/nav-right.component';
import { SharedModule } from '../Dashboard/theme/shared/shared.module';
import { UserApiService } from '../../services/user-api.service';
import { map, catchError, of, forkJoin, switchMap, Observable, firstValueFrom } from 'rxjs';

// IMPORTS POUR LES CHARTS
import { Chart, ChartConfiguration, ChartData, ChartType, registerables } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';

// Import du composant de détails
import { DetailsPopup } from '../details-popup/details-popup';

// Services
import { CategoryService, Category } from '../../services/category.service';
import { CurrencyService, Currency } from '../../services/currency.service';
import { CurrencyConvertPipe } from '../pipes/currency-convert.pipe';
import { ProjectAdminService } from '../../services/project-admin.service';
import { PasswordModalComponent } from '../Dashboard/demo/pages/password-modal/password-modal';
import { ProfileService } from '../../services/profile.service';
import { Chatbot } from '../chatbot/chatbot';
import { NotificationBellComponent } from '../notification-bell/notification-bell';

import { DatePipe } from '@angular/common';
import { FormGroup, FormBuilder } from '@angular/forms';
import { NgbDatepickerModule, NgbDateStruct } from '@ng-bootstrap/ng-bootstrap';
import { HttpClient } from '@angular/common/http';
import { ReimbursementService } from '../../services/reimbursement.service';

// Enregistrer tous les composants de Chart.js
Chart.register(...registerables);


@Component({
  selector: 'app-manager-home',
  standalone: true,
  imports: [
    CommonModule, 
    RouterModule, 
    ReactiveFormsModule, 
    FormsModule,    
    NgScrollbarModule,
    NavGroupComponent,
    CardComponent,
    SharedModule,
    NavLeftComponent,
    NavRightComponent,
    BaseChartDirective,
    DetailsPopup,
    CurrencyConvertPipe,
    PasswordModalComponent,
    Chatbot,
    NotificationBellComponent 
  ],
  templateUrl: './manager-home.html',
  styleUrl: './manager-home.scss',
})
export class ManagerHome implements OnInit {
  private reimbursementService = inject(ReimbursementService);
  private authService = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);
  private categoryService = inject(CategoryService);
  private currencyService = inject(CurrencyService);
  private projectService = inject(ProjectAdminService);
  showChatbot = true;

  expenseNotes: ExpenseNote[] = [];
  filteredExpenseNotes: ExpenseNote[] = [];
  selectedNote: ExpenseNote | null = null;
  
  categories: Category[] = [];
  expenseLines: ExpenseLine[] = [];
  projects: any[] = [];
  users: Record<string, string> = {};

  currencies: Currency[] = [];
  currentCurrency!: Currency;

  // Popup
  showDetailsPopup = false;
  showRejectModal = false;
  rejectComment = '';
  downloadingFile: string | null = null;
  showPasswordModal = false;
  passwordError = '';
  
  // UI
  menuClass: boolean;
  collapseStyle: string;
  windowWidth: number;
  NavCollapse = output();
  NavCollapsedMob = output();
  loading = true;
  error = false;

  ExpenseStatus = ExpenseStatus;
  managerDepartmentId: number | null = null;

  // Date range filter
  filterForm!: FormGroup;
  dateRangeOptions = [
    { label: 'Aujourd\'hui', value: 'today' },
    { label: 'Cette semaine', value: 'week' },
    { label: 'Ce mois', value: 'month' },
    { label: 'Personnalisé', value: 'custom' }
  ];
  selectedDateRange = 'week';
  customDateRange: { start: Date | null, end: Date | null } = { start: null, end: null };
  showCustomDatePicker = false;

  // Filtre par statut
  selectedStatusFilter: string | null = null;
  statusFilterOptions = [
    { value: null, label: 'Tous' },
    { value: 'EN_ATTENTE', label: 'En attente' },
    { value: 'VALIDEE', label: 'Validées' },
    { value: 'REFUSEE', label: 'Refusées' },
    { value: 'REMBOURSEE', label: 'Remboursées' }
  ];

  // Chart evolution
  submissionsChartData: ChartData<'line'> = {
    labels: [],
    datasets: [{ data: [], label: 'Notes soumises', borderColor: '#de511a', backgroundColor: 'rgba(222,81,26,0.1)', fill: true, tension: 0.3 }]
  };
  submissionsChartOptions: ChartConfiguration['options'] = { responsive: true, maintainAspectRatio: false };
  submissionsChartType: ChartType = 'line';

  pendingNotes: ExpenseNote[] = [];
  topSpenders: { employeeId: string, name: string, totalAmount: number }[] = [];
  anomalies: { type: string, message: string, noteId?: number, employeeId?: string }[] = [];
  projectStats: { projectId: number, projectName: string, noteCount: number, totalAmount: number }[] = [];

  notesProcessedToday = 0;
  dailyTarget = 10;
  workloadPercentage = 0;
  avgProcessingTime: number = 0;

  currentPeriodStart: Date | null = null;
  currentPeriodEnd: Date | null = null;

  ui = { showLogoutConfirm: false };
  groupedAnomalies: { 
    noteId: number;
    employeeId: string;
    employeeName: string;
    anomalies: { type: string; message: string; priority?: string }[] 
  }[] = [];
  hoveredAnomalyNoteId: number | null = null;
  hoveredDuplicateNoteId: number | null = null;
  duplicateAlertsMap: Map<number, any[]> = new Map();

  // Charts - Pie & Bar
  expenseCategoryData: { [key: string]: { 
    name: string; 
    count: number; 
    totalAmount: number;
    average: number;
    convertedAmount: number;
  } } = {};
  
  public pieChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'right', labels: { font: { size: 11 }, padding: 15 } },
      tooltip: { callbacks: { label: (context: any) => {
        const label = context.label || '';
        const value = context.raw || 0;
        const total = context.dataset.data?.reduce((a: number, b: number) => a + b, 0) || 0;
        const percentage = Math.round((value / total) * 100);
        return `${label}: ${value} dépenses (${percentage}%)`;
      } } }
    }
  };
  public pieChartLabels: string[] = [];
  public pieChartData: ChartData<'pie'> = {
    labels: [],
    datasets: [{ data: [], backgroundColor: [ '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF', '#FF9F40', '#8AC926', '#1982C4', '#6A4C93', '#FF595E', '#FF9AA2', '#A8E6CF' ], hoverBackgroundColor: [ '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF', '#FF9F40', '#8AC926', '#1982C4', '#6A4C93', '#FF595E', '#FF9AA2', '#A8E6CF' ], borderWidth: 2, borderColor: '#fff' }]
  };
  public pieChartType: ChartType = 'pie';

  public barChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false }, tooltip: { callbacks: { label: (context: any) => `Montant: ${this.formatAmount(context.raw || 0)}` } } },
    scales: { y: { beginAtZero: true, ticks: { callback: (value: any) => this.formatAmount(value, false) } } }
  };
  public barChartLabels: string[] = [];
  public barChartData: ChartData<'bar'> = {
    labels: [],
    datasets: [{ data: [], label: 'Montant total', backgroundColor: 'rgba(222, 81, 26, 0.7)', borderColor: 'rgba(222, 81, 26, 1)', borderWidth: 1, borderRadius: 5 }]
  };
  public barChartType: ChartType = 'bar';
  
  public chartColors: string[] = [ '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF', '#FF9F40', '#8AC926', '#1982C4', '#6A4C93', '#FF595E', '#FF9AA2', '#A8E6CF' ];

  public doughnutChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'right', labels: { font: { size: 11 }, padding: 15 } },
      tooltip: { callbacks: { label: (context: any) => {
        const label = context.label || '';
        const value = context.raw || 0;
        const total = context.dataset.data?.reduce((a: number, b: number) => a + b, 0) || 0;
        const percentage = Math.round((value / total) * 100);
        let status: ExpenseStatus;
        if (label === 'En attente') status = ExpenseStatus.EN_ATTENTE;
        else if (label === 'Validées') status = ExpenseStatus.VALIDEE;
        else if (label === 'Refusées') status = ExpenseStatus.REFUSEE;
        else if (label === 'Remboursées') status = ExpenseStatus.REMBOURSEE;
        else return `${label}: ${value} notes (${percentage}%)`;
        const amount = this.getConvertedTotalAmountByStatus(status);
        return [ `${label}: ${value} notes (${percentage}%)`, `Montant: ${this.formatAmount(amount)}` ];
      } } }
    }
  };
  public doughnutChartLabels: string[] = ['En attente', 'Validées', 'Refusées', 'Remboursées'];
  public doughnutChartData: ChartData<'doughnut'> = {
    labels: this.doughnutChartLabels,
    datasets: [{ data: [0,0,0,0], backgroundColor: [ 'rgba(255, 193, 7, 0.8)', 'rgba(25, 135, 84, 0.8)', 'rgba(220, 53, 69, 0.8)', 'rgba(13, 202, 240, 0.8)' ], hoverBackgroundColor: [ 'rgb(255, 193, 7)', 'rgb(25, 135, 84)', 'rgb(220, 53, 69)', 'rgb(13, 202, 240)' ], borderWidth: 2, borderColor: '#fff', hoverOffset: 15 }]
  };
  public doughnutChartType: ChartType = 'doughnut';

  // Project chart (horizontal bar)
  public projectChartLabels: string[] = [];
  public projectChartData: ChartData<'bar'> = {
    labels: [],
    datasets: [{ data: [], label: 'Montant total (TND converti)', backgroundColor: 'rgba(222, 81, 26, 0.7)', borderColor: 'rgba(222, 81, 26, 1)', borderWidth: 1, borderRadius: 5, barPercentage: 0.6, categoryPercentage: 0.8 }]
  };
  public projectChartOptions: ChartConfiguration['options'] = {
    responsive: true, maintainAspectRatio: false, indexAxis: 'y',
    plugins: { legend: { position: 'top' }, tooltip: { callbacks: { label: (context) => `Montant: ${(context.raw as number).toFixed(2)} ${this.currentCurrency?.symbol || '€'}` } } },
    scales: { x: { beginAtZero: true, ticks: { callback: (value) => `${(value as number).toFixed(2)} ${this.currentCurrency?.symbol || '€'}` } } }
  };
  public projectChartType: ChartType = 'bar';
  topSubmitters: { employeeId: string, name: string, noteCount: number }[] = [];

  @ViewChild(BaseChartDirective) chart: BaseChartDirective | undefined;
  projectBudgetStats: any[] = [];
  public budgetChartData: ChartData<'bar'> = {
    labels: [],
    datasets: [
      { data: [], label: 'Dépenses validées/remboursées', backgroundColor: 'rgba(222, 81, 26, 0.7)', borderColor: '#de511a', borderWidth: 1 },
      { data: [], label: 'Budget alloué', backgroundColor: 'rgba(54, 162, 235, 0.7)', borderColor: '#36a2eb', borderWidth: 1 }
    ]
  };
  public budgetChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: 'y',
    plugins: {
      tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${this.formatAmount(ctx.raw as number)}` } }
    },
    scales: {
      x: { beginAtZero: true, ticks: { callback: (val) => this.formatAmount(val as number, false) } }
    }
  };
  public budgetChartType: ChartType = 'bar';
  allDepartmentNotes: ExpenseNote[] = [];
  public overallBudgetStats: any[] = [];

  // Map pour stocker les montants réellement remboursés par note
  private reimbursedAmountsByNote: Map<number, number> = new Map();
  private reimbursedAmountsLoaded: boolean = false;
  private reimbursedAmountsByLine: Map<number, Map<number, number>> = new Map();
// key = expenseNoteId, value = Map<expenseLineId, reimbursedAmount>
  // À ajouter (si non existant)
  projectExpenseTotals: Map<number, number> = new Map();
  projectBudgets: Map<number, number> = new Map();
  constructor(
    public expenseService: ExpenseApiService,
    private keycloak: KeycloakService,
    private userService: UserApiService,
    private router: Router,
    private route: ActivatedRoute,
    private profileService: ProfileService,
    private fb: FormBuilder
  ) {
    this.menuClass = false;
    this.collapseStyle = 'none';
    this.windowWidth = window.innerWidth;
    this.filterForm = this.fb.group({ range: ['week'] });
  }

  // ============ LIFECYCLE ============
  ngOnInit(): void {
    this.managerDepartmentId = this.authService.getManagerDepartmentId();
    this.route.queryParams.subscribe(params => {
      if (params['forcePasswordChange'] === 'true') this.openPasswordChangeModal();
    });
    this.initializeCurrency();
    this.initFilterForm();
    this.loadAllData();
  }
ngAfterViewInit() {
  // Une fois que la vue est initialisée, mettre à jour les graphiques si des données existent
  if (this.expenseCategoryData && Object.keys(this.expenseCategoryData).length > 0) {
    this.updateCharts();
  }
  if (this.projectStats && this.projectStats.length > 0) {
    this.updateProjectChart();
  }
  if (this.overallBudgetStats && this.overallBudgetStats.length > 0) {
    this.updateBudgetChart();
  }
   setTimeout(() => {
    if (this.filteredExpenseNotes.length > 0) {
      this.updateStatusChartWithNotes(this.filteredExpenseNotes);
      this.cdr.detectChanges();
    }
  }, 0);
}
  getStatusFilterLabel(statusValue: string | null): string {
    if (!statusValue) return 'Tous';
    const option = this.statusFilterOptions.find(opt => opt.value === statusValue);
    return option ? option.label : statusValue;
  }

  initFilterForm(): void {
    this.filterForm.get('range')?.valueChanges.subscribe(range => {
      this.selectedDateRange = range;
      this.showCustomDatePicker = range === 'custom';
      if (range !== 'custom') {
        this.customDateRange = { start: null, end: null };
        this.applyFilters();
      }
    });
  }

  // ============ FILTRES (date + statut) ============
  onStatusFilterChange(statusValue: string | null): void {
    this.selectedStatusFilter = statusValue;
    this.applyFilters();
  }

  applyFilters(): void {
  let filteredNotes = [...this.expenseNotes];
  const now = new Date();
  let startDate: Date | null = null;
  let endDate: Date | null = null;

  // 1. Calcul des dates selon la plage choisie
  switch (this.selectedDateRange) {
    case 'today':
      startDate = new Date(now.setHours(0, 0, 0, 0));
      endDate = new Date(now.setHours(23, 59, 59, 999));
      break;
    case 'week':
  const firstDay = new Date(now);
  firstDay.setDate(now.getDate() - now.getDay()); // dimanche de la semaine
  startDate = new Date(firstDay.setHours(0,0,0,0));
  endDate = new Date(now.setHours(23,59,59,999));
  break;
    case 'month':
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      break;
    case 'custom':
      if (this.customDateRange.start && this.customDateRange.end) {
        startDate = this.customDateRange.start;
        endDate = this.customDateRange.end;
      }
      break;
  }

  this.currentPeriodStart = startDate;
  this.currentPeriodEnd = endDate;

  // 2. Filtre principal pour les indicateurs (dépenses, top dépensiers, etc.)
  if (startDate && endDate) {
    filteredNotes = filteredNotes.filter(note => {
      const createdAt = note.createdAt ? new Date(note.createdAt) : null;
      return createdAt && createdAt >= startDate && createdAt <= endDate;
    });
  }

  if (this.selectedStatusFilter) {
    filteredNotes = filteredNotes.filter(note => note.status === this.selectedStatusFilter);
  }

  this.filteredExpenseNotes = filteredNotes;
  
  // AFFICHEZ LES NOTES FILTRÉES AVEC LEURS STATUTS ET DATES
  console.log('🔍 FILTERED NOTES:', this.filteredExpenseNotes.map(n => ({
    id: n.id,
    status: n.status,
    createdAt: n.createdAt,
    updatedAt: n.updatedAt
  })));
  
  console.log(`📊 Stats avant updateKPIs: Pending=${this.filteredExpenseNotes.filter(n => n.status === ExpenseStatus.EN_ATTENTE).length}, Validated=${this.filteredExpenseNotes.filter(n => n.status === ExpenseStatus.VALIDEE).length}, Rejected=${this.filteredExpenseNotes.filter(n => n.status === ExpenseStatus.REFUSEE).length}`);
  
  // ... le reste (computeTopSpenders, etc.)
  this.updateKPIs(filteredNotes);  // <-- c'est ici qu'on appelle updateKPIs
  
  // après updateKPIs, loggez le résultat
  console.log(`✅ Après updateKPIs: avgProcessingTime = ${this.avgProcessingTime}`);
  this.pendingNotes = filteredNotes.filter(n => n.status === ExpenseStatus.EN_ATTENTE);

  // 3. Anomalies : on prend TOUTES les notes dont la date ≤ endDate (et filtre statut)
  let anomalyNotes = [...this.expenseNotes];
  if (endDate) {
    anomalyNotes = anomalyNotes.filter(note => {
      const createdAt = note.createdAt ? new Date(note.createdAt) : null;
      return createdAt && createdAt <= endDate;
    });
  }
  if (this.selectedStatusFilter) {
    anomalyNotes = anomalyNotes.filter(note => note.status === this.selectedStatusFilter);
  }
  this.computeAnomalies(anomalyNotes); // la méthode computeAnomalies trie et prend les 5 plus récentes

  // 4. Tous les autres calculs
  this.computeTopSpenders(filteredNotes);
  this.computeProjectStats(filteredNotes);
  this.updateSubmissionsChart(filteredNotes);
  this.updateKPIs(filteredNotes);
  this.updateWorkload(this.expenseNotes);
  this.analyzeExpensesByCategory(filteredNotes);
  this.recalculateProjectTotals();
  this.computeOverallBudgetStats();
  this.updateStatusChartWithNotes(filteredNotes);
  this.updateProjectChart();
  this.computeTopSubmitters(filteredNotes);
  this.cdr.detectChanges();
}
  onCustomDateChange(): void {
    if (this.customDateRange.start && this.customDateRange.end) {
      this.applyFilters();
    }
  }

  setCustomStartDate(dateString: string): void {
    if (dateString) {
      this.customDateRange.start = new Date(dateString);
      this.onCustomDateChange();
    }
  }

  setCustomEndDate(dateString: string): void {
    if (dateString) {
      this.customDateRange.end = new Date(dateString);
      this.onCustomDateChange();
    }
  }

  // ============ DEVISE ============
  private initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencyService.currentCurrency$.subscribe(currency => {
      this.currentCurrency = currency;
      if (this.expenseCategoryData && Object.keys(this.expenseCategoryData).length > 0) {
        Object.keys(this.expenseCategoryData).forEach(key => {
          const data = this.expenseCategoryData[key];
          data.convertedAmount = this.getConvertedAmount(data.totalAmount);
        });
      }
      this.updateCharts();
      this.cdr.detectChanges();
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
    if (!this.currentCurrency || this.currentCurrency.code === 'TND' || !amount) return amount;
    return this.currencyService.convertAmount(amount, 'TND', this.currentCurrency.code);
  }

  formatAmount(amount: number | null | undefined, showSymbol: boolean = true): string {
    if (amount === null || amount === undefined) amount = 0;
    if (showSymbol) return this.currencyService.formatAmount(amount, this.currentCurrency, 'TND');
    return new Intl.NumberFormat(this.currentCurrency.locale, {
      minimumFractionDigits: this.currentCurrency.decimalPlaces,
      maximumFractionDigits: this.currentCurrency.decimalPlaces
    }).format(amount);
  }

  getConvertedTotalAmount(notes: ExpenseNote[]): number {
    return this.getConvertedAmount(this.getTotalAmount(notes));
  }

  getConvertedTotalAmountByStatus(status: ExpenseStatus): number {
    return this.getConvertedAmount(this.getTotalAmountByStatus(status));
  }
// ============ CHARGEMENT DES MONTANTS RÉELLEMENT REMBOURSÉS ============
loadReimbursedAmounts(): Promise<void> {
  return new Promise((resolve) => {
    if (this.reimbursedAmountsLoaded) {
      resolve();
      return;
    }
    
    this.reimbursementService.getAllOrders().subscribe({
      next: (orders) => {
        orders.forEach(order => {
          if (order.status === 'PAYE' && order.expenseNoteId) {
            let totalForNote = 0;
            if (order.reimbursedLines && order.reimbursedLines.length > 0) {
              order.reimbursedLines.forEach((reimbursedLine: any) => {
                // ✅ Chercher l'identifiant de la ligne de frais
                const lineId = reimbursedLine.expenseLineId ?? reimbursedLine.lineId;
                const amount = reimbursedLine.reimbursedAmount || 0;
                totalForNote += amount;
                if (lineId) {
                  if (!this.reimbursedAmountsByLine.has(order.expenseNoteId)) {
                    this.reimbursedAmountsByLine.set(order.expenseNoteId, new Map());
                  }
                  this.reimbursedAmountsByLine.get(order.expenseNoteId)!.set(lineId, amount);
                }
              });
            }
            const currentTotal = this.reimbursedAmountsByNote.get(order.expenseNoteId) || 0;
            this.reimbursedAmountsByNote.set(order.expenseNoteId, currentTotal + totalForNote);
          }
        });
        this.reimbursedAmountsLoaded = true;
        console.log('💰 Détail par ligne :', this.reimbursedAmountsByLine);
        resolve();
      },
      error: (err) => {
        console.error('❌ Erreur chargement montants remboursés:', err);
        resolve();
      }
    });
  });
}

// ============ ANALYSE DES DÉPENSES PAR CATÉGORIE ============
analyzeExpensesByCategory(notes?: ExpenseNote[]): void {
  const targetNotes = notes || this.filteredExpenseNotes || this.expenseNotes;
  console.log('🔍 Notes à analyser :', targetNotes.length);

  // 1. Collecter les catégories réellement présentes dans les notes de la période
  const categoriesInPeriod = new Map<number, string>(); // id -> nom
  let hasNonCategorised = false;

  for (const note of targetNotes) {
    if (!note.totalAmount || note.totalAmount === 0) continue;
    const lines = (note as any).expenseLines || [];
    if (lines.length === 0) {
      hasNonCategorised = true;
    } else {
      for (const line of lines) {
        if (line.categoryId) {
          const catName = this.getCategoryName(line.categoryId);
          categoriesInPeriod.set(line.categoryId, catName);
        }
      }
    }
  }

  // 2. Initialiser l'objet avec ces catégories seulement
  this.expenseCategoryData = {};
  for (const [catId, catName] of categoriesInPeriod.entries()) {
    this.expenseCategoryData[catId.toString()] = {
      name: catName, count: 0, totalAmount: 0, average: 0, convertedAmount: 0
    };
  }
  if (hasNonCategorised) {
    this.expenseCategoryData['0'] = { name: 'Non catégorisé', count: 0, totalAmount: 0, average: 0, convertedAmount: 0 };
  }

  // 3. Parcourir les notes pour cumuler les montants (en utilisant les remboursements par ligne)
  for (const note of targetNotes) {
    if (!note.totalAmount || note.totalAmount === 0) continue;

    const lines = (note as any).expenseLines || [];
    if (lines.length === 0 && hasNonCategorised) {
      let amount = note.totalAmount;
      if (note.status === ExpenseStatus.REMBOURSEE) {
        amount = this.reimbursedAmountsByNote.get(note.id!) ?? amount;
      }
      this.expenseCategoryData['0'].count++;
      this.expenseCategoryData['0'].totalAmount += amount;
      continue;
    }

    const lineReimbursedMap = this.reimbursedAmountsByLine.get(note.id!);
    for (const line of lines) {
      const catId = line.categoryId;
      if (!catId) continue;
      const catKey = catId.toString();
      if (!this.expenseCategoryData[catKey]) continue; // sécurité

      let contributed = 0;
      if (note.status === ExpenseStatus.REMBOURSEE) {
        const reimbursed = lineReimbursedMap?.get(line.id);
        contributed = (reimbursed !== undefined && reimbursed !== null) ? reimbursed : 0;
      } else {
        contributed = line.amount || 0;
      }

      this.expenseCategoryData[catKey].count++;
      this.expenseCategoryData[catKey].totalAmount += contributed;
    }
  }

  // Calcul des moyennes et conversion
  Object.keys(this.expenseCategoryData).forEach(key => {
    const data = this.expenseCategoryData[key];
    data.average = data.count > 0 ? data.totalAmount / data.count : 0;
    data.convertedAmount = this.getConvertedAmount(data.totalAmount);
  });

  // IMPORTANT : on ne supprime aucune catégorie (même si totalAmount = 0)
  // car elles représentent toutes les catégories présentes dans la période.

  console.log('📊 Résultat final :', this.expenseCategoryData);
  this.updateCharts();
}
  // ============ CHARGEMENT DONNÉES (principal) ============
 loadAllData(): void {
  this.loading = true;

  this.categoryService.getActiveCategoriesForEmployees().pipe(
    switchMap(categories => {
      this.categories = categories;
      return this.projectService.getAllProjects().pipe(catchError(() => of([])));
    }),
    switchMap(projects => {
      this.projects = projects;
      if (this.managerDepartmentId) {
        return this.expenseService.getNotesByDepartment(this.managerDepartmentId);
      } else {
        return this.expenseService.getAllExpenseNotes();
      }
    }),
    switchMap(notes => {
  const noteObservables = notes.map(note =>
    forkJoin({
      user: this.userService.getUserById(note.employeeId).pipe(
        catchError(() => of({ firstName: 'Inconnu', lastName: 'Utilisateur' }))
      ),
      lines: this.expenseService.getExpenseLines(note.id!).pipe(catchError(() => of([]))),
      // ⭐ NOUVEAU : récupérer l'analyse IA
      ai: this.expenseService.getExpenseNoteById(note.id!).pipe(
        map(fullNote => fullNote.aiAnalysisResult),
        catchError(() => of(null))
      )
    }).pipe(
      map(({ user, lines, ai }) => {
        note.employeeName = `${user.firstName} ${user.lastName}`;
        this.users[note.employeeId] = note.employeeName;
        (note as any).expenseLines = lines;
        if (ai) note.aiAnalysisResult = ai;   // ✅ assigne l'analyse IA
        return note;
      })
    )
  );
  return forkJoin(noteObservables);
}),
    switchMap(async (updatedNotes) => {
      this.expenseNotes = updatedNotes;
      this.expenseLines = this.expenseNotes.flatMap(n => (n as any).expenseLines || []);
    await this.loadReimbursedAmounts();
      console.log('📊 Chargement remboursements terminé');
      return this.expenseNotes;
    }),
    switchMap(notes => {
      const missingBudget = this.projects.some(p => p.budget === undefined);
      if (missingBudget) {
        const budgetRequests = this.projects.map(proj =>
          this.projectService.getProjectById(proj.id).pipe(
            map(full => ({ id: proj.id, budget: full.budget ?? 0 })),
            catchError(() => of({ id: proj.id, budget: 0 }))
          )
        );
        return forkJoin(budgetRequests).pipe(
          map(budgets => {
            budgets.forEach(b => {
              const project = this.projects.find(p => p.id === b.id);
              if (project) project.budget = b.budget;
            });
            return notes;
          })
        );
      }
      return of(notes);
    })
  ).subscribe({
    next: (finalNotes) => {
      this.expenseNotes = finalNotes;
      this.loadDuplicatesForNotes(this.expenseNotes);
      this.computeOverallBudgetStats();
      this.loading = false;
      this.applyFilters();
    },
    error: (err) => {
      console.error('Erreur chargement principal:', err);
      this.loadAllDataFallback();
    }
  });
}

  private async loadAllDataFallback(): Promise<void> {
  console.log('Fallback mode...');
  try {
    const categories = await firstValueFrom(this.expenseService.getCategories());
    this.categories = categories.map(c => ({ ...c, active: true, fields: [] }));

    const projects = await firstValueFrom(this.expenseService.getProjects());
    this.projects = projects;

    const notes = await firstValueFrom(this.expenseService.getAllExpenseNotes());

    const noteObservables = notes.map(note =>
      forkJoin({
        user: this.userService.getUserById(note.employeeId).pipe(catchError(() => of({ firstName: 'Unknown', lastName: 'User' }))),
        lines: this.expenseService.getExpenseLines(note.id!).pipe(catchError(() => of([])))
      }).pipe(
        map(({ user, lines }) => {
          note.employeeName = `${user.firstName} ${user.lastName}`;
          (note as any).expenseLines = lines;
          this.users[note.employeeId] = note.employeeName!;
          return note;
        })
      )
    );

    const updatedNotes = await firstValueFrom(forkJoin(noteObservables));
    this.expenseNotes = updatedNotes;
    this.expenseLines = this.expenseNotes.flatMap(n => (n as any).expenseLines || []);

    // ⭐ CRUCIAL : charger les montants réellement remboursés
await this.loadReimbursedAmounts();

    this.loading = false;
    // Analyser les dépenses avec les montants corrigés
    this.analyzeExpensesByCategory(this.expenseNotes);
    this.applyFilters();
  } catch (err) {
    console.error('Fallback failed:', err);
    this.error = true;
    this.loading = false;
  }
}

  updateCharts(): void {
    this.updatePieChart();
    this.updateBarChart();
  }

  updatePieChart(): void {
    const categoryArray = Object.keys(this.expenseCategoryData).map(key => ({ id: key, ...this.expenseCategoryData[key] })).sort((a,b) => b.totalAmount - a.totalAmount);
    this.pieChartLabels = categoryArray.map(cat => cat.name);
    this.pieChartData.labels = [...this.pieChartLabels];
    this.pieChartData.datasets[0].data = categoryArray.map(cat => cat.count);
  }

  updateBarChart(): void {
    const categoryArray = Object.keys(this.expenseCategoryData).map(key => ({ id: key, ...this.expenseCategoryData[key] })).sort((a,b) => b.totalAmount - a.totalAmount);
    this.barChartLabels = categoryArray.map(cat => cat.name);
    this.barChartData.labels = [...this.barChartLabels];
    this.barChartData.datasets[0].data = categoryArray.map(cat => cat.convertedAmount);
    this.barChartData.datasets[0].label = `Montant total (${this.currentCurrency?.symbol || 'TND'})`;
    this.barChartOptions = {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (context: any) => `Montant: ${this.formatAmount(context.raw || 0)}` } } },
      scales: { y: { beginAtZero: true, ticks: { callback: (value: any) => this.formatAmount(value, false) } } }
    };
    if (this.chart) this.chart.update();
  }

  updateStatusChartWithNotes(notes: ExpenseNote[]): void {
  const newData = [
    notes.filter(n => n.status === ExpenseStatus.EN_ATTENTE).length,
    notes.filter(n => n.status === ExpenseStatus.VALIDEE).length,
    notes.filter(n => n.status === ExpenseStatus.REFUSEE).length,
    notes.filter(n => n.status === ExpenseStatus.REMBOURSEE).length
  ];
  
  // 🔑 Créer une nouvelle instance du dataset et du tableau data
  this.doughnutChartData = {
    ...this.doughnutChartData,
    datasets: [{ ...this.doughnutChartData.datasets[0], data: newData }]
  };
  
  // Optionnel : forcer la détection Angular
  this.cdr.detectChanges();
}

  updateSubmissionsChart(notes: ExpenseNote[]): void {
    let start = this.currentPeriodStart;
    let end = this.currentPeriodEnd;
    if (!start || !end) {
      end = new Date();
      start = new Date();
      start.setDate(end.getDate() - 6);
      start.setHours(0,0,0,0);
      end.setHours(23,59,59,999);
    }
    const days: string[] = [];
    const current = new Date(start);
    while (current <= end) {
      days.push(current.toISOString().split('T')[0]);
      current.setDate(current.getDate() + 1);
    }
    const counts = days.map(dateStr => notes.filter(n => n.createdAt?.startsWith(dateStr)).length);
    this.submissionsChartData.labels = days;
    this.submissionsChartData.datasets[0].data = counts;
    if (days.length) {
      this.submissionsChartData.datasets[0].label = `Notes soumises (${days[0]} → ${days[days.length-1]})`;
    }
    if (this.chart) this.chart.update();
  }

updateKPIs(notes: ExpenseNote[]): void {
  let totalDays = 0, processedCount = 0;
  notes.forEach(n => {
    const isProcessed = (n.status === ExpenseStatus.VALIDEE || n.status === ExpenseStatus.REFUSEE);
    const createdAtRaw = n.createdAt;
    // Fallback : decidedAt, managerUpdatedAt, ou updatedAt
    const processedAtRaw = n.updatedAt || (n as any).decidedAt || (n as any).managerUpdatedAt;
    
    if (isProcessed && createdAtRaw && processedAtRaw) {
      const createdAtStr = createdAtRaw.replace(' ', 'T');
      const processedAtStr = processedAtRaw.replace(' ', 'T');
      const createdAtDate = new Date(createdAtStr);
      const processedAtDate = new Date(processedAtStr);
      if (!isNaN(createdAtDate.getTime()) && !isNaN(processedAtDate.getTime())) {
        const diff = (processedAtDate.getTime() - createdAtDate.getTime()) / (1000 * 3600 * 24);
        totalDays += diff;
        processedCount++;
      }
    }
  });
  this.avgProcessingTime = processedCount ? totalDays / processedCount : 0;
}
  updateWorkload(notes: ExpenseNote[]): void {
  const today = new Date().toISOString().split('T')[0];
  this.notesProcessedToday = notes.filter(n => {
    const isProcessed = n.status === ExpenseStatus.VALIDEE || n.status === ExpenseStatus.REFUSEE;
    if (!isProcessed) return false;
    // Récupérer la date de décision (decidedAt) ou updatedAt
    const decisionDate = (n as any).decidedAt || n.updatedAt;
    if (!decisionDate) return false;
    const datePart = decisionDate.split('T')[0];
    return datePart === today;
  }).length;
  this.workloadPercentage = (this.notesProcessedToday / this.dailyTarget) * 100;
}

  // TOP DÉPENSIERS corrigé
  computeTopSpenders(notes: ExpenseNote[]): void {
  const spendersMap = new Map<string, { name: string, total: number }>();
  notes.forEach(note => {
    // On ne prend que les notes validées OU remboursées
    if (note.status === ExpenseStatus.VALIDEE || note.status === ExpenseStatus.REMBOURSEE) {
      let amount = 0;
      if (note.status === ExpenseStatus.REMBOURSEE) {
        // Pour une note remboursée : utiliser le montant réellement remboursé (depuis la Map)
        amount = this.reimbursedAmountsByNote.get(note.id!) ?? note.totalAmount ?? 0;
      } else if (note.status === ExpenseStatus.VALIDEE) {
        // Pour une note validée mais pas encore remboursée : utiliser le montant total de la note
        amount = note.totalAmount ?? 0;
      }
      if (amount > 0) {
        const existing = spendersMap.get(note.employeeId);
        if (existing) {
          existing.total += amount;
        } else {
          spendersMap.set(note.employeeId, {
            name: note.employeeName || note.employeeId,
            total: amount
          });
        }
      }
    }
  });
  this.topSpenders = Array.from(spendersMap.entries())
    .map(([employeeId, data]) => ({
      employeeId,
      name: data.name,
      totalAmount: data.total
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount)
    .slice(0, 5);
}
  // STATS PAR PROJET corrigé
 computeProjectStats(notes: ExpenseNote[]): void {
  const statsMap = new Map<number, { noteCount: number, totalAmount: number }>();
  notes.forEach(note => {
    if (note.projectId) {
      const stat = statsMap.get(note.projectId) || { noteCount: 0, totalAmount: 0 };
      stat.noteCount++;
      let amount = note.totalAmount || 0;
      if (note.status === ExpenseStatus.REMBOURSEE) {
        amount = this.reimbursedAmountsByNote.get(note.id!) ?? amount;
      }
      stat.totalAmount += amount;
      statsMap.set(note.projectId, stat);
    }
  });
  this.projectStats = Array.from(statsMap.entries()).map(([pid, stat]) => ({
    projectId: pid, projectName: this.getProjectName(pid), noteCount: stat.noteCount, totalAmount: stat.totalAmount
  })).sort((a,b) => b.totalAmount - a.totalAmount);
}

  updateProjectChart(): void {
    const sorted = [...this.projectStats].sort((a,b) => b.totalAmount - a.totalAmount);
    this.projectChartLabels = sorted.map(p => p.projectName);
    this.projectChartData = {
      labels: this.projectChartLabels,
      datasets: [{ ...this.projectChartData.datasets[0], data: sorted.map(p => this.getConvertedAmount(p.totalAmount)) }]
    };
  }

  // ============ ANOMALIES ============
  private extractAiAnomalies(note: ExpenseNote): { type: string; message: string; noteId?: number; employeeId?: string; priority?: string }[] {
    const result: any[] = [];
    if (!note.aiAnalysisResult) return result;
    try {
      const analysis = JSON.parse(note.aiAnalysisResult);
      const reglesAnomalies = analysis.comparison?.anomalies_regles || [];
      const iaAnomalies = analysis.comparison?.anomalies_ia || [];
      const accordIssues = (analysis.accord_analysis?.issues || []).map((issue: any) => ({
        priority: issue.severite === 'critique' ? 'CRITICAL' : (issue.severite === 'majeure' ? 'HIGH' : 'MEDIUM'),
        description: issue.description,
        probleme: issue.description,
      }));
      const allAnomalies = [...reglesAnomalies, ...iaAnomalies, ...accordIssues];
      for (const anom of allAnomalies) {
        let message = anom.description || anom.probleme || 'Anomalie IA détectée';
        const priority = anom.priority?.toUpperCase() || 'MEDIUM';
        let type = 'ia';
        if (priority === 'CRITICAL') type = 'ia_critique';
        else if (priority === 'HIGH') type = 'ia_haute';
        result.push({ type, message: `[IA] ${message}`, noteId: note.id, employeeId: note.employeeId, priority });
      }
    } catch (err) { console.warn(`Erreur parsing AI note ${note.id}`, err); }
    return result;
  }

  computeAnomalies(notes: ExpenseNote[]): void {
    const rawAnomalies: any[] = [];
    notes.forEach(note => {
      const lines = (note as any).expenseLines || [];
      lines.forEach((line: ExpenseLine) => {
        const cat = this.categories.find(c => c.id === line.categoryId);
        const maxAmount = (cat as any)?.maxAmount || (cat as any)?.plafond;
        if (cat && maxAmount && line.amount > maxAmount) {
          rawAnomalies.push({ type: 'plafond', message: `Dépassement plafond ${cat.name} (${line.amount} > ${maxAmount})`, noteId: note.id, employeeId: note.employeeId, priority: 'HIGH' });
        }
      });
      if (note.status === ExpenseStatus.EN_ATTENTE && note.createdAt) {
        const daysDiff = (new Date().getTime() - new Date(note.createdAt).getTime()) / (1000*3600*24);
        if (daysDiff > 5) {
          rawAnomalies.push({ type: 'bloquee', message: `Note bloquée depuis ${Math.floor(daysDiff)} jours`, noteId: note.id, employeeId: note.employeeId, priority: 'MEDIUM' });
        }
      }
      rawAnomalies.push(...this.extractAiAnomalies(note));
    });

    const groups = new Map<number, any>();
    rawAnomalies.forEach(anomaly => {
      if (!groups.has(anomaly.noteId)) {
        const note = notes.find(n => n.id === anomaly.noteId);
        groups.set(anomaly.noteId, {
          noteId: anomaly.noteId, employeeId: anomaly.employeeId, employeeName: this.users[anomaly.employeeId] || anomaly.employeeId,
          createdAt: note?.createdAt || '', anomalies: []
        });
      }
      groups.get(anomaly.noteId).anomalies.push({ type: anomaly.type, message: anomaly.message, priority: anomaly.priority || 'MEDIUM' });
    });
    this.groupedAnomalies = Array.from(groups.values()).sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0,5);
  }

  getBusinessAnomalies(anomalies: any[]): any[] {
    return anomalies.filter(a => a.type === 'plafond' || a.type === 'bloquee');
  }

  getAiAnomalies(anomalies: any[]): any[] {
    return anomalies.filter(a => a.type.startsWith('ia'));
  }

  private loadDuplicatesForNotes(notes: ExpenseNote[]): void {
    const requests = notes.map(note => this.expenseService.getDuplicates(note.id!).pipe(catchError(() => of([]))));
    forkJoin(requests).subscribe(results => {
      notes.forEach((note, idx) => this.duplicateAlertsMap.set(note.id!, results[idx]));
      this.computeAnomalies(this.filteredExpenseNotes);
    });
  }

  getDuplicateCount(noteId: number): number {
    return (this.duplicateAlertsMap.get(noteId) || []).length;
  }

  getDuplicateDetails(noteId: number): any[] {
    return this.duplicateAlertsMap.get(noteId) || [];
  }

  // ============ UTILITAIRES NOTES (corrigées) ============
  getPendingCount(notes?: ExpenseNote[]): number {
    const target = notes ?? this.filteredExpenseNotes ?? this.expenseNotes;
    return target.filter(n => n.status === ExpenseStatus.EN_ATTENTE).length;
  }
  getValidatedCount(notes?: ExpenseNote[]): number {
    const target = notes ?? this.filteredExpenseNotes ?? this.expenseNotes;
    return target.filter(n => n.status === ExpenseStatus.VALIDEE).length;
  }
  getRejectedCount(notes?: ExpenseNote[]): number {
    const target = notes ?? this.filteredExpenseNotes ?? this.expenseNotes;
    return target.filter(n => n.status === ExpenseStatus.REFUSEE).length;
  }
  getReimbursedCount(notes?: ExpenseNote[]): number {
    const target = notes ?? this.filteredExpenseNotes ?? this.expenseNotes;
    return target.filter(n => n.status === ExpenseStatus.REMBOURSEE).length;
  }

  getTotalAmount(notes: ExpenseNote[]): number {
  let total = 0;
  notes.forEach(note => {
    let amount = note.totalAmount || 0;
    if (note.status === ExpenseStatus.REMBOURSEE) {
      amount = this.reimbursedAmountsByNote.get(note.id!) ?? amount;
    }
    total += amount;
  });
  return total;
}
 getTotalAmountByStatus(status: ExpenseStatus, notes?: ExpenseNote[]): number {
  const target = notes ?? this.filteredExpenseNotes ?? this.expenseNotes;
  return target.reduce((total, note) => {
    if (note.status !== status) return total;
    let amount = note.totalAmount ?? 0;
    if (status === ExpenseStatus.REMBOURSEE) {
      // Récupérer le montant réellement remboursé depuis la Map
      amount = this.reimbursedAmountsByNote.get(note.id!) ?? amount;
    }
    return total + amount;
  }, 0);
}
  getStatusStats(notes?: ExpenseNote[]): { pending: number, validated: number, rejected: number, reimbursed: number, total: number } {
    const target = notes ?? this.filteredExpenseNotes ?? this.expenseNotes;
    const pending = this.getPendingCount(target);
    const validated = this.getValidatedCount(target);
    const rejected = this.getRejectedCount(target);
    const reimbursed = this.getReimbursedCount(target);
    return { pending, validated, rejected, reimbursed, total: pending+validated+rejected+reimbursed };
  }

  getStatusPercentage(count: number): string {
    const total = this.getStatusStats().total;
    return total > 0 ? ((count / total) * 100).toFixed(1) + '%' : '0%';
  }

  getTauxValidation(): string {
    const target = this.filteredExpenseNotes ?? this.expenseNotes;
    const validated = this.getValidatedCount(target);
    const treated = validated + this.getRejectedCount(target);
    return treated > 0 ? ((validated / treated) * 100).toFixed(1) : '0.0';
  }

  getTauxTraitement(): string {
    const target = this.filteredExpenseNotes ?? this.expenseNotes;
    const total = target.length;
    const pending = this.getPendingCount(target);
    return total > 0 ? (((total - pending) / total) * 100).toFixed(1) : '0.0';
  }

  getUrgentPendingCount(): number {
    const now = new Date();
    return this.pendingNotes.filter(n => n.createdAt && (now.getTime() - new Date(n.createdAt).getTime()) / (1000*3600*24) > 3).length;
  }

  getCategoryName(categoryId?: number): string {
    if (!categoryId) return 'Non catégorisé';
    const cat = this.categories.find(c => c.id === categoryId);
    return cat?.name || `Catégorie ${categoryId}`;
  }

  getProjectName(projectId: number): string {
    const proj = this.projects.find(p => p.id === projectId);
    return proj?.name || `Projet #${projectId}`;
  }

  getTotalExpensesCount(): number {
    return Object.values(this.expenseCategoryData).reduce((sum, cat) => sum + cat.count, 0);
  }

  getTotalExpensesAmount(): number {
    return Object.values(this.expenseCategoryData).reduce((sum, cat) => sum + cat.totalAmount, 0);
  }

  hasExpenseData(): boolean {
    return this.expenseCategoryData && Object.keys(this.expenseCategoryData).length > 0;
  }

  getCategoryPercentage(categoryId: string): string {
    const total = this.getTotalExpensesAmount();
    const catTotal = this.expenseCategoryData[categoryId]?.totalAmount || 0;
    return total > 0 ? ((catTotal / total) * 100).toFixed(1) + '%' : '0%';
  }

  getSortedCategories(): Array<{id: string, name: string, count: number, totalAmount: number, average: number, convertedAmount: number}> {
    return Object.keys(this.expenseCategoryData).map(key => ({
      id: key, name: this.expenseCategoryData[key].name, count: this.expenseCategoryData[key].count,
      totalAmount: this.expenseCategoryData[key].totalAmount, average: this.expenseCategoryData[key].average,
      convertedAmount: this.expenseCategoryData[key].convertedAmount
    })).sort((a,b) => b.totalAmount - a.totalAmount);
  }

  getRecentNotes(): ExpenseNote[] {
    return [...this.expenseNotes].sort((a,b) => (b.createdAt ? new Date(b.createdAt).getTime() : 0) - (a.createdAt ? new Date(a.createdAt).getTime() : 0)).slice(0,6);
  }

  hasMoreNotes(): boolean {
    return this.expenseNotes.length > 6;
  }

  getTotalNotesCount(): number {
    return this.expenseNotes.length;
  }

  getStatusText(status?: ExpenseStatus): string {
    if (!status) return 'Inconnu';
    switch(status) {
      case ExpenseStatus.VALIDEE: return 'Validée';
      case ExpenseStatus.REFUSEE: return 'Refusée';
      case ExpenseStatus.EN_ATTENTE: return 'En attente';
      case ExpenseStatus.REMBOURSEE: return 'Remboursée';
      default: return 'Inconnu';
    }
  }

  getStatusClass(status?: ExpenseStatus): string {
    if (!status) return 'badge bg-secondary';
    switch(status) {
      case ExpenseStatus.VALIDEE: return 'badge bg-success';
      case ExpenseStatus.REFUSEE: return 'badge bg-danger';
      case ExpenseStatus.EN_ATTENTE: return 'badge bg-warning text-dark';
      case ExpenseStatus.REMBOURSEE: return 'badge bg-info';
      default: return 'badge bg-secondary';
    }
  }

  getChartColor(index: number): string {
    return this.chartColors[index % this.chartColors.length];
  }

  getUserName(employeeId: string): string {
    return this.users[employeeId] || employeeId;
  }

  getFileNameFromPath(path: string): string {
    if (!path) return '';
    const parts = path.split(/[\/\\]/);
    return parts[parts.length-1];
  }

  getSelectedEmployeeName(): string {
    return this.selectedNote?.employeeId ? (this.users[this.selectedNote.employeeId] || 'Chargement…') : 'Chargement…';
  }

  // ============ ACTIONS NOTES ============
  selectNote(note: ExpenseNote): void {
    this.selectedNote = note;
    this.showDetailsPopup = true;
  }

  selectNoteById(noteId: number): void {
    const note = this.expenseNotes.find(n => n.id === noteId);
    if (note) this.selectNote(note);
  }

  closeDetails(): void {
    this.showDetailsPopup = false;
    this.selectedNote = null;
  }

  onDetailsPopupClose(): void {
    this.showDetailsPopup = false;
    this.selectedNote = null;
  }

  onValidateNote(note: ExpenseNote): void {
    this.validate(note);
  }

  onRejectNote(note: ExpenseNote): void {
    this.openRejectModal();
  }

  openRejectModal(): void {
    if (!this.selectedNote || this.selectedNote.status !== ExpenseStatus.EN_ATTENTE) return;
    this.showRejectModal = true;
    this.rejectComment = '';
  }

  closeRejectModal(): void {
    this.showRejectModal = false;
    this.rejectComment = '';
  }

  reject(note: ExpenseNote): void {
    if (!this.selectedNote || !this.rejectComment.trim()) return;
    this.expenseService.refuseExpenseNote(this.selectedNote.id!, this.rejectComment).subscribe({
      next: (updatedNote) => {
        const idx = this.expenseNotes.findIndex(n => n.id === updatedNote.id);
        if (idx !== -1) this.expenseNotes[idx] = updatedNote;
        this.analyzeExpensesByCategory();
        this.applyFilters();
        this.showSuccess('Note refusée');
        this.closeRejectModal();
        this.closeDetails();
      },
      error: () => this.showError('Erreur refus')
    });
  }

  validate(note: ExpenseNote): void {
    if (note.status !== ExpenseStatus.EN_ATTENTE) return;
    this.expenseService.validateExpenseNote(note.id!).subscribe({
      next: (updatedNote) => {
        const idx = this.expenseNotes.findIndex(n => n.id === updatedNote.id);
        if (idx !== -1) this.expenseNotes[idx] = updatedNote;
        this.analyzeExpensesByCategory();
        this.applyFilters();
        this.showSuccess('Note validée');
        this.closeDetails();
      },
      error: () => this.showError('Erreur validation')
    });
  }

  viewEmployeeDetails(employeeId: string, employeeName: string): void {
    this.router.navigate(['/expense-notes'], { queryParams: { employeeId, employeeName } });
  }

  // ============ GESTION FICHIERS ============
  async previewFile(filename: string): Promise<void> {
    if (!filename || !this.selectedNote?.employeeId) { this.showError('Fichier indisponible'); return; }
    this.downloadingFile = filename;
    try {
      if (this.expenseService.isPreviewable(filename)) await this.expenseService.openFile(this.selectedNote.employeeId, filename);
      else this.downloadJustificatif(filename);
    } catch (error) {
      this.showError('Erreur preview');
    } finally {
      this.downloadingFile = null;
    }
  }

  downloadJustificatif(filename: string): void {
    if (!filename || !this.selectedNote) { this.showError('Aucun fichier'); return; }
    this.downloadingFile = filename;
    this.expenseService.downloadFile(this.selectedNote.employeeId, filename).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = this.expenseService.getFileName(filename);
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        this.downloadingFile = null;
        this.showSuccess(`Fichier ${filename} téléchargé`);
      },
      error: () => { this.downloadingFile = null; this.showError('Erreur téléchargement'); }
    });
  }

  getFileIcon(filename: string): string {
    if (!filename) return 'bi bi-file-earmark';
    if (filename.endsWith('.pdf')) return 'bi bi-filetype-pdf text-danger';
    if (filename.endsWith('.jpg') || filename.endsWith('.jpeg')) return 'bi bi-filetype-jpg text-primary';
    if (filename.endsWith('.png')) return 'bi bi-filetype-png text-success';
    if (filename.endsWith('.doc') || filename.endsWith('.docx')) return 'bi bi-filetype-docx text-info';
    return 'bi bi-file-earmark';
  }

  getFileType(filename: string): string {
    if (!filename) return 'Fichier';
    if (filename.endsWith('.pdf')) return 'PDF';
    if (filename.endsWith('.jpg') || filename.endsWith('.jpeg')) return 'Image JPEG';
    if (filename.endsWith('.png')) return 'Image PNG';
    if (filename.endsWith('.doc')) return 'Document Word';
    if (filename.endsWith('.docx')) return 'Document Word';
    return 'Fichier';
  }

  // ============ UI, MODALS, LOGOUT ============
  private showSuccess(msg: string): void { alert(`✅ ${msg}`); }
  private showError(msg: string): void { alert(`❌ ${msg}`); }

  openPasswordChangeModal(): void { this.showPasswordModal = true; this.passwordError = ''; }

  onPasswordChange(passwordData: {currentPassword: string, newPassword: string}): void {
    this.profileService.changePassword({
      currentPassword: passwordData.currentPassword,
      newPassword: passwordData.newPassword,
      confirmPassword: passwordData.newPassword
    }).subscribe({
      next: () => {
        this.showPasswordModal = false;
        const redirectUrl = localStorage.getItem('redirectUrl') || '/dashboard';
        localStorage.removeItem('redirectUrl');
        this.router.navigateByUrl(redirectUrl);
      },
      error: (err) => { this.passwordError = err.error?.error || 'Erreur changement mot de passe'; }
    });
  }

  closePasswordModal(): void { this.showPasswordModal = false; }
  logout(): void { this.ui.showLogoutConfirm = true; }
  cancelLogout(): void { this.ui.showLogoutConfirm = false; }

  async confirmLogout(): Promise<void> {
    this.ui.showLogoutConfirm = false;
    await this.authService.logout();
  }

  navMob(): void {}
  fireOutClick(): void {}
  toggleMobOption() { this.menuClass = !this.menuClass; this.collapseStyle = this.menuClass ? 'block' : 'none'; }
  navCollapse() { if (this.windowWidth >= 992) this.NavCollapse.emit(); }
  navCollapseMob() { if (this.windowWidth < 992) this.NavCollapsedMob.emit(); }
  onChatMessageSent(message: any): void { console.log('Message envoyé:', message); }
  onChatbotClosed(): void { console.log('Chatbot fermé'); }

  private getFilteredExpenseLines(filteredNotes: ExpenseNote[]): ExpenseLine[] {
    const filteredNoteIds = new Set(filteredNotes.map(n => n.id));
    return this.expenseLines.filter(line => {
      const note = this.expenseNotes.find(n => n.id === line.expenseNoteId);
      return note && filteredNoteIds.has(note.id);
    });
  }

  computeTopSubmitters(notes: ExpenseNote[]): void {
    const submitterMap = new Map<string, { name: string, count: number }>();
    notes.forEach(note => {
      const existing = submitterMap.get(note.employeeId);
      if (existing) existing.count++;
      else submitterMap.set(note.employeeId, { name: note.employeeName || note.employeeId, count: 1 });
    });
    this.topSubmitters = Array.from(submitterMap.entries())
      .map(([id, data]) => ({ employeeId: id, name: data.name, noteCount: data.count }))
      .sort((a,b) => b.noteCount - a.noteCount)
      .slice(0,5);
  }

  private computeBudgetVsSpending(notes: ExpenseNote[]): void {
    // Cette méthode n'est plus utilisée, on la conserve pour compatibilité
  }

  private computeOverallBudgetStats(): void {
  // S'assurer que les totaux sont à jour
  this.recalculateProjectTotals();
  
  const budgetMap = new Map<number, number>();
  this.projects.forEach(p => {
    if (p.budget && p.budget > 0) budgetMap.set(p.id, p.budget);
  });
  
  this.overallBudgetStats = Array.from(budgetMap.keys()).map(projId => {
    const spent = this.projectExpenseTotals.get(projId) || 0;
    const budget = budgetMap.get(projId)!;
    const percentage = (spent / budget) * 100;
    return {
      projectId: projId,
      projectName: this.getProjectName(projId),
      spentAmount: spent,
      budget: budget,
      percentage: percentage
    };
  }).filter(s => s.spentAmount > 0 || s.budget > 0)
    .sort((a,b) => (b.percentage || 0) - (a.percentage || 0));
    
  this.updateBudgetChart();
}

  private updateBudgetChart(): void {
    const topStats = this.overallBudgetStats.slice(0, 5);
    this.budgetChartData.labels = topStats.map(s => s.projectName);
    this.budgetChartData.datasets[0].data = topStats.map(s => this.getConvertedAmount(s.spentAmount));
    this.budgetChartData.datasets[1].data = topStats.map(s => this.getConvertedAmount(s.budget));
    if (this.chart) this.chart.update();
  }
  recalculateProjectTotals(): void {
  this.projectExpenseTotals.clear();
  
  this.expenseNotes.forEach(note => {
    if (!note.projectId) return;
    // Seules les notes validées ou remboursées consomment le budget
    if (note.status === ExpenseStatus.VALIDEE || note.status === ExpenseStatus.REMBOURSEE) {
      const projectId = Number(note.projectId);
      let amount = note.totalAmount || 0;
      if (note.status === ExpenseStatus.REMBOURSEE) {
        const reimbursed = this.reimbursedAmountsByNote.get(note.id!) ?? 0;
        amount = reimbursed > 0 ? reimbursed : amount;
      }
      const current = this.projectExpenseTotals.get(projectId) || 0;
      this.projectExpenseTotals.set(projectId, current + amount);
    }
  });
}
}