/**
 * Draws the Diaspora page's world map: land as rows of dots, with no borders,
 * and a line from Punjab to each region. Run by hand when it needs redrawing:
 *   npx tsx scripts/draw-diaspora-map.ts
 * The projection (plain longitude and latitude) matches `onMap` in
 * apps/sikhe/src/components/Desks.tsx, which sets the counts over it.
 */
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { geoContains } from "d3-geo";
import { feature } from "topojson-client";

const topo = createRequire(new URL("../packages/core/package.json", import.meta.url))("world-atlas/land-110m.json");
const land = feature(topo, topo.objects.land) as never;
const [WEST, EAST, SOUTH, NORTH] = [-130, 160, -44, 66];
const STEP = 2.2;
const n = (v: number) => Number(v.toFixed(1));
const x = (lng: number) => n(lng - WEST);
const y = (lat: number) => n(NORTH - lat);

let dots = "";
for (let lat = NORTH - 1; lat >= SOUTH; lat -= STEP) for (let lng = WEST + 1; lng <= EAST; lng += STEP) if (geoContains(land, [lng, lat])) dots += `M${x(lng)} ${y(lat)}h0`;

const PUNJAB = [75.4, 30.9] as const;
const ENDS = [[-92, 35], [-106, 57], [-4, 55], [134, -26], [17, 43], [102, 14], [30, -12]] as const;
const lines = ENDS.map(([lng, lat]) => {
  const [x1, y1, x2, y2] = [x(PUNJAB[0]), y(PUNJAB[1]), x(lng), y(lat)];
  return `M${x1} ${y1}Q${n((x1 + x2) / 2)} ${n(Math.max(2, Math.min(y1, y2) - Math.abs(x2 - x1) * 0.14))} ${x2} ${y2}`;
}).join("");

writeFileSync(
  new URL("../apps/sikhe/assets/diaspora-map.svg", import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${EAST - WEST} ${NORTH - SOUTH}"><path d="${dots}" stroke="#7E9BBF" stroke-opacity=".55" stroke-width="1.15" stroke-linecap="round" fill="none"/><path d="${lines}" stroke="#F0B453" stroke-opacity=".55" stroke-width=".45" fill="none"/><circle cx="${x(PUNJAB[0])}" cy="${y(PUNJAB[1])}" r="1.7" fill="#F0B453"/></svg>\n`,
);
