import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Palmtree, ChevronLeft, ChevronRight, X, Calendar as CalendarIcon, User, Send, Bell, CheckCircle, XCircle, Layers, Printer, Sparkles, ArrowRight, ShieldCheck, Clock, Stethoscope } from 'lucide-react';
import { Employee, LeaveRequest, Project, TimeEntry } from '../types.ts';
import { storageService } from '../services/storageService.ts';

interface LeavePlanProps {
  currentUser: Employee;
  employees: Employee[];
  leaveRequests: LeaveRequest[];
  projects: Project[];
  entries: TimeEntry[];
  onRequestsUpdate: () => void;
  onEntriesUpdate: () => void;
}

const MONTHS = [
  'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'
];

const LEAVE_COLORS: Record<string, string> = {
  'Ferie': 'bg-teal-500',
  'Permesso': 'bg-amber-500',
  'Malattia': 'bg-rose-500',
};

const LEAVE_BG_COLORS: Record<string, string> = {
  'Ferie': 'bg-teal-100 text-teal-800 border-teal-200',
  'Permesso': 'bg-amber-100 text-amber-800 border-amber-200',
  'Malattia': 'bg-rose-100 text-rose-800 border-rose-200',
};

// Configurazione Festività Italiane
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

interface BridgeSuggestion {
  name: string;
  startDate: Date; // Inizio del riposo (incluso weekend/festivo prima)
  endDate: Date;   // Fine del riposo
  datesToRequest: string[]; // Solo i giorni lavorativi da chiedere
  totalDaysOff: number;
  costInLeaveDays: number;
}

interface EmpStats {
    ferieTaken: number; // in hours
    permessiTaken: number; // in hours
    malattiaTaken: number; // in hours
}

export const LeavePlan: React.FC<LeavePlanProps> = ({ currentUser, employees, leaveRequests, projects, entries, onRequestsUpdate, onEntriesUpdate }) => {
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [showModal, setShowModal] = useState(false);
  const [showApprovalQueue, setShowApprovalQueue] = useState(false);
  const [showOptimizer, setShowOptimizer] = useState(false); // Stato per il modale Ponti
  const [selectedRequest, setSelectedRequest] = useState<LeaveRequest | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Permission Check: ONLY Manager approves. Admin has no power here.
  const canApprove = !!currentUser.isManager;

  // --- MULTI-SELECTION STATE ---
  // We use a Set to store selected date strings (YYYY-MM-DD)
  const [selectedDates, setSelectedDates] = useState<Set<string>>(new Set());

  // --- FORM STATE (MODAL) ---
  const [formNotes, setFormNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // --- DATA PREPARATION ---

  // Calculate stats for all employees based on ENTRIES (Actual consumption)
  const employeeStats = useMemo(() => {
    const stats: Record<string, EmpStats> = {};
    
    employees.forEach(emp => {
        stats[emp.id] = { ferieTaken: 0, permessiTaken: 0, malattiaTaken: 0 };
    });

    entries.forEach(entry => {
        const d = new Date(entry.date);
        if (d.getFullYear() !== currentYear) return; // Only current year stats

        const proj = projects.find(p => p.id === entry.projectId);
        if (!proj || !proj.isSystem) return;

        if (stats[entry.employeeId]) {
            if (proj.name === 'Ferie') stats[entry.employeeId].ferieTaken += entry.hours;
            else if (proj.name === 'Permesso') stats[entry.employeeId].permessiTaken += entry.hours;
            else if (proj.name === 'Malattia') stats[entry.employeeId].malattiaTaken += entry.hours;
        }
    });

    return stats;
  }, [entries, employees, projects, currentYear]);

  const pendingRequests = useMemo(() => {
      // Include both Ferie and Permesso in the approval queue
      return leaveRequests.filter(r => r.status === 'pending' && (r.type === 'Ferie' || r.type === 'Permesso' || r.type === 'Malattia'));
  }, [leaveRequests]);

  // Generate days for the entire year
  const yearDays = useMemo(() => {
    const days: Date[] = [];
    // Use Noon (12:00) to avoid DST midnight issues where days could be skipped or repeated
    const date = new Date(currentYear, 0, 1, 12, 0, 0);
    while (date.getFullYear() === currentYear) {
      days.push(new Date(date));
      date.setDate(date.getDate() + 1);
    }
    return days;
  }, [currentYear]);

  // Group days by month for the header
  const monthsData = useMemo(() => {
    const months: { name: string; daysCount: number; startIndex: number }[] = [];
    let currentMonthIndex = -1;
    
    yearDays.forEach((day, index) => {
      if (day.getMonth() !== currentMonthIndex) {
        currentMonthIndex = day.getMonth();
        months.push({
          name: MONTHS[currentMonthIndex],
          daysCount: 1,
          startIndex: index
        });
      } else {
        months[months.length - 1].daysCount++;
      }
    });
    return months;
  }, [yearDays]);

  // Map requests for fast lookup: employeeId -> dateStr -> Request
  const requestsMap = useMemo(() => {
    const map = new Map<string, Map<string, LeaveRequest>>();

    leaveRequests.forEach(req => {
      // FILTER: Show all (Ferie, Permesso, Malattia). Hide rejected.
      if (req.status === 'rejected') return;

      // VISIBILITY FILTER:
      // 1. Managers see everything.
      // 2. Employees see their own requests (all types).
      // 3. Employees see other's 'Ferie'.
      // 4. Employees DO NOT see other's 'Permesso' or 'Malattia'.
      const isManager = currentUser.isManager;
      const isOwner = req.employeeId === currentUser.id;
      
      if (!isManager && !isOwner && req.type !== 'Ferie') {
        return;
      }

      if (!map.has(req.employeeId)) {
        map.set(req.employeeId, new Map());
      }
      
      const empMap = map.get(req.employeeId)!;
      const start = new Date(req.startDate);
      const end = new Date(req.endDate);
      
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const dateStr = d.toISOString().slice(0, 10);
        empMap.set(dateStr, req);
      }
    });

    return map;
  }, [leaveRequests, currentUser]);

  useEffect(() => {
    if (scrollContainerRef.current) {
      const today = new Date();
      if (today.getFullYear() === currentYear) {
        // Calculate day index of today to scroll accurately
        const startOfYear = new Date(currentYear, 0, 1);
        const diffTime = Math.abs(today.getTime() - startOfYear.getTime());
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
        const scrollPos = (diffDays * 32) - (scrollContainerRef.current.clientWidth / 2);
        scrollContainerRef.current.scrollLeft = Math.max(0, scrollPos);
      }
    }
  }, [currentYear]);

  // --- HELPERS ---

  const formatDateKey = (d: Date) => d.toISOString().slice(0, 10);
  
  const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;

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

  // --- DATA SYNCHRONIZATION LOGIC ---
  const syncEntries = (request: LeaveRequest, action: 'add' | 'remove') => {
    const targetProject = projects.find(p => p.isSystem && p.name === request.type);
    if (!targetProject) return;

    const start = new Date(request.startDate);
    const end = new Date(request.endDate);
    const currentEntries = storageService.getEntries();
    
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        // Se non è malattia, saltiamo weekend e festivi
        if ((isWeekend(d) || getHolidayName(d)) && request.type !== 'Malattia') continue;
        
        const dateStr = formatDateKey(d);
        
        if (action === 'remove') {
             const entry = currentEntries.find(e => 
                 e.employeeId === request.employeeId && 
                 e.projectId === targetProject.id && 
                 e.date === dateStr
             );
             if (entry) storageService.deleteEntry(entry.id);
        } else {
             // Verifica esistenza per evitare duplicati
             const exists = currentEntries.some(e => 
                 e.employeeId === request.employeeId && 
                 e.projectId === targetProject.id && 
                 e.date === dateStr
             );
             
             // Determina le ore. Se la request ha 'hours' (es. Permesso), usa quello. Altrimenti 8h.
             const hoursToLog = request.hours && request.hours > 0 ? request.hours : 8;

             if (!exists) {
                 storageService.addEntry({
                     id: crypto.randomUUID(),
                     employeeId: request.employeeId,
                     projectId: targetProject.id,
                     date: dateStr,
                     hours: hoursToLog, 
                     description: request.notes || `Richiesta ${request.type}`
                 });
             }
        }
    }
    onEntriesUpdate();
  };

  // --- BRIDGE CALCULATOR LOGIC ---
  const bridgeSuggestions = useMemo(() => {
    const suggestions: BridgeSuggestion[] = [];
    const freeDaysSet = new Set<string>();
    const freeDaysList: Date[] = [];

    yearDays.forEach(d => {
        if (isWeekend(d) || getHolidayName(d)) {
            freeDaysSet.add(formatDateKey(d));
            freeDaysList.push(d);
        }
    });

    for (let i = 0; i < freeDaysList.length - 1; i++) {
        const currentFree = freeDaysList[i];
        const nextFree = freeDaysList[i+1];
        const diffTime = Math.abs(nextFree.getTime() - currentFree.getTime());
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) - 1; 

        if (diffDays > 0 && diffDays <= 3) {
            const datesToRequest: string[] = [];
            let ptr = new Date(currentFree);
            ptr.setDate(ptr.getDate() + 1);
            
            while (ptr < nextFree) {
                datesToRequest.push(formatDateKey(ptr));
                ptr.setDate(ptr.getDate() + 1);
            }

            if (new Date(datesToRequest[0]) < new Date()) continue;

            let name = "Ponte";
            const holidayNamePrev = getHolidayName(currentFree);
            const holidayNameNext = getHolidayName(nextFree);
            
            if (holidayNameNext) name = `Ponte di ${holidayNameNext}`;
            else if (holidayNamePrev) name = `Ponte di ${holidayNamePrev}`;
            else name = `Weekend Lungo ${MONTHS[currentFree.getMonth()]}`;

            let blockStart = new Date(currentFree);
            while (freeDaysSet.has(formatDateKey(new Date(blockStart.getTime() - 86400000)))) {
                blockStart.setDate(blockStart.getDate() - 1);
            }

            let blockEnd = new Date(nextFree);
            while (freeDaysSet.has(formatDateKey(new Date(blockEnd.getTime() + 86400000)))) {
                blockEnd.setDate(blockEnd.getDate() + 1);
            }

            const totalDaysOff = Math.round((blockEnd.getTime() - blockStart.getTime()) / (1000 * 3600 * 24)) + 1;

            suggestions.push({
                name,
                startDate: blockStart,
                endDate: blockEnd,
                datesToRequest,
                costInLeaveDays: diffDays,
                totalDaysOff
            });
        }
    }
    const uniqueSuggestions = suggestions.filter((v,i,a)=>a.findIndex(t=>(t.datesToRequest[0] === v.datesToRequest[0]))===i);
    return uniqueSuggestions.sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
  }, [yearDays]);


  // --- HANDLERS ---

  const handlePrint = () => {
    window.print();
  };

  const handlePrevYear = () => setCurrentYear(p => p - 1);
  const handleNextYear = () => setCurrentYear(p => p + 1);

  const handleCellClick = (empId: string, date: Date) => {
    if (empId !== currentUser.id) return;

    const dateStr = formatDateKey(date);
    
    if (requestsMap.get(currentUser.id)?.has(dateStr)) return;

    const newSelection = new Set(selectedDates);
    if (newSelection.has(dateStr)) {
        newSelection.delete(dateStr);
    } else {
        newSelection.add(dateStr);
    }
    setSelectedDates(newSelection);
  };

  const calculateRanges = () => {
      const sortedDates: string[] = (Array.from(selectedDates) as string[]).sort();
      if (sortedDates.length === 0) return [];

      const ranges: { start: string, end: string }[] = [];
      let currentStart: string = sortedDates[0];
      let currentEnd: string = sortedDates[0];

      for (let i = 1; i < sortedDates.length; i++) {
          const currentDateStr = sortedDates[i];
          const date = new Date(currentDateStr);
          const prevDate = new Date(currentEnd);
          
          const diffTime = Math.abs(date.getTime() - prevDate.getTime());
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 

          if (diffDays === 1) {
              currentEnd = currentDateStr;
          } else {
              ranges.push({ start: currentStart, end: currentEnd });
              currentStart = currentDateStr;
              currentEnd = currentDateStr;
          }
      }
      ranges.push({ start: currentStart, end: currentEnd });
      return ranges;
  };

  const openRequestModal = () => {
      if (selectedDates.size === 0) return;
      setShowModal(true);
  };

  const handleSubmitRequest = (e: React.FormEvent) => {
    e.preventDefault();
    const ranges = calculateRanges();
    if (ranges.length === 0) return;

    setIsSubmitting(true);

    ranges.forEach(range => {
        const newRequest: LeaveRequest = {
            id: crypto.randomUUID(),
            employeeId: currentUser.id,
            startDate: range.start,
            endDate: range.end,
            type: 'Ferie', // Force 'Ferie' for plan requests
            status: 'pending',
            notes: formNotes
        };
        storageService.saveLeaveRequest(newRequest);
    });
    
    setTimeout(() => {
      onRequestsUpdate();
      setIsSubmitting(false);
      setShowModal(false);
      setFormNotes('');
      setSelectedDates(new Set()); 
    }, 500);
  };

  const handleApproveReject = (request: LeaveRequest, status: 'approved' | 'rejected') => {
    const updated: LeaveRequest = { 
        ...request, 
        status,
        approvedBy: status === 'approved' ? currentUser.name : undefined
    };
    storageService.saveLeaveRequest(updated);
    
    if (status === 'approved') {
        syncEntries(updated, 'add');
    } else if (status === 'rejected') {
        // Se era approvato in precedenza, rimuoviamo le entry
        if (request.status === 'approved') {
           syncEntries(updated, 'remove');
        }
        // Se era pending, non c'era nulla da rimuovere
    }

    onRequestsUpdate();
    if (selectedRequest && selectedRequest.id === request.id) {
        setSelectedRequest(updated);
    }
  };

  const handleDeleteRequest = () => {
    if (!selectedRequest) return;
    if (confirm('Sei sicuro di voler eliminare questa richiesta?')) {
        // Se era approvata, rimuoviamo anche le entry
        if (selectedRequest.status === 'approved') {
            syncEntries(selectedRequest, 'remove');
        }
        storageService.deleteLeaveRequest(selectedRequest.id);
        onRequestsUpdate();
        setSelectedRequest(null);
    }
  };

  const applyBridge = (suggestion: BridgeSuggestion) => {
      const newSet = new Set(selectedDates);
      suggestion.datesToRequest.forEach(d => newSet.add(d));
      setSelectedDates(newSet);
      setShowOptimizer(false);
      
      if (scrollContainerRef.current) {
          const date = suggestion.startDate;
          const dayOfYear = (date.getTime() - new Date(currentYear, 0, 1).getTime()) / 86400000;
          scrollContainerRef.current.scrollLeft = dayOfYear * 32 - 100;
      }
  };

  // COMPONENT: Employee Stats Badge (Used in Modals)
  const EmployeeStatsBadge = ({ employeeId }: { employeeId: string }) => {
      const stats = employeeStats[employeeId];
      if (!stats) return null;

      return (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 grid grid-cols-3 gap-2 text-center mt-3">
              <div className="flex flex-col items-center">
                  <div className="bg-teal-100 text-teal-700 p-1.5 rounded-full mb-1">
                      <Palmtree className="w-3 h-3" />
                  </div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold">Ferie (gg)</span>
                  <span className="text-sm font-bold text-slate-700">{(stats.ferieTaken / 8).toFixed(1)}</span>
              </div>
              <div className="flex flex-col items-center border-l border-slate-100">
                  <div className="bg-amber-100 text-amber-700 p-1.5 rounded-full mb-1">
                      <Clock className="w-3 h-3" />
                  </div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold">Permessi (h)</span>
                  <span className="text-sm font-bold text-slate-700">{stats.permessiTaken}h</span>
              </div>
              <div className="flex flex-col items-center border-l border-slate-100">
                  <div className="bg-rose-100 text-rose-700 p-1.5 rounded-full mb-1">
                      <Stethoscope className="w-3 h-3" />
                  </div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold">Malattia (gg)</span>
                  <span className="text-sm font-bold text-slate-700">{(stats.malattiaTaken / 8).toFixed(0)}</span>
              </div>
          </div>
      );
  };

  const calculatedRanges = useMemo(() => calculateRanges(), [selectedDates]);

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden relative print:h-auto print:border-0 print:shadow-none">
      
      <style>{`
        @media print {
          @page {
            size: landscape;
            margin: 5mm;
          }
          body {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .no-print {
            display: none !important;
          }
          .custom-scrollbar {
            overflow: visible !important;
            width: auto !important;
          }
          .print-expand {
            overflow: visible !important;
            width: 100% !important;
          }
        }
      `}</style>

      {/* --- HEADER --- */}
      <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row justify-between items-center gap-4 bg-white z-20 shadow-sm print:border-b-2 print:shadow-none">
        <div className="flex items-center gap-4">
          <div className="bg-teal-100 p-2 rounded-lg print:bg-transparent print:p-0">
            <Palmtree className="w-6 h-6 text-teal-600 print:text-black" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-800 print:text-black">Calendario Aziendale</h2>
            <div className="flex items-center gap-2 text-sm text-slate-500 print:text-black">
                <button onClick={handlePrevYear} className="hover:bg-slate-100 p-1 rounded no-print"><ChevronLeft className="w-4 h-4" /></button>
                <span className="font-bold text-slate-700 text-base">{currentYear}</span>
                <button onClick={handleNextYear} className="hover:bg-slate-100 p-1 rounded no-print"><ChevronRight className="w-4 h-4" /></button>
            </div>
          </div>
        </div>

        {/* Legend & Tools */}
        <div className="flex items-center gap-6">
            <div className="flex items-center gap-4 text-xs overflow-x-auto max-w-full px-2 hidden lg:flex">
                <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-teal-500 print:border print:border-black"></span> Ferie
                </div>
                <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-amber-500 print:border print:border-black"></span> Permesso
                </div>
                <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-rose-500 print:border print:border-black"></span> Malattia
                </div>
                <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded border-2 border-slate-300 bg-white border-dashed print:border-black"></span> In Attesa
                </div>
            </div>

            <div className="flex items-center gap-2">
                <button
                    onClick={() => setShowOptimizer(true)}
                    className="bg-indigo-50 hover:bg-indigo-100 text-indigo-600 px-3 py-2 rounded-lg transition-colors no-print flex items-center gap-2 text-sm font-medium border border-indigo-200"
                    title="Ottimizza le tue ferie"
                >
                    <Sparkles className="w-4 h-4" />
                    <span className="hidden sm:inline">Ottimizza Ferie</span>
                </button>

                <button 
                    onClick={handlePrint}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 p-2 rounded-full transition-colors no-print"
                    title="Stampa Piano Ferie"
                >
                    <Printer className="w-5 h-5" />
                </button>

                {canApprove && (
                    <button 
                        onClick={() => setShowApprovalQueue(true)}
                        className="relative bg-white border border-slate-200 p-2 rounded-full hover:bg-slate-50 transition-colors no-print"
                        title="Richieste in Attesa (Solo Manager)"
                    >
                        <Bell className="w-5 h-5 text-slate-600" />
                        {pendingRequests.length > 0 && (
                            <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full animate-pulse">
                                {pendingRequests.length}
                            </span>
                        )}
                    </button>
                )}
            </div>
        </div>
      </div>

      {/* --- GANTT TIMELINE --- */}
      <div className="flex-1 flex overflow-hidden relative print:overflow-visible">
        
        {/* LEFT COLUMN: EMPLOYEES (Sticky) */}
        <div className="w-48 md:w-64 flex-shrink-0 border-r border-slate-200 bg-white z-10 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.1)] flex flex-col print:border-r-2 print:shadow-none">
          <div className="h-20 border-b border-slate-200 bg-slate-50 flex items-center px-4 font-bold text-slate-500 text-xs uppercase tracking-wider print:bg-white print:border-b-2 print:text-black">
            Dipendenti
          </div>
          <div className="flex-1 overflow-hidden bg-white print:overflow-visible">
            {employees.map(emp => {
               const isMe = emp.id === currentUser.id;
               return (
                <div key={emp.id} className={`h-12 border-b border-slate-100 flex items-center px-4 transition-colors ${isMe ? 'bg-amber-50/50 border-l-4 border-l-amber-400 print:border-l-0 print:bg-white' : 'hover:bg-slate-50 print:bg-white'}`}>
                    <div className="flex items-center gap-2 truncate">
                            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${isMe ? 'bg-indigo-600 text-white print:bg-black print:text-white' : 'bg-slate-100 text-slate-500 print:bg-white print:border print:border-black'}`}>
                                {emp.name.charAt(0)}
                            </div>
                            <div className="truncate">
                                <div className={`text-sm font-medium truncate ${isMe ? 'text-slate-900 font-bold' : 'text-slate-700'}`}>
                                    {emp.name} {isMe && <span className="no-print">(Tu)</span>}
                                </div>
                                <div className="text-[10px] text-slate-400 truncate no-print">{emp.role}</div>
                            </div>
                    </div>
                </div>
               );
            })}
          </div>
        </div>

        {/* RIGHT AREA: SCROLLABLE TIMELINE */}
        <div className="flex-1 overflow-x-auto overflow-y-hidden bg-white custom-scrollbar select-none print:overflow-visible print:w-auto" ref={scrollContainerRef}>
           <div className="min-w-max">
              
              {/* HEADERS */}
              <div className="h-20 flex flex-col border-b border-slate-200 bg-slate-50 print:bg-white print:border-b-2">
                  {/* Month Row */}
                  <div className="h-10 flex">
                      {monthsData.map((month, idx) => (
                          <div 
                            key={idx} 
                            className="flex-shrink-0 border-r border-slate-200 px-2 flex items-center text-xs font-bold text-slate-600 uppercase bg-slate-100/50 sticky top-0 print:static print:bg-white print:border-black print:text-black"
                            // 32px per day cell matching grid
                            style={{ width: `${month.daysCount * 32}px` }}
                          >
                              {month.name}
                          </div>
                      ))}
                  </div>
                  {/* Day Row */}
                  <div className="h-10 flex">
                      {yearDays.map((day, idx) => {
                          const isWknd = isWeekend(day);
                          const isToday = day.toDateString() === new Date().toDateString();
                          const holidayName = getHolidayName(day);

                          let dayClass = 'bg-white text-slate-600';
                          if (isWknd) dayClass = 'bg-blue-50 text-slate-400 print:bg-slate-100';
                          if (holidayName) dayClass = 'bg-red-50 text-red-600 font-bold border-b-2 border-red-400 print:text-black print:border-black';
                          if (isToday) dayClass = 'bg-blue-100 text-blue-700 font-bold print:bg-white print:text-black';

                          return (
                            <div 
                                key={idx} 
                                // FIXED WIDTH 32px (w-[32px]) to prevent misalignment with Month Header
                                className={`w-[32px] flex-shrink-0 border-r border-slate-200 flex items-center justify-center text-[10px] font-medium relative group cursor-default ${dayClass} print:border-slate-300`}
                            >
                                {holidayName && (
                                    <div className="absolute bottom-full mb-1 left-1/2 transform -translate-x-1/2 bg-red-600 text-white text-[9px] px-2 py-1 rounded shadow-sm whitespace-nowrap z-30 hidden group-hover:block no-print">
                                        {holidayName}
                                        <div className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-1 border-4 border-transparent border-t-red-600"></div>
                                    </div>
                                )}
                                {day.getDate()}
                            </div>
                          );
                      })}
                  </div>
              </div>

              {/* BODY: CELLS */}
              <div>
                 {employees.map(emp => {
                     const isMe = emp.id === currentUser.id;
                     
                     return (
                        <div key={emp.id} className={`h-12 flex border-b border-slate-100 ${isMe ? 'bg-amber-50/20 print:bg-white' : ''}`}>
                            {yearDays.map((day, idx) => {
                                const dateStr = formatDateKey(day);
                                const request = requestsMap.get(emp.id)?.get(dateStr);
                                const isWknd = isWeekend(day);
                                const holidayName = getHolidayName(day);
                                const isSelected = isMe && selectedDates.has(dateStr);

                                // Match visual style with Timesheet grid
                                let cellClass = 'bg-white';
                                if (isWknd) cellClass = 'bg-blue-50 print:bg-slate-100';
                                if (holidayName) cellClass = 'bg-red-50/50 print:bg-slate-200'; 

                                if (isMe) {
                                    if (!request) {
                                         cellClass += ' hover:bg-indigo-100 cursor-pointer active:bg-indigo-200 transition-colors duration-75 no-print';
                                    }
                                }
                                
                                if (isSelected) {
                                    cellClass = 'bg-indigo-500 text-white border-indigo-600 hover:bg-indigo-600';
                                }

                                let content = null;

                                if (request) {
                                    const baseColor = LEAVE_COLORS[request.type] || 'bg-slate-400';
                                    const opacity = request.status === 'pending' ? 'opacity-50 border-2 border-dashed border-slate-400' : '';
                                    
                                    cellClass = `bg-white relative group cursor-pointer`; 
                                    content = (
                                        <div 
                                            className={`absolute top-2 bottom-2 left-0 right-0 mx-px rounded-sm ${baseColor} ${opacity} transition-transform hover:scale-y-110 z-10 print:border print:border-black print:bg-teal-500`}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setSelectedRequest(request);
                                            }}
                                        >
                                            <div className="hidden group-hover:block absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 bg-slate-800 text-white text-xs p-2 rounded shadow-lg whitespace-nowrap z-50 pointer-events-none no-print">
                                                <strong>{request.type} ({request.status})</strong><br/>
                                                {request.hours && <span className="text-amber-300 block my-0.5">{request.hours} ore</span>}
                                                {request.approvedBy && <span className="text-green-300 block my-1">Approvato da: {request.approvedBy}</span>}
                                                {request.notes && <span className="italic">"{request.notes}"</span>}
                                            </div>
                                        </div>
                                    );
                                }

                                return (
                                    <div 
                                        key={idx} 
                                        // FIXED WIDTH 32px to align with headers
                                        className={`w-[32px] flex-shrink-0 border-r border-slate-100 transition-colors ${cellClass} print:border-slate-200`}
                                        onMouseDown={() => handleCellClick(emp.id, day)}
                                    >
                                        {content}
                                    </div>
                                );
                            })}
                        </div>
                     );
                 })}
              </div>
           </div>
        </div>

        {/* --- FLOATING SELECTION ACTION BAR --- */}
        {selectedDates.size > 0 && (
            <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2 bg-slate-900 text-white p-4 rounded-2xl shadow-2xl z-40 flex items-center gap-6 animate-in slide-in-from-bottom-4 no-print">
                <div className="flex flex-col">
                    <span className="text-[10px] uppercase text-slate-400 font-bold tracking-wider">Giorni Selezionati</span>
                    <div className="font-bold text-lg whitespace-nowrap flex items-center gap-2">
                        <CalendarIcon className="w-4 h-4 text-indigo-400" />
                        {selectedDates.size} {selectedDates.size === 1 ? 'giorno' : 'giorni'}
                    </div>
                </div>
                
                <div className="h-8 w-px bg-slate-700"></div>

                <div className="flex gap-2">
                    <button 
                        onClick={() => setSelectedDates(new Set())}
                        className="px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-800 transition-colors text-slate-300"
                    >
                        Annulla
                    </button>
                    <button 
                        onClick={openRequestModal}
                        className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-lg flex items-center gap-2 transition-transform hover:scale-105"
                    >
                        <Send className="w-4 h-4" />
                        Procedi
                    </button>
                </div>
            </div>
        )}

      </div>

      {/* --- MODAL: OPTIMIZER / BRIDGE CALCULATOR --- */}
      {showOptimizer && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 no-print">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col animate-in fade-in zoom-in duration-200">
                <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-gradient-to-r from-indigo-50 to-blue-50">
                    <div className="flex items-center gap-3">
                        <div className="bg-white p-2 rounded-lg shadow-sm">
                            <Sparkles className="w-6 h-6 text-indigo-600" />
                        </div>
                        <div>
                            <h3 className="font-bold text-xl text-slate-800">Calcolatore Ponti {currentYear}</h3>
                            <p className="text-sm text-slate-500">Massimizza il tuo riposo usando il minimo di ferie.</p>
                        </div>
                    </div>
                    <button onClick={() => setShowOptimizer(false)} className="p-2 hover:bg-white/50 rounded-full text-slate-500"><X className="w-6 h-6" /></button>
                </div>

                <div className="p-6 overflow-y-auto flex-1 bg-slate-50">
                    {bridgeSuggestions.length === 0 ? (
                        <div className="text-center py-12 text-slate-400">
                            <Palmtree className="w-12 h-12 mx-auto mb-3 opacity-20" />
                            <p>Nessun ponte vantaggioso trovato per le date rimanenti di quest'anno.</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-4">
                            {bridgeSuggestions.map((bridge, idx) => (
                                <div key={idx} className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 group">
                                    
                                    