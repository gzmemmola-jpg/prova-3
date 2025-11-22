import React, { useState } from 'react';
import { Sparkles, Bot, Loader2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { generateMonthlyReport } from '../services/geminiService.ts';
import { Employee, Project, TimeEntry } from '../types.ts';

interface AIAnalysisProps {
    employees: Employee[];
    projects: Project[];
    entries: TimeEntry[];
}

export const AIAnalysis: React.FC<AIAnalysisProps> = ({ employees, projects, entries }) => {
    const [report, setReport] = useState<string>('');
    const [loading, setLoading] = useState<boolean>(false);

    const handleGenerate = async () => {
        setLoading(true);
        const result = await generateMonthlyReport(entries, projects, employees);
        setReport(result);
        setLoading(false);
    };

    return (
        <div className="max-w-4xl mx-auto space-y-8">
            <div className="border-b pb-6 border-slate-200">
                <h2 className="text-3xl font-bold text-slate-800 flex items-center gap-3">
                    <Sparkles className="w-8 h-8 text-purple-600" />
                    AI Project Insights
                </h2>
                <p className="text-slate-500 mt-1">Genera un'analisi qualitativa automatica basata sui dati inseriti dai dipendenti.</p>
            </div>

            {!report && !loading && (
                <div className="bg-gradient-to-br from-indigo-50 to-purple-50 border border-indigo-100 rounded-2xl p-12 text-center">
                    <div className="bg-white w-16 h-16 rounded-full shadow-md flex items-center justify-center mx-auto mb-6">
                        <Bot className="w-8 h-8 text-indigo-600" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-800 mb-3">Pronto per analizzare i dati</h3>
                    <p className="text-slate-600 max-w-md mx-auto mb-8">
                        L'intelligenza artificiale Gemini analizzerà tutte le voci di timesheet, le descrizioni e le ore per fornirti un report esecutivo completo.
                    </p>
                    <button
                        onClick={handleGenerate}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-4 rounded-xl font-semibold shadow-lg shadow-indigo-200 transition-all transform hover:-translate-y-1"
                    >
                        Genera Report Mensile con Gemini
                    </button>
                </div>
            )}

            {loading && (
                <div className="flex flex-col items-center justify-center py-24">
                    <Loader2 className="w-12 h-12 text-indigo-600 animate-spin mb-4" />
                    <p className="text-slate-600 font-medium animate-pulse">Sto analizzando i dati dei progetti...</p>
                </div>
            )}

            {report && (
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <div className="bg-slate-50 px-8 py-4 border-b border-slate-200 flex justify-between items-center">
                        <h3 className="font-semibold text-slate-700 flex items-center gap-2">
                            <Bot className="w-4 h-4" /> Analisi Generata
                        </h3>
                        <button 
                            onClick={handleGenerate}
                            className="text-sm text-indigo-600 hover:underline"
                        >
                            Rigenera
                        </button>
                    </div>
                    <div className="p-8 prose prose-slate max-w-none">
                        <ReactMarkdown>{report}</ReactMarkdown>
                    </div>
                </div>
            )}
        </div>
    );
};