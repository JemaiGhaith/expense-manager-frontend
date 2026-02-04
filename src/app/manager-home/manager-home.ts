import { Component, inject, OnInit, output, ViewChild } from '@angular/core';
import { KeycloakService } from 'keycloak-angular';
import { ExpenseApiService } from '../../services/expense-api.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ExpenseNote, ExpenseStatus, ExpenseLine, Category } from '../model/expense-note.model';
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
    BaseChartDirective
  ],
  templateUrl: './manager-home.html',
  styleUrl: './manager-home.scss',
})
export class ManagerHome implements OnInit {

  private authService = inject(AuthService);

  expenseNotes: ExpenseNote[] = [];
  selectedNote: ExpenseNote | null = null;
  categories: Category[] = []; // NOUVEAU : Liste des catégories
  expenseLines: ExpenseLine[] = []; // NOUVEAU : Toutes les lignes de dépense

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

  ui = { showLogoutConfirm: false };

  constructor(
    private expenseService: ExpenseApiService,
    private keycloak: KeycloakService,
    private userService: UserApiService,
  ) {
    this.menuClass = false;
    this.collapseStyle = 'none';
    this.windowWidth = window.innerWidth;
  }

  // ============ PROPRIÉTÉS POUR LES CHARTS ============
  @ViewChild(BaseChartDirective) chart: BaseChartDirective | undefined;
  
  // Données pour le graphique par catégorie de dépense
  expenseCategoryData: { [key: string]: { 
    name: string; 
    count: number; 
    totalAmount: number;
    average: number;
  } } = {};
  
  // Configuration du Pie Chart pour les catégories de dépenses
  public pieChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'right',
        labels: {
          font: {
            size: 12
          },
          padding: 20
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

  // Configuration du Bar Chart pour les montants par catégorie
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
  
  // Propriétés pour les couleurs des badges
  public chartColors: string[] = [
    '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', 
    '#9966FF', '#FF9F40', '#8AC926', '#1982C4',
    '#6A4C93', '#FF595E', '#FF9AA2', '#A8E6CF'
  ];
  // ============ FIN DES PROPRIÉTÉS ============

  ngOnInit(): void {
    this.loadAllData();
  }

  // NOUVELLE MÉTHODE : Charger toutes les données nécessaires
  loadAllData(): void {
    this.loading = true;
    
    // Charger les catégories d'abord
    this.expenseService.getCategories().pipe(
      switchMap(categories => {
        this.categories = categories;
        console.log('Categories loaded:', categories);
        
        // Charger toutes les notes de frais
        return this.expenseService.getAllExpenseNotes();
      }),
      switchMap(notes => {
        console.log('Expense notes fetched:', notes);

        // Pour chaque note, charger l'utilisateur et les lignes de dépense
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
              // Stocker les lignes dans la note
              (note as any).expenseLines = lines;
              return note;
            })
          )
        );

        return forkJoin(noteObservables);
      })
    ).subscribe({
      next: (updatedNotes) => {
        this.expenseNotes = updatedNotes;
        
        // Récupérer toutes les lignes de dépense
        this.expenseLines = this.expenseNotes.flatMap(note => 
          (note as any).expenseLines || []
        );
        
        console.log('All data loaded:', {
          notes: this.expenseNotes,
          lines: this.expenseLines,
          categories: this.categories
        });
        
        this.loading = false;
        
        // Analyser les données pour les statistiques par catégorie
        this.analyzeExpensesByCategory();
      },
      error: (err) => {
        console.error('Error loading all data:', err);
        this.error = true;
        this.loading = false;
      }
    });
  }

  // ============ MÉTHODE POUR ANALYSER LES DÉPENSES PAR CATÉGORIE ============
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

  // Méthode pour obtenir le nom d'une catégorie
  getCategoryName(categoryId?: number): string {
    if (!categoryId) return 'Non catégorisé';
    const category = this.categories.find(c => c.id === categoryId);
    return category?.name || `Catégorie ${categoryId}`;
  }

  updateCharts(): void {
    // Convertir en tableau et trier par montant total (décroissant)
    const categoryArray = Object.keys(this.expenseCategoryData)
      .map(key => ({
        id: key,
        ...this.expenseCategoryData[key]
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);

    // Mise à jour des labels et données
    this.pieChartLabels = categoryArray.map(cat => cat.name);
    this.pieChartData.labels = categoryArray.map(cat => cat.name);
    this.pieChartData.datasets[0].data = categoryArray.map(cat => cat.count);

    this.barChartLabels = categoryArray.map(cat => cat.name);
    this.barChartData.labels = categoryArray.map(cat => cat.name);
    this.barChartData.datasets[0].data = categoryArray.map(cat => cat.totalAmount);

    // Rafraîchir les graphiques s'ils sont déjà rendus
    if (this.chart) {
      this.chart.update();
    }
  }

  // ============ MÉTHODES POUR LES CHARTS ============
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

  // Méthode pour calculer le total des dépenses
  getTotalExpensesCount(): number {
    return Object.values(this.expenseCategoryData)
      .reduce((sum, cat) => sum + cat.count, 0);
  }

  // Méthode pour calculer le montant total de toutes les dépenses
  getTotalExpensesAmount(): number {
    return Object.values(this.expenseCategoryData)
      .reduce((sum, cat) => sum + cat.totalAmount, 0);
  }

  // Méthode pour vérifier si on a des données
  hasExpenseData(): boolean {
    return this.expenseCategoryData && Object.keys(this.expenseCategoryData).length > 0;
  }

  // Méthode pour obtenir le pourcentage d'une catégorie
  getCategoryPercentage(categoryId: string): string {
    const total = this.getTotalExpensesAmount();
    const categoryTotal = this.getCategoryTotal(categoryId);
    return total > 0 ? ((categoryTotal / total) * 100).toFixed(1) + '%' : '0%';
  }

  // Méthode pour obtenir les catégories triées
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
  // ============ FIN DES MÉTHODES ============

  // ✅ Méthodes existantes pour les statistiques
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

  getStatusClass(status?: ExpenseStatus): string {
    switch (status) {
      case ExpenseStatus.VALIDEE: return 'badge bg-success';
      case ExpenseStatus.REFUSEE: return 'badge bg-danger';
      case ExpenseStatus.EN_ATTENTE: return 'badge bg-warning text-dark';
      case ExpenseStatus.REMBOURSEE: return 'badge bg-info';
      default: return 'badge bg-secondary';
    }
  }

  selectNote(note: ExpenseNote): void {
    this.selectedNote = note;
  }

  closeDetails(): void {
    this.selectedNote = null;
  }

  validate(note: ExpenseNote): void {
    if (note.status !== ExpenseStatus.EN_ATTENTE) return;
    note.status = ExpenseStatus.VALIDEE;
  }

  reject(note: ExpenseNote): void {
    if (note.status !== ExpenseStatus.EN_ATTENTE) return;
    note.status = ExpenseStatus.REFUSEE;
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

  navMob(): void {
    // Optional: logic for mobile menu
  }

  fireOutClick(): void {
    // Optional: logic when clicking outside sidebar
  }

  // public method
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
  

  // Méthode pour obtenir les 6 notes les plus récentes
getRecentNotes(): ExpenseNote[] {
  // Trier les notes par date de création (du plus récent au plus ancien)
  const sortedNotes = [...this.expenseNotes].sort((a, b) => {
    const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return dateB - dateA; // Décroissant
  });
  
  // Retourner seulement les 6 premières
  return sortedNotes.slice(0, 6);
}

// Optionnel : Méthode pour vérifier s'il y a plus de 6 notes
hasMoreNotes(): boolean {
  return this.expenseNotes.length > 6;
}

// Optionnel : Méthode pour obtenir le nombre total de notes
getTotalNotesCount(): number {
  return this.expenseNotes.length;
}
}