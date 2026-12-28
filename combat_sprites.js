// combat_sprites.js - 8-bit art for Ashes of Oakhaven: palette, pixel engine, hero, creatures, battle scenes and effects
//
// ART RULES (keep to these and new art will match):
//  1. Every colour comes from PAL. Shaded shapes use a ramp of 2-4 PAL colours, light to dark.
//  2. Art is drawn on a coarse grid (24 pixels per map tile, 144 x 64 per battle scene) and only ever enlarged, never smoothed.
//  3. Light comes from the top left. Every sprite gets a one-pixel INK outline; parts that overlap get one between them.
//  4. No blur, no gradients, no see-through colours. Glows and shadows are checkerboard patterns.
//  5. Movement is made of separate frames, played at about 8 frames per second.

const PAL = {
    ink: '#14101e', w: '#f6f2e6',
    s1: '#c6cedb', s2: '#8e9ab0', s3: '#5b667d', s4: '#374057', s5: '#222a3e',
    e1: '#f8dcb8', e2: '#efb988', e3: '#d39a64', e4: '#b0743f', e5: '#94582f', e6: '#6e3f26', e7: '#4a2a1e', e8: '#301a18',
    r1: '#ff9c84', r2: '#ea4f48', r3: '#b02a3c', r4: '#701a34',
    y1: '#fff2a6', y2: '#ffd042', y3: '#f09a28', y4: '#bb601c',
    g1: '#c9ea6e', g2: '#7ec24a', g3: '#40903e', g4: '#21643a', g5: '#143e30',
    f1: '#3d8f58', f2: '#286b47', f3: '#1a4c39', f4: '#10342d',
    c1: '#aef2de', c2: '#3fc2a6', c3: '#1c7c7e',
    b1: '#c0ecff', b2: '#5cb8f4', b3: '#3074d2', b4: '#24479c', b5: '#1c2b64',
    p1: '#ebbeff', p2: '#b26ae2', p3: '#723aaa', p4: '#432170',
    k1: '#ffbcd2', k2: '#e85a9c', k3: '#a02c6c',
    d1: '#ffe8ae', d2: '#edc67e', d3: '#ce9a54', d4: '#a46e3a',
    o1: '#b6ba6a', o2: '#86924e', o3: '#5a6a3a', o4: '#3b4a2e'
};
const PAL_NAMES = Object.keys(PAL);                       // position + 1 is the number stored for each pixel
const PAL_INDEX = {}; PAL_NAMES.forEach((n, i) => { PAL_INDEX[n] = i + 1; });
const PAL_RGB = PAL_NAMES.map(n => [1, 3, 5].map(i => parseInt(PAL[n].slice(i, i + 2), 16)));

// Closest palette colour to any '#rrggbb' (hero hair, skin and clothes are chosen freely in entity.js)
const _nearPal = {};
function nearestPal(hex, skip = []) {
    const key = hex + skip;
    if (!_nearPal[key]) {
        const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
        let best = 'ink', bd = Infinity;
        PAL_RGB.forEach(([R, G, B], i) => {
            if (skip.includes(PAL_NAMES[i])) return;
            const rm = (r + R) / 2, d = (2 + rm / 256) * (r - R) ** 2 + 4 * (g - G) ** 2 + (2 + (255 - rm) / 256) * (b - B) ** 2;
            if (d < bd) { bd = d; best = PAL_NAMES[i]; }
        });
        _nearPal[key] = best;
    }
    return _nearPal[key];
}
// Three-step ramp around a colour: the next lighter and darker neighbours in the same palette family
function rampAround(hex) {
    const mid = nearestPal(hex, ['ink', 'w']), i = PAL_NAMES.indexOf(mid), fam = mid[0];
    const hi = PAL_NAMES[i - 1] && PAL_NAMES[i - 1][0] === fam ? PAL_NAMES[i - 1] : (fam === 's' ? 'w' : mid);
    const lo = PAL_NAMES[i + 1] && PAL_NAMES[i + 1][0] === fam ? PAL_NAMES[i + 1] : 'ink';
    return [hi, mid, lo];
}

// A small pixel canvas. Coordinates are in pixels from (ox, oy); shapes can be moved, turned and mirrored.
class Px {
    constructor(w, h, ox = 0, oy = 0) {
        this.w = w; this.h = h; this.ox = ox; this.oy = oy;
        this.buf = new Uint8Array(w * h);
        this.m = [1, 0, 0, 1, 0, 0]; this.stack = [];
    }
    save() { this.stack.push(this.m.slice()); return this; }
    restore() { this.m = this.stack.pop(); return this; }
    move(x, y) { const m = this.m; m[4] += m[0] * x + m[2] * y; m[5] += m[1] * x + m[3] * y; return this; }
    turn(a) { const [x, y, z, w, e, f] = this.m, c = Math.cos(a), s = Math.sin(a); this.m = [x * c + z * s, y * c + w * s, z * c - x * s, w * c - y * s, e, f]; return this; }
    scale(sx, sy = sx) { const m = this.m; m[0] *= sx; m[1] *= sx; m[2] *= sy; m[3] *= sy; return this; }
    // Do something at a moved/turned position
    at(x, y, a, fn) { this.save().move(x, y); if (a) this.turn(a); fn(this); return this.restore(); }
    pt(x, y) { const m = this.m; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }

    put(x, y, c) {
        x += this.ox; y += this.oy;
        if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.buf[y * this.w + x] = c ? PAL_INDEX[c] : 0;
    }
    get(x, y) { x += this.ox; y += this.oy; return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.buf[y * this.w + x] : 0; }
    static tone(ramp, k) {                                 // k: 1 = facing the light, -1 = facing away
        if (typeof ramp === 'string') return ramp;
        const n = ramp.length;
        if (n === 2) return ramp[k > -0.1 ? 0 : 1];
        if (n === 3) return ramp[k > 0.42 ? 0 : k > -0.36 ? 1 : 2];
        return ramp[k > 0.55 ? 0 : k > 0.02 ? 1 : k > -0.5 ? 2 : 3];
    }
    scan(x0, y0, x1, y1, fn) {
        for (let y = Math.max(-this.oy, Math.floor(y0)); y <= Math.min(this.h - this.oy - 1, Math.ceil(y1)); y++)
            for (let x = Math.max(-this.ox, Math.floor(x0)); x <= Math.min(this.w - this.ox - 1, Math.ceil(x1)); x++) {
                const c = fn(x + 0.5, y + 0.5, x, y);
                if (c) this.put(x, y, c);
            }
        return this;
    }
    dot(x, y, c) { const [a, b] = this.pt(x + 0.5, y + 0.5); this.put(Math.floor(a), Math.floor(b), c); return this; }
    dots(c, ...xy) { for (let i = 0; i < xy.length; i += 2) this.dot(xy[i], xy[i + 1], c); return this; }
    // Shaded ellipse. clip: [y0, y1] keeps only those rows (unturned shapes)
    ball(x, y, rx, ry, ramp, rot = 0, clip = null) {
        const m = this.m, [X, Y] = this.pt(x, y), a = Math.atan2(m[1], m[0]) + rot * Math.sign(m[0] * m[3] - m[1] * m[2] || 1), k = Math.hypot(m[0], m[1]);
        rx *= k; ry *= Math.hypot(m[2], m[3]);
        const c = Math.cos(a), s = Math.sin(a), R = Math.max(rx, ry), y0 = clip ? this.pt(0, clip[0])[1] : -999, y1 = clip ? this.pt(0, clip[1])[1] : 999;
        return this.scan(X - R, Y - R, X + R, Y + R, (px, py) => {
            if (py < y0 || py > y1) return null;
            const dx = px - X, dy = py - Y, u = (dx * c + dy * s) / rx, v = (dy * c - dx * s) / ry;
            return u * u + v * v <= 1 ? Px.tone(ramp, -(dx / rx) * 0.62 - (dy / ry) * 0.78) : null;
        });
    }
    // Rounded limb through points [x, y, radius]
    limb(ramp, ...pts) {
        const k = Math.hypot(this.m[0], this.m[1]);
        const P = pts.map(([x, y, r = 1.5]) => [...this.pt(x, y), r * k]), xs = P.map(p => p[0]), ys = P.map(p => p[1]), R = Math.max(...P.map(p => p[2])) + 1;
        return this.scan(Math.min(...xs) - R, Math.min(...ys) - R, Math.max(...xs) + R, Math.max(...ys) + R, (px, py) => {
            let best = 1.0001, nx = 0, ny = 0;
            for (let i = 0; i < Math.max(1, P.length - 1); i++) {
                const [ax, ay, ar] = P[i], [bx, by, br] = P[i + 1] || P[i], vx = bx - ax, vy = by - ay, L = vx * vx + vy * vy;
                const t = L ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / L)) : 0, r = ar + (br - ar) * t, dx = px - ax - vx * t, dy = py - ay - vy * t, d = Math.hypot(dx, dy) / r;
                if (d < best) { best = d; nx = dx / r; ny = dy / r; }
            }
            return best <= 1 ? Px.tone(ramp, -nx * 0.62 - ny * 0.78) : null;
        });
    }
    // Filled polygon; with a ramp, top-left edges are lit and bottom-right edges are shaded
    poly(ramp, ...pts) {
        const P = pts.map(([x, y]) => this.pt(x, y)), xs = P.map(p => p[0]), ys = P.map(p => p[1]);
        const inside = (x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
        const flat = typeof ramp === 'string';
        return this.scan(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (x, y) => {
            if (!inside(x, y)) return null;
            if (flat) return ramp;
            if (!inside(x + 1, y) || !inside(x, y + 1)) return ramp[ramp.length - 1];
            if (!inside(x - 1, y) || !inside(x, y - 1)) return ramp[0];
            return ramp[ramp.length > 3 && !inside(x + 3, y + 3) ? 2 : 1];
        });
    }
    rect(ramp, x, y, w, h) { return this.poly(ramp, [x, y], [x + w, y], [x + w, y + h], [x, y + h]); }
    line(c, x0, y0, x1, y1, width = 1) {
        if (width > 1) return this.limb(c, [x0, y0, width / 2], [x1, y1, width / 2]);
        const [a, b] = this.pt(x0, y0), [d, e] = this.pt(x1, y1), n = Math.max(1, Math.ceil(Math.max(Math.abs(d - a), Math.abs(e - b))));
        for (let i = 0; i <= n; i++) this.put(Math.floor(a + (d - a) * i / n), Math.floor(b + (e - b) * i / n), c);
        return this;
    }
    // Checkerboard fill for glows and shadows
    haze(c, x, y, rx, ry, phase = 0, step = 2) {
        const [X, Y] = this.pt(x, y);
        return this.scan(X - rx, Y - ry, X + rx, Y + ry, (px, py, ix, iy) => (((ix + iy * (step === 2 ? 1 : 2) + phase) % step + step) % step === 0) && ((px - X) / rx) ** 2 + ((py - Y) / ry) ** 2 <= 1 && !this.get(ix, iy) ? c : null);
    }
    // Draw a separate part: where it covers older pixels it gets a dark edge, so shapes stay readable
    part(fn, edge = 'ink') {
        const under = this.buf, over = new Uint8Array(under.length), { w, h } = this;
        this.buf = over; fn(this); this.buf = under;
        const e = PAL_INDEX[edge];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const i = y * w + x;
            if (over[i]) continue;
            if (under[i] && ((x && over[i - 1]) || (x < w - 1 && over[i + 1]) || (y && over[i - w]) || (y < h - 1 && over[i + w]))) under[i] = e;
        }
        for (let i = 0; i < over.length; i++) if (over[i]) under[i] = over[i];
        return this;
    }
    outline(edge = 'ink') {
        const { w, h, buf } = this, src = buf.slice(), e = PAL_INDEX[edge];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const i = y * w + x;
            if (!src[i] && ((x && src[i - 1]) || (x < w - 1 && src[i + 1]) || (y && src[i - w]) || (y < h - 1 && src[i + w]))) buf[i] = e;
        }
        return this;
    }
    // Rows of letters; key maps a letter to a palette name
    map(x, y, rows, key) { rows.forEach((row, j) => [...row].forEach((ch, i) => { if (key[ch]) this.dot(x + i, y + j, key[ch]); })); return this; }
    recolor(fn) { for (let i = 0; i < this.buf.length; i++) if (this.buf[i]) { const c = fn(PAL_NAMES[this.buf[i] - 1], i % this.w, (i / this.w) | 0); this.buf[i] = c ? PAL_INDEX[c] : 0; } return this; }
    stampOver(other, dx, dy) { for (let y = 0; y < other.h; y++) for (let x = 0; x < other.w; x++) { const c = other.buf[y * other.w + x]; if (c) this.put(x + dx, y + dy, PAL_NAMES[c - 1]); } return this; }
    canvas() {
        const c = document.createElement('canvas'); c.width = this.w; c.height = this.h;
        const g = c.getContext('2d'), im = g.createImageData(this.w, this.h);
        for (let i = 0; i < this.buf.length; i++) if (this.buf[i]) { const [r, G, b] = PAL_RGB[this.buf[i] - 1]; im.data.set([r, G, b, 255], i * 4); }
        g.putImageData(im, 0, 0);
        return c;
    }
}

// Finished frames are kept and reused; the least recently drawn are dropped first
class FrameStore {
    static get(key, make, limit = 900) {
        const s = FrameStore.store || (FrameStore.store = new Map());
        let v = s.get(key);
        if (v === undefined) { v = make(); if (s.size >= limit) s.delete(s.keys().next().value); } else s.delete(key);
        s.set(key, v);
        return v;
    }
}

function blitPixels(ctx, img, x, y, w, h) { const old = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false; ctx.drawImage(img, x, y, w, h); ctx.imageSmoothingEnabled = old; }

// =========================================================================
// HERO: drawn from the chosen looks and the nine gear slots, in three views (down, up, side), one frame at a time
// =========================================================================
const GEAR_RAMPS = {
    Plains:    { metal: ['w', 's1', 's2'], leather: ['e4', 'e5', 'e6'], cloth: ['d3', 'd4', 'e6'], trim: 'd2', gem: 's1', wood: ['e4', 'e6', 'e7'] },
    Forest:    { metal: ['g1', 'g2', 'g4'], leather: ['e5', 'e6', 'e7'], cloth: ['g2', 'g3', 'g4'], trim: 'g1', gem: 'c2', wood: ['e4', 'e6', 'e7'] },
    Desert:    { metal: ['y1', 'y2', 'y4'], leather: ['e3', 'e4', 'e6'], cloth: ['y2', 'y3', 'y4'], trim: 'd1', gem: 'r2', wood: ['d3', 'e4', 'e6'] },
    Hills:     { metal: ['w', 'b1', 'b3'], leather: ['s2', 's3', 's4'], cloth: ['b2', 'b3', 'b4'], trim: 'w', gem: 'b2', wood: ['s2', 's3', 's4'] },
    Mountains: { metal: ['r2', 's4', 's5'], leather: ['r3', 'r4', 'e8'], cloth: ['r2', 'r3', 'r4'], trim: 'y2', gem: 'y2', wood: ['r3', 'r4', 'e8'] }
};

// Weapons, shields and quivers, drawn pointing up with the grip at (0, 0). Also used to paint their icons.
class GearArt {
    static id(item) {
        if (!item) return '';
        if (item.isGoodmanKnife) return 'goodman_knife';
        const raw = String(item.templateId || item.canonicalTemplateId || item.catalogId || item.id || '').toLowerCase();
        return (typeof LEGACY_TEMPLATE_ID_ALIASES !== 'undefined' && LEGACY_TEMPLATE_ID_ALIASES[raw]) || raw;
    }
    static ramps(item) {
        const region = (item && item.region) || ['Plains', 'Forest', 'Desert', 'Hills', 'Mountains'][Math.max(0, Math.min(4, ((item && Number(item.tier)) || 1) - 1))];
        return GEAR_RAMPS[region] || GEAR_RAMPS.Plains;
    }
    static style(item) {
        const id = GearArt.id(item);
        if (/bow/.test(id)) return 'shoot';
        if (id === 'hunting_sling') return 'sling';
        if (/staff|wand|tome|relic/.test(id)) return 'cast';
        if (/spear|rapier|dagger|knife/.test(id)) return 'thrust';
        if (!id || id === 'fists') return 'punch';
        return 'swing';
    }
    static weapon(p, id, r) {
        const { metal: M, wood: W, trim: T, gem: G } = r, blade = (w, len, tip = 2) => p.poly(M, [-w / 2, -2], [-w / 2, -len + tip], [0, -len], [w / 2, -len + tip], [w / 2, -2]);
        const grip = (len = 3) => p.line(W[1], 0, -1, 0, len - 1), guard = (w, c = T) => p.line(c, -w, -2, w, -2);
        const pole = (top, bottom) => p.line(W[0], -0.5, -top, -0.5, bottom).line(W[2], 0.5, -top, 0.5, bottom);
        switch (id) {
            case 'fists': return;
            case 'goodman_knife': blade(3, 9, 3); p.line('w', -1, -7, -1, -3); grip(); guard(1, 'y2'); return;
            case 'dagger': blade(3, 9, 3); grip(); guard(2); return;
            case 'spell_dagger': p.limb(M, [0, -2, 1.4], [1, -4, 1.4], [-1, -7, 1.3], [0.5, -10, 0.7]); grip(); guard(2); p.dot(0, -2, G); return;
            case 'rapier': p.line(M[0], 0, -14, 0, -2).line(M[1], 1, -11, 1, -2); grip(); p.ball(0.5, -1, 3, 1.6, [T, T, M[2]]); return;
            case 'scimitar': p.poly(M, [-1, -2], [-1.5, -7], [0, -11], [4, -14], [3, -9], [2, -5], [2, -2]); grip(); guard(2); return;
            case 'longsword': blade(4, 18, 3); p.line(M[2], 0, -14, 0, -3); grip(5); guard(4); p.dot(0, 4, G); return;
            case 'twinblade': p.poly(M, [-1.5, -4], [-1.5, -12], [0, -15], [1.5, -12], [1.5, -4]); p.poly(M, [-1.5, 4], [-1.5, 12], [0, 15], [1.5, 12], [1.5, 4]); p.line(W[1], 0, -3, 0, 3); p.line(T, -2, -4, 2, -4).line(T, -2, 4, 2, 4); return;
            case 'hammer': pole(9, 3); p.rect(M, -4, -13, 8, 5); return;
            case 'war_hammer': pole(13, 6); p.rect(M, -6, -19, 12, 7); p.rect(T, -1, -19, 2, 7); return;
            case 'axe': pole(12, 3); p.poly(M, [1, -12], [5, -13], [6, -9], [5, -5], [1, -7]); return;
            case 'great_axe': pole(18, 6); p.poly(M, [1, -17], [6, -19], [8, -13], [6, -8], [1, -11]); p.poly(M, [-1, -17], [-6, -19], [-8, -13], [-6, -8], [-1, -11]); return;
            case 'spear': pole(15, 9); p.poly(M, [-2, -15], [0, -21], [2, -15], [0, -13]); p.line(T, -1, -13, 1, -13); return;
            case 'runed_glaive': pole(12, 9); p.poly(M, [-2, -11], [-2, -17], [1, -22], [4, -20], [3, -14], [2, -11]); p.dots(G, 0, -14, 0, -17); return;
            case 'hunting_sling': p.limb(W, [0, 2, 1], [0, -2, 1]); p.line(W[1], -1, -3, -3, -8).line(W[1], 1, -3, 3, -8); p.line('d2', -3, -8, 3, -8); return;
            case 'composite_bow': case 'great_bow': case 'arcane_bow': {
                const h = id === 'great_bow' ? 12 : 9, c = id === 'arcane_bow' ? [G, 'p2', 'p3'] : W;
                p.limb(c, [-2, -h, 0.8], [2, -h * 0.55, 1.2], [3, 0, 1.4], [2, h * 0.55, 1.2], [-2, h, 0.8]);
                p.line('w', -2, -h, -2, h); p.dot(3, 0, T); if (id !== 'composite_bow') p.dots(id === 'arcane_bow' ? 'c1' : M[1], 1, -h + 3, 1, h - 4);
                return;
            }
            case 'staff': pole(12, 8); p.ball(0, -14, 2.6, 2.6, ['w', G, 'p3']); p.dots(T, -3, -12, 2, -12); return;
            case 'mystic_wand': p.line(W[1], 0, -7, 0, 2); p.ball(0, -9, 2, 2, ['w', G, 'p2']); return;
            case 'great_staff': pole(16, 9); p.limb(W, [-4, -20, 1], [-3, -16, 1.2], [0, -15, 1.3], [3, -16, 1.2], [4, -20, 1]); p.ball(0, -19, 2.6, 2.6, ['w', G, 'c3']); return;
            case 'archmage_staff': pole(16, 9); p.poly([T, 'y3', 'y4'], [0, -25], [2, -21], [6, -20], [2, -17], [0, -13], [-2, -17], [-6, -20], [-2, -21]); p.ball(0, -19, 2, 2, ['w', 'p1', 'p2']); return;
            case 'relic_sword': p.poly([M[0], G, 'p3'], [-1.5, -2], [-2, -11], [0, -15], [2, -11], [1.5, -2]); p.line('w', 0, -12, 0, -4); grip(); guard(3); p.dot(0, -2, 'w'); return;
            case 'tome': p.rect(['r2', 'p3', 'p4'], -4, -8, 9, 9); p.rect('w', -3, 0, 8, 1); p.line(T, -3, -8, -3, 0); p.ball(1, -4, 2, 2, [T, G, T]); return;
            default: blade(3, 12, 3); p.line(M[2], 0, -9, 0, -3); grip(); guard(2);
        }
    }
    static shield(p, id, r) {
        const { metal: M, wood: W, trim: T, gem: G } = r;
        const kite = (w, h) => p.poly(M, [-w, -h], [w, -h], [w, 1], [0, h], [-w, 1]);
        if (id === 'targe_shield') { p.ball(0, 0, 5, 5, W); p.ball(0, 0, 1.6, 1.6, M); p.dots(T, -3, -3, 2, -3, -3, 2, 2, 2); }
        else if (id === 'spellguard_buckler') { p.ball(0, 0, 4.4, 4.4, ['p1', 'p2', 'p4']); p.ball(0, 0, 2, 2, ['w', G, G]); }
        else if (id === 'kite_shield') { kite(4.5, 6.5); p.line(T, 0, -5, 0, 5).line(T, -4, -2, 3, -2); }
        else if (id === 'runic_kiteshield') { kite(4.5, 6.5); p.poly('p3', [-2.5, -4], [2.5, -4], [2.5, 1], [0, 4], [-2.5, 1]); p.dots('c1', -1, -3, 0, -2, -1, -1, 0, 0, -1, 1); }
        else if (id === 'tower_shield') { p.rect(M, -5, -8, 10, 15); p.rect(W, -3, -6, 6, 11); p.rect(T, -1, -6, 2, 11); }
        else if (id === 'aegis_tower_shield') { p.rect(['p1', 'p2', 'p4'], -5, -8, 10, 15); p.poly(M, [0, -6], [3, -1], [0, 4], [-3, -1]); p.ball(0, -1, 1.2, 1.2, ['w', G, G]); }
        else { p.ball(0, 0, 4.4, 4.4, M); p.ball(0, 0, 1.6, 1.6, [T, T, M[2]]); }
    }
    static quiver(p, id, r) {
        const tip = id === 'bodkin_arrows' ? r.metal[1] : 'w';
        for (const x of [-2, 0, 2]) { p.line('d2', x, -8, x, -4); p.dots(tip, x, -9, x, -8); p.dot(x - 1, -8, r.gem); }
        p.poly(r.leather, [-3, -5], [3, -5], [2.4, 6], [-2.4, 6]); p.line(r.trim, -3, -4, 2, -4);
    }
}

const BUILD_ACCENT = (id) => /brawler|warlord|titan|vanguard/.test(id) ? 'r2' : /windrunner|stalker/.test(id) ? 'g2' : /archmage|sage|arcane|enchanted|mystic_leg/.test(id) ? 'p2' : /skirmisher/.test(id) ? 'y3' : /inquisitor/.test(id) ? 'b2' : /spellweaver|spellsword|mystic_boots/.test(id) ? 'c2' : null;

class HeroSprite {
    // --- movement: what each frame of each action does to the body ---
    // lean/x/bob in pixels; near/far arm angles (0 = down, + = forward); weapon angle in degrees from straight up
    static pose(anim, f, style) {
        const P = { x: 0, bob: 0, legs: [0, 0], lift: [0, 0], near: 0.8, far: 0.4, wa: 48, fall: 0, blink: false, fx: null, draw: 0, wing: f % 4 };
        const armed = style !== 'punch', set = (o) => Object.assign(P, o);
        if (anim === 'idle') return set({ bob: f % 4 >= 2 ? 1 : 0, blink: f === 7 });
        if (anim === 'walk') return set([{ legs: [3, -3], near: armed ? 0.55 : -0.5, far: 0.8, wa: 52 }, { legs: [1, -1], lift: [0, 1], bob: -1, near: armed ? 0.7 : 0.1, far: 0.3, wa: 48 }, { legs: [-3, 3], near: 0.95, far: -0.4, wa: 42 }, { legs: [-1, 1], lift: [1, 0], bob: -1, near: armed ? 0.8 : 0.4, far: 0.2, wa: 48 }][f % 4]);
        if (anim === 'fly') return set({ legs: [-3, -4], lift: [1, 2], bob: [0, -1, -2, -1][f % 4], near: 0.9, far: 0.9, wa: 40 });
        if (anim === 'cheer') return set({ near: 2.7, wa: f % 2 ? 8 : -8, bob: f % 2 ? -2 : 0, far: 0.6 });
        if (anim === 'hit') return set(f ? { x: -2, near: -0.3, far: -0.4, wa: -10, legs: [2, -2], blink: true } : { x: -3, bob: 1, near: -0.6, far: -0.8, wa: -30, legs: [3, -2], blink: true });
        if (anim === 'dodge') return set([{ x: -4, bob: 2, legs: [3, -3] }, { x: -8, bob: -2, lift: [1, 2], legs: [2, -2] }, { x: -4, bob: 1, legs: [2, -2] }][Math.min(2, f)]);
        if (anim === 'block') return set({ x: -1, bob: 1, far: 1.5, near: -0.2, wa: 10, legs: [2, -2] });
        if (anim === 'death') return set([{ x: -2, bob: 1, blink: true, wa: 60 }, { x: -2, bob: 3, blink: true, near: 0.2, wa: 90, legs: [2, -3] }, { fall: 0.8, blink: true, near: 0.9, wa: 100 }, { fall: 1.45, blink: true, near: 0.4, wa: 160 }, { fall: 1.57, blink: true, near: 0.2, wa: 175 }][Math.min(4, f)]);
        // attacks, six frames each: wind-up, wind-up, strike, follow through, follow through, recover
        if (style === 'shoot') return set([{ near: 1.2, far: 1.5, draw: 1 }, { near: 1.1, far: 1.55, draw: 3, x: -1 }, { near: 1.0, far: 1.57, draw: 5, x: -1 }, { near: 1.2, far: 1.57, draw: 0, x: -2, fx: 'loose' }, { near: 0.9, far: 1.5, draw: 0, x: -1, fx: 'loose2' }, { near: 0.6, far: 1.1, draw: 0 }][f]);
        if (style === 'sling') return set([{ near: 2.4, wa: -40 }, { near: 3.0, wa: 60 }, { near: 3.4, wa: -120 }, { near: 1.6, wa: 90, x: 2, fx: 'stone' }, { near: 1.2, wa: 120, x: 2, fx: 'stone2' }, { near: 0.6, wa: 40 }][f]);
        if (style === 'cast') return set([{ near: 1.6, wa: 0, bob: 1 }, { near: 2.3, wa: -10, bob: -1, fx: 'charge' }, { near: 2.5, wa: -5, bob: -1, fx: 'charge2' }, { near: 1.5, wa: 45, x: 2, fx: 'bolt' }, { near: 1.4, wa: 50, x: 2, fx: 'bolt2' }, { near: 0.8, wa: 30 }][f]);
        if (style === 'thrust') return set([{ near: -0.5, wa: 80, x: -1, legs: [1, -1] }, { near: -0.9, wa: 85, x: -2, legs: [1, -1] }, { near: 1.55, wa: 90, x: 5, legs: [4, -4], fx: 'jab' }, { near: 1.5, wa: 90, x: 5, legs: [4, -4] }, { near: 1.0, wa: 80, x: 3, legs: [2, -2] }, { near: 0.6, wa: 45, x: 1 }][f]);
        if (style === 'punch') return set([{ near: -0.8, x: -1 }, { near: -1.2, x: -2, legs: [1, -1] }, { near: 1.6, x: 5, legs: [4, -4], fx: 'jab' }, { near: 1.5, x: 5, legs: [4, -4] }, { near: 0.9, far: 1.4, x: 3, legs: [2, -2] }, { near: 0.5, x: 1 }][f]);
        return set([{ near: 2.6, wa: -30, x: -1, legs: [1, -1] }, { near: 3.1, wa: -70, x: -2, bob: -1, legs: [1, -1] }, { near: 1.7, wa: 80, x: 4, legs: [4, -4], fx: 'swing' }, { near: 1.0, wa: 125, x: 5, bob: 1, legs: [4, -4], fx: 'swing2' }, { near: 0.8, wa: 135, x: 4, bob: 1, legs: [3, -3] }, { near: 0.5, wa: 60, x: 1 }][f]);
    }

    static kit(player) {
        const gear = HeroBattlerRenderer.getGearSlots(player), A = HeroBattlerRenderer.resolveAppearance(player);
        const skin = [nearestPal(A.skin, ['ink', 'w']), nearestPal(A.skinShade, ['ink'])];
        if (skin[0] === skin[1]) skin[1] = rampAround(A.skin)[2];
        const hairMid = nearestPal(A.hair, ['ink', 'w']);
        let hairHi = nearestPal(A.hairHighlight, ['ink']);
        if (hairHi === hairMid) hairHi = rampAround(A.hair)[0];
        return { gear, A, skin, hair: [hairHi, hairMid, rampAround(A.hair)[2]], style: A.hairStyle, shirt: rampAround(A.shirt), pants: [nearestPal(A.bottom, ['ink']), nearestPal(A.bottomShade, [])], shoe: rampAround(A.shoe), buckle: nearestPal(A.buckle), wings: !!(player && player.canFly) };
    }
    static signature(player) {
        const g = HeroBattlerRenderer.getGearSlots(player), a = (player && player.appearance) || {};
        return Object.values(g).map(i => i ? GearArt.id(i) + ':' + (i.region || i.tier || '') : '').join('|') + '#' + Object.values(a).join(',') + (player && player.canFly ? '#w' : '');
    }

    static hair(p, k, view, back) {
        const H = k.hair, s = k.style, B = (x, y, rx, ry, clip) => p.ball(x, y, rx, ry, H, 0, clip), side = view === 'side';
        if (s === 'bald') return;
        if (back) {                                        // behind the body
            if (view === 'up') return;
            if (s === 'long_straight') p.rect(H, side ? -6 : -7, -20, side ? 7 : 14, 11);
            if (s === 'ponytail') side ? p.limb(H, [-5, -20, 2.4], [-9, -17, 2.4], [-9, -11, 1.4]) : p.limb(H, [4, -21, 2], [8, -18, 2], [8, -12, 1.2]);
            if (s === 'twin_tails') for (const d of side ? [-1] : [-1, 1]) p.limb(H, [d * 5, -20, 1.6], [d * 8.5, -17, 2.2], [d * 8.5, -10, 1.2]);
            if (s === 'curly_afro') B(side ? -1 : 0, -19, 8.6, 7.8);
            if (s === 'bob_cut') p.rect(H, side ? -7 : -7.5, -20, side ? 8 : 15, 7);
            return;
        }
        const crown = (y1) => B(side ? -0.6 : 0, -18, 6.8, 6.6, [-99, y1]);
        if (view === 'up') {
            if (s === 'mohawk') { p.rect(H, -1.5, -26, 3, 13); return; }
            crown(s === 'long_straight' ? -14 : -13.5);
            if (s === 'long_straight') p.rect(H, -6.5, -17, 13, 10);
            if (s === 'bob_cut') p.rect(H, -7, -18, 14, 5);
            if (s === 'curly_afro') B(0, -19, 8.6, 7.8);
            if (s === 'ponytail') p.part(q => q.limb(H, [0, -19, 1.6], [0, -14, 2.6], [0, -7, 1.2]));
            if (s === 'braid') p.part(q => { for (let i = 0; i < 4; i++) q.ball(0, -14 + i * 2.6, 2 - i * 0.25, 1.6, H); });
            if (s === 'twin_tails') for (const d of [-1, 1]) p.part(q => q.limb(H, [d * 5, -19, 1.6], [d * 8, -16, 2.2], [d * 8, -9, 1.2]));
            if (s === 'short_spiky') p.poly(H, [-6, -21], [-5, -26], [-2, -23], [0, -27], [2, -23], [5, -26], [6, -21]);
            return;
        }
        if (s === 'mohawk') { p.poly(H, [side ? -5 : -1.5, -20], [side ? -5 : -1.5, -26], [side ? 3 : 1.5, -26], [side ? 4 : 1.5, -20]); return; }
        if (s === 'curly_afro') { B(side ? -1 : 0, -21, 8, 5.4, [-99, -18.6]); if (side) p.rect(H, -8, -20, 6, 6); return; }
        crown(-19);
        if (side) {
            p.rect(H, -7, -20, 5, s === 'bob_cut' || s === 'long_straight' ? 7 : 4);
            p.dots(H[1], 4, -20, 3, -19, -2, -17);
        } else {
            p.dots(H[1], -6, -19, 5, -19, -6, -18, 5, -18);
            if (s === 'parted') p.dots(H[1], -5, -19, -4, -19, -3, -19, 4, -19).line(H[2], 1, -23, 2, -20);
            else if (s === 'bob_cut' || s === 'long_straight') { p.rect(H, -7, -20, 2, s === 'bob_cut' ? 7 : 10); p.rect(H, 5, -20, 2, s === 'bob_cut' ? 7 : 10); p.dots(H[1], -4, -19, -3, -19, -1, -19, 0, -19, 2, -19, 3, -19); }
            else p.dots(H[1], -4, -19, -1, -19, 0, -19, 3, -19);
        }
        if (s === 'short_spiky') p.poly(H, [-6, -21], [-6, -26], [-3, -23.5], [-1, -27], [1, -23.5], [5, -26], [5, -21]);
        if (s === 'braid') p.part(q => { for (let i = 0; i < 4; i++) q.ball((side ? -5 : 6) - (side ? i * 0.4 : 0), -15 + i * 2.5, 1.9 - i * 0.2, 1.5, H); });
    }

    static headgear(p, k, view) {
        const it = k.gear.head, id = GearArt.id(it), r = GearArt.ramps(it), M = r.metal, L = r.leather, C = r.cloth, ac = BUILD_ACCENT(id) || r.trim, side = view === 'side', up = view === 'up';
        const dome = (ramp, y1, rx = 6.8, ry = 6.8) => p.ball(side ? -0.3 : 0, -18, rx, ry, ramp, 0, [-99, y1]);
        const slit = () => { if (up) return; side ? p.line('ink', 1, -17, 6, -17) : p.line('ink', -4, -17, 3, -17); };
        const face = (ramp) => p.rect(ramp, side ? -6 : -6, -19, 12, 7);
        const gem = (c = ac) => { if (!up) p.dots(c, side ? 4 : -1, -20, side ? 5 : 0, -20); };
        const horn = (d, c = ['w', 'd1', 'd3']) => p.limb(c, [d * 6, -20, 1.6], [d * 9, -22, 1.3], [d * 9, -26, 0.7]);
        if (/warlord_helm/.test(id)) { if (!side) horn(-1); horn(side ? -0.4 : 1); face(M); dome(M, -18); slit(); p.line(ac, side ? -5 : -1, -25, side ? 3 : 0, -25); if (!up) p.line(M[2], side ? 3 : -0.5, -16, side ? 3 : -0.5, -13); }
        else if (/inquisitor_helm/.test(id)) { face(M); dome(M, -18); if (!up) { slit(); p.line(ac, side ? 3 : -1, -23, side ? 3 : -1, -13).line(ac, side ? 3 : 0, -23, side ? 3 : 0, -13); slit(); p.dots('b1', side ? 4 : -3, -17, side ? 4 : 2, -17); } }
        else if (/knight_helm/.test(id)) { face(M); dome(M, -18); slit(); p.line(r.trim, side ? -6 : -6, -19, 5, -19); if (!up) p.dots(M[2], side ? 4 : -2, -15, side ? 4 : 1, -15, side ? 2 : -2, -13, side ? 2 : 1, -13); }
        else if (/skirmisher_helm/.test(id)) { p.part(q => side ? q.limb([ac, ac, 'y4'], [2, -25, 1.4], [-4, -26, 1.8], [-8, -21, 1.2]) : q.limb([ac, ac, 'y4'], [0, -24, 1.4], [0, -27, 2])); dome(M, -19); p.rect(M, side ? -6 : -7, -20, side ? 4 : 2, 6); if (!side) p.rect(M, 5, -20, 2, 6); p.line(M[2], -6, -20, 5, -20); }
        else if (/windrunner_hood/.test(id)) { p.part(q => q.limb(['w', ac, 'g4'], [side ? -3 : 4, -23, 1], [side ? -8 : 8, -28, 1.2])); dome(C, up ? -12 : -18.5, 7.4, 7.6); if (!up) { p.rect(C, -7.4, -19, side ? 5 : 2, 7); if (!side) p.rect(C, 5.4, -19, 2, 7); } p.dot(side ? 3 : -1, -24, ac); }
        else if (/sage_circlet/.test(id)) { p.poly([M[0], ac, 'p3'], [-6, -20], [-7, -27], [-3, -23], [0, -29], [3, -23], [7, -27], [6, -20]); p.line(M[1], -6, -20, 5, -20); gem('w'); }
        else if (/spellweaver_crown/.test(id)) { p.line(M[1], -6, -20, 5, -20).line(M[2], -6, -19, side ? -2 : -5, -19); for (const d of side ? [-0.6] : [-1, 1]) p.poly(['w', ac, 'c3'], [d * 5, -20], [d * 10, -26], [d * 6.5, -25], [d * 4, -23]); gem(ac); if (!up) p.dots('w', side ? 4 : -1, -21); }
        else {
            const region = (it && it.region) || 'Plains';
            if (region === 'Forest') { dome(C, up ? -12 : -18.5, 7.4, 7.6); if (!up) { p.rect(C, -7.4, -19, side ? 5 : 2, 7); if (!side) p.rect(C, 5.4, -19, 2, 7); } }
            else if (region === 'Desert') { p.ball(0, -21, 7.4, 4.6, ['w', 'd1', 'd3']); p.line('d3', -5, -22, 4, -20); gem('r2'); }
            else if (region === 'Mountains') { horn(side ? -0.4 : 1); if (!side) horn(-1); dome(M, -18.5); p.line(r.trim, -6, -19, 5, -19); }
            else { dome(region === 'Hills' ? M : L, -18.5, 6.8, 6.4); p.line(region === 'Hills' ? M[2] : L[2], -7, -19, side ? 7 : 6, -19); }
        }
    }

    // One finished frame, feet at (OX, OY)
    static W = 72; static H = 60; static OX = 32; static OY = 50;
    static paint(player, view, anim, f, light = null) {
        const k = HeroSprite.kit(player), g = k.gear, mh = g.mainHand, oh = g.offHand, style = GearArt.style(mh);
        const P = HeroSprite.pose(anim, f, style), p = new Px(HeroSprite.W, HeroSprite.H, HeroSprite.OX, HeroSprite.OY), side = view === 'side', up = view === 'up';
        const wid = GearArt.id(mh), wr = GearArt.ramps(mh), isArrows = !!oh && HeroBattlerRenderer.isItemArrows(oh), isShield = !!oh && HeroBattlerRenderer.isItemShield(oh);
        p.move(P.x, 0);
        if (P.fall) p.move(8 * P.fall / 1.57, -4 * P.fall / 1.57).turn(-P.fall);
        const top = P.bob, cr = g.chest ? GearArt.ramps(g.chest) : null, cid = GearArt.id(g.chest);
        const robe = /archmage_robe|spellsword/.test(cid), plate = /citadel|titan|inquisitor_plate|skirmisher_cui/.test(cid);
        const torso = !g.chest ? k.shirt : robe ? cr.cloth : plate ? cr.metal : cr.leather, sleeve = !g.chest ? k.shirt : plate ? cr.metal : robe ? cr.cloth : k.shirt;
        const legRamp = g.legs ? (/plate_cuisses|vanguard|inquisitor_greaves|skirmisher_tass/.test(GearArt.id(g.legs)) ? GearArt.ramps(g.legs).metal : GearArt.ramps(g.legs).cloth) : [k.pants[0], k.pants[0], k.pants[1]];
        const footRamp = g.feet ? (/iron_greaves|brawler|inquisitor|skirmisher/.test(GearArt.id(g.feet)) ? GearArt.ramps(g.feet).metal : GearArt.ramps(g.feet).leather) : k.shoe;
        const lit = (slot, fn) => p.part(fn, light === slot ? 'y2' : 'ink');

        const wings = () => { const up2 = [-9, -4, 3, -3][P.wing], fl = anim === 'fly' ? 1 : 0.45; for (const d of side ? [-1] : [-1, 1]) lit('wings', q => { q.poly(['w', 'y1', 'd2'], [d * 2, -11 + top], [d * 10, -16 + top + up2 * fl], [d * 19, -13 + top + up2 * fl * 1.4], [d * 15, -7 + top + up2 * fl], [d * 9, -5 + top], [d * 3, -6 + top]); q.line('d2', d * 6, -9 + top, d * 14, -11 + top + up2 * fl); }); };
        const cloak = () => {
            if (!g.back) return;
            const r = GearArt.ramps(g.back), id = GearArt.id(g.back), C = /fortress/.test(id) ? r.metal : r.cloth, ac = BUILD_ACCENT(id) || r.trim, sway = [0, 1, 2, 1][f % 4] * (anim === 'walk' || anim === 'fly' ? 1 : 0.5);
            lit('cloak', q => {
                if (side) { q.poly(C, [1, -14 + top], [-5, -13 + top], [-8 - sway * 1.5, -2], [-1, -1.5]); q.line(ac, -8 - sway * 1.5, -3, -2, -2); }
                else { q.poly(C, [-5, -14 + top], [5, -14 + top], [8, -2 + (f % 2)], [3, -1], [-3, -1], [-8 , -2 + ((f + 1) % 2)]); if (up) { q.line(ac, -7, -3, 6, -3); q.line(C[2], -2, -10 + top, -3, -4).line(C[2], 2, -10 + top, 3, -4); } }
            });
        };
        const quiver = () => { if (isArrows) lit('offHand', q => q.at(side ? -5 : up ? 3 : 5, -13 + top, side ? -0.35 : 0.35, z => GearArt.quiver(z, GearArt.id(oh), GearArt.ramps(oh)))); };
        const legs = () => {
            for (const i of side ? [1, 0] : [0, 1]) {
                const dx = side ? P.legs[i] : 0, lift = P.lift[i] + (!side && anim === 'walk' && [f % 4 === 1, f % 4 === 3][i] ? 2 : 0), hx = side ? (i ? 0.5 : -0.5) : (i ? 2 : -2);
                lit('trousers', q => q.limb(legRamp, [hx, -6 + top * 0.5, 1.9], [hx + dx * 0.9, -2.5 - lift, 1.7]));
                lit('boots', q => { const x = hx + dx; q.rect(footRamp, x - 2, -3 - lift, side ? 5 : 4, 3); if (g.feet && BUILD_ACCENT(GearArt.id(g.feet))) q.line(BUILD_ACCENT(GearArt.id(g.feet)), x - 2, -3 - lift, x + 1, -3 - lift); });
            }
        };
        const SH = side ? [0, -12 + top] : [-4.5, -12 + top], FS = side ? [1, -12 + top] : [4.5, -12 + top], len = 6;
        const hand = (S, a, dir) => [S[0] + Math.sin(a) * len * dir, S[1] + Math.cos(a) * len];
        const armAng = side ? P.near : P.near * 0.55, farAng = side ? P.far : P.far * 0.55;
        const nearHand = hand(SH, armAng, side ? 1 : -1), farHand = hand(FS, farAng, 1);
        const arm = (S, H) => p.part(q => { q.limb(sleeve, [...S, 1.9], [(S[0] + H[0]) / 2, (S[1] + H[1]) / 2, 1.6]); q.limb(sleeve, [(S[0] + H[0]) / 2, (S[1] + H[1]) / 2, 1.6], [...H, 1.3]); q.ball(H[0], H[1], 1.6, 1.6, k.skin); });
        const isBow = style === 'shoot';
        const weapon = () => {
            if (!mh || wid === 'fists') return;
            const H = isBow ? farHand : nearHand, ang = (isBow ? (anim === 'attack' ? 0 : 12) : side ? P.wa : -P.wa * (anim === 'walk' ? 0.4 : 1)) * Math.PI / 180;
            lit('mainHand', q => q.at(H[0], H[1], ang, z => { GearArt.weapon(z, wid, wr); if (isBow && P.draw) { z.line('w', -2, -8, -2 - P.draw, 0).line('w', -2 - P.draw, 0, -2, 8).line('d2', -2 - P.draw, 0, 7, 0).dot(8, 0, 's1'); } }));
        };
        const offhand = () => {
            if (!oh || isArrows) return;
            if (isShield) lit('offHand', q => q.at(farHand[0] + (side ? 2 : 1), farHand[1] - 1, 0, z => { if (side) z.scale(0.8, 1); GearArt.shield(z, GearArt.id(oh), GearArt.ramps(oh)); }));
            else lit('offHand', q => q.at(farHand[0], farHand[1], (side ? 50 : 25) * Math.PI / 180, z => GearArt.weapon(z, GearArt.id(oh), GearArt.ramps(oh))));
        };
        const body = () => lit('chest', q => {
            q.poly(torso, [-4, -14 + top], [4, -14 + top], [4.5, -9 + top], [4, -5 + top], [-4, -5 + top], [-4.5, -9 + top]);
            if (robe) { q.poly(cr.cloth, [-4, -7 + top], [4, -7 + top], [5.5, -2], [-5.5, -2]); if (!up) q.line(BUILD_ACCENT(cid) || cr.trim, side ? 2 : -0.5, -13 + top, side ? 3 : -0.5, -3); }
            if (!g.chest && !up) q.dots(k.shirt[0], side ? 2 : -1, -13 + top, side ? 3 : 0, -13 + top);
            if (plate) { q.ball(side ? 0 : -4.5, -12.5 + top, 2.6, 2, cr.metal); if (!side) q.ball(4.5, -12.5 + top, 2.6, 2, cr.metal); if (!up) q.dots(BUILD_ACCENT(cid) || cr.trim, side ? 2 : -1, -11 + top, side ? 2 : 0, -11 + top, side ? 2 : -1, -10 + top, side ? 2 : 0, -10 + top); }
            else if (g.chest && !robe && !up) q.line(BUILD_ACCENT(cid) || cr.trim, -4, -13 + top, 3, -8 + top);
            if (!robe) { q.rect('e8', -4, -7 + top, 8, 2); if (!up) q.dots(k.buckle, side ? 2 : -1, -7 + top, side ? 2 : 0, -7 + top, side ? 2 : -1, -6 + top, side ? 2 : 0, -6 + top); }
        });
        const amulet = () => { if (g.neck && !up) lit('amulet', q => { const x = side ? 2 : -1; q.dots(GearArt.ramps(g.neck).trim, x - 1, -14 + top, x + 2, -14 + top).dots(BUILD_ACCENT(GearArt.id(g.neck)) || GearArt.ramps(g.neck).gem, x, -13 + top, x + 1, -13 + top, x, -12 + top, x + 1, -12 + top); }); };
        const collar = () => { if (g.back && !up) lit('cloak', q => { const r = GearArt.ramps(g.back); q.poly(r.cloth, [-5, -15 + top], [5, -15 + top], [3.5, -12.5 + top], [-3.5, -12.5 + top]); }); };
        const ring = () => { if (g.ring) p.dot(Math.floor(farHand[0]), Math.floor(farHand[1]), light === 'ring' ? 'w' : GearArt.ramps(g.ring).trim); };
        const head = () => {
            const closed = HeroBattlerRenderer.isItemEnclosedHelm(g.head) && !/skirmisher/.test(GearArt.id(g.head));
            p.save().move(anim === 'hit' ? -1 : 0, top);
            lit('head', q => {
                q.ball(0, -18, 6.2, 5.8, [k.skin[0], k.skin[0], k.skin[1]]);
                if (!up && !closed) {
                    const y = -18;
                    if (side) { P.blink ? q.line('ink', 2, y + 1, 4, y + 1) : q.dots('ink', 3, y, 3, y + 1); q.dot(6, y + 1, k.skin[0]); q.dots(k.skin[1], 4, y + 4, 3, y + 4); }
                    else { P.blink ? q.dots('ink', -4, y + 1, -3, y + 1, 2, y + 1, 3, y + 1) : q.dots('ink', -3, y, -3, y + 1, 2, y, 2, y + 1); q.dots(k.skin[1], -1, y + 3, 0, y + 3); }
                    if (player && player.eyesGlow) q.dots('r2', side ? 3 : -3, y, side ? 3 : 2, y);
                } else if (side && !up) q.dot(-1, -17, k.skin[1]);
                const crownlike = !g.head || HeroBattlerRenderer.isItemOpenCrown(g.head);
                if (!closed) crownlike ? HeroSprite.hair(q, k, view, false) : (() => { q.save(); HeroSprite.hair(q, { ...k, style: k.style === 'mohawk' || k.style === 'short_spiky' || k.style === 'curly_afro' ? 'parted' : k.style }, view, false); q.restore(); })();
            });
            if (g.head) lit('head', q => HeroSprite.headgear(q, k, view));
            p.restore();
        };
        const hairBack = () => { if (!(g.head && HeroBattlerRenderer.isItemEnclosedHelm(g.head))) p.part(q => { q.save().move(0, top); HeroSprite.hair(q, k, view, true); q.restore(); }); };

        if (up) {
            offhand(); if (!isBow) weapon(); legs(); arm(SH, nearHand); arm(FS, farHand); if (isBow) weapon(); body(); quiver(); if (k.wings && !P.fall) wings(); cloak(); quiver(); hairBack(); head();
        } else if (side) {
            if (k.wings && !P.fall) wings(); cloak(); quiver(); hairBack(); if (!isShield) offhand(); if (isBow) weapon(); arm(FS, farHand); legs(); body(); amulet(); collar(); head(); if (isShield) offhand(); if (!isBow) weapon(); arm(SH, nearHand); ring();
        } else {
            if (k.wings && !P.fall) wings(); cloak(); quiver(); hairBack(); legs(); if (isBow) { arm(SH, nearHand); } body(); amulet(); collar(); if (!isBow) weapon(); arm(SH, nearHand); arm(FS, farHand); if (isBow) weapon(); offhand(); ring(); head();
        }
        p.outline(light === 'all' ? 'y2' : 'ink');
        HeroSprite.effect(p, P.fx, nearHand, farHand, wr);
        return p;
    }
    static effect(p, fx, nh, fh, r) {
        if (!fx) return;
        const arc = (R, a0, a1, c, w) => { for (let a = a0; a < a1; a += 0.03) for (let i = 0; i < w; i++) { const x = Math.cos(a) * (R - i), y = Math.sin(a) * (R - i); if (!p.get(Math.floor(p.pt(x, y - 11)[0]), Math.floor(p.pt(x, y - 11)[1]))) p.dot(x, y - 11, i ? c : 'w'); } };
        if (fx === 'swing') arc(20, -1.9, 0.1, 'b1', 3);
        if (fx === 'swing2') arc(20, -0.5, 0.75, 'b1', 2);
        if (fx === 'jab') for (const [y, l] of [[-3, 4], [0, 7], [3, 4]]) p.line('w', 17 - l, nh[1] + y, 17, nh[1] + y);
        if (fx === 'loose') p.line('d2', fh[0] + 6, fh[1], fh[0] + 14, fh[1]).dots('w', fh[0] + 15, fh[1], fh[0] + 14, fh[1] - 1, fh[0] + 14, fh[1] + 1);
        if (fx === 'loose2') p.line('w', fh[0] + 12, fh[1], fh[0] + 19, fh[1]);
        if (fx === 'stone' || fx === 'stone2') p.ball(fx === 'stone' ? 14 : 21, -13, 1.8, 1.8, ['s1', 's2', 's3']);
        const G = r.gem === 's1' ? 'b2' : r.gem;
        if (fx === 'charge') p.dots(G, 6, -30, 0, -33, 9, -25).dots('w', 3, -28);
        if (fx === 'charge2') p.dots(G, 7, -33, -2, -31, 10, -28, 4, -35).dots('w', 5, -30, 1, -34);
        if (fx === 'bolt') p.ball(19, -13, 4, 4, ['w', G, G]).dots('w', 13, -13, 12, -15, 12, -11);
        if (fx === 'bolt2') p.ball(23, -13, 3, 3, ['w', 'w', G]).dots(G, 17, -13, 15, -15, 15, -11, 12, -13);
    }

    static FRAMES = { idle: 8, walk: 4, fly: 4, cheer: 2, hit: 2, dodge: 3, block: 1, death: 5, attack: 6 };
    static frame(player, view, anim, f, light = null) {
        return FrameStore.get(`hero:${HeroSprite.signature(player)}:${view}:${anim}:${f}:${light || ''}:${player && player.eyesGlow ? 1 : 0}`, () => HeroSprite.paint(player, view, anim, f, light).canvas());
    }
}

class HeroBattlerRenderer {
    static resolveAppearance(player) { return HeroAppearance.resolvePalette(player && player.appearance ? player.appearance : null); }
    static getItemId(item) { return GearArt.id(item); }
    static getGearSlots(player) {
        const eq = (player && player.equipment) || {}, g = (player && player.gear) || {};
        return {
            head: eq.head || g.head || null, chest: eq.chest || g.chest || null, legs: eq.trousers || g.legs || g.trousers || null, feet: eq.boots || g.feet || g.boots || null, back: eq.cloak || g.back || g.cloak || null,
            neck: eq.amulet || g.neck || g.amulet || null, ring: eq.ring || g.ring || null, mainHand: eq.mainHand || g.mainHand || null, offHand: eq.offHand || g.offHand || null
        };
    }
    static isItemArrows(item) { return !!item && (item.subtype === 'arrows' || GearArt.id(item).includes('arrow')); }
    static isItemShield(item) { return !!item && (item.subtype === 'shield' || !!item.isShield || /shield|buckler|targe|aegis/.test(GearArt.id(item))); }
    static isItemEnclosedHelm(item) { return !!item && /knight_helm|warlord_helm|inquisitor_helm|skirmisher_helm/.test(GearArt.id(item)); }
    static isItemOpenCrown(item) { return !!item && /sage_circlet|spellweaver_crown/.test(GearArt.id(item)); }
}
// =========================================================================
// CREATURES: each one is drawn facing left, standing on y = 0, from a pose that changes frame by frame
// =========================================================================
const mix = (a, b, t) => a + (b - a) * t;

class CreatureArt {
    static W = 136; static H = 80; static OX = 72; static OY = 70;
    static FRAMES = { idle: 4, walk: 4, attack: 6, hit: 2, dodge: 3, block: 1, death: 6 };

    // a: attack swing (-1 = wound up, 1 = struck), s: step/sway, b: breath, m: mouth open, z: eyes shut
    static pose(anim, f) {
        const o = { anim, f, a: 0, s: [0, 1, 0, -1][f % 4], b: f % 4 > 1 ? 1 : 0, m: 0, z: 0, x: 0, y: 0, fly: [0, 1, 2, 1][f % 4], dead: 0 };
        if (anim === 'walk') { o.s = [2, 0, -2, 0][f % 4]; o.b = f % 2; o.step = 1; }
        if (anim === 'attack') Object.assign(o, { a: [-0.6, -1, 1, 1, 0.5, 0][f], x: [2, 4, -9, -10, -5, -1][f], m: f > 1 && f < 4 ? 1 : 0, b: f < 2 ? 1 : 0, s: [0, 1, -2, -2, -1, 0][f], fly: [2, 3, 0, 0, 1, 1][f] });
        if (anim === 'hit') Object.assign(o, { x: f ? 3 : 5, z: 1, b: 1, a: -0.2, m: 1, s: 1 });
        if (anim === 'dodge') Object.assign(o, { x: [5, 9, 4][f], y: [0, -4, 0][f], b: 1 });
        if (anim === 'block') Object.assign(o, { x: 1, a: -0.4, b: 1 });
        if (anim === 'death') Object.assign(o, { z: 1, m: 1, s: 1, x: 2, dead: [0.15, 0.4, 0.75, 1, 1, 1][f] });
        return o;
    }

    static frame(kind, anim, f, extra = '') {
        return FrameStore.get(`mob:${kind}:${extra}:${anim}:${f}`, () => CreatureArt.paint(kind, anim, f, extra).canvas());
    }

    static paint(kind, anim, f, extra = '') {
        const o = CreatureArt.pose(anim, f), p = new Px(CreatureArt.W, CreatureArt.H, CreatureArt.OX, CreatureArt.OY), def = CREATURES[kind] || CREATURES.slime;
        o.kind = extra;
        p.move(o.x, o.y);
        const how = def.dies || 'fall';
        if (o.dead) {
            if (how === 'fall') p.move(-8 * o.dead, -9 * o.dead).turn(o.dead * 1.45);
            if (how === 'sink') p.scale(1 + 0.12 * o.dead, 1 - 0.5 * o.dead);
            if (how === 'fade') p.move(0, -4 * o.dead);
        }
        def.draw(p, o);
        p.outline();
        if (def.after && !o.dead) def.after(p, o);
        if (anim === 'hit' && f === 0) p.recolor(c => c === 'ink' ? 'ink' : 'w');
        if (o.dead && how === 'fade') { const n = [0, 1, 2, 3, 4, 5][f]; p.recolor((c, x, y) => ((x * 7 + y * 13 + (x * y) % 5) % 6) < n ? null : c); }
        if (o.dead && how === 'crumble' && f) CreatureArt.crumble(p, f);
        return p;
    }
    // Break a finished sprite into falling blocks
    static crumble(p, f) {
        const src = p.buf, out = new Uint8Array(src.length), G = p.oy - 1, t = f / 5;
        for (let y = p.h - 1; y >= 0; y--) for (let x = 0; x < p.w; x++) {
            const c = src[y * p.w + x]; if (!c) continue;
            const cx = Math.floor(x / 7), cy = Math.floor(y / 7), h = ((cx * 31 + cy * 17) % 7) / 7, up = G - y, drop = Math.min(up, Math.max(0, t * (up + 6) * (0.75 + h * 0.4)));
            const ny = Math.round(Math.min(G, y + drop * 0.86)), nx = Math.round(x + (h - 0.5) * 16 * t);
            if (nx >= 0 && nx < p.w && ny >= 0 && ny < p.h) out[ny * p.w + nx] = c;
        }
        p.buf = out;
    }

    // Two-legged body seen three-quarters from the front. Returns where the hands ended up.
    static biped(p, o, c) {
        const { skin, top = skin, legs = skin, feet = legs, tw = 7, th = 12, leg = 8, r = 3, arm = 11, hr = 6, head = null, bow = 0, footW = 6 } = c;
        const hip = -leg, sh = hip - th + o.b, lunge = o.a > 0 ? -2 : 0;
        for (const d of [1, -1]) {
            const st = d * (o.s || 0) * 0.8, lift = o.step && d * o.s > 0 ? 2 : 0;
            p.part(q => { q.limb(legs, [d * tw * 0.5, hip - 1 + o.b, r], [d * (tw * 0.55 + bow) + st, -2 - lift, r * 0.85]); q.poly(feet, [d * (tw * 0.55 + bow) + st - footW * 0.62, -lift], [d * (tw * 0.55 + bow) + st - footW * 0.5, -3 - lift], [d * (tw * 0.55 + bow) + st + footW * 0.4, -3 - lift], [d * (tw * 0.55 + bow) + st + footW * 0.45, -lift]); });
        }
        const ar = o.a < 0 ? mix(0.35, 2.6, -o.a) : mix(0.35, 1.35, o.a), al = 0.3 + (o.s || 0) * 0.08 + (o.a > 0 ? 0.5 : 0);
        const S1 = [-tw - 0.5 + lunge, sh + 3], S2 = [tw + 0.5 + lunge, sh + 3];
        const H1 = [S1[0] - Math.sin(ar) * arm, S1[1] + Math.cos(ar) * arm], H2 = [S2[0] + Math.sin(al) * arm * 0.8, S2[1] + Math.cos(al) * arm];
        const elbow = (S, H, d) => [(S[0] + H[0]) / 2 + d * 1.5, (S[1] + H[1]) / 2 + 0.5];
        const sleeve = c.sleeve || skin;
        const drawArm = (S, H, d) => p.part(q => { q.limb(sleeve, [...S, r], [...elbow(S, H, d), r * 0.85]); q.limb(c.fore || skin, [...elbow(S, H, d), r * 0.85], [...H, r * 0.8]); q.ball(H[0], H[1], r * 0.95, r * 0.95, c.fist || skin); });
        drawArm(S2, H2, 1);
        if (c.behind) c.behind(p, sh, lunge);
        p.part(q => { q.poly(top, [-tw - 1 + lunge, sh], [tw + 1 + lunge, sh], [tw * 0.8, hip + o.b], [-tw * 0.8, hip + o.b]); if (c.belly) c.belly(q, sh, lunge); });
        if (c.weapon) p.part(q => q.at(H1[0], H1[1], -(o.a < 0 ? mix(0.35, -0.9, -o.a) : mix(0.35, 1.7, o.a)), z => c.weapon(z)));
        drawArm(S1, H1, -1);
        if (head) { p.save().move(lunge * 1.6, sh); head(p, hr); p.restore(); }
        return { H1, H2, sh, hip, lunge };
    }
    // Two eyes; shut eyes become short lines
    static eyes(p, o, x1, x2, y, c = 'ink', w = 2, h = 2) {
        for (const x of [x1, x2]) for (let i = 0; i < w; i++) for (let j = 0; j < (o.z ? 1 : h); j++) p.dot(x + i, y + j + (o.z ? 1 : 0), o.z ? 'ink' : c);
    }
    static wing(p, ramp, x, y, d, lift, span, bones) {
        const tip = [x + d * span, y - 10 - lift * 5 + 9];
        p.part(q => {
            q.poly(ramp, [x, y - 3], [x + d * span * 0.45, y - 13 - lift * 3 + 6], tip, [x + d * span * 0.82, y + 5 - lift * 2], [x + d * span * 0.6, y + 2 - lift], [x + d * span * 0.42, y + 9 - lift], [x + d * span * 0.22, y + 4], [x, y + 7]);
            if (bones) q.line(bones, x + d * span * 0.45, y - 12 - lift * 3 + 6, x + d * span * 0.8, y + 3 - lift * 2).line(bones, x + d * span * 0.42, y - 11 - lift * 3 + 6, x + d * span * 0.44, y + 6 - lift);
        });
    }
}

const K = CreatureArt;
const HIDE = { goblin: ['g1', 'g2', 'g4'], grey: ['s1', 's2', 's4'], black: ['s3', 's4', 's5'], boar: ['e4', 'e6', 'e7'], bone: ['w', 'd1', 'd3'], troll: ['g2', 'g3', 'g5'], ogre: ['e2', 'e3', 'e5'], stone: ['s1', 's2', 's3', 's4'], ice: ['w', 'b1', 'b3'], iron: ['s1', 's3', 's4'], gold: ['y1', 'y2', 'y4'], bark: ['e4', 'e6', 'e7'], leaf: ['g2', 'g3', 'g4', 'g5'], fire: ['y1', 'y3', 'r2'], lava: ['r2', 'r3', 'r4'] };
const WOODCLUB = { metal: ['s1', 's2', 's4'], wood: ['e4', 'e6', 'e7'], trim: 'd2', gem: 'r2' };

const quadruped = (p, o, c) => {
    const { R, body = 11, h = 15, fat = 6, lr = 1.8, paw = R } = c, y = -h + o.b, run = o.a > 0 ? 4 : 0;
    const L = (x, k, back) => { const st = k * (o.s || 0) * (o.step ? 1.6 : 0.5) - (back ? -run : run) * 0.8, lift = o.step && k * o.s > 0 ? 2 : 0; p.part(q => { q.limb(R, [x, y + 3, lr * 1.5], [x + st * 0.4 + (back ? 1.5 : 0), y / 2, lr * 1.05], [x + st, -1.5 - lift, lr * 0.9]); q.limb(paw, [x + st - 2, -1.2 - lift, 1.2], [x + st, -1.2 - lift, 1.3]); }); };
    L(-body * 0.55, 1); L(body * 0.95, -1, 1);
    if (c.tail) c.tail(p, body, y);
    p.part(q => { q.limb(R, [-body * 0.7, y - 0.5, fat], [body * 0.1, y, fat * 0.92], [body * 0.8, y + 0.5, fat * 0.95]); if (c.back) c.back(q, y); });
    L(-body * 0.95, -1); L(body * 0.7, 1, 1);
    p.save().move(-body - 2 + (o.a > 0 ? -3 : 0), y - 3 + (o.a < 0 ? 3 : 0) + (o.dead ? 5 : 0)); c.head(p); p.restore();
};

const wolf = (alpha) => (p, o) => {
    const R = alpha ? HIDE.black : HIDE.grey, L = alpha ? 's3' : 's1';
    quadruped(p, o, {
        R, body: alpha ? 12 : 11, h: alpha ? 17 : 15, fat: alpha ? 6.4 : 5.4,
        tail: (p, b, y) => p.part(q => q.limb(R, [b, y - 1, 2], [b + 6, y - 3 - o.s, 3], [b + 12, y + 1 - o.s * 2, 1])),
        back: (q, y) => { q.poly(R, [-13, y - 3], [-11, y - 9], [-8, y - 6], [-6, y - 9.5], [-3, y - 5], [-1, y - 8], [2, y - 4], [-6, y]); q.line(L, -8, y + 4, 4, y + 4); if (alpha) q.line('r3', 3, y - 3, 6, y + 1).line('r3', 6, y - 3, 9, y + 1); },
        head: (p) => {
            p.part(q => q.poly([R[1], R[2], R[2]], [1, -4], [3, -12], [6, -4]));
            p.part(q => {
                q.ball(1, -1, 5.6, 5, R); q.limb(R, [-3, 0, 3.2], [-9, 1.5, 2]);
                q.poly([L, R[1], R[2]], [-2, -4], [-1, -12], [3, -5]);
                if (o.m) { q.poly('r4', [-10, 3], [-3, 3], [-2, 7], [-8, 7]); q.limb(R, [-2, 6.5, 1.6], [-8, 7.5, 1.1]); q.dots('w', -10, 3, -8, 3, -6, 3, -8, 6, -6, 6); } else { q.line('ink', -10, 3, -4, 3); q.dots('w', -8, 4, -5, 4); }
                q.dots('ink', -11, 0, -11, 1, -10, 0); q.line(L, -7, 0, -4, 0);
            });
            o.z ? p.line('ink', -3, -2, -1, -2) : p.dots(alpha ? 'r2' : 'y2', -3, -2, -2, -2).dots('ink', -3, -3, -2, -3, -1, -2);
            if (alpha) p.line('r1', -1, -5, 0, 0);
        }
    });
};

const goblin = (rich) => (p, o) => {
    if (rich) p.part(q => { q.ball(11, -13 + o.b, 9, 10, ['e3', 'e5', 'e6']); q.line('d2', 6, -20 + o.b, 15, -20 + o.b); q.dots('y2', 8, -23 + o.b, 10, -24 + o.b, 12, -23 + o.b, 9, -22 + o.b, 13, -22 + o.b, 11, -22 + o.b).dots('y1', 10, -23 + o.b, 13, -23 + o.b); });
    K.biped(p, o, {
        skin: HIDE.goblin, top: ['e4', 'e6', 'e7'], legs: ['e5', 'e6', 'e7'], feet: HIDE.goblin, tw: 4.5, th: 10, leg: 6, r: 2.1, arm: 9, footW: 6,
        weapon: z => { z.line('e6', 0, 3, 0, -3, 2); z.poly(['w', 's1', 's3'], [-3, -3], [-4, -12], [3, -12], [2, -3]); z.dot(-2, -10, 'ink'); },
        belly: (q, sh) => { q.line('y2', -4, sh + 8, 3, sh + 8); q.dots('d2', -1, sh + 2, 0, sh + 4); },
        head: (p) => {
            for (const d of [1, -1]) p.part(q => { q.poly(HIDE.goblin, [d * 4, -7], [d * 14, -12], [d * 13, -8], [d * 5, -3]); q.line('k2', d * 6, -6, d * 11, -9); if (d < 0) q.dots('y2', -14, -9, -14, -8); });
            p.part(q => { q.ball(0, -5.5, 7.4, 6.4, HIDE.goblin); q.poly(HIDE.goblin, [-3, -6], [-7, -3], [-2, -3]); });
            K.eyes(p, o, -5, 2, -8, 'y2', 3, 2); if (!o.z) p.dots('ink', -5, -7, 2, -7); p.line('g5', -6, -9, -3, -8).line('g5', 5, -9, 2, -8);
            if (o.m) { p.rect('r4', -4, -3, 7, 3); p.dots('w', -4, -3, -1, -3, 2, -3); } else { p.line('ink', -4, -2, 3, -2); p.dots('w', -3, -2, 1, -2); }
        }
    });
};

const giantKin = (c) => (p, o) => K.biped(p, o, { tw: 10, th: 17, leg: 10, r: 4, arm: 15, footW: 9, ...c(o) });

const CREATURES = {
    slime: { dies: 'sink', draw: (p, o) => {
        const jump = o.anim === 'attack' ? [0, 0, -9, -5, 0, 0][o.f] : o.step ? [0, -4, 0, -4][o.f] : 0, sq = o.anim === 'attack' && o.f < 2 ? 2 : o.b, R = ['g1', 'g2', 'g3', 'g4'];
        p.move(0, jump);
        p.part(q => { q.ball(0, -10 + sq * 1.2, 15 + sq, 13 - sq * 1.3, R, 0, [-99, -1]); q.poly(R, [-6, -20 + sq * 2], [0, -26 + sq * 3], [6, -20 + sq * 2]); q.rect('g4', -12 - sq, -2, 24 + sq * 2, 2); q.dots('g3', -14 - sq, -1, 13 + sq, -1); });
        p.ball(-7, -16 + sq * 2, 2.6, 1.8, 'w').dots('w', -10, -12 + sq * 2, -9, -11 + sq * 2);
        p.ball(7, -7, 1.6, 1.6, 'g1').dots('g1', 9, -14 + sq, 3, -5);
        const y = -11 + sq; K.eyes(p, o, -6, 3, y, 'ink', 2, 3); if (!o.z) p.dots('w', -6, y, 3, y);
        o.m ? p.ball(-0.5, y + 6, 3, 2, 'r4') : p.line('ink', -2, y + 5, 1, y + 5).dots('ink', -3, y + 4, 2, y + 4);
    } },
    goblin: { draw: goblin(false) },
    treasure_goblin: { draw: goblin(true), after: (p, o) => { const k = o.f % 4; p.dots('y1', [-14, 18, 5, 20][k], [-34, -30, -36, -16][k]).dots('w', [20, -16, 14, -8][k], [-22, -20, -34, -36][k]); } },
    wolf: { dies: 'sink', draw: wolf(false) },
    alpha_wolf: { dies: 'sink', draw: wolf(true) },
    boar: { dies: 'sink', draw: (p, o) => quadruped(p, o, {
        R: HIDE.boar, body: 11, h: 14, fat: 8, lr: 2, paw: ['s4', 's5', 'ink'],
        tail: (p, b, y) => p.line('e6', b + 5, y - 2, b + 8, y - 5 + o.s).dots('e4', b + 9, y - 6 + o.s, b + 9, y - 5 + o.s),
        back: (q, y) => { for (let i = 0; i < 7; i++) q.poly(['e6', 'e7', 'e8'], [-13 + i * 3.4, y - 6], [-11 + i * 3.4, y - 13 + (i > 4 ? 2 : i ? 0 : 2)], [-9 + i * 3.4, y - 6]); },
        head: (p) => {
            p.part(q => { q.ball(-1, 2, 7.2, 6.6, HIDE.boar); q.limb(HIDE.boar, [-5, 4, 4.4], [-10, 5.5, 3.4]); q.ball(-13, 5.5, 2, 3.2, ['e1', 'e2', 'e3']); });
            p.dots('ink', -14, 4, -14, 6); p.part(q => q.poly(['e4', 'e5', 'e7'], [0, -3], [3, -9], [5, -1]));
            p.part(q => q.limb(HIDE.bone, [-7, 9, 1.4], [-11, 6 - (o.m ? 1 : 0), 1.3], [-12, 1, 0.8])); K.eyes(p, o, -5, -5, 0, 'r2', 2, 2); p.line('e8', -7, -2, -3, -1);
        } }), after: (p, o) => { if (o.anim === 'idle' && o.f === 2 || o.a < 0) p.dots('w', -31, -8, -33, -9, -32, -7, -35, -8); } },

    skeleton: { dies: 'crumble', draw: (p, o) => {
        const B = HIDE.bone, y = -11, sh = -25 + o.b, l = o.a > 0 ? -2 : 0;
        for (const d of [1, -1]) p.part(q => { q.limb(B, [d * 2, y, 1.4], [d * 3 + d * o.s * 0.4, y / 2, 1.3], [d * 3.5 + d * o.s * 0.8, -1, 1.1]); q.line('d1', d * 3.5 + d * o.s * 0.8 - 3, -1, d * 3.5 + d * o.s * 0.8 + 1, -1, 1.6); });
        p.part(q => { q.poly(['r3', 'r4', 'e8'], [-5, sh], [8, sh], [10, -8 + o.s], [5, -9], [2, -7], [-2, -10]); });
        const ar = o.a < 0 ? mix(0.6, 2.7, -o.a) : mix(0.6, 1.4, o.a), H = [-6 + l - Math.sin(ar) * 9, sh + 2 + Math.cos(ar) * 9];
        p.part(q => { q.line('d1', 0, sh, 0, y, 2); q.limb(B, [-5 + l, sh + 1, 1.4], [5 + l, sh + 1, 1.4]); for (const i of [4, 7, 10]) q.limb(B, [-4.5 + l * 0.5, sh + i, 0.9], [0, sh + i + 1, 1], [4.5, sh + i, 0.9]); q.ball(0, y - 0.5, 3.6, 1.8, B); });
        p.part(q => { q.limb(B, [6, sh + 1, 1.2], [9, sh + 7, 1.2], [6, sh + 11, 1.1]); }); p.part(q => q.at(9, sh + 11, 0, z => { z.ball(0, 0, 5.4, 5.4, ['e4', 'e5', 'e7']); z.ball(0, 0, 2, 2, ['w', 's1', 's3']); z.dots('s1', -4, 0, 3, 0, 0, -4, 0, 3); }));
        p.part(q => q.at(H[0], H[1], -(o.a < 0 ? mix(0.3, -0.9, -o.a) : mix(0.3, 1.7, o.a)), z => GearArt.weapon(z, 'scimitar', { metal: ['w', 's1', 's3'], wood: ['e4', 'e6', 'e7'], trim: 'y4', gem: 'r2' })));
        p.part(q => q.limb(B, [-6 + l, sh + 1, 1.3], [(-6 + l + H[0]) / 2 + 1, (sh + 2 + H[1]) / 2 + 1, 1.2], [...H, 1.4]));
        p.save().move(l * 1.5, sh); p.part(q => { q.ball(0, -7, 6.4, 6, B); q.rect(B, -4, -4, 8, 4 + o.m); });
        p.ball(-3, -7, 2, 2, 'ink').ball(2.5, -7, 2, 2, 'ink').dots('ink', -1, -4, 0, -4); if (!o.dead) p.dots('r2', -4, -7, 2, -7).dots('y3', -3, -7, 3, -7); p.dots('ink', -3, -1, -1, -1, 1, -1, 3, -1); p.restore();
    } },
    giant_spider: { dies: 'sink', draw: (p, o) => {
        const R = ['s3', 's4', 's5'], y = -14 + o.b * 1.2;
        const leg = (x, d, i) => { const st = ((i % 2 ? 1 : -1) * o.s) * (o.step ? 1.5 : 0.7), up = o.a !== 0 && i === 0 && d < 0 ? (o.a < 0 ? -9 : 2) : 0; p.part(q => q.limb(R, [x, y, 1.5], [d * (11 + i * 3.6), y - 11 + i * 2 + up + st * 0.4, 1.3], [d * (15 + i * 4.4) + st, -1 + (up < 0 ? up : 0), 0.8])); };
        for (let i = 2; i >= 0; i--) leg(2, 1, i); leg(4, 1, 3);
        p.part(q => { q.ball(8, y - 4, 10, 9, R); q.poly(['r1', 'r2', 'r3'], [5, y - 10], [11, y - 10], [8.6, y - 6], [11, y - 2], [5, y - 2], [7.4, y - 6]); });
        for (let i = 2; i >= 0; i--) leg(-4, -1, i); leg(-2, -1, 3);
        p.part(q => { q.ball(-7, y + 1, 7, 6, R); });
        for (const [x, yy] of [[-12, -1], [-9, -3], [-6, -3], [-10, 1], [-6, 0]]) o.z ? p.dot(x, y + yy + 1, 'r4') : p.dots('r2', x, y + yy, x + 1, y + yy).dot(x, y + yy, 'r1');
        p.part(q => { q.limb(HIDE.bone, [-11, y + 5, 1.2], [-12 - o.m * 2, y + 9 + o.m, 0.7]); q.limb(HIDE.bone, [-7, y + 6, 1.2], [-7 - o.m, y + 10 + o.m, 0.7]); });
        if (o.b) p.dot(-12, y + 11, 'g1');
    } },
    treant: { dies: 'fall', draw: (p, o) => {
        const R = HIDE.bark, sh = -22 + o.b, l = o.a > 0 ? -2 : 0;
        for (const d of [1, -1]) p.part(q => q.poly(R, [d * 1, -8], [d * 7, -8], [d * 9 + d * o.s, -2], [d * 13 + d * o.s, 0], [d * 2, 0]));
        const ar = o.a < 0 ? mix(1.2, 2.7, -o.a) : mix(1.2, 0.9, o.a), S = [-7, sh + 4], H = [S[0] - Math.sin(ar) * 15 + l * 2, S[1] + Math.cos(ar) * 13];
        p.part(q => { q.limb(R, [7, sh + 4, 2.8], [14, sh + 3 + o.s * 0.5, 2.2], [18, sh - 3 + o.s, 1.4]); q.line('e6', 15, sh + 1, 19, sh + 2); q.ball(19, sh - 5 + o.s, 4, 3.4, HIDE.leaf); });
        p.part(q => { q.poly(R, [-7 + l, sh - 3], [7 + l, sh - 3], [8, -5], [-8, -5]); q.line('e7', -5, sh + 12, -4, -7).line('e7', 4, sh + 9, 5, -7).line('e4', -6, sh + 4, -6, -8); });
        p.part(q => { q.limb(R, [...S, 3], [(S[0] + H[0]) / 2, (S[1] + H[1]) / 2 - 2, 2.4], [...H, 1.8]); for (const a of [-2.4, 0, 2.4]) q.limb(R, [...H, 1.2], [H[0] - 4, H[1] + 2 + a, 0.7]); });
        p.part(q => { const h = [[-9, -10, 7], [9, -10, 7], [0, -9, 8], [-5, -17, 7], [6, -17, 7]]; h.forEach(([x, y, r]) => q.ball(x + l * 2, sh + y + 2, r, r * 0.85, HIDE.leaf)); q.dots('g1', -11, sh - 12, -6, sh - 19, 4, sh - 20, 1, sh - 12, 10, sh - 11, -2, sh - 16).dots('r2', -3, sh - 9, 8, sh - 13, -9, sh - 6); });
        const y = sh + 4; p.ball(-4 + l, y, 2.4, 2, 'ink').ball(4 + l, y, 2.4, 2, 'ink'); if (!o.z) p.dots('y2', -5 + l, y - 1, -4 + l, y, 3 + l, y - 1, 4 + l, y); p.ball(l, y + 6, 4, o.m ? 3 : 1.4, 'ink'); p.dots('e4', -2 + l, y + 5, 1 + l, y + 5);
    } },
    witch: { dies: 'fall', draw: (p, o) => {
        const R = ['p2', 'p3', 'p4'], S = ['g1', 'g2', 'g4'], sh = -21 + o.b, l = o.a > 0 ? -2 : 0, up = o.a < 0 ? 8 : 0;
        p.part(q => { q.line('e6', 10, sh - 10 + o.b, 10, -4, 2); q.poly(['d1', 'd2', 'd4'], [7, -7], [13, -7], [15, 0], [6, 0]); q.line('r2', 8, -7, 12, -7); });
        p.part(q => { q.poly(R, [-4 + l, sh], [5 + l, sh], [9, -2], [11 + o.s, 0], [-9 + o.s, 0], [-7, -5]); q.line('p4', 0, sh + 9, 1, -2).line('p4', 4, sh + 9, 6, -2); q.line('y2', -5, sh + 9, 6, sh + 9); q.rect('y1', -1, sh + 8, 3, 3); });
        p.part(q => { q.limb(R, [6, sh + 3, 2.2], [10, sh + 8, 2.6]); q.ball(10.5, sh + 9.5, 1.6, 1.6, S); });
        const H = [-12 + l * 2, sh + 7 - up]; p.part(q => { q.limb(R, [-5 + l, sh + 3, 2.2], [H[0] + 2, H[1], 2.6]); q.ball(H[0], H[1], 1.6, 1.6, S); });
        p.part(q => q.ball(H[0] - 2, H[1] - 5, 3 + (o.a < 0 ? 1.4 : 0), 3 + (o.a < 0 ? 1.4 : 0), ['w', 'c1', 'c2']));
        p.save().move(l * 1.5, sh);
        p.part(q => { q.rect(['s1', 's2', 's3'], -7, -7, 14, 9); }); p.part(q => { q.ball(0, -4.5, 5.6, 5.4, S); q.poly(S, [-4, -5], [-9, -1], [-3, -1]); }); K.eyes(p, o, -5, 1, -6, 'y2', 2, 2); if (!o.z) p.dots('r2', -5, -5, 1, -5); p.dot(-8, -2, 'g4'); o.m ? p.rect('r4', -3, 0, 4, 2) : p.line('ink', -4, 1, 0, 0);
        p.part(q => { q.limb(R, [-11, -8, 1.4], [11, -9, 1.4]); q.poly(R, [-6, -9], [7, -9], [5, -17], [9, -23], [1, -20], [-3, -15]); q.line('y2', -5, -10, 6, -10); q.dots('y1', -1, -11, 0, -11, -1, -10, 0, -10); });
        p.restore();
    }, after: (p, o) => { if (o.anim === 'attack' && o.f > 1 && o.f < 5) { const x = [0, 0, -14, -20, -26][o.f]; p.ball(x, -19, 3.4, 3.4, ['w', 'c1', 'c2']).dots('c1', x + 6, -20, x + 8, -17, x + 5, -23); } } },
    pixie: { dies: 'fade', draw: (p, o) => {
        const y = -18 - o.fly * 1.5, l = o.a > 0 ? -2 : 0, S = ['e1', 'e2', 'e4'], W = ['w', 'c1', 'c2'];
        for (const d of [1, -1]) p.part(q => { const f = o.fly * 1.6; q.poly(W, [d * 2, y - 2], [d * 14, y - 15 - f], [d * 19, y - 9 - f], [d * 12, y - 1]); q.poly(W, [d * 2, y], [d * 14, y + 3 + f * 0.5], [d * 12, y + 9 + f * 0.5], [d * 5, y + 5]); q.dots('p2', d * 14, y - 11 - f, d * 10, y + 4); });
        for (const d of [1, -1]) p.part(q => q.limb(S, [d * 1.6, y + 8, 1.3], [d * 2 + o.s * 0.6, y + 14, 1]));
        p.part(q => { q.poly(['g1', 'g2', 'g4'], [-3 + l, y - 3], [3 + l, y - 3], [6, y + 7], [3, y + 9], [0, y + 7], [-3, y + 9], [-6, y + 7]); });
        p.part(q => q.limb(S, [3 + l, y - 1, 1.2], [7, y + 4, 1.1])); const H = [-9 + l * 2, y - 1 - (o.a < 0 ? 7 : 0)]; p.part(q => q.limb(S, [-3 + l, y - 1, 1.2], [...H, 1.1])); p.line('e4', H[0], H[1], H[0] - 3, H[1] - 6); p.part(q => q.poly(['y1', 'y2', 'y3'], [H[0] - 4, H[1] - 11], [H[0] - 2, H[1] - 8], [H[0] - 4, H[1] - 5], [H[0] - 6, H[1] - 8]));
        p.save().move(l * 1.4, y - 3); p.part(q => { q.ball(0, -5, 5.6, 5.2, S); }); p.part(q => { q.ball(0, -7.5, 6.2, 4.6, ['k1', 'k2', 'k3'], 0, [-99, -6]); q.limb(['k1', 'k2', 'k3'], [5, -7, 2], [7, -2 + o.b, 1.2]); q.dots('k2', -6, -6, -5, -5, 5, -6); q.dots('y2', 0, -12, -1, -12); }); K.eyes(p, o, -4, 1, -5, 'b4', 2, 2); if (!o.z) p.dots('b2', -4, -4, 1, -4); o.m ? p.dots('r3', -1, -1, 0, -1) : p.dots('r2', -1, -1); p.dots('k1', -5, -2, 3, -2); p.restore();
    }, after: (p, o) => { const k = o.f % 4; p.dots('y1', [-18, 14, -8, 20][k], [-12, -36, -40, -8][k], [16, -12, 22, -20][k], [-6, -6, -26, -30][k]); if (o.anim === 'attack' && o.f > 1 && o.f < 5) for (let i = 0; i < 5; i++) p.dots(i % 2 ? 'y1' : 'k1', -18 - o.f * 3 + i * 3, -24 + ((i * 5 + o.f * 3) % 9)); } },
    druid: { dies: 'fall', draw: (p, o) => {
        const R = ['g2', 'g3', 'g4', 'g5'], sh = -25 + o.b, l = o.a > 0 ? -2 : 0, up = o.a < 0 ? 7 : 0;
        p.part(q => { q.poly(R, [-6 + l, sh], [7 + l, sh], [11, -3], [13 + o.s, 0], [-11 + o.s, 0], [-9, -4]); q.poly(['e3', 'e5', 'e6'], [-3 + l, sh + 2], [2 + l, sh + 2], [3, 0], [-4, 0]); q.line('y2', -2, sh + 13, 1, sh + 13).line('g1', -8, -3, -5, -3).line('g1', 5, -3, 9, -3); });
        p.part(q => { q.limb(R, [8, sh + 4, 3], [12, sh + 11, 3]); q.ball(12, sh + 13, 1.8, 1.8, ['e2', 'e3', 'e5']); });
        const H = [-13 + l * 2, sh + 8 - up]; p.part(q => q.at(H[0], H[1], o.a > 0 ? -0.5 : 0, z => { z.limb(HIDE.bark, [0, 15, 1.2], [0, -14, 1.3], [-3, -19, 1.2], [1, -22, 1]); z.limb(HIDE.bark, [0, -13, 1], [4, -17, 1], [3, -21, 0.8]); z.ball(0.5, -18, 2.4, 2.4, ['w', 'g1', 'g2']); z.dots('g2', 3, -9, 4, -10, -3, -5); }));
        p.part(q => { q.limb(R, [-6 + l, sh + 4, 3], [H[0] + 2, H[1], 3]); q.ball(H[0], H[1], 1.8, 1.8, ['e2', 'e3', 'e5']); });
        p.save().move(l * 1.5, sh);
        for (const d of [1, -1]) p.part(q => { q.limb(['d1', 'd2', 'd4'], [d * 4, -10, 1.3], [d * 9, -15, 1.2], [d * 9, -21, 0.8]); q.limb(['d1', 'd2', 'd4'], [d * 8, -14, 1], [d * 14, -17, 0.7]); });
        p.part(q => q.ball(0, -5.5, 6.4, 6.6, R)); p.part(q => { q.ball(-0.6, -4, 4.6, 4.4, ['e2', 'e3', 'e5']); q.poly(['w', 's1', 's2'], [-5, -3], [4, -3], [2, 5], [-1, 9], [-4, 5]); q.line('s1', -5, -7, -3, -6).line('s1', 1, -6, 3, -7); }); K.eyes(p, o, -4, 1, -6, 'g1', 2, 1); if (o.m) p.rect('r4', -2, -1, 3, 2); p.restore();
    }, after: (p, o) => { const k = o.f % 4; p.dots('g1', [-22, 18, 8, 22][k], [-30, -34, -44, -14][k]).dots('g2', [20, -24, 16, -6][k], [-24, -16, -40, -48][k]); if (o.anim === 'attack' && o.f > 1 && o.f < 5) for (let i = 0; i < 4; i++) p.poly(['g1', 'g2', 'g4'], [-16 - o.f * 3 + i * 4, -2], [-14 - o.f * 3 + i * 4, -10 - (i * 7) % 5], [-12 - o.f * 3 + i * 4, -2]); } },

    raider: { draw: (p, o) => K.biped(p, o, {
        skin: ['e2', 'e3', 'e5'], top: ['w', 'd1', 'd3'], legs: ['d1', 'd2', 'd4'], feet: ['e5', 'e6', 'e7'], sleeve: ['w', 'd1', 'd3'], tw: 6, th: 13, leg: 9, r: 2.4, arm: 11, footW: 6,
        behind: (p, sh) => p.part(q => { q.poly(['r2', 'r3', 'r4'], [2, sh], [8, sh], [14 + o.s, -7], [7, -6]); }),
        belly: (q, sh) => { q.rect(['r2', 'r3', 'r4'], -6, sh + 8, 12, 3); q.poly(['r2', 'r3', 'r4'], [2, sh + 10], [5, sh + 10], [5, sh + 17], [2, sh + 16]); q.line('e6', -5, sh, 5, sh + 8, 1.6); q.dots('y2', 0, sh + 9, 1, sh + 9); },
        weapon: z => GearArt.weapon(z, 'scimitar', { metal: ['w', 's1', 's3'], wood: ['e4', 'e6', 'e7'], trim: 'y2', gem: 'r2' }),
        head: (p) => { p.part(q => { q.ball(0, -5, 5.6, 5.6, ['e2', 'e3', 'e5']); q.poly(['e6', 'e7', 'e8'], [-6, -4], [6, -4], [4, 1], [0, 3], [-4, 1]); }); K.eyes(p, o, -4, 1, -7, 'w', 2, 2); if (!o.z) p.dots('ink', -4, -6, 1, -6); p.line('ink', -5, -8, -2, -7).line('ink', 4, -8, 1, -7); p.part(q => { q.ball(0, -10, 7, 4.4, ['r1', 'r2', 'r3']); q.limb(['r1', 'r2', 'r3'], [5, -9, 1.8], [10, -4 + o.s, 1.2]); q.line('r3', -5, -9, 4, -12); q.dots('y1', -1, -11).dots('y2', 0, -11, -1, -10, 0, -10); }); }
    }) },
    giant_scorpion: { dies: 'sink', draw: (p, o) => {
        const R = ['y2', 'y3', 'y4', 'e6'], y = -8 + o.b * 0.6;
        const T = o.a < 0 ? [[14, y - 3], [20, y - 12], [19, y - 23], [11, y - 29], [6, y - 26]] : o.a > 0 ? [[14, y - 3], [18, y - 13], [11, y - 24], [0, y - 27], [-11, y - 21]] : [[14, y - 3], [20, y - 11 + o.s * 0.5], [19, y - 21 + o.s], [12, y - 27 + o.s], [5, y - 24 + o.s]];
        p.part(q => { for (let i = 0; i < 4; i++) q.limb(R, [...T[i], 3 - i * 0.3], [...T[i + 1], 2.8 - i * 0.3]); }); for (let i = 1; i < 4; i++) p.part(q => q.ball(...T[i], 3.2 - i * 0.2, 3.2 - i * 0.2, R));
        p.part(q => { const [x, yy] = T[4]; q.ball(x, yy, 3, 2.8, R); q.poly(['r1', 'r2', 'r3'], [x - 2, yy - 1], [x - 6, yy + 5], [x + 1, yy + 3]); });
        for (const [x, k] of [[-5, 1], [0, -1], [5, 1], [10, -1]]) p.part(q => q.limb(R, [x, y, 1.3], [x + 4, y - 4 + k * o.s * 0.5, 1.2], [x + 7 + k * o.s * 0.6, -0.6, 0.8]));
        p.part(q => { q.ball(4, y, 13, 5.6, R); for (const x of [-3, 2, 7, 12]) q.line('e6', x, y - 5, x + 1, y + 3); });
        for (const d of [1, -1]) { const r = o.a > 0 ? 6 : o.a < 0 ? -2 : 0, cx = -17 - r - (d < 0 ? 2 : -1), cy = y + (d > 0 ? -8 : 1) + (o.a < 0 ? -3 : 0); p.part(q => q.limb(R, [-7, y, 2], [-13, y + (d > 0 ? -5 : 2), 1.8], [cx + 3, cy, 1.8])); p.part(q => { q.ball(cx, cy, 5, 3.8, R); q.poly(R, [cx - 2, cy - 3], [cx - 9, cy - 3 - o.m], [cx - 4, cy]); q.poly(R, [cx - 2, cy + 3], [cx - 8, cy + 2 + o.m], [cx - 4, cy]); }); }
        p.part(q => q.ball(-8, y - 1, 4.8, 4.4, R)); K.eyes(p, o, -11, -7, y - 3, 'ink', 2, 2); if (!o.z) p.dots('w', -11, y - 3, -7, y - 3); p.line('ink', -11, y + 1, -8, y + 1);
    }, after: (p, o) => { if (o.anim === 'idle' && o.f === 1) p.dot(1, -26, 'g1'); } },
    fire_beatle: { dies: 'sink', draw: (p, o) => {
        const R = HIDE.lava, y = -12 + o.b * 0.6, l = o.a > 0 ? -3 : 0;
        for (const [x, k] of [[-6, 1], [2, -1], [10, 1]]) p.part(q => q.limb(['s3', 's4', 's5'], [x, y + 4, 1.7], [x - 2 + k * o.s * 0.5, y + 7, 1.5], [x - 4 + k * o.s, -1, 1.2]));
        p.part(q => { q.ball(4, y - 1, 14, 10.4, R); q.line('r4', 0, y - 11, 9, y + 7).line('r1', -7, y - 5, -2, y - 9); q.line('y2', -4, y - 5, -1, y - 2).line('y2', -1, y - 2, -3, y + 2).line('y3', -3, y + 2, 0, y + 5).line('y2', 7, y - 8, 9, y - 4).line('y3', 9, y - 4, 7, y - 1).line('y2', 7, y - 1, 11, y + 2).line('y3', 13, y - 4, 15, y - 1); });
        p.part(q => { q.ball(-11 + l, y + 1, 6, 5.4, ['s3', 's4', 's5']); }); for (const d of [0, 1]) p.part(q => q.limb(['r1', 'r3', 'r4'], [-13 + l + d * 4, y - 3, 1.4], [-18 + l + d * 5, y - 9 + o.a * 3, 1.4], [-15 + l + d * 4 - o.m * 2, y - 15 + o.a * 4, 0.9]));
        K.eyes(p, o, -16 + l, -11 + l, y, 'y2', 2, 2); p.part(q => { q.limb(HIDE.bone, [-16 + l, y + 4, 1], [-18 + l, y + 7 + o.m, 0.7]); q.limb(HIDE.bone, [-11 + l, y + 5, 1], [-13 + l, y + 8 + o.m, 0.7]); });
    }, after: (p, o) => { const k = o.f % 4; p.dots('y2', [2, 12, 8, -4][k], [-27, -28, -30, -26][k]).dots('r2', [10, 0, 16, 6][k], [-30, -26, -26, -32][k]); if (o.anim === 'attack' && (o.f === 2 || o.f === 3)) p.ball(-26, -12, 5, 3.4, ['y1', 'y3', 'r2']).ball(-32, -12, 3, 2.6, ['w', 'y1', 'y3']); } },
    mummy: { dies: 'fall', draw: (p, o) => K.biped(p, o, {
        skin: ['w', 'd1', 'd3'], tw: 7, th: 14, leg: 10, r: 2.8, arm: 11, footW: 6,
        belly: (q, sh) => { for (const y of [3, 7, 11]) q.line('d3', -7, sh + y, 6, sh + y + 1); q.poly(HIDE.gold, [-7, sh], [7, sh], [5, sh + 4], [-5, sh + 4]); q.dots('b3', -4, sh + 1, 0, sh + 1, 4, sh + 1, -2, sh + 2, 2, sh + 2); q.poly(['b2', 'b3', 'b4'], [-2, sh + 12], [3, sh + 12], [2, sh + 20], [-1, sh + 20]); q.line('y2', -6, sh + 12, 6, sh + 12); },
        weapon: z => { z.line('y4', 0, 8, 0, -9, 2); z.limb(HIDE.gold, [0, -9, 1.2], [-1, -14, 1.2], [-5, -14, 1.1], [-6, -11, 0.8]); z.dots('b3', 0, -6, 0, -2, 0, 3); },
        head: (p) => { p.part(q => { q.poly(['y2', 'b3', 'b4'], [-7, -10], [7, -10], [9, 2], [4, 2], [-4, 2], [-9, 2]); for (const y of [-7, -4, -1]) q.line('y2', -8, y, 7, y); }); p.part(q => { q.ball(0, -5, 5.4, 6, ['w', 'd1', 'd3']); q.line('d3', -4, -8, 4, -7).line('d3', -4, -2, 4, -3); }); p.rect('ink', -4, -7, 8, 3); K.eyes(p, o, -4, 1, -6, 'c1', 2, 1); p.part(q => { q.line('y2', -5, -11, 4, -11, 2); q.limb(HIDE.gold, [-1, -11, 1], [-2, -15, 1], [-4, -14, 0.8]); }); }
    }), after: (p, o) => p.line('d1', 9, -10, 14, -8 + o.s).line('d1', 14, -8 + o.s, 16, -5 + o.s) },
    djinn: { dies: 'fade', draw: (p, o) => {
        const R = ['b1', 'b2', 'b3', 'b4'], y = -14 - o.fly, sh = y - 15, l = o.a > 0 ? -3 : 0;
        p.part(q => { q.limb(R, [0, y, 6], [3 + o.s, y + 5, 4], [-2 - o.s, y + 9, 2.6], [2, y + 12, 1.4]); q.line('b1', -4, y + 2, 3, y + 3).line('b1', -3, y + 7, 2, y + 6); });
        const ar = o.a < 0 ? mix(1.0, 2.8, -o.a) : mix(1.0, 1.6, o.a), S = [-8 + l, sh + 3], H = [S[0] - Math.sin(ar) * 10, S[1] + Math.cos(ar) * 10];
        p.part(q => { q.limb(R, [8 + l, sh + 3, 3.2], [14, sh + 8, 2.8], [10, sh + 12, 2.4]); q.rect(HIDE.gold, 11, sh + 8, 5, 3); });
        p.part(q => { q.poly(R, [-9 + l, sh], [9 + l, sh], [5, y + 1], [-5, y + 1]); q.line('b4', l, sh + 3, l, y - 3).line('b4', -5 + l, sh + 6, 5 + l, sh + 6); q.rect(HIDE.gold, -6, y - 1, 12, 3); q.dots('r2', -1, y, 0, y); });
        p.part(q => { q.limb(R, [...S, 3.2], [(S[0] + H[0]) / 2 - 1, (S[1] + H[1]) / 2 + 1, 2.8], [...H, 2.6]); q.ball((H[0] * 3 + S[0]) / 4, (H[1] * 3 + S[1]) / 4, 3, 2, HIDE.gold); q.ball(...H, 2.6, 2.6, R); });
        p.save().move(l * 1.5, sh); p.part(q => { q.ball(0, -5, 5.6, 5.8, R); q.poly(R, [5, -5], [10, -8], [6, -2]); q.poly(['s4', 's5', 'ink'], [-3, 0], [2, 0], [-1, 6]); }); p.part(q => { q.limb(['s4', 's5', 'ink'], [0, -11, 2], [3, -15, 1.8], [7 + o.s, -13, 1]); q.rect('y2', -2, -11, 4, 2); }); K.eyes(p, o, -5, 1, -7, 'y1', 2, 2); p.line('s5', -6, -8, -3, -7).line('s5', 4, -8, 1, -7); o.m ? p.rect('w', -3, -2, 5, 2) : p.line('b4', -3, -1, 1, -2); p.dot(7, -3, 'y2'); p.restore();
    }, after: (p, o) => { const k = o.f % 4; p.dots('y1', [-20, 18, -14, 20][k], [-6, -34, -44, -12][k]).dots('b1', [12, -16, 20, -6][k], [-3, -4, -26, -2][k]); if (o.anim === 'attack' && o.f > 1 && o.f < 5) p.ball(-18 - o.f * 3, -26, 4, 4, ['w', 'y1', 'y3']).dots('y2', -10 - o.f * 3, -26, -8 - o.f * 3, -29, -9 - o.f * 3, -23); } },
    sand_worm: { dies: 'sink', draw: (p, o) => {
        const R = ['d1', 'd3', 'd4', 'e6'], lean = o.a < 0 ? 8 : o.a > 0 ? -12 : o.s * 1.2, top = o.a > 0 ? -28 : -38 + o.b;
        p.part(q => { q.ball(4, -1, 20, 4, ['d2', 'd3', 'd4'], 0, [-99, 0]); q.ball(-14, -1, 4, 2.4, ['d2', 'd3', 'd4']); });
        const J = [[8, -2, 9], [11, -11, 9], [8 + lean * 0.3, -21, 8.6], [1 + lean * 0.7, top + 8, 8.4], [-6 + lean, top + 4, 8.6]];
        for (let i = 0; i < 4; i++) for (const t of [0, 0.5]) p.part(q => q.ball(mix(J[i][0], J[i + 1][0], t), mix(J[i][1], J[i + 1][1], t), J[i][2], J[i][2] * 0.86, R), 'e6');
        for (const i of [1, 2, 3]) p.part(q => q.poly(HIDE.bone, [J[i][0] + 7, J[i][1] - 3], [J[i][0] + 13, J[i][1] - 6], [J[i][0] + 8, J[i][1] + 2]));
        const [x, y] = J[4]; p.part(q => q.ball(x, y, 10, 10, R)); const g = o.m ? 8 : 6.6; p.ball(x - 1.6, y, g, g + 0.6, 'r4').ball(x - 1.6, y, g - 3, g - 2.6, 'ink'); for (let i = 0; i < 10; i++) { const a = i * 0.628 + 0.2; p.line('w', x - 1.6 + Math.cos(a) * g, y + Math.sin(a) * g, x - 1.6 + Math.cos(a) * (g - 2.6), y + Math.sin(a) * (g - 2.6)); }
    }, after: (p, o) => { const k = o.f % 4; p.dots('d2', [-20, 24, -16, 26][k], [-4, -6, -7, -3][k], [22, -18, 27, -22][k], [-8, -3, -6, -5][k]); } },

    troll: { draw: giantKin(o => ({
        skin: HIDE.troll, top: HIDE.troll, legs: HIDE.troll, feet: HIDE.troll, tw: 8.5, th: 16, leg: 9, r: 3.6, arm: 15,
        belly: (q, sh) => { q.line('g5', 0, sh + 4, 0, sh + 10); q.poly(['e4', 'e6', 'e7'], [-8, sh + 13], [8, sh + 13], [9, sh + 21], [4, sh + 18], [0, sh + 22], [-4, sh + 18], [-9, sh + 21]); q.line('d2', -7, sh + 13, 7, sh + 13); q.dots('g1', -5, sh + 4, -4, sh + 4, 4, sh + 5); },
        weapon: z => { z.limb(HIDE.bark, [0, 4, 1.4], [0, -8, 1.8]); z.poly(HIDE.stone, [-5, -7], [-6, -14], [-2, -18], [4, -17], [6, -11], [4, -7]); z.line('e6', -5, -11, 5, -12); },
        head: (p) => { for (const d of [1, -1]) p.part(q => q.poly(HIDE.troll, [d * 5, -6], [d * 14, -11], [d * 6, -1])); p.part(q => { q.ball(0, -4, 7.4, 6.6, HIDE.troll); q.ball(-1, -0.5, 6, 3.6, HIDE.troll); }); p.part(q => { for (const x of [-4, -1, 2, 5]) q.poly(['r1', 'r2', 'r3'], [x - 2, -9], [x, -16 + o.b], [x + 2, -9]); }); K.eyes(p, o, -5, 2, -6, 'y2', 2, 2); p.line('g5', -6, -7, 4, -7); p.ball(-2, -2.5, 2, 1.6, ['g1', 'g2', 'g3']); p.line(o.m ? 'r4' : 'ink', -5, 1, 3, 1, o.m ? 3 : 1); p.dots('w', -5, 0, -5, -1, 3, 0, 3, -1); }
    })) },
    harpee: { dies: 'fall', draw: (p, o) => {
        const R = ['p1', 'p2', 'p3', 'p4'], y = -21 - o.fly, l = o.a > 0 ? -4 : 0;
        for (const d of [1, -1]) p.part(q => { const f = o.fly * 5 - 5; q.poly(R, [d * 4, y - 6], [d * 14, y - 15 - f], [d * 27, y - 13 - f * 1.3], [d * 26, y - 6 - f], [d * 23, y - 5 - f * 0.8], [d * 22, y + 1 - f * 0.6], [d * 18, y - f * 0.3], [d * 16, y + 6], [d * 12, y + 3], [d * 9, y + 8], [d * 4, y + 5]); q.line('p4', d * 9, y - 8 - f * 0.6, d * 23, y - 9 - f).line('p4', d * 9, y - 4 - f * 0.3, d * 19, y - 3 - f * 0.6); });
        p.part(q => q.poly(R, [-3, y + 9], [4, y + 9], [6, y + 18], [2, y + 16], [0, y + 19], [-3, y + 16]));
        for (const d of [1, -1]) p.part(q => { const x = d * 3 + l * 1.5, fy = o.a > 0 ? 10 : 16; q.limb(HIDE.gold, [d * 2.5, y + 8, 1.6], [x, y + fy, 1.3]); for (const t of [-2.5, 0, 2.5]) q.line('y3', x, y + fy, x + t - 1, y + fy + 4); });
        p.part(q => { q.ball(l * 0.5, y + 2, 6.4, 9, R); q.ball(-1 + l * 0.5, y + 1, 4, 6, ['w', 'k1', 'p1']); }); p.save().move(l, y - 7);
        p.part(q => q.poly(['k1', 'k2', 'k3'], [3, -8], [11, -12], [8, -7], [12, -5], [7, -3], [9, 1], [2, -1])); p.part(q => { q.ball(0, -4, 5.8, 5.6, ['e1', 'e2', 'e4']); q.ball(0.6, -6.6, 6, 3.6, ['k1', 'k2', 'k3'], 0, [-99, -5]); q.poly(HIDE.gold, [-3, -4], [-10, -1 + o.m], [-3, 0]); }); K.eyes(p, o, -5, 1, -5, 'y2', 2, 2); if (!o.z) p.dots('ink', -5, -4, 1, -4); p.line('ink', -6, -6, -3, -6); if (o.m) p.line('r4', -8, 0, -4, 1); p.restore();
    } },
    ogre: { draw: giantKin(o => ({
        skin: HIDE.ogre, top: HIDE.ogre, legs: ['e5', 'e6', 'e7'], feet: HIDE.ogre, tw: 10, th: 16, leg: 9, r: 4,
        belly: (q, sh) => { q.ball(-1, sh + 11, 9.6, 6.6, HIDE.ogre); q.dot(-1, sh + 13, 'e6'); q.limb(['e5', 'e6', 'e7'], [-9, sh + 2, 1.6], [7, sh + 15, 1.6]); q.rect(['e5', 'e6', 'e7'], -9, sh + 15, 18, 3); q.dots('s1', -5, sh + 5, -1, sh + 9, 3, sh + 12).rect('y2', -2, sh + 15, 3, 3); },
        weapon: z => { z.limb(['e3', 'e4', 'e6'], [0, 4, 1.4], [0, -5, 2], [0, -16, 4]); for (const [x, y] of [[-5, -13], [4, -10], [-4, -7], [5, -16], [0, -21]]) z.poly(['w', 's1', 's3'], [x - 1.6, y + 1], [x * 1.6, y - 2], [x + 1.6, y + 1]); },
        head: (p) => { p.part(q => q.ball(7, -4, 2, 2.6, HIDE.ogre)); p.part(q => { q.ball(-0.5, -4.6, 7.4, 6.8, HIDE.ogre); q.ball(-1, -0.6, 7, 4, HIDE.ogre); }); p.part(q => q.limb(['e6', 'e7', 'e8'], [0, -11, 2], [3, -15 + o.b, 1.4])); K.eyes(p, o, -5, 2, -6, 'w', 2, 2); if (!o.z) p.dots('ink', -5, -5, 2, -5); p.line('e7', -6, -7, 4, -7, 1.5); p.ball(-2, -3, 2, 1.6, ['e1', 'e2', 'e3']); p.line(o.m ? 'r4' : 'ink', -5, 1, 3, 1, o.m ? 3 : 1); p.part(q => { q.poly('w', [-6, 1], [-5, -3], [-3, 1]); q.poly('w', [2, 1], [3, -3], [5, 1]); }); }
    })) },
    stone_golem: { dies: 'crumble', draw: (p, o) => {
        const R = HIDE.stone, sh = -33 + o.b, l = o.a > 0 ? -3 : 0, glow = o.f % 2 ? 'c1' : 'b1';
        for (const d of [1, -1]) p.part(q => { const x = d * 6 + d * o.s * 0.6; q.poly(R, [x - 5, -11], [x + 5, -11], [x + 6, -3], [x + 6, 0], [x - 6, 0], [x - 6, -3]); q.line('s4', x - 4, -5, x + 3, -5); });
        const ar = o.a < 0 ? mix(0.4, 2.4, -o.a) : mix(0.4, 1.3, o.a), arm = (S, H) => { p.part(q => q.ball(...S, 5.6, 5.2, R)); p.part(q => q.limb(R, [(S[0] * 2 + H[0]) / 3, (S[1] * 2 + H[1]) / 3, 3.4], [...H, 4])); p.part(q => { q.ball(...H, 6, 5.6, R); q.line('s4', H[0] - 3, H[1] + 2, H[0] - 3, H[1] + 4).line('s4', H[0] + 1, H[1] + 2, H[0] + 1, H[1] + 4); }); };
        arm([13, sh + 5], [18, sh + 18]);
        p.part(q => { q.poly(R, [-13 + l, sh + 1], [-8 + l, sh - 3], [9 + l, sh - 3], [13 + l, sh + 1], [10, -10], [-10, -10]); q.line('s4', 5, sh + 4, 8, sh + 12).line('s4', 8, sh + 12, 6, -12); q.dots('g3', -10 + l, sh - 1, -9 + l, sh - 2, -8 + l, sh - 3, 8 + l, sh - 3, 9 + l, sh - 2).dots('g2', -9 + l, sh - 3, 7 + l, sh - 4); });
        p.line(glow, -1 + l, sh + 5, -1 + l, sh + 13).line(glow, -6 + l, sh + 5, -1 + l, sh + 11).line(glow, 4 + l, sh + 5, -1 + l, sh + 11);
        p.save().move(l * 1.4, sh - 3); p.part(q => { q.poly(R, [-7, 1], [-7, -8], [-4, -11], [5, -11], [7, -8], [7, 1]); q.dots('g2', 2, -12, 3, -12, 4, -11).dots('g3', 5, -11, 6, -10); }); p.rect('s5', -6, -7, 11, 4); if (!o.z) p.dots(glow, -5, -6, -4, -6, -3, -6, 1, -6, 2, -6, 3, -6, -5, -5, -4, -5, 2, -5, 3, -5); p.line('s4', -4, -1, 3, -1); p.restore();
        arm([-13 + l, sh + 5], [-13 + l - Math.sin(ar) * 14, sh + 5 + Math.cos(ar) * 14]);
    } },
    elemental: { dies: 'fade', draw: (p, o) => {
        const T = { Fire: [HIDE.fire, 'w', ['r1', 'r2', 'r4']], Ice: [['w', 'b1', 'b2'], 'b4', ['b1', 'b2', 'b4']], Lightning: [['w', 'y1', 'y2'], 'b4', ['y1', 'y2', 'y4']], Earth: [['o1', 'o2', 'o4'], 'g1', ['e3', 'e5', 'e7']] }[o.kind] || [HIDE.fire, 'w', ['r1', 'r2', 'r4']], [R, eye, D] = T, y = -20 - o.fly * 1.4, l = o.a > 0 ? -3 : 0;
        p.part(q => { q.limb(D, [0, y + 4, 7], [4 + o.s, y + 11, 4.4], [-2 - o.s, y + 16, 2.6], [1, y + 19, 1.2]); });
        const ar = o.a < 0 ? mix(1.5, 2.7, -o.a) : mix(1.5, 1.4, o.a), H = [-7 + l * 1.5 - Math.sin(ar) * 9, y - 4 + Math.cos(ar) * 10];
        p.part(q => { q.limb(D, [7, y - 4, 2.6], [13, y - 7, 2.2], [16, y - 13 + o.s, 1.8]); q.ball(16, y - 14 + o.s, 3, 3, R); });
        p.part(q => { q.poly(R, [-9 + l, y - 8], [9 + l, y - 8], [7, y + 4], [0, y + 8], [-7, y + 4]); q.line(D[1], -4 + l, y - 3, 0 + l, y + 1).line(D[1], 0 + l, y + 1, 4 + l, y - 3); });
        p.part(q => { q.limb(D, [-7 + l, y - 4, 2.6], [(H[0] - 7) / 2, (H[1] + y - 4) / 2, 2.2], [...H, 1.8]); q.ball(...H, 3.2, 3.2, R); });
        p.save().move(l * 1.4, y - 8); p.part(q => { const k = o.kind; if (k === 'Ice') for (const [x, h] of [[-5, 9], [0, 14], [5, 10]]) q.poly(R, [x - 3, -6], [x, -6 - h], [x + 3, -6]); else if (k === 'Earth') for (const [x, h] of [[-4, 4], [2, 6]]) q.poly(R, [x - 4, -6], [x - 2, -6 - h], [x + 3, -6 - h], [x + 4, -6]); else for (const [x, h] of [[-5, 7], [0, 13], [5, 8]]) q.poly(R, [x - 3, -5], [x + [1, -1, 2, 0][o.f % 4], -5 - h], [x + 3, -5]); q.ball(0, -4, 6, 5.6, R); }); K.eyes(p, o, -5, 1, -5, eye, 3, 2); if (!o.z) p.line(D[2], -6, -6, -3, -5).line(D[2], 4, -6, 1, -5); o.m ? p.ball(-1, 0, 3, 1.6, D[2]) : p.line(D[2], -3, -1, 1, -1); p.restore();
    }, after: (p, o) => { const c = { Ice: ['w', 'b1'], Lightning: ['y1', 'w'], Earth: ['o1', 'd3'] }[o.kind] || ['y2', 'r2'], k = o.f % 4; p.dots(c[0], [-18, 20, -22, 12][k], [-8, -20, -30, -46][k]).dots(c[1], [16, -20, 8, 22][k], [-8, -42, -3, -34][k], [-12, 14, 20, -18][k], [-2, -4, -40, -16][k]); if (o.kind === 'Lightning' && o.f % 2) p.line('w', 16, -38, 20, -34).line('y1', 20, -34, 18, -31).line('w', 18, -31, 23, -27); if (o.anim === 'attack' && o.f > 1 && o.f < 5) p.ball(-18 - o.f * 3, -22, 4.4, 3.6, ['w', ...c]).dots(c[0], -10 - o.f * 3, -22, -8 - o.f * 3, -25); } },
    cyclops: { draw: giantKin(o => ({
        skin: ['y3', 'y4', 'e6'], top: ['y3', 'y4', 'e6'], legs: ['e5', 'e6', 'e7'], feet: ['e5', 'e6', 'e7'], tw: 11, th: 18, leg: 10, r: 4.2,
        belly: (q, sh) => { q.line('e6', -1, sh + 4, -1, sh + 13).line('e6', -8, sh + 7, 6, sh + 7); q.rect(['e6', 'e7', 'e8'], -9, sh + 14, 18, 4); q.ball(-1, sh + 16, 2.4, 2, HIDE.gold); q.poly(['e5', 'e6', 'e7'], [-8, sh + 18], [8, sh + 18], [6, sh + 24], [0, sh + 21], [-6, sh + 24]); q.limb(['s1', 's2', 's4'], [6, sh + 1, 2], [11, sh + 3, 2]); },
        weapon: z => { z.limb(HIDE.bark, [0, 5, 1.4], [0, -10, 1.6]); z.rect(HIDE.stone, -8, -19, 16, 10); z.line('s4', -5, -16, 4, -13); },
        head: (p) => { p.part(q => q.ball(7, -5, 2, 2.6, ['y3', 'y4', 'e6'])); p.part(q => { q.ball(0, -6, 7.6, 7.6, ['y3', 'y4', 'e6']); q.ball(-1, -1, 6.4, 3.6, ['y3', 'y4', 'e6']); }); p.part(q => q.poly(HIDE.bone, [-2, -12], [0, -21], [3, -12])); if (o.z) p.line('ink', -4, -6, 2, -6); else p.ball(-1, -6.5, 3.6, 3.2, ['w', 'w', 's1']).ball(-1.6, -6.5, 1.8, 1.8, ['r1', 'r2', 'r3']).dots('ink', -2, -7); p.line('e6', -5, -10, 3, -10, 1.6); p.line(o.m ? 'r4' : 'ink', -5, 0, 3, 0, o.m ? 3 : 1); p.dots('w', -4, -1, -1, -1, 2, -1); }
    })) },
    griffin: { dies: 'sink', draw: (p, o) => {
        K.wing(p, ['s1', 's2', 's3', 's4'], 1, -23 + o.b, 1, o.fly + 2.6, 20, 's4');
        quadruped(p, o, { R: ['y2', 'y3', 'y4'], body: 11, h: 16, fat: 6.4, lr: 2, paw: ['y2', 'y3', 'y4'],
            tail: (p, b, y) => p.part(q => { q.limb(['y2', 'y3', 'y4'], [b, y, 1.4], [b + 8, y - 3 - o.s, 1.2], [b + 10, y - 9 - o.s, 1.1]); q.ball(b + 10, y - 11 - o.s, 2.6, 2.6, ['e4', 'e6', 'e7']); }),
            back: (q, y) => q.ball(-9, y - 1, 6, 7, ['w', 's1', 's2']),
            head: (p) => { p.part(q => { q.limb(['w', 's1', 's2'], [4, 3, 5], [1, -5, 4.4]); q.ball(0, -8, 5.4, 5, ['w', 's1', 's2']); q.poly(['w', 's1', 's2'], [2, -11], [7, -15], [5, -8]); }); p.part(q => { q.poly(HIDE.gold, [-4, -10], [-11, -7], [-11, -4], [-9, -5], [-4, -5]); if (o.m) q.poly(['y2', 'y3', 'y4'], [-4, -4], [-9, -2], [-3, -2]); }); K.eyes(p, o, -3, -3, -9, 'ink', 2, 2); if (!o.z) p.dot(-3, -9, 'y2'); p.line('s3', -5, -11, -1, -10); } });
        K.wing(p, ['w', 's1', 's2', 's3'], -4, -21 + o.b, 1, o.fly + 2, 25, 's3');
    } },
    giant: { draw: giantKin(o => ({
        skin: ['b1', 'b2', 'b3'], top: ['s2', 's3', 's4'], legs: ['b3', 'b4', 'b5'], feet: ['w', 's1', 's2'], tw: 11, th: 18, leg: 11, r: 4.2,
        belly: (q, sh) => { q.limb(['w', 's1', 's2'], [-11, sh + 1, 2.6], [11, sh + 1, 2.6]); q.rect(['e5', 'e6', 'e7'], -9, sh + 14, 18, 4); q.ball(0, sh + 16, 2.6, 2.4, HIDE.bone); q.dots('ink', -1, sh + 15, 1, sh + 15); q.line('s5', 0, sh + 5, 0, sh + 12); },
        weapon: z => GearArt.weapon(z, 'great_axe', { metal: ['w', 'b1', 'b3'], wood: ['e4', 'e6', 'e7'], trim: 'b2', gem: 'b2' }),
        head: (p) => { p.part(q => { q.ball(0, -5.5, 6.6, 6.8, ['b1', 'b2', 'b3']); q.poly(['w', 's1', 's2'], [-7, -4], [7, -4], [6, 5], [2, 10], [-1, 12], [-4, 9], [-6, 4]); }); for (const d of [1, -1]) p.part(q => q.limb(HIDE.bone, [d * 6, -9, 1.8], [d * 11, -11, 1.5], [d * 12, -17, 0.8])); p.part(q => { q.ball(0, -8.5, 7.2, 5.6, ['s1', 's3', 's4'], 0, [-99, -7]); q.line('s1', -7, -8, 6, -8); }); K.eyes(p, o, -5, 2, -6, 'w', 2, 2); if (!o.z) p.dots('b4', -5, -5, 2, -5); p.ball(-1.5, -3, 2, 1.4, ['b1', 'b2', 'b2']); if (o.m) p.rect('r4', -3, 0, 5, 3); }
    })) },
    behemoth: { dies: 'sink', draw: (p, o) => quadruped(p, o, {
        R: ['r2', 'r3', 'r4', 'e8'], body: 14, h: 18, fat: 9.4, lr: 3, paw: HIDE.bone,
        tail: (p, b, y) => { p.part(q => q.limb(['r2', 'r3', 'r4'], [b + 2, y, 2.6], [b + 10, y - 2 - o.s, 1.8], [b + 13, y - 10 - o.s, 1.2])); p.part(q => q.poly(HIDE.fire, [b + 10, y - 9 - o.s], [b + 12 + o.s, y - 19 - o.s], [b + 16, y - 9 - o.s])); },
        back: (q, y) => { for (const [x, h] of [[-10, 7], [-3, 9], [4, 8], [11, 5]]) q.poly(HIDE.bone, [x - 3, y - 7], [x + 2, y - 8 - h], [x + 3, y - 7]); q.line('y3', -4, y - 3, -1, y + 1).line('y2', -1, y + 1, -4, y + 5).line('y3', 6, y - 4, 9, y).line('y2', 9, y, 7, y + 4); },
        head: (p) => { p.part(q => q.limb(HIDE.bone, [3, -4, 2.4], [-1, -11, 2], [-7, -13, 1])); p.part(q => { q.ball(0, 2, 8.4, 7.6, ['r2', 'r3', 'r4']); q.limb(['r2', 'r3', 'r4'], [-4, 3, 5.6], [-9, 4, 4.4]); if (o.m) { q.poly('ink', [-14, 5], [-4, 4], [-3, 10], [-12, 11]); q.poly('y3', [-10, 7], [-4, 6], [-4, 9], [-9, 9]); } }); p.part(q => { q.limb(['r2', 'r3', 'r4'], [-1, 9 + o.m * 3, 2.6], [-9, 9 + o.m * 3, 2.2]); }); for (const x of [-12, -9, -6]) p.dots('w', x, 6, x, 5 + o.m).dots('w', x + 1, 8 + o.m * 2); p.part(q => q.limb(HIDE.bone, [4, 0, 2.4], [-2, -7, 2.2], [-9, -7, 1])); K.eyes(p, o, -7, -7, 0, 'y1', 3, 2); p.dots('ink', -13, 2, -12, 2); }
    }), after: (p, o) => { if (o.anim === 'attack' && (o.f === 2 || o.f === 3)) for (let i = 0; i < 4; i++) p.ball(-31 - i * 3, -13 + (i % 2) * 2 - 1, 3 + i * 0.3, 2.4 + i * 0.4, HIDE.fire); } },
    wyvern: { dies: 'sink', draw: (p, o) => {
        const R = ['b1', 'b2', 'b3', 'b4'], y = -17 + o.b, l = o.a > 0 ? -5 : o.a < 0 ? 3 : 0;
        K.wing(p, ['b2', 'b3', 'b4', 'b5'], 5, y - 6, 1, o.fly, 24, 'b2');
        p.part(q => q.limb(R, [7, y + 4, 4], [16, y + 10, 2.6], [24, y + 9 - o.s, 1.6], [29, y + 4 - o.s, 0.9])); p.part(q => q.poly(HIDE.ice, [27, y + 5 - o.s], [33, y - 1 - o.s], [32, y + 6 - o.s]));
        for (const d of [1, -1]) p.part(q => { const x = d * 5 + d * o.s * 0.6; q.limb(R, [d * 4, y + 6, 3.6], [x, -3, 2]); q.line('w', x - 4, -1, x + 1, -1, 1.6); });
        p.part(q => { q.ball(0, y + 1, 8, 10, R); q.ball(-2, y + 3, 4.6, 7.4, ['w', 'w', 'b1']); for (const j of [-1, 2, 5, 8]) q.line('b2', -5, y + j, 1, y + j); });
        p.part(q => q.limb(R, [-1, y - 6, 4.4], [-6 + l * 0.5, y - 14, 3.4], [-8 + l, y - 19, 3.2])); p.save().move(-9 + l, y - 21); p.part(q => { q.poly(HIDE.ice, [2, -2], [12, -8], [5, 1]); q.poly(HIDE.ice, [1, -4], [8, -13], [4, -2]); }); p.part(q => { q.ball(0, 0, 5, 4.4, R); q.limb(R, [-3, 1, 3], [-9, 2, 2]); if (o.m) q.limb(R, [-2, 5, 1.8], [-8, 7, 1.2]); }); if (o.m) p.poly('r4', [-9, 4], [-3, 3], [-7, 6]); K.eyes(p, o, -4, -4, -2, 'y2', 2, 2); p.dots('b5', -10, 1).dots('w', -9, 4, -7, 4, -5, 4); p.restore();
        K.wing(p, R, -1, y - 7, -1, o.fly * 0.8, 20, 'b1');
    }, after: (p, o) => { if (o.anim === 'attack' && (o.f === 2 || o.f === 3)) for (let i = 0; i < 5; i++) p.dots(i % 2 ? 'w' : 'b1', -27 - i * 2, -36 + i * 3, -28 - i * 2, -32 + i * 2, -25 - i * 3, -34 + i * 4); } },
    titan: { dies: 'fall', draw: (p, o) => {
        for (let i = 0; i < 12; i++) { const a = i * 0.5236 + (o.f % 2) * 0.26, x = Math.cos(a), y = Math.sin(a); p.line(i % 2 ? 'y2' : 'y1', x * 11, -42 + y * 11, x * (i % 2 ? 14 : 16), -42 + y * (i % 2 ? 14 : 16)); }
        giantKin(o => ({
            skin: ['w', 'w', 's1', 's2'], top: ['w', 'w', 's1', 's2'], legs: ['y1', 'y2', 'y4'], feet: ['y2', 'y3', 'y4'], fore: ['y1', 'y2', 'y4'], tw: 11, th: 18, leg: 11, r: 4.2,
            belly: (q, sh) => { q.line('s2', 0, sh + 4, 0, sh + 12).line('s2', -7, sh + 7, 7, sh + 7); for (const d of [1, -1]) q.ball(d * 11, sh + 1, 4, 3, HIDE.gold); q.ball(0, sh + 6, 2.6, 2.6, ['w', 'y1', 'y2']); q.rect(HIDE.gold, -9, sh + 14, 18, 4); q.poly(HIDE.gold, [-8, sh + 18], [8, sh + 18], [6, sh + 25], [2, sh + 21], [-2, sh + 25], [-6, sh + 21]); },
            weapon: z => { z.poly(['w', 'y1', 'y3'], [-1, 14], [-3, 4], [0, 4], [-3, -6], [0, -6], [-1, -20], [4, -3], [1, -3], [4, 6], [1, 6]); },
            head: (p) => { p.part(q => { q.ball(0, -5.5, 6.4, 6.8, ['w', 'w', 's1', 's2']); q.poly(['w', 's1', 's2'], [-6, -3], [6, -3], [5, 3], [0, 8], [-5, 3]); }); p.part(q => { q.poly(HIDE.gold, [-7, -8], [-8, -16], [-4, -12], [0, -18], [4, -12], [8, -16], [7, -8]); q.dots('b2', -1, -10, 0, -10); }); K.eyes(p, o, -5, 2, -6, 'b2', 3, 2); if (o.m) p.rect('r4', -2, 0, 4, 2); }
        }))(p, o);
    }, after: (p, o) => { if (o.anim === 'attack' && (o.f === 2 || o.f === 3)) p.line('w', -34, -40, -30, -28).line('y1', -30, -28, -36, -24).line('w', -36, -24, -32, -8).line('y1', -33, -40, -29, -28); } },
    ancient_dragon: { dies: 'sink', draw: (p, o) => {
        const R = ['r1', 'r2', 'r3', 'r4'], y = -18 + o.b, l = o.a > 0 ? -6 : o.a < 0 ? 3 : 0;
        K.wing(p, ['r2', 'r3', 'r4', 'e8'], 6, y - 8, 1, o.fly + 0.8, 29, 'r2');
        p.part(q => q.limb(R, [9, y + 6, 6], [19, y + 13, 4], [28, y + 12 - o.s, 2.4], [32, y + 4 - o.s, 1.2])); p.part(q => q.poly(HIDE.gold, [30, y + 5 - o.s], [36, y - 3 - o.s], [35, y + 6 - o.s])); for (const [x, yy] of [[15, 5], [21, 8], [26, 8]]) p.part(q => q.poly(HIDE.gold, [x - 2, y + yy + 1], [x + 1, y + yy - 4], [x + 3, y + yy + 1]));
        for (const d of [1, -1]) p.part(q => { const x = d * 9 + d * o.s * 0.6; q.limb(R, [d * 7, y + 6, 6], [x, -3, 3.4]); for (const t of [-4, -1, 2]) q.poly('w', [x + t - 1, -2], [x + t - 2, 0], [x + t + 1, 0]); });
        p.part(q => { q.ball(0, y, 11, 12.6, R); q.ball(-2, y + 2, 7, 10, HIDE.gold); for (const j of [-5, -1, 3, 7]) q.line('y4', -8, y + j, 3, y + j); });
        for (const d of [1, -1]) p.part(q => { const h = d < 0 ? l : 0; q.limb(R, [d * 9, y - 4, 2.6], [d * 13 + h * 0.5, y + 2 - (o.a < 0 && d < 0 ? 8 : 0), 2.2]); q.dots('w', d * 13 + h * 0.5 - 2, y + 4 - (o.a < 0 && d < 0 ? 8 : 0), d * 13 + h * 0.5, y + 5 - (o.a < 0 && d < 0 ? 8 : 0), d * 13 + h * 0.5 + 2, y + 4 - (o.a < 0 && d < 0 ? 8 : 0)); });
        p.part(q => q.limb(R, [0, y - 9, 6], [-3 + l * 0.6, y - 17, 5], [-5 + l, y - 21, 4.6])); p.save().move(-6 + l, y - 24);
        for (const [a, b, c] of [[4, 13, -13], [0, 6, -17]]) p.part(q => q.limb(HIDE.gold, [a, -3, 2], [(a + b) / 2 + 1, -8, 1.7], [b, c, 0.8]));
        p.part(q => { q.ball(0, 0, 7.2, 6, R); q.limb(R, [-4, 1, 4.4], [-13, 2, 3]); }); p.part(q => { if (o.m) { q.poly('r4', [-15, 4], [-3, 3], [-3, 9], [-12, 8]); q.poly('y3', [-12, 5], [-4, 5], [-4, 8]); } q.limb(R, [-2, 7 + o.m * 3, 2.4], [-11, 7 + o.m * 3.4, 1.8]); }); for (const x of [-14, -11, -8, -5]) p.dots('w', x, 5).dots('w', x + 1, 6 + o.m * 2);
        K.eyes(p, o, -5, -5, -3, 'y1', 3, 2); if (!o.z) p.dot(-4, -2, 'ink'); p.line('r4', -7, -4, -2, -4); p.dots('ink', -15, 0, -14, 0); p.poly(HIDE.gold, [-11, -1], [-10, -5], [-8, -1]); p.restore();
        K.wing(p, ['r1', 'r2', 'r3', 'r4'], -3, y - 9, -1, o.fly * 0.8, 21, 'y3');
    }, after: (p, o) => { if (o.anim === 'attack' && (o.f === 2 || o.f === 3)) for (let i = 0; i < 6; i++) p.ball(-30 - i * 2.4, -36 + i * 3.4 + (o.f % 2), 2.6 + i * 0.6, 2.4 + i * 0.5, HIDE.fire); else if (o.f % 4 === 2) p.dots('s2', -23, -48, -24, -50, -22, -51); } }
};

// =========================================================================
// LETTERS AND ICONS
// The game's typeface is built here from the little pixel pictures below and handed to the browser as a font.
// Two cuts: "Oakhaven" (5 x 7 letters, sharp at 10px and 20px) and "Oakhaven Tall" (5 x 9, sharp at 14px and 28px).
// The icons are part of the font, sitting on the emoji the game's text already uses, so any text can carry them.
// =========================================================================
const LETTERS = [`
ABCDEFGHIJKLMNOP
.###. ####. .###. ####. ##### ##### .###. #...# ### ..### #...# #.... #...# #...# .###. ####.
#...# #...# #...# #...# #.... #.... #...# #...# .#. ...#. #..#. #.... ##.## ##..# #...# #...#
#...# #...# #.... #...# #.... #.... #.... #...# .#. ...#. #.#.. #.... #.#.# #.#.# #...# #...#
##### ####. #.... #...# ####. ####. #.### ##### .#. ...#. ##... #.... #.#.# #..## #...# ####.
#...# #...# #.... #...# #.... #.... #...# #...# .#. ...#. #.#.. #.... #...# #...# #...# #....
#...# #...# #...# #...# #.... #.... #...# #...# .#. #..#. #..#. #.... #...# #...# #...# #....
#...# ####. .###. ####. ##### #.... .###. #...# ### .##.. #...# ##### #...# #...# .###. #....`, `
QRSTUVWXYZ0123456789
.###. ####. .#### ##### #...# #...# #...# #...# #...# ##### .###. .#. .###. .###. ...#. ##### .###. ##### .###. .###.
#...# #...# #.... ..#.. #...# #...# #...# #...# #...# ....# #...# ##. #...# #...# ..##. #.... #.... ....# #...# #...#
#...# #...# #.... ..#.. #...# #...# #...# .#.#. .#.#. ...#. #...# .#. ....# ....# .#.#. ####. #.... ...#. #...# #...#
#...# ####. .###. ..#.. #...# #...# #.#.# ..#.. ..#.. ..#.. #...# .#. ..##. ..##. #..#. ....# ####. ..#.. .###. .####
#.#.# #.#.. ....# ..#.. #...# #...# #.#.# .#.#. ..#.. .#... #...# .#. .#... ....# ##### ....# #...# ..#.. #...# ....#
#..#. #..#. ....# ..#.. #...# .#.#. ##.## #...# ..#.. #.... #...# .#. #.... #...# ...#. #...# #...# ..#.. #...# ....#
.##.# #...# ####. ..#.. .###. ..#.. #...# #...# ..#.. ##### .###. ### ##### .###. ...#. .###. .###. ..#.. .###. .###.`, `
abcdefghijklmnop
..... #.... ..... ....# ..... ..## ..... #.... # ..# #... #. ..... ..... ..... .....
..... #.... ..... ....# ..... .#.. ..... #.... . ... #... #. ..... ..... ..... .....
.###. ####. .#### .#### .###. #### .#### ####. # ..# #..# #. ####. ####. .###. ####.
....# #...# #.... #...# #...# .#.. #...# #...# # ..# #.#. #. #.#.# #...# #...# #...#
.#### #...# #.... #...# ##### .#.. #...# #...# # ..# ##.. #. #.#.# #...# #...# #...#
#...# #...# #.... #...# #.... .#.. #...# #...# # ..# #.#. #. #.#.# #...# #...# #...#
.#### ####. .#### .#### .###. .#.. .#### #...# # ..# #..# .# #.#.# #...# .###. ####.
..... ..... ..... ..... ..... .... ....# ..... . ..# .... .. ..... ..... ..... #....
..... ..... ..... ..... ..... .... .###. ..... . ##. .... .. ..... ..... ..... #....`, `
qrstuvwxyz.,:;!?'"()
..... .... ..... .#.. ..... ..... ..... ..... ..... ..... . .. . .. # .###. # #.# .# #.
..... .... ..... .#.. ..... ..... ..... ..... ..... ..... . .. . .. # #...# # #.# #. .#
.#### #.## .#### #### #...# #...# #...# #...# #...# ##### . .. # .# # ....# . ... #. .#
#...# ##.. #.... .#.. #...# #...# #.#.# .#.#. #...# ...#. . .. . .. # ..##. . ... #. .#
#...# #... .###. .#.. #...# #...# #.#.# ..#.. #...# ..#.. . .. . .. # ..#.. . ... #. .#
#...# #... ....# .#.. #...# .#.#. #.#.# .#.#. #...# .#... . .. . .. . ..... . ... #. .#
.#### #... ####. ..## .#### ..#.. .#.#. #...# .#### ##### # .# # .# # ..#.. . ... .# #.
....# .... ..... .... ..... ..... ..... ..... ....# ..... . #. . #. . ..... . ... .. ..
....# .... ..... .... ..... ..... ..... ..... .###. ..... . .. . .. . ..... . ... .. ..`, `
+-=/\\*%&#@$<>[]{}|_~^
..... .... .... ....# #.... ..... ##..# .##.. .#.#. .###. ..#.. ...# #... ## ## ..# #.. # ..... ..... .#.
..... .... .... ....# #.... #.#.# ##..# #..#. .#.#. #...# .#### ..#. .#.. #. .# .#. .#. # ..... ..... #.#
..#.. .... #### ...#. .#... .###. ...#. #.#.. ##### #.### #.#.. .#.. ..#. #. .# .#. .#. # ..... .#..# ...
..#.. .... .... ..#.. ..#.. ##### ..#.. .#... .#.#. #.#.# .###. #... ...# #. .# #.. ..# # ..... #.##. ...
##### #### #### .#... ...#. .###. .#... #.#.# ##### #.### ..#.# .#.. ..#. #. .# .#. .#. # ..... ..... ...
..#.. .... .... #.... ....# #.#.# #..## #..#. .#.#. #.... ####. ..#. .#.. #. .# .#. .#. # ..... ..... ...
..#.. .... .... #.... ....# ..... #..## .##.# .#.#. .###. ..#.. ...# #... ## ## ..# #.. # ##### ..... ...`, `
•×–—➔·√²÷±≈∞…←→↑↓⇄↺
.. ..... .... ...... ...... . ...#### ### ..... ..#.. ..... ....... ..... ...... ...... ..#.. ..#.. ....#.. ..#...
.. ..... .... ...... ...#.. . ...#... ..# ..#.. ..#.. ..... ....... ..... ..#... ...#.. .###. ..#.. ######. .##...
.. #...# .... ...... ...##. . ...#... .#. ..... ##### .#..# ..#.#.. ..... .##... ...##. ##### ..#.. ....#.. #####.
## .#.#. .... ...... ###### . ...#... #.. ##### ..#.. #.##. .#.#.#. ..... ###### ###### ..#.. ..#.. ....... .##..#
## ..#.. #### ###### ###### # #..#... ### ..... ..#.. ..... .#.#.#. ..... .##... ...##. ..#.. ##### ..#.... ..#..#
.. .#.#. .... ...... ...##. . .#.#... ... ..#.. ..... .#..# ..#.#.. ..... ..#... ...#.. ..#.. .###. .###### #....#
.. #...# .... ...... ...#.. . ..##... ... ..... ##### #.##. ....... #.#.# ...... ...... ..#.. ..#.. ..#.... .####.`, `
▲▼◀▶▾▸✓✕⛶🗗≥≤°’“”
....... ....... ...# #... ..... ... ....... ..... ##.## ..#### ...#. .#... .#. # #.# #.#
...#... ####### ..## ##.. ..... #.. ......# #...# #...# ..#..# #.... ...#. #.# # #.# #.#
..###.. ####### .### ###. ##### ##. .....## ##.## ..... ####.# .##.. .##.. .#. . ... ...
..###.. .#####. #### #### ##### ### #...##. .###. ..... #..#.# ...#. #.... ... . ... ...
.#####. ..###.. .### ###. .###. ##. ##.##.. ##.## #...# #..### .##.. .##.. ... . ... ...
####### ..###.. ..## ##.. ..#.. #.. .###... #...# ##.## #..#.. #.... ...#. ... . ... ...
####### ...#... ...# #... ..... ... ..#.... ..... ..... ####.. ##### ##### ... . ... ...`];

// Icon colours, one letter each
const IK = { k: 'ink', w: 'w', a: 's1', s: 's2', d: 's3', D: 's4', e: 'e2', E: 'e3', n: 'e4', N: 'e6', q: 'r1', r: 'r2', R: 'r3', l: 'y1', y: 'y2', Y: 'y3', O: 'y4', h: 'g1', g: 'g2', G: 'g3', F: 'g4', v: 'b1', b: 'b2', B: 'b3', V: 'b4', u: 'p1', p: 'p2', P: 'p3', c: 'c1', C: 'c2', t: 'd2', T: 'd4', o: 'k2', m: 'k1' };
// 12 x 12 pixels each
const ICONS = [`
🛡 ✨ ⚔ 🔮 🎯 👑 ⚡ 💀
wwaaaaaassss ....l....... w..........w ....uuuu.... ....rrrr.... ............ ......lyy... ..wwwwwww...
wBBBBvvBBBBs ....y....... aw........wa ..uupppppp.. ..rrwwwwrr.. .y...yy...y. .....lyy.... .wwwwwwwaa..
wBBBBvvBBBBs ...lyl...... .aw......wa. .uuwppppppP. .rrwwwwwwrr. .y..yyyy..y. ....lyy..... wwwwwwwwwaa.
wBBBBvvBBBBs .lyywyyl.... ..aw....wa.. .uwwppppppP. .rwwrrrrwwr. .yy.yyyy.yy. ...lyy...... wkkkwwkkkaa.
wvvvvvvvvvvs ...lyl...... ...aw..wa... uupppppppppP rwwrrrrrrwwr .yyyyyyyyyy. ..lyyyyyy... wkrkwwkrkaa.
wvvvvvvvvvvs ....y...l... ....awwa.... uppppppppppP rwwrrwwrrwwr .lyyrryybyy. .lyyyyyyy... wkkkwwkkkaa.
aBBBBvvBBBBs ....l..lyl.. .....aa..... uppppppppPPP rwwrrwwrrwwr .lyyrryybyy. .....yyy.... wwwwkkwwaa..
.aBBBvvBBBs. .......yyy.. ....wa.w.... .pppppppPPP. rwwrrrrrrwwr .lyyyyyyyyO. ....yyY..... .wwwwwwaa...
.aBBBvvBBBs. .l......lyl. .y.wa...a.y. .pppppppPPP. .rwwrrrrwwr. .yyyyyyyyYO. ...yyY...... .wawawaaa...
..aBBvvBBs.. lyl......l.. ..ya....ay.. ..yyppPPyy.. .rrwwwwwwrr. ............ ..yyY....... .w.w.w.a....
...aBvvBs... .l.......... ..Ny....yN.. .YYyyyyyyYO. ..rrwwwwrr.. ............ ..yY........ ............
....aass.... ............ .N........N. .OYYYYYYYOO. ....rrrr.... ............ ..Y......... ............`, `
☠ 💨 🩸 💥 💫 ❤ 💰 🌟
..hhhhhhh... ............ .....r...... .....r...... .....y...... ............ ...nnnn..... .....ll.....
.hhhhhhhgg.. ....vvv..... .....r...... .r...r...r.. .....y...... .qqr...rrr.. ....tt...... .....ll.....
hhhhhhhhhgg. .......vv... ....rrr..... ..r.ryr.r... ...yyyyy.... qqrrr.rrrrr. ...ntnn..... ....lyyl....
hkkkhhkkkgg. ........vv.. ....rrr..... ...ryyyr.... ....yyy..... qwrrrrrrrrR. ..nnnnnn.... ....lyyl....
hkkkhhkkkgg. wwwwwwwwv... ...rrrrr.... .rryylyyrr.. ...yy.yy.... qrrrrrrrrrR. .nnnnnnnN... lllyyyyyylll
hkkkhhkkkgg. ............ ..rrrrrrr... r.yylllyy.r. ............ rrrrrrrrrrR. nnnnyynnnN.. .lyyywwyyyY.
hhhhkkhhgg.. .vvvvvvvv... ..rqrrrrR... .rryylyyrr.. .v........v. .rrrrrrrrR.. nnnylyynnN.. ..lyywwyyY..
.hhhhhhgg... .........vv. .rqqrrrrrR.. ...ryyyr.... .v........v. ..rrrrrrR... nnnyyyynnN.. ...yyyyyY...
.hghghggg... ..........v. .rqrrrrrRR.. ..r.ryr.r... vvv..y...vvv ...rrrrR.... nnnnyynnNN.. ...yyyyyyY..
.h.h.h.g.... wwwwwww...v. .rrrrrrrRR.. .r...r...r.. .v...y....v. ....rrR..... .nnnnnnNN... ..yyyYYyyY..
............ .......ww... ..rrrrrRR... .....r...... .v..yyy...v. .....R...... ..NNNNNN.... ..yYY..YYY..
............ ......ww.... ...RRRRR.... ............ .....y...... ............ ............ ..Y......Y..`, `
⭐ 🏹 👊 🔨 🔒 🔓 🧪 🗡
.....yy..... ...nnn...... ............ .aaaaaaaa... ...ssss..... ...ssss..... ...nnnn..... ..........w.
.....yy..... .....nn...w. ..eeeeee.... aaaaaaaasss. ..ss..ss.... ..ss..ss.... ...TTTT..... .........wa.
....yyyy.... ......nn.wa. .eeEeEeEe... assssssssddd ..s....s.... .......s.... ...a..a..... ........wa..
....yyyy.... .......nwa.. .eeEeEeEeE.. assssssssddd ..s....s.... .......s.... ...a..a..... .......waa..
yyyyyyyyyyyy .......wan.. .eeeeeeeeE.. ....nnN..... yyyyyyyyy... yyyyyyyyy... ..a....a.... ......waa...
.yyyyyyyyyY. ......w.nn.. eeeeeeeeeE.. ....nnN..... ylyyyyyYY... ylyyyyyYY... .aw.....a... .....waa....
..yyyyyyyY.. .....w...n.. eEeeeeeeeE.. ....nnN..... yyyykyyYY... yyyykyyYY... .arrrrrra... .y..waa.....
...yyyyyY... ....w....n.. .Eeeeeeee... ....nnN..... yyykkkyYY... yyykkkyYY... awrrrrrrra.. ..ywaa......
...yyyyyyY.. ...w.....n.. ..Eeeeee.... ....nnN..... yyyykyyYY... yyyykyyYY... arwrrrrrRa.. ..nya.......
..yyyYYyyY.. .aw......... ...EEEEE.... ....nnN..... yyyykyyYY... yyyykyyYY... arrrrrrRRa.. .nn.y.......
..yYY..YYY.. .ya......... ..rrrrrr.... ....nnN..... .YYYYYYY.... .YYYYYYY.... .aRRRRRRa... nn...y......
..Y......Y.. ............ ..rrrrrr.... ............ ............ ............ ..aaaaaa.... n...........`, `
☄ 🏃 🔄 🎒 🏘 🪽 🪦 💪
..........yy .......ee... ...bbbbb.b.. ....nnnn.... ............ .......wwww. ...aaaaa.... ....eee.....
.......yyyYY .......ee... ..bb...bbb.. ...n....n... ...rr....... .....wwwwwwa ..aaaaaaas.. ....eeee....
.....yyyYYr. ...bbbbb.... .bb....bbb.. ..nnnnnnnn.. ..rrrr...... ....wwwwwwaa .aaaaaaaass. ....eeE.....
...lyyYYYr.. ..b.bbb.b... .b.......... .nnnnnnnnnN. .rrrrrr.YY.. ...wwwwwwaa. .aaaykaaass. ...ee.......
..wlyyYYr... .e.bbbb..e.. .b.......b.. .nntttttnnN. rrrrrrrrYYY. ..wwwwwwaa.. .aayyyaaass. ..eee...eee.
.wllyyYrr... ...bbb...... .........gg. .nnTyyTTnnN. .tttttt.YYYY ..wwwwwaaa.. .aaaykaaass. ..eee..eeeee
wwlllyYr.... ...BBBB..... .g........g. .nnnnnnnnnN. .tNNttttttt. .wwwawaaa... .aaaykaaass. ..eeeeeeeeeE
wllllyYr.... ..BB.BB..... .g.......gg. .nNNNNNNNnN. .tNNtyttNNt. .wwawwaa.... .aaaaaaaass. ..eeeeeeeeEE
wllllyr..... .BB...BB.... ..ggg...gg.. .nNnnnnNnnN. .tNNttttNNt. .wawwaa..... .aaaaaaaass. ...eeeeeeEE.
.wllyY...... NN.....BB... ..ggggggg... .nNnnnnNnNN. ............ .aw.aa...... .aaaaaaaass. ....EEEEE...
..wyY....... ........N... ..g..gg..... .NNNNNNNNN.. ............ .a.a........ gGgaaaaasgGg ............
............ ........NN.. ............ ............ ............ ............ GGGGGGGGGGGG ............`, `
🥋 👖 🧥 💍 📿 🔪 🎲 📘
.aaa...aaa.. ..nnnnnnn... ....yy...... ....vvv..... ..yy...yy... .........ww. ............ .bbbbbbbbb..
aaaaa.aaaas. ..yyylyyy... ...rrrr..... ...vbbbB.... .y.......y.. .........wa. .wwwwwwww... bbbbbbbbbB..
aaaaaaaaass. ..BBBBBBB... ..rrrrrr.... ...vbbBB.... .y.......y.. ........wwa. wwwwwwwwwa.. bbbyyybbbB..
awaaaaaaass. ..bBBBBBV... ..rRrrrrR... ....bBB..... y.........y. .......wwa.. wkkwwwkkwa.. bbyybyybbB..
.aawaaaass.. ..bBBVBBV... .rrRrrrrR... ...yyyyy.... y.........y. ......wwwa.. wkkwwwkkwa.. bbybbbybbB..
..aaaaass... ..bBB.BBV... .rRrrrRrR... ..yl...yy... .y.......y.. .....wwwa... wwwwkwwwwa.. bbyybyybbB..
..aaaaass... ..bBB.BBV... .rRrrrRrR... .yl.....yy.. .y.......y.. ....wwwa.... wwwkkkwwwa.. bbbyyybbbB..
..yyyyyyY... ..bBB.BBV... rrRrrrRrrR.. .y.......y.. ..y.....y... .s.wwwa..... wwwwkwwwwa.. bbbbbbbbbB..
..aaaaass... ..bBB.BBV... rRrrrrRrrR.. .y.......y.. ...yyyyy.... ..swwa...... wkkwwwkkwa.. bbbbbbbbBB..
.aaaaaaass.. ..bBB.BBV... rRrrrrrRrR.. .yy.....yY.. ....qrR..... .nns........ wkkwwwkkwa.. baaaaaaaaB..
.aa.aa.ass.. ..bBB.BBV... rRrrrrrRrR.. ..yy...yY... ....rrR..... nnn......... waaaaaaaaa.. bwwwwwwwwB..
............ .NNNN.NNNN.. RRRRRRRRRR.. ...yyYYY.... .....R...... nn.......... ............ .BBBBBBBB...`, `
🧠 🗺 🪄 🏆 🧙 ⚒ ⚖ 🥾
...mmm.mm... ............ .........l.. ..yyyyyyy... .....pp..... aaaa....yyyy .....yy..... ............
..mmommmmm.. ttt..ttt..tt ........lyl. yyylyyyYyyy. .....ppp.... aaaaa..yyyyy .yyyyyyyyyy. ..nnnnn.....
.mommommomm. tggttbbtttgt .........l.. y.ylyyyY.y.. ....pppp.... sssaa..yyYYY .y...yy...y. ..nnnnN.....
.mmmommommm. tggttbbtrtgt .......nn... y.ylyyyY.y.. ...ppppP.... ...snnnnY... yty..yy..yty ..ntnnN.....
mmommmommomm ttgttbtttrtt ......nn.... .yylyyyYyy.. .yyyyyyyyy.. ....nnnn.... yty..yy..yty ..nntnN.....
mommommommmo ttttbbttrttt .....nn..... ...yyyY..... pppppppppppP ....nnnn.... y.y..yy..y.y ..ntnnN.....
mmmommommomo tntbbtttttgt ....nn...... ....yY...... ...eeeee.... ...nn..nn... ttt..yy..ttt ..nnnnnnn...
.mommommomo. tntntnttgggt ...nn....l.. ....yY...... ...ekeke.... ..nn....nn.. .....yy..... ..nnnnnnnnn.
..mmommooo.. ttttttnttgtt ..nn....lyl. ...yyyY..... ..wwwwwww... .nn......nn. .....yy..... ..NNnnnnnnN.
....mooo.... .tt..ttt..t. .nn......l.. ..nnnnnN.... ..wwwwwaw... nn........nn ....yyyy.... .NNNNNNNNNN.
......oo.... ............ nn.......... ..nnnnnN.... ...wwwaw.... ............ ...yyyyyy... .N..N..N..N.
............ ............ ............ ............ ....wa...... ............ ............ ............`, `
🌿 🔥 📊 📈 ❄ ⛩ 🪨 👹
.........gg. .....r...... ............ .a.......... .....v...... rrrrrrrrrrrr ............ rr........rr
......ggggg. .....rr..... .........gg. .a.......gg. ..v..v..v... .rrrrrrrrrr. ....aaaa.... .rr......rr.
....gghgggG. ....rrr..... .........gg. .a........g. ..vv.v.vv... ..R......R.. ..aaaaaass.. .rrrrrrrrrr.
...ghhgggG.. ..r.rYrr..r. .....yy..gg. .a....g..g.. ....vvv..... ..r......r.. .aaaaaasss.. .rrrrrrrrRr.
...ghgggG... ..rrrYYrr.r. .....yy..gg. .a...ggg.... .vvv.w.vvv.. .rrrrrrrrrr. .aaaaassssd. rryyrrrryyRr
g..hgggG.... .rrrYYYrrrr. .....yy..gg. .a..gg.gg... ....vvv..... ..R......R.. aaaaaassssdd rrrkyrrykrRr
ggghggG..... .rrYYyYYrrr. .rr..yy..gg. .a.gg....... ..vv.v.vv... ..r......r.. aaasaasssddd rrrrrrrrrrRr
.gghG....... .rrYyyyYYrr. .rr..yy..gg. .agg........ ..v..v..v... ..r......r.. aassassssddd .rrkkkkkkRr.
..hgG....... .rYYylyyYrr. .rr..yy..gg. .ag......... .....v...... ..r......r.. asssssdsdddd .rwkkkkwkRr.
.hG......... .rYyyllyYYr. .rr..yy..gg. .a.......... ............ ..r......r.. .ssssssdddd. ..wrrrrwRr..
hG.......... ..YyylyyYr.. .rr..yy..gg. .aaaaaaaaaa. ............ .RR......RR. ............ ...rrrrRr...
............ ...YyyyYr... aaaaaaaaaaaa ............ ............ ............ ............ ............`, `
🚫 🚶 💚 棘 💎 🛬 🔼 🐉
...rrrrrr... .....ee..... ............ .....w...... ............ .....bb..... ............ .r......r...
..rr....rr.. .....ee..... .hhg...ggg.. .....w...... ..vvvvvvvv.. .....bb..... .....gg..... .rr....rr...
.rr....rrrr. ....bbbb.... hhggg.ggggg. ..w..w..w... .vwvbbbvbBB. .....bb..... ....gggg.... ..rrrrrrr...
rr....rrr.rr ...bbbbbb... hwggggggggG. ...wwaww.... vwvvbbvvbbBB .....bb..... ...gggggg... .rrryrryrr..
r....rrr...r ...b.bb.b... hgggggggggG. ....aaa..... bbbbbbbbbbBB .bb..bb..bb. ..gggggggg.. .rrrkrrkrrr.
r...rrr....r ...e.bb.e... ggggggggggG. wwwaadaawww. .bbbvvbbBBB. ..bbbbbbbb.. .gggggggggg. .rrrrrrrrrrr
r..rrr.....r .....BB..... .ggggggggG.. ....aaa..... ..bbvvbbBB.. ...bbbbbb... ....gggg.... ..rrrrrrkrkr
r.rrr......r ....BBBB.... ..ggggggG... ...wwaww.... ...bbvbBB... ....bbbb.... ....gggg.... ...rrrrrrrrr
rrrr......rr ....B..B.... ...ggggG.... ..w..w..w... ....bbBB.... .....bb..... ....gggg.... ....wrwrwr..
.rrr.....rr. ...BB..B.... ....ggG..... .....w...... .....bB..... ............ ....GGGG.... ...yyrrr....
..rr....rr.. ...N...NN... .....G...... .....w...... ............ .nnnnnnnnnn. ............ ..yyyrrrr...
...rrrrrr... ............ ............ ............ ............ ............ ............ ............`, `
🕊 🧞 📐 🪓 🧱 🗑 ⚠ ❓
....ww...... .....DD..... b........... ..nn........ ............ ....ssss.... .....yy..... ...yyyyy....
....www..... ....bbbb.... bb.......... .aannaaa.... rrrrrwrrrrrr .ssssssssss. .....yy..... ..yyyyyyy...
.ww.wwww.... ....bkbk.... bbb......... aaanNaaaa... rrrrrwrrrrrR ............ ....yyyy.... .yyy...yyy..
wkwwwwwwa... .y..bbbb..y. bbbb........ aaanNaaaa... wwwwwwwwwwww .aaaaaaaas.. ....ykky.... .yy.....yy..
Ywwwwwwwwa.. .bbbbbbbbbb. bb.bb....... aaanNaaas... rrwrrrrwrrrr .asasasas... ...yykkyy... .......yyy..
..wwwwwwwwaa ..bbbbbbbb.. bb..bb...... .aanN.ss.... rrwrrrRwrrrR .asasasas... ...yykkyy... .....yyyy...
..wwwwwwwaa. ....bbbb.... bb...bb..... ...nN....... wwwwwwwwwwww .asasasas... ..yyykkyyy.. ....yyy.....
...wwwwaa... ....yyyy.... bb....bb.... ...nN....... rrrrrwrrrrrr .asasasas... ..yyyyyyyy.. ....yy......
.....Y.Y.... .....bbb.... bbbbbbbbb... ...nN....... rrrrRwrrrrrR .asasasas... .yyyykkyyyy. ............
............ .....bb..... bbbbbbbbbb.. ...nN....... wwwwwwwwwwww .aaaaaaaas.. .yyyyyyyyyY. ....yy......
............ ....bb...... ............ ...nN....... ............ ..ssssssss.. ............ ....yy......
............ ............ ............ ............ ............ ............ ............ ............`, `
💾 🔊 🔉 🔇 🧭 💬 🛒 🏷
bbbbbbbbbb.. .....a....v. .....a...... .....a...... ....yyyy.... .wwwwwwwwww. a........... ..yyyyyyyy..
bbwwwwwwbbb. ....aa.v...v ....aa.v.... ....aa..r..r ..yywwwwyy.. wwwwwwwwwwwa aa.......... .yyyyyyyyyy.
bbwwwDDwbbB. aaaaaa..v..v aaaaaa..v... aaaaaa.r..r. .ywwwwwwrwy. wwkkwkkwkkwa .aaaaaaaaaaa yykkyyyyyyyy
bbwwwDDwbbB. aaaaaa..v..v aaaaaa..v... aaaaaa..rr.. .ywwwwwrrwy. wwkkwkkwkkwa ..aaaaaaaaaa yykkyyyyyyyY
bbwwwwwwbbB. aaaaaa..v..v aaaaaa..v... aaaaaa..rr.. ywwwwrrrwwwy wwwwwwwwwwwa ..asasasasas .yyyyyyyyyY.
bbbbbbbbbbB. aaaaaa..v..v aaaaaa..v... aaaaaa.r..r. ywwwwkkrwwwy wwwwwwwwwwwa ..aaaaaaaaa. ..yyyyyyyY..
bbaaaaaabbB. ssssss..v..v ssssss..v... ssssss.r..r. ywwwbkkwwwwy .wwwwwwwwaa. ..asasasas.. ...yyyyyY...
bbakkkkabbB. ....ss.v...v ....ss.v.... ....ss...... .ywwbbwwwwy. ...wwaa..... ..aaaaaaa... ....YYYY....
bbaaaaaabbB. .....s....v. .....s...... .....s...... .ywbwwwwwwy. ...wa....... ..s......... ............
bbakkkkabbB. ............ ............ ............ ..yywwwwyy.. ...a........ ..sssssssss. ............
BBBBBBBBBBB. ............ ............ ............ ....yyyy.... ............ ...dd...dd.. ............
............ ............ ............ ............ ............ ............ ...dd...dd.. ............`, `
👨 🔱 📖 ⏳ 🎉 🧚 📍 👁
............ .w...w...w.. ............ nnnnnnnnn... .y...r....b. .....oo..... ...rrrrr.... ............
...yyyyy.... .w...w...w.. .wwww..wwww. .a.....a.... ...g...y.... .c..oooo..c. ..rrrrrrr... ............
..yyyyyyY... .w...w...w.. wwwwwwwwwwwa .atttTTa.... .....yy...r. .cc.eeee.cc. .rrrwwwrrr.. ...wwwwww...
..rrrrrrr... .ww..w..ww.. wssswwssswwa ..atTTa..... ...yy....y.. .ccceeeeccc. .rrwwwwwrR.. ..wwbbbbww..
yyyyyyyyyyyY ..wwwwwww... wwwwwwwwwwwa ...atTa..... ..ryyr..g... ..ccgggGcc.. .rrwwwwwrR.. .wwbbkkbbww.
..ekeeke.... .....y...... wssswwssswwa ....ta...... ..rryyr....b ...cggggc... .rrrwwwrrR.. wwwbbkkbbwww
..eeeeee.... .....n...... wwwwwwwwwwwa ...a.ta..... .ryrryyr.y.. ..ccgggGcc.. ..rrrrrrR... .wwbbkkbbww.
..wwwwww.... .....n...... wssswwssswwa ..a..t.a.... .ryyrryr.... ..c.gggG.c.. ...rrrrR.... ..wwbbbbww..
..wwwwwa.... .....n...... wwwwwwwwwwwa .a..ttt.a... rryyyrr..o.. ....e..e.... ....rrR..... ...wwwwww...
...wwwa..... .....n...... NNNNNNNNNNNN .attttttTa.. ryrryr...... ....e..e.... .....r...... ............
....wa...... .....n...... ............ nnnnnnnnn... rryy..b..y.. ............ .....r...... ............
............ .....n...... ............ ............ rr.......... ............ ............ ............`, `
🙈 🔍 🌲 🏜 ⛰ 🏔 ⌨ 🧮
............ ..aaaa...... .....g...... ............ ............ .....ww..... ............ NNNNNNNNNNNN
............ .avvvva..... ....ggg..... .....gg..... .....ss..... ....wwww.... ............ N..........N
............ avwvvvva.... ....ggG..... .....gg..gg. ....sssd.... ....wwsw.... aaaaaaaaaaaa NrrssssssrrN
............ avvvvvva.... ...ggggG.... .gg..gg..gg. ....ssdd.... ...wwsssd... awawawawawas N..........N
............ avvvvvva.... ....ggG..... .gg..gg..gg. ...ssssdd... ...wssddd... aaaaaaaaaaas NssyyyyssssN
w..........w avvvvvva.... ...ggggG.... .gg..ggggggG ...ssssdd.G. ..sssssddd.. aawawawawaas N..........N
.ww......ww. .avvvva..... ..ggggGGG... .ggggggGGG.. ..sssssddGGG ..ssssdddd.. aaaaaaaaaaas NbbbssssbbsN
..wwwwwwww.. ..aaaann.... ...gggGG.... ..gggggG.... .Gssssddd.GG .sssssdddDd. aaawwwwwaaas N..........N
.w..w..w..w. ......nnn... ..gggggGG... .....ggG.... GGGsssdddGGG .ssssddddDD. ssssssssssss NssggssssggN
............ .......nnn.. .ggggggGGG.. .....ggG.... GgggsssdGgGG sssssddddDDD ............ N..........N
............ ........nnn. .....nn..... .....ggG.... gggggggggggg sssssddddDDD ............ NNNNNNNNNNNN
............ .........nn. .....nn..... tttttttttttt ............ ............ ............ ............`, `
📑 🤺 🪶 💘 🛠 🆕 🟡 ⏱
...wwwwwwww. ..........w. ..........w. .........ww. .aa.....aa.. ...eeee..... ............ ....aaaa....
...wsssssww. .........w.. .........wa. ........wwa. ..aa....aaa. ..eeeeee.gg. ....yyyy.... .....aa.....
.wwwwwwwwww. ........w... ........wa.. ...o...wwa.. a.aa....aa.. ..ekeeke.gg. ...yyyyyy... ...wwwwww...
.wsssssssww. .......w.... .......n.... ...oo.n..... aaaan..nn... ..eeeeegggg. ..yylyyyyY.. ..wwwwwwww..
wwwwwwwwwww. ......w..... ......n..... .oooon...... .aaannnn.... ...eeeegggg. ..ylyyyyyY.. .wwwwrwwwww.
wsssssssww.. ..y..w...... .....n...... ..oonoo..... ....nnn..... ..bbbbb.gg.. ..yyyyyyyY.. .wwwwrwwwww.
wwwwwwwwww.. ...yw....... .r..n....... ...noooo.... ...nnnnaa... .bbbbbb.gg.. ..yyyyyyYY.. .wwwwrrrwww.
wssssssaww.. ..ywy....... .rrn........ ..n.oo...... ..nn..aaaa.. .ebbbbe..... ...yyyyYY... .wwwwwwwwww.
wwwwwwwwa... .nn.y....... .rnrr....... rrn..o...... .nn....a.aa. ..BBBB...... ....YYYY.... ..wwwwwwww..
wsssssswa... nn...y...... .nrr........ .rr......... nn......aa.. ..B..B...... ............ ...wwwwww...
wwwwwwwwa... n........... n........... r.r......... n........... ..N..N...... ............ ............
............ ............ ............ ............ ............ ............ ............ ............`];

class PixelFont {
    // { char: { px: Px, w, top } } where top is the height of the picture's first row above the baseline
    static letters() {
        const out = {};
        for (const block of LETTERS) {
            const [head, ...rows] = block.trim().split('\n'), cells = rows.map(r => r.split(' '));
            [...head].forEach((ch, i) => { out[ch] = cells.map(r => r[i] || ''); });
        }
        return out;
    }
    // Dark edge round a small icon, so that it also shows on yellow and light buttons
    static outline(p) {
        const src = p.buf.slice(), ink = PAL_NAMES.indexOf('ink') + 1, has = (x, y) => x >= 0 && y >= 0 && x < p.w && y < p.h && src[y * p.w + x];
        for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (!has(x, y) && (has(x - 1, y) || has(x + 1, y) || has(x, y - 1) || has(x, y + 1))) p.buf[y * p.w + x] = ink;
    }
    static icons() {
        const out = {};
        for (const block of ICONS) {
            const [head, ...rows] = block.trim().split('\n'), cells = rows.map(r => r.split(' '));
            head.split(' ').forEach((ch, i) => { const p = new Px(12, 12); p.map(0, 0, cells.map(r => r[i]), IK); PixelFont.outline(p); out[ch.codePointAt(0)] = p; });
        }
        const copy = (to, from, swap) => { const p = new Px(12, 12); p.buf = out[from.codePointAt(0)].buf.slice(); if (swap) p.recolor(c => swap[c] || c); out[to.codePointAt(0)] = p; };
        copy('👢', '🥾', { e4: 'p2', e6: 'p3', d2: 'y2' });
        copy('🔴', '🟡', { y1: 'r1', y2: 'r2', y3: 'r3' }); copy('🟢', '🟡', { y1: 'g1', y2: 'g2', y3: 'g3' }); copy('🔵', '🟡', { y1: 'b1', y2: 'b2', y3: 'b3' }); copy('⚪', '🟡', { y1: 'w', y2: 's1', y3: 's2' });
        return out;
    }

    // Item pictures (16 x 16), one private character per item type
    static itemIcon(tpl) {
        const id = GearArt.id(tpl), tier = { archmage: 'Desert', windrunner: 'Forest', sage: 'Desert' }, p = new Px(16, 16, 8, 8), r = Object.assign({}, GEAR_RAMPS.Plains), a = BUILD_ACCENT(id);
        const fam = { r2: ['r2', 'r3', 'r4'], g2: ['g2', 'g3', 'g4'], p2: ['p1', 'p2', 'p3'], y3: ['y2', 'y3', 'y4'], b2: ['b1', 'b2', 'b3'], c2: ['c1', 'c2', 'c3'] }[a], M = fam || r.metal, T = a ? 'y2' : 'd2';
        if (id === 'wooden_arrows' || id === 'bodkin_arrows') { const t = id === 'bodkin_arrows' ? 's2' : 'w', f = id === 'bodkin_arrows' ? 'r2' : 'g2'; for (const [dx, dy] of [[-3, -1], [1, 3]]) { p.line('d3', dx - 3, dy + 3, dx + 4, dy - 4); p.dots(t, dx + 5, dy - 5, dx + 5, dy - 4, dx + 4, dy - 5, dx + 5, dy - 3, dx + 3, dy - 5).dots(f, dx - 4, dy + 2, dx - 5, dy + 3, dx - 2, dy + 4, dx - 3, dy + 5, dx - 4, dy + 4); } return p; }
        if (tpl.slot === 'mainHand' || /knife|dagger/.test(id)) {
            r.gem = 'b2';
            // Drawn at full size, leaning to the right, then fitted to the square
            const big = new Px(44, 44, 14, 30); big.save().turn(0.78); GearArt.weapon(big, id, r); big.restore();
            let x0 = 44, y0 = 44, x1 = 0, y1 = 0; big.buf.forEach((c, i) => { if (c) { const x = i % 44, y = i / 44 | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } });
            // Long weapons lose part of the handle, never the head
            const w = Math.min(16, x1 - x0 + 1), h = Math.min(16, y1 - y0 + 1), px = (16 - w) >> 1, py = (16 - h) >> 1;
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.buf[(y + py) * 16 + x + px] = big.buf[(y0 + y) * 44 + (x1 - w + 1) + x];
            return p;
        }
        if (tpl.subtype === 'shield') { GearArt.shield(p, id, Object.assign(r, { gem: 'b2', trim: 'y2' })); return p; }
        const slot = tpl.slot;
        if (slot === 'boots') { p.poly(M, [-4, -6], [1, -6], [1, 1], [6, 2], [6, 6], [-4, 6]).line(T, -4, -5, 0, -5).line('e8', -4, 6, 6, 6); }
        else if (slot === 'trousers') { p.poly(M, [-5, -6], [5, -6], [6, 7], [1, 7], [0, -1], [-1, 7], [-6, 7]).line(T, -5, -6, 4, -6); }
        else if (slot === 'chest') { p.poly(M, [-7, -5], [-3, -7], [0, -5], [3, -7], [7, -5], [6, 0], [4, 0], [5, 7], [-5, 7], [-4, 0], [-6, 0]).line(T, -4, 3, 4, 3).line(T, 0, -4, 0, 1); }
        else if (slot === 'cloak') { p.poly(M, [-3, -7], [3, -7], [7, 7], [3, 6], [0, 7], [-3, 6], [-7, 7]).line(M[2], -2, -2, -3, 5).line(M[2], 2, -2, 3, 5).rect(T, -2, -7, 4, 2); }
        else if (slot === 'head') { p.ball(0, 0, 6.4, 7, M).rect('ink', -4, 0, 8, 2).rect(M[2], -1, 2, 2, 5).line(T, -6, -1, 5, -1); if (/crown|circlet/.test(id)) { p.buf.fill(0); p.poly(['y1', 'y2', 'y3'], [-7, 4], [-7, -4], [-4, 0], [0, -6], [4, 0], [7, -4], [7, 4]).dots(M[1], 0, 1, -1, 1, -5, 1, 4, 1); } if (/hood/.test(id)) p.ball(0, 2, 4, 4, 'ink'); }
        else if (slot === 'ring') { p.ball(0, 2, 5.4, 5.4, ['y1', 'y2', 'y3']); for (let y = -1; y < 6; y++) for (let x = -3; x < 3; x++) if (x * x + (y - 2) ** 2 < 11) p.buf[(y + 8) * 16 + x + 8] = 0; p.poly(M, [0, -8], [4, -5], [0, -1], [-4, -5]); }
        else if (slot === 'amulet') { for (let i = 0; i <= 16; i++) { const t = i / 16 * Math.PI; p.dot(Math.round(-Math.cos(t) * 6), Math.round(-7 + Math.sin(t) * 8), 'y2'); } p.poly(M, [0, 0], [4, 3], [0, 8], [-4, 3]); }
        else return null;
        return p;
    }
    static assignItemIcons() {
        const out = {}; let code = 0xE000;
        PixelFont.itemCode = {};
        for (const t of PixelFont.templates()) {
            const id = GearArt.id(t), px = !PixelFont.itemCode[id] && PixelFont.itemIcon(t);
            if (px) { out[code] = px; PixelFont.itemCode[id] = String.fromCharCode(code++); }
            if (PixelFont.itemCode[id]) t.icon = PixelFont.itemCode[id];
        }
        return out;
    }
    static templates() { return typeof BASE_EQUIPMENT_CATALOG === 'undefined' ? [] : BASE_EQUIPMENT_CATALOG; }
    // Picture for an item, including ones saved by earlier versions
    static iconFor(item) { return (item && PixelFont.itemCode && PixelFont.itemCode[GearArt.id(item)]) || (item && item.icon); }

    // Gives items from saves made by earlier versions their new picture
    static refreshIcons(root, seen = new Set()) {
        if (!root || typeof root !== 'object' || seen.has(root)) return;
        seen.add(root);
        if (typeof root.icon === 'string' && root.templateId) root.icon = PixelFont.iconFor(root);
        for (const v of Object.values(root)) if (v && typeof v === 'object') PixelFont.refreshIcons(v, seen);
    }

    // ---- TrueType file, written by hand ----
    static build(family, tall, icons) {
        const U = 100, glyphs = [{ rects: [], adv: 5 }], cmap = new Map(), color = [];
        const add = (rects, adv) => { glyphs.push({ rects, adv }); return glyphs.length - 1; };
        // Neighbouring pixels in a row are joined, and equal rows stacked, to keep outlines short
        const toRects = (w, h, on, top) => {
            const open = new Map(), out = [];
            for (let y = 0; y <= h; y++) {
                const now = new Map();
                if (y < h) for (let x = 0; x < w; x++) if (on(x, y)) { const s = x; while (x < w && on(x, y)) x++; now.set(s + ':' + x, true); }
                for (const [k, y0] of [...open]) if (!now.has(k)) { const [a, b] = k.split(':').map(Number); out.push([a, top - y, b, top - y0]); open.delete(k); }
                for (const k of now.keys()) if (!open.has(k)) open.set(k, y);
            }
            return out;
        };
        const stretch = tall ? [0, 1, 1, 2, 3, 4, 5, 5, 6, 7, 8] : [0, 1, 2, 3, 4, 5, 6, 7, 8];
        for (const [ch, src] of Object.entries(PixelFont.letters())) {
            const rows = stretch.filter(i => src[i] !== undefined).map(i => src[i]), w = Math.max(...src.map(r => r.length));
            cmap.set(ch.codePointAt(0), add(toRects(w, rows.length, (x, y) => rows[y][x] === '#', tall ? 9 : 7), w + 1));
        }
        cmap.set(32, add([], tall ? 4 : 3)); cmap.set(160, cmap.get(32)); cmap.set(0x200D, add([], 0)); cmap.set(0xFE0F, cmap.get(0x200D));
        const used = [];
        for (const [code, px] of Object.entries(icons)) {
            const set = [...new Set(px.buf)].filter(Boolean), top = (tall ? 10 : 9) + (px.h - 12) / 2;
            // Outlines are worked out once and only moved for the second size
            if (!px.outlines) px.outlines = [toRects(px.w, px.h, (x, y) => !!px.buf[y * px.w + x], 0), ...set.map(c => toRects(px.w, px.h, (x, y) => px.buf[y * px.w + x] === c, 0))];
            const place = i => px.outlines[i].map(r => [r[0], r[1] + top, r[2], r[3] + top]), base = add(place(0), px.w + 1);
            const layers = set.map((c, i) => { if (!used.includes(c)) used.push(c); return [add(place(i + 1), px.w + 1), used.indexOf(c)]; });
            cmap.set(Number(code), base); color.push([base, layers]);
        }
        // Byte writing
        const W = () => { const b = []; return { b, u8: v => b.push(v & 255), u16(v) { b.push(v >> 8 & 255, v & 255); }, u32(v) { b.push(v >>> 24, v >> 16 & 255, v >> 8 & 255, v & 255); }, tag(s) { for (const c of s) b.push(c.charCodeAt(0)); } }; };
        const n = glyphs.length, em = (tall ? 14 : 10) * U, asc = (tall ? 11 : 8) * U, desc = (tall ? 3 : 2) * U, glyf = W(), loca = W(), hmtx = W();
        let maxPts = 4, maxCont = 1, maxAdv = 0;
        for (const g of glyphs) {
            loca.u32(glyf.b.length); hmtx.u16(g.adv * U); maxAdv = Math.max(maxAdv, g.adv * U);
            const R = g.rects; g.lsb = R.length ? Math.min(...R.map(r => r[0])) * U : 0; hmtx.u16(g.lsb);
            if (!R.length) continue;
            maxPts = Math.max(maxPts, R.length * 4); maxCont = Math.max(maxCont, R.length);
            glyf.u16(R.length); glyf.u16(g.lsb); glyf.u16(Math.min(...R.map(r => r[1])) * U); glyf.u16(Math.max(...R.map(r => r[2])) * U); glyf.u16(Math.max(...R.map(r => r[3])) * U);
            R.forEach((_, i) => glyf.u16(i * 4 + 3)); glyf.u16(0);
            for (let i = 0; i < R.length * 4; i++) glyf.u8(1);
            const pts = R.flatMap(([x0, y0, x1, y1]) => [[x0, y0], [x0, y1], [x1, y1], [x1, y0]]);
            for (const k of [0, 1]) { let last = 0; for (const p of pts) { glyf.u16((p[k] - last) * U); last = p[k]; } }
            while (glyf.b.length % 4) glyf.u8(0);
        }
        loca.u32(glyf.b.length);
        const T = {}, t = (name, f) => { const w = W(); f(w); T[name] = w.b; };
        T.glyf = glyf.b; T.loca = loca.b; T.hmtx = hmtx.b;
        t('head', w => { w.u32(0x10000); w.u32(0x10000); w.u32(0); w.u32(0x5F0F3CF5); w.u16(3); w.u16(em); w.u32(0); w.u32(0); w.u32(0); w.u32(0); w.u16(0); w.u16(-desc); w.u16(17 * U); w.u16(13 * U); w.u16(0); w.u16(8); w.u16(2); w.u16(1); w.u16(0); });
        t('hhea', w => { w.u32(0x10000); w.u16(asc); w.u16(-desc); w.u16(0); w.u16(maxAdv); w.u16(0); w.u16(0); w.u16(maxAdv); w.u16(1); for (let i = 0; i < 6; i++) w.u16(0); w.u16(0); w.u16(n); });
        t('maxp', w => { w.u32(0x10000); w.u16(n); w.u16(maxPts); w.u16(maxCont); w.u16(0); w.u16(0); w.u16(1); for (let i = 0; i < 8; i++) w.u16(0); });
        const codes = [...cmap.keys()].sort((a, b) => a - b), bmp = codes.filter(c => c < 0xFFFF);
        t('OS/2', w => { w.u16(4); w.u16(6 * U); w.u16(400); w.u16(5); w.u16(0); for (const v of [500, 500, 0, 100, 500, 500, 0, 300, 50, 300]) w.u16(v); w.u16(0); for (let i = 0; i < 10; i++) w.u8(0); w.u32(1); w.u32(0); w.u32(0); w.u32(0); w.tag('OAKH'); w.u16(0x40); w.u16(bmp[0]); w.u16(bmp[bmp.length - 1]); w.u16(asc); w.u16(-desc); w.u16(0); w.u16(asc); w.u16(desc); w.u32(1); w.u32(0); w.u16((tall ? 6 : 5) * U); w.u16((tall ? 9 : 7) * U); w.u16(0); w.u16(32); w.u16(1); });
        t('cmap', w => {
            const seg = []; for (const c of bmp) { const s = seg[seg.length - 1]; if (s && c === s[1] + 1 && cmap.get(c) === cmap.get(s[0]) + c - s[0]) s[1] = c; else seg.push([c, c]); } seg.push([0xFFFF, 0xFFFF]);
            const len4 = 16 + seg.length * 8, grp = codes.length;
            w.u16(0); w.u16(2); w.u16(3); w.u16(1); w.u32(20); w.u16(3); w.u16(10); w.u32(20 + len4);
            const s2 = seg.length * 2, p2 = 2 ** Math.floor(Math.log2(seg.length)) * 2; w.u16(4); w.u16(len4); w.u16(0); w.u16(s2); w.u16(p2); w.u16(Math.log2(p2 / 2)); w.u16(s2 - p2);
            seg.forEach(s => w.u16(s[1])); w.u16(0); seg.forEach(s => w.u16(s[0])); seg.forEach(s => w.u16(s[0] === 0xFFFF ? 1 : cmap.get(s[0]) - s[0])); seg.forEach(() => w.u16(0));
            w.u16(12); w.u16(0); w.u32(16 + grp * 12); w.u32(0); w.u32(grp); for (const c of codes) { w.u32(c); w.u32(c); w.u32(cmap.get(c)); }
        });
        t('name', w => { const names = [[1, family], [2, 'Regular'], [4, family], [6, family.replace(/ /g, '')]]; w.u16(0); w.u16(names.length); w.u16(6 + names.length * 12); let o = 0; for (const [id, s] of names) { w.u16(3); w.u16(1); w.u16(0x409); w.u16(id); w.u16(s.length * 2); w.u16(o); o += s.length * 2; } for (const [, s] of names) for (const c of s) w.u16(c.charCodeAt(0)); });
        t('post', w => { w.u32(0x30000); w.u32(0); w.u16(-100); w.u16(100); w.u32(0); for (let i = 0; i < 4; i++) w.u32(0); });
        color.sort((a, b) => a[0] - b[0]);
        t('COLR', w => { const total = color.reduce((s, c) => s + c[1].length, 0); w.u16(0); w.u16(color.length); w.u32(14); w.u32(14 + color.length * 6); w.u16(total); let at = 0; for (const [g, l] of color) { w.u16(g); w.u16(at); w.u16(l.length); at += l.length; } for (const [, l] of color) for (const [g, c] of l) { w.u16(g); w.u16(c); } });
        t('CPAL', w => { w.u16(0); w.u16(used.length); w.u16(1); w.u16(used.length); w.u32(14); w.u16(0); for (const c of used) { const [r, g, b] = PAL_RGB[c - 1]; w.u8(b); w.u8(g); w.u8(r); w.u8(255); } });
        const tags = Object.keys(T).sort(), out = W(), p2 = 2 ** Math.floor(Math.log2(tags.length));
        const sum = b => { let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + ((b[i] << 24 | (b[i + 1] || 0) << 16 | (b[i + 2] || 0) << 8 | (b[i + 3] || 0)) >>> 0)) >>> 0; return s; };
        out.u32(0x10000); out.u16(tags.length); out.u16(p2 * 16); out.u16(Math.log2(p2)); out.u16((tags.length - p2) * 16);
        let off = 12 + tags.length * 16; for (const k of tags) { out.tag(k); out.u32(sum(T[k])); out.u32(off); out.u32(T[k].length); off += T[k].length + 3 & ~3; }
        const bytes = new Uint8Array(off); bytes.set(out.b); let at = 12 + tags.length * 16; for (const k of tags) { bytes.set(T[k], at); at += T[k].length + 3 & ~3; }
        return bytes.buffer;
    }
    static install() {
        if (typeof document === 'undefined' || typeof FontFace === 'undefined' || !document.fonts) return;
        const icons = Object.assign(PixelFont.icons(), PixelFont.assignItemIcons());
        for (const [family, tall] of [['Oakhaven', false], ['Oakhaven Tall', true]]) {
            const face = new FontFace(family, PixelFont.build(family, tall, icons));
            document.fonts.add(face);
            face.load().catch(e => console.warn('Pixel font not available:', e.message));
        }
    }
}

if (typeof window !== 'undefined') { window.PixelFont = PixelFont; PixelFont.install(); }
// =========================================================================
// BATTLE SCENES: 144 x 64 pixels, ground line at y = 57
// =========================================================================
const SCENE = { W: 144, H: 64, GROUND: 57, HERO_X: 58, MOB_X: 84 };

class BattleBackdrop {
    static canvas(biome, isBoss, side) {
        const flip = side === 'right';
        return FrameStore.get(`scene:${biome}:${!!isBoss}:${flip}`, () => { const p = new Px(SCENE.W, SCENE.H); BattleBackdrop.paint(p, biome, isBoss, flip ? 7 : 3); return p.canvas(); });
    }
    static draw(ctx, biome, isBoss, side) { ctx.drawImage(BattleBackdrop.canvas(biome, isBoss, side), 0, 0); }

    // Bands of flat colour; one row of checkerboard softens each join
    static bands(p, y0, y1, cols) {
        const n = cols.length, h = (y1 - y0) / n;
        for (let y = y0; y < y1; y++) for (let x = 0; x < p.w; x++) {
            const i = Math.min(n - 1, Math.floor((y - y0) / h)), next = Math.min(n - 1, Math.floor((y + 1 - y0) / h));
            p.put(x, y, cols[next !== i && (x + y) % 2 ? next : i]);
        }
    }
    static ridge(p, base, amp, step, seed, ramp, peak) {
        const h = (i) => { const v = Math.sin((i + seed) * 12.9898) * 43758.5453; return v - Math.floor(v); };
        for (let i = -1; i * step < p.w + step; i++) {
            const x = i * step + h(i) * step * 0.4, t = base - amp * (0.45 + 0.55 * h(i + 50)), w = step * (0.7 + h(i + 90) * 0.4);
            if (peak) { p.poly(ramp, [x - w, base + 1], [x, t], [x + w, base + 1]); if (peak !== true) p.poly(peak, [x - w * 0.24, t + (base - t) * 0.24 + 1], [x, t], [x + w * 0.24, t + (base - t) * 0.24 + 1], [x + w * 0.08, t + (base - t) * 0.2], [x, t + (base - t) * 0.32]); }
            else p.ball(x, base + 2, w, base - t + 2, ramp, 0, [-99, base]);
        }
    }
    static paint(p, biome, isBoss, seed) {
        const W = p.w, H = p.h, G = Math.round(H * 0.72), r = MapArt.rng(seed * 31 + biome.length);
        const B = BattleBackdrop, sky = isBoss ? ['r4', 'r4', 'r3', 'r3', 'y4'] : null;
        if (biome === 'Forest') {
            B.bands(p, 0, G, sky || ['f4', 'f3', 'f3', 'f2']);
            for (const [col, n, hh, s] of [[isBoss ? 'p4' : 'f2', 13, 40, 9], [isBoss ? 'e8' : 'f3', 9, 48, 12], ['f4', 6, 56, 14]]) for (let i = 0; i < n; i++) { const x = (i + 0.5) * W / n + (r() - 0.5) * 8, t = G - hh * (0.7 + r() * 0.3); for (let k = 0; k < 4; k++) p.poly(col, [x, t + k * hh * 0.17], [x + s * (0.45 + k * 0.17), t + (k + 1.4) * hh * 0.2], [x - s * (0.45 + k * 0.17), t + (k + 1.4) * hh * 0.2]); p.rect(col, x - 1, t, 2, G - t); }
            B.floor(p, G, ['f2', 'f3'], 'f1', 'f4', r); for (let i = 0; i < 5; i++) { const x = r() * W | 0, y = G + 4 + r() * (H - G - 6) | 0; p.rect('r2', x, y, 3, 1).dot(x + 1, y - 1, 'r1').dot(x + 1, y + 1, 'd1'); }
        } else if (biome === 'Desert') {
            B.bands(p, 0, G, sky || ['b2', 'b1', 'd1', 'y1', 'y2']);
            p.ball(W * 0.76, 11, 6, 6, isBoss ? 'r2' : 'w');
            for (const [x, w, h] of [[14, 13, 20], [50, 8, 27], [118, 17, 23], [90, 6, 14]]) { const x2 = (x + seed * 11) % W; p.poly(['d3', 'y4', 'e5'], [x2 - w, G], [x2 - w * 0.75, G - h], [x2 + w * 0.7, G - h], [x2 + w, G]); for (let k = 4; k < h; k += 5) p.line('e5', x2 - w * 0.8, G - k, x2 + w * 0.8, G - k); }
            B.ridge(p, G + 1, 9, 38, seed, ['d2', 'd3', 'd3']); B.floor(p, G, ['d2', 'd3'], 'd1', 'd4', r, 'wave');
        } else if (biome === 'Hills') {
            B.bands(p, 0, G, sky || ['s3', 's2', 's2', 's1', 'd1']);
            for (let i = 0; i < 4; i++) { const x = r() * W, y = 5 + r() * 12; p.limb(isBoss ? 'r3' : 's1', [x - 8, y, 2], [x, y - 1, 3], [x + 9, y, 2]); }
            B.ridge(p, G, 24, 40, seed, isBoss ? ['r4', 'p4', 'p4'] : ['o2', 'o3', 'o3']);
            const tx = seed === 7 ? 26 : 112; p.rect(['s2', 's3', 's4'], tx, G - 32, 9, 30); for (let i = 0; i < 3; i++) p.rect('s3', tx - 1 + i * 4, G - 35, 3, 4); p.rect('y2', tx + 4, G - 26, 2, 3); p.line('s4', tx, G - 14, tx + 8, G - 14);
            B.ridge(p, G + 2, 13, 34, seed + 5, ['o1', 'o2', 'o3']); B.floor(p, G, ['o2', 'o3'], 'o1', 'o4', r);
        } else if (biome === 'Mountains') {
            B.bands(p, 0, G, sky || ['b5', 'b5', 'b4', 'b4', 's3']);
            for (let i = 0; i < 26; i++) p.put(r() * W | 0, r() * 24 | 0, i % 4 ? 's2' : 'w');
            B.ridge(p, G, 40, 36, seed, isBoss ? ['r3', 'r4', 'p4'] : ['s3', 's4', 's5'], isBoss ? ['y3', 'r2'] : ['w', 's1']); B.ridge(p, G + 1, 24, 24, seed + 3, ['s3', 's4', 's5'], ['w', 'w']); B.floor(p, G, ['s2', 's3'], 'w', 's4', r);
        } else {
            B.bands(p, 0, G, sky || ['b3', 'b2', 'b2', 'b1', 'b1']);
            for (let i = 0; i < 4; i++) { const x = (i * 41 + seed * 9) % W, y = 7 + r() * 13; p.ball(x, y, 7, 3.4, isBoss ? 'r2' : 'w').ball(x + 7, y + 1, 5, 2.6, isBoss ? 'r2' : 'w').ball(x - 6, y + 1.4, 5, 2.2, isBoss ? 'r2' : 'w'); }
            B.ridge(p, G, 17, 44, seed, isBoss ? ['g4', 'g5', 'g5'] : ['g2', 'g3', 'g3']);
            for (let i = 0; i < 7; i++) { const x = r() * W, y = G - 1 - r() * 5; p.ball(x, y - 5, 4.4, 5, ['g2', 'g3', 'g4']).rect('e6', x - 0.5, y - 1, 1, 3); }
            B.floor(p, G, ['g2', 'g3'], 'g1', 'g4', r); for (let i = 0; i < 9; i++) p.put(r() * W | 0, G + 3 + r() * (H - G - 4) | 0, ['r2', 'y2', 'w'][i % 3]);
        }
    }
    static floor(p, G, [top, low], hi, lo, r, kind) {
        const mid = G + 8;
        for (let y = G; y < p.h; y++) for (let x = 0; x < p.w; x++) p.put(x, y, y < mid ? top : y === mid ? (x % 2 ? top : low) : low);
        for (let x = 0; x < p.w; x++) p.put(x, G, (x * 7) % 5 < 3 ? hi : top);
        for (let i = 0; i < 46; i++) { const x = r() * p.w | 0, y = G + 3 + r() * (p.h - G - 3) | 0, c = r() < 0.5 ? hi : lo; if (kind === 'wave') p.line(c, x, y, x + 4 + r() * 5, y); else p.dots(c, x, y, x, y - 1, x + 2, y); }
    }
}

// One battle panel: scenery, shadow, fighter and effects
class BattleScene {
    static put(ctx, img, x, y, flip) { if (!flip) return ctx.drawImage(img, x, y); ctx.save(); ctx.translate(x + img.width, y); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0); ctx.restore(); }
    static shadow(ctx, x, w) {
        ctx.drawImage(FrameStore.get('shadow:' + w, () => { const p = new Px(w * 2 + 2, 9, w + 1, 4); return p.haze('ink', 0, 0, w, 3.6).canvas(); }), Math.round(x) - w - 1, SCENE.GROUND - 5);
    }
    static hero(ctx, player, anim, f, x = 0, flip = false) {
        if (anim !== 'gone') BattleScene.shadow(ctx, SCENE.HERO_X + x, 11);
        const img = HeroSprite.frame(player, 'side', anim, f), X = SCENE.HERO_X + Math.round(x);
        BattleScene.put(ctx, img, flip ? X - (HeroSprite.W - HeroSprite.OX) : X - HeroSprite.OX, SCENE.GROUND - HeroSprite.OY, flip);
    }
    static mob(ctx, mob, anim, f, x = 0, tick = 0) {
        if (mob && (mob.isForsakenHero || mob.id === 'forsaken_hero')) return BattleScene.forsaken(ctx, mob, anim, f, x, tick);
        const kind = MonsterSpriteRenderer.kind(mob), X = SCENE.MOB_X + Math.round(x);
        if (mob && (mob.isBoss || mob.isSpecial) && anim !== 'death') BattleScene.aura(ctx, X, mob.isBoss ? 'r2' : 'y2', tick);
        if (!(anim === 'death' && CREATURES[kind].dies === 'fade')) BattleScene.shadow(ctx, X, /slime|goblin|skeleton|witch|pixie|raider|mummy|elemental|djinn/.test(kind) ? 14 : 22);
        ctx.drawImage(CreatureArt.frame(kind, anim, f, kind === 'elemental' ? (mob && mob.elementType) || 'Fire' : ''), X - CreatureArt.OX, SCENE.GROUND - CreatureArt.OY);
    }
    // Ring of rising sparks behind bosses and special creatures
    static aura(ctx, x, c, tick) {
        const f = Math.floor(tick / 6) % 8;
        ctx.drawImage(FrameStore.get(`aura:${c}:${f}`, () => {
            const p = new Px(96, 62, 48, 58), d = c === 'r2' ? 'r3' : 'y4';
            for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, rise = (i * 5 + f * 4) % 32, x = Math.round(Math.cos(a) * (32 + (i % 3) * 5)), y = -4 - rise - (i % 4) * 5; p.rect(rise < 16 ? c : d, x, y, 2, rise < 10 ? 3 : 2); }
            return p.canvas();
        }), x - 48, SCENE.GROUND - 58);
    }
    static forsaken(ctx, mob, anim, f, x, tick) {
        const proxy = Object.assign({ gear: {}, canFly: false }, mob.heroVisualProxy, { eyesGlow: true }), X = SCENE.MOB_X + Math.round(x);
        if (anim !== 'death') BattleScene.aura(ctx, X, 'r2', tick);
        BattleScene.shadow(ctx, X, 13);
        BattleScene.put(ctx, HeroSprite.frame(proxy, 'side', anim, Math.min(f, HeroSprite.FRAMES[anim] - 1)), X - (HeroSprite.W - HeroSprite.OX), SCENE.GROUND - HeroSprite.OY, true);
    }
}

class MonsterSpriteRenderer {
    static kind(mob) {
        const id = (mob && mob.id) || '', name = (mob && mob.name) || '';
        if (CREATURES[id]) return id;
        const find = [[/Dragon/, 'ancient_dragon'], [/Alpha/, 'alpha_wolf'], [/Wolf/, 'wolf'], [/Treasure/, 'treasure_goblin'], [/Goblin/, 'goblin'], [/Boar/, 'boar'], [/Skeleton/, 'skeleton'], [/Spider/, 'giant_spider'], [/Treant/, 'treant'], [/Witch/, 'witch'], [/Pixie/, 'pixie'], [/Druid/, 'druid'], [/Beat|Beet/, 'fire_beatle'], [/Worm/, 'sand_worm'], [/Scorpion/, 'giant_scorpion'], [/Djinn/, 'djinn'], [/Raider|Stalker/, 'raider'], [/Mummy/, 'mummy'], [/Griffin/, 'griffin'], [/Harp/, 'harpee'], [/Elemental/, 'elemental'], [/Golem/, 'stone_golem'], [/Cyclops/, 'cyclops'], [/Troll/, 'troll'], [/Ogre|Hill Giant/, 'ogre'], [/Giant/, 'giant'], [/Titan/, 'titan'], [/Wyvern|Drake/, 'wyvern'], [/Behemoth/, 'behemoth']].find(([r]) => r.test(name));
        return find ? find[1] : 'slime';
    }
}

class TownArt {
    static vista(biome) {
        const p = new Px(240, 56);
        BattleBackdrop.paint(p, biome, false, 5);
        const G = 40, R = MapArt.ROADS[biome] || MapArt.ROADS.Plains;
        p.poly(R[1], [112, G + 4], [128, G + 4], [142, 56], [92, 56]).poly(R[0], [114, G + 5], [126, G + 5], [137, 56], [99, 56]);
        const town = MapArt.townPx(biome, 1);
        p.stampOver(town, 120 - town.ox, G + 10 - town.oy);
        const c = p.canvas(), big = document.createElement('canvas');
        big.width = 960; big.height = 224; big.className = 'town-vista';
        blitPixels(big.getContext('2d'), c, 0, 0, 960, 224);
        return big;
    }
    static goodman(ctx, size, stare) {
        const p = new Px(24, 24, 12, 12);
        for (let y = -12; y < 12; y++) for (let x = -12; x < 12; x++) p.put(x, y, y > 7 ? 'g3' : y > 6 ? 'g2' : (x * x + (y + 2) ** 2 > 130 && (x + y) % 2) ? 'y4' : 'y3');
        p.part(q => { q.poly(['g3', 'g4', 'g5'], [-10, 13], [-8, 7], [8, 7], [10, 13]); q.rect('d1', -2, 7, 4, 5); });
        p.part(q => { q.ball(0, 0, 7, 7.4, ['e2', 'e3', 'e5']); });
        p.part(q => { q.poly(['w', 'w', 's1'], [-7, 1], [-2, 3], [2, 3], [7, 1], [6, 7], [2, 11], [-2, 11], [-6, 7]); q.line('s2', -2, 7, -1, 9).line('s2', 2, 6, 1, 8); });
        p.ball(0, 1.4, 1.6, 1.6, ['e2', 'e4', 'e4']);
        if (stare) p.rect('w', -5, -2, 3, 3).rect('w', 2, -2, 3, 3).dots('ink', -4, -1, 3, -1).line('ink', -2, 5, 1, 5);
        else p.dots('ink', -5, -1, -4, -2, -3, -1, 2, -1, 3, -2, 4, -1).line('r4', -2, 5, 1, 5).dots('r2', -1, 5, 0, 5).dots('r1', -6, 1, 5, 1);
        p.part(q => { q.poly(['y1', 'y2', 'y4'], [-12, -4], [-5, -6], [5, -6], [12, -4], [6, -3], [-6, -3]); q.poly(['y1', 'y2', 'y4'], [-6, -5], [-5, -11], [5, -11], [6, -5]); q.rect('r3', -6, -7, 12, 2); });
        blitPixels(ctx, p.canvas(), 0, 0, size, size);
    }
}

Object.assign(HeroBattlerRenderer, {
    // Hero standing in a w x h canvas. opts: view, anim, frame, scale, light (gear slot to edge in gold)
    drawHero(ctx, player, w = 120, h = 120, tick = 0, opts = {}) {
        if (!ctx) return;
        const o = opts || {}, anim = o.anim || 'idle', n = HeroSprite.FRAMES[anim], k = o.scale || Math.max(1, Math.floor(h / 38)), f = o.frame === undefined ? Math.floor(tick / 12) % n : o.frame;
        blitPixels(ctx, HeroSprite.frame(player, o.view || 'down', anim, f, o.light), Math.round(w / 2 - HeroSprite.OX * k), Math.round(h - k * (HeroSprite.OY + (o.lift === undefined ? 4 : o.lift))), HeroSprite.W * k, HeroSprite.H * k);
    },
    // Face, headgear and shoulders, filling the canvas
    drawPortrait(ctx, player, w = 48, h = 48) {
        if (!ctx) return;
        ctx.clearRect(0, 0, w, h);
        const bare = Object.assign({}, player, { equipment: null, gear: Object.assign({}, HeroBattlerRenderer.getGearSlots(player), { mainHand: null, offHand: null }), canFly: false });
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(HeroSprite.frame(bare, 'down', 'idle', 0), HeroSprite.OX - 11, HeroSprite.OY - 28, 22, 22, 0, 0, w, h);
    }
});

// =========================================================================
// BATTLE EFFECTS: small pixel pictures that pop up over a fighter
// =========================================================================
class CombatVFXRenderer {
    static STAR = ['..#..', '..#..', '#####', '.###.', '#...#'];
    static icon(type) {                                       // one still picture per effect, 20 x 20
        return FrameStore.get('fxicon:' + type, () => {
            const p = new Px(22, 22, 11, 11), bolt = (R) => p.poly(R, [2, -10], [-6, 1], [-1, 1], [-3, 10], [6, -2], [1, -2], [4, -10]);
            if (type === 'stun') { p.map(-2, -8, CombatVFXRenderer.STAR, { '#': 'y2' }).map(-9, 0, CombatVFXRenderer.STAR, { '#': 'y1' }).map(4, 1, CombatVFXRenderer.STAR, { '#': 'y3' }); }
            if (type === 'bleed') { p.poly(['r1', 'r2', 'r3'], [0, -9], [6, 2], [4, 7], [-4, 7], [-6, 2]).ball(0, 3, 6, 5, ['r1', 'r2', 'r3']).dots('w', -3, 1, -3, 2); }
            if (type === 'poison') { p.ball(0, -2, 7, 6.4, ['w', 'g1', 'g2']).rect(['w', 'g1', 'g2'], -4, 2, 8, 5).ball(-3, -2, 2, 2.2, 'ink').ball(3, -2, 2, 2.2, 'ink').dots('ink', -1, 2, 0, 2, -3, 6, -1, 6, 1, 6); }
            if (type === 'dodge') { for (const [y, l] of [[-6, 8], [-1, 12], [4, 9]]) p.limb(['w', 'b1', 'b2'], [-l / 2 - 2, y, 1.6], [l / 2, y - 1, 1.4], [l / 2 + 2, y - 4, 1]); }
            if (type === 'block') p.poly(['w', 's1', 's3'], [-8, -8], [8, -8], [8, 1], [0, 10], [-8, 1]).line('b2', 0, -6, 0, 7).line('b2', -6, -2, 6, -2);
            if (type === 'unstoppable') { p.ball(3, 3, 6, 6, ['y1', 'y3', 'r2']).limb(['y1', 'y3', 'r2'], [1, 0, 4], [-8, -9, 1]).limb(['y2', 'r2', 'r3'], [-1, 4, 2], [-9, -2, 0.8]).limb(['y2', 'r2', 'r3'], [4, -2, 2], [-1, -10, 0.8]); }
            if (type === 'oppressive') { p.save().turn(0.6); p.rect(['e4', 'e6', 'e7'], -1, -3, 3, 13).rect(['w', 's1', 's3'], -7, -9, 14, 7); p.restore(); }
            if (type === 'clever') { p.poly(['w', 'p1', 'p2'], [0, -10], [2, -2], [10, 0], [2, 2], [0, 10], [-2, 2], [-10, 0], [-2, -2]).dots('y1', -7, -7, 7, 7, 7, -7, -7, 7); }
            if (type === 'double') { bolt(['w', 'y1', 'y2']); }
            if (type === 'chill') { for (let i = 0; i < 6; i++) p.save().turn(i * Math.PI / 3).line('b1', 0, 0, 0, -9).line('w', 0, -6, 2, -8).line('w', 0, -6, -2, -8).restore(); }
            if (type !== 'chill') p.outline(); else p.outline('b3');
            return p.canvas();
        });
    }
    static drawVfx(ctx, vfx, progress) {
        const type = vfx.type, t = Math.max(0, Math.min(0.999, progress)), X = (vfx.target === 'mob' ? SCENE.MOB_X : SCENE.HERO_X), x = Math.round(Math.max(12, Math.min(SCENE.W - 12, X + (vfx.offsetX || 0) * 0.4))), y = Math.round(30 + (vfx.offsetY || 0) * 0.5);
        if (type === 'slash' || type === 'crit') {
            const f = Math.floor(t * 5), big = type === 'crit', dir = vfx.target === 'mob' ? 1 : -1;
            ctx.drawImage(FrameStore.get(`fx:${type}:${f}:${dir}`, () => {
                const p = new Px(64, 60, 32, 30), n = big ? 3 : 1; p.scale(dir, 1);
                const a = [0.15, 0.6, 1, 1, 1][f], b = [0, 0, 0.2, 0.55, 0.85][f];
                for (let k = 0; k < n; k++) { const o = (k - (n - 1) / 2) * 8; const pts = (q) => [-10 + 20 * q + o * 0.5, -11 + 22 * q - Math.sin(q * Math.PI) * 5 - o * 0.3]; for (let q = b; q <= a; q += 0.02) { const [u, v] = pts(q), w = Math.sin((q - b) / Math.max(0.01, a - b) * Math.PI) * (big ? 2 : 1.3); p.ball(u, v, w + 0.4, w + 0.4, big ? (w > 1.2 ? 'w' : 'y2') : 'w'); } }
                if (big && f < 3) for (let i = 0; i < 8; i++) { const c = Math.cos(i * 0.785), s = Math.sin(i * 0.785), r0 = 8 + f * 5; p.line(i % 2 ? 'y2' : 'r2', c * r0, s * r0, c * (r0 + 6), s * (r0 + 6), 2); }
                return p.outline(big ? 'r3' : 'ink').canvas();
            }), x - 32, y + 4 - 30);
            return;
        }
        // Pop up, hold, then blink away
        if (t > 0.72 && Math.floor(t * 40) % 2) return;
        const rise = Math.round(t < 0.2 ? 5 - t * 25 : -(t - 0.2) * 7), s = t < 0.08 ? 11 : 22, img = CombatVFXRenderer.icon(type);
        ctx.drawImage(img, x - (s >> 1), y + rise - (s >> 1), s, s);
        if (type === 'bleed' || type === 'poison') for (let i = 0; i < 3; i++) { ctx.fillStyle = PAL[type === 'bleed' ? 'r2' : 'g1']; ctx.fillRect(x - 8 + i * 7, y + 9 + Math.round(((t * 2 + i * 0.3) % 1) * 12), 2, 2); }
    }
    // Lasting conditions: circling stars, falling drops, rising bubbles, drifting snow
    static drawStatus(ctx, st, side, tick, top) {
        const X = side === 'mob' ? SCENE.MOB_X : SCENE.HERO_X, dot = (c, x, y, w = 2, h = 2) => { ctx.fillStyle = PAL[c]; ctx.fillRect(Math.round(x), Math.round(y), w, h); }, k = Math.floor(tick / 5);
        if (st.stunned) for (let i = 0; i < 3; i++) { const a = k * 0.5 + i * 2.094, x = X + Math.cos(a) * 12, y = top + Math.sin(a) * 3; dot('y2', x - 1, y, 3, 1); dot('y2', x, y - 1, 1, 3); }
        if (st.bleedStacks) for (let i = 0; i < Math.min(5, 1 + st.bleedStacks); i++) dot('r2', X - 10 + (i * 11) % 23, SCENE.GROUND - 24 + ((k * 2 + i * 7) % 22), 1, 2);
        if (st.poisoned) for (let i = 0; i < 4; i++) { const u = (k * 2 + i * 9) % 32; dot(u % 3 ? 'g1' : 'g2', X - 12 + (i * 9) % 26, SCENE.GROUND - 6 - u, u > 20 ? 1 : 2, u > 20 ? 1 : 2); }
        if (st.chilled) for (let i = 0; i < 5; i++) dot(i % 2 ? 'w' : 'b1', X - 16 + (i * 8 + Math.round(Math.sin(k * 0.3 + i) * 2)), SCENE.GROUND - 40 + ((k + i * 11) % 38), 1, 1);
    }
}

if (typeof window !== 'undefined') Object.assign(window, { PAL, Px, GearArt, HeroSprite, CreatureArt, CREATURES, MonsterSpriteRenderer, HeroBattlerRenderer, CombatVFXRenderer, BattleBackdrop, BattleScene, TownArt, FrameStore });
if (typeof module !== 'undefined' && module.exports) module.exports = { MonsterSpriteRenderer, HeroBattlerRenderer, CombatVFXRenderer };
