"""
systems_extra.py -- extra context for the shadow "watch" systems added
2026-11-15. Two kinds of information the original screen never had:

  THREE-POINT LUCK (from the saved per-game player logs). For a team's last
  game: threes made above what its usual rate gives on the shots it took,
  minus the same for its opponent, in points. Rates are season-to-date and
  pulled toward the league rate (300 attempts) so early games do not swing
  them. Needs 5 prior games.
      _3own    points from the team's own made threes above expectation
      _3luck   that, minus the opponent's (negative = unlucky)
      _o_3own  the opponent row's _3own

  INTRADAY LINE MOVES (from the live runs' recorded inputs,
  data/run_inputs/nba/<date>/). The first line saved that day against the
  line on the row.
      _spread_move   this team's spread now minus its first spread of the day
                     (positive = the market moved AGAINST this team)
      _total_move    the total now minus the first total of the day

Fields are None when the data is missing, and every watch system treats None
as "does not fire". Nothing here touches the carded systems.
"""
import collections
import glob
import gzip
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(HERE, "..", ".."))
if REPO not in sys.path:
    sys.path.insert(0, REPO)

SHRINK_ATT = 300.0
MIN_PRIOR = 5


def _abbr_map():
    try:
        from core.ratings_model import ABBR
        return dict(ABBR)
    except Exception:
        return {}


def _season(d8):
    y, m = int(d8[:4]), int(d8[4:6])
    s = y if m >= 10 else y - 1
    return f"{s}-{str((s + 1) % 100).zfill(2)}"


def _team_games(season):
    p = os.path.join(REPO, "data", "player_cache", "nba", f"basic_{season}_Regular_Season.json")
    if not os.path.exists(p):
        return []
    try:
        with open(p, encoding="utf-8") as f:
            rows = json.load(f) or []
    except Exception:
        return []
    fix = lambda t: "LAC" if str(t or "").strip() in ("LA", "LAC") else str(t or "").strip()
    tg = collections.defaultdict(lambda: {"m": 0, "a": 0})
    meta = {}
    for r in rows:
        k = (r.get("game_id"), fix(r.get("team")))
        tg[k]["m"] += r.get("fg3m") or 0
        tg[k]["a"] += r.get("fg3a") or 0
        meta[k] = (str(r.get("game_date") or "").replace("-", ""), fix(r.get("opp")))
    out = []
    for (gid, t), v in tg.items():
        d, opp = meta[(gid, t)]
        if d and (gid, opp) in tg:
            o = tg[(gid, opp)]
            out.append({"d": d, "gid": gid, "t": t, "m": v["m"], "a": v["a"], "om": o["m"], "oa": o["a"]})
    out.sort(key=lambda x: (x["d"], str(x["gid"])))
    return out


def _three_point(rows):
    """Attach _3own / _3luck to each team-row (None when not available)."""
    ab = _abbr_map()
    by_season = {}
    for r in rows:
        r["_3own"] = r["_3luck"] = None
    for r in rows:
        season = _season(r["date"])
        if season not in by_season:
            tg = _team_games(season)
            per = collections.defaultdict(list)
            for x in tg:
                per[x["t"]].append(x)
            by_season[season] = (tg, per)
        tg, per = by_season[season]
        t = ab.get(r["team"])
        if not t or not tg:
            continue
        prior = [x for x in per.get(t, []) if x["d"] < r["date"]]
        if len(prior) < MIN_PRIOR:
            continue
        lm = sum(x["m"] for x in tg if x["d"] < r["date"])
        la = sum(x["a"] for x in tg if x["d"] < r["date"])
        lg = (lm / la) if la else 0.36
        p = (sum(x["m"] for x in prior) + lg * SHRINK_ATT) / (sum(x["a"] for x in prior) + SHRINK_ATT)
        op = (sum(x["om"] for x in prior) + lg * SHRINK_ATT) / (sum(x["oa"] for x in prior) + SHRINK_ATT)
        last = prior[-1]
        own = 3.0 * (last["m"] - p * last["a"])
        r["_3own"] = own
        r["_3luck"] = own - 3.0 * (last["om"] - op * last["oa"])


def first_lines(d8):
    """{(away, home): (home line, total)} from the earliest recorded run of the
    day that priced the game before its tip."""
    out = {}
    snaps = []
    for p in sorted(glob.glob(os.path.join(REPO, "data", "run_inputs", "nba", d8, "*.json.gz"))):
        try:
            with gzip.open(p, "rt", encoding="utf-8") as f:
                snaps.append(json.load(f))
        except Exception:
            pass
    snaps.sort(key=lambda s: s.get("startedAt") or "")
    for s in snaps:
        t = str(s.get("startedAt") or "")
        for g in ((s.get("inputs") or {}).get("odds") or {}).get("v") or []:
            k = (g.get("away"), g.get("home"))
            if k in out or not isinstance(g.get("line"), (int, float)) or not isinstance(g.get("total"), (int, float)):
                continue
            tip = str(g.get("startTimeUTC") or "")
            if tip and t and _iso(t) >= _iso(tip):
                continue
            out[k] = (float(g["line"]), float(g["total"]))
    return out


def _iso(s):
    import datetime as dt
    try:
        return dt.datetime.fromisoformat(str(s).replace("Z", "+00:00")).astimezone(dt.timezone.utc).isoformat()
    except Exception:
        return str(s)


def _line_moves(rows):
    cache = {}
    for r in rows:
        r["_spread_move"] = r["_total_move"] = None
        d8 = r["date"]
        if d8 not in cache:
            cache[d8] = first_lines(d8)
        away, home = (r["opp"], r["team"]) if r["is_home"] else (r["team"], r["opp"])
        f = cache[d8].get((away, home))
        if not f or r.get("spread") is None or r.get("total") is None:
            continue
        first_spread = f[0] if r["is_home"] else -f[0]
        r["_spread_move"] = r["spread"] - first_spread
        r["_total_move"] = r["total"] - f[1]


_MODEL_CACHE = {}


def _model_probs(folder):
    """{(date, away, home): (P(home covers), P(away covers), home line)} from a
    model's history -- each game at that model's latest run. Empty when the
    history is not there (a preview's throwaway copy, for instance)."""
    here = os.path.dirname(os.path.abspath(__file__))
    path = os.path.normpath(os.path.join(here, "..", "..", folder, "data", "history.json"))
    try:
        key = (path, os.path.getmtime(path))
    except OSError:
        return {}
    if key in _MODEL_CACHE:
        return _MODEL_CACHE[key]
    out = {}
    try:
        with open(path, encoding="utf-8") as f:
            runs = json.load(f).get("runs", [])
        # The warm-up: every date before the model's first official pick of
        # the season. It logs PASS on everything then (teams short of 10
        # games), so a side counts as a play at 58%+ (2u at 65%+) -- user,
        # 2026-12-07: a real 58% counts. From the first official pick on, only
        # the official play counts.
        official = [str(run.get("date")) for run in runs
                    if any(g.get("sPick") not in (None, "PASS") for g in run.get("games", []))]
        first_official = min(official) if official else "99999999"
        for run in runs:
            warmup = str(run.get("date")) < first_official
            for g in run.get("games", []):
                if g.get("pHomeCover") is None or g.get("pAwayCover") is None or g.get("line") is None:
                    continue
                units = _pct_units(g) if warmup else play_units(g)
                out[(run.get("date"), g.get("away"), g.get("home"))] = (
                    g["pHomeCover"], g["pAwayCover"], g["line"]) + units
    except Exception:
        out = {}
    _MODEL_CACHE.clear()
    _MODEL_CACHE[key] = out
    return out


def play_units(g):
    """(home units, away units) of the model's OFFICIAL spread play on a game:
    the pick it actually logged (sPick), never the stored probability. That
    number is rounded to three places, so a 57.97% pass reads as 0.580 and
    used to count as a play (Kings +14.5, 2026-12-06; user: go off the tag)."""
    pick = g.get("sPick")
    if not pick or pick == "PASS":
        return (0, 0)
    home = str(pick).startswith(str(g.get("home")))
    p = g.get("pHomeCover") if home else g.get("pAwayCover")
    u = g.get("stakeUnits") or (2 if (p or 0) >= 0.65 else 1)
    return (u, 0) if home else (0, u)


def _pct_units(g):
    """(home units, away units) from the cover percentage alone -- used only
    for the warm-up, when the model makes no official picks."""
    ph, pa = g["pHomeCover"], g["pAwayCover"]
    u = lambda p: 2 if p >= 0.65 else (1 if p >= 0.58 else 0)
    return (u(ph), 0) if ph >= pa else (0, u(pa))


def _model_plays(rows):
    """_ko_p / _fs_p: KalmanOff's and Full Season's P(this team covers), and
    the opponent's, plus _ko_u / _fs_u (and _ou): the units of each model's
    official play. The systems test the units, not the probability. Read from each model's own history, so in a live
    run these are current only once that model has run (the workflow rebuilds
    the systems after all the models)."""
    ko, fs = _model_probs("pyFullKalmanOff"), _model_probs("pyFull")
    for r in rows:
        away, home = (r["opp"], r["team"]) if r["is_home"] else (r["team"], r["opp"])
        for tag, src in (("ko", ko), ("fs", fs)):
            v = src.get((r["date"], away, home))
            ok = v is not None and abs(v[2]) < 18
            mine, theirs = ((v[0], v[1]) if r["is_home"] else (v[1], v[0])) if ok else (None, None)
            r[f"_{tag}_p"], r[f"_{tag}_op"] = mine, theirs
            # units of the model's official play on this team / on the opponent
            # (0 = no play, None = the model has no number for the game)
            um, ut = ((v[3], v[4]) if r["is_home"] else (v[4], v[3])) if ok else (None, None)
            r[f"_{tag}_u"], r[f"_{tag}_ou"] = um, ut


def _last_meeting(rows):
    """_lm_margin / _lm_days: the team's margin in its most recent settled game
    against this opponent, and how many days ago that was (blowout_revenge_ats).
    Only games in ``rows`` count, so it never reaches into another season."""
    last = {}
    for r in sorted(rows, key=lambda r: (r["d"], r["gi"])):
        k = (r["team"], r["opp"])
        m = last.get(k)
        r["_lm_margin"] = m[1] if m else None
        r["_lm_days"] = (r["d"] - m[0]).days if m else None
        if r.get("settled") and r.get("margin") is not None:
            last[k] = (r["d"], r["margin"])


def _prev_total(rows):
    """_p_tot_diff: how far the team's most recent settled game finished from
    its total (points minus the line; negative = under). road_off_under."""
    last = {}
    for r in sorted(rows, key=lambda r: (r["d"], r["gi"])):
        r["_p_tot_diff"] = last.get(r["team"])
        if r.get("settled") and r.get("_pts") is not None and r.get("total") is not None:
            last[r["team"]] = r["_pts"] - r["total"]


def attach(rows):
    """Add the extra fields to every team-row, then the opponent's _3own."""
    try:
        _three_point(rows)
    except Exception as e:
        print(f"  [systems] three-point context failed (non-fatal): {e}")
    try:
        _line_moves(rows)
    except Exception as e:
        print(f"  [systems] line-move context failed (non-fatal): {e}")
    try:
        _model_plays(rows)
    except Exception as e:
        print(f"  [systems] model-play context failed (non-fatal): {e}")
    try:
        _last_meeting(rows)
    except Exception as e:
        print(f"  [systems] last-meeting context failed (non-fatal): {e}")
    try:
        _prev_total(rows)
    except Exception as e:
        print(f"  [systems] previous-total context failed (non-fatal): {e}")
    by_gi = collections.defaultdict(dict)
    for r in rows:
        by_gi[r["gi"]][r["is_home"]] = r
    for r in rows:
        o = by_gi[r["gi"]].get(not r["is_home"])
        r["_o_3own"] = o.get("_3own") if o else None
        r["_o_p_tot_diff"] = o.get("_p_tot_diff") if o else None      # road_off_under
        r["_o_spread_price"] = o.get("spread_price") if o else None   # juiced_side_ats
    return rows
