import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ValidatedNotesListComponent } from './validated-notes-list';

describe('ValidatedNotesListComponent', () => {
  let component: ValidatedNotesListComponent;
  let fixture: ComponentFixture<ValidatedNotesListComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ValidatedNotesListComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ValidatedNotesListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
