
import React, { useState, useEffect } from 'react';
import { Clock, Lock, User, ArrowRight, CheckCircle, AlertCircle, Loader2, Link as LinkIcon } from 'lucide-react';
import { storageService } from '../services/storageService';
import { Employee } from '../types';

interface LoginProps {
    onLogin: (employee: Employee) => void;
}

export const Login: React.FC<LoginProps> = ({ onLogin }) => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    
    const [isSyncing, setIsSyncing] = useState(false);
    const [syncStatus, setSyncStatus] = useState<'idle' | 'success' | 'error'>('idle');

    // Auto-Sync on Mount (to fetch employees from Cloud)
    useEffect(() => {
        const autoSync = async () => {
            setIsSyncing(true);
            // Tenta di sincronizzare. Se la chiave è hardcoded nel service, funzionerà.
            const res = await storageService.syncWithCloud();
            if (res.success) {
                setSyncStatus('success');
            } else {
                console.warn("Auto-sync warning:", res.message);
                setSyncStatus('error');
            }
            setIsSyncing(false);
        };
        
        // Breve delay per UX
        setTimeout(autoSync, 500);
    }, []);

    const handleLogin = (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);

        // Simulate network delay for realism
        setTimeout(() => {
            const employees = storageService.getEmployees();
            // Simple auth check (case insensitive username)
            const user = employees.find(e => 
                (e.username?.toLowerCase() === username.toLowerCase()) && 
                e.password === password
            );

            if (user) {
                storageService.setCurrentUser(user.id);
                onLogin(user);
            } else {
                setError('Credenziali non valide. Verifica username e password.');
                setIsLoading(false);
            }
        }, 800);
    };

    return (
        <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 relative">
            
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col md:flex-row animate-in fade-in zoom-in duration-500 relative z-10">
                
                {/* Left Side: Hero / Branding */}
                <div className="md:w-1/2 bg-gradient-to-br from-blue-600 to-indigo-800 p-10 flex flex-col justify-between relative overflow-hidden">
                    <div className="absolute inset-0 opacity-20">
                         <svg className="h-full w-full" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
                            <defs>
                                <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                                    <path d="M 40 0 L 0 0 0 40" fill="none" stroke="white" strokeWidth="1"/>
                                </pattern>
                            </defs>
                            <rect width="100%" height="100%" fill="url(#grid)" />
                        </svg>
                    </div>

                    <div className="relative z-10">
                        <div className="bg-white/10 backdrop-blur-md p-3 rounded-xl w-fit mb-6 border border-white/20">
                            <Clock className="w-10 h-10 text-white" />
                        </div>
                        <h1 className="text-4xl font-bold text-white mb-2">TimeSheet Pro</h1>
                        <p className="text-blue-100 text-lg">Gestione presenze aziendali cloud.</p>
                    </div>

                    <div className="relative z-10 mt-10 space-y-4">
                         <div className="flex items-center gap-3 text-blue-100">
                             <CheckCircle className="w-5 h-5 text-green-400" />
                             <span>Sincronizzazione automatica</span>
                         </div>
                         <div className="flex items-center gap-3 text-blue-100">
                             <CheckCircle className="w-5 h-5 text-green-400" />
                             <span>Accesso multi-dispositivo</span>
                         </div>
                         
                         {/* HELP BOX */}
                         <div className="bg-white/10 backdrop-blur p-3 rounded-lg border border-white/20 mt-6">
                             <div className="flex items-center gap-2 text-yellow-300 font-bold text-xs uppercase mb-1">
                                 <LinkIcon className="w-3 h-3" /> Come condividere l'app?
                             </div>
                             <p className="text-blue-100 text-xs leading-relaxed">
                                 Non serve installare nulla! Copia l'indirizzo di questa pagina (URL) e invialo ai dipendenti. Potranno accedere subito da telefono o PC.
                             </p>
                         </div>
                    </div>
                    
                    <div className="relative z-10 mt-auto pt-6 text-xs text-blue-200/60">
                        <div className="flex items-center gap-2">
                            Status Database: 
                            {isSyncing ? (
                                <span className="flex items-center gap-1 text-white"><Loader2 className="w-3 h-3 animate-spin"/> Connessione...</span>
                            ) : syncStatus === 'success' ? (
                                <span className="text-green-400 font-bold">Online ●</span>
                            ) : (
                                <span className="text-red-400 font-bold">Offline (Modalità Locale) ●</span>
                            )}
                        </div>
                    </div>
                </div>

                {/* Right Side: Login Form */}
                <div className="md:w-1/2 p-10 bg-white flex flex-col justify-center">
                    <div className="mb-8">
                        <h2 className="text-2xl font-bold text-slate-800">Accedi al portale</h2>
                        <p className="text-slate-500">Inserisci le tue credenziali aziendali.</p>
                    </div>

                    <form onSubmit={handleLogin} className="space-y-5">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1.5">Username</label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <User className="h-5 w-5 text-slate-400" />
                                </div>
                                <input
                                    type="text"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                    className="w-full pl-10 pr-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                                    placeholder="es. mrossi"
                                    required
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <Lock className="h-5 w-5 text-slate-400" />
                                </div>
                                <input
                                    type="password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="w-full pl-10 pr-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                                    placeholder="••••••••"
                                    required
                                />
                            </div>
                        </div>

                        {error && (
                            <div className="bg-red-50 text-red-600 p-3 rounded-lg flex items-center gap-2 text-sm border border-red-200 animate-in slide-in-from-top-2">
                                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                                {error}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={isLoading}
                            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-lg shadow-lg hover:shadow-xl transition-all transform hover:-translate-y-0.5 flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                        >
                            {isLoading ? (
                                <>Verifica in corso...</>
                            ) : (
                                <>Accedi <ArrowRight className="w-5 h-5" /></>
                            )}
                        </button>
                    </form>

                    <div className="mt-6 text-center">
                        <p className="text-xs text-slate-400">
                            Non hai le credenziali? Contatta il tuo manager.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};
