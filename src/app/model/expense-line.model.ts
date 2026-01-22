export interface ExpenseLine {
  id?: number;
  expenseNoteId: number;
  categoryId: number;
  amount: number;
  expenseDate: string; // ISO date string, ex: '2026-01-22'
  description: string;
  justificatifPath?: string;
}
