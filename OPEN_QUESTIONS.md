# Open Questions & Assumptions

Items marked as unknown or awaiting external assets are recorded here using the simplest reversible default.

1. **Missing `docs/SRS.md` and `docs/mockup.pdf`**:
   - Referenced in `ANTIGRAVITY_PROMPT.md` line 3, but not present in the repository yet.
   - *Current assumption*: Phase 1 is built from `ANTIGRAVITY_PROMPT.md` specifications. Once `docs/SRS.md` and `docs/mockup.pdf` are added, any visual or requirement deltas will be reconciled.

2. **Missing `docs/club.config.json` template**:
   - Created a clean, schema-validated `docs/club.config.json` in `docs/` covering bilingual club names, light/dark logos, single club accent color, default locale/theme/video padding, and feature toggles.

3. **CSV Column Names (`events.csv` and `metadata.csv`)**:
   - Real sample CSV files have not arrived yet.
   - *Current assumption*: All CSV column names live in one placeholder mapping file (`packages/shared/src/csvMapping.ts`), clearly marked as placeholder until real samples arrive.

4. **Pitch Coordinate System**:
   - *Current assumption*: Standardized normalized `0..100` (width/length) pitch coordinates (always attacking left-to-right), with normalization helpers ready to adapt once real CSV coordinate ranges (e.g., 0–100, 0–120x80, or meters) are confirmed.

5. **GitHub Push Credentials**:
   - Will verify `git push` to `https://github.com/abdelmawla56/RAk_tech.git` at the end of Phase 1.
