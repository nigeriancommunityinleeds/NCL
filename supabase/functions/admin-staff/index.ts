// Lets an admin (signed in with two-step sign-in) invite staff, change their role, or remove their access.
//   POST { action: "invite", email, role, full_name }
//   POST { action: "remove", user_id }
import { callerClient, corsHeaders, json, serviceClient, siteUrl } from '../_shared/http.ts';

const ROLES = ['admin', 'editor', 'welfare'];

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(request) });
  if (request.method !== 'POST') return json(request, { error: 'Method not allowed' }, 405);

  const caller = callerClient(request);
  const { data: role } = await caller.rpc('staff_role');
  const { data: auth } = await caller.auth.getUser();
  if (role !== 'admin' || !auth?.user) return json(request, { error: 'Only admins can manage staff.' }, 403);

  const body = await request.json().catch(() => ({}));
  const service = serviceClient();

  if (body.action === 'invite') {
    const email = String(body.email ?? '').trim().toLowerCase();
    const newRole = String(body.role ?? '');
    const fullName = String(body.full_name ?? '').trim().slice(0, 120);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !ROLES.includes(newRole)) {
      return json(request, { error: 'Enter an email address and choose a role.' }, 400);
    }

    let userId: string | undefined;
    const { data: invited, error } = await service.auth.admin.inviteUserByEmail(email, { redirectTo: `${siteUrl()}/admin/` });
    if (invited?.user) {
      userId = invited.user.id;
    } else {
      // Already has an account (for example a member): give that account the staff role.
      for (let page = 1; page < 50 && !userId; page += 1) {
        const { data } = await service.auth.admin.listUsers({ page, perPage: 200 });
        userId = data.users.find((user) => user.email?.toLowerCase() === email)?.id;
        if (data.users.length < 200) break;
      }
      if (!userId) return json(request, { error: error?.message ?? 'Could not invite this person.' }, 400);
    }

    const { error: upsertError } = await service.from('staff').upsert({ user_id: userId, role: newRole, full_name: fullName, email });
    if (upsertError) return json(request, { error: upsertError.message }, 500);
    return json(request, { ok: true, invited: Boolean(invited?.user) });
  }

  if (body.action === 'remove') {
    const userId = String(body.user_id ?? '');
    if (userId === auth.user.id) return json(request, { error: 'You cannot remove your own access.' }, 400);
    const { error } = await service.from('staff').delete().eq('user_id', userId);
    if (error) return json(request, { error: error.message }, 500);
    return json(request, { ok: true });
  }

  return json(request, { error: 'Unknown action.' }, 400);
});
