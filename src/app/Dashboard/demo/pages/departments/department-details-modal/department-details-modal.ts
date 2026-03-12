import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DepartmentResponse } from '../../../../../model/department.model';

@Component({
  selector: 'app-department-details-modal',
  standalone: true,
  imports: [CommonModule],
  templateUrl:'./department-details-modal.html',
  styleUrls: ['./department-details-modal.scss']
})
export class DepartmentDetailsModalComponent {
  @Input() department: DepartmentResponse | null = null;
  @Output() close = new EventEmitter<void>();

  onClose(): void {
    this.close.emit();
  }

  formatDate(date: string | undefined): string {
    if (!date) return '-';
    return new Date(date).toLocaleDateString('fr-TN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }
}