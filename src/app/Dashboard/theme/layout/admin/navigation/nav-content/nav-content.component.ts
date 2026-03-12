// nav-content.component.ts
import { Component, OnInit, inject, output } from '@angular/core';
import { Location, LocationStrategy } from '@angular/common';
import { Router, NavigationEnd, RouterModule } from '@angular/router'; // ✅ AJOUTER RouterModule
import { filter } from 'rxjs/operators';

// project import
import { NavigationItem, NavigationItems } from '../navigation';
import { NavGroupComponent } from './nav-group/nav-group.component';
import { environment } from '../../../../../../../environments/environment.prod';
import { SharedModule } from '../../../../shared/shared.module';

@Component({
  selector: 'app-nav-content',
  // ✅ AJOUTER RouterModule dans imports
  imports: [SharedModule, NavGroupComponent, RouterModule], 
  templateUrl: './nav-content.component.html',
  styleUrls: ['./nav-content.component.scss']
})
export class NavContentComponent implements OnInit {
  private location = inject(Location);
  private locationStrategy = inject(LocationStrategy);
  private router = inject(Router);
  menuStates: { [key: string]: boolean } = {};

  // version
  title = 'Demo application for version numbering';
  currentApplicationVersion = environment.appVersion;

  // public props
  navigation: NavigationItem[];
  contentWidth: number;
  wrapperWidth!: number;
  scrollWidth: number;
  windowWidth: number;
  openMenus: Set<string> = new Set();

  NavMobCollapse = output();

  // constructor
  constructor() {
    this.navigation = NavigationItems;
    this.windowWidth = window.innerWidth;
    this.scrollWidth = 0;
    this.contentWidth = 0;

    // Écouter les changements de route
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe(() => {
      this.checkActiveRoutes();
    });
  }

  // life cycle event
  ngOnInit() {
    setTimeout(() => {
      this.checkActiveRoutes();
    }, 100);

    if (this.windowWidth < 992) {
      setTimeout(() => {
        document.querySelector('.pcoded-navbar')?.classList.add('menupos-static');
        const navPs = document.querySelector('#nav-ps-gradient-able') as HTMLElement;
        if (navPs) {
          navPs.style.height = '100%';
        }
      }, 500);
    }
  }
 
  // Vérifie si un enfant du collapse est actif
  isChildActive(item: any): boolean {
    if (!item.children) return false;
    return item.children.some((child: any) => this.isLinkActive(child.url || ''));
  }


  checkActiveRoutes() {
    const currentUrl = this.router.url;
    
    this.navigation.forEach(group => {
      if (group.children) {
        group.children.forEach(item => {
          if (item.type === 'collapse' && item.children) {
            // Vérifier si un enfant est actif
            const hasActiveChild = item.children.some(child => 
              currentUrl.includes(child.url || '')
            );
            
            if (hasActiveChild) {
              this.openMenus.add(item.id);
            } else {
              this.openMenus.delete(item.id);
            }
          }
        });
      }
    });
  }

  isMenuOpen(menuId: string): boolean {
    return this.openMenus.has(menuId);
  }

  toggleMenu(event: Event, item: NavigationItem) {
    event.preventDefault();
    event.stopPropagation();
    
    if (this.openMenus.has(item.id)) {
      this.openMenus.delete(item.id);
    } else {
      this.openMenus.add(item.id);
    }
  }

  isLinkActive(url: string): boolean {
    const currentUrl = this.router.url;
    return currentUrl === url || currentUrl.startsWith(url + '/');
  }

  fireLeave() {
    // Cette méthode est maintenant gérée par le router
  }

  navMob() {
    if (this.windowWidth < 992 && document.querySelector('app-navigation.pcoded-navbar')?.classList.contains('mob-open')) {
      this.NavMobCollapse.emit();
    }
  }

  fireOutClick() {
    // Cette méthode est maintenant gérée par le router
  }
}