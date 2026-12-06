import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router'; // ✅ POUR RÉCUPÉRER L'ID
import { NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';

// Imports navigation
import { NavBarComponent } from '../../../../theme/layout/admin/nav-bar/nav-bar.component';
import { NavigationComponent } from '../../../../theme/layout/admin/navigation/navigation.component';
import { Footer } from '../../../../theme/layout/admin/footer/footer';
import { CardComponent } from '../../../../theme/shared/components/card/card.component';

// Services
import { UserAdminService, UserUpdateDTO, UserUpdateResponse } from '../../../../../../services/user-admin.service';
import { UserApiService, UserDto } from '../../../../../../services/user-api.service';
import { DepartmentAdminService } from '../../../../../../services/department-admin.service';
import { DepartmentResponse } from '../../../../../model/department.model';
import { LayoutStateService } from '../../../../theme/shared/service/layout-state.service';

@Component({
  selector: 'app-update-user',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
    NgbDropdownModule,
    CardComponent,
    NavBarComponent,
    NavigationComponent,
    Footer
  ],
  templateUrl: './update-user-component.html',
  styleUrls: ['./update-user-component.scss']
})
export class UpdateUserComponent implements OnInit {
  @Input() userId!: string; // ✅ PEUT ÊTRE PASSÉ EN INPUT
  @Output() close = new EventEmitter<void>();
  @Output() userUpdated = new EventEmitter<UserUpdateResponse>();

  // ==================== PROPRIÉTÉS DE NAVIGATION ====================
  navCollapsed!: boolean;
  navCollapsedMob: boolean;
  windowWidth: number;

  // ==================== PROPRIÉTÉS DU FORMULAIRE ====================
  userForm: FormGroup;
  originalUser: UserDto | null = null;
  departments: DepartmentResponse[] = [];
  loading = false;
  submitting = false;
  
  // ✅ MESSAGES
  successMessage: string = '';
  errorMessage: string = '';
  showSuccess: boolean = false;
  showError: boolean = false;

  // Options de rôles
  roleOptions = [
    { value: 'EMPLOYEE', label: 'Employé', icon: 'user' },
    { value: 'MANAGER', label: 'Manager', icon: 'users' },
    { value: 'ADMIN', label: 'Administrateur', icon: 'shield' }
  ];

  constructor(
    private fb: FormBuilder,
    private userAdminService: UserAdminService,
    private userApiService: UserApiService,
    private departmentAdminService: DepartmentAdminService,
    private layoutState: LayoutStateService,
    private route: ActivatedRoute,
    private router: Router
  ) {
    this.windowWidth = window.innerWidth;
    this.navCollapsedMob = false;
    this.userForm = this.createForm();
  }

  ngOnInit(): void {
    // Récupérer l'ID depuis l'URL si non fourni en Input
    if (!this.userId) {
      this.route.params.subscribe(params => {
        this.userId = params['id'];
        this.loadUser();
      });
    } else {
      this.loadUser();
    }
    
    this.loadDepartments();
  }

  // ==================== CRÉATION DU FORMULAIRE ====================
  private createForm(): FormGroup {
    return this.fb.group({
      // Informations de base (readonly pour username)
      username: [{ value: '', disabled: true }], // ✅ Non modifiable
      email: ['', [Validators.required, Validators.email]],
      firstName: ['', [Validators.required, Validators.maxLength(50)]],
      lastName: ['', [Validators.required, Validators.maxLength(50)]],
      
      // Mot de passe (optionnel en mise à jour)
      password: ['', [Validators.minLength(6)]],
      
      // ✅ STATUTS KEYCLOAK
      enabled: [true],
      emailVerified: [false],
      
      // Attributs
      departmentId: [null],
      role: ['EMPLOYEE', Validators.required]
    });
  }

  // ==================== CHARGEMENT DES DONNÉES ====================
  loadDepartments(): void {
    this.departmentAdminService.getAllDepartments().subscribe({
      next: (data) => {
        this.departments = data;
      },
      error: (err) => {
        console.error('❌ Erreur chargement départements:', err);
        this.showErrorMessage('Impossible de charger la liste des départements');
      }
    });
  }

  loadUser(): void {
    if (!this.userId) {
      this.showErrorMessage('ID utilisateur manquant');
      return;
    }

    this.loading = true;
    console.log(`📥 Chargement de l'utilisateur ${this.userId}...`);

    this.userApiService.getUserById(this.userId).subscribe({
      next: (user) => {
        this.originalUser = user;
        this.populateForm(user);
        this.loading = false;
        console.log('✅ Utilisateur chargé:', user);
      },
      error: (err) => {
        this.loading = false;
        console.error('❌ Erreur chargement utilisateur:', err);
        this.showErrorMessage('Impossible de charger les données de l\'utilisateur');
      }
    });
  }

  // ==================== REMPLIR LE FORMULAIRE ====================
  private populateForm(user: UserDto): void {
    this.userForm.patchValue({
      username: user.username,
      email: user.email,
      firstName: user.firstName || '',
      lastName: user.lastName || '',
      enabled: user.enabled,
      emailVerified: user.emailVerified || false,
      departmentId: user.departmentId || null,
      role: this.determineUserRole(user)
    });
  }

  // ✅ DÉTERMINER LE RÔLE DE L'UTILISATEUR
  private determineUserRole(user: UserDto): string {
    if (user.roles) {
      if (user.roles.includes('ADMIN')) return 'ADMIN';
      if (user.roles.includes('MANAGER')) return 'MANAGER';
    }
    return 'EMPLOYEE';
  }

  // ==================== MÉTHODES DE NAVIGATION ====================
  navMobClick(): void {
    this.layoutState.toggleNavCollapsedMob();
  }

  // ==================== SOUMISSION ====================
  onSubmit(): void {
    // Cacher les messages précédents
    this.hideMessages();

    if (this.userForm.invalid) {
      this.userForm.markAllAsTouched();
      this.showErrorMessage('Veuillez corriger les erreurs dans le formulaire');
      return;
    }

    this.submitting = true;

    const formValue = this.userForm.value;
    
    // ✅ LOG POUR VÉRIFIER LES VALEURS
    console.log('📤 Mise à jour utilisateur:', {
      id: this.userId,
      email: formValue.email,
      enabled: formValue.enabled,
      emailVerified: formValue.emailVerified,
      passwordChanged: !!formValue.password
    });
    
    // Préparer les données pour l'API
    const userData: UserUpdateDTO = {
      firstName: formValue.firstName,
      lastName: formValue.lastName,
      email: formValue.email,
      enabled: formValue.enabled,
      emailVerified: formValue.emailVerified,
      departmentId: formValue.departmentId,
      realmRoles: [formValue.role]
    };

    // Ajouter le mot de passe seulement s'il a été modifié
    if (formValue.password && formValue.password.trim() !== '') {
      userData.password = formValue.password;
    }

    this.userAdminService.updateUser(this.userId, userData).subscribe({
      next: (response) => {
        this.submitting = false;
        console.log('✅ Réponse du backend:', response);
        
        this.showSuccessMessage(`✅ Utilisateur ${response.username} mis à jour avec succès!`);
        
        // Émettre l'événement et rediriger après un délai
        setTimeout(() => {
          this.userUpdated.emit(response);
          this.router.navigate(['/dashboard/users']); // 👈 ADAPTER LE CHEMIN
        }, 2000);
      },
      error: (err) => {
        this.submitting = false;
        console.error('❌ Erreur mise à jour:', err);
        console.error('❌ Corps de l\'erreur:', err.error);
        
        if (err.error?.error) {
          this.showErrorMessage(err.error.error);
        } else if (err.status === 404) {
          this.showErrorMessage('Utilisateur non trouvé');
        } else if (err.status === 400) {
          this.showErrorMessage('Données invalides: ' + (err.error?.message || 'Vérifiez les champs'));
        } else if (err.status === 0) {
          this.showErrorMessage('Impossible de se connecter au serveur');
        } else {
          this.showErrorMessage('Erreur lors de la mise à jour de l\'utilisateur');
        }
      }
    });
  }

  // ==================== GESTION DES MESSAGES ====================
  showSuccessMessage(message: string): void {
    this.successMessage = message;
    this.showSuccess = true;
    
    setTimeout(() => {
      this.showSuccess = false;
    }, 5000);
  }

  showErrorMessage(message: string): void {
    this.errorMessage = message;
    this.showError = true;
    
    setTimeout(() => {
      this.showError = false;
    }, 5000);
  }

  hideMessages(): void {
    this.showSuccess = false;
    this.showError = false;
  }

  // ==================== ANNULATION ====================
  onCancel(): void {
    this.router.navigate(['/dashboard/users']); // 👈 ADAPTER LE CHEMIN
  }

  // ==================== VALIDATION ====================
  hasError(field: string): boolean {
    const control = this.userForm.get(field);
    return control ? control.invalid && (control.dirty || control.touched) : false;
  }

  getErrorMessage(field: string): string {
    const control = this.userForm.get(field);
    if (!control) return '';

    if (control.hasError('required')) {
      return 'Ce champ est requis';
    }
    if (control.hasError('email')) {
      return 'Email invalide';
    }
    if (control.hasError('minlength')) {
      const length = control.getError('minlength').requiredLength;
      return `Minimum ${length} caractères`;
    }
    if (control.hasError('maxlength')) {
      const length = control.getError('maxlength').requiredLength;
      return `Maximum ${length} caractères`;
    }
    return '';
  }
}