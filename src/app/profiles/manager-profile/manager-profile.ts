import { Component, OnInit, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { AuthService } from '../../../services/auth.service';
import { UserProfile, ProfileService } from '../../../services/profile.service';
import { Router } from '@angular/router';
import { CardComponent } from '../../Dashboard/theme/shared/components/card/card.component';
import { NgScrollbarModule } from 'ngx-scrollbar';
import { NavLeftComponent } from '../../Dashboard/theme/layout/admin/nav-bar/nav-left/nav-left.component';
import { NavRightComponent } from '../../Dashboard/theme/layout/admin/nav-bar/nav-right/nav-right.component';
import { NavGroupComponent } from '../../Dashboard/theme/layout/admin/navigation/nav-content/nav-group/nav-group.component';
import { SharedModule } from '../../Dashboard/theme/shared/shared.module';
import { PasswordModalComponent } from '../../Dashboard/demo/pages/password-modal/password-modal'; // ✅ AJOUTER
import { SuccessModalComponent } from '../../Dashboard/demo/pages/succes-modal/succes-modal'; // ✅ AJOUTER
import { RouterModule } from '@angular/router';
import { CurrencyConvertPipe } from '../../pipes/currency-convert.pipe';
import { Currency, CurrencyService } from '../../../services/currency.service';

@Component({
  selector: 'app-manager-profile',
  standalone: true,
  imports: [
    RouterModule,
    CommonModule, 
    ReactiveFormsModule, 
    FormsModule,
    NgScrollbarModule,
    NavGroupComponent,
    CardComponent,
    SharedModule,
    NavLeftComponent,
    NavRightComponent,
    PasswordModalComponent, // ✅ AJOUTER
    SuccessModalComponent ,   // ✅ AJOUTER
    CurrencyConvertPipe // ✅ AJOUTÉ

  ],
  templateUrl: './manager-profile.html',
  styleUrls: ['./manager-profile.scss']
})
export class ManagerProfileComponent implements OnInit {
  profileForm: FormGroup;
  profile: UserProfile | null = null;
  loading = false;
  submitting = false;
  error = '';
  success = '';
  editMode = false;

  // public props
  menuClass: boolean;
  collapseStyle: string;
  windowWidth: number;
departmentName: string = '';
  NavCollapse = output();
  NavCollapsedMob = output();

  ui = { showLogoutConfirm: false };

  // ✅ Propriétés pour les modals
  showSuccessModal = false;
  successMessage = '';
  successDetails = '';

  showPasswordModal = false;
  passwordError = '';
  // ✅ Propriétés pour les devises
  currencies: Currency[] = [];
  currentCurrency!: Currency;
  constructor(
    private fb: FormBuilder,
    private profileService: ProfileService,
    private authService: AuthService,
    private router: Router,
    private currencyService: CurrencyService   // ✅ ADD THIS

  ) {
    this.profileForm = this.fb.group({
       username: [{ value: '', disabled: true }], 
      firstName: ['', Validators.required],
      lastName: ['', Validators.required],
      email: [{ value: '', disabled: true }],
      phone: [''],
      location: ['']
    });
    this.menuClass = false;
    this.collapseStyle = 'none';
    this.windowWidth = window.innerWidth;
  }

  ngOnInit(): void {
    this.loadProfile();
    this.initializeCurrency(); // ✅ AJOUTÉ
  }
initializeCurrency(): void {
  // Load available currencies
  this.currencies = this.currencyService.getCurrencies();

  // Get current selected currency
  this.currentCurrency = this.currencyService.getCurrentCurrency();

  // Subscribe to changes
  this.currencyService.currentCurrency$.subscribe(currency => {
    this.currentCurrency = currency;
  });
}
  changeCurrency(currencyCode: string): void {
    this.currencyService.setCurrentCurrency(currencyCode);
    const employeeId = localStorage.getItem('employeeId');
    if (employeeId) {
      this.currencyService.saveUserPreference(employeeId, currencyCode);
    }
  }
 loadProfile(): void {
  this.loading = true;
  this.profileService.getMyProfile().subscribe({
    next: (profile) => {
      this.profile = profile;
      this.profileForm.patchValue({
        username: profile.username,
        firstName: profile.firstName,
        lastName: profile.lastName,
        email: profile.email,
        phone: profile.phone || '',
        location: profile.location || ''
      });
      
      // ✅ Récupérer le nom du département
      this.departmentName = profile.departmentName || 'Non assigné';
      
      this.loading = false;
    },
    error: (err) => {
      this.error = 'Impossible de charger votre profil';
      this.loading = false;
    }
  });
}
  toggleEditMode(): void {
    this.editMode = !this.editMode;
  }

  cancelEdit(): void {
    if (this.profile) {
      this.profileForm.patchValue({
        username: this.profile.username,
        firstName: this.profile.firstName,
        lastName: this.profile.lastName,
        email: this.profile.email,
        phone: this.profile.phone || '',
        location: this.profile.location || ''
      });
    }
    this.editMode = false;
  }

  // ✅ Mise à jour du profil avec filtre des champs sensibles
  onSubmit(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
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
        
        // ✅ Afficher l'erreur
        this.successMessage = 'Erreur';
        this.successDetails = this.error;
        this.showSuccessModal = true;
      }
    });
  }

  // ✅ Gestion du changement de mot de passe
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

  goBack(): void {
    this.router.navigate(['/manager-home']);
  }
  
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

  navMob(): void {}

  fireOutClick(): void {}

  toggleMobOption() {
    this.menuClass = !this.menuClass;
    this.collapseStyle = this.menuClass ? 'block' : 'none';
  }

  navCollapse() {
    if (this.windowWidth >= 992) {
      this.NavCollapse.emit();
    }
  }

  navCollapseMob() {
    if (this.windowWidth < 992) {
      this.NavCollapsedMob.emit();
    }
  }
}