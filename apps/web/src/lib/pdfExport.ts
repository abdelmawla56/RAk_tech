import type { Club } from '@raktech/shared';

export interface PdfExportSection {
  title: string;
  columns: string[];
  rows: string[][];
}

export interface PdfExportOptions {
  reportTitle: string;
  subtitle: string;
  club: Club | null;
  locale: 'en' | 'ar';
  kpis: Array<{ label: string; value: string }>;
  sections: PdfExportSection[];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a print-ready PDF report containing ONLY two logos:
 * RakTech Sports + the logged-in club logo (never Sam or PATA branding).
 */
export function exportBrandedPdfReport(options: PdfExportOptions): void {
  const { reportTitle, subtitle, club, locale, kpis, sections } = options;
  const dir = locale === 'ar' ? 'rtl' : 'ltr';
  const accent = club?.config.theme.accentColor ?? '#0D9488';
  const clubName = club
    ? locale === 'ar'
      ? club.config.clubName.ar
      : club.config.clubName.en
    : 'RakTech Sports';
  const clubLogoUrl = club
    ? new URL(club.config.logoUrl, window.location.origin).href
    : '';

  const kpiHtml = kpis
    .map(
      (k) => `
      <div class="kpi">
        <div class="kpi-label">${escapeHtml(k.label)}</div>
        <div class="kpi-value">${escapeHtml(k.value)}</div>
      </div>`,
    )
    .join('');

  const sectionsHtml = sections
    .map(
      (s) => `
      <section class="section">
        <h2>${escapeHtml(s.title)}</h2>
        <table>
          <thead>
            <tr>${s.columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr>
          </thead>
          <tbody>
            ${s.rows
              .map(
                (row) =>
                  `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </section>`,
    )
    .join('');

  const html = `<!doctype html>
<html lang="${locale}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(reportTitle)} — ${escapeHtml(clubName)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: Inter, Cairo, system-ui, sans-serif; color: #0f172a; margin: 0; padding: 0; }
    .header { display: flex; align-items: center; justify-content: space-between; border-bottom: 3px solid ${accent}; padding-bottom: 12px; margin-bottom: 18px; }
    .brand { display: flex; align-items: center; gap: 10px; }
    .brand-name { font-size: 14px; font-weight: 700; }
    .club-logo { height: 38px; width: 38px; object-fit: contain; }
    h1 { font-size: 20px; margin: 0 0 4px 0; }
    .subtitle { font-size: 12px; color: #475569; margin: 0 0 16px 0; }
    .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 20px; }
    .kpi { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; }
    .kpi-label { font-size: 11px; color: #64748b; }
    .kpi-value { font-size: 18px; font-weight: 700; margin-top: 4px; color: ${accent}; }
    .section { margin-bottom: 18px; page-break-inside: avoid; }
    h2 { font-size: 14px; margin: 0 0 8px 0; border-inline-start: 3px solid ${accent}; padding-inline-start: 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: start; }
    th { background: #f8fafc; font-weight: 600; color: #334155; }
    .footer { margin-top: 20px; border-top: 1px solid #e2e8f0; padding-top: 8px; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <svg width="32" height="32" viewBox="0 0 36 36" fill="none">
        <rect width="36" height="36" rx="8" fill="#0F172A"/>
        <path d="M11 26V10H19.5C23 10 25.2 11.9 25.2 15C25.2 17.4 23.8 19.1 21.5 19.7L25.8 26H21.4L17.6 20.2H14.8V26H11ZM14.8 17.1H19.1C20.6 17.1 21.4 16.3 21.4 15.1C21.4 13.8 20.6 13.1 19.1 13.1H14.8V17.1Z" fill="#14B8A6"/>
      </svg>
      <div class="brand-name">RakTech Sports</div>
    </div>
    <div class="brand">
      <div class="brand-name">${escapeHtml(clubName)}</div>
      ${clubLogoUrl ? `<img class="club-logo" src="${clubLogoUrl}" alt="${escapeHtml(clubName)}" />` : ''}
    </div>
  </div>

  <h1>${escapeHtml(reportTitle)}</h1>
  <p class="subtitle">${escapeHtml(subtitle)}</p>

  <div class="kpis">${kpiHtml}</div>
  ${sectionsHtml}

  <div class="footer">
    <span>RakTech Sports · ${escapeHtml(clubName)}</span>
    <span>Generated ${new Date().toISOString().slice(0, 10)}</span>
  </div>
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 250);
    };
  </script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=960,height=720');
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
