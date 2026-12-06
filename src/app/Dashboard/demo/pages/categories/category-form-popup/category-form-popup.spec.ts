import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CategoryFormPopup } from './category-form-popup';

describe('CategoryFormPopup', () => {
  let component: CategoryFormPopup;
  let fixture: ComponentFixture<CategoryFormPopup>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CategoryFormPopup]
    })
    .compileComponents();

    fixture = TestBed.createComponent(CategoryFormPopup);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
