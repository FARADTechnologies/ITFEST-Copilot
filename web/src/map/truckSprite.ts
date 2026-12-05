// Truck icons on the street map (split from EnergyStrip, which is not used any more).
import type { CSSProperties } from "react";
import truckBreakdownUrl from "@/assets/sprites/truck-breakdown.webp";
import truckV1Url from "@/assets/sprites/truck-v1.webp";
import truckV2Url from "@/assets/sprites/truck-v2.webp";
import { modelOf } from "@/lib/vehicleModels";

interface StripVehicle {
  tone?: string;
  hue?: number;
  breakdown?: boolean;
  kind?: string;
}

export function truckSprite(v: Pick<StripVehicle, "tone" | "hue" | "breakdown" | "kind"> & { colour?: string; energy?: { type: { id: string } } }): { src: string; style?: CSSProperties } {
  if (v.breakdown) return { src: truckBreakdownUrl };
  // a vehicle model (lib/vehicleModels.ts): its own render, outlined in the vehicle's colour
  const model = modelOf(v.energy?.type.id);
  if (model) return { src: model.sprite, style: v.colour ? { filter: `drop-shadow(0 0 1px ${v.colour}) drop-shadow(0 0 0.5px ${v.colour})` } : undefined };
  if (v.kind === "plan" && v.tone === "v2") return { src: truckV2Url };
  return { src: truckV1Url, style: v.hue ? { filter: `hue-rotate(${v.hue}deg)` } : undefined };
}
