import { describe, expect, it } from 'vitest';
import { createApiHandler } from '../app.js';
import { createMockProviders } from '../providers/mock/mockProviders.js';
import {
  DEMO_CLUB_A_ID,
  DEMO_MATCH_A_PUBLISHED_ID,
  DEMO_PASSWORD,
} from '../providers/mock/seedData.js';

const FOUR_MB = 4 * 1024 * 1024;

function setup() {
  const mock = createMockProviders('test-video-signing-secret-at-least-32-chars');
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

describe('Phase 4 Deliverable: Concurrent multi-viewer full-match video streaming', () => {
  it('streams one full match to 8 concurrent viewers at different byte ranges with <= 4 MB caps', async () => {
    const { mock, handler } = setup();
    const adminToken = await login(handler, 'admin@raktech.sports');

    // Invite 6 additional Club A analysts so we have 8 distinct viewers for the same match
    const viewerEmails = ['coach@alahly.demo', 'president@alahly.demo'];
    for (let i = 1; i <= 6; i++) {
      const email = `viewer${i}@alahly.demo`;
      await mock.auth.inviteUser({
        email,
        fullName: `Club A Viewer ${i}`,
        role: 'TECH_STAFF',
        clubId: DEMO_CLUB_A_ID,
      });
      viewerEmails.push(email);
    }

    // All 8 viewers log in and request short-lived signed URLs for the same match concurrently
    const viewerTokens = await Promise.all(viewerEmails.map((email) => login(handler, email)));
    const signedUrls = await Promise.all(
      viewerTokens.map(async (token) => {
        const res = await handler(
          new Request(`http://localhost/api/matches/${DEMO_MATCH_A_PUBLISHED_ID}/video-url`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        );
        expect(res.status).toBe(200);
        const json = (await res.json()) as { url: string; expiresAt: number };
        expect(json.url).toContain('/api/video/stream?token=');
        expect(json.expiresAt).toBeGreaterThan(Math.floor(Date.now() / 1000));
        return json.url;
      }),
    );

    // Every viewer has a unique signed URL
    expect(new Set(signedUrls).size).toBe(8);

    // All 8 viewers stream different byte ranges simultaneously (including ranges > 4 MB that must be capped)
    const rangeStarts = [0, 524_288, 1_048_576, 2_097_152, 3_145_728, 4_194_304, 6_291_456, 8_388_608];

    const streamResults = await Promise.all(
      signedUrls.map(async (url, idx) => {
        const start = rangeStarts[idx]!;
        // Ask for a huge range (start to end of file) to verify the 4 MB Vercel Function cap
        const res = await handler(
          new Request(url, {
            headers: { Range: `bytes=${start}-99999999` },
          }),
        );
        const buf = await res.arrayBuffer();
        return {
          status: res.status,
          contentType: res.headers.get('content-type'),
          contentLength: Number(res.headers.get('content-length')),
          contentRange: res.headers.get('content-range'),
          acceptRanges: res.headers.get('accept-ranges'),
          cacheControl: res.headers.get('cache-control'),
          byteLength: buf.byteLength,
          start,
        };
      }),
    );

    for (const r of streamResults) {
      expect(r.status).toBe(206);
      expect(r.contentType).toBe('video/mp4');
      expect(r.acceptRanges).toBe('bytes');
      expect(r.cacheControl).toBe('private, no-store');
      expect(r.contentLength).toBeGreaterThan(0);
      expect(r.contentLength).toBeLessThanOrEqual(FOUR_MB);
      expect(r.byteLength).toBe(r.contentLength);
      expect(r.contentRange).toMatch(new RegExp(`^bytes ${r.start}-\\d+/\\d+$`));
    }

    // Tampered token and cross-club viewer are rejected concurrently
    const clubBToken = await login(handler, 'analyst@pyramids.demo');
    const [tamperedRes, crossClubRes] = await Promise.all([
      handler(new Request(`${signedUrls[0]}tampered`)),
      handler(
        new Request(`http://localhost/api/matches/${DEMO_MATCH_A_PUBLISHED_ID}/video-url`, {
          headers: { Authorization: `Bearer ${clubBToken}` },
        }),
      ),
    ]);
    expect(tamperedRes.status).toBe(403);
    expect(crossClubRes.status).toBe(403);
    expect(adminToken).toBeTruthy();
  });

  it('walks through an entire match file in <= 4 MB Range chunks without gaps', async () => {
    const { handler } = setup();
    const token = await login(handler, 'coach@alahly.demo');

    const urlRes = await handler(
      new Request(`http://localhost/api/matches/${DEMO_MATCH_A_PUBLISHED_ID}/video-url`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    const { url } = (await urlRes.json()) as { url: string };

    let offset = 0;
    let totalSize = Number.POSITIVE_INFINITY;
    let chunks = 0;

    while (offset < totalSize) {
      const res = await handler(
        new Request(url, { headers: { Range: `bytes=${offset}-` } }),
      );
      expect(res.status).toBe(206);
      const cr = res.headers.get('content-range') ?? '';
      const match = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(cr);
      expect(match).not.toBeNull();

      const rangeStart = Number(match![1]);
      const rangeEnd = Number(match![2]);
      totalSize = Number(match![3]);

      expect(rangeStart).toBe(offset);
      expect(rangeEnd - rangeStart + 1).toBeLessThanOrEqual(FOUR_MB);
      offset = rangeEnd + 1;
      chunks++;
      if (chunks > 20) break;
    }

    expect(offset).toBe(totalSize);
    expect(chunks).toBe(3); // 10 MB file / 4 MB cap = 3 chunks (4 + 4 + 2)
  });
});
