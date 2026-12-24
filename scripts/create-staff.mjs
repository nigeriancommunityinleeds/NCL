// Creates a staff login for the admin area, or changes the role of an existing one.
// Needs the project's secret (service role) key, so run it only on a trusted computer.
//
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SECRET_KEY=sb_secret_... \
//     node scripts/create-staff.mjs someone@example.com admin "Full Name" [password]
//
// Roles: admin (everything), editor (news and events), welfare (welfare enquiries).
// Without a password the person is sent an invitation email to set their own.
// On first sign-in the admin area asks them to set up two-step sign-in with an authenticator app.

const [email, role, fullName = '', password] = process.argv.slice(2);
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;

if (!email || !['admin', 'editor', 'welfare'].includes(role) || !url || !key) {
  console.error('Usage: SUPABASE_URL=... SUPABASE_SECRET_KEY=... node scripts/create-staff.mjs <email> <admin|editor|welfare> ["Full Name"] [password]');
  process.exit(1);
}

const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };

async function call(path, options = {}) {
  const response = await fetch(`${url}${path}`, { ...options, headers: { ...headers, ...options.headers } });
  const text = await response.text();
  const body = text ? JSON.parse(text) : null;
  if (!response.ok) throw new Error(`${response.status} ${path}: ${text}`);
  return body;
}

async function findUser() {
  for (let page = 1; page < 50; page += 1) {
    const { users } = await call(`/auth/v1/admin/users?page=${page}&per_page=200`);
    const match = users.find((user) => user.email?.toLowerCase() === email.toLowerCase());
    if (match || users.length < 200) return match;
  }
  return undefined;
}

let user = await findUser();
if (!user) {
  user = password
    ? await call('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email, password, email_confirm: true }) })
    : await call('/auth/v1/invite', { method: 'POST', body: JSON.stringify({ email }) });
  console.log(password ? `Created ${email}` : `Invitation sent to ${email}`);
}

await call('/rest/v1/staff?on_conflict=user_id', {
  method: 'POST',
  headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
  body: JSON.stringify({ user_id: user.id, role, full_name: fullName, email: email.toLowerCase() }),
});
console.log(`${email} is now ${role}.`);
