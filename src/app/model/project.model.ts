// ====================
// PROJECT INTERFACES
// ====================

export enum ProjectStatus {
  ACTIF = 'ACTIF',
  INACTIF = 'INACTIF',
  CLOTURE = 'CLOTURE'
}

export const ProjectStatusLabels: { [key in ProjectStatus]: string } = {
  [ProjectStatus.ACTIF]: 'Actif',
  [ProjectStatus.INACTIF]: 'Inactif',
  [ProjectStatus.CLOTURE]: 'Clôturé'
};

export interface Project {
  id?: number;
  name: string;
  code: string;
  departmentId: number;
  status: ProjectStatus;
  description?: string;
  budget?: number;
  startDate?: string;
  endDate?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProjectRequest {
  name: string;
  code: string;
  departmentId: number;
  status: ProjectStatus;
  description?: string;
  budget?: number;
  startDate?: string;
  endDate?: string;
  employeeIds?: string[]; // IDs Keycloak des membres

}

export interface ProjectResponse {
  id: number;
  name: string;
  code: string;
  departmentId: number;
  status: ProjectStatus;
  description: string | null;
  budget: number | null;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  updatedAt: string;
}

// Pour le dropdown des départements (à adapter selon votre structure)
export interface Department {
  id: number;
  name: string;
  code: string;
}


export interface ProjectResponseDTO {
  id: number;
  name: string;
  code: string;
  departmentId: number;
  status: ProjectStatus;
  description?: string;
  budget?: number;
  startDate?: string;
  endDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectBudgetUsage {
  id: number;
  name: string;
  code: string;
  status: ProjectStatus;
  budget: number;
  totalExpenses: number;
  usage: number;
  remaining: number;
}