import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { NotificationServiceV2, NotificationV2 } from '../../../../../../../../services/notification-v2.service';
import { CurrencyService } from '../../../../../../../../services/currency.service';
import { AuthService } from '../../../../../../../../services/auth.service';

@Component({
  selector: 'app-admin-notification-history',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="notification-history-container">
  <div class="container-fluid px-4 py-4">
    
    <!-- Header avec gradient -->
    <!-- En-tête -->
        <div class="d-flex justify-content-between align-items-center mb-4">
          <div>
            <h3 class="title mb-3">
        <i class="feather icon-bell text-gradient"></i>
        <span>Historique des notifications</span>
      </h3>
      
            <p class="text-muted mb-0">Consultez et gérez toutes vos notifications</p>
          </div>
          <button class="btn-refresh" (click)="reload()" [disabled]="loading">
      <i class="feather icon-refresh-cw" [class.spinning]="loading"></i>
      <span>Actualiser</span>
    </button>
        </div>
    <!-- Filtres card -->
    <div class="filters-card mb-4">
      <div class="row g-3">
        <div class="col-md-3">
          <div class="search-wrapper">
            <i class="feather icon-search"></i>
            <input type="text" class="form-control" placeholder="Rechercher (titre, message, ID note...)"
                   [(ngModel)]="searchTerm" (input)="applyFilters()">
          </div>
        </div>
        <div class="col-md-3">
          <select class="form-select" [(ngModel)]="filterReadStatus" (change)="applyFilters()">
            <option value="ALL">📋 Tous statuts</option>
            <option value="UNREAD">🔔 Non lues</option>
            <option value="READ">✅ Lues</option>
          </select>
        </div>
        <div class="col-md-4">
          <div class="date-range-wrapper">
            <i class="feather icon-calendar"></i>
            <input type="date" class="form-control" placeholder="Début" [(ngModel)]="dateStart" (change)="applyFilters()">
            <span class="separator">→</span>
            <input type="date" class="form-control" placeholder="Fin" [(ngModel)]="dateEnd" (change)="applyFilters()">
          </div>
        </div>
        <div class="col-md-2 text-end">
          <button *ngIf="hasActiveFilters()" class="btn-clear" (click)="clearFilters()">
            <i class="feather icon-x-circle"></i> Effacer
          </button>
        </div>
      </div>
    </div>

    <!-- Loading -->
    <div *ngIf="loading" class="text-center py-5">
      <div class="spinner-border text-primary" role="status">
        <span class="visually-hidden">Chargement...</span>
      </div>
      <p class="mt-3 text-muted">Chargement des notifications...</p>
    </div>

    <!-- Error -->
    <div *ngIf="error" class="alert alert-danger d-flex align-items-center" role="alert">
      <i class="feather icon-alert-circle me-2"></i>
      <div>{{ error }}</div>
    </div>

    <!-- Notifications Table -->
    <div *ngIf="!loading && filteredNotifications.length > 0" class="notifications-card">
      <div class="table-responsive">
        <table class="notifications-table">
          <thead>
            <tr>
              <th style="width: 80px"></th>
              <th>Notification</th>
              <th style="width: 200px">Détails note</th>
              <th style="width: 130px">Date</th>
              <th style="width: 100px">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let notif of paginatedNotifications" [class.unread]="!notif.read">
              <!-- Icône -->
              <td class="text-center">
                <div class="icon-circle" [ngClass]="{'unread-icon': !notif.read}">
                  <i [class]="notificationV2.getIcon(notif)"></i>
                </div>
              </td>
              <!-- Contenu principal -->
              <td>
                <div class="notification-title">{{ notif.title }}</div>
                <div class="notification-message">{{ formatMessage(notif.message, notif) }}</div>
                <!-- Métadonnées -->
                <div class="notification-meta">
                  <span *ngIf="getProjectName(notif)" class="meta-badge">
                    <i class="feather icon-folder"></i> {{ getProjectName(notif) }}
                  </span>
                  <span *ngIf="getRemainingBudget(notif) !== null" class="meta-badge" [class.budget-negative]="(getRemainingBudget(notif) ?? 0) < 0">
                    <i class="feather icon-graph"></i> Budget restant : {{ getFormattedRemainingBudget(notif) }}
                  </span>
                </div>
              </td>
              <!-- Détails note -->
              <td>
                <ng-container *ngIf="getExpenseId(notif); else noNote">
                  <div class="expense-details">
                    <a class="note-link" (click)="viewExpense($event, getExpenseId(notif)!, notif.type)">
                      <i class="feather icon-eye"></i> Note #{{ getExpenseId(notif) }}
                    </a>
                    <div class="expense-amount">
                      <i class="feather icon-dollar-sign"></i> {{ getFormattedExpenseAmount(notif) }}
                    </div>
                  </div>
                </ng-container>
                <ng-template #noNote>
                  <span class="text-muted">— Aucune note associée —</span>
                </ng-template>
              </td>
              <!-- Date -->
              <td>
                <div class="notification-date">{{ notif.createdAt | date:'dd/MM/yyyy' }}</div>
                <div class="notification-timeago">{{ notificationV2.getTimeAgo(notif.createdAt) }}</div>
              </td>
              <!-- Actions -->
              <td>
                <div class="action-buttons">
                  <button *ngIf="!notif.read" class="btn-action btn-read" (click)="markAsRead(notif.id, $event)" title="Marquer comme lu">
                    <i class="feather icon-check"></i>
                  </button>
                  <button class="btn-action btn-delete" (click)="deleteNotification(notif.id, $event)" title="Supprimer">
                    <i class="feather icon-trash-2"></i>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination -->
      <div class="pagination-wrapper">
        <div class="pagination-info">
          <i class="feather icon-list"></i>
          <span>{{ (currentPage-1)*pageSize+1 }} - {{ currentPage*pageSize > filteredNotifications.length ? filteredNotifications.length : currentPage*pageSize }} sur {{ filteredNotifications.length }} notifications</span>
        </div>
        <div class="pagination-controls">
          <ul class="pagination">
            <li class="page-item" [class.disabled]="currentPage === 1">
              <a class="page-link" (click)="changePage(currentPage-1)">
                <i class="feather icon-chevron-left"></i>
              </a>
            </li>
            <li class="page-item" *ngFor="let page of [].constructor(totalPages); let i = index" [class.active]="currentPage === i+1">
              <a class="page-link" (click)="changePage(i+1)">{{ i+1 }}</a>
            </li>
            <li class="page-item" [class.disabled]="currentPage === totalPages">
              <a class="page-link" (click)="changePage(currentPage+1)">
                <i class="feather icon-chevron-right"></i>
              </a>
            </li>
          </ul>
          <select class="form-select page-size-select" [(ngModel)]="pageSize" (change)="resetPagination()">
            <option *ngFor="let size of [10, 20, 50]" [value]="size">{{ size }} / page</option>
          </select>
        </div>
      </div>
    </div>

    <!-- Empty state -->
    <div *ngIf="!loading && filteredNotifications.length === 0" class="empty-state">
      <div class="empty-icon">
        <i class="feather icon-inbox"></i>
      </div>
      <h5>Aucune notification trouvée</h5>
      <p class="text-muted" *ngIf="hasActiveFilters()">Essayez de modifier vos filtres pour afficher plus de résultats</p>
      <p class="text-muted" *ngIf="!hasActiveFilters()">Vous n'avez aucune notification pour le moment</p>
    </div>
  </div>
</div>
  `,
  styles: [`
    /* --- Variables --- */
    :host {
      --primary: #de511a;
      --primary-dark: #b84312;
      --primary-light: #f17815;
      --success: #28a745;
      --danger: #dc3545;
      --warning: #ffc107;
      --info: #0d6efd;
      --gray-100: #f8f9fa;
      --gray-200: #e9ecef;
      --gray-300: #dee2e6;
      --gray-600: #6c757d;
      --gray-800: #343a40;
      --shadow-sm: 0 0.125rem 0.25rem rgba(0,0,0,0.075);
      --shadow-md: 0 0.5rem 1rem rgba(0,0,0,0.08);
      --transition: all 0.2s ease;
    }

    .notification-history-container {
      background: linear-gradient(135deg, #f5f7fa 0%, #eef2f7 100%);
      min-height: calc(100vh - 75px);
    }

    /* --- En-tête --- */
    .history-header {
      background: white;
      border-radius: 20px;
      padding: 1.5rem 2rem;
      box-shadow: var(--shadow-md);
      border: 1px solid rgba(0,0,0,0.03);
    }
    .page-title {
      font-weight: 700;
      background: linear-gradient(135deg, var(--primary), var(--primary-light));
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
      display: inline-flex;
      align-items: center;
    }
    .title {
      font-weight: 700;
      background: linear-gradient(135deg, var(--primary), var(--primary-light));
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
      display: inline-flex;
      align-items: center;
    }
    .text-gradient {
      background: linear-gradient(135deg, var(--primary), var(--primary-light));
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
      font-size: 1.8rem;
    }
    .btn-refresh {
      background: white;
      border: 1px solid var(--gray-300);
      border-radius: 40px;
      padding: 0.5rem 1.2rem;
      font-weight: 500;
      color: var(--gray-800);
      transition: var(--transition);
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
    }
    .btn-refresh:hover:not(:disabled) {
      background: var(--gray-100);
      border-color: var(--primary);
      color: var(--primary);
      transform: translateY(-1px);
    }
    .btn-refresh:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .spinning {
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }

    /* --- Filtres card --- */
    .filters-card {
      background: white;
      border-radius: 20px;
      padding: 1.5rem;
      box-shadow: var(--shadow-sm);
      border: 1px solid var(--gray-200);
    }
    .search-wrapper {
      position: relative;
    }
    .search-wrapper i {
      position: absolute;
      left: 12px;
      top: 50%;
      transform: translateY(-50%);
      color: var(--gray-600);
      font-size: 1rem;
      pointer-events: none;
    }
    .search-wrapper input {
      padding-left: 2.5rem;
      border-radius: 12px;
      border: 1px solid var(--gray-300);
      transition: var(--transition);
    }
    .search-wrapper input:focus {
      border-color: var(--primary);
      box-shadow: 0 0 0 0.2rem rgba(222,81,26,0.15);
    }
    .date-range-wrapper {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      background: white;
      border: 1px solid var(--gray-300);
      border-radius: 12px;
      padding: 0 0.5rem;
    }
    .date-range-wrapper i {
      color: var(--gray-600);
    }
    .date-range-wrapper input {
      border: none;
      padding: 0.5rem 0;
      flex: 1;
    }
    .date-range-wrapper input:focus {
      outline: none;
    }
    .date-range-wrapper .separator {
      color: var(--gray-600);
    }
    .form-select {
      border-radius: 12px;
      border: 1px solid var(--gray-300);
      cursor: pointer;
      background-color: white;
    }
    .btn-clear {
      background: none;
      border: none;
      color: var(--danger);
      font-weight: 500;
      padding: 0.5rem 1rem;
      border-radius: 30px;
      transition: var(--transition);
    }
    .btn-clear:hover {
      background: rgba(220,53,69,0.1);
    }

    /* --- Notifications table --- */
    .notifications-card {
      background: white;
      border-radius: 20px;
      overflow: hidden;
      box-shadow: var(--shadow-md);
      border: 1px solid var(--gray-200);
    }
    .notifications-table {
  width: 100%;
  border-collapse: collapse;
  border-spacing: 0;
  table-layout: fixed;
}

.notifications-table thead th {
  background: var(--gray-100);
  padding: 1rem 1.2rem;
  font-weight: 600;
  font-size: 0.85rem;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--gray-600);
  border-bottom: 2px solid var(--gray-300);
  text-align: left;
}

.notifications-table tbody tr {
  transition: var(--transition);
}

.notifications-table tbody tr:hover {
  background: rgba(222,81,26,0.02);
}

.notifications-table tbody tr.unread {
  background: linear-gradient(90deg, #fff8f5 0%, #ffffff 100%);
}

.notifications-table td {
  padding: 1.2rem;
  vertical-align: top;
  border-bottom: 1px solid var(--gray-200);
  position: relative;
}

/* Barre orange pour notification non lue */
.notifications-table tbody tr.unread td:first-child::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 4px;
  background: linear-gradient(135deg, var(--primary), var(--primary-light));
  border-radius: 0 4px 4px 0;
}

/* Alignement correct des colonnes */
.notifications-table th,
.notifications-table td {
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Largeurs fixes plus stables */
.notifications-table th:nth-child(1),
.notifications-table td:nth-child(1) {
  width: 100px;
}

.notifications-table th:nth-child(3),
.notifications-table td:nth-child(3) {
  width: 200px;
}

.notifications-table th:nth-child(4),
.notifications-table td:nth-child(4) {
  width: 130px;
}

.notifications-table th:nth-child(5),
.notifications-table td:nth-child(5) {
  width: 100px;
}

    /* Icône circulaire */
    .icon-circle {
      width: 40px;
      height: 40px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--gray-100);
      border-radius: 12px;
      color: var(--gray-600);
      transition: var(--transition);
    }
    .icon-circle i {
      font-size: 1.3rem;
    }
    .unread-icon {
      background: rgba(222,81,26,0.15);
      color: var(--primary);
    }
.icon-circle::before {
  content: none !important;
  display: none;
}
    /* Contenu notification */
    .notification-title {
      font-weight: 700;
      font-size: 1rem;
      color: var(--gray-800);
      margin-bottom: 0.35rem;
    }
    .notification-message {
      font-size: 0.85rem;
      color: var(--gray-600);
      line-height: 1.4;
      margin-bottom: 0.6rem;
    }
    .notification-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-top: 0.5rem;
    }
    .meta-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      background: var(--gray-100);
      padding: 0.2rem 0.6rem;
      border-radius: 20px;
      font-size: 0.7rem;
      color: var(--gray-700);
    }
    .meta-badge i {
      font-size: 0.7rem;
    }
    .budget-negative {
      background: rgba(220,53,69,0.1);
      color: var(--danger);
    }

    /* Détails note */
    .expense-details {
      display: flex;
      flex-direction: column;
      gap: 0.3rem;
    }
    .note-link {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      font-size: 0.85rem;
      font-weight: 500;
      color: var(--primary);
      cursor: pointer;
      text-decoration: none;
      transition: var(--transition);
    }
    .note-link:hover {
      color: var(--primary-dark);
      text-decoration: underline;
    }
    .expense-amount {
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--success);
      background: rgba(40,167,69,0.1);
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      padding: 0.2rem 0.6rem;
      border-radius: 20px;
      width: fit-content;
    }

    /* Date */
    .notification-date {
      font-weight: 500;
      font-size: 0.85rem;
      color: var(--gray-800);
    }
    .notification-timeago {
      font-size: 0.7rem;
      color: var(--gray-600);
      margin-top: 0.2rem;
    }

    /* Actions */
    .action-buttons {
      display: flex;
      gap: 0.5rem;
    }
    .btn-action {
      width: 32px;
      height: 32px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 10px;
      border: none;
      background: transparent;
      transition: var(--transition);
      cursor: pointer;
    }
    .btn-read {
      color: var(--success);
    }
    .btn-read:hover {
      background: rgba(40,167,69,0.1);
      transform: scale(1.05);
    }
    .btn-delete {
      color: var(--danger);
    }
    .btn-delete:hover {
      background: rgba(220,53,69,0.1);
      transform: scale(1.05);
    }

    /* Pagination */
    .pagination-wrapper {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 1rem 1.5rem;
      background: white;
      border-top: 1px solid var(--gray-200);
      flex-wrap: wrap;
      gap: 1rem;
    }
    .pagination-info {
      font-size: 0.85rem;
      color: var(--gray-600);
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .pagination-controls {
      display: flex;
      align-items: center;
      gap: 1rem;
    }
    .pagination {
      margin: 0;
      gap: 0.2rem;
    }
    .page-item .page-link {
      border-radius: 8px;
      border: 1px solid var(--gray-300);
      padding: 0.4rem 0.8rem;
      color: var(--gray-800);
      transition: var(--transition);
      cursor: pointer;
    }
    .page-item.active .page-link {
      background: var(--primary);
      border-color: var(--primary);
      color: white;
    }
    .page-item.disabled .page-link {
      cursor: not-allowed;
      opacity: 0.5;
    }
    .page-item:not(.disabled):not(.active) .page-link:hover {
      background: var(--gray-100);
      border-color: var(--primary);
      color: var(--primary);
      transform: translateY(-1px);
    }
    .page-size-select {
      width: auto;
      border-radius: 30px;
      font-size: 0.8rem;
      padding: 0.3rem 1rem;
    }

    /* Empty state */
    .empty-state {
      text-align: center;
      padding: 4rem 2rem;
      background: white;
      border-radius: 20px;
      box-shadow: var(--shadow-sm);
    }
    .empty-icon {
      font-size: 4rem;
      color: var(--gray-400);
      margin-bottom: 1rem;
    }
    .empty-state h5 {
      font-size: 1.25rem;
      margin-bottom: 0.5rem;
      color: var(--gray-800);
    }

    /* Responsive */
    @media (max-width: 992px) {
      .notifications-table thead th:nth-child(3),
      .notifications-table tbody td:nth-child(3) {
        display: none;
      }
      .pagination-wrapper {
        flex-direction: column;
        align-items: flex-start;
      }
    }
    @media (max-width: 768px) {
      .history-header {
        padding: 1rem;
      }
      .page-title {
        font-size: 1.3rem;
      }
      .notifications-table thead th:nth-child(4),
      .notifications-table tbody td:nth-child(4) {
        display: none;
      }
    }
      
  `]
})
export class AdminNotificationHistoryComponent implements OnInit, OnDestroy {
  notificationV2 = inject(NotificationServiceV2);
  private router = inject(Router);
  private currencyService = inject(CurrencyService);
  private authService = inject(AuthService);

  notifications: NotificationV2[] = [];
  filteredNotifications: NotificationV2[] = [];
  paginatedNotifications: NotificationV2[] = [];

  loading = false;
  error: string | null = null;

  searchTerm = '';
  filterReadStatus: 'ALL' | 'READ' | 'UNREAD' = 'ALL';
  dateStart: string | null = null;
  dateEnd: string | null = null;

  currentPage = 1;
  pageSize = 10;
  totalPages = 1;

  private subscription: Subscription | null = null;

  ngOnInit(): void {
    this.loadNotifications();
    this.subscription = this.notificationV2.newNotification$.subscribe(notif => {
      this.notifications = [notif, ...this.notifications];
      this.applyFilters();
    });
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  loadNotifications(): void {
    this.loading = true;
    this.error = null;
    this.notificationV2.getUserNotifications(200).subscribe({
      next: (list) => {
        this.notifications = list;
        this.applyFilters();
        this.loading = false;
      },
      error: (err) => {
        console.error('Erreur chargement notifications', err);
        this.error = 'Impossible de charger les notifications';
        this.loading = false;
      }
    });
  }

  reload(): void {
    this.loadNotifications();
  }

  applyFilters(): void {
    let filtered = [...this.notifications];

    if (this.filterReadStatus === 'READ') {
      filtered = filtered.filter(n => n.read === true);
    } else if (this.filterReadStatus === 'UNREAD') {
      filtered = filtered.filter(n => n.read === false);
    }

    if (this.searchTerm.trim()) {
      const term = this.searchTerm.toLowerCase();
      filtered = filtered.filter(n =>
        n.title.toLowerCase().includes(term) ||
        n.message.toLowerCase().includes(term) ||
        (n.data?.expenseId?.toString() || '').includes(term)
      );
    }

    if (this.dateStart) {
      const start = new Date(this.dateStart);
      start.setHours(0,0,0,0);
      filtered = filtered.filter(n => new Date(n.createdAt) >= start);
    }
    if (this.dateEnd) {
      const end = new Date(this.dateEnd);
      end.setHours(23,59,59,999);
      filtered = filtered.filter(n => new Date(n.createdAt) <= end);
    }

    this.filteredNotifications = filtered;
    this.resetPagination();
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.filterReadStatus = 'ALL';
    this.dateStart = null;
    this.dateEnd = null;
    this.applyFilters();
  }

  hasActiveFilters(): boolean {
    return !!this.searchTerm || this.filterReadStatus !== 'ALL' || !!this.dateStart || !!this.dateEnd;
  }

  resetPagination(): void {
    this.currentPage = 1;
    this.totalPages = Math.ceil(this.filteredNotifications.length / this.pageSize);
    this.updatePaginatedList();
  }

  updatePaginatedList(): void {
    const start = (this.currentPage - 1) * this.pageSize;
    const end = start + this.pageSize;
    this.paginatedNotifications = this.filteredNotifications.slice(start, end);
  }

  changePage(page: number): void {
    if (page < 1 || page > this.totalPages) return;
    this.currentPage = page;
    this.updatePaginatedList();
  }

  markAsRead(id: string, event: Event): void {
    event.stopPropagation();
    this.notificationV2.markAsRead(id).subscribe({
      next: () => {
        const notif = this.notifications.find(n => n.id === id);
        if (notif) notif.read = true;
        this.applyFilters();
      }
    });
  }

  deleteNotification(id: string, event: Event): void {
    event.stopPropagation();
    if (confirm('Supprimer définitivement cette notification ?')) {
      this.notificationV2.deleteNotification(id).subscribe({
        next: () => {
          this.notifications = this.notifications.filter(n => n.id !== id);
          this.applyFilters();
        }
      });
    }
  }

  viewExpense(event: Event, expenseId: number, notificationType?: string): void {
    event.stopPropagation();
    if (notificationType === 'EXPENSE_REJECTED') {
      this.router.navigate(['/dashboard/archive'], { queryParams: { highlight: expenseId } });
    } else {
      this.router.navigate(['/dashboard/validated-notes'], { queryParams: { highlight: expenseId } });
    }
  }

  getExpenseId(notif: NotificationV2): number | null {
    return notif.data?.expenseId || null;
  }

  getProjectName(notif: NotificationV2): string | null {
    return notif.data?.projectName || null;
  }

  getRemainingBudget(notif: NotificationV2): number | null {
    return notif.data?.remainingBudget ?? null;
  }

  private getAmountAndCurrency(notif: NotificationV2): { amount: number; currency: string } | null {
    if (notif.data?.amount != null) {
      let currency = notif.data?.currency;
      if (!currency) {
        const match = notif.message.match(/\b([A-Z]{3})\b/);
        currency = match ? match[1] : 'EUR';
      }
      return { amount: notif.data.amount, currency };
    }
    const match = notif.message.match(/(\d+(?:[.,]\d+)?)\s*([A-Z]{3})/);
    if (match) {
      const amount = parseFloat(match[1].replace(',', '.'));
      return { amount, currency: match[2] };
    }
    return null;
  }

  getFormattedExpenseAmount(notif: NotificationV2): string {
    const info = this.getAmountAndCurrency(notif);
    if (!info) return '—';
    const converted = this.currencyService.convertAmount(info.amount, info.currency, this.currencyService.getCurrentCurrency().code);
    return this.currencyService.formatAmount(converted);
  }

  getFormattedRemainingBudget(notif: NotificationV2): string {
    const budget = notif.data?.remainingBudget;
    if (budget == null) return '—';
    const currency = notif.data?.budgetCurrency || 'EUR';
    const converted = this.currencyService.convertAmount(budget, currency, this.currencyService.getCurrentCurrency().code);
    return this.currencyService.formatAmount(converted);
  }

  formatMessage(message: string, notif: NotificationV2): string {
    const info = this.getAmountAndCurrency(notif);
    if (!info) return message;
    const converted = this.currencyService.convertAmount(info.amount, info.currency, this.currencyService.getCurrentCurrency().code);
    const formatted = this.currencyService.formatAmount(converted);
    return message.replace(/(\d+(?:[.,]\d+)?)\s*[A-Z]{3}/, formatted);
  }
}