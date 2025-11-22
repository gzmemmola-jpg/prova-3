import React, { useState, useEffect } from 'react';
import { Calendar, BarChart3, Sparkles, Clock, UserCircle, ShieldCheck, FolderKanban, Palmtree, Crown, LogOut, Settings, RefreshCw, Cloud, Share2, Check } from 'lucide-react';
import { ViewState, Employee, CloudConfig } from '../types.ts';
import { storageService } from '../services/storageService.ts';

interface SidebarProps {
  currentView: ViewState;
  onChangeView: (view: ViewState) => void;
  currentUser: Employee | null;
  allEmployees: Employee[];
  onLogout: () => void;
  pendingRequestCount?: number;
  companyName?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({ 
  currentView, 
  onChangeView, 
  currentUser, 
  onLogout,
  pendingRequestCount = 0,
  companyName = "TimeSheet Pro"
}) => {
  
  // Sync State
  const [isSyncing, setIsSyncing] = useState(false);
  const [cloudEnabled, setCloudEnabled] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  useEffect(() => {
      const checkCloud = () => {
          const config = storageService.getCloudConfig();
          setCloudEnabled(config.enabled && !!config.supabaseUrl);
      };
      checkCloud();
      // Poll for config changes occasionally or assume page reload on config change
      const interval = setInterval(checkCloud, 5000);
      return () => clearInterval(interval);
  }, []);

  const handleSync = async (e: React.MouseEvent) => {
      e.stopPropagation();
      if (isSyncing) return;
      setIsSyncing(true);
      const res = await storageService.syncWithCloud();
      if (res.success) {
          window.location.reload();
      } else {
          alert(res.message);
          setIsSyncing(false);
      }
  };

  const handleShare = () => {
      // Copia l'URL corrente del browser
      navigator.clipboard.writeText(window.location.href).then(() => {
          setLinkCopied(true);
          setTimeout(() => setLinkCopied(false), 2000);
      });
  };

  // Define nav items with an access level flag
  const navItems = [
    { id: ViewState.TIMESHEET, label: 'Inserimento Ore', icon: Calendar, restricted: false },
    { id: ViewState.LEAVE_PLAN, label: 'Calendario Aziendale', icon: Palmtree, restricted: false },
    { id: ViewState.REPORTS, label: 'Report Aziendale', icon: BarChart3, restricted: true },
    { id: ViewState.AI_INSIGHTS, label: 'Analisi AI', icon: Sparkles, restricted: true },
    { id: ViewState.PROJECTS, label: 'Gestione Progetti', icon: FolderKanban, restricted: true },
  ];

  // Check if user has higher privileges (Admin OR Manager)
  const hasPrivileges = currentUser?.isAdmin || currentUser?.isManager;

  // Filter items based on permissions
  const visibleNavItems = navItems.filter(item => 
    !item.restricted || hasPrivileges
  );

  return (
    <div className="w-64 bg-slate-900 text-white h-screen flex flex-col fixed left-0 top-0 shadow-xl z-50 print:hidden">
      <div className="p-6 flex items-center gap-3 border-b border-slate-700">
        <div className="bg-blue-600 p-1.5 rounded-lg flex-shrink-0">
           <Clock className="w-6 h-6 text-white" />
        </div>
        <h1 className="text-lg font-bold tracking-tight truncate" title={companyName}>{companyName}</h1>
      </div>
      
      <nav className="flex-1 p-4 space-y-2 overflow-y-auto custom-scrollbar">
        {visibleNavItems.map((item) => (
          <button
            key={item.id}
            onClick={() => onChangeView(item.id)}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-lg transition-all duration-200 ${
              currentView === item.id
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-3">
                <item.icon className="w-5 h-5" />
                <span className="font-medium">{item.label}</span>
            </div>
            
            {/* Notification Badge for Pending Requests (Manager only for LeavePlan) */}
            {item.id === ViewState.LEAVE_PLAN && currentUser?.isManager && pendingRequestCount > 0 && (
                <span className="bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full animate-pulse">
                    {pendingRequestCount}
                </span>
            )}
          </button>
        ))}
        
        <div className="pt-4 mt-4 border-t border-slate-800 space-y-2">
           {/* SHARE BUTTON */}
           <button
            onClick={handleShare}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-lg transition-all duration-200 ${
                 linkCopied ? 'bg-green-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-3">
                {linkCopied ? <Check className="w-5 h-5" /> : <Share2 className="w-5 h-5" />}
                <span className="font-medium">{linkCopied ? 'Link Copiato!' : 'Copia Link App'}</span>
            </div>
          </button>

           <button
            onClick={() => onChangeView(ViewState.SETTINGS)}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-lg transition-all duration-200 ${
              currentView === ViewState.SETTINGS
                ? 'bg-slate-700 text-white'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-3">
                <Settings className="w-5 h-5" />
                <span className="font-medium">Impostazioni</span>
            </div>
          </button>
        </div>
      </nav>

      {/* SYNC STATUS INDICATOR */}
      {cloudEnabled && (
          <div className="px-4 pb-2">
              <button 
                  onClick={handleSync}
                  disabled={isSyncing}
                  className="w-full bg-indigo-900/50 hover:bg-indigo-800 border border-indigo-700/50 rounded-lg p-3 flex items-center justify-between group transition-all"
              >
                  <div className="flex items-center gap-2">
                      <Cloud className="w-4 h-4 text-indigo-300" />
                      <div className="flex flex-col items-start">
                          <span className="text-xs font-bold text-indigo-200">Cloud Sync</span>
                          <span className="text-[10px] text-indigo-400">{isSyncing ? 'Aggiornamento...' : 'Attivo'}</span>
                      </div>
                  </div>
                  <RefreshCw className={`w-4 h-4 text-indigo-300 ${isSyncing ? 'animate-spin' : 'group-hover:rotate-180 transition-transform duration-500'}`} />
              </button>
          </div>
      )}

      <div className="p-4 border-t border-slate-700 bg-slate-800/50">
        <div className="flex items-center gap-3 mb-3">
             <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold border-2 border-slate-600">
                 {currentUser?.name.charAt(0)}
             </div>
             <div className="flex-1 overflow-hidden">
                 <div className="font-bold text-sm truncate text-slate-200">{currentUser?.name}</div>
                 <div className="text-xs text-slate-400 truncate">{currentUser?.role}</div>
             </div>
        </div>
        
        <div className="flex justify-between items-center mb-3">
             <div className="flex gap-1">
                {currentUser?.isManager && (
                <span className="text-[10px] bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded border border-amber-500/30 flex items-center gap-1" title="Manager">
                    <Crown className="w-3 h-3" /> Manager
                </span>
                )}
                {currentUser?.isAdmin && !currentUser?.isManager && (
                <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-1.5 py-0.5 rounded border border-indigo-500/30 flex items-center gap-1" title="Admin">
                    <ShieldCheck className="w-3 h-3" /> Admin
                </span>
                )}
             </div>
        </div>

        <button 
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 bg-slate-900 hover:bg-red-900/30 text-slate-400 hover:text-red-400 py-2 rounded-lg text-xs font-bold transition-all border border-slate-700 hover:border-red-900/50"
        >
            <LogOut className="w-3 h-3" /> Esci dal sistema
        </button>
      </div>
    </div>
  );
};