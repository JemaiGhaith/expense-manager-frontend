import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ExpenseNotes } from './expense-notes';

describe('ExpenseNotes', () => {
  let component: ExpenseNotes;
  let fixture: ComponentFixture<ExpenseNotes>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExpenseNotes]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ExpenseNotes);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
