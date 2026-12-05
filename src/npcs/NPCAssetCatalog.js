/**
 * Comprehensive Catalog of 13 Authentic Delhi NPC Categories.
 *
 * Defines anatomical proportions, Indian skin-tone variations, age profiles,
 * authentic regional attire, accessories, individualized gait signatures,
 * Hindi/Hinglish voice persona hints (consumed by CHUNK 008), and optional
 * external GLB overrides with verified commercial/open-source licensing metadata.
 */

export const INDIAN_SKIN_PALETTES = Object.freeze([
  '#c69874', // Light-warm North Indian wheatish
  '#b88964', // Medium wheatish
  '#a97a55', // Warm golden-tan
  '#976947', // Medium-deep bronze
  '#825638', // Deep brown
  '#6d452c'  // Rich dark brown
]);

export const SAREE_COLOR_PALETTES = Object.freeze([
  { primary: '#9c2532', border: '#d4a63a', blouse: '#781b25' }, // Crimson & gold zari
  { primary: '#1e5e5a', border: '#d9b24c', blouse: '#14423f' }, // Peacock teal
  { primary: '#b85c24', border: '#e3c059', blouse: '#8a4116' }, // Marigold saffron
  { primary: '#3b3270', border: '#d6b656', blouse: '#27204d' }, // Royal indigo
  { primary: '#7a2c5c', border: '#dfb85c', blouse: '#571c40' }, // Deep magenta
  { primary: '#2d6642', border: '#d9b348', blouse: '#1e472d' }  // Emerald green
]);

export const KURTA_COLOR_PALETTES = Object.freeze([
  { top: '#e2dcd0', bottom: '#d4cec2' }, // Off-white cotton kurta-pajama
  { top: '#c48d3b', bottom: '#e0d9cc' }, // Mustard kurta
  { top: '#4a6b82', bottom: '#2c333b' }, // Slate blue kurta & dark trousers
  { top: '#8c3d35', bottom: '#d8d2c6' }, // Brick maroon kurta
  { top: '#5e7355', bottom: '#33363b' }, // Olive cotton kurta
  { top: '#b8b2a6', bottom: '#292e36' }  // Linen grey kurta
]);

export const CASUAL_SHIRT_PALETTES = Object.freeze([
  { top: '#cad6e0', bottom: '#27303b' }, // Formal pale blue office shirt
  { top: '#e4e2dc', bottom: '#22262b' }, // Crisp white corporate shirt
  { top: '#3c526b', bottom: '#2c2f33' }, // Navy polo
  { top: '#783c3c', bottom: '#2b2d32' }, // Muted burgundy casual shirt
  { top: '#536857', bottom: '#3b3730' }, // Olive shirt + khaki chinos
  { top: '#8c7456', bottom: '#232830' }  // Sand cotton shirt + indigo jeans
]);

export const INDIAN_NAMES = Object.freeze({
  male: [
    'राजेश शर्मा', 'अमित वर्मा', 'संदीप गुप्ता', 'विकास यादव', 'मनोज तिवारी',
    'दीपक कुमार', 'रोहित मेहता', 'प्रदीप सिंह', 'सुरेश अग्रवाल', 'अजय चौहान',
    'नितिन भाटिया', 'मोहम्मद इरफ़ान', 'हरप्रीत सिंह', 'पंकज मिश्रा', 'अरुण जोशी'
  ],
  female: [
    'पूजा शर्मा', 'सुनीता देवी', 'नेहा गुप्ता', 'अंजलि वर्मा', 'प्रिया सिंह',
    'रेखा अग्रवाल', 'कविता यादव', 'मीनाक्षी जोशी', 'शालिनी मेहता', 'फातिमा खान',
    'सिमरन कौर', 'आरती मिश्रा', 'नीलम भाटिया', 'दीपा चौहान', 'ऋतु त्यागी'
  ],
  elderlyMale: ['रमेश चंद जी', 'ओम प्रकाश जी', 'हरि नारायण जी', 'बलदेव सिंह जी', 'अशोक नाथ जी'],
  elderlyFemale: ['कमला देवी जी', 'शांति देवी जी', 'सावित्री जी', 'उर्मिला जी', 'पुष्पा जी'],
  child: ['आर्यन', 'अनन्या', 'कबीर', 'दिव्या', 'रोहन', 'पीहू']
});

/**
 * All 13 Mandatory Indian NPC Categories with distinct visual, anatomical,
 * behavioral, and external asset metadata.
 */
export const NPC_CATEGORIES = Object.freeze({
  MALE_PEDESTRIAN: {
    id: 'MALE_PEDESTRIAN',
    label: 'Male Pedestrian',
    gender: 'male',
    ageGroup: 'adult',
    heightRange: [1.66, 1.82],
    buildRange: [0.88, 1.15],
    attirePool: ['CASUAL_SHIRT', 'KURTA_PAJAMA', 'OFFICE_FORMAL'],
    accessories: ['office_bag', 'mobile_phone', 'glasses', 'none'],
    walkSpeedRange: [1.18, 1.48],
    gaitStyle: 'BRISK',
    canHailAuto: true,
    voiceStyle: 'normal_male',
    spawnWeight: 14,
    externalGLBKey: 'npcMalePedestrian'
  },

  FEMALE_PEDESTRIAN: {
    id: 'FEMALE_PEDESTRIAN',
    label: 'Female Pedestrian',
    gender: 'female',
    ageGroup: 'adult',
    heightRange: [1.54, 1.68],
    buildRange: [0.84, 1.06],
    attirePool: ['SAREE', 'SALWAR_KAMEEZ', 'MODERN_KURTI'],
    accessories: ['handbag', 'dupatta', 'shopping_bag', 'none'],
    walkSpeedRange: [1.08, 1.34],
    gaitStyle: 'STEADY',
    canHailAuto: true,
    voiceStyle: 'normal_female',
    spawnWeight: 13,
    externalGLBKey: 'npcFemalePedestrian'
  },

  CHILD: {
    id: 'CHILD',
    label: 'School Child',
    gender: 'mixed',
    ageGroup: 'child',
    heightRange: [1.18, 1.38],
    buildRange: [0.76, 0.88],
    attirePool: ['SCHOOL_UNIFORM', 'CASUAL_KID'],
    accessories: ['school_backpack'],
    walkSpeedRange: [1.15, 1.45],
    gaitStyle: 'ENERGETIC',
    canHailAuto: false,
    voiceStyle: 'youth',
    spawnWeight: 6,
    externalGLBKey: 'npcChild'
  },

  ELDERLY: {
    id: 'ELDERLY',
    label: 'Elderly Resident',
    gender: 'mixed',
    ageGroup: 'elderly',
    heightRange: [1.54, 1.72],
    buildRange: [0.86, 1.04],
    attirePool: ['ELDERLY_KURTA', 'ELDERLY_SAREE'],
    accessories: ['walking_cane', 'glasses', 'shawl'],
    walkSpeedRange: [0.72, 0.94],
    gaitStyle: 'ELDERLY_STOOP',
    canHailAuto: true,
    voiceStyle: 'elderly',
    spawnWeight: 7,
    externalGLBKey: 'npcElderly'
  },

  AUTO_DRIVER: {
    id: 'AUTO_DRIVER',
    label: 'Delhi Auto Driver',
    gender: 'male',
    ageGroup: 'adult',
    heightRange: [1.64, 1.78],
    buildRange: [0.90, 1.12],
    attirePool: ['KHAKI_AUTO_UNIFORM'],
    accessories: ['neck_gamcha', 'none'],
    walkSpeedRange: [1.10, 1.32],
    gaitStyle: 'CASUAL',
    canHailAuto: false,
    voiceStyle: 'rough_male',
    spawnWeight: 5,
    externalGLBKey: 'npcAutoDriver'
  },

  TAXI_DRIVER: {
    id: 'TAXI_DRIVER',
    label: 'Delhi Taxi / Cab Driver',
    gender: 'male',
    ageGroup: 'adult',
    heightRange: [1.66, 1.80],
    buildRange: [0.94, 1.18],
    attirePool: ['WHITE_TAXI_UNIFORM'],
    accessories: ['sunglasses', 'mobile_phone', 'none'],
    walkSpeedRange: [1.12, 1.35],
    gaitStyle: 'CASUAL',
    canHailAuto: false,
    voiceStyle: 'normal_male',
    spawnWeight: 4,
    externalGLBKey: 'npcTaxiDriver'
  },

  PASSENGER: {
    id: 'PASSENGER',
    label: 'Commuter Passenger',
    gender: 'mixed',
    ageGroup: 'adult',
    heightRange: [1.56, 1.80],
    buildRange: [0.85, 1.12],
    attirePool: ['OFFICE_FORMAL', 'SALWAR_KAMEEZ', 'SAREE', 'CASUAL_SHIRT'],
    accessories: ['office_bag', 'trolley_bag', 'handbag', 'shopping_bag'],
    walkSpeedRange: [1.14, 1.42],
    gaitStyle: 'BRISK',
    canHailAuto: true,
    voiceStyle: 'commuter',
    spawnWeight: 16,
    externalGLBKey: 'npcPassenger'
  },

  STREET_VENDOR: {
    id: 'STREET_VENDOR',
    label: 'Delhi Street Vendor',
    gender: 'male',
    ageGroup: 'adult',
    heightRange: [1.62, 1.76],
    buildRange: [0.88, 1.14],
    attirePool: ['VENDOR_KURTA', 'CASUAL_SHIRT'],
    accessories: ['neck_gamcha', 'head_cloth'],
    walkSpeedRange: [0.90, 1.12],
    gaitStyle: 'CASUAL',
    canHailAuto: false,
    voiceStyle: 'vendor_loud',
    spawnWeight: 7,
    externalGLBKey: 'npcStreetVendor'
  },

  SHOPKEEPER: {
    id: 'SHOPKEEPER',
    label: 'Bazaar Shopkeeper',
    gender: 'male',
    ageGroup: 'adult',
    heightRange: [1.64, 1.78],
    buildRange: [1.00, 1.24],
    attirePool: ['KURTA_PAJAMA', 'CASUAL_SHIRT'],
    accessories: ['glasses', 'mobile_phone'],
    walkSpeedRange: [0.95, 1.15],
    gaitStyle: 'STEADY',
    canHailAuto: false,
    voiceStyle: 'merchant',
    spawnWeight: 6,
    externalGLBKey: 'npcShopkeeper'
  },

  TRAFFIC_POLICE: {
    id: 'TRAFFIC_POLICE',
    label: 'Delhi Traffic Police Constable',
    gender: 'male',
    ageGroup: 'adult',
    heightRange: [1.72, 1.84],
    buildRange: [0.98, 1.16],
    attirePool: ['DELHI_TRAFFIC_POLICE'],
    accessories: ['police_peaked_cap', 'whistle', 'reflective_vest'],
    walkSpeedRange: [1.15, 1.32],
    gaitStyle: 'AUTHORITATIVE',
    canHailAuto: false,
    voiceStyle: 'police_stern',
    spawnWeight: 4,
    externalGLBKey: 'npcTrafficPolice'
  },

  DELIVERY_RIDER: {
    id: 'DELIVERY_RIDER',
    label: 'Food / Quick-Commerce Delivery Rider',
    gender: 'male',
    ageGroup: 'young_adult',
    heightRange: [1.65, 1.79],
    buildRange: [0.86, 1.04],
    attirePool: ['DELIVERY_TUNIC_RED', 'DELIVERY_TUNIC_ORANGE'],
    accessories: ['delivery_backpack', 'rider_helmet'],
    walkSpeedRange: [1.35, 1.62],
    gaitStyle: 'HURRIED',
    canHailAuto: false,
    voiceStyle: 'young_male',
    spawnWeight: 6,
    externalGLBKey: 'npcDeliveryRider'
  },

  BUS_PASSENGER: {
    id: 'BUS_PASSENGER',
    label: 'DTC Bus Stop Commuter',
    gender: 'mixed',
    ageGroup: 'adult',
    heightRange: [1.55, 1.80],
    buildRange: [0.86, 1.12],
    attirePool: ['OFFICE_FORMAL', 'SALWAR_KAMEEZ', 'CASUAL_SHIRT', 'MODERN_KURTI'],
    accessories: ['office_bag', 'handbag', 'mobile_phone'],
    walkSpeedRange: [1.10, 1.36],
    gaitStyle: 'STEADY',
    canHailAuto: true,
    voiceStyle: 'commuter',
    spawnWeight: 7,
    externalGLBKey: 'npcBusPassenger'
  },

  ROADSIDE_WORKER: {
    id: 'ROADSIDE_WORKER',
    label: 'PWD / Metro Roadside Worker',
    gender: 'male',
    ageGroup: 'adult',
    heightRange: [1.62, 1.76],
    buildRange: [0.88, 1.06],
    attirePool: ['WORKER_HIVIS'],
    accessories: ['hard_hat', 'neck_gamcha'],
    walkSpeedRange: [1.00, 1.22],
    gaitStyle: 'HEAVY',
    canHailAuto: false,
    voiceStyle: 'rough_male',
    spawnWeight: 5,
    externalGLBKey: 'npcRoadsideWorker'
  }
});

export const NPC_CATEGORY_LIST = Object.values(NPC_CATEGORIES);

/**
 * Deterministically picks a weighted NPC category or a specific requested one,
 * then generates a unique individual profile (name, age, proportions, skin,
 * attire, hairstyle, facial hair, accessories, and personality traits) so
 * consecutive NPCs never look like clones.
 */
export function generateUniqueNPCProfile(categoryId = null, seedIndex = 1) {
  const rand = (salt) => {
    const x = Math.sin(seedIndex * 127.1 + salt * 311.7) * 43758.5453123;
    return x - Math.floor(x);
  };

  let cat = categoryId ? NPC_CATEGORIES[categoryId] : null;
  if (!cat) {
    const totalW = NPC_CATEGORY_LIST.reduce((acc, c) => acc + c.spawnWeight, 0);
    let pick = rand(1) * totalW;
    cat = NPC_CATEGORY_LIST[0];
    for (const item of NPC_CATEGORY_LIST) {
      pick -= item.spawnWeight;
      if (pick <= 0) {
        cat = item;
        break;
      }
    }
  }

  let gender = cat.gender;
  if (gender === 'mixed') {
    gender = rand(2) < 0.52 ? 'male' : 'female';
  }

  const height =
    cat.heightRange[0] + rand(3) * (cat.heightRange[1] - cat.heightRange[0]);
  const buildScale =
    cat.buildRange[0] + rand(4) * (cat.buildRange[1] - cat.buildRange[0]);
  const walkSpeed =
    cat.walkSpeedRange[0] + rand(5) * (cat.walkSpeedRange[1] - cat.walkSpeedRange[0]);

  // Select culturally authentic attire consistent with gender & role
  let attire = cat.attirePool[Math.floor(rand(6) * cat.attirePool.length)];
  if (cat.id === 'ELDERLY') {
    attire = gender === 'female' ? 'ELDERLY_SAREE' : 'ELDERLY_KURTA';
  } else if (gender === 'female' && (attire === 'CASUAL_SHIRT' || attire === 'OFFICE_FORMAL')) {
    attire = rand(7) < 0.5 ? 'SALWAR_KAMEEZ' : 'MODERN_KURTI';
  } else if (gender === 'male' && (attire === 'SAREE' || attire === 'SALWAR_KAMEEZ' || attire === 'MODERN_KURTI')) {
    attire = rand(7) < 0.55 ? 'OFFICE_FORMAL' : 'CASUAL_SHIRT';
  }

  const skinHex = INDIAN_SKIN_PALETTES[Math.floor(rand(8) * INDIAN_SKIN_PALETTES.length)];
  const accessory = cat.accessories[Math.floor(rand(9) * cat.accessories.length)];

  // Hair & Facial Hair variation
  const isElderly = cat.ageGroup === 'elderly';
  const hairColorHex = isElderly
    ? rand(10) < 0.65 ? '#c4c2be' : '#6e6d6a'
    : rand(10) < 0.82 ? '#181412' : '#2b221c';

  let hairStyle = 'SHORT_MALE';
  if (gender === 'female') {
    hairStyle = isElderly ? 'LOW_BUN' : rand(11) < 0.45 ? 'LOW_BUN' : rand(11) < 0.78 ? 'LONG_BRAID' : 'SHOULDER_WAVE';
  } else if (cat.ageGroup === 'child') {
    hairStyle = 'SHORT_NEAT';
  } else if (rand(11) < 0.12 && cat.id !== 'TRAFFIC_POLICE' && cat.id !== 'DELIVERY_RIDER') {
    hairStyle = 'SIKH_TURBAN';
  } else if (isElderly && rand(11) < 0.45) {
    hairStyle = 'RECEDING_SHORT';
  } else {
    hairStyle = rand(12) < 0.5 ? 'SHORT_MALE' : 'SIDE_PART';
  }

  let facialHair = 'NONE';
  if (gender === 'male' && cat.ageGroup !== 'child') {
    const fhRoll = rand(13);
    if (hairStyle === 'SIKH_TURBAN') facialHair = 'FULL_BEARD';
    else if (cat.id === 'TRAFFIC_POLICE') facialHair = fhRoll < 0.75 ? 'MOUSTACHE' : 'NONE';
    else if (fhRoll < 0.36) facialHair = 'MOUSTACHE';
    else if (fhRoll < 0.64) facialHair = 'STUBBLE';
    else if (fhRoll < 0.80) facialHair = 'FULL_BEARD';
  }

  const hasBindi = gender === 'female' && cat.ageGroup !== 'child' && rand(14) < 0.62;
  const hasGlasses =
    accessory === 'glasses' || (isElderly && rand(15) < 0.55) || (attire === 'OFFICE_FORMAL' && rand(15) < 0.32);

  // Pick realistic Indian name
  let namePool = gender === 'female' ? INDIAN_NAMES.female : INDIAN_NAMES.male;
  if (cat.ageGroup === 'child') namePool = INDIAN_NAMES.child;
  else if (isElderly) namePool = gender === 'female' ? INDIAN_NAMES.elderlyFemale : INDIAN_NAMES.elderlyMale;
  const name = namePool[Math.floor(rand(16) * namePool.length)];

  // Personality traits governing bargaining aggressiveness & reaction sensitivity
  const patience = 0.35 + rand(17) * 0.65; // 0.35 = short-tempered Delhi commuter, 1.0 = calm
  const bargainToughness = 0.25 + rand(18) * 0.75;

  // Color palette selection for clothing
  let colors;
  if (attire === 'SAREE' || attire === 'ELDERLY_SAREE') {
    colors = SAREE_COLOR_PALETTES[Math.floor(rand(19) * SAREE_COLOR_PALETTES.length)];
  } else if (attire === 'KURTA_PAJAMA' || attire === 'ELDERLY_KURTA' || attire === 'VENDOR_KURTA') {
    colors = KURTA_COLOR_PALETTES[Math.floor(rand(19) * KURTA_COLOR_PALETTES.length)];
  } else if (attire === 'SALWAR_KAMEEZ' || attire === 'MODERN_KURTI') {
    const sp = SAREE_COLOR_PALETTES[Math.floor(rand(19) * SAREE_COLOR_PALETTES.length)];
    colors = { top: sp.primary, bottom: '#d8d2c6', dupatta: sp.border };
  } else if (attire === 'DELHI_TRAFFIC_POLICE') {
    colors = { top: '#e7eaee', bottom: '#1e2c44', vest: '#c7d92e' };
  } else if (attire === 'KHAKI_AUTO_UNIFORM') {
    colors = { top: '#9c865b', bottom: '#786644' };
  } else if (attire === 'WHITE_TAXI_UNIFORM') {
    colors = { top: '#e4e6e8', bottom: '#272c33' };
  } else if (attire === 'DELIVERY_TUNIC_RED') {
    colors = { top: '#b8292f', bottom: '#22262b', pack: '#c4272d' };
  } else if (attire === 'DELIVERY_TUNIC_ORANGE') {
    colors = { top: '#d1651d', bottom: '#24272c', pack: '#d9691e' };
  } else if (attire === 'WORKER_HIVIS') {
    colors = { top: '#c46c22', bottom: '#3a3733', vest: '#cbe028' };
  } else if (attire === 'SCHOOL_UNIFORM') {
    colors = { top: '#e6ebf0', bottom: '#263854', pack: '#2b578a' };
  } else {
    colors = CASUAL_SHIRT_PALETTES[Math.floor(rand(19) * CASUAL_SHIRT_PALETTES.length)];
  }

  return {
    id: `npc_${cat.id.toLowerCase()}_${seedIndex}`,
    seed: seedIndex,
    category: cat.id,
    categoryMeta: cat,
    name,
    gender,
    ageGroup: cat.ageGroup,
    height,
    buildScale,
    walkSpeed,
    gaitStyle: cat.gaitStyle,
    canHailAuto: cat.canHailAuto,
    skinHex,
    hairColorHex,
    hairStyle,
    facialHair,
    hasBindi,
    hasGlasses,
    attire,
    colors,
    accessory,
    patience,
    bargainToughness,
    turbanHex: ['#8c2323', '#1c4178', '#c97e1c', '#205734'][Math.floor(rand(20) * 4)]
  };
}
