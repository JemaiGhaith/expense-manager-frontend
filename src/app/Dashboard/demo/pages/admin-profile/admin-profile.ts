import { Component, HostListener, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../../services/auth.service';
import { DepartmentAdminService } from '../../../../../services/department-admin.service';
import { UserProfile, ProfileService } from '../../../../../services/profile.service';
import { DepartmentResponse } from '../../../../model/department.model';
import { Footer } from '../../../theme/layout/admin/footer/footer';
import { NavBarComponent } from '../../../theme/layout/admin/nav-bar/nav-bar.component';
import { NavigationComponent } from '../../../theme/layout/admin/navigation/navigation.component';
import { CardComponent } from '../../../theme/shared/components/card/card.component';
import { LayoutStateService } from '../../../theme/shared/service/layout-state.service';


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
    Footer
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
  
  loading = false;
  submitting = false;
  error = '';
  success = '';
  
  editMode = false;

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
    this.loading = true;
    this.profileService.getMyProfile().subscribe({
      next: (profile) => {
        this.profile = profile;
        this.populateForm(profile);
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

  private populateForm(profile: UserProfile): void {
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
  }

  toggleEditMode(): void {
    this.editMode = !this.editMode;
    this.error = '';
    this.success = '';
  }

  cancelEdit(): void {
    if (this.profile) {
      this.populateForm(this.profile);
    }
    this.editMode = false;
  }

  onSubmit(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      this.error = 'Veuillez corriger les erreurs';
      return;
    }

    this.submitting = true;
    this.error = '';
    this.success = '';

    const formValue = this.profileForm.value;
    
    const updateData: any = {};
    
    if (formValue.firstName !== this.profile?.firstName) {
      updateData.firstName = formValue.firstName;
    }
    if (formValue.lastName !== this.profile?.lastName) {
      updateData.lastName = formValue.lastName;
    }
    if (formValue.email !== this.profile?.email) {
      updateData.email = formValue.email;
    }
    if (formValue.phone !== this.profile?.phone) {
      updateData.phone = formValue.phone;
    }
    if (formValue.location !== this.profile?.location) {
      updateData.location = formValue.location;
    }

    if (Object.keys(updateData).length === 0) {
      this.editMode = false;
      this.submitting = false;
      return;
    }

    this.profileService.updateProfile(updateData).subscribe({
      next: () => {
        this.submitting = false;
        this.success = 'Profil mis à jour avec succès';
        this.loadProfile();
        setTimeout(() => {
          this.editMode = false;
          this.success = '';
        }, 2000);
      },
      error: (err) => {
        this.submitting = false;
        this.error = err.error?.error || 'Erreur lors de la mise à jour';
      }
    });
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