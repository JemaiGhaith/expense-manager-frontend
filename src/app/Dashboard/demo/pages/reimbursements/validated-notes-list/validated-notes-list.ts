import { Component, OnInit, HostListener, inject, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ExpenseApiService } from '../../../../../../services/expense-api.service';
import { ReimbursementService } from '../../../../../../services/reimbursement.service';
import { ExpenseNote, ExpenseStatus } from '../../../../../model/expense-note.model';
import { Footer } from '../../../../theme/layout/admin/footer/footer';
import { NavBarComponent } from '../../../../theme/layout/admin/nav-bar/nav-bar.component';
import { NavigationComponent } from '../../../../theme/layout/admin/navigation/navigation.component';
import { LayoutStateService } from '../../../../theme/shared/service/layout-state.service';
import { BreadcrumbComponent } from '../../../ui-element/breadcrumb/breadcrumb.component';
import { ProjectResponse } from '../../../../../model/project.model';
import { ProjectAdminService } from '../../../../../../services/project-admin.service';
import { DetailsPopup } from '../../../../../details-popup/details-popup';

@Component({
  selector: 'app-validated-notes-list',
  templateUrl: './validated-notes-list.html',
  styleUrls: ['./validated-notes-list.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    NavBarComponent,
    NavigationComponent,
    BreadcrumbComponent,
    Footer,
    DetailsPopup // ✅ Ajouter le popup
  ]
})
export class ValidatedNotesListComponent implements OnInit {
  
  private layoutState = inject(LayoutStateService);
  
  // ==================== POPUP ====================
  showDetailsPopup = false;
  selectedNote: ExpenseNote | null = null;
  
  // ==================== NAVBAR PROPS ====================
  navCollapsed!: boolean;
  navCollapsedMob!: boolean;
  windowWidth: number;

  // ==================== DATA ====================
  notes: ExpenseNote[] = [];
  filteredNotes: ExpenseNote[] = [];
  paginatedNotes: ExpenseNote[] = [];
  
  // ==================== FILTERS ====================
  searchTerm: string = '';
  dateRange: { start: string | null; end: string | null } = {
    start: null,
    end: null
  };
  selectedProjectId: number | null = null;
  projects: { id: number; name: string }[] = [];

  // ==================== PAGINATION ====================
  currentPage: number = 1;
  itemsPerPage: number = 10;
  totalPages: number = 0;
  pageSizeOptions: number[] = [10, 20, 50, 100];

  // ==================== UI STATES ====================
  loading: boolean = false;
  error: string | null = null;

  // ==================== CONSTANTS ====================
  ExpenseStatus = ExpenseStatus;

  constructor(
    private expenseApiService: ExpenseApiService,
    private reimbursementService: ReimbursementService,
    private projectService: ProjectAdminService,
    private router: Router
  ) {
    this.windowWidth = window.innerWidth;
    this.navCollapsedMob = false;
  }

  ngOnInit(): void {
    this.loadValidatedNotes();
    this.loadProjects();
  }

  // ==================== NAVBAR METHODS ====================
  
  navMobClick(): void {
    this.layoutState.toggleNavCollapsedMob();
  }

  @HostListener('window:resize', ['$event'])
  onResize(event: any): void {
    this.windowWidth = event.target.innerWidth;
    if (this.windowWidth < 992) {
      document.querySelector('.pcoded-navbar')?.classList.add('menupos-static');
    }
  }

  handleKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.closeMenu();
      if (this.showDetailsPopup) {
        this.closeDetails();
      }
    }
  }

  closeMenu(): void {
    if (document.querySelector('app-navigation.pcoded-navbar')?.classList.contains('mob-open')) {
      document.querySelector('app-navigation.pcoded-navbar')?.classList.remove('mob-open');
    }
  }

  // ==================== LOAD DATA ====================
  
  loadValidatedNotes(): void {
    this.loading = true;
    this.error = null;

    this.expenseApiService.getNotesByStatus('VALIDEE').subscribe({
      next: (data) => {
        this.notes = data;
        this.applyFilters();
        this.loading = false;
      },
      error: (err) => {
        console.error('❌ Erreur chargement notes validées:', err);
        this.error = 'Impossible de charger les notes validées.';
        this.loading = false;
      }
    });
  }

  loadProjects(): void {
    this.projectService.getAllProjects().subscribe({
      next: (data: ProjectResponse[]) => {
        this.projects = data
          .filter(p => p && p.id !== undefined)
          .map(p => ({ 
            id: p.id!, 
            name: p.name 
          }));
      },
      error: (err) => console.error('❌ Erreur chargement projets:', err)
    });
  }

  // ==================== FILTERS ====================
  
  applyFilters(): void {
    let filtered = [...this.notes];

    // 1️⃣ Filtre recherche
    if (this.searchTerm && this.searchTerm.trim() !== '') {
      const term = this.searchTerm.toLowerCase().trim();
      filtered = filtered.filter(n => 
        (n.id?.toString().includes(term) || false) ||
        (n.employeeId?.toLowerCase().includes(term) || false)
      );
    }

    // 2️⃣ Filtre projet
    if (this.selectedProjectId) {
      filtered = filtered.filter(n => n.projectId === this.selectedProjectId);
    }

    // 3️⃣ Filtre par intervalle de dates
    if (this.dateRange.start || this.dateRange.end) {
      filtered = filtered.filter(n => {
        if (!n.createdAt) return false;
        
        const noteDate = new Date(n.createdAt);
        noteDate.setHours(0, 0, 0, 0);
        const noteTime = noteDate.getTime();

        if (this.dateRange.start) {
          const startDate = new Date(this.dateRange.start);
          startDate.setHours(0, 0, 0, 0);
          if (noteTime < startDate.getTime()) return false;
        }

        if (this.dateRange.end) {
          const endDate = new Date(this.dateRange.end);
          endDate.setHours(23, 59, 59, 999);
          if (noteTime > endDate.getTime()) return false;
        }

        return true;
      });
    }

    // 4️⃣ Tri (du plus récent au plus ancien)
    filtered.sort((a, b) => {
      if (!a.createdAt || !b.createdAt) return 0;
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return dateB - dateA;
    });

    this.filteredNotes = filtered;
    this.totalPages = Math.ceil(this.filteredNotes.length / this.itemsPerPage);
    this.currentPage = 1;
    this.updatePaginatedNotes();
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.selectedProjectId = null;
    this.dateRange = { start: null, end: null };
    this.applyFilters();
  }

  getActiveFiltersCount(): number {
    let count = 0;
    if (this.searchTerm) count++;
    if (this.selectedProjectId) count++;
    if (this.dateRange.start) count++;
    if (this.dateRange.end) count++;
    return count;
  }

  // ==================== PAGINATION ====================
  
  updatePaginatedNotes(): void {
    const startIndex = (this.currentPage - 1) * this.itemsPerPage;
    const endIndex = startIndex + this.itemsPerPage;
    this.paginatedNotes = this.filteredNotes.slice(startIndex, endIndex);
  }

  onPageChange(page: number): void {
    this.currentPage = page;
    this.updatePaginatedNotes();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  onItemsPerPageChange(): void {
    this.currentPage = 1;
    this.totalPages = Math.ceil(this.filteredNotes.length / this.itemsPerPage);
    this.updatePaginatedNotes();
  }

  getStartIndex(): number {
    return (this.currentPage - 1) * this.itemsPerPage + 1;
  }

  getEndIndex(): number {
    const end = this.currentPage * this.itemsPerPage;
    return end > this.filteredNotes.length ? this.filteredNotes.length : end;
  }

  // ==================== POPUP METHODS ====================
  
  viewNoteDetails(note: ExpenseNote): void {
    this.selectedNote = note;
    this.showDetailsPopup = true;
  }

  onDetailsPopupClose(): void {
    this.showDetailsPopup = false;
    this.selectedNote = null;
  }

  // ==================== ACTIONS ====================
  
  goToReimbursement(noteId: number | undefined): void {
    if (noteId) {
      this.router.navigate(['/dashboard/reimbursements-note', noteId]);
    }
  }

  rejectNote(note: ExpenseNote): void {
    if (confirm(`Êtes-vous sûr de vouloir rejeter la note #${note.id} ?`)) {
      const comment = prompt('Motif du rejet (optionnel):') || 'Rejeté sans commentaire';
      
      this.expenseApiService.refuseExpenseNote(note.id!, comment).subscribe({
        next: () => {
          this.loadValidatedNotes(); // Recharger la liste
          if (this.selectedNote?.id === note.id) {
            this.closeDetails(); // Fermer le popup si ouvert
          }
        },
        error: (err) => {
          console.error('❌ Erreur rejet:', err);
          alert('Erreur lors du rejet de la note');
        }
      });
    }
  }

  reloadNotes(): void {
    this.loadValidatedNotes();
  }

  // ==================== STATISTIQUES ====================
  
  getTotalAmount(): number {
    return this.filteredNotes.reduce((sum, n) => sum + (n.totalAmount || 0), 0);
  }

  getUniqueEmployeesCount(): number {
    const uniqueEmployees = new Set(this.filteredNotes.map(n => n.employeeId).filter(id => id));
    return uniqueEmployees.size;
  }

  // ==================== UTILS ====================
  
  formatCurrency(amount: number): string {
    return this.reimbursementService.formatCurrency(amount);
  }

  formatDate(dateString?: string): string {
    return this.reimbursementService.formatDate(dateString);
  }

  getProjectName(projectId: number | undefined): string {
    if (!projectId) return 'Projet inconnu';
    const project = this.projects.find(p => p.id === projectId);
    return project ? project.name : `Projet #${projectId}`;
  }

  getStatusBadgeClass(status: ExpenseStatus | undefined): string {
    switch (status) {
      case ExpenseStatus.VALIDEE:
        return 'bg-success';
      case ExpenseStatus.EN_ATTENTE:
        return 'bg-warning text-dark';
      case ExpenseStatus.REFUSEE:
        return 'bg-danger';
      case ExpenseStatus.REMBOURSEE:
        return 'bg-info';
      default:
        return 'bg-secondary';
    }
  }

  getStatusText(status: ExpenseStatus | undefined): string {
    switch (status) {
      case ExpenseStatus.VALIDEE: return 'Validée';
      case ExpenseStatus.EN_ATTENTE: return 'En attente';
      case ExpenseStatus.REFUSEE: return 'Refusée';
      case ExpenseStatus.REMBOURSEE: return 'Remboursée';
      default: return 'Inconnu';
    }
  }

  formatUserId(userId: string | undefined): string {
    if (!userId) return '';
    if (userId.length < 20) return userId;
    return userId.substring(0, 8) + '...';
  }
  // Ces méthodes existent déjà dans votre code
closeDetails(): void {
  console.log('🔵 closeDetails appelé');
  this.showDetailsPopup = false;
  this.selectedNote = null;
}

}