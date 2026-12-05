import * as THREE from 'three';
import {
  DELHI_DISTRICTS,
  DELHI_ROAD_NODES,
  DELHI_ROAD_EDGES,
  DELHI_METRO_PATH
} from './DelhiGeoData.js';
import { EVENTS } from '../core/EventBus.js';

/**
 * Real Delhi Road Network Builder, Traffic Signal Controller & A* Pathfinding Graph.
 *
 * Constructs:
 *  - Physically based bitumen asphalt roads with lane markings, footpaths,
 *    raised yellow-black Delhi median dividers, zebra crossings & junction aprons
 *  - Live 3-color Delhi traffic signal gantries (consumed by TrafficAI in CHUNK 009)
 *  - Streetlights with night warm-sodium emissive bulbs
 *  - Elevated Delhi Metro concrete viaduct with piers & moving Metro train
 *  - Drivable Barapullah / Akshardham arterial flyover ramp with Rapier3D physics
 *  - A* shortest-route graph & nearest-road spatial queries for Missions & Traffic
 */
export class RoadNetwork {
  constructor({ scene, physicsWorld, pbrTextures, environment, assetManager, eventBus }) {
    this.scene = scene;
    this.physics = physicsWorld;
    this.pbrTextures = pbrTextures;
    this.environment = environment;
    this.assetManager = assetManager;
    this.eventBus = eventBus;

    this.root = new THREE.Group();
    this.root.name = 'DelhiRoadNetwork';
    this.scene.add(this.root);

    /** @type {Map<string, any>} */
    this.nodes = new Map();
    /** @type {Array<any>} */
    this.edges = [];
    /** @type {Map<string, Array<{ to: string, edge: any, cost: number }>>} */
    this.adjacency = new Map();

    // Live traffic signal state machine (Phase cycles NS green -> yellow -> EW green -> yellow)
    this.signalClock = 0;
    this.signalCycleSec = 26;
    this.signalMeshes = []; // { nodeId, axis: 'NS'|'EW', redMat, yellowMat, greenMat }

    // Streetlight night bulbs
    this.streetLampBulbMat = null;

    // Animated Delhi Metro elevated train
    this.metroTrainGroup = null;
    this.metroCurve = null;
    this.metroProgress = 0;

    this._lastDistrictId = null;
    this._districtCheckTimer = 0;
    this._geometries = [];
    this._materials = [];
    this._textures = [];
    this._colliders = [];

    this._buildGraphData();
    this._buildMaterials();
    this._buildRoadMeshes();
    this._buildTrafficSignals();
    this._buildDelhiMetroViaduct();
    this._buildArterialFlyover();
  }

  _trackG(g) {
    this._geometries.push(g);
    return g;
  }

  _trackM(m) {
    this._materials.push(m);
    return m;
  }

  _trackT(t) {
    this._textures.push(t);
    return t;
  }

  _buildGraphData() {
    for (const n of DELHI_ROAD_NODES) {
      this.nodes.set(n.id, { ...n });
      this.adjacency.set(n.id, []);
    }

    for (let i = 0; i < DELHI_ROAD_EDGES.length; i++) {
      const e = DELHI_ROAD_EDGES[i];
      const a = this.nodes.get(e.from);
      const b = this.nodes.get(e.to);
      if (!a || !b) continue;

      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      const edgeObj = {
        id: `edge_${i}`,
        ...e,
        ax: a.x,
        az: a.z,
        bx: b.x,
        bz: b.z,
        length,
        dirX: dx / length,
        dirZ: dz / length,
        yaw: Math.atan2(dx, dz)
      };

      this.edges.push(edgeObj);
      this.adjacency.get(e.from).push({ to: e.to, edge: edgeObj, cost: length });
      this.adjacency.get(e.to).push({ to: e.from, edge: edgeObj, cost: length });
    }
  }

  _createRoadMarkingTexture(edgeType) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    const ctx = c.getContext('2d');

    // Transparent base (we composite road lines cleanly onto asphalt or bake full strip)
    ctx.fillStyle = '#313337';
    ctx.fillRect(0, 0, 256, 512);

    // Subtle aggregate variation
    for (let i = 0; i < 1600; i++) {
      const x = ((i * 73) % 256);
      const y = ((i * 197) % 512);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(10,10,12,0.06)';
      ctx.fillRect(x, y, 2, 3);
    }

    // Road shoulders & yellow-white curb edges
    ctx.fillStyle = 'rgba(230, 224, 210, 0.78)';
    ctx.fillRect(10, 0, 5, 512);
    ctx.fillRect(241, 0, 5, 512);

    if (edgeType === 'ARTERIAL') {
      // Double yellow center line & dashed lane dividers
      ctx.fillStyle = '#d6a42b';
      ctx.fillRect(122, 0, 4, 512);
      ctx.fillRect(130, 0, 4, 512);

      ctx.fillStyle = 'rgba(236, 236, 230, 0.72)';
      for (let y = 16; y < 512; y += 64) {
        ctx.fillRect(66, y, 4, 34);
        ctx.fillRect(186, y, 4, 34);
      }
    } else if (edgeType === 'PRIMARY') {
      // Dashed white center divider
      ctx.fillStyle = 'rgba(235, 235, 228, 0.76)';
      for (let y = 12; y < 512; y += 56) {
        ctx.fillRect(126, y, 5, 30);
      }
    } else {
      // Narrow Old Delhi bazaar asphalt with dusty edges & faded center line
      const dustL = ctx.createLinearGradient(0, 0, 38, 0);
      dustL.addColorStop(0, 'rgba(130, 114, 92, 0.45)');
      dustL.addColorStop(1, 'rgba(130, 114, 92, 0)');
      ctx.fillStyle = dustL;
      ctx.fillRect(0, 0, 38, 512);

      const dustR = ctx.createLinearGradient(256, 0, 218, 0);
      dustR.addColorStop(0, 'rgba(130, 114, 92, 0.45)');
      dustR.addColorStop(1, 'rgba(130, 114, 92, 0)');
      ctx.fillStyle = dustR;
      ctx.fillRect(218, 0, 38, 512);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return this._trackT(tex);
  }

  _createKerbDividerTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');
    for (let x = 0; x < 256; x += 64) {
      ctx.fillStyle = (x / 64) % 2 === 0 ? '#d8a621' : '#1b1d20';
      ctx.fillRect(x, 0, 64, 64);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return this._trackT(tex);
  }

  _buildMaterials() {
    const baseAsphalt = this.pbrTextures.getAsphaltSet(1, 1);
    const footpathSet = this.pbrTextures.getFootpathSet(1, 6);

    // Ground Delhi terrain base plane (muted warm soil/grass/urban concrete apron)
    const groundMat = this._trackM(
      new THREE.MeshStandardMaterial({
        color: 0x676355,
        roughness: 0.94,
        metalness: 0.02
      })
    );
    const groundMesh = new THREE.Mesh(this._trackG(new THREE.PlaneGeometry(5400, 5400)), groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = -0.02;
    groundMesh.receiveShadow = true;
    groundMesh.name = 'DelhiBaseTerrain';
    this.root.add(groundMesh);

    // Road materials per hierarchy (all registered for Monsoon wet specular reflections)
    this.roadMats = {};
    for (const type of ['ARTERIAL', 'PRIMARY', 'BAZAAR']) {
      const m = this._trackM(
        new THREE.MeshStandardMaterial({
          map: this._createRoadMarkingTexture(type),
          roughnessMap: baseAsphalt.roughnessMap || null,
          bumpMap: baseAsphalt.bumpMap || null,
          bumpScale: 0.025,
          roughness: 0.86,
          metalness: 0.05
        })
      );
      this.environment.registerWettableRoadMaterial(m);
      this.roadMats[type] = m;
    }

    this.junctionMat = this._trackM(
      new THREE.MeshStandardMaterial({
        map: baseAsphalt.map,
        roughnessMap: baseAsphalt.roughnessMap || null,
        roughness: 0.88,
        metalness: 0.04
      })
    );
    this.environment.registerWettableRoadMaterial(this.junctionMat);

    this.footpathMat = this._trackM(
      new THREE.MeshStandardMaterial({
        map: footpathSet.map,
        bumpMap: footpathSet.bumpMap || null,
        bumpScale: 0.02,
        roughness: 0.90,
        metalness: 0.02
      })
    );

    this.dividerMat = this._trackM(
      new THREE.MeshStandardMaterial({
        map: this._createKerbDividerTexture(),
        roughness: 0.82,
        metalness: 0.05
      })
    );

    this.zebraMat = this._trackM(
      new THREE.MeshStandardMaterial({
        color: 0xe4e2d8,
        roughness: 0.85,
        metalness: 0.02
      })
    );

    this.poleMat = this._trackM(
      new THREE.MeshStandardMaterial({
        color: 0x3b4147,
        roughness: 0.55,
        metalness: 0.72
      })
    );

    this.streetLampBulbMat = this._trackM(
      new THREE.MeshStandardMaterial({
        color: 0xffdf9e,
        emissive: 0xffb347,
        emissiveIntensity: 0.15,
        roughness: 0.2
      })
    );
  }

  _buildRoadMeshes() {
    const zebraGeom = this._trackG(new THREE.PlaneGeometry(0.55, 2.8));
    zebraGeom.rotateX(-Math.PI / 2);

    const lampPoleGeom = this._trackG(new THREE.CylinderGeometry(0.08, 0.12, 7.6, 8));
    const lampArmGeom = this._trackG(new THREE.BoxGeometry(1.6, 0.09, 0.09));
    const lampBulbGeom = this._trackG(new THREE.BoxGeometry(0.42, 0.10, 0.20));

    // Pre-collect instanced streetlight transforms for minimal draw calls
    const poleMatrices = [];
    const armMatrices = [];
    const bulbMatrices = [];
    const dummy = new THREE.Object3D();

    // 1. Road strips, footpaths, raised medians & zebra crossings
    for (const edge of this.edges) {
      const cx = (edge.ax + edge.bx) * 0.5;
      const cz = (edge.az + edge.bz) * 0.5;

      // Clone texture repeat per road length for crisp consistent lane dashes
      const mat = this.roadMats[edge.type].clone();
      mat.map = this.roadMats[edge.type].map.clone();
      mat.map.repeat.set(1, Math.max(1, Math.round(edge.length / 26)));
      mat.map.needsUpdate = true;
      this._trackM(mat);
      this._trackT(mat.map);
      this.environment.registerWettableRoadMaterial(mat);

      const roadGeom = this._trackG(new THREE.PlaneGeometry(edge.width, edge.length + 2));
      roadGeom.rotateX(-Math.PI / 2);
      const roadMesh = new THREE.Mesh(roadGeom, mat);
      roadMesh.position.set(cx, 0.02, cz);
      roadMesh.rotation.y = edge.yaw;
      roadMesh.receiveShadow = true;
      this.root.add(roadMesh);

      // Raised concrete footpaths on both sides of the road
      const fpWidth = edge.type === 'BAZAAR' ? 2.4 : 3.2;
      const fpOffset = edge.width * 0.5 + fpWidth * 0.5;
      const fpGeom = this._trackG(new THREE.BoxGeometry(fpWidth, 0.14, Math.max(4, edge.length - 18)));
      for (const side of [-1, 1]) {
        const perpX = edge.dirZ * side;
        const perpZ = -edge.dirX * side;
        const fp = new THREE.Mesh(fpGeom, this.footpathMat);
        fp.position.set(cx + perpX * fpOffset, 0.07, cz + perpZ * fpOffset);
        fp.rotation.y = edge.yaw;
        fp.receiveShadow = true;
        this.root.add(fp);
      }

      // Raised Delhi yellow-black road median divider on wide ARTERIAL avenues
      if (edge.type === 'ARTERIAL' && edge.length > 90) {
        const divLen = edge.length - 36;
        const divGeom = this._trackG(new THREE.BoxGeometry(0.68, 0.24, divLen));
        const divMesh = new THREE.Mesh(divGeom, this.dividerMat);
        divMesh.position.set(cx, 0.12, cz);
        divMesh.rotation.y = edge.yaw;
        divMesh.castShadow = true;
        divMesh.receiveShadow = true;
        this.root.add(divMesh);

        // Physics collider so auto-rickshaws can't clip straight through concrete dividers
        const col = this.physics.createStaticBox(cx, 0.12, cz, 0.34, 0.14, divLen * 0.5, {
          yawRad: edge.yaw,
          type: 'road_divider',
          label: 'RoadDivider'
        });
        this._colliders.push(col);
      }

      // Zebra pedestrian crossings near both intersections
      if (edge.length > 48) {
        for (const endOffset of [14, edge.length - 14]) {
          const zx = edge.ax + edge.dirX * endOffset;
          const zz = edge.az + edge.dirZ * endOffset;
          const stripeCount = Math.floor((edge.width - 2.2) / 1.15);
          for (let s = 0; s < stripeCount; s++) {
            const lat = (s - (stripeCount - 1) * 0.5) * 1.15;
            const stripe = new THREE.Mesh(zebraGeom, this.zebraMat);
            stripe.position.set(zx + edge.dirZ * lat, 0.032, zz - edge.dirX * lat);
            stripe.rotation.y = edge.yaw;
            this.root.add(stripe);
          }
        }
      }

      // Streetlights spaced every 48m along road edges
      const lampStep = 48;
      const numLamps = Math.floor((edge.length - 28) / lampStep);
      for (let i = 1; i <= numLamps; i++) {
        const dist = i * lampStep;
        const side = i % 2 === 0 ? 1 : -1;
        const latOff = edge.width * 0.5 + 1.05;
        const lx = edge.ax + edge.dirX * dist + edge.dirZ * side * latOff;
        const lz = edge.az + edge.dirZ * dist - edge.dirX * side * latOff;

        dummy.position.set(lx, 3.8, lz);
        dummy.rotation.set(0, edge.yaw + (side > 0 ? Math.PI : 0), 0);
        dummy.updateMatrix();
        poleMatrices.push(dummy.matrix.clone());

        dummy.position.set(
          lx - edge.dirZ * side * 0.78,
          7.55,
          lz + edge.dirX * side * 0.78
        );
        dummy.rotation.set(0, edge.yaw, 0);
        dummy.updateMatrix();
        armMatrices.push(dummy.matrix.clone());

        dummy.position.set(
          lx - edge.dirZ * side * 1.45,
          7.48,
          lz + edge.dirX * side * 1.45
        );
        dummy.updateMatrix();
        bulbMatrices.push(dummy.matrix.clone());
      }
    }

    // 2. Smooth paved intersection aprons at every road node
    const apronGeom = this._trackG(new THREE.CircleGeometry(13.5, 20));
    apronGeom.rotateX(-Math.PI / 2);
    for (const node of this.nodes.values()) {
      const apron = new THREE.Mesh(apronGeom, this.junctionMat);
      apron.position.set(node.x, 0.024, node.z);
      apron.receiveShadow = true;
      this.root.add(apron);
    }

    // 3. Instanced Streetlights (3 draw calls for the entire city)
    if (poleMatrices.length > 0) {
      const instPoles = new THREE.InstancedMesh(lampPoleGeom, this.poleMat, poleMatrices.length);
      const instArms = new THREE.InstancedMesh(lampArmGeom, this.poleMat, armMatrices.length);
      const instBulbs = new THREE.InstancedMesh(lampBulbGeom, this.streetLampBulbMat, bulbMatrices.length);
      for (let i = 0; i < poleMatrices.length; i++) {
        instPoles.setMatrixAt(i, poleMatrices[i]);
        instArms.setMatrixAt(i, armMatrices[i]);
        instBulbs.setMatrixAt(i, bulbMatrices[i]);
      }
      instPoles.castShadow = false;
      this.root.add(instPoles, instArms, instBulbs);
    }
  }

  /**
   * Builds physical Delhi traffic signal gantries at signalized junctions and
   * links them to the live cycle controller.
   */
  _buildTrafficSignals() {
    const postGeom = this._trackG(new THREE.CylinderGeometry(0.11, 0.14, 5.4, 8));
    const headGeom = this._trackG(new THREE.BoxGeometry(0.42, 1.15, 0.32));
    const lensGeom = this._trackG(new THREE.CircleGeometry(0.11, 12));

    for (const node of this.nodes.values()) {
      if (!node.signal) continue;

      const redMatNS = this._trackM(new THREE.MeshBasicMaterial({ color: 0x3b0c0c }));
      const yelMatNS = this._trackM(new THREE.MeshBasicMaterial({ color: 0x3b2d08 }));
      const grnMatNS = this._trackM(new THREE.MeshBasicMaterial({ color: 0x0c3b1a }));

      const redMatEW = this._trackM(new THREE.MeshBasicMaterial({ color: 0x3b0c0c }));
      const yelMatEW = this._trackM(new THREE.MeshBasicMaterial({ color: 0x3b2d08 }));
      const grnMatEW = this._trackM(new THREE.MeshBasicMaterial({ color: 0x0c3b1a }));

      const cornerSpecs = [
        { ox: 11, oz: 11, rotY: 0, mats: [redMatNS, yelMatNS, grnMatNS] },
        { ox: -11, oz: -11, rotY: Math.PI, mats: [redMatNS, yelMatNS, grnMatNS] },
        { ox: -11, oz: 11, rotY: Math.PI * 0.5, mats: [redMatEW, yelMatEW, grnMatEW] },
        { ox: 11, oz: -11, rotY: -Math.PI * 0.5, mats: [redMatEW, yelMatEW, grnMatEW] }
      ];

      for (const spec of cornerSpecs) {
        const g = new THREE.Group();
        g.position.set(node.x + spec.ox, 0, node.z + spec.oz);
        g.rotation.y = spec.rotY;

        const post = new THREE.Mesh(postGeom, this.poleMat);
        post.position.y = 2.7;
        g.add(post);

        const head = new THREE.Mesh(headGeom, this.poleMat);
        head.position.set(0, 4.9, 0);
        g.add(head);

        const ys = [5.25, 4.9, 4.55];
        for (let i = 0; i < 3; i++) {
          const lens = new THREE.Mesh(lensGeom, spec.mats[i]);
          lens.position.set(0, ys[i], 0.165);
          g.add(lens);
        }
        this.root.add(g);
      }

      this.signalMeshes.push({
        nodeId: node.id,
        ns: { r: redMatNS, y: yelMatNS, g: grnMatNS },
        ew: { r: redMatEW, y: yelMatEW, g: grnMatEW }
      });
    }
  }

  /**
   * Builds the elevated Delhi Metro concrete box-girder viaduct & piers above
   * Connaught Place -> New Delhi Railway Station -> Chandni Chowk, plus a
   * smoothly gliding silver-yellow Delhi Metro train.
   */
  _buildDelhiMetroViaduct() {
    const concreteMat = this._trackM(
      new THREE.MeshStandardMaterial({
        color: 0xb7b4ac,
        roughness: 0.88,
        metalness: 0.05
      })
    );
    const blueAccentMat = this._trackM(
      new THREE.MeshStandardMaterial({
        color: 0x1e5394,
        roughness: 0.48,
        metalness: 0.18
      })
    );

    const pts = DELHI_METRO_PATH.map((p) => new THREE.Vector3(p.x, 10.6, p.z));
    this.metroCurve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.18);

    // Concrete box-girder deck segments
    const deckSteps = 44;
    const girderGeom = this._trackG(new THREE.BoxGeometry(8.8, 1.5, 24));
    const pierGeom = this._trackG(new THREE.CylinderGeometry(0.95, 1.15, 10.2, 12));

    for (let i = 0; i < deckSteps; i++) {
      const t = (i + 0.5) / deckSteps;
      const pos = this.metroCurve.getPointAt(t);
      const tan = this.metroCurve.getTangentAt(t);
      const yaw = Math.atan2(tan.x, tan.z);

      const deck = new THREE.Mesh(girderGeom, concreteMat);
      deck.position.copy(pos);
      deck.rotation.y = yaw;
      deck.castShadow = true;
      deck.receiveShadow = true;
      this.root.add(deck);

      if (i % 2 === 0) {
        const pier = new THREE.Mesh(pierGeom, concreteMat);
        pier.position.set(pos.x, 5.0, pos.z);
        pier.castShadow = true;
        this.root.add(pier);

        const col = this.physics.createStaticBox(pos.x, 5.0, pos.z, 1.1, 5.0, 1.1, {
          type: 'metro_pier',
          label: 'DelhiMetroPier'
        });
        this._colliders.push(col);
      }
    }

    // Articulated 4-Coach Stainless-Steel Delhi Metro Train (Yellow/Blue Line livery)
    this.metroTrainGroup = new THREE.Group();
    const steelMat = this._trackM(
      new THREE.MeshStandardMaterial({ color: 0xd4dae0, roughness: 0.28, metalness: 0.78 })
    );
    const windowMat = this._trackM(
      new THREE.MeshStandardMaterial({ color: 0x162230, roughness: 0.12, metalness: 0.6 })
    );
    const coachGeom = this._trackG(new THREE.BoxGeometry(2.9, 3.1, 14.5));
    const stripeGeom = this._trackG(new THREE.BoxGeometry(2.96, 0.36, 14.55));
    const winBandGeom = this._trackG(new THREE.BoxGeometry(2.95, 0.92, 13.4));

    for (let c = 0; c < 4; c++) {
      const zOff = (c - 1.5) * 15.2;
      const coach = new THREE.Mesh(coachGeom, steelMat);
      coach.position.set(0, 2.35, zOff);
      const stripe = new THREE.Mesh(stripeGeom, blueAccentMat);
      stripe.position.set(0, 1.45, zOff);
      const win = new THREE.Mesh(winBandGeom, windowMat);
      win.position.set(0, 2.65, zOff);
      this.metroTrainGroup.add(coach, stripe, win);
    }
    this.root.add(this.metroTrainGroup);
  }

  /**
   * Builds a drivable elevated arterial flyover along the Bhairon Marg -> Akshardham
   * corridor (x = 560..810, z = -34..-100) with real Rapier3D ramps and guardrails.
   */
  _buildArterialFlyover() {
    const start = new THREE.Vector3(535, 0, -26);
    const end = new THREE.Vector3(815, 0, -104);
    const dir = new THREE.Vector3().subVectors(end, start);
    const totalLen = dir.length();
    const yaw = Math.atan2(dir.x, dir.z);
    const dirN = dir.clone().normalize();
    const perp = new THREE.Vector3(dirN.z, 0, -dirN.x);

    const concreteMat = this._trackM(
      new THREE.MeshStandardMaterial({ color: 0xa9a69d, roughness: 0.88 })
    );
    const roadMat = this.roadMats.ARTERIAL;

    const width = 10.5;
    const peakY = 5.4;
    const rampLen = 58;
    const deckLen = totalLen - rampLen * 2;

    const addDeckSegment = (distStart, distEnd, yStart, yEnd) => {
      const segLen = distEnd - distStart;
      const midDist = (distStart + distEnd) * 0.5;
      const midY = (yStart + yEnd) * 0.5;
      const pitch = Math.atan2(yEnd - yStart, segLen);
      const hypLen = Math.hypot(segLen, yEnd - yStart);

      const cx = start.x + dirN.x * midDist;
      const cz = start.z + dirN.z * midDist;

      const deckGeom = this._trackG(new THREE.BoxGeometry(width, 0.55, hypLen));
      const mesh = new THREE.Mesh(deckGeom, roadMat);
      mesh.position.set(cx, midY - 0.25, cz);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.y = yaw;
      mesh.rotation.x = -pitch;
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      this.root.add(mesh);

      // Build explicit trimesh collider for smooth slanted ramp driving in Rapier3D
      mesh.updateMatrixWorld(true);
      const posAttr = deckGeom.attributes.position;
      const verts = new Float32Array(posAttr.count * 3);
      const v = new THREE.Vector3();
      for (let i = 0; i < posAttr.count; i++) {
        v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
        verts[i * 3] = v.x;
        verts[i * 3 + 1] = v.y;
        verts[i * 3 + 2] = v.z;
      }
      const idx = deckGeom.index
        ? new Uint32Array(deckGeom.index.array)
        : Uint32Array.from({ length: posAttr.count }, (_, k) => k);
      this._colliders.push(this.physics.createStaticTrimesh(verts, idx, { type: 'road', label: 'AkshardhamFlyover' }));

      // Concrete side jersey barriers
      const railGeom = this._trackG(new THREE.BoxGeometry(0.45, 0.92, hypLen));
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(railGeom, concreteMat);
        rail.position.set(
          cx + perp.x * side * (width * 0.5 - 0.22),
          midY + 0.45,
          cz + perp.z * side * (width * 0.5 - 0.22)
        );
        rail.rotation.order = 'YXZ';
        rail.rotation.y = yaw;
        rail.rotation.x = -pitch;
        rail.castShadow = true;
        this.root.add(rail);
      }
    };

    addDeckSegment(0, rampLen, 0.04, peakY);
    addDeckSegment(rampLen, rampLen + deckLen, peakY, peakY);
    addDeckSegment(rampLen + deckLen, totalLen, peakY, 0.04);

    // Support pillars under elevated center deck
    const colGeom = this._trackG(new THREE.CylinderGeometry(0.85, 1.0, peakY, 10));
    for (let d = rampLen + 14; d <= rampLen + deckLen - 14; d += 34) {
      const px = start.x + dirN.x * d;
      const pz = start.z + dirN.z * d;
      const pillar = new THREE.Mesh(colGeom, concreteMat);
      pillar.position.set(px, peakY * 0.5, pz);
      pillar.castShadow = true;
      this.root.add(pillar);
    }
  }

  // ===========================================================================
  // PUBLIC QUERIES (USED BY TRAFFIC AI, MISSIONS, NAVIGATION & MINIMAP)
  // ===========================================================================

  getSignalState(nodeId, axis = 'NS') {
    const phase = this.signalClock % this.signalCycleSec;
    const half = this.signalCycleSec * 0.5;
    if (axis === 'NS') {
      if (phase < half - 2.5) return 'GREEN';
      if (phase < half) return 'YELLOW';
      return 'RED';
    }
    if (phase < half) return 'RED';
    if (phase < this.signalCycleSec - 2.5) return 'GREEN';
    return 'YELLOW';
  }

  getDistrictAt(x, z) {
    let best = DELHI_DISTRICTS[0];
    let bestScore = Infinity;
    for (const d of DELHI_DISTRICTS) {
      const dist = Math.hypot(x - d.center.x, z - d.center.z) / d.radius;
      if (dist < bestScore) {
        bestScore = dist;
        best = d;
      }
    }
    return best;
  }

  /**
   * Finds the closest point & road tangent on any Delhi road edge.
   */
  getNearestRoadPoint(x, z) {
    let bestDistSq = Infinity;
    let best = null;

    for (const e of this.edges) {
      const vx = e.bx - e.ax;
      const vz = e.bz - e.az;
      const lenSq = vx * vx + vz * vz;
      const t = THREE.MathUtils.clamp(((x - e.ax) * vx + (z - e.az) * vz) / lenSq, 0, 1);
      const px = e.ax + vx * t;
      const pz = e.az + vz * t;
      const dSq = (x - px) ** 2 + (z - pz) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = {
          x: px,
          z: pz,
          dist: Math.sqrt(dSq),
          edge: e,
          t,
          tangentX: e.dirX,
          tangentZ: e.dirZ
        };
      }
    }
    return best;
  }

  getNearestNodeId(x, z) {
    let bestId = 'ig_south';
    let bestSq = Infinity;
    for (const n of this.nodes.values()) {
      const dSq = (x - n.x) ** 2 + (z - n.z) ** 2;
      if (dSq < bestSq) {
        bestSq = dSq;
        bestId = n.id;
      }
    }
    return bestId;
  }

  /**
   * A* Shortest-Path Router across the real Delhi road graph.
   */
  findShortestPath(startPos, endPos) {
    const startId = this.getNearestNodeId(startPos.x, startPos.z);
    const goalId = this.getNearestNodeId(endPos.x, endPos.z);
    const goalNode = this.nodes.get(goalId);

    const open = new Set([startId]);
    const cameFrom = new Map();
    const gScore = new Map([[startId, 0]]);
    const fScore = new Map([
      [startId, Math.hypot(this.nodes.get(startId).x - goalNode.x, this.nodes.get(startId).z - goalNode.z)]
    ]);

    while (open.size > 0) {
      let current = null;
      let lowestF = Infinity;
      for (const id of open) {
        const f = fScore.get(id) ?? Infinity;
        if (f < lowestF) {
          lowestF = f;
          current = id;
        }
      }

      if (current === goalId) {
        const waypoints = [];
        let cur = current;
        while (cur) {
          const n = this.nodes.get(cur);
          waypoints.unshift({ x: n.x, z: n.z, nodeId: cur });
          cur = cameFrom.get(cur);
        }
        waypoints.push({ x: endPos.x, z: endPos.z, nodeId: null });
        return waypoints;
      }

      open.delete(current);
      const neighbors = this.adjacency.get(current) || [];
      for (const nb of neighbors) {
        const tentativeG = (gScore.get(current) ?? Infinity) + nb.cost;
        if (tentativeG < (gScore.get(nb.to) ?? Infinity)) {
          cameFrom.set(nb.to, current);
          gScore.set(nb.to, tentativeG);
          const nObj = this.nodes.get(nb.to);
          fScore.set(nb.to, tentativeG + Math.hypot(nObj.x - goalNode.x, nObj.z - goalNode.z));
          open.add(nb.to);
        }
      }
    }

    return [
      { x: startPos.x, z: startPos.z, nodeId: null },
      { x: endPos.x, z: endPos.z, nodeId: null }
    ];
  }

  getRoadGraph() {
    return {
      nodes: this.nodes,
      edges: this.edges,
      adjacency: this.adjacency
    };
  }

  update(dt, focusPos) {
    this.signalClock += dt;

    // 1. Update live traffic signal lens colors
    const nsState = this.getSignalState('', 'NS');
    const ewState = this.getSignalState('', 'EW');
    const setLens = (group, state) => {
      group.r.color.setHex(state === 'RED' ? 0xff2820 : 0x2b0a0a);
      group.y.color.setHex(state === 'YELLOW' ? 0xffbe24 : 0x2b2108);
      group.g.color.setHex(state === 'GREEN' ? 0x22e066 : 0x0a2b14);
    };
    for (const sig of this.signalMeshes) {
      setLens(sig.ns, nsState);
      setLens(sig.ew, ewState);
    }

    // 2. Toggle warm sodium streetlights automatically at Delhi dusk/night
    if (this.streetLampBulbMat && this.environment) {
      this.streetLampBulbMat.emissiveIntensity = this.environment.isNightTime() ? 2.8 : 0.1;
    }

    // 3. Glide Delhi Metro train smoothly along the elevated viaduct
    if (this.metroTrainGroup && this.metroCurve) {
      this.metroProgress = (this.metroProgress + dt * 0.014) % 1.0;
      const pingPong = this.metroProgress < 0.5
        ? this.metroProgress * 2
        : (1 - this.metroProgress) * 2;
      const t = THREE.MathUtils.clamp(pingPong, 0.04, 0.96);
      const pos = this.metroCurve.getPointAt(t);
      const tan = this.metroCurve.getTangentAt(t);
      this.metroTrainGroup.position.copy(pos);
      this.metroTrainGroup.rotation.y = Math.atan2(tan.x, tan.z);
    }

    // 4. Emit DISTRICT_ENTERED when player crosses into a new Delhi neighborhood
    this._districtCheckTimer += dt;
    if (focusPos && this._districtCheckTimer >= 0.6) {
      this._districtCheckTimer = 0;
      const d = this.getDistrictAt(focusPos.x, focusPos.z);
      if (d && d.id !== this._lastDistrictId) {
        this._lastDistrictId = d.id;
        this.eventBus.emit(EVENTS.DISTRICT_ENTERED, { district: d });
      }
    }
  }

  dispose() {
    for (const c of this._colliders) this.physics.removeCollider(c);
    for (const g of this._geometries) g.dispose();
    for (const m of this._materials) m.dispose();
    for (const t of this._textures) t.dispose();
    this.scene.remove(this.root);
  }
}
