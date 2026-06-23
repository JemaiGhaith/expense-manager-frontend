// angular import
import { Component, inject, OnInit, OnDestroy } from '@angular/core';
import { animate, style, transition, trigger } from '@angular/animations';
import { Subscription } from 'rxjs';

// bootstrap import
import { NgbDropdownConfig } from '@ng-bootstrap/ng-bootstrap';

// project import
import { ChatUserListComponent } from './chat-user-list/chat-user-list.component';
import { ChatMsgComponent } from './chat-msg/chat-msg.component';
import { SharedModule } from '../../../../shared/shared.module';
import { AuthService } from '../../../../../../../services/auth.service';
import { UiStateService } from '../../../../../../../services/ui-state.service';
import { Currency, CurrencyService } from '../../../../../../../services/currency.service';
import { Router } from '@angular/router';
import { AdminNotificationBellComponent } from './admin-notification-bell/admin-notification-bell';
import { ChatPanelComponent } from './chat-panel/chat-panel';
import { ChatUnreadService } from '../../../../../../../services/ChatUnreadService';

@Component({
  selector: 'app-nav-right',
  imports: [SharedModule, ChatUserListComponent, ChatMsgComponent, AdminNotificationBellComponent, ChatPanelComponent],
  templateUrl: './nav-right.component.html',
  styleUrls: ['./nav-right.component.scss'],
  providers: [NgbDropdownConfig],
  animations: [
    trigger('slideInOutLeft', [
      transition(':enter', [style({ transform: 'translateX(100%)' }), animate('300ms ease-in', style({ transform: 'translateX(0%)' }))]),
      transition(':leave', [animate('300ms ease-in', style({ transform: 'translateX(100%)' }))])
    ]),
    trigger('slideInOutRight', [
      transition(':enter', [style({ transform: 'translateX(-100%)' }), animate('300ms ease-in', style({ transform: 'translateX(0%)' }))]),
      transition(':leave', [animate('300ms ease-in', style({ transform: 'translateX(-100%)' }))])
    ])
  ]
})
export class NavRightComponent implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private chatUnreadService = inject(ChatUnreadService);
  
  // public props
  visibleUserList: boolean;
  chatMessage: boolean;
  friendId!: number;
  showChatPanel = false;
  currencies: Currency[] = [];
  currentCurrency: Currency | null = null;
  
  // Compteur de messages non lus pour la cloche mail
  unreadChatCount = 0;
  private unreadSub!: Subscription;

  constructor(
    public ui: UiStateService,
    private currencyService: CurrencyService,
    private router: Router
  ) {
    this.visibleUserList = false;
    this.chatMessage = false;
    this.initializeCurrency();
  }

 ngOnInit() {
  // S'abonner au compteur
  this.unreadSub = this.chatUnreadService.unreadCount$.subscribe(count => {
    this.unreadChatCount = count;
  });

  // Charger les conversations et le compteur au démarrage (sans ouvrir le panneau)
  const userId = localStorage.getItem('employeeId');
  if (userId) {
      this.chatUnreadService.loadUnreadCount();

  }
}
  ngOnDestroy() {
    if (this.unreadSub) this.unreadSub.unsubscribe();
  }

  // public method (garde pour compatibilité, mais non utilisé avec nouveau chat)
  onChatToggle(friendID: any) {
    this.friendId = friendID;
    this.chatMessage = !this.chatMessage;
  }

  logout(): void {
    console.log('Logout button clicked');
    this.ui.showLogoutConfirm = true;
  }

  cancelLogout(): void {
    console.log('Cancel clicked');
    this.ui.showLogoutConfirm = false;
  }

  async confirmLogout(): Promise<void> {
    console.log('Confirm clicked');
    this.ui.showLogoutConfirm = false;
    await this.authService.logout();
  }

  // Devise
  private initializeCurrency(): void {
    this.currencies = this.currencyService.getCurrencies();
    this.currencyService.currentCurrency$.subscribe(currency => {
      this.currentCurrency = currency;
    });
    const employeeId = localStorage.getItem('employeeId');
    if (employeeId) {
      this.currencyService.loadUserPreference(employeeId);
    }
  }

  changeCurrency(currencyCode: string): void {
    this.currencyService.setCurrentCurrency(currencyCode);
    const employeeId = localStorage.getItem('employeeId');
    if (employeeId) {
      this.currencyService.saveUserPreference(employeeId, currencyCode);
    }
  }

  getConvertedAmount(amount: number): number {
    if (!this.currentCurrency || this.currentCurrency.code === 'TND' || !amount) {
      return amount;
    }
    return this.currencyService.convertAmount(amount, 'TND', this.currentCurrency.code);
  }

  formatAmount(amount: number | null | undefined, showSymbol: boolean = true): string {
    if (amount === null || amount === undefined) {
      amount = 0;
    }
    if (showSymbol) {
      const currency = this.currentCurrency !== null ? this.currentCurrency : undefined;
      return this.currencyService.formatAmount(amount, currency, 'TND');
    }
    return new Intl.NumberFormat(this.currentCurrency?.locale || 'fr-TN', {
      minimumFractionDigits: this.currentCurrency?.decimalPlaces || 3,
      maximumFractionDigits: this.currentCurrency?.decimalPlaces || 3
    }).format(amount);
  }

  navigateToProfile(event: Event) {
    event.preventDefault();
    event.stopPropagation();
    this.router.navigate(['/dashboard/admin-profile']);
  }
}