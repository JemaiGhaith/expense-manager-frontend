import { Component, Input, Output, EventEmitter, OnInit, OnChanges, SimpleChanges, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { ExpenseNote, ExpenseStatus } from '../model/expense-note.model';
import { Project } from '../add-note/add-note';
import { ExpenseApiService } from '../../services/expense-api.service';
import { CategoryService, Category, CategoryField, CategoryEventService } from '../../services/category.service';
import { CurrencyService, Currency } from '../../services/currency.service'; // ✅ AJOUTÉ
import { UserApiService, UserDto } from '../../services/user-api.service';
import { ExpenseLine } from '../model/expense-line.model';
import { HttpClient } from '@angular/common/http';
import { ReimbursementService } from '../../services/reimbursement.service';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../services/auth.service';
@Component({
  selector: 'app-details-popup',
  standalone: true,
  imports: [CommonModule, FormsModule,],
  templateUrl: './details-popup.html',
  styleUrls: ['./details-popup.scss']
})
export class DetailsPopup implements OnInit, OnChanges, OnDestroy {
  @Input() note: ExpenseNote | null = null;
  @Input() show: boolean = false;
  @Input() projects: Project[] = [];
  @Input() users: Record<string, string> = {};
  @Input() expenseApi!: ExpenseApiService;
  @Input() isManager: boolean = false;
  @Input() isAdmin: boolean = false;
  @Input() projectValidatedTotals: Map<number, number> = new Map();
  // Ajoutez cette propriété avec les autres @Input
  @Input() reimbursedAmountsByNote: Map<number, number> = new Map();
  // ✅ Catégories chargées dynamiquement
  categories: Category[] = [];

  // ✅ Propriétés de devise
  currencies: Currency[] = [];
  currentCurrency: Currency | null = null;

  @Output() close = new EventEmitter<void>();
  @Output() validate = new EventEmitter<ExpenseNote>();
  @Output() reject = new EventEmitter<ExpenseNote>();
  @Output() previewFile = new EventEmitter<string>();

  allLines: ExpenseLine[] = [];
  filteredLines: ExpenseLine[] = [];
  loading: boolean = false;
  loadingCategories: boolean = false;
  downloadingFile: string | null = null;
  Number = Number;
  // Filtres
  categoryFilter: string = 'ALL';
  searchTerm: string = '';
  minAmount: number | null = null;
  maxAmount: number | null = null;
  hasJustificatif: string = 'ALL';

  // Map pour stocker les champs par catégorie (cache)
  private fieldsCache: Map<number, CategoryField[]> = new Map();

  // ✅ Subscriptions pour nettoyage
  private subscriptions: Subscription = new Subscription();
  // ── Alertes doublons IA ──────────────────────────────────
  duplicateAlerts: any[] = [];
  loadingDuplicates = false;
  // ── Propriété à ajouter ──────────────────────────────────
  duplicateEmitters: Record<string, UserDto> = {};


  // ✅ Nouveaux champs pour l'analyse IA
  isAnalyzingAccord = false;
  aiAnalysisResult: any = null;
  showLoadingPopup = false;
  userDetails: any;
  // Propriétés
  internalHistory: any[] = [];
  newInternalNote = '';
  savingInternalNote = false;
  internalHistoryDisplayLimit = 2;   // nombre de notes affichées initialement
  internalHistoryShowAll = false;    // false = afficher seulement les 2 dernières, true = afficher tout
  showFullHistory = false;   // false = afficher seulement les 2 dernières, true = afficher tout
    // 🔽 Filtres pour l'historique interne
  internalHistorySearch = '';
  internalHistoryRoleFilter = 'all'; // 'all', 'MANAGER', 'ADMIN'
  reimbursedAmountsByLine: Map<number, number> = new Map(); // clé = id de la ligne, valeur = montant remboursé en TND
  constructor(
    private http: HttpClient,
    public categoryService: CategoryService,
    private categoryEventService: CategoryEventService,
    private expenseApiService: ExpenseApiService,
    private currencyService: CurrencyService,
    private userApiService: UserApiService,   // ✅ AJOUTER
    private reimbursementService: ReimbursementService,
    private authService: AuthService   // <-- AJOUTER

  ) { }

  // ====================
  // LIFECYCLE HOOKS
  // ====================

  ngOnInit(): void {
    this.resetFilters();

    // ✅ Initialiser les devises
    this.initializeCurrency();

    // ✅ Chargement initial des catégories
    this.loadCategories();

    // ✅ S'abonner aux événements de mise à jour des catégories
    this.subscriptions.add(
      this.categoryEventService.categoriesUpdated$.subscribe(() => {
        console.log('📢 DetailsPopup - Événement categoriesUpdated reçu, rechargement...');
        this.loadCategories(true);
      })
    );

    // ✅ S'abonner au cache des catégories
    this.subscriptions.add(
      this.categoryEventService.categoriesCache$.subscribe(categories => {
        if (categories && categories.length > 0) {
          console.log(`📦 DetailsPopup - Cache mis à jour: ${categories.length} catégories`);
          this.categories = categories;
          this.buildFieldsCache();
          this.applyFilters();
        }
      })
    );
  }
  // Dans DetailsPopup class, ajoutez ces propriétés et méthodes
  @Input() projectBudgets: Map<number, number> = new Map();
  @Input() projectExpenseTotals: Map<number, number> = new Map();

  /**
   * Vérifie si le budget d'un projet est dépassé
   */
  hasBudgetDepassement(projectId: number): boolean {
    const budget = this.projectBudgets.get(projectId);
    const total = this.projectExpenseTotals.get(projectId) || 0;

    if (!budget) return false;
    return total > budget;
  }
  closePopup(): void {
    console.log('🟢 closePopup appelé');
    this.close.emit();  // Déclenche l'événement
  }
  /**
   * Récupère le budget d'un projet
   */
  getProjectBudget(projectId: number): number {
    return this.projectBudgets.get(projectId) || 0;
  }

  /**
   * Calcule le montant du dépassement de budget
   */
  getBudgetDepassementAmount(projectId: number): number {
    const budget = this.projectBudgets.get(projectId);
    const total = this.projectExpenseTotals.get(projectId) || 0;

    if (!budget || total <= budget) return 0;
    return this.convertAmount(total - budget);
  }

  /**
   * Calcule le pourcentage d'utilisation du budget
   */
  getBudgetUsagePercentage(projectId: number): number {
    const budget = this.projectBudgets.get(projectId);
    const total = this.projectExpenseTotals.get(projectId) || 0;

    if (!budget || budget === 0) return 0;
    return (total / budget) * 100;
  }
  /**
 * Récupère le plafond brut en TND (pour affichage optionnel)
 */
  getCategoryPlafondRaw(categoryId: number): number {
    const category = this.categories.find(c => c.id === categoryId);
    return category?.plafond || 0;
  }

  /**
   * Récupère le budget brut en TND (pour affichage optionnel)
   */
  getProjectBudgetRaw(projectId: number): number {
    return this.projectBudgets.get(projectId) || 0;
  }

  /**
   * Récupère le total brut en TND (pour affichage optionnel)
   */
  getProjectTotalRaw(projectId: number): number {
    return this.projectExpenseTotals.get(projectId) || 0;
  }

  ngOnChanges(changes: SimpleChanges): void {
    // ✅ QUAND LA NOTE CHANGE → RÉINITIALISER L'ANALYSE IA
    if (changes['note'] && this.note) {
      console.log('🔄 Changement de note - Réinitialisation analyse IA');
      this.aiAnalysisResult = null;
      this.isAnalyzingAccord = false;
      this.showLoadingPopup = false;
    }

    // ✅ QUAND LA POPUP SE FERME → RÉINITIALISER
    if (changes['show'] && !this.show) {
      console.log('🚪 Popup fermée - Nettoyage complet');
      this.aiAnalysisResult = null;
      this.isAnalyzingAccord = false;
      this.showLoadingPopup = false;
    }

    // ✅ Quand la note change
    if (changes['note'] && this.note && this.show) {
      this.loadNoteDetails();
    }

    // ✅ Quand les projets changent
    if (changes['projects'] && this.projects) {
      console.log(`📋 DetailsPopup - ${this.projects.length} projets disponibles`);
    }

    if (changes['note'] && this.note) {
      console.log('📝 Note reçue :', this.note);
      console.log('📝 noteDescription =', this.note.noteDescription);
    }
    if (changes['show'] && this.show && this.note) {
      this.refreshFullNoteIfNeeded();
      this.loadNoteDetails();
    }
    if (changes['note'] && this.note && this.show) {
      this.loadNoteDetails();
    }
  }

  private refreshFullNoteIfNeeded(): void {
    if (!this.note?.id) return;
    if (this.note.noteDescription) return;

    this.expenseApiService.getExpenseNoteById(this.note.id).subscribe({
      next: (fullNote) => {
        this.note = { ...this.note, ...fullNote };
      },
      error: () => console.warn('Impossible de charger la description')
    });
  }
  ngOnDestroy(): void {
    // ✅ Nettoyage des subscriptions
    this.subscriptions.unsubscribe();
    console.log('🧹 DetailsPopup - Nettoyé');
  }

  // ====================
  // MÉTHODES DE DEVISE
  // ====================

  initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.subscriptions.add(
      this.currencyService.currentCurrency$.subscribe(currency => {
        this.currentCurrency = currency;
      })
    );

    // Charger la préférence utilisateur
    const employeeId = localStorage.getItem('employeeId');
    if (employeeId) {
      this.currencyService.loadUserPreference(employeeId);
    }
  }
  // ==================== VÉRIFICATION DES PLAFONDS ====================

  /**
   * Vérifie si une ligne dépasse le plafond de sa catégorie
   */
  checkPlafondDepassement(line: ExpenseLine): boolean {
    if (!line.categoryId) return false;

    const category = this.categories.find(c => c.id === line.categoryId);
    if (!category || !category.plafond) return false;

    // Comparaison directe (les montants sont en TND)
    return (line.amount || 0) > category.plafond;
  }

  /**
   * Calcule le montant du dépassement pour une ligne
   */
  getMontantDepassement(line: ExpenseLine): number {
    if (!line.categoryId) return 0;

    const category = this.categories.find(c => c.id === line.categoryId);
    if (!category || !category.plafond) return 0;

    const amount = line.amount || 0;
    const depassement = amount - category.plafond;
    return depassement > 0 ? this.convertAmount(depassement) : 0;
  }

  /**
   * Calcule le pourcentage de dépassement
   */
  getPourcentageDepassement(line: ExpenseLine): number {
    if (!line.categoryId) return 0;

    const category = this.categories.find(c => c.id === line.categoryId);
    if (!category || !category.plafond || !line.amount) return 0;

    return Math.round((line.amount / category.plafond) * 100);
  }

  /**
   * Retourne la classe CSS pour le montant selon le dépassement
   */
  getMontantClass(line: ExpenseLine): string {
    return this.checkPlafondDepassement(line) ? 'text-danger fw-bold' : 'fw-bold';
  }
  /**
   * Récupère le plafond d'une catégorie (retourne 0 si null)
   */
  getCategoryPlafond(categoryId: number): number {
    const category = this.categories.find(c => c.id === categoryId);
    // ✅ Convertir le plafond dans la devise courante
    return category?.plafond ? this.convertAmount(category.plafond) : 0;
  }
  /**
   * Convertir un montant de TND vers la devise courante
   */
  convertAmount(amountInTND: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND' || !amountInTND) {
      return amountInTND;
    }
    return this.currencyService.convertAmount(amountInTND, 'TND', this.currentCurrency.code);
  }

  /**
   * Obtenir le montant total converti
   */
  getConvertedTotalAmount(): number {
    if (!this.note?.totalAmount) return 0;
    return this.convertAmount(this.note.totalAmount);
  }

  /**
   * Obtenir le montant total filtré converti
   */
  getConvertedFilteredTotal(): number {
    const total = this.filteredLines.reduce((sum, line) => sum + (line.amount || 0), 0);
    return this.convertAmount(total);
  }

  /**
   * Prix par nuit converti
   */
  getConvertedPricePerNight(line: ExpenseLine): number {
    const priceInTND = this.getPricePerNight(
      line.amount,
      this.getFieldValue(line, 'nombre_nuits') || this.getFieldValue(line, 'nombreNuits')
    );
    return this.convertAmount(priceInTND);
  }

  /**
   * Prix par personne converti
   */
  getConvertedPricePerPerson(line: ExpenseLine): number {
    const priceInTND = this.getPricePerPerson(
      line.amount,
      this.getFieldValue(line, 'nombre_personnes') || this.getFieldValue(line, 'nombrePersonnes')
    );
    return this.convertAmount(priceInTND);
  }

  /**
   * Coût par km converti
   */
  getConvertedCostPerKm(line: ExpenseLine): number {
    const costInTND = this.getCostPerKm(
      line.amount,
      this.getFieldValue(line, 'kilometrage')
    );
    return this.convertAmount(costInTND);
  }

  // ====================
  // CHARGEMENT DES DONNÉES
  // ====================

  /**
   * ✅ Charge les catégories avec option de force refresh
   */
  loadCategories(forceRefresh: boolean = false): void {
    if (this.loadingCategories && !forceRefresh) {
      console.log('⏳ DetailsPopup - Déjà en cours de chargement...');
      return;
    }

    this.loadingCategories = true;
    console.log('📥 DetailsPopup - Chargement des catégories (TOUTES)...');

    // Utiliser le cache si disponible
    const cachedCategories = this.categoryEventService.getCurrentCategories();
    if (!forceRefresh && cachedCategories && cachedCategories.length > 0) {
      console.log('📦 DetailsPopup - Utilisation du cache:', cachedCategories.length);
      this.categories = cachedCategories;
      this.loadingCategories = false;
      this.buildFieldsCache();
      return;
    }

    // Appeler l'endpoint ADMIN qui retourne TOUTES les catégories
    this.categoryService.getAllCategories().subscribe({
      next: (data) => {
        this.categories = data;
        this.loadingCategories = false;
        console.log('✅ DetailsPopup - TOUTES les catégories chargées:', this.categories.length);

        const activeCount = this.categories.filter(c => c.active).length;
        const inactiveCount = this.categories.length - activeCount;
        console.log(`   📊 Actives: ${activeCount}, Inactives: ${inactiveCount}`);

        this.buildFieldsCache();
        this.categoryEventService.updateCategoriesCache(data);
        this.applyFilters();
      },
      error: (err) => {
        this.loadingCategories = false;
        console.error('❌ DetailsPopup - Erreur chargement catégories:', err);

        // Fallback: essayer avec les actives seulement
        console.log('⚠️ Fallback: chargement des catégories actives...');
        this.categoryService.getActiveCategoriesForEmployees().subscribe({
          next: (data) => {
            this.categories = data;
            this.buildFieldsCache();
          },
          error: (err2) => {
            console.error('❌ Fallback aussi en erreur:', err2);
          }
        });
      }
    });
  }

  /**
   * ✅ Charge les détails de la note
   */
  formattedAi: any = null;
  loadNoteDetails(): void {
    if (!this.note?.id) {
      console.warn('⚠️ DetailsPopup - Aucune note à charger');
      return;
    }
    this.aiAnalysisResult = null;

    this.isAnalyzingAccord = false;
    this.showLoadingPopup = false;

    this.loading = true;
    this.resetFilters();

    this.expenseApiService.getExpenseNoteLines(this.note.id).subscribe({
    next: async (lines) => {
      this.allLines = lines;
      console.log('✅ Lignes chargées:', lines.length);
      this.debugDynamicFields(lines);
      await this.loadReimbursedAmountsForNote(this.note!.id!);   // ✅ AJOUT
      this.applyFilters();
      this.loading = false;
      this.loadDuplicateAlerts();
      this.loadInternalHistory();   // ← AJOUTER ICI

    },
      error: (err) => {
        console.error('❌ DetailsPopup - Erreur chargement lignes:', err);
        this.loading = false;
      }
    });
  }
private async loadReimbursedAmountsForNote(noteId: number): Promise<void> {
  try {
    const orders = await firstValueFrom(this.reimbursementService.getAllOrders());
    const noteOrders = orders.filter(o => o.expenseNoteId === noteId && o.status === 'PAYE');
    const map = new Map<number, number>();
    for (const order of noteOrders) {
      if (order.reimbursedLines && order.reimbursedLines.length > 0) {
        for (const rl of order.reimbursedLines) {
          // Accès dynamique pour éviter l'erreur TypeScript
          const lineId = (rl as any).expenseLineId || (rl as any).lineId;
          if (lineId) {
            const current = map.get(lineId) || 0;
            map.set(lineId, current + (rl.reimbursedAmount || 0));
          }
        }
      }
    }
    this.reimbursedAmountsByLine = map;
    console.log('Montants remboursés par ligne chargés', map);
  } catch (err) {
    console.error('Erreur chargement remboursements par ligne', err);
  }
}
getReimbursedAmountForLine(line: ExpenseLine): number {
  if (!line.id) return 0;
  return this.reimbursedAmountsByLine.get(line.id) || 0;
}

getConvertedReimbursedAmountForLine(line: ExpenseLine): number {
  return this.convertAmount(this.getReimbursedAmountForLine(line));
}

getReimbursementStatusLabel(line: ExpenseLine): string {
  const reimbursed = this.getReimbursedAmountForLine(line);
  const original = line.amount || 0;
  if (reimbursed === 0) return 'Non remboursé';
  if (reimbursed >= original) return 'Complet';
  return 'Partiel';
}

getReimbursementBadgeClass(line: ExpenseLine): string {
  const status = this.getReimbursementStatusLabel(line);
  if (status === 'Complet') return 'bg-success';
  if (status === 'Partiel') return 'bg-warning text-dark';
  return 'bg-secondary';
}
  /**
   * ✅ Debug - Afficher les champs dynamiques
   */
  private debugDynamicFields(lines: ExpenseLine[]): void {
    if (!lines || lines.length === 0) return;

    console.log('🔍 DEBUG - Analyse des champs dynamiques:');
    lines.forEach((line, index) => {
      const categoryName = this.getCategoryName(line.categoryId);
      console.log(`  Ligne ${index + 1} - ${categoryName}:`);

      Object.keys(line).forEach(key => {
        if (!['id', 'expenseNoteId', 'categoryId', 'amount', 'expenseDate', 'description', 'justificatifPath'].includes(key)) {
          const value = (line as any)[key];
          if (value !== null && value !== undefined) {
            console.log(`    📌 ${key}: ${value}`);
          }
        }
      });
    });
  }


  // ====================
  // GESTION DES CATÉGORIES ET CHAMPS
  // ====================

  /**
   * ✅ Reconstruire le cache des champs
   */
  private buildFieldsCache(): void {
    this.fieldsCache.clear();

    this.categories.forEach(category => {
      if (category.id && category.fields) {
        const sortedFields = [...category.fields].sort((a, b) => a.displayOrder - b.displayOrder);
        this.fieldsCache.set(category.id, sortedFields);
      }
    });

    console.log('📦 DetailsPopup - Cache reconstruit:', this.fieldsCache.size, 'catégories');
  }

  /**
   * ✅ Récupérer les champs d'une catégorie
   */
  getCategoryFields(categoryId: number): CategoryField[] {
    if (!categoryId) return [];

    let fields = this.fieldsCache.get(categoryId);

    if (!fields) {
      const category = this.categories.find(c => c.id === categoryId);
      if (category?.fields) {
        fields = [...category.fields].sort((a, b) => a.displayOrder - b.displayOrder);
        this.fieldsCache.set(categoryId, fields);
      }
    }

    return fields || [];
  }

  /**
   * ✅ Récupérer le nom de la catégorie
   */
  getCategoryName(categoryId: number): string {
    if (!categoryId) return 'Non catégorisé';
    const category = this.categories.find(c => c.id === categoryId);
    return category?.name || `Catégorie #${categoryId}`;
  }

  /**
   * ✅ Récupérer la valeur d'un champ
   */
  getFieldValue(line: ExpenseLine, fieldName: string): any {
    if (!line || !fieldName) return null;

    // 1️⃣ Essayer le champ direct
    if (line[fieldName] !== undefined) {
      return line[fieldName];
    }

    // 2️⃣ Essayer le snake_case
    const snakeCase = this.categoryService.toSnakeCase(fieldName);
    if (line[snakeCase] !== undefined) {
      return line[snakeCase];
    }

    // 3️⃣ Recherche insensible à la casse
    const fieldNameLower = fieldName.toLowerCase();
    const snakeCaseLower = snakeCase.toLowerCase();

    for (const key in line) {
      const keyLower = key.toLowerCase();
      if (keyLower === fieldNameLower || keyLower === snakeCaseLower) {
        return line[key];
      }
    }

    return null;
  }

  /**
   * ✅ Vérifier si une ligne a des détails à afficher
   */
  showCategoryDetails(line: ExpenseLine): boolean {
    if (!line.categoryId) return false;

    const fields = this.getCategoryFields(line.categoryId);
    if (fields.length === 0) return false;

    return fields.some(field => {
      const value = this.getFieldValue(line, field.fieldName);
      return value !== null && value !== undefined && value !== '';
    });
  }

  /**
   * ✅ Formater la valeur d'un champ pour l'affichage
   */

  formatFieldValue(field: CategoryField, line: ExpenseLine): string {
    const value = this.getFieldValue(line, field.fieldName);

    if (value === null || value === undefined || value === '') {
      return '—';
    }

    switch (field.fieldType) {
      case 'NUMBER':
        // Convertir en nombre si c'est une chaîne
        let numValue: number;

        if (typeof value === 'string') {
          // Remplacer la virgule par un point pour la conversion
          numValue = parseFloat(value.replace(',', '.'));
        } else {
          numValue = value;
        }

        // Vérifier si c'est un nombre valide
        if (isNaN(numValue)) return value.toString();

        // ✅ FORMATAGE DES NOMBRES (comme nuits, personnes) SANS DÉCIMALES
        // Si c'est un entier, on l'affiche sans décimales
        if (Number.isInteger(numValue)) {
          return numValue.toString();
        } else {
          // Si ce n'est pas un entier (ex: 2.5 nuits), on garde 1 décimale
          return numValue.toLocaleString('fr-TN', {
            minimumFractionDigits: 1,
            maximumFractionDigits: 2
          });
        }

      case 'DATE':
        try {
          return new Date(value).toLocaleDateString('fr-TN', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
          });
        } catch {
          return value.toString();
        }

      default:
        // Pour les textes, selects, etc. on retourne la valeur brute
        return value.toString();
    }
  }

  /**
   * ✅ Calculer le prix par nuit
   */
  getPricePerNight(amount: number, nombreNuits: number | null | undefined): number {
    if (!nombreNuits || nombreNuits === 0) return amount;
    return amount / nombreNuits;
  }

  /**
   * ✅ Calculer le prix par personne
   */
  getPricePerPerson(amount: number, nombrePersonnes: number | null | undefined): number {
    if (!nombrePersonnes || nombrePersonnes === 0) return amount;
    return amount / nombrePersonnes;
  }

  /**
   * ✅ Calculer le coût par km
   */
  getCostPerKm(amount: number, kilometrage: number | null | undefined): number {
    if (!kilometrage || kilometrage === 0) return amount;
    return amount / kilometrage;
  }

  // ====================
  // FILTRES
  // ====================

  resetFilters(): void {
    this.categoryFilter = 'ALL';
    this.searchTerm = '';
    this.minAmount = null;
    this.maxAmount = null;
    this.hasJustificatif = 'ALL';
  }

  applyFilters(): void {
    if (!this.allLines || this.allLines.length === 0) {
      this.filteredLines = [];
      return;
    }

    let filtered = [...this.allLines];

    if (this.categoryFilter !== 'ALL') {
      const categoryId = parseInt(this.categoryFilter, 10);
      filtered = filtered.filter(line => line.categoryId === categoryId);
    }

    if (this.searchTerm && this.searchTerm.trim() !== '') {
      const term = this.searchTerm.toLowerCase().trim();
      filtered = filtered.filter(line =>
        line.description?.toLowerCase().includes(term) ||
        this.getCategoryName(line.categoryId)?.toLowerCase().includes(term)
      );
    }

    if (this.minAmount !== null && !isNaN(this.minAmount)) {
      const minInTND = this.convertToTND(this.minAmount);
      filtered = filtered.filter(line => line.amount >= minInTND);
    }

    if (this.maxAmount !== null && !isNaN(this.maxAmount)) {
      const maxInTND = this.convertToTND(this.maxAmount);
      filtered = filtered.filter(line => line.amount <= maxInTND);
    }

    if (this.hasJustificatif !== 'ALL') {
      if (this.hasJustificatif === 'YES') {
        filtered = filtered.filter(line => line.justificatifPath && line.justificatifPath.trim() !== '');
      } else if (this.hasJustificatif === 'NO') {
        filtered = filtered.filter(line => !line.justificatifPath || line.justificatifPath.trim() === '');
      }
    }

    this.filteredLines = filtered;
  }

  /**
   * Convertir un montant de la devise courante vers TND pour les filtres
   */
  private convertToTND(amountInCurrent: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND') {
      return amountInCurrent;
    }
    return this.currencyService.convertAmount(amountInCurrent, this.currentCurrency.code, 'TND');
  }

  onFilterChange(): void {
    this.applyFilters();
  }

  clearFilters(): void {
    this.resetFilters();
    this.applyFilters();
  }

  /**
   * ✅ Récupérer les catégories uniques présentes dans les lignes
   */
  getUniqueCategories(): Category[] {
    if (!this.categories || !this.allLines || this.allLines.length === 0) {
      return [];
    }

    const categoryIds = new Set(this.allLines.map(line => line.categoryId));
    return this.categories
      .filter(cat => cat.id && categoryIds.has(cat.id))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * ✅ Obtenir les statistiques des lignes filtrées
   */
  getStats(): any {
    const total = this.filteredLines.length;
    const totalAmount = this.getConvertedFilteredTotal();
    const withJustificatif = this.filteredLines.filter(line =>
      line.justificatifPath && line.justificatifPath.trim() !== ''
    ).length;

    return { total, totalAmount, withJustificatif };
  }

  // ====================
  // UTILITAIRES
  // ====================

  getProjectName(projectId: number): string {
    const project = this.projects.find(p => p.id === projectId);
    return project?.name || `Projet #${projectId}`;
  }

  /**
 * Prévisualiser un fichier (justificatif)
 */
  onPreviewFile(filename: string): void {
    if (!filename || !this.note) {
      console.error('❌ Aucun fichier ou note disponible');
      alert('Aucun fichier disponible');
      return;
    }

    const employeeId = this.note.employeeId;
    this.downloadingFile = filename;

    // Vérifier si le fichier est prévisualisable (PDF, images)
    if (this.isPreviewable(filename)) {
      // Utiliser openFile qui retourne une Promise
      this.expenseApiService.openFile(employeeId, filename)
        .then(() => {
          console.log('✅ Fichier ouvert avec succès');
          this.downloadingFile = null;
        })
        .catch(error => {
          console.error('❌ Erreur ouverture fichier:', error);
          alert('Erreur lors de l\'ouverture du fichier');
          this.downloadingFile = null;
        });
    } else {
      // Sinon, télécharger
      this.onDownloadFile(filename);
    }
  }

  /**
   * Télécharger un fichier
   */
  onDownloadFile(filename: string): void {
    if (!filename || !this.note) {
      alert('❌ Aucun fichier disponible');
      return;
    }

    const employeeId = this.note.employeeId;
    this.downloadingFile = filename;

    this.expenseApiService.downloadFile(employeeId, filename).subscribe({
      next: (blob) => {
        // Créer une URL pour le blob
        const url = window.URL.createObjectURL(blob);

        // Créer un lien de téléchargement
        const a = document.createElement('a');
        a.href = url;
        a.download = this.getFileName(filename); // Nom du fichier
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);

        // Nettoyer l'URL
        window.URL.revokeObjectURL(url);

        this.downloadingFile = null;
        console.log('✅ Fichier téléchargé avec succès');
      },
      error: (err) => {
        this.downloadingFile = null;
        console.error('❌ Erreur téléchargement:', err);
        alert('❌ Erreur lors du téléchargement du fichier');
      }
    });
  }

  /**
   * Vérifie si un fichier est prévisualisable dans le navigateur
   */
  isPreviewable(filename: string): boolean {
    const previewableExtensions = ['.pdf', '.jpg', '.jpeg', '.png', '.gif', '.svg'];
    const lowerFilename = filename.toLowerCase();
    return previewableExtensions.some(ext => lowerFilename.endsWith(ext));
  }


  // In your DetailsPopup class, update these methods:

  /**
   * Get file icon class based on file extension
   */
  getFileIcon(filename: string | null | undefined): string {
    if (!filename) return 'bi bi-file-earmark'; // Default icon if no filename
    const ext = filename.toLowerCase().split('.').pop();
    switch (ext) {
      case 'pdf': return 'bi bi-file-earmark-pdf text-danger';
      case 'jpg':
      case 'jpeg':
      case 'png': return 'bi bi-file-earmark-image text-primary';
      case 'doc':
      case 'docx': return 'bi bi-file-earmark-word text-info';
      case 'xls':
      case 'xlsx': return 'bi bi-file-earmark-excel text-success';
      default: return 'bi bi-file-earmark';
    }
  }

  /**
   * Get filename from full path
   */
  getFileName(filePath: string | null | undefined): string {
    if (!filePath) return ''; // Return empty string if no path
    const parts = filePath.split(/[\/\\]/);
    return parts[parts.length - 1];
  }
  getFileType(filename: string): string {
    if (!filename) return 'Fichier';
    const ext = filename.toLowerCase().split('.').pop();
    switch (ext) {
      case 'pdf': return 'PDF';
      case 'jpg': case 'jpeg': return 'JPEG';
      case 'png': return 'PNG';
      case 'doc': case 'docx': return 'Word';
      default: return 'Fichier';
    }
  }

  getStatusClass(status?: ExpenseStatus): string {
    switch (status) {
      case ExpenseStatus.VALIDEE: return 'bg-success';
      case ExpenseStatus.REFUSEE: return 'bg-danger';
      case ExpenseStatus.EN_ATTENTE: return 'bg-warning text-dark';
      case ExpenseStatus.REMBOURSEE: return 'bg-info';
      default: return 'bg-secondary';
    }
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

  getEmployeeName(): string {
  console.log('🔍 getEmployeeName - employeeId:', this.note?.employeeId);
  console.log('🔍 getEmployeeName - users keys:', Object.keys(this.users));
  if (!this.note?.employeeId) return '';
  const name = this.users[this.note.employeeId];
  console.log('🔍 getEmployeeName - found name:', name);
  return name || `Employé ${this.note.employeeId}`;
}

  // ====================
  // COULEURS DYNAMIQUES POUR LES CATÉGORIES
  // ====================

  getCategoryColorClass(categoryId: number): string {
    const category = this.categories.find(c => c.id === categoryId);
    if (!category) return 'bg-secondary';

    const name = category.name.toLowerCase();

    if (name.includes('transport')) return 'bg-info';
    if (name.includes('hébergement') || name.includes('hebergement')) return 'bg-success';
    if (name.includes('restauration')) return 'bg-warning text-dark';
    if (name.includes('carburant')) return 'bg-secondary';
    if (name.includes('divers')) return 'bg-primary';

    const colors = ['bg-primary', 'bg-info', 'bg-success', 'bg-warning', 'bg-danger'];
    const index = (categoryId % colors.length);
    return colors[index];
  }

  // ====================
  // VÉRIFICATION DES CHAMPS
  // ====================

  hasField(categoryId: number, fieldName: string): boolean {
    const fields = this.getCategoryFields(categoryId);
    return fields.some(field => field.fieldName === fieldName);
  }

  /**
   * ✅ Rafraîchir manuellement les données
   */
  refresh(): void {
    console.log('🔄 DetailsPopup - Rafraîchissement manuel');
    this.loadCategories(true);
    this.loadNoteDetails();
  }

  /**
   * ✅ Formater le montant avec devise
   */
  formatAmount(amount: number): string {
    return amount.toLocaleString('fr-TN', {
      style: 'currency',
      currency: 'TND',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  /**
   * ✅ Obtenir le label lisible d'un champ
   */
  getFieldLabel(fieldName: string): string {
    const labels: Record<string, string> = {
      'depart': 'Départ',
      'destination': 'Destination',
      'transport_type': 'Type de transport',
      'transportType': 'Type de transport',
      'nombre_nuits': 'Nuits',
      'nombreNuits': 'Nuits',
      'hotel_name': 'Hôtel',
      'hotelName': 'Hôtel',
      'nombre_personnes': 'Personnes',
      'nombrePersonnes': 'Personnes',
      'repas_type': 'Repas',
      'repasType': 'Repas',
      'kilometrage': 'Km',
      'vehicule': 'Véhicule',
      'detail': 'Détail'
    };

    return labels[fieldName] || fieldName.replace(/_/g, ' ').replace(/([A-Z])/g, ' $1').trim();
  }
  // Dans DetailsPopup class

  /**
   * Prévisualiser l'accord
   */
  onPreviewAccord(): void {
    if (!this.note?.accordPath) return;
    this.previewFile.emit(this.note.accordPath);
  }

  /**
   * Télécharger l'accord
   */
  onDownloadAccord(): void {
    if (!this.note?.accordPath || !this.note) return;

    const employeeId = this.note.employeeId;
    const filename = this.note.accordPath;
    this.downloadingFile = filename;

    this.expenseApiService.downloadFile(employeeId, filename).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = this.getFileName(filename);
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        this.downloadingFile = null;
      },
      error: (err) => {
        this.downloadingFile = null;
        console.error('❌ Erreur téléchargement accord:', err);
        alert('❌ Erreur lors du téléchargement de l\'accord');
      }
    });
  }

  /**
   * Retourne le libellé du statut du commentaire
   */
  getCommentStatusLabel(): string {
    if (!this.note) return '';
    console.log('ciommentaire !!!!!!!!!!!!!!!!!!!!!!!!!!!', this.note.managerComment)
    switch (this.note.status) {
      case 'REFUSEE':
        return 'Motif de refus';
      case 'VALIDEE':
        return 'Commentaire de validation';
      case 'EN_ATTENTE':
        return 'Commentaire en attente';
      default:
        return 'Commentaire';
    }
  }
  // Modifier la méthode onClose() existante
  onClose(): void {
    console.log('🟢 onClose appelé');
    this.aiAnalysisResult = null;

    this.close.emit(); // Émet l'événement vers le parent
    this.resetFilters();
    this.allLines = [];
    this.filteredLines = [];
    this.downloadingFile = null;
  }
  // Dans details-popup.component.ts

  /**
   * Détermine si la décision a été prise par un manager
   */
  isManagerDecision(): boolean {
    return this.note?.decidedBy?.startsWith('M:') || false;
  }

  /**
   * Récupère le nom du décideur
   */
  getDeciderName(): string {
    if (!this.note?.decidedBy) return 'Inconnu';

    if (this.note.decidedBy.startsWith('M:')) {
      return this.note.decidedBy.substring(2); // Enlève "M:"
    } else if (this.note.decidedBy === 'Admin') {
      return 'Administrateur';
    }

    return this.note.decidedBy;
  }

  /**
   * Récupère le rôle du décideur
   */
  getDeciderRole(): string {
    if (!this.note?.decidedBy) return '';

    if (this.note.decidedBy.startsWith('M:')) {
      return 'Manager';
    } else if (this.note.decidedBy === 'Admin') {
      return 'Administrateur';
    }

    return this.note.decidedBy.includes('Manager') ? 'Manager' : 'Admin';
  }

  /**
   * Récupère le libellé du commentaire selon le statut
   */
  getDecisionLabel(): string {
    if (!this.note) return 'Commentaire';

    switch (this.note.status) {
      case ExpenseStatus.REFUSEE:
        return 'Motif de refus';
      case ExpenseStatus.VALIDEE:
        return this.isManagerDecision() ? 'Commentaire de validation' : 'Décision de validation';
      case ExpenseStatus.REMBOURSEE:
        return 'Commentaire de remboursement';
      default:
        return 'Commentaire';
    }
  }

  /**
   * Récupère la date de la décision
   */
  getDecisionDate(): Date | string | null {
    return this.note?.decidedAt || this.note?.updatedAt || this.note?.createdAt || null;
  }



  // =============================DOUBLONS IA=================================================


  loadDuplicateAlerts(): void {
    if (!this.note?.id) return;

    this.loadingDuplicates = true;
    // ✅ Reset à chaque chargement
    this.duplicateEmitters = {};

    this.expenseApi.getDuplicates(this.note.id).subscribe({
      next: (duplicates) => {
        this.duplicateAlerts = duplicates;
        this.loadingDuplicates = false;

        duplicates.forEach((dup: any) => {
          if (dup.duplicateFile) {
            const emitterId = this.extractEmployeeIdFromPath(dup.duplicateFile);
            if (emitterId && !this.duplicateEmitters[dup.duplicateFile]) {
              this.userApiService.getUserById(emitterId).subscribe({
                next: (user) => {
                  // ✅ Spread pour déclencher la détection de changements
                  this.duplicateEmitters = {
                    ...this.duplicateEmitters,
                    [dup.duplicateFile]: user
                  };
                },
                error: () => {
                  console.warn('⚠️ Impossible de charger l\'émetteur:', emitterId);
                }
              });
            }
          }
        });
      },
      error: () => {
        this.duplicateAlerts = [];
        this.loadingDuplicates = false;
      }
    });
  }

  analyzeAccordWithAI(): void {
    if (!this.note?.accordPath) {
      alert('Aucun accord associé à cette note');
      return;
    }
    this.showLoadingPopup = true;
    this.isAnalyzingAccord = true;
    this.aiAnalysisResult = null;

    const employeeId = this.note.employeeId;
    const filename = this.note.accordPath;

    // 1. Télécharger le fichier accord depuis le backend
    this.expenseApi.downloadFile(employeeId, filename).subscribe({
      next: (blob) => {
        const formData = new FormData();
        formData.append('file', blob, this.getFileName(filename));

        // 2. Appeler l'endpoint du microservice IA
        this.http.post('http://localhost:8888/api/ai/analyze-accord', formData)
          .subscribe({
            next: (result) => {
              this.showLoadingPopup = false;  // ← Cacher le popup
              this.aiAnalysisResult = result;
              this.isAnalyzingAccord = false;
            },
            error: (err) => {
              this.showLoadingPopup = false;   // ← Cacher le popup en cas d'erreur

              console.error('Erreur analyse IA', err);
              this.isAnalyzingAccord = false;
              alert('L’analyse a échoué. Vérifiez que le service IA est accessible.');
            }
          });
      },
      error: (err) => {
        console.error('Erreur téléchargement accord', err);
        this.isAnalyzingAccord = false;
        alert('Impossible de récupérer le fichier accord');
      }
    });
  }

  // ✅ Effacer les résultats affichés
  clearAiAnalysis(): void {
    this.aiAnalysisResult = null;
  }

  // ✅ Utilitaires pour le template
  objectKeys(obj: any): string[] {
    return obj ? Object.keys(obj) : [];
  }



  getSeverityClass(severite: string): string {
    switch (severite) {
      case 'critique': return 'bg-danger';
      case 'majeure': return 'bg-warning text-dark';
      default: return 'bg-info';
    }
  }


  // ✅ Trouver le lineId de la ligne associée à un doublon
  getLineIndexForDuplicate(alert: any): number {
    if (!alert.expenseLineId) return -1;
    return this.allLines.findIndex(l => l.id === alert.expenseLineId);
  }

  // ✅ Récupérer le nom du fichier depuis un chemin absolu ou relatif
  getFileNameFromAbsPath(path: string): string {
    if (!path) return '';
    // Gérer les chemins Windows et Unix
    const parts = path.split(/[\/\\]/);
    return parts[parts.length - 1];
  }

  // ✅ Ouvrir le fichier doublon détecté
  async openDuplicateFile(duplicateAlert: any): Promise<void> {
    const fullPath = duplicateAlert.duplicateFile || '';
    if (!fullPath) return;

    const filename = this.getFileNameFromAbsPath(fullPath);
    let fileType = 'factures';
    if (fullPath.toLowerCase().includes('accords')) fileType = 'accords';

    const relativePath = `${fileType}/${filename}`;
    const employeeId = this.extractEmployeeIdFromPath(fullPath) || this.note?.employeeId || '';

    if (!employeeId) {
      window.alert('Impossible de déterminer l\'employé propriétaire du fichier');
      return;
    }

    try {
      await this.expenseApiService.openFile(employeeId, relativePath);
    } catch (err) {
      console.error('❌ Erreur ouverture doublon:', err);
      window.alert('Impossible d\'ouvrir ce fichier. Vérifiez que le fichier existe.');
    }
  }

  // ✅ Extraire l'employeeId depuis le chemin absolu
  extractEmployeeIdFromPath(fullPath: string): string | null {
    if (!fullPath) return null;
    // Format: C:\Users\...\uploads\{employeeId}\{type}\{filename}
    const parts = fullPath.split(/[\/\\]/);
    const uploadsIndex = parts.findIndex(p => p === 'uploads');
    if (uploadsIndex !== -1 && parts[uploadsIndex + 1]) {
      return parts[uploadsIndex + 1];
    }
    return null;
  }

  // ✅ Récupérer l'émetteur d'un doublon
  getDuplicateEmitter(duplicateFilePath: string): UserDto | null {
    return this.duplicateEmitters[duplicateFilePath] || null;
  }

  // ✅ Nom complet de l'émetteur
  getDuplicateEmitterName(duplicateFilePath: string): string {
    const user = this.getDuplicateEmitter(duplicateFilePath);
    if (!user) return 'Chargement...';
    const full = `${user.firstName || ''} ${user.lastName || ''}`.trim();
    return full || user.username || 'Inconnu';
  }

  // ✅ Initiales de l'émetteur
  getDuplicateEmitterInitials(duplicateFilePath: string): string {
    const user = this.getDuplicateEmitter(duplicateFilePath);
    if (!user) return '?';
    const f = user.firstName?.[0] || '';
    const l = user.lastName?.[0] || '';
    return (f + l).toUpperCase() || user.username?.substring(0, 2).toUpperCase() || '?';
  }

  // ✅ Couleur avatar selon l'ID
  getDuplicateEmitterColor(duplicateFilePath: string): string {
    const id = this.extractEmployeeIdFromPath(duplicateFilePath) || '';
    const colors = ['#C0392B', '#8E44AD', '#2471A3', '#117A65', '#D35400', '#1A5276'];
    let hash = 0;
    for (let i = 0; i < id.length; i++) hash += id.charCodeAt(i);
    return colors[hash % colors.length];
  }


  // ==================== MÉTHODES POUR LES ANOMALIES ====================

  /**
   * Vérifie si une note a des lignes avec anomalie de dépense
   */
  hasAnomalyDepense(note: any): boolean {
    if (!note || !note.expenseLines || note.expenseLines.length === 0) return false;

    return note.expenseLines.some((line: any) => line['isAnomalyDepense'] === true);
  }

  /**
   * Récupère le nombre de lignes avec anomalie pour une note
   */
  getNbAnomalies(note: any): number {
    if (!note || !note.expenseLines || note.expenseLines.length === 0) return 0;

    return note.expenseLines.filter((line: any) => line['isAnomalyDepense'] === true).length;
  }

  /**
   * Récupère le message d'anomalie pour l'affichage (tooltip)
   */
  getAnomalyMessage(note: any): string {
    if (!note || !note.expenseLines) return '';

    const anomalies = note.expenseLines
      .filter((line: any) => line['isAnomalyDepense'] === true)
      .map((line: any) => line['anomalyExpenseMessage']);

    if (anomalies.length === 0) return '';
    if (anomalies.length === 1) return anomalies[0];

    return anomalies.join('\n\n');
  }

  /**
   * Vérifie si une ligne a une anomalie
   */
  hasLineAnomaly(line: any): boolean {
    return line['isAnomalyDepense'] === true;
  }

  /**
   * Récupère le message d'anomalie d'une ligne
   */
  getLineAnomalyMessage(line: any): string {
    return line['anomalyExpenseMessage'] || '';
  }

  // Dans details-popup.component.ts
  getAnomalyLines(): any[] {
    if (!this.note?.expenseLines) return [];
    return this.note.expenseLines.filter((line: any) => line['isAnomalyDepense'] === true);
  }

  getScoreGradient(score: number): string {
    const percent = score * 100;
    const color = percent >= 70 ? '#28a745' : percent >= 40 ? '#ffc107' : '#dc3545';
    return `conic-gradient(${color} 0deg ${percent * 3.6}deg, #e9ecef ${percent * 3.6}deg)`;
  }

  // ✅ Méthode pour récupérer toutes les clés extraites (sans filtre)
  getExtractedKeys(): string[] {
    if (!this.aiAnalysisResult?.extracted) return [];
    // Retourner TOUTES les clés, sans filtrer
    return Object.keys(this.aiAnalysisResult.extracted);
  }


  // ✅ Formater le label des champs (plus lisible)
  formatFieldLabel(key: string): string {
    const labels: Record<string, string> = {
      'document_type': 'Type de document',
      'employe_nom': 'Employé nom',
      'matricule': 'Matricule',
      'departement': 'Département',
      'poste': 'Poste',
      'mission_intitule': 'Mission intitulé',
      'mission_objectif': 'Mission objectif',
      'mission_lieu': 'Mission lieu',
      'mission_date_debut': 'Mission date début',
      'mission_date_fin': 'Mission date fin',
      'validation_date': 'Validation date',
      'responsable_nom': 'Responsable nom',
      'responsable_fonction': 'Responsable fonction',
      'entreprise_nom': 'Entreprise nom',
      'entreprise_adresse': 'Entreprise adresse',
      'entreprise_tel': 'Entreprise tel',
      'entreprise_email': 'Entreprise email',
      'countries_detected': 'Pays détectés',
      'phone_codes_detected': 'Indicatifs téléphoniques',
      'placeholders_detected': 'Placeholders détectés',
      'signature_presente': 'Signature présente',
      'cachet_present': 'Cachet présent',
      'raw_text_excerpt': 'Extrait texte brut'
    };
    return labels[key] || key.replace(/_/g, ' ').replace(/([A-Z])/g, ' $1').trim();
  }
  // Ajouter cette méthode dans la classe DetailsPopup
  cancelAnalysis(): void {
    this.showLoadingPopup = false;
    this.isAnalyzingAccord = false;
    // Optionnel : annuler la requête HTTP en cours
    // Tu peux ajouter un AbortController si nécessaire
  }


  // Ajouter ces propriétés avec les autres dans la classe DetailsPopup
  isAnalyzingFull = false;
  analysisResult: any = null;
  accordVsFormAnomalies: any[] = [];
  formAnomalies: any[] = [];
  formAnalysis: any = null;

  // Construire le formData à partir des données de la note
  private buildFormDataForAnalysis(): any {
    // Récupérer les lignes de frais depuis allLines
    const expenseLines = this.allLines.map((line, index) => {
      // ✅ Copier toutes les propriétés de line
      const lineData: any = { ...line };

      // Ajouter l'index
      lineData.index = index;

      // Ajouter le nom de la catégorie
      lineData.categoryName = this.getCategoryName(line.categoryId);

      // Supprimer les champs inutiles pour l'API
      delete lineData.id;
      delete lineData.expenseNoteId;
      delete lineData.justificatifPath;
      delete lineData.dynamicFields;
      delete lineData.isAnomalyDepense;
      delete lineData.anomalyExpenseMessage;

      // Nettoyer les valeurs vides
      Object.keys(lineData).forEach(key => {
        if (lineData[key] === null || lineData[key] === undefined || lineData[key] === '') {
          delete lineData[key];
        }
      });

      return lineData;
    });

    // Récupérer toutes les dates de dépenses
    const expenseDates = this.allLines
      .map(line => line.expenseDate)
      .filter(d => d && d !== null && d !== undefined);

    // Récupérer le nom du projet
    const projectName = this.getProjectName(this.note?.projectId || 0);

    // Récupérer le matricule de l'employé
    const employeeMatricule = this.getEmployeeMatricule();

    // Récupérer le nom de l'employé
    const employeeName = this.getEmployeeName();

    return {
      employeeId: this.note?.employeeId || '',
      employeeName: employeeName,
      employeeMatricule: employeeMatricule,
      projectId: this.note?.projectId,
      projectName: projectName,
      projectDepartment: this.getProjectDepartment(this.note?.projectId || 0),
      noteDescription: this.note?.noteDescription || '',
      expenseDates: expenseDates,
      expenseLines: expenseLines
    };
  }

  // Récupérer le matricule de l'employé
  private getEmployeeMatricule(): string {
    const employeeId = this.note?.employeeId;
    if (employeeId && this.userDetails[employeeId]) {
      const user = this.userDetails[employeeId];
      return (user as any)?.matricule ||
        (user as any)?.employeeMatricule ||
        (user as any)?.attributes?.matricule ||
        'Non renseigné';
    }
    return 'Non renseigné';
  }

  // Récupérer le département du projet
  private getProjectDepartment(projectId: number): string {
    const project = this.projects.find(p => p.id === projectId);
    if (project) {
      return (project as any)?.departmentName ||
        (project as any)?.department?.name ||
        (project as any)?.department ||
        '';
    }
    return '';
  }







  /*====================================================*/
  // Propriétés à ajouter dans la classe
  parsedAiAnalysis: any = null;
  showAiAnalysis: boolean = false;
  activeAiTab: string = 'anomalies';

  // Méthodes pour gérer l'analyse IA

  /**
   * Parse et affiche l'analyse IA depuis le string JSON
   */
  loadAiAnalysis(): void {
    if (!this.note?.aiAnalysisResult) {
      this.parsedAiAnalysis = null;
      this.showAiAnalysis = false;
      return;
    }

    try {
      // Parser le string JSON
      this.parsedAiAnalysis = JSON.parse(this.note.aiAnalysisResult);
      this.showAiAnalysis = true;
      console.log('✅ Analyse IA parsée avec succès', this.parsedAiAnalysis);
    } catch (error) {
      console.error('❌ Erreur lors du parsing de aiAnalysisResult:', error);
      this.parsedAiAnalysis = null;
      this.showAiAnalysis = false;
    }
  }



  /**
   * Récupère les anomalies (regles + ia)
   */
  getAiAnomalies(): any[] {
    if (!this.parsedAiAnalysis) return [];

    const anomalies = [];

    // Anomalies des règles (comparison.anomalies_regles)
    if (this.parsedAiAnalysis.comparison?.anomalies_regles) {
      anomalies.push(...this.parsedAiAnalysis.comparison.anomalies_regles);
    }

    // Anomalies IA (comparison.anomalies_ia)
    if (this.parsedAiAnalysis.comparison?.anomalies_ia) {
      anomalies.push(...this.parsedAiAnalysis.comparison.anomalies_ia);
    }

    return anomalies;
  }

  /**
   * Récupère le score global (0-100)
   */
  getAiScore(): number {
    if (!this.parsedAiAnalysis) return 0;

    // Score depuis accord_analysis
    if (this.parsedAiAnalysis.accord_analysis?.score) {
      return this.parsedAiAnalysis.accord_analysis.score;
    }

    // Score depuis comparison (inversé si entre 0-1)
    if (this.parsedAiAnalysis.comparison?.score !== undefined) {
      const score = this.parsedAiAnalysis.comparison.score;
      if (score <= 1) {
        return Math.round((1 - score) * 100);
      }
      return score;
    }

    return 0;
  }

  /**
   * Récupère le niveau de risque
   */
  getAiRiskLevel(): string {
    if (!this.parsedAiAnalysis) return 'INCONNU';
    return this.parsedAiAnalysis.comparison?.niveau_risque || 'INCONNU';
  }

  /**
   * Récupère la classe CSS pour le risque
   */
  getAiRiskClass(): string {
    const level = this.getAiRiskLevel();
    switch (level) {
      case 'FAIBLE': return 'risk-low';
      case 'MOYEN': return 'risk-medium';
      case 'CRITIQUE': return 'risk-critical';
      default: return 'risk-unknown';
    }
  }

  /**
   * Récupère la couleur du score
   */
  getAiScoreColor(): string {
    const score = this.getAiScore();
    if (score >= 70) return '#28a745';
    if (score >= 40) return '#ffc107';
    return '#dc3545';
  }

  /**
   * Récupère le total d'anomalies
   */
  getTotalAnomalies(): number {
    if (!this.parsedAiAnalysis) return 0;
    return this.parsedAiAnalysis.comparison?.total_anomalies || 0;
  }

  /**
   * Récupère les données extraites de l'accord
   */
  getExtractedAccord(): any {
    if (!this.parsedAiAnalysis) return null;
    return this.parsedAiAnalysis.comparison?.extracted_accord || null;
  }

  /**
   * Récupère la conclusion
   */
  getAiConclusion(): string {
    if (!this.parsedAiAnalysis) return '';
    return this.parsedAiAnalysis.comparison?.conclusion || '';
  }

  /**
   * Vérifie si l'accord a une anomalie
   */
  hasAccordAnomaly(): boolean {
    if (!this.parsedAiAnalysis) return false;
    return this.parsedAiAnalysis.accord_analysis?.anomaly === true;
  }

  /**
   * Récupère les issues de l'accord
   */
  getAccordIssues(): any[] {
    if (!this.parsedAiAnalysis) return [];
    return this.parsedAiAnalysis.accord_analysis?.issues || [];
  }

  /**
   * Classe de priorité pour une anomalie
   */
  getPriorityClass(priority: string): string {
    if (!priority) return 'priority-med';
    const p = priority.toUpperCase();
    if (p === 'CRITICAL') return 'priority-critical';
    if (p === 'HIGH') return 'priority-high';
    if (p === 'MEDIUM') return 'priority-med';
    if (p === 'LOW') return 'priority-low';
    return 'priority-med';
  }

  /**
   * Label de catégorie
   */
  getCategoryLabel(category: string): string {
    const labels: Record<string, string> = {
      'identite': 'Identité',
      'dates': 'Dates',
      'projet': 'Projet',
      'financier': 'Financier',
      'departement': 'Département',
      'coherence_globale': 'Cohérence',
      'semantic': 'Sémantique'
    };
    return labels[category?.toLowerCase()] || category || 'Général';
  }

  /**
   * Icône de catégorie
   */
  getCategoryIcon(category: string): string {
    const icons: Record<string, string> = {
      'identite': 'icon-user',
      'dates': 'icon-calendar',
      'projet': 'icon-briefcase',
      'financier': 'icon-dollar-sign',
      'departement': 'icon-layers'
    };
    return icons[category?.toLowerCase()] || 'icon-alert-circle';
  }

  /**
   * Formate les champs extraits
   */
  getExtractedFields(): { key: string; label: string; value: string }[] {
    const extracted = this.getExtractedAccord();
    if (!extracted) return [];

    const excludeKeys = ['raw_text_excerpt', 'countries_detected', 'phone_codes_detected', 'placeholders_detected'];
    const labels: Record<string, string> = {
      'document_type': 'Type document',
      'employe_nom': 'Employé',
      'matricule': 'Matricule',
      'departement': 'Département',
      'poste': 'Poste',
      'mission_intitule': 'Mission',
      'mission_objectif': 'Objectif',
      'mission_lieu': 'Lieu',
      'mission_date_debut': 'Début mission',
      'mission_date_fin': 'Fin mission',
      'validation_date': 'Date validation',
      'responsable_nom': 'Responsable',
      'responsable_fonction': 'Fonction',
      'entreprise_nom': 'Entreprise',
      'signature_presente': 'Signature',
      'cachet_present': 'Cachet'
    };

    return Object.keys(extracted)
      .filter(key => !excludeKeys.includes(key) && extracted[key] !== null && extracted[key] !== '')
      .map(key => ({
        key,
        label: labels[key] || key.replace(/_/g, ' '),
        value: this.formatExtractedValue(extracted[key])
      }));
  }




  /**
   * Parse le JSON stocké dans aiAnalysisResult
   */
  getParsedAiAnalysis(): any {
    if (!this.note?.aiAnalysisResult) return null;

    // Si déjà parsé, retourner le cache
    if (this.parsedAiAnalysis) return this.parsedAiAnalysis;

    try {
      // Parser le string JSON
      this.parsedAiAnalysis = JSON.parse(this.note.aiAnalysisResult);
      console.log('✅ Analyse IA parsée avec succès', this.parsedAiAnalysis);
      return this.parsedAiAnalysis;
    } catch (error) {
      console.error('❌ Erreur parsing:', error);
      return null;
    }
  }

  // Vérifier si l'analyse existe
  hasAiAnalysis(): boolean {
    return this.getParsedAiAnalysis() !== null;
  }



  activeTab: string = 'anomalies'; // 'anomalies', 'extracted', 'conclusion'

  /**
   * Récupère la liste des champs extraits formatés
   */
  getExtractedFieldsList(): { label: string; value: string }[] {
    const extracted = this.getParsedAiAnalysis()?.comparison?.extracted_accord;
    if (!extracted) return [];

    const labels: Record<string, string> = {
      'document_type': 'Type document',
      'employe_nom': 'Employé',
      'matricule': 'Matricule',
      'departement': 'Département',
      'poste': 'Poste',
      'mission_intitule': 'Mission',
      'mission_objectif': 'Objectif',
      'mission_projet': 'Projet',
      'mission_lieu': 'Lieu',
      'mission_date_debut': 'Début mission',
      'mission_date_fin': 'Fin mission',
      'validation_date': 'Date validation',
      'responsable_nom': 'Responsable',
      'responsable_fonction': 'Fonction',
      'entreprise_nom': 'Entreprise',
      'signature_presente': 'Signature',
      'cachet_present': 'Cachet'
    };

    const excludeKeys = ['raw_text_excerpt', 'countries_detected', 'phone_codes_detected', 'placeholders_detected'];

    return Object.keys(extracted)
      .filter(key => !excludeKeys.includes(key) && extracted[key] !== null && extracted[key] !== '')
      .map(key => ({
        label: labels[key] || key.replace(/_/g, ' '),
        value: this.formatExtractedValue(extracted[key])
      }));
  }

  /**
   * Formate une valeur extraite
   */
  formatExtractedValue(value: any): string {
    if (value === null || value === undefined) return '—';
    if (typeof value === 'boolean') return value ? '✅ Oui' : '❌ Non';
    if (Array.isArray(value)) return value.length > 0 ? value.join(', ') : '—';
    if (typeof value === 'object') return JSON.stringify(value);
    return value.toString();
  }


  /**
   * Récupère les anomalies CRITICAL
   */
  getCriticalAnomalies(): any[] {
    return this.getAllAnomalies().filter(a => a.priority?.toUpperCase() === 'CRITICAL');
  }

  /**
   * Récupère les anomalies HIGH
   */
  getHighAnomalies(): any[] {
    return this.getAllAnomalies().filter(a => a.priority?.toUpperCase() === 'HIGH');
  }

  /**
   * Récupère les anomalies MEDIUM
   */
  getMediumAnomalies(): any[] {
    return this.getAllAnomalies().filter(a => a.priority?.toUpperCase() === 'MEDIUM');
  }

  /**
   * Récupère les anomalies LOW
   */
  getLowAnomalies(): any[] {
    return this.getAllAnomalies().filter(a => a.priority?.toUpperCase() === 'LOW');
  }

  /**
   * Récupère les top 3 anomalies (priorité CRITICAL > HIGH > autres)
   */
  getTopAnomalies(): any[] {
    const all = this.getAllAnomalies();
    return all.slice(0, 3);
  }
  /**
   * Récupère toutes les anomalies et les trie par priorité
   * Ordre: CRITICAL → HIGH → MEDIUM → LOW
   */
  /*getAllAnomalies(): any[] {
    const analysis = this.getParsedAiAnalysis();
    if (!analysis) return [];
    
    const regles = analysis.comparison?.anomalies_regles || [];
    const ia = analysis.comparison?.anomalies_ia || [];
    const all = [...regles, ...ia];
    
    // Définir l'ordre des priorités
    const priorityOrder: Record<string, number> = {
      'CRITICAL': 0,
      'HIGH': 1,
      'MEDIUM': 2,
      'LOW': 3
    };
    
    // Trier par priorité
    return all.sort((a, b) => {
      const priorityA = a.priority?.toUpperCase() || 'MEDIUM';
      const priorityB = b.priority?.toUpperCase() || 'MEDIUM';
      const orderA = priorityOrder[priorityA] ?? 2;
      const orderB = priorityOrder[priorityB] ?? 2;
      return orderA - orderB;
    });
  }
  */
  /**
   * Récupère toutes les anomalies (issues de l'accord + anomalies de comparaison)
   */
  getAllAnomalies(): any[] {
    const analysis = this.getParsedAiAnalysis();
    if (!analysis) return [];

    // 1. Anomalies de comparaison (règles + IA)
    const regles = analysis.comparison?.anomalies_regles || [];
    const ia = analysis.comparison?.anomalies_ia || [];
    const comparisonAnomalies = [...regles, ...ia];

    // 2. Issues de l'accord (transformées)
    const accordIssues = (analysis.accord_analysis?.issues || [])
      .map((issue: any) => this.convertAccordIssueToAnomaly(issue));

    // Fusion
    const all = [...comparisonAnomalies, ...accordIssues];

    // Définir l'ordre des priorités
    const priorityOrder: Record<string, number> = {
      'CRITICAL': 0,
      'HIGH': 1,
      'MEDIUM': 2,
      'LOW': 3
    };

    // Trier par priorité
    return all.sort((a, b) => {
      const priorityA = a.priority?.toUpperCase() || 'MEDIUM';
      const priorityB = b.priority?.toUpperCase() || 'MEDIUM';
      const orderA = priorityOrder[priorityA] ?? 2;
      const orderB = priorityOrder[priorityB] ?? 2;
      return orderA - orderB;
    });
  }
  /**
   * Nombre total d'anomalies
   */
  getTotalAnomaliesCount(): number {
    return this.getAllAnomalies().length;
  }

  /**
   * Titre de l'anomalie
   */
  getAnomalyTitle(anomaly: any): string {
    if (anomaly.category === 'identite') return 'Incohérence identité';
    if (anomaly.category === 'dates') return 'Problème de dates';
    if (anomaly.category === 'projet') return 'Projet incorrect';
    if (anomaly.category === 'departement') return 'Département incorrect';
    if (anomaly.category === 'financier') return 'Montant anormal';
    if (anomaly.category === 'semantic') return 'Incohérence sémantique';
    if (anomaly.category === 'coherence_globale') return 'Incohérence globale';
    return anomaly.category || 'Anomalie détectée';
  }


  /**
   * Description courte de l'anomalie
   */
  getAnomalyShortDescription(anomaly: any): string {
    if (anomaly.description) {
      return anomaly.description.length > 80 ? anomaly.description.substring(0, 80) + '...' : anomaly.description;
    }
    if (anomaly.probleme) {
      return anomaly.probleme.length > 80 ? anomaly.probleme.substring(0, 80) + '...' : anomaly.probleme;
    }
    return 'Anomalie détectée';
  }

  /**
   * Icône selon la priorité
   */
  getAnomalyIcon(priority: string): string {
    switch (priority?.toUpperCase()) {
      case 'CRITICAL': return 'icon-alert-octagon';
      case 'HIGH': return 'icon-alert-triangle';
      default: return 'icon-alert-circle';
    }
  }

  /**
   * Classe CSS pour la priorité
   */
  getAnomalyPriorityClass(priority: string): string {
    switch (priority?.toUpperCase()) {
      case 'CRITICAL': return 'priority-critical';
      case 'HIGH': return 'priority-high';
      case 'MEDIUM': return 'priority-medium';
      case 'LOW': return 'priority-low';
      default: return 'priority-medium';
    }
  }

  /**
   * Libellé de la priorité
   */
  getAnomalyPriorityLabel(priority: string): string {
    switch (priority?.toUpperCase()) {
      case 'CRITICAL': return 'CRITIQUE';
      case 'HIGH': return 'HAUTE';
      case 'MEDIUM': return 'MOYENNE';
      case 'LOW': return 'BASSE';
      default: return 'MOYENNE';
    }
  }

  /**
   * Vérifie s'il y a des anomalies d'une certaine priorité
   */
  hasCriticalAnomalies(): boolean {
    return this.getCriticalAnomalies().length > 0;
  }

  hasHighAnomalies(): boolean {
    return this.getHighAnomalies().length > 0;
  }

hasMediumAnomalies(): boolean {
  return this.getMediumAnomalies().length > 0;
}
/**
 * Récupère le total des notes VALIDEES pour un projet
 */
getProjectValidatedTotalRaw(projectId: number): number {
  return this.projectValidatedTotals.get(projectId) || 0;
}
/**
 * Calcule le montant TOTAL consommé du budget pour un projet
 * = VALIDEE (totalAmount) + REMBOURSEE (reimbursedAmount réel)
 */
getTotalConsumedAmountForProject(projectId: number): number {
  // Cette méthode devrait recevoir les données du parent
  // Pour l'instant, on utilise projectExpenseTotals qui contient déjà le bon calcul
  return this.projectExpenseTotals.get(projectId) || 0;
}
/**
 * Récupère le montant réellement remboursé pour une note
 */
/**
 * Récupère le montant réellement remboursé pour une note.
 * - Manager/Admin : utilise la Map `reimbursedAmountsByNote` (précision maximale)
 * - Employé : utilise le champ `reimbursedAmount` de la note (envoyé par le backend)
 */
getReimbursedAmountForNote(expenseNoteId: number): number {
  // 1. Priorité à la Map pour manager/admin (ou si déjà chargée)
  const fromMap = this.reimbursedAmountsByNote.get(expenseNoteId);
  if (fromMap !== undefined && fromMap !== 0) {
    return fromMap;
  }
  // 2. Fallback : champ de la note (pour l'employé ou si la Map est vide)
  if (this.note && this.note.id === expenseNoteId && this.note.reimbursedAmount !== undefined && this.note.reimbursedAmount !== null) {
    return this.note.reimbursedAmount;
  }
  // 3. Dernier recours
  return 0;
}

/**
 * Version convertie dans la devise courante
 */
getConvertedReimbursedAmountForNote(expenseNoteId: number): number {
  const amountInTND = this.getReimbursedAmountForNote(expenseNoteId);
  return this.convertAmount(amountInTND);
}


// Charger l'historique interne
loadInternalHistory(): void {
  if (!this.note?.id) return;
  this.expenseApi.getInternalHistory(this.note.id).subscribe({
    next: (data) => {
      this.internalHistory = data;   // ordre ascendant (ancien → récent)
      this.showFullHistory = false;  // ← on repart sur 2 dernières notes
    },
    error: (err) => console.error('Erreur chargement historique interne', err)
  });
}
addInternalNote(): void {
  if (!this.note?.id) return;
  if (!this.newInternalNote.trim()) return;

  const authorName = this.authService.getFullName() || 
                      (this.isAdmin ? 'Admin' : 'Manager');

  const payload = {
    content: this.newInternalNote,
    authorName: authorName
  };

  this.savingInternalNote = true;
  this.expenseApi.addInternalNote(this.note.id, payload).subscribe({
    next: (newNote) => {
      this.internalHistory.push(newNote);
      this.newInternalNote = '';
      this.savingInternalNote = false;
      this.showFullHistory = false;   // ← revient à 2 dernières notes
    },
    error: (err) => {
      console.error('Erreur ajout note interne', err);
      this.savingInternalNote = false;
    }
  });
}
  loadMoreInternalHistory(): void {
  this.internalHistoryShowAll = true;
}
toggleFullHistory(): void {
  this.showFullHistory = !this.showFullHistory;
}
  get filteredInternalHistory(): any[] {
  let filtered = [...this.internalHistory];
  if (this.internalHistorySearch.trim()) {
    const term = this.internalHistorySearch.toLowerCase().trim();
    filtered = filtered.filter(item =>
      item.content.toLowerCase().includes(term) ||
      item.authorName.toLowerCase().includes(term)
    );
  }
  if (this.internalHistoryRoleFilter !== 'all') {
    filtered = filtered.filter(item => item.authorRole === this.internalHistoryRoleFilter);
  }
  // ✅ Tri ASCENDANT : le plus ancien en premier
  filtered.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  return filtered;
}
  get hasFilteredHistory(): boolean {
    return this.filteredInternalHistory.length > 0;
  }
    getRelativeDate(dateString: string): string {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'à l\'instant';
    if (diffMins < 60) return `il y a ${diffMins} min`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `il y a ${diffHours} h`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `il y a ${diffDays} j`;
    return date.toLocaleDateString('fr-FR');
  }
  getInitials(name: string): string {
  if (!name) return '?';
  const parts = name.trim().split(' ');
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
}
 /**
   * Convertit une issue de l'accord (format backend) en anomalie front-end
   */
  private convertAccordIssueToAnomaly(issue: any): any {
    // Mapping des sévérités
    const severityToPriority: Record<string, string> = {
      'critique': 'CRITICAL',
      'majeure': 'HIGH',
      'mineure': 'MEDIUM',
      'low': 'LOW'
    };
    const priority = severityToPriority[issue.severite?.toLowerCase()] || 'MEDIUM';

    // Mapping des catégories
    const categoryMap: Record<string, string> = {
      'identite': 'identite',
      'dates': 'dates',
      'geographie': 'geography',
      'coherence_globale': 'coherence_globale',
      // Ajoutez d'autres mappings si nécessaire
    };
    const category = categoryMap[issue.categorie] || issue.categorie;

    return {
      priority: priority,
      category: category,
      champ: issue.champ_concerne,
      valeur_trouvee: issue.valeur_detectee,
      valeur_attendue: '',  // Les issues n'ont pas de valeur attendue
      description: issue.description,
      probleme: issue.description, // Pour compatibilité avec le template
      // Conserver l'ID de règle si besoin
      rule_id: issue.rule_id,
      metadata: issue.metadata
    };
}
  // Permet au parent de forcer la mise à jour des budgets après ouverture
refreshBudgets(budgets: Map<number, number>, totals: Map<number, number>): void {
  this.projectBudgets = budgets;
  this.projectExpenseTotals = totals;
  console.log('💰 Budgets reçus dans le popup :', budgets);
}

}