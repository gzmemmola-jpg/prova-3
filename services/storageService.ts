import { Employee, Project, TimeEntry, LeaveRequest, CompanyConfig, CloudConfig } from '../types.ts';
import { supabaseService } from './supabaseService.ts';

// --- CONFIGURAZIONE DATABASE AZIENDALE (INTEGRATA) ---
// IMPORTANTE: Sostituisci le stringhe vuote qui sotto con i dati presi da Supabase (Project Settings -> API)
const APP_SUPABASE_URL = "https://wpekmhfqtqmdlhnzqmue.supabase.co"; 
const APP_SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndwZWttaGZxdHFtZGxobnpxbXVlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjM4NDQxMjEsImV4cCI6MjA3OTQyMDEyMX0._ywvUjnWG4cYQxSeySI7el_gHT_-_mJ3ErGDIOt5jNk"; 

// --- DATA GENERATOR UTILS ---
const SYSTEM_PROJECTS: Project[] = [
  { id: 'sys-trasferta', name: 'Trasferta', color: 'bg-indigo-500', isSystem: true },
  { id: 'sys-ferie', name: 'Ferie', color: 'bg-teal-500', isSystem: true },
  { id: 'sys-malattia', name: 'Malattia', color: 'bg-rose-500', isSystem: true },
  { id: 'sys-festivo', name: 'Festivo', color: 'bg-slate-400', isSystem: true },
  { id: 'sys-permesso', name: 'Permesso', color: 'bg-amber-500', isSystem: true },
];

const INITIAL_EMPLOYEES: Employee[] = [
  { id: 'e1', name: 'Mario Rossi', role: 'Senior Developer', isAdmin: false, isManager: false, assignedProjectIds: ['p1', 'p3'], username: 'mrossi', password: '1234' },
  { id: 'e2', name: 'Luigi Verdi', role: 'UX/UI Designer', isAdmin: false, isManager: false, assignedProjectIds: ['p2', 'p4'], username: 'lverdi', password: '1234' },
  { id: 'e3', name: 'Giulia Bianchi', role: 'IT Admin', isAdmin: true, isManager: false, assignedProjectIds: ['p3'], username: 'gbianchi', password: '1234' }, 
  { id: 'e4', name: 'Anna Neri', role: 'Marketing Specialist', isAdmin: false, isManager: false, assignedProjectIds: ['p4', 'p1'], username: 'aneri', password: '1234' },
  { id: 'e5', name: 'Marco Neri', role: 'Project Manager', isAdmin: false, isManager: true, assignedProjectIds: ['p1', 'p2', 'p4'], username: 'mneri', password: '1234' }, 
];

const INITIAL_PROJECTS: Project[] = [
  { id: 'p1', name: 'Sito Web Corporate', color: 'bg-blue-500', status: 'active', startDate: '2024-01-01' },
  { id: 'p2', name: 'App Mobile E-commerce', color: 'bg-green-500', status: 'active', startDate: '2024-02-15' },
  { id: 'p3', name: 'Infrastruttura Cloud', color: 'bg-purple-500', status: 'active', startDate: '2023-11-01' },
  { id: 'p4', name: 'Campagna Social Q1-Q2', color: 'bg-orange-500', status: 'closed', startDate: '2024-01-10' }, 
];

const STORAGE_KEYS = {
  ENTRIES: 'timesheet_entries',
  EMPLOYEES: 'timesheet_employees',
  PROJECTS: 'timesheet_projects',
  LEAVE_REQUESTS: 'timesheet_leave_requests',
  CURRENT_USER_ID: 'timesheet_current_user_id',
  COMPANY_CONFIG: 'timesheet_company_config',
  CLOUD_CONFIG: 'timesheet_cloud_config'
};

// --- MERGE HELPERS ---
const mergeDatasets = <T extends { id: string }>(local: T[], remote: T[]): T[] => {
    const map = new Map<string, T>();
    
    // 1. Load Remote first (Base truth)
    remote.forEach(item => map.set(item.id, item));
    
    // 2. Merge Local
    local.forEach(item => {
        if (!map.has(item.id)) {
            map.set(item.id, item);
        }
    });
    
    return Array.from(map.values());
};

export const storageService = {
  // --- CLOUD CONFIG ---
  getCloudConfig: (): CloudConfig => {
    // Se le costanti sono state riempite dall'utente, usiamo quelle (Modalità App Aziendale)
    if (APP_SUPABASE_URL && APP_SUPABASE_URL.includes('supabase.co') && APP_SUPABASE_KEY && !APP_SUPABASE_KEY.includes('INCOLLA_QUI')) {
        return {
            enabled: true,
            supabaseUrl: APP_SUPABASE_URL,
            supabaseKey: APP_SUPABASE_KEY,
            lastSync: localStorage.getItem('last_sync_timestamp') || undefined
        };
    }

    // Altrimenti fallback su localStorage (Modalità Sviluppo)
    const stored = localStorage.getItem(STORAGE_KEYS.CLOUD_CONFIG);
    if (stored) return JSON.parse(stored);
    return {
      enabled: false,
      supabaseUrl: '',
      supabaseKey: ''
    };
  },

  saveCloudConfig: (config: CloudConfig): void => {
    // Even if hardcoded, we save to local storage for consistency in other parts of the app
    localStorage.setItem(STORAGE_KEYS.CLOUD_CONFIG, JSON.stringify(config));
    supabaseService.initialize(config);
  },

  // --- SYNC LOGIC ---
  syncWithCloud: async (): Promise<{ success: boolean; message: string }> => {
    const config = storageService.getCloudConfig();
    
    // Check if hardcoded keys are missing
    if (!config.supabaseUrl || !config.supabaseKey) {
         return { success: false, message: 'Chiavi database non trovate. Inseriscile nel file services/storageService.ts' };
    }

    if (!supabaseService.initialize(config)) {
        return { success: false, message: 'Inizializzazione Supabase fallita.' };
    }

    try {
        // 1. Download Remote State
        const remoteData = await supabaseService.downloadState();
        
        if (remoteData) {
             // SMART MERGE STRATEGY
             const localEmployees = storageService.getEmployees();
             const localProjects = storageService.getProjects().filter(p => !p.isSystem);
             const localEntries = storageService.getEntries();
             const localRequests = storageService.getLeaveRequests();

             const remoteEmployees = remoteData.employees ? JSON.parse(remoteData.employees) : [];
             const remoteProjects = remoteData.projects ? JSON.parse(remoteData.projects) : [];
             const remoteEntries = remoteData.entries ? JSON.parse(remoteData.entries) : [];
             const remoteRequests = remoteData.leaveRequests ? JSON.parse(remoteData.leaveRequests) : [];

             const mergedEmployees = mergeDatasets(localEmployees, remoteEmployees);
             const mergedProjects = mergeDatasets(localProjects, remoteProjects);
             const mergedEntries = mergeDatasets(localEntries, remoteEntries);
             const mergedRequests = mergeDatasets(localRequests, remoteRequests);
             
             const finalConfig = remoteData.config || localStorage.getItem(STORAGE_KEYS.COMPANY_CONFIG);

             // 2. Update Local Storage
             localStorage.setItem(STORAGE_KEYS.EMPLOYEES, JSON.stringify(mergedEmployees));
             localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(mergedProjects));
             localStorage.setItem(STORAGE_KEYS.ENTRIES, JSON.stringify(mergedEntries));
             localStorage.setItem(STORAGE_KEYS.LEAVE_REQUESTS, JSON.stringify(mergedRequests));
             if (finalConfig) localStorage.setItem(STORAGE_KEYS.COMPANY_CONFIG, finalConfig);

             // 3. Push Merged State back
             const mergedState = {
                employees: JSON.stringify(mergedEmployees),
                projects: JSON.stringify(mergedProjects),
                entries: JSON.stringify(mergedEntries),
                leaveRequests: JSON.stringify(mergedRequests),
                config: finalConfig,
                timestamp: new Date().toISOString()
             };
             
             await supabaseService.uploadState(mergedState);

             localStorage.setItem('last_sync_timestamp', new Date().toISOString());
             
             return { success: true, message: 'Sincronizzazione completata.' };
        } else {
             // UPLOAD LOCAL (First Time or Empty DB)
             const localData = JSON.parse(storageService.exportData());
             await supabaseService.uploadState(localData);
             localStorage.setItem('last_sync_timestamp', new Date().toISOString());
             return { success: true, message: 'Dati iniziali caricati sul Cloud.' };
        }

    } catch (e: any) {
        console.error("Sync failed", e);
        // Auto-recovery for empty table
        if (e.message && (e.message.includes('JSON object requested, multiple (or no) rows returned') || e.code === 'PGRST116')) {
             try {
                const localData = JSON.parse(storageService.exportData());
                await supabaseService.uploadState(localData);
                localStorage.setItem('last_sync_timestamp', new Date().toISOString());
                return { success: true, message: 'Database inizializzato con successo.' };
             } catch (innerE) {
                 return { success: false, message: 'Errore inizializzazione cloud.' };
             }
        }
        return { success: false, message: 'Errore sync: ' + (e.message || 'Errore sconosciuto') };
    }
  },

  forcePushToCloud: async (): Promise<{ success: boolean; message: string }> => {
      const config = storageService.getCloudConfig();
      if (!config.enabled || !supabaseService.initialize(config)) return { success: false, message: 'Cloud non configurato' };
      try {
          const localData = JSON.parse(storageService.exportData());
          await supabaseService.uploadState(localData);
          localStorage.setItem('last_sync_timestamp', new Date().toISOString());
          return { success: true, message: 'Dati locali forzati sul cloud.' };
      } catch (e: any) {
          return { success: false, message: 'Upload fallito: ' + e.message };
      }
  },

  // --- COMPANY CONFIG ---
  getCompanyConfig: (): CompanyConfig => {
    const stored = localStorage.getItem(STORAGE_KEYS.COMPANY_CONFIG);
    if (stored) return JSON.parse(stored);
    return {
      name: 'TimeSheet Pro',
      piva: '',
      address: ''
    };
  },

  saveCompanyConfig: (config: CompanyConfig): void => {
    localStorage.setItem(STORAGE_KEYS.COMPANY_CONFIG, JSON.stringify(config));
  },

  // --- EMPLOYEES ---
  getEmployees: (): Employee[] => {
    const stored = localStorage.getItem(STORAGE_KEYS.EMPLOYEES);
    if (stored) {
      const employees: Employee[] = JSON.parse(stored);
      return employees.map(e => ({
        ...e,
        isAdmin: e.isAdmin !== undefined ? e.isAdmin : (e.role === 'Project Manager' || e.role === 'IT Admin'),
        isManager: e.isManager !== undefined ? e.isManager : false,
        assignedProjectIds: e.assignedProjectIds || [],
        username: e.username || e.name.charAt(0).toLowerCase() + e.name.split(' ')[1]?.toLowerCase(),
        password: e.password || '1234'
      }));
    }
    // Default fallback if nothing exists locally yet
    return INITIAL_EMPLOYEES;
  },

  saveEmployee: (employee: Employee): void => {
    const employees = storageService.getEmployees();
    const index = employees.findIndex(e => e.id === employee.id);
    if (index >= 0) {
      employees[index] = employee;
    } else {
      employees.push(employee);
    }
    localStorage.setItem(STORAGE_KEYS.EMPLOYEES, JSON.stringify(employees));
  },

  deleteEmployee: (id: string): void => {
    const employees = storageService.getEmployees().filter(e => e.id !== id);
    localStorage.setItem(STORAGE_KEYS.EMPLOYEES, JSON.stringify(employees));
  },

  // --- PROJECTS ---
  getProjects: (): Project[] => {
    const stored = localStorage.getItem(STORAGE_KEYS.PROJECTS);
    let userProjects: Project[] = [];
    if (stored) {
      userProjects = JSON.parse(stored);
      userProjects = userProjects.map(p => ({
        ...p,
        status: p.status || 'active',
        startDate: p.startDate || new Date().toISOString().slice(0, 10)
      }));
    } else {
      userProjects = INITIAL_PROJECTS;
    }
    const cleanUserProjects = userProjects.filter(p => !p.isSystem);
    return [...cleanUserProjects, ...SYSTEM_PROJECTS];
  },

  saveProject: (project: Project): void => {
    if (project.isSystem) return;
    const allProjects = storageService.getProjects();
    const userProjects = allProjects.filter(p => !p.isSystem);
    const index = userProjects.findIndex(p => p.id === project.id);
    if (index >= 0) {
      userProjects[index] = project;
    } else {
      userProjects.push(project);
    }
    localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(userProjects));
  },

  deleteProject: (id: string): void => {
    const allProjects = storageService.getProjects();
    const userProjects = allProjects.filter(p => !p.isSystem && p.id !== id);
    localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(userProjects));
  },

  // --- ENTRIES ---
  getEntries: (): TimeEntry[] => {
    const stored = localStorage.getItem(STORAGE_KEYS.ENTRIES);
    return stored ? JSON.parse(stored) : [];
  },

  addEntry: (entry: TimeEntry): void => {
    const entries = storageService.getEntries();
    entries.push(entry);
    localStorage.setItem(STORAGE_KEYS.ENTRIES, JSON.stringify(entries));
  },

  deleteEntry: (id: string): void => {
    const entries = storageService.getEntries().filter(e => e.id !== id);
    localStorage.setItem(STORAGE_KEYS.ENTRIES, JSON.stringify(entries));
  },

  // --- LEAVE REQUESTS ---
  getLeaveRequests: (): LeaveRequest[] => {
    const stored = localStorage.getItem(STORAGE_KEYS.LEAVE_REQUESTS);
    return stored ? JSON.parse(stored) : [];
  },

  saveLeaveRequest: (request: LeaveRequest): void => {
    const requests = storageService.getLeaveRequests();
    const index = requests.findIndex(r => r.id === request.id);
    if (index >= 0) {
      requests[index] = request;
    } else {
      requests.push(request);
    }
    localStorage.setItem(STORAGE_KEYS.LEAVE_REQUESTS, JSON.stringify(requests));
  },

  deleteLeaveRequest: (id: string): void => {
    const requests = storageService.getLeaveRequests().filter(r => r.id !== id);
    localStorage.setItem(STORAGE_KEYS.LEAVE_REQUESTS, JSON.stringify(requests));
  },

  // --- AUTH & SESSION ---
  getCurrentUser: (): Employee | null => {
    const employees = storageService.getEmployees();
    const storedId = localStorage.getItem(STORAGE_KEYS.CURRENT_USER_ID);
    if (storedId) {
      const found = employees.find(e => e.id === storedId);
      if (found) return found;
    }
    return null;
  },

  setCurrentUser: (id: string): void => {
    localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, id);
  },

  logout: (): void => {
    localStorage.removeItem(STORAGE_KEYS.CURRENT_USER_ID);
  },

  updatePassword: (userId: string, newPassword: string): void => {
    const employees = storageService.getEmployees();
    const index = employees.findIndex(e => e.id === userId);
    if (index >= 0) {
      employees[index].password = newPassword;
      localStorage.setItem(STORAGE_KEYS.EMPLOYEES, JSON.stringify(employees));
    }
  },

  // --- SYSTEM BACKUP & RESTORE ---
  exportData: (): string => {
    const data = {
      employees: localStorage.getItem(STORAGE_KEYS.EMPLOYEES),
      projects: localStorage.getItem(STORAGE_KEYS.PROJECTS),
      entries: localStorage.getItem(STORAGE_KEYS.ENTRIES),
      leaveRequests: localStorage.getItem(STORAGE_KEYS.LEAVE_REQUESTS),
      config: localStorage.getItem(STORAGE_KEYS.COMPANY_CONFIG),
      timestamp: new Date().toISOString()
    };
    return JSON.stringify(data, null, 2);
  },

  importData: (jsonString: string, reload = true): boolean => {
    try {
      const data = JSON.parse(jsonString);
      if (data.employees) localStorage.setItem(STORAGE_KEYS.EMPLOYEES, data.employees);
      if (data.projects) localStorage.setItem(STORAGE_KEYS.PROJECTS, data.projects);
      if (data.entries) localStorage.setItem(STORAGE_KEYS.ENTRIES, data.entries);
      if (data.leaveRequests) localStorage.setItem(STORAGE_KEYS.LEAVE_REQUESTS, data.leaveRequests);
      if (data.config) localStorage.setItem(STORAGE_KEYS.COMPANY_CONFIG, data.config);
      if (reload) window.location.reload();
      return true;
    } catch (e) {
      console.error("Import failed", e);
      return false;
    }
  },

  resetSystem: (): void => {
    localStorage.clear();
    window.location.reload();
  }
};