import { supabase } from '@/lib/supabase';
import { apiPost } from '@/lib/api';
import { logError } from '@/lib/errorLog';
import { todayDate } from '@/lib/titles';

// Külső adatforrások figyelése (lib/server/sourceCheck.js): eszközönként és felhasználónként naponta egyszer, a fő
// lista háttérfrissítéseivel együtt (components/list/backgroundRefresh.js). A hiány a ⋮ „Hibák” naplóba kerül
// („Külső adatforrás változott”); amíg fennáll, naponta újra (a napló ugyanazt egy sorba vonja össze, olvasatlanná
// teszi). Ha valamelyik forrás épp nem volt elérhető, aznap a következő betöltéskor újra próbálja.
const KEY = (userId) => `filmlista-forrasok:${userId}`;

export async function checkSourcesDaily() {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user?.id;
  if (!userId) return;
  const today = todayDate();
  try {
    if (localStorage.getItem(KEY(userId)) === today) return;
  } catch {
    // tárolás nélkül is fut (legfeljebb betöltésenként egyszer)
  }
  const { problems, incomplete } = await apiPost('/api/sources/check');
  // (verem nélkül: a napló a fajta + üzenet szerint vonja össze, buildtől függetlenül)
  for (const message of problems) logError('source', { message });
  if (incomplete) return;
  try {
    localStorage.setItem(KEY(userId), today);
  } catch {
    // lásd fent
  }
}
