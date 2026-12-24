import { supabase } from '@/lib/supabase';
import { reportError } from '@/lib/errorLog';

// Megosztható nézési sorrend (terv-3 41): franchise-onként legfeljebb egy csak olvasható,
// nyilvános link (/sorrend/<token>; franchise_shares – 20_franchise_share.sql). A visszavonás a sor
// törlése: a régi link többé nem nyílik meg, egy új link már más tokent kap.

export const shareUrl = (token) => `${window.location.origin}/sorrend/${token}`;

function shareError(error, what = 'Nem sikerült a megosztás.') {
  reportError(error);
  return new Error(`${what} Ellenőrizd az internetkapcsolatot, és próbáld újra.`);
}

// a franchise linkjének tokenje, vagy null
export async function loadShare(franchiseId) {
  const { data, error } = await supabase
    .from('franchise_shares')
    .select('token')
    .eq('franchise_id', franchiseId)
    .maybeSingle();
  if (error) throw shareError(error);
  return data?.token ?? null;
}

// új link; ha közben egy másik eszközön már létrejött, az a link
export async function createShare(franchiseId) {
  const { data, error } = await supabase
    .from('franchise_shares')
    .insert({ franchise_id: franchiseId })
    .select('token')
    .single();
  if (error?.code === '23505') {
    const token = await loadShare(franchiseId);
    if (token) return token;
  }
  if (error) throw shareError(error);
  return data.token;
}

export async function revokeShare(franchiseId) {
  const { error } = await supabase.from('franchise_shares').delete().eq('franchise_id', franchiseId);
  if (error) throw shareError(error, 'Nem sikerült visszavonni a megosztást, a link még működhet.');
}
