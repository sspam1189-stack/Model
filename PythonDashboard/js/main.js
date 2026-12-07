// Shared utilities, data fetching, NBA/NFL game rendering

// ─── Dense-table auto-fitter ──────────────────────────────────────────────
// Many of our cards render tables with 10–18 columns; on phone widths the
// natural minimum width exceeds the card width and content gets cut off
// (see e.g. NBA Player Props "Result" column). This module shrinks the
// table's font until it fits its container — no horizontal scroll, no
// hidden columns. Fits on insert (via MutationObserver) and re-fits on
// viewport resize / orientation change.
(function() {
  const tracked = new Set();
  const minFont = 6;
  const startFont = 13;

  // Fit one table in isolation: returns the font size at which it fits
  // its container. Temporarily switches the table to natural sizing for
  // measurement (a width:100% inline style hides true overflow because
  // the browser shrinks columns to fit and lets cell content overflow
  // visually instead).
  function measureFontFor(tbl) {
    if (!tbl || !tbl.parentElement || !document.body.contains(tbl)) return startFont;
    const parent = tbl.parentElement;
    // clientWidth includes the parent's own padding, so a `padding:12px 16px`
    // wrapper would over-report the space actually available to a child with
    // width:100%. Subtract the padding to get true content-area width.
    const ps = getComputedStyle(parent);
    const padLeft = parseFloat(ps.paddingLeft) || 0;
    const padRight = parseFloat(ps.paddingRight) || 0;
    const available = parent.clientWidth - padLeft - padRight;
    if (available <= 0) return startFont;
    const cells = tbl.querySelectorAll('th, td');
    if (!cells.length) return startFont;

    const origWidth = tbl.style.width;
    const origMaxWidth = tbl.style.maxWidth;
    const origTableLayout = tbl.style.tableLayout;
    tbl.style.width = 'max-content';
    tbl.style.maxWidth = 'none';
    tbl.style.tableLayout = 'auto';

    const setSize = (px) => cells.forEach(c => c.style.setProperty('font-size', px + 'px', 'important'));
    let fontSize = startFont;
    setSize(fontSize);
    let guard = 0;
    while (tbl.scrollWidth > available + 1 && fontSize > minFont && guard < 60) {
      fontSize -= 0.5;
      setSize(fontSize);
      guard++;
    }

    tbl.style.width = origWidth;
    tbl.style.maxWidth = origMaxWidth;
    tbl.style.tableLayout = origTableLayout;
    return fontSize;
  }

  // Apply a font size to every cell in a table.
  function applyFont(tbl, px) {
    if (!tbl) return;
    tbl.querySelectorAll('th, td').forEach(c => c.style.setProperty('font-size', px + 'px', 'important'));
  }

  // Fit a table AND all of its sibling tables in the same card to a
  // single font size — the smallest needed across the group. Two tables
  // sharing the same headers should render with identical typography even
  // if their column data differs in width.
  function fitTable(tbl) {
    if (!tbl || !tbl.parentElement || !document.body.contains(tbl)) return;
    const card = tbl.closest('.card, .card-games, .card-picks, .card-recap') || tbl.parentElement;
    const group = Array.from(card.querySelectorAll('table'));
    let minNeeded = startFont;
    for (const t of group) {
      const fs = measureFontFor(t);
      if (fs < minNeeded) minNeeded = fs;
    }
    for (const t of group) applyFont(t, minNeeded);
  }

  function track(tbl) {
    if (!tbl || tracked.has(tbl)) return;
    tracked.add(tbl);
    requestAnimationFrame(() => fitTable(tbl));
  }

  function inDenseCard(node) {
    return node && node.closest && node.closest('.card, .card-games, .card-picks, .card-recap');
  }

  function sweep(root) {
    (root || document).querySelectorAll('.card table, .card-games table, .card-picks table, .card-recap table').forEach(track);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => sweep());
  } else {
    sweep();
  }

  const observer = new MutationObserver(records => {
    for (const r of records) {
      for (const node of r.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.tagName === 'TABLE' && inDenseCard(node)) {
          track(node);
        } else if (node.querySelectorAll) {
          node.querySelectorAll('table').forEach(t => {
            if (inDenseCard(t)) track(t);
          });
        }
      }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      for (const t of [...tracked]) {
        if (!document.body.contains(t)) { tracked.delete(t); continue; }
        fitTable(t);
      }
    }, 150);
  });

  window.fitTableToContainer = fitTable;
})();

const SOURCES = {
  fullseason: {
    name: 'pyFull',
    local: 'data/fullseason.json',
    remote: 'https://raw.githubusercontent.com/sspam1189-stack/Model/main/pyFull/data/history.json',
    repo: 'https://github.com/sspam1189-stack/Model'
  },
  'fullseason-ko': {
    name: 'NBA Full KalmanOff',
    local: 'data/fullseason-kalmanoff.json',
    remote: 'https://raw.githubusercontent.com/sspam1189-stack/Model/main/pyFullKalmanOff/data/history.json',
    repo: 'https://github.com/sspam1189-stack/Model'
  },
  'fullseason-dnet': {
    name: 'NBA Full dNET',
    local: 'data/fullseason-dnet.json',
    remote: 'https://raw.githubusercontent.com/sspam1189-stack/Model/main/pyFullDNET/data/history.json',
    repo: 'https://github.com/sspam1189-stack/Model'
  },
  'fullseason-ratings': {
    name: 'NBA Full Ratings',
    local: 'data/fullseason-ratings.json',
    remote: 'https://raw.githubusercontent.com/sspam1189-stack/Model/main/pyFullRatings/data/history.json',
    repo: 'https://github.com/sspam1189-stack/Model'
  },
  'fullseason-ke': {
    name: 'NBA Full KalmanEarly',
    local: 'data/fullseason-kalmanearly.json',
    remote: 'https://raw.githubusercontent.com/sspam1189-stack/Model/main/pyFullKalmanEarly/data/history.json',
    repo: 'https://github.com/sspam1189-stack/Model'
  },
  nfl: {
    name: 'pyNFL',
    local: 'data/nfl.json',
    remote: 'https://raw.githubusercontent.com/sspam1189-stack/Model/main/pyNFL/data/nfl.json',
    repo: 'https://github.com/sspam1189-stack/Model'
  },
  'nba-props': {
    name: 'NBA Props',
    local: 'data/nba-props.json',
    remote: 'https://raw.githubusercontent.com/sspam1189-stack/Model/main/pyNBAPROPS/data/nba-props.json',
    repo: 'https://github.com/sspam1189-stack/Model'
  },
  'nba-systems': {
    name: 'NBA Systems',
    local: 'data/nba-systems.json',
    remote: 'https://raw.githubusercontent.com/sspam1189-stack/Model/main/pyFull/data/nba-systems.json',
    repo: 'https://github.com/sspam1189-stack/Model'
  },
  'wnba-props': {
    name: 'WNBA Props',
    local: 'data/wnba-props.json',
    remote: 'https://raw.githubusercontent.com/sspam1189-stack/Model/main/pyWNBAPROPS/data/wnba-props.json',
    repo: 'https://github.com/sspam1189-stack/Model'
  },
  'wnba-full': {
    name: 'WNBA Full',
    local: 'data/wnba-full.json',
    remote: 'https://raw.githubusercontent.com/sspam1189-stack/Model/main/pyWNBAFull/data/history.json',
    repo: 'https://github.com/sspam1189-stack/Model'
  },
  'nfl-props': {
    name: 'NFL Props',
    local: 'data/nfl-props.json',
    remote: 'https://raw.githubusercontent.com/sspam1189-stack/Model/main/pyNFL/data/nfl-props.json',
    repo: 'https://github.com/sspam1189-stack/Model'
  },
  'mlb-props': {
    name: 'MLB Props',
    local: 'data/mlb-props.json',
    remote: 'https://raw.githubusercontent.com/sspam1189-stack/Model/main/MLBstrikeouts/data/mlb-props.json',
    repo: 'https://github.com/sspam1189-stack/Model'
  },
  'mlb-props-w01c26': {
    name: 'MLB Props (Whiff .1/Cap26)',
    local: 'data/mlb-props_w01c26.json',
    remote: 'https://raw.githubusercontent.com/sspam1189-stack/Model/main/MLBstrikeouts/data/mlb-props_w01c26.json',
    repo: 'https://github.com/sspam1189-stack/Model'
  },
  'mlb-props-cv125c25': {
    name: 'MLB Props (CSW .1 Old)',
    local: 'data/mlb-props_cv125c25.json',
    remote: 'https://raw.githubusercontent.com/sspam1189-stack/Model/main/MLBstrikeouts/data/mlb-props_cv125c25.json',
    repo: 'https://github.com/sspam1189-stack/Model'
  },
  'mlb-batter-props': {
    name: 'MLB Batter Props',
    local: 'data/mlb-props.json',
    remote: 'https://raw.githubusercontent.com/sspam1189-stack/Model/main/MLBstrikeouts/data/mlb-props.json',
    repo: 'https://github.com/sspam1189-stack/Model'
  }
};

const SUMMARY_SOURCES = {};

let cache = {};
let sourceMeta = {};
let summaryCache = {};
let summaryMeta = {};
// Opens on NBA Full Season (first league) since 2026-10-20; league order is
// NBA, WNBA, NFL, MLB (index.html). MLB K's CSW .1
// (VAR 1.20 / cap 26) is the live K model; CSW .1 Old and Whiff .1/Cap26 are
// shadows, their tab buttons hidden (display:none in index.html) — still
// run + publish. Keep this in sync with the tab marked .active in index.html.
let activeTab = 'nba-preview';  // default page: NBA Picks
let viewMode = 'today';
let historyPage = 0;
const DAYS_PER_PAGE = 7;

// ─── Generic Season Filter (shared across ALL tabs) ───
let seasonFilter = activeTab === 'fullseason' ? 'current' : 'all';  // same rule as the tab click handler
// NBA Full Season opens on the current season ('current'), not on every season
// blended: the daily rollover archives last season out of the live file, so the
// two are different records. effectiveSeason() resolves it; the archived
// seasons are published to data/archive/ and loaded on demand.
let nbaCurrentSeason = null;
let nbaArchivedSeasons = [];
let nbaArchiveManifestLoaded = false;
const nbaArchiveLoaded = new Set();
function effectiveSeason() {
  if (seasonFilter !== 'current') return seasonFilter;
  return (activeTab === 'fullseason' && nbaCurrentSeason) || 'all';
}
let nflWeekFilter = 'latest';
let nflSystemFilter = 'all';   // which situational system to show ('all' = every one)
let nflShowModel = false;      // the projection is reference-only; collapsed by default
let nflHistoryWeekFilter = 'all';
let teamPicksFilter = null; // selected team for the Team Picks browser; null = not yet chosen
let spreadTrendsTab = 'weekly'; // active tab for the combined Weekly/Rolling card
let expandedTrendKey = null; // week/window row expanded to reveal its picks
let teamPicksDayFilter = ''; // YYYYMMDD day filtering the Team Picks browser; '' = any day
let teamPicksMonthFilter = 'all'; // month key (YYYYMM) filtering the Team Picks browser
let teamPicksSideFilter = 'all'; // 'all' | 'fav' | 'dog' filtering the Team Picks browser
let teamPicksLocationFilter = 'all'; // 'all' | 'home' | 'away' filtering the Team Picks browser
let teamPicksBucketFilter = 'all';
// Team Picks browser paging (user, 2026-09-02): 25 rows a page. The browser
// is a full season game log and was rendering every row at once.
let teamPicksPage = 0;
const TEAM_PICKS_PAGE_SIZE = 25;   // rows a page in the Team Picks browser

// NBA playoff cutoff per season (play-in day 1; play-in + playoffs count as
// playoffs), keyed by the season's start year. A single fixed date made every
// pick of every later season a "playoff" pick. Keep in sync with
// PLAYOFF_START in pyFull/scripts/sources/season_type.py. 2026-27 is still
// provisional there too.
const PLAYOFF_CUTOFFS = { 2025: '20260414', 2026: '20270414' };

// Is this YYYYMMDD date in its season's playoffs? WNBA's regular season runs
// May-Sept, so it never splits (every pick counts as regular season).
function isPlayoffDate(date) {
  if (activeTab === 'wnba-full') return false;
  const d = String(date || '');
  if (d.length < 8) return false;
  const y = parseInt(d.slice(0, 4), 10), m = parseInt(d.slice(4, 6), 10);
  const startYear = m >= 10 ? y : y - 1;
  const cutoff = PLAYOFF_CUTOFFS[startYear] || `${startYear + 1}0414`;
  return d >= cutoff;
}

function filterRunsBySegment(runs) {
  const seg = (typeof window !== 'undefined' && window.__recordFilter) || 'total';
  if (seg === 'total') return runs;
  if (seg === 'regular') return runs.filter(r => !isPlayoffDate(r.date));
  if (seg === 'playoffs') return runs.filter(r => isPlayoffDate(r.date));
  return runs;
}

// 3-letter team aliases keep matchup columns from blowing out card width.
// Apply to NBA + common NCAA names; unknown teams fall through unchanged.
const TEAM_ALIASES = {
  // NBA
  'Atlanta Hawks':'ATL','Boston Celtics':'BOS','Brooklyn Nets':'BKN',
  'Charlotte Hornets':'CHA','Chicago Bulls':'CHI','Cleveland Cavaliers':'CLE',
  'Dallas Mavericks':'DAL','Denver Nuggets':'DEN','Detroit Pistons':'DET',
  'Golden State Warriors':'GSW','Houston Rockets':'HOU','Indiana Pacers':'IND',
  'LA Clippers':'LAC','Los Angeles Clippers':'LAC','Los Angeles Lakers':'LAL',
  'Memphis Grizzlies':'MEM','Miami Heat':'MIA','Milwaukee Bucks':'MIL',
  'Minnesota Timberwolves':'MIN','New Orleans Pelicans':'NOP',
  'New York Knicks':'NYK','Oklahoma City Thunder':'OKC','Orlando Magic':'ORL',
  'Philadelphia 76ers':'PHI','Phoenix Suns':'PHX','Portland Trail Blazers':'POR',
  'Sacramento Kings':'SAC','San Antonio Spurs':'SAS','Toronto Raptors':'TOR',
  'Utah Jazz':'UTA','Washington Wizards':'WAS',
};
function teamAlias(name) {
  if (!name) return '';
  return TEAM_ALIASES[name] || name;
}
// Replace any known team name occurrences inside a free-form string
// (e.g. spread picks like "Philadelphia 76ers -10.5" → "PHI -10.5").
function aliasInText(text) {
  if (!text) return text;
  let out = String(text);
  for (const full in TEAM_ALIASES) {
    if (out.indexOf(full) === -1) continue;
    out = out.split(full).join(TEAM_ALIASES[full]);
  }
  return out;
}

function setSeasonFilter(val) {
  seasonFilter = val;
  // Changing one filter shouldn't move another. "latest" and "all" mean the
  // same thing in any season, so they carry over untouched. A specific week
  // can't: its option value is season-scoped ("2025_9" vs "9"), so it would no
  // longer match anything and has to fall back.
  if (nflWeekFilter !== 'latest' && nflWeekFilter !== 'all') nflWeekFilter = 'latest';
  nflHistoryWeekFilter = 'all';
  historyPage = 0;
  render();
}

function setTeamPicksFilter(team) {
  teamPicksFilter = team;
  teamPicksPage = 0;
  render();
}

function setSpreadTrendsTab(tab) {
  spreadTrendsTab = tab;
  expandedTrendKey = null;
  render();
}

function toggleTrendRow(key) {
  expandedTrendKey = expandedTrendKey === key ? null : key;
  render();
}

function setTeamPicksMonthFilter(month) {
  teamPicksMonthFilter = month;
  teamPicksDayFilter = '';
  teamPicksPage = 0;
  render();
}

// Day picker value is YYYY-MM-DD ('' when cleared); a day overrides the month.
function setTeamPicksDayFilter(val) {
  teamPicksDayFilter = (val || '').replace(/-/g, '');
  if (teamPicksDayFilter) teamPicksMonthFilter = 'all';
  teamPicksPage = 0;
  render();
}

function setTeamPicksSideFilter(side) {
  teamPicksSideFilter = side;
  teamPicksPage = 0;
  render();
}

function setTeamPicksLocationFilter(location) {
  teamPicksLocationFilter = location;
  teamPicksPage = 0;
  render();
}

function setTeamPicksBucketFilter(bucket) {
  teamPicksBucketFilter = bucket;
  teamPicksPage = 0;
  render();
}

// Parse a week filter value that may be "3" or "2023_3" (season_week)
function parseNflWeekFilter(val) {
  if (val.includes('_')) {
    const [s, w] = val.split('_');
    return { season: parseInt(s), week: parseInt(w) };
  }
  return { season: null, week: parseInt(val) };
}

function setNflWeekFilter(val) {
  nflWeekFilter = val;
  render();
}

function setNflHistoryWeekFilter(val) {
  nflHistoryWeekFilter = val;
  historyPage = 0;
  render();
}

function nflWeekLabel(weekNum, run) {
  // For playoff weeks use round name; for regular season use "Week N"
  if (run && run.playoffRound) return run.playoffRound;
  if (weekNum > 18) {
    const names = { 19: 'Wild Card', 20: 'Divisional', 21: 'Conference Championship', 22: 'Super Bowl' };
    return names[weekNum] || `Week ${weekNum}`;
  }
  return `Week ${weekNum}`;
}

function nflWeekSelector(runs) {
  if (activeTab !== 'nfl') return '';
  const showSeason = seasonFilter === 'all';
  // Burn-in weeks are listed too: the situational systems have no warm-up
  // and do produce plays in weeks 1-3, even though model picks there don't count.
  const weeks = runs
    .map(r => {
      const base = nflWeekLabel(r.week, r);
      const label = showSeason && r.season ? `${r.season} ${base}` : base;
      const val = showSeason && r.season ? `${r.season}_${r.week}` : String(r.week);
      return { week: r.week, season: r.season || 0, label, val, playoff: r.playoff };
    })
    // Newest first — the current week is the one you open this to reach, and
    // ascending buried it three seasons down the list.
    .sort((a, b) => a.season !== b.season ? b.season - a.season : b.week - a.week);
  if (weeks.length <= 1) return '';
  let opts = `<option value="latest" ${nflWeekFilter === 'latest' ? 'selected' : ''}>Latest</option>`;
  opts += `<option value="all" ${nflWeekFilter === 'all' ? 'selected' : ''}>All Weeks</option>`;
  for (const w of weeks) {
    opts += `<option value="${w.val}" ${nflWeekFilter === w.val ? 'selected' : ''}>${w.label}</option>`;
  }
  return `<select onchange="setNflWeekFilter(this.value)" style="background:#1e1e1e;color:#e0e0e0;border:1px solid #444;border-radius:6px;padding:4px 10px;font-size:13px;margin-left:6px;cursor:pointer">${opts}</select>`;
}

function nflHistoryWeekSelector(runs) {
  if (activeTab !== 'nfl') return '';
  const showSeason = seasonFilter === 'all';
  const seen = new Map();
  for (const r of runs) {
    if (r.burnIn) continue;
    const base = nflWeekLabel(r.week, r);
    const label = showSeason && r.season ? `${r.season} ${base}` : base;
    const val = showSeason && r.season ? `${r.season}_${r.week}` : String(r.week);
    if (!seen.has(val)) {
      seen.set(val, { label, season: r.season || 0, week: r.week });
    }
  }
  const weeks = [...seen.entries()].sort((a, b) =>
    a[1].season !== b[1].season ? b[1].season - a[1].season : b[1].week - a[1].week
  );
  if (weeks.length <= 1) return '';
  let opts = `<option value="all" ${nflHistoryWeekFilter === 'all' ? 'selected' : ''}>All Weeks</option>`;
  for (const [val, info] of weeks) {
    opts += `<option value="${val}" ${nflHistoryWeekFilter === val ? 'selected' : ''}>${info.label}</option>`;
  }
  return `<select onchange="setNflHistoryWeekFilter(this.value)" style="background:#1e1e1e;color:#e0e0e0;border:1px solid #444;border-radius:6px;padding:4px 10px;font-size:13px;margin-left:6px;cursor:pointer">${opts}</select>`;
}

// Derive NBA/NCAA season label from a date string like "20260324"
// NBA season runs Oct-Jun: Oct-Dec = first year, Jan-Sep = second year
// e.g. "20251015" -> "2025-26", "20260324" -> "2025-26"
function nbaSeason(dateStr) {
  if (!dateStr || dateStr.length < 8) return null;
  const y = parseInt(dateStr.slice(0, 4));
  const m = parseInt(dateStr.slice(4, 6));
  // Oct (10) through Dec (12) = start of season year Y
  // Jan (1) through Sep (9) = end of season year Y-1
  if (m >= 10) {
    return `${y}-${String(y + 1).slice(2)}`;
  } else {
    return `${y - 1}-${String(y).slice(2)}`;
  }
}

// For NFL, the season field is already on the run object
function getRunSeason(run) {
  if (activeTab === 'nfl') {
    return run.season ? String(run.season) : null;
  }
  // NBA / NCAA / fullseason: derive from date
  return nbaSeason(run.date);
}

function filterBySeason(runs) {
  const sf = effectiveSeason();
  if (sf === 'all') return runs;
  return runs.filter(r => getRunSeason(r) === String(sf));
}

function seasonSelector(runs) {
  // Newest first. NBA-style labels ("2025-26") reverse-sort correctly as strings.
  const found = runs.map(r => getRunSeason(r)).filter(Boolean);
  // Archived NBA seasons are listed even before their runs are loaded.
  if (activeTab === 'fullseason') found.push(...nbaArchivedSeasons);
  const seasons = [...new Set(found)].sort().reverse();
  // NBA Full Season always shows it, so the control is there before rollover.
  if (seasons.length < (activeTab === 'fullseason' ? 1 : 2)) return '';
  const sf = effectiveSeason();
  let opts = `<option value="all" ${sf === 'all' ? 'selected' : ''}>All Seasons</option>`;
  for (const s of seasons) {
    opts += `<option value="${s}" ${String(sf) === String(s) ? 'selected' : ''}>${s}</option>`;
  }
  return `<select onchange="setSeasonFilter(this.value)" style="background:#1e1e1e;color:#e0e0e0;border:1px solid #444;border-radius:6px;padding:4px 10px;font-size:13px;margin-left:10px;cursor:pointer">${opts}</select>`;
}

// ─── Shared props-page controls ───
// NBA, WNBA and NFL props are three separate render paths, so anything built
// per-file drifts apart. The player search lives here once and is used by all
// of them, which is what keeps the three toolbars actually consistent rather
// than merely similar.
const PROPS_CONTROL_STYLE =
  'padding:6px 12px;border-radius:6px;background:rgba(255,255,255,0.06);' +
  'color:#fff;border:1px solid rgba(255,255,255,0.1);font-size:13px;outline:none';

function makePlayerSearch(onChange) {
  const input = document.createElement('input');
  input.type = 'search';
  input.placeholder = 'Search player…';
  input.setAttribute('aria-label', 'Search player');
  input.style.cssText = PROPS_CONTROL_STYLE + ';min-width:170px';
  // debounce so a long name doesn't re-render the table on every keystroke
  let t = null;
  input.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(onChange, 120);
  });
  return input;
}

// Case- and accent-insensitive substring match on the player's name.
function playerMatches(pick, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  const norm = s => String(s || '').toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
  return norm(pick.player).includes(norm(q));
}

// ─── League selection ───
// Thirteen tabs in one row was unreadable. The nav is two levels now: pick a
// league, then a model within it. Only the active league's tabs are mounted,
// so the second row stays short. A league with no visible tabs (NCAA has no
// data) hides its own button rather than leading to an empty row.
function visibleTabsIn(group) {
  return [...group.querySelectorAll('.tab')].filter(t => t.style.display !== 'none');
}

function setLeague(name, { selectFirstTab = true } = {}) {
  document.querySelectorAll('.tab-group').forEach(g => {
    g.classList.toggle('is-active', g.getAttribute('aria-label') === name);
  });
  document.querySelectorAll('.league').forEach(b => {
    const on = b.dataset.league === name;
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (!selectFirstTab) return;
  const group = [...document.querySelectorAll('.tab-group')]
    .find(g => g.getAttribute('aria-label') === name);
  const tabs = group ? visibleTabsIn(group) : [];
  // keep the current tab if it already belongs to this league
  if (tabs.some(t => t.dataset.tab === activeTab)) return;
  if (tabs.length) tabs[0].click();
}

function leagueOf(tabEl) {
  const g = tabEl && tabEl.closest('.tab-group');
  return g ? g.getAttribute('aria-label') : null;
}

document.querySelectorAll('.league').forEach(btn => {
  const group = [...document.querySelectorAll('.tab-group')]
    .find(g => g.getAttribute('aria-label') === btn.dataset.league);
  // no data for this league -> no button
  if (!group || !visibleTabsIn(group).length) { btn.style.display = 'none'; return; }
  btn.addEventListener('click', () => setLeague(btn.dataset.league));
});

// Tab switching
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => {
      t.classList.remove('active');
      t.removeAttribute('aria-current');
    });
    tab.classList.add('active');
    tab.setAttribute('aria-current', 'page');
    activeTab = tab.dataset.tab;
    const lg = leagueOf(tab);
    if (lg) setLeague(lg, { selectFirstTab: false });
    historyPage = 0;
    viewMode = 'today';
    seasonFilter = tab.dataset.tab === 'fullseason' ? 'current' : 'all';
    nflWeekFilter = 'latest';
    nflHistoryWeekFilter = 'all';
    render();
  });
});

// mount the league that owns whichever tab starts active
setLeague(leagueOf(document.querySelector('.tab.active')) || 'NBA',
          { selectFirstTab: false });

async function fetchData(key) {
  if (cache[key]) return cache[key];
  const cfg = SOURCES[key];
  if (!cfg) return null;
  const bust = `?t=${Date.now()}`;
  const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  const attempts = isLocal ? [
    { mode: 'local', url: cfg.local + bust, label: 'Local snapshot' },
    { mode: 'remote', url: cfg.remote + bust, label: 'GitHub raw fallback' },
  ] : [
    { mode: 'local', url: cfg.local + bust, label: 'Local snapshot' },
    { mode: 'remote', url: cfg.remote + bust, label: 'GitHub raw fallback' },
  ];
  let lastErr = '';
  try {
    for (const attempt of attempts) {
      try {
        const resp = await fetch(attempt.url, { cache: 'no-store' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();
        // Props feeds have data.props, game feeds have data.runs
        const isProps = key.includes('props');
        if (!data || (!isProps && !Array.isArray(data.runs)) || (isProps && !Array.isArray(data.props))) throw new Error('Invalid feed shape');
        cache[key] = data;
        sourceMeta[key] = {
          mode: attempt.mode,
          label: attempt.label,
          url: attempt.url,
          fetchedAt: new Date().toISOString(),
        };
        return data;
      } catch (err) {
        lastErr = `${attempt.label}: ${err.message || String(err)}`;
      }
    }
  } catch (e) {
    lastErr = e.message || String(e);
  }
  sourceMeta[key] = {
    mode: 'error',
    label: 'Unavailable',
    url: cfg.remote,
    error: lastErr || 'Unknown fetch error'
  };
  console.error(`Failed to load ${key}:`, lastErr);
  return null;
}

async function fetchModelSummary(key) {
  if (summaryCache[key]) return summaryCache[key];
  const cfg = SUMMARY_SOURCES[key];
  if (!cfg) return null;
  try {
    const resp = await fetch(cfg.remote + `?t=${Date.now()}`, { cache: 'no-store' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    if (!data || !Array.isArray(data.results) || !data.results.length) {
      throw new Error('Invalid summary shape');
    }
    summaryCache[key] = data;
    summaryMeta[key] = { ok: true, fetchedAt: new Date().toISOString() };
    return data;
  } catch (e) {
    summaryMeta[key] = { ok: false, error: e.message || String(e) };
    return null;
  }
}

// ─── Helpers ───
function esc(v) { return String(v ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function fmtNum(v, d) { return Number.isFinite(v) ? v.toFixed(d) : '\u2014'; }
function winPct(w, l) { return (w + l) > 0 ? (100 * w / (w + l)) : 0; }
function fmtPct(v) { return Number.isFinite(v) ? v.toFixed(2) + '%' : '\u2014'; }
// two decimals, cut not rounded, so a 57.997% pass never reads as 58.00%
function fmtProb(v) { return Number.isFinite(v) ? (Math.floor(v * 10000 + 1e-6) / 100).toFixed(2) + '%' : '\u2014'; }
// Per-pick unit calculation using risk-to-win-1u convention (industry std).
//   + odds: risk 1u to win (odds/100)u   → WIN +odds/100, LOSS -1
//   - odds: risk (|odds|/100)u to win 1u → WIN +1, LOSS -|odds|/100
function pickUnit(p) {
  if (!p || !p.result || (p.result !== 'WIN' && p.result !== 'LOSS')) return 0;
  const o = (p.odds !== null && p.odds !== undefined) ? Number(p.odds) : -110;
  const win = p.result === 'WIN';
  const stake = (p.stake && p.stake > 0) ? p.stake : 1;
  if (o > 0) return (win ? (o / 100) : -1) * stake;
  return (win ? 1 : -(Math.abs(o) / 100)) * stake;
}
function calcUnits(w, l, picks) {
  if (Array.isArray(picks) && picks.length) {
    const u = picks.reduce((a, p) => a + pickUnit(p), 0);
    return Math.round(u * 100) / 100;
  }
  // Fallback: -110 assumption (risk-to-win-1u): WIN=+1u, LOSS=-1.1u
  return Math.round((w - l * 1.1) * 100) / 100;
}
// Units at each pick's real stake (2u / 1u where the model has stake tiers,
// else 1u), -110 pricing. All model-tab records use this (2026-11-11).
function stakedUnits(picks) {
  return Math.round(picks.reduce((a, p) => a + pickUnit({ result: p.result, odds: p.odds, stake: p.stake || 1 }), 0) * 100) / 100;
}
function fmtUnits(u) { return (u >= 0 ? '+' : '') + u.toFixed(2) + 'u'; }
function confBadge(conf) {
  const c = String(conf || '').toLowerCase();
  const cls = c === 'elite' ? 'b-elite' : c === 'high' ? 'b-high' : 'b-pass';
  return `<span class="badge ${cls}">${(c || 'N/A').toUpperCase()}</span>`;
}
// Stake tier: a fired pick whose pCover clears the sport's elite cut is staked
// 2u, the rest 1u. Cuts are per-model (NBA 0.65: elite band 68% vs 59% below;
// WNBA 0.72: ~75% vs ~58%) — see each model's defaults.ELITE_STAKE_CUT. Derived
// from pCover so historical picks mark correctly. Other tabs stay flat 1u.
// NOTE: this is a display/staking overlay only — the headline record uses
// calcUnits (flat, model ATS accuracy) and is NOT restated by the tier.
function eliteStakeCut() {
  if (activeTab === 'wnba-full') return 0.72;
  if (activeTab === 'fullseason' || activeTab === 'fullseason-ko' || activeTab === 'fullseason-dnet' || activeTab === 'fullseason-ke' || activeTab === 'fullseason-ratings') return 0.65;
  return null;
}
// Fire floor: min P(cover) for a pick to fire (bet), from each model's probHigh.
// Used as the lower bound of the 1u stake tier label.
function fireThreshold() {
  if (activeTab === 'wnba-full') return 0.62;
  if (activeTab === 'fullseason' || activeTab === 'fullseason-ko' || activeTab === 'fullseason-dnet' || activeTab === 'fullseason-ke' || activeTab === 'fullseason-ratings') return 0.58;
  return null;
}
function stakeUnits(pCover) {
  const cut = eliteStakeCut();
  return (cut != null && pCover != null && pCover >= cut) ? 2 : 1;
}
function pickStake(g, pCover) {
  if (eliteStakeCut() == null) return 1;
  return (g && g.stakeUnits) ? g.stakeUnits : stakeUnits(pCover);
}
function stakeBadge(pCover) {
  const cut = eliteStakeCut();
  if (cut == null || pCover == null) return '';
  const two = pCover >= cut;
  const bg = two ? '#f59e0b' : '#475569';
  return `<span class="badge" style="background:${bg};color:#0b1220" title="Recommended stake — elite (P≥${Math.round(cut*100)}%) = 2u, else 1u">${two ? '2U' : '1U'}</span>`;
}
function resultBadge(result) {
  if (!result) return '';
  const r = result.toLowerCase();
  return `<span class="result-badge ${r}">${result}</span>`;
}
function unitClass(u) { return u > 0 ? 'win-text' : u < 0 ? 'loss-text' : ''; }
function pctClass(p) { return p >= 55 ? 'win-text' : p <= 50 ? 'loss-text' : ''; }
function isActionable(conf) {
  const c = String(conf || '').trim().toLowerCase();
  // 'pick' is the NFL engine's single-tier label; 'high'/'elite' are the
  // legacy two-tier values kept so previously graded history still counts.
  return c === 'pick' || c === 'elite' || c === 'high';
}

function parseSpreadPick(pick) {
  const m = pick.match(/^(.+?)\s+([+-])(\d+(?:\.\d+)?)$/);
  if (!m) return null;
  return { team: m[1], sign: m[2], spread: parseFloat(m[3]) };
}



function gradeSpread(g) {
  if (!Number.isFinite(g.homeScore) || !Number.isFinite(g.awayScore)) return null;
  if (!g.sPick || g.sPick === 'PASS') return null;
  const parsed = parseSpreadPick(g.sPick);
  if (!parsed) return g.sResult || null;
  const margin = g.homeScore - g.awayScore;
  const isHome = parsed.team === g.home;
  const spreadVal = parsed.sign === '-' ? -parsed.spread : parsed.spread;
  const covered = isHome ? margin + spreadVal : -margin + spreadVal;
  if (covered > 0) return 'WIN';
  if (covered < 0) return 'LOSS';
  return 'PUSH';
}

// Grade the model's LEANED side (higher cover prob) against the closing line —
// the hypothetical result of a game the model did not fire a pick on. leanHome
// = did the model lean the home side. Convention: line is the home spread, so
// home covers iff (homeMargin + line) > 0.
function gradeLeanSide(g, leanHome) {
  if (!Number.isFinite(g.homeScore) || !Number.isFinite(g.awayScore) || !Number.isFinite(g.line)) return null;
  const val = (g.homeScore - g.awayScore) + g.line;
  if (val === 0) return 'PUSH';
  const homeCovers = val > 0;
  return (leanHome ? homeCovers : !homeCovers) ? 'WIN' : 'LOSS';
}


// ─── Data Computations ───

function getGradedPicks(runs) {
  const picks = [];
  for (const r of runs) {
    if (r.burnIn) continue;
    for (const g of r.games || []) {
      if (g.status === 'MISSING_ODDS' || g.status === 'SKIPPED' || g.status === 'POSTPONED') continue;
      if (!Number.isFinite(g.homeScore) || !Number.isFinite(g.awayScore)) continue;
      picks.push({ date: r.date, dateDisplay: r.dateDisplay, ...g });
    }
  }
  return picks;
}

function tallyPicks(picks, { conf = null, side = null, stake = null } = {}) {
  const confKey = conf ? String(conf).trim().toLowerCase() : null;
  let w = 0, l = 0, p = 0;
  const matched = [];
  const matchedStaked = [];   // same picks at their recommended stake (1u / 2u)
  for (const g of picks) {
    if (!g.sPick || g.sPick === 'PASS') continue;
    if (!isActionable(g.sConf)) continue;
    if (confKey && String(g.sConf || '').trim().toLowerCase() !== confKey) continue;
    if (side) {
      const parsed = parseSpreadPick(g.sPick);
      if (!parsed) continue;
      const pickSide = parsed.sign === '-' ? 'fav' : 'dog';
      if (pickSide !== side) continue;
    }
    // Stake tier filter: split by the model's recommended stake (2u for picks
    // clearing the elite pCover cut, else 1u). When `stake` is set the bucket's
    // P&L is computed at the ACTUAL stake, not flat 1u.
    const st = pickStake(g, g.pCover);
    if (stake === 'two' && st !== 2) continue;
    if (stake === 'one' && st !== 1) continue;
    const result = g.sResult || gradeSpread(g);
    if (!result) continue;
    if (result === 'WIN') w++;
    else if (result === 'LOSS') l++;
    else p++;
    matched.push({ result, odds: g.sOdds ?? g.odds, stake: stake ? st : 1 });
    matchedStaked.push({ result, odds: g.sOdds ?? g.odds, stake: st });
  }
  return { w, l, p, pct: winPct(w, l), units: calcUnits(w, l, matchedStaked), flatUnits: calcUnits(w, l, matched.map(m => ({ ...m, stake: 1 }))), stakedUnits: calcUnits(w, l, matchedStaked), played: w + l + p };
}

function computeSummary(runs) {
  const picks = getGradedPicks(runs);
  return {
    all: tallyPicks(picks),
    elite: tallyPicks(picks, { conf: 'elite' }),
    stake2u: tallyPicks(picks, { stake: 'two' }),
    stake1u: tallyPicks(picks, { stake: 'one' }),
    fav: tallyPicks(picks, { side: 'fav' }),
    dog: tallyPicks(picks, { side: 'dog' }),
  };
}

function getActionablePicks(runs) {
  const results = [];
  for (const r of runs) {
    if (r.burnIn) continue;
    for (const g of r.games || []) {
      if (g.status === 'MISSING_ODDS' || g.status === 'SKIPPED' || g.status === 'POSTPONED') continue;
      if (!g.sPick || g.sPick === 'PASS' || !isActionable(g.sConf)) continue;
      if (!Number.isFinite(g.homeScore) || !Number.isFinite(g.awayScore)) continue;
      const result = g.sResult || gradeSpread(g);
      if (!result) continue;
      results.push({
        date: r.date, dateDisplay: r.dateDisplay,
        matchup: `${teamAlias(g.away)} @ ${teamAlias(g.home)}`,
        pick: g.sPick, conf: g.sConf, result,
        final: `${g.awayScore}-${g.homeScore}`,
        sDiff: g.sDiff, pCover: g.pCover, stake: pickStake(g, g.pCover),
      });
    }
  }
  return results;
}

function computeLast10(runs) {
  return getActionablePicks(runs).slice(-10);
}

function computeWeekly(runs) {
  const picks = getActionablePicks(runs);
  const weeks = {};
  for (const p of picks) {
    const d = p.dateDisplay || p.date;
    const iso = d.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3');
    const dt = new Date(iso + 'T12:00:00');
    const day = dt.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    const mon = new Date(dt); mon.setDate(dt.getDate() + diff);
    const key = mon.getFullYear() + '-' + String(mon.getMonth() + 1).padStart(2, '0') + '-' + String(mon.getDate()).padStart(2, '0');
    if (!weeks[key]) weeks[key] = { week: key, w: 0, l: 0, p: 0, picks: [] };
    weeks[key].picks.push(p);
    if (p.result === 'WIN') weeks[key].w++;
    else if (p.result === 'LOSS') weeks[key].l++;
    else weeks[key].p++;
  }
  return Object.values(weeks).sort((a, b) => a.week.localeCompare(b.week)).map(r => ({
    ...r, pct: winPct(r.w, r.l), units: stakedUnits(r.picks)
  }));
}

function computeRolling(runs) {
  const picks = getActionablePicks(runs);
  const window = picks.length < 100 ? 10 : 20;
  const rows = [];
  for (let i = 0; i + window <= picks.length; i += window) {
    const chunk = picks.slice(i, i + window);
    const w = chunk.filter(x => x.result === 'WIN').length;
    const l = chunk.filter(x => x.result === 'LOSS').length;
    const p = chunk.filter(x => x.result === 'PUSH').length;
    rows.push({
      label: `#${i + 1}\u2013${i + window}`,
      w, l, p, pct: winPct(w, l), units: stakedUnits(chunk),
      startDate: chunk[0].dateDisplay || chunk[0].date,
      endDate: chunk[chunk.length - 1].dateDisplay || chunk[chunk.length - 1].date,
      picks: chunk,
    });
  }
  return { rows, window };
}

// Distinct YYYYMM month keys present in runs with graded games, ascending.
function computeAvailableMonths(runs) {
  const keys = new Set();
  for (const r of runs) {
    if (r.burnIn || !r.date || !(r.games || []).length) continue;
    keys.add(r.date.slice(0, 6));
  }
  return [...keys].sort();
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function monthLabel(key) {
  const y = key.slice(0, 4);
  const m = parseInt(key.slice(4, 6), 10);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

function computeTeamRecords(runs) {
  const teams = {};
  for (const r of runs) {
    if (r.burnIn) continue;
    for (const g of r.games || []) {
      if (g.status === 'MISSING_ODDS' || g.status === 'SKIPPED' || g.status === 'POSTPONED') continue;
      if (!g.sPick || g.sPick === 'PASS' || !isActionable(g.sConf)) continue;
      if (!Number.isFinite(g.homeScore) || !Number.isFinite(g.awayScore)) continue;
      const result = g.sResult || gradeSpread(g);
      if (!result) continue;
      const parsed = parseSpreadPick(g.sPick);
      if (!parsed) continue;
      const team = parsed.team;
      if (!teams[team]) teams[team] = { w: 0, l: 0, p: 0, picks: 0, fav: 0, dog: 0, list: [] };
      teams[team].picks++;
      teams[team].list.push({ result, stake: pickStake(g, g.pCover) });
      if (result === 'WIN') teams[team].w++;
      else if (result === 'LOSS') teams[team].l++;
      else teams[team].p++;
      if (parsed.sign === '-') teams[team].fav++;
      else teams[team].dog++;
    }
  }
  return teams;
}

// Per-team list of individual picks (graded + pending) for the Team Picks
// browser. Unlike computeTeamRecords, does NOT require a final score.
function computeTeamPicks(runs) {
  const teams = {};
  for (const r of runs) {
    if (r.burnIn) continue;
    for (const g of r.games || []) {
      if (g.status === 'MISSING_ODDS' || g.status === 'SKIPPED' || g.status === 'POSTPONED') continue;
      const hasScore = Number.isFinite(g.homeScore) && Number.isFinite(g.awayScore);
      const dateDisplay = r.dateDisplay || (r.date ? r.date.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3') : '');
      const monthKey = r.date ? r.date.slice(0, 6) : null;
      const base = {
        date: g.startTimeUTC || r.date || '',
        dateDisplay,
        monthKey,
        dayKey: r.date || null,
        playoffs: isPlayoffDate(r.date),
        matchup: `${g.away} @ ${g.home}`,
        line: g.line,
        // Projected home margin (home score - away score), not the edge vs the line.
        projMargin: (Number.isFinite(g.aS) && Number.isFinite(g.hS)) ? Math.round((g.hS - g.aS) * 10) / 10 : null,
        projScore: (Number.isFinite(g.aS) && Number.isFinite(g.hS)) ? `${fmtNum(g.aS, 1)}-${fmtNum(g.hS, 1)}` : null,
        final: hasScore ? `${g.awayScore}-${g.homeScore}` : null,
      };

      const isPick = g.sPick && g.sPick !== 'PASS' && isActionable(g.sConf);
      const parsed = isPick ? parseSpreadPick(g.sPick) : null;

      // The model's leaned side (for PASS rows and for the opponent's view of a
      // fired pick) — hypothetical, graded vs the line, never counted.
      const ph = g.pHomeCover, pa = g.pAwayCover;
      const haveLean = Number.isFinite(ph) && Number.isFinite(pa);
      const leanHome = haveLean ? ph >= pa : null;
      const leanP = haveLean ? Math.max(ph, pa) : null;
      const leanResult = haveLean && hasScore ? gradeLeanSide(g, leanHome) : null;
      const leanTeam = haveLean ? (leanHome ? g.home : g.away) : null;
      const leanTeamLine = haveLean ? (leanHome ? g.line : -g.line) : null;
      const leanPick = (leanTeam && Number.isFinite(leanTeamLine))
        ? `${leanTeam} ${leanTeamLine >= 0 ? '+' : ''}${fmtNum(leanTeamLine, 1)}` : null;

      // Record the game for BOTH teams so a team's browser is its FULL game log.
      // It's a 'pick' for the team the pick was fired on; from the other team's
      // side (and on a true PASS) it's a 'pass' showing the model's leaned side.
      // The synthetic "__ALL__" browser gets exactly ONE entry per game (no
      // per-team duplication): the fired-pick side if it fired, else the model's
      // leaned side. `repTeam` is the single team whose entry represents the game.
      const repTeam = (isPick && parsed) ? parsed.team : (leanTeam || g.home);
      for (const t of [g.away, g.home]) {
        if (!t) continue;
        if (!teams[t]) teams[t] = [];
        const isHome = t === g.home;
        let entry;
        if (isPick && parsed && parsed.team === t) {
          entry = {
            ...base,
            bucket: 'pick',
            side: parsed.sign === '-' ? 'fav' : 'dog',
            location: isHome ? 'home' : 'away',
            pick: g.sPick,
            conf: g.sConf,
            pCover: g.pCover != null ? g.pCover : null,
            stakeUnits: pickStake(g, g.pCover),
            result: hasScore ? (g.sResult || gradeSpread(g)) : null,
            pending: !hasScore,
          };
        } else {
          const teamLine = Number.isFinite(g.line) ? (isHome ? g.line : -g.line) : null;
          entry = {
            ...base,
            bucket: 'pass',
            side: teamLine == null ? null : (teamLine < 0 ? 'fav' : 'dog'),
            location: isHome ? 'home' : 'away',
            pick: leanPick,           // model's leaned side (grey), not a bet
            conf: null,
            pCover: leanP,
            stakeUnits: 0,
            result: leanResult,       // hypothetical (leaned side vs line)
            pending: !hasScore,
          };
        }
        teams[t].push(entry);
        if (t === repTeam) (teams.__ALL__ || (teams.__ALL__ = [])).push(entry);
      }
    }
  }
  return teams;
}

// ─── Yesterday's Recap ───
function getYesterdayRecap(runs) {
  const nonBurnIn = runs.filter(r => !r.burnIn);
  if (nonBurnIn.length < 2) return null;
  // Search backwards from second-to-last for the most recent run with graded picks
  for (let i = nonBurnIn.length - 2; i >= Math.max(0, nonBurnIn.length - 4); i--) {
    const day = nonBurnIn[i];
    const picks = [];
    for (const g of day.games || []) {
      if (g.status === 'MISSING_ODDS' || g.status === 'SKIPPED' || g.status === 'POSTPONED') continue;
      if (!g.sPick || g.sPick === 'PASS' || !isActionable(g.sConf)) continue;
      if (!Number.isFinite(g.homeScore) || !Number.isFinite(g.awayScore)) continue;
      const result = g.sResult || gradeSpread(g);
      if (!result) continue;
      picks.push({
        matchup: `${teamAlias(g.away)} @ ${teamAlias(g.home)}`,
        pick: g.sPick, conf: g.sConf, result,
        final: `${g.awayScore}-${g.homeScore}`,
        sDiff: g.sDiff, pCover: g.pCover, stake: pickStake(g, g.pCover),
      });
    }
    if (!picks.length) continue;
    const w = picks.filter(x => x.result === 'WIN').length;
    const l = picks.filter(x => x.result === 'LOSS').length;
    const p = picks.filter(x => x.result === 'PUSH').length;
    return {
      dateDisplay: day.dateDisplay || day.date,
      picks, tally: { w, l, p },
      units: stakedUnits(picks),
    };
  }
  return null;
}

// ─── Render Sections ───

function getModelBucket(modelSummary) {
  if (!modelSummary || !Array.isArray(modelSummary.results) || !modelSummary.results.length) return null;
  const best = modelSummary.results[0];
  return {
    name: String(best.name || 'Model'),
    w: Number(best.wins || 0),
    l: Number(best.losses || 0),
    p: Number(best.pushes || 0),
    units: Number(best.units || 0),
    played: Number(best.picks || 0),
    pct: Number(best.win_pct || 0),
    allSideAcc: Number(best.all_side_acc || 0),
    avgT: Number(best.avg_t || 0),
  };
}

function renderRecordBanner(runs, modelSummary = null) {
  // --- Top banner: filterable by season segment (Total / Regular / Playoffs) ---
  // Picks store run.date in YYYYMMDD form. Uses shared isPlayoffDate().
  const allPicks = getGradedPicks(runs);
  const segments = {
    total:    allPicks,
    regular:  allPicks.filter(g => !isPlayoffDate(g.date)),
    playoffs: allPicks.filter(g => isPlayoffDate(g.date)),
  };
  const activeSeg = (typeof window !== 'undefined' && window.__recordFilter) || 'total';
  const segLabels = { total: 'Elite Record', regular: 'Regular Season', playoffs: 'Playoffs' };

  const e = tallyPicks(segments[activeSeg]);
  const sf = effectiveSeason();
  const label = segLabels[activeSeg] +
    (activeTab === 'fullseason' && sf !== 'all' && activeSeg === 'total' ? ` · ${sf}` : '');
  const total = e.w + e.l;
  const pct = total > 0 ? (e.w / total * 100) : 0;
  const uClass = e.units > 0 ? 'positive' : e.units < 0 ? 'negative' : 'neutral';
  const pClass = pct > 52.4 ? 'positive' : pct < 50 ? 'negative' : 'neutral';

  const segBtn = (key, text) =>
    `<button class="record-seg-btn ${key === activeSeg ? 'active' : ''}" onclick="setRecordFilter('${key}')">${text}</button>`;

  let html = `
    <div class="record-seg-row" style="display:flex;gap:8px;justify-content:center;margin-bottom:8px">
      ${segBtn('total','Total')}
      ${segBtn('regular','Regular Season')}
      ${segBtn('playoffs','Playoffs')}
    </div>
    <div class="record-banner" id="record-banner-top">
      <div class="record-item">
        <div class="label">${label}</div>
        <div class="value">${e.w}-${e.l}${e.p > 0 ? `-${e.p}` : ''}</div>
      </div>
      <div class="record-item">
        <div class="label">Win %</div>
        <div class="value ${pClass}">${fmtPct(pct)}</div>
      </div>
      <div class="record-item">
        <div class="label">Units</div>
        <div class="value ${uClass}">${fmtUnits(e.units)}</div>
      </div>
      <div class="record-item">
        <div class="label">Graded</div>
        <div class="value">${e.played}</div>
      </div>
    </div>`;

  return html;
}

function renderRecap(runs) {
  const recap = getYesterdayRecap(runs);
  if (!recap) return '';
  const rows = recap.picks.map(p => `
    <tr>
      <td>${esc(p.matchup)}</td>
      <td><span class="pick-team">${esc(aliasInText(p.pick))}</span> ${confBadge(p.conf)}${stakeBadge(p.pCover)}</td>
      <td class="center">${resultBadge(p.result)}</td>
      <td class="center">${esc(p.final)}</td>
    </tr>`).join('');
  const uColor = recap.units >= 0 ? 'win-text' : 'loss-text';
  return `
    <div class="card card-recap">
      <div class="card-title">Yesterday's Recap (${esc(recap.dateDisplay)})</div>
      <table class="data">
        <thead><tr><th>Game</th><th>Pick</th><th class="center">Result</th><th class="center">Final</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="l10-tally">Spread: <b>${recap.tally.w}-${recap.tally.l}${recap.tally.p ? `-${recap.tally.p}` : ''}</b> &middot; <span class="${uColor}">${fmtUnits(recap.units)}</span></div>
    </div>`;
}

function renderTodayPicks(run, runs) {
  const games = (run.games || [])
    .filter(g => g.status !== 'MISSING_ODDS' && g.status !== 'SKIPPED' && g.status !== 'POSTPONED')
    .filter(g => g.sPick && g.sPick !== 'PASS' && isActionable(g.sConf))
    .sort((a, b) => (b.pCover || 0) - (a.pCover || 0));

  let spreadItems = games.map(g => {
    const projMargin = Math.round((g.hS - g.aS) * 10) / 10;
    const favTeam = projMargin >= 0 ? g.home : g.away;
    const pStr = g.pCover != null ? ` \u00b7 P=${fmtProb(g.pCover)}` : '';
    return `<div class="pick-item">
      <span class="pick-team">${esc(g.sPick)}</span>
      ${confBadge(g.sConf)}${stakeBadge(g.pCover)}
      <span class="pick-meta">proj ${esc(favTeam)} by ${fmtNum(Math.abs(projMargin), 1)} \u00b7 sDiff ${fmtNum(g.sDiff, 1)}${pStr}</span>
    </div>`;
  }).join('');

  // Include UNDER picks as official picks if they match any filter criteria (fullseason only)
  let underItems = '';
  if (activeTab === 'fullseason' || activeTab === 'fullseason-ko' || activeTab === 'fullseason-dnet' || activeTab === 'fullseason-ke' || activeTab === 'fullseason-ratings') {
    const todayUnders = (run.games || []).filter(g => {
      if (g.status === 'MISSING_ODDS' || g.status === 'SKIPPED' || g.status === 'POSTPONED') return false;
      if (!g.oPick || g.oPick !== 'UNDER') return false;
      if (!Number.isFinite(g.tDiff)) return false;
      return isQualifiedUnder(g);
    });

    underItems = todayUnders.map(g => {
      const tDiffAbs = Math.abs(g.tDiff);
      const pU = g.pUnder != null ? ` \u00b7 P(U)=${fmtProb(g.pUnder)}` : '';
      return `<div class="pick-item" style="border-left: 2px solid var(--blue);">
        <span class="pick-team">UNDER ${fmtNum(g.total, 1)}</span>
        ${g.oConf ? confBadge(g.oConf) : ''}
        <span class="pick-meta">${esc(g.away)} @ ${esc(g.home)} \u00b7 proj ${fmtNum(g.pT, 1)} \u00b7 tDiff ${fmtNum(tDiffAbs, 1)}${pU}</span>
      </div>`;
    }).join('');
  }

  const hasAny = games.length || underItems;
  if (!hasAny) return `<div class="card card-picks"><div class="card-title">Today's Picks</div><div class="no-picks">No actionable picks today.</div></div>`;

  let html = `<div class="card card-picks"><div class="card-title">Today's Picks (Actionable)</div>`;
  if (spreadItems) {
    html += `<div class="card-subtitle" style="margin-bottom:8px;font-weight:600;color:var(--text)">Spreads</div>`;
    html += spreadItems;
  }
  if (underItems) {
    html += `<div class="card-subtitle" style="margin:12px 0 8px;font-weight:600;color:var(--blue)">Totals</div>`;
    html += underItems;
  }
  html += `</div>`;
  return html;
}

// Line value (NBA Full Ratings): how far the market moved toward the model's
// side after its number was made. Uses g.lv, written by core/line_value.py.
function renderLineValue(runs) {
  const rows = [];
  for (const r of runs || []) {
    for (const g of r.games || []) {
      const lv = g.lv;
      if (!lv || !Number.isFinite(lv.lineLast) || !Number.isFinite(lv.line0)) continue;
      const final = Number.isFinite(g.homeScore) && Number.isFinite(g.awayScore) ? g.homeScore - g.awayScore : null;
      const one = (line, side) => {
        if (!Number.isFinite(line) || !side) return null;
        const s = side === 'home' ? 1 : -1;
        const cover = final == null ? null : (final + line) * s;
        return { v: (line - lv.lineLast) * s, res: cover == null ? null : (cover > 0 ? 'W' : cover < 0 ? 'L' : 'P') };
      };
      rows.push({ first: one(lv.line0, lv.side0), flag: one(lv.flagLine, lv.flagSide),
                  official: g.sPick && g.sPick !== 'PASS' ? one(lv.line0, lv.side0) : null });
    }
  }
  const sets = [['Every game, first line of the day', rows.map(x => x.first)],
                ['Flagged: edge of 3+ points', rows.map(x => x.flag)],
                ['Official plays', rows.map(x => x.official)]]
    .map(([name, xs]) => [name, xs.filter(Boolean)]);
  if (!sets[0][1].length) return '';
  const body = sets.map(([name, xs]) => {
    if (!xs.length) return `<tr><td>${esc(name)}</td><td class="center" colspan="4" style="color:var(--muted)">none yet</td></tr>`;
    const avg = xs.reduce((a, x) => a + x.v, 0) / xs.length;
    const toward = xs.filter(x => x.v > 0).length, against = xs.filter(x => x.v < 0).length;
    const w = xs.filter(x => x.res === 'W').length, l = xs.filter(x => x.res === 'L').length;
    const cls = avg > 0.005 ? 'win-text' : (avg < -0.005 ? 'loss-text' : '');
    return `<tr><td>${esc(name)}</td><td class="center">${xs.length}</td>
      <td class="center"><span class="${cls}">${avg >= 0 ? '+' : ''}${avg.toFixed(2)} pts</span></td>
      <td class="center"><span class="win-text">${toward}</span> / <span class="loss-text">${against}</span></td>
      <td class="center">${w}-${l}</td></tr>`;
  }).join('');
  return `
    <div class="card card-records">
      <div class="card-title">Line Value</div>
      <div class="card-subtitle">Points the line moved toward the model's side between its number and the last line before tip.</div>
      <table class="data">
        <thead><tr><th>Games</th><th class="center">Count</th><th class="center">Avg line value</th><th class="center">Moved toward / against</th><th class="center">Record at that line</th></tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>`;
}

function renderSpreadRecord(runs, modelSummary = null) {
  const s = computeSummary(runs);
  const modelBucket = s.all;
  // Flat is 1u on every pick. The 2u/1u column is the same picks at the model's
  // recommended stake (2u when P(cover) clears the elite cut, else 1u), so it
  // matches the 1U/2U badges in Team Picks. Only models with stake tiers get it.
  const hasStake = eliteStakeCut() != null;
  const row = (label, b) => `<tr><td>${label}</td><td>${b.w}-${b.l}-${b.p}</td>
    <td class="center"><span class="${pctClass(b.pct)}">${fmtPct(Number(b.pct || 0))}</span></td>
    <td class="center"><span class="${unitClass(b.units)}">${fmtUnits(b.units)}</span></td>
    ${hasStake ? `<td class="center" style="opacity:.75"><span class="${unitClass(b.flatUnits)}">${fmtUnits(b.flatUnits)}</span></td>` : ''}
    <td class="center">${b.played}</td></tr>`;
  // Stake-tier breakdown: picks clearing the elite pCover cut are staked 2u, the
  // rest 1u. Units in these rows reflect the ACTUAL stake (2u P&L is not flat).
  // Every model with stake tiers (NBA, WNBA).
  const showStakeRows = eliteStakeCut() != null;
  const cut = eliteStakeCut();
  const fire = fireThreshold();
  const oneLabel = fire != null ? `1u (P>${Math.round(fire * 100)}%)` : `1u (P<${Math.round(cut * 100)}%)`;
  const stakeRows = showStakeRows
    ? `${row(`2u (P≥${Math.round(cut * 100)}%)`, s.stake2u)}
          ${row(oneLabel, s.stake1u)}`
    : '';
  const stakeNote = showStakeRows
    ? ` 2u/1u split each pick by recommended stake (2u when P(cover)≥${Math.round(cut * 100)}%, else 1u); those rows show P&L at the actual stake.`
    : '';
  return `
    <div class="card card-records">
      <div class="card-title">Spread Record (ATS)</div>
      <table class="data">
        <thead><tr><th>Bucket</th><th>W-L-P</th><th class="center">Win%</th><th class="center" title="Units at each pick's real stake (2u / 1u)">Units</th>${hasStake ? '<th class="center" title="Every pick counted as 1u">Flat 1u</th>' : ''}<th class="center">Graded</th></tr></thead>
        <tbody>
          ${row('Model', modelBucket)}
          ${stakeRows}
          ${row('Favorites', s.fav)}
          ${row('Underdogs', s.dog)}
        </tbody>
      </table>
      <div class="card-subtitle">Only graded picks (games with final scores + a non-PASS pick).${stakeNote}</div>
    </div>`;
}

function renderProbTable(run) {
  const games = (run.games || []).filter(g => g.status !== 'MISSING_ODDS' && g.status !== 'SKIPPED' && g.status !== 'POSTPONED')
    .sort((a, b) => (a.startTimeUTC || '').localeCompare(b.startTimeUTC || '') || (a.home || '').localeCompare(b.home || ''));
  if (!games.length) return '';
  const rows = games.map(g => {
    const sPick = g.sPick && g.sPick !== 'PASS'
      ? `<span class="pick-team">${esc(aliasInText(g.sPick))}</span> ${confBadge(g.sConf)}${isActionable(g.sConf) ? stakeBadge(g.pCover) : ''}`
      : `<span style="color:var(--muted)">PASS</span>`;
    const pCover = g.pCover != null ? `<b>${fmtProb(g.pCover)}</b>` : '<span style="color:var(--muted)">\u2014</span>';
    // Show pCover_bayes as secondary when it differs from pCover
    const bayesSecondary = (g.pCover_bayes != null && g.pCover_bayes !== g.pCover)
      ? `<div class="card-subtitle" style="margin-top:2px;font-size:0.63rem;color:var(--yellow)">Bayes: ${fmtProb(g.pCover_bayes)}</div>` : '';
    const pHome = g.pHomeCover != null ? fmtProb(g.pHomeCover) : '\u2014';
    const pAway = g.pAwayCover != null ? fmtProb(g.pAwayCover) : '\u2014';
    const margin = Number.isFinite(g.margin) ? (g.margin >= 0 ? '+' : '') + fmtNum(g.margin, 1) : '\u2014';
    return `<tr>
      <td style="font-weight:700">${esc(teamAlias(g.away))} @ ${esc(teamAlias(g.home))}</td>
      <td>${sPick}<div class="card-subtitle" style="margin:2px 0 0">Line ${fmtNum(g.line,1)} \u00b7 proj ${margin} \u00b7 sDiff ${fmtNum(g.sDiff,1)}</div></td>
      <td class="center">${pCover}${bayesSecondary}<div class="card-subtitle">${pAway} away / ${pHome} home</div></td>
    </tr>`;
  }).join('');
  return `
    <div class="card card-probs">
      <div class="card-title">Cover Probabilities \u2014 All Games</div>
      <table class="data">
        <thead><tr><th>Game</th><th>Spread Pick</th><th class="center">P(Cover)</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="card-subtitle" style="margin-top:8px">P(Cover) = Bayesian probability the picked side covers the spread.</div>
    </div>`;
}

function renderVetoTable() { return ''; }
function renderRecentVetoes() { return ''; }

function renderGameCards(run) {
  const games = [...(run.games || [])].sort((a, b) =>
    (a.startTimeUTC || '').localeCompare(b.startTimeUTC || '') || (a.home || '').localeCompare(b.home || ''));
  if (!games.length) return '';
  const cards = games.map(g => {
    const isSkipped = g.status === 'MISSING_ODDS' || g.status === 'SKIPPED' || g.status === 'POSTPONED';

    let spreadHtml;
    if (!isSkipped && g.sPick && g.sPick !== 'PASS') {
      const projMargin = Math.round((g.hS - g.aS) * 10) / 10;
      const favTeam = projMargin >= 0 ? g.home : g.away;
      spreadHtml = `<div class="game-detail"><span class="pick-team">${esc(g.sPick)}</span> ${confBadge(g.sConf)} <span class="label">proj ${esc(favTeam)} by ${fmtNum(Math.abs(projMargin), 1)} \u00b7 sDiff ${fmtNum(g.sDiff, 1)}${g.pCover != null ? ` \u00b7 P=${fmtProb(g.pCover)}` : ''}</span></div>`;
    } else {
      spreadHtml = `<div class="game-detail"><span class="label">Spread: ${g.burnIn ? 'BURN-IN (no picks yet)' : isSkipped ? esc(g.status) : 'PASS'}</span></div>`;
    }

    let projHtml = '';
    if (!isSkipped && Number.isFinite(g.aS) && Number.isFinite(g.hS)) {
      let projLine = `<span class="label">Proj</span> <b>${esc(g.away)} ${fmtNum(g.aS, 1)}</b> \u2013 <b>${esc(g.home)} ${fmtNum(g.hS, 1)}</b>`;
      projHtml = `<div class="game-detail">${projLine}</div>`;
    }

    const injuryHtml = g.injuryNote ? g.injuryNote.split(' | ').map(s => `<div class="injury">${esc(s)}</div>`).join('') : '';
    const b2bHtml = g.b2bNote ? `<div class="b2b">${esc(g.b2bNote)}</div>` : '';
    const scoreHtml = '';

    let trendsHtml = '';
    if (g.trends) {
      function fmtTrend(t) {
        if (!t) return '';
        if (typeof t === 'string') return t;
        if (typeof t === 'object') {
          const parts = [];
          if (t.atsPct != null) parts.push(`ATS ${t.atsPct.toFixed(0)}%`);
          if (t.atsPlusMinus != null) parts.push(`ATS ${t.atsPlusMinus >= 0 ? '+' : ''}${t.atsPlusMinus.toFixed(1)}`);
          if (t.overPct != null) parts.push(`O ${t.overPct.toFixed(0)}%`);
          if (t.underPct != null) parts.push(`U ${t.underPct.toFixed(0)}%`);
          return parts.join(' · ') || '';
        }
        return '';
      }
      const awayTrend = fmtTrend(g.trends.away);
      const homeTrend = fmtTrend(g.trends.home);
      if (awayTrend || homeTrend) {
        trendsHtml = `<div class="trends-info">`;
        if (awayTrend) trendsHtml += `<div><b>${esc(g.away)}:</b> ${esc(awayTrend)}</div>`;
        if (homeTrend) trendsHtml += `<div><b>${esc(g.home)}:</b> ${esc(homeTrend)}</div>`;
        trendsHtml += `</div>`;
      }
    }

    return `<div class="game-card">
      <div class="game-title">${esc(g.away)} @ ${esc(g.home)}</div>
      <div class="game-line">Line ${fmtNum(g.line, 1)} \u00b7 Total ${fmtNum(g.total, 1)}</div>
      ${spreadHtml}${projHtml}${injuryHtml}${b2bHtml}${scoreHtml}${trendsHtml}
    </div>`;
  });
  return `<div class="games-grid">${cards.join('')}</div>`;
}

function renderLast10(runs) {
  const picks = computeLast10(runs);
  if (!picks.length) return '';
  // Every fired pick is 'elite', so a conf badge says nothing; models with stake
  // tiers show the 1U/2U stake instead.
  const hasStake = eliteStakeCut() != null;
  const rows = picks.map(p => `<tr>
    <td>${esc(p.dateDisplay || p.date)}</td>
    <td>${esc(p.matchup)}</td>
    <td><span class="pick-team">${esc(aliasInText(p.pick))}</span></td>
    <td class="center">${hasStake ? stakeBadge(p.pCover) : confBadge(p.conf)}</td>
    <td class="center">${resultBadge(p.result)}</td>
    <td class="center">${esc(p.final)}</td>
  </tr>`).join('');
  const t = { w: picks.filter(x => x.result === 'WIN').length, l: picks.filter(x => x.result === 'LOSS').length, p: picks.filter(x => x.result === 'PUSH').length };
  t.pct = winPct(t.w, t.l); t.units = stakedUnits(picks);
  return `
    <div class="card card-trends">
      <div class="card-title">Last 10 Spread</div>
      <table class="data">
        <thead><tr><th>Date</th><th>Matchup</th><th>Pick</th><th class="center">${hasStake ? 'Stake' : 'Conf'}</th><th class="center">Result</th><th class="center">Final</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="l10-tally">Last 10: <span class="win-text">${t.w}W</span>\u2013<span class="loss-text">${t.l}L</span>\u2013${t.p}P \u00b7 <span class="${pctClass(t.pct)}">${fmtPct(t.pct)}</span> \u00b7 <span class="${unitClass(t.units)}">${fmtUnits(t.units)}</span></div>
    </div>`;
}

// Expanded detail for a week / rolling-window row: the individual picks behind
// its record. colspan spans the summary table's columns.
function trendPicksDetail(picks, colspan) {
  const inner = (picks || []).map(p => `<tr>
    <td>${esc(p.dateDisplay || p.date)}</td>
    <td>${esc(p.matchup)}</td>
    <td><span class="pick-team">${esc(aliasInText(p.pick))}</span> ${confBadge(p.conf)}</td>
    <td class="center">${fmtProb(p.pCover)}</td>
    <td class="center">${resultBadge(p.result)}</td>
    <td class="center">${esc(p.final)}</td>
  </tr>`).join('');
  return `<tr><td colspan="${colspan}" style="padding:0;background:rgba(139,92,246,0.06)">
    <table class="data" style="margin:0">
      <thead><tr><th>Date</th><th>Matchup</th><th>Pick</th><th class="center">P(Cover)</th><th class="center">Result</th><th class="center">Final</th></tr></thead>
      <tbody>${inner || `<tr><td colspan="6" class="no-picks">No picks.</td></tr>`}</tbody>
    </table>
  </td></tr>`;
}

function renderWeeklyRolling(runs) {
  const weeks = computeWeekly(runs);
  const { rows: rollingRows, window: rollingWindow } = computeRolling(runs);
  if (!weeks.length && !rollingRows.length) return '';
  const tab = spreadTrendsTab === 'rolling' ? 'rolling' : 'weekly';

  const tabsHtml = `
    <div style="display:flex;gap:6px;margin-bottom:12px">
      <button class="view-btn ${tab === 'weekly' ? 'active' : ''}" onclick="setSpreadTrendsTab('weekly')">Weekly</button>
      <button class="view-btn ${tab === 'rolling' ? 'active' : ''}" onclick="setSpreadTrendsTab('rolling')">Rolling</button>
    </div>`;

  let title, subtitle, thead, body;
  if (tab === 'weekly') {
    title = 'Weekly Spread';
    subtitle = '<div class="card-subtitle">Click a week to see its picks.</div>';
    thead = '<th>Week of</th><th class="center">W-L-P</th><th class="center">Win%</th><th class="center">Flat</th>';
    body = weeks.map(r => {
      const key = 'w:' + r.week;
      const open = expandedTrendKey === key;
      return `<tr style="cursor:pointer" onclick="toggleTrendRow('${key}')">
      <td>${open ? '\u25be' : '\u25b8'} ${esc(r.week)}</td>
      <td class="center"><span class="win-text">${r.w}W</span>\u2013<span class="loss-text">${r.l}L</span>\u2013${r.p}P</td>
      <td class="center"><span class="${pctClass(r.pct)}">${fmtPct(r.pct)}</span></td>
      <td class="center"><span class="${unitClass(r.units)}">${fmtUnits(r.units)}</span></td>
    </tr>` + (open ? trendPicksDetail(r.picks, 4) : '');
    }).join('');
  } else {
    title = `Rolling ${rollingWindow}-Pick Groups (Spread)`;
    subtitle = `<div class="card-subtitle">Green = above break-even (${fmtPct(52.4)}) \u00b7 Red = below \u00b7 Units at -110 \u00b7 Click a window to see its picks.</div>`;
    thead = '<th>Window</th><th class="center">W-L-P</th><th class="center">Win%</th><th class="center">Flat</th><th class="center">Dates</th>';
    body = rollingRows.map(r => {
      const key = 'r:' + r.label;
      const open = expandedTrendKey === key;
      return `<tr style="cursor:pointer" onclick="toggleTrendRow('${key}')">
      <td>${open ? '\u25be' : '\u25b8'} ${esc(r.label)}</td>
      <td class="center"><span class="win-text">${r.w}W</span>\u2013<span class="loss-text">${r.l}L</span>\u2013${r.p}P</td>
      <td class="center"><span class="${pctClass(r.pct)}">${fmtPct(r.pct)}</span></td>
      <td class="center"><span class="${unitClass(r.units)}">${fmtUnits(r.units)}</span></td>
      <td class="center" style="font-size:0.7rem;color:var(--muted)">${esc(r.startDate)} \u2192 ${esc(r.endDate)}</td>
    </tr>` + (open ? trendPicksDetail(r.picks, 5) : '');
    }).join('');
  }

  return `
    <div class="card card-trends">
      <div class="card-title">${title}</div>
      ${tabsHtml}
      ${subtitle}
      <table class="data">
        <thead><tr>${thead}</tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>`;
}

function renderTeamRecords(runs) {
  const teams = computeTeamRecords(runs);
  const sorted = Object.entries(teams)
    .filter(([, t]) => t.w + t.l + t.p >= 1)   // every team with a graded pick (was 3+, which hid most teams early in a season)
    .sort((a, b) => {
      const uA = stakedUnits(a[1].list);
      const uB = stakedUnits(b[1].list);
      return uB - uA;
    });
  if (!sorted.length) return '';
  const rows = sorted.map(([name, t]) => {
    const total = t.w + t.l;
    const pct = total > 0 ? (100 * t.w / total) : 0;
    const units = stakedUnits(t.list);
    return `<tr>
      <td>${esc(name)}</td>
      <td class="center">${t.picks}</td>
      <td class="center">${t.w}-${t.l}-${t.p}</td>
      <td class="center"><span class="${pctClass(pct)}">${fmtPct(pct)}</span></td>
      <td class="center"><span class="${unitClass(units)}">${fmtUnits(units)}</span></td>
      <td class="center">${t.fav}</td>
      <td class="center">${t.dog}</td>
    </tr>`;
  }).join('');
  return `
    <div class="card card-records">
      <div class="card-title">Team Spread Record (ATS)</div>
      <table class="data">
        <thead><tr><th>Team</th><th class="center">Picks</th><th class="center">W-L-P</th><th class="center">Win%</th><th class="center">Flat</th><th class="center">Fav</th><th class="center">Dog</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="card-subtitle">Only graded spread picks. Units at -110 juice.</div>
    </div>`;
}

function renderTeamPicksSection(teamPicksMap, selectedTeam, runs) {
  const ALL_TEAMS = '__ALL__';
  // Real teams (exclude the synthetic all-teams list) for the per-team options.
  const teamNames = Object.keys(teamPicksMap).filter(n => n !== ALL_TEAMS).sort();
  if (!teamNames.length) return '';
  const hasAll = Array.isArray(teamPicksMap[ALL_TEAMS]);
  // Default to "All Teams" (one row per game, no per-team duplication).
  const activeTeam = teamPicksMap[selectedTeam] ? selectedTeam
    : (hasAll ? ALL_TEAMS : teamNames[0]);

  const months = computeAvailableMonths(runs);
  const activeMonth = months.includes(teamPicksMonthFilter) ? teamPicksMonthFilter : 'all';
  const activeSide = teamPicksSideFilter;
  const activeLocation = teamPicksLocationFilter;

  const activeBucket = ['all', 'pick', 'pass'].includes(teamPicksBucketFilter) ? teamPicksBucketFilter : 'all';

  const allPicks = [...teamPicksMap[activeTeam]].sort((a, b) => String(b.dateDisplay).localeCompare(String(a.dateDisplay)));
  // Filtered by month/side/location — the pool the bucket tabs count against.
  const pool = allPicks.filter(p =>
    (activeMonth === 'all' || p.monthKey === activeMonth) &&
    (!teamPicksDayFilter || p.dayKey === teamPicksDayFilter) &&
    (activeSide === 'all' || p.side === activeSide) &&
    (activeLocation === 'all' || p.location === activeLocation)
  );
  const picks = pool.filter(p => activeBucket === 'all' || p.bucket === activeBucket);

  const selectStyle = 'background:#1e1e1e;color:#e0e0e0;border:1px solid #444;border-radius:6px;padding:4px 10px;font-size:13px;cursor:pointer';
  const teamOpts =
    (hasAll ? `<option value="${ALL_TEAMS}" ${activeTeam === ALL_TEAMS ? 'selected' : ''}>All Teams</option>` : '') +
    teamNames.map(name =>
      `<option value="${esc(name)}" ${name === activeTeam ? 'selected' : ''}>${esc(name)}</option>`
    ).join('');
  const teamSelect = `<select onchange="setTeamPicksFilter(this.value)" style="${selectStyle}">${teamOpts}</select>`;
  const monthOpts = `<option value="all" ${activeMonth === 'all' ? 'selected' : ''}>All Months</option>` +
    [...months].reverse().map(k => `<option value="${k}" ${k === activeMonth ? 'selected' : ''}>${monthLabel(k)}</option>`).join('');
  const monthSelect = `<select onchange="setTeamPicksMonthFilter(this.value)" style="${selectStyle}">${monthOpts}</select>`;
  const isoDay = d => d ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : '';
  const dayKeys = runs.filter(r => !r.burnIn && r.date && (r.games || []).length).map(r => r.date).sort();
  const dayInput = `<input type="date" aria-label="Filter by day" value="${isoDay(teamPicksDayFilter)}"
    min="${isoDay(dayKeys[0])}" max="${isoDay(dayKeys[dayKeys.length - 1])}"
    onchange="setTeamPicksDayFilter(this.value)" style="${selectStyle};color-scheme:dark">` +
    (teamPicksDayFilter ? `<button onclick="setTeamPicksDayFilter('')" style="${selectStyle}">Clear day</button>` : '');
  const sideSelect = `<select onchange="setTeamPicksSideFilter(this.value)" style="${selectStyle}">
    <option value="all" ${activeSide === 'all' ? 'selected' : ''}>All (Fav/Dog)</option>
    <option value="fav" ${activeSide === 'fav' ? 'selected' : ''}>Favorites Only</option>
    <option value="dog" ${activeSide === 'dog' ? 'selected' : ''}>Underdogs Only</option>
  </select>`;
  const locationSelect = `<select onchange="setTeamPicksLocationFilter(this.value)" style="${selectStyle}">
    <option value="all" ${activeLocation === 'all' ? 'selected' : ''}>All (Home/Away)</option>
    <option value="home" ${activeLocation === 'home' ? 'selected' : ''}>Home Only</option>
    <option value="away" ${activeLocation === 'away' ? 'selected' : ''}>Away Only</option>
  </select>`;
  // Bucket tabs (All / Picks / Passes) with live counts.
  const bucketCount = b => b === 'all' ? pool.length : pool.filter(p => p.bucket === b).length;
  const tabBtn = (key, label) => {
    const on = activeBucket === key;
    const style = `padding:4px 12px;font-size:13px;border-radius:6px;cursor:pointer;border:1px solid ${on ? '#8b5cf6' : '#444'};background:${on ? '#8b5cf6' : '#1e1e1e'};color:${on ? '#fff' : '#e0e0e0'};font-weight:${on ? '700' : '400'}`;
    return `<button onclick="setTeamPicksBucketFilter('${key}')" style="${style}">${label} ${bucketCount(key)}</button>`;
  };
  const bucketTabs = `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">
    ${tabBtn('all', 'All')}${tabBtn('pick', 'Picks')}${tabBtn('pass', 'Passes')}
  </div>`;
  const filterRow = `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">${teamSelect}${monthSelect}${dayInput}${sideSelect}${locationSelect}</div>`;

  // Realized units for a fired pick (WNBA staked 1u/2u, NBA flat 1u). Passes are
  // hypothetical — no stake, no units, excluded from the record.
  const pickUnits = p => {
    if (p.bucket !== 'pick' || p.pending || !p.result) return null;
    const s = p.stakeUnits || 1;
    return p.result === 'WIN' ? s : p.result === 'LOSS' ? -1.1 * s : 0;
  };

  // Record header = fired picks only (bucket === 'pick').
  const gradedPicks = pool.filter(p => p.bucket === 'pick' && !p.pending && p.result);
  const gw = gradedPicks.filter(p => p.result === 'WIN').length;
  const gl = gradedPicks.filter(p => p.result === 'LOSS').length;
  const gp = gradedPicks.filter(p => p.result === 'PUSH').length;
  const gpct = winPct(gw, gl);
  const gunits = gradedPicks.reduce((s, p) => s + (pickUnits(p) || 0), 0);
  const recordHtml = (gw + gl + gp > 0)
    ? `<span class="win-text">${gw}W</span>–<span class="loss-text">${gl}L</span>–${gp}P · <span class="${pctClass(gpct)}">${fmtPct(gpct)}</span> · <span class="${unitClass(gunits)}">${fmtUnits(gunits)}</span>`
    : 'No graded picks';

  // Every graded projection (fired picks + passes graded on the model's lean
  // side), flat 1u at -110. Hypothetical: not part of the official record.
  const gradedAll = pool.filter(p => !p.pending && p.result);
  const aw = gradedAll.filter(p => p.result === 'WIN').length;
  const al = gradedAll.filter(p => p.result === 'LOSS').length;
  const ap = gradedAll.filter(p => p.result === 'PUSH').length;
  const apct = winPct(aw, al);
  const aunits = aw - 1.1 * al;
  const allHtml = (aw + al + ap > 0)
    ? `<span class="win-text">${aw}W</span>–<span class="loss-text">${al}L</span>–${ap}P · <span class="${pctClass(apct)}">${fmtPct(apct)}</span> · <span class="${unitClass(aunits)}">${fmtUnits(aunits)}</span>`
    : 'No graded projections';
  const teamLabel = activeTeam === ALL_TEAMS ? 'All Teams' : esc(teamAlias(activeTeam));
  const titleHtml = `<div class="card-title" style="display:flex;flex-direction:column;align-items:flex-start;gap:4px">
    <span>Team Picks</span>
    <span style="font-size:0.85rem;font-weight:700">${teamLabel} picks: ${recordHtml}</span>
    <span style="font-size:0.85rem;font-weight:700">All projections (flat 1u, lean side): ${allHtml}</span>
  </div>`;

  const bktBadge = b => {
    const map = { pick: ['#16a34a', '#fff', 'PICK'], pass: ['#475569', '#cbd5e1', 'PASS'] };
    const [bg, fg, label] = map[b] || map.pass;
    return `<span class="badge" style="background:${bg};color:${fg}">${label}</span>`;
  };

  // Playoffs vs regular-season flag — only meaningful when this team actually has
  // playoff games (WNBA / regular-only teams stay unlabeled).
  const teamHasPlayoffs = (teamPicksMap[activeTeam] || []).some(p => p.playoffs);
  const seasonBadge = p => {
    if (p.playoffs) return ` <span class="badge" style="background:#7c3aed;color:#fff" title="Playoffs">PO</span>`;
    return teamHasPlayoffs ? ` <span class="badge" style="background:#334155;color:#94a3b8" title="Regular season">RS</span>` : '';
  };

  const pkTotal = picks.length;
  const pkPages = Math.max(1, Math.ceil(pkTotal / TEAM_PICKS_PAGE_SIZE));
  const pkPage = Math.min(Math.max(0, teamPicksPage), pkPages - 1);
  const pkStart = pkPage * TEAM_PICKS_PAGE_SIZE;
  const pagePicks = picks.slice(pkStart, pkStart + TEAM_PICKS_PAGE_SIZE);

  const rows = pagePicks.length ? pagePicks.map(p => {
    const hypothetical = p.bucket !== 'pick';
    const resultCell = p.pending
      ? '<span class="result-badge pending">PENDING</span>'
      : (p.result ? `<span style="${hypothetical ? 'opacity:0.55' : ''}">${resultBadge(p.result)}</span>` : '—');
    const u = pickUnits(p);
    const unitsCell = (u == null) ? '—' : `<span class="${unitClass(u)}">${fmtUnits(u)}</span>`;
    const pickCell = p.bucket === 'pick'
      ? `<span class="pick-team">${esc(aliasInText(p.pick))}</span> ${confBadge(p.conf)}${stakeBadge(p.pCover)}`
      : (p.pick ? `<span style="color:var(--muted)">${esc(aliasInText(p.pick))}</span>` : '<span style="color:var(--muted)">—</span>');
    const [awayName, homeName] = p.matchup.split(' @ ');
    return `<tr${hypothetical ? ' style="background:rgba(255,255,255,0.015)"' : ''}>
      <td style="white-space:nowrap">${esc(p.dateDisplay)}${seasonBadge(p)}</td>
      <td class="center">${bktBadge(p.bucket)}</td>
      <td>${esc(teamAlias(awayName))} @ ${esc(teamAlias(homeName))}</td>
      <td>${pickCell}</td>
      <td class="center">${fmtNum(p.line, 1)}</td>
      <td class="center">${fmtNum(p.projMargin, 1)}</td>
      <td class="center" style="white-space:nowrap">${p.projScore ? esc(p.projScore) : '—'}</td>
      <td class="center">${fmtProb(p.pCover)}</td>
      <td class="center">${resultCell}</td>
      <td class="center">${unitsCell}</td>
      <td class="center">${p.final ? esc(p.final) : '—'}</td>
    </tr>`;
  }).join('') : `<tr><td colspan="11" class="no-picks">No games match these filters for this team.</td></tr>`;

  // Shown above the table always (so the count is visible even on one page)
  // and again below it when there is more than one page to walk.
  const pkBtn = (label, target, on) => on
    ? `<button onclick="setTeamPicksPage(${target})" style="background:#1e1e1e;color:#e0e0e0;`
      + `border:1px solid #444;border-radius:6px;padding:3px 10px;font-size:0.75rem;`
      + `cursor:pointer">${label}</button>`
    : `<button disabled style="background:#1e1e1e;color:#e0e0e0;border:1px solid #444;`
      + `border-radius:6px;padding:3px 10px;font-size:0.75rem;opacity:.4">${label}</button>`;
  const pkPager = `<div style="display:flex;justify-content:space-between;align-items:center;`
    + `gap:12px;flex-wrap:wrap;padding:4px 12px">`
    + `<span style="font-size:0.72rem;color:var(--muted)">`
    + (pkTotal ? `${pkStart + 1}-${Math.min(pkStart + TEAM_PICKS_PAGE_SIZE, pkTotal)} of ${pkTotal}` : '0')
    + ` games</span>`
    + (pkTotal > TEAM_PICKS_PAGE_SIZE
      ? `<span style="display:flex;gap:8px;align-items:center;font-size:0.72rem;color:var(--muted)">`
        + pkBtn('‹ Prev', pkPage - 1, pkPage > 0)
        + `<span>page ${pkPage + 1} / ${pkPages}</span>`
        + pkBtn('Next ›', pkPage + 1, pkPage < pkPages - 1) + `</span>`
      : '')
    + `</div>`;

  return `
    <div class="card card-records">
      ${titleHtml}
      ${bucketTabs}
      ${filterRow}
      ${pkPager}
      <table class="data">
        <thead><tr><th>Date</th><th class="center">Bkt</th><th>Matchup</th><th>Pick</th><th class="center">Line</th><th class="center">Proj Margin</th><th class="center">Proj Score</th><th class="center">P(Cover)</th><th class="center">Result</th><th class="center">Units</th><th class="center">Final</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      ${pkTotal > TEAM_PICKS_PAGE_SIZE ? pkPager : ''}
      <div class="card-subtitle">Record is fired picks only. Passes show the model's projected side graded vs the closing line — hypothetical, not bet.</div>
    </div>`;
}

// ─── Qualified Under Check (Full Season) ───
// An UNDER play is an official pick if tDiff >= 10
// (covers all filter criteria: tDiff>=10, tDiff>=10+total<235/240, tDiff>=12, tDiff 11-13, tDiff 13-15)
function isQualifiedUnder(g) {
  return Math.abs(g.tDiff) >= 10;
}

// ─── History View ───

function renderHistoryDay(run) {
  const games = run.games || [];
  const picks = games.filter(g => g.sPick && g.sPick !== 'PASS' && isActionable(g.sConf));
  const dayW = picks.filter(g => (g.sResult || gradeSpread(g)) === 'WIN').length;
  const dayL = picks.filter(g => (g.sResult || gradeSpread(g)) === 'LOSS').length;
  const dayP = picks.filter(g => (g.sResult || gradeSpread(g)) === 'PUSH').length;
  const hasResults = dayW + dayL + dayP > 0;
  const recordStr = hasResults ? `${dayW}-${dayL}${dayP ? `-${dayP}` : ''}` : `${picks.length} pick${picks.length !== 1 ? 's' : ''}`;

  const sorted = [...games].sort((a, b) => {
    return (a.startTimeUTC || '').localeCompare(b.startTimeUTC || '') || (a.home || '').localeCompare(b.home || '');
  });

  const cards = sorted.map(g => {
    const isSkipped = g.status === 'MISSING_ODDS' || g.status === 'SKIPPED' || g.status === 'POSTPONED';
    const isPick = g.sPick && g.sPick !== 'PASS';
    const result = isPick ? (g.sResult || gradeSpread(g)) : null;
    const hasScore = Number.isFinite(g.homeScore) && Number.isFinite(g.awayScore);
    return `<div class="game-card">
      <div class="game-title">${esc(g.away)} @ ${esc(g.home)} <span style="font-weight:400;font-size:0.72rem;color:var(--muted)">Line ${fmtNum(g.line,1)}</span></div>
      <div class="game-detail">
        ${isPick ? `<span class="pick-team">${esc(g.sPick)}</span> ${confBadge(g.sConf)}` : `<span style="color:var(--muted)">${g.burnIn ? 'BURN-IN' : isSkipped ? esc(g.status) : 'PASS'}</span>`}
        ${result ? resultBadge(result) : (isPick && !hasScore ? '<span class="result-badge pending">PENDING</span>' : '')}
      </div>
      ${isPick ? lrInfo(g) : ''}
      ${hasScore ? `<div class="game-detail"><span class="label">Final:</span> ${g.awayScore}-${g.homeScore}</div>` : ''}
    </div>`;
  });

  return `
    <div style="margin-bottom:24px">
      <div class="date-header">
        <span>${run.dateDisplay || run.date}</span>
        <span class="date-record">${recordStr}</span>
      </div>
      <div class="games-grid">${cards.join('')}</div>
    </div>`;
}

// ─── Last Run Info ───

function updateLastRunInfo() {
  const labels = {
    fullseason: 'Full Season', 'nba-preview': 'Full Season', 'fullseason-ratings': 'Full Ratings', nfl: 'NFL',
    'nba-props': 'NBA Props', 'nfl-props': 'NFL Props',
    'mlb-props': "MLB K's CSW .1", 'mlb-props-w01c26': "MLB K's Whiff .1/Cap26 (shadow)",
    'mlb-props-cv125c25': "MLB K's CSW .1 Old (shadow)",
    'mlb-batter-props': 'MLB Batter Props',
  };
  // NBA Picks is built from the Full Season run, so it shows that run's time.
  const data = cache[activeTab === 'nba-preview' ? 'fullseason' : activeTab];
  const el = document.getElementById('last-run-info');
  if (!el) return;

  // MLB/props tabs use data.generated instead of data.runs
  if (data && data.generated) {
    const d = new Date(data.generated);
    const ts = d.toLocaleString('en-US', {dateStyle: 'short', timeStyle: 'medium'});
    el.textContent = `Last run (CT) \u2014 ${labels[activeTab] || activeTab}: ${ts}`;
    return;
  }

  if (!data || !data.runs) { el.textContent = ''; return; }
  const nonBurn = data.runs.filter(r => !r.burnIn);
  const last = nonBurn.length ? nonBurn[nonBurn.length - 1] : null;
  if (!last) { el.textContent = ''; return; }
  const ts = last.ranAt || last.dateDisplay || `${last.date.slice(0,4)}-${last.date.slice(4,6)}-${last.date.slice(6,8)}`;
  el.textContent = `Last run (CT) \u2014 ${labels[activeTab] || activeTab}: ${ts}`;
}

// ─── Last Sync Info ───

async function updateLastSyncInfo() {
  const el = document.getElementById('last-sync-info');
  if (!el) return;
  try {
    const res = await fetch('https://api.github.com/repos/sspam1189-stack/Model/actions/workflows/sync-dashboard-data.yml/runs?status=success&per_page=1');
    if (!res.ok) { el.textContent = ''; return; }
    const json = await res.json();
    const run = json.workflow_runs && json.workflow_runs[0];
    if (!run) { el.textContent = ''; return; }
    const d = new Date(run.updated_at);
    const ct = d.toLocaleString('en-US', { timeZone: 'America/Chicago', month: '2-digit', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
    el.textContent = `Last data sync: ${ct}`;
  } catch { el.textContent = ''; }
}

// ═══════════════════════════════════════════════════════════════
// ─── NFL-Specific Rendering ───
// ═══════════════════════════════════════════════════════════════

// NFL uses weekly cadence. Each run = one NFL week.
// Game fields: away, home, line (marketSpread), projSpread, projHome,
// injuries (array), injuryDelta, homeScore, awayScore, sResult, week

function nflGetWeekLabel(run) {
  if (run.dateDisplay) return run.dateDisplay;
  const season = run.season ? `${run.season} ` : '';
  if (run.playoffRound) return `${season}${run.playoffRound}`;
  if (run.week != null) return `${season}Week ${run.week}`;
  return run.date || '—';
}

function nflGetActionablePicks(runs, includeBurnIn = false) {
  const results = [];
  for (const r of runs) {
    if (r.burnIn && !includeBurnIn) continue;
    for (const g of r.games || []) {
      if (g.status === 'MISSING_ODDS' || g.status === 'SKIPPED' || g.status === 'POSTPONED') continue;
      if (!g.sPick || g.sPick === 'PASS' || !isActionable(g.sConf)) continue;
      if (!Number.isFinite(g.homeScore) || !Number.isFinite(g.awayScore)) continue;
      const result = g.sResult || gradeSpread(g);
      if (!result) continue;
      results.push({
        week: r.week, date: r.date, dateDisplay: r.dateDisplay,
        matchup: `${teamAlias(g.away)} @ ${teamAlias(g.home)}`,
        pick: g.sPick, conf: g.sConf, result,
        final: `${g.awayScore}-${g.homeScore}`,
        sDiff: g.sDiff, pCover: g.pCover,
        projSpread: g.projSpread ?? (Number.isFinite(g.hS) && Number.isFinite(g.aS) ? Math.round((g.hS - g.aS) * 10) / 10 : null),
        marketSpread: g.line,
      });
    }
  }
  return results;
}

// ─── NFL Record Banner ───
function nflRenderRecordBanner(runs) {
  // This tab is a SYSTEM NOTIFIER, so the headline number is the SITUATIONAL
  // SYSTEM record, not the projection's. The projection has no market edge;
  // its record lives in the collapsed Model Reference section.
  let w = 0, l = 0, p = 0;
  (runs || []).forEach(r => (r.games || []).forEach(g => {
    [[g.situationalPick, g.oResult], [g.situationalSpreadPick, g.sResult]].forEach(([id, res]) => {
      if (!id) return;
      if (nflSystemFilter !== 'all' && id !== nflSystemFilter) return;
      if (res === 'WIN') w++; else if (res === 'LOSS') l++; else p++;
    });
  }));
  const total = w + l;
  const pct = total > 0 ? (100 * w / total) : 0;
  const units = calcUnits(w, l);
  const weeksPlayed = runs.length;   // systems have no burn-in
  const uClass = units > 0 ? 'positive' : units < 0 ? 'negative' : 'neutral';
  const pClass = pct > 52.4 ? 'positive' : pct < 50 ? 'negative' : 'neutral';
  const scope = nflSystemFilter === 'all'
    ? 'System Record' : (NFL_SYSTEM_LABELS[nflSystemFilter] || nflSystemFilter);
  return `
    <div class="record-banner">
      <div class="record-item">
        <div class="label">${esc(scope)}</div>
        <div class="value">${w}-${l}${p > 0 ? `-${p}` : ''}</div>
      </div>
      <div class="record-item">
        <div class="label">Win %</div>
        <div class="value ${pClass}">${fmtPct(pct)}</div>
      </div>
      <div class="record-item">
        <div class="label">Units (1u flat)</div>
        <div class="value ${uClass}">${fmtUnits(units)}</div>
      </div>
      <div class="record-item">
        <div class="label">Weeks</div>
        <div class="value">${weeksPlayed}</div>
      </div>
    </div>`;
}

// ─── NFL Weekly Picks Table ───
function nflRenderWeeklyPicks(run) {
  const games = (run.games || []).filter(g => g.status !== 'MISSING_ODDS' && g.status !== 'SKIPPED' && g.status !== 'POSTPONED');
  if (!games.length) return '<div class="no-picks">No games this week.</div>';
  const rows = games.map(g => {
    const projSpr = g.projSpread ?? (Number.isFinite(g.hS) && Number.isFinite(g.aS) ? Math.round((g.aS - g.hS) * 10) / 10 : null);
    const mktSpr = g.line;
    const sDiff = g.sDiff;
    const pickHtml = g.sPick && g.sPick !== 'PASS'
      ? `<span class="pick-team">${esc(g.sPick)}</span> ${confBadge(g.sConf)}`
      : `<span style="color:var(--muted)">PASS</span>`;
    const result = g.sResult || gradeSpread(g);
    const resultHtml = result ? resultBadge(result) : (Number.isFinite(g.homeScore) ? '' : '<span class="result-badge pending">PENDING</span>');
    return `<tr>
      <td style="font-weight:700;white-space:nowrap">${esc(g.away)} @ ${esc(g.home)}</td>
      <td class="center">${fmtNum(projSpr, 1)}</td>
      <td class="center">${fmtNum(mktSpr, 1)}</td>
      <td class="center" style="font-weight:700;${Math.abs(sDiff) >= 3 ? 'color:var(--green)' : ''}">${fmtNum(sDiff, 1)}</td>
      <td>${pickHtml}</td>
      <td class="center">${resultHtml}</td>
    </tr>`;
  }).join('');
  return `
    <div class="card card-picks">
      <div class="card-title">Weekly Picks — ${nflGetWeekLabel(run)}</div>
      <table class="data">
        <thead><tr>
          <th>Matchup</th><th class="center">Proj Spr</th><th class="center">Mkt Spr</th>
          <th class="center">sDiff</th><th>Pick</th><th class="center">Result</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

// ─── NFL Model Reference: last week + this season ───
// Reads ALL runs (ignores the season filter) so it always shows the current
// season. Burn-in weeks are excluded, matching the rest of Model Reference.
function nflRenderModelRecent(allRuns) {
  const season = Math.max(...allRuns.map(r => r.season || 0));
  const seasonRuns = allRuns.filter(r => r.season === season);
  const picks = nflGetActionablePicks(seasonRuns);
  if (!picks.length) return '';
  const lastWeek = Math.max(...picks.map(p => p.week));
  const bucket = ps => {
    const w = ps.filter(p => p.result === 'WIN').length;
    const l = ps.filter(p => p.result === 'LOSS').length;
    const units = calcUnits(w, l);
    const pct = w + l ? 100 * w / (w + l) : 0;
    return `<td>${w}-${l}${ps.length - w - l ? `-${ps.length - w - l}` : ''}</td>
      <td class="center"><span class="${pctClass(pct)}">${fmtPct(pct)}</span></td>
      <td class="center"><span class="${unitClass(units)}">${fmtUnits(units)}</span></td>`;
  };
  return `
    <div class="card card-records">
      <div class="card-title">Model Record — ${season}</div>
      <table class="data">
        <thead><tr><th>Window</th><th>W-L-P</th><th class="center">Win%</th><th class="center">Flat</th></tr></thead>
        <tbody>
          <tr><td>Last Week (Wk ${lastWeek})</td>${bucket(picks.filter(p => p.week === lastWeek))}</tr>
          <tr><td>${season} Season</td>${bucket(picks)}</tr>
        </tbody>
      </table>
      <div class="card-subtitle">Spread picks vs the market line, graded games only. Burn-in weeks excluded.</div>
    </div>`;
}

// ─── NFL Season P&L + Cumulative Units Chart ───
function nflRenderPnL(runs) {
  const picks = nflGetActionablePicks(runs);
  if (!picks.length) return '';
  // Group by week
  const weekMap = {};
  for (const pk of picks) {
    const wk = pk.week ?? pk.date;
    if (!weekMap[wk]) weekMap[wk] = { week: wk, w: 0, l: 0, p: 0 };
    if (pk.result === 'WIN') weekMap[wk].w++;
    else if (pk.result === 'LOSS') weekMap[wk].l++;
    else weekMap[wk].p++;
  }
  const weeks = Object.values(weekMap).sort((a, b) => {
    const na = typeof a.week === 'number' ? a.week : parseInt(a.week) || 0;
    const nb = typeof b.week === 'number' ? b.week : parseInt(b.week) || 0;
    return na - nb;
  });

  let cumUnits = 0;
  const weekRows = weeks.map(wk => {
    const weekUnits = calcUnits(wk.w, wk.l);
    cumUnits += weekUnits;
    return `<tr>
      <td>Wk ${wk.week}</td>
      <td class="center">${wk.w}-${wk.l}${wk.p ? `-${wk.p}` : ''}</td>
      <td class="center"><span class="${unitClass(weekUnits)}">${fmtUnits(weekUnits)}</span></td>
      <td class="center" style="font-weight:700"><span class="${unitClass(cumUnits)}">${fmtUnits(cumUnits)}</span></td>
    </tr>`;
  }).join('');

  // SVG cumulative chart
  let cum = 0;
  const points = [{ x: 0, y: 0 }];
  weeks.forEach((wk, i) => {
    cum += calcUnits(wk.w, wk.l);
    points.push({ x: i + 1, y: cum });
  });
  const maxX = points.length - 1 || 1;
  const yVals = points.map(p => p.y);
  const minY = Math.min(0, ...yVals) - 1;
  const maxY = Math.max(0, ...yVals) + 1;
  const rangeY = maxY - minY || 1;
  const chartW = 600, chartH = 160, padL = 40, padR = 10, padT = 10, padB = 25;
  const plotW = chartW - padL - padR, plotH = chartH - padT - padB;
  const sx = x => padL + (x / maxX) * plotW;
  const sy = y => padT + plotH - ((y - minY) / rangeY) * plotH;
  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
  const zeroY = sy(0);
  const finalColor = cum >= 0 ? 'var(--green)' : 'var(--red)';
  const chartSvg = `
    <svg viewBox="0 0 ${chartW} ${chartH}" style="width:100%;max-width:${chartW}px;height:auto;display:block;margin:12px auto 0">
      <line x1="${padL}" y1="${zeroY}" x2="${chartW-padR}" y2="${zeroY}" stroke="var(--border-light)" stroke-dasharray="4,3"/>
      <text x="${padL-4}" y="${zeroY+4}" fill="var(--muted)" font-size="10" text-anchor="end">0</text>
      <text x="${padL-4}" y="${sy(maxY)+4}" fill="var(--muted)" font-size="10" text-anchor="end">${maxY.toFixed(1)}</text>
      <text x="${padL-4}" y="${sy(minY)+4}" fill="var(--muted)" font-size="10" text-anchor="end">${minY.toFixed(1)}</text>
      <polyline points="${points.map(p => `${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ')}" fill="none" stroke="${finalColor}" stroke-width="2.5" stroke-linejoin="round"/>
      ${points.slice(1).map(p => `<circle cx="${sx(p.x).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="3" fill="${finalColor}"/>`).join('')}
      <text x="${chartW/2}" y="${chartH-2}" fill="var(--muted)" font-size="10" text-anchor="middle">NFL Week</text>
    </svg>`;

  return `
    <div class="card card-records">
      <div class="card-title">Season P&L — 1u Flat</div>
      ${chartSvg}
      <table class="data" style="margin-top:12px">
        <thead><tr><th>Week</th><th class="center">W-L-P</th><th class="center">Week Units</th><th class="center">Cumulative</th></tr></thead>
        <tbody>${weekRows}</tbody>
      </table>
    </div>`;
}

// ─── NFL Injury Adjustments ───
function nflRenderInjuries(run) {
  const games = (run.games || []).filter(g => {
    if (g.status === 'MISSING_ODDS' || g.status === 'SKIPPED' || g.status === 'POSTPONED') return false;
    // Check multiple possible injury field names
    return (g.injuries && g.injuries.length) || g.injuryNote || Number.isFinite(g.injuryDelta);
  });
  if (!games.length) return '';
  const rows = games.map(g => {
    // Handle injuries as array of objects or as injuryNote string
    let injList = '';
    if (g.injuries && Array.isArray(g.injuries)) {
      injList = g.injuries.map(inj => {
        const name = inj.player || inj.name || '?';
        const pos = inj.position || inj.pos || '';
        const status = inj.status || inj.designation || '';
        const delta = Number.isFinite(inj.delta) ? ` (${inj.delta > 0 ? '+' : ''}${inj.delta.toFixed(2)})` : '';
        return `<span class="injury" style="margin:2px 4px 2px 0">${esc(name)}${pos ? ' ' + esc(pos) : ''}: ${esc(status)}${delta}</span>`;
      }).join(' ');
    } else if (g.injuryNote) {
      injList = g.injuryNote.split(' | ').map(s => `<span class="injury" style="margin:2px 4px 2px 0">${esc(s)}</span>`).join(' ');
    }
    const totalDelta = Number.isFinite(g.injuryDelta) ? (g.injuryDelta > 0 ? '+' : '') + g.injuryDelta.toFixed(2) : '—';
    const deltaColor = g.injuryDelta > 0 ? 'var(--green)' : g.injuryDelta < 0 ? 'var(--red)' : 'var(--muted)';
    return `<tr>
      <td style="font-weight:700;white-space:nowrap">${esc(g.away)} @ ${esc(g.home)}</td>
      <td>${injList || '<span style="color:var(--muted)">None</span>'}</td>
      <td class="center" style="font-weight:700;color:${deltaColor}">${totalDelta}</td>
    </tr>`;
  }).join('');
  return `
    <div class="card" style="border-left:3px solid var(--red);background:linear-gradient(135deg,var(--card) 0%,rgba(248,113,113,0.03) 100%)">
      <div class="card-title">Injury Adjustments — ${nflGetWeekLabel(run)}</div>
      <table class="data">
        <thead><tr><th>Matchup</th><th>Players Out / Limited</th><th class="center">Net Delta</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="card-subtitle" style="margin-top:8px">Delta = projected point adjustment from injuries. Positive = team benefits (opponent injuries).</div>
    </div>`;
}

// ─── NFL Model vs Market Scatter (SVG) ───
function nflRenderScatter(runs) {
  const picks = nflGetActionablePicks(runs);
  if (picks.length < 3) return '';
  const pts = picks.filter(p => Number.isFinite(p.projSpread) && Number.isFinite(p.marketSpread));
  if (pts.length < 3) return '';

  const chartW = 500, chartH = 400, pad = 50;
  const projVals = pts.map(p => p.projSpread);
  const mktVals = pts.map(p => p.marketSpread);
  const allVals = [...projVals, ...mktVals];
  const lo = Math.floor(Math.min(...allVals)) - 2;
  const hi = Math.ceil(Math.max(...allVals)) + 2;
  const range = hi - lo || 1;
  const plotW = chartW - 2 * pad, plotH = chartH - 2 * pad;
  const sx = v => pad + ((v - lo) / range) * plotW;
  const sy = v => pad + plotH - ((v - lo) / range) * plotH;

  const dots = pts.map(p => {
    const color = p.result === 'WIN' ? 'var(--green)' : p.result === 'LOSS' ? 'var(--red)' : 'var(--yellow)';
    return `<circle cx="${sx(p.projSpread).toFixed(1)}" cy="${sy(p.marketSpread).toFixed(1)}" r="5" fill="${color}" opacity="0.8"><title>${esc(p.matchup)} proj=${fmtNum(p.projSpread,1)} mkt=${fmtNum(p.marketSpread,1)} ${p.result}</title></circle>`;
  }).join('');

  // Diagonal line (perfect agreement)
  const diagLine = `<line x1="${sx(lo)}" y1="${sy(lo)}" x2="${sx(hi)}" y2="${sy(hi)}" stroke="var(--border-light)" stroke-dasharray="4,3"/>`;

  // Grid lines
  const step = range > 20 ? 5 : range > 10 ? 3 : 1;
  let gridLines = '';
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
    gridLines += `<line x1="${sx(v)}" y1="${pad}" x2="${sx(v)}" y2="${pad+plotH}" stroke="var(--border)" stroke-width="0.5"/>`;
    gridLines += `<line x1="${pad}" y1="${sy(v)}" x2="${pad+plotW}" y2="${sy(v)}" stroke="var(--border)" stroke-width="0.5"/>`;
    gridLines += `<text x="${sx(v)}" y="${pad+plotH+15}" fill="var(--muted)" font-size="10" text-anchor="middle">${v}</text>`;
    gridLines += `<text x="${pad-8}" y="${sy(v)+4}" fill="var(--muted)" font-size="10" text-anchor="end">${v}</text>`;
  }

  return `
    <div class="card card-probs">
      <div class="card-title">Model vs Market Spread</div>
      <svg viewBox="0 0 ${chartW} ${chartH}" style="width:100%;max-width:${chartW}px;height:auto;display:block;margin:0 auto">
        ${gridLines}${diagLine}${dots}
        <text x="${chartW/2}" y="${chartH-5}" fill="var(--muted)" font-size="11" text-anchor="middle">Model Projected Spread</text>
        <text x="12" y="${chartH/2}" fill="var(--muted)" font-size="11" text-anchor="middle" transform="rotate(-90,12,${chartH/2})">Market Spread</text>
      </svg>
      <div class="card-subtitle" style="margin-top:8px;text-align:center">
        <span style="color:var(--green)">&#9679;</span> WIN &nbsp;
        <span style="color:var(--red)">&#9679;</span> LOSS &nbsp;
        <span style="color:var(--yellow)">&#9679;</span> PUSH &nbsp;
        Dashed = perfect agreement
      </div>
    </div>`;
}

// ─── NFL Rolling Hit Rate by Week ───
function nflRenderRollingRate(runs) {
  const picks = nflGetActionablePicks(runs);
  if (picks.length < 5) return '';
  // Group by week
  const weekMap = {};
  for (const pk of picks) {
    const wk = pk.week ?? pk.date;
    if (!weekMap[wk]) weekMap[wk] = { week: wk, w: 0, l: 0, total: 0 };
    weekMap[wk].total++;
    if (pk.result === 'WIN') weekMap[wk].w++;
    else if (pk.result === 'LOSS') weekMap[wk].l++;
  }
  const weeks = Object.values(weekMap).sort((a, b) => {
    const na = typeof a.week === 'number' ? a.week : parseInt(a.week) || 0;
    const nb = typeof b.week === 'number' ? b.week : parseInt(b.week) || 0;
    return na - nb;
  });
  if (weeks.length < 2) return '';

  // Compute rolling 3-week hit rate
  const windowSize = Math.min(3, weeks.length);
  const rollingPts = [];
  for (let i = windowSize - 1; i < weeks.length; i++) {
    let rw = 0, rl = 0;
    for (let j = i - windowSize + 1; j <= i; j++) {
      rw += weeks[j].w;
      rl += weeks[j].l;
    }
    const rate = (rw + rl) > 0 ? (100 * rw / (rw + rl)) : 0;
    rollingPts.push({ week: weeks[i].week, rate, w: rw, l: rl });
  }

  const rows = weeks.map(wk => {
    const pct = wk.total > 0 ? (100 * wk.w / (wk.w + wk.l || 1)) : 0;
    return `<tr>
      <td>Wk ${wk.week}</td>
      <td class="center">${wk.w}-${wk.l}</td>
      <td class="center"><span class="${pctClass(pct)}">${fmtPct(pct)}</span></td>
    </tr>`;
  }).join('');

  // Rolling chart SVG
  const chartW = 600, chartH = 140, padL = 40, padR = 10, padT = 10, padB = 25;
  const plotW = chartW - padL - padR, plotH = chartH - padT - padB;
  const maxX = rollingPts.length - 1 || 1;
  const sxr = i => padL + (i / maxX) * plotW;
  const syr = v => padT + plotH - ((v - 30) / 50) * plotH; // 30% to 80% range
  const breakEvenY = syr(52.4);

  const pathD = rollingPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sxr(i).toFixed(1)},${syr(p.rate).toFixed(1)}`).join(' ');

  const chartSvg = `
    <svg viewBox="0 0 ${chartW} ${chartH}" style="width:100%;max-width:${chartW}px;height:auto;display:block;margin:8px auto">
      <line x1="${padL}" y1="${breakEvenY}" x2="${chartW-padR}" y2="${breakEvenY}" stroke="var(--yellow)" stroke-dasharray="4,3" opacity="0.5"/>
      <text x="${padL-4}" y="${breakEvenY+4}" fill="var(--yellow)" font-size="9" text-anchor="end">${fmtPct(52.4)}</text>
      <polyline points="${rollingPts.map((p,i) => `${sxr(i).toFixed(1)},${syr(p.rate).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>
      ${rollingPts.map((p, i) => `<circle cx="${sxr(i).toFixed(1)}" cy="${syr(p.rate).toFixed(1)}" r="3" fill="var(--accent)"><title>Wk ${p.week}: ${p.rate.toFixed(2)}% (${p.w}-${p.l})</title></circle>`).join('')}
      <text x="${chartW/2}" y="${chartH-2}" fill="var(--muted)" font-size="10" text-anchor="middle">Rolling ${windowSize}-Week Hit Rate</text>
    </svg>`;

  return `
    <div class="card card-trends">
      <div class="card-title">Rolling Hit Rate by Week</div>
      ${chartSvg}
      <table class="data">
        <thead><tr><th>Week</th><th class="center">W-L</th><th class="center">Hit Rate</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

// ─── NFL Calibration Table ───
function nflRenderCalibration(runs) {
  const picks = nflGetActionablePicks(runs);
  if (picks.length < 10) return '';
  // Bucket by pCover confidence
  const buckets = [
    { lo: 0.50, hi: 0.55, label: '50-55%' },
    { lo: 0.55, hi: 0.60, label: '55-60%' },
    { lo: 0.60, hi: 0.65, label: '60-65%' },
    { lo: 0.65, hi: 0.70, label: '65-70%' },
    { lo: 0.70, hi: 1.01, label: '70%+' },
  ];
  const results = buckets.map(b => {
    const inBucket = picks.filter(p => {
      const pc = p.pCover ?? 0;
      return pc >= b.lo && pc < b.hi;
    });
    const w = inBucket.filter(p => p.result === 'WIN').length;
    const l = inBucket.filter(p => p.result === 'LOSS').length;
    const total = w + l;
    const actualPct = total > 0 ? (100 * w / total) : null;
    const midPred = ((b.lo + Math.min(b.hi, 1.0)) / 2 * 100);
    return { ...b, w, l, total, actualPct, midPred };
  });

  // Filter buckets with data
  const filled = results.filter(r => r.total > 0);
  if (!filled.length) return '';

  const rows = filled.map(r => {
    const diff = r.actualPct !== null ? r.actualPct - r.midPred : null;
    const diffStr = diff !== null ? `${diff >= 0 ? '+' : ''}${diff.toFixed(2)}%` : '—';
    const diffColor = diff !== null ? (diff >= -3 ? 'var(--green)' : diff >= -8 ? 'var(--yellow)' : 'var(--red)') : '';
    return `<tr>
      <td class="center">${esc(r.label)}</td>
      <td class="center">${fmtPct(r.midPred)}</td>
      <td class="center" style="font-weight:700">${r.actualPct !== null ? fmtPct(r.actualPct) : '—'}</td>
      <td class="center" style="color:${diffColor}">${diffStr}</td>
      <td class="center">${r.total}</td>
    </tr>`;
  }).join('');

  return `
    <div class="card card-probs">
      <div class="card-title">Calibration Table</div>
      <table class="data">
        <thead><tr>
          <th class="center">P(Cover) Bucket</th><th class="center">Predicted</th>
          <th class="center">Actual</th><th class="center">Diff</th><th class="center">N</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="card-subtitle" style="margin-top:8px">Predicted = bucket midpoint. Actual = observed hit rate. Well-calibrated model has Diff near 0.</div>
    </div>`;
}

// ─── NFL: Today's Actionable Picks ───
function nflRenderTodayPicks(run) {
  const games = (run.games || [])
    .filter(g => g.status !== 'MISSING_ODDS' && g.status !== 'SKIPPED' && g.status !== 'POSTPONED')
    .filter(g => g.sPick && g.sPick !== 'PASS' && isActionable(g.sConf))
    .sort((a, b) => (b.pCover || 0) - (a.pCover || 0));
  if (!games.length) return `<div class="card card-picks"><div class="card-title">Picks — ${nflGetWeekLabel(run)}</div><div class="no-picks">No actionable picks this week.</div></div>`;
  const items = games.map(g => {
    const projMargin = g.projSpread ?? (Number.isFinite(g.hS) && Number.isFinite(g.aS) ? Math.round((g.hS - g.aS) * 10) / 10 : null);
    const pStr = g.pCover != null ? ` \u00b7 P=${fmtProb(g.pCover)}` : '';
    return `<div class="pick-item">
      <span class="pick-team">${esc(g.sPick)}</span>
      ${confBadge(g.sConf)}
      <span class="pick-meta">sDiff ${fmtNum(g.sDiff, 1)}${pStr}</span>
    </div>`;
  }).join('');
  return `<div class="card card-picks"><div class="card-title">Picks — ${nflGetWeekLabel(run)} (Actionable)</div>${items}</div>`;
}

// ─── NFL Situational Systems ───
// Validated pricing-bias systems (see pyNFL/scripts/situational_systems.py).
// These are the actual betting product; the projection is monitor-only.
const NFL_SYSTEM_LABELS = {
  // "7+" read as if it included the 10+ games. It never does: attribution goes
  // to the narrowest matching system, so 10+ books to its own row and this one
  // is the 7-to-under-10 slice only.
  day_mismatch_over:     'Day mismatch (|spread| 7–<10) — OVER',
  day_mismatch_10_over:  'Day mismatch (|spread| 10+) — OVER',
  week1_under:           'Week 1 — UNDER',
  snf_under:             'Sunday Night Football — UNDER',
  home_dog_7_10:         'Home dog of 7-10 — HOME',
  follow_spread_move:    'Follow spread move (1+ since the week opened) — ATS',
};

// One colour per system so a group header, a record row and a filter all
// read as the same thing at a glance. Families share a hue: the mismatch
// OVERs are oranges, the UNDERs are indigo/violet, the ATS system is green.
// Red is deliberately unused — it means "loss" everywhere else on the page.
const NFL_SYSTEM_COLORS = {
  day_mismatch_over:      'var(--orange)',
  day_mismatch_10_over:   '#fdba74',
  week1_under:            'var(--purple)',
  snf_under:              '#818cf8',
  home_dog_7_10:          'var(--green)',
  follow_spread_move:     '#2dd4bf',
};
const nflSystemColor = (id) => NFL_SYSTEM_COLORS[id] || 'var(--muted)';

function setNflSystemFilter(val) {
  nflSystemFilter = val;
  // Picking a system means "show me this system", so widen to every week —
  // otherwise you get one week's slice of it, which is empty whenever that
  // system didn't fire that week. Clearing the filter leaves the week alone;
  // putting it back to "latest" would be moving a control the user didn't touch.
  if (val !== 'all') nflWeekFilter = 'all';
  render();
}
function nflToggleModel() { nflShowModel = !nflShowModel; render(); }

function nflSystemSelector() {
  const ids = Object.keys(NFL_SYSTEM_LABELS);
  let opts = `<option value="all" ${nflSystemFilter === 'all' ? 'selected' : ''}>All Systems</option>`;
  for (const id of ids) {
    opts += `<option value="${id}" ${nflSystemFilter === id ? 'selected' : ''}>${esc(NFL_SYSTEM_LABELS[id])}</option>`;
  }
  return `<select onchange="setNflSystemFilter(this.value)" style="background:#1e1e1e;color:#e0e0e0;border:1px solid #444;border-radius:6px;padding:4px 10px;font-size:13px;margin-left:10px;cursor:pointer">${opts}</select>`;
}

// Does the selected system apply to this game's pick on this market?
// Strict by default: only the system actually credited with the bet, so
// filtering to one system shows that system's plays and nothing else.
// `loose` also accepts games where it merely fired — the caller falls back to
// that for a confirm-only system, which is never credited and would otherwise
// have nothing to show at all.
function nflSystemMatches(g, market, loose) {
  if (nflSystemFilter === 'all') return true;
  const id = market === 'total' ? g.situationalPick : g.situationalSpreadPick;
  if (id === nflSystemFilter) return true;
  if (!loose || !id) return false;
  return (g.systemsFired || []).includes(nflSystemFilter);
}

function nflRenderSystemPlays(run) {
  const games = (run.games || []).filter(g =>
    (g.situationalPick || g.situationalSpreadPick || (g.systemsConflict || []).length) &&
    g.status !== 'MISSING_ODDS' && g.status !== 'SKIPPED');
  // Chronological: Thursday night first, Monday night last. A game with no
  // kickoff is one carried forward from before the field existed — in a mixed
  // week that means it has already been played, so it sorts first. When no game
  // in the week has one they all tie and the stable sort keeps feed order.
  const kickoff = g => {
    const t = Date.parse(g.commenceTimeIso || '');
    return Number.isFinite(t) ? t : -Infinity;
  };
  games.sort((a, b) => kickoff(a) - kickoff(b));
  const filterLabel = nflSystemFilter === 'all'
    ? '' : ` · ${esc(NFL_SYSTEM_LABELS[nflSystemFilter] || nflSystemFilter)}`;
  const title = `System Plays — ${nflGetWeekLabel(run)}${filterLabel}`;
  if (!games.length) {
    return `<div class="card card-picks"><div class="card-title">${title}</div>
      <div class="no-picks">No system plays this week.</div></div>`;
  }
  // Group by the system that made the pick, in registry order, so the week
  // reads as "here is what each system is telling me" rather than a flat list
  // you have to scan for the system name.
  const collect = (loose) => {
  const bySystem = new Map();
  const standDowns = [];
  // Tallied here rather than over `games` so the summary counts exactly the
  // rows on screen — a filtered card should not report the whole week.
  const tally = { w: 0, l: 0, p: 0, pending: 0 };
  const score = res => {
    if (res === 'WIN') tally.w++;
    else if (res === 'LOSS') tally.l++;
    else if (res === 'PUSH') tally.p++;
    else tally.pending++;
  };
  const push = (id, row) => {
    if (!bySystem.has(id)) bySystem.set(id, []);
    bySystem.get(id).push(row);
  };
  games.forEach(g => {
    const matchup = `${esc(g.away)} @ ${esc(g.home)}`;
    const showTotal = g.situationalPick && nflSystemMatches(g, 'total', loose);
    const showSpread = g.situationalSpreadPick && nflSystemMatches(g, 'spread', loose);
    if (!showTotal && !showSpread) {
      // Two systems pointed opposite ways on the same market, so the engine
      // took neither. It still needs a row: dropped silently, the game just
      // goes missing and the week reads short of the actual slate.
      const fired = g.systemsFired || [];
      if ((g.systemsConflict || []).length &&
          (nflSystemFilter === 'all' || fired.includes(nflSystemFilter))) {
        standDowns.push(`<div class="pick-item" style="opacity:.7">
          <span class="pick-team" style="color:#8a8f98">NO PLAY</span>
          <span class="pick-meta">${matchup}</span>
        ${g._weekLabel ? `<span class="pick-meta">${esc(g._weekLabel)}</span>` : ''}
          <span class="pick-meta">${fired.map(id => esc(NFL_SYSTEM_LABELS[id] || id)).join(' vs ')}</span>
          <span class="result-badge" style="background:transparent;border:1px solid #555;color:#8a8f98">CONFLICT</span>
        </div>`);
      }
      return;
    }
    // every system that fired, so overlaps are visible rather than hidden.
    // A system that lost the market on precedence did NOT agree — it wanted the
    // other side — so it is named rather than counted as agreement.
    const fired = (g.systemsFired || []);
    const overruled = (g.systemsOverruled || []);
    const agreeing = fired.length - 1 - overruled.length;
    const extra =
      (agreeing > 0
        ? `<span class="pick-meta">+${agreeing} more system${agreeing > 1 ? 's' : ''} agree</span>` : '')
      + (overruled.length
        ? `<span class="pick-meta" style="color:#8a8f98">overrules ${
            overruled.map(id => esc(NFL_SYSTEM_LABELS[id] || id)).join(', ')}</span>` : '');
    const conflict = (g.systemsConflict || []).length
      ? `<span class="pick-meta" style="color:var(--red)">CONFLICT — stood down</span>` : '';
    if (showTotal) {
      const res = g.oResult || null;
      score(res);
      push(g.situationalPick, `<div class="pick-item">
        <span class="pick-team">${esc(g.oPick)} ${fmtNum(g.total, 1)}</span>
        <span class="pick-meta">${matchup}</span>
        ${g._weekLabel ? `<span class="pick-meta">${esc(g._weekLabel)}</span>` : ''}
        ${g.pOU != null ? `<span class="pick-meta">P=${fmtProb(g.pOU)}</span>` : ''}
        ${extra}${conflict}
        ${res ? resultBadge(res) : '<span class="result-badge pending">PENDING</span>'}
      </div>`);
    }
    if (showSpread) {
      const res = g.sResult || null;
      score(res);
      push(g.situationalSpreadPick, `<div class="pick-item">
        <span class="pick-team">${esc(g.sPick)}</span>
        <span class="pick-meta">${matchup}</span>
        ${g._weekLabel ? `<span class="pick-meta">${esc(g._weekLabel)}</span>` : ''}
        ${g.pCover != null ? `<span class="pick-meta">P=${fmtProb(g.pCover)}</span>` : ''}
        ${conflict}
        ${res ? resultBadge(res) : '<span class="result-badge pending">PENDING</span>'}
      </div>`);
    }
  });
    return { bySystem, standDowns, tally };
  };
  let { bySystem, standDowns, tally } = collect(false);
  // A confirm-only system is never the credited pick, so a strict pass finds
  // nothing for it. Only then fall back to the games where it merely fired.
  if (!bySystem.size && nflSystemFilter !== 'all') {
    ({ bySystem, standDowns, tally } = collect(true));
  }
  if (!bySystem.size && !standDowns.length) {
    return `<div class="card card-picks"><div class="card-title">${title}</div>
      <div class="no-picks">No system plays this week.</div></div>`;
  }
  // registry order first, then anything unrecognised
  const order = Object.keys(NFL_SYSTEM_LABELS).filter(id => bySystem.has(id))
    .concat([...bySystem.keys()].filter(id => !(id in NFL_SYSTEM_LABELS)));
  const body = order.map(id => {
    const rows = bySystem.get(id);
    const c = nflSystemColor(id);
    return `<div class="pick-item" style="border:none;padding:12px 0 4px">
        <span class="pick-team" style="color:${c};font-size:12px;letter-spacing:.04em;text-transform:uppercase;border-left:3px solid ${c};padding-left:8px">
          ${esc(NFL_SYSTEM_LABELS[id] || id)} <span style="opacity:.7">(${rows.length})</span>
        </span>
      </div>${rows.join('')}`;
  }).join('');
  const stoodDown = standDowns.length ? `<div class="pick-item" style="border:none;padding:12px 0 4px">
      <span class="pick-team" style="color:#8a8f98;font-size:12px;letter-spacing:.04em;text-transform:uppercase;border-left:3px solid #8a8f98;padding-left:8px">
        Stood down — systems conflict <span style="opacity:.7">(${standDowns.length})</span>
      </span>
    </div>${standDowns.join('')}` : '';
  const graded = tally.w + tally.l;
  const bits = [];
  if (graded || tally.p) {
    bits.push(`${tally.w}-${tally.l}${tally.p ? '-' + tally.p : ''}`);
  }
  if (graded) {
    const u = calcUnits(tally.w, tally.l);
    // Risk-to-win-1u at -110: every graded play risks 1.1u, so ROI is profit
    // over what was actually put up, not over the number of bets.
    const roi = u / (1.1 * graded) * 100;
    // One colour for the whole line, driven by units. Win% needs no separate
    // rule: W - 1.1L > 0 is exactly W/(W+L) > 52.38%, so a break-even test on
    // the percentage can never disagree with the sign of the units.
    const col = u >= 0 ? 'var(--green)' : 'var(--red)';
    const wpct = tally.w / graded * 100;
    bits.push(`<span style="color:${col}">${wpct.toFixed(1)}%</span>`);
    bits.push(`<span style="color:${col};font-weight:600">${fmtUnits(u)}</span>`);
    bits.push(`<span style="color:${col};font-weight:600">ROI ${roi >= 0 ? '+' : ''}${roi.toFixed(1)}%</span>`);
  }
  if (tally.pending) bits.push(`${tally.pending} pending`);
  const summary = bits.length
    ? `<div class="card-subtitle">${bits.join(' &middot; ')}</div>` : '';
  return `<div class="card card-picks"><div class="card-title">${title}</div>${summary}${body}${stoodDown}</div>`;
}

// Cumulative record per system. Rows are clickable to filter the whole tab
// to one system. Markup mirrors renderSpreadRecord so it picks up the same
// card/table styling rather than rendering as a bare unstyled table.
function nflRenderSystemRecord(runs) {
  const tally = {};
  (runs || []).forEach(r => (r.games || []).forEach(g => {
    [[g.situationalPick, g.oResult], [g.situationalSpreadPick, g.sResult]].forEach(([id, res]) => {
      if (!id) return;
      tally[id] = tally[id] || { w: 0, l: 0, p: 0, pending: 0 };
      if (res === 'WIN') tally[id].w++;
      else if (res === 'LOSS') tally[id].l++;
      // a PUSH is GRADED (stake refunded, 0u) -- lumping it in with pending
      // reported settled games as if they were still waiting on a result
      else if (res === 'PUSH') tally[id].p++;
      else tally[id].pending++;
    });
  }));
  const ids = Object.keys(tally);
  if (!ids.length) {
    return `<div class="card card-records"><div class="card-title">System Record</div>
      <div class="no-picks">No system plays yet.</div></div>`;
  }
  let TW = 0, TL = 0, TPU = 0, TP = 0;
  const rows = ids
    .sort((a, b) => (tally[b].w + tally[b].l) - (tally[a].w + tally[a].l))
    .map(id => {
      const { w, l, p, pending } = tally[id];
      TW += w; TL += l; TPU += p; TP += pending;
      // pushes are excluded from win% (standard) but counted as graded
      const n = w + l, pct = n ? (w / n * 100) : 0, u = w - l * 1.1;
      const on = nflSystemFilter === id;
      return `<tr onclick="setNflSystemFilter('${on ? 'all' : id}')"
          style="cursor:pointer${on ? ';background:rgba(124,92,255,0.15)' : ''}"
          title="Click to ${on ? 'clear the' : 'filter to this'} system">
        <td>${on ? '▸ ' : ''}<span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${nflSystemColor(id)};margin-right:7px"></span>${esc(NFL_SYSTEM_LABELS[id] || id)}</td>
        <td>${w}-${l}${p ? `-${p}` : ''}</td>
        <td class="center"><span class="${pctClass(pct)}">${fmtPct(pct)}</span></td>
        <td class="center"><span class="${unitClass(u)}">${fmtUnits(u)}</span></td>
        <td class="center">${n + p}${pending ? ` <span style="color:var(--muted)">(+${pending} pend)</span>` : ''}</td>
      </tr>`;
    });
  const tu = TW - TL * 1.1, tn = TW + TL;
  return `
    <div class="card card-records">
      <div class="card-title">System Record</div>
      <table class="data">
        <thead><tr><th>System</th><th>W-L</th><th class="center">Win%</th>
          <th class="center">Flat</th><th class="center">Graded</th></tr></thead>
        <tbody>
          ${rows.join('')}
          <tr style="font-weight:600;border-top:1px solid var(--border)">
            <td>ALL SYSTEMS</td><td>${TW}-${TL}${TPU ? `-${TPU}` : ''}</td>
            <td class="center"><span class="${pctClass(tn ? TW / tn * 100 : 0)}">${fmtPct(tn ? TW / tn * 100 : 0)}</span></td>
            <td class="center"><span class="${unitClass(tu)}">${fmtUnits(tu)}</span></td>
            <td class="center">${tn + TPU}${TP ? ` <span style="color:var(--muted)">(+${TP} pend)</span>` : ''}</td>
          </tr>
        </tbody>
      </table>
      <div class="card-subtitle">${esc(nflRecordSpan(runs))} · flat 1u at -110. Click a row to filter the tab to that system.</div>
    </div>`;
}

// The record is cumulative THROUGH the selected week, not the whole history,
// so it has to say which span it is covering -- otherwise picking a mid-season
// week silently shrinks every number and the table looks like it disagrees
// with itself.
function nflRecordSpan(runs) {
  if (!runs || !runs.length) return 'No graded weeks';
  const f = runs[0], l = runs[runs.length - 1];
  if (f.season === l.season && f.week === l.week) return `${f.season} Week ${f.week}`;
  return `${f.season} Week ${f.week} through ${l.season} Week ${l.week}`;
}

// ─── NFL History View ───
function nflRenderHistoryWeek(run) {
  const games = run.games || [];
  const picks = games.filter(g => g.sPick && g.sPick !== 'PASS' && isActionable(g.sConf));
  const dayW = picks.filter(g => (g.sResult || gradeSpread(g)) === 'WIN').length;
  const dayL = picks.filter(g => (g.sResult || gradeSpread(g)) === 'LOSS').length;
  const dayP = picks.filter(g => (g.sResult || gradeSpread(g)) === 'PUSH').length;
  const hasResults = dayW + dayL + dayP > 0;
  const recordStr = hasResults ? `${dayW}-${dayL}${dayP ? `-${dayP}` : ''}` : `${picks.length} pick${picks.length !== 1 ? 's' : ''}`;
  const cards = games.map(g => {
    const isSkipped = g.status === 'MISSING_ODDS' || g.status === 'SKIPPED' || g.status === 'POSTPONED';
    const isPick = g.sPick && g.sPick !== 'PASS';
    const result = isPick ? (g.sResult || gradeSpread(g)) : null;
    const hasScore = Number.isFinite(g.homeScore) && Number.isFinite(g.awayScore);
    return `<div class="game-card">
      <div class="game-title">${esc(g.away)} @ ${esc(g.home)} <span style="font-weight:400;font-size:0.72rem;color:var(--muted)">Line ${fmtNum(g.line,1)}</span></div>
      <div class="game-detail">
        ${isPick ? `<span class="pick-team">${esc(g.sPick)}</span> ${confBadge(g.sConf)}` : `<span style="color:var(--muted)">${g.burnIn ? 'BURN-IN' : isSkipped ? esc(g.status) : 'PASS'}</span>`}
        ${result ? resultBadge(result) : (isPick && !hasScore ? '<span class="result-badge pending">PENDING</span>' : '')}
      </div>
      ${hasScore ? `<div class="game-detail"><span class="label">Final:</span> ${g.awayScore}-${g.homeScore}</div>` : ''}
    </div>`;
  });
  return `
    <div style="margin-bottom:24px">
      <div class="date-header">
        <span>${nflGetWeekLabel(run)}</span>
        <span class="date-record">${recordStr}</span>
      </div>
      <div class="games-grid">${cards.join('')}</div>
    </div>`;
}

// ─── NFL Player Props Render ───


// Fold archived NBA seasons into the live feed. The live file only ever holds the
// season in progress; last season lives in data/archive/fullseason-<season>.json
// (copied there by py-run-daily.yml). Only the seasons the current selection
// needs are fetched, so the default view costs nothing extra.
async function mergeNbaArchives(data) {
  if (data._liveSeason === undefined) {
    const live = data.runs.map(r => nbaSeason(r.date)).filter(Boolean).sort();
    data._liveSeason = live.length ? live[live.length - 1] : null;
  }
  if (!nbaArchiveManifestLoaded) {
    nbaArchiveManifestLoaded = true;
    try {
      const r = await fetch('data/archive/fullseason-seasons.json?t=' + Date.now(), { cache: 'no-store' });
      if (r.ok) nbaArchivedSeasons = ((await r.json()).seasons || []).slice().sort();
    } catch { /* no archive published: live season only */ }
  }
  nbaCurrentSeason = data._liveSeason || nbaArchivedSeasons[nbaArchivedSeasons.length - 1] || null;
  const want = effectiveSeason() === 'all' ? nbaArchivedSeasons : [effectiveSeason()];
  for (const season of want) {
    if (!nbaArchivedSeasons.includes(season) || nbaArchiveLoaded.has(season)) continue;
    try {
      const r = await fetch(`data/archive/fullseason-${season}.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) continue;
      const have = new Set(data.runs.map(x => x.date));
      const add = ((await r.json()).runs || []).filter(x => !have.has(x.date));
      data.runs = data.runs.concat(add).sort((a, b) => String(a.date).localeCompare(String(b.date)));
      nbaArchiveLoaded.add(season);
    } catch { /* leave that season out rather than break the page */ }
  }
}

async function render() {
  const el = document.getElementById('content');
  el.innerHTML = '<div class="loading"><div class="spinner"></div><br>Loading picks...</div>';

  // Clear/update last-run info for every tab switch
  updateLastRunInfo();
  updateLastSyncInfo();

  // NFL has its own render pipeline
  if (activeTab === 'nfl') {
    return renderNFL();
  }
  // NBA Player Props
  if (activeTab === 'nba-props') {
    return renderNBAProps();
  }
  // NBA Picks: the three full-season models side by side (own renderer)
  if (activeTab === 'nba-preview') {
    return renderNBAPreview();
  }
  // NBA situational systems (pre-registered experiment; own renderer)
  if (activeTab === 'nba-systems') {
    return renderNBASystems();
  }
  // WNBA Player Props (same renderer; keep the points market — it ships for WNBA)
  if (activeTab === 'wnba-props') {
    return renderNBAProps('wnba-props', 'WNBA Player Props', { dropPoints: false });
  }
  // NFL Player Props
  if (activeTab === 'nfl-props') {
    return renderNFLProps();
  }
  // MLB Pitcher Props
  if (activeTab === 'mlb-props') {
    return renderMLBProps();
  }
  // MLB Pitcher Props — Whiff .1/Cap26 variant (same renderer, _w01c26 data file)
  if (activeTab === 'mlb-props-w01c26') {
    return renderMLBProps('mlb-props-w01c26', "MLB K's Whiff .1/Cap26 (shadow)");
  }
  // MLB Pitcher Props — old-live CSW shadow (VAR 1.25 / cap 25, _cv125c25 data file)
  if (activeTab === 'mlb-props-cv125c25') {
    return renderMLBProps('mlb-props-cv125c25', "MLB K's CSW .1 Old (shadow)");
  }
  // MLB Batter Props
  if (activeTab === 'mlb-batter-props') {
    return renderMLBBatterProps();
  }
  // MLB Fade-list Moneyline
  if (activeTab === 'mlb-fade-ml') {
    return renderMLBFadeML();
  }
  if (activeTab === 'mlb-all-ml') {
    return renderMLBAllML();
  }

  if (activeTab === 'mlb-slate-scout') {
    return renderMLBSlateScout();
  }

  const data = await fetchData(activeTab);
  if (!data || !data.runs) {
    const cfg = SOURCES[activeTab];
    const meta = sourceMeta[activeTab];
    const err = meta?.error ? `<div class="card-subtitle" style="margin-top:8px;color:var(--red)">Error: ${esc(meta.error)}</div>` : '';
    el.innerHTML = `
      <div class="card card-games">
        <div class="card-title">No Data Available</div>
        <div class="no-picks" style="padding:20px 0 6px">Unable to load ${esc(cfg?.name || activeTab)} feed.</div>
        <div class="card-subtitle">Attempted local snapshot and GitHub raw fallback.</div>
        ${err}
      </div>`;
    return;
  }

  if (activeTab === 'fullseason') await mergeNbaArchives(data);
  const allRuns = data.runs;
  const runs = filterBySeason(allRuns);
  const nonBurnIn = runs.filter(r => !r.burnIn);
  const latestRun = nonBurnIn.length ? nonBurnIn[nonBurnIn.length - 1] : null;
  const totalPages = Math.ceil(nonBurnIn.length / DAYS_PER_PAGE);
  const modelSummary = await fetchModelSummary(activeTab);

  // Update last run timestamps per model
  updateLastRunInfo();
  updateLastSyncInfo();

  let html = renderRecordBanner(runs, modelSummary);

  // View toggle
  html += `
    <div class="view-toggle">
      <button class="view-btn ${viewMode === 'today' ? 'active' : ''}" onclick="setView('today')">Latest</button>
      <button class="view-btn ${viewMode === 'history' ? 'active' : ''}" onclick="setView('history')">History</button>
      ${seasonSelector(allRuns)}
    </div>`;

  if (viewMode === 'today' && latestRun) {
    // Apply Total/Regular/Playoffs segment filter to ATS widgets.
    const segRuns = filterRunsBySegment(runs);
    html += renderRecap(runs);
    html += renderTodayPicks(latestRun, runs);
    html += renderSpreadRecord(segRuns, modelSummary);
    if (activeTab === 'fullseason-ratings') html += renderLineValue(segRuns);
    html += '<div class="section-label">Cover Probabilities</div>';
    html += renderProbTable(latestRun);
    html += renderVetoTable(runs);
    html += renderRecentVetoes(runs);

    html += '<div class="section-label">Games</div>';
    html += renderGameCards(latestRun);

    html += '<div class="section-label">Spread Trends</div>';
    html += renderLast10(segRuns);
    html += renderWeeklyRolling(segRuns);

    html += '<div class="section-label">Team Records</div>';
    html += renderTeamRecords(segRuns);
    html += renderTeamPicksSection(computeTeamPicks(segRuns), teamPicksFilter, segRuns);

  } else if (viewMode === 'history') {
    html += `
      <div class="date-nav">
        <button onclick="prevPage()" ${historyPage === 0 ? 'disabled' : ''}>Newer</button>
        <span class="current-view">Page ${historyPage + 1} / ${totalPages}</span>
        <button onclick="nextPage()" ${historyPage >= totalPages - 1 ? 'disabled' : ''}>Older</button>
      </div>`;
    const reversed = [...nonBurnIn].reverse();
    const start = historyPage * DAYS_PER_PAGE;
    const pageRuns = reversed.slice(start, start + DAYS_PER_PAGE);
    if (!pageRuns.length) {
      html += '<div class="no-picks">No picks available yet.</div>';
    } else {
      html += pageRuns.map(renderHistoryDay).join('');
    }
  } else {
    html += '<div class="no-picks">No picks available yet.</div>';
  }

  el.innerHTML = html;
}

function setView(mode) { viewMode = mode; historyPage = 0; render(); }

function setRecordFilter(filter) {
  window.__recordFilter = filter;
  render();
}
function prevPage() { if (historyPage > 0) { historyPage--; render(); } }
function nextPage() { historyPage++; render(); }



// Page controls for the Team Picks browser. Global because the section is
// rendered as an HTML string with inline handlers, like its filters.
function setTeamPicksPage(n) {
  teamPicksPage = Math.max(0, n);
  render();
}
