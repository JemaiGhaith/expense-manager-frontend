import { Component } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { BrowserModule } from '@angular/platform-browser';

@Component({
  selector: 'app-add-note',
  imports: [
    ReactiveFormsModule],
  templateUrl: './add-note.html',
  styleUrl: './add-note.scss',
})
export class AddNote {
  noteForm!: FormGroup;

  constructor(private fb: FormBuilder) {
    this.initForm();
  }

  initForm(): void {
    this.noteForm = this.fb.group({
      date: ['', Validators.required],
      description: ['', Validators.required],
      employeeId: ['', Validators.required],
      lines: this.fb.array([])
    });

    this.addLine(); // une ligne par défaut
  }

  get lines(): FormArray {
    return this.noteForm.get('lines') as FormArray;
  }

  addLine(): void {
    this.lines.push(
      this.fb.group({
        categoryId: ['', Validators.required],
        projectId: ['', Validators.required],
        amount: ['', [Validators.required, Validators.min(0.1)]],
        description: ['', Validators.required]
      })
    );
  }

  removeLine(index: number): void {
    this.lines.removeAt(index);
  }

  submit(): void {
    if (this.noteForm.invalid) {
      this.noteForm.markAllAsTouched();
      return;
    }

    const payload = {
      note: {
        date: this.noteForm.value.date,
        description: this.noteForm.value.description,
        employeeId: this.noteForm.value.employeeId
      },
      lines: this.noteForm.value.lines
    };

    console.log('Payload envoyé au backend :', payload);

    // TODO : appeler ExpenseService.createExpenseNote(payload)
  }
}

