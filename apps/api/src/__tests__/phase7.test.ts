import { describe, expect, it } from 'vitest';
import { createApiHandler } from '../app.js';
import { createMockProviders } from '../providers/mock/mockProviders.js';
import { DEMO_MATCH_A_PUBLISHED_ID, DEMO_PASSWORD } from '../providers/mock/seedData.js';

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
  const json = (await res.json()) as { session: { accessToken: string } };
  return json.session.accessToken;
}

describe('Phase 7: Tactical Drawing Layer & Admin-Approved AI Insights', () => {
  it('hides unapproved AI insights from club users until ADMIN approves them', async () => {
    const { handler } = setup();
    const adminToken = await login(handler, 'admin@raktech.sports');
    const clubAToken = await login(handler, 'coach@alahly.demo');
    const clubBToken = await login(handler, 'analyst@pyramids.demo');

    // Before generating new insights, Club A sees ONLY the 1 pre-approved insight (not the unapproved draft)
    const initialClubRes = await handler(
      new Request(`http://localhost/api/matches/${DEMO_MATCH_A_PUBLISHED_ID}/insights`, {
        headers: { Authorization: `Bearer ${clubAToken}` },
      }),
    );
    const initialClub = (await initialClubRes.json()) as {
      insights: Array<{ id: string; approved: boolean }>;
    };
    expect(initialClub.insights.every((i) => i.approved)).toBe(true);
    const initialApprovedCount = initialClub.insights.length;

    // Admin generates stat-grounded insights (created as approved=false)
    const genRes = await handler(
      new Request(
        `http://localhost/api/admin/matches/${DEMO_MATCH_A_PUBLISHED_ID}/insights/generate`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      ),
    );
    expect(genRes.status).toBe(201);
    const { insights: generated } = (await genRes.json()) as {
      insights: Array<{ id: string; approved: boolean; contentEn: string }>;
    };
    expect(generated.length).toBe(3);
    expect(generated.every((i) => i.approved === false)).toBe(true);
    // Verify numbers come from calculated stats (xG 1.69, 8 shots)
    expect(generated[0]!.contentEn).toContain('1.69 xG');

    // Club A STILL does not see the newly generated unapproved insights
    const beforeApproveRes = await handler(
      new Request(`http://localhost/api/matches/${DEMO_MATCH_A_PUBLISHED_ID}/insights`, {
        headers: { Authorization: `Bearer ${clubAToken}` },
      }),
    );
    const beforeApprove = (await beforeApproveRes.json()) as { insights: unknown[] };
    expect(beforeApprove.insights.length).toBe(initialApprovedCount);

    // Admin approves the first generated insight
    const approveRes = await handler(
      new Request(`http://localhost/api/admin/insights/${generated[0]!.id}/approve`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ approved: true }),
      }),
    );
    expect(approveRes.status).toBe(200);

    // Club A now sees the newly approved insight
    const afterApproveRes = await handler(
      new Request(`http://localhost/api/matches/${DEMO_MATCH_A_PUBLISHED_ID}/insights`, {
        headers: { Authorization: `Bearer ${clubAToken}` },
      }),
    );
    const afterApprove = (await afterApproveRes.json()) as {
      insights: Array<{ id: string }>;
    };
    expect(afterApprove.insights.length).toBe(initialApprovedCount + 1);
    expect(afterApprove.insights.some((i) => i.id === generated[0]!.id)).toBe(true);

    // Club B STILL gets 403
    const clubBRes = await handler(
      new Request(`http://localhost/api/matches/${DEMO_MATCH_A_PUBLISHED_ID}/insights`, {
        headers: { Authorization: `Bearer ${clubBToken}` },
      }),
    );
    expect(clubBRes.status).toBe(403);
  });

  it('allows TECH_STAFF to save tactical drawings per user while blocking BOARDROOM and Club B', async () => {
    const { handler } = setup();
    const techToken = await login(handler, 'coach@alahly.demo');
    const boardToken = await login(handler, 'president@alahly.demo');
    const clubBToken = await login(handler, 'analyst@pyramids.demo');

    const payload = {
      title: 'Pressing Trap Right',
      shapes: [
        { id: 'a1', kind: 'arrow', x1: 60, y1: 70, x2: 78, y2: 82, color: '#F59E0B' },
        { id: 'z1', kind: 'zone', x: 70, y: 72, width: 18, height: 20, color: '#14B8A6' },
      ],
    };

    // TECH_STAFF saves drawing
    const saveRes = await handler(
      new Request(`http://localhost/api/matches/${DEMO_MATCH_A_PUBLISHED_ID}/annotations`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${techToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }),
    );
    expect(saveRes.status).toBe(201);

    // BOARDROOM cannot save drawings (403)
    const boardRes = await handler(
      new Request(`http://localhost/api/matches/${DEMO_MATCH_A_PUBLISHED_ID}/annotations`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${boardToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }),
    );
    expect(boardRes.status).toBe(403);

    // Club B cannot read Club A drawings (403)
    const clubBRes = await handler(
      new Request(`http://localhost/api/matches/${DEMO_MATCH_A_PUBLISHED_ID}/annotations`, {
        headers: { Authorization: `Bearer ${clubBToken}` },
      }),
    );
    expect(clubBRes.status).toBe(403);
  });
});
