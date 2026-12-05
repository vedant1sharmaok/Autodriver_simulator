/**
 * OpenStreetMap Overpass API Geospatial Fetcher for Central & South Delhi.
 *
 * Fetches real road polylines (arterials, primary, secondary, bazaar streets),
 * building footprints, and landmark nodes around India Gate, Connaught Place,
 * New Delhi Railway Station, Chandni Chowk, and Red Fort, projecting them to
 * local SI meters anchored at India Gate (28.6129° N, 77.2295° E).
 *
 * Usage: npm run fetch:delhi-osm
 * Output: public/assets/geo/delhi_central_osm.json
 * Data License: Open Database License (ODbL 1.0) — © OpenStreetMap contributors.
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const ORIGIN_LAT = 28.6129;
const ORIGIN_LON = 77.2295;
const METERS_PER_DEG_LAT = 110829.0;
const METERS_PER_DEG_LON = 97726.0;

// Bounding box covering India Gate -> Connaught Place -> Paharganj -> Chandni Chowk -> Red Fort
const BBOX = '28.6040,77.2060,28.6620,77.2520';

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];

const QUERY = `
[out:json][timeout:45];
(
  way["highway"~"^(trunk|primary|secondary|tertiary|residential)$"](${BBOX});
  way["building"](28.6250,77.2130,28.6380,77.2260);
  way["building"](28.6500,77.2240,28.6590,77.2430);
);
out body;
>;
out skel qt;
`;

function projectXZ(lat, lon) {
  return {
    x: Number(((lon - ORIGIN_LON) * METERS_PER_DEG_LON).toFixed(2)),
    z: Number((-(lat - ORIGIN_LAT) * METERS_PER_DEG_LAT).toFixed(2))
  };
}

async function fetchOverpass() {
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      console.log(`[OSM] Querying Overpass endpoint: ${endpoint}`);
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': 'DelhiAutoRickshawSimulator/1.0'
        },
        body: `data=${encodeURIComponent(QUERY)}`
      });
      if (!res.ok) {
        console.warn(`[OSM] HTTP ${res.status} from ${endpoint}`);
        continue;
      }
      return await res.json();
    } catch (err) {
      console.warn(`[OSM] Failed ${endpoint}: ${err.message}`);
    }
  }
  throw new Error('All Overpass endpoints failed or timed out.');
}

async function main() {
  const raw = await fetchOverpass();
  const nodeMap = new Map();
  for (const el of raw.elements || []) {
    if (el.type === 'node') {
      nodeMap.set(el.id, { lat: el.lat, lon: el.lon });
    }
  }

  const roads = [];
  const buildings = [];

  for (const el of raw.elements || []) {
    if (el.type !== 'way' || !Array.isArray(el.nodes) || el.nodes.length < 2) continue;
    const tags = el.tags || {};

    if (tags.highway) {
      const pts = [];
      for (const nid of el.nodes) {
        const n = nodeMap.get(nid);
        if (n) pts.push(projectXZ(n.lat, n.lon));
      }
      if (pts.length >= 2) {
        roads.push({
          id: el.id,
          name: tags.name || tags['name:en'] || 'Delhi Marg',
          highway: tags.highway,
          lanes: Number(tags.lanes) || (tags.highway === 'primary' ? 4 : 2),
          oneway: tags.oneway === 'yes',
          points: pts
        });
      }
    } else if (tags.building && el.nodes.length >= 4) {
      let sx = 0;
      let sz = 0;
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      let count = 0;

      for (const nid of el.nodes) {
        const n = nodeMap.get(nid);
        if (!n) continue;
        const p = projectXZ(n.lat, n.lon);
        sx += p.x;
        sz += p.z;
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minZ = Math.min(minZ, p.z);
        maxZ = Math.max(maxZ, p.z);
        count += 1;
      }

      if (count >= 3) {
        const w = Math.min(48, Math.max(6, maxX - minX));
        const d = Math.min(48, Math.max(6, maxZ - minZ));
        const levels = Number(tags['building:levels']) || 3;
        buildings.push({
          x: Number((sx / count).toFixed(2)),
          z: Number((sz / count).toFixed(2)),
          w: Number(w.toFixed(1)),
          d: Number(d.toFixed(1)),
          h: Number(Math.min(34, Math.max(5.5, levels * 3.4)).toFixed(1))
        });
      }
    }
  }

  const outDir = path.resolve(process.cwd(), 'public/assets/geo');
  await fs.mkdir(outDir, { recursive: true });
  const outPath = path.join(outDir, 'delhi_central_osm.json');

  const output = {
    attribution: '© OpenStreetMap contributors (ODbL 1.0)',
    origin: { lat: ORIGIN_LAT, lon: ORIGIN_LON },
    generatedAt: new Date().toISOString(),
    roads: roads.slice(0, 650),
    buildings: buildings.slice(0, 1200)
  };

  await fs.writeFile(outPath, JSON.stringify(output), 'utf8');
  console.log(`[OSM] Saved ${output.roads.length} Delhi roads and ${output.buildings.length} footprints -> ${outPath}`);
}

main().catch((err) => {
  console.error('[OSM] Fetch failed:', err.message);
  process.exitCode = 1;
});
