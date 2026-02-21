import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { of, forkJoin } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { CurrencyService, Currency } from '../../services/currency.service';
import { AuthService } from '../../services/auth.service';
import { UiStateService } from '../../services/ui-state.service';
import { CategoryService, Category, CategoryField } from '../../services/category.service';
import { NotificationService, Notification } from '../../services/notification.service';
import { ExpenseApiService } from '../../services/expense-api.service';
import { ExpenseNote } from '../model/expense-note.model';
import { NgScrollbarModule } from 'ngx-scrollbar';
import { NavLeftComponent } from '../Dashboard/theme/layout/admin/nav-bar/nav-left/nav-left.component';
import { NavRightComponent } from '../Dashboard/theme/layout/admin/nav-bar/nav-right/nav-right.component';
import { NavGroupComponent } from '../Dashboard/theme/layout/admin/navigation/nav-content/nav-group/nav-group.component';
import { CardComponent } from '../Dashboard/theme/shared/components/card/card.component';
import { SharedModule } from '../Dashboard/theme/shared/shared.module';
import { DetailsPopup } from '../details-popup/details-popup';
declare var bootstrap: any;

// Interface étendue pour Category avec les propriétés optionnelles
export interface ExtendedCategory extends Category {
  createdAt?: string;
  updatedAt?: string;
}

// Interface pour les règles d'alerte
interface AlertRule {
  name: string;
  code: string;
  description: string;
  icon: string;
  color: string;
  severity: 'info' | 'warning' | 'danger';
  action?: string;
}

// Interface pour la FAQ
interface FAQ {
  question: string;
  answer: string;
}

// Interface pour l'état du chatbot
interface ChatbotState {
  showChatbot: boolean;
  messages: ChatMessage[];
}

interface ChatMessage {
  type: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

@Component({
  selector: 'app-rules',
  templateUrl: './rules.html',
  styleUrls: ['./rules.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink,NgScrollbarModule,
    NavGroupComponent,
    CardComponent,
    SharedModule,
    NavLeftComponent,
    NavRightComponent,
    ]
})
export class Rules implements OnInit {
  private authService = inject(AuthService);
  private notificationService = inject(NotificationService);
  public categoryService = inject(CategoryService);
  private expenseApi = inject(ExpenseApiService);
  private currencyService = inject(CurrencyService);
  
  public ui = inject(UiStateService);

  // Données utilisateur
  employeeName: string = '';
  currentEmployeeId: string = '';
  userRole: string = 'EMPLOYEE';
  notifications: Notification[] = [];
  notificationCount = 0;

  // Devises
  currencies: Currency[] = [];
  currentCurrency: Currency | null = null;

  // Catégories et règles
  categories: Category[] = [];
  filteredCategories: Category[] = [];
  alertRules: AlertRule[] = [];
  alertRulesCount = 0;
  workflowSteps = 5;
  
  // Filtres
  activeFilter: 'all' | 'plafonds' | 'documents' | 'workflow' = 'all';
  searchTerm: string = '';
  
  // Statistiques
  maxPlafond: number = 1000;
  maxPlafondInTND: number = 1000; // Pour les barres de progression
  
  // Catégorie sélectionnée pour le modal
  selectedCategory: ExtendedCategory | null = null;
  openFaqIndex: number | null = null;
 
  // État du chatbot
  chatbotState: ChatbotState = {
    showChatbot: false,
    messages: [
      {
        type: 'assistant',
        content: 'Bonjour ! Je suis votre assistant. Posez-moi vos questions sur les règles de remboursement.',
        timestamp: new Date()
      }
    ]
  };
  
  // FAQs
  faqs: FAQ[] = [
    {
      question: "Comment sont calculés les remboursements partiels ?",
      answer: "Si votre dépense dépasse le plafond de la catégorie, vous serez remboursé uniquement jusqu'à concurrence du plafond. La différence reste à votre charge."
    },
    {
      question: "Que faire si mon justificatif est illisible ?",
      answer: "Le système générera une alerte 'JUSTIFICATIF_ILLISIBLE'. Vous pouvez quand même soumettre la note, mais elle sera examinée manuellement par l'administrateur."
    },
    {
      question: "Puis-je être remboursé sans justificatif ?",
      answer: "Non, un justificatif valide est obligatoire pour chaque ligne de frais. Sans justificatif, la note sera refusée."
    },
    {
      question: "Combien de temps faut-il pour être remboursé ?",
      answer: "Le délai standard est de 5 jours ouvrables après validation complète (manager + admin)."
    }
  ];

  // ===== PROPRIÉTÉS POUR FILTRAGE ET PAGINATION =====
  categoryFilters = {
    search: '',
    minPlafond: null as number | null,
    maxPlafond: null as number | null,
    active: 'all' as 'all' | 'active' | 'inactive',
    sortBy: 'name' as 'name' | 'plafond' | 'name_desc' | 'plafond_desc'
  };
  
  // Pagination
  currentPage = 1;
  itemsPerPage = 6;
  totalItems = 0;
  
  // Catégories paginées
  paginatedCategories: Category[] = [];
  
  // Filtres disponibles (en TND)
  availableFilters = {
    minPlafond: 0,
    maxPlafond: 1000
  };

  // Pour utiliser Math dans le template
  Math = Math;

  // ====================
  // LIFECYCLE HOOKS
  // ====================
  
  ngOnInit(): void {
    this.loadCurrentUser();
    this.loadCurrencies();
    this.loadCategories();
    this.loadAlertRules();
    this.loadNotifications();
  }

  // ====================
  // MÉTHODES DE DEVISE
  // ====================

  /**
   * Charge les devises disponibles
   */
  private loadCurrencies(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencyService.currentCurrency$.subscribe(currency => {
      this.currentCurrency = currency;
    });
    
    // Charger la préférence utilisateur si connecté
    if (this.currentEmployeeId) {
      this.currencyService.loadUserPreference(this.currentEmployeeId);
    }
  }

  /**
   * Change la devise
   */
  changeCurrency(currencyCode: string): void {
    this.currencyService.setCurrentCurrency(currencyCode);
    if (this.currentEmployeeId) {
      this.currencyService.saveUserPreference(this.currentEmployeeId, currencyCode);
    }
  }

  /**
   * Convertit un montant de TND vers la devise courante
   */
  convertAmount(amountInTND: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND' || !amountInTND) {
      return amountInTND;
    }
    return this.currencyService.convertAmount(amountInTND, 'TND', this.currentCurrency.code);
  }

  /**
   * Retourne le plafond converti d'une catégorie
   */
  getConvertedPlafond(plafond: number | undefined | null): number {
    if (!plafond) return 0;
    return this.convertAmount(plafond);
  }

  /**
   * Retourne le plafond moyen converti
   */
  getConvertedAveragePlafond(): number {
    const avgInTND = this.getAveragePlafond();
    return this.convertAmount(avgInTND);
  }

  /**
   * Retourne le pourcentage du plafond converti (utilise toujours la valeur TND pour le calcul)
   */
  getConvertedPlafondPercentage(plafond: number | undefined | null): number {
    return this.getPlafondPercentage(plafond);
  }

  /**
   * Retourne le plafond minimum converti pour les filtres
   */
  getConvertedMinPlafond(): number {
    return this.convertAmount(this.availableFilters.minPlafond);
  }

  /**
   * Retourne le plafond maximum converti pour les filtres
   */
  getConvertedMaxPlafond(): number {
    return this.convertAmount(this.availableFilters.maxPlafond);
  }

  /**
   * Convertit un montant pour l'affichage
   */
  getConvertedAmount(amountInTND: number): number {
    return this.convertAmount(amountInTND);
  }

  // ====================
  // MÉTHODES UTILISATEUR
  // ====================

  /**
   * Charge les informations de l'utilisateur connecté
   */
private loadCurrentUser(): void {
  // Récupérer le nom complet depuis AuthService
  this.employeeName = this.authService.getFullName() || 'Utilisateur';
  
  // Récupérer l'ID employé depuis localStorage (déjà fait dans AuthService)
  this.currentEmployeeId = this.authService.getEmployeeId() || '';
  
  // ✅ Récupérer le rôle depuis AuthService
  if (this.authService.isAdmin()) {
    this.userRole = 'ADMIN';
  } else if (this.authService.hasRole('MANAGER')) {
    this.userRole = 'MANAGER';
  } else {
    this.userRole = 'EMPLOYEE';
  }
  
  // Sauvegarder le rôle dans localStorage pour utilisation dans les templates
  localStorage.setItem('userRole', this.userRole);
  
  console.log('👤 Utilisateur connecté:', { 
    name: this.employeeName, 
    role: this.userRole,
    id: this.currentEmployeeId,
    departmentId: this.authService.getDepartmentId()
  });
}

  /**
   * Retourne la route du profil selon le rôle
   */
  getProfileRoute(): string[] {
    switch(this.userRole) {
      case 'MANAGER': return ['/manager/profile'];
      case 'ADMIN': return ['/admin/profile'];
      default: return ['/employee/profile'];
    }
  }

  /**
   * Retourne la route des paramètres selon le rôle
   */
  getSettingsRoute(): string[] {
    switch(this.userRole) {
      case 'MANAGER': return ['/manager/settings'];
      case 'ADMIN': return ['/admin/settings'];
      default: return ['/employee/settings'];
    }
  }

  /**
   * Retourne les initiales de l'utilisateur pour l'avatar
   */
  getInitials(): string {
    if (!this.employeeName) return 'U';
    const names = this.employeeName.split(' ');
    if (names.length === 1) return names[0].charAt(0).toUpperCase();
    return (names[0].charAt(0) + names[names.length - 1].charAt(0)).toUpperCase();
  }

  // ====================
  // CHARGEMENT DES DONNÉES
  // ====================

  /**
   * Charge les catégories de dépenses
   */
  private loadCategories(): void {
    this.categoryService.getActiveCategoriesForEmployees().subscribe({
      next: (data) => {
        this.categories = data;
        this.filteredCategories = [...this.categories];
        this.calculateMaxPlafond();
        this.updatePlafondRange();
        this.applyFilters();
      },
      error: (err) => {
        console.error('Erreur chargement catégories:', err);
      }
    });
  }

  /**
   * Charge les règles d'alertes
   */
  private loadAlertRules(): void {
    this.alertRules = [
      {
        name: 'Dépassement plafond',
        code: 'ALERTE_MONTANT_PLAFOND',
        description: 'Le montant saisi dépasse le plafond autorisé pour cette catégorie',
        icon: 'exclamation-triangle',
        color: '#ffc107',
        severity: 'warning',
        action: 'Remboursement partiel automatique'
      },
      {
        name: 'Facture en double',
        code: 'ALERTE_FACTURE_DOUBLE',
        description: 'Une facture similaire a déjà été soumise récemment',
        icon: 'files',
        color: '#dc3545',
        severity: 'danger',
        action: 'Vérification manuelle'
      },
      {
        name: 'Justificatif illisible',
        code: 'ALERTE_JUSTIFICATIF_ILLISIBLE',
        description: 'La qualité du justificatif est insuffisante pour l\'OCR',
        icon: 'file-earmark-image',
        color: '#fd7e14',
        severity: 'warning',
        action: 'Re-scan ou original'
      },
      {
        name: 'Date incohérente',
        code: 'ALERTE_DATE_INCOHERENTE',
        description: 'La date de la dépense est incohérente (week-end/jour férié)',
        icon: 'calendar2-x',
        color: '#6f42c1',
        severity: 'info',
        action: 'Justificatif requis'
      }
    ];
    this.alertRulesCount = this.alertRules.length;
  }

  /**
   * Charge les notifications de l'utilisateur
   */
  private loadNotifications(): void {
    if (!this.currentEmployeeId) return;
    
    this.expenseApi.getNotesByEmployee(this.currentEmployeeId).subscribe({
      next: (notes) => {
        this.loadExpenseLinesForNotes(notes);
      },
      error: () => {
        this.notifications = [];
        this.notificationCount = 0;
      }
    });
  }

  /**
   * Charge les lignes des notes de frais
   */
  private loadExpenseLinesForNotes(notes: ExpenseNote[]): void {
    if (notes.length === 0) {
      this.notifications = [];
      this.notificationCount = 0;
      return;
    }
    
    const lineObservables = notes.map(note =>
      this.expenseApi.getExpenseLines(note.id!).pipe(
        catchError(err => {
          console.error(`Erreur chargement lignes pour note ${note.id}:`, err);
          return of([]);
        })
      )
    );

    forkJoin(lineObservables).subscribe({
      next: (linesArrays) => {
        notes.forEach((note, index) => {
          (note as any).expenseLines = linesArrays[index];
        });
        
        this.notifications = this.notificationService.generateExpenseNotifications(
          notes, this.currentEmployeeId
        );
        
        this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.currentEmployeeId);
      },
      error: (err) => {
        console.error('Erreur chargement lignes:', err);
        this.notifications = this.notificationService.generateExpenseNotifications(notes, this.currentEmployeeId);
        this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.currentEmployeeId);
      }
    });
  }

  // ====================
  // MÉTHODES DE FILTRAGE
  // ====================

  /**
   * Filtre les règles par catégorie
   */
  filterRules(filter: 'all' | 'plafonds' | 'documents' | 'workflow'): void {
    this.activeFilter = filter;
    this.applySearchFilter();
  }

  /**
   * Applique le filtre de recherche textuelle
   */
  private applySearchFilter(): void {
    if (!this.searchTerm.trim()) {
      this.filteredCategories = [...this.categories];
      return;
    }

    const term = this.searchTerm.toLowerCase().trim();
    this.filteredCategories = this.categories.filter(cat => 
      cat.name.toLowerCase().includes(term) ||
      cat.fields?.some(f => f.fieldName.toLowerCase().includes(term))
    );
  }

  /**
   * Applique tous les filtres aux catégories
   */
  applyFilters(): void {
    let filtered = [...this.categories];
    
    // Filtre par recherche textuelle
    if (this.categoryFilters.search.trim()) {
      const term = this.categoryFilters.search.toLowerCase().trim();
      filtered = filtered.filter(cat => 
        cat.name.toLowerCase().includes(term) ||
        cat.fields?.some(f => f.fieldName.toLowerCase().includes(term))
      );
    }
    
    // Filtre par plafond minimum (convertir les valeurs d'entrée en TND pour la comparaison)
    if (this.categoryFilters.minPlafond !== null) {
      const minInTND = this.currentCurrency && this.currentCurrency.code !== 'TND' 
        ? this.currencyService.convertAmount(this.categoryFilters.minPlafond, this.currentCurrency.code, 'TND')
        : this.categoryFilters.minPlafond;
      filtered = filtered.filter(cat => (cat.plafond || 0) >= minInTND);
    }
    
    // Filtre par plafond maximum (convertir les valeurs d'entrée en TND pour la comparaison)
    if (this.categoryFilters.maxPlafond !== null) {
      const maxInTND = this.currentCurrency && this.currentCurrency.code !== 'TND'
        ? this.currencyService.convertAmount(this.categoryFilters.maxPlafond, this.currentCurrency.code, 'TND')
        : this.categoryFilters.maxPlafond;
      filtered = filtered.filter(cat => (cat.plafond || 0) <= maxInTND);
    }
    
    // Filtre par statut actif/inactif
    if (this.categoryFilters.active !== 'all') {
      filtered = filtered.filter(cat => 
        this.categoryFilters.active === 'active' ? cat.active : !cat.active
      );
    }
    
    // Tri
    filtered = this.sortCategories(filtered);
    
    this.filteredCategories = filtered;
    this.totalItems = filtered.length;
    this.currentPage = 1;
    this.updatePaginatedCategories();
  }

  /**
   * Trie les catégories selon le critère sélectionné
   */
  private sortCategories(categories: Category[]): Category[] {
    switch (this.categoryFilters.sortBy) {
      case 'name':
        return categories.sort((a, b) => a.name.localeCompare(b.name));
      case 'name_desc':
        return categories.sort((a, b) => b.name.localeCompare(a.name));
      case 'plafond':
        return categories.sort((a, b) => (a.plafond || 0) - (b.plafond || 0));
      case 'plafond_desc':
        return categories.sort((a, b) => (b.plafond || 0) - (a.plafond || 0));
      default:
        return categories;
    }
  }

  /**
   * Met à jour les catégories paginées
   */
  updatePaginatedCategories(): void {
    const start = (this.currentPage - 1) * this.itemsPerPage;
    const end = start + this.itemsPerPage;
    this.paginatedCategories = this.filteredCategories.slice(start, end);
  }

  /**
   * Change de page
   */
  changePage(page: number): void {
    if (page < 1 || page > this.totalPages) return;
    this.currentPage = page;
    this.updatePaginatedCategories();
  }

  /**
   * Calcule le nombre total de pages
   */
  get totalPages(): number {
    return Math.ceil(this.totalItems / this.itemsPerPage);
  }

  /**
   * Réinitialise tous les filtres
   */
  resetFilters(): void {
    this.categoryFilters = {
      search: '',
      minPlafond: null,
      maxPlafond: null,
      active: 'all',
      sortBy: 'name'
    };
    this.searchTerm = '';
    this.applyFilters();
  }

  /**
   * Met à jour les valeurs min/max des plafonds (version TND)
   */
  updatePlafondRange(): void {
    const plafonds = this.categories
      .map(c => c.plafond)
      .filter((p): p is number => p !== undefined && p !== null);
    
    if (plafonds.length > 0) {
      this.availableFilters.minPlafond = Math.min(...plafonds);
      this.availableFilters.maxPlafond = Math.max(...plafonds);
      this.maxPlafondInTND = this.availableFilters.maxPlafond;
    }
  }

  // ====================
  // MÉTHODES DE CALCUL
  // ====================

  /**
   * Calcule le plafond moyen
   */
  getAveragePlafond(): number {
    if (!this.categories.length) return 0;
    const validPlafonds = this.categories
      .map(c => c.plafond)
      .filter((p): p is number => p !== undefined && p !== null);
    
    if (validPlafonds.length === 0) return 0;
    
    const sum = validPlafonds.reduce((acc, plafond) => acc + plafond, 0);
    return sum / validPlafonds.length;
  }

  /**
   * Calcule le plafond maximum pour l'affichage des barres de progression
   */
  private calculateMaxPlafond(): void {
    const validPlafonds = this.categories
      .map(c => c.plafond)
      .filter((p): p is number => p !== undefined && p !== null);
    
    this.maxPlafond = validPlafonds.length > 0 ? Math.max(...validPlafonds) : 1000;
    this.maxPlafondInTND = this.maxPlafond;
  }

  /**
   * Retourne le pourcentage du plafond par rapport au maximum
   */
  getPlafondPercentage(plafond: number | undefined | null): number {
    if (!plafond || this.maxPlafond === 0) return 0;
    return (plafond / this.maxPlafond) * 100;
  }

  /**
   * Retourne une couleur en fonction du montant du plafond
   */
  getPlafondColor(plafond: number | undefined | null): string {
    const value = plafond || 0;
    if (value <= 50) return '#28a745';
    if (value <= 100) return '#ffc107';
    if (value <= 200) return '#fd7e14';
    return '#dc3545';
  }

  // ====================
  // MÉTHODES D'AFFICHAGE
  // ====================

  /**
   * Retourne l'icône correspondant à la catégorie
   */
  getCategoryIcon(categoryName: string): string {
    const icons: { [key: string]: string } = {
      'Transport': 'car-front',
      'Hébergement': 'house-door',
      'Restauration': 'cup-hot',
      'Carburant': 'fuel-pump',
      'Frais professionnels': 'briefcase',
      'Autres': 'three-dots'
    };
    
    for (const [key, icon] of Object.entries(icons)) {
      if (categoryName.toLowerCase().includes(key.toLowerCase())) {
        return icon;
      }
    }
    return 'tag';
  }

  /**
   * Retourne l'icône correspondant au type de champ
   */
  getFieldIcon(fieldType: string): string {
    const icons: { [key: string]: string } = {
      'TEXT': 'pencil',
      'NUMBER': '123',
      'DATE': 'calendar3',
      'SELECT': 'menu-down',
      'TEXTAREA': 'text-paragraph',
      'FILE': 'file-earmark'
    };
    return icons[fieldType] || 'pencil';
  }

  /**
   * Vérifie si la catégorie a des règles spéciales
   */
  hasSpecialRules(category: Category): boolean {
    const specialCategories = ['Hébergement', 'Transport', 'Restauration'];
    return specialCategories.includes(category.name);
  }

  /**
   * Vérifie si la catégorie doit être mise en surbrillance
   */
  isCategoryHighlighted(categoryId: number | undefined | null): boolean {
    if (!categoryId) return false;
    return this.searchTerm.length > 0 && 
           this.filteredCategories.some(c => c.id === categoryId);
  }

  /**
   * Retourne les champs d'une catégorie
   */
  getCategoryFields(categoryId: number | undefined | null): CategoryField[] {
    if (!categoryId) return [];
    const category = this.categories.find(c => c.id === categoryId);
    return category?.fields || [];
  }

  /**
   * Retourne une description pour un champ
   */
  getFieldDescription(field: CategoryField): string {
    if ('description' in field) {
      return (field as any).description;
    }
    return `Champ ${field.fieldName} de type ${field.fieldType}`;
  }

  /**
   * Retourne la date de création formatée
   */
  getCategoryCreatedAt(category: ExtendedCategory | null): string {
    if (!category || !category.createdAt) {
      return 'Non spécifiée';
    }
    return category.createdAt;
  }

  // ====================
  // GESTION DU MODAL
  // ====================

  /**
   * Affiche les détails d'une catégorie dans une modale
   */
  showCategoryDetails(category: Category): void {
    this.selectedCategory = category as ExtendedCategory;
    
    const modalElement = document.getElementById('categoryDetailsModal');
    if (modalElement) {
      try {
        if (bootstrap && bootstrap.Modal) {
          const modal = new bootstrap.Modal(modalElement);
          modal.show();
        } else {
          const bootstrapGlobal = (window as any).bootstrap;
          if (bootstrapGlobal && bootstrapGlobal.Modal) {
            const modal = new bootstrapGlobal.Modal(modalElement);
            modal.show();
          }
        }
      } catch (error) {
        console.error('Erreur lors de l\'ouverture de la modale:', error);
      }
    }
  }

  // ====================
  // GESTION DES NOTIFICATIONS
  // ====================

  /**
   * Marque une notification comme lue
   */
  markNotificationAsRead(notification: Notification): void {
    this.notificationService.markAsRead(notification.id);
    this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.currentEmployeeId);
    
    const index = this.notifications.findIndex(n => n.id === notification.id);
    if (index !== -1) {
      this.notifications[index].read = true;
    }
  }

  /**
   * Marque toutes les notifications comme lues
   */
  markAllNotificationsAsRead(): void {
    this.notificationService.markAllAsRead(this.currentEmployeeId);
    this.notificationCount = 0;
    this.notifications.forEach(n => n.read = true);
  }

  /**
   * Efface toutes les notifications
   */
  clearAllNotifications(): void {
    this.notificationService.clearForEmployee(this.currentEmployeeId);
    this.notifications = [];
    this.notificationCount = 0;
  }

  // ====================
  // GESTION DU CHATBOT
  // ====================

  /**
   * Retourne l'état d'affichage du chatbot
   */
  get showChatbot(): boolean {
    return this.chatbotState.showChatbot;
  }

  /**
   * Bascule l'affichage du chatbot
   */
  toggleChatbot(): void {
    this.chatbotState.showChatbot = !this.chatbotState.showChatbot;
  }

  /**
   * Ajoute un message au chatbot
   */
  addChatMessage(message: string, type: 'user' | 'assistant'): void {
    if (!message.trim()) return;
    
    this.chatbotState.messages.push({
      type,
      content: message,
      timestamp: new Date()
    });

    if (type === 'user') {
      setTimeout(() => {
        this.chatbotState.messages.push({
          type: 'assistant',
          content: this.getChatbotResponse(message),
          timestamp: new Date()
        });
      }, 1000);
    }
  }

  /**
   * Génère une réponse simple du chatbot
   */
  private getChatbotResponse(message: string): string {
    const lowerMsg = message.toLowerCase();
    
    if (lowerMsg.includes('plafond') || lowerMsg.includes('montant')) {
      return 'Les plafonds varient selon les catégories. Consultez la section "Plafonds par catégorie" pour plus de détails.';
    }
    if (lowerMsg.includes('justificatif') || lowerMsg.includes('facture')) {
      return 'Les justificatifs doivent être au format PDF, JPG ou PNG, et ne pas dépasser 10 Mo.';
    }
    if (lowerMsg.includes('remboursement') || lowerMsg.includes('partiel')) {
      return 'En cas de dépassement de plafond, seul le montant plafonné est remboursé. La différence reste à votre charge.';
    }
    if (lowerMsg.includes('délai') || lowerMsg.includes('temps')) {
      return 'Le délai de traitement standard est de 5 jours ouvrables après validation complète.';
    }
    
    return 'Je vous invite à consulter les différentes sections de cette page ou à reformuler votre question.';
  }

  // ====================
  // GESTION FAQ
  // ====================

  toggleFaq(index: number): void {
    if (this.openFaqIndex === index) {
      this.openFaqIndex = null;
    } else {
      this.openFaqIndex = index;
    }
  }

  isFaqOpen(index: number): boolean {
    return this.openFaqIndex === index;
  }

  // ====================
  // GESTION DÉCONNEXION
  // ====================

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
}