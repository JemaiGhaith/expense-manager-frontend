import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PaymentConfirmationModalComponent } from './payment-confirmation-modal';

describe('PaymentConfirmationModalComponent', () => {
  let component: PaymentConfirmationModalComponent;
  let fixture: ComponentFixture<PaymentConfirmationModalComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PaymentConfirmationModalComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(PaymentConfirmationModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
