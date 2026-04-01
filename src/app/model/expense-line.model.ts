export interface ExpenseLine {
  id?: number;
  expenseNoteId?: number;
  categoryId: number;
  amount: number;
  expenseDate: string;
  description: string;
  justificatifPath?: string;
  // ✅ Ajouter ces propriétés
  isAnomalyDepense?: boolean;
  anomalyExpenseMessage?: string;
  [key: string]: any; // Pour les autres propriétés dynamiques
}