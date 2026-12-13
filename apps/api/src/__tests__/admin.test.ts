import { describe, expect, it } from 'vitest';
import { DEMO_EVENTS_CSV, DEMO_METADATA_CSV } from '@raktech/shared';
import { createApiHandler } from '../app.js';
import { createMockProviders } from '../providers/mock/mockProviders.js';
import {
  DEMO_CLUB_A_ID,
  DEMO_CLUB_B_ID,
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
  const json = (await res.json()) as { session?: { accessToken: string } };
  return json.session!.accessToken;
}

describe('Phase 2 Admin API: clubs, config, invites, ingestion, publish, change requests', () => {
  it('blocks TECH_STAFF and BOARDROOM from all /api/admin/* endpoints', async () => {
    const { handler } = setup();
    const techToken = await login(handler, 'coach@alahly.demo');
    const boardToken = await login(handler, 'president@alahly.demo');

    for (const token of [techToken, boardToken]) {
      const res = await handler(
        new Request('http://localhost/api/admin/users', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      );
      expect(res.status).toBe(403);
    }

    // BOARDROOM cannot create change requests (read-only)
    const boardReqRes = await handler(
      new Request('http://localhost/api/change-requests', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${boardToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ category: 'Stats', description: 'Please update assist credit.' }),
      }),
    );
    expect(boardReqRes.status).toBe(403);
  });

  it('allows ADMIN to create a club, enforce max_users on invite, and disable users', async () => {
    const { handler } = setup();
    const adminToken = await login(handler, 'admin@raktech.sports');

    // Create club with maxUsers = 1
    const createClubRes = await handler(
      new Request('http://localhost/api/admin/clubs', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          slug: 'zamalek-demo',
          name: 'Zamalek SC (Demo)',
          maxUsers: 1,
          config: {
            clubName: { en: 'Zamalek SC (Demo)', ar: 'نادي الزمالك (تجريبي)' },
            shortName: { en: 'ZMK', ar: 'الزمالك' },
            logoUrl: '/demo/logos/club-b.svg',
            theme: {
              accentColor: '#DC2626',
              accentHoverColor: '#B91C1C',
              accentForeground: '#FFFFFF',
            },
          },
        }),
      }),
    );
    expect(createClubRes.status).toBe(201);
    const { club } = (await createClubRes.json()) as { club: { id: string } };

    // Invite 1st user -> succeeds
    const invite1 = await handler(
      new Request('http://localhost/api/admin/users/invite', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: 'coach@zamalek.demo',
          fullName: 'Zamalek Coach',
          role: 'TECH_STAFF',
          clubId: club.id,
        }),
      }),
    );
    expect(invite1.status).toBe(201);
    const { user: invitedUser } = (await invite1.json()) as { user: { id: string } };

    // Invite 2nd user -> blocked by max_users=1 (409)
    const invite2 = await handler(
      new Request('http://localhost/api/admin/users/invite', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: 'analyst2@zamalek.demo',
          fullName: 'Second Analyst',
          role: 'TECH_STAFF',
          clubId: club.id,
        }),
      }),
    );
    expect(invite2.status).toBe(409);

    // Disable 1st user
    const disableRes = await handler(
      new Request(`http://localhost/api/admin/users/${invitedUser.id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ isActive: false }),
      }),
    );
    expect(disableRes.status).toBe(200);

    // Disabled user cannot log in
    const loginRes = await handler(
      new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'coach@zamalek.demo', password: DEMO_PASSWORD }),
      }),
    );
    expect(loginRes.status).toBe(403);
  });

  it('executes signed-URL upload, validation, publish, and tenant visibility end-to-end', async () => {
    const { handler } = setup();
    const adminToken = await login(handler, 'admin@raktech.sports');
    const clubAToken = await login(handler, 'coach@alahly.demo');
    const clubBToken = await login(handler, 'analyst@pyramids.demo');

    // 1. Request signed upload URLs for events.csv and metadata.csv
    const signEventsRes = await handler(
      new Request('http://localhost/api/admin/uploads/signed-url', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clubId: DEMO_CLUB_A_ID,
          matchId: 'draft-r16',
          fileName: 'events.csv',
          contentType: 'text/csv',
        }),
      }),
    );
    const signedEvents = (await signEventsRes.json()) as { uploadUrl: string; storagePath: string };

    const signMetaRes = await handler(
      new Request('http://localhost/api/admin/uploads/signed-url', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clubId: DEMO_CLUB_A_ID,
          matchId: 'draft-r16',
          fileName: 'metadata.csv',
          contentType: 'text/csv',
        }),
      }),
    );
    const signedMeta = (await signMetaRes.json()) as { uploadUrl: string; storagePath: string };

    // 2. Upload CSVs directly to signed URLs
    await handler(
      new Request(`http://localhost${signedEvents.uploadUrl}`, {
        method: 'PUT',
        body: DEMO_EVENTS_CSV,
      }),
    );
    await handler(
      new Request(`http://localhost${signedMeta.uploadUrl}`, {
        method: 'PUT',
        body: DEMO_METADATA_CSV,
      }),
    );

    // 3. Ingest draft match
    const ingestRes = await handler(
      new Request('http://localhost/api/admin/matches/ingest', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clubId: DEMO_CLUB_A_ID,
          matchDate: '2026-01-20',
          season: '2025/26',
          competition: 'Egyptian Premier League',
          round: 'Round 16',
          opponentName: 'Smouha SC (Demo)',
          isHome: true,
          fullTimeGoalsFor: 2,
          fullTimeGoalsAgainst: 0,
          halfTimeGoalsFor: 1,
          halfTimeGoalsAgainst: 0,
          driveFileId: 'drive-r16-mp4',
          firstHalfOffsetSec: 15,
          secondHalfOffsetSec: 2800,
          eventsStoragePath: signedEvents.storagePath,
          metadataStoragePath: signedMeta.storagePath,
        }),
      }),
    );
    expect(ingestRes.status).toBe(201);
    const { match, report } = (await ingestRes.json()) as {
      match: { id: string; status: string };
      report: { canPublish: boolean };
    };
    expect(match.status).toBe('draft');
    expect(report.canPublish).toBe(true);

    // While draft, Club A cannot see it yet
    const draftCheck = await handler(
      new Request(`http://localhost/api/matches/${match.id}`, {
        headers: { Authorization: `Bearer ${clubAToken}` },
      }),
    );
    expect(draftCheck.status).toBe(403);

    // 4. Publish match
    const publishRes = await handler(
      new Request(`http://localhost/api/admin/matches/${match.id}/publish`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
    );
    expect(publishRes.status).toBe(200);

    // Now Club A CAN read it, and Club B STILL CANNOT
    const clubACheck = await handler(
      new Request(`http://localhost/api/matches/${match.id}`, {
        headers: { Authorization: `Bearer ${clubAToken}` },
      }),
    );
    expect(clubACheck.status).toBe(200);

    const clubBCheck = await handler(
      new Request(`http://localhost/api/matches/${match.id}`, {
        headers: { Authorization: `Bearer ${clubBToken}` },
      }),
    );
    expect(clubBCheck.status).toBe(403);
    expect(DEMO_CLUB_B_ID).not.toBe(DEMO_CLUB_A_ID);
  });
});
