"""Single-vehicle collection planning.

- plan():          exact exhaustive search. Objective, in this order: most urgent
                   sites, most weight, shortest total duration, alphabetically
                   first list of site IDs. Each site is used at most once.
- plan_baseline(): greedy baseline from the case guide: walk sites in ID order and
                   take the next one if both remaining limits allow it.
- compare():       baseline vs exact plan on the same shift.
- mark_serviced() / replan(): replanning a run in progress. Time and load already
                   spent are kept; only the remaining sites are optimised within the
                   remaining limits. If a new limit is below actual usage, the excess
                   is reported and new trips are blocked.

Model (case guide): one run from the depot; each site has a fixed round-trip time;
times add up; one unload at the end; a load is collected in full or not at all.

Why the search is exact: it walks the include/exclude tree over all sites and
only cuts a branch once the weight or time limit is exceeded. Loads and round
trips are validated to be > 0, so every superset of an over-limit set is also
over the limit; the cut never discards a feasible set. Every feasible subset is
therefore scored exactly once.
"""
from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Iterable, Sequence

from .models import FieldError, Limits, Site, ValidationError, fmt

WEIGHT = "weight"
TIME = "time"
UNITS = {WEIGHT: "kg", TIME: "min"}
ZERO = Decimal(0)


# --- result types ------------------------------------------------------------


@dataclass(frozen=True)
class LimitExcess:
    limit: str  # "weight" or "time"
    needed: Decimal  # total the trip would need
    allowed: Decimal  # what the limit allows
    excess: Decimal  # needed - allowed (> 0)


@dataclass(frozen=True)
class DeferredSite:
    id: str
    urgent: bool
    # Limits the site breaks on its own (non-empty: it can never be served under these limits).
    alone_exceeds: tuple[LimitExcess, ...]
    # The current plan plus this site, and the limits that combination breaks.
    if_added: tuple[str, ...]
    exceeds_if_added: tuple[LimitExcess, ...]
    # The limit(s) that really block the site. For an urgent site this is checked on
    # (urgent sites of the plan + this site): dropping non-urgent sites would not help.
    blocking_check: tuple[str, ...]
    blocking_excess: tuple[LimitExcess, ...]
    blocking_limits: tuple[str, ...]
    # Best feasible plan that contains this site, and the criterion it loses on.
    best_alternative: tuple[str, ...] | None
    loses_on: str | None
    # Ordered lines: literal view, then urgent-only view (urgent sites), then best plan containing the site.
    explanation: tuple[str, ...]


@dataclass(frozen=True)
class PlanResult:
    method: str  # "optimal" or "baseline"
    selected: tuple[str, ...]
    selected_sites: tuple[Site, ...]
    urgent_count: int
    total_weight: Decimal
    total_time: Decimal
    capacity_kg: Decimal
    time_limit_min: Decimal
    remaining_capacity: Decimal
    remaining_time: Decimal
    deferred: tuple[DeferredSite, ...]
    reason: str | None  # why the plan is empty (None when something was selected)


@dataclass(frozen=True)
class Comparison:
    baseline: PlanResult
    optimal: PlanResult
    urgent_gain: int  # optimal - baseline
    weight_gain: Decimal  # optimal - baseline
    time_diff: Decimal  # optimal - baseline
    equal: bool  # same urgent count, weight and duration
    summary: str


@dataclass(frozen=True)
class ReplanResult:
    serviced: tuple[str, ...]
    serviced_sites: tuple[Site, ...]
    spent_weight: Decimal
    spent_time: Decimal
    capacity_kg: Decimal
    time_limit_min: Decimal
    remaining_capacity: Decimal  # never negative; see `excess`
    remaining_time: Decimal
    excess: tuple[LimitExcess, ...]  # usage already above the (new) limits
    blocked: bool
    new_plan: PlanResult  # plan over the unserviced sites within the remaining limits
    full_run: tuple[str, ...]  # serviced (in order) + newly planned
    urgent_count: int
    total_weight: Decimal
    total_time: Decimal
    reason: str | None


# --- small helpers -----------------------------------------------------------


def limit_excess(weight: Decimal, time: Decimal, capacity: Decimal, time_limit: Decimal) -> tuple[LimitExcess, ...]:
    out = []
    if weight > capacity:
        out.append(LimitExcess(WEIGHT, weight, capacity, weight - capacity))
    if time > time_limit:
        out.append(LimitExcess(TIME, time, time_limit, time - time_limit))
    return tuple(out)


def exceeds_text(items: Iterable[LimitExcess]) -> str:
    """'weight 65 > 50 kg (+15 kg) / time 40 > 30 min (+10 min)'."""
    return " / ".join(
        f"{e.limit} {fmt(e.needed)} > {fmt(e.allowed)} {UNITS[e.limit]} (+{fmt(e.excess)} {UNITS[e.limit]})"
        for e in items
    )


def _join(ids: Sequence[str]) -> str:
    return "+".join(ids) if ids else "nothing"


def _totals(sites: Iterable[Site]) -> tuple[Decimal, Decimal, int]:
    w, t, u = ZERO, ZERO, 0
    for s in sites:
        w += s.load_kg
        t += s.round_trip_min
        u += 1 if s.urgent else 0
    return w, t, u


def _sorted(sites: Iterable[Site]) -> list[Site]:
    return sorted(sites, key=lambda s: s.id)


# --- exact search ------------------------------------------------------------

# A candidate's ranking key: smaller is better.
# (-urgent count, -weight, duration, sorted tuple of IDs)
Key = tuple


def _search(sites: list[Site], capacity: Decimal, time_limit: Decimal) -> tuple[Key, dict[str, Key]]:
    """Score every feasible subset. Returns the best key and, per site, the best key containing it."""
    n = len(sites)
    ids = [s.id for s in sites]
    loads = [s.load_kg for s in sites]
    trips = [s.round_trip_min for s in sites]
    urgent = [1 if s.urgent else 0 for s in sites]

    best: list[Key | None] = [None]
    best_with: dict[str, Key] = {}
    chosen: list[int] = []

    def visit(w: Decimal, t: Decimal, u: int) -> None:
        combo = tuple(ids[i] for i in chosen)
        key = (-u, -w, t, combo)
        if best[0] is None or key < best[0]:
            best[0] = key
        for sid in combo:
            current = best_with.get(sid)
            if current is None or key < current:
                best_with[sid] = key

    def walk(i: int, w: Decimal, t: Decimal, u: int) -> None:
        if i == n:
            visit(w, t, u)
            return
        nw, nt = w + loads[i], t + trips[i]
        if nw <= capacity and nt <= time_limit:  # include site i
            chosen.append(i)
            walk(i + 1, nw, nt, u + urgent[i])
            chosen.pop()
        walk(i + 1, w, t, u)  # skip site i

    walk(0, ZERO, ZERO, 0)
    return best[0], best_with


def _loses_on(alternative: Key, winner: Key) -> str:
    if alternative[0] != winner[0]:
        return "urgent sites"
    if alternative[1] != winner[1]:
        return WEIGHT
    if alternative[2] != winner[2]:
        return "duration"
    return "ID order"


# --- building a result -------------------------------------------------------


def _deferred(
    site: Site,
    chosen: list[Site],
    capacity: Decimal,
    time_limit: Decimal,
    plan_key: Key,
    best_with: dict[str, Key] | None,
) -> DeferredSite:
    plan_w, plan_t, _ = _totals(chosen)
    alone = limit_excess(site.load_kg, site.round_trip_min, capacity, time_limit)

    if_added = tuple(sorted([s.id for s in chosen] + [site.id]))
    exceeds_if_added = limit_excess(plan_w + site.load_kg, plan_t + site.round_trip_min, capacity, time_limit)

    if site.urgent:
        core = [s for s in chosen if s.urgent] + [site]
        core_w, core_t, _ = _totals(core)
        blocking_check = tuple(sorted(s.id for s in core))
        blocking_excess = limit_excess(core_w, core_t, capacity, time_limit)
    else:
        blocking_check, blocking_excess = if_added, exceeds_if_added

    alternative = best_with.get(site.id) if best_with is not None else None
    best_alternative = alternative[3] if alternative is not None else None
    loses_on = _loses_on(alternative, plan_key) if alternative is not None else None

    # Explanation lines, in the order the dispatcher reads them:
    # 1) literal view: what adding the site to the current plan would exceed;
    # 2) urgent-only view (urgent sites): the plan's urgent sites + this site;
    # 3) the best plan that contains the site and the criterion it loses on.
    status = f"urgent, {fmt(site.fill_pct)} % ≥ 85 %" if site.urgent else f"not urgent, {fmt(site.fill_pct)} % < 85 %"
    lines: list[str] = []
    if alone:
        lines.append(
            f"{site.id} ({status}) cannot be served under these limits: on its own it would exceed: "
            f"{exceeds_text(alone)}."
        )
    else:
        plan_ids = tuple(s.id for s in chosen)
        if exceeds_if_added:
            lines.append(
                f"{site.id} ({status}): adding {site.id} to the current plan {_join(plan_ids)} would exceed: "
                f"{exceeds_text(exceeds_if_added)}."
            )
        else:
            lines.append(
                f"{site.id} ({status}): adding {site.id} to the current plan {_join(plan_ids)} would still fit both limits."
            )
        if site.urgent:
            if blocking_excess:
                lines.append(
                    f"Even with only the urgent sites of the plan, {_join(blocking_check)} exceeds: "
                    f"{exceeds_text(blocking_excess)}."
                )
            else:
                lines.append(f"With only the urgent sites of the plan, {_join(blocking_check)} would fit both limits.")
        if alternative is not None:
            lines.append(
                f"Best plan containing {site.id}: {_join(alternative[3])} "
                f"({-alternative[0]} urgent, {fmt(-alternative[1])} kg, {fmt(alternative[2])} min) — "
                f"loses on {loses_on}."
            )
    explanation = tuple(lines)

    return DeferredSite(
        id=site.id,
        urgent=site.urgent,
        alone_exceeds=alone,
        if_added=if_added,
        exceeds_if_added=exceeds_if_added,
        blocking_check=blocking_check,
        blocking_excess=blocking_excess,
        blocking_limits=tuple(e.limit for e in blocking_excess),
        best_alternative=best_alternative,
        loses_on=loses_on,
        explanation=explanation,
    )


def _empty_reason(sites: list[Site], capacity: Decimal, time_limit: Decimal, no_sites: str) -> str:
    if not sites:
        return no_sites
    details = []
    for s in sites:
        alone = limit_excess(s.load_kg, s.round_trip_min, capacity, time_limit)
        if alone:
            details.append(
                f"{s.id}: " + ", ".join(f"{fmt(e.needed)} {UNITS[e.limit]} > {fmt(e.allowed)} {UNITS[e.limit]}" for e in alone)
            )
    if len(details) == len(sites):
        return (
            f"No feasible trip with {fmt(capacity)} kg and {fmt(time_limit)} min available: "
            f"every site alone exceeds a limit ({'; '.join(details)})."
        )
    return "No feasible trip under the current limits."


def _build(
    method: str,
    sites: list[Site],
    limits: Limits,
    selected: Sequence[str],
    best_with: dict[str, Key] | None,
    no_sites: str = "No sites in the shift.",
) -> PlanResult:
    capacity, time_limit = limits.capacity_kg, limits.time_limit_min
    picked = set(selected)
    chosen = [s for s in sites if s.id in picked]
    w, t, u = _totals(chosen)
    plan_key = (-u, -w, t, tuple(s.id for s in chosen))
    deferred = tuple(
        _deferred(s, chosen, capacity, time_limit, plan_key, best_with) for s in sites if s.id not in picked
    )
    return PlanResult(
        method=method,
        selected=tuple(s.id for s in chosen),
        selected_sites=tuple(chosen),
        urgent_count=u,
        total_weight=w,
        total_time=t,
        capacity_kg=capacity,
        time_limit_min=time_limit,
        remaining_capacity=capacity - w,
        remaining_time=time_limit - t,
        deferred=deferred,
        reason=None if chosen else _empty_reason(sites, capacity, time_limit, no_sites),
    )


# --- public API --------------------------------------------------------------


def plan(sites: Iterable[Site], limits: Limits, *, no_sites: str = "No sites in the shift.") -> PlanResult:
    """Exact plan: max urgent -> max weight -> min duration -> first ID list."""
    ordered = _sorted(sites)
    best, best_with = _search(ordered, limits.capacity_kg, limits.time_limit_min)
    return _build("optimal", ordered, limits, best[3], best_with, no_sites)


def plan_baseline(sites: Iterable[Site], limits: Limits) -> PlanResult:
    """Greedy baseline: sites in ID order, take the next one if both remaining limits allow it."""
    ordered = _sorted(sites)
    w, t, taken = ZERO, ZERO, []
    for s in ordered:
        if w + s.load_kg <= limits.capacity_kg and t + s.round_trip_min <= limits.time_limit_min:
            taken.append(s.id)
            w += s.load_kg
            t += s.round_trip_min
    return _build("baseline", ordered, limits, taken, None)


def compare(sites: Iterable[Site], limits: Limits) -> Comparison:
    ordered = _sorted(sites)
    base = plan_baseline(ordered, limits)
    opt = plan(ordered, limits)
    urgent_gain = opt.urgent_count - base.urgent_count
    weight_gain = opt.total_weight - base.total_weight
    time_diff = opt.total_time - base.total_time
    equal = urgent_gain == 0 and weight_gain == 0 and time_diff == 0

    def line(r: PlanResult) -> str:
        return f"{_join(r.selected)} ({r.urgent_count} urgent, {fmt(r.total_weight)} kg, {fmt(r.total_time)} min)"

    if equal:
        summary = f"Both methods perform equally: baseline {line(base)}, planner {line(opt)}."
    else:
        summary = (
            f"Baseline {line(base)} vs planner {line(opt)}: planner serves {urgent_gain:+d} urgent, "
            f"{'+' if weight_gain >= 0 else ''}{fmt(weight_gain)} kg, "
            f"{'+' if time_diff >= 0 else ''}{fmt(time_diff)} min."
        )
    return Comparison(base, opt, urgent_gain, weight_gain, time_diff, equal, summary)


def mark_serviced(sites: Iterable[Site], serviced: Sequence[Site], site_id: str) -> list[Site]:
    """Record a serviced site. The Site is stored as it was, so its collected load and
    round trip stay fixed even if the reading is edited afterwards."""
    wanted = (site_id or "").strip().upper()
    if any(s.id.upper() == wanted for s in serviced):
        raise ValidationError([FieldError("serviced", f"Site {site_id} is already marked as serviced.")])
    for s in sites:
        if s.id.upper() == wanted:
            return list(serviced) + [s]
    raise ValidationError([FieldError("serviced", f"Unknown site ID '{site_id}'.")])


def replan(sites: Iterable[Site], limits: Limits, serviced: Sequence[Site]) -> ReplanResult:
    """Optimise the unserviced sites within what is left of the (possibly changed) limits."""
    done_ids = {s.id.upper() for s in serviced}
    remaining_sites = _sorted(s for s in sites if s.id.upper() not in done_ids)
    spent_w, spent_t, spent_u = _totals(serviced)
    capacity, time_limit = limits.capacity_kg, limits.time_limit_min

    excess = limit_excess(spent_w, spent_t, capacity, time_limit)
    left = Limits(capacity_kg=max(ZERO, capacity - spent_w), time_limit_min=max(ZERO, time_limit - spent_t))

    if excess:
        new_plan = _build("optimal", remaining_sites, left, (), None, no_sites="No unserviced sites left.")
        reason = (
            "Usage already exceeds the new limits: "
            + "; ".join(
                f"{fmt(e.needed)} {UNITS[e.limit]} already used but the {e.limit} limit is {fmt(e.allowed)} "
                f"{UNITS[e.limit]} (excess {fmt(e.excess)} {UNITS[e.limit]})"
                for e in excess
            )
            + ". New trips are blocked; serviced sites stay in the history."
        )
    else:
        new_plan = plan(remaining_sites, left, no_sites="No unserviced sites left.")
        reason = new_plan.reason

    return ReplanResult(
        serviced=tuple(s.id for s in serviced),
        serviced_sites=tuple(serviced),
        spent_weight=spent_w,
        spent_time=spent_t,
        capacity_kg=capacity,
        time_limit_min=time_limit,
        remaining_capacity=left.capacity_kg,
        remaining_time=left.time_limit_min,
        excess=excess,
        blocked=bool(excess),
        new_plan=new_plan,
        full_run=tuple(s.id for s in serviced) + new_plan.selected,
        urgent_count=spent_u + new_plan.urgent_count,
        total_weight=spent_w + new_plan.total_weight,
        total_time=spent_t + new_plan.total_time,
        reason=reason,
    )
