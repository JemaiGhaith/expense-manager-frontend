// src/app/model/expense-note.model.ts

export interface ExpenseNote {
  type: string;
  id?: number;
  employeeId: string;
  employeeName?: string;
  projectId: number;
  status?: ExpenseStatus;
  totalAmount?: number;
  reimbursedAmount?: number;  // ← Ajouter cette ligne

  // ✅ Ancien champ (pour compatibilité)
  managerComment?: string;
  
  // ✅ NOUVEAUX CHAMPS UNIFIÉS
  decisionComment?: string;     // Commentaire de la décision (manager ou admin)
  decidedBy?: string;           // Qui a décidé (ex: "M:Jean" ou "Admin")
  decidedAt?: string;           // Date de la décision
  
  noteDescription?: string;
  createdAt?: string;
  updatedAt?: string;
  accordPath?: string; 
  expenseLines?: ExpenseLine[];
  
  // ✅ Champs de rejet (pour compatibilité)
  rejectionComment?: string;
  rejectedBy?: string;
  rejectedAt?: Date | string;
  rejectionReason?: string;

  aiAnalysisResult :string;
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