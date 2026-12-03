import { Image } from "expo-image";
import { View, type ViewStyle } from "react-native";

/**
 * Hand-drawn flowers for the Hukamnama page: marigold garlands like the ones
 * hung for a gurpurab, and a little spray of marigolds, buds and leaves to
 * divide the page. Drawn here as SVG so they stay crisp at any size and need
 * no files; the colours read on both the light and the dark page.
 */

const MARIGOLD = [
  { rings: ["#C9560F", "#E0761A", "#EE9330", "#F5AE40"], heart: "#A8470C", edge: "#B24C0D" },
  { rings: ["#D98A14", "#EDA526", "#F5BE3A", "#FAD45A"], heart: "#B97212", edge: "#C27A12" },
];
const LEAF = ["#4F7F3E", "#66994F"];
const JASMINE = "#FBF5E6";
const THREAD = "#C9A46A";

const n = (x: number) => Math.round(x * 10) / 10;

/** A marigold seen from above: four rings of small ruffled petals, darker at the rim, around a deep heart. */
function marigold(cx: number, cy: number, r: number, tone = 0): string {
  const c = MARIGOLD[tone % MARIGOLD.length]!;
  const ring = (count: number, dist: number, pr: number, fill: string, turn: number, stroke = false) =>
    Array.from({ length: count }, (_, i) => {
      const a = ((360 / count) * i + turn) * (Math.PI / 180);
      // A little irregularity, so the flower looks grown rather than drawn with a compass.
      const wobble = 1 + 0.08 * Math.sin(i * 2.3 + tone);
      return `<circle cx="${n(cx + Math.cos(a) * dist * wobble)}" cy="${n(cy + Math.sin(a) * dist * wobble)}" r="${n(pr)}" fill="${fill}"${stroke ? ` stroke="${c.edge}" stroke-width="0.6"` : ""}/>`;
    }).join("");
  return [
    ring(22, r * 0.8, r * 0.24, c.rings[0]!, 0, true),
    ring(18, r * 0.62, r * 0.23, c.rings[1]!, 9),
    ring(14, r * 0.43, r * 0.21, c.rings[2]!, 4),
    ring(9, r * 0.24, r * 0.18, c.rings[3]!, 13),
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r * 0.13)}" fill="${c.heart}"/>`,
  ].join("");
}

/** A pointed leaf from (x, y), turned by `angle` degrees. */
function leaf(x: number, y: number, length: number, angle: number, tone = 0): string {
  const w = length * 0.36;
  return `<path d="M0 0 Q ${n(length * 0.5)} ${n(-w)} ${n(length)} 0 Q ${n(length * 0.5)} ${n(w)} 0 0 Z" fill="${LEAF[tone % 2]}" transform="translate(${n(x)} ${n(y)}) rotate(${n(angle)})"/>` +
    `<path d="M0 0 L ${n(length * 0.9)} 0" stroke="#3E6530" stroke-width="0.8" transform="translate(${n(x)} ${n(y)}) rotate(${n(angle)})"/>`;
}

/** A small closed jasmine bud. */
function bud(x: number, y: number, r: number): string {
  return `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(r * 0.62)}" ry="${n(r)}" fill="${JASMINE}" stroke="#E3D6B5" stroke-width="0.8"/>`;
}

const svg = (w: number, h: number, body: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`)}`;

/** A garland hanging straight down: marigolds, orange and yellow by turns, a jasmine bud and a leaf between each, ending in a tassel of leaves. */
function garland(length: number): string {
  const w = 72;
  const cx = w / 2;
  const step = 46;
  const count = Math.floor((length - 70) / step);
  let body = `<line x1="${cx}" y1="0" x2="${cx}" y2="${count * step + 20}" stroke="${THREAD}" stroke-width="1.4"/>`;
  for (let i = 0; i < count; i++) {
    const y = 22 + i * step;
    // A pair of leaves and a jasmine bud in the gap below each flower.
    body += leaf(cx, y + 23, 19, 18 + (i % 2) * 14, i) + leaf(cx, y + 23, 19, 162 - (i % 2) * 14, i + 1);
    body += bud(cx, y + 26, 4.4);
    body += marigold(cx, y, 18, i);
  }
  const end = 22 + count * step;
  body += leaf(cx, end - 6, 26, 115, 0) + leaf(cx, end - 6, 26, 65, 1) + leaf(cx, end - 6, 22, 90, 0);
  body += marigold(cx, end - 8, 13, 1);
  return svg(w, end + 22, body);
}

/** A spray of marigolds and leaves for between the heading and the Hukamnama. */
function spray(): string {
  const w = 300;
  const h = 56;
  const cy = h / 2;
  let body = `<path d="M 20 ${cy} Q 80 ${cy - 10} 150 ${cy} Q 220 ${cy + 10} 280 ${cy}" stroke="${THREAD}" stroke-width="1.2" fill="none"/>`;
  body += leaf(118, cy + 2, 22, 160, 0) + leaf(182, cy - 2, 22, 20, 1) + leaf(96, cy - 4, 18, 200, 1) + leaf(204, cy + 4, 18, -20, 0);
  body += leaf(60, cy - 2, 14, 190, 0) + leaf(240, cy + 2, 14, -10, 1);
  body += bud(72, cy - 6, 4) + bud(228, cy + 6, 4) + bud(40, cy + 1, 3.4) + bud(260, cy - 1, 3.4);
  body += marigold(122, cy + 2, 11, 1) + marigold(178, cy + 2, 11, 1);
  body += marigold(150, cy, 17, 0);
  return svg(w, h, body);
}

const SPRAY = spray();
const GARLANDS = new Map<number, { uri: string; width: number; height: number }>();
function garlandOf(length: number) {
  const key = Math.round(length / 46);
  if (!GARLANDS.has(key)) {
    const uri = garland(key * 46 + 70);
    const height = Number(/height="(\d+(\.\d+)?)"/.exec(decodeURIComponent(uri))![1]);
    GARLANDS.set(key, { uri, width: 72, height });
  }
  return GARLANDS.get(key)!;
}

/** The spray of marigolds, centred. */
export function FlowerDivider({ width = 240 }: { width?: number }) {
  return (
    <View style={{ alignItems: "center" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image source={{ uri: SPRAY }} style={{ width, height: (width * 56) / 300 }} contentFit="contain" />
    </View>
  );
}

/** A marigold garland hanging from the top of whatever it sits in. */
export function Garland({ length, style, scale = 1 }: { length: number; style?: ViewStyle; scale?: number }) {
  const g = garlandOf(length / scale);
  return (
    <View pointerEvents="none" style={style} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image source={{ uri: g.uri }} style={{ width: g.width * scale, height: g.height * scale }} contentFit="contain" />
    </View>
  );
}

/** A swag of marigolds drooping between two points, for the top of the card. */
export function Swag({ width }: { width: number }) {
  const h = 70;
  const count = Math.max(5, Math.round(width / 34));
  let body = "";
  const pts = Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    return { x: 14 + t * (width - 28), y: 14 + Math.sin(t * Math.PI) * (h - 34) };
  });
  body += `<path d="M ${pts.map((p) => `${n(p.x)} ${n(p.y)}`).join(" L ")}" stroke="${THREAD}" stroke-width="1.2" fill="none"/>`;
  pts.forEach((p, i) => {
    if (i < count - 1) body += leaf(p.x + 6, p.y + 6, 12, 60 + (i % 2) * 40, i);
  });
  pts.forEach((p, i) => (body += marigold(p.x, p.y, i === 0 || i === count - 1 ? 13 : 11, i)));
  const uri = svg(width, h, body);
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image source={{ uri }} style={{ width, height: h }} contentFit="contain" />
    </View>
  );
}
