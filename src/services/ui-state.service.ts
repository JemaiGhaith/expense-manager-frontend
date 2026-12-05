import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class UiStateService {
  private _showLogoutConfirm = false;

  get showLogoutConfirm(): boolean {
    return this._showLogoutConfirm;
  }

  set showLogoutConfirm(value: boolean) {
    console.log('UiStateService.showLogoutConfirm set to:', value);
    this._showLogoutConfirm = value;
  }
}
