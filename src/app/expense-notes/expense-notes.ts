import { Component, inject, OnInit, output } from '@angular/core';
import { KeycloakService } from 'keycloak-angular';
import { ExpenseApiService } from '../../services/expense-api.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ExpenseNote, ExpenseStatus } from '../model/expense-note.model';
import { AuthService } from '../../services/auth.service';
import { NavGroupComponent } from '../Dashboard/theme/layout/admin/navigation/nav-content/nav-group/nav-group.component';
import { CardComponent } from '../Dashboard/theme/shared/components/card/card.component';
import { NgScrollbarModule } from 'ngx-scrollbar';
import { NavLeftComponent } from '../Dashboard/theme/layout/admin/nav-bar/nav-left/nav-left.component';
import { NavRightComponent } from '../Dashboard/theme/layout/admin/nav-bar/nav-right/nav-right.component';
import { SharedModule } from '../Dashboard/theme/shared/shared.module';
import { UiStateService } from '../../services/ui-state.service';
import { ExpenseLine, Category, Project } from '../add-note/add-note';
import { UserApiService } from '../../services/user-api.service';

@Component({
  selector: 'app-expense-notes',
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
    
  ],
  templateUrl: './expense-notes.html',
  styleUrls: ['./expense-notes.scss']
})
export class ExpenseNotes implements OnInit {

  private authService = inject(AuthService);
  private expenseApi = inject(ExpenseApiService);
  public ui = inject(UiStateService);
  
  expenseNotes: ExpenseNote[] = [];
  selectedNote: ExpenseNote | null = null;
  selectedNoteLines: ExpenseLine[] = [];
  categories: Category[] = [];
  projects: Project[] = [];
  users: Record<string, string> = {}; // key = employeeId, value = "Name"

  loading = true;
  loadingDetails = false;
  error = false;
  
  // Filtres
  statusFilter: string = 'ALL';
  searchTerm: string = '';
  startDate: string = '';
  endDate: string = '';
  // ====================
  // PAGINATION (AJOUT)
  // ====================
  currentPage = 1;
  pageSize = 5;
  totalPages = 0;
  paginatedNotes: ExpenseNote[] = [];

  // Pour le modal de refus
  showRejectModal = false;
  rejectComment = '';
  
  // Pour le téléchargement
  downloadingFile: string | null = null;
  
  constructor(
    private keycloak: KeycloakService,
    private userService: UserApiService, // <-- inject
  
  ) {}
  
  ngOnInit(): void {
    this.loadNotes();
    this.loadCategories();
    this.loadProjects();
  }
  getEmployeeName(id: string): void {
  if (!id) return;

  // Already fetched
  if (this.users[id]) return;

  this.userService.getUserById(id).subscribe({
    next: (user) => {
      this.users[id] = `${user.firstName} ${user.lastName}`; // customize with your UserDto structure
    },
    error: (err) => {
      console.error('Erreur fetching user:', err);
      this.users[id] = `#${id}`; // fallback
    }
  });
}
getSelectedEmployeeName(): string {
  if (!this.selectedNote?.employeeId) {
    return 'Chargement…';
  }

  return this.users[this.selectedNote.employeeId] || 'Chargement…';
}

loadNotes(): void {
  this.loading = true;
  this.expenseApi.getAllExpenseNotes().subscribe({
    next: (data) => {
      this.expenseNotes = data;

      // For each note, fetch the employee name
      this.expenseNotes.forEach(note => {
        this.getEmployeeName(note.employeeId);
      });
        this.applyPagination();

      this.loading = false;
    },
    error: (err) => {
      console.error('Erreur chargement notes:', err);
      this.error = true;
      this.loading = false;
    }
  });
}
applyPagination(): void {
  const filtered = this.filteredNotes;

  this.totalPages = Math.max(
    Math.ceil(filtered.length / this.pageSize),
    1
  );

  const start = (this.currentPage - 1) * this.pageSize;
  this.paginatedNotes = filtered.slice(start, start + this.pageSize);
}


  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
      this.applyPagination();
    }
  }

  nextPage(): void {
    if (this.currentPage < this.totalPages) {
      this.currentPage++;
      this.applyPagination();
    }
  }

  previousPage(): void {
    if (this.currentPage > 1) {
      this.currentPage--;
      this.applyPagination();
    }
  }

get pages(): (number | string)[] {
  const total = this.totalPages;
  const current = this.currentPage;
  const delta = 2; // combien de pages avant/après la page courante

  const range: (number | string)[] = [];
  const rangeWithDots: (number | string)[] = [];

  for (let i = 1; i <= total; i++) {
    if (i === 1 || i === total || (i >= current - delta && i <= current + delta)) {
      range.push(i);
    }
  }

  let last: number | undefined;
for (const i of range) {
  if (last !== undefined) {
    if (typeof i === 'number' && i - last > 1) {
      rangeWithDots.push('...');
    }
  }
  rangeWithDots.push(i);
  if (typeof i === 'number') last = i;
}

  return rangeWithDots;
}


  
  loadCategories(): void {
    this.expenseApi.getCategories().subscribe({
      next: (data) => {
        this.categories = data;
      },
      error: (err) => {
        console.error('Erreur chargement catégories:', err);
      }
    });
  }
  
  loadProjects(): void {
    this.expenseApi.getProjects().subscribe({
      next: (data) => {
        this.projects = data;
      },
      error: (err) => {
        console.error('Erreur chargement projets:', err);
      }
    });
  }
  
  // ====================
  // FILTRES
  // ====================
  get filteredNotes(): ExpenseNote[] {
    let filtered = this.expenseNotes;
    
    // Filtre par statut
    if (this.statusFilter !== 'ALL') {
      filtered = filtered.filter(note => note.status === this.statusFilter);
    }
    
    // Filtre par recherche
    if (this.searchTerm) {
      const term = this.searchTerm.toLowerCase();
      filtered = filtered.filter(note => 
        note.id?.toString().includes(term) ||
        note.employeeId?.toString().toLowerCase().includes(term) ||
        this.getProjectName(note.projectId)?.toLowerCase().includes(term) ||
        note.noteDescription?.toLowerCase().includes(term)
      );
    }
    
    // Filtre par date
    if (this.startDate) {
      const start = new Date(this.startDate);
      filtered = filtered.filter(note => {
        const noteDate = new Date(note.createdAt || '');
        return noteDate >= start;
      });
    }
    
    if (this.endDate) {
      const end = new Date(this.endDate);
      end.setHours(23, 59, 59, 999);
      filtered = filtered.filter(note => {
        const noteDate = new Date(note.createdAt || '');
        return noteDate <= end;
      });
    }
    
    return filtered;
  }
  
  getProjectName(projectId: number): string {
    const project = this.projects.find(p => p.id === projectId);
    return project?.name || `Projet #${projectId}`;
  }
  
  getCategoryName(categoryId: number): string {
    const category = this.categories.find(c => c.id === categoryId);
    return category?.name || `Catégorie #${categoryId}`;
  }
  
  // ====================
  // GESTION DES NOTES
  // ====================
  selectNote(note: ExpenseNote): void {
    this.selectedNote = note;
    this.loadNoteDetails(note.id!);
  }
  
  loadNoteDetails(noteId: number): void {
    this.loadingDetails = true;
    this.expenseApi.getExpenseNoteLines(noteId).subscribe({
      next: (lines) => {
        this.selectedNoteLines = lines;
        this.loadingDetails = false;
      },
      error: (err) => {
        console.error('Erreur chargement lignes:', err);
        this.loadingDetails = false;
      }
    });
  }
  
  closeDetails(): void {
    this.selectedNote = null;
    this.selectedNoteLines = [];
  }
  
  // ====================
  // VALIDATION/REFUS
  // ====================
  validateNote(): void {
    if (!this.selectedNote || this.selectedNote.status !== ExpenseStatus.EN_ATTENTE) return;
    
    this.expenseApi.validateExpenseNote(this.selectedNote.id!).subscribe({
      next: (updatedNote) => {
        // Mettre à jour la note dans la liste
        const index = this.expenseNotes.findIndex(n => n.id === updatedNote.id);
        if (index !== -1) {
          this.expenseNotes[index] = updatedNote;
        }
        
        // Mettre à jour la note sélectionnée
        this.selectedNote = updatedNote;
        
        this.showSuccess('Note validée avec succès !');
      },
      error: (err) => {
        console.error('Erreur validation:', err);
        this.showError('Erreur lors de la validation');
      }
    });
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
  
  rejectNote(): void {
    if (!this.selectedNote || !this.rejectComment.trim()) return;
    
    this.expenseApi.refuseExpenseNote(this.selectedNote.id!, this.rejectComment).subscribe({
      next: (updatedNote) => {
        // Mettre à jour la note dans la liste
        const index = this.expenseNotes.findIndex(n => n.id === updatedNote.id);
        if (index !== -1) {
          this.expenseNotes[index] = updatedNote;
        }
        
        // Mettre à jour la note sélectionnée
        this.selectedNote = updatedNote;
        
        this.showSuccess('Note refusée avec succès');
        this.closeRejectModal();
      },
      error: (err) => {
        console.error('Erreur refus:', err);
        this.showError('Erreur lors du refus');
      }
    });
  }
  
  // ====================
  // TÉLÉCHARGEMENT FICHIERS
  // ====================
downloadJustificatif(filename: string): void {
  if (!filename || !this.selectedNote) {
    this.showError('Aucun fichier disponible');
    return;
  }

  const employeeId = this.selectedNote.employeeId;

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
    
    // Pour les PDF et images, on peut ouvrir dans un nouvel onglet
    if (filename.endsWith('.pdf') || 
        filename.endsWith('.jpg') || 
        filename.endsWith('.jpeg') || 
        filename.endsWith('.png')) {
      
      const employeeId = this.selectedNote?.employeeId;
      const fileUrl = `http://localhost:8082/api/expenses/files/${employeeId}/${filename}`;
      window.open(fileUrl, '_blank');      
    } else {
      // Pour les autres types, on télécharge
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
  
  // ====================
  // STATISTIQUES
  // ====================
  getStats() {
    const total = this.expenseNotes.length;
    const pending = this.expenseNotes.filter(n => n.status === ExpenseStatus.EN_ATTENTE).length;
    const validated = this.expenseNotes.filter(n => n.status === ExpenseStatus.VALIDEE).length;
    const rejected = this.expenseNotes.filter(n => n.status === ExpenseStatus.REFUSEE).length;
    const totalAmount = this.expenseNotes.reduce((sum, note) => sum + (note.totalAmount || 0), 0);
    
    return { total, pending, validated, rejected, totalAmount };
  }
  
  // ====================
  // UTILITAIRES
  // ====================
  private showSuccess(message: string): void {
    alert(`✅ ${message}`);
  }
  
  private showError(message: string): void {
    alert(`❌ ${message}`);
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
    
  clearFilters(): void {
    this.statusFilter = 'ALL';
    this.searchTerm = '';
    this.startDate = '';
    this.endDate = '';
  }
  // ====================
  // DÉCONNEXION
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



  onFilterChange(): void {
  this.currentPage = 1;
  this.applyPagination();
}
isNumber(value: number | string): value is number {
  return typeof value === 'number';
}
getPagesForDisplay(): (number | string)[] {
  const pages: (number | string)[] = [];
  const total = this.totalPages;
  const current = this.currentPage;
  const maxVisible = 5; // nombre de pages à afficher autour de la page courante

  if (total <= maxVisible + 2) {
    // On peut afficher toutes les pages
    for (let i = 1; i <= total; i++) pages.push(i);
  } else {
    // Toujours afficher première et dernière page
    pages.push(1);

    let start = Math.max(2, current - 1);
    let end = Math.min(total - 1, current + 1);

    if (start > 2) pages.push('...');
    for (let i = start; i <= end; i++) pages.push(i);
    if (end < total - 1) pages.push('...');

    pages.push(total);
  }

  return pages;
}
pageIsNumber(page: number | string): page is number {
  return typeof page === 'number';
}

}