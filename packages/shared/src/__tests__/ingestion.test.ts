import { describe, expect, it } from 'vitest';
import {
  DEMO_EVENTS_CSV,
  DEMO_METADATA_CSV,
  normalizePlayerName,
  parseAndValidateMatchUpload,
  parseCsv,
  type Player,
} from '../index.js';

const DEMO_SQUAD: Player[] = [
  {
    id: '41111111-1111-4111-8111-111111111111',
    clubId: '11111111-1111-4111-8111-111111111111',
    fullName: 'Emam Ashour (Demo)',
    shirtNumber: 22,
    position: 'CM',
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: '41111111-1111-4111-8111-222222222222',
    clubId: '11111111-1111-4111-8111-111111111111',
    fullName: 'Wessam Abou Ali (Demo)',
    shirtNumber: 9,
    position: 'ST',
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

const BASE_INPUT = {
  clubId: '11111111-1111-4111-8111-111111111111',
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
  driveFileId: 'drive-file-123',
  firstHalfOffsetSec: 15,
  secondHalfOffsetSec: 2800,
  eventsStoragePath: 'mock/events.csv',
  metadataStoragePath: 'mock/metadata.csv',
};

describe('CSV ingestion & pre-publish validation', () => {
  it('parses CSV rows with headers', () => {
    const rows = parseCsv('a,b\n1,"hello, world"\n');
    expect(rows).toEqual([{ a: '1', b: 'hello, world' }]);
  });

  it('normalizes player names against squad list', () => {
    expect(normalizePlayerName('Emam Ashour (Demo)')).toBe('emam ashour');
    expect(normalizePlayerName('  EMAM   Ashour ')).toBe('emam ashour');
  });

  it('validates the labelled demo CSV fixture cleanly with canPublish=true', () => {
    const result = parseAndValidateMatchUpload({
      input: BASE_INPUT,
      metadataCsvText: DEMO_METADATA_CSV,
      eventsCsvText: DEMO_EVENTS_CSV,
      squad: DEMO_SQUAD,
    });

    expect(result.report.canPublish).toBe(true);
    expect(result.report.errors).toEqual([]);
    expect(result.report.attackDirection).toEqual({
      firstHalf: 'L2R',
      secondHalf: 'R2L',
      valid: true,
    });
    expect(result.report.totals.totalsMatch).toBe(true);
    expect(result.report.totals.unmatchedPlayers).toEqual([]);
    expect(result.events.length).toBe(5);
    expect(result.playerStats.length).toBe(2);
  });

  it('flags impossible values, missing attack direction, and unmatched players', () => {
    const badMetadata = 'club_name,first_half_attack_direction,second_half_attack_direction\nClub,,L2R';
    const badEvents =
      'match_id,player_name,shirt_number,half,minute,second,event_type,result,start_x,start_y,xg\n' +
      'm1,Unknown Striker,77,1,20,10,shot,goal,150,50,1.4';

    const result = parseAndValidateMatchUpload({
      input: { ...BASE_INPUT, halfTimeGoalsFor: 3, fullTimeGoalsFor: 2 },
      metadataCsvText: badMetadata,
      eventsCsvText: badEvents,
      squad: DEMO_SQUAD,
    });

    expect(result.report.canPublish).toBe(false);
    const errorCodes = result.report.errors.map((e) => e.code);
    expect(errorCodes).toContain('HT_EXCEEDS_FT_FOR');
    expect(errorCodes).toContain('MISSING_FIRST_HALF_DIRECTION');
    expect(errorCodes).toContain('COORDINATE_OUT_OF_RANGE');
    expect(errorCodes).toContain('INVALID_XG');
    expect(result.report.totals.unmatchedPlayers).toContain('Unknown Striker (#77)');
  });
});
