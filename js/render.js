// Drawing engine: turns photos + template + details into a finished post on a canvas.
// Everything is drawn in output pixels, so the preview is exactly what gets downloaded.
//
// Every template shares the TEAK layout: club badge and two-line headline at the top,
// a gold-framed photo window, template-specific info below it, and the season footer.

// Output sizes. safeTop/safeBottom keep text and logos clear of Instagram's Story UI.
// `s` scales element sizes for that format.
export const FORMATS = {
  feed:   { id: 'feed',   label: 'Feed',   ratio: '4:5',  w: 1080, h: 1350, safeTop: 0,   safeBottom: 0,   s: 1 },
  story:  { id: 'story',  label: 'Story',  ratio: '9:16', w: 1080, h: 1920, safeTop: 250, safeBottom: 250, s: 1 },
};

import { drawHero } from './hero.js';

export const MAX_ZOOM = 5;
const SPONSOR_ROW = 100;   // height of the "PRESENTING SPONSOR [logo]" row
const RIBBON = 150;        // height of name/score ribbons
const STREAM_ROW = 104;    // height of the stream banners
const STICKER_ROW = 180;   // Story stream bar: tall enough to hold an Instagram link sticker
const LINE = 50;           // a single line of text in place of the sponsor row

// ---------- Templates ----------
// photos: 'one' (one post per photo), 'multi' (collage of several), 'optional', or 'none'.
// fields: which detail inputs the app shows.
// info(d): height (unscaled) of the area under the photo window. The sponsor is always
// optional: d.hasSponsor is false when "No sponsor" is picked, and the row is left out.

export const TEMPLATES = {
  'game-day': {
    compact: true,
    name: 'Game Day Result',
    desc: 'Score ribbons, date and optional sponsor',
    photos: 'one',
    fields: ['date', 'opponent', 'score'],
    info: (d) => RIBBON + 26 + (d.hasSponsor ? SPONSOR_ROW : LINE),
    draw(ctx, L, o, box) {
      const d = o.data, gap = 30 * L.s;
      const w = (box.w - gap) / 2;
      ribbon(ctx, L, box.x, box.y, w, RIBBON * L.s, 'green', o.brand.clubShortName, d.ourScore || '–', 74);
      ribbon(ctx, L, box.x + w + gap, box.y, w, RIBBON * L.s, 'green', d.opponent || 'OPPONENT', d.theirScore || '–', 74);
      sponsorRow(ctx, L, o, box.y + (RIBBON + 26) * L.s, d.dateLabel);  // falls back to just the date
    },
  },

  'highlight': {
    compact: true,
    name: 'Player / Moment Highlight',
    desc: 'Your headline (e.g. "Big save!") over a big photo',
    photos: 'one', headline: { label: 'Headline', placeholder: 'e.g. Big save!' },
    fields: ['headline', 'subtext', 'date', 'opponent'],
    info: (d) => (d.hasSponsor ? SPONSOR_ROW : subLine(d) ? LINE : 0),
    draw(ctx, L, o, box) {
      sponsorRow(ctx, L, o, box.y, subLine(o.data));
    },
  },

  'collage': {
    compact: true,
    name: 'Photo Collage',
    desc: '2–4 photos in one post. Mixes portrait and landscape',
    photos: 'multi', headline: { label: 'Headline', placeholder: 'e.g. Game day' },
    fields: ['collageCount', 'headline', 'subtext', 'date', 'opponent'],
    info: (d) => (d.hasSponsor ? SPONSOR_ROW : subLine(d) ? LINE : 0),
    draw(ctx, L, o, box) {
      sponsorRow(ctx, L, o, box.y, subLine(o.data));
    },
  },

  'meet-team': {
    compact: true,
    name: 'Meet the Team / Coaches',
    desc: 'Photo with up to 3 name ribbons',
    photos: 'one', headline: { label: 'Headline', placeholder: 'e.g. Meet the coaches' },
    fields: ['headline', 'people', 'date'],
    info: (d) => RIBBON + (d.hasSponsor ? 26 + SPONSOR_ROW : 0),
    draw(ctx, L, o, box) {
      const people = o.data.people.length ? o.data.people : [{ role: 'ROLE', name: 'Name' }];
      const gap = 24 * L.s, n = people.length;
      const w = (box.w - gap * (n - 1)) / n;
      people.forEach((p, i) => ribbon(ctx, L, box.x + i * (w + gap), box.y, w, RIBBON * L.s, 'green', p.role, p.name, n > 2 ? 46 : 56));
      sponsorRow(ctx, L, o, box.y + (RIBBON + 26) * L.s);
    },
  },

  'next-game': {                     // shown as "Game Time" (the id stays for saved settings and captions)
    name: 'Game Time',
    desc: 'Our badge vs the opponent, start time, stream link',
    photos: 'none', noBadge: true,   // laid out like Upcoming Tournament: text-only header
    oneLine: true,                   // "GAME TIME" on one line, with the context line under it
    fields: ['context', 'opponent', 'oppLogo', 'time', 'streamUrl', 'sticker'],
    // Our badge vs the opponent's logo on the framed green panel, the start time under it.
    // Every game is streamed: a stream bar at the bottom, under the sponsor, reading
    // "WATCH LIVE | channel address". With the sticker box ticked, the Story's bar is taller and
    // empty instead, ready for an Instagram link sticker (which says WATCH LIVE itself).
    draw(ctx, L, o, box) {
      const { s, brand } = L, d = o.data;
      const sticker = L.fmt === 'story' && d.sticker, barH = (sticker ? STICKER_ROW : STREAM_ROW) * s;
      const gap = 46 * s;   // space between the time, the sponsor and the stream bar
      const infoH = 110 * s, linkH = gap + barH, spH = d.hasSponsor ? gap + SPONSOR_ROW * s : 0;
      const area = { x: box.x, y: box.y, w: box.w, h: box.h - infoH - linkH - spH - 30 * s };
      const pad = 34 * s;
      framedPanel(ctx, L, area);
      matchup(ctx, L, o, { x: area.x + pad, y: area.y + pad, w: area.w - 2 * pad, h: area.h - 2 * pad },
        [o.assets.opponent || null], d.opponent);
      let y = area.y + area.h + 30 * s;
      iconRow(ctx, L, box.x, y, box.w, infoH, [['clock', 'TIME', d.timeLabel || 'TBC']], true);
      y += infoH;
      sponsorRow(ctx, L, o, y + gap);
      y += spH;
      if (sticker) linkRow(ctx, L, y + gap, Math.min(box.w, 860 * s), '', '', barH);
      else linkRow(ctx, L, y + gap, Math.min(box.w, 860 * s), brand.labels.nextGameStream || 'WATCH LIVE', d.streamUrl,
        barH, brand.labels.youtubeNote || '');
    },
  },

  'game-result': {
    name: 'Game Result',
    desc: 'Our badge vs the opponent with the set scores. Gold burst when TEAK wins',
    photos: 'none', noBadge: true, oneLine: true,
    noSponsor: true,                 // no sponsor row, and the Sponsor step is hidden
    fields: ['context', 'opponent', 'oppLogo', 'sets'],
    // Laid out like Game Time, with the match score (sets won, best of three) under the logos and
    // the set scores between them, all in the framed panel. A TEAK win adds a gold burst.
    draw(ctx, L, o, box) {
      const pad = 34 * L.s, d = o.data;
      framedPanel(ctx, L, box);
      matchup(ctx, L, o, { x: box.x + pad, y: box.y + pad, w: box.w - 2 * pad, h: box.h - 2 * pad },
        [o.assets.opponent || null], d.opponent, d.result);
    },
  },

  'tournament': {
    compact: true,
    name: 'Tournament Result',
    desc: 'Event name, finish (medal colours) and record',
    photos: 'one', headline: { label: 'Event name', placeholder: 'e.g. Youth Nationals' },
    fields: ['headline', 'placing', 'record', 'subtext', 'date'],
    info: (d) => RIBBON + (d.hasSponsor ? 26 + SPONSOR_ROW : d.record ? 26 + LINE : 0),
    draw(ctx, L, o, box) {
      const d = o.data, w = Math.min(box.w, 760 * L.s);
      ribbon(ctx, L, L.W / 2 - w / 2, box.y, w, RIBBON * L.s, medalStyle(d.placing),
        d.subtext || L.brand.labels.tournamentRibbon || 'FINAL STANDING', d.placing || 'Placing');
      sponsorRow(ctx, L, o, box.y + (RIBBON + 26) * L.s, d.record ? `RECORD ${d.record}` : '');
    },
  },

  'tournament-preview': {
    name: 'Upcoming Tournament',
    desc: 'Our badge vs up to 8 team logos, date, time, location',
    photos: 'none', noBadge: true,   // the badge is already the centrepiece, so the header is text only
    oneLine: true,                   // "UPCOMING TOURNAMENT" always, on one line, with the name under it
    headline: { label: 'Tournament name', placeholder: 'e.g. Ontario Cup', below: true },
    fields: ['headline', 'teams', 'date', 'time', 'venue', 'pool'],
    // Our badge, a gold VS and the other teams' logos, with date / time / location under them
    // and the Game Time stream banner (always shown: every tournament is streamed on YouTube).
    // With pool play games entered, the schedule and a stream box sit side by side instead.
    draw(ctx, L, o, box) {
      const { s, brand } = L, d = o.data;
      const poolH = d.pool.length ? poolHeight(L, d.pool.length) : 0;
      const infoH = 110 * s, streamH = 26 * s + (poolH || STREAM_ROW * s), spH = d.hasSponsor ? (26 + SPONSOR_ROW) * s : 0;
      const area = { x: box.x, y: box.y, w: box.w, h: box.h - infoH - streamH - spH - 30 * s };
      // Same gold-framed green panel as an empty photo window, without the faint badge
      const pad = 34 * s;
      framedPanel(ctx, L, area);
      matchup(ctx, L, o, { x: area.x + pad, y: area.y + pad, w: area.w - 2 * pad, h: area.h - 2 * pad },
        o.assets.teams?.length ? o.assets.teams : Array(8).fill(null));
      const y = area.y + area.h + 30 * s;
      iconRow(ctx, L, box.x, y, box.w, infoH, [
        ['calendar', 'DATE', d.dateShort || 'TBC'],
        ['clock', 'TIME', d.timeLabel || 'TBC'],
        ['pin', 'LOCATION', d.venue || 'TBC'],
      ], true);
      const streamText = brand.labels.tournamentStream || 'WATCH LIVE ON YOUTUBE';
      const streamNote = brand.labels.livestreamNote;
      if (poolH) {
        const gap = 24 * s, pw = (box.w - gap) * 0.6, sy = y + infoH + 26 * s;
        poolTable(ctx, L, box.x, sy, pw, poolH, d.pool);
        streamBox(ctx, L, box.x + pw + gap, sy, box.w - pw - gap, poolH, streamText, streamNote);
      } else {
        streamRow(ctx, L, y + infoH + 26 * s, Math.min(box.w, 860 * s), streamText, streamNote, false);
      }
      sponsorRow(ctx, L, o, y + infoH + streamH + 26 * s);
    },
  },

  'thank-you': {
    name: 'Sponsor Thank-You',
    desc: 'Tier ribbon and big sponsor logo, or a general thank-you. No photo needed',
    photos: 'none',
    headline: { label: 'Headline', placeholder: 'e.g. Thank you' },
    // Every piece of text on this post can be changed per post; blank uses config.json.
    fields: ['headline', 'eyebrow', 'tySupport', 'tyTier', 'tyWord', 'logoBg', 'tyMessage', 'season', 'date'],
    // Laid out like the club's sponsor post: support line, tier ribbon, logo box and
    // message, spread evenly down the page.
    draw(ctx, L, o, box) {
      const { s, brand } = L, d = o.data;
      if (!d.hasSponsor) return thanksPanel(ctx, L, box, d);
      let msgSize = 29 * s, msgSp = 3 * s;
      const msg = fitLines(ctx, L, d.message.toUpperCase(), box.w - 60 * s, msgSize, msgSp);
      msgSize = msg.size; msgSp = msg.sp;
      const msgLine = msgSize * 1.6;
      // Support line: one line, or two (wrapped, or split with |) when it's long
      let supSize = 32 * s, supSp = 7 * s;
      ctx.font = font(L, 'body', 500, supSize);
      let sup = wrapLines(ctx, d.supportLine.toUpperCase(), box.w - 40 * s, supSp);
      if (sup.length > 1) {
        // Two lines at a slightly smaller size, shrinking further until everything fits in two
        supSize = 28 * s; supSp = 4 * s;
        for (;;) {
          ctx.font = font(L, 'body', 500, supSize);
          sup = wrapLines(ctx, d.supportLine.toUpperCase(), box.w - 40 * s, supSp);
          if (sup.length <= 2 || supSize <= 16 * s) break;
          supSize *= 0.94; supSp *= 0.94;
        }
        // Balance the two lines so neither is left with a single stray word
        if (sup.length === 2 && !d.supportLine.includes('|')) {
          const words = sup.join(' ').split(' ');
          let best = sup;
          for (let i = 1; i < words.length; i++) {
            const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
            const wid = Math.max(...pair.map((t) => spacedWidth(ctx, t, supSp)));
            if (wid <= box.w - 40 * s && wid < Math.max(...best.map((t) => spacedWidth(ctx, t, supSp)))) best = pair;
          }
          sup = best;
        }
      }
      const supLine = supSize * 1.5;
      const supportH = supSize * 0.8 + (sup.length - 1) * supLine, ribbonH = d.sponsorTier ? 140 * s : 0;
      const msgH = msg.lines.length ? msgSize * 0.75 + (msg.lines.length - 1) * msgLine : 0;
      const logoH = Math.min(300 * s, box.h * 0.36);
      const blocks = [supportH, ribbonH, logoH, msgH].filter(Boolean);
      const gap = Math.max(36 * s, (box.h - blocks.reduce((a, b) => a + b, 0)) / (blocks.length + 1));
      let y = box.y + gap;

      ctx.fillStyle = brand.colors.text;
      sup.forEach((line, i) => spaced(ctx, L, line, L.W / 2, y + supSize * 0.8 + i * supLine, 'body', 500, supSize, supSp, 'center', box.w - 40 * s));
      y += supportH + gap;
      const w = Math.min(box.w - 80 * s, 920 * s);
      if (ribbonH) {
        ribbon(ctx, L, L.W / 2 - w / 2, y, w, ribbonH, medalStyle(d.sponsorTier), null, d.sponsorTier.toUpperCase(), 68, d.sponsorWord.toUpperCase());
        y += ribbonH + gap;
      }
      logoBox(ctx, L, o, L.W / 2 - w / 2 + 10 * s, y, w - 20 * s, logoH, 0.66, d.logoBg);
      y += logoH + gap;
      ctx.fillStyle = brand.colors.text;
      msg.lines.forEach((line, i) => spaced(ctx, L, line, L.W / 2, y + msgSize * 0.75 + i * msgLine, 'body', 500, msgSize, msgSp, 'center'));
    },
  },
};

// General thank-you (no sponsor): support line and message, larger, in a gold double frame.
function thanksPanel(ctx, L, box, d) {
  const { s, brand } = L;
  const size = 38 * s, line = 62 * s, sp = 3 * s, pad = 60 * s;
  ctx.font = font(L, 'body', 500, size);
  const msg = wrapLines(ctx, d.message.toUpperCase(), box.w - pad * 2, sp);
  const ph = Math.min(box.h - 30 * s, Math.max(420 * s, pad * 2 + 70 * s + msg.length * line));
  const py = box.y + (box.h - ph) / 2, px = box.x + 15 * s, pw = box.w - 30 * s;
  ctx.strokeStyle = brand.colors.accent;
  ctx.lineWidth = 3 * s;
  ctx.strokeRect(px, py, pw, ph);
  ctx.lineWidth = 1.5 * s;
  ctx.strokeRect(px + 9 * s, py + 9 * s, pw - 18 * s, ph - 18 * s);
  let y = py + (ph - (70 * s + msg.length * line)) / 2 + 30 * s;
  ctx.fillStyle = brand.colors.accent;
  spaced(ctx, L, d.supportLine.toUpperCase(), L.W / 2, y, 'body', 600, 30 * s, 6 * s, 'center', pw - pad * 2);
  ctx.fillStyle = brand.colors.text;
  y += 40 * s + size;
  msg.forEach((m, i) => spaced(ctx, L, m, L.W / 2, y + i * line, 'body', 500, size, sp, 'center'));
}

// Club badge on the left, a gold VS, and the other teams' logos in circles on the right
// (two columns when there are more than four). With no logos added, eight "TBA" circles.
// teams: logos (null = empty circle). label: a single opponent's name, written inside an empty
// circle, or under the circle when there's a logo. score: { ours, theirs, win, detail } puts the
// match score under the logos (Game Result).
const SCORE_H = 190;   // room under the logos for the match score
function matchup(ctx, L, o, r, teams, label = '', score = null) {
  const { s, brand } = L;
  if (score) r = { ...r, h: r.h - SCORE_H * s };
  const named = teams.length === 1 && !!label;
  // With a backdrop logo the middle column widens to hold it, and the badge and team circles
  // get smaller to make room (the badge stays well over twice the size of a circle)
  const bd = o.assets.backdrop, opt = brand.tournamentBackdrop || {};
  const n = teams.length, g = 20 * s;
  const bdSize = bd ? Math.min(r.h * (opt.size ?? 0.5), 300 * s) : 0;
  const vsW = Math.max(150 * s, bdSize + 30 * s);
  // VS sits in the middle of the panel; the badge is centred in the left half and the
  // opponents in the right half
  const half = (r.w - vsW) / 2;
  const club = Math.min(r.h, (bd ? 360 : 480) * s, half);
  // Tall grid (2 columns) or wide grid (4 columns), whichever gives bigger circles in this space.
  // The badge stays well over twice the size of a circle (1.4x for a single opponent).
  const layout = (cols) => {
    const rows = Math.ceil(n / cols);
    const cap = n === 1 ? 220 : bd ? 135 : 170;   // a single opponent gets a bigger circle
    const tile = Math.min(cap * s, (r.h - g * (rows - 1) - (named ? 60 * s : 0)) / rows,
      (half - g * (cols - 1)) / cols, club / (n === 1 ? 1.4 : 2.2));
    return { cols, rows, tile };
  };
  const { cols, rows, tile } = [n > 4 ? 2 : 1, n > 4 ? 4 : n].map(layout).reduce((a, b) => (b.tile > a.tile + 1 ? b : a));
  const gridW = cols * tile + (cols - 1) * g, gridH = rows * tile + (rows - 1) * g;
  // A name under a single logo wraps onto two lines if it's much wider than the circle
  const name = named && teams[0] ? valueLines(ctx, L, label.toUpperCase(), 26 * s, Math.min(half, Math.max(gridW, 240 * s))) : null;
  const cy = r.y + r.h / 2, vx = r.x + r.w / 2;
  if (bd) backdrop(ctx, L, bd, vx, cy, bdSize, opt);

  // Badge on a soft green glow, or a gold burst for a win
  const gx = r.x + half / 2;
  if (score?.win) winBurst(ctx, L, gx, cy, club);
  const glow = ctx.createRadialGradient(gx, cy, 0, gx, cy, club * 0.62);
  glow.addColorStop(0, rgba(score?.win ? brand.colors.accent : brand.colors.primary, score?.win ? 0.35 : 0.75));
  glow.addColorStop(1, rgba(brand.colors.primary, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(gx - club * 0.62, cy - club * 0.62, club * 1.24, club * 1.24);
  if (o.assets.club) {
    const fit = fitBox(o.assets.club, club * 0.92, club * 0.92);
    ctx.drawImage(o.assets.club.img, gx - fit.w / 2, cy - fit.h / 2, fit.w, fit.h);
  }

  // VS between gold rules
  const vsize = 72 * s;
  ctx.fillStyle = brand.colors.accent;
  ctx.fillRect(vx - 1 * s, r.y + r.h * 0.12, 2 * s, r.h / 2 - r.h * 0.12 - vsize * 0.75);
  ctx.fillRect(vx - 1 * s, cy + vsize * 0.75, 2 * s, r.h / 2 - r.h * 0.12 - vsize * 0.75);
  ctx.font = font(L, 'display', 700, vsize);
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('VS', vx, cy + vsize * 0.36);

  // Team logos; a part-filled last row is centred under the others
  const tx = r.x + r.w - half / 2 - gridW / 2, ty = cy - gridH / 2 - (name ? name.lines.length * 18 * s : 0);
  const lastRow = rows - 1, inLast = n - lastRow * cols;
  teams.forEach((a, i) => {
    const row = Math.floor(i / cols), col = i % cols;
    const shift = row === lastRow ? (cols - inLast) * (tile + g) / 2 : 0;
    const x = tx + shift + col * (tile + g);
    teamCircle(ctx, L, a, x + tile / 2, ty + row * (tile + g) + tile / 2, tile / 2, a?.bg || o.data.teamBg, named ? label : '');
  });
  if (name) {
    ctx.fillStyle = brand.colors.text;
    ctx.font = font(L, 'body', 600, name.size);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    name.lines.forEach((t, k) => ctx.fillText(t, tx + gridW / 2, ty + tile + 44 * s + k * name.size * 1.2));
  }

  // Match score: each team's sets won under its logo (the winner's in gold), "FINAL" and the
  // set scores between them
  if (score) {
    const ox = tx + gridW / 2, base = r.y + r.h + SCORE_H * s * 0.62, big = 120 * s;
    const theyWon = !score.win && score.ours !== score.theirs && +score.theirs >= 2;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = font(L, 'display', 700, big);
    ctx.fillStyle = score.win ? brand.colors.accent : brand.colors.text;
    ctx.fillText(String(score.ours), gx, base);
    ctx.fillStyle = theyWon ? brand.colors.accent : brand.colors.text;
    ctx.fillText(String(score.theirs), ox, base);
    const mid = ox - gx - 200 * s;
    ctx.fillStyle = brand.colors.accent;
    spaced(ctx, L, 'FINAL', vx, base - big * 0.42, 'body', 600, 26 * s, 6 * s, 'center', mid);
    if (score.detail) {
      ctx.fillStyle = brand.colors.text;
      spaced(ctx, L, score.detail, vx, base, 'body', 500, 26 * s, 1 * s, 'center', mid);
    }
  }
}

// A win: gold glow, soft rays and a few sparkles behind our badge.
function winBurst(ctx, L, cx, cy, size) {
  const { s, brand } = L, R = size * 0.8;
  ctx.save();
  const glow = ctx.createRadialGradient(cx, cy, size * 0.15, cx, cy, R);
  glow.addColorStop(0, rgba(brand.colors.accent, 0.6));
  glow.addColorStop(1, rgba(brand.colors.accent, 0));
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  const rays = ctx.createRadialGradient(cx, cy, size * 0.3, cx, cy, R * 1.12);
  rays.addColorStop(0, rgba(brand.colors.accent, 0.45));
  rays.addColorStop(1, rgba(brand.colors.accent, 0));
  ctx.fillStyle = rays;
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2, w = 0.07;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a - w) * R * 1.12, cy + Math.sin(a - w) * R * 1.12);
    ctx.lineTo(cx + Math.cos(a + w) * R * 1.12, cy + Math.sin(a + w) * R * 1.12);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = brand.colors.text;
  for (const [dx, dy, r] of [[-0.6, -0.48, 16], [0.62, -0.4, 12], [0.56, 0.52, 18], [-0.52, 0.58, 11], [0.08, -0.7, 10]]) {
    sparkle(ctx, cx + dx * size, cy + dy * size, r * s);
  }
  ctx.restore();
}

// Four-point star.
function sparkle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

// A logo centred behind the VS, with a colour laid over just the logo so it reads as a
// watermark (config.json → tournamentBackdrop: overlay colour and strength, size).
function backdrop(ctx, L, a, cx, cy, size, opt) {
  const fit = fitBox(a, size, size);
  const c = document.createElement('canvas');
  c.width = Math.round(fit.w); c.height = Math.round(fit.h);
  const bctx = c.getContext('2d');
  bctx.drawImage(a.img, 0, 0, c.width, c.height);
  bctx.globalCompositeOperation = 'source-atop';
  bctx.globalAlpha = opt.overlayStrength ?? 0.7;
  bctx.fillStyle = opt.overlay || L.brand.colors.background;
  bctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(c, cx - fit.w / 2, cy - fit.h / 2);
  c.width = c.height = 0;
}

// One team logo in a gold-ringed circle, or a dashed circle when there's no logo, holding the
// team's name if given (else "TBA").
function teamCircle(ctx, L, a, cx, cy, rad, bg, name = '') {
  const { s, brand } = L;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, rad - 2 * s, 0, Math.PI * 2);
  if (!a) {
    ctx.fillStyle = rgba(brand.colors.primary, 0.35);
    ctx.fill();
    ctx.setLineDash([8 * s, 7 * s]);
    ctx.strokeStyle = brand.colors.accent;
    ctx.lineWidth = 2.5 * s;
    ctx.stroke();
    ctx.fillStyle = brand.colors.accent;
    if (name) {
      const val = valueLines(ctx, L, name.toUpperCase(), Math.min(34 * s, rad * 0.3), rad * 1.5);
      ctx.font = font(L, 'body', 600, val.size);
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      const lh = val.size * 1.15, y0 = cy - (val.lines.length - 1) * lh / 2 + val.size * 0.36;
      val.lines.forEach((t, k) => ctx.fillText(t, cx, y0 + k * lh));
    } else {
      spaced(ctx, L, 'TBA', cx, cy + 10 * s, 'body', 600, Math.min(28 * s, rad * 0.4), 4 * s, 'center');
    }
    ctx.restore();
    return;
  }
  if (bg !== 'transparent') {
    ctx.fillStyle = bg;
    ctx.fill();
  }
  ctx.strokeStyle = brand.colors.accent;
  ctx.lineWidth = 3 * s;
  ctx.stroke();
  // Wide, short logos (e.g. a name badge) can use more of the circle's width
  const fit = a.w / a.h > 2.2 ? fitBox(a, rad * 1.72, rad * 0.8) : fitBox(a, rad * 1.36, rad * 1.36);
  ctx.drawImage(a.img, cx - fit.w / 2, cy - fit.h / 2, fit.w, fit.h);
  ctx.restore();
}

// Default headline text per template (config.headlines overrides).
const DEFAULT_HEADLINES = {
  'game-day': 'FINAL SCORE', 'highlight': 'GAME HIGHLIGHT', 'collage': 'GAME DAY', 'meet-team': 'MEET THE TEAM',
  'next-game': 'GAME TIME', 'game-result': 'GAME RESULT', 'tournament': 'TOURNAMENT RESULT', 'tournament-preview': 'UPCOMING TOURNAMENT',
  'thank-you': 'THANK YOU',
};

// ---------- Main entry ----------
// o: { template, photos: [{ img, fit, crops }], data, brand, assets }
// Returns the photo regions (canvas pixels) so the app can map drags to the right photo.

export function drawPost(ctx, fmt, o) {
  const s = fmt.s, W = fmt.w, H = fmt.h;
  const T = Math.max(44 * s, fmt.safeTop + 20);
  const B = H - Math.max(36 * s, fmt.safeBottom + 10);
  const L = { W, H, s, brand: o.brand, M: 50, T, B, fmt: fmt.id };
  const t = TEMPLATES[o.template];
  // Photo-led templates use a smaller header, info area and footer so the photo stands out.
  const Lh = t.compact ? { ...L, s: s * 0.72 } : L;   // header
  const Li = t.compact ? { ...L, s: s * 0.8 } : L;    // info area and footer

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = o.brand.colors.background;
  ctx.fillRect(0, 0, W, H);

  const headBottom = header(ctx, Lh, o, headlineText(o));
  const footTop = footer(ctx, Li, o);
  const top = headBottom + 34 * Li.s, bottom = footTop - 30 * Li.s;
  const contentW = W - 2 * L.M;
  let regions = [];

  if (t.photos === 'none') {
    t.draw(ctx, L, o, { x: L.M, y: top, w: contentW, h: bottom - top });
  } else {
    const infoH = t.info(o.data) * Li.s;
    const win = { x: L.M + 14 * s, y: top + 14 * s, w: contentW - 28 * s, h: bottom - top - infoH - (infoH ? 34 * Li.s : 0) - 28 * s };
    regions = photoWindow(ctx, L, o, win, fmt.id);
    t.draw(ctx, Li, o, { x: L.M, y: bottom - infoH, w: contentW, h: infoH });
  }

  const overlay = o.assets.overlays?.[o.template]?.[fmt.id];
  if (overlay) ctx.drawImage(overlay, 0, 0, W, H);
  ctx.restore();
  return regions;
}

function headlineText(o) {
  const h = TEMPLATES[o.template].headline;
  const custom = h && !h.below && o.data.headline;   // below: the typed text goes under the headline instead
  return (custom || o.brand.headlines?.[o.template] || DEFAULT_HEADLINES[o.template]).toUpperCase();
}

// Preview-only: shade the Story areas Instagram covers with its own UI.
export function drawGuides(ctx, fmt) {
  if (!fmt.safeTop && !fmt.safeBottom) return;
  ctx.save();
  ctx.fillStyle = 'rgba(255,40,90,0.22)';
  ctx.fillRect(0, 0, fmt.w, fmt.safeTop);
  ctx.fillRect(0, fmt.h - fmt.safeBottom, fmt.w, fmt.safeBottom);
  ctx.setLineDash([18, 14]);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, fmt.safeTop); ctx.lineTo(fmt.w, fmt.safeTop);
  ctx.moveTo(0, fmt.h - fmt.safeBottom); ctx.lineTo(fmt.w, fmt.h - fmt.safeBottom);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '600 34px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('Instagram covers this area (preview only)', fmt.w / 2, fmt.safeTop / 2);
  ctx.fillText('Instagram covers this area (preview only)', fmt.w / 2, fmt.h - fmt.safeBottom / 2);
  ctx.restore();
}

// ---------- Header & footer ----------

// Badge on the left; eyebrow, gold rule and two-line headline (cream / gold) on the right.
// Templates with noBadge leave the badge out and centre the text across the full width.
function header(ctx, L, o, text) {
  const { s, brand } = L;
  const size = 300 * s;
  const t = TEMPLATES[o.template];
  if (o.assets.club && !t.noBadge) {
    const fit = fitBox(o.assets.club, size, size);
    ctx.drawImage(o.assets.club.img, L.M + (size - fit.w) / 2, L.T + (size - fit.h) / 2, fit.w, fit.h);
  }
  const x0 = t.noBadge ? L.M : L.M + size + 44 * s, x1 = L.W - L.M, colW = x1 - x0;
  const align = t.noBadge ? 'center' : 'left', tx = t.noBadge ? L.W / 2 : x0;
  const eyebrow = (t.fields.includes('eyebrow') && o.data.eyebrow) || brand.labels.eyebrow || '';
  ctx.fillStyle = brand.colors.accent;
  spaced(ctx, L, eyebrow.toUpperCase(), tx, L.T + 30 * s, 'body', 600, 28 * s, 6 * s, align, colW);
  ctx.fillRect(x0, L.T + 58 * s, colW, 2 * s);

  // The headline always starts the same distance below the gold rule, and is sized so
  // its lines fit between there and the bottom of the badge (proportions from the club's posts).
  const CAP = 0.72, LH = 0.98;                       // Domine cap height and line height, in em
  const top = L.T + 60 * s + 42 * s, room = L.T + size - top;
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  const sub = ((t.headline?.below ? o.data.headline : t.fields.includes('context') ? o.data.context : '') || '').toUpperCase();
  if (sub) {
    // One-line headline in cream with a smaller gold context line under it (e.g. GOLD MEDAL GAME)
    const GAP = 0.34, SUB = 0.6;
    let fsize = Math.min(124 * s, room / (CAP + GAP + SUB * CAP));
    fsize = fitSize(ctx, L, text, 'display', 700, fsize, colW);
    const ssize = fitSize(ctx, L, sub, 'display', 700, fsize * SUB, colW);
    // Badge-less headers (Upcoming Tournament, Game Time) swap the colours: gold headline, cream line under it
    const y = top + fsize * CAP, below = t.noBadge;
    ctx.font = font(L, 'display', 700, fsize);
    ctx.fillStyle = below ? brand.colors.accent : brand.colors.text;
    ctx.fillText(text, tx, y);
    ctx.font = font(L, 'display', 700, ssize);
    ctx.fillStyle = below ? brand.colors.text : brand.colors.accent;
    ctx.fillText(sub, tx, y + fsize * GAP + ssize * CAP);
    // Without the badge the header ends at the text, giving the content below more room
    return t.noBadge ? y + fsize * GAP + ssize * CAP + 10 * s : L.T + size;
  }
  const lines = t.oneLine ? [text] : splitHeadline(ctx, L, text);
  let fsize = Math.min(132 * s, room / (CAP + LH * (lines.length - 1)));
  for (const line of lines) fsize = Math.min(fsize, fitSize(ctx, L, line, 'display', 700, fsize, colW));
  ctx.font = font(L, 'display', 700, fsize);
  ctx.textAlign = align;
  const lh = fsize * LH;
  let y = top + fsize * CAP;
  lines.forEach((line, i) => {
    ctx.fillStyle = lines.length > 1 && i === 0 ? brand.colors.text : (lines.length > 1 || t.noBadge ? brand.colors.accent : brand.colors.text);
    ctx.fillText(line, tx, y);
    y += lh;
  });
  return t.noBadge ? y - lh + 10 * s : L.T + size;
}

// "MEET THE|COACHES" splits at the bar; otherwise split into two balanced lines.
function splitHeadline(ctx, L, text) {
  if (text.includes('|')) return text.split('|').map((t) => t.trim()).filter(Boolean).slice(0, 2);
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 2) return [text];
  ctx.font = font(L, 'display', 700, 100);
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    const wid = Math.max(ctx.measureText(a).width, ctx.measureText(b).width);
    if (!best || wid < best.wid) best = { lines: [a, b], wid };
  }
  return best.lines;
}

// Gold season line with rules either side. Returns the footer's top edge.
function footer(ctx, L, o) {
  const { s, brand } = L;
  const y = L.B - 8 * s, size = 30 * s;
  const t = TEMPLATES[o.template];
  const text = ((t.fields.includes('season') && o.data.season) || brand.labels.season || '').toUpperCase();
  ctx.font = font(L, 'body', 600, size);
  const tw = spacedWidth(ctx, text, 8 * s);
  ctx.fillStyle = brand.colors.accent;
  spaced(ctx, L, text, L.W / 2, y, 'body', 600, size, 8 * s, 'center');
  const mid = y - size * 0.36, pad = 34 * s;
  ctx.fillRect(L.M, mid, L.W / 2 - tw / 2 - pad - L.M, 2 * s);
  ctx.fillRect(L.W / 2 + tw / 2 + pad, mid, L.W / 2 - tw / 2 - pad - L.M, 2 * s);
  return y - size - 10 * s;
}

// ---------- Photo window ----------

export const defaultCrop = () => ({ x: 0.5, y: 0.5, zoom: 1 });

function photoWindow(ctx, L, o, win, fmtId) {
  const { s, brand } = L;
  const photos = o.photos.length ? o.photos : [null];
  const cells = collageCells(win, photos.length, 10 * s);
  const regions = [];
  cells.forEach((cell, i) => {
    const ph = photos[i];
    const key = photos.length > 1 ? `${fmtId}:c${photos.length}:${i}` : fmtId;
    drawPhotoIn(ctx, L, o, ph, cell, key);
    if (ph) regions.push({ ...cell, key, ref: ph.ref, index: i });
  });
  // Gold double frame
  ctx.strokeStyle = brand.colors.accent;
  ctx.lineWidth = 3 * s;
  ctx.strokeRect(win.x - 14 * s, win.y - 14 * s, win.w + 28 * s, win.h + 28 * s);
  ctx.lineWidth = 2 * s;
  ctx.strokeRect(win.x - 5 * s, win.y - 5 * s, win.w + 10 * s, win.h + 10 * s);
  return regions;
}

// Split the window into 1–4 cells, adapting to whether the window is wide or tall.
function collageCells(r, n, g) {
  const wide = r.w >= r.h;
  if (n <= 1) return [r];
  if (n === 2) {
    return wide
      ? [{ x: r.x, y: r.y, w: (r.w - g) / 2, h: r.h }, { x: r.x + (r.w + g) / 2, y: r.y, w: (r.w - g) / 2, h: r.h }]
      : [{ x: r.x, y: r.y, w: r.w, h: (r.h - g) / 2 }, { x: r.x, y: r.y + (r.h + g) / 2, w: r.w, h: (r.h - g) / 2 }];
  }
  if (n === 3) {
    if (wide) {
      const bw = (r.w - g) * 0.58, sw = r.w - g - bw, sh = (r.h - g) / 2;
      return [{ x: r.x, y: r.y, w: bw, h: r.h }, { x: r.x + bw + g, y: r.y, w: sw, h: sh }, { x: r.x + bw + g, y: r.y + sh + g, w: sw, h: sh }];
    }
    const bh = (r.h - g) * 0.58, sh = r.h - g - bh, sw = (r.w - g) / 2;
    return [{ x: r.x, y: r.y, w: r.w, h: bh }, { x: r.x, y: r.y + bh + g, w: sw, h: sh }, { x: r.x + sw + g, y: r.y + bh + g, w: sw, h: sh }];
  }
  const w = (r.w - g) / 2, h = (r.h - g) / 2;
  return [0, 1, 2, 3].map((i) => ({ x: r.x + (i % 2) * (w + g), y: r.y + Math.floor(i / 2) * (h + g), w, h }));
}

function drawPhotoIn(ctx, L, o, ph, r, key) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  if (!ph) {
    if (TEMPLATES[o.template].hero) drawHero(ctx, r, L.s, L.brand.colors, o.assets.club);
    else placeholderPanel(ctx, L, o, r);
  } else {
    const img = ph.img, iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (ph.fit) {
      // Whole photo, uncropped, on a blurred and darkened copy of itself.
      const cs = Math.max(r.w / iw, r.h / ih);
      if ('filter' in ctx) ctx.filter = `blur(${Math.round(28 * L.s)}px)`;
      ctx.drawImage(img, r.x + (r.w - iw * cs) / 2 - 40, r.y + (r.h - ih * cs) / 2 - 40, iw * cs + 80, ih * cs + 80);
      ctx.filter = 'none';
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      const fs = Math.min(r.w / iw, r.h / ih);
      ctx.drawImage(img, r.x + (r.w - iw * fs) / 2, r.y + (r.h - ih * fs) / 2, iw * fs, ih * fs);
    } else {
      const crop = clampCrop({ ...(ph.crops[key] ||= defaultCrop()) }, iw, ih, r.w, r.h);
      const sc = coverScale(iw, ih, r.w, r.h, crop.zoom);
      const dw = iw * sc, dh = ih * sc;
      ctx.drawImage(img, r.x + r.w / 2 - crop.x * dw, r.y + r.h / 2 - crop.y * dh, dw, dh);
    }
  }
  ctx.restore();
}

// Shown when a template's photo is optional and none was added (or in the empty preview).
function placeholderPanel(ctx, L, o, r) {
  greenGlow(ctx, L, r);
  if (o.assets.club) {
    const fit = fitBox(o.assets.club, r.w * 0.6, r.h * 0.75);
    ctx.globalAlpha = 0.18;
    ctx.drawImage(o.assets.club.img, r.x + (r.w - fit.w) / 2, r.y + (r.h - fit.h) / 2, fit.w, fit.h);
    ctx.globalAlpha = 1;
  }
}

// Club green fading out to the background from the centre.
function greenGlow(ctx, L, r) {
  const g = ctx.createRadialGradient(r.x + r.w / 2, r.y + r.h / 2, 0, r.x + r.w / 2, r.y + r.h / 2, Math.max(r.w, r.h) * 0.7);
  g.addColorStop(0, L.brand.colors.primary);
  g.addColorStop(1, L.brand.colors.background);
  ctx.fillStyle = g;
  ctx.fillRect(r.x, r.y, r.w, r.h);
}

// The photo window's look with no photo: green glow inside a gold double frame whose outer
// line is the edge of r.
function framedPanel(ctx, L, r) {
  const { s, brand } = L;
  const win = { x: r.x + 14 * s, y: r.y + 14 * s, w: r.w - 28 * s, h: r.h - 28 * s };
  greenGlow(ctx, L, win);
  ctx.strokeStyle = brand.colors.accent;
  ctx.lineWidth = 3 * s;
  ctx.strokeRect(r.x, r.y, r.w, r.h);
  ctx.lineWidth = 2 * s;
  ctx.strokeRect(win.x - 5 * s, win.y - 5 * s, win.w + 10 * s, win.h + 10 * s);
}

function coverScale(iw, ih, W, H, zoom) {
  return Math.max(W / iw, H / ih) * zoom;
}

// A crop is { x, y, zoom }: x/y is the point of the photo (0–1) shown at the centre of its
// window; zoom 1 means "just covers the window".
export function clampCrop(crop, iw, ih, W, H) {
  crop.zoom = Math.min(MAX_ZOOM, Math.max(1, crop.zoom));
  const sc = coverScale(iw, ih, W, H, crop.zoom);
  const hx = W / 2 / (iw * sc), hy = H / 2 / (ih * sc);
  crop.x = Math.min(1 - hx, Math.max(hx, crop.x));
  crop.y = Math.min(1 - hy, Math.max(hy, crop.y));
  return crop;
}

// Move the crop by a distance in canvas pixels.
export function panCrop(crop, iw, ih, W, H, dx, dy) {
  const sc = coverScale(iw, ih, W, H, crop.zoom);
  crop.x -= dx / (iw * sc);
  crop.y -= dy / (ih * sc);
  return clampCrop(crop, iw, ih, W, H);
}

// ---------- Info elements ----------

const RIBBON_STYLES = {
  green:    { fill: ['#356038', '#2A4A2D'], label: 'accent', value: 'text' },
  gold:     { fill: ['#F0DB9A', '#C9A04F'], label: '#2F5233', value: '#141414' },
  silver:   { fill: ['#F4F5F7', '#B7BCC4'], label: '#2F5233', value: '#141414' },
  bronze:   { fill: ['#EBC29C', '#A86C3C'], label: '#2F2014', value: '#141414' },
  platinum: { fill: ['#FAFBFC', '#C9D3DC'], label: '#2F5233', value: '#141414' },
};

function medalStyle(text) {
  const t = (text || '').toLowerCase();
  if (/platinum/.test(t)) return 'platinum';
  if (/gold|1st|first|champ|winner/.test(t)) return 'gold';
  if (/silver|2nd|second/.test(t)) return 'silver';
  if (/bronze|3rd|third/.test(t)) return 'bronze';
  return 'green';
}

// Ribbon banner with notched ends: small spaced label above (or below) a serif value.
function ribbon(ctx, L, x, y, w, h, style, label, value, valueSize = 60, labelBelow = null) {
  const { s, brand } = L, st = RIBBON_STYLES[style] || RIBBON_STYLES.green;
  const col = (c) => (c === 'accent' ? brand.colors.accent : c === 'text' ? brand.colors.text : c);
  const n = Math.min(40 * s, h * 0.3);
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - n, y + h / 2); ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h); ctx.lineTo(x + n, y + h / 2); ctx.closePath();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, st.fill[0]); g.addColorStop(1, st.fill[1]);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = brand.colors.accent;
  ctx.lineWidth = 3 * s;
  ctx.stroke();

  const inner = w - 2 * n - 30 * s;
  const vsize = fitSize(ctx, L, String(value), 'display', 700, valueSize * s, inner);
  const lsize = 24 * s, sp = 5 * s;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  if (label != null) {
    ctx.fillStyle = col(st.label);
    spaced(ctx, L, String(label).toUpperCase(), x + w / 2, y + h * 0.36, 'body', 600, lsize, sp, 'center', inner);
    ctx.textAlign = 'center';
    ctx.font = font(L, 'display', 700, vsize);
    ctx.fillStyle = col(st.value);
    ctx.fillText(value, x + w / 2, y + h * 0.36 + 18 * s + vsize * 0.78);
  } else {
    ctx.font = font(L, 'display', 700, vsize);
    ctx.fillStyle = col(st.value);
    ctx.fillText(value, x + w / 2, y + h * 0.58);
    if (labelBelow) {
      ctx.fillStyle = col(st.label);
      spaced(ctx, L, labelBelow, x + w / 2, y + h * 0.84, 'body', 600, lsize, 8 * s, 'center', inner);
    }
  }
}

// "PRESENTING SPONSOR [logo box]", right-aligned when there's text on the left, else centred.
// With no sponsor, just the left text, centred on its own line.
function sponsorRow(ctx, L, o, y, leftText = '') {
  const { s, brand } = L, h = SPONSOR_ROW * s;
  if (!o.data.hasSponsor) {
    if (!leftText) return;
    ctx.fillStyle = brand.colors.text;
    spaced(ctx, L, leftText.toUpperCase(), L.W / 2, y + LINE * s / 2 + 10 * s, 'body', 500, 28 * s, 3 * s, 'center', L.W - 2 * L.M);
    return;
  }
  const label = brand.labels.presentedBy || 'PRESENTING SPONSOR';
  const lsize = 24 * s, sp = 4 * s;
  ctx.font = font(L, 'body', 600, lsize);
  const lw = spacedWidth(ctx, label, sp);
  const boxH = h, boxW = Math.min(400 * s, boxH * 3.6), gap = 26 * s;
  const groupW = lw + gap + boxW;
  const x1 = L.W - L.M;
  const gx = leftText ? x1 - groupW : L.W / 2 - groupW / 2;
  ctx.fillStyle = brand.colors.accent;
  spaced(ctx, L, label, gx, y + h / 2 + lsize * 0.36, 'body', 600, lsize, sp, 'left');
  logoBox(ctx, L, o, gx + lw + gap, y, boxW, boxH, 0.7);
  if (leftText) {
    ctx.fillStyle = brand.colors.text;
    spaced(ctx, L, leftText.toUpperCase(), L.M, y + h / 2 + 10 * s, 'body', 500, 28 * s, 3 * s, 'left', gx - 40 * s - L.M);
  }
}

// White box with a gold double border holding the sponsor logo (or the name as text).
// bg: the box colour ('transparent' lets the logo sit on the post's background). Without it,
// "Presenting sponsor" boxes are white, or dark for sponsors set to "plate": "dark".
function logoBox(ctx, L, o, x, y, w, h, fill, bg) {
  const { s, brand } = L;
  bg ||= o.data.sponsorPlate === 'dark' ? '#151515' : brand.colors.secondary;
  const clear = bg === 'transparent';
  if (!clear) {
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
  }
  // name-as-text fallback needs to contrast with whatever is behind it
  const dark = isDark(clear ? brand.colors.background : bg);
  ctx.strokeStyle = brand.colors.accent;
  ctx.lineWidth = 3 * s;
  ctx.strokeRect(x - 7 * s, y - 7 * s, w + 14 * s, h + 14 * s);
  ctx.lineWidth = 1.5 * s;
  ctx.strokeRect(x, y, w, h);
  const a = o.assets.sponsor;
  const pad = Math.min(w, h) * (1 - fill) / 2;
  if (a) {
    // Square-ish logos are limited by the box height, so give them less padding top and bottom
    const padY = a.w / a.h < 1.6 ? h * 0.07 : pad;
    const fit = fitBox(a, w - pad * 2, h - padY * 2);
    ctx.drawImage(a.img, x + (w - fit.w) / 2, y + (h - fit.h) / 2, fit.w, fit.h);
  } else {
    ctx.fillStyle = dark ? brand.colors.text : '#141414';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = font(L, 'body', 600, fitSize(ctx, L, o.data.sponsorName, 'body', 600, h * 0.4, w - pad * 2));
    ctx.fillText(o.data.sponsorName, x + w / 2, y + h / 2);
  }
}

// Livestream banner: a gold "● LIVE" tag and the wording, in a gold-edged green bar, with an
// optional small note centred underneath, e.g. "(cellular network permitting)".
// tag false leaves out the LIVE tag and centres the wording in the whole bar.
function streamRow(ctx, L, y, w, text, note, tag = true) {
  const { s, brand } = L, h = STREAM_ROW * s, x = L.W / 2 - w / 2;
  ctx.save();
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = rgba(brand.colors.primary, 0.85);
  ctx.fill();
  ctx.strokeStyle = brand.colors.accent;
  ctx.lineWidth = 2.5 * s;
  ctx.stroke();
  // LIVE tag
  const tw = 128 * s, th = 50 * s, tx = x + 16 * s, ty = y + (h - th) / 2;
  if (tag) {
    roundRect(ctx, tx, ty, tw, th, th / 2);
    ctx.fillStyle = brand.colors.accent;
    ctx.fill();
    ctx.fillStyle = '#141414';
    ctx.beginPath();
    ctx.arc(tx + 26 * s, ty + th / 2, 7 * s, 0, Math.PI * 2);
    ctx.fill();
    spaced(ctx, L, 'LIVE', tx + 42 * s, ty + th / 2 + 9 * s, 'body', 600, 26 * s, 4 * s, 'left');
  }
  // Wording
  ctx.fillStyle = brand.colors.text;
  const left = tag ? tx + tw + 20 * s : x + 24 * s, room = x + w - 24 * s - left, mid = left + room / 2;
  spaced(ctx, L, text.toUpperCase(), mid, y + (note ? h * 0.44 : h * 0.5 + 9 * s), 'body', 600, 26 * s, 3.5 * s, 'center', room);
  if (note) {
    ctx.fillStyle = rgba(brand.colors.text, 0.75);
    spaced(ctx, L, note, mid, y + h * 0.44 + 34 * s, 'body', 500, 19 * s, 1 * s, 'center', room);
  }
  ctx.restore();
}

// Pool play schedule: "POOL PLAY" header and one row per game (opponent, then the approximate
// time right-aligned under "APPROX. TIMES"),
// in the same gold-edged green box style as the stream banner.
const POOL_HEAD = 58, POOL_ROW = 40, POOL_PAD = 12;
function poolHeight(L, n) {
  return (POOL_HEAD + n * POOL_ROW + POOL_PAD) * L.s;
}

function poolTable(ctx, L, x, y, w, h, games) {
  const { s, brand } = L, padX = 26 * s;
  ctx.save();
  greenBox(ctx, L, x, y, w, h);
  ctx.fillStyle = brand.colors.accent;
  spaced(ctx, L, 'POOL PLAY', x + padX, y + 38 * s, 'body', 600, 24 * s, 5 * s, 'left');
  ctx.fillStyle = rgba(brand.colors.text, 0.7);
  spaced(ctx, L, 'APPROX. TIMES', x + w - padX, y + 37 * s, 'body', 500, 16 * s, 2.5 * s, 'right');
  ctx.fillStyle = brand.colors.accent;
  ctx.fillRect(x + padX, y + (POOL_HEAD - 6) * s, w - 2 * padX, 2 * s);
  // Times right-aligned in their own column, so the team names get the rest of the width
  ctx.font = font(L, 'body', 600, 25 * s);
  const timeW = Math.max(...games.map((g) => ctx.measureText(g.time || 'TBC').width)) + 22 * s;
  games.forEach((g, i) => {
    const ry = y + (POOL_HEAD + i * POOL_ROW) * s, base = ry + POOL_ROW * s / 2 + 9 * s;
    if (i) { ctx.fillStyle = rgba(brand.colors.accent, 0.3); ctx.fillRect(x + padX, ry, w - 2 * padX, 1 * s); }
    ctx.textBaseline = 'alphabetic';
    const tw = w - 2 * padX - timeW, name = g.team || 'TBA';
    ctx.textAlign = 'left';
    ctx.font = font(L, 'body', 600, fitSize(ctx, L, name, 'body', 600, 25 * s, tw));
    ctx.fillStyle = brand.colors.text;
    ctx.fillText(name, x + padX, base);
    ctx.textAlign = 'right';
    ctx.font = font(L, 'body', 600, 25 * s);
    ctx.fillStyle = brand.colors.accent;
    ctx.fillText(g.time || 'TBC', x + w - padX, base);
  });
  ctx.restore();
}

// The stream banner as a box beside the pool play table: wording wrapped and centred, and the
// note under it on one line (shrunk slightly if it must be).
function streamBox(ctx, L, x, y, w, h, text, note) {
  const { s, brand } = L, room = w - 40 * s, size = 26 * s, sp = 3.5 * s, line = size * 1.35;
  ctx.save();
  greenBox(ctx, L, x, y, w, h);
  ctx.font = font(L, 'body', 600, size);
  const lines = wrapLines(ctx, text.toUpperCase(), room, sp).slice(0, 3);
  ctx.font = font(L, 'body', 500, 19 * s);
  const notes = note ? [note] : [];
  const blockH = lines.length * line + (notes.length ? 10 * s + notes.length * 26 * s : 0);
  let ty = y + (h - blockH) / 2 + size * 0.85;
  ctx.fillStyle = brand.colors.text;
  lines.forEach((t) => { spaced(ctx, L, t, x + w / 2, ty, 'body', 600, size, sp, 'center', room); ty += line; });
  ty += 10 * s - line + 26 * s;
  ctx.fillStyle = rgba(brand.colors.text, 0.75);
  notes.forEach((t) => { spaced(ctx, L, t, x + w / 2, ty, 'body', 500, 19 * s, 1 * s, 'center', room); ty += 26 * s; });
  ctx.restore();
}

function greenBox(ctx, L, x, y, w, h) {
  const { s, brand } = L;
  roundRect(ctx, x, y, w, h, 22 * s);
  ctx.fillStyle = rgba(brand.colors.primary, 0.85);
  ctx.fill();
  ctx.strokeStyle = brand.colors.accent;
  ctx.lineWidth = 2.5 * s;
  ctx.stroke();
}

// Stream bar: gold "WATCH LIVE", then (if given) a gold divider and the channel address,
// centred as one group in the green bar, with an optional small note under the address
// (e.g. "(link in bio)"). With no label it's an empty bar (for a sticker).
function linkRow(ctx, L, y, w, label, url, h = STREAM_ROW * L.s, note = '') {
  const { s, brand } = L, x = L.W / 2 - w / 2;
  ctx.save();
  roundRect(ctx, x, y, w, h, Math.min(h / 2, 52 * s));
  ctx.fillStyle = rgba(brand.colors.primary, 0.85);
  ctx.fill();
  ctx.strokeStyle = brand.colors.accent;
  ctx.lineWidth = 2.5 * s;
  ctx.stroke();
  if (!label) return ctx.restore();
  let lsize = 26 * s, lsp = 5 * s, usize = 28 * s;
  const gap = 26 * s, room = w - 70 * s;
  ctx.font = font(L, 'body', 600, lsize);
  let lw = spacedWidth(ctx, label.toUpperCase(), lsp);
  ctx.font = font(L, 'body', 500, usize);
  let uw = url ? ctx.measureText(url).width : 0;
  const total = lw + (url ? gap * 2 + 2 * s + uw : 0), k = Math.min(1, room / total);
  lsize *= k; lsp *= k; usize *= k; lw *= k; uw *= k;
  let gx = L.W / 2 - total * k / 2;
  const withNote = url && note, base = withNote ? y + h * 0.46 : y + h / 2 + 9 * s * k;
  ctx.fillStyle = brand.colors.accent;
  // The label stays vertically centred in the bar even when the address has a note under it
  spaced(ctx, L, label.toUpperCase(), gx, withNote ? y + h / 2 + lsize * 0.36 : base, 'body', 600, lsize, lsp, 'left');
  if (url) {
    gx += lw + gap * k;
    ctx.fillRect(gx, withNote ? y + h * 0.18 : y + h * 0.3, 2 * s, h * (withNote ? 0.64 : 0.4));
    gx += 2 * s + gap * k;
    ctx.fillStyle = brand.colors.text;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = font(L, 'body', 500, usize);
    ctx.fillText(url, gx, base);
    if (withNote) {
      ctx.fillStyle = rgba(brand.colors.text, 0.75);
      spaced(ctx, L, note, gx + uw / 2, base + 32 * s, 'body', 500, 20 * s * k, 1 * s, 'center');
    }
  }
  ctx.restore();
}

// Three columns of [icon] LABEL / value, separated by thin gold rules. A value too long for
// its column (e.g. a venue name) wraps onto two lines before it's shrunk.
// centred: each icon-and-text group sits in the middle of its column instead of at its left.
function iconRow(ctx, L, x, y, w, h, items, centred = false) {
  const { s, brand } = L, colW = w / items.length, r = 34 * s;
  items.forEach(([icon, label, value], i) => {
    const cx = x + i * colW;
    if (i) { ctx.fillStyle = brand.colors.accent; ctx.fillRect(cx, y + 14 * s, 2 * s, h - 28 * s); }
    let ix = cx + 22 * s + r;
    const iy = y + h / 2, tw = cx + colW - (ix + r + 16 * s) - 12 * s;
    const val = valueLines(ctx, L, value, 30 * s, tw);
    if (centred) {
      ctx.font = font(L, 'body', 600, 20 * s);
      const lw = Math.min(tw, spacedWidth(ctx, label, 4 * s));
      ctx.font = font(L, 'body', 600, val.size);
      const groupW = 2 * r + 16 * s + Math.max(lw, ...val.lines.map((t) => ctx.measureText(t).width));
      ix = cx + (colW - groupW) / 2 + r;
    }
    ctx.strokeStyle = brand.colors.accent;
    ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.arc(ix, iy, r, 0, Math.PI * 2); ctx.stroke();
    drawIcon(ctx, icon, ix, iy, r * 0.5, s, brand.colors.accent);
    // Two lines move up so the label and both lines stay centred on the icon
    const two = val.lines.length > 1, tx = ix + r + 16 * s;
    ctx.fillStyle = brand.colors.accent;
    spaced(ctx, L, label, tx, iy - (two ? 20 : 8) * s, 'body', 600, 20 * s, 4 * s, 'left', tw);
    ctx.fillStyle = brand.colors.text;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = font(L, 'body', 600, val.size);
    val.lines.forEach((t, k) => ctx.fillText(t, tx, iy + (two ? 12 * s + k * val.size * 1.15 : 30 * s)));
  });
}

// One line at the full size if it fits; otherwise two balanced lines at up to 85% of it
// (shrinking further only if a line is still too wide), unless one smaller line reads better.
function valueLines(ctx, L, text, max, maxW) {
  const one = fitSize(ctx, L, text, 'body', 600, max, maxW);
  const words = text.split(/\s+/).filter(Boolean);
  if (one >= max || words.length < 2) return { lines: [text], size: one };
  ctx.font = font(L, 'body', 600, 100);
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const wid = Math.max(...pair.map((t) => ctx.measureText(t).width));
    if (!best || wid < best.wid) best = { lines: pair, wid };
  }
  const two = Math.min(max * 0.85, Math.floor(100 * maxW / best.wid));
  return two > one ? { lines: best.lines, size: two } : { lines: [text], size: one };
}

function drawIcon(ctx, kind, x, y, r, s, color) {
  ctx.save();
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2.5 * s; ctx.lineCap = 'round';
  if (kind === 'calendar') {
    ctx.strokeRect(x - r, y - r * 0.75, r * 2, r * 1.75);
    ctx.fillRect(x - r, y - r * 0.75, r * 2, r * 0.45);
    ctx.beginPath(); ctx.moveTo(x - r * 0.5, y - r); ctx.lineTo(x - r * 0.5, y - r * 0.55);
    ctx.moveTo(x + r * 0.5, y - r); ctx.lineTo(x + r * 0.5, y - r * 0.55); ctx.stroke();
  } else if (kind === 'clock') {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - r * 0.6); ctx.moveTo(x, y); ctx.lineTo(x + r * 0.45, y + r * 0.2); ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(x, y - r * 0.25, r * 0.7, Math.PI * 0.85, Math.PI * 2.15);
    ctx.lineTo(x, y + r); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y - r * 0.25, r * 0.25, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// "vs Opponent · date" unless the user typed their own small line.
function subLine(d) {
  return d.subtext || [d.opponent && `vs ${d.opponent}`, d.dateLabel].filter(Boolean).join('  ·  ');
}

// ---------- Text helpers ----------

const FALLBACK = { display: 'Georgia, "Times New Roman", serif', body: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' };

function font(L, role, weight, size) {
  return `${weight} ${Math.round(size)}px "${L.brand.fonts[role]}", ${FALLBACK[role]}`;
}

// Largest size (≤ max) at which the text fits in maxW.
function fitSize(ctx, L, text, role, weight, max, maxW) {
  ctx.font = font(L, role, weight, max);
  const w = ctx.measureText(text).width;
  return w <= maxW ? max : Math.max(12, Math.floor(max * maxW / w));
}

function spacedWidth(ctx, text, sp) {
  return ctx.measureText(text).width + Math.max(0, [...text].length - 1) * sp;
}

// Letter-spaced text drawn character by character (canvas letterSpacing isn't on all phones).
// Shrinks to fit maxW if given. Uses the current fillStyle.
function spaced(ctx, L, text, x, y, role, weight, size, sp, align, maxW) {
  ctx.font = font(L, role, weight, size);
  let w = spacedWidth(ctx, text, sp);
  if (maxW && w > maxW) {
    const k = maxW / w;
    size *= k; sp *= k;
    ctx.font = font(L, role, weight, size);
    w = spacedWidth(ctx, text, sp);
  }
  let cx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  for (const ch of text) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + sp;
  }
}

// Greedy word wrap using the current font, accounting for letter spacing.
// Text with "|" breaks keeps exactly those lines, shrinking the size until the longest fits;
// text without them is word-wrapped at the given size.
function fitLines(ctx, L, text, maxW, size, sp) {
  if (!text.includes('|')) {
    ctx.font = font(L, 'body', 500, size);
    return { lines: wrapLines(ctx, text, maxW, sp), size, sp };
  }
  const lines = text.split('|').map((t) => t.trim()).filter(Boolean);
  ctx.font = font(L, 'body', 500, size);
  const widest = Math.max(...lines.map((t) => spacedWidth(ctx, t, sp)));
  const k = Math.min(1, maxW / widest);
  return { lines, size: size * k, sp: sp * k };
}

// A "|" forces a line break, so wording can be broken exactly where wanted.
function wrapLines(ctx, text, maxW, sp) {
  const lines = [];
  for (const part of text.split('|')) {
    let line = '';
    for (const word of part.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;
      if (line && spacedWidth(ctx, test, sp) > maxW) { lines.push(line); line = word; }
      else line = test;
    }
    if (line) lines.push(line);
  }
  return lines.slice(0, 5);
}

function isDark(hex) {
  const v = parseInt(hex.replace('#', ''), 16);
  return 0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255) < 140;
}

function rgba(hex, a) {
  const v = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Size a logo to fit a box without stretching.
function fitBox(a, maxW, maxH) {
  const r = Math.min(maxW / a.w, maxH / a.h);
  return { w: a.w * r, h: a.h * r };
}

// ---------- Logo loading ----------
// Loads a logo, trims transparent margins (so every logo fills its box the same way) and
// collects warnings for the maintainer about size, format and transparency.

export async function loadLogo(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Logo file not found: ${url}`);
  const blob = await res.blob();
  const img = await blobToImage(blob);
  const warnings = [];
  const iw = img.naturalWidth;
  if (!/\.png$/i.test(url) || blob.type !== 'image/png') warnings.push(`${url} is not a PNG. Use a PNG with a transparent background.`);
  if (iw < 600) warnings.push(`${url} is only ${iw}px wide. Use one at least 1000px wide so it looks crisp.`);
  const logo = trimLogo(img);
  if (logo.opaque) warnings.push(`${url} doesn't seem to have a transparent background.`);
  return { ...logo, warnings };
}

// Stand-in logo for a saved team with no logo file: the club name small over the team name big
// (e.g. CHINGUACOUSY / TIMBERWOLVES) in dark lettering with a white edge, so it reads on any
// circle colour. The team circle frames it like any other logo.
export async function nameBadge(team, brand) {
  const body = `"${brand.fonts.body}", ${FALLBACK.body}`;
  try { await document.fonts.load(`600 100px "${brand.fonts.body}"`); } catch {}
  const W = 1000, c = document.createElement('canvas'), ctx = c.getContext('2d');
  const club = (team.club && team.team ? team.club : '').toUpperCase();
  const name = (team.club && team.team ? team.team : team.name).toUpperCase();
  const fit = (t, max) => {
    ctx.font = `600 ${max}px ${body}`;
    return Math.min(max, Math.floor(max * (W - 40) / ctx.measureText(t).width));
  };
  const big = fit(name, 260), small = club ? Math.min(fit(club, 160), Math.round(big * 0.62)) : 0;
  const gap = small ? Math.round(big * 0.3) : 0, pad = 20;
  c.width = W; c.height = Math.round(pad * 2 + small + gap + big * 1.05);
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
  const line = (t, size, y) => {
    ctx.font = `600 ${size}px ${body}`;
    ctx.lineWidth = Math.max(6, size * 0.12); ctx.strokeStyle = '#FFFFFF'; ctx.strokeText(t, W / 2, y);
    ctx.fillStyle = '#1C1C1C'; ctx.fillText(t, W / 2, y);
  };
  if (small) {
    line(club, small, pad + small * 0.85);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(W * 0.3 - 4, pad + small + gap / 2 - 7, W * 0.4 + 8, 14);
    ctx.fillStyle = '#1C1C1C'; ctx.fillRect(W * 0.3, pad + small + gap / 2 - 3, W * 0.4, 6);
  }
  line(name, big, pad + small + gap + big * 0.85);
  return { ...trimLogo(c), warnings: [] };
}

// A logo picked from the device (e.g. another team's), trimmed the same way.
export async function logoFromFile(file) {
  return trimLogo(await blobToImage(file));
}

function trimLogo(img) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;   // an <img> or a canvas
  const c = document.createElement('canvas');
  c.width = iw; c.height = ih;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const { data } = ctx.getImageData(0, 0, iw, ih);
  const alpha = (x, y) => data[(y * iw + x) * 4 + 3];
  const opaque = [alpha(0, 0), alpha(iw - 1, 0), alpha(0, ih - 1), alpha(iw - 1, ih - 1)].every((v) => v === 255);
  let x0 = iw, y0 = ih, x1 = -1, y1 = -1;
  for (let y = 0; y < ih; y++) {
    for (let x = 0; x < iw; x++) {
      if (data[(y * iw + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = iw - 1; y1 = ih - 1; }
  const tw = x1 - x0 + 1, th = y1 - y0 + 1;
  const k = Math.min(1, 1600 / Math.max(tw, th));
  const out = document.createElement('canvas');
  out.width = Math.round(tw * k); out.height = Math.round(th * k);
  const octx = out.getContext('2d');
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(c, x0, y0, tw, th, 0, 0, out.width, out.height);
  c.width = c.height = 0;
  return { img: out, w: out.width, h: out.height, opaque };
}

export function blobToImage(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read image')); };
    img.src = url;
  });
}
