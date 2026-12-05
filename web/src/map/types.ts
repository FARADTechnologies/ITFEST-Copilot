// Contract between the pages and whatever draws the map. The pages only build a MapModel
// from the planner API's answer; a renderer turns it into pixels. Today that renderer is
// the animated schematic (SchematicMap). A live map can replace it without touching any
// page: implement MapRenderer and call registerMapRenderer() once at start-up.
import type { ComponentType } from "react";

export type NodeState = "v1" | "v2" | "done" | "wait";

export interface MapNode {
  id: string;
  name: string;
  material: string;
  fill: number; // %
  load: number; // kg
  trip: number; // round trip from the depot, min
  urgent: boolean; // fill >= 85 %
  state: NodeState; // who serves it now
  order?: number; // stop number in its vehicle's run
  vehicle?: string; // V1 / V2 (fleet) or the single truck
  lat?: number; // street map position (optional, from the site row)
  lng?: number;
}

export interface MapRoute {
  vehicle: string; // "V1", "V2" or "Truck"
  tone: "v1" | "v2";
  done: string[]; // collected stops, in order
  planned: string[]; // next stops, in the order the vehicle drives them
}

/** A planned vehicle's limits and use (from the planner's answer; for the dock modules). */
export interface MapVehicle {
  vehicle: string; // "V1", "V2" or "Truck"
  tone: "v1" | "v2";
  capacity: number; // weight limit, kg
  timeLimit: number; // time limit, min
  load: number; // kg in the run (collected + planned)
  time: number; // min in the run (collected + planned)
  excess: boolean; // a limit is now below what is already used
  breakdown?: boolean; // its limits were cut by the scenario's breakdown
}

export interface MapModel {
  nodes: MapNode[];
  routes: MapRoute[];
  timeLimit: number; // the longest time limit, min (sets the outer ring)
  vehicles?: MapVehicle[];
}

export interface MapRendererProps {
  model: MapModel;
  hover: string | null;
  onHover: (id: string | null) => void;
}

export type MapRenderer = ComponentType<MapRendererProps>;
