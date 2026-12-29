// Where the website finds its Supabase database. The publishable key is meant to be public:
// what it can do is limited by the database's row level security rules.
// On this computer (localhost) the site talks to the local Supabase started with `supabase start`.
// To test this computer's copy against the live database instead, open any page once with ?backend=live
// (and ?backend=local to switch back). The choice is remembered in this browser only.
const ON_THIS_COMPUTER = ['localhost', '127.0.0.1'].includes(location.hostname);
const choice = new URLSearchParams(location.search).get('backend');
if (ON_THIS_COMPUTER && (choice === 'live' || choice === 'local')) localStorage.setItem('ncl-backend', choice);
const LOCAL = ON_THIS_COMPUTER && localStorage.getItem('ncl-backend') !== 'live';

export const LIVE_SUPABASE_URL = 'https://wdfclfomzffdfkzptnen.supabase.co';
export const LIVE_SUPABASE_KEY = 'sb_publishable_d7NyQeHRUCfNImvQ6JJ-JQ_JFOKauyy';
export const SUPABASE_URL = LOCAL ? 'http://127.0.0.1:55421' : LIVE_SUPABASE_URL;
export const SUPABASE_KEY = LOCAL ? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH' : LIVE_SUPABASE_KEY;
