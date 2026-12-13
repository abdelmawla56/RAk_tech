import { EVENTS_CSV_COLUMNS, METADATA_CSV_COLUMNS } from './csvMapping.js';
import type { MatchEvent, Player, PlayerMatchStats } from './schemas.js';
import type { MatchIngestInput, ValidationIssue, ValidationReport } from './adminSchemas.js';

/**
 * Lightweight RFC-4180 CSV parser returning array of header-keyed row objects.
 */
export function parseCsv(text: string): Array<Record<string, string>> {
  const cleaned = text.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i]!;
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField.trim());
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField.trim());
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  currentRow.push(currentField.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  if (rows.length < 2) return [];
  const headers = rows[0]!.map((h) => h.trim());
  const out: Array<Record<string, string>> = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r]!;
    if (row.every((c) => c === '')) continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const header = headers[c];
      if (header) {
        obj[header] = row[c] ?? '';
      }
    }
    out.push(obj);
  }

  return out;
}

/**
 * Normalizes player names for reliable matching against the club's squad list.
 */
export function normalizePlayerName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\(demo\)/gi, '')
    .replace(/[^a-zA-Z0-9\u0600-\u06FF\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function matchPlayerToSquad(
  rawName: string,
  rawShirtNumber: number | null,
  squad: ReadonlyArray<Player>,
): Player | null {
  const norm = normalizePlayerName(rawName);
  if (norm) {
    const byName = squad.find((p) => normalizePlayerName(p.fullName) === norm);
    if (byName) return byName;
  }
  if (rawShirtNumber !== null && Number.isFinite(rawShirtNumber)) {
    const byNumber = squad.find((p) => p.shirtNumber === rawShirtNumber);
    if (byNumber) return byNumber;
  }
  return null;
}

function parseOptionalNumber(raw: string | undefined): number | null {
  if (raw === undefined || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : Number.NaN;
}

function parseBool(raw: string | undefined): boolean {
  if (!raw) return false;
  const v = raw.trim().toLowerCase();
  return v === 'true' || v === '1' || v === 'yes';
}

export interface ParsedMatchIngestion {
  events: Array<Omit<MatchEvent, 'id' | 'matchId' | 'clubId'>>;
  playerStats: Array<Omit<PlayerMatchStats, 'id' | 'matchId' | 'clubId'>>;
  report: ValidationReport;
}

/**
 * Parses `metadata.csv` and `events.csv` using the single placeholder mapping file
 * (`csvMapping.ts`), normalizes players against the club's squad, computes per-player
 * totals, and produces a pre-publish ValidationReport.
 */
export function parseAndValidateMatchUpload(params: {
  input: MatchIngestInput;
  metadataCsvText: string;
  eventsCsvText: string;
  squad: ReadonlyArray<Player>;
}): ParsedMatchIngestion {
  const { input, metadataCsvText, eventsCsvText, squad } = params;
  const issues: ValidationIssue[] = [];

  // 1. Score & timing sanity checks
  if (input.halfTimeGoalsFor > input.fullTimeGoalsFor) {
    issues.push({
      code: 'HT_EXCEEDS_FT_FOR',
      severity: 'error',
      category: 'impossible_values',
      message: `Half-time goals for (${input.halfTimeGoalsFor}) cannot exceed full-time goals for (${input.fullTimeGoalsFor}).`,
    });
  }
  if (input.halfTimeGoalsAgainst > input.fullTimeGoalsAgainst) {
    issues.push({
      code: 'HT_EXCEEDS_FT_AGAINST',
      severity: 'error',
      category: 'impossible_values',
      message: `Half-time goals against (${input.halfTimeGoalsAgainst}) cannot exceed full-time goals against (${input.fullTimeGoalsAgainst}).`,
    });
  }
  if (input.secondHalfOffsetSec < input.firstHalfOffsetSec) {
    issues.push({
      code: 'INVALID_VIDEO_OFFSETS',
      severity: 'error',
      category: 'impossible_values',
      message: 'Second half video offset cannot be earlier than first half offset.',
    });
  }

  // 2. Parse metadata.csv & check attack directions per half
  const metaRows = parseCsv(metadataCsvText);
  const metaRow = metaRows[0];
  const validDirections = new Set(['L2R', 'R2L', 'LEFT_TO_RIGHT', 'RIGHT_TO_LEFT']);

  const firstHalfDir = metaRow?.[METADATA_CSV_COLUMNS.firstHalfAttackDirection]?.toUpperCase() || null;
  const secondHalfDir =
    metaRow?.[METADATA_CSV_COLUMNS.secondHalfAttackDirection]?.toUpperCase() || null;

  let attackDirectionValid = true;
  if (!firstHalfDir || !validDirections.has(firstHalfDir)) {
    attackDirectionValid = false;
    issues.push({
      code: 'MISSING_FIRST_HALF_DIRECTION',
      severity: 'error',
      category: 'attack_direction',
      message: `First half attack direction is missing or invalid in metadata.csv (expected L2R or R2L).`,
    });
  }
  if (!secondHalfDir || !validDirections.has(secondHalfDir)) {
    attackDirectionValid = false;
    issues.push({
      code: 'MISSING_SECOND_HALF_DIRECTION',
      severity: 'error',
      category: 'attack_direction',
      message: `Second half attack direction is missing or invalid in metadata.csv (expected L2R or R2L).`,
    });
  }
  if (attackDirectionValid && firstHalfDir === secondHalfDir) {
    issues.push({
      code: 'SAME_ATTACK_DIRECTION_BOTH_HALVES',
      severity: 'warning',
      category: 'attack_direction',
      message: `Both halves list the same attack direction (${firstHalfDir}). Verify if coordinates are already normalized.`,
    });
  }

  // 3. Parse events.csv, normalize players, check impossible values
  const eventRows = parseCsv(eventsCsvText);
  if (eventRows.length === 0) {
    issues.push({
      code: 'EMPTY_EVENTS_CSV',
      severity: 'error',
      category: 'required_fields',
      message: 'events.csv contains no event rows.',
    });
  }

  const parsedEvents: Array<Omit<MatchEvent, 'id' | 'matchId' | 'clubId'>> = [];
  const unmatchedSet = new Set<string>();
  let matchedEvents = 0;
  let goalsInEvents = 0;
  let totalPassEvents = 0;

  const statsMap = new Map<string, Omit<PlayerMatchStats, 'id' | 'matchId' | 'clubId'>>();

  const getOrInitStats = (playerId: string) => {
    let entry = statsMap.get(playerId);
    if (!entry) {
      entry = {
        playerId,
        minutesPlayed: 90,
        passesAttempted: 0,
        passesCompleted: 0,
        progressivePasses: 0,
        keyPasses: 0,
        shots: 0,
        shotsOnTarget: 0,
        goals: 0,
        xg: 0,
        xgot: 0,
        duelsWon: 0,
        duelsTotal: 0,
        recoveries: 0,
        estimatedDistanceKm: 0,
      };
      statsMap.set(playerId, entry);
    }
    return entry;
  };

  eventRows.forEach((row, index) => {
    const rowNumber = index + 2; // 1-based including header
    const rawName = row[EVENTS_CSV_COLUMNS.playerName] ?? '';
    const rawShirt = parseOptionalNumber(row[EVENTS_CSV_COLUMNS.shirtNumber]);
    const halfNum = parseOptionalNumber(row[EVENTS_CSV_COLUMNS.half]);
    const minuteNum = parseOptionalNumber(row[EVENTS_CSV_COLUMNS.minute]);
    const secondNum = parseOptionalNumber(row[EVENTS_CSV_COLUMNS.second]);
    const eventType = (row[EVENTS_CSV_COLUMNS.eventType] ?? '').trim().toLowerCase();
    const result = (row[EVENTS_CSV_COLUMNS.result] ?? '').trim().toLowerCase() || null;

    const startX = parseOptionalNumber(row[EVENTS_CSV_COLUMNS.startX]);
    const startY = parseOptionalNumber(row[EVENTS_CSV_COLUMNS.startY]);
    const endX = parseOptionalNumber(row[EVENTS_CSV_COLUMNS.endX]);
    const endY = parseOptionalNumber(row[EVENTS_CSV_COLUMNS.endY]);
    const goalY = parseOptionalNumber(row[EVENTS_CSV_COLUMNS.goalY]);
    const goalZ = parseOptionalNumber(row[EVENTS_CSV_COLUMNS.goalZ]);
    const xg = parseOptionalNumber(row[EVENTS_CSV_COLUMNS.xg]);
    const xgot = parseOptionalNumber(row[EVENTS_CSV_COLUMNS.xgot]);

    // Impossible value checks
    if (halfNum === null || ![1, 2, 3, 4].includes(halfNum)) {
      issues.push({
        code: 'INVALID_HALF',
        severity: 'error',
        category: 'impossible_values',
        rowNumber,
        message: `Row ${rowNumber}: invalid half value "${row[EVENTS_CSV_COLUMNS.half] ?? ''}".`,
      });
    }
    if (minuteNum === null || Number.isNaN(minuteNum) || minuteNum < 0 || minuteNum > 150) {
      issues.push({
        code: 'INVALID_MINUTE',
        severity: 'error',
        category: 'impossible_values',
        rowNumber,
        message: `Row ${rowNumber}: minute out of range (0..150).`,
      });
    }
    if (secondNum === null || Number.isNaN(secondNum) || secondNum < 0 || secondNum > 59) {
      issues.push({
        code: 'INVALID_SECOND',
        severity: 'error',
        category: 'impossible_values',
        rowNumber,
        message: `Row ${rowNumber}: second out of range (0..59).`,
      });
    }
    for (const [label, val] of [
      ['start_x', startX],
      ['start_y', startY],
      ['end_x', endX],
      ['end_y', endY],
    ] as const) {
      if (val !== null && (Number.isNaN(val) || val < 0 || val > 100)) {
        issues.push({
          code: 'COORDINATE_OUT_OF_RANGE',
          severity: 'error',
          category: 'impossible_values',
          rowNumber,
          message: `Row ${rowNumber}: ${label} (${val}) must be between 0 and 100.`,
        });
      }
    }
    if (xg !== null && (Number.isNaN(xg) || xg < 0 || xg > 1)) {
      issues.push({
        code: 'INVALID_XG',
        severity: 'error',
        category: 'impossible_values',
        rowNumber,
        message: `Row ${rowNumber}: xG (${xg}) must be between 0 and 1.`,
      });
    }
    if (xgot !== null && (Number.isNaN(xgot) || xgot < 0 || xgot > 1)) {
      issues.push({
        code: 'INVALID_XGOT',
        severity: 'error',
        category: 'impossible_values',
        rowNumber,
        message: `Row ${rowNumber}: xGOT (${xgot}) must be between 0 and 1.`,
      });
    }

    const matchedPlayer = matchPlayerToSquad(
      rawName,
      rawShirt !== null && !Number.isNaN(rawShirt) ? rawShirt : null,
      squad,
    );

    if (matchedPlayer) {
      matchedEvents++;
    } else if (rawName) {
      unmatchedSet.add(rawShirt ? `${rawName} (#${rawShirt})` : rawName);
    }

    const flags: Record<string, boolean> = {
      isProgressive: parseBool(row[EVENTS_CSV_COLUMNS.isProgressive]),
      isKeyPass: parseBool(row[EVENTS_CSV_COLUMNS.isKeyPass]),
      isSetPiece: parseBool(row[EVENTS_CSV_COLUMNS.isSetPiece]),
    };

    if (eventType === 'shot' && result === 'goal') {
      goalsInEvents++;
    }
    if (eventType === 'pass') {
      totalPassEvents++;
    }

    if (matchedPlayer) {
      const st = getOrInitStats(matchedPlayer.id);
      if (eventType === 'pass') {
        st.passesAttempted += 1;
        if (result === 'complete' || result === 'success') st.passesCompleted += 1;
        if (flags.isProgressive) st.progressivePasses += 1;
        if (flags.isKeyPass) st.keyPasses += 1;
      } else if (eventType === 'shot') {
        st.shots += 1;
        if (result === 'goal' || result === 'saved' || result === 'on_target') {
          st.shotsOnTarget += 1;
        }
        if (result === 'goal') st.goals += 1;
        if (xg !== null && !Number.isNaN(xg)) st.xg = Math.round((st.xg + xg) * 1000) / 1000;
        if (xgot !== null && !Number.isNaN(xgot)) {
          st.xgot = Math.round((st.xgot + xgot) * 1000) / 1000;
        }
      } else if (eventType === 'duel') {
        st.duelsTotal += 1;
        if (result === 'won' || result === 'success') st.duelsWon += 1;
      } else if (eventType === 'recovery') {
        st.recoveries += 1;
      }
    }

    parsedEvents.push({
      playerId: matchedPlayer?.id ?? null,
      half: (halfNum && [1, 2, 3, 4].includes(halfNum) ? halfNum : 1) as 1 | 2 | 3 | 4,
      minute: minuteNum !== null && !Number.isNaN(minuteNum) ? Math.max(0, Math.floor(minuteNum)) : 0,
      second: secondNum !== null && !Number.isNaN(secondNum) ? Math.max(0, Math.floor(secondNum)) : 0,
      type: eventType || 'unknown',
      result,
      startX: startX !== null && !Number.isNaN(startX) ? startX : null,
      startY: startY !== null && !Number.isNaN(startY) ? startY : null,
      endX: endX !== null && !Number.isNaN(endX) ? endX : null,
      endY: endY !== null && !Number.isNaN(endY) ? endY : null,
      goalY: goalY !== null && !Number.isNaN(goalY) ? goalY : null,
      goalZ: goalZ !== null && !Number.isNaN(goalZ) ? goalZ : null,
      xg: xg !== null && !Number.isNaN(xg) ? xg : null,
      xgot: xgot !== null && !Number.isNaN(xgot) ? xgot : null,
      flags,
      raw: row,
    });
  });

  // 4. Unmatched players check
  const unmatchedPlayers = Array.from(unmatchedSet);
  if (unmatchedPlayers.length > 0) {
    issues.push({
      code: 'UNMATCHED_PLAYERS',
      severity: 'warning',
      category: 'unmatched_players',
      message: `${unmatchedPlayers.length} player(s) in events.csv could not be matched to the club squad: ${unmatchedPlayers.join(', ')}.`,
    });
  }

  // 5. Totals consistency check across sections
  const playerStats = Array.from(statsMap.values());
  const sumPlayerPasses = playerStats.reduce((acc, s) => acc + s.passesAttempted, 0);
  const goalsMatch = goalsInEvents === input.fullTimeGoalsFor;
  const passesMatch = sumPlayerPasses === totalPassEvents;

  if (!goalsMatch) {
    issues.push({
      code: 'GOALS_TOTAL_MISMATCH',
      severity: 'warning',
      category: 'totals_consistency',
      message: `Goal events in events.csv (${goalsInEvents}) do not match Full-Time Goals For (${input.fullTimeGoalsFor}).`,
    });
  }
  if (!passesMatch && unmatchedPlayers.length === 0) {
    issues.push({
      code: 'PASSES_TOTAL_MISMATCH',
      severity: 'error',
      category: 'totals_consistency',
      message: `Sum of player passes (${sumPlayerPasses}) does not match total pass events (${totalPassEvents}).`,
    });
  }

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');

  const report: ValidationReport = {
    canPublish: errors.length === 0,
    attackDirection: {
      firstHalf: firstHalfDir,
      secondHalf: secondHalfDir,
      valid: attackDirectionValid,
    },
    totals: {
      totalEvents: parsedEvents.length,
      matchedEvents,
      unmatchedPlayers,
      goalsInEvents,
      expectedGoalsFor: input.fullTimeGoalsFor,
      sumPlayerPasses,
      totalPassEvents,
      totalsMatch: goalsMatch && passesMatch,
    },
    errors,
    warnings,
  };

  return { events: parsedEvents, playerStats, report };
}

/**
 * Small labelled demo CSV fixtures using placeholder column names from `csvMapping.ts`.
 */
export const DEMO_METADATA_CSV = [
  [
    METADATA_CSV_COLUMNS.clubName,
    METADATA_CSV_COLUMNS.matchDate,
    METADATA_CSV_COLUMNS.season,
    METADATA_CSV_COLUMNS.competition,
    METADATA_CSV_COLUMNS.round,
    METADATA_CSV_COLUMNS.opponentName,
    METADATA_CSV_COLUMNS.venue,
    METADATA_CSV_COLUMNS.fullTimeScore,
    METADATA_CSV_COLUMNS.halfTimeScore,
    METADATA_CSV_COLUMNS.firstHalfAttackDirection,
    METADATA_CSV_COLUMNS.secondHalfAttackDirection,
  ].join(','),
  'Al-Ahly SC (Demo),2026-01-20,2025/26,Egyptian Premier League,Round 16,Smouha SC (Demo),Home,2-0,1-0,L2R,R2L',
].join('\n');

export const DEMO_EVENTS_CSV = [
  [
    EVENTS_CSV_COLUMNS.matchId,
    EVENTS_CSV_COLUMNS.playerName,
    EVENTS_CSV_COLUMNS.shirtNumber,
    EVENTS_CSV_COLUMNS.half,
    EVENTS_CSV_COLUMNS.minute,
    EVENTS_CSV_COLUMNS.second,
    EVENTS_CSV_COLUMNS.eventType,
    EVENTS_CSV_COLUMNS.result,
    EVENTS_CSV_COLUMNS.startX,
    EVENTS_CSV_COLUMNS.startY,
    EVENTS_CSV_COLUMNS.endX,
    EVENTS_CSV_COLUMNS.endY,
    EVENTS_CSV_COLUMNS.goalY,
    EVENTS_CSV_COLUMNS.goalZ,
    EVENTS_CSV_COLUMNS.xg,
    EVENTS_CSV_COLUMNS.xgot,
    EVENTS_CSV_COLUMNS.isProgressive,
    EVENTS_CSV_COLUMNS.isKeyPass,
    EVENTS_CSV_COLUMNS.isSetPiece,
  ].join(','),
  'demo-r16,Emam Ashour,22,1,12,15,pass,complete,45,50,72,42,,,,,true,true,false',
  'demo-r16,Wessam Abou Ali,9,1,24,10,shot,goal,88,48,100,51,51,0.5,0.36,0.68,false,false,false',
  'demo-r16,Emam Ashour,22,1,39,40,recovery,success,62,38,,,,,,,,false,false,false',
  'demo-r16,Emam Ashour,22,2,58,22,pass,complete,52,55,80,48,,,,,true,true,false',
  'demo-r16,Wessam Abou Ali,9,2,67,5,shot,goal,91,52,100,49,49,0.7,0.44,0.79,false,false,false',
].join('\n');
