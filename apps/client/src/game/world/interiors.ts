import { TX } from "../art/keys";
import { TYCHE_HALL } from "./tycheHallLayout";

/**
 * Interior room definitions for enterable buildings. Each is a grand marble hall
 * dressed with a back colonnade, glowing braziers, banners, a central mosaic and
 * (for temples) a raised dais with a throne + cult statue. Driven by data so new
 * interiors are added without touching the scene.
 */

export interface InteriorProp {
  key: string;
  x: number;
  y: number;
  /** Optional display scale override (else PROP_SCALE default). */
  scale?: number;
}

export interface Placard {
  x: number;
  y: number;
  title: string;
  subtitle: string;
}

export interface InteriorDef {
  id: string;
  name: string;
  width: number;
  height: number;
  accent: string;
  /** Visual theme controls the procedural dressing the scene paints. */
  theme: "pantheon" | "temple" | "tyche-reference";
  /** Hex color of the central woven mosaic rug. */
  rug: string;
  /** Where the player appears when entering. */
  entry: { x: number; y: number };
  /** The exit mat (walk here + E to leave). */
  exit: { x: number; y: number };
  /** Brazier positions (rendered with a flickering glow). */
  braziers: Array<{ x: number; y: number }>;
  /** Hanging banners along the back wall. */
  banners: number[];
  props: InteriorProp[];
  placards: Placard[];
  /** A raised dais + statue at the back (temples). */
  dais?: { x: number; y: number; w: number; statue: string };
  /** An Opp present inside this room (by id), with a position. */
  occupant?: { oppId: string; x: number; y: number };

  // ---- Pantheon command-hall extensions (all optional) ----
  /** Long rectangular council table: center + full width/height (also the collider). */
  table?: { x: number; y: number; w: number; h: number };
  /** Council seats per long side (chairs are tucked along the table edges). */
  seatsPerSide?: number;
  /** Where the player sits to preside / call a meeting (head of the table). */
  headSeat?: { x: number; y: number };
  /** Command desk base (bottom-center). Sitting here opens the dashboard. */
  desk?: { x: number; y: number };
  /** Scriptorium scroll stacks — opens document workspace. */
  scriptorium?: { x: number; y: number };
  /** Trading desk in Tyche's temple — opens the arb monitor. */
  tradingDesk?: { x: number; y: number };
  /** Command board in Iris's temple — opens the web-herald pipeline board. */
  commandBoard?: { x: number; y: number };
  /** Back-dais throne base (bottom-center); the player's seat at the desk. */
  throne?: { x: number; y: number };
  /** God Opp ids that gather at the table for meetings. */
  attendees?: string[];
  /** Standing candelabra positions. */
  candelabra?: Array<{ x: number; y: number }>;
  /** X positions of golden wall-relief medallions on the back wall. */
  reliefs?: number[];
  /** Render a domed oculus light beam over the hall. */
  oculus?: boolean;
  /** Scale player + interior occupant sprites (Tyche hall uses larger chars). */
  characterScale?: number;
  /** Camera start zoom override for this room. */
  cameraZoom?: number;
  /** World size used for min-zoom fill math (defaults to width/height). Match another room for identical zoom range. */
  cameraFill?: { w: number; h: number };
}

export const interiors: Record<string, InteriorDef> = {
  pantheon: {
    id: "pantheon",
    name: "The Pantheon",
    width: 920,
    height: 720,
    accent: "#3a5d9c",
    theme: "pantheon",
    rug: "#27406b",
    entry: { x: 460, y: 660 },
    exit: { x: 460, y: 696 },
    oculus: true,
    table: { x: 460, y: 462, w: 158, h: 252 },
    seatsPerSide: 3,
    headSeat: { x: 460, y: 326 },
    desk: { x: 460, y: 250 },
    scriptorium: { x: 120, y: 470 },
    attendees: ["zeus", "oracle", "apollo"],
    candelabra: [
      { x: 300, y: 250 },
      { x: 620, y: 250 },
      { x: 120, y: 470 },
      { x: 800, y: 470 },
      { x: 200, y: 640 },
      { x: 720, y: 640 },
    ],
    reliefs: [160, 340, 580, 760],
    braziers: [
      { x: 150, y: 250 },
      { x: 770, y: 250 },
    ],
    banners: [90, 830],
    props: [
      { key: TX.statueAthena, x: 95, y: 380 },
      { key: TX.statueGoddess, x: 825, y: 380 },
      { key: TX.columnGold, x: 250, y: 230 },
      { key: TX.columnGold, x: 670, y: 230 },
      { key: TX.amphora, x: 150, y: 640 },
      { key: TX.amphora, x: 770, y: 640 },
      { key: TX.amphora, x: 120, y: 470, scale: 0.85 },
      { key: TX.amphora, x: 145, y: 485, scale: 0.75 },
    ],
    placards: [
      { x: 460, y: 110, title: "Command Desk", subtitle: "Sit to review your empire" },
      { x: 460, y: 612, title: "Council Table", subtitle: "Sit at the head to convene" },
      { x: 120, y: 420, title: "Scriptorium", subtitle: "Research documents & reports" },
    ],
  },
  "temple-zeus": {
    id: "temple-zeus",
    name: "Temple of Zeus",
    width: 820,
    height: 560,
    accent: "#f5c84c",
    theme: "temple",
    rug: "#6b531a",
    entry: { x: 410, y: 490 },
    exit: { x: 410, y: 526 },
    braziers: [
      { x: 180, y: 250 },
      { x: 640, y: 250 },
      { x: 280, y: 380 },
      { x: 540, y: 380 },
    ],
    banners: [230, 410, 590],
    dais: { x: 410, y: 230, w: 220, statue: TX.statueZeus },
    props: [
      { key: TX.column, x: 130, y: 250 },
      { key: TX.column, x: 690, y: 250 },
      { key: TX.columnGold, x: 230, y: 250 },
      { key: TX.columnGold, x: 590, y: 250 },
      { key: TX.altar, x: 410, y: 330 },
      { key: TX.statueGoddess, x: 150, y: 430 },
      { key: TX.statueAthena, x: 670, y: 430 },
      { key: TX.amphora, x: 300, y: 480 },
      { key: TX.amphora, x: 520, y: 480 },
    ],
    placards: [
      { x: 410, y: 150, title: "Throne of Zeus", subtitle: "The overseer presides" },
      { x: 410, y: 410, title: "Decree Board", subtitle: "Pantheon-wide orders" },
    ],
    occupant: { oppId: "zeus", x: 410, y: 300 },
  },
  "temple-tyche": {
    id: "temple-tyche",
    name: "Temple of Tyche",
    width: TYCHE_HALL.width,
    height: TYCHE_HALL.height,
    accent: "#2a9d8f",
    theme: "tyche-reference",
    rug: "#1a4d47",
    entry: TYCHE_HALL.entry,
    exit: TYCHE_HALL.exit,
    braziers: [],
    banners: [],
    props: [],
    placards: [],
    tradingDesk: TYCHE_HALL.tradingDesk,
    occupant: { oppId: "tyche", x: TYCHE_HALL.occupant.x, y: TYCHE_HALL.occupant.y },
    characterScale: 1.45,
    /** Same zoom range as Temple of Zeus (820×560 fill, default 2.6 start). */
    cameraFill: { w: 820, h: 560 },
  },
  "temple-iris": {
    id: "temple-iris",
    name: "Temple of Iris",
    width: 820,
    height: 560,
    accent: "#b48cff",
    theme: "temple",
    rug: "#4a3a73",
    entry: { x: 410, y: 490 },
    exit: { x: 410, y: 526 },
    braziers: [
      { x: 180, y: 250 },
      { x: 640, y: 250 },
    ],
    banners: [230, 410, 590],
    dais: { x: 410, y: 230, w: 220, statue: TX.statueGoddess },
    commandBoard: { x: 410, y: 330 },
    props: [
      { key: TX.columnGold, x: 230, y: 250 },
      { key: TX.columnGold, x: 590, y: 250 },
      { key: TX.statueGoddess, x: 150, y: 430 },
      { key: TX.amphora, x: 300, y: 480 },
      { key: TX.amphora, x: 520, y: 480 },
    ],
    placards: [
      { x: 410, y: 150, title: "Herald's Dais", subtitle: "The messenger of the web" },
      { x: 410, y: 410, title: "Command Board", subtitle: "Leads, letters & previews" },
    ],
    occupant: { oppId: "iris", x: 530, y: 320 },
  },
};
