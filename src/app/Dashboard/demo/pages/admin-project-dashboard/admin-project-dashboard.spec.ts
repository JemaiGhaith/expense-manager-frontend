import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AdminProjectDashboard } from './admin-project-dashboard';

describe('AdminProjectDashboard', () => {
  let component: AdminProjectDashboard;
  let fixture: ComponentFixture<AdminProjectDashboard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminProjectDashboard]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AdminProjectDashboard);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
