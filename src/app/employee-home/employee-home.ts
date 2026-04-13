import { Component, inject, OnInit, ViewChild, ChangeDetectorRef } from '@angular/core';
import { KeycloakService } from 'keycloak-angular';
import { ExpenseApiService } from '../../services/expense-api.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { ExpenseNote, ExpenseStatus, ExpenseLine } from '../model/expense-note.model';
import { AuthService } from '../../services/auth.service';
import { BaseChartDirective } from 'ng2-charts';
import { Chart, ChartConfiguration, ChartData, ChartType, registerables } from 'chart.js';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { map, catchError, of, forkJoin, switchMap } from 'rxjs';
import { NotificationService } from '../../services/notification.service';
import { DetailsPopup } from '../details-popup/details-popup';
import { Project } from '../add-note/add-note';
import { CategoryService, Category } from '../../services/category.service';
import { CurrencyService, Currency } from '../../services/currency.service'; // ✅ AJOUTÉ
import { CurrencyConvertPipe } from '../pipes/currency-convert.pipe';
import { ProfileService } from '../../services/profile.service';
import { PasswordModalComponent } from '../Dashboard/demo/pages/password-modal/password-modal';
import { NotificationBellComponent } from '../notification-bell/notification-bell';
import { Chatbot } from '../chatbot/chatbot';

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
    Chatbot, // ✅ AJOUTÉ DANS LES IMPORTS
    NotificationBellComponent , // ADD THIS LINE
    PasswordModalComponent // ✅ AJOUTÉ
  ],
  templateUrl: './employee-home.html',
  styleUrls: ['./employee-home.scss'],
})
export class EmployeeHome implements OnInit {
  
  private authService = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);
  private notificationService = inject(NotificationService);
  private categoryService = inject(CategoryService);
  private currencyService = inject(CurrencyService); // ✅ AJOUTÉ

  employeeId!: string;
  employeeName: string = '';
  expenseNotes: ExpenseNote[] = [];
  expenseLines: ExpenseLine[] = [];
  
  categories: Category[] = [];
  projects: Project[] = [];
  
  // ✅ Propriétés pour les devises
  currencies: Currency[] = [];
  currentCurrency!: Currency;
  
  ExpenseStatus = ExpenseStatus;
  ui = { showLogoutConfirm: false };
  currentDate = new Date();

  // Notifications
  notifications: any[] = [];
  notificationCount: number = 0;

  // Loading states
  loading = true;
  error = false;
  showChatbot = true;  // Le chatbot sera affiché par défaut

  // Details popup properties
  selectedNoteForPopup: ExpenseNote | null = null;
  showDetailsPopup = false;
  downloadingFile: string | null = null;

  // Graphiques
  @ViewChild(BaseChartDirective) chart: BaseChartDirective | undefined;
  
  expenseCategoryData: { [key: string]: { 
    name: string; 
    count: number; 
    totalAmount: number;
    average: number;
    convertedAmount: number; // ✅ AJOUTÉ
  } } = {};

  public doughnutChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'right',
        labels: {
          font: { size: 11 },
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
        'rgba(255, 193, 7, 0.8)',
        'rgba(25, 135, 84, 0.8)',
        'rgba(220, 53, 69, 0.8)',
        'rgba(13, 202, 240, 0.8)'
      ],
      hoverBackgroundColor: [
        'rgb(255, 193, 7)',
        'rgb(25, 135, 84)',
        'rgb(220, 53, 69)',
        'rgb(13, 202, 240)'
      ],
      borderWidth: 2,
      borderColor: '#fff',
      hoverOffset: 15
    }]
  };
  public doughnutChartType: ChartType = 'doughnut';

  public barChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context: any) => {
            const value = context.raw || 0;
            return `Montant: ${this.formatAmount(value)}`;
          }
        }
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          callback: (value: any) => this.formatAmount(value, false)
        }
      }
    }
  };

  public barChartLabels: string[] = [];
  public barChartData: ChartData<'bar'> = {
    labels: [],
    datasets: [{
      data: [],
      label: 'Montant total',
      backgroundColor: 'rgba(222, 81, 26, 0.7)',
      borderColor: 'rgba(222, 81, 26, 1)',
      borderWidth: 1,
      borderRadius: 5
    }]
  };
  public barChartType: ChartType = 'bar';

  public chartColors: string[] = [
    '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', 
    '#9966FF', '#FF9F40', '#8AC926', '#1982C4',
    '#6A4C93', '#FF595E', '#FF9AA2', '#A8E6CF'
  ];
 // Propriétés pour le modal
  showPasswordModal = false;
  passwordError = '';

  constructor(public expenseService: ExpenseApiService, private route: ActivatedRoute,
    private router: Router,
    private profileService: ProfileService) {}

  ngOnInit(): void {
     // Vérifier si on doit forcer le changement
    this.route.queryParams.subscribe(params => {
      if (params['forcePasswordChange'] === 'true') {
        this.openPasswordChangeModal();
      }
    });
    this.initializeUserData();
    this.initializeCurrency(); // ✅ AJOUTÉ
    this.loadAllData();
  }
  openPasswordChangeModal(): void {
    this.showPasswordModal = true;
    this.passwordError = '';
  }

  onPasswordChange(passwordData: {currentPassword: string, newPassword: string}): void {
    this.profileService.changePassword({
      currentPassword: passwordData.currentPassword,
      newPassword: passwordData.newPassword,
      confirmPassword: passwordData.newPassword
    }).subscribe({
      next: () => {
        this.showPasswordModal = false;
        
        // Rediriger vers l'URL demandée
        const redirectUrl = localStorage.getItem('redirectUrl') || '/dashboard';
        localStorage.removeItem('redirectUrl');
        
        // Enlever le paramètre de l'URL
        this.router.navigateByUrl(redirectUrl);
      },
      error: (err) => {
        this.passwordError = err.error?.error || 'Erreur lors du changement de mot de passe';
      }
    });
  }

  closePasswordModal(): void {
    this.showPasswordModal = false;
  }

  private initializeUserData(): void {
    this.employeeId = this.authService.getEmployeeId() || 'unknown';
    this.employeeName = this.authService.getFullName() || 'Utilisateur';
  }

  // ✅ NOUVELLE MÉTHODE
  private initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencyService.currentCurrency$.subscribe(currency => {
      this.currentCurrency = currency;
      this.updateCharts(); // Mettre à jour les graphiques quand la devise change
      this.cdr.detectChanges();
    });
    
    // Charger la préférence utilisateur
    this.currencyService.loadUserPreference(this.employeeId);
  }

  // ✅ CHANGER DE DEVISE
  changeCurrency(currencyCode: string): void {
    this.currencyService.setCurrentCurrency(currencyCode);
    this.currencyService.saveUserPreference(this.employeeId, currencyCode);
  }

  // ✅ FORMATER UN MONTANT
 // Ajoutez cette méthode dans la classe EmployeeHome
// ✅ FORMATER UN MONTANT
formatAmount(amount: number | null | undefined, showSymbol: boolean = true): string {
  if (amount === null || amount === undefined) {
    amount = 0;
  }
  
  if (showSymbol) {
    return this.currencyService.formatAmount(amount, this.currentCurrency, 'TND');
  }
  
  // Pour l'axe Y (sans symbole)
  return new Intl.NumberFormat(this.currentCurrency.locale, {
    minimumFractionDigits: this.currentCurrency.decimalPlaces,
    maximumFractionDigits: this.currentCurrency.decimalPlaces
  }).format(amount);
}
  // ✅ CONVERTIR UN MONTANT
  getConvertedAmount(amount: number, fromCurrency: string = 'TND'): number {
    return this.currencyService.convertAmount(amount, fromCurrency, this.currentCurrency.code);
  }

  loadAllData(): void {
    this.loading = true;
    
    this.categoryService.getActiveCategoriesForEmployees().pipe(
      switchMap(categories => {
        this.categories = categories;
        console.log('✅ EmployeeHome - Catégories chargées:', this.categories.length);
        return this.expenseService.getProjects();
      }),
      switchMap(projects => {
        this.projects = projects;
        return this.expenseService.getNotesByEmployee(this.employeeId);
      }),
      switchMap(notes => {
        this.expenseNotes = notes;
        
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
        this.expenseLines = linesArrays.flat();
        
        this.expenseNotes.forEach((note, index) => {
          (note as any).expenseLines = linesArrays[index];
        });
        
        this.loading = false;
          // ✅ SOLUTION: Forcer la génération des notifications APRÈS le chargement
      setTimeout(() => {
        this.generateNotifications();
        this.cdr.detectChanges();
      }, 100);
      
      this.analyzeExpensesByCategory();
      this.cdr.detectChanges();
    },
      error: (err) => {
        console.error('❌ EmployeeHome - Erreur chargement données:', err);
        this.loadAllDataFallback();
      }
    });
  }

  private loadAllDataFallback(): void {
    console.log('⚠️ EmployeeHome - Utilisation du fallback...');
    
    this.expenseService.getCategories().pipe(
      switchMap(categories => {
        this.categories = categories.map(c => ({
          ...c,
          active: true,
          fields: []
        }));
        return this.expenseService.getProjects();
      }),
      switchMap(projects => {
        this.projects = projects;
        return this.expenseService.getNotesByEmployee(this.employeeId);
      }),
      switchMap(notes => {
        this.expenseNotes = notes;
        
        const lineObservables = notes.map(note =>
          this.expenseService.getExpenseLines(note.id!).pipe(
            catchError(() => of([]))
          )
        );

        return forkJoin(lineObservables);
      })
    ).subscribe({
      next: (linesArrays) => {
        this.expenseLines = linesArrays.flat();
        this.expenseNotes.forEach((note, index) => {
          (note as any).expenseLines = linesArrays[index];
        });
        this.loading = false;
        this.generateNotifications();
        this.analyzeExpensesByCategory();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('❌ EmployeeHome - Fallback échoué:', err);
        this.error = true;
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  openNoteDetails(noteId: number) {
    const note = this.expenseNotes.find(n => n.id === noteId);
    if (!note) {
      console.error('Note introuvable pour l\'ID:', noteId);
      return;
    }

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
    if (!filename || !this.selectedNoteForPopup) {
      alert('❌ Aucun fichier disponible');
      return;
    }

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
        console.error('❌ Erreur téléchargement:', err);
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
    this.notifications = this.notificationService.generateExpenseNotifications(
      this.expenseNotes,
      this.employeeId
    );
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

 analyzeExpensesByCategory(): void {
  this.expenseCategoryData = {};
  
  this.categories.forEach(category => {
    if (category.id) {
      this.expenseCategoryData[category.id.toString()] = {
        name: category.name,
        count: 0,
        totalAmount: 0,
        average: 0,
        convertedAmount: 0
      };
    }
  });
  
  this.expenseCategoryData['0'] = {
    name: 'Non catégorisé',
    count: 0,
    totalAmount: 0,
    average: 0,
    convertedAmount: 0
  };
  
  this.expenseLines.forEach(line => {
    const categoryId = line.categoryId?.toString() || '0';
    const categoryName = this.getCategoryName(line.categoryId) || 'Non catégorisé';
    
    if (!this.expenseCategoryData[categoryId]) {
      this.expenseCategoryData[categoryId] = {
        name: categoryName,
        count: 0,
        totalAmount: 0,
        average: 0,
        convertedAmount: 0
      };
    }
    
    this.expenseCategoryData[categoryId].count++;
    this.expenseCategoryData[categoryId].totalAmount += line.amount || 0;
  });
  
  Object.keys(this.expenseCategoryData).forEach(key => {
    const data = this.expenseCategoryData[key];
    data.average = data.count > 0 ? data.totalAmount / data.count : 0;
    data.convertedAmount = this.getConvertedAmount(data.totalAmount);
  });
  
  Object.keys(this.expenseCategoryData).forEach(key => {
    if (this.expenseCategoryData[key].count === 0 && key !== '0') {
      delete this.expenseCategoryData[key];
    }
  });

  this.updateCharts();
}

  updateCharts(): void {
    this.updateStatusChart();
    this.updateCategoryChart();
  }

  updateStatusChart(): void {
    const pendingCount = this.getPendingCount();
    const validatedCount = this.getValidatedCount();
    const rejectedCount = this.getRejectedCount();
    const reimbursedCount = this.getReimbursedCount();
    
    this.doughnutChartData.datasets[0].data = [
      pendingCount,
      validatedCount,
      rejectedCount,
      reimbursedCount
    ];
    
    this.updateStatusDistribution();
    
    if (this.chart) {
      this.chart.update();
    }
  }

updateCategoryChart(): void {
  const categoryArray = Object.keys(this.expenseCategoryData)
    .map(key => ({
      id: key,
      ...this.expenseCategoryData[key]
    }))
    .sort((a, b) => b.convertedAmount - a.convertedAmount) // Tri par montant
    .slice(0, 6);

  this.barChartLabels = categoryArray.map(cat => cat.name);
  this.barChartData.labels = categoryArray.map(cat => cat.name);
  
  // ✅ CORRECTION : Utiliser le NOMBRE de notes (count) pour l'axe Y
  // Pas le montant converti !
  this.barChartData.datasets[0].data = categoryArray.map(cat => cat.count);
  
  // Mettre à jour le label du dataset
  this.barChartData.datasets[0].label = `Nombre de notes`;

  // Re-créer les options - l'axe Y est maintenant un nombre entier
  this.barChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context: any) => {
            const count = context.raw || 0;
            const category = categoryArray[context.dataIndex];
            // Afficher le montant dans le tooltip si besoin
            return [
              `Nombre: ${count} note(s)`,
              `Montant total: ${this.currencyService.formatAmount(category.totalAmount, this.currentCurrency, 'TND')}`
            ];
          }
        }
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          stepSize: 1, // Forcer des nombres entiers
          callback: (value: any) => {
            return value; // Afficher simplement le nombre
          }
        }
      }
    }
  };

  if (this.chart) {
    this.chart.update();
  }
}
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
    const target = 10;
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
    return this.notificationService.hasMissingDocuments(this.expenseNotes);
  }

  getMissingDocumentsCount(): number {
    return this.notificationService.getMissingDocumentsCount(this.expenseNotes);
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

  getSortedCategories(): Array<{id: string, name: string, count: number, totalAmount: number, average: number, convertedAmount: number}> {
    return Object.keys(this.expenseCategoryData)
      .map(key => ({
        id: key,
        name: this.expenseCategoryData[key].name,
        count: this.expenseCategoryData[key].count,
        totalAmount: this.expenseCategoryData[key].totalAmount,
        average: this.expenseCategoryData[key].average,
        convertedAmount: this.expenseCategoryData[key].convertedAmount
      }))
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

  getChartColor(index: number): string {
    return this.chartColors[index % this.chartColors.length];
  }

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

  statusDistribution: any[] = [];
    // ✅ MÉTHODE APPELÉE QUAND UN MESSAGE EST ENVOYÉ
  onChatMessageSent(message: any): void {
    console.log('Message envoyé au chatbot:', message);
    // Vous pouvez ajouter ici une logique supplémentaire si nécessaire
  }
  
  // ✅ MÉTHODE APPELÉE QUAND LE CHATBOT EST FERMÉ
  onChatbotClosed(): void {
    console.log('Chatbot fermé');
    // Vous pouvez sauvegarder l'état ou effectuer des actions
  }
}