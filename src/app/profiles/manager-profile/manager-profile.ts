import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { AuthService } from '../../../services/auth.service';
import { UserProfile, ProfileService } from '../../../services/profile.service';
import { Router } from '@angular/router';


@Component({
  selector: 'app-manager-profile',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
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

  constructor(
    private fb: FormBuilder,
    private profileService: ProfileService,
    private authService: AuthService,
    private router: Router
  ) {
    this.profileForm = this.fb.group({
      firstName: ['', Validators.required],
      lastName: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      phone: [''],
      location: ['']
    });
  }

  ngOnInit(): void {
    this.loadProfile();
  }

  loadProfile(): void {
    this.loading = true;
    this.profileService.getMyProfile().subscribe({
      next: (profile) => {
        this.profile = profile;
        this.profileForm.patchValue({
          firstName: profile.firstName,
          lastName: profile.lastName,
          email: profile.email,
          phone: profile.phone || '',
          location: profile.location || ''
        });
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
    if (this.profileForm.invalid) return;
    
    this.submitting = true;
    this.profileService.updateProfile(this.profileForm.value).subscribe({
      next: () => {
        this.success = 'Profil mis à jour';
        this.loadProfile();
        setTimeout(() => {
          this.editMode = false;
          this.success = '';
        }, 2000);
      },
      error: () => {
        this.error = 'Erreur de mise à jour';
        this.submitting = false;
      }
    });
  }

  goBack(): void {
    this.router.navigate(['/manager-home']);
  }
}