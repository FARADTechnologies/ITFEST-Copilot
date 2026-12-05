// Vehicle models for the street map's vehicle types, smallest to largest (the order the team
// listed them). Renders: docs/assets/source/vehicle-types.png, cut by docs/tools/cut_sprites.py.
// Payload, tank / battery size and consumption are rounded figures of the kind makers publish,
// kept as sample values: the planner never reads them (plans still use the shift's weight and
// time limits); they feed the energy estimate and the information shown with a vehicle.

export type ModelEnergy = "diesel" | "electric" | "cng";
/** Body kind, for the label under the name (translated: vm.body.*). */
export type ModelBody = "cart" | "box" | "dropside" | "tipper" | "refuse" | "tractor";

export interface VehicleModel {
  id: string; // also the vehicle type's id ("m-...")
  name: string; // maker and model, never translated
  body: ModelBody;
  energy: ModelEnergy;
  capacity: number; // tank L, battery kWh or CNG kg
  per100: number; // L, kWh or kg per 100 km
  payload: number; // kg it can carry
  sprite: string;
}

export const VEHICLE_MODELS: VehicleModel[] = []; // FARAD: vehicle catalog removed (it belonged to the fuel feature)

const BY_ID = new Map(VEHICLE_MODELS.map((m) => [m.id, m]));
export const modelOf = (typeId: string | undefined | null): VehicleModel | null => (typeId ? (BY_ID.get(typeId) ?? null) : null);
