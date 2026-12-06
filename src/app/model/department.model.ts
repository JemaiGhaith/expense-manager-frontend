// ====================
// DEPARTMENT INTERFACES
// ====================

export enum DepartmentStatus {
  ACTIF = 'ACTIF',
  INACTIF = 'INACTIF'
}

export const DepartmentStatusLabels: { [key in DepartmentStatus]: string } = {
  [DepartmentStatus.ACTIF]: 'Actif',
  [DepartmentStatus.INACTIF]: 'Inactif'
};

export interface Department {
  id?: number;
  name: string;
  code: string;
  status: DepartmentStatus;
  description?: string;
  email?: string;
  phone?: string;
  location?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DepartmentRequest {
  name: string;
  code: string;
  status: DepartmentStatus;
  description?: string;
  email?: string;
  phone?: string;
  location?: string;
}

export interface DepartmentResponse {
  id: number;
  name: string;
  code: string;
  status: DepartmentStatus;
  description: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  createdAt: string;
  updatedAt: string;
}