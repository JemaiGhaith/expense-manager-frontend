import { Component, HostListener, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../../services/auth.service';
import { DepartmentAdminService } from '../../../../../services/department-admin.service';
import { UserProfile, ProfileService, PasswordChangeRequest } from '../../../../../services/profile.service';
import { DepartmentResponse } from '../../../../model/department.model';
import { Footer } from '../../../theme/layout/admin/footer/footer';
import { NavBarComponent } from '../../../theme/layout/admin/nav-bar/nav-bar.component';
import { NavigationComponent } from '../../../theme/layout/admin/navigation/navigation.component';
import { CardComponent } from '../../../theme/shared/components/card/card.component';
import { LayoutStateService } from '../../../theme/shared/service/layout-state.service';
import { PasswordModalComponent } from '../password-modal/password-modal';
import { SuccessModalComponent } from '../succes-modal/succes-modal';

@Component({
  selector: 'app-admin-profile',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
    CardComponent,
    NavBarComponent,
    NavigationComponent,
    Footer,
    SuccessModalComponent,
    PasswordModalComponent
  ],
  templateUrl: './admin-profile.html',
  styleUrls: ['./admin-profile.scss']
})
export class AdminProfileComponent implements OnInit {
  private layoutState = inject(LayoutStateService);
  
  // ==================== NAVBAR PROPS ====================
  navCollapsed!: boolean;
  navCollapsedMob: boolean;
  windowWidth: number;
  
  profileForm: FormGroup;
  profile: UserProfile | null = null;
  departments: DepartmentResponse[] = [];
  userId: string | null = null;
  
  loading = false;
  submitting = false;
  error = '';
  success = '';
  
  editMode = false;
  
  // Modals
  showSuccessModal = false;
  successMessage = '';
  successDetails = '';
  
  showPasswordModal = false;
  passwordError = '';

  constructor(
    private fb: FormBuilder,
    private profileService: ProfileService,
    private departmentService: DepartmentAdminService,
    private authService: AuthService,
    private router: Router
  ) {
    this.profileForm = this.createForm();
    this.windowWidth = window.innerWidth;
    this.navCollapsedMob = false;
  }

  ngOnInit(): void {
    this.userId = this.profileService.getUserIdFromToken();
    if (!this.userId) {
      this.error = 'Impossible de récupérer votre identifiant';
      return;
    }
    this.loadProfile();
    this.loadDepartments();
  }

  private createForm(): FormGroup {
    return this.fb.group({
      username: [{ value: '', disabled: true }],
      firstName: ['', Validators.required],
      lastName: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      phone: [''],
      location: [''],
      departmentId: [null],
      enabled: [{ value: false, disabled: true }],
      emailVerified: [{ value: false, disabled: true }],
      roles: [{ value: [], disabled: true }]
    });
  }

  loadProfile(): void {
    if (!this.userId) return;
    
    this.loading = true;
    this.profileService.getMyProfile().subscribe({
      next: (profile) => {
        console.log('✅ Profil chargé:', profile);
        this.profile = profile;
        
        this.profileForm.patchValue({
          username: profile.username,
          firstName: profile.firstName,
          lastName: profile.lastName,
          email: profile.email,
          phone: profile.phone || '',
          location: profile.location || '',
          departmentId: profile.departmentId ? Number(profile.departmentId) : null,
          enabled: profile.enabled,
          emailVerified: profile.emailVerified,
          roles: profile.roles
        });
        
        this.loading = false;
      },
      error: (err) => {
        console.error('❌ Erreur chargement profil:', err);
        this.error = 'Impossible de charger votre profil';
        this.loading = false;
      }
    });
  }

  loadDepartments(): void {
    this.departmentService.getAllDepartments().subscribe({
      next: (data) => {
        this.departments = data;
      },
      error: (err) => {
        console.error('❌ Erreur chargement départements:', err);
      }
    });
  }

  toggleEditMode(): void {
    this.editMode = !this.editMode;
    this.error = '';
  }

  cancelEdit(): void {
    if (this.profile) {
      this.profileForm.patchValue({
        firstName: this.profile.firstName,
        lastName: this.profile.lastName,
        email: this.profile.email,
        phone: this.profile.phone || '',
        location: this.profile.location || ''
      });
    }
    this.editMode = false;
  }

  onSubmit(): void {
    if (!this.userId) return;
    
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      this.error = 'Veuillez corriger les erreurs';
      return;
    }

    this.submitting = true;
    this.error = '';

    const formValue = this.profileForm.value;
    
    // ✅ CONSTRUIRE L'OBJET AVEC UNIQUEMENT LES CHAMPS MODIFIABLES
    const updateData: any = {
      firstName: formValue.firstName,
      lastName: formValue.lastName,
      email: formValue.email,
    };

    // Ajouter phone et location seulement s'ils existent
    if (formValue.phone) {
      updateData.phone = formValue.phone;
    }
    if (formValue.location) {
      updateData.location = formValue.location;
    }

    // ✅ NE PAS INCLURE enabled, emailVerified, username, departmentId, roles
    
    console.log('📤 Données envoyées:', updateData);
    
    this.profileService.updateMyProfile(updateData).subscribe({
      next: (response) => {
        this.submitting = false;
        this.editMode = false;
        this.loadProfile();
        
        // ✅ Afficher le modal de succès
        this.successMessage = 'Profil mis à jour avec succès';
        this.successDetails = 'Vos informations personnelles ont été modifiées.';
        this.showSuccessModal = true;
      },
      error: (err) => {
        this.submitting = false;
        this.error = err.error?.error || 'Erreur lors de la mise à jour';
        
        // ✅ Afficher l'erreur dans le modal d'erreur ou directement
        this.successMessage = 'Erreur';
        this.successDetails = this.error;
        this.showSuccessModal = true; // Ou utilisez un modal d'erreur si vous en avez un
      }
    });
  }

  // ✅ Gestion du changement de mot de passe
  openPasswordModal(): void {
    this.showPasswordModal = true;
    this.passwordError = '';
  }

 // Dans la méthode onPasswordChange()
onPasswordChange(passwordData: {currentPassword: string, newPassword: string}): void {
  if (!this.userId) return;
  
  this.profileService.changePassword({
    currentPassword: passwordData.currentPassword,
    newPassword: passwordData.newPassword,
    confirmPassword: passwordData.newPassword
  }).subscribe({
    next: () => {
      this.showPasswordModal = false;
      this.passwordError = ''; // ✅ Réinitialiser l'erreur
      this.successMessage = 'Mot de passe modifié avec succès';
      this.successDetails = 'Votre mot de passe a été changé.';
      this.showSuccessModal = true;
    },
    error: (err) => {
      this.passwordError = err.error?.error || 'Erreur lors du changement de mot de passe';
      this.submitting = false; // ✅ Important: réinitialiser l'état de soumission
    }
  });
}

  closePasswordModal(): void {
    this.showPasswordModal = false;
    this.passwordError = '';
  }

  closeSuccessModal(): void {
    this.showSuccessModal = false;
    this.successMessage = '';
    this.successDetails = '';
  }

  getInitials(): string {
    if (!this.profile) return 'A';
    if (this.profile.firstName && this.profile.lastName) {
      return (this.profile.firstName[0] + this.profile.lastName[0]).toUpperCase();
    }
    return this.profile.username.substring(0, 2).toUpperCase();
  }

  getDepartmentName(): string {
    const deptId = this.profileForm.get('departmentId')?.value;
    if (!deptId) return 'Non assigné';
    const dept = this.departments.find(d => d.id === Number(deptId));
    return dept ? dept.name : `Département #${deptId}`;
  }

  goBack(): void {
    this.router.navigate(['/dashboard']);
  }

  hasError(field: string): boolean {
    const control = this.profileForm.get(field);
    return control ? control.invalid && (control.dirty || control.touched) : false;
  }

  getErrorMessage(field: string): string {
    const control = this.profileForm.get(field);
    if (!control) return '';

    if (control.hasError('required')) {
      return 'Ce champ est requis';
    }
    if (control.hasError('email')) {
      return 'Email invalide';
    }
    return '';
  }

  // ==================== NAVBAR METHODS ====================
  
  navMobClick(): void {
    this.layoutState.toggleNavCollapsedMob();
  }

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