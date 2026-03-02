import { Component, EventEmitter, OnInit, Output, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule, AbstractControl, ValidationErrors } from '@angular/forms';
import { NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';

// Imports navigation
import { NavBarComponent } from '../../../../theme/layout/admin/nav-bar/nav-bar.component';
import { NavigationComponent } from '../../../../theme/layout/admin/navigation/navigation.component';
import { Footer } from '../../../../theme/layout/admin/footer/footer';
import { CardComponent } from '../../../../theme/shared/components/card/card.component';

// Services
import { UserAdminService, UserCreateDTO, UserCreateResponse } from '../../../../../../services/user-admin.service';
import { DepartmentAdminService } from '../../../../../../services/department-admin.service';
import { DepartmentResponse } from '../../../../../model/department.model';
import { LayoutStateService } from '../../../../theme/shared/service/layout-state.service';
import { Router } from '@angular/router';
import { SuccessModalComponent } from '../success-modal/success-modal';
import { ConfirmModalComponent } from '../confirm-modal.component';

@Component({
  selector: 'app-add-user',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
    NgbDropdownModule,
    CardComponent,
    NavBarComponent,
    NavigationComponent,
    Footer,
    SuccessModalComponent,
    ConfirmModalComponent 
  ],
  templateUrl: './add-user-component.html',
  styleUrls: ['./add-user-component.scss']
})
export class AddUserComponent implements OnInit {
  @Output() close = new EventEmitter<void>();
  @Output() userCreated = new EventEmitter<UserCreateResponse>();
  @ViewChild(SuccessModalComponent) successModal!: SuccessModalComponent; // ✅ AJOUTER

  // ==================== PROPRIÉTÉS DE NAVIGATION ====================
  navCollapsed!: boolean;
  navCollapsedMob: boolean;
  windowWidth: number;

  // ==================== PROPRIÉTÉS DU FORMULAIRE ====================
  userForm: FormGroup;
  departments: DepartmentResponse[] = [];
  submitting = false;
  showSuccessModal: boolean = false;
  createdUserData: any = null;
  // ✅ MESSAGES
  successMessage: string = '';
  errorMessage: string = '';
  showSuccess: boolean = false;
  showError: boolean = false;
// ✅ NOUVEAU - Modal de confirmation
  showConfirmModal = false;
  // Options de rôles
  roleOptions = [
    { value: 'EMPLOYEE', label: 'Employé', icon: 'user' },
    { value: 'MANAGER', label: 'Manager', icon: 'users' },
    { value: 'ADMIN', label: 'Administrateur', icon: 'shield' }
  ];

  constructor(
    private fb: FormBuilder,
    private userAdminService: UserAdminService,
    private departmentAdminService: DepartmentAdminService,
    private layoutState: LayoutStateService,
     private router: Router,
  ) {
    this.windowWidth = window.innerWidth;
    this.navCollapsedMob = false;
    this.userForm = this.createForm();
  }

  ngOnInit(): void {
    this.loadDepartments();
  }

  // ==================== MÉTHODES DE NAVIGATION ====================
  navMobClick(): void {
    this.layoutState.toggleNavCollapsedMob();
  }

  // ==================== CRÉATION DU FORMULAIRE ====================
  private createForm(): FormGroup {
  return this.fb.group({  // ✅ AJOUT DE "return"
    // Informations de base
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(20), Validators.pattern(/^[a-zA-Z0-9_]+$/)]],
    email: ['', [Validators.required, Validators.email]],
    firstName: ['', [Validators.required, Validators.maxLength(50)]],
    lastName: ['', [Validators.required, Validators.maxLength(50)]],
    
    // ✅ MOTS DE PASSE
    password: ['', [Validators.required, Validators.minLength(6)]],
    confirmPassword: ['', [Validators.required]],
    
    // ✅ STATUTS KEYCLOAK
    enabled: [true],
    emailVerified: [false],
    
    // Attributs
    departmentId: [null],
    role: ['EMPLOYEE', Validators.required]
  }, { validators: this.passwordMatchValidator });
}

// ✅ VALIDATEUR PERSONNALISÉ POUR LA CONFIRMATION DE MOT DE PASSE
  private passwordMatchValidator(control: AbstractControl): ValidationErrors | null {
    const password = control.get('password')?.value;
    const confirmPassword = control.get('confirmPassword')?.value;
    
    if (password && confirmPassword && password !== confirmPassword) {
      return { passwordMismatch: true };
    }
    return null;
  }

  // ==================== CHARGEMENT DES DÉPARTEMENTS ====================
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


// ✅ VERSION ROBUSTE DE getDepartmentName()
getDepartmentName(departmentId: number | null | string): string {
  console.log('🔍 getDepartmentName appelé avec:', departmentId, 'type:', typeof departmentId);
  
  if (!departmentId && departmentId !== 0) {
    console.log('🏢 Aucun département sélectionné');
    return 'Non assigné';
  }
  
  // Convertir en nombre si c'est une chaîne
  const searchId = typeof departmentId === 'string' ? parseInt(departmentId, 10) : departmentId;
  
  console.log('🔎 Recherche du département avec ID converti:', searchId);
  console.log('📋 Liste des départements:', this.departments);
  
  // Recherche stricte
  const dept = this.departments.find(d => d.id === searchId);
  
  if (dept) {
    console.log('✅ Département trouvé:', dept.name);
    return dept.name;
  }
  
  // Si non trouvé, essayer une recherche plus souple
  const deptByString = this.departments.find(d => d.id.toString() === searchId.toString());
  if (deptByString) {
    console.log('✅ Département trouvé (par string):', deptByString.name);
    return deptByString.name;
  }
  
  console.log('❌ Aucun département trouvé pour ID:', searchId);
  return 'Non assigné';
}


// ==================== MODAL DE CONFIRMATION ====================
  
  /**
   * ✅ Ouvre le modal de confirmation avant création
   */
  openConfirmModal(): void {
    // Cacher les messages précédents
    this.hideMessages();

    if (this.userForm.invalid) {
      this.userForm.markAllAsTouched();
      this.showErrorMessage('Veuillez corriger les erreurs dans le formulaire');
      return;
    }

    this.showConfirmModal = true;
  }

  /**
   * ✅ Ferme le modal de confirmation
   */
  closeConfirmModal(): void {
    this.showConfirmModal = false;
  }

  /**
   * ✅ Confirme la création et procède à la création + envoi d'email
   */
  confirmCreateUser(): void {
    this.closeConfirmModal();
    this.submitting = true;

    const formValue = this.userForm.value;
    
    // Préparer les données pour l'API
    const userData: UserCreateDTO = {
      username: formValue.username,
      email: formValue.email,
      firstName: formValue.firstName,
      lastName: formValue.lastName,
      password: formValue.password,
      enabled: formValue.enabled,
      emailVerified: formValue.emailVerified,
      departmentId: formValue.departmentId,
      realmRoles: [formValue.role]
    };

    console.log('📤 Création utilisateur:', userData);

    // Étape 1 : Créer l'utilisateur
    this.userAdminService.createUser(userData).subscribe({
      next: (response) => {
        console.log('✅ Utilisateur créé:', response);
        
        // Préparer les données pour l'email
        const departmentName = this.getDepartmentName(formValue.departmentId);
        this.createdUserData = {
          id: response.id,
          username: formValue.username,
          email: formValue.email,
          password: formValue.password,
          firstName: formValue.firstName,
          lastName: formValue.lastName,
          role: formValue.role,
          departmentName: departmentName
        };
          // ✅ ACTIVER LE MODAL DE SUCCÈS IMMÉDIATEMENT
      this.showSuccessModal = true;
        // Étape 2 : Envoyer l'email automatiquement
        this.sendCredentialsEmail(this.createdUserData);
      },
      error: (err) => {
        this.submitting = false;
        console.error('❌ Erreur création:', err);
        this.handleError(err);
      }
    });
  }
  // ==================== GESTION DES MESSAGES ====================
  
  /** Affiche un message de succès */
  showSuccessMessage(message: string): void {
    this.successMessage = message;
    this.showSuccess = true;
    
    // Auto-cacher après 5 secondes
    setTimeout(() => {
      this.showSuccess = false;
    }, 5000);
  }

  /** Affiche un message d'erreur */
  showErrorMessage(message: string): void {
    this.errorMessage = message;
    this.showError = true;
    
    // Auto-cacher après 5 secondes
    setTimeout(() => {
      this.showError = false;
    }, 5000);
  }

  /** Cache tous les messages */
  hideMessages(): void {
    this.showSuccess = false;
    this.showError = false;
  }


/**
 * Obtient le libellé du rôle
 */
getRoleLabel(roleValue: string): string {
  const role = this.roleOptions.find(r => r.value === roleValue);
  return role ? role.label : roleValue;
}

/**
 * Ferme le modal de succès
 */
closeSuccessModal(): void {
  this.showSuccessModal = false;
  this.createdUserData = null;
  
  // Rediriger vers la liste des utilisateurs
  setTimeout(() => {
    this.onClose();
  }, 300);}


// ✅ APPELER CES MÉTHODES DEPUIS LE PARENT

// Quand l'email est envoyé avec succès
onEmailSentFromModal(): void {
  // Récupérer la référence du modal
  const modalComponent = document.querySelector('app-success-modal') as any;
  if (modalComponent && modalComponent.onEmailSent) {
    modalComponent.onEmailSent();
  }
}

// Quand l'email échoue
onEmailErrorFromModal(error: string): void {
  const modalComponent = document.querySelector('app-success-modal') as any;
  if (modalComponent && modalComponent.onEmailError) {
    modalComponent.onEmailError(error);
  }
}

// Dans sendCredentialsEmail
sendCredentialsEmail(userData: any): void {
  const credentials = {
    to: userData.email,
    username: userData.username,
    password: userData.password,
    firstName: userData.firstName,
    lastName: userData.lastName,
    email: userData.email,
    role: this.getRoleLabel(userData.role),
    departmentName: userData.departmentName,
    loginUrl: 'http://localhost:8090/realms/coral-io_realm/protocol/openid-connect/auth?client_id=expense-app&redirect_uri=http%3A%2F%2Flocalhost%3A4200&state=53dd0d12-335b-44f4-8171-2c2799cf3539&response_mode=fragment&response_type=code&scope=openid&nonce=d17af9a0-90f7-4dde-929c-265e7429b2c6&code_challenge=3MbEBNVOXaENm_NTn4IbiJCoxVKc2sfnCDHXnQFvxZg&code_challenge_method=S256'
  };

  this.userAdminService.sendCredentialsEmail(credentials).subscribe({
    next: (response) => {
      console.log('✅ Email envoyé:', response);
      
      // ✅ Mettre à jour le modal via ViewChild (optionnel)
      if (this.successModal) {
        this.successModal.onEmailSent();
      }
    },
    error: (err) => {
      console.error('❌ Erreur envoi email:', err);
      
      // ✅ Mettre à jour le modal avec l'erreur
      if (this.successModal) {
        this.successModal.onEmailError(err.error?.error || 'Erreur de connexion au serveur');
      }
    }
  });
}

  
  // ==================== FERMETURE ====================
 // ✅ SOLUTION PROPRE
  onClose(): void {
    // Essayer différents chemins selon votre configuration
    this.router.navigate(['/dashboard/users']); 
    // OU this.router.navigate(['/admin/users']);
    // OU this.router.navigate(['/list-users']);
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
    if (control.hasError('pattern')) {
      return 'Lettres, chiffres et underscores uniquement';
    }
    return '';
  }

  // ✅ MÉTHODE POUR VÉRIFIER L'ERREUR DE CORRESPONDANCE
  hasPasswordMismatch(): boolean {
  return !!(this.userForm.hasError('passwordMismatch') && 
           this.userForm.get('confirmPassword')?.touched);
}

// ==================== GESTION DES ERREURS ====================
  
  private handleError(err: any): void {
    if (err.error?.error) {
      this.showErrorMessage(err.error.error);
    } else if (err.status === 409) {
      this.showErrorMessage('Un utilisateur avec ce nom ou cet email existe déjà');
    } else if (err.status === 400) {
      this.showErrorMessage('Données invalides: ' + (err.error?.message || 'Vérifiez les champs'));
    } else if (err.status === 0) {
      this.showErrorMessage('Impossible de se connecter au serveur');
    } else {
      this.showErrorMessage('Erreur lors de la création de l\'utilisateur');
    }
  }
}