/**
 * @file Theogny/theogny-sprites.js
 * @description Crisp retro Classic Mac 16-color & 1-bit B&W pixel-art icon synthesizer
 * for Theogny. Generates exact 46x31 unit/god/delegation sprites (matching authentic
 * zeus-c.gif, boat-b.gif, wagon-b.gif) and 24x24 Mythic Relic & City Building badges.
 * Zero DOM dependencies — operates purely on RGBA Uint8ClampedArray pixel grids.
 */

export const PIECE_WIDTH = 46;
export const PIECE_HEIGHT = 31;
export const BADGE_SIZE = 24;

// Classic Mac 16-color inspired mythological palette
export const PALETTE = Object.freeze({
    T: null,                  // Transparent
    K: [18, 18, 22, 255],     // Crisp black outline
    W: [248, 248, 244, 255],  // Pure marble white
    L: [204, 208, 214, 255],  // Light silver / marble shade
    S: [130, 138, 148, 255],  // Steel / slate gray
    D: [64, 68, 78, 255],     // Dark iron / charcoal
    P: [245, 200, 158, 255],  // Warm skin tone
    p: [212, 156, 114, 255],  // Shaded skin tone
    Y: [255, 224, 66, 255],   // Bright gold / sun
    G: [218, 162, 32, 255],   // Rich bronze / gold shade
    O: [224, 118, 36, 255],   // Amber / flame orange
    R: [206, 44, 48, 255],    // Spartan crimson
    r: [136, 24, 34, 255],    // Deep wine / shadow red
    B: [56, 128, 224, 255],   // Aegean azure blue
    b: [28, 66, 148, 255],    // Deep navy sea
    C: [68, 206, 212, 255],   // Seafoam / Poseidon teal
    E: [54, 174, 82, 255],    // Laurel / emerald green
    e: [30, 108, 48, 255],    // Deep olive green
    V: [158, 86, 208, 255],   // Royal Tyrian violet
    v: [88, 42, 132, 255],    // Deep underworld purple
    M: [244, 132, 176, 255],  // Rose / Aphrodite pink
    N: [152, 98, 52, 255],    // Cedar / warm wood
    n: [96, 58, 28, 255],     // Dark oak wood
    H: [244, 232, 194, 255]   // Linen / parchment cream
});

export const GOD_IDS = Object.freeze([
    'zeus', 'nemesis', 'ares', 'hera', 'artemis', 'apollo',
    'aphrodite', 'eros', 'hades', 'thanatos', 'hypnos', 'morpheus',
    'themis', 'aesculapius', 'hermes', 'athena', 'poseidon', 'hephaestus'
]);

export const UNIT_IDS = Object.freeze([
    'hoplite', 'horse', 'archer', 'boat', 'wagon', 'hero', 'oracle', 'delegation'
]);

export const RELIC_IDS = Object.freeze([
    'golden_fleece', 'aegis_of_athena', 'bow_of_apollo', 'winged_sandals',
    'helm_of_hades', 'trident_of_poseidon', 'spear_of_ares', 'staff_of_aesculapius'
]);

export const BUILDING_IDS = Object.freeze([
    'agora', 'walls', 'barracks', 'temple', 'shipyard'
]);

export const SPRITE_META = Object.freeze({
    // 18 Gods (zeus keeps authentic original GIF, also has fallback metadata here)
    zeus:        { label: 'Zeus',        category: 'god',      width: 46, height: 31, authentic: true },
    nemesis:     { label: 'Nemesis',     category: 'god',      width: 46, height: 31 },
    ares:        { label: 'Ares',        category: 'god',      width: 46, height: 31 },
    hera:        { label: 'Hera',        category: 'god',      width: 46, height: 31 },
    artemis:     { label: 'Artemis',     category: 'god',      width: 46, height: 31 },
    apollo:      { label: 'Apollo',      category: 'god',      width: 46, height: 31 },
    aphrodite:   { label: 'Aphrodite',   category: 'god',      width: 46, height: 31 },
    eros:        { label: 'Eros',        category: 'god',      width: 46, height: 31 },
    hades:       { label: 'Hades',       category: 'god',      width: 46, height: 31 },
    thanatos:    { label: 'Thanatos',    category: 'god',      width: 46, height: 31 },
    hypnos:      { label: 'Hypnos',      category: 'god',      width: 46, height: 31 },
    morpheus:    { label: 'Morpheus',    category: 'god',      width: 46, height: 31 },
    themis:      { label: 'Themis',      category: 'god',      width: 46, height: 31 },
    aesculapius: { label: 'Aesculapius', category: 'god',      width: 46, height: 31 },
    hermes:      { label: 'Hermes',      category: 'god',      width: 46, height: 31 },
    athena:      { label: 'Athena',      category: 'god',      width: 46, height: 31 },
    poseidon:    { label: 'Poseidon',    category: 'god',      width: 46, height: 31 },
    hephaestus:  { label: 'Hephaestus',  category: 'god',      width: 46, height: 31 },
    // Units & Leaders
    hoplite:     { label: 'Hoplite',     category: 'unit',     width: 46, height: 31 },
    horse:       { label: 'Horse',       category: 'unit',     width: 46, height: 31 },
    archer:      { label: 'Archer',      category: 'unit',     width: 46, height: 31 },
    boat:        { label: 'Boat',        category: 'unit',     width: 46, height: 31, authenticBw: true },
    wagon:       { label: 'Wagon',       category: 'unit',     width: 46, height: 31, authenticBw: true },
    hero:        { label: 'Hero',        category: 'unit',     width: 46, height: 31 },
    oracle:      { label: 'Oracle',      category: 'unit',     width: 46, height: 31 },
    delegation:  { label: 'Delegation',  category: 'unit',     width: 46, height: 31 },
    // 8 Mythic Relics
    golden_fleece:        { label: 'Golden Fleece',        category: 'relic',    width: 24, height: 24 },
    aegis_of_athena:      { label: 'Aegis of Athena',      category: 'relic',    width: 24, height: 24 },
    bow_of_apollo:        { label: 'Bow of Apollo',        category: 'relic',    width: 24, height: 24 },
    winged_sandals:       { label: 'Winged Sandals',       category: 'relic',    width: 24, height: 24 },
    helm_of_hades:        { label: 'Helm of Hades',        category: 'relic',    width: 24, height: 24 },
    trident_of_poseidon:  { label: 'Trident of Poseidon',  category: 'relic',    width: 24, height: 24 },
    spear_of_ares:        { label: 'Spear of Ares',        category: 'relic',    width: 24, height: 24 },
    staff_of_aesculapius: { label: 'Staff of Aesculapius', category: 'relic',    width: 24, height: 24 },
    // 5 City Buildings
    agora:       { label: 'Agora',       category: 'building', width: 24, height: 24 },
    walls:       { label: 'City Walls',  category: 'building', width: 24, height: 24 },
    barracks:    { label: 'Barracks',    category: 'building', width: 24, height: 24 },
    temple:      { label: 'Temple',      category: 'building', width: 24, height: 24 },
    shipyard:    { label: 'Shipyard',    category: 'building', width: 24, height: 24 }
});

/**
 * Crisp integer pixel buffer with retro 1px drawing primitives.
 */
class PixelGrid {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.cells = new Array(width * height).fill(null);
    }

    set(x, y, code) {
        const ix = Math.round(x);
        const iy = Math.round(y);
        if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return;
        this.cells[iy * this.width + ix] = code;
    }

    get(x, y) {
        if (x < 0 || x >= this.width || y < 0 || y >= this.height) return null;
        return this.cells[y * this.width + x];
    }

    rect(x, y, w, h, code) {
        for (let yy = y; yy < y + h; yy++) {
            for (let xx = x; xx < x + w; xx++) {
                this.set(xx, yy, code);
            }
        }
    }

    line(x0, y0, x1, y1, code) {
        let ix0 = Math.round(x0), iy0 = Math.round(y0);
        const ix1 = Math.round(x1), iy1 = Math.round(y1);
        const dx = Math.abs(ix1 - ix0);
        const dy = Math.abs(iy1 - iy0);
        const sx = ix0 < ix1 ? 1 : -1;
        const sy = iy0 < iy1 ? 1 : -1;
        let err = dx - dy;
        while (true) {
            this.set(ix0, iy0, code);
            if (ix0 === ix1 && iy0 === iy1) break;
            const e2 = 2 * err;
            if (e2 > -dy) { err -= dy; ix0 += sx; }
            if (e2 < dx) { err += dx; iy0 += sy; }
        }
    }

    ellipse(cx, cy, rx, ry, code) {
        const minX = Math.floor(cx - rx), maxX = Math.ceil(cx + rx);
        const minY = Math.floor(cy - ry), maxY = Math.ceil(cy + ry);
        for (let y = minY; y <= maxY; y++) {
            for (let x = minX; x <= maxX; x++) {
                const nx = (x - cx) / rx;
                const ny = (y - cy) / ry;
                if (nx * nx + ny * ny <= 1.0) this.set(x, y, code);
            }
        }
    }

    tri(x0, y0, x1, y1, x2, y2, code) {
        const minX = Math.floor(Math.min(x0, x1, x2));
        const maxX = Math.ceil(Math.max(x0, x1, x2));
        const minY = Math.floor(Math.min(y0, y1, y2));
        const maxY = Math.ceil(Math.max(y0, y1, y2));
        const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
        if (area === 0) return;
        for (let y = minY; y <= maxY; y++) {
            for (let x = minX; x <= maxX; x++) {
                const w0 = (x1 - x) * (y2 - y) - (x2 - x) * (y1 - y);
                const w1 = (x2 - x) * (y0 - y) - (x0 - x) * (y2 - y);
                const w2 = (x0 - x) * (y1 - y) - (x1 - x) * (y0 - y);
                if ((area > 0 && w0 >= 0 && w1 >= 0 && w2 >= 0) ||
                    (area < 0 && w0 <= 0 && w1 <= 0 && w2 <= 0)) {
                    this.set(x, y, code);
                }
            }
        }
    }

    /**
     * Adds a crisp 1px black pixel-art outline around every non-transparent pixel.
     */
    outline(code = 'K') {
        const copy = this.cells.slice();
        const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                if (copy[y * this.width + x] !== null) continue;
                for (const [dx, dy] of dirs) {
                    const nx = x + dx, ny = y + dy;
                    if (nx >= 0 && nx < this.width && ny >= 0 && ny < this.height) {
                        if (copy[ny * this.width + nx] !== null) {
                            this.cells[y * this.width + x] = code;
                            break;
                        }
                    }
                }
            }
        }
    }

    toRGBA(style = 'color') {
        const out = new Uint8ClampedArray(this.width * this.height * 4);
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                const code = this.cells[y * this.width + x];
                if (!code || !PALETTE[code]) continue;
                const i = (y * this.width + x) * 4;
                if (style === 'bw') {
                    // Authentic 1-bit Classic Mac look: crisp black outline & dark accents, white interior, subtle checkerboard mid-tones
                    const [r, g, b] = PALETTE[code];
                    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
                    let isBlack;
                    if (code === 'K' || luma < 72) isBlack = true;
                    else if (luma > 168) isBlack = false;
                    else isBlack = ((x + y) & 1) === 0; // Classic Mac 50% stipple!
                    const v = isBlack ? 0 : 255;
                    out[i] = v; out[i + 1] = v; out[i + 2] = v; out[i + 3] = 255;
                } else {
                    const [r, g, b, a] = PALETTE[code];
                    out[i] = r; out[i + 1] = g; out[i + 2] = b; out[i + 3] = a;
                }
            }
        }
        return { width: this.width, height: this.height, data: out };
    }
}

// --- Shared God Bust Helper (matches zeus-c.gif 46x31 proportions!) ---
function drawGodBust(g, {
    cx = 23,
    skin = 'P',
    skinShade = 'p',
    hair = 'S',
    hairHi = 'L',
    beard = null,
    beardHi = null,
    robe = 'W',
    robeShade = 'L',
    eyes = 'K',
    female = false
}) {
    // Shoulders / draped chiton
    g.ellipse(cx, 28, 10, 4.5, robe);
    g.ellipse(cx - 2, 29, 7, 3, robeShade);
    g.rect(cx - 3, 21, 6, 5, skinShade);
    g.rect(cx - 2, 21, 4, 4, skin);

    // Back hair volume
    if (female) {
        g.ellipse(cx, 15, 8.5, 9, hair);
        g.ellipse(cx - 4, 21, 3.5, 5, hair);
        g.ellipse(cx + 4, 21, 3.5, 5, hair);
        g.line(cx - 6, 13, cx - 5, 22, hairHi);
    } else {
        g.ellipse(cx, 13, 8, 7.5, hair);
        g.line(cx - 6, 10, cx - 6, 16, hairHi);
    }

    // Face oval
    g.ellipse(cx, 14.5, 5.5, 6.2, skin);
    g.line(cx - 4, 14, cx - 4, 18, skinShade);
    // Eyes & nose
    g.set(cx - 2, 13, eyes);
    g.set(cx + 2, 13, eyes);
    g.set(cx, 15, skinShade);
    g.set(cx, 16, skinShade);
    // Mouth
    g.line(cx - 1, 18, cx + 1, 18, female ? 'M' : skinShade);

    // Beard if bearded god
    if (beard) {
        g.tri(cx - 5, 16, cx + 5, 16, cx, 25, beard);
        g.line(cx - 2, 17, cx + 2, 17, beardHi || beard);
        g.line(cx - 1, 19, cx + 1, 19, beardHi || beard);
        g.set(cx, 18, 'M');
    }
}

function drawSmallWing(g, x, y, dir, fill = 'W', shade = 'L') {
    g.tri(x, y, x + dir * 9, y - 6, x + dir * 7, y + 3, fill);
    g.line(x + dir * 2, y, x + dir * 8, y - 3, shade);
    g.line(x + dir * 2, y + 2, x + dir * 6, y + 1, shade);
}

// --- 18 GOD SPRITES (46 x 31) ---
const DRAWERS = {
    zeus(g) {
        // Fallback matching authentic zeus-c.gif (authentic GIF is used by default)
        drawGodBust(g, { cx: 22, hair: 'S', hairHi: 'L', beard: 'D', beardHi: 'S', robe: 'W' });
        g.tri(17, 9, 22, 3, 27, 9, 'Y');
        g.line(18, 9, 26, 9, 'O');
        // Lightning bolt beside Zeus
        g.line(33, 4, 30, 12, 'Y');
        g.line(30, 12, 35, 12, 'Y');
        g.line(35, 12, 31, 22, 'Y');
        g.line(31, 22, 34, 15, 'O');
    },
    nemesis(g) {
        drawGodBust(g, { cx: 20, hair: 'D', hairHi: 'S', robe: 'v', robeShade: 'D', female: true });
        // Hooded mantle
        g.ellipse(20, 10, 8, 5, 'v');
        g.line(13, 10, 13, 24, 'v');
        g.line(27, 10, 27, 24, 'v');
        g.line(15, 8, 25, 8, 'V');
        // Balanced silver scales of retribution on right
        g.line(35, 6, 35, 24, 'L');
        g.line(29, 9, 41, 9, 'Y');
        g.line(29, 9, 27, 15, 'S'); g.line(29, 9, 31, 15, 'S'); g.rect(27, 15, 5, 2, 'Y');
        g.line(41, 9, 39, 15, 'S'); g.line(41, 9, 43, 15, 'S'); g.rect(39, 15, 5, 2, 'Y');
    },
    ares(g) {
        drawGodBust(g, { cx: 23, hair: 'r', robe: 'R', robeShade: 'r', eyes: 'Y' });
        // Towering crimson horsehair crest
        g.ellipse(23, 5, 8, 3.5, 'R');
        g.ellipse(22, 4, 6, 2, 'O');
        // Bronze Corinthian war helmet
        g.ellipse(23, 12, 6.5, 5.5, 'G');
        g.rect(18, 12, 10, 8, 'G');
        g.rect(20, 13, 2, 2, 'K'); g.rect(25, 13, 2, 2, 'K'); // Eye slits
        g.rect(22, 12, 2, 7, 'Y'); // Nose guard
        // Crossed spears behind
        g.line(9, 4, 15, 25, 'N'); g.tri(8, 3, 11, 5, 8, 8, 'L');
        g.line(37, 4, 31, 25, 'N'); g.tri(38, 3, 35, 5, 38, 8, 'L');
    },
    hera(g) {
        drawGodBust(g, { cx: 21, hair: 'n', hairHi: 'N', robe: 'V', robeShade: 'v', female: true });
        // Tall golden queen's diadem
        g.rect(15, 7, 12, 3, 'Y');
        g.tri(16, 7, 18, 3, 20, 7, 'Y');
        g.tri(19, 7, 21, 2, 23, 7, 'Y');
        g.tri(22, 7, 24, 3, 26, 7, 'Y');
        g.set(21, 5, 'B'); g.set(18, 6, 'R'); g.set(24, 6, 'R');
        // Peacock feather scepter
        g.line(34, 8, 33, 26, 'G');
        g.ellipse(35, 8, 4.5, 5, 'E');
        g.ellipse(35, 8, 2.5, 3, 'B');
        g.set(35, 8, 'Y');
    },
    artemis(g) {
        drawGodBust(g, { cx: 20, hair: 'N', hairHi: 'G', robe: 'E', robeShade: 'e', female: true });
        // Silver crescent moon crown
        g.ellipse(20, 6, 4, 3, 'W');
        g.ellipse(20, 5, 3, 2.5, 'T');
        // Silver bow on right
        g.line(31, 5, 36, 15, 'L');
        g.line(36, 15, 31, 25, 'L');
        g.line(31, 5, 31, 25, 'W');
        g.line(28, 15, 38, 15, 'N');
        g.set(39, 15, 'L');
    },
    apollo(g) {
        drawGodBust(g, { cx: 21, hair: 'Y', hairHi: 'W', robe: 'W', robeShade: 'Y' });
        // Sunburst rays behind head
        for (const [dx, dy] of [[-10, -4], [-8, -9], [0, -11], [8, -9], [10, -4]]) {
            g.line(21, 10, 21 + dx, 10 + dy, 'Y');
        }
        // Laurel crown
        g.line(16, 10, 26, 10, 'E');
        g.set(17, 9, 'E'); g.set(25, 9, 'E');
        // Golden lyre on right
        g.rect(33, 18, 7, 3, 'G');
        g.line(33, 18, 32, 10, 'Y');
        g.line(39, 18, 40, 10, 'Y');
        g.line(32, 10, 40, 10, 'Y');
        g.line(35, 11, 35, 18, 'W');
        g.line(37, 11, 37, 18, 'W');
    },
    aphrodite(g) {
        // Scallop shell halo behind (rose ribs stay crisp in both Color and 1-bit Mac B&W)
        g.ellipse(23, 17, 13, 11, 'M');
        g.line(23, 27, 13, 10, 'R');
        g.line(23, 27, 18, 7, 'R');
        g.line(23, 27, 23, 6, 'R');
        g.line(23, 27, 28, 7, 'R');
        g.line(23, 27, 33, 10, 'R');
        drawGodBust(g, { cx: 23, hair: 'Y', hairHi: 'H', robe: 'W', robeShade: 'M', female: true });
        g.set(23, 23, 'W'); // Pearl necklace
        g.set(21, 22, 'W'); g.set(25, 22, 'W');
    },
    eros(g) {
        drawSmallWing(g, 15, 16, -1, 'W', 'M');
        drawSmallWing(g, 29, 16, 1, 'W', 'M');
        drawGodBust(g, { cx: 22, hair: 'Y', hairHi: 'O', robe: 'M', robeShade: 'R' });
        // Tiny golden heart-arrow across chest
        g.line(15, 25, 31, 19, 'Y');
        g.rect(30, 18, 3, 2, 'R');
        g.set(31, 20, 'R');
    },
    hades(g) {
        drawGodBust(g, { cx: 21, skin: 'L', skinShade: 'S', hair: 'D', hairHi: 'v', beard: 'D', beardHi: 'v', robe: 'v', robeShade: 'D', eyes: 'C' });
        // Jagged obsidian crown
        g.rect(16, 7, 10, 3, 'D');
        g.line(16, 7, 15, 3, 'V');
        g.line(21, 7, 21, 2, 'V');
        g.line(26, 7, 27, 3, 'V');
        // Two-pronged Bident on right
        g.line(36, 12, 36, 27, 'D');
        g.line(33, 5, 33, 12, 'S');
        g.line(39, 5, 39, 12, 'S');
        g.line(33, 12, 39, 12, 'S');
        g.set(33, 4, 'V'); g.set(39, 4, 'V');
    },
    thanatos(g) {
        drawSmallWing(g, 16, 15, -1, 'D', 'S');
        drawSmallWing(g, 28, 15, 1, 'D', 'S');
        // Hooded dark figure with pale skull visage
        g.ellipse(22, 14, 8, 9, 'D');
        g.ellipse(22, 27, 9, 4, 'D');
        g.ellipse(22, 14, 4.5, 5, 'W');
        g.rect(20, 13, 2, 2, 'K');
        g.rect(23, 13, 2, 2, 'K');
        g.set(22, 16, 'K');
        g.line(20, 18, 24, 18, 'S');
        // Inverted dying torch on right
        g.line(35, 10, 35, 21, 'N');
        g.ellipse(35, 24, 2.5, 3, 'O');
        g.set(35, 25, 'Y');
    },
    hypnos(g) {
        drawGodBust(g, { cx: 21, skin: 'H', skinShade: 'L', hair: 'b', hairHi: 'B', robe: 'b', robeShade: 'v' });
        // Closed peaceful eyes
        g.line(18, 14, 20, 14, 'K');
        g.line(22, 14, 24, 14, 'K');
        // Winged brow feathers
        g.line(15, 10, 10, 6, 'W'); g.line(15, 11, 11, 9, 'L');
        g.line(27, 10, 32, 6, 'W'); g.line(27, 11, 31, 9, 'L');
        // Red sleep poppy & crescent star
        g.line(36, 15, 36, 26, 'e');
        g.ellipse(36, 13, 3, 3, 'R');
        g.set(36, 13, 'K');
        g.set(9, 17, 'Y'); g.set(12, 21, 'Y');
    },
    morpheus(g) {
        // Swirling twilight dream aura
        g.ellipse(23, 16, 15, 11, 'v');
        drawSmallWing(g, 15, 14, -1, 'V', 'B');
        drawSmallWing(g, 31, 14, 1, 'V', 'B');
        // Mysterious twin-toned dream mask
        g.ellipse(23, 15, 6, 7.5, 'W');
        g.rect(23, 8, 6, 14, 'B');
        g.ellipse(23, 15, 5.5, 7, 'T');
        g.ellipse(23, 15, 5.5, 7, 'W');
        for (let y = 9; y <= 21; y++) {
            for (let x = 23; x <= 28; x++) {
                if (g.get(x, y) === 'W') g.set(x, y, 'B');
            }
        }
        g.rect(19, 13, 2, 2, 'v');
        g.rect(25, 13, 2, 2, 'Y');
        g.line(20, 18, 26, 18, 'v');
    },
    themis(g) {
        drawGodBust(g, { cx: 21, hair: 'G', hairHi: 'Y', robe: 'W', robeShade: 'H', female: true });
        // White blindfold of impartial justice
        g.rect(16, 12, 10, 2, 'W');
        g.line(16, 13, 26, 13, 'L');
        // Golden scales raised high
        g.line(35, 5, 35, 25, 'G');
        g.line(29, 8, 41, 8, 'Y');
        g.tri(27, 14, 31, 14, 29, 16, 'Y');
        g.tri(39, 14, 43, 14, 41, 16, 'Y');
        g.line(29, 8, 29, 14, 'Y');
        g.line(41, 8, 41, 14, 'Y');
    },
    aesculapius(g) {
        drawGodBust(g, { cx: 19, hair: 'L', hairHi: 'W', beard: 'L', beardHi: 'W', robe: 'W', robeShade: 'E' });
        // Rod of Asclepius (wooden staff + emerald serpent)
        g.line(34, 4, 34, 27, 'N');
        g.line(35, 4, 35, 27, 'n');
        g.line(31, 8, 38, 12, 'E');
        g.line(38, 12, 31, 17, 'E');
        g.line(31, 17, 38, 22, 'E');
        g.rect(31, 6, 3, 2, 'E');
        g.set(31, 6, 'Y'); // Serpent eye
    },
    hermes(g) {
        drawGodBust(g, { cx: 21, hair: 'N', hairHi: 'G', robe: 'B', robeShade: 'b' });
        // Winged bronze traveler's petasos hat
        g.ellipse(21, 9, 8.5, 2.5, 'G');
        g.ellipse(21, 7, 5, 3, 'Y');
        g.tri(14, 8, 8, 2, 13, 4, 'W');
        g.tri(28, 8, 34, 2, 29, 4, 'W');
        // Caduceus on right
        g.line(37, 8, 37, 26, 'Y');
        g.line(33, 9, 41, 9, 'W');
        g.line(34, 13, 40, 17, 'C');
        g.line(40, 13, 34, 17, 'C');
    },
    athena(g) {
        drawGodBust(g, { cx: 20, hair: 'n', robe: 'B', robeShade: 'b', eyes: 'C', female: true });
        // Tall Attic helmet with golden plume
        g.ellipse(20, 5, 6, 3, 'Y');
        g.ellipse(20, 9, 6, 3.5, 'G');
        g.line(15, 10, 25, 10, 'Y');
        // Wise Owl perched beside Athena
        g.ellipse(35, 16, 4.5, 6, 'N');
        g.ellipse(35, 17, 2.5, 4, 'H');
        g.rect(32, 12, 2, 2, 'Y');
        g.rect(36, 12, 2, 2, 'Y');
        g.set(33, 12, 'K'); g.set(37, 12, 'K');
        g.set(35, 14, 'O'); // Owl beak
    },
    poseidon(g) {
        drawGodBust(g, { cx: 19, hair: 'C', hairHi: 'W', beard: 'B', beardHi: 'C', robe: 'b', robeShade: 'B' });
        // Sea-coral golden crown
        g.rect(14, 7, 10, 2, 'Y');
        g.set(15, 5, 'Y'); g.set(19, 4, 'Y'); g.set(23, 5, 'Y');
        // Gleaming Trident on right
        g.line(35, 9, 35, 27, 'G');
        g.line(31, 4, 31, 11, 'C');
        g.line(35, 3, 35, 11, 'Y');
        g.line(39, 4, 39, 11, 'C');
        g.line(31, 11, 39, 11, 'Y');
    },
    hephaestus(g) {
        drawGodBust(g, { cx: 19, hair: 'n', beard: 'n', beardHi: 'N', robe: 'O', robeShade: 'r' });
        // Red smith's cap
        g.ellipse(19, 8, 6.5, 3.5, 'R');
        g.rect(14, 9, 10, 2, 'r');
        // Forge hammer & glowing anvil on right
        g.rect(30, 21, 11, 4, 'D');
        g.rect(32, 19, 7, 2, 'S');
        g.line(35, 17, 35, 8, 'N');
        g.rect(31, 6, 8, 4, 'S');
        g.set(33, 18, 'O'); g.set(37, 17, 'Y'); // Sparks!
    },

    // --- 8 UNITS, LEADERS & DELEGATION (46 x 31) ---
    hoplite(g) {
        // Diagonal spear (dory)
        g.line(9, 26, 36, 4, 'N');
        g.tri(35, 3, 39, 2, 37, 6, 'L');
        // Legs & greaves
        g.rect(19, 22, 3, 7, 'G');
        g.rect(24, 22, 3, 7, 'G');
        // Crimson tunic & bronze cuirass
        g.rect(18, 12, 10, 11, 'R');
        g.rect(19, 12, 8, 7, 'G');
        // Corinthian plumed helmet
        g.ellipse(23, 5, 6, 2.5, 'R');
        g.ellipse(23, 9, 4, 3.5, 'Y');
        g.rect(22, 8, 3, 2, 'K');
        // Large round bronze hoplon shield with Spartan lambda
        g.ellipse(17, 17, 6.5, 7, 'Y');
        g.ellipse(17, 17, 4.5, 5, 'R');
        g.line(15, 20, 17, 14, 'Y');
        g.line(17, 14, 19, 20, 'Y');
    },
    horse(g) {
        // Galloping warhorse body
        g.ellipse(23, 18, 9, 4.5, 'N');
        g.ellipse(22, 17, 7, 3, 'G');
        // Horse neck & head (facing right)
        g.tri(28, 16, 35, 9, 34, 17, 'N');
        g.ellipse(36, 11, 3.5, 2.2, 'N');
        g.set(37, 10, 'K');
        g.line(29, 11, 32, 8, 'n'); // Mane
        // Four striding legs
        g.line(16, 21, 12, 28, 'n');
        g.line(19, 22, 18, 28, 'N');
        g.line(27, 21, 31, 28, 'n');
        g.line(30, 20, 35, 27, 'N');
        // Tail
        g.line(14, 17, 9, 21, 'n');
        // Armored Greek rider + flowing blue cape + lance
        g.tri(18, 11, 10, 15, 14, 19, 'B');
        g.rect(20, 9, 6, 7, 'Y');
        g.ellipse(23, 6, 3, 3, 'G');
        g.line(20, 4, 24, 4, 'R');
        g.line(16, 13, 41, 6, 'L');
    },
    archer(g) {
        // Striding legs & leather tunic
        g.line(17, 21, 14, 28, 'n');
        g.line(21, 21, 24, 28, 'n');
        g.rect(16, 11, 7, 10, 'E');
        g.rect(17, 12, 5, 7, 'e');
        // Quiver of arrows on back
        g.line(14, 9, 16, 17, 'N');
        g.set(13, 8, 'W'); g.set(15, 8, 'W');
        // Head & pointed archer cap
        g.ellipse(20, 8, 3, 3, 'P');
        g.tri(16, 7, 20, 3, 23, 7, 'E');
        // Drawn arms + curved composite bow + nocked arrow
        g.line(22, 13, 30, 13, 'P');
        g.line(30, 5, 34, 13, 'N');
        g.line(34, 13, 30, 22, 'N');
        g.line(30, 5, 25, 13, 'H');
        g.line(25, 13, 30, 22, 'H');
        g.line(24, 13, 39, 13, 'Y');
        g.tri(38, 11, 41, 13, 38, 15, 'L');
    },
    boat(g) {
        // Colorized twin-sail Greek trireme honoring authentic boat-b.gif
        // Hull & curved stern + bronze ram prow
        g.tri(8, 22, 14, 18, 14, 23, 'Y'); // Ram
        g.rect(13, 18, 20, 5, 'N');
        g.rect(14, 19, 18, 3, 'n');
        g.line(33, 21, 38, 14, 'N'); // Curved stern
        g.line(32, 22, 37, 16, 'Y');
        // Oars
        for (let ox = 15; ox <= 30; ox += 3) {
            g.line(ox, 21, ox - 2, 26, 'H');
        }
        // Two billowing linen sails with crimson trim
        g.line(20, 6, 20, 18, 'n');
        g.tri(20, 7, 26, 11, 20, 16, 'H');
        g.line(20, 11, 25, 11, 'R');
        g.line(28, 6, 28, 18, 'n');
        g.tri(28, 7, 34, 11, 28, 16, 'H');
        g.line(28, 11, 33, 11, 'B');
        // Water ripple beneath
        g.line(10, 26, 36, 26, 'C');
    },
    wagon(g) {
        // Colorized covered supply wagon pulled by horses honoring wagon-b.gif
        // Covered canvas wagon on left
        g.ellipse(15, 15, 8, 5, 'H');
        g.rect(7, 15, 16, 6, 'N');
        g.rect(8, 16, 14, 3, 'G');
        // Spoked wheels
        g.ellipse(10, 23, 3, 3, 'n'); g.set(10, 23, 'Y');
        g.ellipse(20, 23, 3, 3, 'n'); g.set(20, 23, 'Y');
        // Harness shafts
        g.line(23, 19, 32, 19, 'n');
        // Pair of draft horses pulling right
        g.rect(28, 14, 8, 4, 'N');
        g.rect(35, 11, 3, 4, 'N');
        g.line(29, 18, 29, 23, 'n'); g.line(35, 18, 35, 23, 'n');
        g.rect(33, 18, 7, 4, 'n');
        g.rect(39, 15, 3, 4, 'n');
        g.line(34, 22, 34, 26, 'n'); g.line(39, 22, 39, 26, 'n');
    },
    hero(g) {
        // Billowing royal crimson cape
        g.tri(20, 11, 10, 26, 24, 26, 'R');
        g.tri(20, 13, 13, 25, 21, 25, 'r');
        // Legs & golden greaves
        g.rect(20, 22, 3, 6, 'Y');
        g.rect(25, 22, 3, 6, 'Y');
        // Gleaming bronze-gold torso armor
        g.rect(19, 12, 10, 10, 'Y');
        g.rect(21, 13, 6, 7, 'G');
        // Heroic crested golden helmet
        g.ellipse(24, 5, 7, 2.5, 'Y');
        g.line(18, 4, 29, 4, 'O');
        g.ellipse(24, 9, 4, 3.5, 'Y');
        g.set(25, 9, 'P');
        // Raised gleaming sword
        g.line(31, 15, 39, 5, 'W');
        g.line(32, 15, 40, 6, 'L');
        g.line(29, 14, 33, 17, 'Y'); // Crossguard
        // Starburst aura dot
        g.set(13, 6, 'Y'); g.set(36, 15, 'Y');
    },
    oracle(g) {
        // Glowing Delphic bronze tripod with prophetic mist on right
        g.line(34, 20, 32, 27, 'G');
        g.line(36, 20, 38, 27, 'G');
        g.line(35, 20, 35, 27, 'G');
        g.ellipse(35, 19, 4, 2, 'Y');
        g.ellipse(35, 14, 3, 4, 'C');
        g.set(35, 11, 'W');
        // Flowing white & Tyrian-violet chiton robes
        g.tri(19, 10, 11, 28, 27, 28, 'W');
        g.tri(19, 13, 15, 28, 23, 28, 'V');
        // Head, hood & laurel crown
        g.ellipse(19, 9, 4.5, 4.5, 'W');
        g.ellipse(19, 10, 3, 3, 'P');
        g.line(16, 7, 22, 7, 'E');
        // Raised seer's staff
        g.line(26, 16, 30, 8, 'G');
        g.set(30, 7, 'Y');
    },
    delegation(g) {
        // Herald in white/blue tunic holding scroll & olive branch
        g.tri(21, 12, 15, 28, 27, 28, 'W');
        g.rect(19, 14, 4, 13, 'B');
        g.ellipse(21, 9, 3.5, 3.5, 'P');
        g.line(18, 6, 24, 6, 'Y');
        // Parchment scroll in right hand
        g.rect(28, 12, 9, 7, 'H');
        g.line(28, 12, 37, 12, 'G');
        g.line(28, 18, 37, 18, 'G');
        g.line(30, 14, 35, 14, 'D');
        g.line(30, 16, 34, 16, 'D');
        g.set(35, 16, 'R'); // Wax seal!
        // Olive branch in left hand
        g.line(15, 18, 9, 10, 'e');
        g.set(10, 11, 'E'); g.set(12, 13, 'E'); g.set(10, 14, 'E');
    },

    // --- 8 MYTHIC RELIC BADGES (24 x 24) ---
    golden_fleece(g) {
        // Golden ram fleece draped with curled horns at top
        g.ellipse(12, 12, 7, 7.5, 'Y');
        g.ellipse(12, 13, 5.5, 6, 'G');
        g.ellipse(12, 11, 4.5, 4.5, 'Y');
        // Draped leg tassels
        g.rect(6, 16, 3, 5, 'Y');
        g.rect(15, 16, 3, 5, 'Y');
        // Curled ram horns & head at top
        g.ellipse(7, 6, 2.5, 2.5, 'O');
        g.ellipse(17, 6, 2.5, 2.5, 'O');
        g.ellipse(12, 6, 3, 2.5, 'Y');
        g.set(11, 6, 'K'); g.set(13, 6, 'K');
        // Shimmer
        g.set(10, 11, 'W'); g.set(14, 14, 'W');
    },
    aegis_of_athena(g) {
        g.ellipse(12, 12, 8.5, 9, 'Y');
        g.ellipse(12, 12, 6.5, 7, 'B');
        g.ellipse(12, 12, 3.5, 3.5, 'G');
        g.set(11, 11, 'R'); g.set(13, 11, 'R'); // Gorgon eyes
        g.line(10, 14, 14, 14, 'W');
        // Golden fringe studs
        g.set(12, 4, 'W'); g.set(12, 20, 'W'); g.set(4, 12, 'W'); g.set(20, 12, 'W');
    },
    bow_of_apollo(g) {
        g.line(7, 4, 16, 12, 'Y');
        g.line(16, 12, 7, 20, 'Y');
        g.line(6, 5, 14, 12, 'O');
        g.line(14, 12, 6, 19, 'O');
        g.line(7, 4, 7, 20, 'W');
        g.line(5, 12, 20, 12, 'Y');
        g.tri(18, 9, 22, 12, 18, 15, 'W');
    },
    winged_sandals(g) {
        // Winged bronze sandal
        g.tri(11, 12, 3, 4, 5, 14, 'W');
        g.line(6, 8, 11, 13, 'L');
        g.rect(9, 15, 11, 4, 'G');
        g.rect(10, 18, 10, 2, 'N');
        g.line(10, 15, 14, 11, 'Y');
        g.line(14, 15, 17, 12, 'Y');
    },
    helm_of_hades(g) {
        g.ellipse(12, 13, 7, 7, 'D');
        g.rect(7, 13, 10, 7, 'D');
        g.line(6, 9, 4, 3, 'V');
        g.line(18, 9, 20, 3, 'V');
        g.rect(9, 13, 2, 2, 'C');
        g.rect(13, 13, 2, 2, 'C');
        g.line(12, 8, 12, 19, 'v');
    },
    trident_of_poseidon(g) {
        g.line(12, 5, 12, 21, 'Y');
        g.line(6, 5, 6, 11, 'C');
        g.line(18, 5, 18, 11, 'C');
        g.line(6, 11, 18, 11, 'Y');
        g.tri(5, 5, 6, 2, 7, 5, 'W');
        g.tri(11, 5, 12, 2, 13, 5, 'W');
        g.tri(17, 5, 18, 2, 19, 5, 'W');
    },
    spear_of_ares(g) {
        g.line(4, 20, 17, 7, 'N');
        g.tri(15, 5, 21, 3, 19, 9, 'L');
        g.set(19, 5, 'W');
        // Crimson tassel below spearhead
        g.tri(15, 9, 13, 14, 17, 13, 'R');
        g.set(15, 11, 'O');
    },
    staff_of_aesculapius(g) {
        g.line(12, 3, 12, 21, 'N');
        g.line(13, 3, 13, 21, 'n');
        g.line(8, 7, 16, 11, 'E');
        g.line(16, 11, 8, 15, 'E');
        g.line(8, 15, 16, 19, 'E');
        g.rect(8, 5, 3, 2, 'E');
        g.set(8, 5, 'Y');
    },

    // --- 5 CITY BUILDING BADGES (24 x 24) ---
    agora(g) {
        g.rect(3, 18, 18, 3, 'L');
        g.rect(4, 8, 16, 4, 'R');
        for (let x = 5; x <= 18; x += 4) {
            g.rect(x, 8, 2, 4, 'W'); // Striped market awning
            g.rect(x, 12, 2, 6, 'H');
        }
        g.ellipse(12, 16, 2, 2, 'Y'); // Gold drachma
    },
    walls(g) {
        g.rect(3, 8, 18, 13, 'L');
        g.rect(3, 5, 4, 4, 'L');
        g.rect(10, 5, 4, 4, 'L');
        g.rect(17, 5, 4, 4, 'L');
        g.line(3, 12, 20, 12, 'S');
        g.line(3, 16, 20, 16, 'S');
        g.rect(9, 14, 6, 7, 'n'); // Gate arch
        g.ellipse(12, 14, 3, 2, 'n');
    },
    barracks(g) {
        g.tri(3, 10, 12, 4, 21, 10, 'R');
        g.rect(5, 10, 14, 11, 'H');
        g.ellipse(12, 15, 4, 4, 'Y');
        g.ellipse(12, 15, 2.5, 2.5, 'R');
        g.line(7, 19, 17, 11, 'S');
    },
    temple(g) {
        g.rect(3, 19, 18, 2, 'L');
        g.tri(3, 9, 12, 3, 21, 9, 'W');
        g.tri(5, 8, 12, 4, 19, 8, 'Y');
        for (const cx of [5, 9, 14, 18]) {
            g.rect(cx, 9, 2, 10, 'W');
        }
        g.ellipse(12, 16, 2, 2.5, 'O'); // Altar flame
        g.set(12, 15, 'Y');
    },
    shipyard(g) {
        g.rect(2, 17, 20, 5, 'B');
        g.line(3, 19, 20, 19, 'C');
        // Timber ship hull ribs & crane
        g.rect(6, 12, 12, 5, 'N');
        g.line(8, 12, 8, 9, 'n');
        g.line(12, 12, 12, 8, 'n');
        g.line(16, 12, 16, 9, 'n');
        g.line(4, 17, 4, 5, 'n');
        g.line(4, 6, 13, 6, 'n');
        g.line(12, 6, 12, 11, 'H');
    }
};

/**
 * Generates crisp RGBA pixel data for any sprite ID in either 'color' or 'bw' mode.
 * @param {string} id
 * @param {'color'|'bw'} [style='color']
 * @returns {{ width: number, height: number, data: Uint8ClampedArray }}
 */
export function generateSpritePixels(id, style = 'color') {
    const meta = SPRITE_META[id];
    const drawer = DRAWERS[id];
    if (!meta || !drawer) {
        throw new Error(`Unknown Theogny sprite id: ${id}`);
    }
    const grid = new PixelGrid(meta.width, meta.height);
    drawer(grid);
    grid.outline('K');
    return grid.toRGBA(style);
}

/**
 * Returns the full ordered list of all synthesized sprite IDs.
 */
export function getAllSpriteIds() {
    return [...GOD_IDS, ...UNIT_IDS, ...RELIC_IDS, ...BUILDING_IDS];
}
