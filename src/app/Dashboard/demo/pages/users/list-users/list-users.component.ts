import { Component, HostListener, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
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
import { DeleteConfirmationModalComponent } from '../delete-confirmation-modal/delete-confirmation-modal';
import { UserAdminService } from '../../../../../../services/user-admin.service';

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
    DepartmentDetailsModalComponent,
    DeleteConfirmationModalComponent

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
  showDeleteModal: boolean = false;
  userToDelete: { id: string; name: string } | null = null;
  deleting: boolean = false;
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
    private userAdminService: UserAdminService,
    private departmentAdminService: DepartmentAdminService,
    private keycloakService: KeycloakService,
    private router: Router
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


  confirmDelete(user: UserDto): void {
    if (!user.id) {
      console.error('❌ Impossible de supprimer: ID utilisateur manquant');
      return;
    }

    // Préparer le nom à afficher
    const displayName = user.firstName && user.lastName
      ? `${user.firstName} ${user.lastName}`
      : user.username || user.email || 'cet utilisateur';

    this.userToDelete = {
      id: user.id,
      name: displayName
    };
    this.showDeleteModal = true;
  }

  /**
   * Ferme le modal de suppression
   */
  closeDeleteModal(): void {
    this.showDeleteModal = false;
    this.userToDelete = null;
    this.deleting = false;
  }

  /**
   * Exécute la suppression après confirmation
   */
  deleteUser(userId: string): void {
    if (!userId) return;

    this.deleting = true;

    this.userAdminService.deleteUser(userId).subscribe({
      next: (response) => {
        console.log('✅ Utilisateur supprimé:', response);

        // Recharger la liste
        this.loadUsers();

        // Afficher un message de succès (optionnel)
        this.showSuccessMessage('Utilisateur supprimé avec succès');

        // Fermer le modal
        this.closeDeleteModal();
      },
      error: (err) => {
        console.error('❌ Erreur suppression:', err);

        let errorMessage = 'Erreur lors de la suppression';
        if (err.error?.error) {
          errorMessage = err.error.error;
        } else if (err.status === 404) {
          errorMessage = 'Utilisateur non trouvé';
        } else if (err.status === 403) {
          errorMessage = 'Vous n\'avez pas les droits pour supprimer cet utilisateur';
        }

        this.showErrorMessage(errorMessage);
        this.deleting = false;
      }
    });
  }

  // ✅ AJOUTER showSuccessMessage si elle n'existe pas
  showSuccessMessage(message: string): void {
    // À adapter selon votre système de notification
    alert('✅ ' + message);
  }

  showErrorMessage(message: string): void {
    // À adapter selon votre système de notification
    alert('❌ ' + message);
  }

  
  // ==================== CHARGEMENT DES DONNÉES ====================

  loadDepartments(): Promise<void> {
    return new Promise((resolve) => {
      this.departmentAdminService.getAllDepartments().subscribe({
        next: (data) => {
          this.departments = data;
          this.totalDepartments = data.length;
          console.log('departments !!!!!!!!!!!', data);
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

    // 🏢 FILTRE DÉPARTEMENT CORRIGÉ
  if (this.departmentFilter && this.departmentFilter !== '') {
    console.log('🎯 Application du filtre avec valeur:', this.departmentFilter);
    
    // Garder comme string (ne pas convertir en number)
    const filterValue = String(this.departmentFilter).trim();
    
    filtered = filtered.filter(u => {
      // Récupérer l'ID comme string
      const userDeptId = u.departmentId?.toString() || null;
      
      // Comparaison en string
      const match = userDeptId === filterValue;
      
      if (match) {
        console.log(`      ✅ ${u.username} correspond (dépt: ${userDeptId})`);
      }
      
      return match;
    });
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

  // ✅ VERSION CORRIGÉE DE hasRole()
  hasRole(user: UserDto, role: string): boolean {
    // Vérifier si user.roles existe et est un tableau
    if (user.roles && Array.isArray(user.roles) && user.roles.length > 0) {
      // console.log(`🔍 Vérification rôle ${role} pour ${user.username}:`, user.roles);

      // Comparaison insensible à la casse
      const hasRole = user.roles.some(r =>
        r.toUpperCase() === role.toUpperCase()
      );

      //console.log(`   ➜ Résultat: ${hasRole ? '✅' : '❌'}`);
      return hasRole;
    }

    // Fallback basé sur le username (temporaire)
    console.log(`⚠️ Aucun rôle trouvé pour ${user.username}, utilisation du fallback`);
    const username = user.username?.toLowerCase() || '';

    if (role.toUpperCase() === 'ADMIN') {
      return username.includes('admin') || username === 'administrateur';
    } else if (role.toUpperCase() === 'MANAGER') {
      return (username.includes('manager') || username.includes('chef')) &&
        !username.includes('admin');
    } else {
      return !username.includes('admin') && !username.includes('manager') &&
        !username.includes('chef');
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




  // list-users.component.ts
  editUser(userId: string | undefined): void {
    console.log('🔄 editUser appelé avec userId:', userId);

    if (!userId) {
      console.error('❌ userId est undefined');
      return;
    }

    console.log('✅ Navigation vers:', `/dashboard/update-user/${userId}`);

    // ✅ NAVIGATION AVEC L'ID
    this.router.navigate(['/dashboard/update-user', userId]).then(success => {
      if (success) {
        console.log('✅ Navigation réussie');
      } else {
        console.error('❌ Échec de la navigation', userId);
      }
    }).catch(err => {
      console.error('❌ Erreur de navigation:', userId, err);
    });
  }


  // ====================== DEBUG =====================================================================
  debugUser(user: any): void {
    console.log('🔍 DEBUG - Utilisateur complet:', user);
    console.log('- Toutes les clés:', Object.keys(user));
    console.log('- id présent ?', user.id);
    console.log('- userId présent ?', user.userId);
    console.log('- _id présent ?', user._id);
    console.log('- sub présent ?', user.sub); // Keycloak utilise parfois "sub"

    // Vérifier toutes les propriétés qui pourraient contenir l'ID
    const possibleIdFields = ['id', 'userId', '_id', 'sub', 'keycloakId', 'uid'];
    possibleIdFields.forEach(field => {
      if (user[field]) {
        console.log(`✅ ${field}:`, user[field]);
      }
    });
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

  openAddUser(): void {
    this.router.navigate(['/dashboard/add-users']);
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


  // ✅ CORRECTION - Ajout de méthodes d'export pour différents formats
  exportAsCSV(): void {
    this.exportUsers(); // Appelle la méthode existante
  }

  exportAsExcel(): void {
    // Logique pour Excel (à implémenter)
    alert('Export Excel - Fonctionnalité à venir');
  }

  exportAsPDF(): void {
    // Logique pour PDF (à implémenter)
    alert('Export PDF - Fonctionnalité à venir');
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