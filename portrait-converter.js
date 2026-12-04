(() => {
  'use strict';

  const COLS = 220;
  const ROWS = 92;
  const SRC_W = 1024;
  const SRC_H = 576;
  const CW = SRC_W / COLS;
  const CH = SRC_H / ROWS;
  const RAMP = ' .,:;-~=+*!?#%@08&$';

  const R_HAIR = 1;
  const R_FACE = 2;
  const R_BODY = 7;

  const fileInput = document.getElementById('photo-input');
  const chooseBtn = document.getElementById('choose-photo-btn');
  const colorBtn = document.getElementById('color-toggle-btn');
  const replayBtn = document.getElementById('replay-btn');
  const controls = document.getElementById('controls');
  const dropOverlay = document.getElementById('drop-overlay');

  let idleTimer = null;
  function bumpControls() {
    controls.classList.remove('idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      controls.classList.add('idle');
    }, 4000);
  }
  window.addEventListener('pointermove', bumpControls, { passive: true });
  window.addEventListener('pointerdown', bumpControls, { passive: true });
  bumpControls();

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function boostSaturation(r, g, b, satFactor) {
    const gray = 0.299 * r + 0.587 * g + 0.114 * b;
    return [
      clamp(Math.round(gray + (r - gray) * satFactor), 0, 255),
      clamp(Math.round(gray + (g - gray) * satFactor), 0, 255),
      clamp(Math.round(gray + (b - gray) * satFactor), 0, 255),
    ];
  }

  function convertImageToPortraitData(img) {
    const off = document.createElement('canvas');
    off.width = SRC_W;
    off.height = SRC_H;
    const octx = off.getContext('2d', { willReadFrequently: true });
    octx.fillStyle = '#000000';
    octx.fillRect(0, 0, SRC_W, SRC_H);

    // Aspect-fit image cleanly inside 1024x576 centered
    const scale = Math.min(SRC_W / img.naturalWidth, SRC_H / img.naturalHeight);
    const drawW = Math.round(img.naturalWidth * scale);
    const drawH = Math.round(img.naturalHeight * scale);
    const drawX = Math.round((SRC_W - drawW) * 0.5);
    const drawY = Math.round((SRC_H - drawH) * 0.5);

    octx.drawImage(img, drawX, drawY, drawW, drawH);
    const pixels = octx.getImageData(0, 0, SRC_W, SRC_H).data;

    // First pass: compute per-cell average RGB & raw luminance
    const cellAvgR = new Float32Array(COLS * ROWS);
    const cellAvgG = new Float32Array(COLS * ROWS);
    const cellAvgB = new Float32Array(COLS * ROWS);
    const cellRawL = new Float32Array(COLS * ROWS);

    for (let r = 0; r < ROWS; r++) {
      const y0 = Math.floor(r * CH);
      const y1 = Math.max(y0 + 1, Math.floor((r + 1) * CH));
      for (let c = 0; c < COLS; c++) {
        const x0 = Math.floor(c * CW);
        const x1 = Math.max(x0 + 1, Math.floor((c + 1) * CW));
        let sr = 0, sg = 0, sb = 0, cnt = 0;
        for (let y = y0; y < y1; y++) {
          const rowOff = y * SRC_W;
          for (let x = x0; x < x1; x++) {
            const p = (rowOff + x) * 4;
            sr += pixels[p];
            sg += pixels[p + 1];
            sb += pixels[p + 2];
            cnt++;
          }
        }
        const k = r * COLS + c;
        const ar = sr / cnt;
        const ag = sg / cnt;
        const ab = sb / cnt;
        cellAvgR[k] = ar;
        cellAvgG[k] = ag;
        cellAvgB[k] = ab;
        cellRawL[k] = 0.299 * ar + 0.587 * ag + 0.114 * ab;
      }
    }

    // Second pass: local high-pass detail + colorful ASCII cell export
    const cells = [];
    let faceSumX = 0, faceSumY = 0, faceWeightSum = 0;

    for (let r = 0; r < ROWS; r++) {
      const cy = (r + 0.5) * CH;
      for (let c = 0; c < COLS; c++) {
        const cx = (c + 0.5) * CW;
        // Skip black letterbox margins outside the fitted image
        if (cx < drawX + 1 || cx > drawX + drawW - 1 || cy < drawY + 1 || cy > drawY + drawH - 1) {
          continue;
        }

        const k = r * COLS + c;
        const rawL = cellRawL[k];

        // 3x3 neighborhood mean for local edge/detail enhancement
        let nbSum = 0, nbCnt = 0;
        for (let dr = -1; dr <= 1; dr++) {
          const nr = r + dr;
          if (nr < 0 || nr >= ROWS) continue;
          for (let dc = -1; dc <= 1; dc++) {
            const nc = c + dc;
            if (nc < 0 || nc >= COLS) continue;
            nbSum += cellRawL[nr * COLS + nc];
            nbCnt++;
          }
        }
        const highpass = rawL - nbSum / nbCnt;

        // Normalized position inside the uploaded image (0..1)
        const u = (cx - drawX) / Math.max(1, drawW);
        const vNorm = (cy - drawY) / Math.max(1, drawH);

        // Estimate semantic region for subtle living motion
        const distFromFaceCenter = Math.hypot((u - 0.5) / 0.23, (vNorm - 0.37) / 0.24);
        let region = R_BODY;
        let hw = 0;
        let hs = 0;
        let hz = 0;
        let isEdge = 0;

        if (vNorm < 0.24 || (distFromFaceCenter > 1.05 && vNorm < 0.72)) {
          region = R_HAIR;
          hw = Math.round(clamp((distFromFaceCenter - 0.7) * 0.75, 0.12, 0.95) * 100);
          hz = vNorm < 0.24 ? 0 : (u < 0.5 ? 1 : 2);
          hs = Math.floor((u * 12 + Math.sin(vNorm * 6) * 0.8)) % 12;
          if (u < 0.08 || u > 0.92) isEdge = 1;
        } else if (distFromFaceCenter <= 1.05) {
          region = R_FACE;
        } else {
          region = R_BODY;
        }

        // Lift dark tones gently so colorful details remain visible on #000000
        const shaped = clamp(Math.pow(clamp((rawL + highpass * 1.45) / 255, 0.02, 1), 0.86) * 255, 0, 255);
        if (shaped < 14) continue;

        const idx = clamp(Math.round((shaped / 255) * (RAMP.length - 1)), 1, RAMP.length - 1);
        const lum = clamp(Math.round(42 + shaped * 0.84), 24, 255);

        // Boost color saturation & normalize brightness to match lum
        const [sr, sg, sb] = boostSaturation(cellAvgR[k], cellAvgG[k], cellAvgB[k], 1.22);
        const baseColorLum = Math.max(18, 0.299 * sr + 0.587 * sg + 0.114 * sb);
        const scaleC = lum / baseColorLum;
        const cr = clamp(Math.round(sr * scaleC), 0, 255);
        const cg = clamp(Math.round(sg * scaleC), 0, 255);
        const cb = clamp(Math.round(sb * scaleC), 0, 255);

        cells.push([c, r, idx, lum, region, hw, hs, hz, isEdge, 0, cr, cg, cb]);

        // Accumulate upper-center centroid for cinematic zoom target
        if (vNorm > 0.16 && vNorm < 0.58 && u > 0.22 && u < 0.78) {
          const w = shaped / 255;
          faceSumX += cx * w;
          faceSumY += cy * w;
          faceWeightSum += w;
        }
      }
    }

    const fcX = faceWeightSum > 0 ? faceSumX / faceWeightSum : drawX + drawW * 0.5;
    const fcY = faceWeightSum > 0 ? faceSumY / faceWeightSum : drawY + drawH * 0.36;

    return {
      cols: COLS,
      rows: ROWS,
      srcW: SRC_W,
      srcH: SRC_H,
      ramp: RAMP,
      centered: true,
      colorful: true,
      faceCenter: [fcX / SRC_W, fcY / SRC_H],
      eyes: {
        left: { cx: (fcX - drawW * 0.08) / SRC_W, cy: (fcY - drawH * 0.03) / SRC_H, rx: 0.03, ry: 0.02 },
        right: { cx: (fcX + drawW * 0.08) / SRC_W, cy: (fcY - drawH * 0.03) / SRC_H, rx: 0.03, ry: 0.02 },
      },
      cells,
    };
  }

  function handleImageFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const data = convertImageToPortraitData(img);
      URL.revokeObjectURL(url);
      if (window.__WALLPAPER__) {
        window.__WALLPAPER__.loadPortraitData(data, { colorMode: true });
        colorBtn.disabled = false;
        updateColorButton(true);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  function updateColorButton(isOn) {
    colorBtn.textContent = isOn ? 'Color: On' : 'Color: Off';
    colorBtn.setAttribute('aria-pressed', String(isOn));
    colorBtn.classList.toggle('active', isOn);
  }

  chooseBtn.addEventListener('click', () => {
    fileInput.value = '';
    fileInput.click();
  });

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) handleImageFile(file);
  });

  colorBtn.addEventListener('click', () => {
    if (!window.__WALLPAPER__) return;
    const next = !window.__WALLPAPER__.getColorMode();
    window.__WALLPAPER__.setColorMode(next);
    updateColorButton(next);
  });

  replayBtn.addEventListener('click', () => {
    if (window.__WALLPAPER__) window.__WALLPAPER__.replay();
  });

  // Drag & drop support anywhere on the page
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragDepth++;
    dropOverlay.classList.add('visible');
  });
  window.addEventListener('dragover', (e) => {
    e.preventDefault();
  });
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropOverlay.classList.remove('visible');
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    dropOverlay.classList.remove('visible');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) handleImageFile(file);
  });

  // Disable color toggle if initial portrait-data.js has no RGB data
  const initialHasColor = Boolean(
    window.PORTRAIT_DATA &&
    window.PORTRAIT_DATA.cells &&
    window.PORTRAIT_DATA.cells.length > 0 &&
    window.PORTRAIT_DATA.cells[0].length >= 13
  );
  if (!initialHasColor) {
    colorBtn.disabled = true;
    colorBtn.title = 'Choose a photo to enable colorful ASCII mode';
    updateColorButton(false);
  } else {
    updateColorButton(true);
  }
})();
