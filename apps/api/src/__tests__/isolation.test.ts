import { describe, expect, it } from 'vitest';
import { createApiHandler } from '../app.js';
import { createMockProviders } from '../providers/mock/mockProviders.js';
import {
  DEMO_CLUB_A_ID,
  DEMO_CLUB_B_ID,
  DEMO_MATCH_A_DRAFT_ID,
  DEMO_MATCH_A_PUBLISHED_ID,
  DEMO_MATCH_B_PUBLISHED_ID,
  DEMO_PASSWORD,
} from '../providers/mock/seedData.js';

function setup() {
  const mock = createMockProviders('test-secret-at-least-32-characters-long');
  const handler = createApiHandler({
    mode: 'mock',
    auth: mock.auth,
    repo: mock.repo,
    files: mock.files,
    video: mock.video,
    mockAuth: mock.auth,
  });
  return { mock, handler };
}

async function login(handler: (req: Request) => Promise<Response>, email: string) {
  const res = await handler(
    new Request('http://localhost/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: DEMO_PASSWORD }),
    }),
  );
  const json = (await res.json()) as { session?: { accessToken: string }; error?: string };
  return { status: res.status, token: json.session?.accessToken, error: json.error };
}

describe('Multi-tenant isolation (Repository, API & Video)', () => {
  it('blocks disabled accounts from logging in', async () => {
    const { handler } = setup();
    const res = await login(handler, 'disabled@alahly.demo');
    expect(res.status).toBe(403);
    expect(res.error).toBe('ACCOUNT_DISABLED');
  });

  it('prevents Club A TECH_STAFF from reading Club B club, matches, players, events, or video', async () => {
    const { handler, mock } = setup();
    const { token } = await login(handler, 'coach@alahly.demo');
    expect(token).toBeTruthy();

    // 1. Club A can read its own club, but NOT Club B
    const ownClubRes = await handler(
      new Request(`http://localhost/api/clubs/${DEMO_CLUB_A_ID}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    expect(ownClubRes.status).toBe(200);

    const otherClubRes = await handler(
      new Request(`http://localhost/api/clubs/${DEMO_CLUB_B_ID}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    expect(otherClubRes.status).toBe(403);

    // 2. Club A matches list returns only Club A published matches (not draft, not Club B)
    const ownMatchesRes = await handler(
      new Request(`http://localhost/api/matches?clubId=${DEMO_CLUB_A_ID}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    expect(ownMatchesRes.status).toBe(200);
    const ownMatchesJson = (await ownMatchesRes.json()) as {
      matches: Array<{ id: string; clubId: string; status: string }>;
    };
    expect(ownMatchesJson.matches.length).toBeGreaterThanOrEqual(1);
    expect(
      ownMatchesJson.matches.every((m) => m.clubId === DEMO_CLUB_A_ID && m.status === 'published'),
    ).toBe(true);
    expect(ownMatchesJson.matches.some((m) => m.id === DEMO_MATCH_A_PUBLISHED_ID)).toBe(true);
    expect(ownMatchesJson.matches.some((m) => m.id === DEMO_MATCH_A_DRAFT_ID)).toBe(false);

    // Club A cannot read its own draft match
    const draftMatchRes = await handler(
      new Request(`http://localhost/api/matches/${DEMO_MATCH_A_DRAFT_ID}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    expect(draftMatchRes.status).toBe(403);

    // Club A cannot query Club B matches list or individual Club B match
    const clubBMatchesRes = await handler(
      new Request(`http://localhost/api/matches?clubId=${DEMO_CLUB_B_ID}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    expect(clubBMatchesRes.status).toBe(403);

    const clubBMatchRes = await handler(
      new Request(`http://localhost/api/matches/${DEMO_MATCH_B_PUBLISHED_ID}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    expect(clubBMatchRes.status).toBe(403);

    // 3. Repository-level check: Club A cannot read Club B players, events, or stats
    const actorA = (await mock.auth.verifyToken(token!))!;
    expect(await mock.repo.listPlayers(actorA, DEMO_CLUB_B_ID)).toEqual([]);
    expect(await mock.repo.listMatchEvents(actorA, DEMO_MATCH_B_PUBLISHED_ID)).toEqual([]);
    expect(await mock.repo.listPlayerMatchStats(actorA, DEMO_MATCH_B_PUBLISHED_ID)).toEqual([]);

    // 4. Video & Match Center isolation: Club A cannot obtain Club B's match center or video URL
    const clubACenterRes = await handler(
      new Request(`http://localhost/api/matches/${DEMO_MATCH_A_PUBLISHED_ID}/center`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    expect(clubACenterRes.status).toBe(200);

    const clubBCenterRes = await handler(
      new Request(`http://localhost/api/matches/${DEMO_MATCH_B_PUBLISHED_ID}/center`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    expect(clubBCenterRes.status).toBe(403);

    const clubBVideoUrlRes = await handler(
      new Request(`http://localhost/api/matches/${DEMO_MATCH_B_PUBLISHED_ID}/video-url`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    expect(clubBVideoUrlRes.status).toBe(403);
  });

  it('allows Club A to stream its own match video with 206 Partial Content capped at 4 MB', async () => {
    const { handler } = setup();
    const { token } = await login(handler, 'coach@alahly.demo');

    const urlRes = await handler(
      new Request(`http://localhost/api/matches/${DEMO_MATCH_A_PUBLISHED_ID}/video-url`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    expect(urlRes.status).toBe(200);
    const { url } = (await urlRes.json()) as { url: string };

    // Request a 9 MB range; server must cap to 4 MB
    const streamRes = await handler(
      new Request(url, {
        headers: { Range: 'bytes=0-9437183' },
      }),
    );
    expect(streamRes.status).toBe(206);
    expect(Number(streamRes.headers.get('content-length'))).toBe(4 * 1024 * 1024);
    expect(streamRes.headers.get('content-range')).toMatch(/^bytes 0-4194303\//);
  });

  it('allows ADMIN to see all clubs and draft matches', async () => {
    const { handler } = setup();
    const { token } = await login(handler, 'admin@raktech.sports');

    const clubsRes = await handler(
      new Request('http://localhost/api/clubs', {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    expect(clubsRes.status).toBe(200);
    const clubsJson = (await clubsRes.json()) as { clubs: Array<{ id: string }> };
    expect(clubsJson.clubs.length).toBe(2);

    const draftMatchRes = await handler(
      new Request(`http://localhost/api/matches/${DEMO_MATCH_A_DRAFT_ID}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    expect(draftMatchRes.status).toBe(200);
  });
});
