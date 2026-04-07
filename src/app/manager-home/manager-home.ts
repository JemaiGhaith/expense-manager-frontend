import { Component, inject, OnInit, output, ViewChild, ChangeDetectorRef } from '@angular/core';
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
import { map, catchError, of, forkJoin, switchMap } from 'rxjs';

// IMPORTS POUR LES CHARTS
import { Chart, ChartConfiguration, ChartData, ChartType, registerables } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';

// Import du composant de détails
import { DetailsPopup } from '../details-popup/details-popup';

// ✅ IMPORTER CategoryService, CurrencyService et CurrencyConvertPipe
import { CategoryService, Category } from '../../services/category.service';
import { CurrencyService, Currency } from '../../services/currency.service';
import { CurrencyConvertPipe } from '../pipes/currency-convert.pipe';
import { ProjectAdminService } from '../../services/project-admin.service';
import { PasswordModalComponent } from '../Dashboard/demo/pages/password-modal/password-modal';
import { ProfileService } from '../../services/profile.service';
import { Chatbot } from '../chatbot/chatbot';
import { NotificationBellComponent } from '../notification-bell/notification-bell';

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
    Chatbot, // ✅ AJOUTER LE CHATBOT DANS LES IMPORTS
    NotificationBellComponent 
  ],
  templateUrl: './manager-home.html',
  styleUrl: './manager-home.scss',
})
export class ManagerHome implements OnInit {

  private authService = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);
  private categoryService = inject(CategoryService);
  private currencyService = inject(CurrencyService);
  private projectService = inject(ProjectAdminService);
  showChatbot = true;

  expenseNotes: ExpenseNote[] = [];
  selectedNote: ExpenseNote | null = null;
  
  // ✅ Catégories avec fields
  categories: Category[] = [];
  expenseLines: ExpenseLine[] = [];
  projects: any[] = [];
  users: Record<string, string> = {};

  // ✅ Propriétés pour les devises
  currencies: Currency[] = [];
  currentCurrency!: Currency;

  // ============ POPUP RELATED PROPERTIES ============
  showDetailsPopup = false;
  showRejectModal = false;
  rejectComment = '';
  downloadingFile: string | null = null;
 // Ajoutez ces propriétés
  showPasswordModal = false;
  passwordError = '';
  // public props
  menuClass: boolean;
  collapseStyle: string;
  windowWidth: number;

  NavCollapse = output();
  NavCollapsedMob = output();
  loading = true;
  error = false;

  // ✅ expose enum to template
  ExpenseStatus = ExpenseStatus;
  managerDepartmentId: number | null = null;

  ui = { showLogoutConfirm: false };

  constructor(
    public expenseService: ExpenseApiService,
    private keycloak: KeycloakService,
    private userService: UserApiService,
        private router: Router,
        private route: ActivatedRoute,
    private profileService: ProfileService
  ) {
    this.menuClass = false;
    this.collapseStyle = 'none';
    this.windowWidth = window.innerWidth;
  }

  // ============ PROPRIÉTÉS POUR LES CHARTS ============
  @ViewChild(BaseChartDirective) chart: BaseChartDirective | undefined;
  
  // Données pour le graphique par catégorie de dépense - AVEC convertedAmount
  expenseCategoryData: { [key: string]: { 
    name: string; 
    count: number; 
    totalAmount: number;
    average: number;
    convertedAmount: number; // ✅ AJOUTÉ
  } } = {};
  
  // Configuration du Pie Chart
  public pieChartOptions: ChartConfiguration['options'] = {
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
            return `${label}: ${value} dépenses (${percentage}%)`;
          }
        }
      }
    }
  };

  public pieChartLabels: string[] = [];
  public pieChartData: ChartData<'pie'> = {
    labels: [],
    datasets: [{
      data: [],
      backgroundColor: [
        '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', 
        '#9966FF', '#FF9F40', '#8AC926', '#1982C4',
        '#6A4C93', '#FF595E', '#FF9AA2', '#A8E6CF'
      ],
      hoverBackgroundColor: [
        '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', 
        '#9966FF', '#FF9F40', '#8AC926', '#1982C4',
        '#6A4C93', '#FF595E', '#FF9AA2', '#A8E6CF'
      ],
      borderWidth: 2,
      borderColor: '#fff'
    }]
  };
  public pieChartType: ChartType = 'pie';

  // Configuration du Bar Chart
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
  
  // Propriétés pour les couleurs des badges
  public chartColors: string[] = [
    '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', 
    '#9966FF', '#FF9F40', '#8AC926', '#1982C4',
    '#6A4C93', '#FF595E', '#FF9AA2', '#A8E6CF'
  ];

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
            
            let status: ExpenseStatus;
            if (label === 'En attente') status = ExpenseStatus.EN_ATTENTE;
            else if (label === 'Validées') status = ExpenseStatus.VALIDEE;
            else if (label === 'Refusées') status = ExpenseStatus.REFUSEE;
            else if (label === 'Remboursées') status = ExpenseStatus.REMBOURSEE;
            else return `${label}: ${value} notes (${percentage}%)`;
            
            const amount = this.getConvertedTotalAmountByStatus(status);
            return [
              `${label}: ${value} notes (${percentage}%)`,
              `Montant: ${this.formatAmount(amount)}`
            ];
          }
        }
      }
    }
  };

  public doughnutChartLabels: string[] = ['En attente', 'Validées', 'Refusées', 'Remboursées'];
  public doughnutChartData: ChartData<'doughnut'> = {
    labels: this.doughnutChartLabels,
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

  // ============ MÉTHODES DE DEVISE ============

  private initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencyService.currentCurrency$.subscribe(currency => {
      this.currentCurrency = currency;
      
      // Recalculer les montants convertis pour chaque catégorie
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
      return this.currencyService.formatAmount(amount, this.currentCurrency, 'TND');
    }
    
    return new Intl.NumberFormat(this.currentCurrency.locale, {
      minimumFractionDigits: this.currentCurrency.decimalPlaces,
      maximumFractionDigits: this.currentCurrency.decimalPlaces
    }).format(amount);
  }

  getConvertedTotalAmount(notes: ExpenseNote[]): number {
    const totalInTND = this.getTotalAmount(notes);
    return this.getConvertedAmount(totalInTND);
  }

  getConvertedTotalAmountByStatus(status: ExpenseStatus): number {
    const amountInTND = this.getTotalAmountByStatus(status);
    return this.getConvertedAmount(amountInTND);
  }

  // ============ LIFECYCLE ============

  ngOnInit(): void {
        this.managerDepartmentId = this.authService.getManagerDepartmentId();

     // Vérifier si on doit forcer le changement
    this.route.queryParams.subscribe(params => {
      if (params['forcePasswordChange'] === 'true') {
        this.openPasswordChangeModal();
      }
    });
    this.initializeCurrency();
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

  // ============ CHARGEMENT DES DONNÉES ============

  loadAllData(): void {
    this.loading = true;
    
    this.categoryService.getActiveCategoriesForEmployees().pipe(
      switchMap(categories => {
        this.categories = categories;
        console.log('✅ ManagerHome - Catégories chargées:', this.categories.length);
        return this.projectService.getAllProjects().pipe(
          catchError(err => {
            console.error('Failed to fetch projects:', err);
            return of([]);
          })
        );
      }),
      switchMap(projects => {
        this.projects = projects;
        console.log('Projects loaded:', projects);
 // ✅ Utiliser l'endpoint approprié selon qu'on a un département ou non
        if (this.managerDepartmentId) {
          console.log(`📊 Chargement des notes pour le département #${this.managerDepartmentId}`);
          return this.expenseService.getNotesByDepartment(this.managerDepartmentId);
        } else {
          console.log('📊 Chargement de toutes les notes (fallback)');
          return this.expenseService.getAllExpenseNotes();
        }
      }),     
      switchMap(notes => {
        console.log('Expense notes fetched:', notes);

        const noteObservables = notes.map(note =>
          forkJoin({
            user: this.userService.getUserById(note.employeeId).pipe(
              catchError(err => {
                console.error(`Failed to fetch user for employeeId ${note.employeeId}:`, err);
                return of({ firstName: 'Unknown', lastName: 'User' });
              })
            ),
            lines: this.expenseService.getExpenseLines(note.id!).pipe(
              catchError(err => {
                console.error(`Failed to fetch lines for note ${note.id}:`, err);
                return of([]);
              })
            )
          }).pipe(
            map(({ user, lines }) => {
              note.employeeName = `${user.firstName} ${user.lastName}`;
              (note as any).expenseLines = lines;
              this.users[note.employeeId] = note.employeeName!;
              return note;
            })
          )
        );

        return forkJoin(noteObservables);
      })
    ).subscribe({
      next: (updatedNotes) => {
        this.expenseNotes = updatedNotes;
        this.expenseLines = this.expenseNotes.flatMap(note => 
          (note as any).expenseLines || []
        );
        
        console.log('All data loaded:', {
          notes: this.expenseNotes,
          lines: this.expenseLines,
          categories: this.categories,
          projects: this.projects,
          users: this.users
        });
        
        this.loading = false;
        this.analyzeExpensesByCategory();
      },
      error: (err) => {
        console.error('❌ ManagerHome - Erreur chargement données:', err);
        this.loadAllDataFallback();
      }
    });
  }

  private loadAllDataFallback(): void {
    console.log('⚠️ ManagerHome - Utilisation du fallback...');
    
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
        return this.expenseService.getAllExpenseNotes();
      }),
      switchMap(notes => {
        const noteObservables = notes.map(note =>
          forkJoin({
            user: this.userService.getUserById(note.employeeId).pipe(
              catchError(() => of({ firstName: 'Unknown', lastName: 'User' }))
            ),
            lines: this.expenseService.getExpenseLines(note.id!).pipe(
              catchError(() => of([]))
            )
          }).pipe(
            map(({ user, lines }) => {
              note.employeeName = `${user.firstName} ${user.lastName}`;
              (note as any).expenseLines = lines;
              this.users[note.employeeId] = note.employeeName!;
              return note;
            })
          )
        );
        return forkJoin(noteObservables);
      })
    ).subscribe({
      next: (updatedNotes) => {
        this.expenseNotes = updatedNotes;
        this.expenseLines = this.expenseNotes.flatMap(note => 
          (note as any).expenseLines || []
        );
        this.loading = false;
        this.analyzeExpensesByCategory();
      },
      error: (err) => {
        console.error('❌ ManagerHome - Fallback échoué:', err);
        this.error = true;
        this.loading = false;
      }
    });
  }

  // ============ ANALYSE DES DÉPENSES - AVEC convertedAmount ============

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

  // ============ MÉTHODES POUR LES GRAPHIQUES ============

  getCategoryName(categoryId?: number): string {
    if (!categoryId) return 'Non catégorisé';
    const category = this.categories.find(c => c.id === categoryId);
    return category?.name || `Catégorie ${categoryId}`;
  }

  updateCharts(): void {
    this.updatePieChart();
    this.updateBarChart();
    this.updateStatusChart();
  }

  updatePieChart(): void {
    const categoryArray = Object.keys(this.expenseCategoryData)
      .map(key => ({
        id: key,
        ...this.expenseCategoryData[key]
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);

    this.pieChartLabels = [...categoryArray.map(cat => cat.name)];
    this.pieChartData.labels = [...categoryArray.map(cat => cat.name)];
    this.pieChartData.datasets[0].data = [...categoryArray.map(cat => cat.count)];
  }

  updateBarChart(): void {
    const categoryArray = Object.keys(this.expenseCategoryData)
      .map(key => ({
        id: key,
        ...this.expenseCategoryData[key]
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);

    this.barChartLabels = [...categoryArray.map(cat => cat.name)];
    this.barChartData.labels = [...categoryArray.map(cat => cat.name)];
    
    // ✅ Utiliser les montants convertis
    const convertedData = categoryArray.map(cat => cat.convertedAmount);
    this.barChartData.datasets[0].data = [...convertedData];
    this.barChartData.datasets[0].label = `Montant total (${this.currentCurrency?.symbol || 'TND'})`;

    // ✅ Recréer les options pour forcer la mise à jour de l'axe Y
    this.barChartOptions = {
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

    if (this.chart) {
      this.chart.update();
    }
  }

  updateStatusChart(): void {
    const pendingCount = this.getPendingCount(this.expenseNotes);
    const validatedCount = this.getValidatedCount(this.expenseNotes);
    const rejectedCount = this.getRejectedCount(this.expenseNotes);
    const reimbursedCount = this.expenseNotes.filter(note => note.status === ExpenseStatus.REMBOURSEE).length;
    
    this.doughnutChartData.datasets[0].data = [
      pendingCount,
      validatedCount,
      rejectedCount,
      reimbursedCount
    ];
    
    // Mettre à jour les options du doughnut chart pour les tooltips
    this.doughnutChartOptions = {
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
              
              let status: ExpenseStatus;
              if (label === 'En attente') status = ExpenseStatus.EN_ATTENTE;
              else if (label === 'Validées') status = ExpenseStatus.VALIDEE;
              else if (label === 'Refusées') status = ExpenseStatus.REFUSEE;
              else if (label === 'Remboursées') status = ExpenseStatus.REMBOURSEE;
              else return `${label}: ${value} notes (${percentage}%)`;
              
              const amount = this.getConvertedTotalAmountByStatus(status);
              return [
                `${label}: ${value} notes (${percentage}%)`,
                `Montant: ${this.formatAmount(amount)}`
              ];
            }
          }
        }
      }
    };
    
    if (this.chart) {
      this.chart.update();
    }
  }

  // ============ POPUP AND NOTE MANAGEMENT ============

  selectNote(note: ExpenseNote): void {
    this.selectedNote = note;
    this.showDetailsPopup = true;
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

  onPreviewFile(filename: string): void {
    this.previewFile(filename);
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

  validate(note: ExpenseNote): void {
    if (note.status !== ExpenseStatus.EN_ATTENTE) return;
    
    this.expenseService.validateExpenseNote(note.id!).subscribe({
      next: (updatedNote) => {
        const index = this.expenseNotes.findIndex(n => n.id === updatedNote.id);
        if (index !== -1) {
          this.expenseNotes[index] = updatedNote;
        }
        this.selectedNote = updatedNote;
        this.analyzeExpensesByCategory();
        this.closeDetails();
        this.showSuccess('Note validée avec succès !');
      },
      error: (err) => {
        console.error('Erreur validation:', err);
        this.showError('Erreur lors de la validation');
      }
    });
  }

  reject(note: ExpenseNote): void {
    if (!this.selectedNote || !this.rejectComment.trim()) return;
    
    this.expenseService.refuseExpenseNote(this.selectedNote.id!, this.rejectComment).subscribe({
      next: (updatedNote) => {
        const index = this.expenseNotes.findIndex(n => n.id === updatedNote.id);
        if (index !== -1) {
          this.expenseNotes[index] = updatedNote;
        }
        this.selectedNote = updatedNote;
        this.analyzeExpensesByCategory();
        this.showSuccess('Note refusée avec succès');
        this.closeRejectModal();
        this.closeDetails();
      },
      error: (err) => {
        console.error('Erreur refus:', err);
        this.showError('Erreur lors du refus');
      }
    });
  }

  // ============ MÉTHODES UTILITAIRES ============

  getStatusStats(): { 
    pending: number, 
    validated: number, 
    rejected: number, 
    reimbursed: number,
    total: number 
  } {
    const pending = this.getPendingCount(this.expenseNotes);
    const validated = this.getValidatedCount(this.expenseNotes);
    const rejected = this.getRejectedCount(this.expenseNotes);
    const reimbursed = this.expenseNotes.filter(note => note.status === ExpenseStatus.REMBOURSEE).length;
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

  getTauxValidation(): string {
    const validated = this.getValidatedCount(this.expenseNotes);
    const treated = validated + this.getRejectedCount(this.expenseNotes);
    return treated > 0 ? ((validated / treated) * 100).toFixed(1) : '0.0';
  }

  getTauxTraitement(): string {
    const total = this.expenseNotes.length;
    const pending = this.getPendingCount(this.expenseNotes);
    return total > 0 ? (((total - pending) / total) * 100).toFixed(1) : '0.0';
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

  getStatusText(status?: ExpenseStatus): string {
    if (!status) return 'Inconnu';
    
    switch (status) {
      case ExpenseStatus.VALIDEE: return 'Validée';
      case ExpenseStatus.REFUSEE: return 'Refusée';
      case ExpenseStatus.EN_ATTENTE: return 'En attente';
      case ExpenseStatus.REMBOURSEE: return 'Remboursée';
      default: return 'Inconnu';
    }
  }

  getStatusClass(status?: ExpenseStatus): string {
    if (!status) return 'badge bg-secondary';
    
    switch (status) {
      case ExpenseStatus.VALIDEE: return 'badge bg-success';
      case ExpenseStatus.REFUSEE: return 'badge bg-danger';
      case ExpenseStatus.EN_ATTENTE: return 'badge bg-warning text-dark';
      case ExpenseStatus.REMBOURSEE: return 'badge bg-info';
      default: return 'badge bg-secondary';
    }
  }

  // ============ MÉTHODES POUR LES CATÉGORIES ============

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
      .sort((a, b) => b.totalAmount - a.totalAmount);
  }

  // ============ MÉTHODES POUR LES NOTES ============

  getPendingCount(notes: ExpenseNote[]): number {
    return notes.filter(note => note.status === ExpenseStatus.EN_ATTENTE).length;
  }

  getValidatedCount(notes: ExpenseNote[]): number {
    return notes.filter(note => note.status === ExpenseStatus.VALIDEE).length;
  }

  getRejectedCount(notes: ExpenseNote[]): number {
    return notes.filter(note => note.status === ExpenseStatus.REFUSEE).length;
  }

  getTotalAmount(notes: ExpenseNote[]): number {
    return notes.reduce((total, note) => total + (note.totalAmount || 0), 0);
  }

  getRecentNotes(): ExpenseNote[] {
    const sortedNotes = [...this.expenseNotes].sort((a, b) => {
      const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return dateB - dateA;
    });
    return sortedNotes.slice(0, 6);
  }

  hasMoreNotes(): boolean {
    return this.expenseNotes.length > 6;
  }

  getTotalNotesCount(): number {
    return this.expenseNotes.length;
  }

  getProjectName(projectId: number): string {
    const project = this.projects.find(p => p.id === projectId);
    return project?.name || `Projet #${projectId}`;
  }

  getSelectedEmployeeName(): string {
    if (!this.selectedNote?.employeeId) {
      return 'Chargement…';
    }
    return this.users[this.selectedNote.employeeId] || 'Chargement…';
  }

  // ============ GESTION DES FICHIERS ============

  async previewFile(filename: string): Promise<void> {
    if (!filename) {
      this.showError('Aucun fichier disponible');
      return;
    }
    
    if (!this.selectedNote?.employeeId) {
      this.showError('Information employé manquante');
      return;
    }

    const employeeId = this.selectedNote.employeeId;
    this.downloadingFile = filename;

    try {
      if (this.expenseService.isPreviewable(filename)) {
        await this.expenseService.openFile(employeeId, filename);
        console.log('📂 Fichier ouvert avec succès');
      } else {
        this.downloadJustificatif(filename);
      }
    } catch (error) {
      console.error('❌ Erreur preview fichier:', error);
      this.showError('Erreur lors de la prévisualisation du fichier');
    } finally {
      this.downloadingFile = null;
    }
  }

  downloadJustificatif(filename: string): void {
    if (!filename || !this.selectedNote) {
      this.showError('Aucun fichier disponible');
      return;
    }

    const employeeId = this.selectedNote.employeeId;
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
        this.showSuccess(`Fichier ${filename} téléchargé`);
      },
      error: (err) => {
        console.error('❌ Erreur téléchargement:', err);
        this.downloadingFile = null;
        this.showError('Erreur lors du téléchargement');
      }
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

  // ============ UTILITAIRES UI ============

  private showSuccess(message: string): void {
    alert(`✅ ${message}`);
  }
  
  private showError(message: string): void {
    alert(`❌ ${message}`);
  }

  logout(): void {
    this.ui.showLogoutConfirm = true;
  }

  cancelLogout(): void {
    this.ui.showLogoutConfirm = false;
  }

  async confirmLogout(): Promise<void> {
    this.ui.showLogoutConfirm = false;
    await this.authService.logout();
  }

  navMob(): void {}

  fireOutClick(): void {}

  toggleMobOption() {
    this.menuClass = !this.menuClass;
    this.collapseStyle = this.menuClass ? 'block' : 'none';
  }

  navCollapse() {
    if (this.windowWidth >= 992) {
      this.NavCollapse.emit();
    }
  }

  navCollapseMob() {
    if (this.windowWidth < 992) {
      this.NavCollapsedMob.emit();
    }
  }
  //chatbot
    // ✅ Méthodes optionnelles pour écouter les événements du chatbot
  onChatMessageSent(message: any): void {
    console.log('Message envoyé:', message);
    // Vous pouvez ajouter des analytics, logging, etc.
  }
  
  onChatbotClosed(): void {
    console.log('Chatbot fermé');
    // Sauvegarder l'état si nécessaire
  }
}