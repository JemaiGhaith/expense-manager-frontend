export interface ProjectBudgetUsage {
  id: number;
  name: string;
  code: string;
  status: string;
  budget: number;
  totalExpenses: number;
  usage: number;
  remaining: number;
}

export interface EmployeeProjectConsumption {
  employeeId: string;
  employeeName: string;
  totalAmount: number;
  noteCount: number;
  percentageOfBudget: number;
}