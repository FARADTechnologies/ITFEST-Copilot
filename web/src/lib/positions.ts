// Street-map positions, kept in the frontend so the planner's data files stay exactly as the
// case defines them. The case gives only round-trip times: these campus positions (Astana IT
// University / EXPO) are ASSUMED and only place the pins; the planner never reads them and every
// minute on the map comes from the site rows' round_trip_min.
import type { Defaults, RawSite } from "./types";

const DEPOT = { name: "Depot", lat: 51.08909, lng: 71.42158 };
const AT: Record<string, [number, number]> = {
  A: [51.09084, 71.41826], B: [51.08922, 71.41639], C: [51.08997, 71.4262], D: [51.08838, 71.41969],
  E: [51.08761, 71.41826], F: [51.09246, 71.4115], G: [51.08794, 71.41343], H: [51.08875, 71.42287],
};

function place(s: RawSite): RawSite {
  const p = AT[s.id];
  return p && (typeof s.lat !== "number" || typeof s.lng !== "number") ? { ...s, lat: p[0], lng: p[1] } : s;
}

export function withPositions(d: Defaults): Defaults {
  return {
    ...d,
    map: d.map ?? { note: "Illustrative positions — the case gives only round-trip times.", depot: DEPOT },
    sites: d.sites.map(place),
    fleet: d.fleet && { ...d.fleet, shifts: d.fleet.shifts.map((sh) => (Array.isArray(sh.sites) ? { ...sh, sites: sh.sites.map(place) } : sh)) },
  };
}
