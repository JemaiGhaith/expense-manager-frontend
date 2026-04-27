import { Component, inject, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { NotificationServiceV2, NotificationV2 } from '../../services/notification-v2.service';
import { AuthService } from '../../services/auth.service';
import { CurrencyService } from '../../services/currency.service';
import { NotificationBellComponent } from '../notification-bell/notification-bell';

@Component({
  selector: 'app-notification-history',
  standalone: true,
  imports: [CommonModule, RouterModule, NotificationBellComponent],
  template: `
    <!-- ===== HEADER WITH USER PROFILE ===== -->
    <header id="header" class="header d-flex align-items-center fixed-top bg-white shadow-sm">
      <div class="header-container container-fluid container-xl position-relative d-flex align-items-center justify-content-between py-2">
        
        <!-- Logo -->
        <a [routerLink]="['/']" class="logo d-flex align-items-center me-auto me-xl-0 text-decoration-none">
          <h1 class="sitename mb-0" style="color: #de511a; font-size: 1.5rem;"><b>Coral-io</b></h1>
        </a>

        <!-- Navigation -->
        <nav id="navmenu" class="navmenu">
          <ul>
            <li><a [routerLink]="['/employee-home']">Accueil</a></li>
            <li><a [routerLink]="['/Myexpense-notes']">Mes notes de frais</a></li>
            <li><a [routerLink]="['/add-note']">Ajouter une note de frais</a></li>
            <li><a [routerLink]="['/my-projects']">Mes projets</a></li>
            <li><a [routerLink]="['/rules']">Règles de remboursement</a></li>
            <li><a href="#contact">Contact</a></li>
          </ul>
          <i class="mobile-nav-toggle d-xl-none bi bi-list"></i>
        </nav>

        <!-- User Profile & Notifications -->
        <div class="user-profile d-flex align-items-center gap-3">
          <app-notification-bell></app-notification-bell>

          <!-- User Profile Dropdown (WITH CURRENCY SELECTOR) -->
          <div class="dropdown">
            <button class="btn btn-link text-dark p-0 d-flex align-items-center gap-2 text-decoration-none" 
                    type="button" id="userDropdown" data-bs-toggle="dropdown" aria-expanded="false">
              <div class="avatar position-relative">
                <div class="avatar-img bg-gradient-primary rounded-circle d-flex align-items-center justify-content-center"
                     style="width: 40px; height: 40px; background: linear-gradient(135deg, #de511a 0%, #fcc58b 100%);">
                  <span class="text-white fw-semibold">{{ getInitials() }}</span>
                </div>
                <span class="position-absolute bottom-0 end-0 bg-success rounded-circle border border-2 border-white"
                      style="width: 10px; height: 10px;"></span>
              </div>
              <div class="user-info d-none d-md-block text-start">
                <div class="fw-semibold" style="font-size: 0.9rem;">{{ employeeName }}</div>
                <div class="d-flex align-items-center gap-1">
                  <small class="text-muted" style="font-size: 0.7rem;">{{ currentCurrency?.code || 'TND' }} {{ currentCurrency?.symbol || 'DT' }}</small>
                </div>
              </div>
              <i class="feather icon-chevron-down small"></i>
            </button>
            <ul class="dropdown-menu dropdown-menu-end shadow-lg border-0" aria-labelledby="userDropdown" style="min-width: 240px;">
              <li class="dropdown-header bg-light py-3 px-4">
                <div class="d-flex align-items-center">
                  <div class="me-3">
                    <div class="avatar-img bg-gradient-primary rounded-circle d-flex align-items-center justify-content-center"
                         style="width: 48px; height: 48px;">
                      <span class="text-white fw-semibold fs-5">{{ getInitials() }}</span>
                    </div>
                  </div>
                  <div>
                    <h6 class="mb-0 fw-semibold">{{ employeeName }}</h6>
                    <small class="text-muted">Employé</small>
                  </div>
                </div>
              </li>
              <li><hr class="dropdown-divider"></li>
              
              <!-- CURRENCY SELECTOR SECTION - INSIDE PROFILE DROPDOWN -->
              <li class="px-3 py-2">
                <h6 class="dropdown-header text-muted text-uppercase fw-bold small px-0 mb-2">Devise préférée</h6>
                <div class="currency-list">
                  <div *ngFor="let currency of currencies" class="mb-1">
                    <a class="dropdown-item d-flex align-items-center justify-content-between rounded" 
                       (click)="changeCurrency(currency.code)" 
                       [class.active]="currency.code === currentCurrency?.code"
                       style="cursor: pointer; padding: 0.5rem 0.75rem;">
                      <div class="d-flex align-items-center">
                        <span class="me-2 fw-bold" style="width: 30px;">{{ currency.symbol }}</span>
                        <span>{{ currency.name }}</span>
                      </div>
                      <span class="badge" 
                            [ngClass]="currency.code === currentCurrency?.code ? 'bg-primary' : 'bg-light text-dark'">
                        {{ currency.code }}
                      </span>
                    </a>
                  </div>
                </div>
              </li>
              
              <li><hr class="dropdown-divider"></li>
              <li>
                <a class="dropdown-item d-flex align-items-center" routerLink="/employee-profile">
                  <i class="feather icon-user me-2"></i> Mon profil
                </a>
              </li>
              <li>
                <a class="dropdown-item d-flex align-items-center" href="#">
                  <i class="feather icon-settings me-2"></i> Paramètres
                </a>
              </li>
              <li>
                <a class="dropdown-item d-flex align-items-center" [routerLink]="['/rules']">
                  <i class="feather icon-info me-2"></i> Règles de remboursement
                </a>
              </li>
              <li><hr class="dropdown-divider"></li>
              <li>
                <a class="dropdown-item d-flex align-items-center text-danger" (click)="logout()">
                  <i class="feather icon-log-out me-2"></i> Déconnexion
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </header>
<br><br>
    <!-- ===== MAIN CONTENT ===== -->
    <main class="main-content" style="margin-top: 80px;">
      <div class="container mt-4">
        <div class="d-flex justify-content-between align-items-center mb-4">
          <h3><i class="bi bi-bell-fill me-2" style="color:#de511a"></i>Historique des notifications</h3>
          <button class="btn btn-outline-secondary" (click)="goBack()"><i class="bi bi-arrow-left"></i> Retour</button>
        </div>

        <div *ngIf="loading" class="text-center py-5"><div class="spinner-border text-primary"></div></div>

        <div *ngIf="!loading && notifications.length === 0" class="alert alert-info">
          <i class="bi bi-info-circle"></i> Aucune notification.
        </div>

        <div class="notification-list">
          <div *ngFor="let n of notifications" class="notification-item card mb-3" [class.unread]="!n.read">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-start">
                <div class="d-flex">
                  <div class="notification-icon me-3"><i [class]="notificationV2.getIcon(n)" style="font-size:1.5rem"></i></div>
                  <div>
                    <h5 class="card-title">{{ n.title }}</h5>
                    <p class="card-text text-muted">{{ formatMessage(n.message) }}</p>
                    <div *ngIf="getExpenseId(n)" class="small text-secondary">
                      <i class="bi bi-receipt"></i> Note #{{ getExpenseId(n) }}
                      <span *ngIf="getExpenseAmount(n)"> - {{ getExpenseAmount(n) | number:'1.2-2' }} €</span>
                    </div>
                    <div *ngIf="getProjectName(n)" class="small text-secondary"><i class="bi bi-folder"></i> Projet : {{ getProjectName(n) }}</div>
                    <div *ngIf="getRemainingBudget(n) !== null" class="small" [class.text-danger]="getRemainingBudget(n)! < 0">
                      <i class="bi bi-graph-down"></i> Budget restant : {{ getRemainingBudget(n) | number:'1.2-2' }} €
                    </div>
                    <div class="mt-2"><small class="text-muted"><i class="bi bi-clock"></i> {{ notificationV2.getTimeAgo(n.createdAt) }}</small></div>
                  </div>
                </div>
                <div class="notification-actions">
                  <button *ngIf="!n.read" class="btn btn-sm btn-outline-success me-1" (click)="markAsRead(n.id, $event)" title="Marquer comme lu"><i class="bi bi-check2"></i></button>
                  <button class="btn btn-sm btn-outline-danger" (click)="deleteNotification(n.id, $event)" title="Supprimer"><i class="bi bi-trash3"></i></button>
                </div>
              </div>
              <div *ngIf="getExpenseId(n)" class="mt-2">
                <button class="btn btn-sm btn-link text-decoration-none" (click)="viewExpense($event, getExpenseId(n)!)"><i class="bi bi-eye"></i> Voir la note</button>
              </div>
            </div>
          </div>
        </div>

        <div class="text-center mt-4" *ngIf="hasMore && !loading">
          <button class="btn btn-primary" (click)="loadMore()" [disabled]="loadingMore">
            <span *ngIf="!loadingMore">Charger plus</span>
            <span *ngIf="loadingMore" class="spinner-border spinner-border-sm"></span>
          </button>
        </div>
      </div>
    </main>
  `,
  styles: [`
    .notification-item.unread { border-left: 4px solid #de511a; background-color: #fffaf7; }
    .notification-actions button { opacity:0.6; transition:opacity 0.2s; }
    .notification-actions button:hover { opacity:1; }
    .main-content { margin-top: 80px; }
    .bg-gradient-primary {
      background: linear-gradient(135deg, #de511a 0%, #f17815 100%);
    }
  `]
})
export class NotificationHistoryComponent implements OnInit, OnDestroy {
  notificationV2 = inject(NotificationServiceV2);
  private router = inject(Router);
  private authService = inject(AuthService);
  private currencyService = inject(CurrencyService);

  notifications: NotificationV2[] = [];
  loading = false;
  loadingMore = false;
  currentLimit = 50;
  hasMore = true;

  // Propriétés pour le header
  employeeName: string = '';
  currencies: any[] = [];
  currentCurrency: any = null;

  private subscription: Subscription | null = null;

  async ngOnInit(): Promise<void> {
    await this.loadUserInfo();
    this.loadCurrencies();
    this.loadNotifications();
    this.subscription = this.notificationV2.newNotification$.subscribe(n => {
      this.notifications = [n, ...this.notifications];
    });
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  async loadUserInfo(): Promise<void> {
    try {
      const profile = await this.authService.getUserProfile();
      const firstName = (profile as any)?.firstName || '';
      const lastName = (profile as any)?.lastName || '';
      const username = (profile as any)?.username || '';
      if (firstName && lastName) {
        this.employeeName = `${firstName} ${lastName}`;
      } else if (username) {
        this.employeeName = username;
      } else {
        this.employeeName = 'Utilisateur';
      }
    } catch (error) {
      console.error('Erreur chargement profil', error);
      this.employeeName = 'Utilisateur';
    }
  }

  loadCurrencies(): void {
    // On suppose que getCurrencies retourne un tableau (pas un Observable)
    this.currencies = this.currencyService.getCurrencies();
    this.currentCurrency = this.currencyService.getCurrentCurrency();
  }

  getInitials(): string {
    if (!this.employeeName || this.employeeName === 'Utilisateur') return 'U';
    const parts = this.employeeName.trim().split(' ');
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  }

  changeCurrency(currencyCode: string): void {
    this.currencyService.setCurrentCurrency(currencyCode);
    this.currentCurrency = this.currencyService.getCurrentCurrency();
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  // --- Méthodes de gestion des notifications ---
  loadNotifications(): void {
    this.loading = true;
    this.notificationV2.getUserNotifications(this.currentLimit).subscribe({
      next: (list) => {
        this.notifications = list;
        this.hasMore = list.length === this.currentLimit;
        this.loading = false;
      },
      error: () => this.loading = false
    });
  }

  loadMore(): void {
    if (this.loadingMore) return;
    this.loadingMore = true;
    const nextLimit = this.currentLimit + 50;
    this.notificationV2.getUserNotifications(nextLimit).subscribe({
      next: (list) => {
        this.notifications = list;
        this.hasMore = list.length === nextLimit;
        this.currentLimit = nextLimit;
        this.loadingMore = false;
      },
      error: () => this.loadingMore = false
    });
  }

  markAsRead(id: string, event: Event): void {
    event.stopPropagation();
    this.notificationV2.markAsRead(id).subscribe(() => {
      this.notifications = this.notifications.map(n => n.id === id ? { ...n, read: true } : n);
    });
  }

  deleteNotification(id: string, event: Event): void {
    event.stopPropagation();
    if (confirm('Supprimer cette notification ?')) {
      this.notificationV2.deleteNotification(id).subscribe(() => {
        this.notifications = this.notifications.filter(n => n.id !== id);
      });
    }
  }

  viewExpense(event: Event, expenseId: number): void {
    event.stopPropagation();
    this.router.navigate(['/expense-notes'], { queryParams: { highlight: expenseId } });
  }

  getExpenseId(n: NotificationV2): number | null { return n.data?.expenseId || null; }
  getExpenseAmount(n: NotificationV2): number | null { return n.data?.amount || null; }
  getRemainingBudget(n: NotificationV2): number | null { return n.data?.remainingBudget || null; }
  getProjectName(n: NotificationV2): string | null { return n.data?.projectName || null; }
  formatMessage(message: string): string { return message.replace(/\d+\.\d{3,}/g, (num) => parseFloat(num).toFixed(2)); }
  goBack(): void { this.router.navigate(['/employee-home']); }
}