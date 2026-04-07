import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AdminNotificationBell } from './admin-notification-bell';

describe('AdminNotificationBell', () => {
  let component: AdminNotificationBell;
  let fixture: ComponentFixture<AdminNotificationBell>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminNotificationBell]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AdminNotificationBell);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
