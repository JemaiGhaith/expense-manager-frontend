import { Component, Input, Output, EventEmitter, OnInit, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ExpenseNote, ExpenseStatus } from '../model/expense-note.model';
import { ExpenseLine, Category, Project } from '../add-note/add-note';
import { ExpenseApiService } from '../../services/expense-api.service';

@Component({
  selector: 'app-details-popup',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './details-popup.html',
  styleUrls: ['./details-popup.scss']
})
export class DetailsPopup implements OnInit, OnChanges {
  @Input() note: ExpenseNote | null = null;
  @Input() show: boolean = false;
  @Input() categories: Category[] = [];
  @Input() projects: Project[] = [];
  @Input() users: Record<string, string> = {};
  @Input() expenseApi!: ExpenseApiService;
  @Input() isManager: boolean = false;

  @Output() close = new EventEmitter<void>();
  @Output() validate = new EventEmitter<ExpenseNote>();
  @Output() reject = new EventEmitter<ExpenseNote>();
  @Output() previewFile = new EventEmitter<string>();

  allLines: ExpenseLine[] = []; // Store ALL lines for the selected note
  filteredLines: ExpenseLine[] = []; // Store filtered lines
  loading: boolean = false;
  downloadingFile: string | null = null;

  // Filtres pour les détails
  categoryFilter: string = 'ALL';
  searchTerm: string = '';
  minAmount: number | null = null;
  maxAmount: number | null = null;
  hasJustificatif: string = 'ALL'; // ALL, YES, NO

  constructor() {}

  ngOnInit(): void {
    this.resetFilters();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['note'] && this.note && this.show) {
      this.loadNoteDetails();
    }
  }

  // ====================
  // GESTION DES NOTES
  // ====================
  loadNoteDetails(): void {
    if (!this.note?.id) return;
    
    this.loading = true;
    this.resetFilters();
    
    if (this.expenseApi) {
      this.expenseApi.getExpenseNoteLines(this.note.id).subscribe({
        next: (lines) => {
          this.allLines = lines;
          this.applyFilters(); // Apply initial filtering
          this.loading = false;
        },
        error: (err) => {
          console.error('Erreur chargement lignes:', err);
          this.loading = false;
        }
      });
    }
  }

  onClose(): void {
    this.close.emit();
    this.resetFilters();
    this.allLines = [];
    this.filteredLines = [];
  }

  // ====================
  // FILTRES DÉTAILS
  // ====================
  resetFilters(): void {
    this.categoryFilter = 'ALL';
    this.searchTerm = '';
    this.minAmount = null;
    this.maxAmount = null;
    this.hasJustificatif = 'ALL';
  }

  applyFilters(): void {
    let filtered = [...this.allLines];
    
    // Filtre par catégorie
    if (this.categoryFilter !== 'ALL') {
      const categoryId = parseInt(this.categoryFilter, 10);
      filtered = filtered.filter(line => line.categoryId === categoryId);
    }
    
    // Filtre par recherche
    if (this.searchTerm) {
      const term = this.searchTerm.toLowerCase();
      filtered = filtered.filter(line => 
        line.description?.toLowerCase().includes(term) ||
        this.getCategoryName(line.categoryId)?.toLowerCase().includes(term) ||
        line.amount?.toString().includes(term)
      );
    }
    
    // Filtre par montant
    if (this.minAmount !== null && this.minAmount !== undefined) {
      filtered = filtered.filter(line => line.amount >= this.minAmount!);
    }
    
    if (this.maxAmount !== null && this.maxAmount !== undefined) {
      filtered = filtered.filter(line => line.amount <= this.maxAmount!);
    }
    
    // Filtre par justificatif
    if (this.hasJustificatif !== 'ALL') {
      if (this.hasJustificatif === 'YES') {
        filtered = filtered.filter(line => line.justificatifPath && line.justificatifPath.trim() !== '');
      } else if (this.hasJustificatif === 'NO') {
        filtered = filtered.filter(line => !line.justificatifPath || line.justificatifPath.trim() === '');
      }
    }
    
    this.filteredLines = filtered;
  }

  onFilterChange(): void {
    this.applyFilters();
  }

  clearFilters(): void {
    this.resetFilters();
    this.applyFilters();
  }

  // Get unique categories from selected lines for filter dropdown
  getUniqueCategories(): Category[] {
    if (!this.categories || this.categories.length === 0) {
      return [];
    }
    
    if (!this.allLines || this.allLines.length === 0) {
      return [];
    }
    
    const categoryIds = new Set<number>();
    const uniqueCategories: Category[] = [];
    
    this.allLines.forEach(line => {
      if (line.categoryId && !categoryIds.has(line.categoryId)) {
        categoryIds.add(line.categoryId);
        const category = this.categories.find(c => c.id === line.categoryId);
        if (category) {
          uniqueCategories.push(category);
        } else {
          uniqueCategories.push({
            id: line.categoryId,
            name: `Catégorie ${line.categoryId}`,
            plafond: 0,
            description: ''
          });
        }
      }
    });
    
    return uniqueCategories.sort((a, b) => a.name.localeCompare(b.name));
  }

  // Get statistics for details
  getStats(): any {
    const total = this.filteredLines.length;
    const totalAmount = this.filteredLines.reduce((sum, line) => sum + (line.amount || 0), 0);
    const withJustificatif = this.filteredLines.filter(line => 
      line.justificatifPath && line.justificatifPath.trim() !== ''
    ).length;
    const withoutJustificatif = total - withJustificatif;
    
    return { total, totalAmount, withJustificatif, withoutJustificatif };
  }

  // ====================
  // UTILITAIRES
  // ====================
  getProjectName(projectId: number): string {
    const project = this.projects.find(p => p.id === projectId);
    return project?.name || `Projet #${projectId}`;
  }
  
  getCategoryName(categoryId: number): string {
    const category = this.categories.find(c => c.id === categoryId);
    return category?.name || `Catégorie #${categoryId}`;
  }

  onPreviewFile(filename: string): void {
    this.previewFile.emit(filename);
  }

  onDownloadFile(filename: string): void {
    if (!filename || !this.note) {
      alert('❌ Aucun fichier disponible');
      return;
    }

    const employeeId = this.note.employeeId;

    this.downloadingFile = filename;

    this.expenseApi.downloadFile(employeeId, filename).subscribe({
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
        alert(`✅ Fichier ${filename} téléchargé`);
      },
      error: () => {
        this.downloadingFile = null;
        alert('❌ Erreur lors du téléchargement');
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
    if (!this.note?.employeeId) return '';
    return this.users[this.note.employeeId] || `Employé ${this.note.employeeId}`;
  }
}