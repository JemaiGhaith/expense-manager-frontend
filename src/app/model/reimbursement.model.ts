// src/app/model/reimbursement.model.ts

// Enums
export enum PaymentMethod {
    VIREMENT = 'VIREMENT',
    ESPECES = 'ESPECES',
    CHEQUE = 'CHEQUE'
}

export enum PaymentOrderStatus {
    EN_ATTENTE = 'EN_ATTENTE',
    PAYE = 'PAYE',
    ANNULE = 'ANNULE'
}

export enum ExpenseStatus {
    EN_ATTENTE = 'EN_ATTENTE',
    VALIDEE = 'VALIDEE',
    REFUSEE = 'REFUSEE',
    REMBOURSEE = 'REMBOURSEE'
}

// Pour les libellés affichage
export const PaymentOrderStatusLabels = {
    [PaymentOrderStatus.EN_ATTENTE]: 'En attente',
    [PaymentOrderStatus.PAYE]: 'Payé',
    [PaymentOrderStatus.ANNULE]: 'Annulé'
};

export const PaymentMethodLabels = {
    [PaymentMethod.VIREMENT]: 'Virement bancaire',
    [PaymentMethod.ESPECES]: 'Espèces',
    [PaymentMethod.CHEQUE]: 'Chèque'
};

// Interfaces
export interface ExpenseNote {
    id: number;
    employeeId: string;
    projectId: number;
    projectName?: string;
    status: ExpenseStatus;
    totalAmount: number;
    managerComment?: string;
    createdAt: string;
    updatedAt: string;
    accordPath?: string;
}

export interface ExpenseLine {
    id: number;
    expenseNoteId: number;
    categoryId: number;
    categoryName?: string;
    amount: number;
    expenseDate: string;
    description: string;
    justificatifPath?: string;
    [key: string]: any; // Pour les champs dynamiques
}

export interface ReimbursementLimit {
    originalAmount: number;
    categoryCeiling: number;
    maxPartialAmount: number;
    categoryName: string;
    exceedsCeiling: boolean;
    warning: string | null;
}

export interface LineReimbursement {
    lineId: number;
    reimbursedAmount: number | null;
    comment?: string;
}

export interface ReimbursementRequest {
    expenseNoteId: number;
    paymentMethod?: PaymentMethod;
    paymentReference?: string;
    adminComment?: string;
    lines: LineReimbursement[];
}

export interface ReimbursedLine {
    lineId: number;
    description: string;
    originalAmount: number;
    reimbursedAmount: number;
    isFullyReimbursed: boolean;
    categoryName: string;
    adminComment?: string;
}

export interface PaymentOrder {
    id: number;
    expenseNoteId: number;
    employeeId: string;
    employeeName: string;
    totalAmount: number;
    status: PaymentOrderStatus;
    paymentMethod?: PaymentMethod;
    paymentDate?: string;
    paymentReference?: string;
    adminComment?: string;
    createdAt: string;
    reimbursedLines: ReimbursedLine[];
}

export interface PaymentOrderFilters {
    status?: PaymentOrderStatus;
    startDate?: string;
    endDate?: string;
}