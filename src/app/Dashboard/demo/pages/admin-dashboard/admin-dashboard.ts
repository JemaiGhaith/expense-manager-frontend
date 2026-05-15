import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { forkJoin } from 'rxjs';
import { BaseChartDirective } from 'ng2-charts';
import {
  ChartConfiguration,
  ChartData,
  ChartType
} from 'chart.js';

import { CategoryService } from '../../../../../services/category.service';
import { DepartmentAdminService } from '../../../../../services/department-admin.service';
import { ExpenseApiService } from '../../../../../services/expense-api.service';
import { ProjectAdminService } from '../../../../../services/project-admin.service';
import { ReimbursementService } from '../../../../../services/reimbursement.service';
import { UserApiService } from '../../../../../services/user-api.service';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, BaseChartDirective],
  templateUrl: './admin-dashboard.html',
  styleUrls: ['./admin-dashboard.scss']
})
export class AdminDashboard implements OnInit {

  loading = true;

  allNotes: any[] = [];
  allUsers: any[] = [];
  allOrders: any[] = [];
  allDepartments: any[] = [];
  allProjects: any[] = [];
  allCategories: any[] = [];

  monthlyNotes = 0;
  totalReimbursed = 0;
  validationRate = 0;
  activeEmployees = 0;

  pendingManager = 0;
  pendingAdmin = 0;
  pendingReimbursement = 0;
  paidOrders = 0;

  suspiciousDuplicates = 0;
  plafondExceeded = 0;
  missingReceipts = 0;
  riskyUsers = 0;

  departmentRanking: any[] = [];
  managerPerformance: any[] = [];
  alerts: any[] = [];
  auditLogs: any[] = [];
  reimbursementCalendar: any[] = [];

  monthlyChartLabels = [
    'Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin',
    'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'
  ];

  monthlyChartData: ChartData<'line'> = {
    labels: this.monthlyChartLabels,
    datasets: []
  };

  monthlyChartOptions: ChartConfiguration<'line'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom'
      }
    }
  };

monthlyChartType: 'line' = 'line';
  categoryChartData: ChartData<'doughnut'> = {
    labels: [],
    datasets: []
  };

  categoryChartType: ChartType = 'doughnut';

  constructor(
    private expenseService: ExpenseApiService,
    private reimbursementService: ReimbursementService,
    private departmentService: DepartmentAdminService,
    private projectService: ProjectAdminService,
    private categoryService: CategoryService,
    private userApiService: UserApiService
  ) {}

  ngOnInit(): void {
    this.loadDashboard();
  }

  loadDashboard(): void {

    this.loading = true;

    forkJoin({
      notes: this.expenseService.getAllExpenseNotes(),
      users: this.userApiService.getAllUsers(),
      orders: this.reimbursementService.getAllOrders(),
      departments: this.departmentService.getAllDepartments(),
      projects: this.projectService.getAllProjects(),
      categories: this.categoryService.getAllCategories()
    }).subscribe({

      next: (res: any) => {

        console.log('✅ DASHBOARD DATA', res);

        this.allNotes = res.notes || [];
        this.allUsers = res.users || [];
        this.allOrders = res.orders || [];
        this.allDepartments = res.departments || [];
        this.allProjects = res.projects || [];
        this.allCategories = res.categories || [];

        this.buildDashboard();

        this.loading = false;
      },

      error: (err) => {
        console.error('❌ Dashboard error', err);
        this.loading = false;
      }
    });
  }

  buildDashboard(): void {

    this.calculateKpis();
    this.buildWorkflow();
    this.buildMonthlyChart();
    this.buildDepartments();
    this.buildCategories();
    this.buildFraudDetection();
    this.buildManagerPerformance();
    this.buildAlerts();
    this.buildAuditLogs();
    this.buildCalendar();
  }

  calculateKpis(): void {

    const currentMonth = new Date().getMonth();

    this.monthlyNotes = this.allNotes.filter((n: any) => {

      if (!n.createdAt) return false;

      return new Date(n.createdAt).getMonth() === currentMonth;

    }).length;

    this.totalReimbursed = this.allOrders
      .filter((o: any) => o.status === 'PAYE')
      .reduce((sum: number, o: any) => sum + (o.totalAmount || 0), 0);

    const validated = this.allNotes.filter((n: any) =>
      n.status === 'VALIDEE' || n.status === 'REMBOURSEE'
    ).length;

    this.validationRate = this.allNotes.length
      ? Math.round((validated / this.allNotes.length) * 100)
      : 0;

    this.activeEmployees = this.allUsers.filter(
      (u: any) => u.enabled === true
    ).length;
  }

  buildWorkflow(): void {

    this.pendingManager = this.allNotes.filter(
      (n: any) => n.status === 'EN_ATTENTE'
    ).length;

    this.pendingAdmin = this.allNotes.filter(
      (n: any) => n.status === 'VALIDEE'
    ).length;

    this.pendingReimbursement = this.allOrders.filter(
      (o: any) => o.status === 'EN_ATTENTE'
    ).length;

    this.paidOrders = this.allOrders.filter(
      (o: any) => o.status === 'PAYE'
    ).length;
  }

  buildMonthlyChart(): void {

    const submitted = new Array(12).fill(0);
    const reimbursed = new Array(12).fill(0);

    this.allNotes.forEach((note: any) => {

      if (!note.createdAt) return;

      const month = new Date(note.createdAt).getMonth();

      submitted[month] += note.totalAmount || 0;
    });

    this.allOrders.forEach((order: any) => {

      if (!order.createdAt) return;

      const month = new Date(order.createdAt).getMonth();

      reimbursed[month] += order.totalAmount || 0;
    });

    this.monthlyChartData = {
      labels: this.monthlyChartLabels,
      datasets: [
        {
          data: submitted,
          label: 'Soumis',
          borderColor: '#4F46E5',
          backgroundColor: 'rgba(79,70,229,0.08)',
          tension: 0.4,
          fill: true
        },
        {
          data: reimbursed,
          label: 'Remboursés',
          borderColor: '#10B981',
          backgroundColor: 'rgba(16,185,129,0.08)',
          tension: 0.4,
          fill: true
        }
      ]
    };
  }

  buildDepartments(): void {

    this.departmentRanking = this.allDepartments.map((dep: any) => {

      const depUsers = this.allUsers.filter((u: any) => {

        const depId =
          u.departmentId ||
          u.department?.id ||
          u.attributes?.departmentId?.[0];

        return Number(depId) === dep.id;
      });

      const userIds = depUsers.map((u: any) => u.id);

      const notes = this.allNotes.filter((n: any) =>
        userIds.includes(n.employeeId)
      );

      return {
        department: dep.name,
        totalNotes: notes.length,
        totalAmount: notes.reduce(
          (sum: number, n: any) => sum + (n.totalAmount || 0),
          0
        )
      };

    }).sort((a: any, b: any) => b.totalAmount - a.totalAmount);
  }

  buildCategories(): void {

    const stats: any = {};

    this.allNotes.forEach((note: any) => {

      if (!note.expenseLines) return;

      note.expenseLines.forEach((line: any) => {

        const category = this.allCategories.find(
          (c: any) => c.id === line.categoryId
        );

        const name = category?.name || 'Divers';

        if (!stats[name]) {
          stats[name] = 0;
        }

        stats[name]++;
      });
    });

    this.categoryChartData = {
      labels: Object.keys(stats),
      datasets: [
        {
          data: Object.values(stats),
          backgroundColor: [
            '#4F46E5',
            '#06B6D4',
            '#10B981',
            '#F59E0B',
            '#EF4444'
          ]
        }
      ]
    };
  }

  buildFraudDetection(): void {

    this.suspiciousDuplicates = 0;
    this.plafondExceeded = 0;
    this.missingReceipts = 0;

    const riskyEmployees = new Set();

    this.allNotes.forEach((note: any) => {

      if (!note.expenseLines) return;

      note.expenseLines.forEach((line: any) => {

        if (!line.justificatifPath) {
          this.missingReceipts++;
        }

        if (line.duplicateDetected === true) {
          this.suspiciousDuplicates++;
        }

        const category = this.allCategories.find(
          (c: any) => c.id === line.categoryId
        );

        if (
          category?.plafond &&
          line.amount > category.plafond
        ) {
          this.plafondExceeded++;
        }

        if (line.validationValid === false) {
          riskyEmployees.add(note.employeeId);
        }
      });
    });

    this.riskyUsers = riskyEmployees.size;
  }

  buildManagerPerformance(): void {

    const managers = this.allUsers.filter((u: any) =>
      u.roles?.includes('MANAGER')
    );

    this.managerPerformance = managers.map((manager: any) => {

      const notes = this.allNotes.filter(
        (n: any) => n.managerId === manager.id
      );

      const approved = notes.filter(
        (n: any) => n.status === 'VALIDEE'
      ).length;

      const refused = notes.filter(
        (n: any) => n.status === 'REFUSEE'
      ).length;

      const total = notes.length || 1;

      return {
        manager: `${manager.firstName} ${manager.lastName}`,
        approved,
        refused,
        approvalRate: Math.round((approved / total) * 100),
        refusalRate: Math.round((refused / total) * 100)
      };
    });
  }

  buildAlerts(): void {

    this.alerts = [];

    this.allCategories.forEach((cat: any) => {

      if (!cat.fields || cat.fields.length === 0) {

        this.alerts.push({
          type: 'warning',
          message: `Catégorie ${cat.name} mal configurée`
        });
      }
    });

    this.allProjects.forEach((project: any) => {

      if (!project.budget || project.budget <= 0) {

        this.alerts.push({
          type: 'danger',
          message: `Projet ${project.name} sans budget`
        });
      }
    });
  }

  buildAuditLogs(): void {

    this.auditLogs = this.allNotes
      .slice(0, 10)
      .map((note: any) => ({
        date: note.decidedAt || note.updatedAt || note.createdAt,
        manager: note.decidedBy || 'Manager',
        action: note.status,
        noteId: note.id,
        comment: note.decisionComment || '-'
      }));
  }

  buildCalendar(): void {

    this.reimbursementCalendar = this.allOrders.map((order: any) => ({
      title: `Ordre #${order.id}`,
      date: order.paymentDate || order.createdAt,
      amount: order.totalAmount,
      orderId: order.id
    }));
  }

  openPaymentPdf(orderId: number): void {
    this.reimbursementService.openPdf(orderId);
  }

  exportPdf(): void {
    console.log('PDF');
  }

  exportExcel(): void {
    console.log('Excel');
  }

  exportCsv(): void {
    console.log('CSV');
  }
}