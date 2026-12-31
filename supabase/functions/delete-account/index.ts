// Supabase Edge Function: deletes the calling user's habits, entries and auth account.
//
// Deploy:   supabase functions deploy delete-account
// Secrets:  SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided
//           to Edge Functions by Supabase. If your project doesn't expose the service
//           role key automatically, set it with:
//           supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<service role key>
//
// The service role key never leaves the server. The caller is identified from
// their own JWT, so a user can only delete their own account.

import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Missing authorization' }, 401);

  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anonKey || !serviceKey) return json({ error: 'Server is not configured' }, 500);

  // Resolve the caller from their JWT.
  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData?.user) return json({ error: 'Invalid session' }, 401);
  const userId = userData.user.id;

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const { error: entriesError } = await admin.from('habit_entries').delete().eq('user_id', userId);
  if (entriesError) return json({ error: `Could not delete entries: ${entriesError.message}` }, 500);

  const { error: habitsError } = await admin.from('habits').delete().eq('user_id', userId);
  if (habitsError) return json({ error: `Could not delete habits: ${habitsError.message}` }, 500);

  const { error: deleteUserError } = await admin.auth.admin.deleteUser(userId);
  if (deleteUserError) return json({ error: `Could not delete account: ${deleteUserError.message}` }, 500);

  return json({ deleted: true });
});
