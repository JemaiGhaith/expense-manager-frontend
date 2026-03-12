import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DepartmentDetailsModal } from './department-details-modal';

describe('DepartmentDetailsModal', () => {
  let component: DepartmentDetailsModal;
  let fixture: ComponentFixture<DepartmentDetailsModal>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DepartmentDetailsModal]
    })
    .compileComponents();

    fixture = TestBed.createComponent(DepartmentDetailsModal);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
