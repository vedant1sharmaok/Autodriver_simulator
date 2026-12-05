/**
 * Interactive 4-Angle Driver Face Photo Projection Modal.
 * Lets the player bind their Front, Left, Right, and Back reference images
 * live onto the sculpted 3D driver head and immediately inspect the likeness
 * from 360 degrees in ORBIT_INSPECT camera mode.
 */
export class FaceStudioModal {
  constructor(modalRoot, faceMapper, cameraRig) {
    this.modalRoot = modalRoot;
    this.faceMapper = faceMapper;
    this.cameraRig = cameraRig;
    this.isOpen = false;
  }

  open() {
    if (!this.modalRoot || this.isOpen) return;
    this.isOpen = true;
    this.modalRoot.classList.remove('hidden');

    const loaded = new Set(this.faceMapper.getLoadedAngles());

    this.modalRoot.innerHTML = `
      <div class="boot-panel" style="max-width: 680px; width: 92%;">
        <div class="boot-badge">DIGITAL HUMAN STUDIO • 4-ANGLE UV PROJECTION</div>
        <h2 style="font-size: 20px; margin-bottom: 6px;">DRIVER REFERENCE FACE MAPPER</h2>
        <p style="font-size: 12px; color: #9aa7b5; margin-bottom: 16px; line-height: 1.45;">
          Project your 4 reference angles directly onto the sculpted 3D driver head, or place
          <code>front.jpg</code>, <code>left.jpg</code>, <code>right.jpg</code>, and <code>back.jpg</code>
          in <code>public/assets/driver_face/</code> for automatic boot loading.
        </p>

        <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-bottom: 16px;">
          ${['front', 'left', 'right', 'back']
            .map(
              (angle) => `
            <label style="display:flex; flex-direction:column; gap:6px; padding:10px 12px; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.12); border-radius:6px; cursor:pointer;">
              <span style="font-size:12px; font-weight:600; text-transform:uppercase; color:#edf2f7;">
                ${angle} Angle <span data-status="${angle}" style="color:${loaded.has(angle) ? '#43b572' : '#d9a426'}; font-weight:400;">(${loaded.has(angle) ? 'Photo Loaded' : 'Anatomical Base'})</span>
              </span>
              <input type="file" accept="image/*" data-angle="${angle}" style="font-size:11px; color:#9aa7b5;" />
            </label>
          `
            )
            .join('')}
        </div>

        <div style="display:flex; gap:10px; justify-content:flex-end;">
          <button type="button" id="btn-face-inspect" class="sim-btn secondary">360° Inspect Face</button>
          <button type="button" id="btn-face-close" class="sim-btn primary">Apply & Close</button>
        </div>
      </div>
    `;

    this.modalRoot.querySelectorAll('input[data-angle]').forEach((input) => {
      input.addEventListener('change', async (e) => {
        const angle = e.target.getAttribute('data-angle');
        const file = e.target.files?.[0];
        if (!file) return;
        await this.faceMapper.setPhotoAngleFromFile(angle, file);
        const badge = this.modalRoot.querySelector(`[data-status="${angle}"]`);
        if (badge) {
          badge.textContent = '(Photo Projected)';
          badge.style.color = '#43b572';
        }
      });
    });

    this.modalRoot.querySelector('#btn-face-inspect')?.addEventListener('click', () => {
      this.close();
      this.cameraRig?.setMode('ORBIT_INSPECT');
    });

    this.modalRoot.querySelector('#btn-face-close')?.addEventListener('click', () => {
      this.close();
    });
  }

  close() {
    if (!this.modalRoot) return;
    this.isOpen = false;
    this.modalRoot.classList.add('hidden');
    this.modalRoot.innerHTML = '';
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }
}
