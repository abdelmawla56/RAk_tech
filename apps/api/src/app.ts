import {
  CreateChangeRequestInputSchema,
  CreateClubInputSchema,
  ForgotPasswordRequestSchema,
  InviteUserInputSchema,
  LoginRequestSchema,
  MatchIngestInputSchema,
  parseAndValidateMatchUpload,
  SaveAnnotationInputSchema,
  SetPasswordRequestSchema,
  SignedUploadRequestSchema,
  UpdateChangeRequestInputSchema,
  UpdateClubInputSchema,
  UpdateUserStatusInputSchema,
  type AuthContext,
} from '@raktech/shared';
import type { ProviderBundle } from './providers/factory.js';

function jsonResponse(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, Range',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      ...extraHeaders,
    },
  });
}

async function authenticateRequest(req: Request, providers: ProviderBundle): Promise<AuthContext | null> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;
  return providers.auth.verifyToken(token);
}

export function createApiHandler(providers: ProviderBundle) {
  return async function handleRequest(req: Request): Promise<Response> {
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, Range',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
        },
      });
    }

    const url = new URL(req.url);
    const pathname = url.pathname;

    try {
      // Health check
      if (req.method === 'GET' && pathname === '/api/health') {
        return jsonResponse({ ok: true, mode: providers.mode });
      }

      // Demo accounts (mock mode ONLY)
      if (req.method === 'GET' && pathname === '/api/auth/demo-accounts') {
        if (providers.mode !== 'mock' || !providers.mockAuth) {
          return jsonResponse({ error: 'NOT_FOUND' }, 404);
        }
        return jsonResponse({ accounts: providers.mockAuth.listDemoAccounts() });
      }

      // Auth: Login
      if (req.method === 'POST' && pathname === '/api/auth/login') {
        const body = await req.json();
        const parsed = LoginRequestSchema.safeParse(body);
        if (!parsed.success) {
          return jsonResponse({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);
        }
        try {
          const session = await providers.auth.loginWithPassword(
            parsed.data.email,
            parsed.data.password,
          );
          return jsonResponse({ session });
        } catch (err) {
          const code = err instanceof Error ? err.message : 'AUTH_ERROR';
          if (code === 'ACCOUNT_DISABLED' || code === 'CLUB_DISABLED') {
            return jsonResponse({ error: code }, 403);
          }
          return jsonResponse({ error: 'INVALID_CREDENTIALS' }, 401);
        }
      }

      // Auth: Forgot Password
      if (req.method === 'POST' && pathname === '/api/auth/forgot-password') {
        const body = await req.json();
        const parsed = ForgotPasswordRequestSchema.safeParse(body);
        if (!parsed.success) {
          return jsonResponse({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);
        }
        await providers.auth.requestPasswordReset(parsed.data.email);
        return jsonResponse({ ok: true });
      }

      // Auth: Set Password
      if (req.method === 'POST' && pathname === '/api/auth/set-password') {
        const body = await req.json();
        const parsed = SetPasswordRequestSchema.safeParse(body);
        if (!parsed.success) {
          return jsonResponse({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);
        }
        await providers.auth.setPassword(parsed.data.token, parsed.data.password);
        return jsonResponse({ ok: true });
      }

      // Video streaming endpoint (authenticated via short-lived signed token, not Bearer header)
      if (req.method === 'GET' && pathname === '/api/video/stream') {
        const token = url.searchParams.get('token');
        if (!token) {
          return jsonResponse({ error: 'MISSING_TOKEN' }, 401);
        }
        const claims = providers.video.verifySignedStreamToken(token);
        if (!claims) {
          return jsonResponse({ error: 'INVALID_OR_EXPIRED_TOKEN' }, 403);
        }

        // Verify match & video belong to the signed clubId
        const systemActor: AuthContext = {
          user: {
            id: claims.userId,
            email: '',
            fullName: '',
            role: 'TECH_STAFF',
            clubId: claims.clubId,
            isActive: true,
            createdAt: '',
            updatedAt: '',
          },
          club: null,
        };
        const video = await providers.repo.getMatchVideo(systemActor, claims.matchId);
        if (!video || video.clubId !== claims.clubId) {
          return jsonResponse({ error: 'FORBIDDEN' }, 403);
        }

        const rangeHeader = req.headers.get('range') ?? undefined;
        const result = await providers.video.streamVideoRange({
          driveFileId: video.driveFileId,
          rangeHeader,
        });

        return new Response(result.stream, {
          status: 206,
          headers: {
            'Content-Type': result.contentType,
            'Content-Length': String(result.contentLength),
            'Content-Range': `bytes ${result.rangeStart}-${result.rangeEnd}/${result.totalSize}`,
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'private, no-store',
            'Access-Control-Allow-Origin': '*',
          },
        });
      }

      // Mock direct-to-storage upload endpoint (mock mode only)
      if (req.method === 'PUT' && pathname === '/api/mock-upload') {
        if (providers.mode !== 'mock' || !providers.files.saveFileText) {
          return jsonResponse({ error: 'NOT_FOUND' }, 404);
        }
        const storagePath = url.searchParams.get('path');
        if (!storagePath) {
          return jsonResponse({ error: 'MISSING_PATH' }, 400);
        }
        const content = await req.text();
        await providers.files.saveFileText(storagePath, content);
        return jsonResponse({ ok: true, storagePath });
      }

      // Authenticated routes below
      const actor = await authenticateRequest(req, providers);
      if (!actor) {
        return jsonResponse({ error: 'UNAUTHORIZED' }, 401);
      }

      // Auth: Current session profile
      if (req.method === 'GET' && pathname === '/api/auth/me') {
        return jsonResponse({ user: actor.user, club: actor.club, mode: providers.mode });
      }

      // --- ADMIN ROUTES (strictly ADMIN only) ---
      if (pathname.startsWith('/api/admin/')) {
        if (actor.user.role !== 'ADMIN') {
          return jsonResponse({ error: 'FORBIDDEN' }, 403);
        }

        // POST /api/admin/clubs
        if (req.method === 'POST' && pathname === '/api/admin/clubs') {
          const parsed = CreateClubInputSchema.safeParse(await req.json());
          if (!parsed.success) {
            return jsonResponse({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);
          }
          try {
            const club = await providers.repo.createClub(actor, parsed.data);
            return jsonResponse({ club }, 201);
          } catch (err) {
            const code = err instanceof Error ? err.message : 'CREATE_CLUB_FAILED';
            return jsonResponse({ error: code }, code === 'CLUB_SLUG_EXISTS' ? 409 : 400);
          }
        }

        // PATCH /api/admin/clubs/:clubId
        const adminClubMatch = /^\/api\/admin\/clubs\/([^/]+)$/.exec(pathname);
        if (req.method === 'PATCH' && adminClubMatch?.[1]) {
          const parsed = UpdateClubInputSchema.safeParse(await req.json());
          if (!parsed.success) {
            return jsonResponse({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);
          }
          try {
            const club = await providers.repo.updateClub(actor, adminClubMatch[1], parsed.data);
            return jsonResponse({ club });
          } catch (err) {
            const code = err instanceof Error ? err.message : 'UPDATE_CLUB_FAILED';
            return jsonResponse({ error: code }, code === 'NOT_FOUND' ? 404 : 400);
          }
        }

        // GET /api/admin/users
        if (req.method === 'GET' && pathname === '/api/admin/users') {
          const clubId = url.searchParams.get('clubId') ?? undefined;
          const users = await providers.repo.listUsers(actor, clubId);
          return jsonResponse({ users });
        }

        // POST /api/admin/users/invite
        if (req.method === 'POST' && pathname === '/api/admin/users/invite') {
          const parsed = InviteUserInputSchema.safeParse(await req.json());
          if (!parsed.success) {
            return jsonResponse({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);
          }
          if (parsed.data.role !== 'ADMIN' && !parsed.data.clubId) {
            return jsonResponse({ error: 'CLUB_ID_REQUIRED_FOR_CLUB_ROLE' }, 400);
          }
          try {
            const user = await providers.auth.inviteUser(parsed.data);
            return jsonResponse({ user }, 201);
          } catch (err) {
            const code = err instanceof Error ? err.message : 'INVITE_FAILED';
            const status =
              code === 'EMAIL_ALREADY_EXISTS' || code === 'CLUB_MAX_USERS_REACHED' ? 409 : 400;
            return jsonResponse({ error: code }, status);
          }
        }

        // PATCH /api/admin/users/:userId
        const adminUserMatch = /^\/api\/admin\/users\/([^/]+)$/.exec(pathname);
        if (req.method === 'PATCH' && adminUserMatch?.[1]) {
          const parsed = UpdateUserStatusInputSchema.safeParse(await req.json());
          if (!parsed.success) {
            return jsonResponse({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);
          }
          try {
            const user = await providers.repo.setUserActive(
              actor,
              adminUserMatch[1],
              parsed.data.isActive,
            );
            return jsonResponse({ user });
          } catch (err) {
            const code = err instanceof Error ? err.message : 'UPDATE_USER_FAILED';
            const status =
              code === 'NOT_FOUND' ? 404 : code === 'CLUB_MAX_USERS_REACHED' ? 409 : 400;
            return jsonResponse({ error: code }, status);
          }
        }

        // POST /api/admin/uploads/signed-url (direct upload to storage bypassing 4.5 MB API cap)
        if (req.method === 'POST' && pathname === '/api/admin/uploads/signed-url') {
          const parsed = SignedUploadRequestSchema.safeParse(await req.json());
          if (!parsed.success) {
            return jsonResponse({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);
          }
          const signed = await providers.files.createSignedUploadUrl(parsed.data);
          return jsonResponse(signed);
        }

        // GET /api/admin/matches
        if (req.method === 'GET' && pathname === '/api/admin/matches') {
          const clubId = url.searchParams.get('clubId') ?? undefined;
          const matches = await providers.repo.listAllMatches(actor, clubId);
          return jsonResponse({ matches });
        }

        // POST /api/admin/matches/ingest
        if (req.method === 'POST' && pathname === '/api/admin/matches/ingest') {
          const parsed = MatchIngestInputSchema.safeParse(await req.json());
          if (!parsed.success) {
            return jsonResponse({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);
          }
          const [eventsCsvText, metadataCsvText, squad] = await Promise.all([
            providers.files.readFileText(parsed.data.eventsStoragePath),
            providers.files.readFileText(parsed.data.metadataStoragePath),
            providers.repo.listPlayers(actor, parsed.data.clubId),
          ]);

          const ingested = parseAndValidateMatchUpload({
            input: parsed.data,
            metadataCsvText,
            eventsCsvText,
            squad,
          });

          const created = await providers.repo.createIngestedDraftMatch(actor, {
            input: parsed.data,
            events: ingested.events,
            playerStats: ingested.playerStats,
            report: ingested.report,
          });

          return jsonResponse(created, 201);
        }

        // GET /api/admin/matches/:matchId/validation
        const validationMatch = /^\/api\/admin\/matches\/([^/]+)\/validation$/.exec(pathname);
        if (req.method === 'GET' && validationMatch?.[1]) {
          const report = await providers.repo.getMatchValidationReport(actor, validationMatch[1]);
          if (!report) return jsonResponse({ error: 'NOT_FOUND' }, 404);
          return jsonResponse({ report });
        }

        // POST /api/admin/matches/:matchId/publish
        const publishMatch = /^\/api\/admin\/matches\/([^/]+)\/publish$/.exec(pathname);
        if (req.method === 'POST' && publishMatch?.[1]) {
          try {
            const match = await providers.repo.publishMatch(actor, publishMatch[1]);
            return jsonResponse({ match });
          } catch (err) {
            const code = err instanceof Error ? err.message : 'PUBLISH_FAILED';
            const status = code === 'NOT_FOUND' ? 404 : code === 'VALIDATION_BLOCKED' ? 422 : 400;
            return jsonResponse({ error: code }, status);
          }
        }

        // GET /api/admin/change-requests
        if (req.method === 'GET' && pathname === '/api/admin/change-requests') {
          const clubId = url.searchParams.get('clubId') ?? undefined;
          const requests = await providers.repo.listChangeRequests(actor, clubId);
          return jsonResponse({ requests });
        }

        // PATCH /api/admin/change-requests/:id
        const changeReqMatch = /^\/api\/admin\/change-requests\/([^/]+)$/.exec(pathname);
        if (req.method === 'PATCH' && changeReqMatch?.[1]) {
          const parsed = UpdateChangeRequestInputSchema.safeParse(await req.json());
          if (!parsed.success) {
            return jsonResponse({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);
          }
          try {
            const request = await providers.repo.updateChangeRequest(
              actor,
              changeReqMatch[1],
              parsed.data,
            );
            return jsonResponse({ request });
          } catch (err) {
            const code = err instanceof Error ? err.message : 'UPDATE_REQUEST_FAILED';
            return jsonResponse({ error: code }, code === 'NOT_FOUND' ? 404 : 400);
          }
        }

        // POST /api/admin/matches/:matchId/insights/generate
        const genInsightsMatch = /^\/api\/admin\/matches\/([^/]+)\/insights\/generate$/.exec(
          pathname,
        );
        if (req.method === 'POST' && genInsightsMatch?.[1]) {
          try {
            const insights = await providers.repo.generateAiInsights(actor, genInsightsMatch[1]);
            return jsonResponse({ insights }, 201);
          } catch (err) {
            const code = err instanceof Error ? err.message : 'GENERATE_INSIGHTS_FAILED';
            return jsonResponse({ error: code }, code === 'NOT_FOUND' ? 404 : 400);
          }
        }

        // PATCH /api/admin/insights/:insightId/approve
        const approveInsightMatch = /^\/api\/admin\/insights\/([^/]+)\/approve$/.exec(pathname);
        if (req.method === 'PATCH' && approveInsightMatch?.[1]) {
          const body = (await req.json()) as { approved?: unknown };
          if (typeof body.approved !== 'boolean') {
            return jsonResponse({ error: 'VALIDATION_ERROR' }, 400);
          }
          try {
            const insight = await providers.repo.approveAiInsight(
              actor,
              approveInsightMatch[1],
              body.approved,
            );
            return jsonResponse({ insight });
          } catch (err) {
            const code = err instanceof Error ? err.message : 'APPROVE_FAILED';
            return jsonResponse({ error: code }, code === 'NOT_FOUND' ? 404 : 400);
          }
        }

        return jsonResponse({ error: 'NOT_FOUND' }, 404);
      }

      // Club Change Requests (TECH_STAFF submits; clubs never edit stats directly)
      if (req.method === 'GET' && pathname === '/api/change-requests') {
        const requests = await providers.repo.listChangeRequests(actor);
        return jsonResponse({ requests });
      }
      if (req.method === 'POST' && pathname === '/api/change-requests') {
        if (actor.user.role !== 'TECH_STAFF') {
          return jsonResponse({ error: 'FORBIDDEN' }, 403);
        }
        const parsed = CreateChangeRequestInputSchema.safeParse(await req.json());
        if (!parsed.success) {
          return jsonResponse({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);
        }
        const request = await providers.repo.createChangeRequest(actor, parsed.data);
        return jsonResponse({ request }, 201);
      }

      // Clubs list
      if (req.method === 'GET' && pathname === '/api/clubs') {
        const clubs = await providers.repo.listClubs(actor);
        return jsonResponse({ clubs });
      }

      // Club by ID
      const clubMatch = /^\/api\/clubs\/([^/]+)$/.exec(pathname);
      if (req.method === 'GET' && clubMatch?.[1]) {
        const club = await providers.repo.getClubById(actor, clubMatch[1]);
        if (!club) {
          return jsonResponse({ error: 'FORBIDDEN' }, 403);
        }
        return jsonResponse({ club });
      }

      // Season & Boardroom aggregated payload (published matches only, strictly tenant-scoped)
      if (req.method === 'GET' && pathname === '/api/season') {
        const clubId = url.searchParams.get('clubId') ?? actor.user.clubId;
        if (!clubId) return jsonResponse({ error: 'CLUB_ID_REQUIRED' }, 400);
        if (actor.user.role !== 'ADMIN' && actor.user.clubId !== clubId) {
          return jsonResponse({ error: 'FORBIDDEN' }, 403);
        }
        const [matches, players] = await Promise.all([
          providers.repo.listMatches(actor, clubId),
          providers.repo.listPlayers(actor, clubId),
        ]);
        const [eventsNested, statsNested] = await Promise.all([
          Promise.all(matches.map((m) => providers.repo.listMatchEvents(actor, m.id))),
          Promise.all(matches.map((m) => providers.repo.listPlayerMatchStats(actor, m.id))),
        ]);
        return jsonResponse({
          matches,
          players,
          events: eventsNested.flat(),
          stats: statsNested.flat(),
        });
      }

      // Players squad + aggregated published match data (strictly scoped to actor's club)
      if (req.method === 'GET' && pathname === '/api/players') {
        const clubId = url.searchParams.get('clubId') ?? actor.user.clubId;
        if (!clubId) return jsonResponse({ error: 'CLUB_ID_REQUIRED' }, 400);
        if (actor.user.role !== 'ADMIN' && actor.user.clubId !== clubId) {
          return jsonResponse({ error: 'FORBIDDEN' }, 403);
        }
        const [players, matches] = await Promise.all([
          providers.repo.listPlayers(actor, clubId),
          providers.repo.listMatches(actor, clubId),
        ]);
        const [eventsNested, statsNested] = await Promise.all([
          Promise.all(matches.map((m) => providers.repo.listMatchEvents(actor, m.id))),
          Promise.all(matches.map((m) => providers.repo.listPlayerMatchStats(actor, m.id))),
        ]);
        return jsonResponse({
          players,
          events: eventsNested.flat(),
          stats: statsNested.flat(),
          matches,
        });
      }

      // Single player profile (strictly scoped to actor's club)
      const playerById = /^\/api\/players\/([^/]+)$/.exec(pathname);
      if (req.method === 'GET' && playerById?.[1]) {
        const clubId = actor.user.clubId;
        if (!clubId && actor.user.role !== 'ADMIN') {
          return jsonResponse({ error: 'FORBIDDEN' }, 403);
        }
        const targetClubId = url.searchParams.get('clubId') ?? clubId;
        if (!targetClubId) return jsonResponse({ error: 'CLUB_ID_REQUIRED' }, 400);
        if (actor.user.role !== 'ADMIN' && actor.user.clubId !== targetClubId) {
          return jsonResponse({ error: 'FORBIDDEN' }, 403);
        }
        const [players, matches] = await Promise.all([
          providers.repo.listPlayers(actor, targetClubId),
          providers.repo.listMatches(actor, targetClubId),
        ]);
        const player = players.find((p) => p.id === playerById[1]);
        if (!player) return jsonResponse({ error: 'FORBIDDEN' }, 403);

        const [eventsNested, statsNested] = await Promise.all([
          Promise.all(matches.map((m) => providers.repo.listMatchEvents(actor, m.id))),
          Promise.all(matches.map((m) => providers.repo.listPlayerMatchStats(actor, m.id))),
        ]);
        return jsonResponse({
          player,
          players,
          events: eventsNested.flat().filter((e) => e.playerId === player.id),
          stats: statsNested.flat().filter((s) => s.playerId === player.id),
          matches,
        });
      }

      // Matches list
      if (req.method === 'GET' && pathname === '/api/matches') {
        const requestedClubId = url.searchParams.get('clubId') ?? actor.user.clubId;
        if (!requestedClubId) {
          return jsonResponse({ error: 'CLUB_ID_REQUIRED' }, 400);
        }
        if (actor.user.role !== 'ADMIN' && actor.user.clubId !== requestedClubId) {
          return jsonResponse({ error: 'FORBIDDEN' }, 403);
        }
        const matches = await providers.repo.listMatches(actor, requestedClubId);
        return jsonResponse({ matches });
      }

      // Match center full payload (strictly scoped by clubId & published status)
      const matchCenterRoute = /^\/api\/matches\/([^/]+)\/center$/.exec(pathname);
      if (req.method === 'GET' && matchCenterRoute?.[1]) {
        const match = await providers.repo.getMatchById(actor, matchCenterRoute[1]);
        if (!match) {
          return jsonResponse({ error: 'FORBIDDEN' }, 403);
        }
        const [players, events, playerStats, video] = await Promise.all([
          providers.repo.listPlayers(actor, match.clubId),
          providers.repo.listMatchEvents(actor, match.id),
          providers.repo.listPlayerMatchStats(actor, match.id),
          providers.repo.getMatchVideo(actor, match.id),
        ]);
        return jsonResponse({ match, players, events, playerStats, video });
      }

      // Match annotations (tactical drawing layer saved per user)
      const annotationsMatch = /^\/api\/matches\/([^/]+)\/annotations$/.exec(pathname);
      if (annotationsMatch?.[1]) {
        const match = await providers.repo.getMatchById(actor, annotationsMatch[1]);
        if (!match) return jsonResponse({ error: 'FORBIDDEN' }, 403);
        if (req.method === 'GET') {
          const annotations = await providers.repo.listAnnotations(actor, match.id);
          return jsonResponse({ annotations });
        }
        if (req.method === 'POST') {
          if (actor.user.role !== 'TECH_STAFF') {
            return jsonResponse({ error: 'FORBIDDEN' }, 403);
          }
          const body = (await req.json()) as Record<string, unknown>;
          const parsed = SaveAnnotationInputSchema.safeParse({ ...body, matchId: match.id });
          if (!parsed.success) {
            return jsonResponse({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);
          }
          const annotation = await providers.repo.saveAnnotation(actor, parsed.data);
          return jsonResponse({ annotation }, 201);
        }
      }

      const deleteAnnotationMatch = /^\/api\/annotations\/([^/]+)$/.exec(pathname);
      if (req.method === 'DELETE' && deleteAnnotationMatch?.[1]) {
        try {
          await providers.repo.deleteAnnotation(actor, deleteAnnotationMatch[1]);
          return jsonResponse({ ok: true });
        } catch (err) {
          const code = err instanceof Error ? err.message : 'DELETE_FAILED';
          return jsonResponse({ error: code }, code === 'FORBIDDEN' ? 403 : 404);
        }
      }

      // Match AI insights (club users ONLY see admin-approved insights; ADMIN sees all)
      const insightsMatch = /^\/api\/matches\/([^/]+)\/insights$/.exec(pathname);
      if (req.method === 'GET' && insightsMatch?.[1]) {
        const match = await providers.repo.getMatchById(actor, insightsMatch[1]);
        if (!match) return jsonResponse({ error: 'FORBIDDEN' }, 403);
        const insights = await providers.repo.listAiInsights(actor, match.id);
        return jsonResponse({ insights });
      }

      // Match signed video URL
      const videoUrlMatch = /^\/api\/matches\/([^/]+)\/video-url$/.exec(pathname);
      if (req.method === 'GET' && videoUrlMatch?.[1]) {
        const match = await providers.repo.getMatchById(actor, videoUrlMatch[1]);
        if (!match) {
          return jsonResponse({ error: 'FORBIDDEN' }, 403);
        }
        const signed = await providers.video.issueSignedStreamUrl({
          actor,
          matchId: match.id,
          clubId: match.clubId,
          baseUrl: `${url.protocol}//${url.host}`,
        });
        return jsonResponse(signed);
      }

      // Match by ID
      const matchById = /^\/api\/matches\/([^/]+)$/.exec(pathname);
      if (req.method === 'GET' && matchById?.[1]) {
        const match = await providers.repo.getMatchById(actor, matchById[1]);
        if (!match) {
          return jsonResponse({ error: 'FORBIDDEN' }, 403);
        }
        return jsonResponse({ match });
      }

      return jsonResponse({ error: 'NOT_FOUND' }, 404);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'INTERNAL_ERROR';
      if (message === 'FORBIDDEN') {
        return jsonResponse({ error: 'FORBIDDEN' }, 403);
      }
      return jsonResponse({ error: 'INTERNAL_SERVER_ERROR' }, 500);
    }
  };
}
