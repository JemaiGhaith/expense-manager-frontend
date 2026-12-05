import { Component, inject, OnInit, ViewChild, ChangeDetectorRef, AfterViewInit } from '@angular/core';
import { ExpenseApiService } from '../../services/expense-api.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { ExpenseNote, ExpenseStatus, ExpenseLine } from '../model/expense-note.model';
import { AuthService } from '../../services/auth.service';
import { BaseChartDirective } from 'ng2-charts';
import { Chart, ChartConfiguration, ChartData, ChartType, registerables } from 'chart.js';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { catchError, of, forkJoin, switchMap, firstValueFrom } from 'rxjs';
import { NotificationService } from '../../services/notification.service';
import { DetailsPopup } from '../details-popup/details-popup';
import { Project } from '../add-note/add-note';
import { CategoryService, Category } from '../../services/category.service';
import { CurrencyService, Currency } from '../../services/currency.service';
import { CurrencyConvertPipe } from '../pipes/currency-convert.pipe';
import { ProfileService } from '../../services/profile.service';
import { PasswordModalComponent } from '../Dashboard/demo/pages/password-modal/password-modal';
import { NotificationBellComponent } from '../notification-bell/notification-bell';
import { Chatbot } from '../chatbot/chatbot';
import { ReimbursementService } from '../../services/reimbursement.service';

Chart.register(...registerables);

@Component({
  selector: 'app-employee-home',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    ReactiveFormsModule,
    FormsModule,
    BaseChartDirective,
    DetailsPopup,
    CurrencyConvertPipe,
    Chatbot,
    NotificationBellComponent,
    PasswordModalComponent
  ],
  templateUrl: './employee-home.html',
  styleUrls: ['./employee-home.scss'],
})
export class EmployeeHome implements OnInit, AfterViewInit {
  private authService = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);
  private notificationService = inject(NotificationService);
  private categoryService = inject(CategoryService);
  private currencyService = inject(CurrencyService);
  private reimbursementService = inject(ReimbursementService);

  employeeId!: string;
  employeeName: string = '';
  expenseNotes: ExpenseNote[] = [];
  expenseLines: ExpenseLine[] = [];

  categories: Category[] = [];
  projects: Project[] = [];

  currencies: Currency[] = [];
  currentCurrency!: Currency;

  ExpenseStatus = ExpenseStatus;
  ui = { showLogoutConfirm: false };
  currentDate = new Date();

  notifications: any[] = [];
  notificationCount: number = 0;

  loading = true;
  error = false;
  showChatbot = true;

  selectedNoteForPopup: ExpenseNote | null = null;
  showDetailsPopup = false;
  downloadingFile: string | null = null;

  selectedPeriod: 'today' | 'week' | 'month' | 'custom' = 'month';
  customStartDate: string = '';
  customEndDate: string = '';

  private cachedFilteredNotes: ExpenseNote[] = [];
  private cachedFilteredLines: ExpenseLine[] = [];

  monthlyTrend: { value: number; percentage: number; direction: 'up' | 'down' | 'same' } = {
    value: 0, percentage: 0, direction: 'same'
  };

  plafondOverrunsCount: number = 0;
  plafondOverrunsDetails: string[] = [];

  topActiveProjects: { id: number; name: string; totalAmount: number; noteCount: number }[] = [];

  public lineChartData: ChartData<'line'> = {
    labels: [],
    datasets: [{
      label: 'Nombre de notes',
      data: [],
      borderColor: '#de511a',
      backgroundColor: 'rgba(222,81,26,0.1)',
      tension: 0.3,
      fill: true,
      yAxisID: 'y'
    }]
  };
  public lineChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { position: 'top' } },
    scales: { y: { beginAtZero: true, ticks: { stepSize: 1 }, title: { display: true, text: 'Nombre de notes' } } }
  };

  public amountChartData: ChartData<'line'> = {
    labels: [],
    datasets: [{
      label: 'Montant total (TND)',
      data: [],
      borderColor: '#198754',
      backgroundColor: 'rgba(25,135,84,0.1)',
      tension: 0.3,
      fill: true,
      yAxisID: 'y1'
    }]
  };
  public amountChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { position: 'top' } },
    scales: {
      y1: {
        beginAtZero: true,
        ticks: { callback: (value) => this.formatAmount(value as number, false) },
        title: { display: true, text: 'Montant dépensé' }
      }
    }
  };
  
  // Graphique en aires empilées des montants par statut
  public stackedAreaChartData: ChartData<'line'> = {
    labels: [],
    datasets: [
      { label: 'En attente', data: [], backgroundColor: 'rgba(255, 193, 7, 0.5)', borderColor: '#FFCE56', fill: true, tension: 0.3 },
      { label: 'Validées', data: [], backgroundColor: 'rgba(25, 135, 84, 0.5)', borderColor: '#198754', fill: true, tension: 0.3 },
      { label: 'Refusées', data: [], backgroundColor: 'rgba(220, 53, 69, 0.5)', borderColor: '#dc3545', fill: true, tension: 0.3 },
      { label: 'Remboursées', data: [], backgroundColor: 'rgba(13, 202, 240, 0.5)', borderColor: '#0dcaf0', fill: true, tension: 0.3 }
    ]
  };
  
  public get stackedAreaChartOptions(): ChartConfiguration['options'] {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'top' },
      tooltip: {
        mode: 'index',
        intersect: false,
        callbacks: {
          label: (ctx: any) => {
            const rawValue = ctx.raw as number;   // valeur en TND
            const converted = this.getConvertedAmount(rawValue);
            const formatted = new Intl.NumberFormat(this.currentCurrency.locale, {
              minimumFractionDigits: this.currentCurrency.decimalPlaces,
              maximumFractionDigits: this.currentCurrency.decimalPlaces
            }).format(converted);
            return `${ctx.dataset.label}: ${formatted} ${this.currentCurrency.symbol}`;
          }
        }
      }
    },
    scales: {
      y: {
        stacked: false,
        title: { display: true, text: `Montant (${this.currentCurrency?.symbol || 'TND'})` },
        beginAtZero: true,
        ticks: {
          callback: (value) => {
            const converted = this.getConvertedAmount(value as number);
            return new Intl.NumberFormat(this.currentCurrency.locale, {
              minimumFractionDigits: this.currentCurrency.decimalPlaces,
              maximumFractionDigits: this.currentCurrency.decimalPlaces
            }).format(converted);
          }
        }
      },
      x: { stacked: true, title: { display: true, text: 'Période' } }
    }
  };
}

  @ViewChild(BaseChartDirective) chart: BaseChartDirective | undefined;
  @ViewChild('amountChart') amountChart: BaseChartDirective | undefined;
  @ViewChild('processedStatusChart') processedStatusChart: BaseChartDirective | undefined;
  @ViewChild('barChart') barChart?: BaseChartDirective;
  expenseCategoryData: { [key: string]: { name: string; count: number; totalAmount: number; average: number; convertedAmount: number } } = {};

  public doughnutChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'right', labels: { font: { size: 11 }, padding: 15 } },
      tooltip: {
        callbacks: {
          label: (ctx: any) => {
            const value = ctx.raw as number;
            const total = (ctx.dataset.data as number[]).reduce((a: number, b: number) => a + b, 0);
            const percentage = total > 0 ? (value / total) * 100 : 0;
            return `${ctx.label}: ${value} notes (${percentage.toFixed(0)}%)`;
          }
        }
      }
    }
  };
  public doughnutChartData: ChartData<'doughnut'> = {
    labels: ['En attente', 'Validées', 'Refusées', 'Remboursées'],
    datasets: [{ data: [0,0,0,0], backgroundColor: ['#FFCE56', '#36A2EB', '#FF6384', '#4BC0C0'], hoverBackgroundColor: ['#FFCE56', '#36A2EB', '#FF6384', '#4BC0C0'], borderWidth: 2, borderColor: '#fff' }]
  };
  
  public processedStatusChartData: ChartData<'doughnut'> = {
    labels: ['Validées', 'Refusées', 'Remboursées'],
    datasets: [{
      data: [0, 0, 0],
      backgroundColor: ['#36A2EB', '#FF6384', '#4BC0C0'],
      hoverBackgroundColor: ['#36A2EB', '#FF6384', '#4BC0C0'],
      borderWidth: 1,
      borderColor: '#fff'
    }]
  };
  public processedStatusChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'bottom', labels: { font: { size: 10 } } },
      tooltip: {
        callbacks: {
          label: (ctx: any) => {
            const value = ctx.raw as number;
            const total = (ctx.dataset.data as number[]).reduce((a: number, b: number) => a + b, 0);
            const percentage = total > 0 ? (value / total) * 100 : 0;
            return `${ctx.label}: ${value} notes (${percentage.toFixed(1)}%)`;
          }
        }
      }
    }
  };
  public doughnutChartType: ChartType = 'doughnut';

  public get barChartOptions(): ChartConfiguration['options'] {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx: any) => {
            // ctx.raw est en TND (car dataset = totalAmount)
            const converted = this.getConvertedAmount(ctx.raw);
            const formatted = new Intl.NumberFormat(this.currentCurrency.locale, {
              minimumFractionDigits: this.currentCurrency.decimalPlaces,
              maximumFractionDigits: this.currentCurrency.decimalPlaces
            }).format(converted);
            return `Montant: ${formatted} ${this.currentCurrency.symbol}`;
          }
        }
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          callback: (value) => {
            const converted = this.getConvertedAmount(value as number);
            return new Intl.NumberFormat(this.currentCurrency.locale, {
              minimumFractionDigits: this.currentCurrency.decimalPlaces,
              maximumFractionDigits: this.currentCurrency.decimalPlaces
            }).format(converted);
          }
        }
      }
    }
  };
}
  public barChartLabels: string[] = [];
  public barChartData: ChartData<'bar'> = { labels: [], datasets: [{ data: [], label: 'Montant total', backgroundColor: '#de511a' }] };
  public barChartType: ChartType = 'bar';

  statusDistribution: any[] = [];
  showPasswordModal = false;
  passwordError = '';

  // --- Montants réellement remboursés ---
  private reimbursedAmountsByNote: Map<number, number> = new Map();
  private reimbursedAmountsLoaded: boolean = false;
  private reimbursedAmountsByLine: Map<number, number> = new Map(); // key = lineId
  // Déclarez cette variable
  private currencyLoaded = false;
  constructor(public expenseService: ExpenseApiService, private route: ActivatedRoute, private router: Router, private profileService: ProfileService) {}

  ngOnInit(): void {
    this.route.queryParams.subscribe(p => { if (p['forcePasswordChange'] === 'true') this.openPasswordChangeModal(); });
    this.initializeUserData();
    this.initializeCurrency();
    this.loadAllData();
  }

  openPasswordChangeModal(): void { this.showPasswordModal = true; this.passwordError = ''; }
  onPasswordChange(data: { currentPassword: string, newPassword: string }): void {
    this.profileService.changePassword({ currentPassword: data.currentPassword, newPassword: data.newPassword, confirmPassword: data.newPassword }).subscribe({
      next: () => { this.showPasswordModal = false; const url = localStorage.getItem('redirectUrl') || '/dashboard'; localStorage.removeItem('redirectUrl'); this.router.navigateByUrl(url); },
      error: (err) => { this.passwordError = err.error?.error || 'Erreur'; }
    });
  }
  closePasswordModal(): void { this.showPasswordModal = false; }

  private initializeUserData(): void { this.employeeId = this.authService.getEmployeeId() || 'unknown'; this.employeeName = this.authService.getFullName() || 'Utilisateur'; }
 private initializeCurrency(): void {

  this.currencies = this.currencyService.getCurrencies();

  this.currencyService.currentCurrency$.subscribe(currency => {

    if (currency && currency.code) {

      this.currentCurrency = currency;

      this.currencyLoaded = true;

      // IMPORTANT
      if (this.expenseNotes.length > 0) {

        setTimeout(() => {

          this.applyAllFiltersAndUpdate();

          this.chart?.update();
          this.amountChart?.update();
          this.barChart?.update();
          this.processedStatusChart?.update();

        }, 0);
      }

      this.cdr.detectChanges();
    }
  });

  this.currencyService.loadUserPreference(this.employeeId);
}
  changeCurrency(code: string): void { this.currencyService.setCurrentCurrency(code); this.currencyService.saveUserPreference(this.employeeId, code); }
  formatAmount(amount: number | null | undefined, showSymbol: boolean = true): string {
    if (amount == null) amount = 0;
    return showSymbol ? this.currencyService.formatAmount(amount, this.currentCurrency, 'TND') : new Intl.NumberFormat(this.currentCurrency.locale, { minimumFractionDigits: this.currentCurrency.decimalPlaces, maximumFractionDigits: this.currentCurrency.decimalPlaces }).format(amount);
  }
  getConvertedAmount(amount: number, from: string = 'TND'): number { return this.currencyService.convertAmount(amount, from, this.currentCurrency.code); }

  // Chargement des montants réellement remboursés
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
              let totalForNote = 0;
              if (order.reimbursedLines && order.reimbursedLines.length > 0) {
                order.reimbursedLines.forEach((reimbursedLine: any) => {
                  const amount = reimbursedLine.reimbursedAmount || 0;
                  totalForNote += amount;
                });
              }
              const currentTotal = this.reimbursedAmountsByNote.get(order.expenseNoteId) || 0;
              this.reimbursedAmountsByNote.set(order.expenseNoteId, currentTotal + totalForNote);
            }
          });
          this.reimbursedAmountsLoaded = true;
          console.log('💰 Montants remboursés chargés pour EmployeeHome');
          resolve();
        },
        error: (err) => {
          console.error('❌ Erreur chargement montants remboursés:', err);
          resolve();
        }
      });
    });
  }

  // Récupère le montant réel d'une note (si remboursée, utilise le montant remboursé)
  // Récupère le montant réel d'une note (si remboursée, utilise le montant remboursé de la note)
private getActualNoteAmount(note: ExpenseNote): number {
  if (note.status === ExpenseStatus.REMBOURSEE && note.reimbursedAmount !== undefined && note.reimbursedAmount !== null) {
    return note.reimbursedAmount;
  }
  return note.totalAmount || 0;
}

  loadAllData(): void {
  this.loading = true;

  this.categoryService.getActiveCategoriesForEmployees().pipe(

    switchMap(cats => {
      this.categories = cats;
      return this.expenseService.getProjects();
    }),

    switchMap(projects => {
      this.projects = projects;
      return this.expenseService.getNotesByEmployee(this.employeeId);
    }),

    switchMap(notes => {
      this.expenseNotes = notes;

      return forkJoin(
        notes.map(note =>
          this.expenseService
            .getExpenseLines(note.id!)
            .pipe(catchError(() => of([])))
        )
      );
    }),

    switchMap(linesArrays => {

      this.expenseLines = linesArrays.flat();

      this.expenseNotes.forEach((note, idx) => {
        (note as any).expenseLines = linesArrays[idx];
      });

      // attendre tous les remboursements
      return forkJoin(
        this.expenseNotes.map(note =>
          this.loadReimbursedAmountsForNote(note.id!)
        )
      );
    })

  ).subscribe({

    next: () => {

      this.loading = false;

      this.generateNotifications();

      // attendre le render Angular
      setTimeout(() => {

        this.cachedFilteredNotes = this.getFilteredNotes();

        this.cachedFilteredLines = this.getFilteredExpenseLines();

        this.recalculateCategoryData();

        this.updateStatusChart();

        this.updateSubmissionCharts();

        this.computeTopActiveProjects();

        this.updateStackedAreaChart();

        this.checkPlafondOverruns();

        this.forceUpdateProcessedChart();

        this.cdr.detectChanges();

        // refresh charts
        this.chart?.update();
        this.amountChart?.update();
        this.barChart?.update();
        this.processedStatusChart?.update();

      }, 0);
    },

    error: (err) => {
      console.error('Erreur loadAllData:', err);

      this.loading = false;
      this.error = true;

      this.cdr.detectChanges();
    }
  });
}
 private async loadAllDataFallback(): Promise<void> {
  try {
    const categories = (await this.expenseService.getCategories().toPromise()) ?? [];
    this.categories = categories.map(c => ({ ...c, active: true, fields: [] }));

    const projects = (await this.expenseService.getProjects().toPromise()) ?? [];
    this.projects = projects;

    const notes = (await this.expenseService.getNotesByEmployee(this.employeeId).toPromise()) ?? [];
    this.expenseNotes = notes;

    const linesArrays = (await forkJoin(
      notes.map(n => this.expenseService.getExpenseLines(n.id!).pipe(catchError(() => of([]))))
    ).toPromise()) ?? [];

    this.expenseLines = linesArrays.flat();
    this.expenseNotes.forEach((n, idx) => ((n as any).expenseLines = linesArrays[idx] ?? []));

    for (const note of this.expenseNotes) {
      await this.loadReimbursedAmountsForNote(note.id!);
    }

    this.loading = false;
    this.generateNotifications();
    this.cdr.detectChanges();

    const waitForCurrency = setInterval(() => {
      if (this.currencyLoaded && this.currentCurrency) {
        clearInterval(waitForCurrency);
        setTimeout(() => {
          this.applyAllFiltersAndUpdate();
          this.cdr.detectChanges();
        }, 100);
      }
    }, 50);
  } catch (err) {
    console.error('Fallback failed:', err);
    this.error = true;
    this.loading = false;
    this.cdr.detectChanges();
  }
}

  // Filtrage par période
  private getFilteredNotes(): ExpenseNote[] {
    let filtered = [...this.expenseNotes];
    const now = new Date();
    let start: Date | null = null, end: Date | null = null;
    switch (this.selectedPeriod) {
      case 'today':
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 23, 59, 59, 999);
        break;
      case 'week':
        start = new Date(now);
        start.setDate(now.getDate() - 7);
        start.setHours(0, 0, 0, 0);
        end = new Date(now);
        end.setHours(23, 59, 59, 999);
        break;
      case 'month':
        start = new Date(now.getFullYear(), now.getMonth(), 1);
        end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
        break;
      case 'custom':
        if (this.customStartDate && this.customEndDate) {
          start = new Date(this.customStartDate);
          end = new Date(this.customEndDate);
          end.setHours(23, 59, 59, 999);
        }
        break;
    }
    if (start) {
      const startTs = start.getTime();
      const endTs = (end || new Date()).getTime();
      filtered = filtered.filter(n => {
        if (!n.createdAt) return false;
        const ts = new Date(n.createdAt).getTime();
        return ts >= startTs && ts <= endTs;
      });
    }
    return filtered;
  }

  private getFilteredExpenseLines(): ExpenseLine[] {

  if (!this.expenseLines || this.expenseLines.length === 0) {
    return [];
  }

  const filteredNotes = this.getFilteredNotes();

  const filteredNoteIds = new Set(
    filteredNotes
      .filter(n => n.id != null)
      .map(n => n.id)
  );

  return this.expenseLines.filter(line =>
    line.expenseNoteId != null &&
    filteredNoteIds.has(line.expenseNoteId)
  );
}

  applyAllFiltersAndUpdate(): void {

  // IMPORTANT
  const filteredNotes = this.getFilteredNotes();

  this.cachedFilteredNotes = filteredNotes;

  const filteredNoteIds = new Set(
    filteredNotes
      .filter(n => n.id != null)
      .map(n => n.id)
  );

  this.cachedFilteredLines = this.expenseLines.filter(line =>
    line.expenseNoteId != null &&
    filteredNoteIds.has(line.expenseNoteId)
  );

  console.log('NOTES:', this.cachedFilteredNotes.length);
  console.log('LINES:', this.cachedFilteredLines.length);
  console.log('CATEGORIES:', this.categories.length);
  console.log('FILTERED NOTES IDS:',
  this.cachedFilteredNotes.map(n => n.id)
);

console.log('FILTERED LINES AFTER FILTER:',
  this.cachedFilteredLines
);
  this.recalculateCategoryData();

  this.updateStatusChart();

  this.updateSubmissionCharts();

  this.computeTopActiveProjects();

  this.updateStackedAreaChart();

  this.checkPlafondOverruns();

  this.forceUpdateProcessedChart();

  this.cdr.detectChanges();

  setTimeout(() => {
    this.chart?.update();
    this.amountChart?.update();
    this.barChart?.update();
    this.processedStatusChart?.update();
  });
}

  private computeTopActiveProjects(): void {
    const map = new Map<number, { name: string; totalAmount: number; noteCount: number }>();
    this.cachedFilteredNotes.forEach(note => {
      let projId = note.projectId;
      let projName = this.getProjectName(projId);
      if (!projId) {
        projId = 0;
        projName = 'Sans projet';
      }
      const existing = map.get(projId);
      const amount = this.getActualNoteAmount(note);
      if (existing) {
        existing.totalAmount += amount;
        existing.noteCount++;
      } else {
        map.set(projId, {
          name: projName,
          totalAmount: amount,
          noteCount: 1
        });
      }
    });
    this.topActiveProjects = Array.from(map.entries())
      .map(([id, data]) => ({ id, ...data }))
      .sort((a, b) => b.totalAmount - a.totalAmount)
      .slice(0, 3);
    this.cdr.detectChanges();
  }

  private checkPlafondOverruns(): void {
    this.plafondOverrunsCount = 0;
    this.plafondOverrunsDetails = [];
    this.cachedFilteredLines.forEach(line => {
      const cat = this.categories.find(c => c.id === line.categoryId);
      const max = (cat as any)?.maxAmount ?? (cat as any)?.plafond;
      if (max && line.amount > max) {
        this.plafondOverrunsCount++;
        this.plafondOverrunsDetails.push(`Catégorie "${cat?.name}" : ${this.formatAmount(line.amount)} > ${this.formatAmount(max)} (dépassement de ${this.formatAmount(line.amount - max)})`);
      }
    });
  }

  getBlockedNotesCount(): number {
    const now = new Date();
    return this.cachedFilteredNotes.filter(n => n.status === ExpenseStatus.EN_ATTENTE && n.createdAt && (now.getTime() - new Date(n.createdAt).getTime()) / (1000*3600*24) > 7).length;
  }

 private updateSubmissionCharts(): void {
  const filtered = this.cachedFilteredNotes;
  let labels: string[] = [];
  let noteCounts: number[] = [];
  let totalAmounts: number[] = [];

  const now = new Date();
  switch (this.selectedPeriod) {
    case 'today':
      labels = ["Aujourd'hui"];
      noteCounts = [filtered.length];
      totalAmounts = [filtered.reduce((sum, n) => sum + this.getActualNoteAmount(n), 0)];
      break;
    case 'week':
      for (let i = 6; i >= 0; i--) {
        const d = new Date(); d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];
        labels.push(dateStr);
        const dayNotes = filtered.filter(n => n.createdAt?.startsWith(dateStr));
        noteCounts.push(dayNotes.length);
        totalAmounts.push(dayNotes.reduce((s, n) => s + this.getActualNoteAmount(n), 0));
      }
      break;
    case 'month': {
      const daysInMonth = new Date(now.getFullYear(), now.getMonth()+1, 0).getDate();
      for (let i = 1; i <= daysInMonth; i++) {
        labels.push(`${i.toString().padStart(2,'0')}/${(now.getMonth()+1).toString().padStart(2,'0')}`);
        const start = new Date(now.getFullYear(), now.getMonth(), i);
        const end = new Date(now.getFullYear(), now.getMonth(), i+1);
        const dayNotes = filtered.filter(n => n.createdAt && new Date(n.createdAt) >= start && new Date(n.createdAt) < end);
        noteCounts.push(dayNotes.length);
        totalAmounts.push(dayNotes.reduce((s, n) => s + this.getActualNoteAmount(n), 0));
      }
      break;
    }
    case 'custom':
      if (this.customStartDate && this.customEndDate) {
        let cur = new Date(this.customStartDate);
        const end = new Date(this.customEndDate); end.setHours(23,59,59,999);
        while (cur <= end) {
          labels.push(cur.toISOString().split('T')[0]);
          const next = new Date(cur); next.setDate(cur.getDate() + 1);
          const dayNotes = filtered.filter(n => n.createdAt && new Date(n.createdAt) >= cur && new Date(n.createdAt) < next);
          noteCounts.push(dayNotes.length);
          totalAmounts.push(dayNotes.reduce((s, n) => s + this.getActualNoteAmount(n), 0));
          cur.setDate(cur.getDate() + 1);
        }
      } else {
        const daysInMonth = new Date(now.getFullYear(), now.getMonth()+1, 0).getDate();
        for (let i = 1; i <= daysInMonth; i++) {
          labels.push(`${i.toString().padStart(2,'0')}/${(now.getMonth()+1).toString().padStart(2,'0')}`);
          const start = new Date(now.getFullYear(), now.getMonth(), i);
          const end = new Date(now.getFullYear(), now.getMonth(), i+1);
          const dayNotes = filtered.filter(n => n.createdAt && new Date(n.createdAt) >= start && new Date(n.createdAt) < end);
          noteCounts.push(dayNotes.length);
          totalAmounts.push(dayNotes.reduce((s, n) => s + this.getActualNoteAmount(n), 0));
        }
      }
      break;
  }

  this.lineChartData = { labels, datasets: [{ label: 'Nombre de notes', data: noteCounts, borderColor: '#de511a', backgroundColor: 'rgba(222,81,26,0.1)', tension: 0.3, fill: true, yAxisID: 'y' }] };
  this.amountChartData = { labels, datasets: [{ label: 'Montant total', data: totalAmounts, borderColor: '#198754', backgroundColor: 'rgba(25,135,84,0.1)', tension: 0.3, fill: true, yAxisID: 'y1' }] };

  const currentMonthNotes = this.getNotesForMonth(now.getMonth(), now.getFullYear());
  const prevMonth = new Date(now.getFullYear(), now.getMonth()-1, 1);
  const previousMonthNotes = this.getNotesForMonth(prevMonth.getMonth(), prevMonth.getFullYear());
  this.monthlyTrend.value = currentMonthNotes;
  if (previousMonthNotes === 0) { this.monthlyTrend.percentage = currentMonthNotes > 0 ? 100 : 0; this.monthlyTrend.direction = currentMonthNotes > 0 ? 'up' : 'same'; }
  else { const diff = currentMonthNotes - previousMonthNotes; this.monthlyTrend.percentage = Math.abs(Math.round((diff / previousMonthNotes) * 100)); this.monthlyTrend.direction = diff > 0 ? 'up' : diff < 0 ? 'down' : 'same'; }

  // Supprimez les lignes this.chart.update() et this.amountChart.update()
}

  private getNotesForMonth(month: number, year: number): number {
    const start = new Date(year, month, 1), end = new Date(year, month+1, 0);
    return this.expenseNotes.filter(n => n.createdAt && new Date(n.createdAt) >= start && new Date(n.createdAt) <= end).length;
  }

 private recalculateCategoryData(): void {

  const catData: any = {};

  // Initialisation des catégories
  this.categories.forEach(c => {
    if (c.id != null) {
      catData[c.id.toString()] = {
        name: c.name,
        count: 0,
        totalAmount: 0,
        average: 0,
        convertedAmount: 0
      };
    }
  });

  // catégorie fallback
  catData['0'] = {
    name: 'Non catégorisé',
    count: 0,
    totalAmount: 0,
    average: 0,
    convertedAmount: 0
  };

  // IMPORTANT :
  // on utilise UNIQUEMENT les lignes filtrées
  const filteredLines = this.cachedFilteredLines || [];

  console.log('FILTERED LINES:', filteredLines);

  filteredLines.forEach(line => {

    const categoryId = line.categoryId?.toString() || '0';

    if (!catData[categoryId]) {
      catData[categoryId] = {
        name: this.getCategoryName(line.categoryId),
        count: 0,
        totalAmount: 0,
        average: 0,
        convertedAmount: 0
      };
    }

    catData[categoryId].count++;

    // retrouver la note liée
    const parentNote = this.cachedFilteredNotes.find(
      n => n.id === line.expenseNoteId
    );

    let amount = 0;

    if (parentNote?.status === ExpenseStatus.REMBOURSEE) {

      amount = line.id != null
  ? (this.reimbursedAmountsByLine.get(line.id) || 0)
  : 0;

    } else {

      amount = line.amount || 0;
    }

    catData[categoryId].totalAmount += amount;
  });

  // calcul moyenne + conversion
  Object.keys(catData).forEach(key => {

    const cat = catData[key];

    cat.average =
      cat.count > 0
        ? cat.totalAmount / cat.count
        : 0;

    cat.convertedAmount =
      this.getConvertedAmount(cat.totalAmount);

    // supprimer catégories vides
    if (cat.count === 0 && key !== '0') {
      delete catData[key];
    }
  });

  this.expenseCategoryData = { ...catData };

  console.log('FINAL CATEGORY DATA:', this.expenseCategoryData);

  this.updateCategoryBarChart();

  this.cdr.detectChanges();

  setTimeout(() => {
    this.barChart?.update();
  }, 0);
}
  private updateCategoryBarChart(): void {
  const sorted = Object.values(this.expenseCategoryData)
    .sort((a,b) => b.totalAmount - a.totalAmount)   // tri selon totalAmount TND
    .slice(0,6);
  
  this.barChartLabels = sorted.map(c => c.name);
  
  // ✅ données = totalAmount (TND) non converti
  this.barChartData = {
    labels: this.barChartLabels,
    datasets: [{
      data: sorted.map(c => c.totalAmount),   // au lieu de convertedAmount
      label: 'Montant total',
      backgroundColor: 'rgba(222, 81, 26, 0.8)',
      borderColor: '#de511a',
      borderWidth: 1,
      borderRadius: 6,
      barPercentage: 0.7,
      categoryPercentage: 0.8
    }]
  };
}
  private updateStatusChart(): void {
  const pending = this.getPendingCount();
  const validated = this.getValidatedCount();
  const rejected = this.getRejectedCount();
  const reimbursed = this.getReimbursedCount();

  // ✅ Création d'une nouvelle référence pour forcer la détection de changement
  this.doughnutChartData = {
    labels: ['En attente', 'Validées', 'Refusées', 'Remboursées'],
    datasets: [{
      data: [pending, validated, rejected, reimbursed],
      backgroundColor: ['#FFCE56', '#36A2EB', '#FF6384', '#4BC0C0'],
      hoverBackgroundColor: ['#FFCE56', '#36A2EB', '#FF6384', '#4BC0C0'],
      borderWidth: 2,
      borderColor: '#fff'
    }]
  };

  this.updateStatusDistribution();
  // Optionnel : forcer la détection de changement
  this.cdr.detectChanges();
}

  private updateStatusDistribution(): void {
    const total = this.cachedFilteredNotes.length;
    this.statusDistribution = [
      { label: 'En attente', count: this.getPendingCount(), percentage: total ? (this.getPendingCount()/total)*100 : 0, color: '#FFCE56' },
      { label: 'Validées', count: this.getValidatedCount(), percentage: total ? (this.getValidatedCount()/total)*100 : 0, color: '#36A2EB' },
      { label: 'Refusées', count: this.getRejectedCount(), percentage: total ? (this.getRejectedCount()/total)*100 : 0, color: '#FF6384' },
      { label: 'Remboursées', count: this.getReimbursedCount(), percentage: total ? (this.getReimbursedCount()/total)*100 : 0, color: '#4BC0C0' }
    ];
  }

  // --- KPI avec montants réels ---
  getPendingCount(): number { return this.cachedFilteredNotes.filter(n => n.status === ExpenseStatus.EN_ATTENTE).length; }
  getValidatedCount(): number { return this.cachedFilteredNotes.filter(n => n.status === ExpenseStatus.VALIDEE).length; }
  getRejectedCount(): number { return this.cachedFilteredNotes.filter(n => n.status === ExpenseStatus.REFUSEE).length; }
  getReimbursedCount(): number { return this.cachedFilteredNotes.filter(n => n.status === ExpenseStatus.REMBOURSEE).length; }
  getThisMonthSubmissions(): number { return this.cachedFilteredNotes.length; }
  getMonthlyProgress(): number { return Math.min(Math.round((this.getThisMonthSubmissions() / 10) * 100), 100); }
  getApprovedNotesCount(): number { return this.cachedFilteredNotes.filter(n => n.status === ExpenseStatus.VALIDEE || n.status === ExpenseStatus.REMBOURSEE).length; }
  getApprovedPercentage(): number { const t = this.cachedFilteredNotes.length; return t ? (this.getApprovedNotesCount()/t)*100 : 0; }
  getPendingPercentage(): number { const t = this.cachedFilteredNotes.length; return t ? (this.getPendingCount()/t)*100 : 0; }
  getRejectedPercentage(): number { const t = this.cachedFilteredNotes.length; return t ? (this.getRejectedCount()/t)*100 : 0; }
  getTrendDirection(): 'up'|'down'|'same' { const c = this.cachedFilteredNotes.length, p = Math.max(0, c-2); return c>p ? 'up' : c<p ? 'down' : 'same'; }
  getTrendPercentage(): number { const c = this.cachedFilteredNotes.length, p = Math.max(1, c-2); return Math.round(((c-p)/p)*100); }
  
  getReimbursedAmountForPeriod(): number { 
    return this.cachedFilteredNotes
      .filter(n => n.status === ExpenseStatus.REMBOURSEE)
      .reduce((sum, n) => sum + this.getActualNoteAmount(n), 0);
  }
  
  getPersonalValidationRate(): number { 
    const processed = this.cachedFilteredNotes.filter(n => n.status === ExpenseStatus.VALIDEE || n.status === ExpenseStatus.REFUSEE).length; 
    return processed ? (this.cachedFilteredNotes.filter(n => n.status === ExpenseStatus.VALIDEE).length / processed)*100 : 0; 
  }

  getValidatedPercentageProcessed(): number {
    const total = this.getValidatedCount() + this.getRejectedCount() + this.getReimbursedCount();
    return total ? (this.getValidatedCount() / total) * 100 : 0;
  }
  getRejectedPercentageProcessed(): number {
    const total = this.getValidatedCount() + this.getRejectedCount() + this.getReimbursedCount();
    return total ? (this.getRejectedCount() / total) * 100 : 0;
  }
  getReimbursedPercentageProcessed(): number {
    const total = this.getValidatedCount() + this.getRejectedCount() + this.getReimbursedCount();
    return total ? (this.getReimbursedCount() / total) * 100 : 0;
  }

 ngAfterViewInit() {
  // Sécurité : si les graphiques ne sont toujours pas affichés après un délai, on force une mise à jour
  setTimeout(() => {
    if (this.expenseNotes.length > 0 && this.currentCurrency && this.cachedFilteredNotes.length === 0) {
      this.applyAllFiltersAndUpdate();
      this.cdr.detectChanges();
    }
  }, 500);
}

  private forceUpdateProcessedChart() {
    this.processedStatusChartData = {
      labels: ['Validées', 'Refusées', 'Remboursées'],
      datasets: [{
        data: [this.getValidatedCount(), this.getRejectedCount(), this.getReimbursedCount()],
        backgroundColor: ['#36A2EB', '#FF6384', '#4BC0C0'],
        hoverBackgroundColor: ['#36A2EB', '#FF6384', '#4BC0C0'],
        borderWidth: 1,
        borderColor: '#fff'
      }]
    };
    this.cdr.detectChanges();
    if (this.processedStatusChart) {
      this.processedStatusChart.update();
    } else {
      setTimeout(() => this.forceUpdateProcessedChart(), 100);
    }
  }

  // ==================== MÉTHODES UTILITAIRES ====================
  openNoteDetails(noteId: number) {
    const note = this.expenseNotes.find(n => n.id === noteId);
    if (!note) return;
    const noteForPopup: ExpenseNote = {
      ...note,
      type: (note as any).type || 'expense',
      noteDescription: note.noteDescription || '',
      managerComment: note.managerComment || '',
      employeeId: note.employeeId || this.employeeId,
      projectId: note.projectId || 0,
      totalAmount: note.totalAmount || 0,
      status: note.status,
      createdAt: note.createdAt || new Date().toISOString()
    };
    this.selectedNoteForPopup = noteForPopup;
    this.showDetailsPopup = true;
    this.cdr.detectChanges();
  }

  onPopupClose() {
    this.showDetailsPopup = false;
    this.selectedNoteForPopup = null;
    this.cdr.detectChanges();
  }

  async onPreviewFile(filename: string) {
    if (!filename || !this.selectedNoteForPopup) {
      alert('❌ Aucun fichier disponible');
      return;
    }
    const employeeId = this.selectedNoteForPopup.employeeId;
    if (this.expenseService.isPreviewable(filename)) {
      try {
        this.downloadingFile = filename;
        await this.expenseService.openFile(employeeId, filename);
        this.downloadingFile = null;
      } catch (error) {
        this.downloadingFile = null;
        alert('❌ Erreur lors de la prévisualisation');
      }
    } else {
      this.downloadFile(filename);
    }
  }

  downloadFile(filename: string): void {
    if (!filename || !this.selectedNoteForPopup) return;
    const employeeId = this.selectedNoteForPopup.employeeId;
    this.downloadingFile = filename;
    this.expenseService.downloadFile(employeeId, filename).subscribe({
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
      },
      error: (err) => {
        console.error(err);
        this.downloadingFile = null;
        alert('❌ Erreur lors du téléchargement');
      }
    });
  }

  getFileName(filePath: string): string {
    if (!filePath) return '';
    const parts = filePath.split(/[\/\\]/);
    return parts[parts.length - 1];
  }

  private generateNotifications(): void {
    this.notifications = this.notificationService.generateExpenseNotifications(this.expenseNotes, this.employeeId);
    this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.employeeId);
  }

  markNotificationAsRead(index: number): void {
    if (index >= 0 && index < this.notifications.length) {
      const notification = this.notifications[index];
      this.notificationService.markAsRead(notification.id);
      this.updateLocalNotifications();
    }
  }

  markAllNotificationsAsRead(): void {
    this.notificationService.markAllAsRead(this.employeeId);
    this.updateLocalNotifications();
  }

  clearAllNotifications(): void {
    this.notificationService.clearForEmployee(this.employeeId);
    this.updateLocalNotifications();
  }

  private updateLocalNotifications(): void {
    this.notifications = this.notificationService.getNotificationsByEmployee(this.employeeId);
    this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.employeeId);
    this.cdr.detectChanges();
  }

  getCategoryName(categoryId?: number): string {
    if (!categoryId) return 'Non catégorisé';
    const category = this.categories.find(c => c.id === categoryId);
    return category?.name || `Catégorie ${categoryId}`;
  }

  getInitials(): string {
    if (!this.employeeName) return 'U';
    const names = this.employeeName.split(' ');
    if (names.length === 1) return names[0].charAt(0).toUpperCase();
    return (names[0].charAt(0) + names[names.length - 1].charAt(0)).toUpperCase();
  }

  hasMissingDocuments(): boolean {
    return this.notificationService.hasMissingDocuments(this.expenseNotes);
  }
  getMissingDocumentsCount(): number {
    return this.notificationService.getMissingDocumentsCount(this.expenseNotes);
  }

  getStatusStats(): { pending: number, validated: number, rejected: number, reimbursed: number, total: number } {
    return {
      pending: this.getPendingCount(),
      validated: this.getValidatedCount(),
      rejected: this.getRejectedCount(),
      reimbursed: this.getReimbursedCount(),
      total: this.cachedFilteredNotes.length
    };
  }

  getStatusPercentage(count: number): string {
    const total = this.getStatusStats().total;
    return total > 0 ? ((count / total) * 100).toFixed(1) + '%' : '0%';
  }

  getTotalAmountByStatus(status: ExpenseStatus): number {
    return this.cachedFilteredNotes
      .filter(n => n.status === status)
      .reduce((sum, n) => sum + this.getActualNoteAmount(n), 0);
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
    const catTotal = this.getCategoryTotal(categoryId);
    return total > 0 ? ((catTotal / total) * 100).toFixed(1) + '%' : '0%';
  }
  getSortedCategories(): Array<{ id: string, name: string, count: number, totalAmount: number, average: number, convertedAmount: number }> {
    return Object.keys(this.expenseCategoryData)
      .map(key => ({ id: key, ...this.expenseCategoryData[key] }))
      .sort((a, b) => b.convertedAmount - a.convertedAmount);
  }
  getCategoryTotal(categoryId: string): number {
    return this.expenseCategoryData[categoryId]?.totalAmount || 0;
  }
  getCategoryCount(categoryId: string): number {
    return this.expenseCategoryData[categoryId]?.count || 0;
  }
  getCategoryAverage(categoryId: string): number {
    return this.expenseCategoryData[categoryId]?.average || 0;
  }
  getCategoryNameById(categoryId: string): string {
    return this.expenseCategoryData[categoryId]?.name || 'Non catégorisé';
  }
  getRecentNotes(): ExpenseNote[] {
    return [...this.cachedFilteredNotes]
      .sort((a, b) => (b.createdAt ? new Date(b.createdAt).getTime() : 0) - (a.createdAt ? new Date(a.createdAt).getTime() : 0))
      .slice(0, 3);
  }

  getStatusColor(status: ExpenseStatus): string {
    switch (status) {
      case ExpenseStatus.EN_ATTENTE: return '#ffc107';
      case ExpenseStatus.VALIDEE: return '#198754';
      case ExpenseStatus.REFUSEE: return '#dc3545';
      case ExpenseStatus.REMBOURSEE: return '#0dcaf0';
      default: return '#6c757d';
    }
  }

  getStatusText(status: ExpenseStatus | undefined): string {
    if (!status) return 'Inconnu';
    switch (status) {
      case ExpenseStatus.EN_ATTENTE: return 'En attente';
      case ExpenseStatus.VALIDEE: return 'Validée';
      case ExpenseStatus.REFUSEE: return 'Refusée';
      case ExpenseStatus.REMBOURSEE: return 'Remboursée';
      default: return 'Inconnu';
    }
  }

  logout(): void {
    this.ui.showLogoutConfirm = true;
    this.cdr.detectChanges();
  }
  cancelLogout(): void {
    this.ui.showLogoutConfirm = false;
    this.cdr.detectChanges();
  }
  async confirmLogout(): Promise<void> {
    this.ui.showLogoutConfirm = false;
    this.cdr.detectChanges();
    await this.authService.logout();
  }

  onChatMessageSent(message: any): void {
    console.log('Message envoyé au chatbot:', message);
  }
  onChatbotClosed(): void {
    console.log('Chatbot fermé');
  }

  getProjectName(projectId: number): string {
    const project = this.projects.find(p => p.id === projectId);
    return project?.name || `Projet ${projectId}`;
  }

  private updateStackedAreaChart(): void {
    const filtered = this.cachedFilteredNotes;
    if (filtered.length === 0) return;

    let labels: string[] = [];
    let intervals: { start: Date, end: Date }[] = [];
    const now = new Date();

    switch (this.selectedPeriod) {
      case 'today':
        labels = ["Aujourd'hui"];
        intervals = [{ start: new Date(now.getFullYear(), now.getMonth(), now.getDate()), end: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) }];
        break;
      case 'week':
        for (let i = 6; i >= 0; i--) {
          const d = new Date(); d.setDate(now.getDate() - i);
          const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
          const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
          labels.push(start.toLocaleDateString('fr-FR', { day:'2-digit', month:'2-digit' }));
          intervals.push({ start, end });
        }
        break;
      case 'month': {
        const daysInMonth = new Date(now.getFullYear(), now.getMonth()+1, 0).getDate();
        for (let i = 1; i <= daysInMonth; i++) {
          const start = new Date(now.getFullYear(), now.getMonth(), i);
          const end = new Date(now.getFullYear(), now.getMonth(), i+1);
          labels.push(`${i}`);
          intervals.push({ start, end });
        }
        break;
      }
      case 'custom':
        if (this.customStartDate && this.customEndDate) {
          let cur = new Date(this.customStartDate);
          const end = new Date(this.customEndDate);
          while (cur <= end) {
            const start = new Date(cur);
            const next = new Date(cur); next.setDate(cur.getDate() + 1);
            labels.push(start.toISOString().split('T')[0]);
            intervals.push({ start, end: next });
            cur.setDate(cur.getDate() + 1);
          }
        }
        break;
    }

    const pendingData = new Array(intervals.length).fill(0);
    const validatedData = new Array(intervals.length).fill(0);
    const rejectedData = new Array(intervals.length).fill(0);
    const reimbursedData = new Array(intervals.length).fill(0);

    filtered.forEach(note => {
      if (!note.createdAt) return;
      const noteDate = new Date(note.createdAt);
      const idx = intervals.findIndex(interval => noteDate >= interval.start && noteDate < interval.end);
      if (idx !== -1) {
        // À l'intérieur de filtered.forEach
const amount = this.getActualNoteAmount(note);  // montant en TND (non converti)

switch (note.status) {
  case ExpenseStatus.EN_ATTENTE: pendingData[idx] += amount; break;
  case ExpenseStatus.VALIDEE:   validatedData[idx] += amount; break;
  case ExpenseStatus.REFUSEE:   rejectedData[idx] += amount; break;
  case ExpenseStatus.REMBOURSEE: reimbursedData[idx] += amount; break;
}
      }
    });

    this.stackedAreaChartData = {
      labels: labels,
      datasets: [
        { ...this.stackedAreaChartData.datasets[0], data: pendingData },
        { ...this.stackedAreaChartData.datasets[1], data: validatedData },
        { ...this.stackedAreaChartData.datasets[2], data: rejectedData },
        { ...this.stackedAreaChartData.datasets[3], data: reimbursedData }
      ]
    };
    this.cdr.detectChanges();
  }

  // Montant total dépensé sur la période sélectionnée (montants réels)
  getTotalExpensesForPeriod(): number {
    return this.cachedFilteredNotes.reduce((sum, note) => sum + this.getActualNoteAmount(note), 0);
  }

  getExpenseTrendDirection(): 'up' | 'down' | 'same' {
    const current = this.getTotalExpensesForPeriod();
    const previous = this.getPreviousPeriodExpenses();
    if (current > previous) return 'up';
    if (current < previous) return 'down';
    return 'same';
  }

  getExpenseTrendPercentage(): number {
    const current = this.getTotalExpensesForPeriod();
    const previous = this.getPreviousPeriodExpenses();
    if (previous === 0) return current > 0 ? 100 : 0;
    const diff = current - previous;
    return Math.round(Math.abs((diff / previous) * 100));
  }

  private getPreviousPeriodExpenses(): number {
    const now = new Date();
    let previousStart: Date, previousEnd: Date;
    
    switch (this.selectedPeriod) {
      case 'month':
        previousStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        previousEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
        break;
      case 'week':
        previousStart = new Date(now);
        previousStart.setDate(now.getDate() - 14);
        previousStart.setHours(0,0,0,0);
        previousEnd = new Date(now);
        previousEnd.setDate(now.getDate() - 7);
        previousEnd.setHours(23,59,59,999);
        break;
      case 'today':
        previousStart = new Date(now);
        previousStart.setDate(now.getDate() - 1);
        previousStart.setHours(0,0,0,0);
        previousEnd = new Date(now);
        previousEnd.setDate(now.getDate() - 1);
        previousEnd.setHours(23,59,59,999);
        break;
      default:
        if (this.customStartDate && this.customEndDate) {
          const start = new Date(this.customStartDate);
          const end = new Date(this.customEndDate);
          const duration = end.getTime() - start.getTime();
          previousStart = new Date(start.getTime() - duration);
          previousEnd = new Date(end.getTime() - duration);
        } else {
          return 0;
        }
        break;
    }
    
    return this.expenseNotes
      .filter(n => n.createdAt && new Date(n.createdAt) >= previousStart && new Date(n.createdAt) <= previousEnd)
      .reduce((sum, n) => sum + this.getActualNoteAmount(n), 0);
  }
  private async loadReimbursedAmountsForNote(noteId: number): Promise<void> {
  try {
    const orders = await firstValueFrom(this.reimbursementService.getAllOrders());
    const noteOrders = orders.filter(o => o.expenseNoteId === noteId && o.status === 'PAYE');
    for (const order of noteOrders) {
      if (order.reimbursedLines && order.reimbursedLines.length > 0) {
        for (const rl of order.reimbursedLines) {
          const lineId = (rl as any).expenseLineId || (rl as any).lineId;
          if (lineId) {
            this.reimbursedAmountsByLine.set(lineId, rl.reimbursedAmount || 0);
          }
        }
      }
    }
    console.log(`💰 Montants remboursés par ligne chargés pour note ${noteId}`);
  } catch (err) {
    console.error(`❌ Erreur chargement remboursements pour note ${noteId}:`, err);
  }
}
}