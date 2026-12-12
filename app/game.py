import calendar
import datetime
import itertools
import random


SHAPES = [0, 1, 2]
COLORS = [0, 1, 2]
SHADINGS = [0, 1, 2]
NUMBERS = [1, 2, 3]


def all_cards():
    # represent each card as a tuple (shape, color, shading, number)
    return [(s, c, sh, n) for s, c, sh, n in itertools.product(SHAPES, COLORS, SHADINGS, NUMBERS)]


def is_set(a, b, c):
    # for each property, either all same or all different
    for i in range(4):
        vals = {a[i], b[i], c[i]}
        if len(vals) == 2:
            return False
    return True


def find_sets(board):
    sets = []
    for a, b, c in itertools.combinations(board, 3):
        if is_set(a, b, c):
            sets.append((a, b, c))
    return sets


def today_str():
    # Use UTC date to ensure the daily boundary is consistent globally
    return datetime.datetime.now(datetime.timezone.utc).date().isoformat()


PERIODS = ("weekly", "monthly")


def period_bounds(period: str, anchor: str = "") -> tuple[str, str]:
    """Return inclusive (start, end) YYYY-MM-DD bounds of the calendar period containing anchor.

    - weekly: Monday through Sunday
    - monthly: 1st through last day of the month
    An empty anchor means today (UTC). Raises ValueError for an unknown period or bad date.
    """
    if period not in PERIODS:
        raise ValueError(f"Unknown period: {period}")
    day = datetime.date.fromisoformat(anchor or today_str())
    if period == "weekly":
        start = day - datetime.timedelta(days=day.weekday())
        end = start + datetime.timedelta(days=6)
    else:
        start = day.replace(day=1)
        end = day.replace(day=calendar.monthrange(day.year, day.month)[1])
    return start.isoformat(), end.isoformat()


def daily_board(date: str = "", size: int = 12):
    date = date or today_str()
    # deterministic seed from date
    seed = int(''.join([c for c in date if c.isdigit()]))
    rng = random.Random(seed)
    deck = all_cards()

    def has_all_shapes(cards):
        shapes_present = {c[0] for c in cards}
        return all(s in shapes_present for s in SHAPES)

    # keep shuffling deterministically until constraints are met
    # constraints: at least one set exists AND all three shapes appear
    board = None
    rng.shuffle(deck)
    for _ in range(200):  # cap attempts for safety; very fast in practice
        candidate = deck[:size]
        if find_sets(candidate) and has_all_shapes(candidate):
            board = candidate
            break
        rng.shuffle(deck)
    if board is None:
        # fallback: ensure at least a set (original behavior)
        board = deck[:size]
        for _ in range(10):
            if find_sets(board):
                break
            rng.shuffle(deck)
            board = deck[:size]
    return [list(card) for card in board]
