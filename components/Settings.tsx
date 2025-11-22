
import React, { useState, useEffect } from 'react';
import { Building2, UserCog, Database, Save, RefreshCw, Download, Upload, Trash2, Lock, CheckCircle, AlertTriangle, Cloud, Wifi, WifiOff, Link, Copy, Terminal, ExternalLink } from 'lucide-react';
import { storageService } from '../services/storageService';
import { CompanyConfig, Employee, CloudConfig } from '../types';
import { supabaseService } from '../services/supabaseService';

interface SettingsProps {
  currentUser: Employee;
  onConfigUpdate: (newConfig: CompanyConfig) => void;
}

const SQL_SCRIPT = `-- 1. Crea la tabella per la sincronizzazione
create table if not exists app_sync (
  id text primary key,
  json_data jsonb,
  updated_at text
);

-- 2. Abilita la sicurezza (Row Level Security)
alter table app_sync enable row level security;

-- 3. Crea una regola per permettere l'accesso (lettura/scrittura)
-- Nota: In produzione, si dovrebbero usare regole più restrittive basate su Auth
drop policy if exists "Public Access" on app_sync;
create policy "Public Access" on app_sync for all using (true) with check (true);

-- 4. Inserisce una riga vuota iniziale per evitare errori al primo avvio
insert into app_sync (id, json_data, updated_at) 
values ('company_data', '{}', now())
on conflict (id) do nothing;`;

export const Settings: React.FC<SettingsProps> = ({ currentUser, onConfigUpdate }) => {
  const [activeTab, setActiveTab] = useState<'company' | 'profile' | 'data' | 'cloud'>('company');
  
  // State for Company Config
  const [companyConfig, setCompanyConfig] = useState<CompanyConfig>({ name: '', piva: '', address: '' });
  const [configSaved, setConfigSaved] = useState(false);

  // State for Password Change
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<{type: 'success'|'error', text: string} | null>(null);

  // State for Cloud Config
  const [cloudConfig, setCloudConfig] = useState<CloudConfig>({ enabled: false, supabaseUrl: '', supabaseKey: '' });
  const [cloudStatus, setCloudStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [syncMsg, setSyncMsg] = useState('');
  const [copiedSql, setCopiedSql] = useState(false);

  useEffect(() => {
    setCompanyConfig(storageService.getCompanyConfig());
    setCloudConfig(storageService.getCloudConfig());
  }, []);

  const handleSaveConfig = () => {
    storageService.saveCompanyConfig(companyConfig);
    onConfigUpdate(companyConfig);
    setConfigSaved(true);
    setTimeout(() => setConfigSaved(false), 2000);
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentUser.password && oldPassword !== currentUser.password) {
        setPasswordMsg({ type: 'error', text: 'La vecchia password non è corretta.' });
        return;
    }
    if (newPassword.length < 4) {
        setPasswordMsg({ type: 'error', text: 'La nuova password è troppo corta.' });
        return;
    }

    storageService.updatePassword(currentUser.id, newPassword);
    setPasswordMsg({ type: 'success', text: 'Password aggiornata con successo.' });
    setOldPassword('');
    setNewPassword('');
  };

  const handleSaveCloudConfig = async () => {
      setCloudStatus('testing');
      storageService.saveCloudConfig(cloudConfig);
      
      if (cloudConfig.enabled) {
          const success = await supabaseService.initialize(cloudConfig) && await supabaseService.testConnection();
          if (success) {
              setCloudStatus('success');
          } else {
              setCloudStatus('error');
          }
      } else {
          setCloudStatus('idle');
      }
  };

  const handleManualSync = async (forcePush = false) => {
      setSyncMsg('Sincronizzazione in corso...');
      let res;
      if (forcePush) {
          res = await storageService.forcePushToCloud();
      } else {
          res = await storageService.syncWithCloud();
      }
      setSyncMsg(res.message);
      if (res.success) {
          // Refresh UI if needed (reload mostly for imported data)
          if (!forcePush) setTimeout(() => window.location.reload(), 1500);
      }
  };

  const handleBackup = () => {
    const data = storageService.exportData();
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `timesheet_backup_${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
        const content = event.target?.result as string;
        if (storageService.importData(content)) {
            alert('Ripristino completato con successo. La pagina verrà ricaricata.');
            window.location.reload();
        } else {
            alert('Errore durante il ripristino. Il file potrebbe essere corrotto.');
        }
    };
    reader.readAsText(file);
  };

  const handleReset = () => {
      if (confirm('SEI SICURO? Questa azione cancellerà TUTTI i dati locali.')) {
          storageService.resetSystem();
      }
  };

  const copySqlToClipboard = () => {
      navigator.clipboard.writeText(SQL_SCRIPT);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="border-b pb-6 border-slate-200">
            <h2 className="text-3xl font-bold text-slate-800 flex items-center gap-3">
                <UserCog className="w-8 h-8 text-slate-600" />
                Impostazioni
            </h2>
            <p className="text-slate-500 mt-1">Gestione profilo, configurazione aziendale e sincronizzazione.</p>
        </div>

        <div className="flex gap-2 border-b border-slate-200 overflow-x-auto">
            <button
                onClick={() => setActiveTab('company')}
                className={`px-6 py-3 font-medium text-sm rounded-t-lg transition-colors flex items-center gap-2 whitespace-nowrap ${
                    activeTab === 'company' 
                    ? 'bg-white text-blue-600 border-x border-t border-slate-200 -mb-px' 
                    : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                }`}
            >
                <Building2 className="w-4 h-4" />
                Dati Azienda
            </button>
            <button
                onClick={() => setActiveTab('profile')}
                className={`px-6 py-3 font-medium text-sm rounded-t-lg transition-colors flex items-center gap-2 whitespace-nowrap ${
                    activeTab === 'profile' 
                    ? 'bg-white text-blue-600 border-x border-t border-slate-200 -mb-px' 
                    : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                }`}
            >
                <Lock className="w-4 h-4" />
                Sicurezza
            </button>
            <button
                onClick={() => setActiveTab('cloud')}
                className={`px-6 py-3 font-medium text-sm rounded-t-lg transition-colors flex items-center gap-2 whitespace-nowrap ${
                    activeTab === 'cloud' 
                    ? 'bg-white text-blue-600 border-x border-t border-slate-200 -mb-px' 
                    : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                }`}
            >
                <Cloud className="w-4 h-4" />
                Cloud & Sync
            </button>
            <button
                onClick={() => setActiveTab('data')}
                className={`px-6 py-3 font-medium text-sm rounded-t-lg transition-colors flex items-center gap-2 whitespace-nowrap ${
                    activeTab === 'data' 
                    ? 'bg-white text-blue-600 border-x border-t border-slate-200 -mb-px' 
                    : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                }`}
            >
                <Database className="w-4 h-4" />
                Backup & Reset
            </button>
        </div>

        <div className="bg-white p-8 rounded-xl border border-slate-200 shadow-sm min-h-[400px]">
            
            {/* TAB: COMPANY CONFIG */}
            {activeTab === 'company' && (
                <div className="space-y-6 max-w-xl">
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Nome Azienda (Appare nel Menu)</label>
                        <input 
                            type="text" 
                            value={companyConfig.name}
                            onChange={(e) => setCompanyConfig({...companyConfig, name: e.target.value})}
                            className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Partita IVA / Codice Fiscale</label>
                        <input 
                            type="text" 
                            value={companyConfig.piva}
                            onChange={(e) => setCompanyConfig({...companyConfig, piva: e.target.value})}
                            className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Indirizzo Sede</label>
                        <textarea 
                            value={companyConfig.address}
                            onChange={(e) => setCompanyConfig({...companyConfig, address: e.target.value})}
                            className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none h-24 resize-none"
                        />
                    </div>
                    
                    <div className="pt-4">
                        <button 
                            onClick={handleSaveConfig}
                            className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg font-medium flex items-center gap-2 transition-colors"
                        >
                            {configSaved ? <CheckCircle className="w-5 h-5" /> : <Save className="w-5 h-5" />}
                            {configSaved ? 'Salvato!' : 'Salva Modifiche'}
                        </button>
                    </div>
                </div>
            )}

            {/* TAB: PROFILE & SECURITY */}
            {activeTab === 'profile' && (
                <div className="space-y-8 max-w-xl">
                    <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-lg border border-slate-100">
                        <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-2xl font-bold">
                            {currentUser.name.charAt(0)}
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-slate-800">{currentUser.name}</h3>
                            <p className="text-slate-500">{currentUser.role}</p>
                            <p className="text-xs text-slate-400 mt-1">Username: {currentUser.username}</p>
                        </div>
                    </div>

                    <form onSubmit={handleChangePassword} className="space-y-4 pt-4 border-t border-slate-100">
                        <h4 className="font-bold text-slate-700 flex items-center gap-2">
                            <Lock className="w-4 h-4" /> Modifica Password
                        </h4>
                        
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Vecchia Password</label>
                            <input 
                                type="password" 
                                value={oldPassword}
                                onChange={(e) => setOldPassword(e.target.value)}
                                className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Nuova Password</label>
                            <input 
                                type="password" 
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>

                        {passwordMsg && (
                            <div className={`p-3 rounded-lg text-sm flex items-center gap-2 ${passwordMsg.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                                {passwordMsg.type === 'success' ? <CheckCircle className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                                {passwordMsg.text}
                            </div>
                        )}

                        <button 
                            type="submit"
                            className="bg-slate-800 hover:bg-slate-900 text-white px-6 py-2 rounded-lg font-medium transition-colors"
                        >
                            Aggiorna Password
                        </button>
                    </form>
                </div>
            )}

            {/* TAB: CLOUD SYNC */}
            {activeTab === 'cloud' && (
                <div className="space-y-6">
                    <div className="bg-indigo-50 p-6 rounded-xl border border-indigo-100 flex flex-col md:flex-row gap-6">
                         <div className="flex-1">
                             <h3 className="text-lg font-bold text-indigo-900 flex items-center gap-2">
                                 <Cloud className="w-5 h-5" />
                                 Setup Database (Supabase)
                             </h3>
                             <p className="text-sm text-indigo-700 mt-2 leading-relaxed">
                                 Per condividere i dati tra più dispositivi, collegati al tuo database Supabase.
                             </p>
                             
                             <div className="mt-4 space-y-2 text-xs text-indigo-600 bg-white/80 p-4 rounded-lg border border-indigo-100 shadow-sm">
                                 <p className="font-bold flex items-center gap-2 border-b border-indigo-100 pb-2 mb-2 text-indigo-800 uppercase tracking-wider">
                                     <Terminal className="w-4 h-4" /> Guida Configurazione
                                 </p>
                                 <ol className="list-decimal pl-4 space-y-3">
                                     <li>
                                         Apri <a href="https://supabase.com/dashboard" target="_blank" className="underline font-bold text-indigo-800 hover:text-indigo-600 inline-flex items-center gap-1">Supabase Dashboard <ExternalLink className="w-3 h-3"/></a> e seleziona il tuo progetto.
                                     </li>
                                     <li>
                                         <span className="bg-indigo-100 px-1 rounded text-indigo-800 font-bold">TROVA LE CHIAVI:</span> Clicca l'icona <strong>Ingranaggio (Settings)</strong> in basso a sinistra, poi clicca su <strong>API</strong>.
                                     </li>
                                     <li>
                                         Copia <strong>Project URL</strong> e la chiave sotto <strong>Project API keys / anon public</strong> (inizia con <em>ey...</em>) e incollali qui a destra.
                                     </li>
                                     <li>
                                         <span className="bg-indigo-100 px-1 rounded text-indigo-800 font-bold">CREA TABELLA:</span> Clicca l'icona <strong>SQL Editor</strong> (foglio) a sinistra, incolla lo script qui sotto e premi <strong>Run</strong>.
                                     </li>
                                 </ol>
                                 
                                 <div className="mt-4 pt-3 border-t border-indigo-100">
                                    <button 
                                        onClick={copySqlToClipboard}
                                        className="w-full bg-indigo-600 text-white py-2.5 rounded font-medium flex items-center justify-center gap-2 hover:bg-indigo-700 transition-colors shadow-sm text-xs"
                                    >
                                        {copiedSql ? <CheckCircle className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                                        {copiedSql ? 'Script Copiato!' : 'Copia Script SQL'}
                                    </button>
                                 </div>
                             </div>
                         </div>
                         
                         <div className="flex-1 space-y-4 bg-white p-5 rounded-xl border border-indigo-100 shadow-sm h-fit">
                             <div className="flex justify-between items-center mb-2">
                                 <span className="text-sm font-bold text-slate-700">Stato Connessione</span>
                                 {cloudStatus === 'success' && <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-bold flex items-center gap-1"><Wifi className="w-3 h-3" /> Connesso</span>}
                                 {cloudStatus === 'error' && <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full font-bold flex items-center gap-1"><WifiOff className="w-3 h-3" /> Errore</span>}
                                 {cloudStatus === 'idle' && <span className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full font-bold">Non Configurato</span>}
                                 {cloudStatus === 'testing' && <span className="text-xs bg-indigo-100 text-indigo-600 px-2 py-0.5 rounded-full font-bold animate-pulse">Test in corso...</span>}
                             </div>

                             <div>
                                <label className="flex items-center gap-2 cursor-pointer mb-4 p-2 bg-slate-50 rounded border border-slate-100">
                                    <input 
                                        type="checkbox" 
                                        checked={cloudConfig.enabled}
                                        onChange={(e) => setCloudConfig({...cloudConfig, enabled: e.target.checked})}
                                        className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 border-gray-300" 
                                    />
                                    <span className="text-sm font-bold text-slate-700">Abilita Sincronizzazione Cloud</span>
                                </label>
                             </div>

                             {cloudConfig.enabled && (
                                 <div className="space-y-3 animate-in fade-in duration-300">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Supabase Project URL</label>
                                        <input 
                                            type="text" 
                                            value={cloudConfig.supabaseUrl}
                                            onChange={(e) => setCloudConfig({...cloudConfig, supabaseUrl: e.target.value})}
                                            placeholder="https://xyz.supabase.co"
                                            className="w-full p-2.5 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none font-mono text-slate-600 bg-slate-50"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Supabase Anon Key</label>
                                        <input 
                                            type="password" 
                                            value={cloudConfig.supabaseKey}
                                            onChange={(e) => setCloudConfig({...cloudConfig, supabaseKey: e.target.value})}
                                            placeholder="eyJh..."
                                            className="w-full p-2.5 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none font-mono text-slate-600 bg-slate-50"
                                        />
                                    </div>
                                    
                                    <button 
                                        onClick={handleSaveCloudConfig}
                                        className="w-full bg-slate-900 hover:bg-black text-white py-2.5 rounded-lg text-sm font-bold transition-colors shadow-md mt-2"
                                    >
                                        Salva e Testa Connessione
                                    </button>
                                 </div>
                             )}
                         </div>
                    </div>

                    {cloudConfig.enabled && cloudStatus === 'success' && (
                        <div className="bg-white p-6 rounded-xl border border-slate-200">
                            <h4 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
                                <RefreshCw className="w-4 h-4" /> Azioni Sincronizzazione
                            </h4>
                            <div className="flex flex-wrap gap-4">
                                <button 
                                    onClick={() => handleManualSync(false)}
                                    className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 shadow-sm transition-transform active:scale-95"
                                >
                                    <Download className="w-4 h-4" /> Scarica e Unisci (Smart Sync)
                                </button>
                                <button 
                                    onClick={() => handleManualSync(true)}
                                    className="bg-white hover:bg-red-50 text-slate-600 hover:text-red-600 px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 border border-slate-200 hover:border-red-200 transition-colors"
                                >
                                    <Upload className="w-4 h-4" /> Forza Upload Locale
                                </button>
                            </div>
                            {syncMsg && <p className="mt-3 text-sm text-indigo-600 font-medium animate-pulse flex items-center gap-2"><RefreshCw className="w-3 h-3 animate-spin"/> {syncMsg}</p>}
                            {cloudConfig.lastSync && <p className="mt-2 text-xs text-slate-400">Ultima sync: {new Date(cloudConfig.lastSync).toLocaleString()}</p>}
                        </div>
                    )}
                </div>
            )}

            {/* TAB: DATA BACKUP */}
            {activeTab === 'data' && (
                <div className="space-y-8 max-w-xl">
                    <div className="bg-amber-50 p-4 rounded-lg border border-amber-200 flex items-start gap-3">
                        <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                        <div>
                            <h4 className="font-bold text-amber-800 text-sm">Zona Dati Locali</h4>
                            <p className="text-xs text-amber-700 mt-1">
                                Questi strumenti gestiscono i dati salvati in questo browser.
                                Usa il Backup regolarmente se non usi il Cloud Sync.
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <button 
                            onClick={handleBackup}
                            className="bg-white border border-slate-200 hover:border-blue-400 hover:bg-blue-50 text-slate-700 p-4 rounded-xl flex flex-col items-center justify-center gap-2 transition-all group"
                        >
                            <Download className="w-8 h-8 text-blue-500 group-hover:scale-110 transition-transform" />
                            <span className="font-bold">Scarica Backup</span>
                            <span className="text-xs text-slate-400">Esporta file .json</span>
                        </button>

                        <label className="bg-white border border-slate-200 hover:border-green-400 hover:bg-green-50 text-slate-700 p-4 rounded-xl flex flex-col items-center justify-center gap-2 transition-all group cursor-pointer">
                            <Upload className="w-8 h-8 text-green-500 group-hover:scale-110 transition-transform" />
                            <span className="font-bold">Ripristina Dati</span>
                            <span className="text-xs text-slate-400">Carica file .json</span>
                            <input type="file" className="hidden" accept=".json" onChange={handleRestore} />
                        </label>
                    </div>

                    <div className="pt-8 border-t border-slate-100">
                        <h4 className="font-bold text-red-600 mb-2 flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4" /> Danger Zone
                        </h4>
                        <button 
                            onClick={handleReset}
                            className="w-full bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 py-3 rounded-lg font-bold flex items-center justify-center gap-2 transition-colors"
                        >
                            <Trash2 className="w-4 h-4" /> Reset Completo Sistema
                        </button>
                        <p className="text-xs text-red-400 mt-2 text-center">
                            Cancella tutti i dati locali e ripristina i dati demo. Irreversibile.
                        </p>
                    </div>
                </div>
            )}

        </div>
    </div>
  );
};
