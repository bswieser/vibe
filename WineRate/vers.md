# WineRate & MicroBartender — Version Archaeology (`vers.md`)

| Version / Asset | Origin | Date | Notes |
| :--- | :--- | :--- | :--- |
| **v0.9 Tasting Guide (`winerate.html`)** | `D:\legacy\turf\WineRate\winerate.html` | 1997 | Original Octavian Micro Development sensory tasting reference guide explaining all 12 wine evaluation criteria (Appearance through Overall Quality). |
| **v0.95 MicroBartender Data (`smb.dat`, `post-sc.txt`)** | `D:\legacy\turf\octavian\cgi-ubin-data\` | 1997 | Original binary ingredient taxonomy tree (`121` nodes across spirits, liqueurs, wines, beers, mixers, garnishes) and event bar stocking guidance notes. |
| **v1.1 Java Applet (`winerate.java`)** | `D:\legacy\turf\WineRate\winerate.java` | 1999 | Original Java 1.1 AWT applet implementing the exact 12-criterion weighted scorer (`80` raw points scaled via `floor(raw * 100 / 80)` across `Bad / Poor / Okay / Good / Excellent`). |
| **v2.0 HTML5 Sommelier Suite** | `D:\legacy\projects\winerate` | 2026-12 | Zero-dependency ES-module modernization preserving exact 1999 scoring weights, adding live SVG 0–100 Score Dial, 6-Axis Sensory Radar, localStorage Tasting Cellar with 2-wine comparative overlay, CSV/JSON export & import, MicroBartender Stocking Calculator, and searchable 121-node `smb.dat` Ingredient Explorer. |
| **v2.1 Vibe Hub Standalone Release (Current)** | `WineRate/` (`index.html`, `engine.js`, `app.js`, `styles.css`) | 2026-12 | Promoted and flattened to standalone Vibe Hub layout (`../vibe.htm` navigation, `window.__winerateApp` test hook, Node unit suite + headless browser smoke test + live screenshots). |
