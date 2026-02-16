import { Component, EventEmitter, OnInit, Output } from '@angular/core';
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
    Footer
  ],
  templateUrl: './add-user-component.html',
  styleUrls: ['./add-user-component.scss']
})
export class AddUserComponent implements OnInit {
  @Output() close = new EventEmitter<void>();
  @Output() userCreated = new EventEmitter<UserCreateResponse>();

  // ==================== PROPRIÉTÉS DE NAVIGATION ====================
  navCollapsed!: boolean;
  navCollapsedMob: boolean;
  windowWidth: number;

  // ==================== PROPRIÉTÉS DU FORMULAIRE ====================
  userForm: FormGroup;
  departments: DepartmentResponse[] = [];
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
    
    // Préparer les données pour l'API
    const userData: UserCreateDTO = {
      username: formValue.username,
      email: formValue.email,
      firstName: formValue.firstName,
      lastName: formValue.lastName,
      password: formValue.password,
      enabled: formValue.enabled,              // ✅ Statut activé
      emailVerified: formValue.emailVerified,    // ✅ Email vérifié
      departmentId: formValue.departmentId,
      realmRoles: [formValue.role]
    };

    console.log('📤 Création utilisateur:', userData);

    this.userAdminService.createUser(userData).subscribe({
      next: (response) => {
        this.submitting = false;
        this.showSuccessMessage(`✅ Utilisateur ${response.username} créé avec succès!`);
        
        // Émettre l'événement et fermer après un délai
        setTimeout(() => {
          this.userCreated.emit(response);
          this.onClose();
        }, 2000);
      },
      error: (err) => {
        this.submitting = false;
        console.error('❌ Erreur création:', err);
        
        // Afficher le message d'erreur approprié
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
}