import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { CloudConfig } from '../types.ts';

let supabase: SupabaseClient | null = null;

export const supabaseService = {
  initialize: (config: CloudConfig) => {
    if (config.enabled && config.supabaseUrl && config.supabaseKey) {
      try {
        supabase = createClient(config.supabaseUrl, config.supabaseKey);
        return true;
      } catch (e) {
        console.error("Supabase init error", e);
        return false;
      }
    }
    supabase = null;
    return false;
  },

  // Upload full application state to cloud
  uploadState: async (fullState: any) => {
    if (!supabase) throw new Error("Cloud non configurato");
    
    // Usiamo una tabella semplice 'app_sync' con una riga singola identificata da un ID fisso 'company_data'
    // Questa è una strategia semplificata per sincronizzare un DB locale NoSQL-like su Postgres
    const { data, error } = await supabase
      .from('app_sync')
      .upsert({ 
        id: 'company_data', 
        json_data: fullState,
        updated_at: new Date().toISOString() 
      })
      .select();

    if (error) throw error;
    return data;
  },

  // Download full application state from cloud
  downloadState: async () => {
    if (!supabase) throw new Error("Cloud non configurato");

    const { data, error } = await supabase
      .from('app_sync')
      .select('json_data')
      .eq('id', 'company_data')
      .single();

    if (error) throw error;
    return data?.json_data;
  },

  testConnection: async () => {
    if (!supabase) return false;
    try {
      // Tenta una lettura semplice
      const { error } = await supabase.from('app_sync').select('id').limit(1);
      // Se l'errore è "PGRST116" (0 rows) è ok, significa che la tabella esiste ma è vuota o non trova l'id.
      // Se l'errore è di connessione/auth, sarà diverso.
      if (error && error.code !== 'PGRST116') {
          console.error("Test connection error", error);
          return false;
      }
      return true;
    } catch (e) {
      return false;
    }
  }
};