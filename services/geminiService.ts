import { GoogleGenAI } from "@google/genai";
import { TimeEntry, Project, Employee } from '../types.ts';

const getAI = () => {
  if (!process.env.API_KEY) {
    console.warn("API Key not found. AI features will be disabled.");
    return null;
  }
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

export const generateMonthlyReport = async (
  entries: TimeEntry[],
  projects: Project[],
  employees: Employee[]
): Promise<string> => {
  const ai = getAI();
  if (!ai) return "Chiave API mancante. Impossibile generare il report.";

  // Prepare data for the prompt
  const dataSummary = entries.map(e => {
    const proj = projects.find(p => p.id === e.projectId)?.name || 'Sconosciuto';
    const emp = employees.find(em => em.id === e.employeeId)?.name || 'Sconosciuto';
    return `- ${e.date}: ${emp} ha lavorato ${e.hours} ore su "${proj}". Note: ${e.description}`;
  }).join('\n');

  const prompt = `
    Sei un assistente Project Manager esperto. Analizza i seguenti dati del timesheet mensile.
    
    Dati:
    ${dataSummary}

    Per favore genera un report esecutivo in italiano che includa:
    1. Un riassunto generale delle attività svolte.
    2. Analisi della distribuzione del tempo per progetto.
    3. Eventuali anomalie o suggerimenti per l'ottimizzazione del tempo (es. troppe ore su manutenzione).
    4. Tono professionale e sintetico.
    
    Usa Markdown per formattare la risposta.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    return response.text || "Nessuna risposta generata.";
  } catch (error) {
    console.error("Errore generazione report AI:", error);
    return "Si è verificato un errore durante la generazione del report AI.";
  }
};