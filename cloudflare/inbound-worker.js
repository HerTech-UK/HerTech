// Cloudflare Email Worker for hertech.uk (deployed as "hertech-inbound").
// Email Routing's catch-all rule sends mail here. Mail to a member's jobs-xxxxxxxxxxxx@hertech.uk
// address goes to the Supabase "inbound-email" function; mail to any other unknown address is refused.
// hello@hertech.uk and other named addresses keep their own forwarding rules and never reach this worker.
const FUNCTION_URL = 'https://lpnfipdrxmdolqlsvkos.supabase.co/functions/v1/inbound-email';
// The public (publishable) key already shipped in the website. inbound-email runs with JWT checks off and
// trusts only the unguessable address token, so this key just identifies the project.
const PUBLIC_KEY = 'sb_publishable_RxNzexmbNrm9pexDCfrxFw_7fntmbcs';

export default {
  async email(message) {
    const to = String(message.to || '').toLowerCase();
    if (!/^jobs-[a-f0-9]{12}@hertech\.uk$/.test(to)) { message.setReject('Address not found'); return; }
    if (message.rawSize > 1000000) { message.setReject('Message too large'); return; }
    const raw = await new Response(message.raw).arrayBuffer();
    const res = await fetch(FUNCTION_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'message/rfc822', 'x-hertech-to': to, apikey: PUBLIC_KEY },
      body: raw,
    });
    if (res.status === 404) message.setReject('Address not found');
  },
};
