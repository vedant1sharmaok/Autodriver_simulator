import * as THREE from 'three';
import { DELHI_LANDMARKS, DELHI_SERVICES } from '../world/DelhiGeoData.js';

/**
 * Live Heading-Up Delhi GPS Minimap Renderer (2D Canvas).
 *
 * Displays:
 *  - Real Delhi road network edges (differentiated arterial vs bazaar thickness)
 *  - Active A* GPS navigation route polyline & glowing pickup/drop-off destination marker
 *  - Landmark markers (India Gate, CP, Red Fort, Chandni Chowk, NDLS, Lotus Temple, etc.)
 *  - IGL CNG Pump (green) & Bajaj Repair Garage (blue) service icons
 *  - Live moving Delhi traffic blips
 *  - Player auto-rickshaw directional triangle & North compass indicator
 */
export class MinimapRenderer {
  constructor({ roadNetwork, navigationSystem, trafficManager, vehiclePhysics }) {
    this.roadNetwork = roadNetwork;
    this.navigation = navigationSystem;
    this.trafficManager = trafficManager;
    this.vehicle = vehiclePhysics;

    this.size = 156;
    this.zoomScale = 0.24; // pixels per world meter (~650m diameter view)

    this.canvas = document.createElement('canvas');
    this.canvas.width = this.size;
    this.canvas.height = this.size;
    this.canvas.className = 'minimap-canvas';
    this.ctx = this.canvas.getContext('2d');

    this._playerPos = new THREE.Vector3();
    this._redrawTimer = 0;
  }

  getElement() {
    return this.canvas;
  }

  update(dt) {
    // Throttle minimap canvas redraw to ~15 FPS for buttery mobile performance
    this._redrawTimer += dt;
    if (this._redrawTimer < 0.066) return;
    this._redrawTimer = 0;

    if (!this.vehicle) return;
    this.vehicle.getPosition(this._playerPos);
    const heading = this.vehicle.getHeadingYaw();
    this._render(this._playerPos.x, this._playerPos.z, heading);
  }

  _render(px, pz, headingYaw) {
    const ctx = this.ctx;
    const S = this.size;
    const half = S * 0.5;
    const scale = this.zoomScale;

    ctx.clearRect(0, 0, S, S);

    // Dark matte radar backdrop
    ctx.fillStyle = 'rgba(13, 18, 24, 0.90)';
    ctx.fillRect(0, 0, S, S);

    // Transform into Heading-Up map space (player forward points UP on minimap)
    // Player forward in Three.js XZ is (+sin(yaw), +cos(yaw)) -> rotate canvas by (headingYaw - PI)
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(headingYaw - Math.PI);

    const toX = (wx) => (wx - px) * scale;
    const toY = (wz) => (wz - pz) * scale;

    // 1. Real Delhi Road Network Segments
    ctx.lineCap = 'round';
    for (let i = 0; i < this.roadNetwork.edges.length; i++) {
      const e = this.roadNetwork.edges[i];
      ctx.strokeStyle = e.type === 'ARTERIAL' ? '#4a5563' : e.type === 'PRIMARY' ? '#3a434f' : '#313842';
      ctx.lineWidth = e.type === 'ARTERIAL' ? 4.4 : e.type === 'PRIMARY' ? 3.2 : 2.3;
      ctx.beginPath();
      ctx.moveTo(toX(e.ax), toY(e.az));
      ctx.lineTo(toX(e.bx), toY(e.bz));
      ctx.stroke();
    }

    // 2. Active A* GPS Route Polyline
    const nav = this.navigation?.getSnapshot();
    if (nav?.isActive && nav.waypoints?.length > 0) {
      ctx.strokeStyle = nav.destination?.mode === 'PICKUP' ? '#e6b122' : '#32c76b';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let i = 0; i < nav.waypoints.length; i++) {
        ctx.lineTo(toX(nav.waypoints[i].x), toY(nav.waypoints[i].z));
      }
      ctx.stroke();

      // Pulsing destination dot
      const dx = toX(nav.destination.x);
      const dy = toY(nav.destination.z);
      ctx.fillStyle = nav.destination.mode === 'PICKUP' ? '#f5c23b' : '#3fe07d';
      ctx.beginPath();
      ctx.arc(dx, dy, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // 3. Delhi Landmarks (Gold Heritage Diamonds)
    for (let i = 0; i < DELHI_LANDMARKS.length; i++) {
      const lm = DELHI_LANDMARKS[i];
      const lx = toX(lm.x);
      const ly = toY(lm.z);
      if (Math.abs(lx) > half + 10 || Math.abs(ly) > half + 10) continue;
      ctx.fillStyle = lm.type === 'METRO_STATION' ? '#d94848' : '#d9a426';
      ctx.fillRect(lx - 2.6, ly - 2.6, 5.2, 5.2);
    }

    // 4. IGL CNG Pumps (Green) & Bajaj Repair Garages (Blue)
    for (let i = 0; i < DELHI_SERVICES.length; i++) {
      const svc = DELHI_SERVICES[i];
      const sx = toX(svc.x);
      const sy = toY(svc.z);
      if (Math.abs(sx) > half + 10 || Math.abs(sy) > half + 10) continue;
      ctx.fillStyle = svc.type === 'CNG_PUMP' ? '#2ecc71' : '#4fa3e3';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Nearby Moving Delhi Traffic Blips
    if (this.trafficManager) {
      const vehicles = this.trafficManager.getActiveVehicles();
      ctx.fillStyle = 'rgba(218, 226, 234, 0.72)';
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        const vx = toX(v.position.x);
        const vy = toY(v.position.z);
        if (Math.abs(vx) > half || Math.abs(vy) > half) continue;
        ctx.fillRect(vx - 1.5, vy - 1.5, 3, 3);
      }
    }

    ctx.restore();

    // 6. Player Auto-Rickshaw Center Heading Triangle (always pointing UP)
    ctx.save();
    ctx.translate(half, half);
    ctx.fillStyle = '#f5c23b';
    ctx.strokeStyle = '#145a32';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -7.5);
    ctx.lineTo(5.2, 6.0);
    ctx.lineTo(0, 3.4);
    ctx.lineTo(-5.2, 6.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 7. Dynamic North ("N") Compass Indicator on Perimeter
    const northAngle = headingYaw - Math.PI;
    const nx = half + Math.sin(northAngle) * (half - 11);
    const ny = half - Math.cos(northAngle) * (half - 11);
    ctx.fillStyle = '#e05347';
    ctx.beginPath();
    ctx.arc(nx, ny, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 0.5);
  }
}
