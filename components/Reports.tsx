import React, { useState, useMemo } from 'react';
import { Download, FileSpreadsheet, PieChart as PieChartIcon, ChevronLeft, ChevronRight, Users, X, Calendar, User, Clock, TrendingUp, Activity, BarChart3, PartyPopper, CalendarDays, Palmtree, LayoutDashboard, Briefcase, ArrowLeft, CheckCircle, CalendarRange, Stethoscope } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell, Legend, Label, AreaChart, Area, ReferenceLine } from 'recharts';
import { Employee, Project, TimeEntry } from '../types.ts';
import { downloadCSV } from '../services/csvService.ts';

interface ReportsProps {
  employees: Employee[];
  projects: Project[];
  entries: TimeEntry[];
}

// Mappa colori Tailwind -> Hex per Recharts
const TW_COLOR_MAP: Record<string, string> = {
  'bg-blue-500': '#3b82f6',
  'bg-green-500': '#22c55e',
  'bg-red-500': '#ef4444',
  'bg-purple-500': '#a855f7',
  'bg-orange-500': '#f97316',
  'bg-indigo-500': '#6366f1',
  'bg-pink-500': '#ec4899',
  'bg-teal-500': '#14b8a6',
  'bg-slate-400': '#94a3b8', // Default/Grey
  'bg-amber-500': '#f59e0b',
  'bg-rose-500': '#f43f5e',
};

const ABSENCE_COLORS: Record<string, string> = {
  'Ferie': '#14b8a6', // Teal
  'Malattia': '#ef4444', // Red
  'Festivo': '#94a3b8', // Slate
  'Permesso': '#f59e0b', // Amber
  'Default': '#6366f1' // Indigo
};

const STANDARD_DAILY_HOURS = 8;

// Configurazione Festività Italiane
interface Holiday {
  day: number;
  month: number; // 0-11
  name: string;
  year?: number; // Se specificato, vale solo per quell'anno (es. Pasqua)
}

const FIXED_HOLIDAYS: Holiday[] = [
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

// Festività mobili (Pasqua/Pasquetta) per anni recenti
const DYNAMIC_HOLIDAYS: Holiday[] = [
  { day: 31, month: 2, year: 2024, name: 'Pasqua' }, // Marzo
  { day: 1, month: 3, year: 2024, name: 'Lunedì dell\'Angelo' }, // Aprile
  { day: 20, month: 3, year: 2025, name: 'Pasqua' }, // Aprile
  { day: 21, month: 3, year: 2025, name: 'Lunedì dell\'Angelo' }, // Aprile
];

export const Reports: React.FC<ReportsProps> = ({ employees, projects, entries }) => {
  const [viewDate, setViewDate] = useState(new Date());
  const [activeTab, setActiveTab] = useState<'overview' | 'employees' | 'holidays'>('overview');
  const [selectedAbsenceCategory, setSelectedAbsenceCategory] = useState<string | null>(null);
  const [showOvertimeModal, setShowOvertimeModal] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  
  // New state for time range toggle in Employee Detail
  const [timeRange, setTimeRange] = useState<'month' | 'year'>('month');

  const changeMonth = (delta: number) => {
    const newDate = new Date(viewDate);
    newDate.setMonth(newDate.getMonth() + delta);
    setViewDate(newDate);
    setSelectedAbsenceCategory(null); 
    setShowOvertimeModal(false);
    // Non resettiamo selectedEmployeeId per permettere di navigare i mesi dello stesso dipendente
  };

  const currentMonthName = viewDate.toLocaleString('it-IT', { month: 'long', year: 'numeric' });

  // --- CALCOLO FESTIVITÀ MESE CORRENTE ---
  const currentMonthHolidays = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();

    // Uniamo fissi e dinamici
    const all = [
        ...FIXED_HOLIDAYS, 
        ...DYNAMIC_HOLIDAYS.filter(h => h.year === year)
    ];

    return all.filter(h => h.month === month).map(h => {
        const date = new Date(year, month, h.day);
        const dayOfWeek = date.getDay(); // 0 = Dom, 6 = Sab
        // Consideriamo ore "regalate" solo se cade Lun-Ven (1-5)
        const isWorkingDay = dayOfWeek >= 1 && dayOfWeek <= 5;
        
        return {
            ...h,
            date: date,
            isWorkingDay,
            hoursValue: isWorkingDay ? 8 : 0
        };
    }).sort((a, b) => a.day - b.day);
  }, [viewDate]);

  const totalHolidayHours = currentMonthHolidays.reduce((sum, h) => sum + h.hoursValue, 0);

  // --- CALCOLO CAPACITÀ LAVORATIVA MENSILE (Giorni Lavorativi * 8h) ---
  const monthlyCapacityHours = useMemo(() => {
      const year = viewDate.getFullYear();
      const month = viewDate.getMonth();
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      let workingDays = 0;

      for (let i = 1; i <= daysInMonth; i++) {
          const date = new Date(year, month, i);
          const dayOfWeek = date.getDay();
          // Se non è weekend
          if (dayOfWeek !== 0 && dayOfWeek !== 6) {
              // Se non è festivo infrasettimanale
              const isHoliday = currentMonthHolidays.some(h => h.day === i);
              if (!isHoliday) {
                  workingDays++;
              }
          }
      }
      return workingDays * STANDARD_DAILY_HOURS;
  }, [viewDate, currentMonthHolidays]);


  // Filter entries for the selected month (used in Overview and Employee List)
  const filteredEntries = useMemo(() => {
    return entries.filter(e => {
      const d = new Date(e.date);
      return d.getMonth() === viewDate.getMonth() && d.getFullYear() === viewDate.getFullYear();
    });
  }, [entries, viewDate]);

  // --- CALCOLO STRAORDINARI ---
  const overtimeData = useMemo(() => {
    const dailyMap = new Map<string, TimeEntry[]>();

    filteredEntries.forEach(entry => {
        const project = projects.find(p => p.id === entry.projectId);
        if (project && !project.isSystem) {
            const key = `${entry.employeeId}|${entry.date}`;
            if (!dailyMap.has(key)) {
                dailyMap.set(key, []);
            }
            dailyMap.get(key)?.push(entry);
        }
    });

    const overtimes: any[] = [];

    dailyMap.forEach((dayEntries, key) => {
        const totalHours = dayEntries.reduce((sum, e) => sum + e.hours, 0);
        
        if (totalHours > STANDARD_DAILY_HOURS) {
            const [empId, dateStr] = key.split('|');
            const extra = totalHours - STANDARD_DAILY_HOURS;
            const employee = employees.find(e => e.id === empId);
            
            const details = dayEntries.map(e => {
                const p = projects.find(proj => proj.id === e.projectId);
                return {
                    name: p?.name || 'Sconosciuto',
                    hours: e.hours,
                    color: p?.color || 'bg-slate-200'
                };
            });

            overtimes.push({
                id: key,
                employeeId: empId,
                employeeName: employee?.name || 'Sconosciuto',
                date: dateStr,
                overtimeHours: extra,
                totalDailyHours: totalHours,
                projectDetails: details
            });
        }
    });

    return overtimes.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [filteredEntries, projects, employees]);

  const totalOvertimeHours = overtimeData.reduce((sum, item) => sum + item.overtimeHours, 0);

  // Calculate detailed stats per employee (Month view default for list)
  const employeeStats = useMemo(() => {
    return employees.map(emp => {
      const empEntries = filteredEntries.filter(e => e.employeeId === emp.id);
      const totalHours = empEntries.reduce((sum, e) => sum + e.hours, 0);
      
      // Calcolo ore produttive (Escludendo Ferie, Malattia, Festivo dal conteggio "Lavorato")
      const productiveHours = empEntries
        .filter(e => {
            const p = projects.find(proj => proj.id === e.projectId);
            return p && !p.isSystem;
        })
        .reduce((sum, e) => sum + e.hours, 0);

      const absenceHours = totalHours - productiveHours;
      
      // Utilization Rate based on Monthly Capacity
      const utilizationRate = monthlyCapacityHours > 0 
        ? Math.round((productiveHours / monthlyCapacityHours) * 100) 
        : 0;

      const projectBreakdown = projects.map(proj => {
        const projHours = empEntries
          .filter(e => e.projectId === proj.id)
          .reduce((sum, e) => sum + e.hours, 0);
        return { project: proj, hours: projHours };
      }).filter(p => p.hours > 0);

      return {
        employee: emp,
        totalHours,
        productiveHours,
        absenceHours,
        utilizationRate,
        projectBreakdown
      };
    }).sort((a, b) => b.productiveHours - a.productiveHours); // Sort by most productive
  }, [employees, filteredEntries, projects, monthlyCapacityHours]);

  // --- SINGLE EMPLOYEE STATS (Detail View) ---
  const selectedEmployeeStats = useMemo(() => {
      if (!selectedEmployeeId) return null;
      const emp = employees.find(e => e.id === selectedEmployeeId);
      if (!emp) return null;

      // DETERMINE ENTRY SOURCE BASED ON TIME RANGE
      let empEntries: TimeEntry[] = [];
      if (timeRange === 'year') {
          // Filter all entries for current year
          const targetYear = viewDate.getFullYear();
          empEntries = entries.filter(e => 
              e.employeeId === emp.id && 
              new Date(e.date).getFullYear() === targetYear
          );
      } else {
          // Filter using existing monthly subset
          empEntries = filteredEntries.filter(e => e.employeeId === emp.id);
      }

      const totalHours = empEntries.reduce((sum, e) => sum + e.hours, 0);

      // Projects distribution for Pie Chart
      const pieData = projects
        .map(p => {
            const h = empEntries.filter(e => e.projectId === p.id).reduce((s, e) => s + e.hours, 0);
            return {
                name: p.name,
                value: h,
                color: p.isSystem ? (ABSENCE_COLORS[p.name] || '#94a3b8') : (TW_COLOR_MAP[p.color] || '#3b82f6'),
                isSystem: p.isSystem
            };
        })
        .filter(d => d.value > 0)
        .sort((a, b) => b.value - a.value);

      // Timeline Data Logic (Adaptive) - KEEPING LOGIC FOR CALCULATION, BUT REMOVED FROM RENDER
      let timelineData: { name: string, hours: number, sortKey: string }[] = [];
      
      if (timeRange === 'year') {
          // GROUP BY MONTH
          const monthsMap = new Array(12).fill(0);
          empEntries.forEach(e => {
              const m = new Date(e.date).getMonth();
              monthsMap[m] += e.hours;
          });
          timelineData = monthsMap.map((hours, idx) => ({
              name: new Date(viewDate.getFullYear(), idx, 1).toLocaleString('it-IT', { month: 'short' }),
              hours: hours,
              sortKey: new Date(viewDate.getFullYear(), idx, 1).toISOString()
          }));
      } else {
          // GROUP BY DAY (Existing logic)
          const timelineMap = new Map<string, number>();
          const daysInMonth = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 0).getDate();
          for(let i=1; i<=daysInMonth; i++) {
              const dateStr = new Date(viewDate.getFullYear(), viewDate.getMonth(), i).toISOString().slice(0,10);
              timelineMap.set(dateStr, 0);
          }
          empEntries.forEach(e => {
              const curr = timelineMap.get(e.date) || 0;
              timelineMap.set(e.date, curr + e.hours);
          });
          timelineData = Array.from(timelineMap.entries()).map(([date, hours]) => ({
              name: new Date(date).getDate().toString(),
              hours: hours,
              sortKey: date
          }));
      }

      // Stats breakdown
      const productiveHours = empEntries.filter(e => {
          const p = projects.find(proj => proj.id === e.projectId);
          return p && !p.isSystem;
      }).reduce((s, e) => s + e.hours, 0);

      const absenceHours = totalHours - productiveHours;
      
      // Specific Absences Breakdown
      const ferieHours = empEntries.filter(e => {
          const p = projects.find(proj => proj.id === e.projectId);
          return p && p.name === 'Ferie';
      }).reduce((s, e) => s + e.hours, 0);

      const malattiaHours = empEntries.filter(e => {
        const p = projects.find(proj => proj.id === e.projectId);
        return p && p.name === 'Malattia';
      }).reduce((s, e) => s + e.hours, 0);

      // Overtime logic needs to match range
      let overtime = 0;
      const dailySum = new Map<string, number>();
      
      // Pre-calculate daily sums to find overtime (only on productive work)
      empEntries.forEach(e => {
          const p = projects.find(proj => proj.id === e.projectId);
          if (p && !p.isSystem) {
              const k = e.date;
              dailySum.set(k, (dailySum.get(k) || 0) + e.hours);
          }
      });
      dailySum.forEach(val => {
          if (val > 8) overtime += (val - 8);
      });

      // Permit Hours Calculation
      const permitHours = empEntries
        .filter(e => {
            const p = projects.find(proj => proj.id === e.projectId);
            return p && p.name === 'Permesso';
        })
        .reduce((sum, e) => sum + e.hours, 0);

      return {
          employee: emp,
          totalHours,
          productiveHours,
          absenceHours,
          ferieHours,
          malattiaHours,
          overtime,
          permitHours,
          pieData,
          timelineData,
          entries: empEntries
      };
  }, [selectedEmployeeId, filteredEntries, entries, employees, projects, viewDate, timeRange]);

  // Chart Data: Cumulative Hours per project (All Time - Monthly Context)
  const projectChartData = useMemo(() => {
    return projects
      .filter(p => !p.isSystem) 
      .map(project => {
        const monthlyHours = filteredEntries
            .filter(e => e.projectId === project.id)
            .reduce((sum, e) => sum + e.hours, 0);

        return {
          name: project.name,
          hours: monthlyHours,
          fill: TW_COLOR_MAP[project.color] || '#94a3b8'
        };
      })
      .filter(p => p.hours > 0)
      .sort((a, b) => b.hours - a.hours); 
  }, [projects, filteredEntries]);

  // Chart Data: Absences
  const absenceChartData = useMemo(() => {
    const absenceIds = projects
        .filter(p => p.isSystem && ['Ferie', 'Malattia', 'Festivo', 'Permesso'].includes(p.name))
        .map(p => p.id);

    return projects
      .filter(p => absenceIds.includes(p.id))
      .map(project => {
        const hours = filteredEntries
          .filter(e => e.projectId === project.id)
          .reduce((sum, e) => sum + e.hours, 0);
        
        return {
          id: project.id,
          name: project.name,
          hours,
          color: ABSENCE_COLORS[project.name] || ABSENCE_COLORS['Default']
        };
      }).filter(p => p.hours > 0);
  }, [projects, filteredEntries]);

  // --- CHART: TREND GIORNALIERO (Stacked Area) ---
  const dailyTrendData = useMemo(() => {
      const daysInMonth = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 0).getDate();
      const data = [];

      for(let i=1; i<=daysInMonth; i++) {
          const currentDateStr = new Date(viewDate.getFullYear(), viewDate.getMonth(), i).toISOString().slice(0,10);
          const dayEntries = filteredEntries.filter(e => e.date === currentDateStr);
          
          let workHours = 0;
          let absenceHours = 0;

          dayEntries.forEach(e => {
              const p = projects.find(proj => proj.id === e.projectId);
              if (p?.isSystem) absenceHours += e.hours;
              else workHours += e.hours;
          });

          data.push({
              day: i,
              work: workHours,
              absence: absenceHours,
              total: workHours + absenceHours
          });
      }
      return data;
  }, [filteredEntries, viewDate, projects]);

  const totalHoursMonth = filteredEntries.reduce((acc, curr) => acc + curr.hours, 0);
  const totalProductiveHours = projectChartData.reduce((acc, curr) => acc + curr.hours, 0);
  
  const totalAbsenceHours = useMemo(() => {
    const absenceCategories = ['Ferie', 'Malattia', 'Permesso'];
    return filteredEntries
        .filter(e => {
            const p = projects.find(proj => proj.id === e.projectId);
            return p && absenceCategories.includes(p.name);
        })
        .reduce((sum, e) => sum + e.hours, 0);
  }, [filteredEntries, projects]);

  const totalPermitHours = useMemo(() => {
    return filteredEntries
        .filter(e => {
            const p = projects.find(proj => proj.id === e.projectId);
            return p && p.name === 'Permesso';
        })
        .reduce((sum, e) => sum + e.hours, 0);
  }, [filteredEntries, projects]);

  // Total Company Capacity (Active employees * monthly per-person capacity)
  const totalCompanyCapacity = useMemo(() => {
      return monthlyCapacityHours * employees.length;
  }, [monthlyCapacityHours, employees]);

  const globalUtilization = totalCompanyCapacity > 0 
    ? (totalHoursMonth / totalCompanyCapacity) * 100 
    : 0;

  // Get details for the selected absence slice
  const selectedAbsenceDetails = useMemo(() => {
    if (!selectedAbsenceCategory) return [];
    const project = projects.find(p => p.name === selectedAbsenceCategory);
    if (!project) return [];

    return filteredEntries
        .filter(e => e.projectId === project.id)
        .map(e => ({
            ...e,
            employeeName: employees.find(emp => emp.id === e.employeeId)?.name || 'Sconosciuto'
        }))
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [selectedAbsenceCategory, filteredEntries, projects, employees]);

  // Custom render function for percentages
  const renderCustomizedLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent, index }: any) => {
    const RADIAN = Math.PI / 180;
    const radius = outerRadius + 20; // Position label outside
    const x = cx + radius * Math.cos(-midAngle * RADIAN);
    const y = cy + radius * Math.sin(-midAngle * RADIAN);
  
    return (
      <text x={x} y={y} fill="#334155" textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central" className="text-xs font-bold">
        {`${(percent * 100).toFixed(0)}%`}
      </text>
    );
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8 relative">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center pb-6 border-b border-slate-200 gap-4">
        <div>
          <h2 className="text-3xl font-bold text-slate-800">Report Aziendale</h2>
          <p className="text-slate-500 mt-1">Analisi per il mese di <span className="font-bold capitalize text-blue-600">{currentMonthName}</span>.</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center bg-white rounded-lg border border-slate-200 p-1 shadow-sm">
                <button onClick={() => changeMonth(-1)} className="p-2 hover:bg-slate-50 rounded-md transition-colors text-slate-600">
                    <ChevronLeft className="w-5 h-5" />
                </button>
                <span className="px-4 font-bold text-slate-700 capitalize min-w-[140px] text-center">
                    {currentMonthName}
                </span>
                <button onClick={() => changeMonth(1)} className="p-2 hover:bg-slate-50 rounded-md transition-colors text-slate-600">
                    <ChevronRight className="w-5 h-5" />
                </button>
            </div>

            <button
            onClick={() => downloadCSV(filteredEntries, projects, employees)}
            className="bg-green-600 hover:bg-green-700 text-white px-4 py-2.5 rounded-lg shadow-md flex items-center gap-2 transition-colors font-medium text-sm"
            >
            <FileSpreadsheet className="w-4 h-4" />
            Esporta Mese
            </button>
        </div>
      </div>

      {/* TABS NAVIGATION */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
            onClick={() => { setActiveTab('overview'); setSelectedEmployeeId(null); }}
            className={`px-6 py-3 font-medium text-sm rounded-t-lg transition-colors flex items-center gap-2 ${
                activeTab === 'overview' 
                ? 'bg-white text-blue-600 border-x border-t border-slate-200 -mb-px' 
                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
        >
            <LayoutDashboard className="w-4 h-4" />
            Dashboard & KPI
        </button>
        <button
            onClick={() => { setActiveTab('employees'); setSelectedEmployeeId(null); }}
            className={`px-6 py-3 font-medium text-sm rounded-t-lg transition-colors flex items-center gap-2 ${
                activeTab === 'employees' 
                ? 'bg-white text-blue-600 border-x border-t border-slate-200 -mb-px' 
                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
        >
            <Users className="w-4 h-4" />
            Analisi Dipendenti
        </button>
        <button
            onClick={() => { setActiveTab('holidays'); setSelectedEmployeeId(null); }}
            className={`px-6 py-3 font-medium text-sm rounded-t-lg transition-colors flex items-center gap-2 ${
                activeTab === 'holidays' 
                ? 'bg-white text-blue-600 border-x border-t border-slate-200 -mb-px' 
                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
        >
            <CalendarDays className="w-4 h-4" />
            Festività & Calendario
        </button>
      </div>

      {/* --- TAB CONTENT: OVERVIEW --- */}
      {activeTab === 'overview' && (
        <div className="space-y-8 animate-in fade-in duration-300">
            
            {/* 1. KPI Cards - Updated Strategy */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
                {/* Hours & Productivity */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 relative overflow-hidden">
                    <div className="absolute right-0 top-0 p-4 opacity-5">
                        <Activity className="w-16 h-16" />
                    </div>
                    <p className="text-slate-500 text-xs font-bold uppercase tracking-wide mb-1">Ore Produttive</p>
                    <p className="text-3xl font-bold text-slate-900">{totalProductiveHours} <span className="text-sm text-slate-400 font-normal">h</span></p>
                    <div className="mt-2 flex items-center gap-2 text-xs font-medium">
                        <span className="text-slate-500">vs Totale: </span>
                        <span className="text-slate-800">{totalHoursMonth} h</span>
                    </div>
                </div>

                {/* Company Capacity (Updated Label) */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
                    <div className="flex justify-between items-start">
                        <p className="text-slate-500 text-xs font-bold uppercase tracking-wide mb-1">Totale Ore Disponibili</p>
                        <Users className="w-4 h-4 text-indigo-400 opacity-70" />
                    </div>
                    <div className="flex items-end gap-2">
                        <p className="text-3xl font-bold text-indigo-600">{totalCompanyCapacity}</p>
                        <p className="mb-1 text-xs text-indigo-400 font-medium">h totali</p>
                    </div>
                    <div className="flex justify-between items-center mt-3 text-[10px] text-slate-400">
                        <span>{employees.length} dip. x {monthlyCapacityHours}h</span>
                    </div>
                    <div className="w-full bg-slate-100 h-1.5 mt-1 rounded-full overflow-hidden relative" title={`Saturazione: ${globalUtilization.toFixed(0)}%`}>
                        <div 
                            className={`h-full rounded-full ${totalHoursMonth > totalCompanyCapacity ? 'bg-red-500' : 'bg-indigo-500'}`} 
                            style={{ width: `${Math.min(globalUtilization, 100)}%` }}
                        ></div>
                    </div>
                    <div className="text-right text-[10px] font-bold text-slate-500 mt-1">
                        {globalUtilization.toFixed(0)}% Saturazione
                    </div>
                </div>

                {/* Absences Cost */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
                    <div className="flex justify-between items-start">
                        <p className="text-slate-500 text-xs font-bold uppercase tracking-wide mb-1">Impatto Assenze</p>
                        <Palmtree className="w-4 h-4 text-teal-500 opacity-70" />
                    </div>
                    <p className="text-3xl font-bold text-teal-600">{totalAbsenceHours} <span className="text-sm text-teal-400 font-normal">h</span></p>
                    <p className="text-xs text-slate-400 mt-1">Ferie, Mal. & Permessi</p>
                </div>
                
                {/* Permit Hours */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
                    <div className="flex justify-between items-start">
                        <p className="text-slate-500 text-xs font-bold uppercase tracking-wide mb-1">Ore Permesso</p>
                        <Clock className="w-4 h-4 text-amber-500 opacity-70" />
                    </div>
                    <p className="text-3xl font-bold text-amber-600">{totalPermitHours} <span className="text-sm text-amber-400 font-normal">h</span></p>
                    <p className="text-xs text-slate-400 mt-1">Totale Aziendale</p>
                </div>

                {/* Overtime Risk */}
                <div 
                    className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 cursor-pointer hover:shadow-md hover:border-orange-200 transition-all group"
                    onClick={() => setShowOvertimeModal(true)}
                >
                    <div className="flex justify-between items-start">
                        <p className="text-slate-500 text-xs font-bold uppercase tracking-wide group-hover:text-orange-600 transition-colors mb-1">Straordinari</p>
                        <Clock className="w-4 h-4 text-orange-500 opacity-70" />
                    </div>
                    <p className="text-3xl font-bold text-orange-600">{totalOvertimeHours} <span className="text-sm text-orange-400 font-normal">h</span></p>
                    <p className="text-xs text-slate-400 mt-1 underline decoration-dashed">Vedi dettagli &rarr;</p>
                </div>
            </div>

            {/* 2. MAIN CHARTS ROW: Trend & Utilization */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 h-auto lg:h-[420px]">
                
                {/* Chart 1: Daily Trend (Stacked Area) */}
                <div className="lg:col-span-2 bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex flex-col">
                    <div className="mb-6 flex justify-between items-center">
                        <div>
                            <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                                <TrendingUp className="w-5 h-5 text-blue-600" />
                                Trend Giornaliero Attività
                            </h3>
                            <p className="text-xs text-slate-500">Flusso di lavoro vs Assenze nel mese corrente.</p>
                        </div>
                        <div className="flex gap-3 text-xs">
                             <div className="flex items-center gap-1"><div className="w-3 h-3 bg-blue-500 rounded-full"></div> Lavoro</div>
                             <div className="flex items-center gap-1"><div className="w-3 h-3 bg-teal-400 rounded-full"></div> Assenza/Sistema</div>
                        </div>
                    </div>
                    
                    <div className="flex-1 w-full min-h-[250px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={dailyTrendData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="colorWork" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8}/>
                                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                                    </linearGradient>
                                    <linearGradient id="colorAbsence" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#2dd4bf" stopOpacity={0.8}/>
                                        <stop offset="95%" stopColor="#2dd4bf" stopOpacity={0}/>
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#64748b'}} />
                                <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#64748b'}} />
                                <Tooltip 
                                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                                />
                                <Area type="monotone" dataKey="work" stackId="1" stroke="#3b82f6" fill="url(#colorWork)" name="Ore Lavoro" />
                                <Area type="monotone" dataKey="absence" stackId="1" stroke="#2dd4bf" fill="url(#colorAbsence)" name="Ore Assenza" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Chart 2: Employee Utilization (Horizontal Bar - Compact Version) */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex flex-col">
                    <div className="mb-4">
                        <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                            <BarChart3 className="w-5 h-5 text-indigo-600" />
                            Carico Risorse
                        </h3>
                        <p className="text-xs text-slate-500">Ore totali per dipendente (Top 10).</p>
                    </div>
                    {/* Dynamic height for compactness */}
                    <div className="w-full" style={{ height: Math.max(200, Math.min(employeeStats.length, 10) * 40) }}>
                        <ResponsiveContainer width="100%" height="100%">
                             <BarChart 
                                layout="vertical" 
                                data={employeeStats.slice(0, 10)} 
                                margin={{ top: 0, right: 10, left: 0, bottom: 0 }}
                                barCategoryGap={10} // Compact gap
                             >
                                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                                <XAxis type="number" hide />
                                <YAxis 
                                    dataKey="employee.name" 
                                    type="category" 
                                    width={100} 
                                    tick={{fontSize: 11, fill: '#475569', fontWeight: 500}} 
                                    interval={0}
                                />
                                <Tooltip 
                                    cursor={{fill: '#f8fafc'}} 
                                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                                />
                                <ReferenceLine x={monthlyCapacityHours} stroke="#ef4444" strokeDasharray="3 3" label={{ value: 'Target', position: 'insideRight', fill: '#ef4444', fontSize: 10 }} />
                                <Bar dataKey="productiveHours" stackId="a" fill="#4f46e5" radius={[0, 4, 4, 0]} barSize={18} name="Produttive" />
                                <Bar dataKey="absenceHours" stackId="a" fill="#cbd5e1" radius={[0, 4, 4, 0]} barSize={18} name="Assenze" />
                             </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            {/* 3. SECONDARY CHARTS ROW: Distribution */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Project Pie */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 h-[350px]">
                    <h3 className="text-base font-bold text-slate-800 mb-2 flex items-center gap-2">
                        <PieChartIcon className="w-4 h-4 text-slate-400" />
                        Distribuzione Progetti
                    </h3>
                    
                    {projectChartData.length > 0 ? (
                        <ResponsiveContainer width="100%" height="85%">
                            <PieChart>
                                <Pie
                                    data={projectChartData}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={60}
                                    outerRadius={80}
                                    paddingAngle={2}
                                    dataKey="hours"
                                    label={renderCustomizedLabel}
                                >
                                    {projectChartData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={entry.fill} strokeWidth={0} />
                                    ))}
                                </Pie>
                                <Tooltip />
                                <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{fontSize: '12px'}} />
                            </PieChart>
                        </ResponsiveContainer>
                    ) : (
                        <div className="h-full flex items-center justify-center text-slate-400 italic">Nessun progetto attivo.</div>
                    )}
                </div>

                {/* Absence Pie */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 h-[350px]">
                    <h3 className="text-base font-bold text-slate-800 mb-2 flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-slate-400" />
                        Tipologia Assenze
                    </h3>
                    
                    {absenceChartData.length > 0 ? (
                        <ResponsiveContainer width="100%" height="85%">
                            <PieChart>
                                <Pie
                                    data={absenceChartData}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={60}
                                    outerRadius={80}
                                    paddingAngle={2}
                                    dataKey="hours"
                                    onClick={(data) => setSelectedAbsenceCategory(data.name)}
                                    cursor="pointer"
                                >
                                    {absenceChartData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={entry.color} strokeWidth={0} />
                                    ))}
                                </Pie>
                                <Tooltip formatter={(value: number) => [`${value} ore`, 'Totale']} />
                                <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{fontSize: '12px'}} />
                            </PieChart>
                        </ResponsiveContainer>
                    ) : (
                        <div className="h-full flex items-center justify-center text-slate-400 italic">Nessuna assenza questo mese.</div>
                    )}
                </div>
            </div>
        </div>
      )}

      {/* --- TAB CONTENT: EMPLOYEES --- */}
      {activeTab === 'employees' && !selectedEmployeeId && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 animate-in fade-in duration-300">
              {employeeStats.map(stat => (
                  <div 
                    key={stat.employee.id} 
                    onClick={() => setSelectedEmployeeId(stat.employee.id)}
                    className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-blue-300 transition-all cursor-pointer group"
                  >
                      <div className="flex items-center justify-between mb-4">
                          <div className="flex items-center gap-3">
                              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-slate-100 to-slate-200 flex items-center justify-center text-slate-500 font-bold text-lg group-hover:from-blue-100 group-hover:to-blue-200 group-hover:text-blue-600 transition-colors">
                                  {stat.employee.name.charAt(0)}
                              </div>
                              <div>
                                  <div className="font-bold text-slate-800 group-hover:text-blue-700">{stat.employee.name}</div>
                                  <div className="text-xs text-slate-500">{stat.employee.role}</div>
                              </div>
                          </div>
                          <div className={`text-sm font-bold ${stat.utilizationRate > 100 ? 'text-red-500' : 'text-green-600'}`}>
                              {stat.utilizationRate}%
                          </div>
                      </div>
                      
                      <div className="space-y-3">
                          <div className="flex justify-between text-sm">
                              <span className="text-slate-500">Ore Totali</span>
                              <span className="font-medium text-slate-800">{stat.totalHours}h</span>
                          </div>
                          <div className="flex justify-between text-sm">
                              <span className="text-slate-500">Produttività</span>
                              <span className="font-medium text-slate-800">{stat.productiveHours}h</span>
                          </div>
                          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden mt-2">
                              <div 
                                  className={`h-full ${stat.utilizationRate > 100 ? 'bg-red-500' : 'bg-blue-500'}`} 
                                  style={{ width: `${Math.min(stat.utilizationRate, 100)}%` }}
                              ></div>
                          </div>
                      </div>
                  </div>
              ))}
          </div>
      )}

      {/* --- TAB CONTENT: SELECTED EMPLOYEE DETAIL --- */}
      {activeTab === 'employees' && selectedEmployeeId && selectedEmployeeStats && (
          <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
             
             {/* DETAIL HEADER */}
             <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
                <div className="flex items-center gap-4">
                    <button 
                        onClick={() => { setSelectedEmployeeId(null); setTimeRange('month'); }} 
                        className="p-2 hover:bg-white rounded-full border border-transparent hover:border-slate-200 hover:shadow-sm transition-all text-slate-500"
                    >
                        <ArrowLeft className="w-6 h-6" />
                    </button>
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xl">
                            {selectedEmployeeStats.employee.name.charAt(0)}
                        </div>
                        <div>
                            <h2 className="text-2xl font-bold text-slate-800">{selectedEmployeeStats.employee.name}</h2>
                            <p className="text-slate-500 text-sm">{selectedEmployeeStats.employee.role}</p>
                        </div>
                    </div>
                </div>
                
                {/* Time Range Toggle */}
                <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200">
                    <button
                        onClick={() => setTimeRange('month')}
                        className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all flex items-center gap-2 ${
                            timeRange === 'month' 
                            ? 'bg-white text-blue-600 shadow-sm' 
                            : 'text-slate-500 hover:text-slate-700'
                        }`}
                    >
                        <Calendar className="w-4 h-4" />
                        Mese Corrente
                    </button>
                    <button
                        onClick={() => setTimeRange('year')}
                        className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all flex items-center gap-2 ${
                            timeRange === 'year' 
                            ? 'bg-white text-blue-600 shadow-sm' 
                            : 'text-slate-500 hover:text-slate-700'
                        }`}
                    >
                        <CalendarRange className="w-4 h-4" />
                        Anno {viewDate.getFullYear()}
                    </button>
                </div>
             </div>

             {/* INDIVIDUAL KPIS */}
             <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                {/* Card 1: Ore Lavorate */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <div className="text-xs font-bold text-slate-400 uppercase mb-1">Ore Lavorate</div>
                    <div className="text-2xl font-bold text-slate-900">{selectedEmployeeStats.productiveHours}h</div>
                    <div className="text-xs text-slate-400 mt-1">{timeRange === 'month' ? 'Mese' : 'Anno'}</div>
                </div>

                {/* Card 2: Ferie */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm relative overflow-hidden">
                    <div className="absolute right-0 top-0 p-3 opacity-5">
                        <Palmtree className="w-12 h-12" />
                    </div>
                    <div className="text-xs font-bold text-teal-600 uppercase mb-1">Ferie Godute</div>
                    <div className="text-2xl font-bold text-teal-700">{selectedEmployeeStats.ferieHours}h</div>
                    <div className="text-xs text-teal-500 mt-1">~{(selectedEmployeeStats.ferieHours/8).toFixed(1)} gg</div>
                </div>
                
                {/* Card 3: Malattia */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm relative overflow-hidden">
                    <div className="absolute right-0 top-0 p-3 opacity-5">
                        <Stethoscope className="w-12 h-12" />
                    </div>
                    <div className="text-xs font-bold text-rose-600 uppercase mb-1">Malattia</div>
                    <div className="text-2xl font-bold text-rose-700">{selectedEmployeeStats.malattiaHours}h</div>
                    <div className="text-xs text-rose-500 mt-1">~{(selectedEmployeeStats.malattiaHours/8).toFixed(0)} gg</div>
                </div>

                {/* Card 4: Permessi */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <div className="text-xs font-bold text-amber-600 uppercase mb-1">Ore Permesso</div>
                    <div className="text-2xl font-bold text-amber-600">{selectedEmployeeStats.permitHours}h</div>
                    <div className="text-xs text-amber-500 mt-1">Uscite anticipate</div>
                </div>

                {/* Card 5: Straordinari */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <div className="text-xs font-bold text-slate-400 uppercase mb-1">Straordinari</div>
                    <div className={`text-2xl font-bold ${selectedEmployeeStats.overtime > 0 ? 'text-orange-600' : 'text-slate-900'}`}>
                        {selectedEmployeeStats.overtime}h
                    </div>
                    <div className="text-xs text-slate-400 mt-1">Oltre le 8h/gg</div>
                </div>

                {/* Card 6: Top Project */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <div className="text-xs font-bold text-slate-400 uppercase mb-1">Top Progetto</div>
                    <div className="text-lg font-bold text-slate-900 truncate" title={selectedEmployeeStats.pieData[0]?.name || '-'}>
                        {selectedEmployeeStats.pieData[0]?.name || '-'}
                    </div>
                    <div className="text-xs text-slate-400 mt-1">Attività principale</div>
                </div>
             </div>

             {/* INDIVIDUAL CHARTS */}
             <div className="h-80">
                {/* Ripartizione Progetti (Pie) */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 flex flex-col h-full">
                    <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
                        <PieChartIcon className="w-5 h-5 text-orange-500" /> Ripartizione {timeRange === 'month' ? 'Mensile' : 'Annuale'}
                    </h3>
                    <div className="flex-1 w-full">
                         {selectedEmployeeStats.pieData.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={selectedEmployeeStats.pieData}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={80}
                                        outerRadius={100}
                                        paddingAngle={2}
                                        dataKey="value"
                                        label={renderCustomizedLabel}
                                    >
                                        {selectedEmployeeStats.pieData.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={entry.color} strokeWidth={0} />
                                        ))}
                                    </Pie>
                                    <Tooltip />
                                    <Legend verticalAlign="middle" align="right" layout="vertical" iconType="circle" wrapperStyle={{fontSize: '12px'}} />
                                </PieChart>
                            </ResponsiveContainer>
                         ) : (
                             <div className="h-full flex items-center justify-center text-slate-400 italic">Nessun dato.</div>
                         )}
                    </div>
                </div>
             </div>

          </div>
      )}

      {/* --- TAB CONTENT: HOLIDAYS --- */}
      {activeTab === 'holidays' && (
        <div className="space-y-8 animate-in fade-in duration-300">
            
            <div className="bg-gradient-to-br from-teal-50 to-emerald-50 border border-teal-100 p-8 rounded-xl flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex items-start gap-4">
                    <div className="bg-white p-3 rounded-full shadow-sm text-teal-600">
                        <PartyPopper className="w-8 h-8" />
                    </div>
                    <div>
                        <h3 className="text-xl font-bold text-teal-900">Festività Italiane</h3>
                        <p className="text-teal-700 max-w-xl mt-1">
                            Il sistema calcola automaticamente le ore di ferie "godute" grazie al calendario nazionale. 
                            Per <span className="font-bold">{currentMonthName}</span> sono previste le seguenti festività.
                        </p>
                    </div>
                </div>
                <div className="text-right bg-white/60 p-4 rounded-lg border border-teal-100">
                    <div className="text-sm font-bold text-teal-600 uppercase tracking-wider">Valore Ore Festività</div>
                    <div className="text-4xl font-bold text-teal-800">{totalHolidayHours} <span className="text-lg text-teal-600 font-medium">ore</span></div>
                    <div className="text-xs text-teal-500 mt-1">(solo lun-ven)</div>
                </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-6 border-b border-slate-200 bg-slate-50">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                        <CalendarDays className="w-5 h-5 text-slate-500" />
                        Calendario Festività - {currentMonthName}
                    </h3>
                </div>
                <div className="divide-y divide-slate-100">
                    {currentMonthHolidays.length > 0 ? currentMonthHolidays.map((holiday, idx) => (
                        <div key={idx} className="p-6 flex items-center justify-between hover:bg-slate-50 transition-colors">
                            <div className="flex items-center gap-4">
                                <div className={`flex flex-col items-center justify-center w-14 h-14 rounded-lg border shadow-sm ${holiday.isWorkingDay ? 'bg-red-50 border-red-100 text-red-600' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                                    <span className="text-xs font-bold uppercase">{holiday.date.toLocaleString('it-IT', { weekday: 'short' })}</span>
                                    <span className="text-xl font-bold">{holiday.day}</span>
                                </div>
                                <div>
                                    <h4 className={`text-lg font-bold ${holiday.isWorkingDay ? 'text-slate-800' : 'text-slate-500'}`}>{holiday.name}</h4>
                                    <p className="text-sm text-slate-500">
                                        {holiday.isWorkingDay 
                                            ? 'Cade in giorno lavorativo (Lun-Ven)' 
                                            : 'Cade nel weekend (Sab-Dom)'}
                                    </p>
                                </div>
                            </div>
                            <div className="text-right">
                                {holiday.isWorkingDay ? (
                                    <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-bold bg-green-100 text-green-700">
                                        +8 ore accreditate
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-slate-100 text-slate-500">
                                        0 ore (Weekend)
                                    </span>
                                )}
                            </div>
                        </div>
                    )) : (
                        <div className="p-12 text-center text-slate-400 flex flex-col items-center gap-2">
                            <Calendar className="w-10 h-10 opacity-20" />
                            <p className="italic">Nessuna festività nazionale prevista per {currentMonthName}.</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
      )}

      {/* MODAL: OVERTIME DETAILS */}
      {showOvertimeModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[80vh] flex flex-col overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-orange-50">
                    <div>
                        <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                            <Clock className="w-6 h-6 text-orange-600" />
                            Dettaglio Straordinari (>8h)
                        </h3>
                        <p className="text-sm text-slate-500">Dettaglio ore e progetti nelle giornate con straordinario.</p>
                    </div>
                    <button 
                        onClick={() => setShowOvertimeModal(false)}
                        className="p-2 hover:bg-orange-200/50 rounded-full transition-colors text-slate-500"
                    >
                        <X className="w-6 h-6" />
                    </button>
                </div>
                
                <div className="overflow-y-auto p-0">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-50 sticky top-0 shadow-sm">
                            <tr className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                                <th className="p-4 border-b border-slate-200 w-32">Data</th>
                                <th className="p-4 border-b border-slate-200 w-48">Dipendente</th>
                                <th className="p-4 border-b border-slate-200">Ripartizione Ore per Progetto</th>
                                <th className="p-4 border-b border-slate-200 text-right text-orange-600 w-32">Extra</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {overtimeData.map((ot) => (
                                <tr key={ot.id} className="hover:bg-slate-50">
                                    <td className="p-4 text-slate-600 font-medium whitespace-nowrap align-top">
                                        {new Date(ot.date).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', weekday: 'short' })}
                                    </td>
                                    <td className="p-4 align-top">
                                        <div className="flex items-center gap-2">
                                            <div className="bg-blue-100 p-1.5 rounded-full flex-shrink-0">
                                                <User className="w-3 h-3 text-blue-600" />
                                            </div>
                                            <div>
                                                <div className="font-semibold text-slate-800 text-sm">{ot.employeeName}</div>
                                                <div className="text-xs text-slate-400">Totale gg: {ot.totalDailyHours}h</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="p-4 align-top">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                            {ot.projectDetails.map((proj: any, idx: number) => (
                                                <div key={idx} className="flex items-center justify-between bg-white border border-slate-100 rounded px-3 py-1.5 shadow-sm">
                                                     <div className="flex items-center gap-2 truncate pr-2">
                                                        <div className={`w-2 h-2 rounded-full flex-shrink-0 ${proj.color}`}></div>
                                                        <span className="text-xs font-medium text-slate-600 truncate" title={proj.name}>{proj.name}</span>
                                                     </div>
                                                     <span className="text-xs font-bold text-slate-800">{proj.hours}h</span>
                                                </div>
                                            ))}
                                        </div>
                                    </td>
                                    <td className="p-4 text-right font-bold text-orange-600 text-lg align-top">
                                        +{ot.overtimeHours}h
                                    </td>
                                </tr>
                            ))}
                            {overtimeData.length === 0 && (
                                <tr>
                                    <td colSpan={4} className="p-8 text-center text-slate-500 italic">
                                        Nessuno straordinario rilevato in questo mese.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                        <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-700">
                            <tr>
                                <td colSpan={3} className="p-4 text-right uppercase text-xs tracking-wider">Totale Straordinari</td>
                                <td className="p-4 text-right text-orange-700">
                                    {totalOvertimeHours} h
                                </td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </div>
        </div>
      )}

      {/* MODAL: ABSENCE DETAILS */}
      {selectedAbsenceCategory && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                    <div>
                        <h3 className="text-xl font-bold text-slate-800">Dettaglio: {selectedAbsenceCategory}</h3>
                        <p className="text-sm text-slate-500">{currentMonthName}</p>
                    </div>
                    <button 
                        onClick={() => setSelectedAbsenceCategory(null)}
                        className="p-2 hover:bg-slate-200 rounded-full transition-colors text-slate-500"
                    >
                        <X className="w-6 h-6" />
                    </button>
                </div>
                
                <div className="overflow-y-auto p-0">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-50 sticky top-0 shadow-sm">
                            <tr className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                                <th className="p-4 border-b border-slate-200">Data</th>
                                <th className="p-4 border-b border-slate-200">Dipendente</th>
                                <th className="p-4 border-b border-slate-200 text-right">Ore</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {selectedAbsenceDetails.map((entry) => (
                                <tr key={entry.id} className="hover:bg-slate-50">
                                    <td className="p-4 text-slate-600 font-medium whitespace-nowrap">
                                        {new Date(entry.date).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })}
                                    </td>
                                    <td className="p-4">
                                        <div className="flex items-center gap-2">
                                            <div className="bg-blue-100 p-1.5 rounded-full">
                                                <User className="w-3 h-3 text-blue-600" />
                                            </div>
                                            <span className="font-semibold text-slate-800">{entry.employeeName}</span>
                                        </div>
                                    </td>
                                    <td className="p-4 text-right font-bold text-slate-900">
                                        {entry.hours}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                        <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-700">
                            <tr>
                                <td colSpan={2} className="p-4 text-right uppercase text-xs tracking-wider">Totale</td>
                                <td className="p-4 text-right">
                                    {selectedAbsenceDetails.reduce((sum, e) => sum + e.hours, 0)}
                                </td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </div>
        </div>
      )}
    </div>
  );
};