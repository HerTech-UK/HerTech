// HerTech server function: connects a member's Gmail or Outlook inbox for automatic application tracking.
// Called from the #jobs page with the member's login (Verify JWT: on).
//   {action:'start', provider:'gmail'|'outlook'}  → {url}: the Google / Microsoft sign-in page
//   {action:'finish', code, state}                → saves the connection, then checks the inbox once
//   {action:'sync'}                                → checks her connected inboxes now
//   {action:'disconnect', provider}                → removes the connection and revokes access
// Secrets: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, MS_CLIENT_ID, MS_CLIENT_SECRET,
//          MAIL_TOKEN_KEY (32 random bytes, base64), MAIL_SYNC_SECRET.
import { createClient } from 'npm:@supabase/supabase-js@2';

const serverKey = () => {
  try { const d = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); const k = d.default || Object.values(d)[0]; if (k) return String(k); } catch { /* not set */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
};
const env = (k: string) => Deno.env.get(k) || '';
const REDIRECT = 'https://hertech.uk/mail-connected.html';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const PROVIDERS = {
  gmail: {
    auth: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    id: () => env('GOOGLE_CLIENT_ID'), secret: () => env('GOOGLE_CLIENT_SECRET'),
    scope: 'openid email https://www.googleapis.com/auth/gmail.readonly',
    extra: { access_type: 'offline', prompt: 'consent select_account', include_granted_scopes: 'true' },
  },
  outlook: {
    auth: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    id: () => env('MS_CLIENT_ID'), secret: () => env('MS_CLIENT_SECRET'),
    scope: 'openid email offline_access User.Read Mail.Read',
    extra: { response_mode: 'query', prompt: 'select_account' },
  },
} as const;
type Provider = keyof typeof PROVIDERS;

// AES-GCM encryption for refresh tokens.
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const tokenKey = () => crypto.subtle.importKey('raw', unb64(env('MAIL_TOKEN_KEY')), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function seal(text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await tokenKey(), new TextEncoder().encode(text)));
  return `${b64(iv)}.${b64(ct)}`;
}
async function open(sealed: string) {
  const [iv, ct] = sealed.split('.');
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await tokenKey(), unb64(ct)));
}

const runSync = (member: string, jwt: string) => fetch(`${env('SUPABASE_URL')}/functions/v1/mail-sync`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}`, 'x-sync-secret': env('MAIL_SYNC_SECRET') },
  body: JSON.stringify({ member }),
}).then(r => r.json()).catch(() => null);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  const admin = createClient(env('SUPABASE_URL'), serverKey());
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: { user } } = await admin.auth.getUser(jwt);
  if (!user) return reply({ error: 'login' }, 401);
  const member = user.id;
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || '');

  if (action === 'start') {
    const provider = String(body.provider) as Provider;
    const p = PROVIDERS[provider];
    if (!p) return reply({ error: 'provider' }, 400);
    if (!p.id() || !p.secret() || !env('MAIL_TOKEN_KEY')) return reply({ error: 'not_configured', provider }, 503);
    const state = `${provider}.${b64(crypto.getRandomValues(new Uint8Array(24))).replace(/[^a-zA-Z0-9]/g, '')}`;
    await admin.from('mail_oauth_states').delete().lt('created_at', new Date(Date.now() - 3600_000).toISOString());
    const { error } = await admin.from('mail_oauth_states').insert({ state, member_id: member, provider });
    if (error) { console.error('state', error.message); return reply({ error: 'db' }, 500); }
    const q = new URLSearchParams({ client_id: p.id(), redirect_uri: REDIRECT, response_type: 'code', scope: p.scope, state, ...p.extra });
    if (user.email) q.set('login_hint', user.email);
    return reply({ url: `${p.auth}?${q}` });
  }

  if (action === 'finish') {
    const state = String(body.state || ''), code = String(body.code || '');
    const { data: st } = await admin.from('mail_oauth_states').select('member_id,provider,created_at').eq('state', state).maybeSingle();
    await admin.from('mail_oauth_states').delete().eq('state', state);
    if (!st || st.member_id !== member || Date.now() - Date.parse(st.created_at) > 15 * 60_000) { console.error('state', !!st, st?.member_id === member, st?.created_at); return reply({ error: 'state' }, 400); }
    const provider = st.provider as Provider, p = PROVIDERS[provider];
    const res = await fetch(p.token, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: p.id(), client_secret: p.secret(), code, redirect_uri: REDIRECT, grant_type: 'authorization_code', ...(provider === 'outlook' ? { scope: p.scope } : {}) }),
    });
    const tok = await res.json().catch(() => ({}));
    if (!res.ok || !tok.refresh_token) { console.error('token', provider, res.status, JSON.stringify(tok).slice(0, 300)); return reply({ error: 'token', provider }, 400); }
    if (provider === 'gmail' && !String(tok.scope || '').includes('gmail.readonly')) { console.error('scope', tok.scope); return reply({ error: 'scope', provider }, 400); }
    let email = '';
    try {
      const who = provider === 'gmail'
        ? await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', { headers: { Authorization: `Bearer ${tok.access_token}` } }).then(r => r.json())
        : await fetch('https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName', { headers: { Authorization: `Bearer ${tok.access_token}` } }).then(r => r.json());
      email = String(who.emailAddress || who.mail || who.userPrincipalName || '').slice(0, 320);
    } catch { /* address is only shown to her */ }
    const { error } = await admin.from('mail_connections').upsert({
      member_id: member, provider, email, refresh_token: await seal(tok.refresh_token),
      synced_until: new Date(Date.now() - 30 * 86400_000).toISOString(), last_error: null, found_count: 0,
    }, { onConflict: 'member_id,provider' });
    if (error) { console.error('save', error.message); return reply({ error: 'db' }, 500); }
    // First look at the last 30 days runs in the background; the page polls for the result.
    // @ts-ignore EdgeRuntime is provided by Supabase
    EdgeRuntime.waitUntil(runSync(member, jwt));
    return reply({ ok: true, provider, email });
  }

  if (action === 'sync') return reply(await runSync(member, jwt) || { error: 'sync' });

  if (action === 'disconnect') {
    const provider = String(body.provider) as Provider;
    const { data: row } = await admin.from('mail_connections').select('refresh_token').eq('member_id', member).eq('provider', provider).maybeSingle();
    if (row && provider === 'gmail') {
      try { await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(await open(row.refresh_token))}`, { method: 'POST' }); } catch { /* already revoked */ }
    }
    await admin.from('mail_connections').delete().eq('member_id', member).eq('provider', provider);
    return reply({ ok: true });
  }
  return reply({ error: 'action' }, 400);
});
