import * as THREE from 'three';
import { DELHI_LANDMARKS, DELHI_SERVICES } from './DelhiGeoData.js';

/**
 * Architectural Delhi Landmark & Civic Service Builder.
 *
 * Constructs recognizable, properly proportioned 3D Delhi monuments using
 * PBR red/buff sandstone, colonial plaster, white Makrana marble, stepped plinths,
 * fluted tapers, arched colonnades, lotus petals, and glowing signage:
 *  - India Gate (42m triumphal sandstone arch + Amar Jawan Jyoti + Canopy)
 *  - Connaught Place (Georgian white colonnaded inner circle & Central Park flag)
 *  - Red Fort / Lal Qila (Lahore Gate sandstone ramparts, chhatris & battlements)
 *  - Jama Masjid (Grand courtyard, 3 onion marble domes & twin striped minarets)
 *  - Chandni Chowk Bazaar (Heritage overhead market arch & vibrant Hindi/English facades)
 *  - New Delhi Railway Station (Paharganj concourse facade + bilingual station board)
 *  - Humayun's Tomb (Charbagh plinth, chamfered red sandstone + white marble double dome)
 *  - Lotus Temple (27 sculpted free-standing white marble lotus petals + reflecting pools)
 *  - Qutub Minar (72.5m scaled fluted tapered red-sandstone victory tower with 4 balconies)
 *  - Akshardham Temple (Carved pink sandstone mandir tiers & central shikhara)
 *  - Delhi Metro Stations, IGL CNG Pumps & Bajaj Repair Garages
 */
export class LandmarkBuilder {
  constructor({ scene, physicsWorld, pbrTextures, cameraRig }) {
    this.scene = scene;
    this.physics = physicsWorld;
    this.pbrTextures = pbrTextures;
    this.cameraRig = cameraRig;

    this.root = new THREE.Group();
    this.root.name = 'DelhiLandmarks';
    this.scene.add(this.root);

    this._geometries = [];
    this._materials = [];
    this._textures = [];
    this._colliders = [];

    this._initMaterials();
    this._buildAllLandmarks();
    this._buildCivicServices();
  }

  _g(geom) {
    this._geometries.push(geom);
    return geom;
  }

  _m(mat) {
    this._materials.push(mat);
    return mat;
  }

  _t(tex) {
    this._textures.push(tex);
    return tex;
  }

  _addBox(parent, w, h, d, x, y, z, mat, castShadow = true) {
    const mesh = new THREE.Mesh(this._g(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  _createSignTexture(title, subtitle, bgHex = '#144b7a', fgHex = '#f4f6f8', accentHex = '#e6b122') {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 160;
    const ctx = c.getContext('2d');

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 144);

    ctx.fillStyle = fgHex;
    ctx.font = 'bold 34px "Noto Sans Devanagari", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 256, 68);

    ctx.fillStyle = accentHex;
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(subtitle, 256, 118);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return this._t(tex);
  }

  _initMaterials() {
    const redSand = this.pbrTextures.getSandstoneSet('red', 3, 3);
    const buffSand = this.pbrTextures.getSandstoneSet('buff', 3, 3);
    const whitePlaster = this.pbrTextures.getPlasterSet('#ece7dd', 3, 2);

    this.mats = {
      redSandstone: this._m(
        new THREE.MeshStandardMaterial({
          map: redSand.map,
          bumpMap: redSand.bumpMap || null,
          bumpScale: 0.05,
          roughness: 0.86,
          metalness: 0.04
        })
      ),
      buffSandstone: this._m(
        new THREE.MeshStandardMaterial({
          map: buffSand.map,
          bumpMap: buffSand.bumpMap || null,
          bumpScale: 0.04,
          roughness: 0.84,
          metalness: 0.04
        })
      ),
      pinkSandstone: this._m(
        new THREE.MeshStandardMaterial({
          color: 0xd49b87,
          bumpMap: redSand.bumpMap || null,
          bumpScale: 0.04,
          roughness: 0.82,
          metalness: 0.05
        })
      ),
      marble: this._m(
        new THREE.MeshStandardMaterial({
          color: 0xefede6,
          roughness: 0.28,
          metalness: 0.06
        })
      ),
      cpWhite: this._m(
        new THREE.MeshStandardMaterial({
          map: whitePlaster.map,
          bumpMap: whitePlaster.bumpMap || null,
          bumpScale: 0.025,
          roughness: 0.82
        })
      ),
      lawn: this._m(
        new THREE.MeshStandardMaterial({
          color: 0x456338,
          roughness: 0.94
        })
      ),
      water: this._m(
        new THREE.MeshPhysicalMaterial({
          color: 0x2a566b,
          roughness: 0.08,
          metalness: 0.1,
          clearcoat: 1.0
        })
      ),
      gold: this._m(
        new THREE.MeshStandardMaterial({
          color: 0xd4a438,
          roughness: 0.3,
          metalness: 0.85
        })
      ),
      flame: this._m(
        new THREE.MeshBasicMaterial({ color: 0xff8c1a })
      ),
      darkMetal: this._m(
        new THREE.MeshStandardMaterial({ color: 0x262b30, roughness: 0.5, metalness: 0.7 })
      ),
      iglGreen: this._m(
        new THREE.MeshStandardMaterial({ color: 0x17703c, roughness: 0.42, metalness: 0.15 })
      ),
      iglYellow: this._m(
        new THREE.MeshStandardMaterial({ color: 0xe3b122, roughness: 0.4, metalness: 0.15 })
      )
    };
  }

  _buildAllLandmarks() {
    for (const lm of DELHI_LANDMARKS) {
      const g = new THREE.Group();
      g.position.set(lm.x, 0, lm.z);
      g.name = `Landmark_${lm.id}`;

      switch (lm.type) {
        case 'INDIA_GATE':
          this._buildIndiaGate(g, lm);
          break;
        case 'CONNAUGHT_PLACE':
          this._buildConnaughtPlace(g, lm);
          break;
        case 'RED_FORT':
          this._buildRedFort(g, lm);
          break;
        case 'JAMA_MASJID':
          this._buildJamaMasjid(g, lm);
          break;
        case 'CHANDNI_CHOWK':
          this._buildChandniChowkArch(g);
          break;
        case 'NDLS_STATION':
          this._buildNDLSStation(g, lm);
          break;
        case 'HUMAYUN_TOMB':
          this._buildHumayunTomb(g, lm);
          break;
        case 'LOTUS_TEMPLE':
          this._buildLotusTemple(g, lm);
          break;
        case 'QUTUB_MINAR':
          this._buildQutubMinar(g, lm);
          break;
        case 'AKSHARDHAM':
          this._buildAkshardham(g, lm);
          break;
        case 'METRO_STATION':
          this._buildMetroStation(g, lm);
          break;
        default:
          break;
      }

      this.root.add(g);
    }
  }

  // 1. INDIA GATE (42m Buff & Red Sandstone Triumphal Arch + Circular Lawn)
  _buildIndiaGate(g, lm) {
    // Circular Central Vista lawn & stone plaza
    const lawn = new THREE.Mesh(this._g(new THREE.CylinderGeometry(58, 58, 0.24, 36)), this.mats.lawn);
    lawn.position.y = 0.12;
    lawn.receiveShadow = true;
    g.add(lawn);

    const plaza = new THREE.Mesh(this._g(new THREE.CylinderGeometry(28, 30, 0.55, 32)), this.mats.redSandstone);
    plaza.position.y = 0.28;
    plaza.receiveShadow = true;
    g.add(plaza);

    // Two massive stepped piers flanking the 9.1m central vault
    this._addBox(g, 7.6, 26, 9.2, -9.2, 13.5, 0, this.mats.buffSandstone);
    this._addBox(g, 7.6, 26, 9.2, 9.2, 13.5, 0, this.mats.buffSandstone);

    // Red Bharatpur sandstone lower plinth bases
    this._addBox(g, 8.6, 3.6, 10.2, -9.2, 2.3, 0, this.mats.redSandstone);
    this._addBox(g, 8.6, 3.6, 10.2, 9.2, 2.3, 0, this.mats.redSandstone);

    // Upper attic entablature & "INDIA" frieze cornice
    this._addBox(g, 27.6, 9.5, 9.6, 0, 31.2, 0, this.mats.buffSandstone);
    this._addBox(g, 29.0, 1.4, 10.6, 0, 26.8, 0, this.mats.buffSandstone);
    this._addBox(g, 28.6, 1.6, 10.4, 0, 36.2, 0, this.mats.buffSandstone);
    this._addBox(g, 21.0, 3.8, 7.6, 0, 38.8, 0, this.mats.buffSandstone);
    this._addBox(g, 13.0, 1.8, 5.2, 0, 41.4, 0, this.mats.redSandstone);

    // Sculpted stone arch ring inside the main vault
    const archGeom = this._g(new THREE.TorusGeometry(5.4, 1.35, 10, 24, Math.PI));
    const arch = new THREE.Mesh(archGeom, this.mats.buffSandstone);
    arch.position.set(0, 20.5, 0);
    g.add(arch);

    // Amar Jawan Jyoti black marble plinth & eternal flame
    this._addBox(g, 3.4, 1.2, 3.4, 0, 1.15, 0, this.mats.darkMetal);
    const flame = new THREE.Mesh(this._g(new THREE.ConeGeometry(0.28, 0.9, 8)), this.mats.flame);
    flame.position.set(0, 2.2, 0);
    g.add(flame);

    // Netaji Canopy pavilion east of India Gate
    const canopy = new THREE.Group();
    canopy.position.set(38, 0.3, 0);
    for (const [px, pz] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) {
      const col = new THREE.Mesh(this._g(new THREE.CylinderGeometry(0.32, 0.38, 12, 10)), this.mats.buffSandstone);
      col.position.set(px, 6, pz);
      canopy.add(col);
    }
    const dome = new THREE.Mesh(this._g(new THREE.SphereGeometry(3.4, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)), this.mats.buffSandstone);
    dome.position.y = 12.2;
    canopy.add(dome);
    g.add(canopy);

    // Physics collider protecting monument plaza
    this._colliders.push(
      this.physics.createStaticBox(lm.x, 12, lm.z, 15, 12, 7, { type: 'landmark', label: 'IndiaGate' })
    );
  }

  // 2. CONNAUGHT PLACE (Iconic White Georgian Colonnaded Inner Circle & National Flag)
  _buildConnaughtPlace(g, lm) {
    // Central Park lawn
    const park = new THREE.Mesh(this._g(new THREE.CylinderGeometry(48, 48, 0.25, 36)), this.mats.lawn);
    park.position.y = 0.12;
    park.receiveShadow = true;
    g.add(park);

    // Tall Monumental Tricolour Flagpole in Central Park
    const pole = new THREE.Mesh(this._g(new THREE.CylinderGeometry(0.18, 0.32, 46, 10)), this.mats.darkMetal);
    pole.position.y = 23;
    g.add(pole);

    const flagC = document.createElement('canvas');
    flagC.width = 256;
    flagC.height = 160;
    const fCtx = flagC.getContext('2d');
    fCtx.fillStyle = '#e07b24';
    fCtx.fillRect(0, 0, 256, 53);
    fCtx.fillStyle = '#f2f2ef';
    fCtx.fillRect(0, 53, 256, 54);
    fCtx.fillStyle = '#1b7a3d';
    fCtx.fillRect(0, 107, 256, 53);
    fCtx.strokeStyle = '#16388c';
    fCtx.lineWidth = 4;
    fCtx.beginPath();
    fCtx.arc(128, 80, 18, 0, Math.PI * 2);
    fCtx.stroke();
    const flagMat = this._m(new THREE.MeshStandardMaterial({ map: this._t(new THREE.CanvasTexture(flagC)), side: THREE.DoubleSide }));
    const flag = new THREE.Mesh(this._g(new THREE.PlaneGeometry(11, 7)), flagMat);
    flag.position.set(5.6, 42, 0);
    g.add(flag);

    // 8 Georgian White Radial Colonnaded Blocks surrounding Central Park
    const blockCount = 8;
    const ringRadius = 68;
    const pillarGeom = this._g(new THREE.CylinderGeometry(0.45, 0.48, 7.2, 10));

    for (let i = 0; i < blockCount; i++) {
      const a = (i / blockCount) * Math.PI * 2 + Math.PI / 8;
      const bx = Math.cos(a) * ringRadius;
      const bz = Math.sin(a) * ringRadius;

      const blk = new THREE.Group();
      blk.position.set(bx, 0, bz);
      blk.rotation.y = -a + Math.PI / 2;

      // Two-story curved-facade Georgian commercial block
      const body = this._addBox(blk, 36, 11.5, 12, 0, 5.75, -2.5, this.mats.cpWhite);
      this.cameraRig?.addCollisionMesh(body);
      // Rooftop balustrade cornice
      this._addBox(blk, 37, 1.1, 14.8, 0, 11.9, -1.2, this.mats.cpWhite);

      // Front white colonnade pillars facing Central Park
      for (let p = -15; p <= 15; p += 5) {
        const col = new THREE.Mesh(pillarGeom, this.mats.cpWhite);
        col.position.set(p, 3.6, 5.2);
        col.castShadow = true;
        blk.add(col);
      }
      g.add(blk);

      this._colliders.push(
        this.physics.createStaticBox(lm.x + bx, 6, lm.z + bz, 17, 6, 7, {
          yawRad: -a + Math.PI / 2,
          type: 'landmark',
          label: 'ConnaughtPlaceBlock'
        })
      );
    }
  }

  // 3. RED FORT / LAL QILA (Lahore Gate Sandstone Ramparts, Octagonal Towers & Chhatris)
  _buildRedFort(g, lm) {
    // Main colossal red sandstone curtain wall
    const wall = this._addBox(g, 18, 20, 142, 0, 10, 0, this.mats.redSandstone);
    this.cameraRig?.addCollisionMesh(wall);

    // Merlon battlements along entire parapet
    for (let z = -66; z <= 66; z += 5.5) {
      this._addBox(g, 2.2, 2.4, 2.8, -8.5, 21.2, z, this.mats.redSandstone, false);
    }

    // Lahore Gate central entrance pavilion facing Chandni Chowk (-X)
    this._addBox(g, 24, 26, 26, -6, 13, 0, this.mats.redSandstone);
    this._addBox(g, 4, 14, 11, -18.2, 7, 0, this.mats.darkMetal, false); // Deep recessed portal

    // Twin octagonal flanking towers + white marble chhatri domes
    for (const side of [-1, 1]) {
      const tower = new THREE.Mesh(this._g(new THREE.CylinderGeometry(4.8, 5.4, 31, 8)), this.mats.redSandstone);
      tower.position.set(-14, 15.5, side * 14);
      tower.castShadow = true;
      g.add(tower);

      const chhatri = new THREE.Mesh(this._g(new THREE.SphereGeometry(3.8, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55)), this.mats.marble);
      chhatri.position.set(-14, 32.5, side * 14);
      g.add(chhatri);
    }

    // 7 Miniature Marble Roof Chhatris along Lahore Gate crest
    for (let i = -3; i <= 3; i++) {
      const mini = new THREE.Mesh(this._g(new THREE.SphereGeometry(1.4, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)), this.mats.marble);
      mini.position.set(-12, 27.6, i * 3.2);
      g.add(mini);
    }

    this._colliders.push(
      this.physics.createStaticBox(lm.x, 12, lm.z, 16, 12, 72, { type: 'landmark', label: 'RedFort' })
    );
  }

  // 4. JAMA MASJID (Red Sandstone Courtyard, 3 Bulbous Marble Domes & Twin Minarets)
  _buildJamaMasjid(g, lm) {
    // Stepped red sandstone courtyard plinth
    this._addBox(g, 76, 4.5, 68, 0, 2.25, 0, this.mats.redSandstone);
    // Main prayer hall facade
    const hall = this._addBox(g, 24, 18, 54, 18, 13.5, 0, this.mats.redSandstone);
    this.cameraRig?.addCollisionMesh(hall);
    // Central high Pishtaq arch frame
    this._addBox(g, 26, 24, 18, 17, 16.5, 0, this.mats.redSandstone);

    // 3 Iconic White-Marble Onion Domes with golden finials
    const domeSpecs = [
      { z: 0, r: 9.2, y: 27.5 },
      { z: -17, r: 6.4, y: 23.5 },
      { z: 17, r: 6.4, y: 23.5 }
    ];
    for (const d of domeSpecs) {
      const dome = new THREE.Mesh(this._g(new THREE.SphereGeometry(d.r, 20, 16)), this.mats.marble);
      dome.scale.set(1, 1.18, 1);
      dome.position.set(18, d.y, d.z);
      dome.castShadow = true;
      g.add(dome);

      const spire = new THREE.Mesh(this._g(new THREE.ConeGeometry(0.5, 4.2, 8)), this.mats.gold);
      spire.position.set(18, d.y + d.r * 1.2 + 1.5, d.z);
      g.add(spire);
    }

    // Twin 40m Flanking Minarets
    for (const side of [-1, 1]) {
      const min = new THREE.Mesh(this._g(new THREE.CylinderGeometry(1.9, 2.8, 38, 12)), this.mats.redSandstone);
      min.position.set(18, 22, side * 29);
      min.castShadow = true;
      g.add(min);
      const cap = new THREE.Mesh(this._g(new THREE.SphereGeometry(2.1, 12, 10)), this.mats.marble);
      cap.position.set(18, 42, side * 29);
      g.add(cap);
    }

    this._colliders.push(
      this.physics.createStaticBox(lm.x, 10, lm.z, 38, 10, 34, { type: 'landmark', label: 'JamaMasjid' })
    );
  }

  // 5. CHANDNI CHOWK HERITAGE MARKET WELCOME ARCH
  _buildChandniChowkArch(g) {
    this._addBox(g, 1.6, 8.2, 1.6, 0, 4.1, -7.2, this.mats.redSandstone);
    this._addBox(g, 1.6, 8.2, 1.6, 0, 4.1, 7.2, this.mats.redSandstone);
    this._addBox(g, 1.8, 2.4, 16.4, 0, 8.6, 0, this.mats.redSandstone);

    const signMat = this._m(
      new THREE.MeshStandardMaterial({
        map: this._createSignTexture('चांदनी चौक • CHANDNI CHOWK', 'OLD DELHI HERITAGE BAZAAR', '#6e1c1c', '#f5e9d3', '#e8b62c'),
        roughness: 0.45
      })
    );
    const sign = new THREE.Mesh(this._g(new THREE.PlaneGeometry(11.5, 2.1)), signMat);
    sign.position.set(-0.95, 8.6, 0);
    sign.rotation.y = -Math.PI / 2;
    g.add(sign);

    const signBack = sign.clone();
    signBack.position.x = 0.95;
    signBack.rotation.y = Math.PI / 2;
    g.add(signBack);
  }

  // 6. NEW DELHI RAILWAY STATION (Paharganj Concourse + Bilingual Yellow/Blue Signage)
  _buildNDLSStation(g, lm) {
    const facade = this._addBox(g, 28, 16, 88, 0, 8, 0, this.mats.cpWhite);
    this.cameraRig?.addCollisionMesh(facade);
    this._addBox(g, 32, 2.2, 90, 0, 16.8, 0, this.mats.redSandstone);

    // Front passenger drop-off canopy
    this._addBox(g, 10, 0.8, 52, 18, 6.2, 0, this.mats.darkMetal);

    const boardMat = this._m(
      new THREE.MeshStandardMaterial({
        map: this._createSignTexture('नई दिल्ली रेलवे स्टेशन', 'NEW DELHI RAILWAY STATION (NDLS)', '#e6b822', '#14171a', '#183f78'),
        roughness: 0.42
      })
    );
    const board = new THREE.Mesh(this._g(new THREE.PlaneGeometry(24, 5.2)), boardMat);
    board.position.set(14.3, 12.6, 0);
    board.rotation.y = Math.PI / 2;
    g.add(board);

    this._colliders.push(
      this.physics.createStaticBox(lm.x, 8, lm.z, 15, 8, 44, { type: 'landmark', label: 'NewDelhiRailwayStation' })
    );
  }

  // 7. HUMAYUN'S TOMB (Charbagh Plinth, Red Sandstone Facade & Double Marble Dome)
  _buildHumayunTomb(g, lm) {
    this._addBox(g, 68, 5.2, 68, 0, 2.6, 0, this.mats.redSandstone);
    const main = this._addBox(g, 42, 15, 42, 0, 12.5, 0, this.mats.redSandstone);
    this.cameraRig?.addCollisionMesh(main);

    const drum = new THREE.Mesh(this._g(new THREE.CylinderGeometry(11.5, 12.2, 6.5, 24)), this.mats.marble);
    drum.position.y = 22.8;
    g.add(drum);

    const dome = new THREE.Mesh(this._g(new THREE.SphereGeometry(12.2, 24, 18)), this.mats.marble);
    dome.scale.set(1, 1.15, 1);
    dome.position.y = 28.5;
    dome.castShadow = true;
    g.add(dome);

    const finial = new THREE.Mesh(this._g(new THREE.ConeGeometry(0.55, 5.5, 8)), this.mats.gold);
    finial.position.y = 44.0;
    g.add(finial);

    // 4 Corner Chhatris
    for (const [cx, cz] of [[-15, -15], [15, -15], [-15, 15], [15, 15]]) {
      const ch = new THREE.Mesh(this._g(new THREE.SphereGeometry(3.2, 12, 10)), this.mats.marble);
      ch.position.set(cx, 22.5, cz);
      g.add(ch);
    }

    this._colliders.push(
      this.physics.createStaticBox(lm.x, 12, lm.z, 34, 12, 34, { type: 'landmark', label: 'HumayunsTomb' })
    );
  }

  // 8. LOTUS TEMPLE (27 Sculpted White Marble Lotus Petals + Reflecting Pools)
  _buildLotusTemple(g, lm) {
    // Surrounding turquoise reflecting pools
    const pool = new THREE.Mesh(this._g(new THREE.CylinderGeometry(46, 46, 0.35, 36)), this.mats.water);
    pool.position.y = 0.18;
    g.add(pool);

    const plinth = new THREE.Mesh(this._g(new THREE.CylinderGeometry(30, 33, 2.8, 18)), this.mats.marble);
    plinth.position.y = 1.4;
    g.add(plinth);

    // Sculpted curved lotus petal shape
    const petalShape = new THREE.Shape();
    petalShape.moveTo(0, 0);
    petalShape.quadraticCurveTo(6.8, 10, 4.2, 22);
    petalShape.quadraticCurveTo(0, 31, 0, 32);
    petalShape.quadraticCurveTo(0, 31, -4.2, 22);
    petalShape.quadraticCurveTo(-6.8, 10, 0, 0);

    const petalGeom = this._g(
      new THREE.ExtrudeGeometry(petalShape, {
        depth: 0.75,
        bevelEnabled: true,
        bevelThickness: 0.25,
        bevelSize: 0.22,
        bevelSegments: 2
      })
    );
    petalGeom.translate(0, 0, -0.375);

    // 3 concentric tiers of 9 marble petals (27 petals total)
    const tiers = [
      { r: 10.5, tilt: -0.24, scale: 1.05, offset: 0 },
      { r: 15.8, tilt: 0.22, scale: 0.92, offset: Math.PI / 9 },
      { r: 21.5, tilt: 0.62, scale: 0.64, offset: 0 }
    ];

    for (const tier of tiers) {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + tier.offset;
        const p = new THREE.Mesh(petalGeom, this.mats.marble);
        p.position.set(Math.sin(a) * tier.r, 2.4, Math.cos(a) * tier.r);
        p.rotation.order = 'YXZ';
        p.rotation.y = a;
        p.rotation.x = tier.tilt;
        p.scale.setScalar(tier.scale);
        p.castShadow = true;
        p.receiveShadow = true;
        g.add(p);
      }
    }

    this._colliders.push(
      this.physics.createStaticBox(lm.x, 12, lm.z, 32, 12, 32, { type: 'landmark', label: 'LotusTemple' })
    );
  }

  // 9. QUTUB MINAR (Fluted Tapered 5-Storey Red Sandstone Victory Minaret)
  _buildQutubMinar(g, lm) {
    const yard = new THREE.Mesh(this._g(new THREE.CylinderGeometry(36, 36, 0.3, 24)), this.mats.lawn);
    yard.position.y = 0.15;
    g.add(yard);

    // 5 Tapered Stories with projecting carved balconies
    const stories = [
      { y: 11, h: 22, rBot: 7.2, rTop: 5.8, mat: this.mats.redSandstone },
      { y: 29, h: 14, rBot: 5.6, rTop: 4.5, mat: this.mats.redSandstone },
      { y: 42, h: 12, rBot: 4.4, rTop: 3.5, mat: this.mats.redSandstone },
      { y: 52.5, h: 9, rBot: 3.4, rTop: 2.7, mat: this.mats.marble },
      { y: 61, h: 8, rBot: 2.6, rTop: 1.9, mat: this.mats.buffSandstone }
    ];

    for (const st of stories) {
      // 24-flute geometry giving authentic Qutub Minar vertical ribbing
      const segGeom = this._g(new THREE.CylinderGeometry(st.rTop, st.rBot, st.h, 24, 1));
      const pos = segGeom.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        const angle = Math.atan2(vz, vx);
        const flute = 1 + Math.sin(angle * 24) * 0.045;
        pos.setX(i, vx * flute);
        pos.setZ(i, vz * flute);
      }
      segGeom.computeVertexNormals();
      const shaft = new THREE.Mesh(segGeom, st.mat);
      shaft.position.y = st.y;
      shaft.castShadow = true;
      g.add(shaft);

      // Projecting circular balcony ring
      const balc = new THREE.Mesh(
        this._g(new THREE.CylinderGeometry(st.rTop + 0.9, st.rTop + 0.45, 1.35, 24)),
        this.mats.buffSandstone
      );
      balc.position.y = st.y + st.h * 0.5;
      g.add(balc);
    }

    this._colliders.push(
      this.physics.createStaticBox(lm.x, 16, lm.z, 8, 16, 8, { type: 'landmark', label: 'QutubMinar' })
    );
  }

  // 10. AKSHARDHAM TEMPLE (Tiered Pink Rajasthani Sandstone Mandir & Shikharas)
  _buildAkshardham(g, lm) {
    this._addBox(g, 84, 3.4, 72, 0, 1.7, 0, this.mats.pinkSandstone);
    const base = this._addBox(g, 62, 12, 52, 0, 9.4, 0, this.mats.pinkSandstone);
    this.cameraRig?.addCollisionMesh(base);
    this._addBox(g, 44, 8, 36, 0, 19.4, 0, this.mats.pinkSandstone);

    // Central carved shikhara spire & surrounding mandapa domes
    const centralSpire = new THREE.Mesh(this._g(new THREE.ConeGeometry(13.5, 24, 8)), this.mats.pinkSandstone);
    centralSpire.position.y = 35.0;
    centralSpire.castShadow = true;
    g.add(centralSpire);

    const kalash = new THREE.Mesh(this._g(new THREE.ConeGeometry(0.9, 5.2, 8)), this.mats.gold);
    kalash.position.y = 49.5;
    g.add(kalash);

    for (const [dx, dz] of [[-18, -14], [18, -14], [-18, 14], [18, 14], [0, -18], [0, 18]]) {
      const dome = new THREE.Mesh(this._g(new THREE.ConeGeometry(6.8, 13.5, 8)), this.mats.pinkSandstone);
      dome.position.set(dx, 26.5, dz);
      g.add(dome);
    }

    this._colliders.push(
      this.physics.createStaticBox(lm.x, 12, lm.z, 42, 12, 36, { type: 'landmark', label: 'AkshardhamTemple' })
    );
  }

  // 11. DELHI METRO STATION ENTRY PAVILION
  _buildMetroStation(g, lm) {
    this._addBox(g, 18, 4.8, 9, 0, 2.4, 0, this.mats.cpWhite);
    this._addBox(g, 19, 1.2, 10, 0, 5.2, 0, this.mats.darkMetal);

    const signMat = this._m(
      new THREE.MeshStandardMaterial({
        map: this._createSignTexture(lm.hindiName, lm.name.toUpperCase(), '#b51f24', '#ffffff', '#f2d349'),
        roughness: 0.4
      })
    );
    const board = new THREE.Mesh(this._g(new THREE.PlaneGeometry(14, 2.4)), signMat);
    board.position.set(0, 4.4, 4.6);
    g.add(board);
  }

  // ===========================================================================
  // CIVIC SERVICES: IGL DELHI CNG PUMPS & BAJAJ REPAIR GARAGES
  // ===========================================================================
  _buildCivicServices() {
    for (const svc of DELHI_SERVICES) {
      const g = new THREE.Group();
      g.position.set(svc.x, 0, svc.z);

      if (svc.type === 'CNG_PUMP') {
        // IGL Green-Yellow Delhi CNG Canopy
        this._addBox(g, 15, 0.9, 10, 0, 5.2, 0, this.mats.iglGreen);
        this._addBox(g, 15.2, 0.35, 10.2, 0, 4.65, 0, this.mats.iglYellow);
        for (const [px, pz] of [[-5.5, -3.5], [5.5, -3.5], [-5.5, 3.5], [5.5, 3.5]]) {
          this._addBox(g, 0.55, 5.0, 0.55, px, 2.5, pz, this.mats.cpWhite);
        }
        // Twin CNG dispensers
        this._addBox(g, 0.85, 1.7, 0.55, -2.2, 0.85, 0, this.mats.iglGreen);
        this._addBox(g, 0.85, 1.7, 0.55, 2.2, 0.85, 0, this.mats.iglGreen);

        const signMat = this._m(
          new THREE.MeshStandardMaterial({
            map: this._createSignTexture('IGL CNG PUMP • दिल्ली', 'PRESS [G] TO REFUEL CNG', '#146636', '#ffffff', '#f0be28')
          })
        );
        const sign = new THREE.Mesh(this._g(new THREE.PlaneGeometry(11, 1.8)), signMat);
        sign.position.set(0, 5.2, 5.1);
        g.add(sign);
      } else {
        // Indian Roadside Auto-Rickshaw Repair Workshop
        this._addBox(g, 14, 4.6, 9, 0, 2.3, -2, this.mats.cpWhite);
        this._addBox(g, 15, 0.5, 11, 0, 4.8, -1.5, this.mats.darkMetal);

        const signMat = this._m(
          new THREE.MeshStandardMaterial({
            map: this._createSignTexture('ऑटो रिपेयर गैरेज • BAJAJ CARE', 'PRESS [G] TO REPAIR BODY & GLASS', '#1f365c', '#ffffff', '#e8b024')
          })
        );
        const sign = new THREE.Mesh(this._g(new THREE.PlaneGeometry(12, 2.0)), signMat);
        sign.position.set(0, 4.6, 4.05);
        g.add(sign);
      }

      this.root.add(g);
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
