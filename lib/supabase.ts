import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const dbConfigurada = Boolean(url && anonKey);

/** En la compilación de demostración (DEMO=1) este archivo se reemplaza por demo/supabase.ts. */
export const esDemo = false;

export const supabase: SupabaseClient | null = dbConfigurada
  ? createClient(url as string, anonKey as string)
  : null;
