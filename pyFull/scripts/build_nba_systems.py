"""
build_nba_systems.py -- evaluate the frozen registry on tonight's slate, log
the plays, grade what has finished, and write the dashboard feed.

Called from run_daily.py after the games are analyzed, and safe to call by
hand. Off-season safe: a slate with no games writes a valid empty feed and a
NO PLAY ledger row rather than crashing, so this can ship now and sit idle
until October.

Order matters. Grading runs BEFORE tonight's plays are appended, so a re-run
during a slate cannot grade a game that has not finished, and the ledger's
pending count always means "waiting on a final" rather than "waiting on a
run".

Usage:
    python build_nba_systems.py                 # today, from history.json
    python build_nba_systems.py --date 20260115 # rebuild one day
    python build_nba_systems.py --seed          # replay 2025-26 into the ledger
"""
import argparse
import datetime
import json
import os
import shutil

import situational_systems as R
import systems_context as C
import systems_log as LOG
import systems_extra as X

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.normpath(os.path.join(HERE, "..", "data"))
OUT = os.path.join(DATA, "nba-systems.json")
DASH = os.path.normpath(os.path.join(HERE, "..", "..", "PythonDashboard",
                                     "data", "nba-systems.json"))

NOTES = [
    "PRE-REGISTERED EXPERIMENT, NOT A BETTING PRODUCT. Every backtest number "
    "on this page is in-sample, from a single season screened over ~3,600 "
    "conditions. A permutation test says that screen returns 13 winners where "
    "noise returns 7.1, and that its best system (+30.9u) is what noise "
    "produces one time in five.",
    "A walk-forward test says systems picked this way do not hold: 22 selected "
    "on the first half of 2025-26 went -76.2u, -4.2% ROI on the second half, "
    "with 5 of 22 staying positive where chance predicts 11.",
    "THE CONTROLS WERE DROPPED 2026-09-02. Five known-junk conditions that "
    "cleared the same ROI > 10% bar used to run alongside these as a null. "
    "Without them the forward record can only be read against break-even, not "
    "against what this screen returns on nothing. bigdog_ml in particular was "
    "the canary for the frozen moneyline conversion, which still prices three "
    "of the seven carded systems.",
    "MONEYLINE PLAYS CARRY TWO PRICES. `price` is the frozen conversion and "
    "grades the entry so the forward record stays comparable with the "
    "backtest; `book_price` is the real h2h number. Their difference measures "
    "how wrong the conversion is -- something the backtest could never do.",
    "CARDED 2026-09-02: all seven candidates are bet. That was decided at "
    "registry freeze, on the in-sample evidence above, without waiting for the "
    "25-play out-of-sample gate.",
]


def finals_from_store(store):
    """(date, away, home) -> (away_score, home_score) for every settled game."""
    out = {}
    for r in store.get("runs", []):
        for g in r.get("games", []):
            a, h = g.get("awayScore"), g.get("homeScore")
            if isinstance(a, (int, float)) and isinstance(h, (int, float)):
                out[(r.get("date"), g.get("away"), g.get("home"))] = (float(a), float(h))
    return out


def _play_row(row, s, date):
    away, home = (row["opp"], row["team"]) if row["is_home"] else (row["team"], row["opp"])
    if s["market"] == "total":
        play = "{0} {1}".format(s["side"], LOG._fmt(row["total"]))
        price = LOG._price_or_default(
            row.get("over_ml") if s["side"] == "OVER" else row.get("under_ml"))
    elif s["market"] == "spread":
        play = "{0} {1}".format(row["team"], LOG._fmt(row["spread"], signed=True))
        price = LOG._price_or_default(row.get("spread_price"))
    else:
        play = "{0} ML".format(row["team"])
        # real moneyline when available (2026-11-09); conversion only as fallback
        price = row.get("ml_price") if row.get("ml_price") is not None else R.ml_american(row["spread"])
    return {
        "date": date, "system": s["id"], "tier": s["tier"], "market": s["market"],
        "side": s["side"], "label": s["label"], "play": play, "team": row["team"],
        "game": "{0} @ {1}".format(away, home), "away": away, "home": home,
        "line": row["total"] if s["market"] == "total" else row["spread"],
        "spread": row["spread"], "total": row["total"],
        "price": price, "book_price": row.get("ml_price") if s["market"] == "h2h" else None,
        "status": s.get("status", LOG.SHADOW),
        "startTimeUTC": row.get("startTimeUTC"),
    }


def build(date=None, store=None, pending=None, write_dashboard=True):
    """Evaluate `date`'s slate. `pending` is tonight's odds rows when called
    live; without it the date is read from history."""
    if store is None:
        with open(os.path.join(DATA, "history.json"), encoding="utf-8") as fh:
            store = json.load(fh)
    date = date or datetime.datetime.now().strftime("%Y%m%d")

    stats = C.load_stats()
    games = C.load_games(store=store, pending=pending, pending_date=date)
    rows, playoff_start = C.build(games, stats)
    C.enrich(rows, games)
    X.attach(rows)          # three-point luck and intraday line moves (watch systems)

    blob = LOG.load()

    # 1. grade first -- see the module docstring
    graded = LOG.grade(blob, finals_from_store(store))

    # 2. tonight's plays
    todays = [r for r in rows if r["date"] == date]
    plays = []
    for row in todays:
        for s in R.evaluate(row):
            plays.append(_play_row(row, s, date))
    # card first, then shadow, first tip inside each: the card is what gets
    # acted on and must not be interleaved with rows kept only for the record
    plays.sort(key=lambda p: (0 if p["status"] == LOG.CARD else 1,
                              R.TIERS.index(p["tier"]) if p["tier"] in R.TIERS else 9,
                              str(p.get("startTimeUTC") or ""), p["system"]))

    # 3. log them (idempotent on date|system|team)
    # The LAST run before tip decides (2026-11-11): a pending play for a game
    # that has not started yet is dropped if this run no longer fires it (the
    # line flipped, e.g. the dog became the favourite), and a play that still
    # fires takes this run's line and price.
    now_utc = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur = {}
    for row in todays:
        for s in R.evaluate(row):
            cur[(date, s["id"], row["team"])] = _play_row(row, s, date)
    fired = set(cur)
    seen = {tuple(LOG._sides(row)) for row in todays}   # games this run priced
    def _unstarted(e):
        st = e.get("startTimeUTC")
        return bool(st) and str(st).replace("Z", "+00:00") > now_utc
    kept, dropped = [], 0
    for e in blob["entries"]:
        if (e.get("date") == date and e.get("result") == "pending" and not e.get("no_play")
                and _unstarted(e)):
            k = (e["date"], e["system"], e.get("team"))
            if k not in fired:
                if (e.get("away"), e.get("home")) in seen:
                    dropped += 1
                    continue
                kept.append(e)          # game missing from this run's feed: keep
                continue
            p = cur[k]
            e["play"], e["line"], e["price"] = p["play"], p["line"], p["price"]
            # A system carded or shadowed before tip takes effect on today's
            # games too (user, 2026-12-10): an unstarted play follows the
            # registry as it stands at this run.
            _s = R.BY_ID.get(e["system"])
            if _s:
                e["status"], e["tier"] = _s.get("status", e.get("status")), _s.get("tier", e.get("tier"))
            if p["market"] == "h2h":
                e["book_price"] = p.get("book_price")
                e["conv_price"] = R.ml_american(p["spread"])
            else:
                e["book_price"] = p["price"]
        kept.append(e)
    blob["entries"] = kept
    if dropped:
        print("  [systems] dropped {0} play(s) that no longer fire".format(dropped))
    # A game that has already tipped is closed (2026-11-26): a run after tip
    # may see live or moved numbers, and must neither add a play to it nor
    # change what the card showed for it.
    def _row_started(row):
        st = row.get("startTimeUTC")
        return bool(row.get("settled")) or (bool(st) and str(st).replace("Z", "+00:00") <= now_utc)
    added = 0
    for row in todays:
        if _row_started(row):
            continue
        for s in R.evaluate(row):
            if LOG.add(blob, date=date, system=s["id"], row=row) is not None:
                added += 1
    # the card for a started game is what the ledger holds for it
    started_games = {tuple(LOG._sides(row)) for row in todays if _row_started(row)}
    if started_games:
        plays = [p for p in plays if (p.get("away"), p.get("home")) not in started_games]
        for e in blob["entries"]:
            if (e.get("date") == date and not e.get("no_play")
                    and (e.get("away"), e.get("home")) in started_games):
                q = dict(e)
                q["started"] = True
                q.setdefault("label", R.BY_ID[e["system"]]["label"] if e["system"] in R.BY_ID else "")
                plays.append(q)
        plays.sort(key=lambda p: (0 if p["status"] == LOG.CARD else 1,
                                  R.TIERS.index(p["tier"]) if p["tier"] in R.TIERS else 9,
                                  str(p.get("startTimeUTC") or ""), p["system"]))
    if todays and not plays:
        LOG.add_no_play(blob, date, "slate had games, no system fired")
    LOG.save(blob)

    # 4. records: live ledger vs the in-sample backtest, never merged
    records = {}
    for s in R.SYSTEMS:
        records[s["id"]] = {
            "live": LOG.tally(blob["entries"], system=s["id"]),
            # plays logged on the day only -- no history written in afterwards
            "real_time": LOG.tally(blob["entries"], system=s["id"], real_time=True),
            "shadow": LOG.tally(blob["entries"], system=s["id"], status=LOG.SHADOW),
            "card": LOG.tally(blob["entries"], system=s["id"], status=LOG.CARD),
            # replayed 2025-26, held out of live -- the claim, not the evidence
            "seeded": LOG.tally(blob["entries"], system=s["id"], backfilled=True),
            "backtest": dict(s["backtest"]),
        }

    feed = {
        "sport": "NBA", "type": "systems",
        "generated": LOG._now(),
        "date": date,
        "dateDisplay": "{0}-{1}-{2}".format(date[:4], date[4:6], date[6:]),
        "registry_frozen": blob.get("registry_frozen"),
        "promotion_min_plays": R.PROMOTION_MIN_PLAYS,
        "bar_roi": R.BAR_ROI,
        "games_today": len({r["gi"] for r in todays}),
        "ml_conversion": {"a": R.ML_FIT_A, "b": R.ML_FIT_B, "hold": R.ML_HOLD,
                          "note": "frozen at the 2025-26 fit; never refit"},
        "systems": [{
            "id": s["id"], "tier": s["tier"], "market": s["market"],
            "side": s["side"], "label": s["label"],
            # the MLB rule-status shape: display name, the literal trigger, and
            # a one-line why carrying the record and the carding date
            "name": s.get("name", s["id"]),
            "rule": s.get("rule", ""),
            "why": s.get("why", ""),
            "mechanism": s["mechanism"],
            "backtest": dict(s["backtest"]),
            "status": s.get("status", LOG.SHADOW),
        } for s in R.SYSTEMS],
        "today": plays,
        "records": records,
        "log": blob["entries"],
        "totals": {
            "live": LOG.tally(blob["entries"]),
            "card": LOG.tally(blob["entries"], status=LOG.CARD),
            "shadow": LOG.tally(blob["entries"], status=LOG.SHADOW),
            "candidate": LOG.tally([e for e in blob["entries"]
                                    if e.get("tier") == "candidate"]),

        },
        "notes": NOTES,
    }
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(feed, fh, indent=1)
    if write_dashboard:
        try:
            os.makedirs(os.path.dirname(DASH), exist_ok=True)
            shutil.copy2(OUT, DASH)
        except Exception as e:
            print("  [systems] dashboard copy failed: {0}".format(e))

    print("  [systems] {0}: {1} game(s), {2} play(s) ({3} new), {4} graded"
          .format(date, feed["games_today"], len(plays), added, len(graded)))
    return feed


def seed():
    """Replay every settled 2025-26 game through the registry so the ledger
    opens with a full, gradeable history. Marked `backfilled` so it stays out
    of the live record -- it is the claim under test, not evidence for it."""
    with open(os.path.join(DATA, "history.json"), encoding="utf-8") as fh:
        store = json.load(fh)
    stats = C.load_stats()
    games = C.load_games(store=store)
    rows, _ = C.build(games, stats)
    C.enrich(rows, games)

    blob = LOG.load()
    blob["entries"] = [e for e in blob["entries"] if not e.get("backfilled")]
    n = 0
    for row in rows:
        if not row["settled"]:
            continue
        for s in R.evaluate(row):
            e = LOG.add(blob, date=row["date"], system=s["id"], row=row)
            if e is not None:
                e["backfilled"] = True
                n += 1
    graded = LOG.grade(blob, finals_from_store(store), dry_run=True)
    LOG.save(blob)
    print("  [seed] {0} backfilled plays, {1} graded".format(n, len(graded)))
    return blob


def backfill_watch(since, until=None):
    """Write this season's history for the WATCH systems into the ledger:
    every settled game from `since` on that a watch system fires, at the line
    in history (the last line before tip), graded. Idempotent. These are
    ordinary shadow entries (not `backfilled`), flagged `hist` so the log
    shows they were added after the fact."""
    with open(os.path.join(DATA, "history.json"), encoding="utf-8") as fh:
        store = json.load(fh)
    games = C.load_games(store=store)
    rows, _ = C.build(games, C.load_stats())
    C.enrich(rows, games)
    X.attach(rows)
    blob = LOG.load()
    n = 0
    for row in rows:
        if not row["settled"] or row["date"] < since or (until and row["date"] > until):
            continue
        for s in R.evaluate(row):
            if s.get("tier") != "watch":
                continue
            e = LOG.add(blob, date=row["date"], system=s["id"], row=row)
            if e is not None:
                e["hist"] = True
                n += 1
    graded = LOG.grade(blob, finals_from_store(store), dry_run=True)
    blob["entries"].sort(key=lambda e: (str(e.get("date") or ""), 1 if e.get("hist") else 0))
    LOG.save(blob)
    print("  [watch] {0} history plays added, {1} graded".format(n, len(graded)))
    return blob


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", default=None)
    ap.add_argument("--backfill-watch", metavar="YYYYMMDD", default=None,
                    help="add the watch systems' history from this date on, then build")
    ap.add_argument("--seed", action="store_true")
    ap.add_argument("--no-dashboard", action="store_true")
    args = ap.parse_args()
    if args.seed:
        seed()
    if args.backfill_watch:
        backfill_watch(args.backfill_watch)
    build(date=args.date, write_dashboard=not args.no_dashboard)


if __name__ == "__main__":
    main()
