import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MyExpenseNotes } from './my-expense-notes';

describe('MyExpenseNotes', () => {
  let component: MyExpenseNotes;
  let fixture: ComponentFixture<MyExpenseNotes>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MyExpenseNotes]
    })
    .compileComponents();

    fixture = TestBed.createComponent(MyExpenseNotes);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
