import React, { useState, useMemo } from 'react';
import { Plus, Trash2, FolderKanban, Check, Pencil, X, Users, ShieldCheck, Briefcase, UserPlus, Crown, Calendar, Archive, RefreshCcw, Lock, ArrowLeft, BarChart3, Clock, PieChart, TrendingUp, Activity } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, AreaChart, Area } from 'recharts';
import { Project, Employee, TimeEntry } from '../types.ts';
import { storageService } from '../services/storageService.ts';

interface ProjectManagerProps {
  projects: Project[];
  employees: Employee[];
  entries: TimeEntry[];
  onProjectsUpdate: () => void;
  onEmployeesUpdate: () => void;
}

const AVAILABLE_COLORS = [
  { label: 'Blue', value: 'bg-blue-500' },
  { label: 'Green', value: 'bg-green-500' },
  { label: 'Red', value: 'bg-red-500' },
  { label: 'Purple', value: 'bg-purple-500' },
  { label: 'Orange', value: 'bg-orange-500' },
  { label: 'Indigo', value: 'bg-indigo-500' },
  { label: 'Pink', value: 'bg-pink-500' },
  { label: 'Teal', value: 'bg-teal-500' },
];

export const ProjectManager: React.FC<ProjectManagerProps> = ({ projects, employees, entries, onProjectsUpdate, onEmployeesUpdate }) => {
  const [activeTab, setActiveTab] = useState<'projects' | 'employees'>('projects');
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  // --- PROJECTS STATE ---
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectStartDate, setNewProjectStartDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [selectedColor, setSelectedColor] = useState(AVAILABLE_COLORS[0].value);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editProjectName, setEditProjectName] = useState('');

  // --- EMPLOYEES STATE ---
  const [newEmpName, setNewEmpName] = useState('');
  const [newEmpRole, setNewEmpRole] = useState('');
  const [isNewEmpAdmin, setIsNewEmpAdmin] = useState(false);
  const [isNewEmpManager, setIsNewEmpManager] = useState(false);
  const [newEmpProjects, setNewEmpProjects] = useState<string[]>([]);
  
  const [editingEmpId, setEditingEmpId] = useState<string | null>(null);
  const [editEmpName, setEditEmpName] = useState('');
  const [editEmpRole, setEditEmpRole] = useState('');
  const [editEmpAdmin, setEditEmpAdmin] = useState(false);
  const [editEmpManager, setEditEmpManager] = useState(false);
  const [editEmpProjects, setEditEmpProjects] = useState<string[]>([]);

  // Filter out system projects
  const userProjects = projects.filter(p => !p.isSystem);
  const activeProjects = userProjects.filter(p => p.status === 'active' || !p.status);
  const closedProjects = userProjects.filter(p => p.status === 'closed');

  // --- STATISTICS CALCULATIONS (For Detail View) ---
  const projectStats = useMemo(() => {
    if (!selectedProject) return null;

    const projEntries = entries.filter(e => e.projectId === selectedProject.id);
    const totalHours = projEntries.reduce((sum, e) => sum + e.hours, 0);
    
    // Group by Employee
    const byEmployee = employees.map(emp => {
        const hours = projEntries
            .filter(e => e.employeeId === emp.id)
            .reduce((sum, e) => sum + e.hours, 0);
        return { name: emp.name, hours, role: emp.role };
    }).filter(item => item.hours > 0).sort((a, b) => b.hours - a.hours);

    // Group by Month (Timeline)
    const timelineMap = new Map<string, number>();
    projEntries.forEach(e => {
        const monthKey = e.date.slice(0, 7); // YYYY-MM
        timelineMap.set(monthKey, (timelineMap.get(monthKey) || 0) + e.hours);
    });
    
    const timelineData = Array.from(timelineMap.entries())
        .map(([date, hours]) => ({ date, hours }))
        .sort((a, b) => a.date.localeCompare(b.date));

    const teamMembers = employees.filter(e => e.assignedProjectIds?.includes(selectedProject.id));

    return {
        totalHours,
        byEmployee,
        timelineData,
        teamMembers
    };
  }, [selectedProject, entries, employees]);

  // --- PROJECT HANDLERS ---
  const handleAddProject = () => {
    if (!newProjectName.trim()) return;
    const newProject: Project = { 
        id: crypto.randomUUID(), 
        name: newProjectName, 
        color: selectedColor,
        startDate: newProjectStartDate,
        status: 'active'
    };
    storageService.saveProject(newProject);
    setNewProjectName('');
    onProjectsUpdate();
  };

  const handleToggleStatus = (e: React.MouseEvent, project: Project) => {
      e.stopPropagation(); // Prevent opening detail view
      const newStatus = project.status === 'closed' ? 'active' : 'closed';
      const confirmMsg = newStatus === 'closed' 
        ? 'Chiudendo il progetto non sarà più possibile registrare nuove ore, ma i dati storici rimarranno visibili. Confermi?'
        : 'Vuoi riaprire questo progetto?';
      
      if (confirm(confirmMsg)) {
          storageService.saveProject({ ...project, status: newStatus });
          onProjectsUpdate();
      }
  };

  const handleDeleteProject = (e: React.MouseEvent, id: string) => {
    e.stopPropagation(); // Prevent opening detail view
    if (confirm('Sei sicuro di voler eliminare definitivamente questo progetto? Attenzione: questa azione è distruttiva per i report storici.')) {
      storageService.deleteProject(id);
      if (selectedProject?.id === id) setSelectedProject(null);
      onProjectsUpdate();
    }
  };

  const startEditingProject = (e: React.MouseEvent, project: Project) => {
    e.stopPropagation();
    setEditingProjectId(project.id);
    setEditProjectName(project.name);
  };

  const saveEditingProject = (originalProject: Project) => {
    if (!editProjectName.trim()) return;
    storageService.saveProject({ ...originalProject, name: editProjectName });
    setEditingProjectId(null);
    onProjectsUpdate();
  };

  // --- EMPLOYEE HANDLERS ---
  const toggleProjectAssignment = (projectId: string, currentList: string[], setList: (l: string[]) => void) => {
    if (currentList.includes(projectId)) {
        setList(currentList.filter(id => id !== projectId));
    } else {
        setList([...currentList, projectId]);
    }
  };

  const handleAddEmployee = () => {
    if (!newEmpName.trim() || !newEmpRole.trim()) return;
    
    const newEmployee: Employee = {
        id: crypto.randomUUID(),
        name: newEmpName,
        role: newEmpRole,
        isAdmin: isNewEmpAdmin,
        isManager: isNewEmpManager,
        assignedProjectIds: newEmpProjects
    };

    storageService.saveEmployee(newEmployee);
    setNewEmpName('');
    setNewEmpRole('');
    setIsNewEmpAdmin(false);
    setIsNewEmpManager(false);
    setNewEmpProjects([]);
    onEmployeesUpdate();
  };

  const handleDeleteEmployee = (id: string) => {
    if (employees.length <= 1) {
        alert("Non puoi eliminare l'ultimo dipendente.");
        return;
    }
    if (confirm('Sei sicuro di voler eliminare questo dipendente? I suoi dati storici potrebbero diventare inconsistenti.')) {
        storageService.deleteEmployee(id);
        onEmployeesUpdate();
    }
  };

  const startEditingEmployee = (emp: Employee) => {
    setEditingEmpId(emp.id);
    setEditEmpName(emp.name);
    setEditEmpRole(emp.role);
    setEditEmpAdmin(!!emp.isAdmin);
    setEditEmpManager(!!emp.isManager);
    setEditEmpProjects(emp.assignedProjectIds || []);
  };

  const cancelEditingEmployee = () => {
    setEditingEmpId(null);
  };

  const saveEditingEmployee = (originalEmp: Employee) => {
    if (!editEmpName.trim() || !editEmpRole.trim()) return;

    storageService.saveEmployee({
        ...originalEmp,
        name: editEmpName,
        role: editEmpRole,
        isAdmin: editEmpAdmin,
        isManager: editEmpManager,
        assignedProjectIds: editEmpProjects
    });

    setEditingEmpId(null);
    onEmployeesUpdate();
  };

  const renderProjectList = (list: Project[], isClosedList: boolean) => (
    <ul className="divide-y divide-slate-100">
        {list.map((project) => (
            <li 
                key={project.id} 
                onClick={() => setSelectedProject(project)}
                className={`p-4 flex items-center justify-between transition-colors group min-h-[72px] cursor-pointer ${isClosedList ? 'bg-slate-50 hover:bg-slate-100 opacity-75' : 'hover:bg-blue-50/50'}`}
            >
            
            {editingProjectId === project.id ? (
                <div className="flex items-center gap-3 flex-1 mr-4" onClick={(e) => e.stopPropagation()}>
                    <div className={`w-4 h-4 rounded-full ${project.color} flex-shrink-0`}></div>
                    <input 
                        type="text"
                        autoFocus
                        value={editProjectName}
                        onChange={(e) => setEditProjectName(e.target.value)}
                        className="flex-1 p-2 border border-blue-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') saveEditingProject(project);
                            if (e.key === 'Escape') setEditingProjectId(null);
                        }}
                    />
                    <div className="flex items-center gap-1">
                        <button onClick={() => saveEditingProject(project)} className="p-2 text-green-600 hover:bg-green-50 rounded-full" title="Salva">
                            <Check className="w-5 h-5" />
                        </button>
                        <button onClick={() => setEditingProjectId(null)} className="p-2 text-slate-400 hover:bg-slate-100 rounded-full" title="Annulla">
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>
            ) : (
                <>
                <div className="flex items-center gap-4">
                    <div className={`w-4 h-4 rounded-full ${project.color} flex-shrink-0`}></div>
                    <div>
                        <div className="font-medium text-slate-800 flex items-center gap-2 group-hover:text-blue-700 transition-colors">
                            {project.name}
                            {isClosedList && <span className="text-[10px] border border-slate-300 text-slate-500 px-1.5 rounded bg-slate-100 uppercase font-bold">Chiuso</span>}
                        </div>
                        {project.startDate && (
                            <div className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                                <Calendar className="w-3 h-3" /> Aperto il: {new Date(project.startDate).toLocaleDateString('it-IT')}
                            </div>
                        )}
                    </div>
                </div>
                
                <div className="flex items-center gap-2">
                     {/* Hidden arrow indicator for UX */}
                     <div className="text-slate-300 mr-4 opacity-0 group-hover:opacity-100 transition-opacity hidden md:block">
                        <ArrowRightIcon className="w-5 h-5" />
                     </div>

                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity bg-white/80 backdrop-blur-sm p-1 rounded-lg shadow-sm border border-slate-100">
                        <button 
                            onClick={(e) => handleToggleStatus(e, project)}
                            className={`p-2 rounded-lg transition-colors ${isClosedList ? 'text-green-600 hover:bg-green-50' : 'text-orange-500 hover:bg-orange-50'}`}
                            title={isClosedList ? "Riapri progetto" : "Chiudi/Archivia progetto"}
                        >
                            {isClosedList ? <RefreshCcw className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                        </button>
                        
                        {!isClosedList && (
                            <button 
                                onClick={(e) => startEditingProject(e, project)}
                                className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                title="Modifica nome"
                            >
                                <Pencil className="w-4 h-4" />
                            </button>
                        )}

                        <button 
                            onClick={(e) => handleDeleteProject(e, project.id)}
                            className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                            title="Elimina definitivamente"
                        >
                            <Trash2 className="w-4 h-4" />
                        </button>
                    </div>
                </div>
                </>
            )}
            </li>
        ))}
        {list.length === 0 && (
            <li className="p-8 text-center text-slate-500 italic text-sm">Nessun progetto in questa lista.</li>
        )}
    </ul>
  );

  const ArrowRightIcon = ({className}: {className?: string}) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="M5 12h14" />
        <path d="m12 5 7 7-7 7" />
    </svg>
  );

  // --- RENDER: PROJECT DETAIL VIEW ---
  if (selectedProject && projectStats) {
    return (
        <div className="max-w-6xl mx-auto space-y-6 animate-in slide-in-from-right-8 duration-300">
            {/* HEADER */}
            <div className="flex items-center gap-4 pb-4 border-b border-slate-200">
                <button 
                    onClick={() => setSelectedProject(null)} 
                    className="p-2 hover:bg-white rounded-full border border-transparent hover:border-slate-200 hover:shadow-sm transition-all text-slate-500"
                >
                    <ArrowLeft className="w-6 h-6" />
                </button>
                <div>
                    <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-3">
                        <div className={`w-4 h-4 rounded-full ${selectedProject.color}`}></div>
                        {selectedProject.name}
                        {selectedProject.status === 'closed' && (
                            <span className="text-xs bg-slate-100 text-slate-500 border border-slate-300 px-2 py-0.5 rounded uppercase tracking-wider font-bold">Chiuso</span>
                        )}
                    </h2>
                    <div className="flex items-center gap-4 mt-1 text-sm text-slate-500">
                        {selectedProject.startDate && (
                            <span className="flex items-center gap-1">
                                <Calendar className="w-4 h-4" /> Iniziato il: {new Date(selectedProject.startDate).toLocaleDateString('it-IT')}
                            </span>
                        )}
                    </div>
                </div>
            </div>

            {/* KPI CARDS */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 flex flex-col">
                     <div className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">Ore Totali Commessa</div>
                     <div className="text-3xl font-bold text-slate-900 flex items-baseline gap-2">
                         {projectStats.totalHours} <span className="text-sm text-slate-400 font-normal">h</span>
                     </div>
                     <div className="mt-auto pt-4 text-xs text-slate-400">
                         ≈ {(projectStats.totalHours / 8).toFixed(1)} giorni uomo
                     </div>
                </div>

                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 flex flex-col">
                     <div className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">Team Assegnato</div>
                     <div className="text-3xl font-bold text-slate-900 flex items-baseline gap-2">
                         {projectStats.teamMembers.length} <span className="text-sm text-slate-400 font-normal">persone</span>
                     </div>
                     <div className="mt-auto pt-4 flex -space-x-2 overflow-hidden">
                         {projectStats.teamMembers.slice(0, 5).map((tm, i) => (
                             <div key={i} className="w-6 h-6 rounded-full bg-slate-200 border-2 border-white flex items-center justify-center text-[8px] font-bold text-slate-600" title={tm.name}>
                                 {tm.name.charAt(0)}
                             </div>
                         ))}
                         {projectStats.teamMembers.length > 5 && (
                             <div className="w-6 h-6 rounded-full bg-slate-100 border-2 border-white flex items-center justify-center text-[8px] text-slate-500">
                                 +{projectStats.teamMembers.length - 5}
                             </div>
                         )}
                     </div>
                </div>

                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 flex flex-col">
                     <div className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">Costo Stimato (Indicativo)</div>
                     <div className="text-3xl font-bold text-indigo-600 flex items-baseline gap-2">
                         €{(projectStats.totalHours * 40).toLocaleString('it-IT')}
                     </div>
                     <div className="mt-auto pt-4 text-xs text-slate-400">
                         Basato su costo medio di 40€/h
                     </div>
                </div>
            </div>

            {/* CHARTS ROW */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Timeline Chart */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 h-80 flex flex-col">
                    <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
                        <TrendingUp className="w-5 h-5 text-blue-600" /> Andamento Ore (Mensile)
                    </h3>
                    <div className="flex-1 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={projectStats.timelineData}>
                                <defs>
                                    <linearGradient id="colorHours" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8}/>
                                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                <XAxis dataKey="date" tick={{fontSize: 11}} />
                                <YAxis tick={{fontSize: 11}} />
                                <Tooltip />
                                <Area type="monotone" dataKey="hours" stroke="#3b82f6" fillOpacity={1} fill="url(#colorHours)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Resource Distribution Chart */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 h-80 flex flex-col">
                    <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
                        <PieChart className="w-5 h-5 text-orange-500" /> Ripartizione Team
                    </h3>
                    <div className="flex-1 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={projectStats.byEmployee} layout="vertical" margin={{left: 20}}>
                                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                                <XAxis type="number" hide />
                                <YAxis dataKey="name" type="category" width={100} tick={{fontSize: 11}} />
                                <Tooltip cursor={{fill: '#f8fafc'}} />
                                <Bar dataKey="hours" fill="#f97316" radius={[0, 4, 4, 0]} barSize={20} name="Ore" />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            {/* TEAM TABLE */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                 <div className="p-6 border-b border-slate-200 bg-slate-50">
                     <h3 className="font-bold text-slate-800 flex items-center gap-2">
                         <Users className="w-5 h-5 text-slate-500" /> Dettaglio Risorse Coinvolte
                     </h3>
                 </div>
                 <table className="w-full text-left">
                     <thead className="bg-slate-50 text-xs uppercase text-slate-500 font-bold">
                         <tr>
                             <th className="p-4">Dipendente</th>
                             <th className="p-4">Ruolo</th>
                             <th className="p-4 text-right">Ore su progetto</th>
                             <th className="p-4 text-right">% sul totale</th>
                         </tr>
                     </thead>
                     <tbody className="divide-y divide-slate-100">
                         {projectStats.byEmployee.map((emp, idx) => (
                             <tr key={idx} className="hover:bg-slate-50">
                                 <td className="p-4 font-medium text-slate-800">{emp.name}</td>
                                 <td className="p-4 text-slate-500 text-sm">{emp.role}</td>
                                 <td className="p-4 text-right font-bold text-slate-900">{emp.hours}</td>
                                 <td className="p-4 text-right text-sm text-slate-500">
                                     {((emp.hours / projectStats.totalHours) * 100).toFixed(1)}%
                                 </td>
                             </tr>
                         ))}
                         {projectStats.byEmployee.length === 0 && (
                             <tr><td colSpan={4} className="p-8 text-center text-slate-400 italic">Nessuna ora registrata su questo progetto.</td></tr>
                         )}
                     </tbody>
                 </table>
            </div>
        </div>
    );
  }

  // --- RENDER: MAIN VIEW (TABS) ---
  return (
    <div className="max-w-5xl mx-auto space-y-8">
      
      <div className="border-b pb-6 border-slate-200">
        <h2 className="text-3xl font-bold text-slate-800 flex items-center gap-3">
          <FolderKanban className="w-8 h-8 text-blue-600" />
          Amministrazione Sistema
        </h2>
        <p className="text-slate-500 mt-1">Gestisci i progetti aziendali e le anagrafiche dei dipendenti.</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
            onClick={() => setActiveTab('projects')}
            className={`px-6 py-3 font-medium text-sm rounded-t-lg transition-colors flex items-center gap-2 ${
                activeTab === 'projects' 
                ? 'bg-white text-blue-600 border-x border-t border-slate-200 -mb-px' 
                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
        >
            <FolderKanban className="w-4 h-4" />
            Gestione Progetti
        </button>
        <button
            onClick={() => setActiveTab('employees')}
            className={`px-6 py-3 font-medium text-sm rounded-t-lg transition-colors flex items-center gap-2 ${
                activeTab === 'employees' 
                ? 'bg-white text-blue-600 border-x border-t border-slate-200 -mb-px' 
                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
        >
            <Users className="w-4 h-4" />
            Gestione Dipendenti
        </button>
      </div>

      {/* --- PROJECTS TAB CONTENT --- */}
      {activeTab === 'projects' && (
          <div className="space-y-8 animate-in fade-in duration-300">
            {/* Add New Project Card */}
            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
                    <Plus className="w-5 h-5 text-blue-600" />
                    Apertura Nuovo Progetto
                </h3>
                <div className="flex flex-col md:flex-row gap-4 items-end">
                <div className="flex-1 w-full">
                    <label className="block text-sm font-medium text-slate-600 mb-1">Nome Progetto</label>
                    <input 
                        type="text" 
                        value={newProjectName}
                        onChange={(e) => setNewProjectName(e.target.value)}
                        placeholder="Es. Campagna Marketing Q2..."
                        className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                    />
                </div>

                <div className="w-full md:w-48">
                    <label className="block text-sm font-medium text-slate-600 mb-1">Data Apertura</label>
                    <input 
                        type="date" 
                        value={newProjectStartDate}
                        onChange={(e) => setNewProjectStartDate(e.target.value)}
                        className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm"
                    />
                </div>
                
                <div>
                    <label className="block text-sm font-medium text-slate-600 mb-1">Colore</label>
                    <div className="flex gap-2">
                        {AVAILABLE_COLORS.map((col) => (
                        <button
                            key={col.value}
                            onClick={() => setSelectedColor(col.value)}
                            className={`w-8 h-8 rounded-full ${col.value} transition-all ${selectedColor === col.value ? 'ring-2 ring-offset-2 ring-slate-800 scale-110' : 'hover:scale-105 opacity-70 hover:opacity-100'}`}
                            title={col.label}
                        >
                            {selectedColor === col.value && <Check className="w-4 h-4 text-white mx-auto" />}
                        </button>
                        ))}
                    </div>
                </div>

                <button 
                    onClick={handleAddProject}
                    disabled={!newProjectName.trim()}
                    className="bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white px-6 py-2.5 rounded-lg font-medium shadow-sm transition-colors flex items-center gap-2 whitespace-nowrap"
                >
                    <Check className="w-5 h-5" />
                    Apri Progetto
                </button>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-8">
                {/* Active Projects */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-6 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
                        <h3 className="font-semibold text-slate-700 flex items-center gap-2">
                            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                            Progetti Attivi ({activeProjects.length})
                        </h3>
                    </div>
                    {renderProjectList(activeProjects, false)}
                </div>

                {/* Closed Projects */}
                {closedProjects.length > 0 && (
                    <div className="bg-slate-50 rounded-xl border border-slate-200 overflow-hidden opacity-90">
                        <div className="p-6 border-b border-slate-200 bg-slate-100 flex justify-between items-center">
                            <h3 className="font-semibold text-slate-500 flex items-center gap-2">
                                <Lock className="w-4 h-4" />
                                Progetti Chiusi / Archiviati ({closedProjects.length})
                            </h3>
                        </div>
                        {renderProjectList(closedProjects, true)}
                    </div>
                )}
            </div>
          </div>
      )}

      {/* --- EMPLOYEES TAB CONTENT --- */}
      {activeTab === 'employees' && (
          <div className="space-y-8 animate-in fade-in duration-300">
             
             {/* Add Employee Card */}
             <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <h3 className="text-lg font-semibold text-slate-800 mb-4 flex items-center gap-2">
                    <UserPlus className="w-5 h-5 text-slate-500" />
                    Nuovo Dipendente
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-600 mb-1">Nome e Cognome</label>
                        <input 
                            type="text" 
                            value={newEmpName}
                            onChange={(e) => setNewEmpName(e.target.value)}
                            placeholder="Es. Mario Rossi"
                            className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-slate-600 mb-1">Mansione / Ruolo</label>
                        <input 
                            type="text" 
                            value={newEmpRole}
                            onChange={(e) => setNewEmpRole(e.target.value)}
                            placeholder="Es. Developer"
                            className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                    </div>
                </div>
                
                <div className="mb-4">
                    <label className="block text-sm font-medium text-slate-600 mb-2">Progetti Assegnati (Solo attivi)</label>
                    <div className="flex flex-wrap gap-2">
                        {activeProjects.map(proj => (
                            <button 
                                key={proj.id}
                                onClick={() => toggleProjectAssignment(proj.id, newEmpProjects, setNewEmpProjects)}
                                className={`px-3 py-1.5 rounded-full text-xs font-medium border flex items-center gap-1.5 transition-all ${
                                    newEmpProjects.includes(proj.id) 
                                    ? 'bg-blue-50 border-blue-200 text-blue-700 ring-1 ring-blue-300' 
                                    : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                                }`}
                            >
                                <div className={`w-2 h-2 rounded-full ${proj.color}`}></div>
                                {proj.name}
                                {newEmpProjects.includes(proj.id) && <Check className="w-3 h-3" />}
                            </button>
                        ))}
                        {activeProjects.length === 0 && <span className="text-sm text-slate-400 italic">Nessun progetto attivo disponibile.</span>}
                    </div>
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                    <div className="flex gap-4">
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                            <input 
                                type="checkbox" 
                                checked={isNewEmpAdmin}
                                onChange={(e) => setIsNewEmpAdmin(e.target.checked)}
                                className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500 border-gray-300" 
                            />
                            <div className="flex flex-col">
                                <span className="text-sm font-medium text-slate-700">Ruolo Admin</span>
                                <span className="text-[10px] text-slate-400">Gestione tecnica</span>
                            </div>
                        </label>

                        <label className="flex items-center gap-2 cursor-pointer select-none">
                            <input 
                                type="checkbox" 
                                checked={isNewEmpManager}
                                onChange={(e) => setIsNewEmpManager(e.target.checked)}
                                className="w-4 h-4 text-amber-500 rounded focus:ring-amber-400 border-gray-300" 
                            />
                            <div className="flex flex-col">
                                <span className="text-sm font-medium text-slate-700">Ruolo Manager</span>
                                <span className="text-[10px] text-slate-400">Approvazione e Report</span>
                            </div>
                        </label>
                    </div>

                    <button 
                        onClick={handleAddEmployee}
                        disabled={!newEmpName.trim() || !newEmpRole.trim()}
                        className="bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white px-6 py-2 rounded-lg font-medium shadow-sm flex items-center gap-2"
                    >
                        <Plus className="w-5 h-5" /> Crea Dipendente
                    </button>
                </div>
             </div>

             {/* Employees List */}
             <div className="grid grid-cols-1 gap-4">
                 {employees.map(emp => (
                     <div key={emp.id} className={`bg-white p-5 rounded-xl shadow-sm border transition-all ${editingEmpId === emp.id ? 'border-blue-400 ring-1 ring-blue-100' : 'border-slate-200 hover:shadow-md'}`}>
                         
                         {editingEmpId === emp.id ? (
                             // EDIT MODE
                             <div className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    <input 
                                        type="text" 
                                        value={editEmpName}
                                        onChange={(e) => setEditEmpName(e.target.value)}
                                        className="p-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 outline-none"
                                        placeholder="Nome"
                                    />
                                    <input 
                                        type="text" 
                                        value={editEmpRole}
                                        onChange={(e) => setEditEmpRole(e.target.value)}
                                        className="p-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 outline-none"
                                        placeholder="Ruolo"
                                    />
                                </div>
                                
                                <div>
                                    <p className="text-xs font-bold text-slate-500 uppercase mb-2">Modifica Assegnazioni</p>
                                    <div className="flex flex-wrap gap-2">
                                        {activeProjects.map(proj => (
                                            <button 
                                                key={proj.id}
                                                onClick={() => toggleProjectAssignment(proj.id, editEmpProjects, setEditEmpProjects)}
                                                className={`px-2 py-1 rounded border text-xs flex items-center gap-1 ${
                                                    editEmpProjects.includes(proj.id) 
                                                    ? 'bg-blue-50 border-blue-300 text-blue-800' 
                                                    : 'bg-slate-50 border-slate-200 text-slate-500 opacity-60'
                                                }`}
                                            >
                                                {proj.name}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                                    <div className="flex gap-4">
                                        <label className="flex items-center gap-2">
                                            <input 
                                                type="checkbox" 
                                                checked={editEmpAdmin}
                                                onChange={(e) => setEditEmpAdmin(e.target.checked)}
                                            />
                                            <span className="text-sm text-slate-700">Admin</span>
                                        </label>
                                        <label className="flex items-center gap-2">
                                            <input 
                                                type="checkbox" 
                                                checked={editEmpManager}
                                                onChange={(e) => setEditEmpManager(e.target.checked)}
                                            />
                                            <span className="text-sm text-slate-700">Manager</span>
                                        </label>
                                    </div>
                                    <div className="flex gap-2">
                                        <button onClick={() => saveEditingEmployee(emp)} className="bg-green-600 text-white px-3 py-1.5 rounded text-sm hover:bg-green-700">Salva</button>
                                        <button onClick={cancelEditingEmployee} className="bg-slate-200 text-slate-700 px-3 py-1.5 rounded text-sm hover:bg-slate-300">Annulla</button>
                                    </div>
                                </div>
                             </div>
                         ) : (
                             // VIEW MODE
                             <div className="flex flex-col md:flex-row justify-between gap-4">
                                 <div className="flex items-start gap-4">
                                     <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
                                         <Users className="w-6 h-6" />
                                     </div>
                                     <div>
                                         <div className="flex items-center gap-2">
                                             <h4 className="font-bold text-lg text-slate-800">{emp.name}</h4>
                                             <div className="flex gap-1">
                                                 {emp.isManager && (
                                                     <span className="text-[10px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded border border-amber-200 flex items-center gap-1" title="Manager">
                                                         <Crown className="w-3 h-3" /> MGR
                                                     </span>
                                                 )}
                                                 {emp.isAdmin && (
                                                     <span className="text-[10px] bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded border border-indigo-200 flex items-center gap-1" title="Admin">
                                                         <ShieldCheck className="w-3 h-3" /> ADM
                                                     </span>
                                                 )}
                                             </div>
                                         </div>
                                         <p className="text-slate-500 text-sm">{emp.role}</p>
                                         
                                         <div className="mt-2 flex flex-wrap gap-1.5">
                                             {emp.assignedProjectIds && emp.assignedProjectIds.length > 0 ? (
                                                 emp.assignedProjectIds.map(pid => {
                                                     const proj = projects.find(p => p.id === pid);
                                                     return proj ? (
                                                         <span key={pid} className={`text-[10px] px-1.5 py-0.5 rounded bg-slate-50 border border-slate-200 text-slate-600 flex items-center gap-1 ${proj.status === 'closed' ? 'opacity-50' : ''}`}>
                                                             <div className={`w-1.5 h-1.5 rounded-full ${proj.color}`}></div>
                                                             {proj.name}
                                                             {proj.status === 'closed' && '(Chiuso)'}
                                                         </span>
                                                     ) : null;
                                                 })
                                             ) : (
                                                 <span className="text-xs text-slate-400 italic flex items-center gap-1">
                                                     <Briefcase className="w-3 h-3" /> Nessun progetto specifico
                                                 </span>
                                             )}
                                         </div>
                                     </div>
                                 </div>
                                 
                                 <div className="flex items-start gap-2 pl-4 border-l border-slate-100">
                                     <button onClick={() => startEditingEmployee(emp)} className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg" title="Modifica">
                                         <Pencil className="w-4 h-4" />
                                     </button>
                                     <button onClick={() => handleDeleteEmployee(emp.id)} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg" title="Elimina">
                                         <Trash2 className="w-4 h-4" />
                                     </button>
                                 </div>
                             </div>
                         )}
                     </div>
                 ))}
             </div>
          </div>
      )}

    </div>
  );
};