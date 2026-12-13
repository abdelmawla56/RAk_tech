import {
  ForgotPasswordRequestSchema,
  LoginRequestSchema,
  SetPasswordRequestSchema,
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

      // Authenticated routes below
      const actor = await authenticateRequest(req, providers);
      if (!actor) {
        return jsonResponse({ error: 'UNAUTHORIZED' }, 401);
      }

      // Auth: Current session profile
      if (req.method === 'GET' && pathname === '/api/auth/me') {
        return jsonResponse({ user: actor.user, club: actor.club, mode: providers.mode });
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
