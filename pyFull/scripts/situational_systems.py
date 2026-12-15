"""
situational_systems.py -- the NBA systems registry. Pre-registered, frozen.

READ THIS BEFORE CHANGING A NUMBER.

Every record below is IN-SAMPLE. These systems were found by screening ~3,600
conditions against a single season (2025-26, 1,320 games), and two tests say a
screen that size cannot separate signal from noise (validate_systems.py):

  PERMUTATION (300 shuffles; results reassigned between games, lines and
  situations held fixed): the screen returns 13 survivors where noise returns
  7.1 (P=0.050), and its best system at +30.9u is what noise produces one time
  in five (P=0.197). The only condition to beat the null on a price-free
  z-score was 'after ATS cover by 10+' at z=3.94 -- and it then collapsed out
  of sample. The candidates here sit at z=2.66 and below, against a noise
  distribution whose MAXIMUM averages 2.52.

  WALK-FORWARD (select on games before 2026-02-06, score after): 22 systems
  that cleared the bar on the first half went 915-908, -76.2u, -4.2% ROI on
  the second. Five of 22 stayed positive where chance predicts eleven.

The registry still freezes before a ball is tipped and every system grades
forward, so next season's out-of-sample record remains the thing that decides
whether any of this is real.

WHAT IS BET (2026-09-02): the seven candidates are CARDED. That decision was
taken at freeze, on the in-sample evidence above, without waiting for the
PROMOTION_MIN_PLAYS gate.

THE CONTROLS WERE DROPPED THE SAME DAY (see the note in SYSTEMS below). Five
known-junk conditions that cleared the identical ROI > 10% bar were carried so
the season could show whether the carded systems were distinguishable from
noise; they are gone. Nothing now separates "this edge is real" from "this
screen returns +14% on anything" except the forward record itself, read against
break-even rather than against a null.

TWO TIERS

  candidate  a stated mechanism, cleared ROI > 10% on 2025-26. All seven are
             carded and bet.
  reference  the model's own totals probability. Not a system and never bet
             from this tab -- the benchmark a situational system must beat to
             justify existing. It was among the few things in the screen that
             held up out of sample, which makes it the last comparison left.

MONEYLINE PRICING -- THE ONE PLACE THIS FILE PRINTS A NUMBER IT DID NOT OBSERVE

The odds feed carried no h2h market before 2026-09, so the ML systems have no
observed historical price. Their backtest units come from converting the spread
to a fair win probability and adding a hold, and the coefficients below are
FROZEN AT THE 2025-26 FIT so pricing cannot drift between seasons.

That conversion is known to be wrong in a specific, measurable way. Fit
in-sample, it should return about -2.25% in every spread bucket; instead it
returns -13.1% on small favourites and +7.3% on small dogs, a swing of twenty
points. Any ML system concentrated in one bucket inherits that error as fake
edge. bigdog_ml was the control that would have exposed exactly that and has
been dropped, so THREE carded systems (elite_dog_ml, rematch_dog_ml,
blowout_dog_ml) now settle on a price this file knows to be miscalibrated with
nothing left to measure the miscalibration against.

From 2026-09 the feed carries real h2h. Every live ML play therefore records
BOTH prices: `price` (converted, so the forward record stays comparable with
the backtest) and `book_price` (what was actually available). The gap between
them is the measurement this registry could never make before.
"""
import math

CARD, SHADOW = "card", "shadow"

BAR_ROI = 0.10             # shipping bar, applied to the tier's own pricing
PROMOTION_MIN_PLAYS = 25   # live plays before a shadow system may be promoted

# Status is per system and lives HERE -- the single source of truth. The ledger
# reads it when it logs a play; the dashboard reads it out of the feed. Edit
# this file, never either surface.
#
# 2026-09-02, user decision: the seven candidates were promoted to CARD at
# registry freeze, BEFORE any out-of-sample game existed. The 25-play gate
# below was written for exactly that moment and was not used. The controls stay
# SHADOW, so the candidate-versus-control comparison this registry was built
# around still runs -- it is now a comparison between money and no money rather
# than between two tracked groups.
#
# 2026-11-17, user decision: elite_dog_ml and elite_dog_ats moved CARD ->
# SHADOW. Still evaluated, logged and graded every day; no longer bet. Plays
# already logged as carded keep that status in the ledger.
# 2026-11-25, user decision: blowout_dog_ml (8-11) and blowout_dog_ats (9-10)
# moved CARD -> SHADOW. Their carded plays stay carded.
# 2026-11-25, user decision: home_dog_5_under moved CARD -> SHADOW (34-25 on the
# season but 11-12 over the last two weeks). Its carded plays stay carded.
# 2026-11-19, user decision: that was a mistake -- both are CARD again. Their
# six plays logged as shadow in between (Nov 17-18) were re-marked carded.

# --- frozen spread -> moneyline conversion (2025-26 logistic fit) -----------
# P(win) = sigmoid(ML_FIT_A + ML_FIT_B * -spread), then half the hold per side.
# Do not refit. Re-fitting each season would silently reprice the entire
# forward record and make it incomparable with the backtest it is testing.
ML_FIT_A = 0.0
ML_FIT_B = 0.12983578423978293
ML_HOLD = 0.045


def ml_fair(spread):
    """Fair win probability for a team laid `spread` (negative = favourite)."""
    return 1.0 / (1.0 + math.exp(-(ML_FIT_A + ML_FIT_B * -spread)))


def ml_book_prob(spread):
    return min(0.995, max(0.005, ml_fair(spread) + ML_HOLD / 2))


def ml_american(spread):
    """The converted price as an American number, for display and logging."""
    p = ml_book_prob(spread)
    return round(-100.0 * p / (1.0 - p)) if p >= 0.5 else round(100.0 * (1.0 - p) / p)


def ml_payout(spread):
    """Net units won per 1u risked when this team wins its moneyline."""
    return (1.0 / ml_book_prob(spread)) - 1.0


# ---------------------------------------------------------------------------
def _elite_dog(r):
    """A .650+ SU team getting points. Needs 10 prior games, so it cannot fire
    before roughly day 21 of the season."""
    return (r["n_prior"] >= 10 and r["su_pct"] is not None
            and r["su_pct"] >= 0.65 and r["dog"])


def _blowout_dog(r):
    """A dog whose last game was a 15+ point win."""
    return r["dog"] and r["prev_margin"] is not None and r["prev_margin"] >= 15


#: Blowout dog ML is not played at a price longer than this (user, 2026-12-10).
BLOWOUT_DOG_ML_MAX_PRICE = 250


def _blowout_dog_ml(r):
    """Blowout dog, moneyline: skipped when the dog is longer than +250. At
    +251 and up it went 8-29 in 2025-26 and 1-6 in 2026-27 through Dec 9. Uses
    the real moneyline when the feed has one, else the converted price."""
    if not _blowout_dog(r):
        return False
    price = r.get("ml_price")
    if price is None:
        price = ml_american(r["spread"])
    return price <= BLOWOUT_DOG_ML_MAX_PRICE


def _rematch_dog(r):
    """A dog facing the same opponent it just played."""
    return r["dog"] and r["rematch"]


SYSTEMS = [
    # ---------------------------------------------------------------- CANDIDATES
    {
        "id": "elite_dog_ml", "tier": "watch", "status": SHADOW, "market": "h2h", "side": "TEAM",
        "label": ".650+ SU team as a dog -> ML",
        "name": (
            "Hot dog ML"),
        "rule": (
            "Team SU win% >= .650 over 10+ prior games AND getting points "
            "(spread > 0) -> back that team on the moneyline."),
        "why": (
            "SU .650+ team getting points -> its ML. 54-52 +38.6% (n=106) at "
            "the CONVERTED price; price-free the wins beat a spread-matched "
            "baseline 54 vs 40.9 expected (z=+2.66), so the win rate is real "
            "even though the ROI is not observed. Cannot fire before ~day 21. "
            "Carded 2026-09-02."),
        "backtest": {"w": 54, "l": 52, "units": 41.0, "roi": 0.386, "z": 2.66,
                     "priced": "converted"},
        "mechanism": (
            "The market prices a good team's off night off its season number "
            "rather than off why it is a dog tonight. Price-free, these teams "
            "won 54 of 106 where teams laid the same number won 40.9 "
            "(z=+2.66), so the win rate is real even though the +38.6% is not "
            "observed. A .650-calibre team taking dog money is also exactly "
            "what public money shades, the one direction that would eat it. "
            "Fires from ~day 21."),
        "test": _elite_dog,
    },
    # rematch_dog_ml REMOVED 2026-11-25 (user decision): 1-5 live in 2026-27
    # after 50-69 at the converted price in 2025-26. Its logged plays stay in
    # the ledger as carded plays; the system no longer fires. Recoverable from
    # git history.
    {
        # 2026-12-10 (user): price cap added -- not played longer than +250.
        "id": "blowout_dog_ml", "tier": "candidate", "status": CARD, "market": "h2h", "side": "TEAM",
        "label": "Dog off a 15+ point win, +250 or shorter -> ML",
        "name": (
            "Blowout dog ML"),
        "rule": (
            "Getting points (spread > 0) AND this side won its previous game by "
            "15 or more AND its moneyline is +250 or shorter -> back it on the "
            "moneyline."),
        "why": (
            "Dog off a 15+ point win -> its ML. 72-71 +28.8% in 2025-26 at the "
            "CONVERTED price with the +250 cap (80-100 +21.1% without it; "
            "price-free 80 wins against 63.6 expected, z=+2.63). Gradient by the size of the prior win rather than a "
            "threshold: after 20+ largest, 10-14 smaller, 1-9 inverts, after a "
            "loss firmly negative. Carded 2026-09-02. From 2026-12-10 it is "
            "not played longer than +250: those went 8-29 in 2025-26 and 1-6 "
            "in 2026-27."),
        # with the +250 cap applied to 2025-26 (80-100 +38.0u before it)
        "backtest": {"w": 72, "l": 71, "units": 41.2, "roi": 0.288,
                     "priced": "converted"},
        "mechanism": (
            "A gradient by size of the previous win rather than a threshold: "
            "after a 20+ win the price-free edge is largest, after a 10-14 win "
            "smaller, after a 1-9 win it inverts, after a loss it is firmly "
            "negative. A market that moves too little on a blowout makes "
            "exactly that shape."),
        "test": _blowout_dog_ml,
    },
    {
        "id": "elite_dog_ats", "tier": "watch", "status": SHADOW, "market": "spread", "side": "TEAM",
        "label": ".650+ SU team as a dog -> ATS",
        "name": (
            "Hot dog ATS"),
        "rule": (
            "Same trigger as Hot dog ML -- SU .650+ over 10+ games, getting "
            "points -- but take the points instead of the moneyline."),
        "why": (
            "SU .650+ team getting points -> ATS. 63-43 +13.5% (n=106) at a "
            "REAL -110, both walk-forward halves positive (+8.2u / +6.1u). The "
            "trustworthy half of the elite-dog pair: identical trigger, price "
            "that actually existed. Carded 2026-09-02."),
        "backtest": {"w": 63, "l": 43, "units": 14.3, "roi": 0.135, "z": 2.66,
                     "h1": 8.2, "h2": 6.1, "priced": "real -110"},
        "mechanism": (
            "The spread twin of elite_dog_ml, and the more trustworthy half: "
            "same trigger, but settled at a price that actually existed. When "
            "the two disagree next season, the difference is the conversion."),
        "test": _elite_dog,
    },
    {
        "id": "pickem_under", "tier": "candidate", "status": CARD, "market": "total", "side": "UNDER",
        "label": "Pick'em (|spread| <= 2) -> UNDER",
        "name": (
            "Pick'em under"),
        "rule": (
            "Game spread of 2 points or less either way (|spread| <= 2) -> "
            "UNDER."),
        "why": (
            "|spread| <= 2 -> under. 87-62 +11.5% (n=149, p=0.049), both halves "
            "positive. Over-rate is 41.6% here against 49-53% in every other "
            "bucket, averaging -1.85 points versus the number. The edge sits in "
            "the 1.5-2 slice (85-59) and decays to 73-61 at 2.5-3, so the "
            "threshold is doing real work. One of only 5 of 22 systems to "
            "survive the walk-forward test. Carded 2026-09-02."),
        "backtest": {"w": 87, "l": 62, "units": 17.1, "roi": 0.115, "p": 0.049,
                     "h1": 11.0, "h2": 6.1, "priced": "real -110"},
        "mechanism": (
            "Evenly-matched games grind: 41.6% over-rate at |spread| <= 2 "
            "against 49-53% in every other bucket, averaging -1.85 points "
            "versus the number. The edge sits in the 1.5-2 slice (85-59) and "
            "decays to 73-61 at 2.5-3, so the threshold is doing real work "
            "rather than being a cut point chosen after the fact. One of only "
            "five systems out of 22 to survive the walk-forward test."),
        "test": lambda r: r["is_home"] and abs(r["spread"]) <= 2,
    },
    {
        # 2026-12-10 (user): CARD -> SHADOW. 18-15 +1.2u this season. The
        # moneyline half (blowout_dog_ml) stays carded.
        "id": "blowout_dog_ats", "tier": "watch", "status": SHADOW, "market": "spread", "side": "TEAM",
        "label": "Dog off a 15+ point win -> ATS",
        "name": (
            "Blowout dog ATS"),
        "rule": (
            "Same trigger as Blowout dog ML -- a dog whose previous game was a "
            "15+ point win -- but take the points instead of the moneyline."),
        "why": (
            "Dog off a 15+ point win -> ATS. 105-75 +11.4% (n=180) at a REAL "
            "-110, both halves positive (+11.9u / +8.5u). The observed-price "
            "half of the blowout pair; if this pays and the ML twin does not, "
            "the price was the answer. Carded 2026-09-02."),
        "backtest": {"w": 105, "l": 75, "units": 20.5, "roi": 0.114, "z": 2.63,
                     "h1": 11.9, "h2": 8.5, "priced": "real -110"},
        "mechanism": (
            "The spread twin of blowout_dog_ml, settled at an observed price. "
            "If this pays next season and the ML twin does not, the price was "
            "the answer."),
        "test": _blowout_dog,
    },
    {
        # 2026-11-12, user decision: flipped to the UNDER for 2026-27 and put
        # on the card. Replaces home_dog_5_over (paused 2026-11-04), whose
        # 2026-27 plays went 11-18 on the over -- 18-11 on the under. The
        # 2025-26 backtest pointed the other way (over 166-120), so this is
        # a this-season read, not the backtest's claim.
        # 2026-12-08 (user): CARD -> SHADOW. 24-15 through Nov 11 (the games
        # behind the flip), 16-17 -2.6u since it was carded. Neither side is
        # bet: the over is 32-40 this season. Carded plays stay carded.
        "id": "home_dog_5_under", "tier": "watch", "status": SHADOW, "market": "total", "side": "UNDER",
        "label": "Home dog of +5 or more -> UNDER",
        "name": (
            "Home dog under"),
        "rule": (
            "Home team getting 5 or more points (home spread >= +5) -> UNDER."),
        "why": (
            "Home dog of +5 or more -> under, flipped from the over on "
            "2026-11-12: this season the over went 11-18 (under 18-11). "
            "CAUTION -- the 2025-26 backtest ran the other way (over 166-120, "
            "under 120-166 -56.9u); this rides the current season only. "
            "16-17 -2.6u from 2026-11-12 through Dec 7. Shadow from 2026-12-08."),
        "backtest": {"w": 120, "l": 166, "units": -56.9, "roi": -0.199, "p": None,
                     "h1": None, "h2": None, "priced": "real -110"},
        "mechanism": (
            "Mirror of the paused home-dog OVER. The 2025-26 screen found the "
            "over (166-120); 2026-27 opened 11-18 on it, so the card takes the "
            "under for this season and re-checks it as the sample grows."),
        "test": lambda r: r["is_home"] and r["spread"] >= 5,
    },

    # ---------------------------------------------------------- CONTROLS (DROPPED)
    # Removed 2026-09-02 by user decision, the same day the candidates were
    # carded. They were: dec_dog_ml (+20.3%), bigdog_ml (+13.1%),
    # sunday_home_ats (+13.0%), jan_under (+13.1%), cover10_ml (+11.2%) --
    # five known-junk conditions that cleared the identical ROI > 10% bar on
    # the identical data, carried so the season could answer whether the
    # carded systems were distinguishable from noise.
    #
    # WHAT THAT COSTS, recorded so nobody has to rediscover it: there is now
    # no null to compare the carded record against. A +14% in-sample edge and
    # a +14% in-sample artifact looked identical here, and the controls were
    # the only thing that could have separated them going forward.
    #
    # bigdog_ml is the specific loss. Its price-free z was +0.89 -- no edge in
    # the wins at all -- and it cleared the bar purely on the frozen
    # spread-to-moneyline conversion mispricing big dogs. It was the canary
    # for that conversion, which prices THREE of the seven carded systems
    # (elite_dog_ml, rematch_dog_ml, blowout_dog_ml). Without it, a profit on
    # those three cannot be told apart from the conversion being wrong.
    #
    # The measurements survive in validate_systems.py and can be re-run; the
    # controls can be restored from git history if the comparison is wanted.

    # --------------------------------------------------------------------- WATCH
    # Added 2026-11-15 by user decision, SHADOW: graded forward, never bet, held
    # out of the card. Found by looking where the original screen never did
    # (three-point shooting and intraday line moves; see systems_extra.py).
    # About twenty ideas were tried, so one or two this good are expected by
    # chance. The line-move systems have no 2025-26 backtest at all (no
    # intraday lines were saved then) and their 2026-27 record through Nov 14
    # was seen BEFORE the rule was written -- the weakest kind of evidence.
    #
    # 2026-11-17, user decision: fade_spread_move, total_move_over,
    # total_move_under and unlucky_team_ats promoted SHADOW -> CARD, ahead of
    # the 25-live-play gate (at promotion each had 1-2 days of live plays; the
    # rest of its record is the 2026-27 history above). both_hot_under was
    # carded the same day, a little later. Plays already logged as shadow keep
    # that status in the ledger.
    # 2026-11-25, user decision: unlucky_team_ats back to SHADOW (6-7 on plays
    # made live, 4-5 since it was carded). Its carded plays stay carded in the ledger.
    {
        # 2026-12-07 (user): CARD -> SHADOW. 51-28 through Nov 14 (the games the
        # rule was written from), 41-37 +0.0u since. Its carded plays stay carded
        # in the ledger.
        "id": "fade_spread_move", "tier": "watch", "status": SHADOW, "market": "spread", "side": "TEAM",
        "label": "Spread moved 1+ against a team during the day -> back it",
        "name": (
            "Fade spread move"),
        "rule": (
            "The team's spread at this run is at least 1 point worse for it "
            "than the first line saved that day -> back that team ATS at the "
            "current line."),
        "why": (
            "Back the side a 1+ point intraday spread move went against. "
            "47-27 in 2026-27 through Nov 14, in-sample: the rule was written "
            "after seeing those games. No 2025-26 backtest exists. Since "
            "Nov 15 it is 41-37 at break-even (through Dec 6). Shadow from "
            "2026-12-07."),
        "backtest": {"w": 0, "l": 0, "units": None, "roi": None, "priced": "none"},
        "mechanism": (
            "Intraday spread moves are mostly injury news. If the market "
            "over-adjusts for a late scratch, the team the line moved against "
            "is the value side. Needs a line near tip, so it can only be read "
            "late in the day."),
        "test": lambda r: r.get("_spread_move") is not None and r["_spread_move"] >= 1.0,
    },
    {
        # 2026-12-07 (user): CARD -> SHADOW, both halves. 21-11 through Nov 14
        # (the games the rule was written from), 21-23 -3.8u since. Carded
        # plays stay carded in the ledger.
        "id": "total_move_over", "tier": "watch", "status": SHADOW, "market": "total", "side": "OVER",
        "label": "Total moved up 1.5+ during the day -> OVER",
        "name": (
            "Follow total move (over)"),
        "rule": (
            "The total at this run is at least 1.5 points above the first "
            "total saved that day -> OVER at the current number."),
        "why": (
            "Follow a 1.5+ point intraday total move. Over and under halves "
            "together went 21-9 in 2026-27 through Nov 14, in-sample. No "
            "2025-26 backtest exists. Carded 2026-11-17; 21-23 -3.8u on "
            "games after Nov 14. Shadow from 2026-12-07."),
        "backtest": {"w": 0, "l": 0, "units": None, "roi": None, "priced": "none"},
        "mechanism": (
            "The mirror of the spread result: when a total moves it has kept "
            "being right, as if totals under-react where spreads over-react. "
            "Half of one system; total_move_under is the other half."),
        "test": lambda r: r["is_home"] and r.get("_total_move") is not None and r["_total_move"] >= 1.5,
    },
    {
        # 2026-12-07 (user): CARD -> SHADOW with total_move_over.
        "id": "total_move_under", "tier": "watch", "status": SHADOW, "market": "total", "side": "UNDER",
        "label": "Total moved down 1.5+ during the day -> UNDER",
        "name": (
            "Follow total move (under)"),
        "rule": (
            "The total at this run is at least 1.5 points below the first "
            "total saved that day -> UNDER at the current number."),
        "why": (
            "The under half of the follow-total-move system; see "
            "total_move_over. Shadow from 2026-12-07."),
        "backtest": {"w": 0, "l": 0, "units": None, "roi": None, "priced": "none"},
        "mechanism": (
            "See total_move_over."),
        "test": lambda r: r["is_home"] and r.get("_total_move") is not None and r["_total_move"] <= -1.5,
    },
    {
        "id": "both_hot_under", "tier": "candidate", "status": CARD, "market": "total", "side": "UNDER",
        "label": "Both teams shot hot from three last game -> UNDER",
        "name": (
            "Both hot under"),
        "rule": (
            "Each team's made threes in its previous game were worth 6+ points "
            "more than its usual rate gives on the shots it took -> UNDER."),
        "why": (
            "Both teams 6+ points above expectation on their own threes last "
            "game -> under. 39-21 in 2025-26 at an assumed -110, both halves "
            "positive (16-11 / 23-10); 4-1 in 2026-27 through Nov 14, out of "
            "sample. Fires about once in 20 games. Shadow from 2026-11-15."),
        "backtest": {"w": 39, "l": 21, "units": 14.5, "roi": 0.241, "priced": "assumed -110"},
        "mechanism": (
            "Hot three-point shooting does not repeat, but it lifts the next "
            "total. Requiring both teams keeps it rare; the one-team version "
            "was 84-84."),
        "test": lambda r: (r["is_home"] and r.get("_3own") is not None and r.get("_o_3own") is not None
                           and r["_3own"] >= 6 and r["_o_3own"] >= 6),
    },
    {
        # 2026-12-08 (user): added and carded the same day. Found by a search
        # of 234 totals situations run both ways (found on 2025-26 and checked
        # on 2026-27, then the reverse); one of two that held both ways. The
        # games before Dec 8 are back-filled as shadow history.
        "id": "road_off_under", "tier": "candidate", "status": CARD, "market": "total", "side": "UNDER",
        "label": "Road team's last game finished 15+ under its total -> UNDER",
        "name": (
            "Road team off an under"),
        "rule": (
            "The road team's previous game finished 15 or more points under "
            "its total -> UNDER."),
        "why": (
            "Road team coming off a game that landed 15+ under the total -> "
            "under. 148-109 in 2025-26 at an assumed -110 and 48-28 in 2026-27 "
            "through Dec 7; nine winning months of ten. Holds from 10 to 25 "
            "points and whether the road team is the favourite or the dog. "
            "CAUTION -- the home-team version shows nothing (123-105, 29-31), "
            "and both seasons were in view when it was picked."),
        "backtest": {"w": 148, "l": 109, "units": 25.5, "roi": 0.099, "priced": "assumed -110"},
        "mechanism": (
            "A road team that just played a slow, low-scoring game tends to "
            "play another one; the total does not come down enough for it."),
        "test": lambda r: (r["is_home"] and r.get("_o_p_tot_diff") is not None
                           and r["_o_p_tot_diff"] <= -15),
    },
    {
        # 2026-12-08 (user): added and carded with road_off_under.
        "id": "strong_teams_under", "tier": "candidate", "status": CARD, "market": "total", "side": "UNDER",
        "label": "Both teams net rating +4 or better -> UNDER",
        "name": (
            "Two strong teams under"),
        "rule": (
            "Both teams have a season net rating of +4 or better coming into "
            "the game -> UNDER."),
        "why": (
            "Both teams +4 net rating or better -> under. 61-41 in 2025-26 at "
            "an assumed -110 and 18-12 in 2026-27 through Dec 7. Strengthens "
            "with the bar (54% at +3, 60% at +4, 64% at +5 in 2025-26). About "
            "one game in ten. Overlaps Pick'em under; outside pick'em games "
            "it is 47-34 and 14-12."),
        "backtest": {"w": 61, "l": 41, "units": 14.4, "roi": 0.141, "priced": "assumed -110"},
        "mechanism": (
            "Two good teams defend each other properly and play a tighter "
            "game than the total, set from their season scoring, allows for."),
        "test": lambda r: (r["is_home"] and r.get("net") is not None and r.get("onet") is not None
                           and r["net"] >= 4 and r["onet"] >= 4),
    },
    # unlucky_team_ats REMOVED 2026-12-05 (user decision: a false system). Its
    # ledger rows were deleted with it; both are in git history.
    {
        # CARDED 2026-11-25 (user decision), the same day it was added.
        # Added 2026-11-25 (user decision), SHADOW. Found on 2026-27 only: the
        # feed carried no spread prices before this season, so there is nothing
        # earlier to test it on, and the rule was written after seeing these
        # games.
        # 2026-12-07 (user): shadowed, then carded again the same day as a
        # SECOND-SYSTEM-ONLY confirmer. Alone it is 59-67 -16.2u; with another
        # system on the same side 69-33 +26.8u, and the other systems go 103-40
        # when it agrees with them against 53-49 when it is on the other side.
        # The dashboard verdicts never make it a lean or a play by itself, and
        # it does not rescue a dog-only side (2-5).
        "id": "juiced_side_ats", "tier": "candidate", "status": CARD, "market": "spread", "side": "TEAM",
        "label": "Spread priced -114 or worse, other side cheaper -> back the expensive side",
        "name": (
            "Juiced side ATS"),
        "rule": (
            "This team's spread is priced at -114 or worse and the other "
            "side's price is cheaper -> back this team ATS at that price."),
        "why": (
            "Back the side the book charges more for. 99-68 (59%) +17.4u at "
            "the real price in 2026-27 through Nov 24, in-sample; 55-40 "
            "through Nov 8 and 44-28 after, and positive in every week. No "
            "2025-26 backtest exists (no prices were saved). Carded "
            "2026-11-25; 29-32 -6.9u from then through Dec 6. From "
            "2026-12-07 it only counts as a second system: alone 59-67, with "
            "another system on the side 69-33."),
        "backtest": {"w": 0, "l": 0, "units": None, "roi": None, "priced": "none"},
        "mechanism": (
            "A book that does not want to move a spread off its number "
            "shades the price instead, so the heavier price marks the side it "
            "expects the line to move toward. Taking that side at the current "
            "number is taking the better half of a line that is about to "
            "move. The same test on totals showed nothing (56-61)."),
        "test": lambda r: (r.get("spread_price") is not None and r.get("_o_spread_price") is not None
                           and r["spread_price"] <= -114 and r["_o_spread_price"] > r["spread_price"]),
    },
    {
        # Both CARDED 2026-11-25 (user decision), the same day they were added.
        # Added 2026-11-25 (user decision), SHADOW. The only difference between
        # KalmanOff and Full Season is the Kalman correction, so these two
        # systems are a bet on whether that correction helps or hurts. Found on
        # 2026-27 alone, after seeing the games; seven of the first 21 involved
        # one team (the Thunder).
        "id": "ko_only_ats", "tier": "candidate", "status": CARD, "market": "spread", "side": "TEAM",
        "label": "KalmanOff plays this side, Full Season does not -> back it",
        "name": (
            "KalmanOff-only play"),
        "rule": (
            "KalmanOff has this team at 58%+ to cover (line inside 18) and "
            "Full Season does not have the same play -> back the team ATS."),
        "why": (
            "KalmanOff plays that Full Season does not share. 25-6 in 2026-27 "
            "through Nov 24, in-sample: 6-2 in the warm-up through Nov 8 "
            "(58%+ counted as a play), 19-4 on official plays after. No "
            "earlier season to test on. Carded 2026-11-25."),
        "backtest": {"w": 0, "l": 0, "units": None, "roi": None, "priced": "none"},
        "mechanism": (
            "The Kalman correction moves each team toward how it has done "
            "recently. When it talks Full Season out of a play KalmanOff "
            "keeps, the play has won -- recent form the market has already "
            "priced is being counted twice."),
        # both models must have a number for the game, or nothing fires
        # official plays (the models' own picks), not the rounded probability
        "test": lambda r: (r.get("_ko_u") is not None and r.get("_fs_u") is not None
                           and r["_ko_u"] >= 1 and r["_fs_u"] == 0),
    },
    {
        "id": "fade_fs_only_ats", "tier": "candidate", "status": CARD, "market": "spread", "side": "TEAM",
        "label": "Full Season plays the other side, KalmanOff does not -> fade it",
        "name": (
            "Fade Full Season-only play"),
        "rule": (
            "Full Season has the OPPONENT at 58%+ to cover (line inside 18) "
            "and KalmanOff does not have that play -> back this team ATS."),
        "why": (
            "Fade Full Season plays that KalmanOff does not share. 16-6 in "
            "2026-27 through Nov 24, in-sample: 1-1 in the warm-up through "
            "Nov 8 (58%+ counted as a play), 15-5 on official plays after. No "
            "earlier season to test on. Carded 2026-11-25."),
        "backtest": {"w": 0, "l": 0, "units": None, "roi": None, "priced": "none"},
        "mechanism": (
            "The mirror of KalmanOff-only play: a play that exists only "
            "because of the Kalman correction has lost. Two weeks of it, on "
            "few games."),
        "test": lambda r: (r.get("_fs_ou") is not None and r.get("_ko_ou") is not None
                           and r["_fs_ou"] >= 1 and r["_ko_ou"] == 0),
    },
    {
        # Added 2026-12-06 (user decision), CARD from the start. Eight games,
        # all 2026-27, found after the fact. Nothing is back-filled.
        # 2026-12-15 (user): CARD -> SHADOW. 2-3 on the plays logged since it
        # was added (1-10 for the faded side on the games it was found on). The SKIP flag on the matching KalmanOff play is separate
        # and stays.
        "id": "fade_ko1_fs2_ats", "tier": "watch", "status": SHADOW, "market": "spread", "side": "TEAM",
        "label": "KalmanOff 1u and Full Season 2u on the other team -> back this side",
        "name": (
            "Fade KalmanOff 1u / Full Season 2u"),
        "rule": (
            "KalmanOff has the OTHER team as a 1u play (58% to under 65%) and "
            "Full Season has that same team as a 2u play (65%+) -> back this "
            "team ATS."),
        "why": (
            "Fade the play when Full Season is the more confident of the two "
            "models. Those plays went 1-10 in 2026-27 through Dec 5, "
            "in-sample: 1-2 in the warm-up through Nov 8 (58%+ counted as a "
            "play), 0-8 on official plays after. No earlier season to test "
            "on. Carded 2026-12-06."),
        "backtest": {"w": 0, "l": 0, "units": None, "roi": None, "priced": "none"},
        "mechanism": (
            "KalmanOff wins where it disagrees with Full Season. Here Full "
            "Season is shouting and KalmanOff only agrees quietly, so the "
            "play is mostly the Kalman correction's opinion."),
        "test": lambda r: r.get("_ko_ou") == 1 and r.get("_fs_ou") == 2,
    },
    {
        # CARDED 2026-12-05 (user decision), a few hours after it was added.
        # Added 2026-12-05 (user decision), SHADOW: graded forward, never bet.
        # Found in a scan of about 110 ideas, on 2026-27 only -- three to five
        # of those would look this good by chance. Nothing is back-filled: its
        # record starts with the first play logged.
        # 2026-12-10 (user): CARD -> SHADOW. 60-29 this season, but last season
        # it ran 40-25 in November and 362-369 after; teams are now at the
        # games-played mark where it stopped. Blowout revenge stays carded.
        "id": "revenge_ats", "tier": "watch", "status": SHADOW, "market": "spread", "side": "TEAM",
        "label": "Lost the last meeting with this opponent -> ATS",
        "name": (
            "Lost last meeting ATS"),
        "rule": (
            "The team lost its most recent game against this opponent (this "
            "season's meetings only) -> back it ATS."),
        "why": (
            "Lost the last meeting -> ATS. 56-26 in 2026-27 through Dec 4 at "
            "an assumed -110 (34-18 before Nov 25, 22-8 after), in-sample. A "
            "coin flip in 2025-26 (404-395). Carded 2026-12-05. "
            "Shadow from 2026-12-10: last season it was 40-25 in November "
            "and 362-369 after."),
        "backtest": {"w": 404, "l": 395, "units": -30.5, "roi": -0.038, "priced": "assumed -110"},
        "mechanism": (
            "A revenge spot: the market may carry the first result forward. "
            "About three-quarters of its plays are underdogs, in a season "
            "when underdogs have covered, so part of this is that."),
        "test": lambda r: r.get("lost_last_meeting") is True,
    },
    {
        # 2026-12-10 (user): Lost last meeting moved to shadow; this stays on
        # the card on its own at 1u (the second unit was Lost last meeting's).
        # Added 2026-12-06 (user decision) as SHADOW; CARD from 2026-12-07 (user).
        # Every play here is also a Lost last meeting play, so carding it at 1u
        # on top of that system's 1u makes the side 2u in total -- the staking
        # the user asked for (Lost last meeting 1u, Blowout revenge 2u). The
        # dashboard groups the two as one family so they count as one system.
        "id": "blowout_revenge_ats", "tier": "candidate", "status": CARD, "market": "spread", "side": "TEAM",
        "label": "Lost the last meeting by 15+ within 30 days -> ATS",
        "name": (
            "Blowout revenge ATS"),
        "rule": (
            "The team lost its most recent game against this opponent by 15 "
            "or more, and that game was within the last 30 days -> back it "
            "ATS."),
        "why": (
            "Lost the last meeting by 15+, rematch within 30 days -> ATS. "
            "63-40 in 2025-26 and 20-5 in 2026-27 through Dec 5 at an assumed "
            "-110, in-sample. Rematches more than 30 days later lost (67-82 "
            "in 2025-26). Shadow from 2026-12-06, carded 2026-12-07 as a second "
            "unit on top of Lost last meeting (2u on the side). Through Dec 6: "
            "Lost last meeting without these plays 330-344 in 2025-26 and "
            "36-23 in 2026-27."),
        "backtest": {"w": 63, "l": 40, "units": 19.0, "roi": 0.184, "priced": "assumed -110"},
        "mechanism": (
            "A recent blowout inflates the line against the loser. Losses by "
            "under 15 show nothing, so it is the blowout, not the revenge. "
            "Overlaps Lost last meeting ATS."),
        "test": lambda r: (r.get("_lm_margin") is not None and r["_lm_margin"] <= -15
                           and r.get("_lm_days") is not None and r["_lm_days"] <= 30),
    },
    {
        # Added 2026-12-05 (user decision), SHADOW. Same scan, same caveat.
        "id": "home_b2b_over", "tier": "watch", "status": SHADOW, "market": "total", "side": "OVER",
        "label": "Home team on a back-to-back, visitor rested -> OVER",
        "name": (
            "Home back-to-back over"),
        "rule": (
            "Home team playing the second night of a back-to-back and the "
            "visitor is not -> OVER."),
        "why": (
            "Home team on a back-to-back -> over. 22-13 in 2026-27 through "
            "Dec 4 (16-8 before Nov 15, 6-5 after), in-sample. 71-74 in "
            "2025-26. Shadow from 2026-12-05."),
        "backtest": {"w": 71, "l": 74, "units": -10.4, "roi": -0.072, "priced": "assumed -110"},
        "mechanism": (
            "Tired legs at home defend worse. Last season says there is "
            "nothing here; carried to see which season was the fluke."),
        "test": lambda r: r["is_home"] and r["b2b"] and not r["ob2b"],
    },

    # ----------------------------------------------------------------- REFERENCE
    # fade_model_over_60 REMOVED 2026-12-06 (user decision). Its record was six
    # known losses turned upside down (6-0), nine back-filled games (5-4) and
    # 4-6 live. Its ledger rows stay in the log.
]

BY_ID = {s["id"]: s for s in SYSTEMS}
#: 2026-12-05 (user): Juiced side ATS moved CARD -> SHADOW (34-34 over its first
#: two live weeks). Its carded plays stay carded in the ledger.
#: 2026-12-06 (user): Fade KalmanOff 1u / Full Season 2u added, CARD. The
#: dashboard flags the matching KalmanOff play SKIP.
#: 2026-12-06 (user): the three Kalman-family systems now read each model's
#: official play (sPick / stakeUnits), not the rounded cover probability.
#: 2026-12-07 (user): the Kalman-family systems count a real 58%+ as a play
#: in the warm-up (before a model's first official pick), and the official
#: play after it. Ten warm-up entries removed earlier that day were restored.
#: 2026-12-06 (user): Blowout revenge ATS added, SHADOW.
#: 2026-12-06 (user): Juiced side ATS carded again (SHADOW -> CARD). Its one
#: graded shadow play (Dec 5) is relabelled card with was_shadow.
#: 2026-12-05 (user, later the same day): Hot dog ML and ATS (elite_dog_*) moved
#: CARD -> SHADOW. Their carded plays stay carded in the ledger.
#: 2026-12-05 (user): every shadow system is carded again -- Blowout dog ML and
#: ATS, Home dog under, Unlucky team ATS. Nothing is shadow now.
#: 2026-12-07 (user): Fade spread move CARD -> SHADOW (break-even since Nov 15).
#: 2026-12-07 (user): Follow total move (over and under) CARD -> SHADOW (21-23 since Nov 15).
#: 2026-12-08 (user): Home dog under CARD -> SHADOW (16-17 since it was carded Nov 12).
#: 2026-12-10 (user): Lost last meeting ATS's games before Dec 5 back-filled as shadow
#: history, like Blowout revenge; the dashboard shows season and live records.
#: 2026-12-10 (user): Lost last meeting ATS CARD -> SHADOW (an early-season effect
#: last year: 40-25 in November, 362-369 after). Blowout revenge ATS stays CARD, 1u.
#: 2026-12-10 (user): Blowout dog ATS CARD -> SHADOW (18-15 this season). Blowout dog ML stays CARD.
#: 2026-12-10 (user): Blowout dog ML capped at +250. The 44 longer-priced plays (7 this
#: season, 37 in the 2025-26 seed) were moved out of the ledger to
#: data/archive/blowout_dog_ml_over_250.json.
#: 2026-12-15 (user): Fade KalmanOff 1u / Full Season 2u CARD -> SHADOW. The dashboard's SKIP
#: flag on the KalmanOff play is unchanged.
#: 2026-12-08 (user): Road team off an under and Two strong teams under added, CARD.
#: Their games before Dec 8 are back-filled as shadow history (hist).
#: 2026-12-07 (user): Juiced side ATS CARD -> SHADOW (29-32 since it was carded).
#: 2026-12-07 (user, later): Juiced side ATS carded again, as a second-system-only
#: confirmer (the dashboard verdicts enforce it).
#: 2026-12-07 (user): Blowout revenge ATS SHADOW -> CARD, 1u on top of Lost last
#: meeting's 1u (2u on the side). Its 25 back-filled plays stay shadow history.
#: 2026-11-25 (user): tier now simply follows status -- every CARD system is a
#: "candidate", every SHADOW system is "watch". Change both together.
#: "control" is retained in the ordering only so ledger rows written before
#: the controls were dropped still sort and render.
TIERS = ("candidate", "control", "watch", "reference")
CONVERTED_PRICE_MARKETS = ("h2h",)


def evaluate(row):
    """Every system this team-row fires, in registry order."""
    out = []
    for s in SYSTEMS:
        try:
            if s["test"](row):
                out.append(s)
        except Exception:
            continue
    return out
