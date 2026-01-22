export enum UserRole {
  ADMIN = 'ADMIN',
  USER = 'USER'
}

export interface User {
  id?: number;
  username: string;
  email: string;
  password: string;
  role: UserRole;
  active: boolean;
  createdAt?: string; // ISO date string
}
