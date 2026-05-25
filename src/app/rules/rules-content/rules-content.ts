import { Component, Input, Output, EventEmitter, OnInit, OnChanges, SimpleChanges, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CurrencyService, Currency } from '../../../services/currency.service';
import { Category, CategoryField } from '../../../services/category.service';

export interface ExtendedCategory extends Category {
  createdAt?: string;
  updatedAt?: string;
}

interface AlertRule {
  name: string;
  code: string;
  description: string;
  icon: string;
  color: string;
  severity: 'info' | 'warning' | 'danger';
  action?: string;
}

interface FAQ {
  question: string;
  answer: string;
}

@Component({
  selector: 'app-rules-content',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './rules-content.html',
  styleUrls: ['./rules-content.scss']
})
export class RulesContentComponent implements OnInit, OnChanges, OnDestroy {
  private currencyService = inject(CurrencyService);

  @Input() categories: Category[] = [];
  @Input() currentCurrency: Currency | null = null;
  @Input() currencies: Currency[] = [];
  @Output() currencyChange = new EventEmitter<string>();

  filteredCategories: Category[] = [];
  alertRules: AlertRule[] = [];
  alertRulesCount = 0;
  workflowSteps = 5;
  faqs: FAQ[] = [];
  openFaqIndex: number | null = null;
  selectedCategory: ExtendedCategory | null = null;

  activeFilter: 'all' | 'plafonds' | 'documents' | 'workflow' = 'all';
  searchTerm = '';

  categoryFilters = {
    search: '',
    minPlafond: null as number | null,
    maxPlafond: null as number | null,
    active: 'all' as 'all' | 'active' | 'inactive',
    sortBy: 'name' as 'name' | 'plafond' | 'name_desc' | 'plafond_desc'
  };

  currentPage = 1;
  itemsPerPage = 6;
  totalItems = 0;
  paginatedCategories: Category[] = [];

  availableFilters = { minPlafond: 0, maxPlafond: 1000 };
  maxPlafond = 1000;
  maxPlafondInTND = 1000;

  Math = Math;

  // ------------------------------------------------------------
  // LIFECYCLE
  // ------------------------------------------------------------
  ngOnInit(): void {
    this.loadAlertRules();
    this.loadFaqs();
    if (this.categories.length) {
      this.onCategoriesUpdate();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['categories']) {
      this.onCategoriesUpdate();
    }
    if (changes['currentCurrency']) {
      this.applyFilters(); // rafraîchir les conversions
    }
  }

  ngOnDestroy(): void {}

  private onCategoriesUpdate(): void {
    this.calculateMaxPlafond();
    this.updatePlafondRange();
    this.applySearchFilter(); // applique la recherche principale
    this.applyFilters();      // applique les filtres avancés sur le résultat
  }

  // ------------------------------------------------------------
  // FILTRES
  // ------------------------------------------------------------
  filterRules(filter: 'all' | 'plafonds' | 'documents' | 'workflow'): void {
    this.activeFilter = filter;
    this.applySearchFilter();
    this.applyFilters();
  }

  private applySearchFilter(): void {
    if (!this.searchTerm.trim()) {
      this.filteredCategories = [...this.categories];
      return;
    }
    const term = this.searchTerm.toLowerCase().trim();
    this.filteredCategories = this.categories.filter(cat =>
      cat.name.toLowerCase().includes(term) ||
      (cat.fields && cat.fields.some((f: CategoryField) => f.fieldName.toLowerCase().includes(term)))
    );
  }

  applyFilters(): void {
    // On part toujours du résultat de la recherche principale
    let filtered = [...this.filteredCategories];

    // Filtre par recherche textuelle avancée (champ dédié)
    if (this.categoryFilters.search.trim()) {
      const term = this.categoryFilters.search.toLowerCase().trim();
      filtered = filtered.filter(cat =>
        cat.name.toLowerCase().includes(term) ||
        (cat.fields && cat.fields.some((f: CategoryField) => f.fieldName.toLowerCase().includes(term)))
      );
    }

    // Plafond min/max (converti en TND)
    if (this.categoryFilters.minPlafond !== null) {
      const minInTND = this.convertToTND(this.categoryFilters.minPlafond);
      filtered = filtered.filter(cat => (cat.plafond || 0) >= minInTND);
    }
    if (this.categoryFilters.maxPlafond !== null) {
      const maxInTND = this.convertToTND(this.categoryFilters.maxPlafond);
      filtered = filtered.filter(cat => (cat.plafond || 0) <= maxInTND);
    }

    // Statut actif/inactif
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

  private sortCategories(categories: Category[]): Category[] {
    switch (this.categoryFilters.sortBy) {
      case 'name': return categories.sort((a, b) => a.name.localeCompare(b.name));
      case 'name_desc': return categories.sort((a, b) => b.name.localeCompare(a.name));
      case 'plafond': return categories.sort((a, b) => (a.plafond || 0) - (b.plafond || 0));
      case 'plafond_desc': return categories.sort((a, b) => (b.plafond || 0) - (a.plafond || 0));
      default: return categories;
    }
  }

  updatePaginatedCategories(): void {
    const start = (this.currentPage - 1) * this.itemsPerPage;
    const end = start + this.itemsPerPage;
    this.paginatedCategories = this.filteredCategories.slice(start, end);
  }

  changePage(page: number): void {
    if (page < 1 || page > this.totalPages) return;
    this.currentPage = page;
    this.updatePaginatedCategories();
  }

  get totalPages(): number {
    return Math.ceil(this.totalItems / this.itemsPerPage);
  }

  resetFilters(): void {
    this.categoryFilters = {
      search: '',
      minPlafond: null,
      maxPlafond: null,
      active: 'all',
      sortBy: 'name'
    };
    this.searchTerm = '';
    this.applySearchFilter();
    this.applyFilters();
  }

  // ------------------------------------------------------------
  // CONVERSIONS
  // ------------------------------------------------------------
  changeCurrency(code: string): void {
    this.currencyChange.emit(code);
  }

  convertAmount(amountInTND: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND' || !amountInTND) {
      return amountInTND;
    }
    return this.currencyService.convertAmount(amountInTND, 'TND', this.currentCurrency.code);
  }

  getConvertedPlafond(plafond: number | undefined | null): number {
    if (!plafond) return 0;
    return this.convertAmount(plafond);
  }

  getConvertedAveragePlafond(): number {
    const avgInTND = this.getAveragePlafond();
    return this.convertAmount(avgInTND);
  }

  getConvertedPlafondPercentage(plafond: number | undefined | null): number {
    return this.getPlafondPercentage(plafond);
  }

  getConvertedMinPlafond(): number {
    return this.convertAmount(this.availableFilters.minPlafond);
  }

  getConvertedMaxPlafond(): number {
    return this.convertAmount(this.availableFilters.maxPlafond);
  }

  getConvertedAmount(amountInTND: number): number {
    return this.convertAmount(amountInTND);
  }

  private convertToTND(amountInCurrentCurrency: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND') return amountInCurrentCurrency;
    return this.currencyService.convertAmount(amountInCurrentCurrency, this.currentCurrency.code, 'TND');
  }

  // ------------------------------------------------------------
  // CALCULS
  // ------------------------------------------------------------
  getAveragePlafond(): number {
    if (!this.categories.length) return 0;
    const validPlafonds = this.categories
      .map(c => c.plafond)
      .filter((p): p is number => p !== undefined && p !== null);
    if (validPlafonds.length === 0) return 0;
    const sum = validPlafonds.reduce((acc, p) => acc + p, 0);
    return sum / validPlafonds.length;
  }

  private calculateMaxPlafond(): void {
    const validPlafonds = this.categories
      .map(c => c.plafond)
      .filter((p): p is number => p !== undefined && p !== null);
    this.maxPlafond = validPlafonds.length > 0 ? Math.max(...validPlafonds) : 1000;
    this.maxPlafondInTND = this.maxPlafond;
  }

  getPlafondPercentage(plafond: number | undefined | null): number {
    if (!plafond || this.maxPlafond === 0) return 0;
    return (plafond / this.maxPlafond) * 100;
  }

  getPlafondColor(plafond: number | undefined | null): string {
    const value = plafond || 0;
    if (value <= 50) return '#28a745';
    if (value <= 100) return '#ffc107';
    if (value <= 200) return '#fd7e14';
    return '#dc3545';
  }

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

  // ------------------------------------------------------------
  // DONNÉES STATIQUES
  // ------------------------------------------------------------
  private loadAlertRules(): void {
    this.alertRules = [
      { name: 'Dépassement plafond', code: 'ALERTE_MONTANT_PLAFOND', description: 'Le montant saisi dépasse le plafond autorisé', icon: 'exclamation-triangle', color: '#ffc107', severity: 'warning', action: 'Remboursement partiel' },
      { name: 'Facture en double', code: 'ALERTE_FACTURE_DOUBLE', description: 'Une facture similaire a déjà été soumise', icon: 'files', color: '#dc3545', severity: 'danger', action: 'Vérification manuelle' },
      { name: 'Justificatif illisible', code: 'ALERTE_JUSTIFICATIF_ILLISIBLE', description: 'Qualité insuffisante pour l\'OCR', icon: 'file-earmark-image', color: '#fd7e14', severity: 'warning', action: 'Re-scan' },
      { name: 'Date incohérente', code: 'ALERTE_DATE_INCOHERENTE', description: 'Date de dépense incohérente', icon: 'calendar2-x', color: '#6f42c1', severity: 'info', action: 'Justificatif requis' }
    ];
    this.alertRulesCount = this.alertRules.length;
  }

  private loadFaqs(): void {
    this.faqs = [
      { question: 'Comment sont calculés les remboursements partiels ?', answer: 'Si votre dépense dépasse le plafond, vous êtes remboursé jusqu’au plafond. La différence reste à votre charge.' },
      { question: 'Que faire si mon justificatif est illisible ?', answer: 'Une alerte sera générée, la note sera examinée manuellement.' },
      { question: 'Puis-je être remboursé sans justificatif ?', answer: 'Non, un justificatif valide est obligatoire.' },
      { question: 'Combien de temps pour être remboursé ?', answer: '5 jours ouvrables après validation complète.' }
    ];
  }

  // ------------------------------------------------------------
  // AFFICHAGE
  // ------------------------------------------------------------
  getCategoryIcon(categoryName: string): string {
    const icons: Record<string, string> = {
      'Transport': 'car-front',
      'Hébergement': 'house-door',
      'Restauration': 'cup-hot',
      'Carburant': 'fuel-pump',
      'Frais professionnels': 'briefcase',
      'Autres': 'three-dots'
    };
    for (const [key, icon] of Object.entries(icons)) {
      if (categoryName.toLowerCase().includes(key.toLowerCase())) return icon;
    }
    return 'tag';
  }

  getFieldIcon(fieldType: string): string {
    const icons: Record<string, string> = {
      'TEXT': 'pencil',
      'NUMBER': '123',
      'DATE': 'calendar3',
      'SELECT': 'menu-down',
      'TEXTAREA': 'text-paragraph',
      'FILE': 'file-earmark'
    };
    return icons[fieldType] || 'pencil';
  }

  hasSpecialRules(category: Category): boolean {
    return ['Hébergement', 'Transport', 'Restauration'].includes(category.name);
  }

  isCategoryHighlighted(categoryId: number | undefined | null): boolean {
    if (!categoryId) return false;
    return this.searchTerm.length > 0 && this.filteredCategories.some(c => c.id === categoryId);
  }

  getFieldDescription(field: CategoryField): string {
    if ('description' in field) return (field as any).description;
    return `Champ ${field.fieldName} de type ${field.fieldType}`;
  }

  getCategoryCreatedAt(category: ExtendedCategory | null): string {
    if (!category || !category.createdAt) return 'Non spécifiée';
    return category.createdAt;
  }

  // ------------------------------------------------------------
  // MODALE
  // ------------------------------------------------------------
  showCategoryDetails(category: Category): void {
    this.selectedCategory = category as ExtendedCategory;
    const modalElement = document.getElementById('categoryDetailsModal');
    if (modalElement) {
      const bootstrapGlobal = (window as any).bootstrap;
      if (bootstrapGlobal && bootstrapGlobal.Modal) {
        const modal = new bootstrapGlobal.Modal(modalElement);
        modal.show();
      }
    }
  }

  // ------------------------------------------------------------
  // FAQ
  // ------------------------------------------------------------
  toggleFaq(index: number): void {
    this.openFaqIndex = this.openFaqIndex === index ? null : index;
  }

  isFaqOpen(index: number): boolean {
    return this.openFaqIndex === index;
  }
}