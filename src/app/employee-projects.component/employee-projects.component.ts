import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { CurrencyService, Currency } from '../../services/currency.service';
import { ExpenseApiService } from '../../services/expense-api.service';
import { NotificationService } from '../../services/notification.service';
import { ProjectAdminService } from '../../services/project-admin.service';
import { UiStateService } from '../../services/ui-state.service';
import { AppNotification } from '../model/notification.model';
import { ProjectResponseDTO } from '../model/project.model';
import { Chatbot } from '../chatbot/chatbot';
import { NotificationBellComponent } from '../notification-bell/notification-bell';


interface CalendarDay {
  date: Date | null;
  dayNumber: number;
  projects: ProjectResponseDTO[];
  isCurrentMonth: boolean;
}

@Component({
  selector: 'app-employee-projects-calendar',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, Chatbot,NotificationBellComponent],
  templateUrl: './employee-projects.component.html',
  styleUrls: ['./employee-projects.component.scss']
})
export class EmployeeProjectsComponent implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private notificationService = inject(NotificationService);
  private currencyService = inject(CurrencyService);
  public ui = inject(UiStateService);
  private router = inject(Router);
  showChatbot = true;

  employeeId: string = '';
  employeeName: string = '';
  projects: ProjectResponseDTO[] = [];
  filteredProjects: ProjectResponseDTO[] = [];
  allExpenseNotes: any[] = [];
  
  // Calendrier
  currentDate: Date = new Date();
  currentMonth: number = new Date().getMonth();
  currentYear: number = new Date().getFullYear();
  calendarDays: CalendarDay[] = [];
  
  // Sélection
  selectedDate: Date | null = null;
  selectedProject: ProjectResponseDTO | null = null;
  
  loading = true;
  searchTerm = '';
  statusFilter: 'ALL' | 'ACTIF' | 'INACTIF' | 'CLOTURE' = 'ALL';
  
  // Notifications
  notifications: AppNotification[] = [];
  notificationCount: number = 0;
  
  // Devises
  currencies: Currency[] = [];
  selectedCurrency: string = 'TND';
  currentCurrency: Currency | null = null;
  
  // Statistiques
  totalExpenseNotes = 0;
  validatedExpenseNotes = 0;
  pendingExpenseNotes = 0;
  totalAmount = 0;
  
  // Mois en français
  monthNames: string[] = [
    'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
    'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
  ];

    private subscriptions: Subscription = new Subscription();

// Dans votre composant, modifiez la partie PAGINATION :

// ==================== PAGINATION ====================
currentPage: number = 1;
itemsPerPage: number = 5;
totalPages: number = 0;
Math = Math;

  constructor(
    private projectAdminService: ProjectAdminService,
    private expenseService: ExpenseApiService,
  ) {}

  ngOnInit(): void {
    this.loadUserInfo();
    this.initializeCurrency();
    this.loadProjects();
    this.loadExpenseNotes();
    this.generateCalendar();
  }

  
// Getter pour les projets paginés
get paginatedProjects(): ProjectResponseDTO[] {
  const start = (this.currentPage - 1) * this.itemsPerPage;
  const end = start + this.itemsPerPage;
  return this.filteredProjects.slice(start, end);
}

// Getter pour les pages
get pages(): number[] {
  const pagesArray: number[] = [];
  for (let i = 1; i <= this.totalPages; i++) {
    pagesArray.push(i);
  }
  return pagesArray;
}

// Méthode pour calculer totalPages
calculateTotalPages(): void {
  this.totalPages = Math.ceil(this.filteredProjects.length / this.itemsPerPage);
  console.log('📊 totalPages calculé:', this.totalPages, 'pour', this.filteredProjects.length, 'projets');
  
  // S'assurer que currentPage n'est pas supérieur au nombre total de pages
  if (this.currentPage > this.totalPages && this.totalPages > 0) {
    this.currentPage = this.totalPages;
  }
}

// Changer de page
changePage(page: number): void {
  if (page >= 1 && page <= this.totalPages) {
    this.currentPage = page;
    console.log('📄 Page changée:', page);
  }
}

  get currentMonthName(): string {
    return this.monthNames[this.currentMonth];
  }
// ==================== PROJETS DU MOIS COURANT (INDÉPENDANT DU CALENDRIER) ====================
getCurrentMonthProjectsReal(): ProjectResponseDTO[] {
  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth(); // 0 = Janvier, 11 = Décembre
  
  const startOfMonth = new Date(currentYear, currentMonth, 1);
  const endOfMonth = new Date(currentYear, currentMonth + 1, 0);
  
  return this.projects.filter(project => {
    if (!project.startDate) return false;
    const startDate = new Date(project.startDate);
    const endDate = project.endDate ? new Date(project.endDate) : startDate;
    
    // Vérifier si le projet chevauche le mois courant
    return (startDate <= endOfMonth && endDate >= startOfMonth);
  });
}


  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  loadUserInfo(): void {
    this.employeeId = this.authService.getEmployeeId() || localStorage.getItem('employeeId') || '';
    this.employeeName = this.authService.getFullName() || 'Utilisateur';
  }

  // ==================== MÉTHODES DE CALENDRIER ====================

  generateCalendar(): void {
    const firstDay = new Date(this.currentYear, this.currentMonth, 1);
    const lastDay = new Date(this.currentYear, this.currentMonth + 1, 0);
    
    // Ajuster pour commencer par lundi (0 = dimanche, 1 = lundi, ...)
    let startOffset = firstDay.getDay() - 1;
    if (startOffset < 0) startOffset = 6; // Si dimanche, offset = 6
    
    const daysInMonth = lastDay.getDate();
    const calendarDays: CalendarDay[] = [];
    
    // Jours du mois précédent
    for (let i = 0; i < startOffset; i++) {
      calendarDays.push({
        date: null,
        dayNumber: 0,
        projects: [],
        isCurrentMonth: false
      });
    }
    
    // Jours du mois courant
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(this.currentYear, this.currentMonth, day);
      calendarDays.push({
        date: date,
        dayNumber: day,
        projects: this.getProjectsForDate(date),
        isCurrentMonth: true
      });
    }
    
    // Compléter pour avoir 6 semaines (42 jours)
    const remainingDays = 42 - calendarDays.length;
    for (let i = 0; i < remainingDays; i++) {
      calendarDays.push({
        date: null,
        dayNumber: 0,
        projects: [],
        isCurrentMonth: false
      });
    }
    
    this.calendarDays = calendarDays;
  }

  getProjectsForDate(date: Date): ProjectResponseDTO[] {
    return this.projects.filter(project => {
      if (!project.startDate) return false;
      const startDate = new Date(project.startDate);
      const endDate = project.endDate ? new Date(project.endDate) : startDate;
      
      // Vérifier si la date est entre startDate et endDate
      return date >= startDate && date <= endDate;
    });
  }

  getProjectInitials(name: string): string {
    const words = name.split(' ');
    if (words.length === 1) return words[0].substring(0, 2).toUpperCase();
    return (words[0][0] + words[words.length - 1][0]).toUpperCase();
  }

  isToday(date: Date | null): boolean {
    if (!date) return false;
    const today = new Date();
    return date.getDate() === today.getDate() &&
           date.getMonth() === today.getMonth() &&
           date.getFullYear() === today.getFullYear();
  }

  previousMonth(): void {
    if (this.currentMonth === 0) {
      this.currentMonth = 11;
      this.currentYear--;
    } else {
      this.currentMonth--;
    }
    this.generateCalendar();
  }

  nextMonth(): void {
    if (this.currentMonth === 11) {
      this.currentMonth = 0;
      this.currentYear++;
    } else {
      this.currentMonth++;
    }
    this.generateCalendar();
  }

  goToToday(): void {
    const today = new Date();
    this.currentMonth = today.getMonth();
    this.currentYear = today.getFullYear();
    this.generateCalendar();
  }

  selectDate(date: Date): void {
    this.selectedDate = date;
    console.log('Date sélectionnée:', date);
  }

  showProjectDetails(project: ProjectResponseDTO): void {
    this.selectedProject = project;
  }

  closeProjectModal(): void {
    this.selectedProject = null;
  }

  getCurrentMonthProjects(): ProjectResponseDTO[] {
    const startOfMonth = new Date(this.currentYear, this.currentMonth, 1);
    const endOfMonth = new Date(this.currentYear, this.currentMonth + 1, 0);
    
    return this.projects.filter(project => {
      if (!project.startDate) return false;
      const startDate = new Date(project.startDate);
      const endDate = project.endDate ? new Date(project.endDate) : startDate;
      
      return (startDate <= endOfMonth && endDate >= startOfMonth);
    });
  }

  // ==================== MÉTHODES DE DEVISE ====================
  
  initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.subscriptions.add(
      this.currencyService.currentCurrency$.subscribe(currency => {
        this.currentCurrency = currency;
        this.selectedCurrency = currency?.code || 'TND';
      })
    );
    
    if (this.employeeId) {
      this.currencyService.loadUserPreference(this.employeeId);
    }
  }

  onCurrencyChange(): void {
    this.currencyService.setCurrentCurrency(this.selectedCurrency);
    if (this.employeeId) {
      this.currencyService.saveUserPreference(this.employeeId, this.selectedCurrency);
    }
  }

  changeCurrency(currencyCode: string): void {
    this.currencyService.setCurrentCurrency(currencyCode);
    if (this.employeeId) {
      this.currencyService.saveUserPreference(this.employeeId, currencyCode);
    }
  }

  getConvertedAmount(amount: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND' || !amount) {
      return amount;
    }
    return this.currencyService.convertAmount(amount, 'TND', this.currentCurrency.code);
  }

  // ==================== MÉTHODES DE CHARGEMENT ====================

  loadProjects(): void {
    this.loading = true;
    this.subscriptions.add(
      this.projectAdminService.getUserAllProjects(this.employeeId).subscribe({
        next: (projects) => {
          this.projects = projects;
          this.filteredProjects = projects;
           this.calculateTotalPages(); // AJOUTER ICI
          this.generateCalendar();
          this.generateNotifications();
          this.loading = false;
        },
        error: (err) => {
          console.error('❌ Erreur chargement projets:', err);
          this.loading = false;
        }
      })
    );
  }

  loadExpenseNotes(): void {
    this.subscriptions.add(
      this.expenseService.getNotesByEmployee(this.employeeId).subscribe({
        next: (notes) => {
          this.allExpenseNotes = notes;
          this.calculateExpenseStats();
        },
        error: (err) => {
          console.error('❌ Erreur chargement notes:', err);
        }
      })
    );
  }

  calculateExpenseStats(): void {
    this.totalExpenseNotes = this.allExpenseNotes.length;
    this.validatedExpenseNotes = this.allExpenseNotes.filter((n: any) => n.status === 'VALIDEE').length;
    this.pendingExpenseNotes = this.allExpenseNotes.filter((n: any) => n.status === 'EN_ATTENTE').length;
    this.totalAmount = this.allExpenseNotes.reduce((sum, note: any) => sum + (note.totalAmount || 0), 0);
  }

  getProjectExpenseCount(projectId: number): number {
    return this.allExpenseNotes.filter((note: any) => note.projectId === projectId).length;
  }

  getProjectsByStatus(status: string): ProjectResponseDTO[] {
    return this.projects.filter(p => p.status === status);
  }

  getPieChartGradient(): string {
    const active = this.getProjectsByStatus('ACTIF').length;
    const inactive = this.getProjectsByStatus('INACTIF').length;
    const closed = this.getProjectsByStatus('CLOTURE').length;
    const total = this.projects.length || 1;
    
    const activePercent = (active / total) * 100;
    const inactivePercent = (inactive / total) * 100;
    
    return `conic-gradient(
      #28a745 0% ${activePercent}%,
      #ffc107 ${activePercent}% ${activePercent + inactivePercent}%,
      #6c757d ${activePercent + inactivePercent}% 100%
    )`;
  }

  getStatusLabel(status: string): string {
    switch (status) {
      case 'ACTIF': return 'En cours';
      case 'INACTIF': return 'Inactif';
      case 'CLOTURE': return 'Clôturé';
      default: return status;
    }
  }

  // ==================== FILTRES ====================

  filterByStatus(status: 'ALL' | 'ACTIF' | 'INACTIF' | 'CLOTURE'): void {
    if (this.statusFilter === status) {
      this.statusFilter = 'ALL';
    } else {
      this.statusFilter = status;
    }
    this.filterProjects();
  }

filterProjects(): void {
  let filtered = [...this.projects];
  
  if (this.statusFilter !== 'ALL') {
    filtered = filtered.filter(p => p.status === this.statusFilter);
  }
  
  if (this.searchTerm) {
    const term = this.searchTerm.toLowerCase().trim();
    filtered = filtered.filter(p => 
      p.name.toLowerCase().includes(term) ||
      p.code.toLowerCase().includes(term) ||
      (p.description && p.description.toLowerCase().includes(term))
    );
  }
  
  this.filteredProjects = filtered;
  this.currentPage = 1; // Reset à la première page
  this.calculateTotalPages(); // AJOUTER ICI
}

  // ==================== NOTIFICATIONS ====================

  private generateNotifications(): void {
    this.notifications = this.notificationService.generateExpenseNotifications(this.allExpenseNotes, this.employeeId);
    this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.employeeId);
  }

  markNotificationAsRead(notification: AppNotification): void {
    //this.notificationService.markAsRead(notification.id);
    notification.read = true;
    this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.employeeId);
  }

  // ==================== UTILITAIRES ====================

  getInitials(): string {
    if (!this.employeeName) return 'U';
    const names = this.employeeName.split(' ');
    if (names.length === 1) return names[0].charAt(0).toUpperCase();
    return (names[0].charAt(0) + names[names.length - 1].charAt(0)).toUpperCase();
  }
// ==================== GRAPHIQUE DES NOTES PAR PROJET ====================
getExpenseNotesByProjectData(): { labels: string[], data: number[], colors: string[] } {
  if (!this.projects.length || !this.allExpenseNotes.length) {
    return { labels: [], data: [], colors: [] };
  }
  
  // Compter les notes par projet
  const projectNotesMap = new Map<number, { name: string, count: number }>();
  
  // Initialiser avec tous les projets (même ceux sans notes)
  this.projects.forEach(project => {
    projectNotesMap.set(project.id, { name: project.name, count: 0 });
  });
  
  // Compter les notes
  this.allExpenseNotes.forEach((note: any) => {
    if (note.projectId && projectNotesMap.has(note.projectId)) {
      const projectData = projectNotesMap.get(note.projectId)!;
      projectData.count += 1;
      projectNotesMap.set(note.projectId, projectData);
    }
  });
  
  // Convertir en tableau et trier par nombre de notes (décroissant)
  const sortedProjects = Array.from(projectNotesMap.entries())
    .map(([id, data]) => ({
      projectId: id,
      projectName: data.name,
      count: data.count
    }))
    .sort((a, b) => b.count - a.count)
    .filter(item => item.count > 0); // Ne garder que les projets avec des notes
  
  // Préparer les données pour le graphique
  const colors = ['#de511a', '#28a745', '#ffc107', '#17a2b8', '#6c757d', '#dc3545', '#fd7e14', '#20c997'];
  
  return {
    labels: sortedProjects.map(item => item.projectName.length > 12 ? item.projectName.substring(0, 10) + '...' : item.projectName),
    data: sortedProjects.map(item => item.count),
    colors: sortedProjects.map((_, index) => colors[index % colors.length])
  };
}
// Ajoutez cette méthode
goToProjectNotes(projectId: number): void {
  // Fermer le popup
  this.closeProjectModal();
  
  // Rediriger vers la page des notes avec le projectId en paramètre
  this.router.navigate(['/Myexpense-notes'], { 
    queryParams: { 
      project: projectId,
      fromProjects: '1'  // Optionnel : pour savoir qu'on vient de la page projets
    } 
  });
}
// Calculer la largeur des barres pour le graphique
getBarWidth(count: number): string {
  const maxCount = Math.max(...this.getExpenseNotesByProjectData().data, 1);
  const percentage = (count / maxCount) * 100;
  return percentage + '%';
}

// Obtenir le total des notes
getTotalNotesCount(): number {
  return this.allExpenseNotes.length;
}

// Obtenir le projet avec le plus de notes
getTopProject(): string {
  const data = this.getExpenseNotesByProjectData();
  if (data.labels.length > 0 && data.data.length > 0) {
    return data.labels[0];
  }
  return 'Aucun';
}
  // ==================== DÉCONNEXION ====================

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
  //chatbot
    // Méthode appelée quand un message est envoyé
  onChatMessageSent(message: any): void {
    console.log('📨 Message envoyé au chatbot depuis MyExpenseNotes:', message);
    // Vous pouvez ajouter des analytics ou logging ici
  }
  
  // Méthode appelée quand le chatbot est fermé
  onChatbotClosed(): void {
    console.log('🚪 Chatbot fermé depuis MyExpenseNotes');
    // Vous pouvez sauvegarder l'état ou effectuer des actions
  }
}