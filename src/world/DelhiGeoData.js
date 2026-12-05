/**
 * Curated Geographically Anchored Delhi Open-World Dataset.
 *
 * Uses true compass bearings anchored at India Gate (0, 0) compressed cleanly
 * to a dense, highly playable ~2.6 km × 2.8 km NCR simulator footprint so players
 * can drive from India Gate -> Connaught Place -> New Delhi Railway Station ->
 * Chandni Chowk -> Red Fort -> Jama Masjid -> Akshardham -> Humayun's Tomb ->
 * Lotus Temple -> Qutub Minar with realistic Delhi street density and zero empty void.
 *
 * Coordinate System: +X = East, -Z = North, +Z = South, -X = West.
 */

export const DELHI_DISTRICTS = Object.freeze([
  {
    id: 'lutyens_india_gate',
    name: 'India Gate & Kartavya Path',
    hindiName: 'इंडिया गेट और कर्तव्य पथ',
    center: { x: 0, z: 0 },
    radius: 360,
    style: 'LUTYENS_HERITAGE',
    density: 0.42,
    palette: ['#d8cbb8', '#c6a57e', '#e2d7c5']
  },
  {
    id: 'connaught_place',
    name: 'Connaught Place (Rajiv Chowk)',
    hindiName: 'कनॉट प्लेस (राजीव चौक)',
    center: { x: -240, z: -480 },
    radius: 310,
    style: 'COLONIAL_COMMERCIAL',
    density: 0.85,
    palette: ['#e9e4da', '#ded7ca', '#e3dcd0']
  },
  {
    id: 'paharganj_ndls',
    name: 'New Delhi Railway Station & Paharganj',
    hindiName: 'नई दिल्ली रेलवे स्टेशन',
    center: { x: -240, z: -860 },
    radius: 260,
    style: 'BAZAAR_STATION',
    density: 0.94,
    palette: ['#cfc4b2', '#bcaea0', '#d4be9e', '#b89f8d']
  },
  {
    id: 'old_delhi_chandni',
    name: 'Chandni Chowk & Jama Masjid',
    hindiName: 'चांदनी चौक और जामा मस्जिद',
    center: { x: 80, z: -1120 },
    radius: 330,
    style: 'OLD_DELHI_BAZAAR',
    density: 0.96,
    palette: ['#c9a98d', '#d3c2aa', '#b8826b', '#cab79f']
  },
  {
    id: 'red_fort',
    name: 'Lal Qila (Red Fort) & Netaji Subhash Marg',
    hindiName: 'लाल किला',
    center: { x: 460, z: -1120 },
    radius: 290,
    style: 'MUGHAL_SANDSTONE',
    density: 0.65,
    palette: ['#a45c48', '#c8b49b', '#b8765c']
  },
  {
    id: 'yamuna_akshardham',
    name: 'Yamuna Expressway & Akshardham',
    hindiName: 'अक्षरधाम मंदिर',
    center: { x: 960, z: -120 },
    radius: 360,
    style: 'EAST_DELHI_CORRIDOR',
    density: 0.52,
    palette: ['#d2c5b4', '#c99c82', '#d7d1c7']
  },
  {
    id: 'nizamuddin_humayun',
    name: "Nizamuddin & Humayun's Tomb",
    hindiName: 'हुमायूँ का मकबरा',
    center: { x: 480, z: 420 },
    radius: 320,
    style: 'SOUTH_CENTRAL_GARDEN',
    density: 0.58,
    palette: ['#cbb79d', '#b8745e', '#d6cebe']
  },
  {
    id: 'nehru_place_lotus',
    name: 'Kalkaji & Lotus Temple',
    hindiName: 'लोटस टेम्पल (कालकाजी)',
    center: { x: 480, z: 960 },
    radius: 330,
    style: 'SOUTH_DELHI_MODERN',
    density: 0.72,
    palette: ['#d4d7dc', '#c9c4ba', '#bcc4cc']
  },
  {
    id: 'mehrauli_qutub',
    name: 'Mehrauli & Qutub Minar',
    hindiName: 'कुतुब मीनार (महरौली)',
    center: { x: -480, z: 960 },
    radius: 340,
    style: 'MEHRAULI_HERITAGE',
    density: 0.62,
    palette: ['#c7b59a', '#b87b5e', '#d5c7b2']
  },
  {
    id: 'karol_bagh_west',
    name: 'Karol Bagh & Janpath Market',
    hindiName: 'करोल बाग मार्केट',
    center: { x: -720, z: -480 },
    radius: 340,
    style: 'COMMERCIAL_RESIDENTIAL',
    density: 0.88,
    palette: ['#d6cbba', '#c8b8a4', '#dfcfb8']
  }
]);

export const DELHI_LANDMARKS = Object.freeze([
  {
    id: 'india_gate',
    name: 'India Gate',
    hindiName: 'इंडिया गेट',
    x: 0,
    z: 0,
    radius: 54,
    type: 'INDIA_GATE',
    pickupPoint: { x: 0, z: 68 }
  },
  {
    id: 'kartavya_path',
    name: 'Kartavya Path (Central Vista)',
    hindiName: 'कर्तव्य पथ',
    x: -360,
    z: 0,
    radius: 42,
    type: 'KARTAVYA_VISTA',
    pickupPoint: { x: -340, z: 18 }
  },
  {
    id: 'connaught_place',
    name: 'Connaught Place (Inner Circle)',
    hindiName: 'कनॉट प्लेस',
    x: -240,
    z: -480,
    radius: 86,
    type: 'CONNAUGHT_PLACE',
    pickupPoint: { x: -145, z: -480 }
  },
  {
    id: 'ndls_station',
    name: 'New Delhi Railway Station',
    hindiName: 'नई दिल्ली रेलवे स्टेशन',
    x: -340,
    z: -860,
    radius: 68,
    type: 'NDLS_STATION',
    pickupPoint: { x: -240, z: -835 }
  },
  {
    id: 'chandni_chowk',
    name: 'Chandni Chowk Bazaar',
    hindiName: 'चांदनी चौक बाजार',
    x: 80,
    z: -1120,
    radius: 48,
    type: 'CHANDNI_CHOWK',
    pickupPoint: { x: 80, z: -1105 }
  },
  {
    id: 'jama_masjid',
    name: 'Jama Masjid',
    hindiName: 'जामा मस्जिद',
    x: 240,
    z: -940,
    radius: 64,
    type: 'JAMA_MASJID',
    pickupPoint: { x: 165, z: -940 }
  },
  {
    id: 'red_fort',
    name: 'Red Fort (Lal Qila)',
    hindiName: 'लाल किला',
    x: 560,
    z: -1120,
    radius: 90,
    type: 'RED_FORT',
    pickupPoint: { x: 455, z: -1120 }
  },
  {
    id: 'akshardham',
    name: 'Swaminarayan Akshardham',
    hindiName: 'अक्षरधाम मंदिर',
    x: 1020,
    z: -120,
    radius: 82,
    type: 'AKSHARDHAM',
    pickupPoint: { x: 920, z: -120 }
  },
  {
    id: 'humayun_tomb',
    name: "Humayun's Tomb",
    hindiName: 'हुमायूँ का मकबरा',
    x: 590,
    z: 420,
    radius: 74,
    type: 'HUMAYUN_TOMB',
    pickupPoint: { x: 480, z: 420 }
  },
  {
    id: 'lotus_temple',
    name: 'Lotus Temple',
    hindiName: 'लोटस टेम्पल',
    x: 590,
    z: 960,
    radius: 74,
    type: 'LOTUS_TEMPLE',
    pickupPoint: { x: 480, z: 960 }
  },
  {
    id: 'qutub_minar',
    name: 'Qutub Minar',
    hindiName: 'कुतुब मीनार',
    x: -590,
    z: 960,
    radius: 68,
    type: 'QUTUB_MINAR',
    pickupPoint: { x: -480, z: 960 }
  },
  {
    id: 'rajiv_chowk_metro',
    name: 'Rajiv Chowk Metro Gate 6',
    hindiName: 'राजीव चौक मेट्रो स्टेशन',
    x: -110,
    z: -420,
    radius: 26,
    type: 'METRO_STATION',
    pickupPoint: { x: -110, z: -455 }
  },
  {
    id: 'chandni_metro',
    name: 'Chandni Chowk Metro Station',
    hindiName: 'चांदनी चौक मेट्रो स्टेशन',
    x: -40,
    z: -1020,
    radius: 26,
    type: 'METRO_STATION',
    pickupPoint: { x: -40, z: -1060 }
  }
]);

export const DELHI_SERVICES = Object.freeze([
  { id: 'igl_cng_janpath', type: 'CNG_PUMP', name: 'IGL CNG Station — Janpath', x: -240, z: -165 },
  { id: 'igl_cng_ringroad', type: 'CNG_PUMP', name: 'IGL CNG Station — Ring Road', x: 480, z: 60 },
  { id: 'igl_cng_south', type: 'CNG_PUMP', name: 'IGL CNG Station — Mehrauli', x: -180, z: 960 },
  { id: 'garage_paharganj', type: 'REPAIR_GARAGE', name: 'Sharma Auto Works — Paharganj', x: -240, z: -690 },
  { id: 'garage_okhla', type: 'REPAIR_GARAGE', name: 'Bajaj CNG Care — Nizamuddin', x: 480, z: 680 }
]);

/**
 * Interconnected Real-Delhi Road Graph Nodes.
 * Every major landmark sits cleanly on an arterial or Old Delhi bazaar street.
 */
export const DELHI_ROAD_NODES = Object.freeze([
  // India Gate Hexagon & Kartavya Path
  { id: 'ig_north', x: 0, z: -85, signal: true },
  { id: 'ig_south', x: 0, z: 85, signal: true },
  { id: 'ig_west', x: -85, z: 0, signal: true },
  { id: 'ig_east', x: 85, z: 0, signal: true },
  { id: 'kartavya_mid', x: -240, z: 0, signal: true },
  { id: 'kartavya_west', x: -480, z: 0, signal: true },
  { id: 'karol_south', x: -720, z: 0, signal: false },

  // Connaught Place Radial & Outer Circle
  { id: 'janpath_mid', x: -240, z: -240, signal: true },
  { id: 'cp_south', x: -240, z: -380, signal: true },
  { id: 'cp_east', x: -135, z: -480, signal: true },
  { id: 'cp_north', x: -240, z: -580, signal: true },
  { id: 'cp_west', x: -345, z: -480, signal: true },
  { id: 'karol_bagh', x: -720, z: -480, signal: true },

  // New Delhi Railway Station & Paharganj
  { id: 'ndls_south', x: -240, z: -860, signal: true },
  { id: 'ajmeri_gate', x: -240, z: -1120, signal: true },
  { id: 'karol_north', x: -720, z: -860, signal: false },

  // Old Delhi: Chandni Chowk, Jama Masjid & Red Fort
  { id: 'chandni_west', x: -40, z: -1120, signal: true },
  { id: 'chandni_center', x: 160, z: -1120, signal: false },
  { id: 'red_fort_gate', x: 440, z: -1120, signal: true },
  { id: 'jama_west', x: 160, z: -940, signal: false },
  { id: 'ito_north', x: 440, z: -640, signal: true },
  { id: 'ito_junction', x: 440, z: -240, signal: true },

  // East Delhi / Yamuna Bridge -> Akshardham
  { id: 'yamuna_west', x: 440, z: 0, signal: true },
  { id: 'akshardham_west', x: 880, z: -120, signal: true },
  { id: 'akshardham_south', x: 880, z: 420, signal: false },

  // South-Central & South Delhi: Humayun's Tomb, Lotus Temple, Qutub Minar
  { id: 'nizamuddin', x: 480, z: 420, signal: true },
  { id: 'lodhi_road', x: 0, z: 420, signal: true },
  { id: 'safdarjung', x: -480, z: 420, signal: true },
  { id: 'lotus_gate', x: 480, z: 960, signal: true },
  { id: 'south_ext', x: 0, z: 960, signal: true },
  { id: 'qutub_gate', x: -480, z: 960, signal: true }
]);

/**
 * Road Segments with authentic Delhi road hierarchy:
 *  - ARTERIAL: 18m wide, 4 lanes + raised median divider + streetlights
 *  - PRIMARY:  14m wide, 2+2 lanes + dashed lane lines
 *  - BAZAAR:   10m wide, dense Old Delhi market lane (Chandni Chowk / Paharganj)
 */
export const DELHI_ROAD_EDGES = Object.freeze([
  // India Gate C-Hexagon Ring
  { from: 'ig_north', to: 'ig_east', width: 16, type: 'ARTERIAL', name: 'India Gate C-Hexagon' },
  { from: 'ig_east', to: 'ig_south', width: 16, type: 'ARTERIAL', name: 'India Gate C-Hexagon' },
  { from: 'ig_south', to: 'ig_west', width: 16, type: 'ARTERIAL', name: 'India Gate C-Hexagon' },
  { from: 'ig_west', to: 'ig_north', width: 16, type: 'ARTERIAL', name: 'India Gate C-Hexagon' },

  // Kartavya Path (East-West Ceremonial Boulevard)
  { from: 'ig_west', to: 'kartavya_mid', width: 20, type: 'ARTERIAL', name: 'Kartavya Path' },
  { from: 'kartavya_mid', to: 'kartavya_west', width: 20, type: 'ARTERIAL', name: 'Kartavya Path' },
  { from: 'kartavya_west', to: 'karol_south', width: 15, type: 'PRIMARY', name: 'Talkatora Road' },

  // Janpath & Connaught Place Outer Circle
  { from: 'kartavya_mid', to: 'janpath_mid', width: 16, type: 'ARTERIAL', name: 'Janpath' },
  { from: 'janpath_mid', to: 'cp_south', width: 16, type: 'ARTERIAL', name: 'Janpath' },
  { from: 'cp_south', to: 'cp_east', width: 16, type: 'ARTERIAL', name: 'Connaught Circus' },
  { from: 'cp_east', to: 'cp_north', width: 16, type: 'ARTERIAL', name: 'Connaught Circus' },
  { from: 'cp_north', to: 'cp_west', width: 16, type: 'ARTERIAL', name: 'Connaught Circus' },
  { from: 'cp_west', to: 'cp_south', width: 16, type: 'ARTERIAL', name: 'Connaught Circus' },

  // Barakhamba Road / Tilak Marg / Parliament Street
  { from: 'ig_north', to: 'cp_east', width: 16, type: 'ARTERIAL', name: 'Kasturba Gandhi Marg' },
  { from: 'cp_west', to: 'karol_bagh', width: 15, type: 'ARTERIAL', name: 'Panchkuian Marg' },
  { from: 'karol_south', to: 'karol_bagh', width: 14, type: 'PRIMARY', name: 'Mandir Marg' },
  { from: 'karol_bagh', to: 'karol_north', width: 13, type: 'PRIMARY', name: 'Desh Bandhu Gupta Road' },
  { from: 'karol_north', to: 'ndls_south', width: 12, type: 'BAZAAR', name: 'Paharganj Main Bazaar' },

  // Chelmsford Road -> NDLS -> Ajmeri Gate -> Chandni Chowk -> Red Fort
  { from: 'cp_north', to: 'ndls_south', width: 15, type: 'ARTERIAL', name: 'Chelmsford Road (NDLS)' },
  { from: 'ndls_south', to: 'ajmeri_gate', width: 14, type: 'PRIMARY', name: 'Ajmeri Gate Road' },
  { from: 'ajmeri_gate', to: 'chandni_west', width: 11, type: 'BAZAAR', name: 'Chawri Bazar Road' },
  { from: 'chandni_west', to: 'chandni_center', width: 10, type: 'BAZAAR', name: 'Chandni Chowk Marg' },
  { from: 'chandni_center', to: 'red_fort_gate', width: 12, type: 'BAZAAR', name: 'Chandni Chowk — Lal Qila' },
  { from: 'chandni_center', to: 'jama_west', width: 10, type: 'BAZAAR', name: 'Jama Masjid Bazaar Lane' },
  { from: 'jama_west', to: 'ndls_south', width: 12, type: 'PRIMARY', name: 'Asaf Ali Road' },

  // Ring Road / Netaji Subhash Marg / ITO Corridor
  { from: 'red_fort_gate', to: 'ito_north', width: 18, type: 'ARTERIAL', name: 'Netaji Subhash Marg' },
  { from: 'ito_north', to: 'ito_junction', width: 18, type: 'ARTERIAL', name: 'Bahadur Shah Zafar Marg' },
  { from: 'cp_east', to: 'ito_junction', width: 16, type: 'ARTERIAL', name: 'Barakhamba — ITO Road' },
  { from: 'ito_junction', to: 'yamuna_west', width: 18, type: 'ARTERIAL', name: 'Tilak Marg — Ring Road' },
  { from: 'ig_east', to: 'yamuna_west', width: 18, type: 'ARTERIAL', name: 'Bhairon Marg' },

  // Yamuna Bridge -> Akshardham (NH-24)
  { from: 'ito_junction', to: 'akshardham_west', width: 18, type: 'ARTERIAL', name: 'Vikas Marg — Yamuna Bridge' },
  { from: 'yamuna_west', to: 'akshardham_west', width: 18, type: 'ARTERIAL', name: 'NH-24 Akshardham Flyover' },
  { from: 'akshardham_west', to: 'akshardham_south', width: 16, type: 'PRIMARY', name: 'Noida Link Road' },
  { from: 'akshardham_south', to: 'nizamuddin', width: 16, type: 'ARTERIAL', name: 'DND — Sarai Kale Khan' },

  // South Delhi Arterials (Mathura Road, Lodhi Road, Aurobindo Marg, Outer Ring Road)
  { from: 'yamuna_west', to: 'nizamuddin', width: 18, type: 'ARTERIAL', name: 'Mathura Road' },
  { from: 'ig_south', to: 'lodhi_road', width: 16, type: 'ARTERIAL', name: 'Zakir Hussain Marg' },
  { from: 'lodhi_road', to: 'nizamuddin', width: 16, type: 'ARTERIAL', name: 'Lodhi Road' },
  { from: 'lodhi_road', to: 'safdarjung', width: 16, type: 'ARTERIAL', name: 'Lodhi — Safdarjung Road' },
  { from: 'kartavya_west', to: 'safdarjung', width: 16, type: 'ARTERIAL', name: 'Tughlak Road' },
  { from: 'nizamuddin', to: 'lotus_gate', width: 18, type: 'ARTERIAL', name: 'Mathura Road — Kalkaji' },
  { from: 'lodhi_road', to: 'south_ext', width: 16, type: 'ARTERIAL', name: 'Bhishma Pitamah Marg' },
  { from: 'safdarjung', to: 'qutub_gate', width: 16, type: 'ARTERIAL', name: 'Sri Aurobindo Marg' },
  { from: 'qutub_gate', to: 'south_ext', width: 18, type: 'ARTERIAL', name: 'Outer Ring Road (South)' },
  { from: 'south_ext', to: 'lotus_gate', width: 18, type: 'ARTERIAL', name: 'Outer Ring Road (Nehru Place)' }
]);

// Elevated Delhi Metro Yellow/Blue Line corridor running above Connaught Place -> NDLS -> Chandni Chowk
export const DELHI_METRO_PATH = Object.freeze([
  { x: -135, z: -240 },
  { x: -135, z: -480 },
  { x: -135, z: -860 },
  { x: -40, z: -1020 },
  { x: 120, z: -1020 }
]);
