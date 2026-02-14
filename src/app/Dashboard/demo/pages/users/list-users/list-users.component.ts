import { Component, HostListener, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { KeycloakService } from 'keycloak-angular';

import { UserApiService, UserDto } from '../../../../../../services/user-api.service';
import { DepartmentAdminService } from '../../../../../../services/department-admin.service';
import { DepartmentResponse } from '../../../../../model/department.model';
import { Footer } from '../../../../theme/layout/admin/footer/footer';
import { NavBarComponent } from '../../../../theme/layout/admin/nav-bar/nav-bar.component';
import { NavigationComponent } from '../../../../theme/layout/admin/navigation/navigation.component';
import { BreadcrumbComponent } from '../../../ui-element/breadcrumb/breadcrumb.component';
import { LayoutStateService } from '../../../../theme/shared/service/layout-state.service';
import { DepartmentDetailsModalComponent } from '../../departments/department-details-modal/department-details-modal';

@Component({
  selector: 'app-list-users',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    NavBarComponent,
    NavigationComponent,
    BreadcrumbComponent,
    Footer,
    DepartmentDetailsModalComponent
  ],
  templateUrl: './list-users.component.html',
  styleUrls: ['./list-users.component.scss']
})
export class ListUsersComponent implements OnInit {
  private layoutState = inject(LayoutStateService);

  // ==================== DONNÉES PRINCIPALES ====================
  users: UserDto[] = [];
  filteredUsers: UserDto[] = [];
  departments: DepartmentResponse[] = [];

  // ==================== STATISTIQUES ====================
  totalUsers: number = 0;
  activeUsers: number = 0;
  inactiveUsers: number = 0;
  totalDepartments: number = 0;

  // ==================== FILTRES ====================
  searchTerm: string = '';
  roleFilter: string = ''; // 'manager' ou 'employee'
  departmentFilter: string = '';
  statusFilter: string = '';

  // ==================== PAGINATION ====================
  currentPage: number = 1;
  itemsPerPage: number = 10;
  totalPages: number = 0;
  pageSizeOptions: number[] = [5, 10, 25, 50];
  pages: number[] = [];

  // ==================== CONFIG KEYCLOAK ====================
  private readonly KEYCLOAK_URL = 'http://localhost:8090';
  private readonly KEYCLOAK_REALM = 'coral-io_realm';

  // ==================== UI STATES ====================
  loading: boolean = false;
  error: string | null = null;

  // ==================== MODAL DÉPARTEMENT ====================
  selectedDepartment: DepartmentResponse | null = null;
  showDepartmentModal: boolean = false;
  loadingDepartment: boolean = false;

  // ==================== NAVBAR PROPS ====================
  navCollapsed!: boolean;
  navCollapsedMob: boolean;
  windowWidth: number;

// ✅ OPTIONNEL : Version avec variables configurables
private readonly KEYCLOAK_BASE_URL = 'http://localhost:8090';
private readonly KEYCLOAK_CONSOLE_PATH = '/admin/master/console/#/coral-io_realm/users';


  constructor(
    private userApiService: UserApiService,
    private departmentAdminService: DepartmentAdminService,
    private keycloakService: KeycloakService
  ) {
    this.windowWidth = window.innerWidth;
    this.navCollapsedMob = false;
  }

  async ngOnInit(): Promise<void> {
     await Promise.all([
    this.loadDepartments(),
    this.loadUsers()
  ]);
    const isLoggedIn = await this.keycloakService.isLoggedIn();
    if (!isLoggedIn) {
      await this.keycloakService.login();
      return;
    }

   
  }

  // ==================== CHARGEMENT DES DONNÉES ====================

  loadDepartments(): Promise<void> {
    return new Promise((resolve) => {
      this.departmentAdminService.getAllDepartments().subscribe({
        next: (data) => {
          this.departments = data;
          this.totalDepartments = data.length;
          console.log('departments !!!!!!!!!!!',data);
          resolve();
        },
        error: (err) => {
          console.error('❌ Erreur chargement départements:', err);
          resolve();
        }
      });
    });
  }

  debugUserData(): void {
  console.log('=== DEBUG UTILISATEURS ===');
  this.users.forEach(u => {
    console.log({
      username: u.username,
      enabled: u.enabled,
      type: typeof u.enabled,
      departmentId: u.departmentId,
      email: u.email
    });
  });
  console.log('==========================');
}


  loadUsers(): void {
  this.loading = true;
  this.error = null;

  this.userApiService.getAllUsers().subscribe({
    next: (data) => {
      this.users = data;
      
      // ✅ Debug: Afficher les rôles reçus
      console.log('📊 Utilisateurs avec rôles:', data.map(u => ({
        username: u.username,
        roles: u.roles
      })));
      
      this.calculateStats();
      this.applyFilters();
      this.loading = false;
    },
    error: (err) => {
      console.error('❌ Failed to load users', err);
      this.error = 'Impossible de charger les utilisateurs';
      this.loading = false;
    }
  });
}

  // ==================== STATISTIQUES ====================

  calculateStats(): void {
    this.totalUsers = this.users.length;
    this.activeUsers = this.users.filter(u => u.enabled !== false).length;
    this.inactiveUsers = this.users.filter(u => u.enabled === false).length;
  }

  // ==================== FILTRES ====================

  applyFilters(): void {
    let filtered = [...this.users];

    // 🔍 Filtre recherche
    if (this.searchTerm) {
      const term = this.searchTerm.toLowerCase().trim();
      filtered = filtered.filter(u =>
        (u.username?.toLowerCase() || '').includes(term) ||
        (u.email?.toLowerCase() || '').includes(term) ||
        (u.firstName?.toLowerCase() || '').includes(term) ||
        (u.lastName?.toLowerCase() || '').includes(term)
      );
    }

    // 👥 Filtre rôle
    if (this.roleFilter) {
      filtered = filtered.filter(u => this.hasRole(u, this.roleFilter));
    }

    // 🏢 Filtre département
    if (this.departmentFilter) {
      const filterValue = parseInt(this.departmentFilter, 10);
      if (!isNaN(filterValue)) {
        filtered = filtered.filter(u => u.departmentId === filterValue);
      }
    }

    // ✅ Filtre statut
    if (this.statusFilter === 'ACTIF') {
      filtered = filtered.filter(u => u.enabled !== false);
    } else if (this.statusFilter === 'INACTIF') {
      filtered = filtered.filter(u => u.enabled === false);
    }

    this.filteredUsers = filtered;
    this.calculatePagination();
  }

  filterUsers(): void {
    this.currentPage = 1;
    this.applyFilters();
  }

  setRoleFilter(role: string): void {
    if (this.roleFilter === role) {
      this.roleFilter = ''; // Désélectionner si déjà sélectionné
    } else {
      this.roleFilter = role;
    }
    this.filterUsers();
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.roleFilter = '';
    this.departmentFilter = '';
    this.statusFilter = '';
    this.filterUsers();
  }

  getActiveFiltersCount(): number {
    let count = 0;
    if (this.searchTerm) count++;
    if (this.roleFilter) count++;
    if (this.departmentFilter) count++;
    if (this.statusFilter) count++;
    return count;
  }

  // ==================== PAGINATION ====================

  calculatePagination(): void {
    this.totalPages = Math.ceil(this.filteredUsers.length / this.itemsPerPage);
    if (this.currentPage > this.totalPages) {
      this.currentPage = this.totalPages || 1;
    }
    this.pages = Array.from({ length: this.totalPages }, (_, i) => i + 1);
  }

  getPaginatedUsers(): UserDto[] {
    const startIndex = (this.currentPage - 1) * this.itemsPerPage;
    const endIndex = startIndex + this.itemsPerPage;
    return this.filteredUsers.slice(startIndex, endIndex);
  }

  getStartIndex(): number {
    return (this.currentPage - 1) * this.itemsPerPage + 1;
  }

  getEndIndex(): number {
    const end = this.currentPage * this.itemsPerPage;
    return end > this.filteredUsers.length ? this.filteredUsers.length : end;
  }

  changePage(page: number): void {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
    }
  }

  onItemsPerPageChange(): void {
    this.currentPage = 1;
    this.calculatePagination();
  }

  // ==================== UTILS ====================

  getInitials(user: UserDto): string {
    if (user.firstName && user.lastName) {
      return (user.firstName[0] + user.lastName[0]).toUpperCase();
    }
    if (user.firstName) {
      return user.firstName.substring(0, 2).toUpperCase();
    }
    if (user.username) {
      return user.username.substring(0, 2).toUpperCase();
    }
    return 'U';
  }

  getUserColor(user: UserDto): string {
    const colors = ['#2c3e50', '#2e7d5e', '#b37b4b', '#b34a4a', '#4a6c7c', '#34495e'];
    const index = (user.id?.length || 0) % colors.length;
    return colors[index];
  }

  // ✅ SIMULATION DES RÔLES - À ADAPTER SELON VOTRE API
hasRole(user: UserDto, role: string): boolean {
  if (user.roles && user.roles.length > 0) {
    // Vérification exacte, pas de logique spéciale
    return user.roles.some(r => r.toUpperCase() === role.toUpperCase());
  }
  
  // Fallback
  const username = user.username?.toLowerCase() || '';
  if (role.toUpperCase() === 'ADMIN') {
    return username.includes('admin') || username === 'test_admin';
  } else if (role.toUpperCase() === 'MANAGER') {
    return username.includes('manager') && !username.includes('admin');
  } else {
    return !username.includes('admin') && !username.includes('manager');
  }
}

isAdmin(user: UserDto): boolean {
  return this.hasRole(user, 'ADMIN');
}

isManager(user: UserDto): boolean {
  return this.hasRole(user, 'MANAGER') && !this.isAdmin(user);
}

  getDepartmentName(departmentId: number | undefined): string {
    if (!departmentId) return '';
    const dept = this.departments.find(d => d.id === departmentId);
    return dept ? dept.name : `Département #${departmentId}`;
  }

getUserDepartmentDisplay(user: UserDto): string {
  // Priorité 1: departmentName directement (du backend)
  if (user.departmentName) {
    return user.departmentName;
  }
  
  // Priorité 2: objet department avec name
  if (user.department?.name) {
    return user.department.name;
  }
  
  // Priorité 3: département via service (departments chargés)
  if (user.departmentId) {
    const deptName = this.getDepartmentName(user.departmentId);
    // Éviter d'afficher "Département #XX" si possible
    if (!deptName.startsWith('Département #')) {
      return deptName;
    }
  }
  
  // Dernier recours
  return user.departmentId ? `Département #${user.departmentId}` : '';
}

  parseInt(value: string): number {
    return parseInt(value, 10);
  }

  // ==================== ACTIONS ====================
getKeycloakUserUrl(userId: string | undefined): string {
  if (!userId) return '#';
  // NE PAS utiliser router.navigate, retourner l'URL directe
  return `http://localhost:8090/admin/master/console/#/coral-io_realm/users/${userId}`;
}

getKeycloakEditUrl(userId: string | undefined): string {
  if (!userId) return '#';
  return `http://localhost:8090/admin/master/console/#/coral-io_realm/users/${userId}/settings`;
}

// ✅ SOLUTION DE CONTOURNEMENT SI LES LIENS NE FONCTIONNENT PAS
openKeycloakUser(userId: string | undefined): void {
  if (!userId) return;
  const url = `http://localhost:8090/admin/master/console/#/coral-io_realm/users/${userId}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

openKeycloakEdit(userId: string | undefined): void {
  if (!userId) return;
  const url = `http://localhost:8090/admin/master/console/#/coral-io_realm/users/${userId}/settings`;
  window.open(url, '_blank', 'noopener,noreferrer');
}





  viewDepartmentDetails(departmentId: number | undefined): void {
    if (!departmentId) return;

    this.loadingDepartment = true;
    this.departmentAdminService.getDepartmentById(departmentId).subscribe({
      next: (department) => {
        this.selectedDepartment = department;
        this.showDepartmentModal = true;
        this.loadingDepartment = false;
      },
      error: (err) => {
        console.error('❌ Erreur chargement département:', err);
        this.loadingDepartment = false;
      }
    });
  }

  closeDepartmentModal(): void {
    this.showDepartmentModal = false;
    this.selectedDepartment = null;
  }

 
 

  toggleUserStatus(user: UserDto): void {
    console.log('Toggle statut utilisateur:', user);
    // À implémenter via l'API Keycloak admin
  }

  exportUsers(): void {
    const csv = this.convertToCSV(this.filteredUsers);
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `utilisateurs_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  }

  private convertToCSV(users: UserDto[]): string {
    const headers = ['Username', 'Email', 'Prénom', 'Nom', 'Rôle', 'Département', 'Statut'];
    const rows = users.map(u => [
      u.username || '',
      u.email || '',
      u.firstName || '',
      u.lastName || '',
      this.isManager(u) ? 'Manager' : 'Employé',
      this.getDepartmentName(u.departmentId),
      u.enabled ? 'Actif' : 'Inactif'
    ]);

    return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  }

  copyEmail(email: string): void {
    navigator.clipboard.writeText(email).then(() => {
      // Feedback visuel (optionnel)
      const btn = event?.target as HTMLElement;
      const originalHtml = btn?.innerHTML;
      
      if (btn) {
        btn.innerHTML = '<i class="feather icon-check"></i>';
        setTimeout(() => {
          btn.innerHTML = originalHtml || '<i class="feather icon-copy"></i>';
        }, 1500);
      }
      
      console.log('✅ Email copié :', email);
    }).catch(err => {
      console.error('❌ Erreur copie:', err);
      alert('Erreur lors de la copie de l\'email');
    });
  }

  // ==================== NAVBAR METHODS ====================

  @HostListener('window:resize', ['$event'])
  onResize(event: any): void {
    this.windowWidth = event.target.innerWidth;
    if (this.windowWidth < 992) {
      document.querySelector('.pcoded-navbar')?.classList.add('menupos-static');
      if (document.querySelector('app-navigation.pcoded-navbar')?.classList.contains('navbar-collapsed')) {
        document.querySelector('app-navigation.pcoded-navbar')?.classList.remove('navbar-collapsed');
      }
    }
  }

  navMobClick(): void {
    this.layoutState.toggleNavCollapsedMob();
  }

  handleKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.closeMenu();
    }
  }

  closeMenu(): void {
    if (document.querySelector('app-navigation.pcoded-navbar')?.classList.contains('mob-open')) {
      document.querySelector('app-navigation.pcoded-navbar')?.classList.remove('mob-open');
    }
  }
}