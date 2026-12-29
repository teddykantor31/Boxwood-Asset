// Boxwood Learning Center — Configuration & Defaults
// Paste your Supabase Project URL and Publishable Key here for permanent deployment,
// or configure them directly inside Settings -> Cloud Sync in the app UI.

export const DEFAULT_CONFIG = {
  brandName: 'Boxwood Learning Center',
  brandShort: 'BLC',
  brandTagline: 'Asset & Equipment Management',
  supabaseUrl: 'https://xiecfkngqgfvltgaypgt.supabase.co', // Base Project URL (without /rest/v1/)
  supabaseKey: 'sb_publishable_bhZFk_Rj8yz8Yr2UmSqAgQ_ZL5MOTMg', // Publishable Key
};

const STORAGE_KEY = 'blc_supabase_config_v1';

export function normalizeSupabaseUrl(url) {
  return String(url || '')
    .trim()
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
}

export function getSupabaseConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      supabaseUrl: normalizeSupabaseUrl(saved.supabaseUrl || DEFAULT_CONFIG.supabaseUrl),
      supabaseKey: (saved.supabaseKey || DEFAULT_CONFIG.supabaseKey || '').trim(),
    };
  } catch {
    return {
      supabaseUrl: normalizeSupabaseUrl(DEFAULT_CONFIG.supabaseUrl),
      supabaseKey: DEFAULT_CONFIG.supabaseKey,
    };
  }
}

export function saveSupabaseConfig(supabaseUrl, supabaseKey) {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      supabaseUrl: normalizeSupabaseUrl(supabaseUrl),
      supabaseKey: (supabaseKey || '').trim(),
    })
  );
}

export function clearSupabaseConfig() {
  localStorage.removeItem(STORAGE_KEY);
}
