# ✨ Living ASCII Portrait

An interactive, real-time animated ASCII portrait rendered on an HTML5 Canvas. It converts a portrait photograph into a `220×92` monochrome/silver ASCII character grid with region-aware animations—bringing the subject to life with a top-to-bottom particle materialization reveal, cinematic face zoom, flowing hair waves, natural blinking and cursor-tracking eyes, subtle breathing, and interactive cursor ripples.

## 🌌 Features

- **Top-to-Bottom Materialization (`0–5s`)** – Falling ASCII glyphs and ambient digital dust progressively assemble the portrait on a pure `#000000` canvas.
- **Cinematic Face Zoom (`7–10.4s`)** – Smoothly transitions from the full-body composition to an intimate close-up framed on the face, eyes, and hand, followed by a subtle micro-breathing drift.
- **Flowing Hair & Stray Particles** – Multi-layered harmonic wind waves animate crown, cascade, and shoulder hair strands independently, with occasional stray characters drifting and returning.
- **Realistic ASCII Eyes** – Irregular natural blinking with curved eyelid shading and smooth cursor-tracked gaze + specular catchlight shimmer.
- **Interactive Cursor & Ripples** – Moving or clicking the pointer gently parts nearby characters with spring-damper physics and spawns concentric ASCII ripple waves.
- **Silver-White Highlight Bloom** – Lightweight offscreen bloom pass adds a soft glow to bright highlights and eye catchlights at 60 FPS.
- **Responsive HiDPI Canvas** – Scales cleanly across desktop and mobile viewports with `devicePixelRatio` support.

## 🛠️ Tech Stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript (HTML5 Canvas API, typed arrays for zero-GC rendering)
- **Data Pipeline (Optional):** Python 3, Pillow (`PIL`), NumPy

## 📁 Project Structure

```text
My-Living-ASCII-Portrait/
│
├── index.html                    # Full-screen canvas host page
├── styles.css                    # Pure black viewport styling
├── portrait-data.js              # Precomputed 220×92 ASCII grid & region metadata
├── wallpaper.js                  # 60 FPS animation, physics, eye & camera engine
├── input_new.jpg.jpg             # Source portrait photograph
├── tools/
│   ├── build_portrait_data.py    # Python generator (region masks + tone mapping)
│   ├── ascii_preview_tuned.png   # Static ASCII render preview
│   └── mask_preview.png          # Color-coded region mask verification
└── README.md
```

## 🚀 Running Locally

You can run the project with any static file server (no build step required):

### Option 1: Python HTTP Server
```bash
python -m http.server 8765
```
Then open `http://localhost:8765` in your browser.

### Option 2: VS Code Live Server
1. Open the project folder in Visual Studio Code.
2. Right-click `index.html` and select **Open with Live Server**.

## ⚙️ Regenerating `portrait-data.js` (Optional)

If you want to swap in a different portrait or tune contrast/region masks:

1. Install Python dependencies:
   ```bash
   python -m pip install Pillow numpy
   ```
2. Place your portrait image in the project root (or update `IMG_PATH` and the region polygons/landmarks in `tools/build_portrait_data.py`).
3. Run the generator:
   ```bash
   python tools/build_portrait_data.py
   ```
4. Inspect `tools/ascii_preview_tuned.png` and `tools/mask_preview.png` to verify alignment, then refresh the browser.

## 🎨 How It Works

1. **Segmentation & Tone Mapping:** `tools/build_portrait_data.py` isolates the subject from the background, maps pixels into 7 semantic regions (`hair`, `face`, `left eye`, `right eye`, `bindi`, `hand`, `body`), and exports compact cell tuples into `portrait-data.js`.
2. **Real-Time Simulation:** `wallpaper.js` evaluates each cell independently across a unified timeline—handling materialization, wind-driven hair waves, eyelid/iris math, breathing offsets, and cursor spring-damper displacement—before rendering luminance-bucketed ASCII characters and a soft bloom pass.
