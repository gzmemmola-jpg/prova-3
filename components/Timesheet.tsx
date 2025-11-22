import React, { useState, useMemo } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Save, Info, PieChart, Lock, Briefcase, Palmtree, Stethoscope, Plane, Clock, CalendarDays, AlertCircle, X, Upload, LogOut, Timer, Send, CheckCircle } from 'lucide-react';
import { Employee, Project, TimeEntry, LeaveRequest } from '../types.ts';
import { storageService } from '../services/storageService.ts';

interface TimesheetProps {
  currentUser: Employee;
  projects: Project[];
  onEntryUpdate: () => void; 
  entries: TimeEntry[];
}

// Categorie che inibiscono il lavoro ordinario
const BLOCKING_CATEGORIES = ['Ferie', 'Malattia', 'Festivo'];
const STANDARD_DAILY_HOURS = 8;

// Configurazione Festività Italiane (Duplicata per semplicità in assenza di un file shared utils nel contesto)
const FIXED_HOLIDAYS = [
  { day: 1, month: 0, name: 'Capodanno' },
  { day: 6, month: 0, name: 'Epifania' },
  { day: 25, month: 3, name: 'Festa della Liberazione' },
  { day: 1, month: 4, name: 'Festa del Lavoro' },
  { day: 2, month: 5, name: 'Festa della Repubblica' },
  { day: 15, month: 7, name: 'Ferragosto' },
  { day: 1, month: 10, name: 'Tutti i Santi' },
  { day: 8, month: 11, name: 'Immacolata Concezione' },
  { day: 25, month: 11, name: 'Natale' },
  { day: 26, month: 11, name: 'Santo Stefano' },
];
const DYNAMIC_HOLIDAYS = [
  { day: 31, month: 2, year: 2024, name: 'Pasqua' },
  { day: 1, month: 3, year: 2024, name: 'Lunedì dell\'Angelo' },
  { day: 20, month: 3, year: 2025, name: 'Pasqua' },
  { day: 21, month: 3, year: 2025, name: 'Lunedì dell\'Angelo' },
];

export const Timesheet: React.FC<TimesheetProps> = ({ currentUser, projects, onEntryUpdate, entries }) => {
  // State tracks the current reference date. We calculate the week around it.
  const [currentDate, setCurrentDate] = useState(new Date());
  const [savingState, setSavingState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [showOvertimeDetails, setShowOvertimeDetails] = useState(false);
  
  // State for Permit Modal
  const [showPermitModal, setShowPermitModal] = useState(false);
  const [permitHours, setPermitHours] = useState<string>('1');
  const [permitNotes, setPermitNotes] = useState('');
  const [permitDate, setPermitDate] = useState<string>(() => {
      const d = new Date();
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
  });

  // Helper to get start of week (Monday)
  const getStartOfWeek = (date: Date) => {
    const d = new Date(date);
    const day = d.getDay();
    // Monday is 1, Sunday is 0. If 0, go back 6 days. If >0, go back day-1 days.
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff));
  };

  // Calculate the 7 days of the current week
  const weekDays = useMemo(() => {
    const start = getStartOfWeek(currentDate);
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      days.push(new Date(d)); // Clone to ensure new object
    }
    return days;
  }, [currentDate]);

  // Separate standard projects from system categories (Ferie, Malattia, etc.)
  // AND Filter based on User Assignment AND Active Status
  const { standardProjects, systemProjects } = useMemo(() => {
    // 1. Get All System Projects
    const sys = projects.filter(p => p.isSystem);

    // 2. Get Standard Projects (Not System)
    let std = projects.filter(p => !p.isSystem);

    // 3. Filter Standard Projects if user has assignments
    if (currentUser.assignedProjectIds && currentUser.assignedProjectIds.length > 0) {
        std = std.filter(p => currentUser.assignedProjectIds!.includes(p.id));
    }

    // 4. Filter: Show if ACTIVE OR if user has entries in the CURRENT WEEK for this project
    // This prevents data from "disappearing" if a project is closed but you are looking at history
    const weekStartStr = weekDays[0].toISOString().slice(0, 10);
    const weekEndStr = weekDays[6].toISOString().slice(0, 10);

    std = std.filter(p => {
        if (p.status === 'active' || !p.status) return true; // Active projects always shown
        
        // If Closed: Check if there are entries for this user, this project, in this week
        const hasEntriesInView = entries.some(e => 
            e.projectId === p.id && 
            e.employeeId === currentUser.id && 
            e.date >= weekStartStr && 
            e.date <= weekEndStr
        );
        return hasEntriesInView;
    });

    return {
        standardProjects: std,
        systemProjects: sys
    };
  }, [projects, currentUser, entries, weekDays]);

  // Helper to get local YYYY-MM-DD string to avoid timezone shifts
  const formatDate = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // Check if a date is a specific holiday
  const getHolidayName = (date: Date) => {
      const d = date.getDate();
      const m = date.getMonth();
      const y = date.getFullYear();

      const fixed = FIXED_HOLIDAYS.find(h => h.day === d && h.month === m);
      if (fixed) return fixed.name;

      const dynamic = DYNAMIC_HOLIDAYS.find(h => h.day === d && h.month === m && h.year === y);
      if (dynamic) return dynamic.name;

      return null;
  };

  // Helper to get entry for a specific cell
  const getEntry = (projectId: string, dateStr: string) => {
    return entries.find(e => 
      e.employeeId === currentUser.id && 
      e.projectId === projectId && 
      e.date === dateStr
    );
  };

  // Helper to check if a day is blocked by a special category
  const getBlockingEntryForDay = (dateStr: string) => {
    return entries.find(e => {
      if (e.employeeId !== currentUser.id || e.date !== dateStr) return false;
      const project = projects.find(p => p.id === e.projectId);
      return project && BLOCKING_CATEGORIES.includes(project.name);
    });
  };

  // Calculate totals for the visible week (for the table columns)
  const dailyTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    weekDays.forEach(day => {
      const dStr = formatDate(day);
      totals[dStr] = entries
        .filter(e => 
          e.employeeId === currentUser.id && 
          e.date === dStr
        )
        .reduce((sum, e) => sum + e.hours, 0);
    });
    return totals;
  }, [entries, weekDays, currentUser.id]);

  // Helper variables for date context
  const currentMonth = currentDate.getMonth();
  const currentYear = currentDate.getFullYear();
  const currentMonthName = currentDate.toLocaleString('it-IT', { month: 'long' });
  
  // Calculate Total for the Whole Month of the current view (Grand Total)
  const monthlyTotal = useMemo(() => {
    return entries
      .filter(e => {
        const entryDate = new Date(e.date);
        return (
          e.employeeId === currentUser.id &&
          entryDate.getMonth() === currentMonth &&
          entryDate.getFullYear() === currentYear
        );
      })
      .reduce((sum, e) => sum + e.hours, 0);
  }, [entries, currentMonth, currentYear, currentUser.id]);

  // Calculate Monthly Totals Breakdown by Project
  const monthlyProjectStats = useMemo(() => {
    return projects.map(project => {
      const hours = entries
        .filter(e => {
          const entryDate = new Date(e.date);
          return (
            e.employeeId === currentUser.id &&
            e.projectId === project.id &&
            entryDate.getMonth() === currentMonth &&
            entryDate.getFullYear() === currentYear
          );
        })
        .reduce((sum, e) => sum + e.hours, 0);
      
      return { ...project, hours };
    }).filter(p => p.hours > 0); 
  }, [entries, projects, currentMonth, currentYear, currentUser.id]);

  // --- CALCOLO STRAORDINARI UTENTE CORRENTE ---
  const monthlyOvertimeData = useMemo(() => {
    const dailyMap = new Map<string, { hours: number, projects: string[] }>();

    // Filtra le entry del mese corrente per l'utente corrente
    const monthEntries = entries.filter(e => {
        const d = new Date(e.date);
        return e.employeeId === currentUser.id && 
               d.getMonth() === currentMonth && 
               d.getFullYear() === currentYear;
    });

    // Raggruppa per data (solo progetti LAVORO, no ferie/malattia per il conteggio >8h)
    monthEntries.forEach(entry => {
        const project = projects.find(p => p.id === entry.projectId);
        if (project && !project.isSystem) {
            if (!dailyMap.has(entry.date)) {
                dailyMap.set(entry.date, { hours: 0, projects: [] });
            }
            const dayData = dailyMap.get(entry.date)!;
            dayData.hours += entry.hours;
            if (!dayData.projects.includes(project.name)) {
                dayData.projects.push(project.name);
            }
        }
    });

    const details: { date: string, total: number, overtime: number, projects: string[] }[] = [];
    let totalOvertime = 0;

    dailyMap.forEach((data, date) => {
        if (data.hours > STANDARD_DAILY_HOURS) {
            const extra = data.hours - STANDARD_DAILY_HOURS;
            totalOvertime += extra;
            details.push({
                date: date,
                total: data.hours,
                overtime: extra,
                projects: data.projects
            });
        }
    });

    // Sort by date
    details.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    return { total: totalOvertime, details };
  }, [entries, currentMonth, currentYear, currentUser.id, projects]);


  // Handle cell updates
  const handleCellChange = (projectId: string, date: Date, value: string) => {
    const dateStr = formatDate(date);
    const numValue = parseFloat(value);
    
    // Validate input
    if (value !== '' && (isNaN(numValue) || numValue < 0 || numValue > 24)) return;

    const existingEntry = getEntry(projectId, dateStr);
    const targetProject = projects.find(p => p.id === projectId);
    
    // Check if this is a blocking category (Ferie, Malattia, Festivo)
    const isBlockingCategory = targetProject && BLOCKING_CATEGORIES.includes(targetProject.name);

    setSavingState('saving');

    if (value === '' || numValue === 0) {
      // Delete if empty or 0
      if (existingEntry) {
        storageService.deleteEntry(existingEntry.id);
      }
    } else {
      // Logic: If inserting a blocking category, wipe out ALL other entries for this day
      if (isBlockingCategory) {
        const entriesToDelete = entries.filter(e => 
            e.employeeId === currentUser.id && 
            e.date === dateStr && 
            e.projectId !== projectId // Don't delete self yet (handled by update below)
        );
        
        // Delete conflicting entries
        entriesToDelete.forEach(e => storageService.deleteEntry(e.id));
      }

      // Update or Create the current entry
      if (existingEntry) {
        storageService.deleteEntry(existingEntry.id); 
        storageService.addEntry({
          ...existingEntry,
          hours: numValue
        });
      } else {
        storageService.addEntry({
          id: crypto.randomUUID(),
          employeeId: currentUser.id,
          projectId: projectId,
          date: dateStr,
          hours: numValue,
          description: '' 
        });
      }
    }
    
    onEntryUpdate();
    setTimeout(() => setSavingState('saved'), 500);
    setTimeout(() => setSavingState('idle'), 2000);
  };

  // Handle Permit Submission
  const handleSubmitPermit = () => {
    if (!permitHours || parseFloat(permitHours) <= 0 || !permitDate) return;

    setSavingState('saving');
    
    // 1. Create Leave Request (for approval)
    // NOTA: Ora passiamo anche le ore specifiche richieste per il permesso
    const request: LeaveRequest = {
        id: crypto.randomUUID(),
        employeeId: currentUser.id,
        startDate: permitDate,
        endDate: permitDate,
        type: 'Permesso',
        status: 'pending',
        notes: `Richiesta Permesso di ${permitHours}h. ${permitNotes}`,
        hours: parseFloat(permitHours) // Salviamo le ore richieste
    };

    storageService.saveLeaveRequest(request);

    // 2. NOTA IMPORTANTE: Non aggiungiamo più l'entry nel timesheet automaticamente.
    // Il manager deve approvare. Se approva, l'entry verrà creata da LeavePlan.tsx.
    
    // Refresh to trigger updates (notification counts etc)
    // Trigger a custom event or rely on parent refresh if passed, assuming App.tsx polls or we reload.
    // Since onEntryUpdate refreshes entries, we might need a callback for Requests too, 
    // but typically saving to LocalStorage and re-rendering works if App handles it. 
    // For now, we just simulate success UI.
    
    setTimeout(() => {
        setSavingState('saved');
        setShowPermitModal(false);
        setPermitHours('1');
        setPermitNotes('');
        // Show a more explicit confirmation
        alert(`Richiesta di permesso inviata al manager per approvazione.`);
        setTimeout(() => setSavingState('idle'), 2000);
        // Force a reload of requests in parent if possible, otherwise next navigation handles it.
        // Ideally we should call a prop like onRequestsUpdate() here too, but for this scope we assume storage syncs.
        window.location.reload(); // Simple way to ensure badges update immediately in this demo architecture
    }, 600);
  };

  // Handle File Upload Simulation
  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setSavingState('saving');
    // Simulate network request
    setTimeout(() => {
        setSavingState('saved');
        alert(`Certificato medico "${file.name}" caricato con successo.`);
        setTimeout(() => setSavingState('idle'), 2000);
    }, 1500);
  };

  const changeWeek = (delta: number) => {
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() + (delta * 7));
    setCurrentDate(newDate);
  };

  const isWeekend = (date: Date) => {
    const day = date.getDay();
    return day === 0 || day === 6; // 0 = Sunday, 6 = Saturday
  };

  const getDayName = (date: Date) => {
    const days = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
    return days[date.getDay()];
  };

  const getSystemIcon = (name: string) => {
    switch (name) {
        case 'Ferie': return <Palmtree className="w-4 h-4 text-teal-500" />;
        case 'Malattia': return <Stethoscope className="w-4 h-4 text-rose-500" />;
        case 'Festivo': return <CalendarDays className="w-4 h-4 text-slate-400" />;
        case 'Permesso': return <Clock className="w-4 h-4 text-amber-500" />;
        case 'Trasferta': return <Plane className="w-4 h-4 text-indigo-500" />;
        default: return <AlertCircle className="w-4 h-4 text-slate-400" />;
    }
  };

  const startOfWeek = weekDays[0];
  const endOfWeek = weekDays[6];
  const monthLabel = startOfWeek.getMonth() === endOfWeek.getMonth() 
    ? startOfWeek.toLocaleString('it-IT', { month: 'long', year: 'numeric' }).toUpperCase()
    : `${startOfWeek.toLocaleString('it-IT', { month: 'short' })} - ${endOfWeek.toLocaleString('it-IT', { month: 'short' })} ${endOfWeek.getFullYear()}`.toUpperCase();
  
  // Helper to render project rows
  const renderRows = (projectList: Project[], isSystem: boolean) => (
    projectList.map((project) => (
        <tr key={project.id} className={`hover:bg-slate-50 transition-colors ${isSystem ? 'bg-slate-50/50' : ''}`}>
          {/* Project Name Cell */}
          <td className={`sticky left-0 z-10 bg-white p-3 text-sm font-medium text-slate-800 border-r border-slate-200 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.05)] group-hover:bg-slate-50 ${isSystem ? 'italic text-slate-600' : ''}`}>
            <div className="flex items-center gap-2 truncate">
              {isSystem ? (
                getSystemIcon(project.name)
              ) : (
                <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${project.color}`}></span>
              )}
              <div className="flex flex-col truncate">
                <span className="truncate">{project.name}</span>
                {project.status === 'closed' && <span className="text-[9px] text-slate-400 italic">(Chiuso)</span>}
              </div>
            </div>
          </td>

          {/* Day Cells */}
          {weekDays.map((day) => {
            const dateStr = formatDate(day);
            const entry = getEntry(project.id, dateStr);
            const isWknd = isWeekend(day);
            const holidayName = getHolidayName(day);
            
            // Check blockage
            const blockingEntry = getBlockingEntryForDay(dateStr);
            const isBlocked = !!blockingEntry && !BLOCKING_CATEGORIES.includes(project.name);
            
            // Project Closed Check: if closed and no entry here, disable input to prevent new data
            const isProjectClosed = project.status === 'closed';
            const canEdit = !isProjectClosed || (isProjectClosed && entry); 

            // Visual feedback for holiday cells
            const cellBg = holidayName ? 'bg-red-50' : (isWknd ? 'bg-blue-50/50' : '');

            return (
              <td 
                key={dateStr} 
                className={`p-0 border-r border-slate-100 relative ${cellBg} ${isBlocked ? 'bg-slate-100' : ''}`}
              >
                {isBlocked ? (
                    <div className="w-full h-12 flex items-center justify-center text-slate-300 cursor-not-allowed" title={`Giornata bloccata da: ${projects.find(p => p.id === blockingEntry?.projectId)?.name}`}>
                        <Lock className="w-4 h-4" />
                    </div>
                ) : (
                    <input 
                    type="number" 
                    min="0" 
                    max="24"
                    step="0.5"
                    disabled={!canEdit}
                    className={`w-full h-12 text-center text-sm bg-transparent focus:bg-blue-50 focus:ring-2 focus:ring-inset focus:ring-blue-500 outline-none transition-all
                        ${entry?.hours ? 'font-bold text-slate-800' : 'text-slate-400'}
                        ${!canEdit ? 'cursor-not-allowed opacity-50' : ''}
                    `}
                    placeholder={canEdit ? "-" : ""}
                    value={entry?.hours || ''}
                    onChange={(e) => handleCellChange(project.id, day, e.target.value)}
                    />
                )}
              </td>
            );
          })}
        </tr>
    ))
  );

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      
      {/* Header / Controls */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col md:flex-row justify-between items-center gap-4">
        <div>
           <h2 className="text-2xl font-bold text-slate-800">Foglio Presenze</h2>
           <p className="text-slate-500 text-sm">Gestione settimanale per {currentUser.name}</p>
        </div>
        
        <div className="flex flex-wrap items-center justify-end gap-4 md:gap-6">
            
            {/* New Permit Button */}
            <button 
                onClick={() => setShowPermitModal(true)}
                className="flex items-center gap-2 px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-lg text-sm font-bold transition-colors shadow-sm"
            >
                <LogOut className="w-4 h-4" />
                Richiedi Permesso
            </button>

            {/* Upload Certificate Button */}
            <label className="cursor-pointer bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 px-3 py-2 rounded-lg shadow-sm flex items-center gap-2 transition-all group">
                <Upload className="w-4 h-4 text-blue-600 group-hover:scale-110 transition-transform" />
                <span className="text-sm font-medium">Carica Certificato</span>
                <input 
                    type="file" 
                    className="hidden" 
                    accept=".pdf,.jpg,.jpeg,.png" 
                    onChange={handleFileUpload} 
                />
            </label>

            <div className="h-8 w-px bg-slate-200 hidden md:block"></div>

            <div className="flex flex-col items-center bg-slate-50 rounded-lg border border-slate-200 p-1">
                <div className="flex items-center gap-2">
                    <button onClick={() => changeWeek(-1)} className="p-2 hover:bg-white hover:shadow-sm rounded-md transition-all text-slate-600">
                        <ChevronLeft className="w-5 h-5" />
                    </button>
                    <div className="px-4 text-center w-48">
                        <div className="font-bold text-slate-800 uppercase text-sm">{monthLabel}</div>
                        <div className="text-xs text-slate-500 font-medium">
                            DAL {startOfWeek.getDate()} AL {endOfWeek.getDate()}
                        </div>
                    </div>
                    <button onClick={() => changeWeek(1)} className="p-2 hover:bg-white hover:shadow-sm rounded-md transition-all text-slate-600">
                        <ChevronRight className="w-5 h-5" />
                    </button>
                </div>
            </div>

            <div className="flex flex-col items-end min-w-[100px]">
                <span className="text-xs text-slate-400 font-semibold uppercase">Totale {currentMonthName}</span>
                <span className="text-2xl font-bold text-blue-600">{monthlyTotal}h</span>
            </div>
        </div>
      </div>

      {/* Matrix Grid */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
        
        <div className="overflow-x-auto custom-scrollbar pb-2">
          <div className="inline-block min-w-full align-middle">
            <table className="min-w-full divide-y divide-slate-200 border-collapse">
              <thead>
                <tr>
                  <th scope="col" className="sticky left-0 z-20 bg-slate-50 p-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-r border-slate-200 w-64 min-w-[200px] shadow-[4px_0_8px_-4px_rgba(0,0,0,0.05)]">
                    Attività / Progetto
                  </th>
                  
                  {weekDays.map((day) => {
                      const holidayName = getHolidayName(day);
                      const isWknd = isWeekend(day);

                      return (
                        <th 
                        key={day.toISOString()} 
                        scope="col" 
                        className={`p-2 text-center text-xs font-semibold border-b border-r border-slate-200 min-w-[60px] ${
                            holidayName ? 'bg-red-50 text-red-700' : (isWknd ? 'bg-blue-50 text-blue-700' : 'bg-slate-50 text-slate-600')
                        }`}
                        >
                        <div className="flex flex-col gap-1 py-1 relative">
                            {holidayName && (
                                <span className="absolute -top-2 left-1/2 transform -translate-x-1/2 bg-red-100 text-[8px] text-red-800 px-1 rounded whitespace-nowrap shadow-sm z-10">
                                    {holidayName}
                                </span>
                            )}
                            <span className="uppercase text-[10px] mt-1">{getDayName(day)}</span>
                            <span className="text-lg">{day.getDate()}</span>
                        </div>
                        </th>
                      );
                  })}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                
                {standardProjects.length > 0 ? renderRows(standardProjects, false) : (
                   <tr>
                     <td colSpan={8} className="p-8 text-center text-slate-400 italic">
                       Nessun progetto assegnato attivo.
                     </td>
                   </tr>
                )}
                
                {systemProjects.length > 0 && (
                    <tr className="bg-slate-100">
                        <td colSpan={8} className="px-3 py-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-widest border-t border-b border-slate-200 sticky left-0 z-10 bg-slate-100">
                            Permessi, Straordinari &amp; Speciali
                        </td>
                    </tr>
                )}
                
                {renderRows(systemProjects, true)}

                <tr className="bg-slate-100 font-bold border-t-2 border-slate-200">
                  <td className="sticky left-0 z-10 bg-slate-100 p-3 text-right text-xs font-bold text-slate-600 uppercase tracking-wider border-r border-slate-200 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.05)]">
                    Totale Giornaliero
                  </td>
                  {weekDays.map((day) => {
                     const holidayName = getHolidayName(day);
                     return (
                        <td key={day.toISOString()} className={`p-2 text-center text-xs text-slate-700 border-r border-slate-200 ${holidayName ? 'bg-red-50' : (isWeekend(day) ? 'bg-blue-100' : '')}`}>
                        {dailyTotals[formatDate(day)] || '-'}
                        </td>
                     );
                  })}
                </tr>

              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Status Footer */}
      <div className="flex justify-between items-center text-sm text-slate-500 px-2">
         <div className="flex items-center gap-2">
            <Info className="w-4 h-4" />
            <span>Le colonne evidenziate in <span className="text-blue-600 font-bold">azzurro</span> sono weekend, in <span className="text-red-600 font-bold">rosso</span> sono festività.</span>
         </div>
         <div className="flex items-center gap-2 h-6">
            {savingState === 'saving' && <span className="text-orange-500 animate-pulse">Salvataggio...</span>}
            {savingState === 'saved' && <span className="text-green-600 flex items-center gap-1"><Save className="w-4 h-4" /> Salvato</span>}
         </div>
      </div>

      {/* Monthly Project Summary with Overtime Box */}
      <div className="mt-8 pt-6 border-t border-slate-200">
        <div className="mb-6">
            <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-blue-600" />
                Riepilogo Ore & Straordinari per Progetto
            </h3>
            <p className="text-sm text-slate-500 mt-1">
                Totale ore lavorate per commessa nel mese di <span className="font-bold capitalize text-blue-600">{currentMonthName} {currentYear}</span>.
            </p>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          
          {/* Overtime Card KPI */}
          {monthlyOvertimeData.total > 0 && (
             <div 
                onClick={() => setShowOvertimeDetails(true)}
                className="p-4 rounded-lg border shadow-sm flex justify-between items-center transition-all bg-orange-50 border-orange-200 hover:shadow-md hover:border-orange-300 cursor-pointer group"
             >
                <div className="flex items-center gap-3">
                    <div className="bg-orange-200 p-2 rounded-full">
                        <Clock className="w-4 h-4 text-orange-700" />
                    </div>
                    <div className="flex flex-col">
                        <span className="font-bold text-orange-900 group-hover:underline">Straordinari Mensili</span>
                        <span className="text-[10px] text-orange-600 uppercase tracking-wider font-bold">Clicca per dettagli</span>
                    </div>
                </div>
                <span className="font-bold text-orange-700 text-lg">+{monthlyOvertimeData.total}h</span>
             </div>
          )}

          {monthlyProjectStats.map(stats => (
            <div key={stats.id} className={`p-4 rounded-lg border shadow-sm flex justify-between items-center transition-shadow hover:shadow-md ${stats.isSystem ? 'bg-slate-50 border-slate-200' : 'bg-white border-slate-200'}`}>
               <div className="flex items-center gap-3 overflow-hidden">
                  {stats.isSystem ? getSystemIcon(stats.name) : (
                     <div className={`w-3 h-3 rounded-full flex-shrink-0 ${stats.color}`}></div>
                  )}
                  <div className="flex flex-col truncate">
                      <span className={`font-medium truncate ${stats.isSystem ? 'text-slate-600 italic' : 'text-slate-700'}`}>{stats.name}</span>
                      {!stats.isSystem && <span className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">Attività</span>}
                  </div>
               </div>
               <span className="font-bold text-slate-900 text-lg">{stats.hours}h</span>
            </div>
          ))}

          {monthlyProjectStats.length === 0 && monthlyOvertimeData.total === 0 && (
            <div className="col-span-full text-center py-8 text-slate-400 italic bg-slate-50 rounded-lg border border-slate-100 border-dashed">
              Nessuna attività registrata per questo mese.
            </div>
          )}
        </div>
      </div>

      {/* OVERTIME DETAIL MODAL */}
      {showOvertimeDetails && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-orange-50">
                    <div>
                        <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                            <Clock className="w-5 h-5 text-orange-600" />
                            Dettaglio Straordinari
                        </h3>
                        <p className="text-xs text-slate-500">Giornate con più di 8h lavorative</p>
                    </div>
                    <button 
                        onClick={() => setShowOvertimeDetails(false)}
                        className="p-1.5 hover:bg-orange-200/50 rounded-full transition-colors text-slate-500"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>
                
                <div className="overflow-y-auto max-h-[60vh] p-0">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-50 sticky top-0 shadow-sm">
                            <tr className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                <th className="p-3 border-b border-slate-200">Data</th>
                                <th className="p-3 border-b border-slate-200">Progetti Coinvolti</th>
                                <th className="p-3 border-b border-slate-200 text-right">Extra</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {monthlyOvertimeData.details.map((item, idx) => (
                                <tr key={idx} className="hover:bg-slate-50">
                                    <td className="p-3 text-slate-600 font-medium text-sm whitespace-nowrap align-top">
                                        {new Date(item.date).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', weekday: 'short' })}
                                    </td>
                                    <td className="p-3 align-top">
                                        <div className="flex flex-wrap gap-1">
                                            {item.projects.map((projName, pIdx) => (
                                                <span key={pIdx} className="text-[10px] bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded border border-blue-100">
                                                    {projName}
                                                </span>
                                            ))}
                                        </div>
                                        <div className="text-[10px] text-slate-400 mt-1">Totale gg: {item.total}h</div>
                                    </td>
                                    <td className="p-3 text-right font-bold text-orange-600 align-top">
                                        +{item.overtime}h
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                        <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-700">
                            <tr>
                                <td colSpan={2} className="p-3 text-right uppercase text-[10px] tracking-wider">Totale</td>
                                <td className="p-3 text-right text-orange-700">
                                    {monthlyOvertimeData.total} h
                                </td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </div>
        </div>
      )}

      {/* PERMIT REQUEST MODAL */}
      {showPermitModal && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
             <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-amber-50">
                    <div className="flex items-center gap-2">
                        <Clock className="w-5 h-5 text-amber-600" />
                        <h3 className="font-bold text-slate-800">Richiesta Permesso Uscita</h3>
                    </div>
                    <button onClick={() => setShowPermitModal(false)} className="p-1 hover:bg-amber-100 rounded-full text-slate-500">
                        <X className="w-5 h-5" />
                    </button>
                </div>
                
                <div className="p-6 space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Data Permesso</label>
                        <input 
                            type="date"
                            value={permitDate}
                            onChange={(e) => setPermitDate(e.target.value)}
                            className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none text-slate-800 font-medium"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Ore Richieste</label>
                        <input 
                            type="number" 
                            min="0.5"
                            max="8"
                            step="0.5"
                            value={permitHours}
                            onChange={(e) => setPermitHours(e.target.value)}
                            className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none text-lg font-bold text-slate-800"
                        />
                        <p className="text-xs text-slate-500 mt-1">Inserisci le ore di permesso richieste.</p>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Note (Opzionale)</label>
                        <textarea 
                            value={permitNotes}
                            onChange={(e) => setPermitNotes(e.target.value)}
                            className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none h-20 resize-none text-sm"
                            placeholder="Es. Visita medica, commissioni personali..."
                        />
                    </div>
                    
                    <div className="bg-blue-50 p-3 rounded-lg text-xs text-blue-800 flex gap-2 items-start border border-blue-100">
                        <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
                        <span>La richiesta verrà inviata al manager. Una volta approvata, le ore verranno registrate automaticamente.</span>
                    </div>

                    <div className="pt-2">
                        <button 
                            onClick={handleSubmitPermit}
                            className="w-full bg-amber-500 hover:bg-amber-600 text-white font-bold py-3 rounded-lg shadow-md transition-colors flex items-center justify-center gap-2"
                        >
                            Invia al Manager <Send className="w-4 h-4" />
                        </button>
                    </div>
                </div>
             </div>
          </div>
      )}

    </div>
  );
};