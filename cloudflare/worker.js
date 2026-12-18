// The website's files are served by Cloudflare directly (see wrangler.jsonc).
// This runs once a day and reads one car, because Supabase pauses free
// projects after a week without activity. The key is the public one in js/config.js.
const DATABASE = 'https://efkcoeuhsmshcrtgfejx.supabase.co';
const PUBLIC_KEY = 'sb_publishable_taMngMKq_618Hi4KtuUVvg_RqrHaSBf';

export default {
  async scheduled() {
    const reply = await fetch(`${DATABASE}/rest/v1/vehicles?select=id&limit=1`, { headers: { apikey: PUBLIC_KEY } });
    console.log(`Database answered ${reply.status}`);
    if (!reply.ok) throw new Error(`Database answered ${reply.status}`);
  },

  // Only reached when no file matches the address
  async fetch() {
    return new Response('Page not found. Go to https://cvmotorsltd.co.uk', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  },
};
