import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ReimbursementLineItemComponent } from './reimbursement-line-item';

describe('ReimbursementLineItemComponent', () => {
  let component: ReimbursementLineItemComponent;
  let fixture: ComponentFixture<ReimbursementLineItemComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReimbursementLineItemComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ReimbursementLineItemComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
