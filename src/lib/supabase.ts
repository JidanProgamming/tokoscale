import { createClient } from '@supabase/supabase-js';

export function normalizeSupabaseUrl(rawUrl: string | undefined): string {
  const fallback = 'https://ljxynahtrbvhdbpdyhku.supabase.co';
  const trimmed = (rawUrl || fallback).trim().replace(/\/+$/, '');
  return trimmed.replace(/\/rest\/v1$/i, '');
}

const supabaseUrl = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL);
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxqeHluYWh0cmJ2aGRicGR5aGt1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU0NzcwNDIsImV4cCI6MjExMTA1MzA0Mn0.ctH8qTN0Bjm_CTsK0x00e8wmkmjUTLXSZs8mrtZFAWA';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
