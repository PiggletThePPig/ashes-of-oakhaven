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
// 8-BIT MAP ART (24 x 24 pixels per tile; see the art rules in combat_sprites.js)
// Pictures are made once, kept, and stamped each frame. Nothing here affects
// movement, encounters, saves or map layout.
// =============================================================================
const MAP_PX = 24;                                // art pixels per tile

class MapArt {
    static get available() { return typeof document !== 'undefined' && typeof Px !== 'undefined'; }
    static rng(seed) { let s = (seed * 2654435761 >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
    static hash(x, y, k = 0) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(k, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
    // Gentle random field used to give borders between grounds a ragged, natural edge
    static drift(x, y, k) { const S = 5, a = Math.floor(x / S), b = Math.floor(y / S), u = x / S - a, v = y / S - b, h = MapArt.hash; return (h(a, b, k) * (1 - u) + h(a + 1, b, k) * u) * (1 - v) + (h(a, b + 1, k) * (1 - u) + h(a + 1, b + 1, k) * u) * v; }

    // [ground, darker marks, lighter marks] for safest / riskier / deadliest ground
    static GROUND = {
        Plains: { light: ['g2', 'g3', 'g1'], medium: ['g3', 'g4', 'g2'], dark: ['o3', 'o4', 'o2'] },
        Forest: { light: ['f1', 'f2', 'g2'], medium: ['f2', 'f3', 'f1'], dark: ['f3', 'f4', 'f2'] },
        Desert: { light: ['d2', 'd3', 'd1'], medium: ['d3', 'd4', 'd2'], dark: ['d4', 'e6', 'd3'] },
        Hills: { light: ['o1', 'o2', 'd1'], medium: ['o2', 'o3', 'o1'], dark: ['o3', 'o4', 'o2'] },
        Mountains: { light: ['s1', 's2', 'w'], medium: ['s2', 's3', 's1'], dark: ['s3', 's4', 's2'] }
    };
    // [surface, edge, stones]
    static ROADS = { Plains: ['d3', 'e5', 'd2'], Forest: ['e5', 'e7', 'e4'], Desert: ['d1', 'd4', 'w'], Hills: ['s2', 's4', 's1'], Mountains: ['b1', 's3', 'w'] };

    static texture(biome, shade) {
        return FrameStore.get(`ground:${biome}:${shade}`, () => {
            const S = MAP_PX * 4, [base, lo, hi] = (MapArt.GROUND[biome] || MapArt.GROUND.Plains)[shade], p = new Px(S, S), r = MapArt.rng({ light: 3, medium: 7, dark: 11 }[shade] + biome.length * 17), W = (n) => ((Math.floor(n) % S) + S) % S;
            const put = (c, ...xy) => { for (let i = 0; i < xy.length; i += 2) p.put(W(xy[i]), W(xy[i + 1]), c); };
            p.buf.fill(PAL_INDEX[base]);
            for (let i = 0; i < 88; i++) {
                const x = r() * S, y = r() * S, c = r() < 0.62 ? lo : hi;
                if (biome === 'Desert') { const l = 4 + r() * 6; for (let k = 0; k < l; k++) put(c, x + k, y + (k > l / 2 ? 1 : 0)); if (i % 3 === 0) put(hi, x + 1, y - 1, x + 2, y - 1); }
                else if (biome === 'Mountains') { if (i % 3 === 0) put(c, x, y, x + 1, y, x + 2, y + 1, x + 3, y + 1, x + 1, y + 1); else put(c, x, y, x + 1, y); }
                else if (i % 4 === 0) put(c, x, y, x + 1, y - 1, x + 2, y - 2, x + 3, y, x + 4, y - 1); else put(c, x, y, x, y - 1, x + 2, y);
            }
            return p.buf;
        });
    }

    // One finished ground tile. phase (0-3) moves the water
    static groundTile(map, wx, wy, phase) {
        const N = MAP_PX, p = new Px(N, N), tile = map.getTile(wx, wy), mask = map.getRoadConnectionsMask(wx, wy), S = N * 4;
        const wet = (t) => t && (t.type === TILE_TYPES.WATER || t.type === TILE_TYPES.BRIDGE);
        const at = (X, Y) => { const jx = X + (MapArt.drift(X, Y, 1) - 0.5) * 9, jy = Y + (MapArt.drift(X, Y, 2) - 0.5) * 9; return map.getTile(Math.floor(jx / N), Math.floor(jy / N)); };
        const paved = tile.type === TILE_TYPES.ROAD || tile.type === TILE_TYPES.TOWN, R = MapArt.ROADS[tile.biome] || MapArt.ROADS.Plains;
        const arms = [[1, 0, -12], [2, 12, 0], [4, 0, 12], [8, -12, 0]].filter(([b]) => mask & b);
        // Most tiles lie inside one kind of ground: copy the texture instead of working out each pixel
        const own = map.groundShade(tile); let plain = !paved && !wet(tile) && tile.type !== TILE_TYPES.BORDER;
        for (let dy = -1; plain && dy <= 1; dy++) for (let dx = -1; plain && dx <= 1; dx++) { const t = map.getTile(wx + dx, wy + dy); plain = !!t && !wet(t) && t.type !== TILE_TYPES.BORDER && t.biome === tile.biome && map.groundShade(t) === own; }
        if (plain) {
            const tex = MapArt.texture(tile.biome, own), X = (((wx * N) % S) + S) % S, Y = (((wy * N) % S) + S) % S;
            for (let y = 0; y < N; y++) p.buf.set(tex.subarray((Y + y) * S + X, (Y + y) * S + X + N), y * N);
        } else for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
            const X = wx * N + x, Y = wy * N + y, t = at(X, Y);
            if (!t || t.type === TILE_TYPES.BORDER) { p.put(x, y, 'ink'); continue; }
            if (wet(t)) {
                const up = at(X, Y - 2), near = !wet(at(X, Y + 1)) || !wet(at(X - 1, Y)) || !wet(at(X + 1, Y));
                let c = 'b3';
                const wave = MapArt.hash(Math.floor((X + phase * 2) / 5), Math.floor(Y / 3), 6), deep = MapArt.drift(X * 0.35, Y * 0.35, 9);
                if (deep > 0.62) c = 'b4';
                if (wave > 0.86 && Y % 3 === 0) c = deep > 0.62 ? 'b3' : 'b2';
                if (up && !wet(up)) c = 'b5'; else if (near) c = (X + Y + phase) % 4 ? 'b1' : 'b2';
                p.put(x, y, c); continue;
            }
            const shade = map.groundShade(t), pal = MapArt.GROUND[t.biome] || MapArt.GROUND.Plains;
            let c = PAL_NAMES[MapArt.texture(t.biome, shade)[(((Y % S) + S) % S) * S + (((X % S) + S) % S)] - 1];
            const below = at(X, Y + 1); if (below && wet(below)) c = pal.dark[1];
            if (paved) {
                const cx = x - 11.5, cy = y - 11.5; let d = Math.hypot(cx, cy);
                for (const [, ax, ay] of arms) { const u = Math.max(0, Math.min(1, (cx * ax + cy * ay) / 144)); d = Math.min(d, Math.hypot(cx - ax * u, cy - ay * u)); }
                const w = 5.4 + (MapArt.drift(X, Y, 4) - 0.5) * 2.4 + (tile.type === TILE_TYPES.TOWN ? 5 : 0);
                if (d < w) { const n = MapArt.hash(X >> 1, Y >> 1, 8); c = d > w - 1.2 ? R[1] : n > 0.84 ? R[2] : n < 0.1 ? R[1] : R[0]; }
            }
            p.put(x, y, c);
        }
        if (tile.type === TILE_TYPES.GROUND) MapArt.finds(p, tile.biome, map.groundShade(tile), wx, wy);
        if (tile.type === TILE_TYPES.BRIDGE) MapArt.bridge(p, tile.bridgeDir !== 'horizontal', tile.biome);
        return p.canvas();
    }

    // Small things on the ground: flowers, mushrooms, bones, stones, snow
    static finds(p, biome, shade, wx, wy) {
        const h = MapArt.hash(wx, wy, 21), x = 4 + Math.floor(MapArt.hash(wx, wy, 22) * 14), y = 5 + Math.floor(MapArt.hash(wx, wy, 23) * 13), dark = shade === 'dark';
        const flower = (x, y, c) => p.dots(c, x, y - 1, x - 1, y, x + 1, y, x, y + 1).dot(x, y, c === 'y2' ? 'w' : 'y2').dot(x, y + 2, 'g4');
        const stone = (x, y, r) => p.part(q => q.ball(x, y, 2.6, 1.8, r));
        if (biome === 'Plains') { if (h < 0.2 && !dark) { const c = ['r2', 'y2', 'w', 'b2', 'k2'][Math.floor(h * 25)]; flower(x, y, c); if (h < 0.1) flower(x > 12 ? x - 6 : x + 6, y + 3, c); } else if (h < 0.27) stone(x, y, ['s1', 's2', 's3']); }
        else if (biome === 'Forest') { if (h < 0.13) { const c = h < 0.07 ? 'r2' : 'd3'; for (const [a, b] of [[x, y], [x + 5, y + 2]]) p.rect(c, a - 1, b - 1, 4, 2).dots(c, a, b - 2, a + 1, b - 2).dots('w', a, b - 1, a, b + 1, a + 1, b + 1).dot(a + 1, b + 2, 'f4'); } else if (h < 0.2) p.line('e6', x, y, x + 6, y + 2).line('e4', x, y - 1, x + 4, y); }
        else if (biome === 'Desert') { if (h < 0.06) p.dots('w', x, y, x + 1, y, x + 2, y, x, y - 1, x + 2, y - 1).dots('ink', x + 1, y - 1).line('w', x + 4, y + 1, x + 8, y).dots('w', x + 5, y - 1, x + 7, y + 2); else if (h < 0.14) p.dots('o3', x, y, x + 1, y - 1, x + 2, y - 2, x - 1, y - 1, x - 2, y - 2, x, y - 3); }
        else if (biome === 'Hills') { if (h < 0.15) p.dots('p2', x, y - 2, x + 2, y - 3, x + 4, y - 1).dots('o4', x, y - 1, x + 1, y, x + 2, y - 2, x + 2, y - 1, x + 4, y, x + 3, y); else if (h < 0.24) stone(x, y, ['s1', 's2', 's3']); }
        else if (h < 0.12) p.ball(x, y, 4.4, 1.8, ['w', 'w', 's1']); else if (h < 0.19) stone(x, y, ['s2', 's3', 's4']); else if (h < 0.22) p.poly(['w', 'b1', 'b2'], [x - 1, y + 1], [x + 1, y - 5], [x + 3, y + 1]);
    }
    static bridge(p, vertical, biome) {
        const stone = biome === 'Hills' || biome === 'Mountains', [a, b, c] = stone ? ['s1', 's2', 's4'] : ['e3', 'e4', 'e7'];
        const put = (u, v, col) => vertical ? p.put(u, v, col) : p.put(v, u, col);
        for (let v = 0; v < 24; v++) for (let u = 4; u < 20; u++) put(u, v, u === 4 || u === 19 ? 'ink' : u === 5 || u === 18 ? (v % 8 < 2 ? a : c) : v % 4 === 3 ? c : stone && (u + (v >> 2) * 3) % 6 === 0 ? c : v % 4 === 0 ? a : b);
    }

    // --- standing things: 80 x 84 pixels, tile centre-bottom at (40, 70) ---
    static OX = 40; static OY = 70;
    static sprite(key, paint) { return FrameStore.get('map:' + key, () => MapArt.px(paint).canvas()); }
    static px(paint) { const p = new Px(80, 84, MapArt.OX, MapArt.OY); paint(p); p.outline(); let w = 6; for (let x = -20; x < 20; x++) if (p.get(x, -1) || p.get(x, -2)) w = Math.max(w, Math.abs(x) + 1); for (let y = -1; y <= 2; y++) for (let x = -w; x < w; x++) if ((x + y) % 2 === 0 && !p.get(x, y) && (x / w) ** 2 + (y / 3) ** 2 < 1) p.put(x, y, 'ink'); return p; }
    static crown(p, R, lobes) { p.part(q => { for (const [x, y, a, b] of lobes) q.ball(x, y, a, b || a * 0.86, R); }); }

    static obstacle(biome, alt, v) {
        return MapArt.sprite(`obs:${biome}:${alt}:${v}`, (p) => {
            const rock = (x, w, h, R) => p.part(q => { q.poly(R, [x - w, 0], [x - w * 0.8, -h * 0.55], [x - w * 0.2, -h], [x + w * 0.45, -h * 0.85], [x + w, -h * 0.35], [x + w, 0]); q.line(R[R.length - 1], x + w * 0.1, -h * 0.7, x + w * 0.3, -1); });
            const pine = (x, h, w) => { p.part(q => q.rect(['e5', 'e6', 'e7'], x - 1.5, -5, 3, 5)); for (let k = 2; k >= 0; k--) p.part(q => q.poly(['f1', 'f2', 'f3', 'f4'], [x, -h + k * h * 0.2], [x + w * (0.55 + k * 0.22), -h + h * (0.42 + k * 0.23)], [x - w * (0.55 + k * 0.22), -h + h * (0.42 + k * 0.23)]), 'f4'); };
            if (biome === 'Plains') {
                if (alt && v < 2) { p.part(q => q.limb(['e4', 'e6', 'e7'], [0, 0, 2.6], [0, -11, 2])); MapArt.crown(p, ['g1', 'g2', 'g3', 'g4'], [[-6, -14, 6], [6, -14, 6], [0, -21, 7.6], [0, -14, 7]]); if (v) p.dots('r2', -6, -17, 4, -22, 6, -14, -1, -14, -3, -23); }
                else if (alt) { MapArt.crown(p, ['g1', 'g2', 'g3', 'g4'], [[-6, -6, 6], [5, -6, 6.4], [0, -10, 6.4]]); p.dots('r2', -7, -8, 3, -11, 6, -5, -1, -6).dots('w', -8, -9, 2, -12); }
                else { rock(v ? -4 : 0, 7, 12, ['s1', 's2', 's3']); if (v) rock(6, 5, 8, ['s1', 's2', 's3']); p.dots('g3', -10, -1, -9, -2, 9, -1, 10, -2); }
            } else if (biome === 'Forest') {
                if (alt && v === 2) { p.part(q => { q.limb(['e5', 'e6', 'e7'], [0, 0, 3.2], [0, -14, 2.4]); q.dots('ink', -1, -7, 0, -7); }); MapArt.crown(p, ['f1', 'f2', 'f3', 'f4'], [[-7, -16, 6.4], [7, -16, 6.4], [0, -24, 8], [0, -16, 7]]); }
                else if (v === 1) { pine(-5, 26, 7); pine(6, 20, 6); } else pine(0, 31, 9.4);
            } else if (biome === 'Desert') {
                if (alt) { const C = ['g1', 'g2', 'g3', 'g4']; p.part(q => q.limb(C, [0, 0, 3], [0, -21, 3])); p.part(q => q.limb(C, [-3, -9, 1.8], [-8, -10, 1.8], [-8, -16, 1.8])); if (v) p.part(q => q.limb(C, [3, -12, 1.8], [8, -13, 1.8], [8, -19, 1.8])); p.dots('w', -1, -18, 1, -13, -1, -8, 1, -4); if (v === 2) p.ball(0, -24, 1.8, 1.4, ['k1', 'k2', 'k2']); }
                else if (v === 2) { for (const [x, h] of [[-6, 17], [5, 23]]) p.part(q => { q.rect(['w', 'd1', 'd3'], x - 3, -h, 7, h); q.line('d3', x, -h + 3, x, -2); q.rect(['w', 'd1', 'd4'], x - 4, -3, 9, 3); }); p.part(q => q.rect(['w', 'd1', 'd4'], 1, -25, 9, 3)); }
                else p.part(q => { const h = v ? 22 : 16; q.poly(['y3', 'y4', 'e5'], [-11, 0], [-8, -h * 0.6], [-6, -h], [5, -h], [8, -h * 0.5], [11, 0]); for (let k = 4; k < h; k += 5) q.line('e5', -9, -k, 8, -k); });
            } else if (biome === 'Hills') {
                const R = ['s1', 's2', 's3', 's4']; if (alt) { rock(4, 8, 24 + v * 2, R); rock(-5, 7, 15, R); } else { rock(-2, 9, 17 + v * 3, R); if (v) rock(8, 4, 8, R); } p.dots('o1', -10, -2, -9, -3, 9, -2, 10, -3, -4, 0).dots('g3', -8, -1, 8, -1);
            } else {
                const pk = (x, h, w) => p.part(q => { q.poly(['s2', 's3', 's4', 's5'], [x - w, 0], [x - w * 0.4, -h * 0.5], [x, -h], [x + w * 0.5, -h * 0.45], [x + w, 0]); q.poly('s5', [x + 1, -h + 6], [x + w * 0.5, -h * 0.45], [x + w, 0], [x + w * 0.2, 0]); q.poly(['w', 'w', 's1'], [x - w * 0.36, -h * 0.62], [x, -h], [x + w * 0.36, -h * 0.6], [x + w * 0.15, -h * 0.52], [x, -h * 0.64], [x - w * 0.16, -h * 0.5]); });
                if (alt) { pk(6, 21, 7); pk(-3, 30 + v * 2, 9); } else { pk(0, 27 + v * 4, 11); if (v === 1) pk(8, 15, 5); }
            }
        });
    }

    static house(p, x, y, w, h, R, wall = ['w', 'd1', 'd3']) {
        p.part(q => { q.rect(wall, x - w / 2, y - h, w, h); q.rect('e6', x - 1.5, y - 4, 3, 4); q.dots('y2', x + w / 2 - 3, y - h + 2, x + w / 2 - 3, y - h + 3); });
        p.part(q => { q.poly(R, [x - w / 2 - 2, y - h + 1], [x - w / 4, y - h - w * 0.42], [x + w / 4, y - h - w * 0.42], [x + w / 2 + 2, y - h + 1]); q.line(R[2], x - w / 4, y - h - 2, x + w / 4, y - h - 2); });
    }
    static townPx(biome, f = 0) {
        return MapArt.px((p) => {
            const red = ['r1', 'r2', 'r3'], H = MapArt.house;
            if (biome === 'Plains') {
                p.part(q => { q.poly(['w', 'd1', 'd3'], [6, 0], [8, -25], [16, -25], [18, 0]); q.rect('e6', 11, -5, 3, 5); q.dots('y2', 11, -15, 12, -15); }); p.part(q => q.poly(red, [6, -24], [12, -32], [18, -24]));
                H(p, -4, -7, 13, 7, red); H(p, -14, 0, 14, 8, ['y1', 'y3', 'y4']); H(p, 3, 1, 14, 8, red);
                p.at(12, -24, f * Math.PI / 8 + 0.2, q => { for (let i = 0; i < 4; i++) { q.part(z => { z.line('e6', 0, 0, 0, -13); z.poly(['w', 'w', 'd2'], [1, -4], [5, -4], [5, -14], [1, -14]); }); q.turn(Math.PI / 2); } q.ball(0, 0, 1.6, 1.6, 'e5'); });
                p.dots('s1', -3, -20 - f, -2, -21 - f, -2, -23 - f, -1, -24 - f);
            } else if (biome === 'Forest') {
                p.part(q => { q.poly(['e4', 'e5', 'e6', 'e7'], [-13, 1], [-7, -5], [-6, -22], [6, -22], [7, -5], [13, 1]); }); MapArt.crown(p, ['f1', 'f2', 'f3', 'f4'], [[-14, -26, 9], [14, -26, 9], [-7, -37, 10], [8, -37, 10], [0, -26, 11]]);
                p.part(q => { q.ball(0, -4, 4, 6, ['y1', 'y2', 'y3']); q.rect('y2', -4, -4, 8, 5); }); H(p, -17, 1, 11, 6, ['g2', 'g3', 'g4'], ['e3', 'e4', 'e6']); H(p, 17, 1, 11, 6, ['g2', 'g3', 'g4'], ['e3', 'e4', 'e6']);
                p.dots('y1', -11, -18, 11, -19, -3, -31, 7, -34).dots(f % 2 ? 'y1' : 'y3', -11, -17, 11, -18); p.rect('y2', -3, -15, 2, 2).rect('y2', 2, -17, 2, 2);
            } else if (biome === 'Desert') {
                const dome = (x, y, w, h) => { p.part(q => { q.rect(['w', 'd1', 'd3'], x - w, y - h, w * 2, h); q.ball(x, y - h, w * 0.4, 1, 'e6'); }); p.part(q => { q.ball(x, y - h, w + 0.6, w * 0.9, ['y1', 'y2', 'y4'], 0, [-99, y - h]); q.line('y2', x, y - h - w * 0.9 - 3, x, y - h - w * 0.9); }); };
                dome(-12, -2, 4, 21); dome(12, -2, 4, 21); dome(0, 0, 9, 14); p.part(q => { q.ball(0, -3, 3, 5, 'e7'); q.rect('e7', -3, -3, 6, 3); }); p.dots('y2', -12, -14, 11, -14);
                for (const d of [-1, 1]) { p.part(q => q.limb(['e4', 'e5', 'e6'], [d * 20, 1, 1.2], [d * 19, -11, 1])); p.part(q => { for (const [a, b] of [[-6, 1], [-4, -3], [4, -3], [6, 1]]) q.limb(['g1', 'g2', 'g4'], [d * 19, -12, 1.2], [d * 19 + a, -12 + b, 0.8]); }); }
                p.part(q => q.ball(0, 4, 8, 2, ['b1', 'b2', 'b3'])); p.dots('w', -4 + f * 2, 4, -3 + f * 2, 4);
            } else if (biome === 'Hills') {
                const R = ['s1', 's2', 's3', 's4']; H(p, 15, -4, 14, 8, ['s2', 's3', 's4'], ['s1', 's2', 's3']);
                p.part(q => { q.poly(R, [-10, 0], [-8, -31], [8, -31], [10, 0]); for (const [x, y] of [[-6, -8], [2, -13], [-5, -19], [3, -25], [4, -5]]) q.line('s3', x, y, x + 3, y); q.rect('e7', -3, -7, 6, 7); q.rect('y2', -1, -20, 2, 4); }); p.part(q => { for (const x of [-10, -4, 2, 8]) q.rect(R, x, -36, 4, 4); q.rect(R, -10, -33, 22, 4); });
                p.part(q => { q.poly(['y2', 'y3', 'r2'], [-4, -36], [-5 + f % 2, -42], [-1, -40], [[0, 1, 0, -1][f], -49], [2, -41], [5 - f % 2, -43], [4, -36]); q.ball(0, -38, 2, 2.6, 'y1'); }); p.part(q => q.poly(red, [10, -29], [20, -28 + f % 2], [17, -25], [20, -22 + f % 2], [10, -23])); H(p, -16, 1, 13, 7, ['s2', 's3', 's4'], ['s1', 's2', 's3']);
            } else {
                const R = ['s1', 's2', 's3', 's4'], tower = (x, y, h, w) => { p.part(q => { q.rect(R, x - w, y - h, w * 2, h); q.dots('y2', x - 1, y - h + 6, x - 1, y - h + 7, x, y - h + 6, x, y - h + 7); }); p.part(q => { q.poly(['b2', 'b3', 'b4'], [x - w - 2, y - h + 1], [x, y - h - w * 2.4], [x + w + 2, y - h + 1]); q.poly('w', [x - 2, y - h - w * 1.4], [x, y - h - w * 2.4], [x + 2, y - h - w * 1.4]); }); };
                tower(-6, -8, 26, 4); tower(7, -8, 30, 4); p.part(q => { q.rect(R, -17, -17, 34, 17); for (let x = -17; x < 16; x += 6) q.rect(R, x, -20, 4, 4); for (const [x, y] of [[-11, -10], [9, -12], [-9, -4], [11, -6]]) q.line('s3', x, y, x + 3, y); }); tower(-17, 1, 23, 4.4); tower(17, 1, 23, 4.4);
                p.part(q => { q.ball(0, -7, 5, 5, f % 2 ? 'y2' : 'y3'); q.rect(f % 2 ? 'y2' : 'y3', -5, -7, 10, 8); q.line('e7', -2, -11, -2, 0).line('e7', 2, -11, 2, 0).line('e7', -4, -5, 4, -5); }); p.line('w', -16, -20, -13, -20).line('w', -4, -20, -1, -20).line('w', 8, -20, 11, -20);
            }
        });
    }
    static town(biome, f) { return FrameStore.get(`map:town:${biome}:${f}`, () => MapArt.townPx(biome, f).canvas()); }

    static lair(biome, defeated, f) {
        return MapArt.sprite(`lair:${biome}:${defeated}:${f}`, (p) => {
            const S = { Desert: ['w', 'd2', 'd4', 'e6'], Mountains: ['s3', 's4', 's5', 'ink'] }[biome] || ['s1', 's2', 's3', 's4'], [a, b, c] = defeated ? ['g1', 'g2', 'g4'] : ['y1', 'r2', 'r3'];
            p.ball(0, -7, 17, 9, 'r4').ball(0, -7, 14, 7, 'ink');
            for (let i = 0; i < 9; i++) { const t = i / 9 * Math.PI * 2; p.dot(Math.round(Math.cos(t) * 11), Math.round(-7 + Math.sin(t) * 5), (i + f) % 3 ? c : b); }
            for (const [x, y, h] of [[-10, -13, 15], [0, -15, 18], [10, -13, 15], [-16, -6, 17], [16, -6, 17]]) p.part(q => q.poly(S, [x - 2.6, y], [x - 2, y - h + 3], [x, y - h], [x + 2.4, y - h + 3], [x + 2.6, y]));
            p.part(q => q.poly(S, [-6, -2], [-4, -8], [4, -8], [6, -2])); const y = -12 - (defeated ? 0 : [0, 1, 2, 1][f]); p.part(q => q.ball(0, y, 4, 4, [a, b, c])); p.dots('w', -2, y - 2);
            if (!defeated) p.dots('y2', -6, -18 - f * 3, 7, -14 - f * 2).dots('r2', 4, -22 - f * 2, -9, -20 + f);
        });
    }
    // A low stone floor with a lit rune ring, open in the middle, and an arrow bobbing over it: walk in here.
    // Once spent, the fire, the light and the arrow are gone and only the cold floor is left
    static shrine(rarity, used, f) {
        return MapArt.sprite(`shrine:${rarity}:${used}:${f}`, (p) => {
            const [a, b, c] = used ? ['s4', 's4', 's5'] : { common: ['w', 'c1', 'c2'], rare: ['w', 'b1', 'b2'], epic: ['w', 'p1', 'p2'], legendary: ['w', 'y1', 'y2'] }[rarity] || ['w', 'b1', 'b2'];
            const S = used ? ['s3', 's4', 's5'] : ['w', 's1', 's2'], Y = -5, beat = [0, 1, 2, 1][f];
            p.ball(0, Y + 3, 17, 8, used ? 's5' : 's3');                                                           // edge of the round floor
            p.poly(S[1], [-6, Y + 5], [6, Y + 5], [8, Y + 11], [-8, Y + 11]).line(S[2], -7, Y + 8, 6, Y + 8);       // a wide step up at the front: the way in
            p.ball(0, Y, 17, 8, S[1]);
            for (let i = 0; i < 12; i++) { const t = (i + 0.5) / 12 * Math.PI * 2; p.line(S[2], Math.cos(t) * 13, Y + Math.sin(t) * 6, Math.cos(t) * 16, Y + Math.sin(t) * 7.6); }
            p.ball(0, Y, 13, 6, used ? 's4' : c).ball(0, Y, 11.4, 5, used ? 's5' : 's4');
            if (!used) { p.ball(0, Y, 8, 3.4, beat ? c : 's3').ball(0, Y, 6, 2.4, beat > 1 ? b : c).haze(b, 0, Y, 10, 4.4, f, 4); }
            else p.line('s4', -6, Y - 2, 1, Y + 1).line('s4', 1, Y + 1, 5, Y - 1);
            for (const d of [-1, 1]) {                                                                             // fire bowls stand at the back, clear of the way in
                p.part(q => { q.rect(S, d * 14 - 1.5, Y - 9, 3, 8); q.rect(S, d * 14 - 3, Y - 11, 6, 2); });
                if (!used) p.part(q => { q.poly([a, b, c], [d * 14 - 2.6, Y - 11], [d * 14 - 1 + (f % 2), Y - 17 - f % 2], [d * 14 + 2.6, Y - 11]); });
            }
            if (used) return;
            const y = Y - 21 + beat;                                                                                // the arrow
            p.part(q => { q.rect('w', -2, y - 6, 4, 6); q.poly('w', [-6, y - 1], [6, y - 1], [0, y + 6]); q.rect(b, -1, y - 5, 2, 5); q.poly(b, [-3.4, y], [3.4, y], [0, y + 4]); });
            p.dots(a, [-7, 5, -4, 8][f], [-10, -14, -17, -12][f] + 2, [6, -8, 3, -5][f], [-16, -12, -11, -18][f]);
        });
    }
    static grave(pile) {
        return MapArt.sprite('grave:' + pile, (p) => {
            const stone = (x, h) => { p.part(q => { q.ball(x, -h + 5, 5.4, 5.4, ['w', 's1', 's2', 's3']); q.rect(['w', 's1', 's2', 's3'], x - 5.4, -h + 5, 11, h - 5); }); p.rect('y2', x - 0.5, -h + 3, 1, 7).rect('y2', x - 2.5, -h + 5, 5, 1); };
            p.ball(0, -1, 11, 2.4, ['e4', 'e5', 'e6']); if (pile) { stone(6, 13); stone(-4, 18); } else { stone(-2, 16); p.part(q => q.at(8, -9, 0.2, z => { z.line('s1', 0, -1, 0, 8, 2); z.line('y3', -2, -2, 3, -2); z.line('e6', 0, -5, 0, -3); })); }
            p.dots('g2', -11, -1, -10, -2, 10, -1);
        });
    }
    // Pictures made ahead of time, a few per frame, so walking into a new region never stutters
    static prepare() {
        if (!MapArt.available || MapArt._preparing) return;
        MapArt._preparing = true;
        const jobs = [];
        for (const b of BIOME_ORDER) {
            for (const s of ['light', 'medium', 'dark']) jobs.push(() => MapArt.texture(b, s));
            for (let v = 0; v < 3; v++) for (const alt of [true, false]) jobs.push(() => MapArt.obstacle(b, alt, v));
            for (let f = 0; f < 4; f++) jobs.push(() => { MapArt.town(b, f); MapArt.lair(b, false, f); });
        }
        const step = () => { const t = performance.now(); while (jobs.length && performance.now() - t < 4) jobs.shift()(); if (jobs.length) setTimeout(step, 16); };
        setTimeout(step, 50);
    }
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
        if (!ctx || !player || !MapArt.available) return;
        if (this._lastRenderRevealX !== player.x || this._lastRenderRevealY !== player.y) {
            this._lastRenderRevealX = player.x;
            this._lastRenderRevealY = player.y;
            this.revealShrinesInViewport(player.x, player.y);
        }
        this._hasAnyCorpses = !!this.corpsesByCoord && Object.values(this.corpsesByCoord).some(l => l && l.length > 0);
        // The view is drawn small (24 pixels per tile), then enlarged in one step so every pixel is the same size
        const N = MAP_PX, VIEW = VIEWPORT_TILES * N;
        if (!this._small) { const c = document.createElement('canvas'); c.width = c.height = VIEW; this._small = c; this._smallCtx = c.getContext('2d'); this._smallCtx.imageSmoothingEnabled = false; }
        const g = this._smallCtx, half = Math.floor(VIEWPORT_TILES / 2);
        const { vx, vy } = (typeof player.getVisualPosition === 'function') ? player.getVisualPosition() : { vx: player.x, vy: player.y };
        const camX = Math.round(vx * N), camY = Math.round(vy * N), baseX = Math.floor(vx), baseY = Math.floor(vy);
        const phase = Math.floor(animTick / 14) % 4, f = Math.floor(animTick / 10) % 4;
        const eachTile = (fromRow, toRow, draw) => {
            for (let dy = fromRow; dy <= toRow; dy++) for (let dx = -half - 2; dx <= half + 2; dx++) {
                const wx = baseX + dx, wy = baseY + dy;
                draw(this.getTile(wx, wy), wx * N - camX + half * N, wy * N - camY + half * N, wx, wy);
            }
        };
        // Flat ground first, then standing objects row by row; rows in front of the hero are drawn after the hero
        const heroRow = Math.round(vy) - baseY, isFlying = !!(player.canFly && player.isFlying);
        const drawObject = (tile, sx, sy, wx, wy) => { if (tile) this.drawTileObject(g, tile, sx, sy, wx, wy, f); };
        g.fillStyle = PAL.ink;
        g.fillRect(0, 0, VIEW, VIEW);
        eachTile(-half - 1, half + 1, (tile, sx, sy, wx, wy) => { if (tile && tile.type !== TILE_TYPES.BORDER) this.drawTileBase(g, tile, sx, sy, wx, wy, phase); });
        eachTile(-half - 1, isFlying ? half + 2 : heroRow, drawObject);
        const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        const puffs = player.stepPuffs || [];
        for (let i = puffs.length - 1; i >= 0; i--) {
            const q = puffs[i], t = (now - q.startTime) / q.duration;
            if (t >= 1) { puffs.splice(i, 1); continue; }
            this.drawStepPuff(g, Math.round(q.wx * N) - camX + half * N, Math.round(q.wy * N) - camY + half * N, t, q.dx, q.dy);
        }
        this.drawPlayer(g, player, half * N, half * N, animTick, now);
        if (!isFlying) eachTile(heroRow + 1, half + 2, drawObject);
        blitPixels(ctx, this._small, 0, 0, VIEWPORT_TILES * TILE_SIZE, VIEWPORT_TILES * TILE_SIZE);
    }

    drawStepPuff(g, x, y, t, dx, dy) {
        const s = t < 0.35 ? 3 : t < 0.7 ? 2 : 1, d = Math.round(t * 5);
        g.fillStyle = PAL.w;
        g.fillRect(x + 7 - dx * d - Math.round(t * 2), y + 21 - dy * d - d, s, s);
        g.fillRect(x + 15 - dx * d + Math.round(t * 2), y + 21 - dy * d - Math.round(d / 2), s, s);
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
            if (cache.size >= 1400) cache.delete(cache.keys().next().value);
            cache.set(key, hit);
        }
        return hit;
    }

    drawTileBase(g, tile, x, y, wx, wy, phase) {
        // Only tiles that touch water need the four water frames
        let wet = tile._nearWater;
        if (wet === undefined) {
            wet = false;
            for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const t = this.getTile(wx + a, wy + b); if (t && (t.type === TILE_TYPES.WATER || t.type === TILE_TYPES.BRIDGE)) wet = true; }
            Object.defineProperty(tile, '_nearWater', { value: wet, enumerable: false, configurable: true });
        }
        const p = wet ? phase : 0;
        // Tile type and shade are part of the key because defeating bosses or loading a save can change them
        g.drawImage(this.cachedTile(`${wx},${wy},${tile.type},${this.groundShade(tile)},${p}`, () => MapArt.groundTile(this, wx, wy, p)), x, y);
    }

    drawTileObject(g, tile, x, y, wx, wy, f) {
        const b = tile.biome || BIOMES.PLAINS, put = (img) => g.drawImage(img, x + 12 - MapArt.OX, y + 22 - MapArt.OY);
        if (tile.type === TILE_TYPES.OBSTACLE) put(MapArt.obstacle(b, (wx + wy) % 2 === 0, Math.floor(MapArt.hash(wx, wy, 4) * 3)));
        else if (tile.type === TILE_TYPES.TOWN) put(MapArt.town(b, f));
        else if (tile.type === TILE_TYPES.BOSS_LAIR) put(MapArt.lair(b, this.isBossDefeated(b), f));
        else if (tile.type === TILE_TYPES.SHRINE) { const s = tile.shrineData || {}; put(MapArt.shrine(s.rarity || 'common', !!s.used, s.used ? 0 : f)); }
        if (this._hasAnyCorpses) { const c = this.getCorpsesAt(wx, wy); if (c && c.length > 0) put(MapArt.grave(c.length > 1)); }
    }

    // Which way the hero faces, and whether they are mid-stride, read from their movement
    drawPlayer(g, player, x, y, animTick, now) {
        const flying = !!(player.canFly && player.isFlying), F = this._facing || (this._facing = { view: 'down', flip: false, moved: -999, fx: 0, fy: 0 });
        let dx = 0, dy = 0;
        if (flying) { dx = player.flyX - F.fx; dy = player.flyY - F.fy; F.fx = player.flyX; F.fy = player.flyY; if (Math.abs(dx) + Math.abs(dy) > 5) dx = dy = 0; }
        else if (player.moveAnimStart) { dx = player.x - player.moveFromX; dy = player.y - player.moveFromY; }
        else if (player.bumpAnimStart) { dx = player.bumpDirX; dy = player.bumpDirY; }
        if (Math.abs(dx) + Math.abs(dy) > 0.001) {
            F.moved = now;
            if (Math.abs(dx) >= Math.abs(dy)) { F.view = 'side'; F.flip = dx < 0; } else { F.view = dy < 0 ? 'up' : 'down'; F.flip = false; }
        }
        const walking = now - F.moved < 130, anim = flying ? 'fly' : walking ? 'walk' : 'idle';
        const f = flying ? Math.floor(now / 90) % 4 : walking ? Math.floor(now / 85) % 4 : Math.floor(now / 260) % 8;
        const X = x + 12, Y = y + 21, lift = flying ? 11 + Math.round(Math.sin(now / 260) * 2) : 0, w = flying ? 6 : 8;
        g.fillStyle = PAL.ink;
        for (let j = -2; j <= 2; j++) for (let i = -w; i < w; i++) if ((i + j + 64) % 2 === 0 && (i / w) ** 2 + (j / 2.6) ** 2 < 1) g.fillRect(X + i, Y + j, 1, 1);
        const img = HeroSprite.frame(player, F.view, anim, f);
        FightStage.put(g, img, F.flip ? X - (HeroSprite.W - HeroSprite.OX) : X - HeroSprite.OX, Y - HeroSprite.OY - lift, F.flip);
    }

    // =========================================================================
    // FULL WORLD MAP (FOR OVERVIEW MODAL): two pixels per tile, enlarged
    // =========================================================================
    renderWorldOverview(ctx, canvasWidth, canvasHeight, player) {
        if (!ctx || !MapArt.available) return;
        const Z = 2, W = this.width * Z, H = this.height * Z, p = new Px(W, H), K = canvasWidth / W;
        for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) {
            const t = this.tiles[y][x], pal = MapArt.GROUND[t.biome] || MapArt.GROUND.Plains, [base, lo] = pal[this.groundShade(t)];
            for (let j = 0; j < Z; j++) for (let i = 0; i < Z; i++) {
                let c = base;
                if (t.type === TILE_TYPES.BORDER) c = 'ink';
                else if (t.type === TILE_TYPES.WATER) c = MapArt.hash(x * 2 + i, y * 2 + j, 5) > 0.9 ? 'b2' : 'b3';
                else if (t.type === TILE_TYPES.BRIDGE) c = 'e4';
                else if (t.type === TILE_TYPES.ROAD || t.type === TILE_TYPES.TOWN) c = 'd1';
                else if (MapArt.hash(x * 2 + i, y * 2 + j, 9) > 0.9) c = lo;
                p.put(x * Z + i, y * Z + j, c);
            }
        }
        // Tiny trees, crags and peaks where the way is blocked
        const R = { Plains: ['g4', 'g4'], Forest: ['f4', 'f4'], Desert: ['e5', 'y4'], Hills: ['o4', 's3'], Mountains: ['s5', 'w'] };
        for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) {
            const t = this.tiles[y][x]; if (t.type !== TILE_TYPES.OBSTACLE) continue;
            const [a, b] = R[t.biome] || R.Plains; p.put(x * Z, y * Z + 1, a); p.put(x * Z + 1, y * Z + 1, a); p.put(x * Z, y * Z, a); if ((x + y) % 2) p.put(x * Z, y * Z, b);
        }
        const mark = (tx, ty, rows, key, ox = 0, oy = 0) => { const q = new Px(rows[0].length + 2, rows.length + 2); q.map(1, 1, rows, key); q.outline(); p.stampOver(q, tx * Z + 1 - (q.w >> 1) + ox, ty * Z + 1 - (q.h >> 1) + oy); };
        for (const s of this.shrines || []) {
            if (!this.isShrineRevealedOnMap(s)) continue;
            const c = s.used ? ['s3', 's4'] : { common: ['w', 's1'], rare: ['w', 'b2'], epic: ['w', 'p2'], legendary: ['w', 'y2'] }[s.rarity] || ['w', 'b2'];
            mark(s.x, s.y, s.used ? ['a.a', '.b.', 'a.a'] : ['..b..', '.bab.', 'babbb', '.bbb.', '..b..'], { a: c[0], b: c[1] });
        }
        for (const b of BIOME_ORDER) { const l = this.bossLairs[b], done = this.isBossDefeated(b); mark(l.x, l.y, done ? ['......b', '.....bb', 'b...bb.', 'bb.bb..', '.bbb...', '..b....'] : ['.aaaaa.', 'aaaaaaa', 'a.aaa..', 'a..a..a', 'aaa.aaa', '.a.a.a.'], { a: 'r2', b: 'g1' }); }
        const HOUSE = { Plains: ['r2', 'w'], Forest: ['g2', 'e3'], Desert: ['y2', 'w'], Hills: ['s4', 's1'], Mountains: ['b2', 's1'] };
        for (const b of BIOME_ORDER) { const t = this.towns[b]; mark(t.x, t.y, ['....a....', '..aaaaa..', 'aaaaaaaaa', '.wwwwwww.', '.wwydyww.', '.wwwdwww.'], { a: HOUSE[b][0], w: HOUSE[b][1], d: 'e7', y: 'y2' }); }
        const bodies = this.getActiveCorpseLocations();
        for (const l of bodies) mark(l.x, l.y, ['.sss.', 'ssyss', 'syyys', 'ssyss', 'sssss'], { s: 's1', y: 'y3' });
        if (player) mark(player.x, player.y, ['...w...', '..www..', '.wwwww.', '...w...'], { w: 'w' }, 0, -9);
        if (player) mark(player.x, player.y, ['.www.', 'wbbbw', 'wbbbw', 'wbbbw', '.www.'], { w: 'w', b: 'b2' });
        ctx.clearRect(0, 0, canvasWidth, canvasHeight);
        blitPixels(ctx, p.canvas(), 0, 0, canvasWidth, canvasHeight);
        const label = (text, x, y, c) => {
            ctx.font = `${Math.round(K * 6)}px Oakhaven, monospace`; ctx.textAlign = 'center';
            const X = Math.round((x * Z + 1) * K), Y = Math.round(y * Z * K); ctx.fillStyle = PAL.ink;
            for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) ctx.fillText(text, X + i * K * 0.6, Y + j * K * 0.6);
            ctx.fillStyle = PAL[c]; ctx.fillText(text, X, Y);
        };
        for (const b of BIOME_ORDER) label(`${b} Town`, this.towns[b].x, this.towns[b].y - 3, 'w');
        for (const l of bodies) label(l.count > 1 ? `Bodies (${l.count})` : 'Body', l.x, l.y - 2, 'y1');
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
