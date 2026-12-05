// Vehicle models for the street map's vehicle types, smallest to largest (the order the team
// listed them). Renders: docs/assets/source/vehicle-types.png, cut by docs/tools/cut_sprites.py.
// Payload, tank / battery size and consumption are rounded figures of the kind makers publish,
// kept as sample values: the planner never reads them (plans still use the shift's weight and
// time limits); they feed the energy estimate and the information shown with a vehicle.
import actros from "@/assets/sprites/vt-actros-1845.webp";
import addax from "@/assets/sprites/vt-addax-mt15n.webp";
import atego from "@/assets/sprites/vt-atego-1224.webp";
import daf from "@/assets/sprites/vt-daf-lf230.webp";
import ecanter from "@/assets/sprites/vt-ecanter.webp";
import eurocargo from "@/assets/sprites/vt-eurocargo-ml120.webp";
import ford from "@/assets/sprites/vt-ford-1833dc.webp";
import gazon from "@/assets/sprites/vt-gazon-next.webp";
import goupil from "@/assets/sprites/vt-goupil-g4.webp";
import hyundai from "@/assets/sprites/vt-hyundai-hd78.webp";
import isuzu from "@/assets/sprites/vt-isuzu-npr75l.webp";
import kamaz from "@/assets/sprites/vt-kamaz-53605.webp";
import man from "@/assets/sprites/vt-man-tgm18290.webp";
import melex from "@/assets/sprites/vt-melex-391.webp";
import porter from "@/assets/sprites/vt-porter-np6.webp";
import scania from "@/assets/sprites/vt-scania-p280.webp";
import volvo from "@/assets/sprites/vt-volvo-fe-electric.webp";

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

export const VEHICLE_MODELS: VehicleModel[] = [
  { id: "m-melex-391", name: "Melex 391 Cargo", body: "cart", energy: "electric", capacity: 7, per100: 10, payload: 450, sprite: melex },
  { id: "m-addax-mt15n", name: "Addax MT15n", body: "box", energy: "electric", capacity: 14, per100: 14, payload: 700, sprite: addax },
  { id: "m-goupil-g4", name: "Goupil G4", body: "dropside", energy: "electric", capacity: 17, per100: 15, payload: 1000, sprite: goupil },
  { id: "m-porter-np6", name: "Piaggio Porter NP6 CNG", body: "dropside", energy: "cng", capacity: 18, per100: 6, payload: 1400, sprite: porter },
  { id: "m-ecanter", name: "FUSO eCanter 7C18e", body: "box", energy: "electric", capacity: 124, per100: 58, payload: 4000, sprite: ecanter },
  { id: "m-isuzu-npr75l", name: "Isuzu NPR75L", body: "box", energy: "diesel", capacity: 100, per100: 18, payload: 4000, sprite: isuzu },
  { id: "m-hyundai-hd78", name: "Hyundai HD78", body: "box", energy: "diesel", capacity: 100, per100: 17, payload: 4500, sprite: hyundai },
  { id: "m-gazon-next", name: "GAZon NEXT C41R13", body: "box", energy: "diesel", capacity: 125, per100: 20, payload: 5000, sprite: gazon },
  { id: "m-atego-1224", name: "Mercedes-Benz Atego 1224 L", body: "box", energy: "diesel", capacity: 200, per100: 22, payload: 6500, sprite: atego },
  { id: "m-eurocargo-ml120", name: "Iveco Eurocargo ML120E25", body: "box", energy: "diesel", capacity: 200, per100: 22, payload: 6500, sprite: eurocargo },
  { id: "m-daf-lf230", name: "DAF LF 230 FA", body: "box", energy: "diesel", capacity: 215, per100: 24, payload: 8000, sprite: daf },
  { id: "m-man-tgm18290", name: "MAN TGM 18.290", body: "tipper", energy: "diesel", capacity: 300, per100: 27, payload: 10000, sprite: man },
  { id: "m-ford-1833dc", name: "Ford Trucks 1833 DC", body: "tipper", energy: "diesel", capacity: 300, per100: 30, payload: 11000, sprite: ford },
  { id: "m-volvo-fe-electric", name: "Volvo FE Electric", body: "refuse", energy: "electric", capacity: 265, per100: 110, payload: 10000, sprite: volvo },
  { id: "m-kamaz-53605", name: "KAMAZ-53605", body: "tipper", energy: "diesel", capacity: 350, per100: 30, payload: 10000, sprite: kamaz },
  { id: "m-scania-p280", name: "Scania P 280", body: "box", energy: "diesel", capacity: 300, per100: 28, payload: 10000, sprite: scania },
  { id: "m-actros-1845", name: "Mercedes-Benz Actros 1845 LS", body: "tractor", energy: "diesel", capacity: 390, per100: 32, payload: 24000, sprite: actros },
];

const BY_ID = new Map(VEHICLE_MODELS.map((m) => [m.id, m]));
export const modelOf = (typeId: string | undefined | null): VehicleModel | null => (typeId ? (BY_ID.get(typeId) ?? null) : null);
