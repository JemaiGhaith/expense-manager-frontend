import { Component, OnInit, OnDestroy, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormGroup, FormBuilder } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { forkJoin, Subscription, of } from 'rxjs';
import { catchError, switchMap, map } from 'rxjs/operators';
import { Chart, ChartConfiguration, ChartData, ChartType, registerables } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
// admin-project-dashboard.component.ts
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import * as ExcelJS from 'exceljs';

// Services
import { AuthService } from '../../../../../services/auth.service';
import { CategoryService } from '../../../../../services/category.service';
import { CurrencyService, Currency } from '../../../../../services/currency.service';
import { ExpenseApiService } from '../../../../../services/expense-api.service';
import { ProjectAdminService } from '../../../../../services/project-admin.service';
import { ReimbursementService } from '../../../../../services/reimbursement.service';
import { UserApiService, UserDto } from '../../../../../services/user-api.service';

// Modèles
import { ExpenseNote, Category, ExpenseStatus, ExpenseLine } from '../../../../model/expense-note.model';
import { ProjectResponse } from '../../../../model/project.model';
import { EmployeeProjectConsumption } from '../../../../model/project-usage.model';

// Composants
import { ProjectDetailsPopupComponent } from '../projects/project-details-popup.component';
import { UserDetailsModalComponent } from '../users/user-details-modal.component';

Chart.register(...registerables);

interface ProjectWithEmployeeCount {
  id: number;
  name: string;
  code: string;
  status: string;
  description?: string | null;
  budget: number;
  totalExpenses: number;
  remaining: number;
  usage: number;
  employeeCount: number;
}

@Component({
  selector: 'app-admin-project-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    BaseChartDirective,
    ProjectDetailsPopupComponent,
    UserDetailsModalComponent
  ],
  templateUrl: './admin-project-dashboard.html',
  styleUrls: ['./admin-project-dashboard.scss']
})
export class AdminProjectDashboardComponent implements OnInit, OnDestroy {
  private projectService = inject(ProjectAdminService);
  private expenseApi = inject(ExpenseApiService);
  private reimbursementService = inject(ReimbursementService);
  private userService = inject(UserApiService);
  private currencyService = inject(CurrencyService);
  private categoryService = inject(CategoryService);
  private authService = inject(AuthService);
  private fb = inject(FormBuilder);
  @ViewChild('pieChart') pieChartComponent!: BaseChartDirective;
  @ViewChild('barChart') barChartComponent!: BaseChartDirective;
  @ViewChild('budgetChart') budgetChartComponent!: BaseChartDirective;
  // Données brutes
  allProjects: ProjectResponse[] = [];
  allExpenseNotes: ExpenseNote[] = [];
  categories: Category[] = [];
  usersMap: Map<string, { name: string; user: UserDto }> = new Map();
  reimbursedAmountsByNote: Map<number, number> = new Map();

  // Projets filtrés
  filteredProjects: ProjectWithEmployeeCount[] = [];

  // KPI (basés sur les projets filtrés par existence, mais montants totaux sur toutes notes)
  totalBudget = 0;
  totalConsumed = 0;
  criticalProjectsCount = 0;

  // Filtres simplifiés
  statusFilter: string = 'ALL';
  criticalThreshold: number = 70;
  searchTerm: string = '';

  // Filtre de période (pour sélectionner les projets actifs)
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

  // Devise
  currencies: Currency[] = [];
  currentCurrency!: Currency;

  // Graphiques
  @ViewChild(BaseChartDirective) chart?: BaseChartDirective;
  expenseCategoryData: { [key: string]: { name: string; count: number; totalAmount: number; average: number; convertedAmount: number } } = {};
  pieChartLabels: string[] = [];
  pieChartData: ChartData<'pie'> = { labels: [], datasets: [{ data: [], backgroundColor: [] }] };
  pieChartOptions: ChartConfiguration['options'] = { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right' } } };
  pieChartType: ChartType = 'pie';
  barChartLabels: string[] = [];
  barChartData: ChartData<'bar'> = { labels: [], datasets: [{ data: [], label: 'Montant total', backgroundColor: '#de511a' }] };
  barChartOptions: ChartConfiguration['options'] = { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } };
  barChartType: ChartType = 'bar';
  budgetChartLabels: string[] = [];
  budgetChartData: ChartData<'bar'> = {
    labels: [],
    datasets: [
      { data: [], label: 'Dépenses', backgroundColor: '#de511a' },
      { data: [], label: 'Budget', backgroundColor: '#36a2eb' }
    ]
  };
  budgetChartOptions: ChartConfiguration['options'] = { responsive: true, maintainAspectRatio: false, indexAxis: 'y' };
  budgetChartType: ChartType = 'bar';

  // Filtre employé pour le graphique Budget vs Dépenses
  selectedEmployeeForChart: string = '';
  employeeList: { id: string; name: string }[] = [];

  // Modal consommation employé
  showEmployeeModal = false;
  selectedProjectForEmployees: ProjectResponse | null = null;
  employeeConsumptionList: EmployeeProjectConsumption[] = [];

  // Popups
  showProjectDetails = false;
  selectedProject: ProjectResponse | null = null;
  showUserDetails = false;
  selectedUser: UserDto | null = null;

  loading = true;
  error = false;

  private subscriptions = new Subscription();

  ngOnInit(): void {
    this.initForm();
    this.initCurrency();
    this.loadAllData();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  private initForm(): void {
    this.filterForm = this.fb.group({
      range: ['week']
    });
    this.selectedDateRange = 'week';
    this.filterForm.get('range')?.valueChanges.subscribe(value => {
      this.selectedDateRange = value;
      this.showCustomDatePicker = (value === 'custom');
      if (value !== 'custom') {
        this.customDateRange = { start: null, end: null };
      }
      this.onDateRangeChange();
    });
  }

  private initCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencyService.currentCurrency$.subscribe(currency => {
      this.currentCurrency = currency;
      this.updateCharts();
    });
    const adminId = this.authService.getUserId();
    if (adminId) this.currencyService.loadUserPreference(adminId);
  }

  loadAllData(): void {
    this.loading = true;
    this.subscriptions.add(
      forkJoin({
        projects: this.projectService.getAllProjects().pipe(catchError(() => of([]))),
        notes: this.expenseApi.getAllExpenseNotes().pipe(catchError(() => of([]))),
        categories: this.categoryService.getActiveCategoriesForEmployees().pipe(catchError(() => of([])))
      }).pipe(
        switchMap(({ projects, notes, categories }) => {
          this.allProjects = projects;
          this.categories = categories;
          const lineRequests = notes.map(note =>
            this.expenseApi.getExpenseLines(note.id!).pipe(catchError(() => of([])))
          );
          return forkJoin(lineRequests).pipe(
            map(linesArrays => {
              const enrichedNotes = notes.map((note, idx) => {
                (note as any).expenseLines = linesArrays[idx] || [];
                return note;
              });
              return { notes: enrichedNotes, categories };
            })
          );
        })
      ).subscribe({
        next: async ({ notes }) => {
          this.allExpenseNotes = notes;
          await this.loadReimbursedAmounts();
          await this.loadAllUsers();
          this.buildEmployeeList();
          this.applyFilters();
          this.loading = false;
        },
        error: (err) => {
          console.error('Erreur chargement:', err);
          this.error = true;
          this.loading = false;
        }
      })
    );
  }

  private loadReimbursedAmounts(): Promise<void> {
    return new Promise((resolve) => {
      this.reimbursementService.getAllOrders().pipe(catchError(() => of([]))).subscribe(orders => {
        orders.forEach(order => {
          if (order.status === 'PAYE' && order.expenseNoteId && order.reimbursedLines) {
            let total = 0;
            order.reimbursedLines.forEach((line: any) => total += line.reimbursedAmount || 0);
            const current = this.reimbursedAmountsByNote.get(order.expenseNoteId) || 0;
            this.reimbursedAmountsByNote.set(order.expenseNoteId, current + total);
          }
        });
        resolve();
      });
    });
  }

  private loadAllUsers(): Promise<void> {
    const employeeIds = [...new Set(this.allExpenseNotes.map(n => n.employeeId))];
    const requests = employeeIds.map(id => this.userService.getUserById(id).pipe(catchError(() => of(null))));
    return new Promise((resolve) => {
      forkJoin(requests).subscribe(users => {
        users.forEach((user, idx) => {
          if (user) {
            const name = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username || employeeIds[idx];
            this.usersMap.set(employeeIds[idx], { name, user });
          } else {
            this.usersMap.set(employeeIds[idx], { name: employeeIds[idx], user: null as any });
          }
        });
        resolve();
      });
    });
  }

  private buildEmployeeList(): void {
    this.employeeList = Array.from(this.usersMap.entries()).map(([id, data]) => ({ id, name: data.name }));
    this.employeeList.unshift({ id: '', name: 'Tous les employés' });
  }

  // Gestion de la période
  getStartDateByRange(): Date {
    const now = new Date();
    switch (this.selectedDateRange) {
      case 'today': return new Date(now.getFullYear(), now.getMonth(), now.getDate());
      case 'week': const start = new Date(now); start.setDate(now.getDate() - now.getDay()); return new Date(start.getFullYear(), start.getMonth(), start.getDate());
      case 'month': return new Date(now.getFullYear(), now.getMonth(), 1);
      case 'custom': return this.customDateRange.start ? new Date(this.customDateRange.start) : new Date(0);
      default: return new Date(0);
    }
  }

  getEndDateByRange(): Date {
    const now = new Date();
    switch (this.selectedDateRange) {
      case 'today': return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
      case 'week': const end = new Date(now); end.setHours(23,59,59,999); return end;
      case 'month': return new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
      case 'custom': return this.customDateRange.end ? new Date(this.customDateRange.end) : new Date();
      default: return new Date();
    }
  }

  setCustomStartDate(dateStr: string): void {
    this.customDateRange.start = dateStr ? new Date(dateStr) : null;
    this.onDateRangeChange();
  }

  setCustomEndDate(dateStr: string): void {
    this.customDateRange.end = dateStr ? new Date(dateStr) : null;
    this.onDateRangeChange();
  }

  onDateRangeChange(): void {
    this.applyFilters();
  }

  // Application des filtres : période seulement pour sélection des projets (existence) et pour les graphiques catégories
  applyFilters(): void {
    // Déterminer la plage de dates pour la période de référence
    const startDate = this.getStartDateByRange();
    const endDate = this.getEndDateByRange();

    // Notes de la période (pour déterminer les projets actifs et les catégories)
    const periodNotes = this.allExpenseNotes.filter(note => {
      if (!note.createdAt) return false;
      const createdAt = new Date(note.createdAt);
      return createdAt >= startDate && createdAt <= endDate;
    });

    // Ensemble des IDs de projets qui ont eu au moins une note dans la période
    const activeProjectIds = new Set<number>();
    periodNotes.forEach(note => {
      if (note.projectId) activeProjectIds.add(Number(note.projectId));
    });

    // Calcul des métriques sur TOUTES les notes (historique complet)
    const allNotes = this.allExpenseNotes;
    const projectExpenseTotals = new Map<number, number>();
    allNotes.forEach(note => {
      if (!note.projectId) return;
      const pid = Number(note.projectId);
      if (note.status === ExpenseStatus.VALIDEE || note.status === ExpenseStatus.REMBOURSEE) {
        let amount = note.totalAmount || 0;
        if (note.status === ExpenseStatus.REMBOURSEE) {
          amount = this.reimbursedAmountsByNote.get(note.id!) || amount;
        }
        const current = projectExpenseTotals.get(pid) || 0;
        projectExpenseTotals.set(pid, current + amount);
      }
    });

    // Construction des projets avec leurs métriques (basées sur tout l'historique)
    let tempProjects: ProjectWithEmployeeCount[] = this.allProjects.map(project => {
      const budgetRaw = project.budget;
      const budget = budgetRaw !== null && budgetRaw !== undefined ? budgetRaw : 0;
      const totalExpenses = projectExpenseTotals.get(project.id) || 0;
      const usage = budget > 0 ? (totalExpenses / budget) * 100 : 0;
      const remaining = budget - totalExpenses;
      // Nombre total d'employés distincts (historique complet)
      const employeesSet = new Set(
        allNotes.filter(n => Number(n.projectId) === project.id).map(n => n.employeeId)
      );
      return {
        id: project.id,
        name: project.name,
        code: project.code,
        status: project.status,
        description: project.description,
        budget,
        totalExpenses,
        remaining,
        usage,
        employeeCount: employeesSet.size
      };
    });

    // Filtrage des projets : on ne garde que ceux qui ont été actifs dans la période
    let filteredByPeriod = tempProjects.filter(p => activeProjectIds.has(p.id));

    // Appliquer les autres filtres (statut, recherche)
    if (this.statusFilter !== 'ALL') {
      filteredByPeriod = filteredByPeriod.filter(p => p.status === this.statusFilter);
    }
    if (this.searchTerm.trim()) {
      const term = this.searchTerm.toLowerCase();
      filteredByPeriod = filteredByPeriod.filter(p =>
        p.name.toLowerCase().includes(term) ||
        p.code.toLowerCase().includes(term) ||
        (p.description && p.description.toLowerCase().includes(term))
      );
    }

    filteredByPeriod.sort((a, b) => b.usage - a.usage);
    this.filteredProjects = filteredByPeriod;

    // KPI basés sur les projets filtrés (mais montants globaux)
    this.totalBudget = this.filteredProjects.reduce((sum, p) => sum + p.budget, 0);
    this.totalConsumed = this.filteredProjects.reduce((sum, p) => sum + p.totalExpenses, 0);
    this.criticalProjectsCount = this.filteredProjects.filter(p => p.usage >= this.criticalThreshold).length;

    // Graphiques par catégorie basés sur les notes de la période
    this.computeExpensesByCategory(periodNotes);
    // Graphique Budget vs Dépenses (top 6, basé sur les dépenses totales des projets filtrés)
    this.updateBudgetChart();
  }

  private computeExpensesByCategory(notes: ExpenseNote[]): void {
    this.expenseCategoryData = {};
    notes.forEach(note => {
      const lines = (note as any).expenseLines || [];
      lines.forEach((line: ExpenseLine) => {
        const catId = line.categoryId;
        if (!catId) return;
        const cat = this.categories.find(c => c.id === catId);
        const catName = cat?.name || `Catégorie ${catId}`;
        let amount = line.amount || 0;
        const key = catId.toString();
        if (!this.expenseCategoryData[key]) {
          this.expenseCategoryData[key] = { name: catName, count: 0, totalAmount: 0, average: 0, convertedAmount: 0 };
        }
        this.expenseCategoryData[key].count++;
        this.expenseCategoryData[key].totalAmount += amount;
      });
    });

    Object.keys(this.expenseCategoryData).forEach(key => {
      const data = this.expenseCategoryData[key];
      data.average = data.count ? data.totalAmount / data.count : 0;
      data.convertedAmount = this.getConvertedAmount(data.totalAmount);
    });
    this.updateCharts();
  }

  private updateCharts(): void {
    const cats = Object.values(this.expenseCategoryData);
    this.pieChartLabels = cats.map(c => c.name);
    this.pieChartData = {
      labels: this.pieChartLabels,
      datasets: [{
        data: cats.map(c => c.count),
        backgroundColor: ['#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF', '#FF9F40', '#8AC926', '#1982C4']
      }]
    };
    this.barChartLabels = cats.map(c => c.name);
    this.barChartData = {
      labels: this.barChartLabels,
      datasets: [{ data: cats.map(c => c.convertedAmount), label: `Montant (${this.currentCurrency?.symbol})`, backgroundColor: '#de511a' }]
    };
    if (this.chart) this.chart.update();
  }

  private updateBudgetChart(): void {
    // Prendre les projets filtrés (actifs dans la période) et trier par dépenses totales historiques
    const top6 = [...this.filteredProjects]
      .sort((a, b) => b.totalExpenses - a.totalExpenses)
      .slice(0, 6);

    this.budgetChartLabels = top6.map(p => p.name);

    let expensesData: number[] = [];
    if (this.selectedEmployeeForChart && this.selectedEmployeeForChart !== '') {
      // Dépenses de l'employé sur l'historique complet
      for (const project of top6) {
        const projectNotes = this.allExpenseNotes.filter(n =>
          Number(n.projectId) === project.id &&
          n.employeeId === this.selectedEmployeeForChart &&
          (n.status === ExpenseStatus.VALIDEE || n.status === ExpenseStatus.REMBOURSEE)
        );
        let total = 0;
        projectNotes.forEach(note => {
          let amount = note.totalAmount || 0;
          if (note.status === ExpenseStatus.REMBOURSEE) {
            amount = this.reimbursedAmountsByNote.get(note.id!) || amount;
          }
          total += amount;
        });
        expensesData.push(this.getConvertedAmount(total));
      }
    } else {
      expensesData = top6.map(p => this.getConvertedAmount(p.totalExpenses));
    }

    this.budgetChartData = {
      labels: this.budgetChartLabels,
      datasets: [
        { data: expensesData, label: 'Dépenses', backgroundColor: '#de511a' },
        { data: top6.map(p => this.getConvertedAmount(p.budget)), label: 'Budget', backgroundColor: '#36a2eb' }
      ]
    };
  }

  onEmployeeForChartChange(): void {
    this.updateBudgetChart();
  }

  refreshData(): void {
    this.loadAllData();
  }

  resetFilters(): void {
    this.statusFilter = 'ALL';
    this.criticalThreshold = 70;
    this.searchTerm = '';
    this.filterForm.get('range')?.setValue('week');
    this.customDateRange = { start: null, end: null };
    this.selectedDateRange = 'week';
    this.showCustomDatePicker = false;
    this.applyFilters();
  }

  showEmployeeConsumption(project: ProjectWithEmployeeCount): void {
    this.selectedProjectForEmployees = this.allProjects.find(p => p.id === project.id) || null;
    const budget = project.budget;
    const projectId = project.id;

    const projectNotes = this.allExpenseNotes.filter(n => Number(n.projectId) === projectId);
    const employeeMap = new Map<string, { total: number, count: number }>();

    projectNotes.forEach(note => {
      if (note.status === ExpenseStatus.VALIDEE || note.status === ExpenseStatus.REMBOURSEE) {
        let amount = note.totalAmount || 0;
        if (note.status === ExpenseStatus.REMBOURSEE) {
          amount = this.reimbursedAmountsByNote.get(note.id!) || amount;
        }
        const existing = employeeMap.get(note.employeeId) || { total: 0, count: 0 };
        existing.total += amount;
        existing.count += 1;
        employeeMap.set(note.employeeId, existing);
      }
    });

    this.employeeConsumptionList = Array.from(employeeMap.entries()).map(([empId, data]) => ({
      employeeId: empId,
      employeeName: this.usersMap.get(empId)?.name || empId,
      totalAmount: data.total,
      noteCount: data.count,
      percentageOfBudget: budget > 0 ? Math.round((data.total / budget) * 100) : 0
    })).sort((a, b) => b.totalAmount - a.totalAmount);

    this.showEmployeeModal = true;
  }

  closeEmployeeModal(): void {
    this.showEmployeeModal = false;
    this.selectedProjectForEmployees = null;
    this.employeeConsumptionList = [];
  }

  viewEmployeeDetails(employeeId: string): void {
    const user = this.usersMap.get(employeeId)?.user;
    if (user) {
      this.selectedUser = user;
      this.showUserDetails = true;
    }
  }

  closeUserModal(): void {
    this.showUserDetails = false;
    this.selectedUser = null;
  }

  viewProjectDetails(project: ProjectWithEmployeeCount): void {
    const fullProject = this.allProjects.find(p => p.id === project.id);
    if (fullProject) {
      this.selectedProject = fullProject;
      this.showProjectDetails = true;
    }
  }

  closeProjectDetails(): void {
    this.showProjectDetails = false;
    this.selectedProject = null;
  }

  viewProjectNotes(projectId: number): void {
    console.log('Voir notes du projet', projectId);
  }

  viewEmployeeNotes(employeeId: string, projectId?: number): void {
    console.log('Voir notes employé', employeeId, 'projet', projectId);
  }

  changeCurrency(currencyCode: string): void {
    this.currencyService.setCurrentCurrency(currencyCode);
    const userId = this.authService.getUserId();
    if (userId) this.currencyService.saveUserPreference(userId, currencyCode);
  }

  getConvertedAmount(amount: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND' || !amount) return amount;
    return this.currencyService.convertAmount(amount, 'TND', this.currentCurrency.code);
  }

  formatAmount(amount: number | null | undefined): string {
    const safeAmount = amount ?? 0;
    return this.currencyService.formatAmount(safeAmount, this.currentCurrency, 'TND');
  }

  getStatusBadgeClass(status: string): string {
    switch (status) {
      case 'ACTIF': return 'bg-success';
      case 'INACTIF': return 'bg-warning text-dark';
      case 'CLOTURE': return 'bg-secondary';
      default: return 'bg-light text-dark';
    }
  }

  getStatusLabel(status: string): string {
    switch (status) {
      case 'ACTIF': return 'Actif';
      case 'INACTIF': return 'Inactif';
      case 'CLOTURE': return 'Clôturé';
      default: return status;
    }
  }

  exportToCSV(): void {
    const headers = ['ID', 'Nom', 'Code', 'Statut', 'Budget', 'Consommé', 'Reste', 'Usage (%)', 'Employés'];
    const rows = this.filteredProjects.map(p => [
      p.id, p.name, p.code, this.getStatusLabel(p.status),
      p.budget, p.totalExpenses, p.remaining, p.usage.toFixed(1), p.employeeCount
    ]);
    const csvContent = [headers, ...rows].map(row => row.join(';')).join('\n');
    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.setAttribute('download', 'projets_budget.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // admin-project-dashboard.component.ts
exportToPDF() {
  this.loading = true;
  const element = document.querySelector('.admin-project-dashboard') as HTMLElement;
  if (!element) {
    console.error('Dashboard non trouvé');
    this.loading = false;
    return;
  }
  html2canvas(element, { scale: 2, logging: false }).then(canvas => {
    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF('p', 'mm', 'a4');
    const imgWidth = pdf.internal.pageSize.getWidth();
    const imgHeight = (canvas.height * imgWidth) / canvas.width;
    let heightLeft = imgHeight;
    let position = 0;
    pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
    heightLeft -= pdf.internal.pageSize.getHeight();
    while (heightLeft >= 0) {
      position = heightLeft - imgHeight;
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pdf.internal.pageSize.getHeight();
    }
    pdf.save('dashboard_projets.pdf');
    this.loading = false;
  }).catch(err => {
    console.error('Erreur html2canvas', err);
    this.loading = false;
  });
}
private captureChartImages(): Promise<string[]> {
  const getCanvasDataURL = (chartComponent: BaseChartDirective | undefined): Promise<string> => {
    return new Promise((resolve) => {
      const canvas = chartComponent?.chart?.canvas;
      if (canvas) {
        resolve(canvas.toDataURL('image/png'));
      } else {
        resolve('');
      }
    });
  };

  return Promise.all([
    getCanvasDataURL(this.pieChartComponent),
    getCanvasDataURL(this.barChartComponent),
    getCanvasDataURL(this.budgetChartComponent)
  ]);
}

private buildPdfDefinition(pieImage: string, barImage: string, budgetImage: string): any {
  // Définir les colonnes du tableau des projets
  const tableBody = [
    ['ID', 'Nom', 'Code', 'Statut', 'Budget', 'Consommé', 'Reste', 'Usage (%)', 'Employés']
  ];
  
  // Ajouter les lignes des projets filtrés
  this.filteredProjects.forEach(p => {
    tableBody.push([
      p.id.toString(),
      p.name,
      p.code,
      this.getStatusLabel(p.status),
      this.formatAmount(p.budget),
      this.formatAmount(p.totalExpenses),
      this.formatAmount(p.remaining),
      p.usage.toFixed(1) + '%',
      p.employeeCount.toString()
    ]);
  });

  return {
    pageOrientation: 'portrait',
    pageMargins: [40, 60, 40, 60],
    header: () => ({
      text: 'Dashboard Projets',
      style: 'header',
      margin: [40, 20, 0, 0]
    }),
    content: [
      // KPI
      {
        columns: [
          { text: `Total projets : ${this.filteredProjects.length}`, width: '*', style: 'kpi' },
          { text: `Budget total : ${this.formatAmount(this.totalBudget)} ${this.currentCurrency?.symbol}`, width: '*', style: 'kpi' },
          { text: `Consommation totale : ${this.formatAmount(this.totalConsumed)} ${this.currentCurrency?.symbol}`, width: '*', style: 'kpi' },
          { text: `Projets critiques : ${this.criticalProjectsCount}`, width: '*', style: 'kpi' }
        ],
        margin: [0, 0, 0, 20]
      },
      // Tableau des projets
      {
        table: {
          headerRows: 1,
          widths: ['auto', '*', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto'],
          body: tableBody
        },
        layout: 'lightHorizontalLines',
        margin: [0, 0, 0, 20]
      },
      // Graphiques
      {
        columns: [
          {
            stack: [
              { text: 'Dépenses par catégorie (nombre)', style: 'chartTitle' },
              { image: pieImage, width: 250, margin: [0, 10, 0, 0] }
            ],
            width: '*'
          },
          {
            stack: [
              { text: 'Dépenses par catégorie (montant)', style: 'chartTitle' },
              { image: barImage, width: 250, margin: [0, 10, 0, 0] }
            ],
            width: '*'
          }
        ],
        margin: [0, 0, 0, 20]
      },
      {
        stack: [
          { text: 'Comparaison Budget / Dépenses (Top 6 projets)', style: 'chartTitle' },
          { image: budgetImage, width: 500, alignment: 'center', margin: [0, 10, 0, 0] }
        ],
        margin: [0, 0, 0, 20]
      }
    ],
    styles: {
      header: { fontSize: 18, bold: true, alignment: 'center', margin: [0, 0, 0, 20] },
      kpi: { fontSize: 12, bold: true, alignment: 'center', color: '#de511a' },
      chartTitle: { fontSize: 14, bold: true, alignment: 'center' }
    },
    defaultStyle: { fontSize: 10 }
  };
}
// Ferme le dropdown programmatiquement
private closeExportMenu() {
  const openMenu = document.querySelector('.dropdown-menu.show');
  if (openMenu) {
    const toggle = openMenu.closest('.dropdown')?.querySelector('.dropdown-toggle');
    if (toggle) {
      (toggle as HTMLElement).click(); // simule un clic pour fermer
    }
  }
}

// Export CSV avec fermeture préalable
exportCSVWithClose(event: Event) {
  event.preventDefault();
  this.closeExportMenu();
  // Petit délai pour laisser le temps au menu de se fermer
  setTimeout(() => this.exportToCSV(), 100);
}

// Export PDF avec fermeture préalable
exportPDFWithClose(event: Event) {
  event.preventDefault();
  this.closeExportMenu();
  setTimeout(() => this.exportToPDF(), 100);
}
exportExcelWithClose(event: Event) {
  event.preventDefault();
  this.closeExportMenu();
  setTimeout(() => this.exportToExcel(), 100);
}
async exportToExcel() {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Admin Dashboard';
  workbook.created = new Date();
  const worksheet = workbook.addWorksheet('Dashboard', {
    pageSetup: { orientation: 'landscape', fitToPage: true }
  });

  // Ligne des titres KPI
  worksheet.addRow(['Total projets', 'Budget total', 'Consommation totale', 'Projets critiques']);
  const headerKpiRow = worksheet.getRow(1);
  headerKpiRow.eachCell(cell => {
    cell.font = { bold: true, size: 12, color: { argb: 'FFde511a' } };
    cell.alignment = { horizontal: 'center' };
  });

  // Ligne des valeurs KPI
  const kpiRow = worksheet.addRow([
    this.filteredProjects.length,
    `${this.formatAmount(this.totalBudget)} ${this.currentCurrency?.symbol}`,
    `${this.formatAmount(this.totalConsumed)} ${this.currentCurrency?.symbol}`,
    this.criticalProjectsCount
  ]);
  kpiRow.eachCell(cell => {
    cell.font = { bold: true, size: 14 };
    cell.alignment = { horizontal: 'center' };
  });
  worksheet.addRow([]);

  // En-têtes du tableau
  const headerRow = worksheet.addRow([
    'ID', 'Nom', 'Code', 'Statut', 'Budget', 'Consommé', 'Reste', 'Usage (%)', 'Employés'
  ]);
  headerRow.eachCell(cell => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFde511a' }
    } as ExcelJS.Fill;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' }
    };
  });

  // Remplissage des projets
  this.filteredProjects.forEach(p => {
    const usageValue = p.usage;
    
    const row = worksheet.addRow([
      p.id,
      p.name,
      p.code,
      this.getStatusLabel(p.status),
      `${this.formatAmount(p.budget)} ${this.currentCurrency?.symbol}`,
      `${this.formatAmount(p.totalExpenses)} ${this.currentCurrency?.symbol}`,
      `${this.formatAmount(p.remaining)} ${this.currentCurrency?.symbol}`,
      `${usageValue.toFixed(1)}%`,
      p.employeeCount
    ]);

    // Appliquer la couleur conditionnelle sur la cellule Usage
    const usageCell = row.getCell(8);
    if (usageValue >= 100) {
      usageCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFFC7CE' }
      } as ExcelJS.Fill;
    } else if (usageValue >= this.criticalThreshold) {
      usageCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFFEB9E' }
      } as ExcelJS.Fill;
    } else {
      usageCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFC6EFCE' }
      } as ExcelJS.Fill;
    }
    usageCell.font = { bold: true };

    // Appliquer bordures et alignement à toutes les cellules
    row.eachCell(cell => {
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
      };
    });
  });

  // Ajustement automatique des largeurs
  worksheet.columns.forEach((column, colIndex) => {
    let maxLength = 0;
    const columnNumber = colIndex + 1;
    worksheet.eachRow({ includeEmpty: true }, (row) => {
      const cell = row.getCell(columnNumber);
      const text = cell.text ? cell.text.toString() : '';
      maxLength = Math.max(maxLength, text.length);
    });
    column.width = Math.min(maxLength + 2, 30);
  });

  // Figer la première ligne
  worksheet.views = [{ state: 'frozen', ySplit: 2 }];

  // Génération et téléchargement
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.href = url;
  const date = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
  link.download = `dashboard_projets_${date}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
}