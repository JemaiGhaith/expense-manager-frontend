import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartData } from 'chart.js';

import { CategoryService } from '../../../../../services/category.service';
import { DepartmentAdminService } from '../../../../../services/department-admin.service';
import { ExpenseApiService } from '../../../../../services/expense-api.service';
import { ProjectAdminService } from '../../../../../services/project-admin.service';
import { ReimbursementService } from '../../../../../services/reimbursement.service';
import { UserApiService, UserDto } from '../../../../../services/user-api.service';
import { CurrencyService, Currency } from '../../../../../services/currency.service';
import { AuthService } from '../../../../../services/auth.service';
import { DepartmentDetailsModalComponent } from '../departments/department-details-modal/department-details-modal';
import { ProjectDetailsPopupComponent } from '../projects/project-details-popup.component';
import { UserDetailsModalComponent } from '../users/user-details-modal.component';
import { DetailsPopup } from '../../../../details-popup/details-popup';
import { Router } from '@angular/router';
import { Chatbot } from '../../../../chatbot/chatbot';

// Modals


interface CalendarEvent {
  amount: string;
  orderId: number;
  color: string;
  employeeName: string;
}

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, BaseChartDirective, UserDetailsModalComponent, DepartmentDetailsModalComponent, ProjectDetailsPopupComponent,DetailsPopup,Chatbot   ],
  templateUrl: './admin-dashboard.html',
  styleUrls: ['./admin-dashboard.scss']
})
export class AdminDashboard implements OnInit {
  loading = false;
auditPage = 1;
auditPageSize = 5;
auditTotalPages = 1;
paginatedAuditLogs: any[] = [];
// Propriétés pour le popup de détails de note
showNoteDetailsPopup = false;
selectedNoteForPopup: any = null;
  // KPI spécifiques
  pendingAdminValidation = 0;
  pendingPaymentOrders = 0;
  validationRateAdmin = 0;
  topSpendersPeriod = 'year';
  topSpendersList: { userId: string; name: string; totalAmount: number }[] = [];
  maxSpenderAmount = 0;

  // Filtres globaux
  globalYear = new Date().getFullYear();
  globalMonth = '0';
  globalWeek = 0;
  availableYears: number[] = [];
  months = [
    { value: '0', label: 'Année complète' },
    { value: '1', label: 'Janvier' }, { value: '2', label: 'Février' }, { value: '3', label: 'Mars' },
    { value: '4', label: 'Avril' }, { value: '5', label: 'Mai' }, { value: '6', label: 'Juin' },
    { value: '7', label: 'Juillet' }, { value: '8', label: 'Août' }, { value: '9', label: 'Septembre' },
    { value: '10', label: 'Octobre' }, { value: '11', label: 'Novembre' }, { value: '12', label: 'Décembre' }
  ];
  weeks: number[] = [];

  // Filtres individuels
  evolutionYear = new Date().getFullYear();
  categoryPeriod = '30d';
  deptPeriod = '30d';
  managerPeriod = '30d';

  // Filtres fraudes
  showDuplicates = true;
  showOverBudget = true;
  showAiAnomaly = true;

  // Données brutes
  allNotes: any[] = [];
  allUsers: UserDto[] = [];
  allOrders: any[] = [];
  allDepartments: any[] = [];
  allProjects: any[] = [];
  allCategories: any[] = [];
  allLinesMap: Map<number, any[]> = new Map();

  filteredNotes: any[] = [];
  filteredOrders: any[] = [];

  // Devise
  currencies: Currency[] = [];
  currentCurrency!: Currency;

  // KPI & stats
  monthlyNotes = 0;
  totalReimbursed = 0;
  validationRate = 0;
  activeEmployees = 0;
  pendingManager = 0;
  pendingAdmin = 0;
  pendingReimbursement = 0;
  paidOrders = 0;
alerts: { severity: string; message: string; type?: string; id?: number }[] = [];
  auditLogs: { date: Date; manager: string; action: string; noteId: number; comment: string }[] = [];

  // Graphiques
  monthlyChartData: ChartData<'bar'> = { labels: [], datasets: [] };
  monthlyChartOptions: ChartConfiguration<'bar'>['options'] = { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } } };
  categoryChartData: ChartData<'doughnut'> = { labels: [], datasets: [] };
  categoryChartOptions: ChartConfiguration<'doughnut'>['options'] = { responsive: true, maintainAspectRatio: false, cutout: '65%', plugins: { legend: { position: 'bottom', labels: { font: { size: 9 } } } } };
  deptChartData: ChartData<'bar'> = { labels: [], datasets: [] };
  deptChartOptions: ChartConfiguration<'bar'>['options'] = { responsive: true, maintainAspectRatio: false, indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { title: { display: true, text: 'Montant (DT)' } } } };
  fraudTrendChartData: ChartData<'line'> = { labels: [], datasets: [] };
  fraudLineOptions: ChartConfiguration<'line'>['options'] = { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'top', labels: { boxWidth: 10, font: { size: 9 } } } } };
  fraudStackChartData: ChartData<'bar'> = { labels: [], datasets: [] };
  fraudStackOptions: ChartConfiguration<'bar'>['options'] = { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'top' } }, scales: { x: { stacked: true }, y: { stacked: true } } };
  managerChartData: ChartData<'bar'> = { labels: [], datasets: [] };
  managerChartOptions: ChartConfiguration<'bar'>['options'] = { responsive: true, maintainAspectRatio: false, indexAxis: 'y', plugins: { legend: { position: 'bottom', labels: { boxWidth: 10 } } } };
  budgetChartData: ChartData<'bar'> = { labels: [], datasets: [] };
  budgetChartOptions: ChartConfiguration<'bar'>['options'] = { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'top' } } };

  // Calendrier
  calendarYear = new Date().getFullYear();
  calendarMonth = new Date().getMonth();
  weekDays = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  calendarDays: { date: Date; otherMonth: boolean; events: CalendarEvent[] }[] = [];
  validationStats: any;

  // Modals
  showUserModal = false;
  selectedUser: UserDto | null = null;
  showDepartmentModal = false;
  selectedDepartment: any = null;
  showProjectModal = false;
  selectedProject: any = null;
  selectedProjectDepartmentName = '';
  usersMap: Map<string, string> = new Map();   // Déjà présente dans votre code, mais vérifiez
   // ========== CHATBOT PROPERTIES ==========
  showChatbot = true;
  adminId: string = '';
  
  constructor(
    public expenseService: ExpenseApiService,
    private reimbursementService: ReimbursementService,
    private departmentService: DepartmentAdminService,
    private projectService: ProjectAdminService,
    private categoryService: CategoryService,
    private userApiService: UserApiService,
    private currencyService: CurrencyService,
    private authService: AuthService,
    private cdr: ChangeDetectorRef,
        private router: Router,   // ← AJOUTER

  ) {}

  ngOnInit(): void {
    this.initCurrency();
    this.generateYearOptions();
    this.generateWeeks();
    this.loadDashboard();
    this.initializeChatbot();  // ← AJOUTER CETTE LIGNE
  }

  initCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencyService.currentCurrency$.subscribe(currency => {
      this.currentCurrency = currency;
      this.refreshAllCharts();
      this.cdr.detectChanges();
    });
    const employeeId = this.authService.getEmployeeId();
    if (employeeId) this.currencyService.loadUserPreference(employeeId);
  }

  getConvertedAmount(amount: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND') return amount;
    return this.currencyService.convertAmount(amount, 'TND', this.currentCurrency.code);
  }

  generateYearOptions(): void {
    const currentYear = new Date().getFullYear();
    for (let y = currentYear - 3; y <= currentYear + 1; y++) this.availableYears.push(y);
  }

  generateWeeks(): void {
    for (let w = 1; w <= 52; w++) this.weeks.push(w);
  }

  async loadDashboard(): Promise<void> {
    this.loading = true;
    try {
      const [notes, users, orders, departments, projects, categories] = await Promise.all([
        this.expenseService.getAllExpenseNotes().toPromise(),
        this.userApiService.getAllUsers().toPromise(),
        this.reimbursementService.getAllOrders().toPromise(),
        this.departmentService.getAllDepartments().toPromise(),
        this.projectService.getAllProjects().toPromise(),
        this.categoryService.getAllCategories().toPromise()
      ]);
      this.allNotes = notes || [];
      this.allUsers = users || [];
      this.allOrders = orders || [];
      this.allDepartments = departments || [];
      this.allProjects = projects || [];
      this.allCategories = categories || [];

      await this.loadAllExpenseLines();
      this.applyGlobalFilters();
      this.updateTopSpendersList();
    } catch (err) {
      console.error(err);
    } finally {
      this.loading = false;
    }
  }

  private async loadAllExpenseLines(): Promise<void> {
    const lineRequests = this.allNotes.map(note =>
      this.expenseService.getExpenseLines(note.id).pipe(catchError(() => of([]))).toPromise()
    );
    const results = await Promise.all(lineRequests);
    results.forEach((lines, idx) => this.allLinesMap.set(this.allNotes[idx].id, lines || []));
  }

  // Gestion des filtres globaux
  onGlobalYearChange(): void { this.applyGlobalFilters(); }
  onGlobalMonthChange(): void { this.applyGlobalFilters(); }
  onGlobalWeekChange(): void { this.applyGlobalFilters(); }

  applyGlobalFilters(): void {
    let filtered = [...this.allNotes];
    filtered = filtered.filter(n => n.createdAt && new Date(n.createdAt).getFullYear() === this.globalYear);
    if (this.globalMonth !== '0') {
      const month = parseInt(this.globalMonth) - 1;
      filtered = filtered.filter(n => new Date(n.createdAt).getMonth() === month);
    }
    if (this.globalWeek > 0) {
      const weekNum = this.globalWeek;
      filtered = filtered.filter(n => this.getWeekNumber(new Date(n.createdAt)) === weekNum);
    }
    this.filteredNotes = filtered;
    this.filteredOrders = this.allOrders.filter(o => {
      if (!o.createdAt) return false;
      const d = new Date(o.createdAt);
      if (d.getFullYear() !== this.globalYear) return false;
      if (this.globalMonth !== '0' && d.getMonth() !== parseInt(this.globalMonth)-1) return false;
      if (this.globalWeek > 0 && this.getWeekNumber(d) !== this.globalWeek) return false;
      return true;
    });
    this.buildDashboard();
  }

  private getWeekNumber(date: Date): number {
    const d = new Date(date);
    d.setHours(0,0,0,0);
    d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
    const week1 = new Date(d.getFullYear(), 0, 4);
    return 1 + Math.round(((d.getTime() - week1.getTime()) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
  }

  buildDashboard(): void {
    this.calculateKpis();
    this.buildWorkflow();
    this.buildValidationStats();
    this.updateEvolutionChart();
    this.updateCategoryChart();
    this.updateDepartmentsChart();
    this.updateFraudTrendChart();
    this.updateFraudStackChart();
    this.updateManagerChart();
    this.updateBudgetChart();
    this.buildAlerts();
    this.buildAuditLogs();
    this.buildCalendar();
    this.pendingAdminValidation = this.filteredNotes.filter(n => n.status === 'VALIDEE').length;
    this.pendingPaymentOrders = this.filteredOrders.filter(o => o.status === 'EN_ATTENTE').length;
    this.validationRateAdmin = this.validationStats?.admin?.rate ?? 0;
    this.updateGaugeChart();
    this.updateTopSpendersList();
  }

 calculateKpis(): void {
    this.monthlyNotes = this.filteredNotes.length;
    
    // ✅ NOUVEAU : Calculer le total des reimbursedAmount des notes REMBOURSEE
    this.totalReimbursed = this.filteredNotes
        .filter(n => n.status === 'REMBOURSEE')
        .reduce((sum, n) => sum + (n.reimbursedAmount || 0), 0);
    
    const validated = this.filteredNotes.filter(n => n.status === 'VALIDEE').length;
    const refused = this.filteredNotes.filter(n => n.status === 'REFUSEE').length;
    this.validationRate = (validated+refused) ? Math.round((validated/(validated+refused))*100) : 0;
    const activeSet = new Set(this.filteredNotes.map(n => n.employeeId));
    this.activeEmployees = activeSet.size;
}

  buildWorkflow(): void {
    this.pendingManager = this.filteredNotes.filter(n => n.status === 'EN_ATTENTE').length;
    this.pendingAdmin = this.filteredNotes.filter(n => n.status === 'VALIDEE').length;
    this.pendingReimbursement = this.filteredOrders.filter(o => o.status === 'EN_ATTENTE').length;
    this.paidOrders = this.filteredOrders.filter(o => o.status === 'PAYE').length;
  }

  buildValidationStats(): void {
    const adminDecisions = this.filteredNotes.filter(n => n.status === 'VALIDEE' || n.status === 'REFUSEE');
    const adminValidated = adminDecisions.filter(d => d.status === 'VALIDEE').length;
    const adminRejected = adminDecisions.filter(d => d.status === 'REFUSEE').length;
    const adminTotal = adminValidated + adminRejected;
    const adminRate = adminTotal ? Math.round((adminValidated / adminTotal) * 100) : 0;
    this.validationStats = { manager: { validated: 0, rejected: 0, rate: 0 }, admin: { validated: adminValidated, rejected: adminRejected, rate: adminRate } };
  }

  updateEvolutionChart(): void {
    const months = ['Jan','Fév','Mar','Avr','Mai','Juin','Juil','Aoû','Sep','Oct','Nov','Déc'];
    const submitted = new Array(12).fill(0);
    const reimbursed = new Array(12).fill(0);
    const yearNotes = this.allNotes.filter(n => n.createdAt && new Date(n.createdAt).getFullYear() === this.evolutionYear);
    const yearOrders = this.allOrders.filter(o => o.createdAt && o.status === 'PAYE' && new Date(o.createdAt).getFullYear() === this.evolutionYear);
    yearNotes.forEach(n => { const m = new Date(n.createdAt).getMonth(); submitted[m] += n.totalAmount||0; });
    yearOrders.forEach(o => { const m = new Date(o.createdAt).getMonth(); reimbursed[m] += o.totalAmount||0; });
    this.monthlyChartData = {
      labels: months,
      datasets: [
        { label: 'Soumis', data: submitted.map(v => this.getConvertedAmount(v)), backgroundColor: '#3b82f6' },
        { label: 'Remboursés', data: reimbursed.map(v => this.getConvertedAmount(v)), backgroundColor: '#10b981' }
      ]
    };
  }

  updateCategoryChart(): void {
    const startDate = this.getPeriodStartDate(this.categoryPeriod);
    const relevantNotes = this.allNotes.filter(n => n.createdAt && new Date(n.createdAt) >= startDate);
    const catAmount = new Map<number, number>();
    for (const note of relevantNotes) {
      const lines = this.allLinesMap.get(note.id) || [];
      lines.forEach(line => {
        if (line.categoryId) catAmount.set(line.categoryId, (catAmount.get(line.categoryId)||0) + (line.amount||0));
      });
    }
    const sorted = Array.from(catAmount.entries()).map(([id, amt]) => ({ name: this.getCategoryName(id), amount: this.getConvertedAmount(amt) })).sort((a,b) => b.amount - a.amount).slice(0,5);
    this.categoryChartData = { labels: sorted.map(c => c.name), datasets: [{ data: sorted.map(c => c.amount) }] };
  }

 updateDepartmentsChart(): void {
    const startDate = this.getPeriodStartDate(this.deptPeriod);
    
    // Filtrer les notes remboursées dans la période
    const reimbursedNotes = this.allNotes.filter(n => {
        if (n.status !== 'REMBOURSEE') return false;
        if (!n.createdAt) return false;
        return new Date(n.createdAt) >= startDate;
    });
    
    // Map pour stocker le montant total remboursé par département (utiliser reimbursedAmount)
    const deptMap = new Map<number, { name: string; amount: number }>();
    
    for (const note of reimbursedNotes) {
        const user = this.allUsers.find(u => u.id === note.employeeId);
        let deptId: number | null = user?.departmentId ? +user.departmentId : 
                                    (user?.attributes?.departmentId ? +user.attributes.departmentId[0] : null);
        if (deptId) {
            const existing = deptMap.get(deptId);
            // Utiliser note.reimbursedAmount au lieu de note.totalAmount
            const reimbursedAmt = note.reimbursedAmount || 0;
            if (existing) {
                existing.amount += reimbursedAmt;
                deptMap.set(deptId, existing);
            } else {
                deptMap.set(deptId, { 
                    name: this.getDepartmentName(deptId), 
                    amount: reimbursedAmt
                });
            }
        }
    }
    
    // Trier par montant remboursé décroissant et prendre les 6 premiers
    const sorted = Array.from(deptMap.values())
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 6);
    
    this.deptChartData = { 
        labels: sorted.map(d => d.name), 
        datasets: [{ 
            data: sorted.map(d => this.getConvertedAmount(d.amount)), 
            backgroundColor: '#f59e0b', 
            label: `Montant remboursé (${this.currentCurrency?.symbol || 'TND'})` 
        }] 
    };
}

  updateFraudTrendChart(): void {
    const months = ['Jan','Fév','Mar','Avr','Mai','Juin','Juil','Aoû','Sep','Oct','Nov','Déc'];
    const duplicates = new Array(12).fill(0);
    const overBudget = new Array(12).fill(0);
    const aiAnomaly = new Array(12).fill(0);
    const notesYear = this.allNotes.filter(n => n.createdAt && new Date(n.createdAt).getFullYear() === this.globalYear);
    for (const note of notesYear) {
      const lines = this.allLinesMap.get(note.id) || [];
      const month = new Date(note.createdAt).getMonth();
      lines.forEach(line => {
        if (this.showDuplicates && line.duplicateDetected) duplicates[month]++;
        if (this.showOverBudget) {
          const cat = this.allCategories.find(c => c.id === line.categoryId);
          if (cat?.plafond && line.amount > cat.plafond) overBudget[month]++;
        }
        if (this.showAiAnomaly && line.isAnomalyDepense === true) aiAnomaly[month]++;
      });
    }
    const datasets = [];
    if (this.showDuplicates) datasets.push({ label: 'Doublons', data: duplicates, borderColor: '#ef4444', fill: false, tension: 0.3 });
    if (this.showOverBudget) datasets.push({ label: 'Dépassement budget', data: overBudget, borderColor: '#f59e0b', fill: false, tension: 0.3 });
    if (this.showAiAnomaly) datasets.push({ label: 'Anomalies IA', data: aiAnomaly, borderColor: '#8b5cf6', fill: false, tension: 0.3 });
    this.fraudTrendChartData = { labels: months, datasets };
  }

  updateFraudStackChart(): void {
    const fraudTypes = { duplicates: 0, overPlafond: 0 };
    for (const note of this.filteredNotes) {
      const lines = this.allLinesMap.get(note.id) || [];
      lines.forEach(line => {
        if (line.duplicateDetected) fraudTypes.duplicates++;
        const cat = this.allCategories.find(c => c.id === line.categoryId);
        if (cat?.plafond && line.amount > cat.plafond) fraudTypes.overPlafond++;
      });
    }
    this.fraudStackChartData = {
      labels: ['Anomalies'],
      datasets: [
        { label: 'Doublons', data: [fraudTypes.duplicates], backgroundColor: '#ef4444', stack: 'a' },
        { label: 'Hors plafond', data: [fraudTypes.overPlafond], backgroundColor: '#f59e0b', stack: 'a' }
      ]
    };
  }

  updateManagerChart(): void {
    const startDate = this.getPeriodStartDate(this.managerPeriod);
    const relevantNotes = this.allNotes.filter(n => n.decidedAt && new Date(n.decidedAt) >= startDate && n.decidedBy?.startsWith('M:'));
    const managerStats = new Map<string, { approved: number; refused: number }>();
    for (const note of relevantNotes) {
      const managerId = note.decidedBy.substring(2);
      const user = this.allUsers.find(u => u.id === managerId);
      const name = user ? `${user.firstName} ${user.lastName}` : managerId;
      const stat = managerStats.get(name) || { approved: 0, refused: 0 };
      if (note.status === 'VALIDEE') stat.approved++;
      else if (note.status === 'REFUSEE') stat.refused++;
      managerStats.set(name, stat);
    }
    const sorted = Array.from(managerStats.entries()).map(([name, stats]) => ({
      name, approvalRate: stats.approved+stats.refused ? Math.round((stats.approved/(stats.approved+stats.refused))*100) : 0,
      refusalRate: stats.approved+stats.refused ? Math.round((stats.refused/(stats.approved+stats.refused))*100) : 0
    })).sort((a,b) => b.approvalRate - a.approvalRate).slice(0,6);
    this.managerChartData = {
      labels: sorted.map(m => m.name),
      datasets: [
        { label: 'Acceptation (%)', data: sorted.map(m => m.approvalRate), backgroundColor: '#10b981' },
        { label: 'Refus (%)', data: sorted.map(m => m.refusalRate), backgroundColor: '#ef4444' }
      ]
    };
  }

updateBudgetChart(): void {
    // Récupérer tous les projets avec budget > 0
    const projectsWithBudget = this.allProjects.filter(p => p.budget && p.budget > 0);
    
    // Calculer les montants remboursés par projet
    const projectReimbursedMap = new Map<number, number>();
    
    // Parcourir toutes les notes remboursées
    for (const note of this.allNotes) {
        if (note.status === 'REMBOURSEE' && note.reimbursedAmount && note.reimbursedAmount > 0) {
            const projectId = note.projectId;
            const current = projectReimbursedMap.get(projectId) || 0;
            projectReimbursedMap.set(projectId, current + note.reimbursedAmount);
        }
    }
    
    // Construire les données pour TOUS les projets avec budget
    const projectData = projectsWithBudget
        .map(project => ({
            name: project.name,
            budget: project.budget,
            reimbursed: projectReimbursedMap.get(project.id) || 0
        }))
        .filter(p => p.budget > 0 || p.reimbursed > 0)
        .sort((a, b) => b.budget - a.budget);
    // ❌ SUPPRESSION DE .slice(0, 6)
    
    this.budgetChartData = {
        labels: projectData.map(p => p.name.length > 15 ? p.name.slice(0,12) + '…' : p.name),
        datasets: [
            { 
                label: 'Budget alloué', 
                data: projectData.map(p => this.getConvertedAmount(p.budget)), 
                backgroundColor: '#3e7acd' 
            },
            { 
                label: 'Montant remboursé', 
                data: projectData.map(p => this.getConvertedAmount(p.reimbursed)), 
                backgroundColor: '#ef4444' 
            }
        ]
    };
}

 /* buildAlerts(): void {
    this.alerts = [];
    for (const cat of this.allCategories) if (!cat.fields?.length) this.alerts.push({ severity: 'warning', message: `Catégorie "${cat.name}" sans champ dynamique` });
    for (const proj of this.allProjects) if (!proj.budget || proj.budget <= 0) this.alerts.push({ severity: 'danger', message: `Projet "${proj.name}" sans budget` });
    if (!this.alerts.length) this.alerts.push({ severity: 'info', message: 'Toutes les configurations sont à jour' });
  }*/
buildAlerts(): void {
    this.alerts = [];
    for (const cat of this.allCategories) {
        if (!cat.fields?.length) {
            this.alerts.push({ 
                severity: 'warning', 
                message: `Catégorie "${cat.name}" sans champ dynamique`,
                type: 'category',
                id: cat.id
            });
        }
    }
    for (const proj of this.allProjects) {
        if (!proj.budget || proj.budget <= 0) {
            this.alerts.push({ 
                severity: 'danger', 
                message: `Projet "${proj.name}" sans budget`,
                type: 'project',
                id: proj.id
            });
        }
    }
    if (!this.alerts.length) {
        this.alerts.push({ 
            severity: 'info', 
            message: 'Toutes les configurations sont à jour',
            type: 'info'
        });
    }
}
onAlertClick(alert: any): void {
    if (alert.type === 'project' && alert.id) {
        this.router.navigate(['/dashboard/projects'], { 
            queryParams: { highlight: alert.id } 
        });
    } else if (alert.type === 'category') {
        this.router.navigate(['/dashboard/categories']);
    }
}
  buildAuditLogs(): void {
    const logs: any[] = [];
    for (const note of this.allNotes) {
      if (note.decidedAt && note.decidedBy?.startsWith('M:')) {
        const managerId = note.decidedBy.substring(2);
        const manager = this.allUsers.find(u => u.id === managerId);
        logs.push({
          date: new Date(note.decidedAt),
          manager: manager ? `${manager.firstName} ${manager.lastName}` : managerId,
          action: note.status === 'VALIDEE' ? 'Validation' : 'Refus',
          noteId: note.id,
          comment: note.decisionComment || '-'
        });
      }
    }
    this.auditLogs = logs.sort((a,b) => b.date.getTime() - a.date.getTime()).slice(0,8);
      this.updateAuditPagination();

  }

  buildCalendar(): void {
    const firstDayOfMonth = new Date(this.calendarYear, this.calendarMonth, 1);
    const startDay = (firstDayOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(this.calendarYear, this.calendarMonth + 1, 0).getDate();
    const prevMonthDays = new Date(this.calendarYear, this.calendarMonth, 0).getDate();
    const eventsMap = new Map<string, CalendarEvent[]>();
    for (const order of this.filteredOrders) {
      const date = order.paymentDate ? new Date(order.paymentDate) : new Date(order.createdAt);
      if (date.getFullYear() === this.calendarYear && date.getMonth() === this.calendarMonth) {
        const key = date.getDate().toString();
        const amount = `${this.getConvertedAmount(order.totalAmount).toFixed(0)} ${this.currentCurrency?.symbol}`;
        const color = order.status === 'PAYE' ? '#10b981' : '#f59e0b';
        let employeeName = '';
        if (order.expenseNoteId) {
          const note = this.allNotes.find(n => n.id === order.expenseNoteId);
          if (note && note.employeeId) {
            const user = this.allUsers.find(u => u.id === note.employeeId);
            employeeName = user ? `${user.firstName} ${user.lastName}` : note.employeeId;
          }
        }
        if (!eventsMap.has(key)) eventsMap.set(key, []);
        eventsMap.get(key)!.push({ amount, orderId: order.id, color, employeeName });
      }
    }
    this.calendarDays = [];
    for (let i = 0; i < startDay; i++) {
      this.calendarDays.push({ date: new Date(this.calendarYear, this.calendarMonth - 1, prevMonthDays - startDay + i + 1), otherMonth: true, events: [] });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      this.calendarDays.push({ date: new Date(this.calendarYear, this.calendarMonth, d), otherMonth: false, events: eventsMap.get(d.toString()) || [] });
    }
    const remaining = 42 - this.calendarDays.length;
    for (let i = 1; i <= remaining; i++) {
      this.calendarDays.push({ date: new Date(this.calendarYear, this.calendarMonth + 1, i), otherMonth: true, events: [] });
    }
  }

  prevMonth(): void {
    if (this.calendarMonth === 0) { this.calendarMonth = 11; this.calendarYear--; }
    else this.calendarMonth--;
    this.buildCalendar();
  }

  nextMonth(): void {
    if (this.calendarMonth === 11) { this.calendarMonth = 0; this.calendarYear++; }
    else this.calendarMonth++;
    this.buildCalendar();
  }

  private getPeriodStartDate(period: string): Date {
    const now = new Date();
    if (period === '30d') return new Date(now.setDate(now.getDate() - 30));
    if (period === '90d') return new Date(now.setDate(now.getDate() - 90));
    return new Date(now.getFullYear(), 0, 1);
  }

  private getCategoryName(id: number): string { return this.allCategories.find(c => c.id === id)?.name || `Catégorie ${id}`; }
  private getDepartmentName(id: number): string { return this.allDepartments.find(d => d.id === id)?.name || `Département ${id}`; }

  private refreshAllCharts(): void {
    this.updateEvolutionChart();
    this.updateCategoryChart();
    this.updateDepartmentsChart();
    this.updateFraudTrendChart();
    this.updateFraudStackChart();
    this.updateManagerChart();
    this.updateBudgetChart();
    this.buildCalendar();
  }

 updateTopSpendersList(): void {
    const startDate = this.getPeriodStartDate(this.topSpendersPeriod);
    
    // Filtrer les notes remboursées dans la période
    const reimbursedNotes = this.allNotes.filter(n => {
        if (n.status !== 'REMBOURSEE') return false;
        if (!n.createdAt) return false;
        return new Date(n.createdAt) >= startDate;
    });
    
    // Accumuler par employé la somme des reimbursedAmount
    const employeeMap = new Map<string, { name: string; totalAmount: number }>();
    
    for (const note of reimbursedNotes) {
        const employeeId = note.employeeId;
        const reimbursedAmt = note.reimbursedAmount || 0;
        
        const current = employeeMap.get(employeeId) || { name: '', totalAmount: 0 };
        if (!current.name) {
            const user = this.allUsers.find(u => u.id === employeeId);
            current.name = user ? `${user.firstName} ${user.lastName}`.trim() : employeeId;
        }
        current.totalAmount += reimbursedAmt;
        employeeMap.set(employeeId, current);
    }
    
    // Trier par total remboursé (décroissant) et garder les 5 premiers
    const top = Array.from(employeeMap.entries())
        .map(([userId, data]) => ({ userId, name: data.name, totalAmount: data.totalAmount }))
        .sort((a, b) => b.totalAmount - a.totalAmount)
        .slice(0, 5);
    
    this.topSpendersList = top;
    this.maxSpenderAmount = top.length ? Math.max(...top.map(e => e.totalAmount)) : 0;
}

  updateGaugeChart(): void {
    const decisions = this.filteredNotes.filter(n => n.status === 'VALIDEE' || n.status === 'REFUSEE');
    const validated = decisions.filter(d => d.status === 'VALIDEE').length;
    const refused = decisions.filter(d => d.status === 'REFUSEE').length;
    const total = validated + refused;
    const rate = total > 0 ? Math.round((validated / total) * 100) : 0;
    const valueEl = document.getElementById('gauge-value');
    if (valueEl) valueEl.textContent = `${rate}%`;
    const circumference = 251.2;
    const dash = (rate / 100) * circumference;
    const progressPath = document.getElementById('gauge-progress');
    if (progressPath) progressPath.setAttribute('stroke-dasharray', `${dash} ${circumference}`);
    const needle = document.getElementById('gauge-needle');
    if (needle) {
      const angle = -90 + (rate / 100) * 180;
      needle.setAttribute('transform', `rotate(${angle} 100 100)`);
    }
  }

  // ========== GESTION DES MODALS ==========
 
  closeUserModal(): void { this.showUserModal = false; this.selectedUser = null; }

  openDepartmentDetails(departmentId: number): void {
    if (!departmentId) return;
    const dept = this.allDepartments.find(d => d.id === departmentId);
    if (dept) { this.selectedDepartment = dept; this.showDepartmentModal = true; }
    else { this.departmentService.getDepartmentById(departmentId).subscribe(d => { this.selectedDepartment = d; this.showDepartmentModal = true; }); }
  }
  closeDepartmentModal(): void { this.showDepartmentModal = false; this.selectedDepartment = null; }

    closeProjectModal(): void { this.showProjectModal = false; this.selectedProject = null; }


  openProjectDetails(projectId: number): void {
    if (!projectId) return;
    const proj = this.allProjects.find(p => p.id === projectId);
    if (proj) {
      this.selectedProject = proj;
      const dept = this.allDepartments.find(d => d.id === proj.departmentId);
      this.selectedProjectDepartmentName = dept ? dept.name : '';
      this.showProjectModal = true;
    } else {
      this.projectService.getProjectById(projectId).subscribe(p => {
        this.selectedProject = p;
        const dept = this.allDepartments.find(d => d.id === p.departmentId);
        this.selectedProjectDepartmentName = dept ? dept.name : '';
        this.showProjectModal = true;
      });
    }
  }
 // Remplacer les méthodes existantes par celles-ci

openDepartmentDetailsByName(label: unknown): void {
  const name = label as string;
  if (!name) return;
  const dept = this.allDepartments.find(d => d.name === name);
  if (dept) this.openDepartmentDetails(dept.id);
}

openManagerDetailsByName(label: unknown): void {
  const name = label as string;
  if (!name) return;
  const user = this.allUsers.find(u => `${u.firstName} ${u.lastName}`.trim() === name);
  if (user && user.id) this.openUserDetails(user.id);
}

openProjectDetailsByName(label: unknown): void {
  const name = label as string;
  if (!name) return;
  const proj = this.allProjects.find(p => name.startsWith(p.name) || p.name.startsWith(name));
  if (proj) this.openProjectDetails(proj.id);
}

// Dans openUserDetails, ajoutez une vérification
openUserDetails(userId: string): void {
  if (!userId) return;
  const user = this.allUsers.find(u => u.id === userId);
  if (user) {
    this.selectedUser = user;
    this.showUserModal = true;
  } else {
    this.userApiService.getUserById(userId).subscribe(u => {
      this.selectedUser = u;
      this.showUserModal = true;
    });
  }
}
  openPaymentPdf(orderId: number): void {
    this.reimbursementService.openPdf(orderId).catch(console.error);
  }

  exportPdf(): void { alert('Export PDF à implémenter'); }
  exportExcel(): void { alert('Export Excel à implémenter'); }
  exportCsv(): void { alert('Export CSV à implémenter'); }



  ngAfterViewInit(): void {
    // Attendre que les données soient chargées
    const checkData = setInterval(() => {
        if (!this.loading && this.filteredNotes.length > 0) {
            clearInterval(checkData);
            this.updateGaugeChart();
        }
    }, 100);
}

onDepartmentChartClick(event: any): void {
    // event.active[] contient les éléments cliqués
    if (event.active && event.active.length > 0) {
        const datasetIndex = event.active[0].datasetIndex;
        const index = event.active[0].index;
        const label = this.deptChartData.labels?.[index];
        if (label) {
            this.openDepartmentDetailsByName(label);
        }
    }
}

onManagerChartClick(event: any): void {
    if (event.active && event.active.length > 0) {
        const index = event.active[0].index;
        const label = this.managerChartData.labels?.[index];
        if (label) {
            this.openManagerDetailsByName(label);
        }
    }
}

onProjectChartClick(event: any): void {
    if (event.active && event.active.length > 0) {
        const index = event.active[0].index;
        const label = this.budgetChartData.labels?.[index];
        if (label) {
            this.openProjectDetailsByName(label);
        }
    }
}
updateAuditPagination(): void {
  const start = (this.auditPage - 1) * this.auditPageSize;
  const end = start + this.auditPageSize;
  this.paginatedAuditLogs = this.auditLogs.slice(start, end);
  this.auditTotalPages = Math.ceil(this.auditLogs.length / this.auditPageSize) || 1;
}

// Changer de page
goToAuditPage(page: number): void {
  if (page < 1 || page > this.auditTotalPages) return;
  this.auditPage = page;
  this.updateAuditPagination();
}
openNoteDetails(noteId: number): void {
    // Chercher la note dans allNotes ou filteredNotes
    const note = this.allNotes.find(n => n.id === noteId);
    if (note) {
        // Récupérer le nom de l'employé (si pas déjà dans note)
        const employeeName = this.getEmployeeName(note.employeeId);
        note.employeeName = employeeName;
        this.selectedNoteForPopup = note;
        this.showNoteDetailsPopup = true;
    } else {
        // Si non trouvée, charger depuis l'API
        this.expenseService.getExpenseNoteById(noteId).subscribe({
            next: (note) => {
                note.employeeName = this.getEmployeeName(note.employeeId);
                this.selectedNoteForPopup = note;
                this.showNoteDetailsPopup = true;
            },
            error: (err) => console.error('Erreur chargement note', err)
        });
    }
}
closeNoteDetailsPopup(): void {
    this.showNoteDetailsPopup = false;
    this.selectedNoteForPopup = null;
}
get projects(): any[] {
    return this.allProjects;
}
get usersMapObj(): Record<string, string> {
    const obj: Record<string, string> = {};
    this.usersMap.forEach((value, key) => {
        obj[key] = value;
    });
    return obj;
}
getEmployeeName(employeeId: string): string {
    return this.usersMap.get(employeeId) || employeeId;
}
 // ========== CHATBOT METHODS ==========
  onChatMessageSent(message: any): void {
    console.log('📨 Message envoyé au chatbot:', message);
    // Optionnel: Recharger certaines données après interaction chatbot
    if (message && message.type === 'ACTION_COMPLETED') {
      this.loadDashboard(); // Recharger le dashboard après action du chatbot
    }
  }
  
  onChatbotClosed(): void {
    console.log('🚪 Chatbot fermé');
    // Optionnel: Sauvegarder l'état de fermeture dans localStorage
    localStorage.setItem('chatbot_last_closed', new Date().toISOString());
  }
  
  // ========== INITIALISATION CHATBOT ==========
  private initializeChatbot(): void {
    // Récupérer l'ID de l'admin connecté
    this.adminId = this.authService.getEmployeeId() || 'admin_unknown';
    
    // Optionnel: Vérifier si le chatbot doit être automatiquement ouvert
    const lastClosed = localStorage.getItem('chatbot_last_closed');
    if (lastClosed) {
      const hoursSinceClosed = (Date.now() - new Date(lastClosed).getTime()) / (1000 * 3600);
      // Réouvrir automatiquement si plus de 24h
      if (hoursSinceClosed > 24) {
        this.showChatbot = true;
      }
    }
  }
}