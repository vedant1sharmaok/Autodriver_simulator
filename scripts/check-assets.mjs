/**
 * Project Integrity, Mandatory Hindi Dialogue & External Asset Audit CLI.
 *
 * Verifies:
 *  1. Every required modular source file across CHUNKs 001–014 exists on disk.
 *  2. All 20 mandatory Devanagari passenger dialogues (including verbatim
 *     "घिन हमें भी आती है आपसे।") exist intact in `src/dialogue/HindiDialogueLibrary.js`.
 *  3. Reports which optional studio drop-in assets (Blender GLBs, 4-angle driver
 *     reference JPGs, Poly Haven PBR textures, Delhi OSM GeoJSON cache, Piper Hindi
 *     MP3 voice packs) are installed vs using high-detail runtime builders.
 *
 * Usage: npm run check:assets
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();

const REQUIRED_SOURCE_FILES = [
  'index.html',
  'package.json',
  'vite.config.js',
  'DEVELOPMENT_TRACKER.md',
  'src/styles/main.css',
  'src/main.js',
  'src/core/Config.js',
  'src/core/EventBus.js',
  'src/core/StateStore.js',
  'src/core/AssetManifest.js',
  'src/core/AssetManager.js',
  'src/engine/ProceduralPBRTextures.js',
  'src/engine/Renderer.js',
  'src/engine/EnvironmentSystem.js',
  'src/engine/CameraRig.js',
  'src/engine/GameEngine.js',
  'src/characters/FaceProjectionMapper.js',
  'src/characters/DriverBuilder.js',
  'src/characters/DriverAnimator.js',
  'src/characters/FaceStudioModal.js',
  'src/vehicles/AutoRickshawModel.js',
  'src/vehicles/TrafficVehicleModels.js',
  'src/physics/PhysicsWorld.js',
  'src/physics/VehiclePhysics.js',
  'src/physics/DamageSystem.js',
  'src/physics/CollisionHandler.js',
  'src/world/DelhiGeoData.js',
  'src/world/RoadNetwork.js',
  'src/world/LandmarkBuilder.js',
  'src/world/WorldStreamer.js',
  'src/npcs/NPCAssetCatalog.js',
  'src/npcs/IndianNPCBuilder.js',
  'src/npcs/NPCAnimator.js',
  'src/npcs/NPCAIController.js',
  'src/npcs/NPCManager.js',
  'src/dialogue/HindiDialogueLibrary.js',
  'src/dialogue/HindiVoiceSynthesizer.js',
  'src/dialogue/DialogueEngine.js',
  'src/traffic/TrafficAI.js',
  'src/traffic/TrafficManager.js',
  'src/gameplay/NavigationSystem.js',
  'src/gameplay/SatisfactionEngine.js',
  'src/gameplay/MissionManager.js',
  'src/audio/AudioEngine.js',
  'src/audio/VehicleAudio.js',
  'src/audio/DelhiAmbience.js',
  'src/input/InputManager.js',
  'src/ui/MinimapRenderer.js',
  'src/ui/HUDManager.js',
  'src/ui/MenusManager.js',
  'src/optimization/PerformanceManager.js',
  'scripts/fetch-delhi-osm.mjs',
  'scripts/check-assets.mjs',
  'docs/ASSET_PIPELINE.md'
];

const MANDATORY_HINDI_DIALOGUES = [
  'घिन हमें भी आती है आपसे।',
  'घिन हमें भी आती है।',
  'भैया, थोड़ा आराम से चलाओ!',
  'भाई, गलत रास्ते पर जा रहे हो!',
  'सीधा चलो भैया, इधर नहीं जाना है!',
  'आपको गाड़ी चलानी भी आती है?',
  'अरे भाई, सामने देख के चलाओ!',
  'भैया, जल्दी चलो, देर हो रही है!',
  'कितना पैसा लोगे?',
  'मीटर से चलोगे या नहीं?',
  'इतना कौन लेता है भाई?',
  'भैया, यहीं रोक दो!',
  'हमने आपको दूसरा रास्ता बताया था!',
  'जरा गाड़ी संभालकर चलाइए!',
  'क्या कर रहे हो भाई? एक्सीडेंट करवा दोगे!',
  'भाई साहब, रास्ता गलत पकड़ लिया आपने!',
  'अरे! ब्रेक लगाओ!',
  'इतनी तेज गाड़ी क्यों चला रहे हो?',
  'पैसे पूरे ले रहे हो और रास्ता भी गलत ले जा रहे हो!',
  'भैया, आगे ट्रैफिक है, दूसरा रास्ता ले लो!'
];

const OPTIONAL_STUDIO_ASSETS = [
  { label: 'Driver Front Reference Photo', rel: 'public/assets/driver_face/front.jpg' },
  { label: 'Driver Left Reference Photo', rel: 'public/assets/driver_face/left.jpg' },
  { label: 'Driver Right Reference Photo', rel: 'public/assets/driver_face/right.jpg' },
  { label: 'Driver Back Reference Photo', rel: 'public/assets/driver_face/back.jpg' },
  { label: 'Rigged Driver GLB (MPFB2/FaceBuilder)', rel: 'public/assets/models/driver/driver_protagonist.glb' },
  { label: 'Bajaj RE Auto-Rickshaw GLB', rel: 'public/assets/models/vehicles/bajaj_re_cng_delhi.glb' },
  { label: 'Delhi OSM Overpass GeoJSON Cache', rel: 'public/assets/geo/delhi_central_osm.json' },
  { label: 'Poly Haven Asphalt PBR Color', rel: 'public/assets/textures/polyhaven/asphalt_04_diff_1k.jpg' },
  { label: 'Poly Haven Red Sandstone PBR', rel: 'public/assets/textures/polyhaven/red_sandstone_diff_1k.jpg' },
  { label: 'Piper Hindi Voice Sample (mand_01)', rel: 'public/assets/audio/hindi_piper/female_priyamvada/mand_01_ghin_aapse.mp3' }
];

async function exists(relPath) {
  try {
    await fs.access(path.join(ROOT, relPath));
    return true;
  } catch {
    return false;
  }
}

async function main() {
  console.log('\n=== DELHI AUTO SIMULATOR — PROJECT & ASSET QA AUDIT ===\n');

  // 1. Verify required source modules
  const missingSources = [];
  for (const rel of REQUIRED_SOURCE_FILES) {
    if (!(await exists(rel))) {
      missingSources.push(rel);
    }
  }

  console.log(
    `[1/3] Core Modular Source Files: ${REQUIRED_SOURCE_FILES.length - missingSources.length}/${REQUIRED_SOURCE_FILES.length} present`
  );
  if (missingSources.length > 0) {
    console.error('  MISSING FILES:');
    for (const m of missingSources) console.error(`   - ${m}`);
  }

  // 2. Verify all 20 mandatory Devanagari dialogues verbatim
  let missingDialogues = [];
  const dialoguePath = path.join(ROOT, 'src/dialogue/HindiDialogueLibrary.js');
  try {
    const content = await fs.readFile(dialoguePath, 'utf8');
    missingDialogues = MANDATORY_HINDI_DIALOGUES.filter((line) => !content.includes(line));
    console.log(
      `[2/3] Mandatory Hindi Devanagari Dialogues: ${
        MANDATORY_HINDI_DIALOGUES.length - missingDialogues.length
      }/${MANDATORY_HINDI_DIALOGUES.length} exact matches`
    );
    if (missingDialogues.length > 0) {
      console.error('  MISSING DIALOGUE LINES:');
      for (const line of missingDialogues) console.error(`   - ${line}`);
    }
  } catch (err) {
    console.error(`[2/3] Could not read HindiDialogueLibrary.js: ${err.message}`);
    missingDialogues = MANDATORY_HINDI_DIALOGUES;
  }

  // 3. Report optional external drop-in assets
  console.log('[3/3] Optional Studio Drop-In Assets (runtime sculpted fallbacks active when absent):');
  let installedCount = 0;
  for (const item of OPTIONAL_STUDIO_ASSETS) {
    const ok = await exists(item.rel);
    if (ok) installedCount += 1;
    console.log(`   [${ok ? 'LOADED  ' : 'FALLBACK'}] ${item.label} (${item.rel})`);
  }

  console.log(`\nOptional assets installed: ${installedCount}/${OPTIONAL_STUDIO_ASSETS.length}`);

  if (missingSources.length > 0 || missingDialogues.length > 0) {
    console.error('\nQA AUDIT FAILED: Resolve missing source files or dialogues above.\n');
    process.exitCode = 1;
  } else {
    console.log('\nQA AUDIT PASSED: All core modules and all 20 mandatory Hindi dialogues verified.\n');
  }
}

main().catch((err) => {
  console.error('[check-assets] Fatal error:', err);
  process.exitCode = 1;
});
