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

// Import du composant de détails
import { DetailsPopup } from '../details-popup/details-popup'; // Adjust path as needed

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
    DetailsPopup // Add the details popup component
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
  projects: any[] = []; // For projects data
  users: Record<string, string> = {}; // key = employeeId, value = "Name"

  // ============ POPUP RELATED PROPERTIES ============
  showDetailsPopup = false;
  showRejectModal = false;
  rejectComment = '';
  downloadingFile: string | null = null;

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
    public expenseService: ExpenseApiService,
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
            return `Montant: ${context.raw.toLocaleString('fr-FR', { style: 'currency', currency: ' TND' })}`;
          }
        }
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          callback: (value: any) => {
            return value.toLocaleString('fr-FR') + ' TND';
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
      label: 'Montant total ( TND)',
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

  public doughnutChartLabels: string[] = ['En attente', 'Validées', 'Refusées', 'Remboursées'];
  public doughnutChartData: ChartData<'doughnut'> = {
    labels: this.doughnutChartLabels,
    datasets: [{
      data: [0, 0, 0, 0],
      backgroundColor: [
        'rgba(255, 193, 7, 0.8)',   // En attente - orange/jaune
        'rgba(25, 135, 84, 0.8)',   // Validées - vert
        'rgba(220, 53, 69, 0.8)',   // Refusées - rouge
        'rgba(13, 202, 240, 0.8)'   // Remboursées - bleu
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
        
        // Charger les projets
        return this.expenseService.getProjects().pipe(
          catchError(err => {
            console.error('Failed to fetch projects:', err);
            return of([]);
          })
        );
      }),
      switchMap(projects => {
        this.projects = projects;
        console.log('Projects loaded:', projects);
        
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
              // Store user name in users dictionary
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
        
        // Récupérer toutes les lignes de dépense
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

    this.updateStatusChart();
  }

  // ============ POPUP AND NOTE MANAGEMENT METHODS ============
  
  // Modified selectNote to open popup
  selectNote(note: ExpenseNote): void {
    this.selectedNote = note;
    this.showDetailsPopup = true;
  }

  // Modified closeDetails to close popup
  closeDetails(): void {
    this.showDetailsPopup = false;
    this.selectedNote = null;
  }

  // For details popup close event
  onDetailsPopupClose(): void {
    this.showDetailsPopup = false;
    this.selectedNote = null;
  }

  // For validate event from popup
  onValidateNote(note: ExpenseNote): void {
    this.validate(note);
  }

  // For reject event from popup
  onRejectNote(note: ExpenseNote): void {
    this.openRejectModal();
  }

  // For preview file from popup
  onPreviewFile(filename: string): void {
    this.previewFile(filename);
  }

  // Open reject modal
  openRejectModal(): void {
    if (!this.selectedNote || this.selectedNote.status !== ExpenseStatus.EN_ATTENTE) return;
    this.showRejectModal = true;
    this.rejectComment = '';
  }

  // Close reject modal
  closeRejectModal(): void {
    this.showRejectModal = false;
    this.rejectComment = '';
  }

  // Enhanced validate method
  validate(note: ExpenseNote): void {
    if (note.status !== ExpenseStatus.EN_ATTENTE) return;
    
    this.expenseService.validateExpenseNote(note.id!).subscribe({
      next: (updatedNote) => {
        // Update note in the list
        const index = this.expenseNotes.findIndex(n => n.id === updatedNote.id);
        if (index !== -1) {
          this.expenseNotes[index] = updatedNote;
        }
        
        // Update selected note
        this.selectedNote = updatedNote;
        
        // Update stats
        this.analyzeExpensesByCategory();
        
        // Close popup
        this.closeDetails();
        
        this.showSuccess('Note validée avec succès !');
      },
      error: (err) => {
        console.error('Erreur validation:', err);
        this.showError('Erreur lors de la validation');
      }
    });
  }

  // Enhanced reject method
  reject(note: ExpenseNote): void {
    if (!this.selectedNote || !this.rejectComment.trim()) return;
    
    this.expenseService.refuseExpenseNote(this.selectedNote.id!, this.rejectComment).subscribe({
      next: (updatedNote) => {
        // Update note in the list
        const index = this.expenseNotes.findIndex(n => n.id === updatedNote.id);
        if (index !== -1) {
          this.expenseNotes[index] = updatedNote;
        }
        
        // Update selected note
        this.selectedNote = updatedNote;
        
        // Update stats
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

  // File download methods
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
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);

        this.downloadingFile = null;
        this.showSuccess(`Fichier ${filename} téléchargé`);
      },
      error: () => {
        this.downloadingFile = null;
        this.showError('Erreur lors du téléchargement');
      }
    });
  }

  previewFile(filename: string): void {
    if (!filename) {
      this.showError('Aucun fichier disponible');
      return;
    }
    
    // For PDF and images, open in new tab
    if (filename.endsWith('.pdf') || 
        filename.endsWith('.jpg') || 
        filename.endsWith('.jpeg') || 
        filename.endsWith('.png')) {
      
      const employeeId = this.selectedNote?.employeeId;
      const fileUrl = `http://localhost:8082/api/expenses/files/${employeeId}/${filename}`;
      window.open(fileUrl, '_blank');      
    } else {
      // For other types, download
      this.downloadJustificatif(filename);
    }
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

  // Utility methods for UI notifications
  private showSuccess(message: string): void {
    alert(`✅ ${message}`);
  }
  
  private showError(message: string): void {
    alert(`❌ ${message}`);
  }

  // ============ EXISTING METHODS (KEPT AS IS) ============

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

  // Méthode pour obtenir le pourcentage d'un statut
  getStatusPercentage(count: number): string {
    const total = this.getStatusStats().total;
    return total > 0 ? ((count / total) * 100).toFixed(1) + '%' : '0%';
  }

  // Méthode pour obtenir le nombre de notes remboursées
  getReimbursedCount(): number {
    return this.expenseNotes.filter(note => note.status === ExpenseStatus.REMBOURSEE).length;
  }

  // Méthode pour obtenir le montant total par statut
  getTotalAmountByStatus(status: ExpenseStatus): number {
    return this.expenseNotes
      .filter(note => note.status === status)
      .reduce((total, note) => total + (note.totalAmount || 0), 0);
  }

  // Méthode pour calculer le taux de validation
  getTauxValidation(): string {
    const validated = this.getValidatedCount(this.expenseNotes);
    const treated = validated + this.getRejectedCount(this.expenseNotes);
    return treated > 0 ? ((validated / treated) * 100).toFixed(1) : '0.0';
  }

  // Méthode pour calculer le taux de traitement
  getTauxTraitement(): string {
    const total = this.expenseNotes.length;
    const pending = this.getPendingCount(this.expenseNotes);
    return total > 0 ? (((total - pending) / total) * 100).toFixed(1) : '0.0';
  }

  // Méthode pour obtenir la couleur d'un statut (pour le tableau)
  getStatusColor(status: ExpenseStatus): string {
    switch (status) {
      case ExpenseStatus.EN_ATTENTE: return '#ffc107';
      case ExpenseStatus.VALIDEE: return '#198754';
      case ExpenseStatus.REFUSEE: return '#dc3545';
      case ExpenseStatus.REMBOURSEE: return '#0dcaf0';
      default: return '#6c757d';
    }
  }

  // Ajoutez cette méthode pour mettre à jour les données du doughnut chart :
  updateStatusChart(): void {
    // Calculer les counts par statut
    const pendingCount = this.getPendingCount(this.expenseNotes);
    const validatedCount = this.getValidatedCount(this.expenseNotes);
    const rejectedCount = this.getRejectedCount(this.expenseNotes);
    const reimbursedCount = this.expenseNotes.filter(note => note.status === ExpenseStatus.REMBOURSEE).length;
    
    // Mettre à jour les données du doughnut chart
    this.doughnutChartData.datasets[0].data = [
      pendingCount,
      validatedCount,
      rejectedCount,
      reimbursedCount
    ];
    
    // Rafraîchir le graphique s'il est déjà rendu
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

  // Helper methods for popup
  getProjectName(projectId: number): string {
    const project = this.projects.find(p => p.id === projectId);
    return project?.name || `Projet #${projectId}`;
  }
  
  getStatusText(status?: ExpenseStatus): string {
    switch (status) {
      case ExpenseStatus.VALIDEE: return 'Validée';
      case ExpenseStatus.REFUSEE: return 'Refusée';
      case ExpenseStatus.EN_ATTENTE: return 'En attente';
      case ExpenseStatus.REMBOURSEE: return 'Remboursée';
      default: return 'Inconnu';
    }
  }

  getSelectedEmployeeName(): string {
    if (!this.selectedNote?.employeeId) {
      return 'Chargement…';
    }
    return this.users[this.selectedNote.employeeId] || 'Chargement…';
  }
}