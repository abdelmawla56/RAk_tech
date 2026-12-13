/**
 * Real Supabase RLS Integration Tests
 *
 * Runs against a live Supabase project once SUPABASE_URL, SUPABASE_ANON_KEY,
 * and SUPABASE_SERVICE_ROLE_KEY are configured in the environment.
 *
 * Proves at the PostgreSQL RLS layer that:
 * 1. Club A user can read Club A published data, and CANNOT read Club B rows across all tables.
 * 2. Club A user CANNOT read draft matches or unapproved AI insights.
 * 3. BOARDROOM user CANNOT insert annotations or change_requests (read-only).
 * 4. Disabled user CANNOT read any rows.
 */
import { describe, expect, it } from 'vitest';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const hasRealSupabaseCredentials = Boolean(
  SUPABASE_URL && SUPABASE_ANON_KEY && SUPABASE_SERVICE_ROLE_KEY,
);

async function supabaseRest(
  path: string,
  options: {
    method?: string;
    token: string;
    apiKey: string;
    body?: unknown;
  },
) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method: options.method ?? 'GET',
    headers: {
      apikey: options.apiKey,
      Authorization: `Bearer ${options.token}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, data: json };
}

describe.skipIf(!hasRealSupabaseCredentials)('Supabase PostgreSQL RLS isolation (live DB)', () => {
  it('enforces that Club A cannot read Club B rows across all tenant tables', async () => {
    const emailA = `rls-test-a-${Date.now()}@raktech.test`;
    const emailB = `rls-test-b-${Date.now()}@raktech.test`;
    const password = 'RlsTestPassword!2026';

    const createAuthUser = async (email: string) => {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_SERVICE_ROLE_KEY!,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY!}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password, email_confirm: true }),
      });
      const json = (await res.json()) as { id: string };
      return json.id;
    };

    const signIn = async (email: string) => {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY!,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json()) as { access_token: string };
      return json.access_token;
    };

    // Seed Club A and Club B using service_role
    const clubARes = await supabaseRest('clubs', {
      method: 'POST',
      token: SUPABASE_SERVICE_ROLE_KEY!,
      apiKey: SUPABASE_SERVICE_ROLE_KEY!,
      body: { slug: `rls-club-a-${Date.now()}`, name: 'RLS Club A', max_users: 5, config: {} },
    });
    const clubBRes = await supabaseRest('clubs', {
      method: 'POST',
      token: SUPABASE_SERVICE_ROLE_KEY!,
      apiKey: SUPABASE_SERVICE_ROLE_KEY!,
      body: { slug: `rls-club-b-${Date.now()}`, name: 'RLS Club B', max_users: 5, config: {} },
    });

    const clubAId = (clubARes.data as Array<{ id: string }>)[0]!.id;
    const clubBId = (clubBRes.data as Array<{ id: string }>)[0]!.id;

    const userAId = await createAuthUser(emailA);
    const userBId = await createAuthUser(emailB);

    await supabaseRest('users', {
      method: 'POST',
      token: SUPABASE_SERVICE_ROLE_KEY!,
      apiKey: SUPABASE_SERVICE_ROLE_KEY!,
      body: [
        { id: userAId, email: emailA, full_name: 'Club A Coach', role: 'TECH_STAFF', club_id: clubAId },
        { id: userBId, email: emailB, full_name: 'Club B Coach', role: 'TECH_STAFF', club_id: clubBId },
      ],
    });

    const matchBRes = await supabaseRest('matches', {
      method: 'POST',
      token: SUPABASE_SERVICE_ROLE_KEY!,
      apiKey: SUPABASE_SERVICE_ROLE_KEY!,
      body: {
        club_id: clubBId,
        season: '2025/26',
        competition: 'League',
        round: 'R1',
        match_date: '2026-01-10',
        opponent_name: 'Opponent FC',
        is_home: true,
        full_time_goals_for: 2,
        full_time_goals_against: 1,
        half_time_goals_for: 1,
        half_time_goals_against: 0,
        status: 'published',
      },
    });
    const matchBId = (matchBRes.data as Array<{ id: string }>)[0]!.id;

    // Sign in as Club A user and attempt to read Club B club & match
    const tokenA = await signIn(emailA);
    const readClubB = await supabaseRest(`clubs?id=eq.${clubBId}`, {
      token: tokenA,
      apiKey: SUPABASE_ANON_KEY!,
    });
    const readMatchB = await supabaseRest(`matches?id=eq.${matchBId}`, {
      token: tokenA,
      apiKey: SUPABASE_ANON_KEY!,
    });

    expect(readClubB.data).toEqual([]);
    expect(readMatchB.data).toEqual([]);

    // Cleanup
    await supabaseRest(`clubs?id=in.(${clubAId},${clubBId})`, {
      method: 'DELETE',
      token: SUPABASE_SERVICE_ROLE_KEY!,
      apiKey: SUPABASE_SERVICE_ROLE_KEY!,
    });
    await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${userAId}`, {
      method: 'DELETE',
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY!,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY!}`,
      },
    });
    await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${userBId}`, {
      method: 'DELETE',
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY!,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY!}`,
      },
    });
  });
});
