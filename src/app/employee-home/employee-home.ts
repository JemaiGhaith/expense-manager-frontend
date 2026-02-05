import { Component, inject, OnInit, ViewChild, ChangeDetectorRef } from '@angular/core';
import { KeycloakService } from 'keycloak-angular';
import { ExpenseApiService } from '../../services/expense-api.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { ExpenseNote, ExpenseStatus, ExpenseLine, Category } from '../model/expense-note.model';
import { AuthService } from '../../services/auth.service';
import { BaseChartDirective } from 'ng2-charts';
import { Chart, ChartConfiguration, ChartData, ChartType, registerables } from 'chart.js';
import { RouterModule } from '@angular/router';
import { map, catchError, of, forkJoin, switchMap } from 'rxjs';

Chart.register(...registerables);

@Component({
  selector: 'app-employee-home',
  standalone: true,
  imports: [CommonModule, RouterModule, ReactiveFormsModule, FormsModule, BaseChartDirective],
  templateUrl: './employee-home.html',
  styleUrls: ['./employee-home.scss'],
})
export class EmployeeHome implements OnInit {
  
  private authService = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);

  employeeId!: string;
  employeeName: string = '';
  expenseNotes: ExpenseNote[] = [];
  expenseLines: ExpenseLine[] = [];
  categories: Category[] = [];
  
  ExpenseStatus = ExpenseStatus;
  ui = { showLogoutConfirm: false };
  currentDate = new Date();

  // Notifications
  notifications: any[] = [];
  notificationCount: number = 0;

  // Loading states
  loading = true;
  error = false;

  // Graphiques - Même approche que manager-home
  @ViewChild(BaseChartDirective) chart: BaseChartDirective | undefined;
  
  // Données pour le graphique par catégorie de dépense
  expenseCategoryData: { [key: string]: { 
    name: string; 
    count: number; 
    totalAmount: number;
    average: number;
  } } = {};

  // DONUT CHART FOR STATUS DISTRIBUTION - Comme manager-home
  public doughnutChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'right',
        labels: {
          font: {
            size: 11
          },
          padding: 15
        }
      },
      tooltip: {
        callbacks: {
          label: (context: any) => {
            const label = context.label || '';
            const value = context.raw || 0;
            const total = context.dataset.data?.reduce((a: number, b: number) => a + b, 0) || 0;
            const percentage = Math.round((value / total) * 100);
            return `${label}: ${value} notes (${percentage}%)`;
          }
        }
      }
    }
  };
  
  public doughnutChartData: ChartData<'doughnut'> = {
    labels: ['En attente', 'Validées', 'Refusées', 'Remboursées'],
    datasets: [{
      data: [0, 0, 0, 0],
      backgroundColor: [
        'rgba(255, 193, 7, 0.8)',   // En attente
        'rgba(25, 135, 84, 0.8)',   // Validées
        'rgba(220, 53, 69, 0.8)',   // Refusées
        'rgba(13, 202, 240, 0.8)'   // Remboursées
      ],
      hoverBackgroundColor: [
        'rgb(255, 193, 7)',   // En attente
        'rgb(25, 135, 84)',   // Validées
        'rgb(220, 53, 69)',   // Refusées
        'rgb(13, 202, 240)'   // Remboursées
      ],
      borderWidth: 2,
      borderColor: '#fff',
      hoverOffset: 15
    }]
  };
  public doughnutChartType: ChartType = 'doughnut';

  // BAR CHART FOR CATEGORIES - Comme manager-home
  public barChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false
      },
      tooltip: {
        callbacks: {
          label: (context: any) => {
            return `Montant: ${context.raw.toLocaleString('fr-FR')} €`;
          }
        }
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          callback: (value: any) => {
            return value.toLocaleString('fr-FR') + ' €';
          }
        }
      }
    }
  };

  public barChartLabels: string[] = [];
  public barChartData: ChartData<'bar'> = {
    labels: [],
    datasets: [{
      data: [],
      label: 'Montant total (€)',
      backgroundColor: 'rgba(222, 81, 26, 0.7)',
      borderColor: 'rgba(222, 81, 26, 1)',
      borderWidth: 1,
      borderRadius: 5
    }]
  };
  public barChartType: ChartType = 'bar';

  // Propriétés pour les couleurs des badges - Comme manager-home
  public chartColors: string[] = [
    '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', 
    '#9966FF', '#FF9F40', '#8AC926', '#1982C4',
    '#6A4C93', '#FF595E', '#FF9AA2', '#A8E6CF'
  ];

  constructor(private expenseService: ExpenseApiService) {}

  ngOnInit(): void {
    this.initializeUserData();
    this.loadAllData();
    
  }

  // ===== Initialiser les données utilisateur =====
  private initializeUserData(): void {
    this.employeeId = this.authService.getEmployeeId() || 'unknown';
    this.employeeName = this.authService.getFullName() || 'Utilisateur';
  }

  // ===== Charger toutes les données - Même logique que manager-home =====
  loadAllData(): void {
    this.loading = true;
    
    // Charger les catégories d'abord
    this.expenseService.getCategories().pipe(
      switchMap(categories => {
        this.categories = categories;
        console.log('Categories loaded:', categories);
        
        // Charger les notes de l'employé
        return this.expenseService.getNotesByEmployee(this.employeeId);
      }),
      switchMap(notes => {
        console.log('Expense notes fetched:', notes.length);
        this.expenseNotes = notes;
        
        // Récupérer toutes les lignes de dépense
        const lineObservables = notes.map(note =>
          this.expenseService.getExpenseLines(note.id!).pipe(
            catchError(err => {
              console.error(`Failed to fetch lines for note ${note.id}:`, err);
              return of([]);
            })
          )
        );

        return forkJoin(lineObservables);
      })
    ).subscribe({
      next: (linesArrays) => {
        // Combiner toutes les lignes
        this.expenseLines = linesArrays.flat();
        
        // Associer les lignes aux notes
        this.expenseNotes.forEach((note, index) => {
          (note as any).expenseLines = linesArrays[index];
        });
        
        console.log('All data loaded:', {
          notes: this.expenseNotes,
          lines: this.expenseLines,
          categories: this.categories
        });
        
        this.loading = false;
        
        // Générer les notifications
        this.generateNotifications();
        
        // Analyser les données pour les statistiques par catégorie
        this.analyzeExpensesByCategory();
        
        // Mettre à jour le change detection
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error loading all data:', err);
        this.error = true;
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ===== Analyser les dépenses par catégorie - Même méthode que manager-home =====
  analyzeExpensesByCategory(): void {
    this.expenseCategoryData = {};
    
    // Initialiser avec toutes les catégories
    this.categories.forEach(category => {
      this.expenseCategoryData[category.id!.toString()] = {
        name: category.name,
        count: 0,
        totalAmount: 0,
        average: 0
      };
    });
    
    // Ajouter une catégorie pour les dépenses non catégorisées
    this.expenseCategoryData['0'] = {
      name: 'Non catégorisé',
      count: 0,
      totalAmount: 0,
      average: 0
    };
    
    // Parcourir toutes les lignes de dépense
    this.expenseLines.forEach(line => {
      const categoryId = line.categoryId?.toString() || '0';
      const categoryName = this.getCategoryName(line.categoryId) || 'Non catégorisé';
      
      if (!this.expenseCategoryData[categoryId]) {
        this.expenseCategoryData[categoryId] = {
          name: categoryName,
          count: 0,
          totalAmount: 0,
          average: 0
        };
      }
      
      this.expenseCategoryData[categoryId].count++;
      this.expenseCategoryData[categoryId].totalAmount += line.amount || 0;
    });
    
    // Calculer les moyennes
    Object.keys(this.expenseCategoryData).forEach(key => {
      const data = this.expenseCategoryData[key];
      data.average = data.count > 0 ? data.totalAmount / data.count : 0;
    });
    
    // Filtrer les catégories sans données
    Object.keys(this.expenseCategoryData).forEach(key => {
      if (this.expenseCategoryData[key].count === 0 && key !== '0') {
        delete this.expenseCategoryData[key];
      }
    });

    // Mettre à jour les graphiques
    this.updateCharts();
  }

  // ===== Mettre à jour les graphiques - Même méthode que manager-home =====
  updateCharts(): void {
    // Mettre à jour le doughnut chart des statuts
    this.updateStatusChart();
    
    // Mettre à jour le bar chart des catégories
    this.updateCategoryChart();
  }

  // ===== Mettre à jour le doughnut chart des statuts =====
  updateStatusChart(): void {
    const pendingCount = this.getPendingCount();
    const validatedCount = this.getValidatedCount();
    const rejectedCount = this.getRejectedCount();
    const reimbursedCount = this.getReimbursedCount();
    
    // Mettre à jour les données du doughnut chart
    this.doughnutChartData.datasets[0].data = [
      pendingCount,
      validatedCount,
      rejectedCount,
      reimbursedCount
    ];
    
    // Mettre à jour la distribution des statuts pour la légende
    this.updateStatusDistribution();
    
    // Rafraîchir le graphique s'il est déjà rendu
    if (this.chart) {
      this.chart.update();
    }
  }

  // ===== Mettre à jour le bar chart des catégories =====
  updateCategoryChart(): void {
    // Convertir en tableau et trier par montant total (décroissant)
    const categoryArray = Object.keys(this.expenseCategoryData)
      .map(key => ({
        id: key,
        ...this.expenseCategoryData[key]
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount)
      .slice(0, 6); // Limiter à 6 catégories pour une meilleure lisibilité

    // Mise à jour des labels et données
    this.barChartLabels = categoryArray.map(cat => cat.name);
    this.barChartData.labels = categoryArray.map(cat => cat.name);
    this.barChartData.datasets[0].data = categoryArray.map(cat => cat.totalAmount);

    // Rafraîchir le graphique s'il est déjà rendu
    if (this.chart) {
      this.chart.update();
    }
  }

  // ===== Mettre à jour la distribution des statuts =====
  updateStatusDistribution(): void {
    const pendingCount = this.getPendingCount();
    const validatedCount = this.getValidatedCount();
    const rejectedCount = this.getRejectedCount();
    const reimbursedCount = this.getReimbursedCount();
    const total = this.expenseNotes.length;
    
    this.statusDistribution = [
      {
        label: 'En attente',
        count: pendingCount,
        percentage: total > 0 ? Math.round((pendingCount / total) * 100) : 0,
        color: '#FFCE56'
      },
      {
        label: 'Validées',
        count: validatedCount,
        percentage: total > 0 ? Math.round((validatedCount / total) * 100) : 0,
        color: '#36A2EB'
      },
      {
        label: 'Refusées',
        count: rejectedCount,
        percentage: total > 0 ? Math.round((rejectedCount / total) * 100) : 0,
        color: '#FF6384'
      },
      {
        label: 'Remboursées',
        count: reimbursedCount,
        percentage: total > 0 ? Math.round((reimbursedCount / total) * 100) : 0,
        color: '#4BC0C0'
      }
    ];
  }

  // ===== Méthode pour obtenir le nom d'une catégorie =====
  getCategoryName(categoryId?: number): string {
    if (!categoryId) return 'Non catégorisé';
    const category = this.categories.find(c => c.id === categoryId);
    return category?.name || `Catégorie ${categoryId}`;
  }

  // ===== Notifications =====
// ===== Notifications =====
private generateNotifications(): void {
  this.notifications = [];

  if (!this.expenseNotes || this.expenseNotes.length === 0) {
    this.notificationCount = 0;
    return;
  }

  const rejectedCount = this.expenseNotes.filter(
    n => n.status === ExpenseStatus.REFUSEE
  ).length;

  const pendingCount = this.expenseNotes.filter(
    n => n.status === ExpenseStatus.EN_ATTENTE
  ).length;

  const approvedCount = this.expenseNotes.filter(
    n => n.status === ExpenseStatus.VALIDEE
  ).length;

  const reimbursedCount = this.expenseNotes.filter(
    n => n.status === ExpenseStatus.REMBOURSEE
  ).length;

  // Add notifications based on status counts
  if (rejectedCount > 0) {
    this.notifications.push({
      type: 'rejected',
      title: `${rejectedCount} note(s) rejetée(s)`,
      message: 'Veuillez vérifier les commentaires et corriger vos notes',
      time: 'Aujourd\'hui',
      read: false,
      icon: 'bi-exclamation-triangle'
    });
  }

  if (pendingCount > 0) {
    this.notifications.push({
      type: 'pending',
      title: `${pendingCount} note(s) en attente`,
      message: 'En attente de validation par votre manager',
      time: 'Cette semaine',
      read: false,
      icon: 'bi-clock'
    });
  }

  if (approvedCount > 0) {
    this.notifications.push({
      type: 'approved',
      title: `${approvedCount} note(s) validée(s)`,
      message: 'Vos notes ont été validées',
      time: 'Cette semaine',
      read: true,
      icon: 'bi-check-circle'
    });
  }

  if (reimbursedCount > 0) {
    this.notifications.push({
      type: 'reimbursed',
      title: `${reimbursedCount} note(s) remboursée(s)`,
      message: 'Vos notes ont été remboursées',
      time: 'Ce mois',
      read: true,
      icon: 'bi-cash'
    });
  }

  // Add missing documents notification
  const notesMissingDocs = this.expenseNotes.filter(note => {
    // Check if note has lines without justificatifs
    const lines = (note as any).expenseLines || [];
    return lines.some((line: ExpenseLine) => !line.justificatifPath);
  }).length;

  if (notesMissingDocs > 0) {
    this.notifications.push({
      type: 'missing_docs',
      title: 'Justificatifs manquants',
      message: `${notesMissingDocs} note(s) nécessitent des justificatifs supplémentaires`,
      time: 'Hier',
      read: false,
      icon: 'bi-file-earmark-excel'
    });
  }

  // Calculate unread notifications
  this.notificationCount = this.notifications.filter(n => !n.read).length;
}

// Add this method to mark notifications as read
markNotificationAsRead(index: number): void {
  if (index >= 0 && index < this.notifications.length) {
    this.notifications[index].read = true;
    this.notificationCount = this.notifications.filter(n => !n.read).length;
  }
}

// Add this method to mark all as read
markAllNotificationsAsRead(): void {
  this.notifications.forEach(notification => {
    notification.read = true;
  });
  this.notificationCount = 0;
}

// Add this method to clear all notifications
clearAllNotifications(): void {
  this.notifications = [];
  this.notificationCount = 0;
}

  // ===== User Initials =====
  getInitials(): string {
    if (!this.employeeName) return 'U';
    const names = this.employeeName.split(' ');
    if (names.length === 1) return names[0].charAt(0).toUpperCase();
    return (names[0].charAt(0) + names[names.length - 1].charAt(0)).toUpperCase();
  }

  // ===== Méthodes de statistiques (comme manager-home) =====
  
  getThisMonthSubmissions(): number {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    
    return this.expenseNotes.filter(note => {
      if (!note.createdAt) return false;
      const noteDate = new Date(note.createdAt);
      return noteDate.getMonth() === currentMonth && 
             noteDate.getFullYear() === currentYear;
    }).length;
  }

  getMonthlyProgress(): number {
    const target = 10; // Objectif mensuel
    const current = this.getThisMonthSubmissions();
    return Math.min(Math.round((current / target) * 100), 100);
  }

  getApprovedNotesCount(): number {
    return this.expenseNotes.filter(note => 
      note.status === ExpenseStatus.VALIDEE || note.status === ExpenseStatus.REMBOURSEE
    ).length;
  }

  getApprovedPercentage(): number {
    const total = this.expenseNotes.length;
    const approved = this.getApprovedNotesCount();
    return total > 0 ? Math.round((approved / total) * 100) : 0;
  }

  getPendingPercentage(): number {
    const total = this.expenseNotes.length;
    const pending = this.getPendingCount();
    return total > 0 ? Math.round((pending / total) * 100) : 0;
  }

  getRejectedPercentage(): number {
    const total = this.expenseNotes.length;
    const rejected = this.getRejectedCount();
    return total > 0 ? Math.round((rejected / total) * 100) : 0;
  }

  getTrendDirection(): 'up' | 'down' | 'same' {
    const currentMonthCount = this.getThisMonthSubmissions();
    const previousMonthCount = Math.max(0, currentMonthCount - 2);
    
    if (currentMonthCount > previousMonthCount) return 'up';
    if (currentMonthCount < previousMonthCount) return 'down';
    return 'same';
  }

  getTrendPercentage(): number {
    const currentMonthCount = this.getThisMonthSubmissions();
    const previousMonthCount = Math.max(1, currentMonthCount - 2);
    
    const difference = currentMonthCount - previousMonthCount;
    return Math.round((difference / previousMonthCount) * 100);
  }

  hasMissingDocuments(): boolean {
    // Logique simplifiée - à adapter selon vos besoins
    return false;
  }

  getStatusStats(): { 
    pending: number, 
    validated: number, 
    rejected: number, 
    reimbursed: number,
    total: number 
  } {
    const pending = this.getPendingCount();
    const validated = this.getValidatedCount();
    const rejected = this.getRejectedCount();
    const reimbursed = this.getReimbursedCount();
    const total = pending + validated + rejected + reimbursed;
    
    return { pending, validated, rejected, reimbursed, total };
  }

  getStatusPercentage(count: number): string {
    const total = this.getStatusStats().total;
    return total > 0 ? ((count / total) * 100).toFixed(1) + '%' : '0%';
  }

  getReimbursedCount(): number {
    return this.expenseNotes.filter(note => note.status === ExpenseStatus.REMBOURSEE).length;
  }

  getTotalAmountByStatus(status: ExpenseStatus): number {
    return this.expenseNotes
      .filter(note => note.status === status)
      .reduce((total, note) => total + (note.totalAmount || 0), 0);
  }

  getTotalExpensesCount(): number {
    return Object.values(this.expenseCategoryData)
      .reduce((sum, cat) => sum + cat.count, 0);
  }

  getTotalExpensesAmount(): number {
    return Object.values(this.expenseCategoryData)
      .reduce((sum, cat) => sum + cat.totalAmount, 0);
  }

  hasExpenseData(): boolean {
    return this.expenseCategoryData && Object.keys(this.expenseCategoryData).length > 0;
  }

  getCategoryPercentage(categoryId: string): string {
    const total = this.getTotalExpensesAmount();
    const categoryTotal = this.getCategoryTotal(categoryId);
    return total > 0 ? ((categoryTotal / total) * 100).toFixed(1) + '%' : '0%';
  }

  getSortedCategories(): Array<{id: string, name: string, count: number, totalAmount: number, average: number}> {
    return Object.keys(this.expenseCategoryData)
      .map(key => ({
        id: key,
        name: this.expenseCategoryData[key].name,
        count: this.expenseCategoryData[key].count,
        totalAmount: this.expenseCategoryData[key].totalAmount,
        average: this.expenseCategoryData[key].average
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);
  }

  // ===== Méthodes pour obtenir les données des catégories =====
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

  // Méthode pour obtenir la couleur d'une catégorie
  getChartColor(index: number): string {
    return this.chartColors[index % this.chartColors.length];
  }

  // ===== Méthodes de base pour les notes =====
  getPendingCount(): number {
    return this.expenseNotes.filter(n => n.status === ExpenseStatus.EN_ATTENTE).length;
  }

  getValidatedCount(): number {
    return this.expenseNotes.filter(n => n.status === ExpenseStatus.VALIDEE).length;
  }

  getRejectedCount(): number {
    return this.expenseNotes.filter(n => n.status === ExpenseStatus.REFUSEE).length;
  }

  getTotalAmount(): number {
    return this.expenseNotes.reduce((sum, n) => sum + (n.totalAmount || 0), 0);
  }

  getRecentNotes(): ExpenseNote[] {
    return [...this.expenseNotes]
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

  // ===== Logout =====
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

  // Ajoutez cette propriété pour le statusDistribution
  statusDistribution: any[] = [];
}