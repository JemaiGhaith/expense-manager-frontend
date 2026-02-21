export interface ExpenseNote {
  type: string;
  id?: number;
  employeeId: string;
  employeeName?: string; // <-- add this
  projectId: number;
  status?: ExpenseStatus;
  totalAmount?: number;
  managerComment?: string;
  noteDescription?: string;
  createdAt?: string;
  updatedAt?: string;
  accordPath?: string; 
   expenseLines?: ExpenseLine[]; // ✅ AJOUTEZ CETTE LIGNE
}

export interface ExpenseLine {
  id?: number;
  expenseNoteId?: number;
  categoryId: number;
  amount: number;
  expenseDate: string;
  description: string;
  justificatifPath?: string;
}

export interface Category {
  id?: number;
  name: string;
  plafond?: number;
  description?: string;
}

export interface Project {
  id?: number;
  name: string;
  code: string;
}

export enum ExpenseStatus {
  EN_ATTENTE = 'EN_ATTENTE',
  VALIDEE = 'VALIDEE',
  REFUSEE = 'REFUSEE',
  REMBOURSEE = 'REMBOURSEE'
}