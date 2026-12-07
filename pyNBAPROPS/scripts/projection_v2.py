"""
Second projection (2026-12-07, user): season-rate x fitted-minutes model.

The live engine leans on the last few games; this one uses a player's
per-minute rate over the whole season (shrunk toward last season's rate, with
a light weight on the last 10 games) times a fitted minutes projection that
moves minutes when teammates are newly out or returning.

Fitted on 2025-26 (Jan-Apr, 24,873 lines) and tested untouched on 2026-27:
average miss on assists 1.76 (engine 1.83, book 1.76). Betting it against real
prices loses about the vig in nearly every market and side. It is used here
only for the over plays listed in V2_OVER_THRESHOLD, starting with:

    assists OVER at 65%+ : 67-35 +11.0u (2025-26), 34-19 +4.6u (2026-27)

Anything below 65% lost in both seasons. Do not widen it to other markets or
thresholds without re-running the two-season test.
"""

import json
import math
import os
import datetime as _dt

from scipy.stats import nbinom

# Minutes model: const, last-3, last-5, last-10, season, last game,
# newly-vacated share, long-vacated share, returning share, back-to-back, rest 4+.
MIN_BETA = [4.277538, 0.158587, 0.188306, 0.194731, 0.202966, 0.101556,
            0.114673, 0.046459, -0.288047, 0.244575, -0.893326]
PRIOR_MINUTES = 500.0        # last season's rate counts as this many minutes
PRIOR_MIN_SAMPLE = 300.0     # ...if the player logged at least this many
RECENT_WEIGHT = {"assists": 0.3, "rebounds": 0.0}      # weight on the last-10 per-minute rate
OPP_EXPONENT = {"assists": 1.0, "rebounds": 0.75}       # opponent allowed / league average
NB_SIZE = {"assists": 17.26, "rebounds": 16.12}          # negative-binomial size (spread)
STAT = {"assists": "ast", "rebounds": "reb"}

# The plays taken from this projection.
# 2026-12-07 (user): rebounds OVER at 70%+. Two-season test: 31-18 +5.4u
#   (2025-26) and 21-8 +7.9u (2026-27). 68% lost in 2025-26 (39-31 -1.5u).
V2_OVER_THRESHOLD = {"assists": 0.65, "rebounds": 0.70}
V2_MIN_LINE = {"assists": 2.5, "rebounds": 3.5}
V2_MAX_JUICE = -200


def _mean(v):
    return sum(v) / len(v) if v else 0.0


def _days(a, b):
    try:
        return (_dt.date.fromisoformat(a) - _dt.date.fromisoformat(b)).days
    except Exception:
        return 2


def load_prior_season_totals(season, cache_dir):
    """{player_id: {min, ast, ...}} from last season's cached regular-season logs."""
    try:
        y = int(season[:4]) - 1
        prev = f"{y}-{str(y + 1)[-2:]}"
        path = os.path.join(cache_dir, f"basic_{prev}_Regular_Season.json")
        with open(path, "r") as f:
            logs = json.load(f)
    except Exception:
        return {}
    out = {}
    for g in logs:
        t = out.setdefault(int(g["player_id"]), {"min": 0.0, "ast": 0.0, "reb": 0.0, "fg3m": 0.0, "pts": 0.0})
        for k in t:
            t[k] += g.get(k, 0) or 0
    return out


def build_context(player_logs, injury_report, team_date_roster, team_name_to_pid,
                  game_date, expected_to_play, prior_totals):
    """
    Everything the projection needs that is shared across players.

    expected_to_play : set of player_ids known/assumed to play tonight (used to
        spot a regular coming back after missing the team's last three games).
    """
    from sources.game_context import get_absent_player_ids

    prior = {}
    for pid, games in player_logs.items():
        pv = [g for g in games if not game_date or g.get("game_date", "") < game_date]
        if pv:
            prior[int(pid)] = pv
    dates_by_team = {}
    for (t, d) in team_date_roster:
        if d and (not game_date or d < game_date):
            dates_by_team.setdefault(t, []).append(d)

    # Opponent-allowed totals per team-game, from the logs.
    made = {}
    opp_of = {}
    for pv in prior.values():
        for g in pv:
            key = (g.get("team"), g.get("game_date"))
            m = made.setdefault(key, {"ast": 0.0, "reb": 0.0})
            for _k in m:
                m[_k] += g.get(_k, 0) or 0
            opp_of[key] = g.get("opp")
    allowed = {}
    league = {}
    for key, tot in made.items():
        for _k, _v in tot.items():
            allowed.setdefault((opp_of.get(key), _k), []).append(_v)
            league.setdefault(_k, []).append(_v)

    teams = {}
    for team, ds in dates_by_team.items():
        ds = sorted(ds)
        if len(ds) < 5:
            continue
        last3 = set()
        for d in ds[-3:]:
            last3 |= team_date_roster.get((team, d), set())
        last5 = set()
        for d in ds[-5:]:
            last5 |= team_date_roster.get((team, d), set())
        absent = get_absent_player_ids(team, injury_report or {}, team_name_to_pid, min_mpg=0)
        m10 = {}
        for q in last5 | absent:
            pv = prior.get(int(q))
            if pv and pv[-1].get("team") == team:
                m10[q] = _mean([g.get("min", 0) for g in pv[-10:]])
        vac_new = sum(m10[q] for q in absent if q in m10 and q in last3)
        vac_all = sum(m10[q] for q in absent if q in m10)
        ret = sum(m for q, m in m10.items()
                  if q not in absent and q not in last3 and m >= 20 and q in expected_to_play)
        act = sum(m for q, m in m10.items() if q not in absent and q in last5) or 1.0
        teams[team] = {"vac_new": vac_new, "vac_all": vac_all, "ret": ret, "act": act}

    return {"prior": prior, "teams": teams, "allowed": allowed, "league": league,
            "prior_totals": prior_totals or {}, "date": game_date}


def project(ctx, pid, team, opp, market):
    """Return (projection, projected_minutes) or None when it cannot be projected."""
    k = STAT.get(market)
    pv = ctx["prior"].get(int(pid))
    tc = ctx["teams"].get(team)
    if not k or not pv or len(pv) < 5 or tc is None or pv[-1].get("team") != team:
        return None
    mins = [g.get("min", 0) for g in pv]
    l10 = pv[-10:]
    m10 = _mean([g.get("min", 0) for g in l10])
    share = m10 / tc["act"]
    rest = _days(ctx["date"], pv[-1].get("game_date", "")) if ctx["date"] else 2
    x = [1.0, _mean(mins[-3:]), _mean(mins[-5:]), m10, _mean(mins), mins[-1],
         tc["vac_new"] * share, (tc["vac_all"] - tc["vac_new"]) * share, tc["ret"] * share,
         1.0 if rest == 1 else 0.0, 1.0 if rest >= 4 else 0.0]
    pmin = min(40.0, max(5.0, sum(a * b for a, b in zip(x, MIN_BETA))))

    smin = sum(mins)
    sstat = sum(g.get(k, 0) or 0 for g in pv)
    pt = ctx["prior_totals"].get(int(pid))
    if pt and pt.get("min", 0) > PRIOR_MIN_SAMPLE:
        rs = (sstat + pt[k] / pt["min"] * PRIOR_MINUTES) / (smin + PRIOR_MINUTES)
    else:
        rs = sstat / max(smin, 1.0)
    r10 = sum(g.get(k, 0) or 0 for g in l10) / max(sum(g.get("min", 0) for g in l10), 1.0)
    lam = RECENT_WEIGHT.get(market, 0.0)
    rate = (1 - lam) * rs + lam * r10

    oa = ctx["allowed"].get((opp, k), [])
    lg = ctx["league"].get(k, [])
    ratio = (_mean(oa) / _mean(lg)) if len(oa) >= 8 and lg else 1.0
    return rate * pmin * ratio ** OPP_EXPONENT.get(market, 0.0), pmin


def over_probability(mu, line, market):
    """P(over) with pushes removed, negative-binomial around the projection."""
    mu = max(mu, 0.05)
    k = NB_SIZE[market]
    pu = float(nbinom.cdf(math.ceil(line) - 1, k, k / (k + mu)))
    po = float(1 - nbinom.cdf(math.floor(line), k, k / (k + mu)))
    return po / (pu + po) if pu + po > 0 else 0.5


def over_pick(ctx, pid, team, opp, market, line, over_price):
    """
    The assists-over play. Returns dict(proj, p, pmin) when it qualifies, else None.
    """
    th = V2_OVER_THRESHOLD.get(market)
    if th is None or line is None or over_price is None:
        return None
    if line < V2_MIN_LINE.get(market, 0) or int(over_price) < V2_MAX_JUICE:
        return None
    out = project(ctx, pid, team, opp, market)
    if out is None:
        return None
    mu, pmin = out
    p = over_probability(mu, line, market)
    if p < th:
        return None
    return {"proj": mu, "p": p, "pmin": pmin}
