// Kreslí týdenní report na plátno (1080 × 1350, na výšku, aby se dobře četl v telefonu trenéra).
// Na obrázku je jen to, co rodič vybral: jméno nebo přezdívka (volitelně) a součty za týden. Žádné fotky ani interní údaje.
import { fmtDuration, fmtWeek, fmtDelta, DAY_LABELS } from '../domain/report.js';

export const REPORT_W = 1080;
export const REPORT_H = 1350;
const FONT = "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const C = { bg0: '#07130E', bg1: '#0C2A1D', card: 'rgba(255,255,255,.06)', line: 'rgba(255,255,255,.14)', text: '#FFFFFF', mute: '#9FB3A8', acc: '#F5C518' };

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
/** Text zkrácený na šířku (s výpustkou). */
function fit(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}
/** Text zalomený na řádky; vrací y za posledním řádkem. */
function wrap(ctx, text, x, y, max, lh) {
  let line = '';
  for (const w of text.split(' ')) {
    const next = line ? `${line} ${w}` : w;
    if (line && ctx.measureText(next).width > max) { ctx.fillText(line, x, y); y += lh; line = w; } else line = next;
  }
  if (line) { ctx.fillText(line, x, y); y += lh; }
  return y;
}

export function drawReport(canvas, r, label = '') {
  canvas.width = REPORT_W; canvas.height = REPORT_H;
  const ctx = canvas.getContext('2d');
  const M = 72; const W = REPORT_W - 2 * M;
  const g = ctx.createLinearGradient(0, 0, 0, REPORT_H); g.addColorStop(0, C.bg1); g.addColorStop(1, C.bg0);
  ctx.fillStyle = g; ctx.fillRect(0, 0, REPORT_W, REPORT_H);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  const font = (px, weight = 600) => { ctx.font = `${weight} ${px}px ${FONT}`; };

  // ---- hlavička ----
  let y = 118;
  font(26, 700); ctx.fillStyle = C.acc; ctx.fillText('TÝDENNÍ REPORT · TRÉNINK S MÍČEM DOMA', M, y);
  y += 84;
  font(72, 800); ctx.fillStyle = C.text; ctx.fillText(fit(ctx, label || 'Hráč', W), M, y);
  y += 56;
  font(34, 600); ctx.fillStyle = C.mute; ctx.fillText(fmtWeek(r), M, y);

  // ---- čtyři čísla ----
  y += 56;
  const tiles = [
    [`${r.activeDays} / 7`, 'aktivní dny'],
    [String(r.sessions), r.sessions === 1 ? 'trénink' : r.sessions >= 2 && r.sessions <= 4 ? 'tréninky' : 'tréninků'],
    [fmtDuration(r.seconds), 'čas cviků'],
    [String(r.drillsTotal), `cviků · ${r.drillsDistinct} různých`],
  ];
  const gap = 20; const tw = (W - gap) / 2; const th = 148;
  tiles.forEach(([big, small], i) => {
    const x = M + (i % 2) * (tw + gap); const ty = y + Math.floor(i / 2) * (th + gap);
    rr(ctx, x, ty, tw, th, 28); ctx.fillStyle = C.card; ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke();
    font(68, 800); ctx.fillStyle = C.text; ctx.fillText(fit(ctx, big, tw - 56), x + 28, ty + 84);
    font(28, 600); ctx.fillStyle = C.mute; ctx.fillText(fit(ctx, small, tw - 56), x + 28, ty + 124);
  });
  y += 2 * th + gap + 56;

  // ---- dny v týdnu ----
  font(26, 700); ctx.fillStyle = C.acc; ctx.fillText('DNY V TÝDNU', M, y);
  y += 24;
  const chartH = 150; const colW = W / 7; const maxSec = Math.max(1, ...r.days.map((d) => d.seconds));
  r.days.forEach((d, i) => {
    const cx = M + i * colW + colW / 2; const bw = colW * 0.52;
    const bh = d.seconds ? Math.max(14, (d.seconds / maxSec) * (chartH - 44)) : 6;
    rr(ctx, cx - bw / 2, y + chartH - bh, bw, bh, Math.min(12, bh / 2)); ctx.fillStyle = d.seconds ? C.acc : C.line; ctx.fill();
    ctx.textAlign = 'center';
    if (d.seconds) { font(22, 700); ctx.fillStyle = C.text; ctx.fillText(fmtDuration(d.seconds), cx, y + chartH - bh - 12); }
    font(26, 700); ctx.fillStyle = d.sessions ? C.text : C.mute; ctx.fillText(DAY_LABELS[i], cx, y + chartH + 38);
    font(22, 500); ctx.fillStyle = C.mute; ctx.fillText(`${new Date(d.date).getDate()}.`, cx, y + chartH + 66);
    ctx.textAlign = 'left';
  });
  y += chartH + 118;

  // ---- nejčastější cviky ----
  font(26, 700); ctx.fillStyle = C.acc; ctx.fillText('NEJČASTĚJŠÍ CVIKY', M, y);
  y += 48;
  if (!r.top.length) { font(32, 600); ctx.fillStyle = C.mute; ctx.fillText('Tento týden bez tréninku.', M, y); y += 44; }
  r.top.slice(0, 3).forEach((t) => { // víc se na stránku nevejde
    font(32, 600); ctx.fillStyle = C.text; ctx.fillText(fit(ctx, t.name, W - 130), M, y);
    ctx.textAlign = 'right'; font(32, 800); ctx.fillStyle = C.acc; ctx.fillText(`${t.count}×`, M + W, y); ctx.textAlign = 'left';
    y += 44;
  });

  // ---- srovnání a poznámka ----
  y = 1150; // pevné místo: nad ním nejvýš tři cviky, pod ním srovnání a poznámka
  ctx.fillStyle = C.line; ctx.fillRect(M, y, W, 2);
  font(30, 700); ctx.fillStyle = C.text; ctx.fillText(fit(ctx, fmtDelta(r), W), M, y + 46);
  if (r.aborted) { font(24, 600); ctx.fillStyle = C.mute; ctx.fillText(fit(ctx, `Předčasně ukončené tréninky: ${r.aborted} (počítají se jen dokončené cviky).`, W), M, y + 84); }
  font(22, 500); ctx.fillStyle = C.mute;
  wrap(ctx, 'Čas je součet délek cviků dokončených v aplikaci Tréninková podložka. Aplikace neměří skutečný pohyb.', M, REPORT_H - 66, W, 30);
  return canvas;
}
