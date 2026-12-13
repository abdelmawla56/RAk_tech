/**
 * PLACEHOLDER CSV COLUMN MAPPING
 *
 * IMPORTANT: Do NOT invent real vendor column names elsewhere in the codebase.
 * All CSV column mappings for `events.csv` and `metadata.csv` MUST live exclusively
 * in this file and be updated once real sample CSV files arrive from RakTech Sports.
 */

export const CSV_MAPPING_STATUS = 'PLACEHOLDER_AWAITING_REAL_SAMPLES' as const;

export const EVENTS_CSV_COLUMNS = {
  matchId: 'match_id',
  playerName: 'player_name',
  shirtNumber: 'shirt_number',
  half: 'half',
  minute: 'minute',
  second: 'second',
  eventType: 'event_type',
  result: 'result',
  startX: 'start_x',
  startY: 'start_y',
  endX: 'end_x',
  endY: 'end_y',
  goalY: 'goal_y',
  goalZ: 'goal_z',
  xg: 'xg',
  xgot: 'xgot',
  isProgressive: 'is_progressive',
  isKeyPass: 'is_key_pass',
  isSetPiece: 'is_set_piece',
} as const;

export const METADATA_CSV_COLUMNS = {
  clubName: 'club_name',
  matchDate: 'match_date',
  season: 'season',
  competition: 'competition',
  round: 'round',
  opponentName: 'opponent_name',
  venue: 'venue',
  fullTimeScore: 'full_time_score',
  halfTimeScore: 'half_time_score',
  firstHalfAttackDirection: 'first_half_attack_direction',
  secondHalfAttackDirection: 'second_half_attack_direction',
} as const;

export type EventsCsvColumnMap = typeof EVENTS_CSV_COLUMNS;
export type MetadataCsvColumnMap = typeof METADATA_CSV_COLUMNS;
