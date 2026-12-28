// map.js - Cohesive 5-Biome World Map (Plains -> Forest -> Desert -> Hills -> Mountains)
// Features: Geographical progression, natural noise-blended biome borders, rivers with straight bridges,
// auto-connecting 4-way roads, 5 unique 1-tile animated towns, and 5 unique 1-tile boss spawn tiles.

const MAP_WIDTH = 111;
const MAP_HEIGHT = 111;
const VIEWPORT_TILES = 9; // 9x9 viewport centered on player
const TILE_SIZE = 64;     // 64x64 pixels per tile (Canvas: 576x576)

const BIOMES = {
    PLAINS: 'Plains',
    FOREST: 'Forest',
    DESERT: 'Desert',
    HILLS: 'Hills',
    MOUNTAINS: 'Mountains'
};

const BIOME_ORDER = [
    BIOMES.PLAINS,
    BIOMES.FOREST,
    BIOMES.DESERT,
    BIOMES.HILLS,
    BIOMES.MOUNTAINS
];

const TILE_TYPES = {
    GROUND: 'ground',
    PLAINS: 'ground',     // Alias for backwards compatibility
    ROAD: 'road',
    BRIDGE: 'bridge',
    WATER: 'water',
    OBSTACLE: 'obstacle',
    TOWN: 'town',
    BOSS_LAIR: 'boss_lair',
    SHRINE: 'shrine',
    BORDER: 'border'
};

// Ground shade tiers control enemy tier spawns:
// - ROAD ('road'): Road & Bridge tiles -> only the 1st tier enemy of that biome can spawn (e.g. Slime in Plains)
// - LIGHT ('light'): Lightest shade -> safest ground (only first 2 enemy tiers of the biome can spawn)
// - MEDIUM ('medium'): Slightly darker shade -> up to 2nd hardest enemy tier can spawn (first 3 tiers)
// - DARK ('dark'): Darkest shade -> normal spawn rates (all 4 tiers + special enemies can spawn)
const SHADE_TIERS = {
    ROAD: 'road',
    LIGHT: 'light',
    MEDIUM: 'medium',
    DARK: 'dark'
};

function safeEllipse(ctx, cx, cy, rx, ry, rotation = 0, startAngle = 0, endAngle = Math.PI * 2) {
    if (ctx && ctx.ellipse) {
        ctx.ellipse(cx, cy, rx, ry, rotation, startAngle, endAngle);
    } else if (ctx && ctx.arc) {
        ctx.arc(cx, cy, (rx + ry) / 2, startAngle, endAngle);
    }
}

function safeRoundRect(ctx, x, y, w, h, r = 0) {
    if (ctx && ctx.roundRect) {
        ctx.roundRect(x, y, w, h, r);
    } else if (ctx && ctx.rect) {
        ctx.rect(x, y, w, h);
    }
}

class NoiseGenerator {
    constructor(seed = 1337) {
        this.perm = new Uint8Array(512);
        const p = new Uint8Array(256);
        for (let i = 0; i < 256; i++) p[i] = i;
        let s = seed;
        for (let i = 255; i > 0; i--) {
            s = (s * 16807 + 11) % 2147483647;
            const j = s % (i + 1);
            const tmp = p[i];
            p[i] = p[j];
            p[j] = tmp;
        }
        for (let i = 0; i < 512; i++) {
            this.perm[i] = p[i & 255];
        }
    }

    fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
    lerp(t, a, b) { return a + t * (b - a); }
    grad(hash, x, y) {
        const h = hash & 7;
        const u = h < 4 ? x : y;
        const v = h < 4 ? y : x;
        return ((h & 1) ? -u : u) + ((h & 2) ? -2.0 * v : 2.0 * v);
    }

    noise2D(x, y) {
        const X = Math.floor(x) & 255;
        const Y = Math.floor(y) & 255;
        const xf = x - Math.floor(x);
        const yf = y - Math.floor(y);
        const u = this.fade(xf);
        const v = this.fade(yf);

        const aa = this.perm[this.perm[X] + Y];
        const ab = this.perm[this.perm[X] + Y + 1];
        const ba = this.perm[this.perm[X + 1] + Y];
        const bb = this.perm[this.perm[X + 1] + Y + 1];

        const x1 = this.lerp(u, this.grad(aa, xf, yf), this.grad(ba, xf - 1, yf));
        const x2 = this.lerp(u, this.grad(ab, xf, yf - 1), this.grad(bb, xf - 1, yf - 1));
        return this.lerp(v, x1, x2);
    }

    fbm(x, y, octaves = 3) {
        let total = 0;
        let frequency = 1;
        let amplitude = 1;
        let maxValue = 0;
        for (let i = 0; i < octaves; i++) {
            total += this.noise2D(x * frequency, y * frequency) * amplitude;
            maxValue += amplitude;
            amplitude *= 0.5;
            frequency *= 2;
        }
        return total / maxValue;
    }
}

// =============================================================================
// PAINTED MAP ART
// Everything here is drawn once into small cached canvases and then stamped each
// frame. Nothing here affects movement, encounters, saves or map layout.
// =============================================================================
const GROUND_SPAN = 6;                       // ground textures repeat every 6 tiles (384px)
const SPRITE_W = 128, SPRITE_H = 128;        // sprites may overhang their tile...
const SPRITE_X = 32, SPRITE_Y = 48;          // ...by this much left/up of the tile's corner
const SPRITE_SCALE = 2;                      // sprites are painted at 2x for sharp screens

// Each biome has three clearly separated ground shades: safest = lightest, deadliest = darkest.
const GROUND_PALETTES = {
    [BIOMES.PLAINS]: {
        light:  { base: '#65b04e', hi: '#83c763', lo: '#4c9643', blade: ['#3f8a3a', '#8fd06c'] },
        medium: { base: '#418b41', hi: '#58a24e', lo: '#317337', blade: ['#27632f', '#6cb45a'] },
        dark:   { base: '#4f5f28', hi: '#697635', lo: '#3b4a20', blade: ['#2d3a19', '#8a8c43'] }
    },
    [BIOMES.FOREST]: {
        light:  { base: '#3d8243', hi: '#529653', lo: '#2e6d38', blade: ['#22592d', '#69a85d'] },
        medium: { base: '#2c622f', hi: '#3b7439', lo: '#214f28', blade: ['#17401e', '#558646'] },
        dark:   { base: '#1b4024', hi: '#27502c', lo: '#12301b', blade: ['#0c2414', '#3e673a'] }
    },
    [BIOMES.DESERT]: {
        light:  { base: '#ecc67f', hi: '#f8dc9f', lo: '#dcae64', blade: ['#c4934d', '#fbe6b4'] },
        medium: { base: '#d09a50', hi: '#e0b069', lo: '#bb833f', blade: ['#9f6a31', '#eac384'] },
        dark:   { base: '#a3682f', hi: '#b87d40', lo: '#895424', blade: ['#6d401a', '#c9935a'] }
    },
    [BIOMES.HILLS]: {
        light:  { base: '#8b9f60', hi: '#a4b577', lo: '#758a50', blade: ['#5f7442', '#bac98c'] },
        medium: { base: '#66774a', hi: '#7a8b5a', lo: '#53633d', blade: ['#435231', '#94a26c'] },
        dark:   { base: '#46523f', hi: '#57644c', lo: '#364232', blade: ['#293327', '#6d7a5c'] }
    },
    [BIOMES.MOUNTAINS]: {
        light:  { base: '#8693a5', hi: '#a3afbe', lo: '#6f7d90', blade: ['#5b687b', '#e9f0f6'] },
        medium: { base: '#5a677c', hi: '#6d7b91', lo: '#485468', blade: ['#394457', '#b4c0ce'] },
        dark:   { base: '#38445b', hi: '#48556e', lo: '#2a3448', blade: ['#1d2536', '#7d8ba0'] }
    }
};

const ROAD_PALETTES = {
    [BIOMES.PLAINS]:    { edge: '#6e5233', mid: '#a98456', top: '#c7a674', rut: '#ab8857', stone: ['#d9c49b', '#927049'] },
    [BIOMES.FOREST]:    { edge: '#3d2c20', mid: '#75594a', top: '#957968', rut: '#775d4e', stone: ['#b09a89', '#5a4337'] },
    [BIOMES.DESERT]:    { edge: '#96632a', mid: '#e0ad5c', top: '#f7d994', rut: '#dcb263', stone: ['#fff0c4', '#b88742'] },
    [BIOMES.HILLS]:     { edge: '#414a3e', mid: '#7f8885', top: '#a5aeaa', rut: '#868f8b', stone: ['#c6cdc8', '#666f6c'] },
    [BIOMES.MOUNTAINS]: { edge: '#263044', mid: '#97a4b5', top: '#c9d3de', rut: '#a7b3c2', stone: ['#eef3f8', '#78869a'] }
};

class MapArt {
    static get available() {
        return typeof document !== 'undefined' && typeof document.createElement === 'function';
    }

    static canvas(w, h, scale = 1) {
        const c = document.createElement('canvas');
        c.width = Math.round(w * scale);
        c.height = Math.round(h * scale);
        const g = c.getContext('2d');
        if (scale !== 1) g.scale(scale, scale);
        return { c, g };
    }

    // Small repeatable random number stream so art never consumes the game's own Math.random rolls
    static rng(seed) {
        let s = (seed * 2654435761) >>> 0;
        return () => {
            s = (s + 0x6D2B79F5) >>> 0;
            let t = Math.imul(s ^ (s >>> 15), 1 | s);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    static hash(x, y, k = 0) {
        let h = Math.imul(x + 101, 374761393) ^ Math.imul(y + 57, 668265263) ^ Math.imul(k + 13, 1274126177);
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }

    static once(key, make) {
        if (!MapArt._cache) MapArt._cache = new Map();
        let v = MapArt._cache.get(key);
        if (!v) {
            v = make();
            MapArt._cache.set(key, v);
        }
        return v;
    }

    // Wobbly distance used for grown-in edges. Depends on world position only, so it lines up between tiles.
    static wobble(t, line, amount) {
        return (Math.sin(t * 0.093 + line * 1.7) * 0.5 + Math.sin(t * 0.231 + line * 4.1) * 0.32 + Math.sin(t * 0.47 + line) * 0.18) * amount;
    }

    static poly(g, pts, fill, stroke, lw = 1) {
        g.beginPath();
        pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.closePath();
        if (fill) { g.fillStyle = fill; g.fill(); }
        if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); }
    }

    static disc(g, x, y, rx, ry, fill, rot = 0) {
        g.fillStyle = fill;
        g.beginPath();
        safeEllipse(g, x, y, rx, ry, rot, 0, Math.PI * 2);
        g.fill();
    }

    static grad(g, x0, y0, x1, y1, stops) {
        const l = g.createLinearGradient(x0, y0, x1, y1);
        stops.forEach((s, i) => l.addColorStop(stops.length === 1 ? 0 : i / (stops.length - 1), s));
        return l;
    }

    static glow(g, x, y, r, rgb, alpha) {
        const l = g.createRadialGradient(x, y, 0, x, y, r);
        l.addColorStop(0, `rgba(${rgb},${alpha})`);
        l.addColorStop(0.45, `rgba(${rgb},${alpha * 0.38})`);
        l.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = l;
        g.fillRect(x - r, y - r, r * 2, r * 2);
    }

    static shadow(g, x, y, rx, ry, alpha = 0.38) {
        g.save();
        g.translate(x, y);
        g.scale(1, ry / rx);
        const l = g.createRadialGradient(0, 0, rx * 0.25, 0, 0, rx);
        l.addColorStop(0, `rgba(8,12,20,${alpha})`);
        l.addColorStop(0.7, `rgba(8,12,20,${alpha * 0.62})`);
        l.addColorStop(1, 'rgba(8,12,20,0)');
        g.fillStyle = l;
        g.beginPath();
        g.arc(0, 0, rx, 0, Math.PI * 2);
        g.fill();
        g.restore();
    }

    static blades(g, x, y, h, color, r) {
        g.strokeStyle = color;
        g.lineWidth = 1.5;
        g.lineCap = 'round';
        g.beginPath();
        for (let i = -1; i <= 1; i++) {
            const lean = i * 2.2 + (r() - 0.5) * 2;
            g.moveTo(x + i * 1.6, y);
            g.quadraticCurveTo(x + i * 1.8, y - h * 0.6, x + i * 1.6 + lean, y - h * (0.8 + r() * 0.35));
        }
        g.stroke();
    }

    // -------------------------------------------------------------------------
    // Ground: one large seamless painting per biome and danger shade
    // -------------------------------------------------------------------------
    static ground(biome, shade) {
        return MapArt.once(`ground:${biome}:${shade}`, () => {
            const S = GROUND_SPAN * TILE_SIZE;
            const { c, g } = MapArt.canvas(S, S);
            const pal = (GROUND_PALETTES[biome] || GROUND_PALETTES[BIOMES.PLAINS])[shade];
            const r = MapArt.rng(BIOME_ORDER.indexOf(biome) * 31 + { light: 1, medium: 2, dark: 3 }[shade] * 7 + 5);
            g.fillStyle = pal.base;
            g.fillRect(0, 0, S, S);
            // Paint something so that it continues across the opposite edge of the texture
            const wrap = (x, y, m, draw) => {
                for (let ox = -S; ox <= S; ox += S) {
                    for (let oy = -S; oy <= S; oy += S) {
                        if (x + ox < -m || x + ox > S + m || y + oy < -m || y + oy > S + m) continue;
                        g.save();
                        g.translate(x + ox, y + oy);
                        draw();
                        g.restore();
                    }
                }
            };
            for (let i = 0; i < 90; i++) {
                const rad = 26 + r() * 52, color = r() < 0.5 ? pal.hi : pal.lo, flat = 0.5 + r() * 0.4;
                wrap(r() * S, r() * S, rad, () => {
                    g.scale(1, flat);
                    const l = g.createRadialGradient(0, 0, 0, 0, 0, rad);
                    l.addColorStop(0, color + '66');
                    l.addColorStop(1, color + '00');
                    g.fillStyle = l;
                    g.fillRect(-rad, -rad, rad * 2, rad * 2);
                });
            }
            for (let i = 0; i < 1500; i++) {
                g.fillStyle = (r() < 0.5 ? pal.hi : pal.lo) + '55';
                g.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 1.4);
            }

            const grassy = biome === BIOMES.PLAINS || biome === BIOMES.FOREST || biome === BIOMES.HILLS;
            if (grassy) {
                const n = { light: 240, medium: 330, dark: 330 }[shade] * (biome === BIOMES.HILLS ? 0.75 : 1);
                for (let i = 0; i < n; i++) {
                    const h = (shade === 'light' ? 4 : 5.5) + r() * 4, col = pal.blade[r() < 0.6 ? 0 : 1] + (r() < 0.5 ? 'aa' : '77'), seed = Math.floor(r() * 1e6);
                    wrap(r() * S, r() * S, 12, () => MapArt.blades(g, 0, 0, h, col, MapArt.rng(seed)));
                }
            }
            if (biome === BIOMES.FOREST) {
                // Leaf litter and dappled light
                for (let i = 0; i < 120; i++) {
                    const col = ['#8a5a2b', '#b0742e', '#5f4a28', '#6f8f3b'][Math.floor(r() * 4)] + (shade === 'dark' ? '88' : 'bb'), a = r() * 3;
                    wrap(r() * S, r() * S, 5, () => MapArt.disc(g, 0, 0, 2.4, 1.2, col, a));
                }
            } else if (biome === BIOMES.DESERT) {
                // Wind-combed dunes: a lit crest over a soft trough
                for (let i = 0; i < 46; i++) {
                    const w = 34 + r() * 52, b = 5 + r() * 7, th = 1.2 + r() * 1.4;
                    wrap(r() * S, r() * S, w, () => {
                        g.lineCap = 'round';
                        for (const [dy, col, lw] of [[2.2, pal.blade[0] + '55', th + 1.6], [0, pal.blade[1] + '88', th]]) {
                            g.strokeStyle = col;
                            g.lineWidth = lw;
                            g.beginPath();
                            g.moveTo(-w / 2, dy + 2);
                            g.bezierCurveTo(-w / 5, dy - b, w / 6, dy + b * 0.7, w / 2, dy - 1);
                            g.stroke();
                        }
                    });
                }
            } else if (biome === BIOMES.HILLS) {
                // Low turf ledges
                for (let i = 0; i < 26; i++) {
                    const w = 30 + r() * 44, b = 4 + r() * 6;
                    wrap(r() * S, r() * S, w, () => {
                        g.lineCap = 'round';
                        for (const [dy, col, lw] of [[2, pal.blade[0] + '99', 2.6], [-0.4, pal.blade[1] + '88', 1.4]]) {
                            g.strokeStyle = col;
                            g.lineWidth = lw;
                            g.beginPath();
                            g.moveTo(-w / 2, dy + 3);
                            g.quadraticCurveTo(0, dy - b, w / 2, dy + 2);
                            g.stroke();
                        }
                    });
                }
            } else if (biome === BIOMES.MOUNTAINS) {
                // Broken slabs, cracks and wind-blown snow
                for (let i = 0; i < 44; i++) {
                    const pts = [], n = 5 + Math.floor(r() * 3), rad = 8 + r() * 17;
                    for (let k = 0; k < n; k++) {
                        const a = (k / n) * 6.283 + r() * 0.5, q = rad * (0.7 + r() * 0.4);
                        pts.push([Math.cos(a) * q, Math.sin(a) * q * 0.66]);
                    }
                    const up = r() < 0.5;
                    wrap(r() * S, r() * S, rad + 3, () => {
                        MapArt.poly(g, pts.map(([x, y]) => [x + 1, y + 1.8]), pal.blade[0] + '77');
                        MapArt.poly(g, pts, (up ? pal.hi : pal.lo) + 'aa');
                    });
                }
                for (let i = 0; i < 30; i++) {
                    const a = r() * 6.283, l = 9 + r() * 15, bend = r() - 0.5;
                    wrap(r() * S, r() * S, 40, () => {
                        g.strokeStyle = pal.blade[0] + 'bb';
                        g.lineWidth = 1.2;
                        g.beginPath();
                        g.moveTo(0, 0);
                        g.lineTo(Math.cos(a) * l, Math.sin(a) * l * 0.7);
                        g.lineTo(Math.cos(a + bend) * l * 1.8, Math.sin(a + bend) * l * 1.3);
                        g.stroke();
                    });
                }
            }
            return c;
        });
    }

    // Paint every region's ground shortly after loading, one at a time, so walking into a new region never stutters
    static prepare() {
        if (!MapArt.available || MapArt._preparing) return;
        MapArt._preparing = true;
        const jobs = [() => MapArt.waterLayer('deep'), () => MapArt.waterLayer('ripples')];
        for (const biome of BIOME_ORDER) {
            for (const shade of ['light', 'medium', 'dark']) jobs.push(() => MapArt.ground(biome, shade));
            for (let v = 0; v < 3; v++) jobs.push(() => { MapArt.obstacle(biome, true, v); MapArt.obstacle(biome, false, v); });
            jobs.push(() => { MapArt.town(biome); MapArt.lair(biome); });
        }
        const next = () => {
            const job = jobs.shift();
            if (!job) return;
            job();
            setTimeout(next, 20);
        };
        setTimeout(next, 50);
    }

    static stampGround(g, biome, shade, wx, wy) {
        const s = TILE_SIZE;
        g.drawImage(MapArt.ground(biome, shade), (wx % GROUND_SPAN) * s, (wy % GROUND_SPAN) * s, s, s, 0, 0, s, s);
    }

    // Outline of a neighbour growing `depth` pixels into this tile from side n/e/s/w
    static traceEdge(g, wx, wy, side, depth, amount) {
        const s = TILE_SIZE, horiz = side === 'n' || side === 's';
        const along = (horiz ? wx : wy) * s;
        const line = side === 'n' ? wy : (side === 's' ? wy + 1 : (side === 'w' ? wx + 300 : wx + 301));
        const at = (t, d) => (side === 'n' ? [t, d] : side === 's' ? [t, s - d] : side === 'w' ? [d, t] : [s - d, t]);
        g.moveTo(...at(-4, -6));
        for (let t = -4; t <= s + 4; t += 4) g.lineTo(...at(t, depth + MapArt.wobble(along + t, line, amount)));
        g.lineTo(...at(s + 4, -6));
        g.closePath();
    }

    // -------------------------------------------------------------------------
    // Rivers
    // -------------------------------------------------------------------------
    static waterLayer(kind) {
        return MapArt.once('water:' + kind, () => {
            const S = GROUND_SPAN * TILE_SIZE, { c, g } = MapArt.canvas(S, S), r = MapArt.rng(kind === 'deep' ? 77 : 78);
            const wrap = (x, y, m, draw) => {
                for (let ox = -S; ox <= S; ox += S) for (let oy = -S; oy <= S; oy += S) {
                    if (x + ox < -m || x + ox > S + m || y + oy < -m || y + oy > S + m) continue;
                    g.save(); g.translate(x + ox, y + oy); draw(); g.restore();
                }
            };
            if (kind === 'deep') {
                g.fillStyle = '#1d6fa3';
                g.fillRect(0, 0, S, S);
                for (let i = 0; i < 80; i++) {
                    const rad = 26 + r() * 50, col = r() < 0.55 ? '#155786' : '#2f8fc0';
                    wrap(r() * S, r() * S, rad, () => {
                        g.scale(1, 0.5);
                        const l = g.createRadialGradient(0, 0, 0, 0, 0, rad);
                        l.addColorStop(0, col + '88');
                        l.addColorStop(1, col + '00');
                        g.fillStyle = l;
                        g.fillRect(-rad, -rad, rad * 2, rad * 2);
                    });
                }
            } else {
                for (let i = 0; i < 74; i++) {
                    const w = 9 + r() * 22, b = 2 + r() * 3, a = r() < 0.3 ? 'aa' : '55';
                    wrap(r() * S, r() * S, w + 4, () => {
                        g.strokeStyle = '#c3e8f7' + a;
                        g.lineWidth = 1.2 + r() * 0.8;
                        g.lineCap = 'round';
                        g.beginPath();
                        g.moveTo(-w / 2, 0);
                        g.quadraticCurveTo(-w / 4, -b, 0, 0);
                        g.quadraticCurveTo(w / 4, b, w / 2, 0);
                        g.stroke();
                    });
                }
            }
            // Two copies in each direction would be wasteful: pad by one tile so any 64px window fits
            const out = MapArt.canvas(S + TILE_SIZE, S + TILE_SIZE);
            for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S]]) out.g.drawImage(c, x, y);
            return out.c;
        });
    }

    static riverbank(map, wx, wy) {
        const wet = (dx, dy) => {
            const t = map.getTile(wx + dx, wy + dy);
            return !t || t.type === TILE_TYPES.WATER || t.type === TILE_TYPES.BRIDGE || t.type === TILE_TYPES.BORDER;
        };
        const sides = [['n', 0, -1], ['e', 1, 0], ['s', 0, 1], ['w', -1, 0]].filter(([, x, y]) => !wet(x, y));
        const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].filter(([x, y]) => !wet(x, y) && wet(x, 0) && wet(0, y));
        if (!sides.length && !corners.length) return null;
        const { c, g } = MapArt.canvas(TILE_SIZE, TILE_SIZE), s = TILE_SIZE;
        const paths = [
            ...sides.map(([side, x, y]) => ({ land: map.getTile(wx + x, wy + y), x: wx + x, y: wy + y, trace: () => MapArt.traceEdge(g, wx, wy, side, 9, 4) })),
            ...corners.map(([x, y]) => ({ land: map.getTile(wx + x, wy + y), x: wx + x, y: wy + y, trace: () => g.arc(x < 0 ? 0 : s, y < 0 ? 0 : s, 10, 0, Math.PI * 2) }))
        ];
        // Shallows, foam line, wet bank, then the grass or sand itself
        for (const [color, lw] of [['rgba(94,190,210,0.30)', 26], ['rgba(94,190,210,0.35)', 15], ['rgba(232,248,252,0.75)', 6.5], ['#4b3a26', 3.6]]) {
            g.strokeStyle = color;
            g.lineWidth = lw;
            g.lineJoin = 'round';
            for (const p of paths) { g.beginPath(); p.trace(); g.stroke(); }
        }
        for (const p of paths) {
            g.save();
            g.beginPath();
            p.trace();
            g.clip();
            MapArt.stampGround(g, p.land.biome, map.groundShade(p.land), wx, wy);
            g.restore();
        }
        return c;
    }

    // -------------------------------------------------------------------------
    // Ground tile = painting + neighbours growing over the edge + road + small finds
    // -------------------------------------------------------------------------
    static groundTile(map, tile, wx, wy) {
        const { c, g } = MapArt.canvas(TILE_SIZE, TILE_SIZE);
        const shade = map.groundShade(tile), biome = tile.biome || BIOMES.PLAINS;
        MapArt.stampGround(g, biome, shade, wx, wy);
        const rank = (t) => BIOME_ORDER.indexOf(t.biome) * 3 + ['light', 'medium', 'dark'].indexOf(map.groundShade(t));
        const mine = rank(tile), land = (t) => t && t.type !== TILE_TYPES.WATER && t.type !== TILE_TYPES.BRIDGE && t.type !== TILE_TYPES.BORDER;
        const grow = [];
        for (const [side, x, y] of [['n', 0, -1], ['e', 1, 0], ['s', 0, 1], ['w', -1, 0]]) {
            const t = map.getTile(wx + x, wy + y);
            if (land(t) && rank(t) > mine) grow.push({ t, r: rank(t), trace: () => MapArt.traceEdge(g, wx, wy, side, 5, 4.5) });
        }
        for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            const t = map.getTile(wx + x, wy + y), a = map.getTile(wx + x, wy), b = map.getTile(wx, wy + y);
            if (land(t) && rank(t) > mine && land(a) && land(b) && rank(a) <= mine && rank(b) <= mine) {
                grow.push({ t, r: rank(t), trace: () => g.arc(x < 0 ? 0 : TILE_SIZE, y < 0 ? 0 : TILE_SIZE, 6.5, 0, Math.PI * 2) });
            }
        }
        grow.sort((a, b) => a.r - b.r).forEach((e) => {
            g.strokeStyle = 'rgba(10,18,12,0.16)';
            g.lineWidth = 3;
            g.beginPath(); e.trace(); g.stroke();
            g.save();
            g.beginPath(); e.trace(); g.clip();
            MapArt.stampGround(g, e.t.biome, map.groundShade(e.t), wx, wy);
            g.restore();
        });
        const paved = tile.type === TILE_TYPES.ROAD || tile.type === TILE_TYPES.TOWN;
        if (paved) MapArt.road(g, biome, map.getRoadConnectionsMask(wx, wy), wx, wy, tile.type === TILE_TYPES.TOWN);
        if (tile.type === TILE_TYPES.GROUND) MapArt.finds(g, biome, shade, tile.variant || 0, wx, wy);
        return c;
    }

    static road(g, biome, mask, wx, wy, isTown) {
        const p = ROAD_PALETTES[biome] || ROAD_PALETTES[BIOMES.PLAINS], c = 32, r = MapArt.rng(wx * 131 + wy * 17 + 3);
        const ends = [[1, 32, 0], [2, 64, 32], [4, 32, 64], [8, 0, 32]].filter(([m]) => mask & m);
        const trace = () => {
            g.beginPath();
            if (ends.length === 2) {
                // Straight run or a smooth bend
                g.moveTo(ends[0][1], ends[0][2]);
                g.quadraticCurveTo(c, c, ends[1][1], ends[1][2]);
            } else if (ends.length) {
                ends.forEach(([, x, y]) => { g.moveTo(c, c); g.lineTo(x, y); });
            } else {
                g.moveTo(c, c); g.lineTo(c + 0.1, c);
            }
        };
        g.save();
        g.lineJoin = 'round';
        const layer = (color, lw) => {
            g.lineCap = ends.length === 2 ? 'butt' : 'round';
            g.strokeStyle = color; g.lineWidth = lw; trace(); g.stroke();
        };
        layer(p.edge + '55', 38);
        layer(p.edge, 33);
        layer(p.mid, 30);
        layer(p.top, 24);
        layer(p.rut, 14);
        layer(p.top, 7);
        // Stones and scuffs, kept inside the road
        const onRoad = (x, y, half) => ends.some(([m]) => (m === 1 ? Math.abs(x - c) < half && y < c : m === 4 ? Math.abs(x - c) < half && y > c : m === 2 ? Math.abs(y - c) < half && x > c : Math.abs(y - c) < half && x < c));
        for (let i = 0; i < 46; i++) {
            const x = r() * 64, y = r() * 64, w = 1.4 + r() * 2.4, light = r() < 0.5;
            if (!onRoad(x, y, ends.length === 2 && mask !== 5 && mask !== 10 ? 7 : 11)) continue;
            MapArt.disc(g, x + 0.5, y + 1, w, w * 0.7, p.edge + '66');
            MapArt.disc(g, x, y, w, w * 0.7, p.stone[light ? 0 : 1]);
        }
        // Verge: grass tufts, sand or snow creeping over both road edges on straight runs
        if (mask === 5 || mask === 10) {
            const pal = GROUND_PALETTES[biome].light;
            for (let i = 0; i < 16; i++) {
                const t = r() * 64, side = r() < 0.5 ? -1 : 1, off = c + side * (14.5 + r() * 2.6), x = mask === 5 ? off : t, y = mask === 5 ? t : off;
                if (biome === BIOMES.DESERT || biome === BIOMES.MOUNTAINS) MapArt.disc(g, x, y, 2 + r() * 2.6, 1.4 + r(), biome === BIOMES.DESERT ? pal.hi : '#eef4f9');
                else MapArt.blades(g, x, y + 2, 5 + r() * 2.5, pal.blade[r() < 0.5 ? 0 : 1], r);
            }
        }
        if (isTown) MapArt.disc(g, 32, 38, 27, 19, p.top + 'cc');
        g.restore();
    }

    // Flowers, mushrooms, bones... placed by position so no two tiles match
    static finds(g, biome, shade, variant, wx, wy) {
        const r = MapArt.rng(wx * 977 + wy * 463 + 11);
        const spot = () => [9 + r() * 46, 14 + r() * 42];
        const flower = (x, y, col, mid, s = 1) => {
            g.strokeStyle = '#2f6b2c'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y + 5 * s); g.lineTo(x, y); g.stroke();
            for (let i = 0; i < 5; i++) MapArt.disc(g, x + Math.cos(i * 1.257) * 2 * s, y + Math.sin(i * 1.257) * 1.8 * s, 1.6 * s, 1.5 * s, col);
            MapArt.disc(g, x, y, 1.2 * s, 1.1 * s, mid);
        };
        const pebble = (x, y, s, a, b) => { MapArt.disc(g, x + 0.6, y + 1.4, s, s * 0.6, 'rgba(10,14,20,0.35)'); MapArt.disc(g, x, y, s, s * 0.68, a); MapArt.disc(g, x - s * 0.25, y - s * 0.22, s * 0.55, s * 0.32, b); };
        const bones = (x, y) => {
            g.strokeStyle = '#d9d2bd'; g.lineWidth = 1.8; g.lineCap = 'round';
            g.beginPath(); g.moveTo(x - 6, y + 3); g.lineTo(x + 6, y - 2); g.moveTo(x - 4, y - 3); g.lineTo(x + 5, y + 4); g.stroke();
            MapArt.disc(g, x + 9, y, 3.6, 3.2, '#e6dfca'); g.fillStyle = '#2b2720'; g.fillRect(x + 7.4, y - 0.8, 1.4, 1.6); g.fillRect(x + 9.8, y - 0.8, 1.4, 1.6);
        };
        const roll = r();
        if (shade === 'dark' && roll > 0.965) { bones(...spot()); return; }
        if (biome === BIOMES.PLAINS) {
            const n = shade === 'light' ? 1 + Math.floor(r() * 3) : 1, col = [['#ffffff', '#f4c430'], ['#ffd94d', '#d98a1d'], ['#e5484d', '#5a1717'], ['#7fb4ff', '#f7e08a']][variant];
            if (roll < (shade === 'light' ? 0.52 : shade === 'medium' ? 0.36 : 0.12)) {
                const [x, y] = spot();
                for (let i = 0; i < n; i++) flower(x + (r() - 0.5) * 18, y + (r() - 0.5) * 12, col[0], col[1], 0.85 + r() * 0.35);
            } else if (roll < 0.6) pebble(...spot(), 3 + r() * 1.5, '#8b9488', '#b3bbaa');
        } else if (biome === BIOMES.FOREST) {
            if (roll < 0.22) {
                const [x, y] = spot(), n = 1 + Math.floor(r() * 3), red = variant !== 2;
                for (let i = 0; i < n; i++) {
                    const a = x + i * 6 - 4, b = y + (i % 2) * 3, s = 0.8 + r() * 0.5;
                    g.fillStyle = '#e9dfcb'; g.fillRect(a - 1.2 * s, b, 2.4 * s, 5 * s);
                    g.fillStyle = red ? '#c93a34' : '#b98246'; g.beginPath(); safeEllipse(g, a, b + 0.5, 4.4 * s, 3.8 * s, 0, Math.PI, 0); g.fill();
                    if (red) { MapArt.disc(g, a - 1.5, b - 1.4, 0.8, 0.7, '#fff'); MapArt.disc(g, a + 1.4, b - 0.9, 0.7, 0.6, '#fff'); }
                }
            } else if (roll < 0.45) {
                const [x, y] = spot();
                g.strokeStyle = shade === 'dark' ? '#3f7440' : '#6fae5c'; g.lineWidth = 1.5; g.lineCap = 'round';
                for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + i * 3, y - 8, x + i * 5.4, y - 6 + Math.abs(i) * 2.4); g.stroke(); }
            } else if (roll < 0.52) {
                const [x, y] = spot(); g.strokeStyle = '#4d3827'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 9, y + 2); g.lineTo(x + 8, y - 2); g.stroke(); g.strokeStyle = '#7a5c40'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x - 9, y + 1); g.lineTo(x + 8, y - 3); g.stroke();
            }
        } else if (biome === BIOMES.DESERT) {
            if (roll < 0.16) { const [x, y] = spot(); for (let i = 0; i < 2; i++) MapArt.blades(g, x + i * 5, y, 9, i ? '#8c7a3c' : '#6f7a3a', r); }
            else if (roll < 0.32) { const [x, y] = spot(); pebble(x, y, 3.6, '#b98a57', '#e6c08a'); pebble(x + 6, y + 2, 2.2, '#a97845', '#dcb27a'); }
            else if (roll > 0.965) bones(...spot());
        } else if (biome === BIOMES.HILLS) {
            if (roll < 0.26) { const [x, y] = spot(); for (let i = 0; i < 6; i++) { const a = x + (r() - 0.5) * 16, b = y + (r() - 0.5) * 9; MapArt.blades(g, a, b + 4, 6, '#4f6438', r); MapArt.disc(g, a, b - 1.5, 1.7, 1.7, r() < 0.5 ? '#a86cc4' : '#c792dd'); } }
            else if (roll < 0.46) { const [x, y] = spot(); pebble(x, y, 4.4, '#7c867f', '#aab3aa'); pebble(x + 7, y + 2, 2.6, '#6c766f', '#98a298'); }
        } else if (roll > { light: 0.5, medium: 0.76, dark: 0.88 }[shade]) {
            // Wind-packed snow: overlapping lobes make an irregular drift
            const w = 13 + r() * 9, x = 28 + r() * 8, y = 14 + r() * 36, lean = (r() - 0.5) * 0.5;
            const lobes = Array.from({ length: 6 }, (_, k) => [x + (k - 2.5) * w * 0.3, y + (k - 2.5) * lean * 6 + (r() - 0.5) * 3, w * (0.26 + r() * 0.18), 1.6 + r() * 2.8]);
            const lit = { light: '#e6eef5', medium: '#c3cfdd', dark: '#9fadc0' }[shade];
            lobes.forEach(([a, b, c, d]) => MapArt.disc(g, a + 0.6, b + 1.6, c, d, GROUND_PALETTES[biome][shade].lo));
            lobes.forEach(([a, b, c, d]) => MapArt.disc(g, a, b, c, d, lit));
        } else if (roll < 0.26) {
            const [x, y] = spot(); pebble(x, y, 4.2, '#4f5b6f', '#8b98ab'); pebble(x - 7, y + 2, 2.6, '#465166', '#7c899d');
        } else if (roll < 0.31) {
            const [x, y] = spot(); // frost crystals
            for (const [dx, h] of [[-4, 7], [0, 11], [4, 6]]) MapArt.poly(g, [[x + dx - 2, y], [x + dx, y - h], [x + dx + 2, y]], '#a9dcf2', '#5b93b3', 0.8);
        }
    }

    // -------------------------------------------------------------------------
    // Bridges
    // -------------------------------------------------------------------------
    static bridge(vertical, wx, wy) {
        const { c, g } = MapArt.canvas(TILE_SIZE, TILE_SIZE, SPRITE_SCALE), r = MapArt.rng(wx * 71 + wy * 29 + 1);
        const wood = vertical, edge = wood ? '#2f2018' : '#2b3443';
        if (!vertical) { g.translate(0, 64); g.rotate(-Math.PI / 2); } // paint both the same way up, light handled below
        g.fillStyle = 'rgba(6,20,34,0.38)';
        g.fillRect(9, 0, 50, 64);
        g.fillStyle = edge;
        g.fillRect(9, 0, 46, 64);
        const tones = wood ? ['#97704b', '#8a6442', '#a37b54', '#7f5b3c'] : ['#9aa6b5', '#8b97a7', '#a9b4c1', '#7f8b9c'];
        for (let i = 0; i < 8; i++) {
            const y = i * 8;
            if (wood) {
                g.fillStyle = tones[Math.floor(r() * 4)];
                g.fillRect(13, y + 0.6, 38, 6.8);
                g.fillStyle = 'rgba(255,235,200,0.22)'; g.fillRect(13, y + 0.6, 38, 1.2);
                g.fillStyle = 'rgba(40,22,12,0.35)'; g.fillRect(17 + r() * 14, y + 3 + r() * 2, 10 + r() * 10, 0.8);
                g.fillStyle = '#3a2a20'; g.fillRect(15.5, y + 3.2, 1.4, 1.4); g.fillRect(47, y + 3.2, 1.4, 1.4);
            } else {
                for (let k = 0; k < 3; k++) {
                    const off = i % 2 ? -6 : 0, x = Math.max(13, 13 + k * 13 + off), x2 = Math.min(51, 13 + (k + 1) * 13 + off + (k === 2 ? 14 : 0));
                    g.fillStyle = tones[Math.floor(r() * 4)];
                    g.fillRect(x + 0.6, y + 0.6, x2 - x - 1.2, 6.8);
                    g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(x + 0.6, y + 0.6, 1.2, 6.8);
                }
            }
        }
        for (const x of [8, 49]) {
            g.fillStyle = edge; g.fillRect(x - 1, 0, 9, 64);
            g.fillStyle = wood ? '#6b4a31' : '#6d7989'; g.fillRect(x, 0, 7, 64);
            g.fillStyle = wood ? '#93694a' : '#a4afbd'; g.fillRect(x + 1, 0, 2.4, 64);
            for (const y of [12, 44]) {
                g.fillStyle = edge; safeRoundRectPath(g, x - 2.5, y - 1, 12, 10, 2.5);
                g.fillStyle = wood ? '#8a6243' : '#8995a5'; safeRoundRectPath(g, x - 1.5, y, 10, 8, 2);
                g.fillStyle = wood ? '#c09670' : '#cfd8e1'; safeRoundRectPath(g, x - 0.5, y + 0.8, 6, 3, 1.4);
            }
        }
        return c;
    }

    // -------------------------------------------------------------------------
    // Standing things: every sprite is painted with its tile at (SPRITE_X, SPRITE_Y)
    // -------------------------------------------------------------------------
    static sprite(key, paint, scale = SPRITE_SCALE) {
        return MapArt.once(`sprite:${key}:${scale}`, () => {
            const { c, g } = MapArt.canvas(SPRITE_W, SPRITE_H, scale);
            g.translate(SPRITE_X, SPRITE_Y);
            g.lineJoin = 'round';
            paint(g);
            return c;
        });
    }

    static stamp(ctx, sprite, x, y) {
        ctx.drawImage(sprite, x - SPRITE_X, y - SPRITE_Y, SPRITE_W, SPRITE_H);
    }

    // Leafy mass: dark underside, body colour, sunlit crown, then leaf flecks
    static foliage(g, lobes, tones, r) {
        const [out, dark, mid, hi] = tones;
        for (const [x, y, s] of lobes) MapArt.disc(g, x, y, s + 1.4, s + 1.4, out);
        for (const [x, y, s] of lobes) MapArt.disc(g, x, y, s, s, dark);
        for (const [x, y, s] of lobes) MapArt.disc(g, x - s * 0.12, y - s * 0.16, s * 0.84, s * 0.8, mid);
        for (const [x, y, s] of lobes) MapArt.disc(g, x - s * 0.3, y - s * 0.4, s * 0.48, s * 0.4, hi + '99');
        for (const [x, y, s] of lobes) {
            for (let i = 0; i < s * 1.5; i++) {
                const a = r() * 6.283, d = Math.sqrt(r()) * s * 0.92, fx = x + Math.cos(a) * d, fy = y + Math.sin(a) * d;
                MapArt.disc(g, fx, fy, 1.7, 1, (fy < y - s * 0.1 ? hi : (r() < 0.5 ? dark : out)) + 'cc', r() * 3);
            }
        }
    }

    static boulder(g, x, y, w, h, tones, r) {
        const [out, dark, mid, hi] = tones, j = () => (r() - 0.5) * w * 0.14;
        const L = [x - w, y], TL = [x - w * 0.72 + j(), y - h * 0.62], T = [x - w * 0.12 + j(), y - h], TR = [x + w * 0.6 + j(), y - h * 0.7], R = [x + w, y - h * 0.06], B = [x + w * 0.2, y + h * 0.16], M = [x + w * 0.1 + j(), y - h * 0.46], BL = [x - w * 0.5, y + h * 0.12];
        MapArt.poly(g, [L, TL, T, TR, R, B, BL], mid, out, 2.2);
        MapArt.poly(g, [M, TR, R, B], dark);
        MapArt.poly(g, [TL, T, TR, M], hi);
        MapArt.poly(g, [L, TL, M, B, BL], mid);
        g.strokeStyle = out + '88'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x - w * 0.45, y - h * 0.3); g.lineTo(x - w * 0.2, y - h * 0.12); g.lineTo(x - w * 0.28, y + h * 0.02); g.stroke();
    }

    static obstacle(biome, alt, v) {
        return MapArt.sprite(`obs:${biome}:${alt}:${v}`, (g) => {
            const r = MapArt.rng(BIOME_ORDER.indexOf(biome) * 97 + (alt ? 50 : 0) + v * 7 + 2);
            const D = MapArt.disc;
            if (biome === BIOMES.PLAINS && alt) {
                MapArt.shadow(g, 33, 54, 27, 8);
                if (v === 0) {
                    // Young oak
                    MapArt.poly(g, [[27, 55], [29, 34], [36, 34], [38, 55]], '#6a4a2e', '#332114', 1.8);
                    g.fillStyle = '#8b6540'; g.fillRect(30, 36, 2.4, 17);
                    MapArt.foliage(g, [[17, 28, 11], [47, 28, 11], [32, 32, 12], [24, 15, 12], [41, 15, 12], [32, 8, 12]], ['#173d1b', '#2b6a2c', '#45913c', '#8bcb5c'], r);
                } else {
                    // Berry hedge
                    MapArt.foliage(g, v === 1 ? [[17, 42, 12], [47, 42, 12], [32, 44, 13], [25, 29, 13], [41, 30, 12]] : [[20, 43, 13], [44, 43, 13], [32, 33, 15], [32, 46, 10]], ['#143a1a', '#256427', '#3d8a37', '#7fc355'], r);
                    for (let i = 0; i < 9; i++) { const x = 14 + r() * 36, y = 24 + r() * 24; D(g, x, y + 0.6, 2.7, 2.7, '#5b1219'); D(g, x, y, 2.3, 2.3, v === 1 ? '#e2434c' : '#6d6fe0'); D(g, x - 0.7, y - 0.8, 0.8, 0.7, '#fff'); }
                }
            } else if (biome === BIOMES.PLAINS) {
                MapArt.shadow(g, 33, 53, 28, 8);
                const t = ['#2c3736', '#5d6b69', '#80908b', '#b3c0b5'];
                if (v !== 1) MapArt.boulder(g, 45, 51, 13, 17, t, r);
                MapArt.boulder(g, v === 1 ? 32 : 24, 52, v === 1 ? 24 : 18, v === 1 ? 32 : 27, t, r);
                if (v === 2) MapArt.boulder(g, 36, 56, 10, 11, t, r);
                for (let i = 0; i < 16; i++) D(g, (v === 1 ? 20 : 13) + r() * 20, (v === 1 ? 22 : 27) + r() * 6, 2.6 + r() * 2, 1.7, ['#4f8f3b', '#6fae4b', '#3d7431'][i % 3]);
                for (let i = 0; i < 7; i++) MapArt.blades(g, 8 + r() * 48, 57, 7, i % 2 ? '#3f8a3a' : '#7fc35c', r);
            } else if (biome === BIOMES.FOREST) {
                MapArt.shadow(g, 33, 55, 25, 8, 0.5);
                if (v === 2) {
                    // Ancient broadleaf
                    MapArt.poly(g, [[22, 57], [27, 44], [27, 28], [38, 28], [38, 44], [44, 57], [34, 53]], '#54402f', '#20160e', 2);
                    g.fillStyle = '#7b6047'; g.fillRect(29, 30, 2.6, 22);
                    MapArt.foliage(g, [[14, 25, 12], [50, 25, 12], [32, 29, 13], [23, 9, 13], [42, 9, 13], [32, 0, 12]], ['#0d2814', '#1c4d25', '#2f6d33', '#64a04b'], r);
                } else {
                    // Layered pine
                    g.fillStyle = '#20160e'; g.fillRect(27, 42, 11, 15); g.fillStyle = '#5e442f'; g.fillRect(28.5, 42, 8, 13.5); g.fillStyle = '#836246'; g.fillRect(29.5, 42, 2.2, 13);
                    const lean = v ? 1.5 : -1, tiers = v ? [[-10, 13, 13], [2, 26, 18], [15, 38, 22], [28, 50, 26]] : [[-6, 17, 15], [9, 32, 21], [23, 48, 26]];
                    for (const [top, bot, half] of tiers.slice().reverse()) {
                        const cx = 32 + lean * (1 - bot / 50), pts = [[cx, top]], teeth = 6;
                        for (let i = 0; i <= teeth; i++) { const x = cx + half - (half * 2 * i) / teeth; pts.push([x, bot - Math.abs(i - teeth / 2) * 1.3 + (i % 2 ? -3.4 : 1.2)]); }
                        MapArt.poly(g, pts, MapArt.grad(g, cx - half, top, cx + half, bot, ['#4f9048', '#2c6a35', '#173f23']), '#0b2412', 1.8);
                        g.strokeStyle = '#7fb562aa'; g.lineWidth = 1.4; g.lineCap = 'round';
                        for (let i = 0; i < 5; i++) { const k = 0.25 + i * 0.16; g.beginPath(); g.moveTo(cx - half * k * 0.55, top + (bot - top) * k); g.lineTo(cx - half * k * 0.92, top + (bot - top) * k + 5); g.stroke(); }
                    }
                }
            } else if (biome === BIOMES.DESERT && alt) {
                MapArt.shadow(g, 33, 54, 19, 6);
                // Saguaro
                const limb = (pts, w) => {
                    for (const [col, lw, dx] of [['#143d22', w + 3, 0], ['#2f7a3f', w, 0], ['#5cab57', w * 0.34, -w * 0.2]]) {
                        g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.beginPath(); g.moveTo(pts[0][0] + dx, pts[0][1]);
                        if (pts.length === 3) g.quadraticCurveTo(pts[1][0] + dx, pts[1][1], pts[2][0] + dx, pts[2][1]); else g.lineTo(pts[1][0] + dx, pts[1][1]);
                        g.stroke();
                    }
                };
                const f = v === 1 ? -1 : 1, X = (x) => 32 + (x - 32) * f;
                limb([[X(32), 34], [X(14), 36], [X(15), v === 2 ? 14 : 18]], 7.5);
                if (v !== 2) limb([[X(32), 42], [X(50), 43], [X(49), 26]], 7);
                limb([[32, 52], [32, v === 2 ? -2 : 4]], 11);
                g.strokeStyle = '#143d2299'; g.lineWidth = 0.9;
                for (const x of [30, 34]) { g.beginPath(); g.moveTo(x, 50); g.lineTo(x, 6); g.stroke(); }
                for (let i = 0; i < 16; i++) { g.fillStyle = '#f3efcf'; g.fillRect(27 + r() * 10, 6 + r() * 44, 1.1, 1.1); }
                D(g, 32, v === 2 ? -7 : -1, 3.4, 2.6, '#e35c86'); D(g, 32, v === 2 ? -7.6 : -1.6, 1.6, 1.2, '#ffd86b');
            } else if (biome === BIOMES.DESERT) {
                MapArt.shadow(g, 34, 54, 27, 8);
                if (v === 1) {
                    // Broken temple columns
                    for (const [x, top, w] of [[13, 4, 13], [38, 22, 13]]) {
                        MapArt.poly(g, [[x, 52], [x, top + 3], [x + w * 0.4, top], [x + w * 0.7, top + 5], [x + w, top + 2], [x + w, 52]], MapArt.grad(g, x, 0, x + w, 0, ['#f0d199', '#cf9f5e', '#93622f']), '#54341a', 2);
                        g.strokeStyle = '#8f632f88'; g.lineWidth = 1; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x + (w * k) / 4, top + 8); g.lineTo(x + (w * k) / 4, 50); g.stroke(); }
                        MapArt.poly(g, [[x - 3, 55], [x - 3, 50], [x + w + 3, 50], [x + w + 3, 55]], '#c4935a', '#54341a', 1.6);
                    }
                    MapArt.poly(g, [[27, 57], [30, 50], [38, 51], [40, 57]], '#dcae70', '#54341a', 1.6);
                } else {
                    // Banded sandstone spire
                    const w = v ? 5 : 0, pts = [[9, 55], [14, 38], [12, 30], [18 + w, 8], [28, 3], [42 - w, 7], [48, 28], [51, 40], [57, 55]];
                    MapArt.poly(g, pts, '#b5662f', '#4c240f', 2.2);
                    g.save(); g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.clip();
                    for (const [y, col] of [[2, '#eaa55e'], [11, '#cd7c3c'], [20, '#e2954f'], [27, '#b2602b'], [37, '#cf7e3d'], [46, '#a55626']]) { g.fillStyle = col; g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(32, y + 5, 64, y); g.lineTo(64, y + 7); g.quadraticCurveTo(32, y + 11, 0, y + 7); g.fill(); }
                    g.fillStyle = MapArt.grad(g, 8, 0, 58, 0, ['rgba(255,226,170,0.34)', 'rgba(255,226,170,0)', 'rgba(54,20,8,0.55)']); g.fillRect(0, 0, 64, 60);
                    g.restore();
                }
            } else if (biome === BIOMES.HILLS) {
                MapArt.shadow(g, 33, 55, 29, 8);
                const t = ['#232c2e', '#4b5857', '#738079', '#adb8a6'];
                if (v === 0) { MapArt.boulder(g, 44, 52, 15, 29, t, r); MapArt.boulder(g, 22, 54, 19, 40, t, r); }
                else if (v === 1) { MapArt.boulder(g, 20, 50, 14, 24, t, r); MapArt.boulder(g, 38, 54, 22, 44, t, r); MapArt.boulder(g, 16, 57, 9, 11, t, r); }
                else { MapArt.boulder(g, 32, 50, 16, 47, t, r); MapArt.boulder(g, 15, 55, 12, 21, t, r); MapArt.boulder(g, 50, 55, 11, 18, t, r); }
                for (let i = 0; i < 9; i++) MapArt.blades(g, 6 + r() * 52, 58, 8, i % 2 ? '#5f7442' : '#a4b577', r);
            } else {
                // Snow-capped peaks
                MapArt.shadow(g, 33, 56, 31, 7);
                const peak = (x, base, w, h) => {
                    const top = base - h, k = (a, b) => [x + a * w, base - b * h];
                    MapArt.poly(g, [k(-1, 0), k(-0.56, 0.4), k(-0.4, 0.46), k(-0.1, 0.92), [x, top], k(0.16, 0.86), k(0.42, 0.5), k(0.58, 0.44), k(1, 0)], '#56637a', '#161e2d', 2.2);
                    MapArt.poly(g, [[x, top], k(0.16, 0.86), k(0.42, 0.5), k(0.58, 0.44), k(1, 0), k(0.16, 0), k(0.02, 0.34), k(0.12, 0.6)], '#2c374b');
                    MapArt.poly(g, [k(-0.62, 0), k(-0.4, 0.3), k(-0.22, 0)], '#6d7b93');
                    MapArt.poly(g, [[x, top], k(0.16, 0.86), k(0.36, 0.58), k(0.22, 0.62), k(0.12, 0.5), k(0.02, 0.64), k(-0.1, 0.5), k(-0.2, 0.62), k(-0.36, 0.54), k(-0.1, 0.92)], '#f3f8fc');
                    MapArt.poly(g, [[x, top], k(0.16, 0.86), k(0.36, 0.58), k(0.22, 0.62), k(0.12, 0.5), k(0.06, 0.68)], '#b3c5d8');
                };
                if (v === 0) { peak(48, 55, 17, 36); peak(26, 57, 26, 62); }
                else if (v === 1) { peak(15, 54, 16, 38); peak(37, 57, 27, 66); }
                else { peak(17, 55, 17, 46); peak(47, 55, 17, 50); peak(32, 58, 22, 40); }
            }
        });
    }

    // -------------------------------------------------------------------------
    // Towns
    // -------------------------------------------------------------------------
    static cottage(g, x, y, w, h, roof, wall, lit = '#ffd873') {
        // x,y = bottom-left of the front wall. Gable faces left, long roof runs to the right.
        const gw = w * 0.42, rh = h * 0.95, ink = '#2a1a12';
        MapArt.poly(g, [[x + gw, y], [x + gw, y - h], [x + w, y - h], [x + w, y]], MapArt.grad(g, x + gw, 0, x + w, 0, [wall[1], wall[2]]), ink, 1.4);
        MapArt.poly(g, [[x, y], [x, y - h], [x + gw / 2, y - h - rh * 0.8], [x + gw, y - h], [x + gw, y]], wall[0], ink, 1.4);
        g.strokeStyle = '#6b4528'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + gw, y - h); g.moveTo(x + gw / 2, y - h); g.lineTo(x + gw / 2, y - h - rh * 0.7); g.moveTo(x + gw + (w - gw) * 0.5, y); g.lineTo(x + gw + (w - gw) * 0.5, y - h); g.stroke();
        MapArt.poly(g, [[x + gw / 2, y - h - rh], [x + w - gw * 0.35, y - h - rh], [x + w + 2.4, y - h + 2], [x + gw - 0.5, y - h + 2]], MapArt.grad(g, 0, y - h - rh, 0, y - h + 2, [roof[0], roof[1], roof[2]]), ink, 1.4);
        g.strokeStyle = roof[2]; g.lineWidth = 0.9;
        for (let k = 1; k < 4; k++) { const q = k / 4; g.beginPath(); g.moveTo(x + gw / 2 + (gw / 2) * q, y - h - rh + (rh + 2) * q); g.lineTo(x + w - gw * 0.35 + (gw * 0.35 + 2.4) * q, y - h - rh + (rh + 2) * q); g.stroke(); }
        MapArt.poly(g, [[x - 2.4, y - h + 2.4], [x + gw / 2, y - h - rh - 1], [x + gw / 2 + 2.2, y - h - rh], [x + 1, y - h + 3.4]], roof[1], ink, 1);
        g.fillStyle = '#4a2c18'; safeRoundRectPath(g, x + gw / 2 - 2.2, y - h * 0.62, 4.4, h * 0.62, 1.6);
        g.fillStyle = lit; g.strokeStyle = ink; g.lineWidth = 0.9;
        for (const wx of [x + gw + (w - gw) * 0.14, x + gw + (w - gw) * 0.62]) { g.fillRect(wx, y - h * 0.68, 4, 4); g.strokeRect(wx, y - h * 0.68, 4, 4); }
    }

    static town(biome, scale = SPRITE_SCALE) {
        return MapArt.sprite('town:' + biome, (g) => {
            const r = MapArt.rng(BIOME_ORDER.indexOf(biome) + 900), P = MapArt.poly, D = MapArt.disc, ink = '#1f1712';
            MapArt.shadow(g, 32, 48, 48, 17, 0.42);
            const wallRing = (a, b, front) => {
                for (let i = 0; i <= 26; i++) {
                    const t = Math.PI * (front ? i / 26 : 1 + i / 26), x = 32 + Math.cos(t) * 45, y = 44 + Math.sin(t) * 14;
                    if (front && Math.abs(x - 32) < 9) continue;
                    D(g, x, y + 1.4, 4.2, 3.3, ink); D(g, x, y, 3.6, 2.8, i % 2 ? a : b); D(g, x - 0.8, y - 1, 1.7, 1, 'rgba(255,255,255,0.35)');
                }
            };
            if (biome === BIOMES.PLAINS) {
                wallRing('#8d8a80', '#a5a196', false);
                D(g, 32, 45, 40, 11, '#c7a674');
                const thatch = ['#e0b45f', '#b98638', '#7c5522'], red = ['#d3543f', '#a63429', '#6e1f1b'], cream = ['#f3e4c3', '#dcc79d', '#ae9468'];
                // Mill tower (sails are drawn live)
                P(g, [[45, 40], [47.5, 4], [58.5, 4], [61, 40]], MapArt.grad(g, 45, 0, 61, 0, ['#efe1c2', '#cdb78e', '#8f7a57']), ink, 1.5);
                P(g, [[45, 5], [53, -9], [61, 5]], MapArt.grad(g, 0, -9, 0, 5, red), ink, 1.5);
                g.fillStyle = '#ffd873'; g.fillRect(51, 22, 4, 5); g.fillStyle = '#4a2c18'; safeRoundRectPath(g, 50.5, 32, 5, 8, 2);
                MapArt.cottage(g, 14, 30, 27, 11, red, cream);
                g.fillStyle = ink; g.fillRect(32.2, 2, 6, 9); g.fillStyle = '#8e8a83'; g.fillRect(33.2, 3, 4, 8);
                MapArt.cottage(g, -6, 45, 32, 13, thatch, cream);
                MapArt.cottage(g, 26, 50, 28, 12, red, cream);
                MapArt.foliage(g, [[-6, 27, 7], [2, 23, 7], [-1, 30, 6]], ['#173d1b', '#2b6a2c', '#45913c', '#8bcb5c'], r);
                wallRing('#8d8a80', '#a5a196', true);
            } else if (biome === BIOMES.FOREST) {
                D(g, 32, 46, 40, 11, '#6f5a43');
                MapArt.foliage(g, [[-6, 34, 9], [70, 34, 9]], ['#0d2814', '#1c4d25', '#2f6d33', '#64a04b'], r);
                // Great tree hall
                P(g, [[8, 53], [19, 42], [21, 14], [43, 14], [45, 42], [56, 53], [40, 50], [24, 50]], MapArt.grad(g, 14, 0, 50, 0, ['#8d6b4c', '#65492f', '#3a2718']), ink, 2);
                g.strokeStyle = '#3a271899'; g.lineWidth = 1.2; for (const x of [25, 30, 36, 41]) { g.beginPath(); g.moveTo(x, 18); g.quadraticCurveTo(x + (x - 32) * 0.1, 36, x + (x - 32) * 0.5, 50); g.stroke(); }
                MapArt.foliage(g, [[-2, 8, 13], [66, 8, 13], [14, 14, 13], [50, 14, 13], [32, 10, 14], [10, -8, 14], [54, -8, 14], [24, -20, 14], [42, -20, 14], [32, -8, 15]], ['#0f3018', '#1f5a2b', '#358040', '#7fbf57'], r);
                g.fillStyle = ink; g.beginPath(); g.arc(32, 41, 7, Math.PI, 0); g.lineTo(39, 51); g.lineTo(25, 51); g.fill();
                g.fillStyle = MapArt.grad(g, 0, 35, 0, 51, ['#ffe9a0', '#f0a83c']); g.beginPath(); g.arc(32, 41, 5.4, Math.PI, 0); g.lineTo(37.4, 51); g.lineTo(26.6, 51); g.fill();
                for (const [x, y] of [[23, 28], [39, 25]]) { D(g, x, y, 3.6, 3.6, ink); D(g, x, y, 2.7, 2.7, '#ffd873'); }
                // Rope walk and treehouse
                MapArt.cottage(g, 48, 38, 18, 8, ['#5f9a4c', '#3c7238', '#20492a'], ['#c9a878', '#a98656', '#775a38']);
                MapArt.cottage(g, -8, 48, 21, 9, ['#5f9a4c', '#3c7238', '#20492a'], ['#c9a878', '#a98656', '#775a38']);
            } else if (biome === BIOMES.DESERT) {
                D(g, 32, 46, 44, 13, '#f0cf8b');
                const box = (x, y, w, h) => { P(g, [[x, y], [x, y - h], [x + w, y - h], [x + w, y]], MapArt.grad(g, x, 0, x + w, 0, ['#fff0c9', '#eccb8c', '#b5854a']), ink, 1.5); g.fillStyle = '#8f632f'; for (let k = x + 2; k < x + w - 3; k += 5) g.fillRect(k, y - h + 2.6, 2.6, 1.4); };
                const dome = (x, y, s) => { g.beginPath(); g.moveTo(x - s, y); g.bezierCurveTo(x - s * 1.35, y - s * 0.9, x - s * 0.4, y - s * 1.1, x, y - s * 1.85); g.bezierCurveTo(x + s * 0.4, y - s * 1.1, x + s * 1.35, y - s * 0.9, x + s, y); g.closePath(); g.fillStyle = MapArt.grad(g, x - s, 0, x + s, 0, ['#ffe48a', '#f0ae2e', '#a5651a']); g.fill(); g.strokeStyle = ink; g.lineWidth = 1.5; g.stroke(); D(g, x - s * 0.45, y - s * 0.75, s * 0.17, s * 0.35, '#fffbe0'); g.strokeStyle = '#8a5a14'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y - s * 1.8); g.lineTo(x, y - s * 2.35); g.stroke(); D(g, x, y - s * 2.4, 1.4, 1.4, '#ffe48a'); };
                box(-3, 40, 14, 27); dome(4, 13, 7);
                box(52, 38, 12, 31); dome(58, 7, 6);
                box(14, 40, 35, 25); dome(31.5, 15, 13.5);
                g.fillStyle = '#5b3716'; g.beginPath(); g.arc(31.5, 32, 5, Math.PI, 0); g.lineTo(36.5, 40); g.lineTo(26.5, 40); g.fill();
                g.fillStyle = '#ffcf66'; for (const x of [18, 41]) { g.beginPath(); g.arc(x + 1.8, 26, 2, Math.PI, 0); g.lineTo(x + 3.8, 31); g.lineTo(x - 0.2, 31); g.fill(); }
                // Market awnings
                for (const [x, c1] of [[-8, '#c9403a'], [44, '#2f7f9e']]) { P(g, [[x, 50], [x + 3, 42], [x + 19, 42], [x + 22, 50]], '#fbeed0', ink, 1.3); g.fillStyle = c1; for (let k = 0; k < 3; k++) P(g, [[x + 3 + k * 6, 42], [x + 6 + k * 6, 42], [x + 4 + k * 7, 50], [x + 0.6 + k * 7, 50]], c1); g.strokeStyle = ink; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x + 1, 50); g.lineTo(x + 1, 56); g.moveTo(x + 21, 50); g.lineTo(x + 21, 56); g.stroke(); }
                // Oasis pool and palms
                D(g, 32, 54, 13, 5, '#8a6a38'); D(g, 32, 53.4, 11.6, 4, '#2fa3c4'); D(g, 29, 52.4, 5, 1.2, '#bdf0f7');
                for (const [x, y, f] of [[14, 55, -1], [70, 50, 1]]) { g.strokeStyle = ink; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + f * 3, y - 12, x + f, y - 22); g.stroke(); g.strokeStyle = '#96703f'; g.lineWidth = 2.4; g.stroke(); for (let k = 0; k < 7; k++) { const a = -2.9 + k * 0.45, X = x + f; for (const [col, lw] of [['#123a1c', 3.6], ['#3f9147', 2.2]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(X, y - 22); g.quadraticCurveTo(X + Math.cos(a) * 7, y - 28 + Math.sin(a) * 4, X + Math.cos(a) * 13, y - 21 + Math.sin(a) * 6); g.stroke(); } } }
            } else if (biome === BIOMES.HILLS) {
                wallRing('#6d776f', '#8a948a', false);
                D(g, 32, 46, 41, 12, '#7f8885');
                const stone = ['#c3cbc0', '#8b958d', '#4e5853'], slate = ['#7d93a5', '#526879', '#2e3f4d'];
                MapArt.cottage(g, 48, 40, 24, 10, slate, ['#c3cbc0', '#9aa49b', '#6d776f']);
                P(g, [[17, 48], [20, -8], [43, -8], [46, 48]], MapArt.grad(g, 17, 0, 46, 0, stone), ink, 1.8);
                g.fillStyle = '#4e585366'; for (let y = -4; y < 46; y += 6) for (let x = 20 + (y / 6 % 2 ? 0 : 4); x < 42; x += 8) g.fillRect(x, y, 5.4, 0.9);
                P(g, [[14, -8], [14, -20], [19, -20], [19, -15], [25, -15], [25, -20], [30, -20], [30, -15], [34, -15], [34, -20], [39, -20], [39, -15], [44, -15], [44, -20], [49, -20], [49, -8]], MapArt.grad(g, 14, 0, 49, 0, stone), ink, 1.6);
                g.fillStyle = ink; safeRoundRectPath(g, 27, 34, 10, 14, 5); g.fillStyle = '#7a4d2a'; safeRoundRectPath(g, 28.2, 35.4, 7.6, 12.6, 4);
                g.fillStyle = '#ffcf66'; for (const [x, y] of [[25, 8], [36, 8], [30.5, 20]]) safeRoundRectPath(g, x, y, 3.4, 7, 1.6);
                MapArt.cottage(g, -10, 50, 27, 11, slate, ['#c3cbc0', '#9aa49b', '#6d776f']);
                wallRing('#6d776f', '#8a948a', true);
            } else {
                D(g, 32, 47, 44, 12, '#c9d3de');
                const gran = ['#aab7c8', '#6a788e', '#364257'];
                const tower = (x, base, w, h) => { P(g, [[x, base], [x + 1, base - h], [x + w - 1, base - h], [x + w, base]], MapArt.grad(g, x, 0, x + w, 0, gran), ink, 1.6); P(g, [[x - 2, base - h], [x + w / 2, base - h - w * 1.35], [x + w + 2, base - h]], MapArt.grad(g, x, 0, x + w, 0, ['#ffffff', '#e2ebf4', '#9fb1c6']), ink, 1.6); g.fillStyle = '#ffb04a'; safeRoundRectPath(g, x + w / 2 - 1.6, base - h + 6, 3.2, 6, 1.4); };
                tower(20, 34, 11, 40); tower(35, 34, 11, 47);
                P(g, [[4, 46], [4, 20], [60, 20], [60, 46]], MapArt.grad(g, 4, 0, 60, 0, gran), ink, 1.8);
                P(g, [[3, 21], [3, 16], [61, 16], [61, 21]], '#eef4f9', ink, 1.3);
                g.fillStyle = '#36425766'; for (let y = 24; y < 44; y += 6) for (let x = 6 + (y / 6 % 2 ? 0 : 4); x < 56; x += 9) g.fillRect(x, y, 6, 0.9);
                tower(-6, 50, 15, 40); tower(55, 50, 15, 40);
                g.fillStyle = ink; g.beginPath(); g.arc(32, 38, 10, Math.PI, 0); g.lineTo(42, 50); g.lineTo(22, 50); g.fill();
                g.fillStyle = MapArt.grad(g, 0, 29, 0, 50, ['#ffe08a', '#ff9a3a', '#c2410c']); g.beginPath(); g.arc(32, 38, 8, Math.PI, 0); g.lineTo(40, 50); g.lineTo(24, 50); g.fill();
                g.strokeStyle = '#3a1a10'; g.lineWidth = 1.3; for (const x of [27, 32, 37]) { g.beginPath(); g.moveTo(x, 31); g.lineTo(x, 50); g.stroke(); }
                for (const [x, y, w] of [[-4, 54, 12], [66, 54, 11], [16, 54, 7]]) D(g, x, y, w, 3.6, '#f6fafd');
            }
        }, scale);
    }

    // -------------------------------------------------------------------------
    // Boss lairs: a proper ring of standing stones for each region
    // -------------------------------------------------------------------------
    static lair(biome) {
        return MapArt.sprite('lair:' + biome, (g) => {
            const r = MapArt.rng(BIOME_ORDER.indexOf(biome) + 40), desert = biome === BIOMES.DESERT, mtn = biome === BIOMES.MOUNTAINS;
            const t = desert ? ['#4a2a12', '#a8713a', '#d7a45f', '#f6d79a'] : (mtn ? ['#10151f', '#2b3446', '#4a566c', '#8796ac'] : ['#1a211f', '#46514d', '#6c7973', '#a5b2a4']);
            const floor = desert ? ['#8f5a28', '#6e4119'] : (mtn ? ['#232b3b', '#171d2a'] : ['#39422f', '#272e22']);
            MapArt.shadow(g, 32, 38, 46, 26, 0.5);
            MapArt.disc(g, 32, 36, 40, 22, t[0]); MapArt.disc(g, 32, 35, 38, 20.5, floor[0]); MapArt.disc(g, 32, 35, 27, 14, floor[1]);
            g.strokeStyle = t[1]; g.lineWidth = 1.4; g.beginPath(); safeEllipse(g, 32, 35, 33, 17.4, 0, 0, 6.29); g.stroke();
            // Rune ticks
            for (let i = 0; i < 16; i++) { const a = i * 0.3927; g.beginPath(); g.moveTo(32 + Math.cos(a) * 29, 35 + Math.sin(a) * 15); g.lineTo(32 + Math.cos(a + 0.07) * 32, 35 + Math.sin(a + 0.07) * 17); g.stroke(); }
            const stone = (x, y, w, h) => {
                MapArt.shadow(g, x + 2, y, w * 1.1, 4, 0.5);
                MapArt.poly(g, [[x - w / 2, y], [x - w / 2 + 1, y - h + 3], [x - w * 0.1, y - h], [x + w / 2 - 1, y - h + 4], [x + w / 2, y]], MapArt.grad(g, x - w / 2, 0, x + w / 2, 0, [t[3], t[2], t[1]]), t[0], 1.7);
                g.strokeStyle = t[0] + 'aa'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - 1, y - h * 0.7); g.lineTo(x + 1.5, y - h * 0.5); g.lineTo(x - 0.5, y - h * 0.3); g.stroke();
            };
            stone(16, 24, 9, 25); stone(32, 20, 10, 30); stone(48, 24, 9, 25);
            // Altar
            MapArt.poly(g, [[22, 40], [24, 32], [40, 32], [42, 40]], t[2], t[0], 1.6);
            MapArt.poly(g, [[22, 40], [42, 40], [41, 46], [23, 46]], t[1], t[0], 1.6);
            stone(-3, 38, 10, 27); stone(67, 38, 10, 27); stone(9, 54, 10, 22); stone(55, 54, 10, 22);
            if (!desert && !mtn) for (let i = 0; i < 14; i++) MapArt.disc(g, 4 + r() * 58, 50 + r() * 6, 2.4, 1.3, '#4f7a3c');
        });
    }

    static shrine(rarity) {
        return MapArt.sprite('shrine:' + rarity, (g) => {
            const D = MapArt.disc, ink = '#1b222c', grade = { common: 0, rare: 1, epic: 2, legendary: 3 }[rarity] || 0;
            const s = [['#c3cbd4', '#87929f', '#4b5663'], ['#c4d3e2', '#7f95ab', '#43566a'], ['#d2c8e4', '#8f80ad', '#4e4168'], ['#fff0c0', '#d5a84a', '#7d571c']][grade];
            MapArt.shadow(g, 33, 54, 24, 7, 0.45);
            MapArt.poly(g, [[12, 56], [14, 49], [50, 49], [52, 56]], MapArt.grad(g, 12, 0, 52, 0, s), ink, 1.7);
            MapArt.poly(g, [[17, 49], [18.5, 43], [45.5, 43], [47, 49]], MapArt.grad(g, 17, 0, 47, 0, s), ink, 1.6);
            MapArt.poly(g, [[22, 43], [24.5, 8], [32, -3], [39.5, 8], [42, 43]], MapArt.grad(g, 22, 0, 42, 0, s), ink, 1.8);
            MapArt.poly(g, [[24.5, 8], [32, -3], [32, 12]], 'rgba(255,255,255,0.45)');
            D(g, 32, 24, 8, 8, ink);
            g.strokeStyle = ink + 'aa'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(29, 38); g.lineTo(35, 38); g.moveTo(30, 41); g.lineTo(34, 41); g.stroke();
            if (grade > 1) for (const x of [15, 49]) MapArt.poly(g, [[x - 3, 49], [x, 36], [x + 3, 49]], s[1], ink, 1.3);
        });
    }

    static grave(pile) {
        return MapArt.sprite('grave:' + pile, (g) => {
            const ink = '#1c242b', slab = (x, y, w, h, tilt) => {
                g.save(); g.translate(x, y); g.rotate(tilt);
                g.fillStyle = ink; g.beginPath(); g.moveTo(-w / 2 - 1.6, 1); g.lineTo(-w / 2 - 1.6, -h + w / 2); g.arc(0, -h + w / 2, w / 2 + 1.6, Math.PI, 0); g.lineTo(w / 2 + 1.6, 1); g.fill();
                g.fillStyle = MapArt.grad(g, -w / 2, 0, w / 2, 0, ['#b2c0c7', '#7d8d96', '#4d5b65']); g.beginPath(); g.moveTo(-w / 2, 0); g.lineTo(-w / 2, -h + w / 2); g.arc(0, -h + w / 2, w / 2, Math.PI, 0); g.lineTo(w / 2, 0); g.fill();
                g.fillStyle = '#5c4a1a'; g.fillRect(-2.3, -h + 7, 5, 17); g.fillRect(-7.3, -h + 12, 15, 5);
                g.fillStyle = '#ffd665'; g.fillRect(-2.2, -h + 6, 4, 16); g.fillRect(-7, -h + 11, 14, 4);
                g.restore();
            };
            MapArt.shadow(g, 33, 54, pile ? 29 : 22, 7, 0.5);
            MapArt.disc(g, 32, 54, pile ? 26 : 19, 5.6, '#5a432c'); MapArt.disc(g, 31, 52.8, pile ? 23 : 16, 3.8, '#7a5d3e');
            if (pile) { slab(46, 50, 17, 28, 0.13); slab(24, 53, 24, 40, -0.05); } else slab(30, 53, 26, 40, -0.04);
            // A sword left standing by the stone
            g.save(); g.translate(pile ? 50 : 49, 55); g.rotate(0.16);
            g.fillStyle = ink; g.fillRect(-2.4, -26, 4.8, 26); g.fillStyle = '#dbe4ea'; g.fillRect(-1.3, -25, 2.6, 25); g.fillStyle = ink; g.fillRect(-6, -28.6, 12, 4); g.fillStyle = '#d5a84a'; g.fillRect(-5, -27.8, 10, 2.4); g.fillStyle = '#6b4528'; g.fillRect(-1.4, -34.5, 2.8, 7); MapArt.disc(g, 0, -35, 2.2, 2.2, '#d5a84a');
            g.restore();
            const r = MapArt.rng(6); for (let i = 0; i < 6; i++) MapArt.blades(g, 12 + r() * 38, 58, 7, i % 2 ? '#3f7a3a' : '#7fae5c', r);
        });
    }
}

function safeRoundRectPath(g, x, y, w, h, r) {
    g.beginPath();
    safeRoundRect(g, x, y, w, h, r);
    g.fill();
}

class GameMap {
    constructor() {
        this.width = MAP_WIDTH;
        this.height = MAP_HEIGHT;
        this.tiles = [];
        this.noise = new NoiseGenerator(404);
        this.detailNoise = new NoiseGenerator(909);

        // 5 Towns in strict progression order: Plains -> Forest -> Desert -> Hills -> Mountains
        this.towns = {
            [BIOMES.PLAINS]:    { x: 24, y: 82, name: 'Oakhaven',          biome: BIOMES.PLAINS,    desc: 'A peaceful farming hamlet in the sunlit Plains.' },
            [BIOMES.FOREST]:    { x: 24, y: 30, name: 'Sylvan Hollow',     biome: BIOMES.FOREST,    desc: 'A lantern-lit sanctuary beneath the ancient canopy.' },
            [BIOMES.DESERT]:    { x: 58, y: 78, name: 'Sunspire Oasis',    biome: BIOMES.DESERT,    desc: 'A golden-domed bazaar beside a desert spring.' },
            [BIOMES.HILLS]:     { x: 64, y: 26, name: 'Cragwatch',         biome: BIOMES.HILLS,     desc: 'A windswept stone watchtower atop the highland ridges.' },
            [BIOMES.MOUNTAINS]: { x: 94, y: 48, name: 'Frostpeak Citadel', biome: BIOMES.MOUNTAINS, desc: 'A granite fortress carved into the alpine peaks.' }
        };

        // 5 Unique Boss Spawn Tiles (1 per biome, tucked deep into each biome's wilderness)
        this.bossLairs = {
            [BIOMES.PLAINS]:    { x: 12, y: 94, biome: BIOMES.PLAINS,    bossId: 'alpha_wolf',     bossName: 'Alpha Wolf',     title: 'Circle of Ancient Stones' },
            [BIOMES.FOREST]:    { x: 12, y: 14, biome: BIOMES.FOREST,    bossId: 'druid',          bossName: 'Druid',          title: 'Heart of the Elder Grove' },
            [BIOMES.DESERT]:    { x: 58, y: 96, biome: BIOMES.DESERT,    bossId: 'sand_worm',      bossName: 'Sand Worm',      title: 'Sunken Pharaoh Altar' },
            [BIOMES.HILLS]:     { x: 54, y: 10, biome: BIOMES.HILLS,     bossId: 'cyclops',        bossName: 'Cyclops',        title: 'Titan Monolith Crest' },
            [BIOMES.MOUNTAINS]: { x: 97, y: 18, biome: BIOMES.MOUNTAINS, bossId: 'ancient_dragon', bossName: 'Ancient Dragon', title: 'Dragon Summit Caldera' }
        };

        // Track boss defeat states per biome (with alphaWolfDefeated getter/setter for compatibility)
        this.bossesDefeated = {
            [BIOMES.PLAINS]: false,
            [BIOMES.FOREST]: false,
            [BIOMES.DESERT]: false,
            [BIOMES.HILLS]: false,
            [BIOMES.MOUNTAINS]: false
        };

        // Persistent Corpses across character deaths: key "x,y" -> [{ name, items: [] }]
        this.corpsesByCoord = {};
        // Shrines list for fast inspection
        this.shrines = [];
        this._lastRenderRevealX = null;
        this._lastRenderRevealY = null;
        this._hasAnyCorpses = false;

        // Player begins 2 tiles South of the Plains Town (24, 82) -> (24, 84), with NO road from spawn to town!
        this.playerSpawn = { x: 24, y: 84 };
        // Backwards-compatible pointer to Plains Boss position
        this.bossPos = { x: this.bossLairs[BIOMES.PLAINS].x, y: this.bossLairs[BIOMES.PLAINS].y };

        this.generateMap();
    }

    get alphaWolfDefeated() {
        return !!this.bossesDefeated[BIOMES.PLAINS];
    }

    set alphaWolfDefeated(val) {
        this.bossesDefeated[BIOMES.PLAINS] = !!val;
    }

    isBossDefeated(biome = BIOMES.PLAINS) {
        return !!this.bossesDefeated[biome];
    }

    isAnyBossDefeated() {
        return BIOME_ORDER.some(b => !!this.bossesDefeated[b]);
    }

    setBossDefeated(biome = BIOMES.PLAINS, val = true) {
        this.bossesDefeated[biome] = !!val;
        if (val && Array.isArray(this.shrines)) {
            for (const shrine of this.shrines) {
                if (shrine && shrine.biome === biome) {
                    shrine.revealed = true;
                }
            }
        }
    }

    isShrineRevealedOnMap(shrine) {
        if (!shrine) return false;
        return !!(this.isBossDefeated(shrine.biome) || shrine.revealed || shrine.used);
    }

    // Marks any shrines visible on the player's 9x9 screen viewport (`[-4, +4]` tiles around `(px, py)`) as `revealed = true`
    revealShrinesInViewport(px, py) {
        const half = Math.floor(VIEWPORT_TILES / 2); // 4
        const newlyRevealed = [];
        if (!Array.isArray(this.shrines) || typeof px !== 'number' || typeof py !== 'number') return newlyRevealed;
        for (const shrine of this.shrines) {
            if (!shrine || shrine.revealed) continue;
            if (Math.abs(shrine.x - px) <= half && Math.abs(shrine.y - py) <= half) {
                shrine.revealed = true;
                newlyRevealed.push(shrine);
            }
        }
        return newlyRevealed;
    }

    // When a boss is defeated, all enemies from previous region(s) no longer spawn combat popups:
    // e.g. Defeating Forest Boss auto-clears Plains; defeating Mountains Boss auto-clears ALL 5 regions (including Mountains)!
    isRegionAutoCleared(biome = BIOMES.PLAINS) {
        if (this.isBossDefeated(BIOMES.MOUNTAINS)) return true;
        const idx = BIOME_ORDER.indexOf(biome);
        if (idx < 0 || idx >= BIOME_ORDER.length - 1) return false;
        for (let nextIdx = idx + 1; nextIdx < BIOME_ORDER.length; nextIdx++) {
            if (this.isBossDefeated(BIOME_ORDER[nextIdx])) {
                return true;
            }
        }
        return false;
    }

    // Update Mountains Boss metadata & Boss Lair tile whenever the Forsaken Hero replaces the Ancient Dragon (or resets back)
    setMountainsBossInfo(forsakenHeroSnapshot = null) {
        const lair = this.bossLairs && this.bossLairs[BIOMES.MOUNTAINS];
        if (!lair) return;
        if (forsakenHeroSnapshot) {
            lair.bossId = 'forsaken_hero';
            lair.bossName = forsakenHeroSnapshot.heroName
                ? `Forsaken Hero (${forsakenHeroSnapshot.heroName})`
                : 'Forsaken Hero';
            lair.title = "Forsaken Hero's Lair";
        } else {
            lair.bossId = 'ancient_dragon';
            lair.bossName = 'Ancient Dragon';
            lair.title = 'Dragon Summit Caldera';
        }
        const tile = this.getTile(lair.x, lair.y);
        if (tile) {
            tile.bossId = lair.bossId;
            tile.bossName = lair.bossName;
            tile.lairTitle = lair.title;
        }
    }

    // Find the nearest walkable tile to any floating-point coordinate `(fx, fy)` (used when landing from Wings flight!)
    findNearestWalkableTile(fx, fy) {
        const cx = Math.max(1, Math.min(this.width - 2, Math.round(fx)));
        const cy = Math.max(1, Math.min(this.height - 2, Math.round(fy)));
        if (this.isWalkable(cx, cy)) return { x: cx, y: cy };

        let best = null;
        let bestDist = Infinity;
        for (let r = 1; r <= 30; r++) {
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
                    const tx = cx + dx;
                    const ty = cy + dy;
                    if (tx < 1 || tx >= this.width - 1 || ty < 1 || ty >= this.height - 1) continue;
                    if (!this.isWalkable(tx, ty)) continue;
                    const d = Math.hypot(tx - fx, ty - fy);
                    if (d < bestDist) {
                        bestDist = d;
                        best = { x: tx, y: ty };
                    }
                }
            }
            if (best) return best;
        }
        return { x: this.playerSpawn.x, y: this.playerSpawn.y };
    }

    getRegionShrineCounts(biome = BIOMES.PLAINS) {
        const list = Array.isArray(this.shrines) ? this.shrines.filter(s => s && s.biome === biome) : [];
        const claimed = list.filter(s => s.used).length;
        const unclaimed = list.length - claimed;
        const discovered = list.filter(s => this.isShrineRevealedOnMap(s)).length;
        const discoveredUnclaimed = list.filter(s => this.isShrineRevealedOnMap(s) && !s.used).length;
        return {
            biome,
            total: list.length,
            claimed,
            unclaimed,
            discovered,
            discoveredUnclaimed,
            revealed: this.isBossDefeated(biome)
        };
    }

    // Determine which of the 5 regions (Plains, Forest, Desert, Hills, Mountains) owns (x, y)
    computeBiomeAt(x, y) {
        const warpX = x + this.noise.fbm(x * 0.035, y * 0.035, 3) * 11;
        const warpY = y + this.detailNoise.fbm(x * 0.035, y * 0.035, 3) * 11;

        // 1. Eastern Alpine Range -> Mountains (east of the gorge around x ≈ 81)
        const mountainBorderX = 81 + Math.sin(y * 0.06) * 2.5 + this.noise.noise2D(x * 0.05, y * 0.05) * 2.5;
        if (x >= mountainBorderX) {
            return BIOMES.MOUNTAINS;
        }

        // 2. Western Half vs Central Half split around x ≈ 43
        const westCenterSplitX = 43 + Math.sin(y * 0.05) * 4 + (warpX - x) * 0.45;
        if (x < westCenterSplitX) {
            // West side: North is Forest, South is Plains, separated by the Western River around y = 57
            const riverY = this.getWesternRiverCenterY(x);
            return y < riverY ? BIOMES.FOREST : BIOMES.PLAINS;
        }

        // 3. Central Half (between West and Mountains): North is Hills, South is Desert
        const hillsDesertSplitY = 52 + Math.cos(x * 0.06) * 4 + (warpY - y) * 0.45;
        return y < hillsDesertSplitY ? BIOMES.HILLS : BIOMES.DESERT;
    }

    // Western River flows East-West between Forest (North) and Plains (South),
    // with a perfectly flat section at x = 21..27 (y = 57) for a straight vertical bridge at x = 24!
    getWesternRiverCenterY(x) {
        if (x >= 21 && x <= 27) return 57;
        const distFromBridge = x < 21 ? (21 - x) : (x - 27);
        const factor = Math.min(1, distFromBridge / 6);
        const curve = Math.sin((x - 24) * 0.11) * 3.2 + this.noise.noise2D(x * 0.06, 1.5) * 1.8;
        return Math.round(57 + curve * factor);
    }

    // Eastern Gorge River flows North-South between Hills/Desert (West) and Mountains (East),
    // with a perfectly straight section at y = 33..39 (x = 81) for a straight horizontal bridge at y = 36!
    getEasternRiverCenterX(y) {
        if (y >= 33 && y <= 39) return 81;
        const distFromBridge = y < 33 ? (33 - y) : (y - 39);
        const factor = Math.min(1, distFromBridge / 6);
        const curve = Math.sin((y - 36) * 0.09) * 3.0 + this.noise.noise2D(2.5, y * 0.06) * 1.8;
        return Math.round(81 + curve * factor);
    }

    generateMap() {
        this.tiles = Array.from({ length: this.height }, () => Array(this.width).fill(null));

        // Pass 1: Base Biome Ground & Sub-Terrain Variants
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                if (x === 0 || x === this.width - 1 || y === 0 || y === this.height - 1) {
                    this.tiles[y][x] = {
                        type: TILE_TYPES.BORDER,
                        biome: BIOMES.PLAINS,
                        walkable: false,
                        variant: 0,
                        subTerrain: 'border'
                    };
                    continue;
                }

                const biome = this.computeBiomeAt(x, y);
                const dVal = this.detailNoise.fbm(x * 0.14, y * 0.14, 2);
                const variant = Math.floor(Math.abs(this.noise.noise2D(x * 0.35, y * 0.35)) * 12) % 4;
                let subTerrain = 'standard';
                let shadeTier = SHADE_TIERS.LIGHT;
                if (dVal > 0.14) {
                    subTerrain = 'lush';
                    shadeTier = SHADE_TIERS.MEDIUM;
                } else if (dVal < -0.14) {
                    subTerrain = 'rugged';
                    shadeTier = SHADE_TIERS.DARK;
                }

                this.tiles[y][x] = {
                    type: TILE_TYPES.GROUND,
                    biome,
                    walkable: true,
                    variant,
                    subTerrain,
                    shadeTier
                };
            }
        }

        // Pass 2: Carve Logical Rivers
        // 2A. Western River (x = 1..43, separating Plains & Forest)
        for (let x = 1; x <= 44; x++) {
            const cy = this.getWesternRiverCenterY(x);
            for (let dy = -1; dy <= 1; dy++) {
                const ry = cy + dy;
                if (ry > 1 && ry < this.height - 1) {
                    const b = this.tiles[ry][x].biome;
                    this.tiles[ry][x] = {
                        type: TILE_TYPES.WATER,
                        biome: b,
                        walkable: false,
                        variant: (x + ry) % 3,
                        subTerrain: 'river'
                    };
                }
            }
        }

        // 2B. Eastern River / Gorge (y = 1..109, separating Hills/Desert & Mountains)
        for (let y = 1; y < this.height - 1; y++) {
            const cx = this.getEasternRiverCenterX(y);
            for (let dx = -1; dx <= 1; dx++) {
                const rx = cx + dx;
                if (rx > 1 && rx < this.width - 1) {
                    const b = this.tiles[y][rx].biome;
                    this.tiles[y][rx] = {
                        type: TILE_TYPES.WATER,
                        biome: b,
                        walkable: false,
                        variant: (rx + y) % 3,
                        subTerrain: 'river'
                    };
                }
            }
        }

        // Pass 3: Scatter Biome-Appropriate Obstacles (respecting clear zones around towns, boss lairs, and rivers)
        for (let y = 2; y < this.height - 2; y++) {
            for (let x = 2; x < this.width - 2; x++) {
                const tile = this.tiles[y][x];
                if (tile.type !== TILE_TYPES.GROUND) continue;

                // Keep banks right next to water clear so bridges and shorelines look clean
                if (this.isAdjacentToWater(x, y)) continue;

                const nVal = this.noise.fbm(x * 0.22, y * 0.22, 2);
                let threshold = 0.42;
                if (tile.biome === BIOMES.PLAINS) threshold = 0.46;    // Open meadows
                if (tile.biome === BIOMES.FOREST) threshold = 0.33;    // Denser woodland trees
                if (tile.biome === BIOMES.DESERT) threshold = 0.44;    // Open dunes with mesas/cacti
                if (tile.biome === BIOMES.HILLS) threshold = 0.36;     // Craggy highland boulders
                if (tile.biome === BIOMES.MOUNTAINS) threshold = 0.31; // Rugged alpine peaks

                if (nVal > threshold) {
                    tile.type = TILE_TYPES.OBSTACLE;
                    tile.walkable = false;
                }
            }
        }

        // Pass 4: Carve Sequential Road Network (Plains Town -> Forest Town -> Desert Town -> Hills Town -> Mountain Town)
        // Never branches out from the first town to all others; strictly follows progression order!
        this.carveSequentialRoads();

        // Pass 5: Place Straight Continuous Bridges over the two river crossings
        // Bridge 1: Straight North-South bridge at x = 24, y = 56..58 (Plains -> Forest)
        for (let y = 56; y <= 58; y++) {
            this.tiles[y][24] = {
                type: TILE_TYPES.BRIDGE,
                biome: y <= 57 ? BIOMES.FOREST : BIOMES.PLAINS,
                walkable: true,
                bridgeDir: 'vertical',
                variant: 0
            };
        }
        // Ensure approaches to Bridge 1 are road
        this.setRoadTile(24, 55);
        this.setRoadTile(24, 59);

        // Bridge 2: Straight East-West bridge at y = 36, x = 80..82 (Hills -> Mountains)
        for (let x = 80; x <= 82; x++) {
            this.tiles[36][x] = {
                type: TILE_TYPES.BRIDGE,
                biome: x >= 81 ? BIOMES.MOUNTAINS : BIOMES.HILLS,
                walkable: true,
                bridgeDir: 'horizontal',
                variant: 0
            };
        }
        // Ensure approaches to Bridge 2 are road
        this.setRoadTile(79, 36);
        this.setRoadTile(83, 36);

        // Pass 6: Clear Sanctuaries & Place the 5 Unique 1-Tile Towns and 5 Unique 1-Tile Boss Lairs
        this.placeTownsAndBossLairs();

        // Pass 6.5: Assign Ground Shades by Distance from Road & Boss Lairs (~1/3 Light, ~1/3 Medium, ~1/3 Dark per Biome)
        this.assignDistanceBasedBiomeShades();

        // Pass 7: Populate 10-15 Shrines per Biome
        this.regenerateShrines();
    }

    isAdjacentToWater(x, y) {
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const t = this.getTile(x + dx, y + dy);
                if (t && t.type === TILE_TYPES.WATER) return true;
            }
        }
        return false;
    }

    setRoadTile(x, y) {
        if (x <= 0 || x >= this.width - 1 || y <= 0 || y >= this.height - 1) return;
        const existing = this.tiles[y][x];
        if (existing && existing.type === TILE_TYPES.BRIDGE) return;
        const biome = existing ? existing.biome : this.computeBiomeAt(x, y);
        this.tiles[y][x] = {
            type: TILE_TYPES.ROAD,
            biome,
            walkable: true,
            variant: (x + y) % 3,
            subTerrain: 'standard',
            shadeTier: SHADE_TIERS.LIGHT
        };
        // Clear any obstacle immediately bordering the road so the road never feels claustrophobic
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const [dx, dy] of dirs) {
            const nt = this.getTile(x + dx, y + dy);
            if (nt && nt.type === TILE_TYPES.OBSTACLE) {
                nt.type = TILE_TYPES.GROUND;
                nt.walkable = true;
            }
        }
    }

    // Carve an orthogonal, 4-connected path between waypoints (never diagonal jumps!)
    carveWaypointsRoad(waypoints) {
        for (let i = 0; i < waypoints.length - 1; i++) {
            let cx = waypoints[i].x;
            let cy = waypoints[i].y;
            const tx = waypoints[i + 1].x;
            const ty = waypoints[i + 1].y;

            this.setRoadTile(cx, cy);
            let stepToggle = 0;
            while (cx !== tx || cy !== ty) {
                const dx = tx - cx;
                const dy = ty - cy;
                // Step orthogonally, alternating when moving diagonally so every road tile connects 4-way
                if (cx !== tx && (cy === ty || (Math.abs(dx) >= Math.abs(dy) && stepToggle % 2 === 0))) {
                    cx += Math.sign(dx);
                } else if (cy !== ty) {
                    cy += Math.sign(dy);
                } else {
                    cx += Math.sign(dx);
                }
                stepToggle++;
                this.setRoadTile(cx, cy);
            }
        }
    }

    carveSequentialRoads() {
        // 1. Plains Town (24, 82) -> North across straight bridge (24, 57) -> Forest Town (24, 30)
        // IMPORTANT: No road south of Plains Town (24, 82) toward player spawn (24, 84)!
        this.carveWaypointsRoad([
            { x: 24, y: 82 }, // Plains Town
            { x: 24, y: 68 },
            { x: 24, y: 55 }, // Bridge approach
            { x: 24, y: 30 }  // Forest Town
        ]);

        // 2. Forest Town (24, 30) -> East out of Forest -> South-East into Desert Town (58, 78)
        this.carveWaypointsRoad([
            { x: 24, y: 30 }, // Forest Town
            { x: 36, y: 30 },
            { x: 46, y: 42 },
            { x: 48, y: 62 },
            { x: 54, y: 78 },
            { x: 58, y: 78 }  // Desert Town
        ]);

        // 3. Desert Town (58, 78) -> North-East up into Hills Town (64, 26)
        this.carveWaypointsRoad([
            { x: 58, y: 78 }, // Desert Town
            { x: 64, y: 78 },
            { x: 64, y: 52 },
            { x: 64, y: 26 }  // Hills Town
        ]);

        // 4. Hills Town (64, 26) -> East across straight stone bridge (80..82, 36) -> Mountain Town (94, 48)
        this.carveWaypointsRoad([
            { x: 64, y: 26 }, // Hills Town
            { x: 74, y: 26 },
            { x: 74, y: 36 },
            { x: 79, y: 36 }, // West approach to Eastern Bridge
            { x: 83, y: 36 }, // East approach to Eastern Bridge
            { x: 94, y: 36 },
            { x: 94, y: 48 }  // Mountain Town
        ]);
    }

    clearRadiusWalkable(cx, cy, radius, biomeOverride = null) {
        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
                const tx = cx + dx;
                const ty = cy + dy;
                const tile = this.getTile(tx, ty);
                if (!tile || tile.type === TILE_TYPES.BORDER) continue;
                if (Math.hypot(dx, dy) <= radius + 0.35) {
                    if (tile.type === TILE_TYPES.OBSTACLE || tile.type === TILE_TYPES.WATER) {
                        tile.type = TILE_TYPES.GROUND;
                        tile.walkable = true;
                    }
                    if (biomeOverride) {
                        tile.biome = biomeOverride;
                    }
                }
            }
        }
    }

    // Ensure a walkable corridor connects (x1, y1) to (x2, y2) without adding roads, so Boss Lairs are never walled off
    carveWalkableTrail(x1, y1, x2, y2, biome) {
        let cx = x1;
        let cy = y1;
        while (cx !== x2 || cy !== y2) {
            if (cx !== x2) cx += Math.sign(x2 - cx);
            else if (cy !== y2) cy += Math.sign(y2 - cy);
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    const t = this.getTile(cx + dx, cy + dy);
                    if (t && t.type === TILE_TYPES.OBSTACLE) {
                        t.type = TILE_TYPES.GROUND;
                        t.walkable = true;
                        if (biome) t.biome = biome;
                    }
                }
            }
        }
    }

    placeTownsAndBossLairs() {
        // Place 5 Towns (1 tile each)
        for (const biome of BIOME_ORDER) {
            const tInfo = this.towns[biome];
            this.clearRadiusWalkable(tInfo.x, tInfo.y, 3, biome);
            this.tiles[tInfo.y][tInfo.x] = {
                type: TILE_TYPES.TOWN,
                biome,
                walkable: true,
                townName: tInfo.name,
                townDesc: tInfo.desc,
                variant: 0
            };
        }

        // Place 5 Boss Lairs (1 tile each) and guarantee walkable wilderness approach from that biome's town
        for (const biome of BIOME_ORDER) {
            const bInfo = this.bossLairs[biome];
            const tInfo = this.towns[biome];
            this.clearRadiusWalkable(bInfo.x, bInfo.y, 3, biome);
            this.carveWalkableTrail(tInfo.x, tInfo.y, bInfo.x, bInfo.y, biome);
            // Re-stamp town in case trail passed through it
            this.tiles[tInfo.y][tInfo.x] = {
                type: TILE_TYPES.TOWN,
                biome,
                walkable: true,
                townName: tInfo.name,
                townDesc: tInfo.desc,
                variant: 0
            };
            this.tiles[bInfo.y][bInfo.x] = {
                type: TILE_TYPES.BOSS_LAIR,
                biome,
                walkable: true,
                bossId: bInfo.bossId,
                bossName: bInfo.bossName,
                lairTitle: bInfo.title,
                variant: 0,
                subTerrain: 'rugged',
                shadeTier: SHADE_TIERS.DARK
            };
        }

        // Explicitly ensure the 2 tiles South of Plains Town ((24, 83) and player spawn (24, 84)) AND (25, 84) (corpse shift tile) are walkable Plains GROUND of the lightest (safest) shade!
        for (const [sx, sy] of [[24, 83], [24, 84], [25, 84]]) {
            this.tiles[sy][sx] = {
                type: TILE_TYPES.GROUND,
                biome: BIOMES.PLAINS,
                walkable: true,
                variant: (sx + sy) % 3,
                subTerrain: 'standard',
                shadeTier: SHADE_TIERS.LIGHT
            };
        }
    }

    // Assign Ground Shade Tiers ('light' -> 'medium' -> 'dark') across every Biome:
    // 1. Shades are Light around the road (and towns/player spawn), and get progressively Darker as you move away from the road.
    // 2. Each biome's Boss Lair and surrounding area (radius <= 5.5) is firmly in the Darkest color ('dark').
    // 3. Keeps the ratio at ~1/3 of each color ('light', 'medium', 'dark') per biome!
    assignDistanceBasedBiomeShades() {
        const roadCoords = [
            { x: 24, y: 83 },
            { x: 24, y: 84 }
        ];
        for (let y = 1; y < this.height - 1; y++) {
            for (let x = 1; x < this.width - 1; x++) {
                const t = this.tiles[y][x];
                if (t && (t.type === TILE_TYPES.ROAD || t.type === TILE_TYPES.BRIDGE || t.type === TILE_TYPES.TOWN)) {
                    roadCoords.push({ x, y });
                }
            }
        }

        const computeTileDarknessScore = (x, y, biome) => {
            if ((x === 24 && (y === 83 || y === 84)) || (x === 25 && y === 84)) {
                return -1000;
            }
            const bInfo = this.bossLairs[biome];
            const bossDist = bInfo ? Math.hypot(x - bInfo.x, y - bInfo.y) : 999;
            if (bossDist <= 5.5) {
                // Firmly pin the boss area into the darkest tier
                return 1000 - bossDist;
            }

            let minRoadDist = 999;
            for (let i = 0; i < roadCoords.length; i++) {
                const rc = roadCoords[i];
                const d = Math.hypot(x - rc.x, y - rc.y);
                if (d < minRoadDist) minRoadDist = d;
            }

            const noiseOffset = this.detailNoise.fbm(x * 0.12, y * 0.12, 2) * 1.15;
            if (minRoadDist <= 1.5) {
                // Firmly pin tiles immediately bordering the road/town into the lightest tier
                return -500 + minRoadDist + (noiseOffset * 0.15);
            }

            return minRoadDist - (0.35 * bossDist) + noiseOffset;
        };

        const applyTertileShades = (entries) => {
            if (!entries || entries.length === 0) return;
            entries.sort((a, b) => a.score - b.score);
            const n = entries.length;
            const cut1 = Math.round(n / 3);
            const cut2 = Math.round((2 * n) / 3);
            for (let i = 0; i < n; i++) {
                const tile = entries[i].tile;
                if (i < cut1) {
                    tile.shadeTier = SHADE_TIERS.LIGHT;
                    tile.subTerrain = 'standard';
                } else if (i < cut2) {
                    tile.shadeTier = SHADE_TIERS.MEDIUM;
                    tile.subTerrain = 'lush';
                } else {
                    tile.shadeTier = SHADE_TIERS.DARK;
                    tile.subTerrain = 'rugged';
                }
            }
        };

        for (const biome of BIOME_ORDER) {
            const groundEntries = [];
            const obstacleEntries = [];

            for (let y = 1; y < this.height - 1; y++) {
                for (let x = 1; x < this.width - 1; x++) {
                    const tile = this.tiles[y][x];
                    if (!tile || tile.biome !== biome) continue;
                    if (tile.type === TILE_TYPES.BOSS_LAIR) {
                        tile.shadeTier = SHADE_TIERS.DARK;
                        tile.subTerrain = 'rugged';
                    } else if (tile.type === TILE_TYPES.GROUND || tile.type === TILE_TYPES.SHRINE) {
                        groundEntries.push({
                            tile,
                            x,
                            y,
                            score: computeTileDarknessScore(x, y, biome)
                        });
                    } else if (tile.type === TILE_TYPES.OBSTACLE) {
                        obstacleEntries.push({
                            tile,
                            x,
                            y,
                            score: computeTileDarknessScore(x, y, biome)
                        });
                    }
                }
            }

            applyTertileShades(groundEntries);
            applyTertileShades(obstacleEntries);
        }
    }

    // Shrine bonus progression per boss slain (doubles the strength of each uncollected shrine each time a boss is defeated):
    // Base (0 bosses): Common +1, Rare +3, Epic +10, Legendary +33
    // 1st boss slain:  Common +2, Rare +6, Epic +20, Legendary +66
    // 2nd boss slain:  Common +4, Rare +12, Epic +40, Legendary +132
    // 3rd boss slain:  Common +8, Rare +24, Epic +80, Legendary +264
    // 4th boss slain:  Common +16, Rare +48, Epic +160, Legendary +528
    // 5th boss slain:  Common +32, Rare +96, Epic +320, Legendary +1056
    static getShrineBaseBonus(rarity = 'common') {
        const baseBonusMap = { common: 1, rare: 3, epic: 10, legendary: 33 };
        return baseBonusMap[rarity] !== undefined ? baseBonusMap[rarity] : 1;
    }

    static getShrineBonusForRarity(rarity = 'common', buffLevel = 0) {
        const baseBonus = GameMap.getShrineBaseBonus(rarity);
        const lvl = Math.max(0, Math.floor(buffLevel));
        return Math.round(baseBonus * Math.pow(2, lvl));
    }

    // Roll a Shrine rarity & stat:
    // 75% Common (+1), 18.75% Rare (+3), 4.6875% Epic (+10), 1.5625% Legendary (+33)
    // Equal 1/6 chance for each of the 6 stats
    static rollShrineProperties(rng = Math.random, buffLevel = 0) {
        const r = rng();
        let rarity = 'common';
        let rarityLabel = 'Common';
        let color = '#94a3b8';

        if (r < 0.75) {
            rarity = 'common';
            rarityLabel = 'Common';
            color = '#94a3b8';
        } else if (r < 0.75 + 0.1875) { // < 0.9375
            rarity = 'rare';
            rarityLabel = 'Rare';
            color = '#38bdf8';
        } else if (r < 0.9375 + 0.046875) { // < 0.984375
            rarity = 'epic';
            rarityLabel = 'Epic';
            color = '#a855f7';
        } else { // remaining 1.5625%
            rarity = 'legendary';
            rarityLabel = 'Legendary';
            color = '#fbbf24';
        }

        const effectiveBuffLevel = Math.max(0, Math.floor(buffLevel));
        const bonus = GameMap.getShrineBonusForRarity(rarity, effectiveBuffLevel);

        const stats = [
            { key: 'str', name: 'Strength',     short: 'STR', icon: '💪' },
            { key: 'dex', name: 'Dexterity',    short: 'DEX', icon: '💨' },
            { key: 'con', name: 'Constitution', short: 'CON', icon: '❤️' },
            { key: 'wiz', name: 'Wizdom',       short: 'WIZ', icon: '📘' },
            { key: 'cha', name: 'Charisma',     short: 'CHA', icon: '✨' },
            { key: 'int', name: 'Inteligence',  short: 'INT', icon: '🧠' }
        ];
        const statPick = stats[Math.min(5, Math.floor(rng() * 6))];

        return {
            rarity,
            rarityLabel,
            bonus,
            buffLevel: effectiveBuffLevel,
            color,
            statKey: statPick.key,
            statName: statPick.name,
            statShort: statPick.short,
            statIcon: statPick.icon,
            used: false
        };
    }

    // Buff all remaining (uncollected) shrines on the map whenever a boss is slain!
    buffRemainingShrines() {
        this.shrineBuffLevel = (this.shrineBuffLevel || 0) + 1;
        let buffedCount = 0;
        if (Array.isArray(this.shrines)) {
            for (const shrine of this.shrines) {
                if (!shrine || shrine.used) continue;
                shrine.buffLevel = (shrine.buffLevel || 0) + 1;
                shrine.bonus = GameMap.getShrineBonusForRarity(shrine.rarity, shrine.buffLevel);
                buffedCount += 1;
            }
        }
        return {
            shrineBuffLevel: this.shrineBuffLevel,
            buffedCount
        };
    }

    // Populate [10, 15] Shrines in each of the 5 biomes (re-randomized on new character)
    regenerateShrines(rng = Math.random) {
        this.shrineBuffLevel = 0;
        // Revert any existing shrines back to walkable GROUND
        for (let y = 1; y < this.height - 1; y++) {
            for (let x = 1; x < this.width - 1; x++) {
                const t = this.tiles[y][x];
                if (t && t.type === TILE_TYPES.SHRINE) {
                    t.type = TILE_TYPES.GROUND;
                    t.walkable = true;
                    delete t.shrineData;
                }
            }
        }

        this.shrines = [];

        for (const biome of BIOME_ORDER) {
            // Random count in [10, 15] inclusive
            const count = 10 + Math.floor(rng() * 6);
            const candidates = [];

            for (let y = 2; y < this.height - 2; y++) {
                for (let x = 2; x < this.width - 2; x++) {
                    // Never place on player spawn (24, 84), corpse-shift tile (25, 84), or the tile between spawn and Plains Town (24, 83)
                    if ((x === 24 && (y === 83 || y === 84)) || (x === 25 && y === 84)) continue;
                    const t = this.tiles[y][x];
                    if (t && t.type === TILE_TYPES.GROUND && t.walkable && t.biome === biome) {
                        candidates.push({ x, y });
                    }
                }
            }

            // Fisher-Yates partial shuffle to pick `count` distinct tiles
            const targetCount = Math.min(count, candidates.length);
            for (let i = 0; i < targetCount; i++) {
                const j = i + Math.floor(rng() * (candidates.length - i));
                const tmp = candidates[i];
                candidates[i] = candidates[j];
                candidates[j] = tmp;

                const pos = candidates[i];
                const shrineData = GameMap.rollShrineProperties(rng);
                shrineData.x = pos.x;
                shrineData.y = pos.y;
                shrineData.biome = biome;

                const tile = this.tiles[pos.y][pos.x];
                tile.type = TILE_TYPES.SHRINE;
                tile.walkable = true;
                tile.shrineData = shrineData;
                this.shrines.push(shrineData);
            }
        }

        return this.shrines;
    }

    // Serialize dynamic world state (bosses defeated, shrines with revealed/used/buffed state, and fallen corpses) for browser auto-save
    serializeState() {
        const cleanCorpses = {};
        for (const [coordKey, list] of Object.entries(this.corpsesByCoord || {})) {
            if (!Array.isArray(list) || list.length === 0) continue;
            cleanCorpses[coordKey] = list.map(c => ({
                name: c.name || 'Fallen Traveller',
                x: c.x,
                y: c.y,
                items: Array.isArray(c.items) ? c.items : [],
                gold: Math.max(0, Number(c.gold) || 0),
                appearance: c.appearance ? JSON.parse(JSON.stringify(c.appearance)) : null
            }));
        }
        return {
            bossesDefeated: { ...(this.bossesDefeated || {}) },
            shrineBuffLevel: this.shrineBuffLevel || 0,
            shrines: Array.isArray(this.shrines) ? this.shrines.map(s => ({ ...s })) : [],
            corpsesByCoord: cleanCorpses
        };
    }

    // Restore dynamic world state from saved snapshot onto the deterministic terrain map
    restoreState(saved) {
        if (!saved || typeof saved !== 'object') return false;

        // 1. Restore bossesDefeated
        this.bossesDefeated = {
            [BIOMES.PLAINS]: false,
            [BIOMES.FOREST]: false,
            [BIOMES.DESERT]: false,
            [BIOMES.HILLS]: false,
            [BIOMES.MOUNTAINS]: false
        };
        if (saved.bossesDefeated && typeof saved.bossesDefeated === 'object') {
            for (const b of BIOME_ORDER) {
                this.bossesDefeated[b] = !!saved.bossesDefeated[b];
            }
        }
        this.shrineBuffLevel = Math.max(0, Math.floor(Number(saved.shrineBuffLevel) || 0));

        // 2. Clear any auto-generated shrines back to walkable GROUND
        for (let y = 1; y < this.height - 1; y++) {
            for (let x = 1; x < this.width - 1; x++) {
                const t = this.tiles[y][x];
                if (t && t.type === TILE_TYPES.SHRINE) {
                    t.type = TILE_TYPES.GROUND;
                    t.walkable = true;
                    delete t.shrineData;
                }
            }
        }

        // 3. Re-place exact saved shrines onto the map
        this.shrines = [];
        if (Array.isArray(saved.shrines)) {
            for (const rawS of saved.shrines) {
                if (!rawS || typeof rawS.x !== 'number' || typeof rawS.y !== 'number') continue;
                const tile = this.getTile(rawS.x, rawS.y);
                if (!tile) continue;
                const shrineCopy = { ...rawS };
                tile.type = TILE_TYPES.SHRINE;
                tile.walkable = true;
                tile.shrineData = shrineCopy;
                this.shrines.push(shrineCopy);
            }
        }

        // 4. Restore corpses
        this._tileCache = null; // repaint: shrines may have moved
        this.corpsesByCoord = {};
        this._lastRenderRevealX = null;
        this._lastRenderRevealY = null;
        if (saved.corpsesByCoord && typeof saved.corpsesByCoord === 'object') {
            for (const [coordKey, list] of Object.entries(saved.corpsesByCoord)) {
                if (!Array.isArray(list) || list.length === 0) continue;
                this.corpsesByCoord[coordKey] = list.map(c => ({
                    name: c.name || 'Fallen Traveller',
                    x: c.x,
                    y: c.y,
                    items: Array.isArray(c.items) ? JSON.parse(JSON.stringify(c.items)) : [],
                    gold: Math.max(0, Number(c.gold) || 0),
                    appearance: c.appearance ? JSON.parse(JSON.stringify(c.appearance)) : null,
                    guardianMob: null
                }));
            }
        }
        return true;
    }

    // Corpse / Pile of Bodies Management:
    // - If the player dies to a Boss (or on a Boss Lair tile), move their body 1 tile South (y + 1) so they can retrieve it without triggering the Boss!
    // - If a body lands on the world spawn (24, 84), it moves one tile to the right (25, 84).
    // - Bodies stack on the same tile ("a pile of bodies").
    // - Stores dead character's gold and the healed monster that slayed them (`guardianMob`).
    addCorpse(x, y, characterName, lootItems = [], deadGold = 0, killerMob = null, deadAppearance = null) {
        let cx = x;
        let cy = y;
        const deathTile = this.getTile(cx, cy);
        const diedToBoss = !!(
            (killerMob && killerMob.isBoss) ||
            (deathTile && deathTile.type === TILE_TYPES.BOSS_LAIR)
        );
        if (diedToBoss) {
            cy = Math.min(this.height - 2, cy + 1);
        } else if (cx === this.playerSpawn.x && cy === this.playerSpawn.y) {
            cx = this.playerSpawn.x + 1;
            cy = this.playerSpawn.y;
        }

        const key = `${cx},${cy}`;
        if (!this.corpsesByCoord[key]) {
            this.corpsesByCoord[key] = [];
        }

        let guardian = null;
        if (killerMob) {
            guardian = typeof killerMob.cloneHealed === 'function'
                ? killerMob.cloneHealed()
                : Object.assign(Object.create(Object.getPrototypeOf(killerMob)), killerMob, { currentHp: killerMob.maxHp });
            guardian.currentHp = guardian.maxHp;
            guardian.isCorpseGuardian = true;
            guardian.corpseCoord = { x: cx, y: cy };
        }

        const savedAppearance = deadAppearance
            ? (typeof HeroAppearance !== 'undefined' ? HeroAppearance.clone(deadAppearance) : JSON.parse(JSON.stringify(deadAppearance)))
            : null;

        this.corpsesByCoord[key].push({
            name: characterName || 'Fallen Traveller',
            x: cx,
            y: cy,
            items: Array.isArray(lootItems) ? [...lootItems] : [],
            gold: Math.max(0, Number(deadGold) || 0),
            appearance: savedAppearance,
            guardianMob: guardian
        });

        return { x: cx, y: cy };
    }

    getCorpsesAt(x, y) {
        const key = `${x},${y}`;
        return this.corpsesByCoord[key] || [];
    }

    getActiveCorpseLocations() {
        const locations = [];
        for (const [key, list] of Object.entries(this.corpsesByCoord || {})) {
            if (!Array.isArray(list) || list.length === 0) continue;
            const [xStr, yStr] = key.split(',');
            const x = parseInt(xStr, 10);
            const y = parseInt(yStr, 10);
            if (!Number.isNaN(x) && !Number.isNaN(y)) {
                locations.push({
                    x,
                    y,
                    count: list.length,
                    corpses: list
                });
            }
        }
        return locations;
    }

    // Returns the healed monster guarding the corpse / pile of bodies at (x, y), if any
    getActiveCorpseGuardianAt(x, y) {
        const list = this.getCorpsesAt(x, y);
        if (!list || list.length === 0) return null;
        for (let i = list.length - 1; i >= 0; i--) {
            if (list[i].guardianMob) {
                const g = list[i].guardianMob;
                g.currentHp = g.maxHp; // Always healed when guarding the body
                g.isCorpseGuardian = true;
                g.corpseCoord = { x, y };
                return g;
            }
        }
        return null;
    }

    clearCorpseGuardiansAt(x, y) {
        const list = this.getCorpsesAt(x, y);
        for (const c of list) {
            c.guardianMob = null;
        }
    }

    lootCorpsesAt(x, y) {
        const key = `${x},${y}`;
        const list = this.corpsesByCoord[key];
        if (!list || list.length === 0) return null;

        const isPile = list.length > 1;
        const label = isPile ? 'a pile of bodies' : `${list[0].name}'s body`;
        const allItems = [];
        let totalDeadGold = 0;

        for (const c of list) {
            if (Array.isArray(c.items)) {
                allItems.push(...c.items);
                c.items = [];
            }
            totalDeadGold += Math.max(0, Number(c.gold) || 0);
            c.gold = 0;
        }
        delete this.corpsesByCoord[key];
        return {
            isPile,
            bodyCount: list.length,
            label,
            names: list.map(c => c.name),
            items: allItems,
            totalDeadGold
        };
    }

    getTile(x, y) {
        if (x < 0 || x >= this.width || y < 0 || y >= this.height) return null;
        return this.tiles[y][x];
    }

    getBiome(x, y) {
        const tile = this.getTile(x, y);
        return tile ? tile.biome : BIOMES.PLAINS;
    }

    isWalkable(x, y) {
        const tile = this.getTile(x, y);
        return !!(tile && tile.walkable);
    }

    isPassable(x, y) {
        return this.isWalkable(x, y);
    }

    getBridgeOrientation(x, y) {
        const tile = this.getTile(x, y);
        return (tile && tile.type === TILE_TYPES.BRIDGE) ? (tile.bridgeDir || 'vertical') : null;
    }

    isRoadLike(x, y) {
        const tile = this.getTile(x, y);
        return !!(tile && (tile.type === TILE_TYPES.ROAD || tile.type === TILE_TYPES.BRIDGE || tile.type === TILE_TYPES.TOWN));
    }

    // Returns the shade tier ('road' | 'light' | 'medium' | 'dark') of the tile at (x, y):
    // - 'road' (Road & Bridge tiles): only the 1st tier enemy of the biome can spawn
    // - 'light' (Lightest shade): safest ground — only the first 2 tiers of enemy can spawn
    // - 'medium' (Slightly darker shade): second-hardest tier is the hardest enemy that can spawn
    // - 'dark' (Darkest shade): normal spawn rates — all 4 tiers + special enemies can spawn
    getTileShadeTier(x, y) {
        const tile = this.getTile(x, y);
        if (!tile) return SHADE_TIERS.LIGHT;
        if (tile.type === TILE_TYPES.ROAD || tile.type === TILE_TYPES.BRIDGE) {
            return SHADE_TIERS.ROAD;
        }
        if (tile.type === TILE_TYPES.TOWN) {
            return SHADE_TIERS.LIGHT;
        }
        if (tile.shadeTier === SHADE_TIERS.LIGHT || tile.shadeTier === SHADE_TIERS.MEDIUM || tile.shadeTier === SHADE_TIERS.DARK) {
            return tile.shadeTier;
        }
        if (tile.subTerrain === 'rugged') return SHADE_TIERS.DARK;
        if (tile.subTerrain === 'lush') return SHADE_TIERS.MEDIUM;
        return SHADE_TIERS.LIGHT;
    }

    // Encounter rate multiplier based on tile type and distance to nearest town:
    // - Town or Boss Lair: 0 (handled explicitly)
    // - Road or Bridge: decreased further to 0.03x (3% of base encounter rate = 0.45% per step)
    // - Near town (<= 6 tiles): 0.65x of base encounter rate
    // - Deep wilderness (> 14 tiles from town): 1.2x of base encounter rate
    getEncounterRateMultiplier(x, y) {
        const tile = this.getTile(x, y);
        if (!tile) return 0;
        if (tile.type === TILE_TYPES.TOWN || tile.type === TILE_TYPES.BOSS_LAIR) return 0;
        if (tile.type === TILE_TYPES.ROAD || tile.type === TILE_TYPES.BRIDGE) {
            return (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.roadEncounterMultiplier !== undefined)
                ? GAME_CONFIG.roadEncounterMultiplier
                : 0.03;
        }

        const town = this.towns[tile.biome];
        if (town) {
            const dist = Math.hypot(x - town.x, y - town.y);
            if (dist <= 6) return 0.65;
            if (dist >= 14) return 1.2;
        }
        return 1.0;
    }

    // Compute 4-direction bitmask for seamless road rendering (1 = N, 2 = E, 4 = S, 8 = W)
    getRoadConnectionsMask(wx, wy) {
        const isPathLike = (tx, ty) => {
            const t = this.getTile(tx, ty);
            return !!(t && (t.type === TILE_TYPES.ROAD || t.type === TILE_TYPES.BRIDGE || t.type === TILE_TYPES.TOWN));
        };
        let mask = 0;
        if (isPathLike(wx, wy - 1)) mask |= 1; // North
        if (isPathLike(wx + 1, wy)) mask |= 2; // East
        if (isPathLike(wx, wy + 1)) mask |= 4; // South
        if (isPathLike(wx - 1, wy)) mask |= 8; // West
        return mask;
    }

    // =========================================================================
    // VIEWPORT & TILE RENDERING
    // =========================================================================
    render(ctx, player, animTick = 0) {
        if (!ctx || !player) return;
        if (this._lastRenderRevealX !== player.x || this._lastRenderRevealY !== player.y) {
            this._lastRenderRevealX = player.x;
            this._lastRenderRevealY = player.y;
            this.revealShrinesInViewport(player.x, player.y);
        }
        let hasCorpses = false;
        if (this.corpsesByCoord) {
            for (const k in this.corpsesByCoord) {
                const list = this.corpsesByCoord[k];
                if (list && list.length > 0) {
                    hasCorpses = true;
                    break;
                }
            }
        }
        this._hasAnyCorpses = hasCorpses;
        ctx.clearRect(0, 0, VIEWPORT_TILES * TILE_SIZE, VIEWPORT_TILES * TILE_SIZE);

        const half = Math.floor(VIEWPORT_TILES / 2); // 4
        const { vx, vy, progress: moveProgress } = (typeof player.getVisualPosition === 'function')
            ? player.getVisualPosition()
            : { vx: player.x, vy: player.y, progress: 1 };

        const camX = vx;
        const camY = vy;
        const baseTileX = Math.floor(camX);
        const baseTileY = Math.floor(camY);

        const eachTile = (fromRow, toRow, draw) => {
            for (let dy = fromRow; dy <= toRow; dy++) {
                for (let dx = -half - 1; dx <= half + 2; dx++) {
                    const wx = baseTileX + dx;
                    const wy = baseTileY + dy;
                    draw(this.getTile(wx, wy), Math.round((wx - camX + half) * TILE_SIZE), Math.round((wy - camY + half) * TILE_SIZE), wx, wy);
                }
            }
        };
        // Flat ground first, then standing objects row by row so trees and roofs overlap the row behind them.
        // Rows in front of the hero are drawn after the hero.
        const heroRow = Math.round(camY) - baseTileY;
        const isFlying = !!(player.canFly && player.isFlying);
        const drawObject = (tile, sx, sy, wx, wy) => {
            if (tile) this.drawTileObject(ctx, tile, sx, sy, wx, wy, animTick);
        };
        eachTile(-half - 1, half + 2, (tile, sx, sy, wx, wy) => {
            if (tile) this.drawTileBase(ctx, tile, sx, sy, wx, wy, animTick);
            else this.drawBorderTile(ctx, sx, sy);
        });
        eachTile(-half - 1, isFlying ? half + 2 : heroRow, drawObject);

        // Draw Player Step Dust Puffs
        if (player && player.stepPuffs && player.stepPuffs.length > 0) {
            const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
            for (let i = player.stepPuffs.length - 1; i >= 0; i--) {
                const puff = player.stepPuffs[i];
                const elapsed = now - puff.startTime;
                if (elapsed >= puff.duration) {
                    player.stepPuffs.splice(i, 1);
                    continue;
                }
                const p = elapsed / puff.duration;
                const puffScreenX = Math.round((puff.wx - camX + half) * TILE_SIZE);
                const puffScreenY = Math.round((puff.wy - camY + half) * TILE_SIZE);
                this.drawStepPuff(ctx, puffScreenX, puffScreenY, p, puff.dx, puff.dy);
            }
        }

        // Draw Player at center (tile 4, 4)
        const playerScreenX = half * TILE_SIZE;
        const playerScreenY = half * TILE_SIZE;
        this.drawPlayer(ctx, player, playerScreenX, playerScreenY, animTick, moveProgress);
        if (!isFlying) eachTile(heroRow + 1, half + 2, drawObject);
    }

    drawStepPuff(ctx, x, y, progress, dx, dy) {
        if (!ctx) return;
        if (ctx.save) ctx.save();
        const alpha = Math.max(0, 0.45 * (1 - progress));
        ctx.fillStyle = `rgba(235, 230, 220, ${alpha})`;
        const cx = x + 36 - (dx * progress * 10);
        const cy = y + 54 - (dy * progress * 8);
        const r = 3 + progress * 5;

        ctx.beginPath();
        ctx.arc(cx - 5, cy, r * 0.7, 0, Math.PI * 2);
        ctx.arc(cx + 5, cy, r * 0.7, 0, Math.PI * 2);
        ctx.arc(cx, cy - 2, r, 0, Math.PI * 2);
        ctx.fill();
        if (ctx.restore) ctx.restore();
    }

    // Danger shade used to paint a tile (matches getTileShadeTier's rules for ground)
    groundShade(tile) {
        return tile.shadeTier === SHADE_TIERS.LIGHT || tile.shadeTier === SHADE_TIERS.MEDIUM || tile.shadeTier === SHADE_TIERS.DARK
            ? tile.shadeTier
            : (tile.subTerrain === 'rugged' ? SHADE_TIERS.DARK : (tile.subTerrain === 'lush' ? SHADE_TIERS.MEDIUM : SHADE_TIERS.LIGHT));
    }

    // Finished tiles are kept for reuse; the oldest are dropped once the cache is full
    cachedTile(key, make) {
        if (!this._tileCache) this._tileCache = new Map();
        const cache = this._tileCache;
        let hit = cache.get(key);
        if (hit === undefined) {
            hit = make();
            if (cache.size >= 700) cache.delete(cache.keys().next().value);
            cache.set(key, hit);
        }
        return hit;
    }

    // Pass 1: flat things (ground, roads, water, bridges)
    drawTileBase(ctx, tile, x, y, wx, wy, animTick) {
        if (tile.type === TILE_TYPES.BORDER) {
            this.drawBorderTile(ctx, x, y);
            return;
        }
        if (tile.type === TILE_TYPES.WATER || tile.type === TILE_TYPES.BRIDGE) {
            this.drawWaterTile(ctx, tile, x, y, wx, wy, animTick);
            if (tile.type === TILE_TYPES.BRIDGE) {
                const vertical = tile.bridgeDir !== 'horizontal';
                ctx.drawImage(this.cachedTile(`b${wx},${wy},${vertical}`, () => MapArt.bridge(vertical, wx, wy)), x, y, TILE_SIZE, TILE_SIZE);
            }
            return;
        }
        // Tile type and shade are part of the key because defeating bosses or loading a save can change them
        const key = `g${wx},${wy},${tile.type},${this.groundShade(tile)}`;
        ctx.drawImage(this.cachedTile(key, () => MapArt.groundTile(this, tile, wx, wy)), x, y);
    }

    // Pass 2: things that stand up and may overhang the tile behind them
    drawTileObject(ctx, tile, x, y, wx, wy, animTick) {
        if (tile.type === TILE_TYPES.OBSTACLE) {
            const v = Math.floor(MapArt.hash(wx, wy, 4) * 3);
            MapArt.stamp(ctx, MapArt.obstacle(tile.biome || BIOMES.PLAINS, (wx + wy) % 2 === 0, v), x, y);
        } else if (tile.type === TILE_TYPES.TOWN) {
            this.drawTownTile(ctx, tile, x, y, animTick);
        } else if (tile.type === TILE_TYPES.BOSS_LAIR) {
            this.drawBossLairTile(ctx, tile, x, y, animTick);
        } else if (tile.type === TILE_TYPES.SHRINE) {
            this.drawShrineTile(ctx, tile, x, y, animTick);
        }
        // Gravestones of fallen heroes
        if (this._hasAnyCorpses) {
            const corpses = this.getCorpsesAt(wx, wy);
            if (corpses && corpses.length > 0) this.drawCorpseOverlay(ctx, x, y, corpses, animTick);
        }
    }

    drawWaterTile(ctx, tile, x, y, wx, wy, animTick) {
        const S = GROUND_SPAN * TILE_SIZE, s = TILE_SIZE, mod = (n) => ((n % S) + S) % S;
        const t = animTick;
        ctx.drawImage(MapArt.waterLayer('deep'), mod(wx * s + t * 0.12), mod(wy * s + t * 0.08), s, s, x, y, s, s);
        ctx.drawImage(MapArt.waterLayer('ripples'), mod(wx * s - t * 0.22 + Math.sin(t * 0.03) * 5), mod(wy * s + t * 0.1), s, s, x, y, s, s);
        const bank = this.cachedTile(`w${wx},${wy}`, () => MapArt.riverbank(this, wx, wy));
        if (bank) ctx.drawImage(bank, x, y);
    }

    drawTownTile(ctx, tile, x, y, animTick = 0) {
        const b = tile.biome || BIOMES.PLAINS, D = MapArt.disc;
        ctx.save();
        // Warm lamplight so towns are easy to spot at a glance
        MapArt.glow(ctx, x + 32, y + 40, 76, '255,205,110', 0.42 + Math.sin(animTick * 0.05) * 0.05);
        // Towns are drawn larger than their tile so they read as places, not markers
        ctx.translate(x + 32, y + 54);
        ctx.scale(1.28, 1.28);
        ctx.translate(-x - 32, -y - 54);
        MapArt.stamp(ctx, MapArt.town(b), x, y);
        const smoke = (sx, sy, rgb, n = 4) => {
            for (let i = 0; i < n; i++) {
                const p = ((animTick * 0.006 + i / n) % 1);
                D(ctx, x + sx + Math.sin(p * 5 + i) * 3 + p * 6, y + sy - p * 24, 1.8 + p * 4.5, 1.6 + p * 4, `rgba(${rgb},${0.5 * (1 - p)})`);
            }
        };
        if (b === BIOMES.PLAINS) {
            smoke(35, 0, '235,235,235');
            ctx.translate(x + 53, y + 4);
            ctx.rotate(animTick * 0.02);
            for (let i = 0; i < 4; i++) {
                ctx.rotate(Math.PI / 2);
                ctx.fillStyle = '#2a1a12'; ctx.fillRect(-1.3, 0, 2.6, 21);
                ctx.fillStyle = '#2a1a12'; ctx.fillRect(0, 5, 7.4, 16.4);
                ctx.fillStyle = '#fbf0d6'; ctx.fillRect(1.2, 6, 5.2, 14.4);
                ctx.fillStyle = '#c9b48a'; ctx.fillRect(1.2, 10.4, 5.2, 0.9); ctx.fillRect(1.2, 15, 5.2, 0.9);
            }
            D(ctx, 0, 0, 2.6, 2.6, '#6b4528');
        } else if (b === BIOMES.FOREST) {
            for (let i = 0; i < 7; i++) {
                const a = animTick * 0.013 + i * 1.9, fx = x + 32 + Math.sin(a) * (24 + i * 4), fy = y + 22 + Math.cos(a * 1.3 + i) * 24, on = 0.45 + 0.55 * Math.sin(animTick * 0.07 + i * 2.2);
                if (on <= 0.05) continue;
                MapArt.glow(ctx, fx, fy, 7, '214,255,120', 0.6 * on);
                D(ctx, fx, fy, 1.3, 1.3, `rgba(250,255,200,${on})`);
            }
        } else if (b === BIOMES.DESERT) {
            const s = Math.max(0, Math.sin(animTick * 0.05));
            MapArt.glow(ctx, x + 27, y + 4, 12, '255,250,210', 0.75 * s);
            D(ctx, x + 32 + Math.sin(animTick * 0.05) * 5, y + 53, 3, 0.8, 'rgba(225,250,255,0.7)');
        } else if (b === BIOMES.HILLS) {
            const f = Math.sin(animTick * 0.31) + Math.sin(animTick * 0.17);
            MapArt.glow(ctx, x + 31.5, y - 22, 26 + f * 2, '255,150,50', 0.6);
            for (const [w, h, col] of [[7, 17, '#d9480f'], [5, 12, '#fb923c'], [2.6, 7, '#fff1a8']]) {
                ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x + 31.5 - w, y - 15);
                ctx.quadraticCurveTo(x + 31.5 - w, y - 15 - h * 0.6, x + 31.5 + f * 1.4, y - 15 - h - f);
                ctx.quadraticCurveTo(x + 31.5 + w, y - 15 - h * 0.6, x + 31.5 + w, y - 15); ctx.fill();
            }
            // Banner
            ctx.fillStyle = '#b3352f'; ctx.beginPath(); ctx.moveTo(x + 47, y - 6);
            const wv = Math.sin(animTick * 0.1) * 2;
            ctx.quadraticCurveTo(x + 53, y - 8 + wv, x + 60, y - 5 + wv); ctx.lineTo(x + 57, y + wv); ctx.lineTo(x + 60, y + 5 + wv); ctx.quadraticCurveTo(x + 53, y + 2 + wv, x + 47, y + 5); ctx.fill();
        } else if (b === BIOMES.MOUNTAINS) {
            MapArt.glow(ctx, x + 32, y + 42, 26, '255,140,50', 0.5 + Math.sin(animTick * 0.09) * 0.14);
            smoke(26, -16, '200,210,225', 3);
            smoke(40, -22, '200,210,225', 3);
        }
        ctx.restore();
    }

    drawBossLairTile(ctx, tile, x, y, animTick = 0) {
        const b = tile.biome || BIOMES.PLAINS, defeated = this.isBossDefeated(b);
        ctx.save();
        const pulse = 0.5 + Math.sin(animTick * 0.07) * 0.5;
        MapArt.stamp(ctx, MapArt.lair(b), x, y);
        const rgb = defeated ? '74,222,128' : '255,70,60';
        MapArt.glow(ctx, x + 32, y + 32, defeated ? 24 : 38 + pulse * 8, rgb, defeated ? 0.4 : 0.6 + pulse * 0.2);
        if (defeated) {
            MapArt.disc(ctx, x + 32, y + 31, 4.6, 4.6, '#1d6b3d');
            MapArt.disc(ctx, x + 32, y + 31, 3.4, 3.4, '#86efac');
        } else {
            for (let i = 0; i < 7; i++) {
                const p = (animTick * 0.011 + i * 0.143) % 1;
                MapArt.disc(ctx, x + 32 + Math.sin(i * 2.4 + p * 4) * (8 + i * 3), y + 40 - p * 40, 1.7 * (1 - p) + 0.4, 1.7 * (1 - p) + 0.4, `rgba(255,${120 + i * 16},70,${1 - p})`);
            }
            MapArt.disc(ctx, x + 32, y + 29 - pulse * 2, 6.4, 6.4, '#7f1010');
            MapArt.disc(ctx, x + 32, y + 29 - pulse * 2, 5, 5, '#ff4a3d');
            MapArt.disc(ctx, x + 30.6, y + 27.4 - pulse * 2, 2, 1.7, '#ffd9c2');
        }
        ctx.restore();
    }

    drawShrineTile(ctx, tile, x, y, animTick) {
        const s = tile.shrineData || { rarity: 'common', color: '#94a3b8', used: false };
        ctx.save();
        MapArt.stamp(ctx, MapArt.shrine(s.rarity || 'common'), x, y);
        if (!s.used) {
            const c = s.color || '#38bdf8', rgb = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) || 0).join(',');
            const pulse = 0.5 + Math.sin(animTick * 0.07) * 0.5;
            MapArt.glow(ctx, x + 32, y + 24, 26 + pulse * 6, rgb, 0.6 + pulse * 0.25);
            MapArt.poly(ctx, [[x + 32, y + 16.5], [x + 38, y + 24], [x + 32, y + 31.5], [x + 26, y + 24]], c, '#ffffff', 1.2);
            MapArt.poly(ctx, [[x + 32, y + 16.5], [x + 32, y + 24], [x + 26, y + 24]], 'rgba(255,255,255,0.65)');
            for (let i = 0; i < 4; i++) {
                const p = (animTick * 0.008 + i * 0.25) % 1;
                MapArt.disc(ctx, x + 32 + Math.sin(i * 2.1 + p * 5) * 14, y + 42 - p * 40, 1.3, 1.3, `rgba(${rgb},${1 - p})`);
            }
        } else {
            // Dormant / spent shrine
            MapArt.disc(ctx, x + 32, y + 24, 5, 5, '#3a4452');
        }
        ctx.restore();
    }

    drawCorpseOverlay(ctx, x, y, corpses, animTick) {
        const isPile = corpses.length > 1;
        ctx.save();
        MapArt.stamp(ctx, MapArt.grave(isPile), x, y);
        MapArt.glow(ctx, x + (isPile ? 23 : 29), y + 26, 22 + Math.sin(animTick * 0.08) * 3, '255,205,90', 0.4);
        ctx.restore();
    }

    drawBorderTile(ctx, x, y) {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
    }

    drawPlayer(ctx, player, screenX, screenY, animTick) {
        if (!player) return;
        const x = screenX;
        const y = screenY;
        const isFlying = !!(player.canFly && player.isFlying);
        const bob = isFlying ? (Math.sin(animTick * 0.28) * 4 - 14) : (Math.sin(animTick * 0.15) * 2);
        const py = y + bob;

        if (ctx.save) ctx.save();

        // Ground shadow under player (smaller & softer when soaring in midair!)
        ctx.fillStyle = isFlying ? 'rgba(0, 0, 0, 0.22)' : 'rgba(0, 0, 0, 0.35)';
        ctx.beginPath();
        safeEllipse(ctx, x + 32, y + 56, isFlying ? 11 : 16, isFlying ? 4 : 6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Delegate to full 9-slot equipment-accurate HeroBattlerRenderer scaled neatly into the 64x64 tile!
        if (typeof HeroBattlerRenderer !== 'undefined' && typeof HeroBattlerRenderer.drawHero === 'function') {
            const scale = 0.68;
            ctx.translate(x + 32, y + 30.5 + (isFlying ? -14 : 0));
            ctx.scale(scale, scale);
            ctx.translate(-60, -60);
            HeroBattlerRenderer.drawHero(ctx, player, 120, 120, animTick, {
                skipGroundShadow: true,
                reuseKey: isFlying ? 'map-hero-flying' : 'map-hero',
                isFlying,
                bobOffset: isFlying ? (Math.sin(animTick * 0.28) * 4) : (Math.sin(animTick * 0.15) * 2)
            });
            if (ctx.restore) ctx.restore();
            return;
        }

        // Radiant Feathered Wings (fallback when HeroBattlerRenderer is unavailable)
        if (player.canFly) {
            const flap = isFlying ? Math.sin(animTick * 0.45) : Math.sin(animTick * 0.08) * 0.2;
            const span = isFlying ? 25 : 15;
            const lift = isFlying ? (flap * 12 - 6) : (flap * 2 + 2);
            const midLift = isFlying ? (flap * 6 - 3) : 1;

            if (isFlying) {
                ctx.shadowColor = 'rgba(251, 191, 36, 0.55)';
                ctx.shadowBlur = 8;
            }
            ctx.fillStyle = '#fef3c7';
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 1.4;

            // Left Wing
            ctx.beginPath();
            ctx.moveTo(x + 22, py + 28);
            ctx.quadraticCurveTo(x + 22 - span * 0.55, py + 18 + midLift, x + 22 - span, py + 20 + lift);
            ctx.quadraticCurveTo(x + 22 - span * 0.65, py + 34 + lift * 0.45, x + 22, py + 36);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Right Wing
            ctx.beginPath();
            ctx.moveTo(x + 42, py + 28);
            ctx.quadraticCurveTo(x + 42 + span * 0.55, py + 18 + midLift, x + 42 + span, py + 20 + lift);
            ctx.quadraticCurveTo(x + 42 + span * 0.65, py + 34 + lift * 0.45, x + 42, py + 36);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.shadowBlur = 0;
        }

        const pal = (typeof HeroAppearance !== 'undefined' && typeof HeroAppearance.resolvePalette === 'function')
            ? HeroAppearance.resolvePalette(player.appearance)
            : {
                bodyType: 'boy', bottomType: 'pants',
                skin: '#ffcc99', skinShade: '#e2a36b',
                hairStyle: 'parted', hair: '#5d4037', hairHighlight: '#8d6e63',
                shirt: '#bcaaa4', shirtTrim: '#e7e5e4',
                bottom: '#4e342e', bottomShade: '#36211c',
                shoe: '#3e2723', shoeTrim: '#5d4037',
                buckleStyle: 'square', buckle: '#ffb300', buckleRim: '#fef08a'
            };

        const cx = x + 32;
        const headY = py + 16;

        // Back hair layer behind shoulders (flowing styles like ponytail, long straight, twin tails, braid)
        if (typeof HeroBattlerRenderer !== 'undefined' && typeof HeroBattlerRenderer.drawHairBack === 'function') {
            HeroBattlerRenderer.drawHairBack(ctx, cx, headY, pal, 10, animTick);
        }

        // Worn Traveler Pants (scuffed knees + dusty cuffs)
        ctx.fillStyle = pal.bottom;
        ctx.fillRect(x + 22, py + 40, 8, 9);
        ctx.fillRect(x + 34, py + 40, 8, 9);
        ctx.fillStyle = pal.bottomShade;
        ctx.fillRect(x + 28, py + 41, 2, 7);
        ctx.fillRect(x + 34, py + 41, 2, 7);
        ctx.fillStyle = 'rgba(214, 196, 168, 0.22)';
        ctx.fillRect(x + 23, py + 43, 4, 2.5);
        ctx.fillRect(x + 36, py + 43, 4, 2.5);
        ctx.fillStyle = 'rgba(84, 62, 40, 0.42)';
        ctx.fillRect(x + 22, py + 46.5, 8, 2);
        ctx.fillRect(x + 34, py + 46.5, 8, 2);

        // Worn Dusty Boots
        ctx.fillStyle = pal.shoe;
        ctx.fillRect(x + 21, py + 47, 9, 6);
        ctx.fillRect(x + 34, py + 47, 9, 6);
        ctx.fillStyle = pal.shoeTrim;
        ctx.fillRect(x + 22, py + 47, 7, 1.4);
        ctx.fillRect(x + 35, py + 47, 7, 1.4);
        ctx.fillStyle = 'rgba(18, 12, 9, 0.6)';
        ctx.fillRect(x + 21, py + 51.5, 9, 1.5);
        ctx.fillRect(x + 34, py + 51.5, 9, 1.5);
        ctx.fillStyle = 'rgba(116, 88, 56, 0.5)';
        ctx.fillRect(x + 22, py + 50, 4, 1.5);
        ctx.fillRect(x + 37, py + 50, 4, 1.5);

        // Worn Traveler Shirt / Tunic
        ctx.fillStyle = pal.shirt;
        ctx.beginPath();
        safeRoundRect(ctx, x + 20, py + 22, 24, 19, 5);
        ctx.fill();
        // Shirt weave & worn patch / dust smudge
        ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
        ctx.fillRect(x + 20, py + 25, 2.5, 12);
        ctx.fillRect(x + 41.5, py + 25, 2.5, 12);
        ctx.fillStyle = 'rgba(25, 18, 14, 0.24)';
        ctx.fillRect(x + 35, py + 29, 5, 5);
        ctx.fillStyle = 'rgba(82, 60, 38, 0.30)';
        ctx.fillRect(x + 23, py + 32, 6, 3);
        // Shirt Collar Trim
        ctx.fillStyle = pal.shirtTrim;
        ctx.beginPath();
        ctx.moveTo(cx - 5, py + 22);
        ctx.lineTo(cx, py + 28);
        ctx.lineTo(cx + 5, py + 22);
        ctx.closePath();
        ctx.fill();

        // Belt & Custom Buckle Style + Color
        ctx.fillStyle = '#2d1c16';
        ctx.fillRect(x + 20, py + 36, 24, 4);
        if (typeof HeroBattlerRenderer !== 'undefined' && typeof HeroBattlerRenderer.drawBeltBuckle === 'function') {
            HeroBattlerRenderer.drawBeltBuckle(ctx, cx, py + 38, pal.buckleStyle, pal.buckle, pal.buckleRim, 0.72);
        } else {
            ctx.fillStyle = pal.buckle;
            ctx.fillRect(x + 29, py + 36, 6, 4);
        }

        // Head (Custom Skin Tone)
        ctx.fillStyle = pal.skin;
        ctx.beginPath();
        ctx.arc(cx, headY, 10, 0, Math.PI * 2);
        ctx.fill();

        // Stoic neutral eyes, brows & flat mouth
        ctx.fillStyle = '#1b1714';
        ctx.fillRect(x + 27.8, py + 14.8, 2.2, 2.8);
        ctx.fillRect(x + 34, py + 14.8, 2.2, 2.8);
        ctx.fillStyle = pal.hairStyle === 'bald' ? pal.skinShade : pal.hair;
        ctx.fillRect(x + 27.2, py + 13.2, 3.4, 1);
        ctx.fillRect(x + 33.4, py + 13.2, 3.4, 1);
        ctx.fillStyle = 'rgba(42, 26, 16, 0.68)';
        ctx.fillRect(x + 29.8, py + 19.6, 4.4, 1);

        // Front Hair Style & Color
        if (typeof HeroBattlerRenderer !== 'undefined' && typeof HeroBattlerRenderer.drawHairFront === 'function') {
            HeroBattlerRenderer.drawHairFront(ctx, cx, headY, pal, 10);
        } else if (pal.hairStyle !== 'bald') {
            ctx.fillStyle = pal.hair;
            ctx.beginPath();
            ctx.arc(cx, py + 14, 10, Math.PI, 0);
            ctx.closePath();
            ctx.fill();
        }

        if (ctx.restore) ctx.restore();
    }

    // =========================================================================
    // FULL WORLD MAP / MINIMAP RENDERER (FOR OVERVIEW MODAL)
    // =========================================================================
    renderWorldOverview(ctx, canvasWidth, canvasHeight, player) {
        if (!ctx) return;
        ctx.clearRect(0, 0, canvasWidth, canvasHeight);
        const scaleX = canvasWidth / this.width;
        const scaleY = canvasHeight / this.height;

        const biomeColors = {
            [BIOMES.PLAINS]:    { light: '#65b04e', medium: '#418b41', dark: '#4f5f28', obs: '#334e40' },
            [BIOMES.FOREST]:    { light: '#3d8243', medium: '#2c622f', dark: '#1b4024', obs: '#0f3818' },
            [BIOMES.DESERT]:    { light: '#ecc67f', medium: '#d09a50', dark: '#a3682f', obs: '#9c5a18' },
            [BIOMES.HILLS]:     { light: '#8b9f60', medium: '#66774a', dark: '#46523f', obs: '#3b493f' },
            [BIOMES.MOUNTAINS]: { light: '#8693a5', medium: '#5a677c', dark: '#38445b', obs: '#1e293b' }
        };

        const relief = [];
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                const tile = this.tiles[y][x];
                const pal = biomeColors[tile.biome] || biomeColors[BIOMES.PLAINS];
                let color = pal.light;

                if (tile.type === TILE_TYPES.BORDER) color = '#090d16';
                else if (tile.type === TILE_TYPES.WATER) color = '#1d6fa3';
                else if (tile.type === TILE_TYPES.BRIDGE) color = '#fde68a';
                else if (tile.type === TILE_TYPES.ROAD) color = '#e5c07b';
                else if (tile.shadeTier === SHADE_TIERS.MEDIUM || tile.subTerrain === 'lush') color = pal.medium;
                else if (tile.shadeTier === SHADE_TIERS.DARK || tile.subTerrain === 'rugged') color = pal.dark;

                ctx.fillStyle = color;
                ctx.fillRect(
                    Math.floor(x * scaleX),
                    Math.floor(y * scaleY),
                    Math.ceil(scaleX),
                    Math.ceil(scaleY)
                );
                if (tile.type === TILE_TYPES.GROUND || tile.type === TILE_TYPES.OBSTACLE) {
                    // Slight brushwork so large areas are not one flat colour
                    const n = MapArt.hash(x, y, 9);
                    ctx.fillStyle = n < 0.5 ? `rgba(255,255,220,${n * 0.13})` : `rgba(0,0,20,${(n - 0.5) * 0.16})`;
                    ctx.fillRect(Math.floor(x * scaleX), Math.floor(y * scaleY), Math.ceil(scaleX), Math.ceil(scaleY));
                }
                if (tile.type === TILE_TYPES.OBSTACLE) relief.push([x, y, tile.biome]);
                if (tile.type === TILE_TYPES.WATER) {
                    const dry = (dx, dy) => { const t = this.getTile(x + dx, y + dy); return t && t.type !== TILE_TYPES.WATER && t.type !== TILE_TYPES.BRIDGE; };
                    ctx.fillStyle = 'rgba(190,232,245,0.6)';
                    if (dry(0, -1)) ctx.fillRect(x * scaleX, y * scaleY, scaleX, 1);
                    if (dry(0, 1)) ctx.fillRect(x * scaleX, (y + 1) * scaleY - 1, scaleX, 1);
                    if (dry(-1, 0)) ctx.fillRect(x * scaleX, y * scaleY, 1, scaleY);
                    if (dry(1, 0)) ctx.fillRect((x + 1) * scaleX - 1, y * scaleY, 1, scaleY);
                }
            }
        }

        // Tiny trees, cacti, crags and peaks where the way is blocked
        for (const [x, y, biome] of relief) {
            const px = (x + 0.5) * scaleX, by = (y + 1) * scaleY, u = scaleX;
            if (biome === BIOMES.FOREST || biome === BIOMES.PLAINS) {
                const pine = biome === BIOMES.FOREST;
                if (pine) MapArt.poly(ctx, [[px, by - u * 1.7], [px + u * 0.62, by], [px - u * 0.62, by]], '#143a20', '#0a2212', 0.6);
                else { MapArt.disc(ctx, px, by - u * 0.55, u * 0.6, u * 0.55, '#1f5a28'); MapArt.disc(ctx, px - u * 0.15, by - u * 0.72, u * 0.32, u * 0.26, '#4e9a42'); }
            } else if (biome === BIOMES.DESERT) {
                MapArt.poly(ctx, [[px - u * 0.6, by], [px - u * 0.3, by - u * 1.1], [px + u * 0.3, by - u * 1.1], [px + u * 0.6, by]], '#9c5524', '#5c2c10', 0.6);
            } else {
                const snow = biome === BIOMES.MOUNTAINS, h = snow ? 1.9 : 1.2;
                MapArt.poly(ctx, [[px, by - u * h], [px + u * 0.75, by], [px - u * 0.75, by]], snow ? '#3b485e' : '#4f5b53', '#1a2230', 0.6);
                MapArt.poly(ctx, [[px, by - u * h], [px + u * 0.28, by - u * h * 0.62], [px - u * 0.28, by - u * h * 0.62]], snow ? '#f3f8fc' : '#98a596');
            }
        }

        // Draw Revealed Shrines (Revealed when the region's Boss is slain or once claimed)
        // - Unclaimed Shrines: Bright glowing Diamond marker colored by rarity with crisp white border
        // - Claimed Shrines: Muted dark gray circle with dim border & inner cross
        if (Array.isArray(this.shrines)) {
            for (const shrine of this.shrines) {
                if (!this.isShrineRevealedOnMap(shrine)) continue;
                const sx = (shrine.x + 0.5) * scaleX;
                const sy = (shrine.y + 0.5) * scaleY;

                if (shrine.used) {
                    // Claimed / Spent Shrine
                    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
                    ctx.beginPath();
                    ctx.arc(sx, sy, 3.8, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.strokeStyle = '#64748b';
                    ctx.lineWidth = 1.2;
                    ctx.stroke();

                    if (ctx.moveTo && ctx.lineTo) {
                        ctx.beginPath();
                        ctx.moveTo(sx - 1.8, sy - 1.8);
                        ctx.lineTo(sx + 1.8, sy + 1.8);
                        ctx.moveTo(sx + 1.8, sy - 1.8);
                        ctx.lineTo(sx - 1.8, sy + 1.8);
                        ctx.stroke();
                    }
                } else {
                    // Unclaimed Shrine (Diamond Gem Marker)
                    const r = 5.2;
                    ctx.fillStyle = shrine.color || '#a855f7';
                    ctx.shadowColor = shrine.color || '#a855f7';
                    ctx.shadowBlur = 5;
                    ctx.beginPath();
                    if (ctx.moveTo && ctx.lineTo && ctx.closePath) {
                        ctx.moveTo(sx, sy - r);
                        ctx.lineTo(sx + r, sy);
                        ctx.lineTo(sx, sy + r);
                        ctx.lineTo(sx - r, sy);
                        ctx.closePath();
                    } else {
                        ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
                    }
                    ctx.fill();
                    ctx.shadowBlur = 0;
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 1.4;
                    ctx.stroke();
                }
            }
        }

        // Draw Boss Lair Markers
        for (const biome of BIOME_ORDER) {
            const b = this.bossLairs[biome];
            const px = (b.x + 0.5) * scaleX;
            const py = (b.y + 0.5) * scaleY;
            ctx.fillStyle = this.isBossDefeated(biome) ? '#4ade80' : '#ef4444';
            ctx.beginPath();
            ctx.arc(px, py, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#090d16';
            ctx.lineWidth = 1.5;
            ctx.stroke();
        }

        // Draw Town Markers & Labels
        ctx.font = 'bold 11px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        for (const biome of BIOME_ORDER) {
            const t = this.towns[biome];
            const px = (t.x + 0.5) * scaleX;
            const py = (t.y + 0.5) * scaleY;

            MapArt.glow(ctx, px, py, 24, '255,205,110', 0.75);
            const k = 0.36;
            ctx.drawImage(MapArt.town(biome), px - (SPRITE_X + 32) * k, py - (SPRITE_Y + 40) * k, SPRITE_W * k, SPRITE_H * k);

            ctx.fillStyle = '#ffffff';
            ctx.shadowColor = '#000000';
            ctx.shadowBlur = 4;
            ctx.fillText(`${biome} Town`, px, py - 20);
            ctx.shadowBlur = 0;
        }

        // Draw Fallen Player Bodies (Gravestone Markers on World Map until picked up!)
        const corpseLocations = this.getActiveCorpseLocations();
        for (const loc of corpseLocations) {
            const cx = (loc.x + 0.5) * scaleX;
            const cy = (loc.y + 0.5) * scaleY;

            // Slate gravestone body with dark border
            ctx.fillStyle = '#94a3b8';
            ctx.strokeStyle = '#090d16';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            safeRoundRect(ctx, cx - 5, cy - 6, 10, 12, 3);
            ctx.fill();
            ctx.stroke();

            // Golden cross on gravestone marker
            ctx.fillStyle = '#ffd54f';
            ctx.fillRect(cx - 1, cy - 3.5, 2, 7);
            ctx.fillRect(cx - 3, cy - 2, 6, 2);

            if (ctx.fillText) {
                ctx.font = 'bold 10px Segoe UI, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillStyle = '#fef08a';
                ctx.shadowColor = '#000000';
                ctx.shadowBlur = 4;
                const label = loc.count > 1 ? `🪦 Bodies (${loc.count})` : `🪦 Body`;
                ctx.fillText(label, cx, cy - 8);
                ctx.shadowBlur = 0;
            }
        }

        // Draw Player Marker
        if (player) {
            const px = (player.x + 0.5) * scaleX;
            const py = (player.y + 0.5) * scaleY;
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.arc(px, py, 6.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.stroke();
        }
    }
}

if (typeof window !== 'undefined') {
    window.BIOMES = BIOMES;
    window.BIOME_ORDER = BIOME_ORDER;
    window.SHADE_TIERS = SHADE_TIERS;
    window.GameMap = GameMap;
    window.TILE_TYPES = TILE_TYPES;
}
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { BIOMES, BIOME_ORDER, SHADE_TIERS, GameMap, TILE_TYPES };
}
