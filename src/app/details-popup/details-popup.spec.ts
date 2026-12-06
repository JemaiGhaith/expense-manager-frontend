import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DetailsPopup } from './details-popup';

describe('DetailsPopup', () => {
  let component: DetailsPopup;
  let fixture: ComponentFixture<DetailsPopup>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DetailsPopup]
    })
    .compileComponents();

    fixture = TestBed.createComponent(DetailsPopup);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
