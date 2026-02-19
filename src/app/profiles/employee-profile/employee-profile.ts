import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { UserProfile, ProfileService } from '../../../services/profile.service';
import { PasswordModalComponent } from '../../Dashboard/demo/pages/password-modal/password-modal';
import { SuccessModalComponent } from '../../Dashboard/demo/pages/succes-modal/succes-modal';
import { NotificationService, Notification } from '../../../services/notification.service';
import { UiStateService } from '../../../services/ui-state.service';
import { KeycloakService } from 'keycloak-angular';

@Component({
  selector: 'app-employee-profile',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
    RouterLink,
    PasswordModalComponent,
    SuccessModalComponent
  ],
  templateUrl: './employee-profile.html',
  styleUrls: ['./employee-profile.scss']
})
export class EmployeeProfileComponent implements OnInit {
  private authService = inject(AuthService);
  private router = inject(Router);
  private notificationService = inject(NotificationService);
  public ui = inject(UiStateService);
  private keycloak = inject(KeycloakService);

  profileForm: FormGroup;
  profile: UserProfile | null = null;
  departmentName: string = '';
  
  loading = false;
  submitting = false;
  error = '';
  
  editMode = false;
  
  // Propriétés pour les modals
  showSuccessModal = false;
  successMessage = '';
  successDetails = '';
  
  showPasswordModal = false;
  passwordError = '';
  
  // User profile and notifications
  employeeName: string = '';
  notifications: Notification[] = [];
  notificationCount = 0;
  currentEmployeeId: string = '';

  constructor(
    private fb: FormBuilder,
    private profileService: ProfileService
  ) {
    this.profileForm = this.fb.group({
       username: [{ value: '', disabled: true }], 
      firstName: ['', Validators.required],
      lastName: ['', Validators.required],
      email: [{ value: '', disabled: true }],
      phone: [''],
      location: ['']
    });
  }

  ngOnInit(): void {
    this.loadCurrentUser();
    this.loadProfile();
  }

  // ==================== USER PROFILE ====================
  async loadCurrentUser(): Promise<void> {
    try {
      const storedId = localStorage.getItem('employeeId');
      if (storedId) {
        this.currentEmployeeId = storedId;
      } else {
        const profile = await this.authService.getUserProfile();
        const attributes = (profile as any)?.attributes;
        if (attributes?.employeeId && Array.isArray(attributes.employeeId) && attributes.employeeId.length > 0) {
          this.currentEmployeeId = attributes.employeeId[0];
          localStorage.setItem('employeeId', this.currentEmployeeId);
        } else {
          this.currentEmployeeId = 'unknown';
        }
      }
      this.employeeName = this.authService.getFullName() || 'Utilisateur';
    } catch {
      this.currentEmployeeId = 'unknown';
      this.employeeName = 'Utilisateur';
    }
  }

  getInitials(): string {
    if (!this.employeeName) return 'U';
    const names = this.employeeName.split(' ');
    if (names.length === 1) return names[0].charAt(0).toUpperCase();
    return (names[0].charAt(0) + names[names.length - 1].charAt(0)).toUpperCase();
  }

  // ==================== PROFILE METHODS ====================
  loadProfile(): void {
    this.loading = true;
    this.profileService.getMyProfile().subscribe({
      next: (profile) => {
        this.profile = profile;
        this.profileForm.patchValue({
           username: profile.username, // ✅ Ajout du username
          firstName: profile.firstName,
          lastName: profile.lastName,
          email: profile.email,
          phone: profile.phone || '',
          location: profile.location || ''
        });
        
        // Récupérer le nom du département
        this.departmentName = profile.departmentName || 'Non assigné';
        
        this.loading = false;
        this.loadMyNotesForNotifications(); // Charger les notifications après le profil
      },
      error: (err) => {
        console.error('❌ Erreur chargement profil:', err);
        this.error = 'Impossible de charger votre profil';
        this.loading = false;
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
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    
    this.submitting = true;
    this.error = '';

    const formValue = this.profileForm.value;
    
    // Construire l'objet avec uniquement les champs modifiables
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

    console.log('📤 Données envoyées:', updateData);

    this.profileService.updateMyProfile(updateData).subscribe({
      next: (response) => {
        this.submitting = false;
        this.editMode = false;
        this.loadProfile();
        
        // Afficher le modal de succès
        this.successMessage = 'Profil mis à jour avec succès';
        this.successDetails = 'Vos informations personnelles ont été modifiées.';
        this.showSuccessModal = true;
      },
      error: (err) => {
        this.submitting = false;
        this.error = err.error?.error || 'Erreur lors de la mise à jour';
        
        // Afficher l'erreur
        this.successMessage = 'Erreur';
        this.successDetails = this.error;
        this.showSuccessModal = true;
      }
    });
  }

  // ==================== NOTIFICATIONS ====================
  private loadMyNotesForNotifications(): void {
    // Cette méthode serait à implémenter si vous avez un service d'expense
    // Pour l'instant, on initialise avec des données vides
    this.notifications = [];
    this.notificationCount = 0;
  }

  markNotificationAsRead(notification: Notification): void {
    this.notificationService.markAsRead(notification.id);
    this.notificationCount = this.notificationService.getUnreadCountForEmployee(this.currentEmployeeId);
  }

  markAllNotificationsAsRead(): void {
    this.notificationService.markAllAsRead(this.currentEmployeeId);
    this.notificationCount = 0;
  }

  clearAllNotifications(): void {
    this.notificationService.clearForEmployee(this.currentEmployeeId);
    this.notifications = [];
    this.notificationCount = 0;
  }

  // ==================== PASSWORD MANAGEMENT ====================
  openPasswordModal(): void {
    this.showPasswordModal = true;
    this.passwordError = '';
  }

  onPasswordChange(passwordData: {currentPassword: string, newPassword: string}): void {
    this.profileService.changePassword({
      currentPassword: passwordData.currentPassword,
      newPassword: passwordData.newPassword,
      confirmPassword: passwordData.newPassword
    }).subscribe({
      next: () => {
        this.showPasswordModal = false;
        this.passwordError = '';
        this.successMessage = 'Mot de passe modifié avec succès';
        this.successDetails = 'Votre mot de passe a été changé.';
        this.showSuccessModal = true;
      },
      error: (err) => {
        this.passwordError = err.error?.error || 'Erreur lors du changement de mot de passe';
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

  // ==================== NAVIGATION ====================
  goBack(): void {
    this.router.navigate(['/employee-home']);
  }

  // ==================== LOGOUT ====================
  logout(): void {
    this.ui.showLogoutConfirm = true;
  }

  cancelLogout(): void {
    this.ui.showLogoutConfirm = false;
  }

  async confirmLogout(): Promise<void> {
    this.ui.showLogoutConfirm = false;
    await this.authService.logout();
  }

  // ==================== FORM VALIDATION ====================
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
}