import React, { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar.tsx';
import { Timesheet } from './components/Timesheet.tsx';
import { Reports } from './components/Reports.tsx';
import { AIAnalysis } from './components/AIAnalysis.tsx';
import { ProjectManager } from './components/ProjectManager.tsx';
import { LeavePlan } from './components/LeavePlan.tsx';
import { Login } from './components/Login.tsx';
import { Settings } from './components/Settings.tsx';
import { storageService } from './services/storageService.ts';
import { Employee, Project, TimeEntry, ViewState, LeaveRequest, CompanyConfig } from './types.ts';
import { Loader2 } from 'lucide-react';

const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<ViewState>(ViewState.TIMESHEET);
  const [currentUser, setCurrentUser] = useState<Employee | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [companyConfig, setCompanyConfig] = useState<CompanyConfig>({ name: 'TimeSheet Pro', piva: '', address: '' });
  
  // Loading state per la sincronizzazione iniziale
  const [isInitializing, setIsInitializing] = useState(true);

  // Initialize data
  useEffect(() => {
    const initSystem = async () => {
        try {
            // 1. Check Cloud Config
            const cloudConfig = storageService.getCloudConfig();
            
            // 2. Sync only if enabled (waits for sync to finish)
            if (cloudConfig.enabled) {
                await storageService.syncWithCloud();
            }
        } catch (e) {
            console.error("Errore inizializzazione sistema:", e);
        } finally {
            // 3. Load Data regardless of sync success
            loadData();
            
            // 4. Check Session
            const sessionUser = storageService.getCurrentUser();
            if (sessionUser) {
                setCurrentUser(sessionUser);
            }
            
            // 5. Remove loading screen
            setIsInitializing(false);
        }
    };

    initSystem();
  }, []);

  const loadData = () => {
    setEmployees(storageService.getEmployees());
    setProjects(storageService.getProjects());
    setEntries(storageService.getEntries());
    setLeaveRequests(storageService.getLeaveRequests());
    setCompanyConfig(storageService.getCompanyConfig());
  };

  // Security Redirect
  useEffect(() => {
    const hasPrivileges = currentUser?.isAdmin || currentUser?.isManager;
    if (currentUser && !hasPrivileges && (currentView === ViewState.REPORTS || currentView === ViewState.AI_INSIGHTS || currentView === ViewState.PROJECTS)) {
      setCurrentView(ViewState.TIMESHEET);
    }
  }, [currentUser, currentView]);

  const refreshEntries = () => {
    setEntries(storageService.getEntries());
  };

  const refreshProjects = () => {
    setProjects(storageService.getProjects());
  };

  const refreshEmployees = () => {
    const updatedEmployees = storageService.getEmployees();
    setEmployees(updatedEmployees);
    // Update current user if modified
    if (currentUser) {
        const found = updatedEmployees.find(e => e.id === currentUser.id);
        if (found) setCurrentUser(found);
    }
  };

  const refreshLeaveRequests = () => {
    setLeaveRequests(storageService.getLeaveRequests());
  };
  
  const refreshConfig = (newConfig: CompanyConfig) => {
    setCompanyConfig(newConfig);
  };

  // Auth Handlers
  const handleLogin = (user: Employee) => {
      setCurrentUser(user);
      setCurrentView(ViewState.TIMESHEET);
  };

  const handleLogout = () => {
      storageService.logout();
      setCurrentUser(null);
      setCurrentView(ViewState.TIMESHEET);
  };

  // LOADING SCREEN
  if (isInitializing) {
      return (
          <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center gap-4">
              <div className="relative">
                  <div className="w-16 h-16 border-4 border-blue-600/30 border-t-blue-500 rounded-full animate-spin"></div>
                  <div className="absolute inset-0 flex items-center justify-center">
                      <Loader2 className="w-6 h-6 text-blue-500 animate-pulse" />
                  </div>
              </div>
              <div className="flex flex-col items-center gap-1">
                  <h2 className="text-xl font-bold text-white tracking-tight">TimeSheet Pro</h2>
                  <p className="text-sm text-blue-200/80 animate-pulse font-medium">Sincronizzazione dati aziendali...</p>
              </div>
          </div>
      );
  }

  // Calculate pending requests for notifications
  const pendingRequestsCount = leaveRequests.filter(req => req.status === 'pending').length;
  const hasPrivileges = currentUser?.isAdmin || currentUser?.isManager;

  // RENDER LOGIN IF NOT AUTHENTICATED
  if (!currentUser) {
      return <Login onLogin={handleLogin} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <Sidebar 
        currentView={currentView} 
        onChangeView={setCurrentView}
        currentUser={currentUser}
        allEmployees={employees}
        onLogout={handleLogout}
        pendingRequestCount={pendingRequestsCount}
        companyName={companyConfig.name}
      />
      
      <main className="ml-64 p-8 min-h-screen print:ml-0 print:p-0">
        {currentView === ViewState.TIMESHEET && (
          <Timesheet 
            currentUser={currentUser} 
            projects={projects}
            entries={entries}
            onEntryUpdate={refreshEntries}
          />
        )}

        {currentView === ViewState.LEAVE_PLAN && (
          <LeavePlan
            currentUser={currentUser}
            employees={employees}
            leaveRequests={leaveRequests}
            projects={projects}
            entries={entries}
            onRequestsUpdate={refreshLeaveRequests}
            onEntriesUpdate={refreshEntries}
          />
        )}
        
        {currentView === ViewState.SETTINGS && (
          <Settings 
            currentUser={currentUser}
            onConfigUpdate={refreshConfig}
          />
        )}
        
        {/* Restricted Views */}
        {hasPrivileges && currentView === ViewState.REPORTS && (
          <Reports 
            employees={employees}
            projects={projects}
            entries={entries}
          />
        )}

        {hasPrivileges && currentView === ViewState.AI_INSIGHTS && (
          <AIAnalysis 
            employees={employees}
            projects={projects}
            entries={entries}
          />
        )}

        {hasPrivileges && currentView === ViewState.PROJECTS && (
            <ProjectManager 
                projects={projects}
                employees={employees}
                entries={entries}
                onProjectsUpdate={refreshProjects}
                onEmployeesUpdate={refreshEmployees}
            />
        )}
      </main>
    </div>
  );
};

export default App;