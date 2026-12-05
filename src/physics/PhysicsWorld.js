import RAPIER from '@dimforge/rapier3d-compat';
import { CONFIG } from '../core/Config.js';

/**
 * Rapier3D Rigid-Body Physics World wrapper.
 * Manages WASM initialization, fixed-step simulation, static Delhi terrain/building
 * colliders, kinematic traffic colliders, filtered raycasts for vehicle suspension,
 * and structured collision event dispatch for DamageSystem (CHUNK 010).
 */
export class PhysicsWorld {
  constructor() {
    this.RAPIER = RAPIER;
    this.world = null;
    this.eventQueue = null;
    this.isInitialized = false;

    /** @type {Map<number, { type: string, label?: string, entity?: any }>} */
    this.colliderMeta = new Map();
    /** @type {Set<Function>} */
    this.collisionListeners = new Set();
    /** @type {Set<Function>} */
    this.contactForceListeners = new Set();

    this.stagingColliders = [];
  }

  async init() {
    if (this.isInitialized) return;
    await RAPIER.init();
    this.world = new RAPIER.World({
      x: 0.0,
      y: CONFIG.PHYSICS.gravityY,
      z: 0.0
    });
    this.eventQueue = new RAPIER.EventQueue(true);
    this.isInitialized = true;
  }

  registerColliderMeta(collider, meta) {
    if (!collider || !meta) return;
    this.colliderMeta.set(collider.handle, meta);
  }

  getColliderMeta(handle) {
    return this.colliderMeta.get(handle) || { type: 'world' };
  }

  onCollision(cb) {
    this.collisionListeners.add(cb);
    return () => this.collisionListeners.delete(cb);
  }

  onContactForce(cb) {
    this.contactForceListeners.add(cb);
    return () => this.contactForceListeners.delete(cb);
  }

  /**
   * Creates the infinite-extent flat Delhi ground plane collider at Y = 0.
   */
  createGroundPlane(halfExtent = 4200) {
    const desc = RAPIER.ColliderDesc.cuboid(halfExtent, 0.5, halfExtent)
      .setTranslation(0, -0.5, 0)
      .setFriction(1.0)
      .setRestitution(0.05);
    const col = this.world.createCollider(desc);
    this.registerColliderMeta(col, { type: 'road', label: 'DelhiRoadSurface' });
    return col;
  }

  /**
   * Creates a static axis-aligned or Y-rotated box collider (buildings, dividers, poles).
   */
  createStaticBox(x, y, z, hx, hy, hz, options = {}) {
    const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setTranslation(x, y, z)
      .setFriction(options.friction ?? 0.75)
      .setRestitution(options.restitution ?? 0.12);

    if (options.yawRad) {
      const half = options.yawRad * 0.5;
      desc.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
    }

    const col = this.world.createCollider(desc);
    this.registerColliderMeta(col, {
      type: options.type || 'building',
      label: options.label || 'StaticObstacle',
      entity: options.entity || null
    });
    return col;
  }

  /**
   * Creates a static trimesh collider for elevated Delhi flyovers, ramps, and underpasses.
   */
  createStaticTrimesh(verticesFloat32, indicesUint32, meta = { type: 'flyover' }) {
    const desc = RAPIER.ColliderDesc.trimesh(verticesFloat32, indicesUint32)
      .setFriction(0.95)
      .setRestitution(0.05);
    const col = this.world.createCollider(desc);
    this.registerColliderMeta(col, meta);
    return col;
  }

  /**
   * Creates a kinematic box body used by intelligent Delhi traffic vehicles (CHUNK 009)
   * so player collisions impart realistic physics impulses and structural damage.
   */
  createKinematicBox(x, y, z, hx, hy, hz, meta = { type: 'traffic_vehicle' }) {
    const rbDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z);
    const rb = this.world.createRigidBody(rbDesc);

    const colDesc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setFriction(0.6)
      .setRestitution(0.18)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS | RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS);
    const col = this.world.createCollider(colDesc, rb);
    this.registerColliderMeta(col, meta);

    return { rigidBody: rb, collider: col };
  }

  removeCollider(collider) {
    if (!collider || !this.world) return;
    this.colliderMeta.delete(collider.handle);
    this.world.removeCollider(collider, true);
  }

  removeRigidBody(rigidBody) {
    if (!rigidBody || !this.world) return;
    const count = rigidBody.numColliders();
    for (let i = 0; i < count; i++) {
      const col = rigidBody.collider(i);
      if (col) this.colliderMeta.delete(col.handle);
    }
    this.world.removeRigidBody(rigidBody);
  }

  /**
   * Casts a physics ray, excluding an optional RigidBody (used by wheel suspension).
   */
  castRay(origin, direction, maxToi, excludeRigidBody = null) {
    if (!this.world) return null;
    const ray = new RAPIER.Ray(
      { x: origin.x, y: origin.y, z: origin.z },
      { x: direction.x, y: direction.y, z: direction.z }
    );
    const hit = this.world.castRayAndGetNormal(
      ray,
      maxToi,
      true,
      undefined,
      undefined,
      undefined,
      excludeRigidBody || undefined
    );
    if (!hit) return null;
    return {
      toi: hit.timeOfImpact,
      normal: hit.normal,
      collider: hit.collider,
      meta: this.getColliderMeta(hit.collider.handle)
    };
  }

  fixedUpdate(dt) {
    if (!this.isInitialized || !this.world) return;
    this.world.timestep = dt;
    this.world.step(this.eventQueue);

    this.eventQueue.drainCollisionEvents((handle1, handle2, started) => {
      if (this.collisionListeners.size === 0) return;
      const meta1 = this.getColliderMeta(handle1);
      const meta2 = this.getColliderMeta(handle2);
      for (const cb of this.collisionListeners) {
        cb({ handle1, handle2, started, meta1, meta2 });
      }
    });

    this.eventQueue.drainContactForceEvents((event) => {
      if (this.contactForceListeners.size === 0) return;
      const h1 = event.collider1();
      const h2 = event.collider2();
      const totalForceMag = event.totalForceMagnitude();
      const maxForceDir = event.maxForceDirection();
      const meta1 = this.getColliderMeta(h1);
      const meta2 = this.getColliderMeta(h2);
      for (const cb of this.contactForceListeners) {
        cb({
          handle1: h1,
          handle2: h2,
          totalForceMag,
          maxForceDir,
          meta1,
          meta2
        });
      }
    });
  }

  dispose() {
    if (this.world) {
      this.world.free();
      this.world = null;
    }
    if (this.eventQueue) {
      this.eventQueue.free();
      this.eventQueue = null;
    }
    this.colliderMeta.clear();
    this.collisionListeners.clear();
    this.contactForceListeners.clear();
    this.isInitialized = false;
  }
}
