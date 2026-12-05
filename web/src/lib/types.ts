// Shapes returned by the FastAPI backend (backend/main.py). Numbers arrive as JSON numbers.

export type LimitName = "weight" | "time";

export interface SiteOut {
  id: string;
  name: string;
  material: string;
  fill_pct: number;
  load_kg: number;
  round_trip_min: number;
  lat?: number | null; // street map only
  lng?: number | null;
  urgent: boolean;
}

export interface Excess {
  limit: LimitName;
  needed: number;
  allowed: number;
  excess: number;
}

export interface Deferred {
  id: string;
  urgent: boolean;
  alone_exceeds: Excess[];
  if_added: string[];
  exceeds_if_added: Excess[];
  blocking_check: string[];
  blocking_excess: Excess[];
  blocking_limits: LimitName[];
  best_alternative: string[] | null;
  loses_on: string | null;
  explanation: string[];
}

export interface Plan {
  method: string;
  selected: string[];
  selected_sites: SiteOut[];
  urgent_count: number;
  total_weight: number;
  total_time: number;
  capacity_kg: number;
  time_limit_min: number;
  remaining_capacity: number;
  remaining_time: number;
  deferred: Deferred[];
  reason: string | null;
}

export interface PlanResponse {
  input: { sites: SiteOut[]; limits: { capacity_kg: number; time_limit_min: number } };
  plan: Plan;
  baseline: Plan;
  comparison: { urgent_gain: number; weight_gain: number; time_diff: number; equal: boolean; summary: string };
}

export interface Replan {
  serviced: string[];
  serviced_sites: SiteOut[];
  spent_weight: number;
  spent_time: number;
  capacity_kg: number;
  time_limit_min: number;
  remaining_capacity: number;
  remaining_time: number;
  excess: Excess[];
  blocked: boolean;
  new_plan: Plan;
  full_run: string[];
  urgent_count: number;
  total_weight: number;
  total_time: number;
  reason: string | null;
}

export interface ReplanResponse {
  input: { sites: SiteOut[]; limits: { capacity_kg: number; time_limit_min: number }; serviced: SiteOut[] };
  replan: Replan;
}

export interface VehicleOut {
  id: string;
  name?: string;
  capacity_kg: number;
  time_limit_min: number;
}

export interface FleetRun {
  vehicle: string;
  capacity_kg: number;
  time_limit_min: number;
  completed: string[];
  planned: string[];
  sites: string[];
  load_kg: number;
  time_min: number;
  urgent_count: number;
  remaining_capacity: number;
  remaining_time: number;
  excess: Excess[];
  blocked: boolean;
}

export interface Unserved {
  id: string;
  urgent: boolean;
  if_added: [string, Excess[]][];
  no_vehicle_can_serve: boolean;
  explanation: string[];
}

export interface FleetPlan {
  method: string;
  label: string;
  runs: FleetRun[];
  urgent_count: number;
  total_weight: number;
  total_time: number;
  served: string[];
  unserved: Unserved[];
  notes: string[];
}

export interface FleetDelta {
  urgent: number;
  weight: number;
  time: number;
  missed: string[];
  extra: string[];
}

export interface FleetResponse {
  input: { sites: SiteOut[]; vehicles: VehicleOut[]; completed: { vehicle: string; site: SiteOut }[] };
  joint: FleetPlan;
  sequential: FleetPlan;
  id_order: FleetPlan;
  comparison: { sequential_vs_joint: FleetDelta; id_order_vs_joint: FleetDelta; summary: string[] };
}

export interface FieldErr {
  field: string;
  message: string;
}

export interface RawSite {
  id: string;
  name?: string;
  material?: string;
  fill_pct: number;
  load_kg: number;
  round_trip_min: number;
  lat?: number | null; // street map only (optional in data/*.json)
  lng?: number | null;
}

export interface MapData {
  note?: string;
  depot: { name?: string; lat: number; lng: number };
}

export interface FleetShift {
  id: string;
  title: string;
  description: string;
  sites: RawSite[] | string;
  vehicles: { id: string; capacity_kg: number; time_limit_min: number }[];
  breakdown?: {
    description: string;
    completed: { vehicle: string; site: string | RawSite }[];
    limit_changes: { vehicle: string; capacity_kg?: number; time_limit_min?: number }[];
  };
}

export interface Defaults {
  sites: RawSite[];
  limits: { capacity_kg: number; time_limit_min: number };
  fleet: { shifts: FleetShift[] };
  map?: MapData | null;
}

// ---- dashboard state (what the dispatcher typed; kept as text so the API can name bad fields)

export interface SiteRow {
  k: string; // stable row key
  id: string;
  name: string;
  material: string;
  fill_pct: string;
  load_kg: string;
  round_trip_min: string;
  lat?: number; // street map position, carried from the data file (not edited in the table)
  lng?: number;
  idx?: number; // position before it was marked collected (for Undo)
  vehicle?: string; // fleet: which vehicle collected it
}

export interface LimitsText {
  capacity_kg: string;
  time_limit_min: string;
}

export interface VehicleText {
  id: string;
  capacity_kg: string;
  time_limit_min: string;
}

export type TabId = "single" | "fleet" | "compare" | "checks";
export type CalcTab = "single" | "fleet" | "compare";
