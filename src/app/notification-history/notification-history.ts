/* import { Component, inject, OnInit, OnDestroy } from '@angular/core';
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
} */




import { Component, inject, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { NotificationServiceV2, NotificationV2 } from '../../services/notification-v2.service';
import { AuthService } from '../../services/auth.service';
import { CurrencyService } from '../../services/currency.service';
import { NotificationBellComponent } from '../notification-bell/notification-bell';
import { NgScrollbarModule } from 'ngx-scrollbar';

@Component({
  selector: 'app-notification-history',
  standalone: true,
  imports: [CommonModule, RouterModule, NotificationBellComponent, NgScrollbarModule],
  template: `
    <!-- ===== HEADER CONDITIONNEL SELON LE RÔLE ===== -->

    <!-- HEADER EMPLOYÉ -->
    <header *ngIf="userRole === 'EMPLOYEE'" id="header" class="header d-flex align-items-center fixed-top bg-white shadow-sm">
      <div class="header-container container-fluid container-xl position-relative d-flex align-items-center justify-content-between py-2">
        
        <!-- Logo -->
        <a [routerLink]="['/']" class="logo d-flex align-items-center me-auto me-xl-0 text-decoration-none">
          <h1 class="sitename mb-0" style="color: #de511a; font-size: 1.5rem;"><b>Coral-io</b></h1>
        </a>

        <!-- Navigation Employé -->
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

        <!-- User Profile & Notifications (Employé) -->
        <div class="user-profile d-flex align-items-center gap-3">
          <app-notification-bell></app-notification-bell>

          <!-- User Profile Dropdown (Employé avec devise) -->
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
              
              <!-- CURRENCY SELECTOR SECTION -->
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
                <a class="dropdown-item d-flex align-items-center" [routerLink]="getProfileRoute()">
                  <i class="feather icon-user me-2"></i> Mon profil
                </a>
              </li>
              <li>
                <a class="dropdown-item d-flex align-items-center" [routerLink]="getSettingsRoute()">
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

    <!-- HEADER MANAGER -->
    <header *ngIf="userRole === 'MANAGER'" class="header fixed-top border-bottom shadow-sm" 
            style="z-index: 1030; height: 75px; 
                   background: linear-gradient(90deg, #ff5a2d 0%, #fcc58b 100%);">
      <div class="container-fluid px-3">
        <div class="d-flex align-items-center justify-content-between" style="height: 100%;">
          
          <!-- Left: Logo -->
          <div class="d-flex align-items-center">
            <a routerLink="/" class="text-decoration-none">
              <h5 class="mb-0 fw-bold" style="color: #fff; font-size: 1.4rem;">
                Coral-io
              </h5>
            </a>
          </div>

          <!-- Right: User Menu avec sélecteur de devise -->
          <div class="d-flex align-items-center">
                  <app-notification-bell></app-notification-bell>

            <!-- CURRENCY SELECTOR avec icône Bootstrap -->
            <div class="dropdown me-3">
              <button class="btn btn-link text-white p-0 d-flex align-items-center" type="button" 
                      data-bs-toggle="dropdown" aria-expanded="false">
                <div class="bg-primary-soft rounded-circle p-2 me-1 d-flex align-items-center justify-content-center" 
                     style="width: 30px; height: 30px; background-color: rgba(255,255,255,0.2);">
                  <i class="bi bi-currency-exchange" style="font-size: 1rem;"></i>
                </div>
                <span class="d-none d-md-inline fw-medium" style="font-size: 0.9rem;">{{ currentCurrency?.code || 'TND' }}</span>
                <i class="bi bi-chevron-down ms-1 small"></i>
              </button>
              <ul class="dropdown-menu dropdown-menu-end shadow border-0 p-2" style="min-width: 200px;">
                <li class="dropdown-header text-muted small fw-bold px-3">Devise préférée</li>
                <li *ngFor="let currency of currencies" class="mb-1">
                  <a class="dropdown-item d-flex align-items-center justify-content-between rounded px-3 py-2" 
                     (click)="changeCurrency(currency.code)" 
                     [class.active]="currency.code === currentCurrency?.code"
                     style="cursor: pointer;">
                    <div class="d-flex align-items-center">
                      <span class="me-2 fw-bold" style="width: 30px;">{{ currency.symbol }}</span>
                      <span>{{ currency.name }}</span>
                    </div>
                    <span class="badge" 
                          [ngClass]="currency.code === currentCurrency?.code ? 'bg-primary' : 'bg-light text-dark'">
                      {{ currency.code }}
                    </span>
                  </a>
                </li>
              </ul>
            </div>
            
            <!-- User Menu Manager -->
            <div class="dropdown me-3">
              <button class="btn btn-link text-white p-0 d-flex align-items-center" type="button" 
                      data-bs-toggle="dropdown" aria-expanded="false">
                <div class="bg-primary-soft rounded-circle p-2 me-2" style="width: 30px; height: 30px; background-color: rgba(255,255,255,0.2);">
                  <i class="feather icon-user" style="font-size: 1rem;"></i>
                </div>
                <span class="d-none d-md-inline fw-medium" style="font-size: 0.9rem;">{{ employeeName || 'Manager' }}</span>
                <i class="feather icon-chevron-down ms-1 small"></i>
              </button>
              <ul class="dropdown-menu dropdown-menu-end shadow border-0">
                <li>
                  <a class="dropdown-item" [routerLink]="getProfileRoute()">
                    <i class="feather icon-user me-2"></i> Mon profil
                  </a>
                </li>
                <li><a class="dropdown-item" [routerLink]="getSettingsRoute()"><i class="feather icon-settings me-2"></i> Paramètres</a></li>
                <li><hr class="dropdown-divider"></li>
                <li><a class="dropdown-item text-danger" (click)="logout()"><i class="feather icon-log-out me-2"></i> Déconnexion</a></li>
              </ul>
            </div>
            <button class="btn btn-outline-light btn-sm d-lg-none" (click)="logout()">
              <i class="feather icon-log-out"></i>
            </button>
          </div>
        </div>
      </div>
    </header>

    <!-- LAYOUT MANAGER AVEC SIDEBAR ET CONTENU -->
    <div *ngIf="userRole === 'MANAGER'" class="manager-layout">
      <!-- SIDEBAR -->
     <aside class="sidebar bg-white border-end border-light-subtle">
  <ng-scrollbar style="height: 100%;">
    <div class="navbar-content p-4">
      <ul class="nav flex-column mb-5">
        <!-- Group: Dashboard -->
        <li class="nav-item mb-2">
          <h6 class="nav-header text-uppercase text-muted small fw-bold mb-3">Dashboard</h6>
          <div class="nav-group ps-3">
            <a class="nav-link rounded-3 py-3 mb-2 d-flex align-items-center" routerLink="/manager-home" routerLinkActive="active">
              <i class="feather icon-home me-3 text-primary"></i><span>Accueil</span>
            </a>
            <a class="nav-link rounded-3 py-3 d-flex align-items-center" routerLink="/expense-notes" routerLinkActive="active">
              <i class="feather icon-file-text me-3 text-primary"></i><span>Les notes de frais</span>
            </a>
          </div>
        </li>

        <!-- ========== NOUVEAU GROUPE DOCUMENTATION ========== -->
        <li class="nav-item mb-4">
          <h6 class="nav-header text-uppercase text-muted small fw-bold mb-3">Documentation</h6>
          <div class="nav-group ps-3">
            <a class="nav-link rounded-3 py-3 mb-2 d-flex align-items-center" [routerLink]="['/manager-rules']">
              <i class="feather icon-info me-3 text-info"></i><span>Règles de remboursement</span>
            </a>
            <!-- Optionnel : Contact (comme dans l'original) -->
            <!-- <a class="nav-link rounded-3 py-3 d-flex align-items-center" href="#contact">
              <i class="feather icon-mail me-3 text-info"></i><span>Contact</span>
            </a> -->
          </div>
        </li>

        <!-- Group: Mon Compte -->
        <li class="nav-item mb-4">
          <h6 class="nav-header text-uppercase text-muted small fw-bold mb-3">Mon Compte</h6>
          <div class="nav-group ps-3">
            <a class="nav-link rounded-3 py-3 mb-2 d-flex align-items-center" [routerLink]="getProfileRoute()">
              <i class="feather icon-user me-3 text-primary"></i><span>Mon Profil</span>
            </a>
            <a class="nav-link rounded-3 py-3 d-flex align-items-center" [routerLink]="getSettingsRoute()">
              <i class="feather icon-settings me-3 text-primary"></i><span>Paramètres</span>
            </a>
          </div>
        </li>

        <!-- Support direct -->
        <li class="nav-item mb-5">
          <a class="nav-link rounded-3 py-3 d-flex align-items-center" href="https://codedthemes.support-hub.io/" target="_blank">
            <i class="feather icon-sunset me-3" style="color: #de511a;"></i>
            <span>Support</span>
            <i class="feather icon-external-link ms-auto text-muted small"></i>
          </a>
        </li>
      </ul>

      <!-- Support Card -->
      <div class="support-card bg-gradient-primary rounded-4 p-4 text-white text-center mb-4">
        <i class="feather icon-sunset fw-bold mb-3" style="font-size: 2rem;"></i>
        <h6 class="fw-semibold mb-2">Besoin d'aide ?</h6>
        <p class="small opacity-75 mb-3">Notre équipe support est disponible pour vous assister</p>
        <a href="https://codedthemes.support-hub.io/" target="_blank" class="btn btn-light btn-sm fw-semibold" style="color: #de511a;">
          Contacter le support
        </a>
      </div>

      <!-- Version -->
      <div class="version text-center">
        <span class="badge bg-light text-muted fw-normal px-3 py-2">Gestion des notes de frais</span>
      </div>
    </div>
  </ng-scrollbar>
</aside>
      <!-- MAIN CONTENT - TOUT LE CONTENU DE LA PAGE NOTIFICATION HISTORY -->
      <main class="main-content">
        <div class="container-lg py-5">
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
    </div>

    <!-- LAYOUT EMPLOYÉ (sans sidebar) -->
    <div *ngIf="userRole === 'EMPLOYEE'" class="employee-layout">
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
      
    </div>


    <!-- ===== GLOBAL LOGOUT POPUP ===== -->
    <div class="logout-overlay" *ngIf="ui.showLogoutConfirm">
      <div class="logout-popup">
        <p>Voulez-vous vraiment vous déconnecter ?</p>
        <div class="popup-actions">
          <button class="ghost" (click)="cancelLogout()">Annuler</button>
          <button (click)="confirmLogout()">Oui</button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    /* ===== VARIABLES ===== */
    $primary-color: #de511a;
    $sidebar-width: 280px;
    $header-height: 75px;

    /* ===== LAYOUT MANAGER ===== */
     .manager-layout {
    display: flex;
    min-height: 100vh;
    margin-top: $header-height;
    
    .sidebar {
      width: $sidebar-width;
      position: fixed;
      left: 0;
      top: $header-height;
      height: calc(100vh - #{$header-height});
      overflow-y: auto;
      z-index: 1020;
      box-shadow: 2px 0 8px rgba(0,0,0,0.04);
      background: white;
      
      @media (max-width: 992px) {
        display: none;
      }
    }
    
    .main-content {
      flex: 1;
      margin-left: $sidebar-width;
      width: calc(100% - #{$sidebar-width});
      min-height: calc(100vh - #{$header-height});
      background: linear-gradient(135deg, #f8fafc 0%, #eef2f7 100%);
      padding: 2rem;
      
      @media (max-width: 992px) {
        margin-left: 0;
        width: 100%;
      }
    }
  }

  /* ===== SIDEBAR STYLES (identiques au dashboard) ===== */
  .sidebar {
    .navbar-content {
      padding: 1.5rem;
    }
    
    .nav-header {
      font-size: 0.7rem;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #6c757d;
      margin-bottom: 0.75rem;
      padding-left: 1rem;
    }
    
    .nav-group {
      margin-bottom: 0.5rem;
    }
    
    .nav-link {
      color: #4a5568;
      transition: all 0.2s ease;
      padding: 0.75rem 1rem;
      border-radius: 8px;
      font-size: 0.9rem;
      
      &:hover:not(.active) {
        background-color: #f7fafc;
        color: #2d3748;
      }
      
      &.active {
        background: linear-gradient(135deg, rgba(222, 81, 26, 0.1) 0%, rgba(255, 89, 12, 0.1) 100%);
        color: $primary-color !important;
        border: 1px solid rgba(222, 81, 26, 0.2);
      }
      
      i {
        width: 20px;
        text-align: center;
        margin-right: 0.75rem;
      }
    }
    
    .support-card {
      background: linear-gradient(135deg, #ee7943 0%, #ff590c 100%);
      border-radius: 16px;
      padding: 1.5rem;
      color: white;
      margin-top: 2rem;
      
      .btn-light {
        color: $primary-color;
        transition: all 0.2s ease;
        
        &:hover {
          transform: translateY(-2px);
          box-shadow: 0 5px 15px rgba(0,0,0,0.1);
        }
      }
      
      i {
        font-size: 2rem;
        opacity: 0.9;
      }
    }
    
    .version {
      margin-top: 1.5rem;
      
      .badge {
        background: #f8f9fa;
        color: #6c757d;
        padding: 0.5rem 1rem;
        border-radius: 20px;
        font-size: 0.75rem;
      }
    }
  }


    /* ===== LAYOUT EMPLOYÉ ===== */
    .employee-layout {
      .main-content {
        margin-top: $header-height;
        min-height: calc(100vh - #{$header-height});
        background: linear-gradient(135deg, #f8fafc 0%, #eef2f7 100%);
        padding: 2rem;
      }
    }

    /* ===== SIDEBAR STYLES ===== */
    .sidebar {
      .navbar-content {
        padding: 1.5rem;
      }
      
      .nav-header {
        font-size: 0.7rem;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: #6c757d;
        margin-bottom: 0.75rem;
        padding-left: 1rem;
      }
      
      .nav-group {
        margin-bottom: 0.5rem;
      }
      
      .nav-link {
        color: #4a5568;
        transition: all 0.2s ease;
        padding: 0.75rem 1rem;
        border-radius: 8px;
        font-size: 0.9rem;
        
        &:hover:not(.active) {
          background-color: #f7fafc;
          color: #2d3748;
        }
        
        &.active {
          background: linear-gradient(135deg, rgba(222, 81, 26, 0.1) 0%, rgba(255, 89, 12, 0.1) 100%);
          color: $primary-color !important;
          border: 1px solid rgba(222, 81, 26, 0.2);
        }
        
        i {
          width: 20px;
          text-align: center;
          margin-right: 0.75rem;
        }
      }
      
      .support-card {
        background: linear-gradient(135deg, #ee7943 0%, #ff590c 100%);
        border-radius: 16px;
        padding: 1.5rem;
        color: white;
        margin-top: 2rem;
        
        .btn-light {
          color: $primary-color;
          transition: all 0.2s ease;
          
          &:hover {
            transform: translateY(-2px);
            box-shadow: 0 5px 15px rgba(0,0,0,0.1);
          }
        }
        
        i {
          font-size: 2rem;
          opacity: 0.9;
        }
      }
      
      .version {
        margin-top: 1.5rem;
        
        .badge {
          background: #f8f9fa;
          color: #6c757d;
          padding: 0.5rem 1rem;
          border-radius: 20px;
          font-size: 0.75rem;
        }
      }
    }

    /* ===== NOTIFICATION STYLES ===== */
    .notification-item.unread { 
      border-left: 4px solid #de511a; 
      background-color: #fffaf7; 
    }
    .notification-actions button { 
      opacity:0.6; 
      transition:opacity 0.2s; 
    }
    .notification-actions button:hover { 
      opacity:1; 
    }
    
    .bg-gradient-primary {
      background: linear-gradient(135deg, #de511a 0%, #f17815 100%);
    }
    .bg-primary-soft {
      background-color: rgba(255,255,255,0.2);
    }

    /* ===== LOGOUT POPUP ===== */
.logout-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background: rgba(0,0,0,0.5);
  display: flex;
  justify-content: center;
  align-items: flex-start;
  z-index: 99999;
  backdrop-filter: blur(4px);
}

.logout-popup {
  background: #ffffff;
  border-radius: 18px;
  padding: 24px 28px;
  width: 380px;
  max-width: 90%;
  box-shadow: 0 25px 50px rgba(0,0,0,0.18);
  animation: popupSlideDown 0.3s ease;
  text-align: center;
  margin-top: 100px;

  p {
    font-size: 1rem;
    margin-bottom: 20px;
    color: #2c3e50;
    font-weight: 500;
  }

  .popup-actions {
    display: flex;
    justify-content: center;
    gap: 10px;

    button {
      padding: 8px 20px;
      font-size: 0.85rem;
      border-radius: 30px;
      font-weight: 600;
      border: none;
      cursor: pointer;
      transition: all 0.3s ease;

      &.ghost {
        background: #f1f5f9;
        border: 1px solid #e2e8f0;
        color: #64748b;

        &:hover {
          background: #e2e8f0;
          transform: translateY(-1px);
        }
      }

      &:not(.ghost) {
        background: linear-gradient(135deg, #de511a, #f17815);
        color: white;

        &:hover {
          transform: translateY(-1px);
          box-shadow: 0 6px 12px rgba(222, 81, 26, 0.25);
        }
      }
    }
  }
}

/* Animation pour le popup */
@keyframes popupSlideDown {
  from {
    opacity: 0;
    transform: translateY(-20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* Responsive */
@media (max-width: 576px) {
  .logout-popup {
    padding: 18px;
    margin-top: 70px;

    .popup-actions {
      flex-direction: column;

      button {
        width: 100%;
      }
    }
  }
}
/* Animation pour le popup */
@keyframes popupSlideDown {
  from {
    opacity: 0;
    transform: translateY(-20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* Responsive */
@media (max-width: 576px) {
  .logout-popup {
    padding: 18px;
    margin-top: 70px;

    .popup-actions {
      flex-direction: column;

      button {
        width: 100%;
      }
    }
  }
}

@keyframes popupFade {
  from { opacity: 0; transform: translateY(-5px); }
  to { opacity: 1; transform: translateY(0); }
}

.modal {
  background: rgba(0, 0, 0, 0.6);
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
  userRole: string = 'EMPLOYEE';
  currencies: any[] = [];
  currentCurrency: any = null;

  private subscription: Subscription | null = null;
ui = { 
    showLogoutConfirm: false 
  };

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
    // Au lieu de getUserProfile(), utilisez getFullName() comme dans rules
    this.employeeName = this.authService.getFullName() || 'Utilisateur';

    // Récupérer le rôle
    if (this.authService.isAdmin()) {
      this.userRole = 'ADMIN';
    } else if (this.authService.hasRole('MANAGER')) {
      this.userRole = 'MANAGER';
    } else {
      this.userRole = 'EMPLOYEE';
    }
  }

  loadCurrencies(): void {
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

  getProfileRoute(): string[] {
    switch (this.userRole) {
      case 'MANAGER': return ['/manager-profile'];
      case 'ADMIN': return ['/admin/profile'];
      default: return ['/employee-profile'];
    }
  }

  getSettingsRoute(): string[] {
    switch (this.userRole) {
      case 'MANAGER': return ['/manager/settings'];
      case 'ADMIN': return ['/admin/settings'];
      default: return ['/employee/settings'];
    }
  }
logout(): void {
    this.ui.showLogoutConfirm = true;
  }

  // ✅ AJOUTER la méthode cancelLogout
  cancelLogout(): void {
    this.ui.showLogoutConfirm = false;
  }

  // ✅ MODIFIER la méthode confirmLogout (si elle existe déjà, sinon l'ajouter)
  async confirmLogout(): Promise<void> {
    this.ui.showLogoutConfirm = false;
    await this.authService.logout();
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