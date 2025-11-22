
export interface Employee {
  id: string;
  name: string;
  role: string;
  isAdmin?: boolean; // Flag per admin tecnico
  isManager?: boolean; // Flag per Manager (superiore, approva ferie)
  assignedProjectIds?: string[]; // ID dei progetti a cui il dipendente è assegnato
  username?: string; // Username per login
  password?: string; // Password per login
}

export interface CompanyConfig {
  name: string;
  piva: string;
  address: string;
}

export interface CloudConfig {
  enabled: boolean;
  supabaseUrl: string;
  supabaseKey: string;
  lastSync?: string;
}

export interface Project {
  id: string;
  name: string;
  color: string;
  isSystem?: boolean; // Flag per categorie speciali (Ferie, Malattia, ecc.)
  startDate?: string; // Data inizio progetto (ISO YYYY-MM-DD)
  status?: 'active' | 'closed'; // Stato del progetto
}

export interface TimeEntry {
  id: string;
  employeeId: string;
  projectId: string;
  date: string; // ISO string YYYY-MM-DD
  hours: number;
  description: string;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  type: 'Ferie' | 'Permesso' | 'Malattia';
  status: 'pending' | 'approved' | 'rejected';
  notes?: string;
  approvedBy?: string; // Nome del manager che ha approvato
  hours?: number; // Opzionale: numero di ore se è un permesso orario
}

export enum ViewState {
  TIMESHEET = 'TIMESHEET',
  LEAVE_PLAN = 'LEAVE_PLAN',
  REPORTS = 'REPORTS',
  AI_INSIGHTS = 'AI_INSIGHTS',
  PROJECTS = 'PROJECTS',
  SETTINGS = 'SETTINGS'
}