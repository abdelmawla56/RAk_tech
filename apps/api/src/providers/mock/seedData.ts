import type {
  AiInsight,
  Annotation,
  ChangeRequest,
  Club,
  Match,
  MatchEvent,
  MatchVideo,
  Player,
  PlayerMatchStats,
  UserProfile,
  ValidationReport,
} from '@raktech/shared';
import {
  buildClubADemoEvents,
  buildClubADemoPlayers,
  buildClubADemoPlayerStats,
} from './demoMatchFixture.js';

export const DEMO_CLUB_A_ID = '11111111-1111-4111-8111-111111111111';
export const DEMO_CLUB_B_ID = '22222222-2222-4222-8222-222222222222';

export const DEMO_ADMIN_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
export const DEMO_CLUB_A_TECH_ID = 'a1111111-1111-4111-8111-111111111111';
export const DEMO_CLUB_A_BOARD_ID = 'a2222222-2222-4222-8222-222222222222';
export const DEMO_CLUB_A_DISABLED_ID = 'a3333333-3333-4333-8333-333333333333';
export const DEMO_CLUB_B_TECH_ID = 'b1111111-1111-4111-8111-111111111111';
export const DEMO_CLUB_B_BOARD_ID = 'b2222222-2222-4222-8222-222222222222';

export const DEMO_MATCH_A_R11_ID = '31111111-1111-4111-8111-000000000011';
export const DEMO_MATCH_A_R12_ID = '31111111-1111-4111-8111-000000000012';
export const DEMO_MATCH_A_R13_ID = '31111111-1111-4111-8111-000000000013';
export const DEMO_MATCH_A_PUBLISHED_ID = '31111111-1111-4111-8111-111111111111';
export const DEMO_MATCH_A_DRAFT_ID = '31111111-1111-4111-8111-222222222222';
export const DEMO_MATCH_B_PUBLISHED_ID = '32222222-2222-4222-8222-111111111111';

export const DEMO_PASSWORD = 'demo-password-2026';

export interface DemoAccountSummary {
  email: string;
  password: string;
  fullName: string;
  role: UserProfile['role'];
  clubNameEn: string;
  clubNameAr: string;
  accentColor: string;
}

const NOW = '2026-01-15T10:00:00.000Z';

export function createInitialMockState() {
  const clubs: Club[] = [
    {
      id: DEMO_CLUB_A_ID,
      slug: 'al-ahly-demo',
      name: 'Al-Ahly SC (Demo)',
      maxUsers: 15,
      isActive: true,
      driveFolderId: 'mock-drive-folder-club-a',
      config: {
        clubName: { en: 'Al-Ahly SC (Demo)', ar: 'النادي الأهلي (تجريبي)' },
        shortName: { en: 'AHL', ar: 'الأهلي' },
        logoUrl: '/demo/logos/club-a.svg',
        logoDarkUrl: '/demo/logos/club-a.svg',
        theme: {
          accentColor: '#C8102E',
          accentHoverColor: '#A50D26',
          accentForeground: '#FFFFFF',
        },
        defaults: {
          locale: 'en',
          colorMode: 'light',
          videoSeekPaddingSec: 5,
        },
        features: {
          boardroomEnabled: true,
          tacticalDrawingEnabled: true,
          pdfExportEnabled: true,
          aiInsightsEnabled: true,
        },
      },
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: DEMO_CLUB_B_ID,
      slug: 'pyramids-demo',
      name: 'Pyramids FC (Demo)',
      maxUsers: 12,
      isActive: true,
      driveFolderId: 'mock-drive-folder-club-b',
      config: {
        clubName: { en: 'Pyramids FC (Demo)', ar: 'نادي بيراميدز (تجريبي)' },
        shortName: { en: 'PYR', ar: 'بيراميدز' },
        logoUrl: '/demo/logos/club-b.svg',
        logoDarkUrl: '/demo/logos/club-b.svg',
        theme: {
          accentColor: '#1D4ED8',
          accentHoverColor: '#1E40AF',
          accentForeground: '#FFFFFF',
        },
        defaults: {
          locale: 'en',
          colorMode: 'light',
          videoSeekPaddingSec: 5,
        },
        features: {
          boardroomEnabled: true,
          tacticalDrawingEnabled: true,
          pdfExportEnabled: true,
          aiInsightsEnabled: true,
        },
      },
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];

  const users: UserProfile[] = [
    {
      id: DEMO_ADMIN_ID,
      email: 'admin@raktech.sports',
      fullName: 'RakTech Admin (Demo)',
      role: 'ADMIN',
      clubId: null,
      isActive: true,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: DEMO_CLUB_A_TECH_ID,
      email: 'coach@alahly.demo',
      fullName: 'Tarek Hassan — Head Analyst (Demo)',
      role: 'TECH_STAFF',
      clubId: DEMO_CLUB_A_ID,
      isActive: true,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: DEMO_CLUB_A_BOARD_ID,
      email: 'president@alahly.demo',
      fullName: 'Mahmoud El-Khatib — Boardroom (Demo)',
      role: 'BOARDROOM',
      clubId: DEMO_CLUB_A_ID,
      isActive: true,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: DEMO_CLUB_A_DISABLED_ID,
      email: 'disabled@alahly.demo',
      fullName: 'Former Analyst (Disabled)',
      role: 'TECH_STAFF',
      clubId: DEMO_CLUB_A_ID,
      isActive: false,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: DEMO_CLUB_B_TECH_ID,
      email: 'analyst@pyramids.demo',
      fullName: 'Karim Adel — Performance Analyst (Demo)',
      role: 'TECH_STAFF',
      clubId: DEMO_CLUB_B_ID,
      isActive: true,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: DEMO_CLUB_B_BOARD_ID,
      email: 'director@pyramids.demo',
      fullName: 'Mamdouh Eid — Executive Director (Demo)',
      role: 'BOARDROOM',
      clubId: DEMO_CLUB_B_ID,
      isActive: true,
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];

  const players: Player[] = [
    ...buildClubADemoPlayers(DEMO_CLUB_A_ID, NOW),
    {
      id: '42222222-2222-4222-8222-111111111111',
      clubId: DEMO_CLUB_B_ID,
      fullName: 'Fiston Mayele (Demo)',
      shirtNumber: 9,
      position: 'ST',
      isActive: true,
      createdAt: NOW,
    },
  ];

  const matches: Match[] = [
    {
      id: DEMO_MATCH_A_R11_ID,
      clubId: DEMO_CLUB_A_ID,
      season: '2025/26',
      competition: 'Egyptian Premier League',
      round: 'Round 11',
      matchDate: '2025-12-21',
      opponentName: 'Ismaily SC (Demo)',
      isHome: true,
      fullTimeGoalsFor: 3,
      fullTimeGoalsAgainst: 1,
      halfTimeGoalsFor: 2,
      halfTimeGoalsAgainst: 0,
      status: 'published',
      publishedAt: NOW,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: DEMO_MATCH_A_R12_ID,
      clubId: DEMO_CLUB_A_ID,
      season: '2025/26',
      competition: 'Egyptian Premier League',
      round: 'Round 12',
      matchDate: '2025-12-28',
      opponentName: 'Al-Ittihad Alex (Demo)',
      isHome: false,
      fullTimeGoalsFor: 1,
      fullTimeGoalsAgainst: 1,
      halfTimeGoalsFor: 0,
      halfTimeGoalsAgainst: 1,
      status: 'published',
      publishedAt: NOW,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: DEMO_MATCH_A_R13_ID,
      clubId: DEMO_CLUB_A_ID,
      season: '2025/26',
      competition: 'Egyptian Premier League',
      round: 'Round 13',
      matchDate: '2026-01-04',
      opponentName: 'ENPPI SC (Demo)',
      isHome: true,
      fullTimeGoalsFor: 2,
      fullTimeGoalsAgainst: 1,
      halfTimeGoalsFor: 1,
      halfTimeGoalsAgainst: 1,
      status: 'published',
      publishedAt: NOW,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: DEMO_MATCH_A_PUBLISHED_ID,
      clubId: DEMO_CLUB_A_ID,
      season: '2025/26',
      competition: 'Egyptian Premier League',
      round: 'Round 14',
      matchDate: '2026-01-10',
      opponentName: 'Al-Masry SC (Demo)',
      isHome: true,
      fullTimeGoalsFor: 2,
      fullTimeGoalsAgainst: 0,
      halfTimeGoalsFor: 1,
      halfTimeGoalsAgainst: 0,
      status: 'published',
      publishedAt: NOW,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: DEMO_MATCH_A_DRAFT_ID,
      clubId: DEMO_CLUB_A_ID,
      season: '2025/26',
      competition: 'Egyptian Premier League',
      round: 'Round 15',
      matchDate: '2026-01-14',
      opponentName: 'Ceramica Cleopatra (Demo)',
      isHome: false,
      fullTimeGoalsFor: 1,
      fullTimeGoalsAgainst: 1,
      halfTimeGoalsFor: 0,
      halfTimeGoalsAgainst: 1,
      status: 'draft',
      publishedAt: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: DEMO_MATCH_B_PUBLISHED_ID,
      clubId: DEMO_CLUB_B_ID,
      season: '2025/26',
      competition: 'Egyptian Premier League',
      round: 'Round 14',
      matchDate: '2026-01-11',
      opponentName: 'Future FC (Demo)',
      isHome: true,
      fullTimeGoalsFor: 3,
      fullTimeGoalsAgainst: 1,
      halfTimeGoalsFor: 2,
      halfTimeGoalsAgainst: 0,
      status: 'published',
      publishedAt: NOW,
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];

  const matchVideos: MatchVideo[] = [
    {
      id: '51111111-1111-4111-8111-111111111111',
      matchId: DEMO_MATCH_A_PUBLISHED_ID,
      clubId: DEMO_CLUB_A_ID,
      driveFileId: 'mock-video-club-a-r14.mp4',
      firstHalfOffsetSec: 15,
      secondHalfOffsetSec: 2800,
      durationSec: 5600,
      createdAt: NOW,
    },
    {
      id: '52222222-2222-4222-8222-111111111111',
      matchId: DEMO_MATCH_B_PUBLISHED_ID,
      clubId: DEMO_CLUB_B_ID,
      driveFileId: 'mock-video-club-b-r14.mp4',
      firstHalfOffsetSec: 10,
      secondHalfOffsetSec: 2780,
      durationSec: 5540,
      createdAt: NOW,
    },
  ];

  const events: MatchEvent[] = [
    ...buildClubADemoEvents(DEMO_MATCH_A_R11_ID, DEMO_CLUB_A_ID).slice(0, 68),
    ...buildClubADemoEvents(DEMO_MATCH_A_R12_ID, DEMO_CLUB_A_ID).slice(0, 60),
    ...buildClubADemoEvents(DEMO_MATCH_A_R13_ID, DEMO_CLUB_A_ID).slice(0, 76),
    ...buildClubADemoEvents(DEMO_MATCH_A_PUBLISHED_ID, DEMO_CLUB_A_ID),
    {
      id: '62222222-2222-4222-8222-111111111111',
      matchId: DEMO_MATCH_B_PUBLISHED_ID,
      clubId: DEMO_CLUB_B_ID,
      playerId: '42222222-2222-4222-8222-111111111111',
      half: 1,
      minute: 18,
      second: 40,
      type: 'shot',
      result: 'goal',
      startX: 90,
      startY: 46,
      endX: 100,
      endY: 51,
      goalY: 51,
      goalZ: 0.8,
      xg: 0.41,
      xgot: 0.71,
      flags: { isSetPiece: false },
      raw: {},
    },
  ];

  const playerMatchStats: PlayerMatchStats[] = [
    ...buildClubADemoPlayerStats(DEMO_MATCH_A_PUBLISHED_ID, DEMO_CLUB_A_ID),
    {
      id: '72222222-2222-4222-8222-111111111111',
      matchId: DEMO_MATCH_B_PUBLISHED_ID,
      clubId: DEMO_CLUB_B_ID,
      playerId: '42222222-2222-4222-8222-111111111111',
      minutesPlayed: 84,
      passesAttempted: 28,
      passesCompleted: 22,
      progressivePasses: 2,
      keyPasses: 1,
      shots: 4,
      shotsOnTarget: 3,
      goals: 2,
      xg: 0.92,
      xgot: 1.25,
      duelsWon: 6,
      duelsTotal: 10,
      recoveries: 3,
      estimatedDistanceKm: 9.8,
    },
  ];

  const changeRequests: ChangeRequest[] = [
    {
      id: '81111111-1111-4111-8111-111111111111',
      clubId: DEMO_CLUB_A_ID,
      matchId: DEMO_MATCH_A_PUBLISHED_ID,
      requestedBy: DEMO_CLUB_A_TECH_ID,
      category: 'Event Correction',
      description: 'Minute 23 goal assist should be credited to #22 Emam Ashour.',
      status: 'open',
      adminNote: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];

  const validationReports = new Map<string, ValidationReport>([
    [
      DEMO_MATCH_A_DRAFT_ID,
      {
        canPublish: true,
        attackDirection: { firstHalf: 'L2R', secondHalf: 'R2L', valid: true },
        totals: {
          totalEvents: 42,
          matchedEvents: 42,
          unmatchedPlayers: [],
          goalsInEvents: 1,
          expectedGoalsFor: 1,
          sumPlayerPasses: 28,
          totalPassEvents: 28,
          totalsMatch: true,
        },
        errors: [],
        warnings: [],
      },
    ],
  ]);

  const annotations: Annotation[] = [
    {
      id: '91111111-1111-4111-8111-111111111111',
      matchId: DEMO_MATCH_A_PUBLISHED_ID,
      clubId: DEMO_CLUB_A_ID,
      userId: DEMO_CLUB_A_TECH_ID,
      title: 'Left Half-Space Overload (Demo)',
      payload: {
        shapes: [
          { id: 'z1', kind: 'zone', x: 64, y: 18, width: 20, height: 18, color: '#14B8A6' },
          { id: 'a1', kind: 'arrow', x1: 54, y1: 36, x2: 74, y2: 26, color: '#F59E0B' },
          { id: 't1', kind: 'text', x: 66, y: 15, text: 'Overload Zone', color: '#FFFFFF' },
        ],
      },
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];

  const aiInsights: AiInsight[] = [
    {
      id: '92111111-1111-4111-8111-111111111111',
      matchId: DEMO_MATCH_A_PUBLISHED_ID,
      clubId: DEMO_CLUB_A_ID,
      category: 'Shooting & xG',
      contentEn:
        'Against Al-Masry SC (Demo), the team generated 1.69 xG (2.57 xGOT) from 8 shots (5 on target), scoring 2 goals (+0.31 vs xG).',
      contentAr:
        'أمام Al-Masry SC (Demo)، صنع الفريق 1.69 xG و 2.57 xGOT من 8 تسديدات (5 على المرمى) وسجل 2 أهداف (+0.31 مقارنة بـ xG).',
      approved: true,
      approvedBy: DEMO_ADMIN_ID,
      approvedAt: NOW,
      createdAt: NOW,
    },
    {
      id: '92111111-1111-4111-8111-222222222222',
      matchId: DEMO_MATCH_A_PUBLISHED_ID,
      clubId: DEMO_CLUB_A_ID,
      category: 'Shape & Pressing (Pending Admin Approval)',
      contentEn:
        'Draft insight awaiting admin approval before becoming visible to club accounts.',
      contentAr: 'ملخص تحليلي بانتظار اعتماد الإدارة قبل عرضه للنادي.',
      approved: false,
      approvedBy: null,
      approvedAt: null,
      createdAt: NOW,
    },
  ];

  const passwords = new Map<string, string>();
  for (const user of users) {
    passwords.set(user.email.toLowerCase(), DEMO_PASSWORD);
  }

  return {
    clubs,
    users,
    players,
    matches,
    matchVideos,
    events,
    playerMatchStats,
    changeRequests,
    validationReports,
    annotations,
    aiInsights,
    passwords,
    files: new Map<string, string>(),
  };
}

export type MockDatabaseState = ReturnType<typeof createInitialMockState>;
