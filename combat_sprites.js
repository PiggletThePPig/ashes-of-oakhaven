// combat_sprites.js - 8-bit art for Ashes of Oakhaven: palette, pixel engine, hero, creatures, battle scenes and effects
//
// ART RULES (keep to these and new art will match):
//  1. Every colour comes from PAL. Shaded shapes use a ramp of 2-4 PAL colours, light to dark.
//  2. Art is drawn on a coarse grid (24 pixels per map tile, 96 pixels high for the arena) and only ever enlarged, never smoothed.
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
        return String(item.templateId || item.canonicalTemplateId || item.catalogId || item.id || '').toLowerCase();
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
    // busy: a bow or sling without its resting string (the fighter's hand draws it), or a tome lying open
    static weapon(p, id, r, busy = false) {
        const { metal: M, wood: W, trim: T, gem: G } = r, blade = (w, len, tip = 2) => p.poly(M, [-w / 2, -2], [-w / 2, -len + tip], [0, -len], [w / 2, -len + tip], [w / 2, -2]);
        const grip = (len = 3) => p.line(W[1], 0, -1, 0, len - 1), guard = (w, c = T) => p.line(c, -w, -2, w, -2);
        const pole = (top, bottom) => p.line(W[0], -0.5, -top, -0.5, bottom).line(W[2], 0.5, -top, 0.5, bottom);
        switch (id) {
            case 'fists': return;
            case 'goodman_knife': blade(3, 9, 3); p.line('w', -1, -7, -1, -3); grip(); guard(1, 'y2'); return;
            case 'dagger': blade(3, 9, 3); grip(); guard(2); return;
            case 'spell_dagger': p.limb(M, [0, -2, 1.4], [1, -4, 1.4], [-1, -7, 1.3], [0.5, -10, 0.7]); grip(); guard(2); p.dot(0, -2, G); return;
            case 'rapier': p.line(M[0], 0, -14, 0, -2).line(M[1], 1, -11, 1, -2); grip(); p.ball(0.5, -1, 3, 1.6, [T, T, M[2]]); return;
            case 'scimitar': p.poly(M, [-2, -2], [-2, -5], [-3, -9], [-4, -14], [0, -11], [1.5, -7], [1, -2]); grip(); guard(2); return;      // the bulging edge leads the cut, the tip sweeps back
            case 'longsword': blade(4, 18, 3); p.line(M[2], 0, -14, 0, -3); grip(5); guard(4); p.dot(0, 4, G); return;
            case 'twinblade': p.poly(M, [-1.5, -4], [-1.5, -12], [0, -15], [1.5, -12], [1.5, -4]); p.poly(M, [-1.5, 4], [-1.5, 12], [0, 15], [1.5, 12], [1.5, 4]); p.line(W[1], 0, -3, 0, 3); p.line(T, -2, -4, 2, -4).line(T, -2, 4, 2, 4); return;
            case 'hammer': pole(9, 3); p.rect(M, -4, -13, 8, 5); return;
            case 'war_hammer': pole(13, 6); p.rect(M, -6, -19, 12, 7); p.rect(T, -1, -19, 2, 7); return;
            case 'axe': pole(12, 3); p.poly(M, [1, -12], [5, -13], [6, -9], [5, -5], [1, -7]); return;
            case 'great_axe': pole(18, 6); p.poly(M, [1, -17], [6, -19], [8, -13], [6, -8], [1, -11]); p.poly(M, [-1, -17], [-6, -19], [-8, -13], [-6, -8], [-1, -11]); return;
            case 'spear': pole(15, 9); p.poly(M, [-2, -15], [0, -21], [2, -15], [0, -13]); p.line(T, -1, -13, 1, -13); return;
            case 'runed_glaive': pole(12, 9); p.poly(M, [-2, -11], [-2, -17], [1, -22], [4, -20], [3, -14], [2, -11]); p.dots(G, 0, -14, 0, -17); return;
            case 'hunting_sling': p.limb(W, [0, 2, 1], [0, -2, 1]); p.line(W[1], -1, -3, -3, -8).line(W[1], 1, -3, 3, -8); if (!busy) p.line('d2', -3, -8, 3, -8); return;
            case 'composite_bow': case 'great_bow': case 'arcane_bow': {
                const h = id === 'great_bow' ? 12 : 9, c = id === 'arcane_bow' ? [G, 'p2', 'p3'] : W;
                p.limb(c, [-2, -h, 0.8], [2, -h * 0.55, 1.2], [3, 0, 1.4], [2, h * 0.55, 1.2], [-2, h, 0.8]);
                if (!busy) p.line('w', -2, -h, -2, h);
                p.dot(3, 0, T); if (id !== 'composite_bow') p.dots(id === 'arcane_bow' ? 'c1' : M[1], 1, -h + 3, 1, h - 4);
                return;
            }
            case 'staff': pole(12, 8); p.ball(0, -14, 2.6, 2.6, ['w', G, 'p3']); p.dots(T, -3, -12, 2, -12); return;
            case 'mystic_wand': p.line(W[1], 0, -7, 0, 2); p.ball(0, -9, 2, 2, ['w', G, 'p2']); return;
            case 'great_staff': pole(16, 9); p.limb(W, [-4, -20, 1], [-3, -16, 1.2], [0, -15, 1.3], [3, -16, 1.2], [4, -20, 1]); p.ball(0, -19, 2.6, 2.6, ['w', G, 'c3']); return;
            case 'archmage_staff': pole(16, 9); p.poly([T, 'y3', 'y4'], [0, -25], [2, -21], [6, -20], [2, -17], [0, -13], [-2, -17], [-6, -20], [-2, -21]); p.ball(0, -19, 2, 2, ['w', 'p1', 'p2']); return;
            case 'relic_sword': p.poly([M[0], G, 'p3'], [-1.5, -2], [-2, -11], [0, -15], [2, -11], [1.5, -2]); p.line('w', 0, -12, 0, -4); grip(); guard(3); p.dot(0, -2, 'w'); return;
            case 'tome':
                if (busy) {
                    p.poly(['r2', 'p3', 'p4'], [-8, -7], [0, -5], [8, -7], [8, 1], [0, 3], [-8, 1]); p.poly(['w', 'w', 'd1'], [-7, -7], [0, -5], [0, 1], [-7, 0]).poly(['w', 'w', 'd1'], [7, -7], [0, -5], [0, 1], [7, 0]);
                    p.line('d3', 0, -5, 0, 1).line(G, -5, -4, -2, -3).line(G, -5, -2, -3, -1).line(G, 2, -3, 5, -4).line(G, 3, -1, 5, -2); return;
                }
                p.rect(['r2', 'p3', 'p4'], -4, -8, 9, 9); p.rect('w', -3, 0, 8, 1); p.line(T, -3, -8, -3, 0); p.ball(1, -4, 2, 2, [T, G, T]); return;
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
        if (style === 'sling') return set([{ near: 1.4, far: 1.5, draw: 1 }, { near: 1.2, far: 1.55, draw: 3, x: -1 }, { near: 1.0, far: 1.57, draw: 5, x: -1 }, { near: 1.2, far: 1.57, x: -2, fx: 'stone' }, { near: 0.9, far: 1.5, x: -1, fx: 'stone2' }, { near: 0.6, far: 1.1 }][f]);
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

    // A plait: three pixels wide, strands crossing left and right in turn with a dark slanted fold between, tied off at the end
    static plait(p, H, pts, tie) {
        let n = 0;
        for (let i = 0; i < pts.length - 1; i++) {
            const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], m = Math.round(y1 - y0);
            for (let y = 0; y < m; y++, n++) {
                const x = Math.round(x0 + (x1 - x0) * y / m), t = n % 3, right = n % 6 < 3, Y = Math.round(y0) + y;
                if (t === 2) p.dot(x, Y, H[right ? 1 : 2]).dot(x + 1, Y, H[2]).dot(x + 2, Y, H[right ? 2 : 1]);
                else p.dot(x, Y, H[0]).dot(x + 1, Y, H[t]).dot(x + 2, Y, H[t + 1]);
                if (t === 1) p.dot(right ? x + 3 : x - 1, Y, H[1]);
            }
        }
        const [x, y] = pts[pts.length - 1].map(Math.round);
        p.dots(tie, x, y, x + 1, y, x + 2, y).dots(H[1], x, y + 1, x + 1, y + 1, x + 2, y + 1, x + 1, y + 2);
    }
    static hair(p, k, view, back) {
        const H = k.hair, s = k.style, B = (x, y, rx, ry, clip) => p.ball(x, y, rx, ry, H, 0, clip), side = view === 'side', tq = view === 'battle', up = view === 'up';
        if (s === 'bald') return;
        if (back) {                                        // behind the body
            if (up) return;
            if (s === 'long_straight') p.rect(H, side || tq ? -7 : -7, -20, side ? 7 : tq ? 11 : 14, 11);
            if (s === 'ponytail') side || tq ? p.limb(H, [-5, -20, 2.4], [-9, -17, 2.4], [-9, -11, 1.4]) : p.limb(H, [4, -21, 2], [8, -18, 2], [8, -12, 1.2]);
            if (s === 'twin_tails') for (const d of side ? [-1] : [-1, 1]) p.limb(H, [d * 5, -20, 1.6], [d * 8.5 - (tq && d > 0 ? 1 : 0), -17, 2.2], [d * 8.5 - (tq && d > 0 ? 1 : 0), -10, 1.2]);
            if (s === 'curly_afro') for (const [x, y, r] of [[-7, -17, 3], [7, -17, 3], [-7.5, -21, 3.4], [7.5, -21, 3.4], [-4, -25, 3.6], [4, -25, 3.6], [0, -26, 3.6], [0, -20, 7]]) B(x - (side ? 1.5 : 0), y, r, r);
            if (s === 'bob_cut') p.rect(H, side ? -7 : -7.5, -20, side ? 8 : 15, 7);
            if (s === 'braid' && side) p.part(q => HeroSprite.plait(q, H, [[-7, -16], [-8, -11], [-7, -5]], 'r2'));
            return;
        }
        const crown = (y1) => B(side ? -0.6 : 0, -18, 6.8, 6.6, [-99, y1]);
        const tufts = (list) => { for (const [x, y, x2, y2] of list) p.limb(H, [x, y, 2.1], [x2, y2, 0.6]); };
        const curls = (list) => { for (const [x, y] of list) p.dots(H[2], x, y).dot(x - 1, y - 1, H[0]); };
        if (up) {
            if (s === 'mohawk') { p.rect(H, -1.5, -26, 3, 13); return; }
            crown(s === 'long_straight' ? -14 : -13.5);
            if (s === 'long_straight') p.rect(H, -6.5, -17, 13, 10);
            if (s === 'bob_cut') p.rect(H, -7, -18, 14, 5);
            if (s === 'curly_afro') { for (const [x, y, r] of [[-7, -17, 3], [7, -17, 3], [-7.5, -21, 3.4], [7.5, -21, 3.4], [-4, -25, 3.6], [4, -25, 3.6], [0, -26, 3.6], [0, -19, 8]]) B(x, y, r, r); curls([[-4, -20], [1, -22], [5, -18], [-2, -16], [-6, -23], [3, -25], [3, -14]]); }
            if (s === 'ponytail') p.part(q => q.limb(H, [0, -19, 1.6], [0, -14, 2.6], [0, -7, 1.2]));
            if (s === 'braid') p.part(q => HeroSprite.plait(q, H, [[-1, -15], [-1, -5]], 'r2'), H[2]);
            if (s === 'twin_tails') for (const d of [-1, 1]) p.part(q => q.limb(H, [d * 5, -19, 1.6], [d * 8, -16, 2.2], [d * 8, -9, 1.2]));
            if (s === 'short_spiky') tufts([[-4, -21, -8, -24], [-2, -23, -4, -28], [1, -23, 2, -28], [4, -21, 7, -25], [5, -18, 8, -20], [-5, -18, -8, -19]]);
            return;
        }
        if (s === 'mohawk') { p.poly(H, [side ? -5 : tq ? -3 : -1.5, -20], [side ? -5 : tq ? -4 : -1.5, -26], [side ? 3 : tq ? 2 : 1.5, -26], [side ? 4 : tq ? 3 : 1.5, -20]); return; }
        if (s === 'curly_afro') {
            for (const [x, y, r] of [[-6, -20, 2.6], [6, -20, 2.4], [-3, -21, 3], [3, -21, 3], [0, -22, 3.4]]) B(x, y, r, r * 0.9, [-99, -18.6]);
            if (side || tq) p.rect(H, -8, -21, side ? 6 : 4, 7);
            curls([[-3, -22], [2, -23], [5, -21], [-6, -21], [0, -20]]); return;
        }
        crown(-19);
        if (side) {
            p.rect(H, -7, -20, 5, s === 'bob_cut' || s === 'long_straight' ? 7 : 4);
            p.dots(H[1], 4, -20, 3, -19, -2, -17);
        } else if (tq) {
            const long = s === 'bob_cut' || s === 'long_straight';
            p.rect(H, -7, -20, 4, long ? 8 : 5); p.dots(H[1], -3, -19, -2, -19, -3, -18, 2, -19, 5, -19, 6, -18);
            if (long) p.rect(H, 6, -19, 1, s === 'bob_cut' ? 6 : 9);
            if (s === 'parted' || s === 'braid') p.line(H[2], 2, -24, 3, -20).dots(H[1], 4, -19, 1, -19);
        } else {
            p.dots(H[1], -6, -19, 5, -19, -6, -18, 5, -18);
            if (s === 'parted') p.dots(H[1], -5, -19, -4, -19, -3, -19, 4, -19).line(H[2], 1, -23, 2, -20);
            else if (s === 'braid') p.dots(H[1], -5, -19, -4, -19, 4, -19, 3, -19, -5, -18, 4, -18, -6, -17, 5, -17, -6, -16, 5, -16).line(H[2], 0, -24, 0, -20);
            else if (s === 'bob_cut' || s === 'long_straight') { p.rect(H, -7, -20, 2, s === 'bob_cut' ? 7 : 10); p.rect(H, 5, -20, 2, s === 'bob_cut' ? 7 : 10); p.dots(H[1], -4, -19, -3, -19, -1, -19, 0, -19, 2, -19, 3, -19); }
            else p.dots(H[1], -4, -19, -1, -19, 0, -19, 3, -19);
        }
        if (s === 'short_spiky') tufts(side || tq ? [[-5, -20, -9, -22], [-4, -22, -8, -26], [-1, -23, -3, -28], [2, -23, 3, -28], [4, -21, 7, -25]] : [[-5, -20, -8, -23], [-3, -22, -6, -27], [0, -23, 0, -28], [3, -22, 5, -27], [5, -20, 8, -22]]);
        // From the front, and in fights, the plait comes over one shoulder and lies on the chest
        if (s === 'braid' && !side) p.part(q => HeroSprite.plait(q, H, tq ? [[-6, -15], [-5, -11], [-3, -5]] : [[4, -15], [4, -11], [2, -6]], 'r2'), H[2]);
    }

    static headgear(p, k, view) {
        const it = k.gear.head, id = GearArt.id(it), r = GearArt.ramps(it), M = r.metal, L = r.leather, C = r.cloth, ac = BUILD_ACCENT(id) || r.trim, side = view === 'side', up = view === 'up', c = view === 'battle' ? 2 : 0;
        const dome = (ramp, y1, rx = 6.8, ry = 6.8) => p.ball(side ? -0.3 : 0, -18, rx, ry, ramp, 0, [-99, y1]);
        const slit = () => { if (up) return; side ? p.line('ink', 1, -17, 6, -17) : p.line('ink', c ? -2 : -4, -17, c ? 5 : 3, -17); };
        const face = (ramp) => p.rect(ramp, side ? -6 : -6, -19, 12, 7);
        const gem = (c = ac) => { if (!up) p.dots(c, side ? 4 : c - 1, -20, side ? 5 : c, -20); };
        const horn = (d, c = ['w', 'd1', 'd3']) => p.limb(c, [d * 6, -20, 1.6], [d * 9, -22, 1.3], [d * 9, -26, 0.7]);
        if (/warlord_helm/.test(id)) { if (!side) horn(-1); horn(side ? -0.4 : 1); face(M); dome(M, -18); slit(); p.line(ac, side || c ? -5 : -1, -25, side || c ? 3 : 0, -25); if (!up) p.line(M[2], side ? 3 : c - 0.5, -16, side ? 3 : c - 0.5, -13); }
        else if (/inquisitor_helm/.test(id)) { face(M); dome(M, -18); if (!up) { slit(); p.line(ac, side ? 3 : c - 1, -23, side ? 3 : c - 1, -13).line(ac, side ? 3 : c, -23, side ? 3 : c, -13); slit(); p.dots('b1', side ? 4 : c ? 0 : -3, -17, side ? 4 : c ? 4 : 2, -17); } }
        else if (/knight_helm/.test(id)) { face(M); dome(M, -18); slit(); p.line(r.trim, side ? -6 : -6, -19, 5, -19); if (!up) p.dots(M[2], side ? 4 : c - 2, -15, side ? 4 : c + 1, -15, side ? 2 : c - 2, -13, side ? 2 : c + 1, -13); }
        else if (/skirmisher_helm/.test(id)) { p.part(q => side || c ? q.limb([ac, ac, 'y4'], [2, -25, 1.4], [-4, -26, 1.8], [-8, -21, 1.2]) : q.limb([ac, ac, 'y4'], [0, -24, 1.4], [0, -27, 2])); dome(M, -19); p.rect(M, side ? -6 : -7, -20, side ? 4 : c ? 4 : 2, 6); if (!side) p.rect(M, c ? 6 : 5, -20, c ? 1 : 2, 6); p.line(M[2], -6, -20, 5, -20); }
        else if (/windrunner_hood/.test(id)) { p.part(q => q.limb(['w', ac, 'g4'], [side || c ? -3 : 4, -23, 1], [side || c ? -8 : 8, -28, 1.2])); dome(C, up ? -12 : -18.5, 7.4, 7.6); if (!up) { p.rect(C, -7.4, -19, side ? 5 : c ? 4 : 2, 7); if (!side) p.rect(C, 5.4, -19, 2, 7); } p.dot(side ? 3 : c - 1, -24, ac); }
        else if (/sage_circlet/.test(id)) { p.poly([M[0], ac, 'p3'], [-6, -20], [-7, -27], [-3, -23], [0, -29], [3, -23], [7, -27], [6, -20]); p.line(M[1], -6, -20, 5, -20); gem('w'); }
        else if (/spellweaver_crown/.test(id)) { p.line(M[1], -6, -20, 5, -20).line(M[2], -6, -19, side ? -2 : -5, -19); for (const d of side ? [-0.6] : [-1, 1]) p.poly(['w', ac, 'c3'], [d * 5, -20], [d * 10, -26], [d * 6.5, -25], [d * 4, -23]); gem(ac); if (!up) p.dots('w', side ? 4 : c - 1, -21); }
        else {
            const region = (it && it.region) || 'Plains';
            if (region === 'Forest') { dome(C, up ? -12 : -18.5, 7.4, 7.6); if (!up) { p.rect(C, -7.4, -19, side ? 5 : c ? 4 : 2, 7); if (!side) p.rect(C, 5.4, -19, 2, 7); } }
            else if (region === 'Desert') { p.ball(0, -21, 7.4, 4.6, ['w', 'd1', 'd3']); p.line('d3', -5, -22, 4, -20); gem('r2'); }
            else if (region === 'Mountains') { horn(side ? -0.4 : 1); if (!side) horn(-1); dome(M, -18.5); p.line(r.trim, -6, -19, 5, -19); }
            else { dome(region === 'Hills' ? M : L, -18.5, 6.8, 6.4); p.line(region === 'Hills' ? M[2] : L[2], -7, -19, side ? 7 : 6, -19); }
        }
    }

    // ---- fight view: three-quarter, facing right and toward the player ----
    // Each row: [near hand x, y from the near shoulder, weapon angle (0 up, 90 forward), body x, crouch, near foot, far foot, extra]
    static STANCES = {
        swing: { idle: [7, 6, 50], attack: [[-5, -1.5, -14, -1, 0, -1, 0], [-5.5, -6.5, -52, -3, 0, -2, 1], [9.5, 1, 96, 6, 1, -5, 4, 'swing'], [8, 6.5, 128, 6, 1, -5, 4, 'swing2'], [7, 7, 112, 4, 1, -3, 3], [7, 6.5, 70, 1]] },
        chop: { idle: [6.5, 6.5, 46], attack: [[-5, -1.5, -12, -1, 0, -1, 0], [-5.5, -7, -46, -3, 0, -2, 1], [9, 2, 94, 6, 1, -5, 4, 'swing'], [7.5, 7, 118, 6, 2, -5, 4, 'swing2'], [7, 7.5, 106, 4, 1, -3, 3], [6.5, 7, 64, 1]] },
        thrust: { idle: [7, 6, 66], attack: [[0, 6, 82, -1, 0, -1, 0], [-5, 4.5, 90, -4, 1, -2, 1], [9.5, 2.5, 91, 8, 1, -6, 5, 'jab'], [9.5, 3, 91, 8, 1, -6, 5], [7, 5, 84, 4, 0, -3, 3], [7, 6, 72, 1]] },
        pole: { idle: [2, 8, 58], attack: [[-1, 7, 82, -1, 0, -1, 0], [-5, 6, 89, -4, 1, -2, 1], [7, 4.5, 91, 8, 1, -6, 5, 'jab'], [6.5, 5, 91, 8, 1, -6, 5], [4, 6.5, 82, 4, 0, -3, 3], [2.5, 7.5, 66, 1]] },
        // casting: gather light (frame 1), then send it at the foe (frame 2)
        cast: { idle: [7.5, 6, 30], attack: [[8, 5, 14, 0, 1], [-2.5, -7, -6, -1, -1, 0, 0, 'charge'], [9.5, 3.5, 58, 4, 0, -3, 2, 'flash'], [9.5, 4, 62, 4, 0, -3, 2, 'fade'], [8, 4.5, 46, 1], [7.5, 5.5, 36]] },
        wand: { idle: [8, 5.5, 38], attack: [[6, 3, 10, 0, 1], [-1.5, -6.5, -28, -1, -1, 0, 0, 'charge'], [9.8, 0.5, 84, 4, 0, -4, 3, 'flash'], [9.6, 2, 96, 4, 0, -4, 3, 'fade'], [8, 4.5, 60, 2], [8, 5.5, 42]] },
        blade: { idle: [7, 6, 40], attack: [[5, 4, 14, 0, 1], [-1.5, -7, 4, -1, -1, 0, 0, 'charge'], [9.6, 1, 88, 4, 0, -4, 3, 'flash'], [9.5, 1.5, 90, 4, 0, -4, 3, 'fade'], [8, 5, 68, 2], [7, 6, 46]] },
        tome: { idle: [6.5, 5.5, 12], attack: [[6, 4, 0, 0, 1], [6, 3.5, 0, -1, -1, 0, 0, 'charge'], [5, 4.5, 0, 3, 0, -3, 2, 'flash'], [5, 4.5, 0, 3, 0, -3, 2, 'fade'], [6, 5, 4, 1], [6.5, 5.5, 12]] },
        // the far hand holds the bow or sling out in front; the near hand draws back to the shoulder or cheek and lets go on frame 2
        sling: { idle: [4, 7.5, 14], attack: [[7, -1.5, 0, 0], [1, -2.5, 0, -1, 0, -2, 1], [-1, -2, 0, -2, 0, -2, 2, 'loose'], [-2.5, 3, 0, -2, 0, -2, 2], [0, 5, 0, -1], [4, 7, 10]] },
        shoot: { idle: [4, 7.5, 14], attack: [[7, 1.5, 0, 0], [0.5, 1.5, 0, -1, 0, -2, 1], [-1, 3, 0, -2, 0, -2, 2, 'loose'], [-3, 4, 0, -2, 0, -2, 2], [0, 5, 0, -1], [4, 7, 10]] },
        punch: { idle: [8, 1.5, 0], attack: [[2, 4, 0, -1], [-4, 4, 0, -3, 1, -2, 1], [9.9, 1, 0, 9, 0, -6, 5, 'jab'], [9.6, 1.5, 0, 9, 0, -6, 5], [7, 3, 0, 4, 0, -3, 3], [8, 1.5, 0, 1]] }
    };
    // Free hand of someone reading from a tome: lifted to gather light, then pushed out, palm first. Also carries an off-hand wand or staff
    static PALM = [[5, 3], [7.5, -5.5], [9.6, 0], [9.5, 1], [7, 4], [4, 7.5]];
    static OFF_ANGLE = [20, -8, 66, 70, 58, 48];
    // From the grip to the business end of each weapon
    static TIP = { spear: 21, runed_glaive: 21, great_axe: 18, war_hammer: 18, longsword: 18, twinblade: 15, axe: 13, hammer: 13, rapier: 14, scimitar: 14, dagger: 9, spell_dagger: 10, goodman_knife: 9, staff: 14, great_staff: 19, archmage_staff: 19, mystic_wand: 9, relic_sword: 15 };
    static LONG = /spear|glaive|great_axe|war_hammer|great_staff|archmage_staff|^staff$|twinblade/;
    static stance(anim, f, style, wid) {
        const S = HeroSprite.STANCES[wid && /spear|glaive/.test(wid) ? 'pole' : style === 'swing' && /axe|hammer|longsword|twinblade/.test(wid || '') ? 'chop' : style === 'cast' && { mystic_wand: 'wand', relic_sword: 'blade', tome: 'tome' }[wid] || style] || HeroSprite.STANCES.swing;
        const o = (hx, hy, wa, x = 0, low = 0, nf = 0, ff = 0, fx = null) => ({ hx, hy, wa, x, low, nf, ff, fx, fall: 0, shut: false, far: null, lift: [0, 0] }), I = S.idle, with_ = (b, e) => Object.assign(b, e);
        if (anim === 'attack') return with_(o(...S.attack[f]), wid === 'tome' ? { far: HeroSprite.PALM[f] } : {});
        if (anim === 'offcast') { const c = HeroSprite.STANCES.cast.attack[f]; return with_(o(I[0], I[1], I[2], ...c.slice(3)), { far: HeroSprite.PALM[f], off: HeroSprite.OFF_ANGLE[f] }); }      // a spell from the weapon in the other hand
        if (anim === 'walk' || anim === 'fly') return with_(o(I[0], I[1], I[2] + 4), [{ nf: 3, ff: -3 }, { nf: 1, ff: -1, low: -1, lift: [0, 1] }, { nf: -3, ff: 3 }, { nf: -1, ff: 1, low: -1, lift: [1, 0] }][f % 4]);
        if (anim === 'hit') return with_(o(I[0] - 4, I[1] + (f ? 0 : -1), I[2] - (f ? 25 : 45), f ? -3 : -4, 1, 2, -1), { shut: true, far: [3, f ? 2 : -2], back: 1 });
        if (anim === 'dodge') return with_(o(I[0] - 1, I[1], I[2] + 15, [-5, -9, -4][f], [2, 3, 1][f], [-2, -4, -1][f], [2, 3, 1][f]), { lift: f === 1 ? [1, 0] : [0, 0] });
        if (anim === 'block') return with_(o(I[0] - 4, I[1], I[2] - 10, -1, 1, -3, 2), { far: [6.5, 1], guard: 1 });
        if (anim === 'cheer') return with_(o(-6, f ? -8.4 : -7.6, f ? -4 : -12, 0, f ? -1 : 0, -1, 1), { far: [2.5, 7.5] });      // upright, feet planted, near arm raised clear of the head, far hand on the hip
        if (anim === 'stunned') return with_(o(1, 8, 118, f ? -1 : 0, 2 + f, -2, 2), { shut: true, far: [2, 8], back: 1 });
        if (anim === 'death') return with_(o(...[[-1, 5, 60, -2, 1], [1, 6, 90, -3, 4, -2, 2], [2, 7, 110], [2, 7, 150], [2, 7, 165]][f]), { shut: true, fall: [0, 0, 0.8, 1.45, 1.57][f], far: [2, 7] });
        return with_(o(...I), { low: f % 4 >= 2 ? 1 : 0, shut: f === 7 });
    }
    // Elbow for a hand at H: both halves of the arm keep their length, so the arm bends instead of stretching.
    // bend 1 is how an arm folds on someone facing right: elbow behind a hanging hand, below an outstretched one, in front of a raised one
    static elbow([x, y], [hx, hy], L, bend = 1) {
        const dx = hx - x, dy = hy - y, d = Math.max(0.01, Math.hypot(dx, dy)), h = Math.sqrt(Math.max(0, L * L - d * d / 4));
        return [x + dx / 2 - dy / d * h * bend, y + dy / 2 + dx / d * h * bend];
    }
    static paintBattle(player, anim, f, light = null) {
        const k = HeroSprite.kit(player), g = k.gear, mh = g.mainHand, oh = g.offHand, wid = GearArt.id(mh) || 'fists', style = GearArt.style(mh), wr = GearArt.ramps(mh);
        const P = HeroSprite.stance(anim, f, style, wid), p = new Px(HeroSprite.BW, HeroSprite.BH, HeroSprite.BX, HeroSprite.BY), top = P.low, lit = (slot, fn) => p.part(fn, light === slot ? 'y2' : 'ink');
        const isArrows = !!oh && HeroBattlerRenderer.isItemArrows(oh), isShield = !!oh && HeroBattlerRenderer.isItemShield(oh), isBow = style === 'shoot', held = isBow || style === 'sling', aim = held && anim === 'attack' && f < 5, long = HeroSprite.LONG.test(wid), two = !held && !oh && (long || wid === 'longsword' || !!(mh && mh.isTwoHanded));
        p.move(P.x, 0);
        if (P.fall) p.move(8 * P.fall / 1.57, -4 * P.fall / 1.57).turn(-P.fall);
        const cr = g.chest ? GearArt.ramps(g.chest) : null, cid = GearArt.id(g.chest), robe = /archmage_robe|spellsword/.test(cid), plate = /citadel|titan|inquisitor_plate|skirmisher_cui/.test(cid);
        const torso = !g.chest ? k.shirt : robe ? cr.cloth : plate ? cr.metal : cr.leather, sleeve = !g.chest ? k.shirt : plate ? cr.metal : robe ? cr.cloth : k.shirt;
        const legRamp = g.legs ? (/plate_cuisses|vanguard|inquisitor_greaves|skirmisher_tass/.test(GearArt.id(g.legs)) ? GearArt.ramps(g.legs).metal : GearArt.ramps(g.legs).cloth) : [k.pants[0], k.pants[0], k.pants[1]];
        const footRamp = g.feet ? (/iron_greaves|brawler|inquisitor|skirmisher/.test(GearArt.id(g.feet)) ? GearArt.ramps(g.feet).metal : GearArt.ramps(g.feet).leather) : k.shoe;
        const SN = [-4.4, -16 + top], SF = [4, -16.4 + top], reach = ([x, y], [hx, hy], L = 10.6) => { const d = Math.hypot(hx - x, hy - y); return d > L ? [x + (hx - x) * L / d, y + (hy - y) * L / d] : [hx, hy]; };
        let HN = reach(SN, [SN[0] + P.hx + (two && P.hy < -1 && anim !== 'cheer' ? 2 : 0), SN[1] + P.hy]), wa = P.wa * Math.PI / 180, along = (d) => [HN[0] + Math.sin(wa) * d, HN[1] - Math.cos(wa) * d];
        let HF = P.far ? [SF[0] + P.far[0], SF[1] + P.far[1]] : isShield ? [SF[0] + 7, SF[1] + 6.5] : style === 'punch' ? (anim === 'attack' && f > 1 && f < 5 ? [SF[0] + 3, SF[1] + 3.5] : [SF[0] + 6.5, SF[1] + 1]) : [SF[0] + 3, SF[1] + 8.4];
        // Both hands stay on a two-handed weapon, also when guarding or struck. A twinblade is held by the short grip between its blades
        if (two && (!P.far || P.guard || anim === 'hit')) { const t = along(wid === 'twinblade' ? -2.5 : P.hy < -1 ? -4 : long ? 5.5 : -2.5); HF = reach(SF, t, 11.5); }
        if (held) {                                        // the far hand holds the bow or sling, the near hand draws it. An arrow lies level with the drawing hand, a sling's band above the grip
            HF = aim ? (isBow ? [SF[0] + 8.5, SN[1] + 1.5] : [SF[0] + 8, SF[1] + 5]) : P.far ? HF : [SF[0] + 6, SF[1] + 6]; wa = (aim ? 0 : 22) * Math.PI / 180;
        }
        if (anim === 'cheer' && (oh || held)) HF = [SF[0] + 6, SF[1] + 6];      // a hand that carries something stays in front instead of on the hip
        const offAngle = (P.off !== undefined ? P.off : anim === 'attack' && f > 1 && f < 5 ? 95 : 48) * Math.PI / 180;
        const wings = () => { if (!k.wings || P.fall) return; const u = [-9, -4, 3, -3][f % 4] * 0.45 - 4; for (const d of [1, -1]) lit('wings', q => { q.poly(['w', 'y1', 'd2'], [d * 2 - 2, -11 + top], [d * 9 - 3, -17 + top + u], [d * 18 - 4, -14 + top + u * 1.4], [d * 14 - 3, -7 + top + u], [d * 8 - 3, -5 + top], [d * 3 - 2, -6 + top]); }); };
        const cloak = () => { if (!g.back) return; const r = GearArt.ramps(g.back), id = GearArt.id(g.back), C = /fortress/.test(id) ? r.metal : r.cloth, sw = P.x * 0.7 + (f % 4 > 1 ? 1 : 0); lit('cloak', q => { q.poly(C, [-6, -19 + top], [3, -19 + top], [2, -2.5], [-4, -2], [-11 - sw, -3]); q.line(BUILD_ACCENT(id) || r.trim, -10 - sw, -4, 1, -3); }); };
        const quiver = () => { if (isArrows) lit('offHand', q => q.at(-6.5, -17 + top, -0.45, z => GearArt.quiver(z, GearArt.id(oh), GearArt.ramps(oh)))); };
        const leg = (near) => {
            const hx = near ? -2.5 : 2, x = hx + (near ? P.nf - 1 : P.ff + 1), y = (near ? 0 : -1.4) - P.lift[near ? 0 : 1];
            lit('trousers', q => q.limb(legRamp, [hx, -8.5 + top * 0.6, 2.4], [(hx + x) / 2 + 0.8, -5.5 + y * 0.6 + top * 0.3, 2.1], [x, -2.4 + y, 1.7]));
            lit('boots', q => { q.poly(footRamp, [x - 2, -3.4 + y], [x + 1.6, -3.4 + y], [x + 3.6, -1.6 + y], [x + 3.6, y], [x - 2, y]); if (g.feet && BUILD_ACCENT(GearArt.id(g.feet))) q.line(BUILD_ACCENT(GearArt.id(g.feet)), x - 2, -3 + y, x + 1, -3 + y); });
        };
        const arm = (S, H, bend = 1) => p.part(q => {
            const E = HeroSprite.elbow(S, H, 5.4, bend), d = Math.max(0.01, Math.hypot(H[0] - E[0], H[1] - E[1])), u = (H[0] - E[0]) / d, v = (H[1] - E[1]) / d, bare = style === 'punch', r = bare ? 2.3 : 1.9;
            q.limb(sleeve, [...S, 2.3], [...E, 1.8]); q.limb(sleeve, [...E, 1.8], [H[0] - u * 1.2, H[1] - v * 1.2, 1.4]);
            q.ball(H[0], H[1], r, r * 0.94, k.skin);
            if (bare) q.line(k.skin[1], H[0] + u * 0.8 - v * 1.2, H[1] + v * 0.8 + u * 1.2, H[0] + u * 0.8 + v * 0.8, H[1] + v * 0.8 - u * 0.8);      // curled fingers, across the end of the forearm
        });
        const weapon = () => {
            if (!mh || wid === 'fists') return;
            const H = held ? HF : HN, drawn = aim && f < 2;
            lit('mainHand', q => q.at(H[0], H[1], wa, z => {
                if (isBow) z.move(-3, 0);
                GearArt.weapon(z, wid, wr, drawn || (wid === 'tome' && anim === 'attack' && f < 5));
                if (!drawn) return;
                const x = HN[0] - HF[0], y = HN[1] - HF[1];
                if (isBow) { const hh = wid === 'great_bow' ? 12 : 9, magic = wid === 'arcane_bow'; z.line('w', -2, -hh, x + 3, y).line('w', x + 3, y, -2, hh).line(magic ? 'c1' : 'd2', x + 3, y, 8, y).dots(magic ? 'p1' : 'w', 9, 0, 8, -1, 8, 1); }
                else { z.line('d2', -3, -8, x + 1, y).line('d2', 3, -8, x + 1, y); z.ball(x + 2.6, y, 1.8, 1.8, ['s1', 's2', 's3']); }
            }));
        };
        const fingers = () => p.ball(HF[0], HF[1] + (isBow ? 1 : 0), 1.6, 1.5, k.skin);      // close over the grip
        const offhand = () => {
            if (!oh || isArrows) return;
            if (isShield) lit('offHand', q => q.at(HF[0] + 1, HF[1], 0, z => { z.scale(P.guard ? 1.1 : 0.9, P.guard ? 1.1 : 1); GearArt.shield(z, GearArt.id(oh), GearArt.ramps(oh)); }));
            else lit('offHand', q => q.at(HF[0], HF[1], offAngle, z => GearArt.weapon(z, GearArt.id(oh), GearArt.ramps(oh))));
        };
        const body = () => lit('chest', q => {
            q.poly(torso, [-5.5, -17.5 + top], [-2, -19 + top], [4, -19 + top], [5.5, -16.5 + top], [4, -8 + top], [-4, -8 + top], [-5.5, -13 + top]);
            const A = BUILD_ACCENT(cid) || (cr && cr.trim);
            if (robe) { q.poly(cr.cloth, [-4, -9.5 + top], [4, -9.5 + top], [6, -3], [-6, -2]); q.line(A, 1.5, -17 + top, 2, -4).line(cr.cloth[2], -2, -8 + top, -3, -3); }
            if (!g.chest) q.dots(k.shirt[0], 1, -17 + top, 2, -17 + top).dots(k.shirt[2], 1, -14 + top, 1, -13 + top, -2, -10 + top, 0, -10 + top);
            if (plate) { q.ball(4.5, -17 + top, 2.4, 2, cr.metal); q.ball(-5.2, -16.6 + top, 3, 2.3, cr.metal); q.dots(A, 1, -15 + top, 2, -15 + top, 1, -14 + top, 2, -14 + top).line(cr.metal[2], -3, -11 + top, 3, -11 + top); }
            else if (g.chest && !robe) q.line(A, -4, -17 + top, 3, -11 + top);
            if (!robe) { q.rect('e8', -4, -9.5 + top, 8, 2); q.dots(k.buckle, 1, -9 + top, 2, -9 + top, 1, -10 + top, 2, -10 + top); }
        });
        const neck = () => {
            if (g.neck) lit('amulet', q => q.dots(GearArt.ramps(g.neck).trim, 0, -18 + top, 3, -18 + top).dots(BUILD_ACCENT(GearArt.id(g.neck)) || GearArt.ramps(g.neck).gem, 1, -17 + top, 2, -17 + top, 1, -16 + top, 2, -16 + top));
            if (g.back) lit('cloak', q => q.poly(GearArt.ramps(g.back).cloth, [-6.5, -18.5 + top], [5, -19.5 + top], [3.5, -16.5 + top], [-4, -16 + top]));
        };
        const head = () => {
            const closed = HeroBattlerRenderer.isItemEnclosedHelm(g.head) && !/skirmisher/.test(GearArt.id(g.head));
            p.save().move(P.back ? -1 : anim === 'attack' && f > 1 && f < 5 ? 2 : 1, top - 5);
            lit('head', q => {
                q.ball(0, -18, 6.2, 5.8, [k.skin[0], k.skin[0], k.skin[1]]);
                if (!closed) {
                    P.shut ? q.dots('ink', 0, -16, 1, -16, 4, -16, 5, -16) : q.dots('ink', 1, -17, 1, -16, 4, -17, 4, -16);      // the same dark eyes as on the map and in the menus
                    if (player && player.eyesGlow) q.dots('r2', 1, -17, 4, -17);
                    q.dot(6, -16, k.skin[0]).dots(anim === 'hit' || anim === 'death' ? 'r4' : k.skin[1], 3, -14, 2, -14);
                    if (anim === 'attack' && f > 0 && f < 4) q.dots('w', 2, -14, 3, -14);
                }
                if (!closed) HeroSprite.hair(q, !g.head || HeroBattlerRenderer.isItemOpenCrown(g.head) ? k : { ...k, style: /mohawk|short_spiky|curly_afro/.test(k.style) ? 'parted' : k.style }, 'battle', false);
            });
            if (k.style === 'curly_afro' && !g.head) p.ball(-1, -22.5, 6.5, 3, k.hair[1]).dots(k.hair[2], -4, -23, 2, -24, -1, -22).dots(k.hair[0], -5, -24, 1, -25);
            if (g.head) lit('head', q => HeroSprite.headgear(q, k, 'battle'));
            p.restore();
        };
        const hairBack = () => { if (!(g.head && HeroBattlerRenderer.isItemEnclosedHelm(g.head))) p.part(q => { q.save().move(1, top - 5); HeroSprite.hair(q, k, 'battle', true); q.restore(); }); };
        const raised = !held && P.hy < -3;                 // a weapon swung back passes behind the head
        const across = anim === 'cheer' || HF[0] < SF[0] + 2 ? -1 : 1;         // the far arm reaching back to a two-handed grip keeps its elbow out in front of the chest
        wings(); cloak(); quiver(); hairBack(); leg(false);
        if (raised) weapon();
        if (held) { arm(SF, HF); if (!aim) { weapon(); fingers(); } } else if (!two) { if (!isShield) offhand(); arm(SF, HF, anim === 'cheer' && !oh ? -1 : 1); }
        leg(true); body(); neck(); if (two && P.hy >= -3) { head(); weapon(); arm(SF, HF, across); } else { if (two) arm(SF, HF, across); head(); }
        if (aim) { weapon(); fingers(); }                  // a drawn string passes in front of the chest
        if (isShield) offhand();
        if (!raised && !two && !held) weapon();
        arm(SN, HN, anim === 'cheer' || (aim && HN[1] < SN[1] && HN[0] < SN[0] + 3) ? -1 : 1);      // drawing to the cheek lifts the elbow behind
        if (g.ring) p.dot(Math.floor(HF[0]), Math.floor(HF[1]), light === 'ring' ? 'w' : GearArt.ramps(g.ring).trim);
        p.outline(light === 'all' ? 'y2' : 'ink');
        const tip = HeroSprite.TIP[wid] || 12, off = P.off !== undefined;
        // Where a shot leaves from: bow, sling fork, the reader's open palm, or the end of the staff, wand or blade
        const from = held ? [HF[0] + (isBow ? 7 : 4), HF[1] - (isBow ? 0 : 7)] : wid === 'tome' && !off ? [HF[0] + (P.fx === 'charge' ? 1 : 4), HF[1] - (P.fx === 'charge' ? 4 : 0)] : off ? [HF[0] + Math.sin(offAngle) * (HeroSprite.TIP[GearArt.id(oh)] || 12), HF[1] - Math.cos(offAngle) * (HeroSprite.TIP[GearArt.id(oh)] || 12)] : along(tip);
        p.muzzle = p.pt(...from);
        if (P.fx === 'swing' || P.fx === 'swing2') {       // the blade's path, thick where it is now and thin where it has been
            const R = Math.hypot(HN[0] - SN[0], HN[1] - SN[1]) + tip - 1, [a0, a1] = P.fx === 'swing' ? [-2.5, 0.05] : [-0.5, 0.75];
            for (let a = a0; a < a1; a += 0.02) { const w = Math.max(1, Math.round(6.4 * (a - a0) / (a1 - a0) * (P.fx === 'swing' ? 1 : 0.6))); for (let i = 0; i < w; i++) { const [x, y] = p.pt(SN[0] + Math.cos(a) * (R - i), SN[1] + Math.sin(a) * (R - i)); if (!p.get(Math.floor(x), Math.floor(y))) p.put(Math.floor(x), Math.floor(y), i < w / 2 ? 'w' : 'b1'); } }
        }
        if (P.fx === 'jab') for (const [y, l] of [[-3, 6], [3, 6]]) { const e = along(style === 'punch' ? 4 : tip - 2); p.line('w', (style === 'punch' ? HN[0] + 4 : e[0]) - l - 3, HN[1] + y, (style === 'punch' ? HN[0] + 4 : e[0]) - 3, HN[1] + y); }
        const gem = off ? GearArt.ramps(oh).gem : wr.gem, G = gem === 's1' ? 'b2' : gem, spark = (r, c, turn = 0) => { for (let i = 0; i < 8; i++) { const a = i * 0.785 + turn; p.dot(Math.floor(from[0] + Math.cos(a) * r), Math.floor(from[1] + Math.sin(a) * r), i % 2 ? 'w' : c); } };
        if (P.fx === 'charge') { spark(6, G); spark(4, G, 0.4); if (wid === 'tome' && !off) p.ball(from[0], from[1], 2, 2, ['w', 'w', G]); }      // light gathers
        if (P.fx === 'flash') { for (let i = 0; i < 8; i++) { const a = i * 0.785, c = Math.cos(a), s = Math.sin(a), r = i % 2 ? 5 : 8; p.line(i % 2 ? G : 'w', from[0] + c * 3, from[1] + s * 3, from[0] + c * r, from[1] + s * r); } p.ball(from[0], from[1], 2.4, 2.4, ['w', 'w', G]); }      // and bursts out
        if (P.fx === 'fade') spark(8, G, 0.4);
        if (P.fx === 'loose') for (const y of [-3, 3]) p.line('w', from[0] + 1, from[1] + y, from[0] + 5, from[1] + y);
        return p;
    }
    static BW = 96; static BH = 74; static BX = 40; static BY = 60;
    static battle(player, anim, f, light = null) {
        return FrameStore.get(`hero:${HeroSprite.signature(player)}:battle:${anim}:${f}:${light || ''}:${player && player.eyesGlow ? 1 : 0}`, () => { const p = HeroSprite.paintBattle(player, anim, f, light), c = p.canvas(); c.muzzle = p.muzzle; return c; });
    }

    // One finished frame, feet at (OX, OY)
    static W = 72; static H = 66; static OX = 32; static OY = 56;
    static paint(player, view, anim, f, light = null) {
        const k = HeroSprite.kit(player), g = k.gear, mh = g.mainHand, oh = g.offHand, style = GearArt.style(mh);
        const P0 = HeroSprite.pose(anim, f, style), P = { ...P0, bob: P0.bob - 5 }, /* same height and proportions as the battle figure */ p = new Px(HeroSprite.W, HeroSprite.H, HeroSprite.OX, HeroSprite.OY), side = view === 'side', up = view === 'up';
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
                lit('trousers', q => q.limb(legRamp, [hx, -6 + top * 0.5, 2.3], [hx + dx * 0.9, -2.5 - lift, 1.8]));
                lit('boots', q => { const x = hx + dx; q.rect(footRamp, x - 2, -3 - lift, side ? 5 : 4, 3); if (g.feet && BUILD_ACCENT(GearArt.id(g.feet))) q.line(BUILD_ACCENT(GearArt.id(g.feet)), x - 2, -3 - lift, x + 1, -3 - lift); });
            }
        };
        const SH = side ? [-0.5, -11.6 + top] : [-4.8, -11.6 + top], FS = side ? [1.5, -11.6 + top] : [4.8, -11.6 + top], len = 8;
        const hand = (S, a, dir) => [S[0] + Math.sin(a) * len * dir, S[1] + Math.cos(a) * len];
        const armAng = side ? P.near : P.near * 0.55, farAng = side ? P.far : P.far * 0.55;
        const nearHand = hand(SH, armAng, side ? 1 : -1), farHand = hand(FS, farAng, 1);
        // Elbows fold backward from the side, and outward from the front and back
        const arm = (S, H) => p.part(q => { const E = HeroSprite.elbow(S, H, 4.3, side ? 1 : (S[0] < 0) === (H[1] >= S[1]) ? 1 : -1); q.limb(sleeve, [...S, 2], [...E, 1.6]); q.limb(sleeve, [...E, 1.6], [...H, 1.3]); q.ball(H[0], H[1], 1.9, 1.8, k.skin); });
        const isBow = style === 'shoot' || style === 'sling';      // held in the far hand
        const weapon = () => {
            if (!mh || wid === 'fists') return;
            const H = isBow ? farHand : nearHand, ang = (isBow ? (anim === 'attack' ? 0 : 12) : side ? P.wa : -P.wa * (anim === 'walk' ? 0.4 : 1)) * Math.PI / 180;
            lit('mainHand', q => q.at(H[0], H[1], ang, z => {
                if (style === 'shoot') z.move(-3, 0);
                GearArt.weapon(z, wid, wr, isBow && !!P.draw);
                if (!isBow || !P.draw) return;
                if (style === 'sling') z.line('d2', -3, -8, -3 - P.draw, -7).line('d2', 3, -8, -3 - P.draw, -7).ball(-2 - P.draw, -7, 1.6, 1.6, ['s1', 's2', 's3']);
                else { const hh = wid === 'great_bow' ? 12 : 9; z.line('w', -2, -hh, -2 - P.draw, 0).line('w', -2 - P.draw, 0, -2, hh).line('d2', -2 - P.draw, 0, 7, 0).dot(8, 0, 's1'); }
            }));
        };
        const offhand = () => {
            if (!oh || isArrows) return;
            if (isShield) lit('offHand', q => q.at(farHand[0] + (side ? 2 : 1), farHand[1] - 1, 0, z => { if (side) z.scale(0.8, 1); GearArt.shield(z, GearArt.id(oh), GearArt.ramps(oh)); }));
            else lit('offHand', q => q.at(farHand[0], farHand[1], (side ? 50 : 25) * Math.PI / 180, z => GearArt.weapon(z, GearArt.id(oh), GearArt.ramps(oh))));
        };
        const body = () => lit('chest', q => {
            const bw = side ? 4.5 : 5.2; q.poly(torso, [-bw + 1, -14 + top], [bw - 1, -14 + top], [bw, -11.5 + top], [4, -3 + top], [-4, -3 + top], [-bw, -11.5 + top]);
            if (robe) { q.poly(cr.cloth, [-4, -4.5 + top], [4, -4.5 + top], [6, -2], [-6, -2]); if (!up) q.line(BUILD_ACCENT(cid) || cr.trim, side ? 2 : -0.5, -13 + top, side ? 3 : -0.5, -3); }
            if (!g.chest && !up) q.dots(k.shirt[0], side ? 2 : -1, -12 + top, side ? 3 : 0, -12 + top).dots(k.shirt[2], side ? 2 : 0, -9 + top, side ? 2 : 0, -8 + top, -2, -5 + top, 0, -5 + top);
            if (plate) { q.ball(side ? 0 : -4.5, -12.5 + top, 2.6, 2, cr.metal); if (!side) q.ball(4.5, -12.5 + top, 2.6, 2, cr.metal); if (!up) q.dots(BUILD_ACCENT(cid) || cr.trim, side ? 2 : -1, -11 + top, side ? 2 : 0, -11 + top, side ? 2 : -1, -10 + top, side ? 2 : 0, -10 + top); }
            else if (g.chest && !robe && !up) q.line(BUILD_ACCENT(cid) || cr.trim, -4, -12 + top, 3, -6 + top);
            if (!robe) { q.rect('e8', -4, -4.5 + top, 8, 2); if (!up) q.dots(k.buckle, side ? 2 : -1, -5 + top, side ? 3 : 0, -5 + top, side ? 2 : -1, -4 + top, side ? 3 : 0, -4 + top); }
        });
        const amulet = () => { if (g.neck && !up) lit('amulet', q => { const x = side ? 2 : -1; q.dots(GearArt.ramps(g.neck).trim, x - 1, -13 + top, x + 2, -13 + top).dots(BUILD_ACCENT(GearArt.id(g.neck)) || GearArt.ramps(g.neck).gem, x, -12 + top, x + 1, -12 + top, x, -11 + top, x + 1, -11 + top); }); };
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
            if (k.style === 'curly_afro' && !g.head && !up) p.ball(0, -22.5, 6.5, 3, k.hair[1]).dots(k.hair[2], -4, -23, 2, -24, -1, -22).dots(k.hair[0], -5, -24, 1, -25);
            if (g.head) lit('head', q => HeroSprite.headgear(q, k, view));
            p.restore();
        };
        const hairBack = () => { if (!(g.head && HeroBattlerRenderer.isItemEnclosedHelm(g.head))) p.part(q => { q.save().move(0, top); HeroSprite.hair(q, k, view, true); q.restore(); }); };

        if (up) {
            offhand(); if (!isBow) weapon(); legs(); arm(SH, nearHand); arm(FS, farHand); if (isBow) weapon(); body(); quiver(); if (k.wings && !P.fall) wings(); cloak(); quiver(); hairBack(); head();
        } else if (side) {
            if (k.wings && !P.fall) wings(); cloak(); quiver(); hairBack(); if (!isShield) offhand(); if (isBow) weapon(); arm(FS, farHand); legs(); body(); amulet(); collar(); head(); if (isShield) offhand(); if (!isBow) weapon(); arm(SH, nearHand); ring();
        } else {
            if (k.wings && !P.fall) wings(); cloak(); quiver(); hairBack(); legs(); if (isBow) { arm(SH, nearHand); } body(); amulet(); collar(); if (!isBow) weapon(); arm(SH, nearHand); if (isBow) weapon(); if (!isShield) offhand(); arm(FS, farHand); if (isShield) offhand(); ring(); head();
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

    static FRAMES = { idle: 8, walk: 4, fly: 4, cheer: 2, hit: 2, dodge: 3, block: 1, death: 5, attack: 6, offcast: 6, stunned: 2 };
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
    static W = 184; static H = 104; static OX = 96; static OY = 94;
    static FRAMES = { idle: 4, walk: 4, attack: 6, hit: 2, dodge: 3, block: 1, death: 6, stunned: 2 };

    // a: attack swing (-1 = wound up, 1 = struck), s: step/sway, b: breath, m: mouth open, z: eyes shut
    static pose(anim, f) {
        const o = { anim, f, a: 0, s: [0, 1, 0, -1][f % 4], b: f % 4 > 1 ? 1 : 0, m: 0, z: 0, x: 0, y: 0, fly: [0, 1, 2, 1][f % 4], dead: 0 };
        if (anim === 'walk') { o.s = [2, 0, -2, 0][f % 4]; o.b = f % 2; o.step = 1; }
        if (anim === 'attack') Object.assign(o, { a: [-0.6, -1, 1, 1, 0.5, 0][f], x: [2, 4, -9, -10, -5, -1][f], m: f > 1 && f < 4 ? 1 : 0, b: f < 2 ? 1 : 0, s: [0, 1, -2, -2, -1, 0][f], fly: [2, 3, 0, 0, 1, 1][f] });
        if (anim === 'hit') Object.assign(o, { x: f ? 3 : 5, z: 1, b: 1, a: -0.2, m: 1, s: 1 });
        if (anim === 'dodge') Object.assign(o, { x: [5, 9, 4][f], y: [0, -4, 0][f], b: 1 });
        if (anim === 'block') Object.assign(o, { x: 1, a: -0.4, b: 1 });
        if (anim === 'stunned') Object.assign(o, { x: f % 2 ? 1 : 0, z: 1, b: 1, s: f % 2 ? 1 : -1 });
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

    // Where the weapon hand is and how the weapon points: [x, y in arm lengths from the shoulder, degrees from straight up; minus = toward the foe]
    static grip(o, rest = [-0.42, 0.66, -30]) {
        if (o.anim === 'attack') return [[-0.5, -0.3, -4], [-0.4, -0.84, 34], [-0.96, 0.08, -98], [-0.84, 0.44, -114], [-0.66, 0.62, -88], [-0.5, 0.68, -50]][o.f];
        if (o.anim === 'hit') return [rest[0] + 0.3, rest[1] - 0.04, rest[2] - 8];
        if (o.anim === 'block') return [-0.62, 0.12, 24];
        if (o.anim === 'dodge') return [rest[0] + 0.1, rest[1], rest[2] - 14];
        if (o.anim === 'stunned') return [-0.4, 0.8, -104 - (o.f % 2) * 4];
        if (o.dead) return [-0.3, 0.9, -70 - o.dead * 60];
        return [rest[0] - (o.step ? o.s * 0.03 : 0), rest[1] + o.b * 0.03, rest[2] + (o.step ? o.s * 3 : o.s)];
    }
    // Shoulder, elbow, hand. The arm has a fixed length and bends at the elbow.
    // Creatures face left, so bend -1 is how their arms fold: elbow behind a hanging hand, below an outstretched one, in front of a raised one
    static joint([x, y], [hx, hy], len, bend = -1) {
        const dx = hx - x, dy = hy - y, d = Math.max(0.01, Math.hypot(dx, dy)), L = len / 2, h = Math.sqrt(Math.max(0, L * L - d * d / 4));
        return [x + dx / 2 - dy / d * h * bend, y + dy / 2 + dx / d * h * bend];
    }
    static arm(p, S, H, c, bend = -1) {
        const E = CreatureArt.joint(S, H, c.len, bend), r = c.r;
        p.part(q => { q.limb(c.upper, [...S, r], [...E, r * 0.86]); q.limb(c.fore || c.upper, [...E, r * 0.9], [...H, r * 0.72]); if (c.cuff) c.cuff(q, E, H); q.ball(H[0], H[1], r * 0.98, r * 0.94, c.fist || c.fore || c.upper); });
        return E;
    }
    // Fingers wrapped round a handle: drawn last, over the weapon. Big fists show each finger
    static knuckles(p, [x, y], deg, r, c) {
        p.at(x, y, deg * Math.PI / 180, q => { for (const v of r >= 3 ? [-0.45, 0, 0.45] : [0]) q.line(c, -r * 0.6, v * r, r * 0.5, v * r); });
    }

    // Two-legged body seen three-quarters from the front. Returns where the hands ended up.
    static biped(p, o, c) {
        const { skin, top = skin, legs = skin, feet = legs, tw = 7, th = 12, leg = 8, r = 3, arm = 12, hr = 6, head = null, bow = 0, footW = 6 } = c;
        const hip = -leg, sag = o.anim === 'stunned' ? 2 : 0, sh = hip - th + o.b + sag, lunge = o.a > 0 ? -2.5 : o.a < 0 ? 1 : 0, wide = o.a > 0 ? 2 : 0;
        for (const d of [1, -1]) {
            const st = d * (o.s || 0) * (o.step ? 0.8 : 0) + d * wide, lift = o.step && d * o.s > 0 ? 2 : 0, x = d * (tw * 0.55 + bow) + st;
            p.part(q => { q.limb(legs, [d * tw * 0.5, hip - 1 + o.b, r], [x + (d < 0 ? -0.6 : 0.4), hip * 0.55 - lift * 0.6, r * 0.95], [x, -2 - lift, r * 0.8]); q.poly(feet, [x - footW * 0.72, -lift], [x - footW * 0.6, -2.4 - lift], [x - footW * 0.1, -3.6 - lift], [x + footW * 0.42, -3.4 - lift], [x + footW * 0.46, -lift]); });
        }
        const [gx, gy, deg] = c.raise && o.anim === 'attack' && o.f === 1 ? c.raise : CreatureArt.grip(o, c.rest), back = deg > 20, a = deg * Math.PI / 180;
        const S1 = [-tw + 0.4 + lunge, sh + r * 0.85], S2 = [tw - 0.2 + lunge, sh + r * 0.85], sleeve = c.sleeve || skin, A = { len: arm, r, upper: sleeve, fore: c.fore || skin, fist: c.fist || skin, cuff: c.cuff };
        const H1 = [S1[0] + gx * arm + (c.two ? tw * 0.5 : 0), S1[1] + gy * arm];
        const at = (d) => [H1[0] - Math.sin(a) * d, H1[1] + Math.cos(a) * d];
        let H2 = c.two ? at(r * 2.1) : o.anim === 'attack' ? [S2[0] + arm * [0.3, 0.1, 0.62, 0.55, 0.4, 0.3][o.f], S2[1] + arm * [0.6, 0.7, 0.4, 0.5, 0.62, 0.66][o.f]] : [S2[0] + arm * 0.24, S2[1] + arm * (0.72 + o.s * 0.02)];
        if (c.two) { const d = Math.hypot(H2[0] - S2[0], H2[1] - S2[1]); if (d > arm * 1.12) H2 = [S2[0] + (H2[0] - S2[0]) * arm * 1.12 / d, S2[1] + (H2[1] - S2[1]) * arm * 1.12 / d]; }
        const weapon = () => { if (c.weapon) p.part(q => q.at(H1[0], H1[1], a, z => c.weapon(z))); };
        const torso = () => p.part(q => { q.poly(top, [-tw - 1 + lunge, sh + 1.5], [-tw * 0.5 + lunge, sh - 0.6], [tw * 0.6 + lunge, sh - 0.6], [tw + 1 + lunge, sh + 1.5], [tw * 0.85, hip + o.b + 1], [-tw * 0.85, hip + o.b + 1]); if (c.belly) c.belly(q, sh, lunge); });
        if (!c.two) { CreatureArt.arm(p, S2, H2, A); if (r >= 3) CreatureArt.knuckles(p, H2, 90, r, (c.fist || c.fore || skin)[(c.fist || c.fore || skin).length - 1]); }
        if (c.behind) c.behind(p, sh, lunge);
        if (back) weapon();
        torso();
        const drawHead = () => { if (head) { p.save().move(lunge * 1.6 - 0.5, sh + sag); head(p, hr); p.restore(); } };
        if (back) { CreatureArt.arm(p, S1, H1, A); if (c.two) CreatureArt.arm(p, S2, H2, A); drawHead(); }
        else { drawHead(); weapon(); if (c.two) CreatureArt.arm(p, S2, H2, A); CreatureArt.arm(p, S1, H1, A); }
        if (c.weapon) CreatureArt.knuckles(p, H1, deg, r, (c.fist || skin)[(c.fist || skin).length - 1]);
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
    // Bat wing. S shoulder, E elbow, W wrist, tips: finger ends from the leading edge inward, root: where the skin meets the back
    static batWing(p, bone, skin, S, E, W, tips, root, r = 2) {
        p.part(q => {
            const pts = [W]; let prev = null;
            for (const t of [...tips, root]) {
                if (prev) { const m = [(prev[0] + t[0]) / 2, (prev[1] + t[1]) / 2]; pts.push([mix(m[0], W[0], 0.2), mix(m[1], W[1], 0.2)]); }
                pts.push(t); prev = t;
            }
            q.poly(skin[1], ...pts, S, E);
            // each panel is lit along its leading finger and shaded toward the next one
            tips.forEach((t, i) => { const n = tips[i + 1] || root, m = [mix((t[0] + n[0]) / 2, W[0], 0.2), mix((t[1] + n[1]) / 2, W[1], 0.2)]; q.poly(skin[2], W, m, [mix(m[0], n[0], 0.75), mix(m[1], n[1], 0.75)], n); q.poly(skin[0], W, t, [mix(t[0], m[0], 0.35), mix(t[1], m[1], 0.35)]); });
            for (const t of tips) q.limb(bone, [...W, r * 0.55], [...t, 0.5]);
            q.limb(bone, [...S, r * 1.25], [...E, r], [...W, r * 0.75]); q.poly(HIDE.bone, [W[0] - 1.4, W[1]], [W[0] + (S[0] > W[0] ? -2.4 : 2.4), W[1] - 4.4], [W[0] + 1.4, W[1]]);
        });
    }
    // Rows of small marks on one colour of a finished part: scales, bark, fur
    static texture(q, from, to, sx = 4, sy = 4) {
        const a = PAL_INDEX[from], b = PAL_INDEX[to];
        for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) if (q.buf[y * q.w + x] === a && y % (sy / 2) === 0 && (x + (y % sy ? sx / 2 : 0)) % sx === 0) q.buf[y * q.w + x] = b;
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
        skin: HIDE.goblin, top: ['e4', 'e6', 'e7'], legs: ['e5', 'e6', 'e7'], feet: HIDE.goblin, tw: 4.5, th: 10, leg: 6, r: 2.1, arm: 10, footW: 6, raise: [-0.9, -0.42, 14],
        weapon: z => { z.scale(-1, 1); z.line('e6', 0, 3, 0, -3, 2); z.poly(['w', 's1', 's3'], [-1, -3], [-1.5, -13], [3.5, -13], [4, -5], [2, -3]); z.dot(2, -11, 'ink'); },
        belly: (q, sh) => { q.line('y2', -4, sh + 8, 3, sh + 8); q.dots('d2', -1, sh + 2, 0, sh + 4); },
        head: (p) => {
            for (const d of [1, -1]) p.part(q => { q.poly(HIDE.goblin, [d * 4, -7], [d * 14, -12], [d * 13, -8], [d * 5, -3]); q.line('k2', d * 6, -6, d * 11, -9); if (d < 0) q.dots('y2', -14, -9, -14, -8); });
            p.part(q => { q.ball(0, -5.5, 7.4, 6.4, HIDE.goblin); q.poly(HIDE.goblin, [-3, -6], [-7, -3], [-2, -3]); });
            K.eyes(p, o, -5, 2, -8, 'y2', 3, 2); if (!o.z) p.dots('ink', -5, -7, 2, -7); p.line('g5', -6, -9, -3, -8).line('g5', 5, -9, 2, -8);
            if (o.m) { p.rect('r4', -4, -3, 7, 3); p.dots('w', -4, -3, -1, -3, 2, -3); } else { p.line('ink', -4, -2, 3, -2); p.dots('w', -3, -2, 1, -2); }
        }
    });
};

const giantKin = (c) => (p, o) => K.biped(p, o, { tw: 10, th: 17, leg: 10, r: 4, arm: 17, footW: 10, ...c(o) });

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
        const [gx, gy, deg] = K.grip(o, [-0.5, 0.6, -26]), SH = [-5.2 + l, sh + 1.2], H = [SH[0] + gx * 12, SH[1] + gy * 12], EL = K.joint(SH, H, 12);
        const sword = () => p.part(q => q.at(H[0], H[1], deg * Math.PI / 180, z => { z.scale(-1, 1); GearArt.weapon(z, 'scimitar', { metal: ['w', 's1', 's3'], wood: ['e4', 'e6', 'e7'], trim: 'y4', gem: 'r2' }); }));
        if (deg > 20) sword();
        p.part(q => { q.line('d1', 0, sh, 0, y, 2); q.limb(B, [-5 + l, sh + 1, 1.4], [5 + l, sh + 1, 1.4]); for (const i of [4, 7, 10]) q.limb(B, [-4.5 + l * 0.5, sh + i, 0.9], [0, sh + i + 1, 1], [4.5, sh + i, 0.9]); q.ball(0, y - 0.5, 3.6, 1.8, B); });
        p.part(q => { q.limb(B, [6, sh + 1, 1.2], [9, sh + 7, 1.2], [6, sh + 11, 1.1]); }); p.part(q => q.at(9, sh + 11, 0, z => { z.ball(0, 0, 5.4, 5.4, ['e4', 'e5', 'e7']); z.ball(0, 0, 2, 2, ['w', 's1', 's3']); z.dots('s1', -4, 0, 3, 0, 0, -4, 0, 3); }));
        if (deg <= 20) sword();
        p.part(q => { q.limb(B, [...SH, 1.4], [...EL, 1.1]); q.limb(B, [...EL, 1.4], [...H, 1.1]); q.ball(...H, 2, 1.8, B); });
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
    treant: { dies: 'fall', draw: (p, o) => {            // an old dead-looking tree that walks on its roots; the face is a split in the trunk
        const R = ['e3', 'e5', 'e6', 'e8'], M = ['g1', 'g2', 'g4'], sh = -30 + o.b * 0.7, l = o.a > 0 ? -5 : o.a < 0 ? 3 : 0, sag = o.anim === 'stunned' ? 3 : 0;
        const leaves = (q, x, y, r) => { q.ball(x, y, r, r * 0.74, ['g3', 'g4', 'g5', 'f4']); for (let i = 0; i < 9; i++) { const a = i * 0.7 + x, c = Math.cos(a), t = Math.sin(a); q.poly(t < -0.2 ? 'g3' : t < 0.5 ? 'g4' : 'g5', [x + c * r * 0.75 - 1.6, y + t * r * 0.55], [x + c * (r + 2.4), y + t * (r * 0.74 + 2)], [x + c * r * 0.75 + 1.6, y + t * r * 0.55 + 1]); } q.dots('g2', Math.round(x - r * 0.4), Math.round(y - r * 0.4), Math.round(x - r * 0.1), Math.round(y - r * 0.5), Math.round(x + r * 0.2), Math.round(y - r * 0.2)); };
        const twig = (q, x, y, x2, y2, r) => q.limb(R, [x, y, r], [(x + x2) / 2 + 1, (y + y2) / 2 - 1, r * 0.8], [x2, y2, r * 0.5]);
        // Arms: a long branch with three twig fingers
        const hand = (S, H, far) => { const E = K.joint(S, H, 27); p.part(q => { q.limb(R, [...S, 3.6], [...E, 2.7]); q.limb(R, [...E, 2.9], [...H, 2.2]); twig(q, E[0], E[1], E[0] + 4, E[1] - 6, 1.2); }); p.part(q => { for (const [x, y] of [[-6, -5], [-8, 0], [-5, 5]]) q.limb(R, [...H, 1.7], [H[0] + x * 0.6, H[1] + y * 0.8, 1.2], [H[0] + x - (y ? 0 : 1), H[1] + y + 1, 0.6]); }); if (far) p.part(q => leaves(q, E[0] + 4, E[1] - 7, 3.2)); };
        const G = o.anim === 'attack' ? [[-8, -12], [4, -24], [-25, 1], [-22, 10], [-17, 13], [-14, 11]][o.f] : o.anim === 'hit' ? [-10, 4] : o.anim === 'block' ? [-15, -4] : o.dead || sag ? [-7, 22] : [-15, 9 + o.s * 0.8];
        // Back boughs and crown
        p.part(q => { twig(q, 4, sh - 6, 17 + o.s * 0.4, sh - 21, 3); twig(q, 0, sh - 6, -3, sh - 24, 3); twig(q, -4, sh - 5, -16 + o.s * 0.4, sh - 17, 2.6); twig(q, 12, sh - 15, 23, sh - 14, 1.5); });
        p.part(q => { leaves(q, 19 + l * 0.5 + o.s * 0.4, sh - 21, 8); leaves(q, 24 + l * 0.5, sh - 13, 5); }); p.part(q => { leaves(q, -17 + l + o.s * 0.4, sh - 18, 7.4); }); p.part(q => leaves(q, 2 + l * 0.7, sh - 24 + o.b * 0.4, 11));
        p.part(q => { const x = l * 0.7; twig(q, -2 + x, sh - 25, -9 + x, sh - 38, 1.9); twig(q, -5 + x, sh - 30, -13 + x, sh - 32, 1.2); twig(q, 6 + x, sh - 25, 13 + x, sh - 38, 1.9); twig(q, 9 + x, sh - 30, 17 + x, sh - 32, 1.2); });   // dead boughs stand out of the crown like horns
        hand([9 + l * 0.4, sh + 3], [o.anim === 'attack' ? [20, 24, 14, 16, 20, 20][o.f] : 21, sh + (o.anim === 'attack' && o.f < 2 ? -4 : 12 - o.s * 0.8)], true);
        // Roots for feet
        for (const [x, x2, k] of [[7, 17, -1], [3, 9, 1], [-3, -7, -1], [-8, -18, 1]]) { const st = k * o.s * (o.step ? 1.4 : 0), up = o.step && k * o.s > 0 ? 2 : 0; p.part(q => q.limb(R, [x, -9, 3.6], [(x + x2) / 2 + st * 0.5, -4 - up, 2.6], [x2 + st, -1 - up, 1.2])); }
        p.part(q => {                                      // trunk, narrow at the waist, twisted grain
            q.poly(R, [-10 + l, sh - 1], [-6 + l, sh - 9], [-2 + l, sh - 6], [2 + l, sh - 10], [6 + l, sh - 6], [11 + l, sh], [9 + l * 0.6, sh + 12], [11, -4], [6, -2], [0, -4], [-6, -2], [-11, -4], [-9 + l * 0.6, sh + 12]);
            for (const [a, b, x, y] of [[-8, 13, -7, 21], [-5, 17, -6, 24], [7, 11, 6, 20], [4, 18, 6, 25], [0, 19, -1, 25], [8, 2, 7, 8]]) q.line('e8', a + l * 0.5, sh + b, x, sh + y);
            for (const [a, b, x, y] of [[-9, 3, -8, 10], [2, 20, 3, 25], [-3, 20, -4, 24]]) q.line('e3', a + l * 0.5, sh + b, x + l * 0.4, sh + y);
            q.poly(M, [-11 + l, sh], [-7 + l, sh - 8], [-4 + l, sh - 5], [-7 + l, sh + 1], [-8 + l, sh + 5]); q.dots('g3', 9, -8, 10, -7, 8, -6, 9, -5, -10, -7, -9, -6);
        });
        p.save().move(l, sh + sag);                        // face: slanted hollow eyes under a heavy brow, a jagged split for a mouth
        p.poly('ink', [-8, 0], [-1, 4], [-3, 7], [-7, 5]).poly('ink', [7, 0], [1, 4], [3, 7], [6, 5]);
        o.z ? p.line('y4', -6, 5, -4, 5).line('y4', 4, 5, 5, 5) : p.dots('r2', -7, 2, -6, 3, -5, 3, -4, 5, -3, 5, 6, 2, 5, 3, 4, 3, 3, 5, 2, 5).dots('y2', -5, 4, -4, 4, 3, 4, 4, 4).dots('y1', -5, 4, 4, 4);      // embers deep in the wood
        p.line('e3', -9, -2, -2, 2).line('e3', 8, -2, 2, 2).line('e8', 0, 5, -1, 9);
        const m = o.m * 3; p.poly('ink', [-7, 10], [-4, 12], [-1, 10], [2, 12], [6, 10], [5, 15 + m], [2, 13 + m], [-1, 16 + m], [-4, 13 + m], [-6, 15 + m]); if (o.m) p.poly('r4', [-4, 13], [3, 13], [2, 15], [-3, 15]);
        p.restore();
        p.part(q => { q.limb(['r1', 'r2', 'r4'], [9, -13, 2.2], [11, -13, 2]); q.rect('d1', 9, -12, 2, 2); });
        hand([-8 + l, sh + 4], [-8 + l + G[0], sh + 4 + G[1]]);
    }, after: (p, o) => { const k = o.f % 4; p.dots('g2', [-20, 22, -12, 26][k], [-30, -22, -14, -8][k]).dots('g3', [18, -26, 28, -18][k], [-10, -18, -34, -4][k]); if (o.anim === 'attack' && o.f === 2) p.dots('e4', -46, -20, -48, -26, -44, -30).dots('g2', -50, -22, -46, -34); } },
    witch: { dies: 'fall', draw: (p, o) => {
        const R = ['p2', 'p3', 'p4'], S = ['g1', 'g2', 'g4'], sh = -21 + o.b, l = o.a > 0 ? -2 : 0, up = o.a < 0 ? 8 : 0;
        p.part(q => { q.line('e6', 10, sh - 10 + o.b, 10, -4, 2); q.poly(['d1', 'd2', 'd4'], [7, -7], [13, -7], [15, 0], [6, 0]); q.line('r2', 8, -7, 12, -7); });
        p.part(q => { q.poly(R, [-4 + l, sh], [5 + l, sh], [9, -2], [11 + o.s, 0], [-9 + o.s, 0], [-7, -5]); q.line('p4', 0, sh + 9, 1, -2).line('p4', 4, sh + 9, 6, -2); q.line('y2', -5, sh + 9, 6, sh + 9); q.rect('y1', -1, sh + 8, 3, 3); });
        p.part(q => { const A = [4.6 + l, sh + 2.6], B = [10.5, sh + 9.5]; q.limb(R, [...A, 2.2], [...K.joint(A, B, 11), 2.4], [B[0] - 0.6, B[1] - 1.2, 2.4]); q.ball(...B, 1.6, 1.6, S); });
        const H = [-12 + l * 2, sh + (o.a > 0 ? 3 : 7) - up], S1 = [-3.6 + l, sh + 2.6], E1 = K.joint(S1, H, 11); p.part(q => { q.limb(R, [...S1, 2.2], [...E1, 2.4], [H[0] + 1.6, H[1], 2.4]); q.ball(H[0], H[1], 1.6, 1.6, S); });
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
        const arm = (A, B) => p.part(q => q.limb(S, [...A, 1.3], [...K.joint(A, B, 8), 1.1], [...B, 1.1])); arm([2.6 + l, y - 1.6], [7, y + 4]); const H = [-9 + l * 2, y - 1 - (o.a < 0 ? 5 : 0)]; arm([-2.6 + l, y - 1.6], H); p.line('e4', H[0], H[1], H[0] - 3, H[1] - 6); p.part(q => q.poly(['y1', 'y2', 'y3'], [H[0] - 4, H[1] - 11], [H[0] - 2, H[1] - 8], [H[0] - 4, H[1] - 5], [H[0] - 6, H[1] - 8]));
        p.save().move(l * 1.4, y - 3); p.part(q => { q.ball(0, -5, 5.6, 5.2, S); }); p.part(q => { q.ball(0, -7.5, 6.2, 4.6, ['k1', 'k2', 'k3'], 0, [-99, -6]); q.limb(['k1', 'k2', 'k3'], [5, -7, 2], [7, -2 + o.b, 1.2]); q.dots('k2', -6, -6, -5, -5, 5, -6); q.dots('y2', 0, -12, -1, -12); }); K.eyes(p, o, -4, 1, -5, 'b4', 2, 2); if (!o.z) p.dots('b2', -4, -4, 1, -4); o.m ? p.dots('r3', -1, -1, 0, -1) : p.dots('r2', -1, -1); p.dots('k1', -5, -2, 3, -2); p.restore();
    }, after: (p, o) => { const k = o.f % 4; p.dots('y1', [-18, 14, -8, 20][k], [-12, -36, -40, -8][k], [16, -12, 22, -20][k], [-6, -6, -26, -30][k]); if (o.anim === 'attack' && o.f > 1 && o.f < 5) for (let i = 0; i < 5; i++) p.dots(i % 2 ? 'y1' : 'k1', -18 - o.f * 3 + i * 3, -24 + ((i * 5 + o.f * 3) % 9)); } },
    druid: { dies: 'fall', draw: (p, o) => {
        const R = ['g2', 'g3', 'g4', 'g5'], sh = -25 + o.b, l = o.a > 0 ? -2 : 0, up = o.a < 0 ? 7 : 0;
        p.part(q => { q.poly(R, [-6 + l, sh], [7 + l, sh], [11, -3], [13 + o.s, 0], [-11 + o.s, 0], [-9, -4]); q.poly(['e3', 'e5', 'e6'], [-3 + l, sh + 2], [2 + l, sh + 2], [3, 0], [-4, 0]); q.line('y2', -2, sh + 13, 1, sh + 13).line('g1', -8, -3, -5, -3).line('g1', 5, -3, 9, -3); });
        p.part(q => { const A = [6.4 + l, sh + 3.4], B = [11.5, sh + 13]; q.limb(R, [...A, 2.8], [...K.joint(A, B, 13), 2.8], [B[0], B[1] - 1.8, 2.8]); q.ball(...B, 1.8, 1.8, ['e2', 'e3', 'e5']); });
        const H = [-13 + l * 2, sh + 8 - up]; p.part(q => q.at(H[0], H[1], o.a > 0 ? -0.5 : 0, z => { z.limb(HIDE.bark, [0, 15, 1.2], [0, -14, 1.3], [-3, -19, 1.2], [1, -22, 1]); z.limb(HIDE.bark, [0, -13, 1], [4, -17, 1], [3, -21, 0.8]); z.ball(0.5, -18, 2.4, 2.4, ['w', 'g1', 'g2']); z.dots('g2', 3, -9, 4, -10, -3, -5); }));
        p.part(q => { const A = [-5.2 + l, sh + 3.4]; q.limb(R, [...A, 2.8], [...K.joint(A, H, 14), 2.8], [H[0] + 1.8, H[1], 2.6]); q.ball(H[0], H[1], 1.8, 1.8, ['e2', 'e3', 'e5']); });
        p.save().move(l * 1.5, sh);
        for (const d of [1, -1]) p.part(q => { q.limb(['d1', 'd2', 'd4'], [d * 4, -10, 1.3], [d * 9, -15, 1.2], [d * 9, -21, 0.8]); q.limb(['d1', 'd2', 'd4'], [d * 8, -14, 1], [d * 14, -17, 0.7]); });
        p.part(q => q.ball(0, -5.5, 6.4, 6.6, R)); p.part(q => { q.ball(-0.6, -4, 4.6, 4.4, ['e2', 'e3', 'e5']); q.poly(['w', 's1', 's2'], [-5, -3], [4, -3], [2, 5], [-1, 9], [-4, 5]); q.line('s1', -5, -7, -3, -6).line('s1', 1, -6, 3, -7); }); K.eyes(p, o, -4, 1, -6, 'g1', 2, 1); if (o.m) p.rect('r4', -2, -1, 3, 2); p.restore();
    }, after: (p, o) => { const k = o.f % 4; p.dots('g1', [-22, 18, 8, 22][k], [-30, -34, -44, -14][k]).dots('g2', [20, -24, 16, -6][k], [-24, -16, -40, -48][k]); if (o.anim === 'attack' && o.f > 1 && o.f < 5) for (let i = 0; i < 4; i++) p.poly(['g1', 'g2', 'g4'], [-16 - o.f * 3 + i * 4, -2], [-14 - o.f * 3 + i * 4, -10 - (i * 7) % 5], [-12 - o.f * 3 + i * 4, -2]); } },

    raider: { draw: (p, o) => K.biped(p, o, {
        skin: ['e2', 'e3', 'e5'], top: ['w', 'd1', 'd3'], legs: ['d1', 'd2', 'd4'], feet: ['e5', 'e6', 'e7'], sleeve: ['w', 'd1', 'd3'], tw: 6, th: 13, leg: 9, r: 2.4, arm: 12, footW: 6,
        behind: (p, sh) => p.part(q => { q.poly(['r2', 'r3', 'r4'], [2, sh], [8, sh], [14 + o.s, -7], [7, -6]); }),
        belly: (q, sh) => { q.rect(['r2', 'r3', 'r4'], -6, sh + 8, 12, 3); q.poly(['r2', 'r3', 'r4'], [2, sh + 10], [5, sh + 10], [5, sh + 17], [2, sh + 16]); q.line('e6', -5, sh, 5, sh + 8, 1.6); q.dots('y2', 0, sh + 9, 1, sh + 9); },
        weapon: z => { z.scale(-1, 1); GearArt.weapon(z, 'scimitar', { metal: ['w', 's1', 's3'], wood: ['e4', 'e6', 'e7'], trim: 'y2', gem: 'r2' }); },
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
        p.part(q => q.ball(-8, y - 1, 4.8, 4.4, R)); if (o.z) p.line('ink', -12, y - 2, -10, y - 2).line('ink', -7, y - 2, -5, y - 2); else p.dots('ink', -12, y - 3, -11, y - 2, -10, y - 2, -7, y - 2, -6, y - 2, -5, y - 3).dots('r2', -11, y - 1, -7, y - 1).dots('ink', -10, y - 1, -6, y - 1); p.part(q => { q.limb(['r1', 'r2', 'r4'], [-11, y + 2, 1.2], [-14, y + 4 + o.m, 0.8]); q.limb(['r1', 'r2', 'r4'], [-7, y + 3, 1.2], [-9, y + 5 + o.m, 0.8]); });
    }, after: (p, o) => { if (o.anim === 'idle' && o.f === 1) p.dot(1, -26, 'g1'); } },
    fire_beatle: { dies: 'sink', draw: (p, o) => {       // a horned beetle: long black shell split by glowing seams
        const R = ['s3', 's4', 's5', 'ink'], T = ['s2', 's4', 's5'], y = -12 + o.b * 0.7, l = o.a > 0 ? -4 : o.a < 0 ? 2 : 0, tilt = o.a > 0 ? -2 : o.a < 0 ? 1 : 0;
        const leg = (x, k, far) => { const st = k * o.s * (o.step ? 1.6 : 0.4), c = far ? ['s4', 's5', 'ink'] : ['s2', 's3', 's5'], u = far ? -1.5 : 0; p.part(q => { q.limb(c, [x, y + 3, 1.8], [x - 3 + st * 0.5, y - 1 + (far ? 2 : 4), 1.6], [x - 6 + st, -1 + u, 1]); q.dots('y3', x - 4 + Math.round(st * 0.5), Math.round(y + (far ? 1 : 3))); q.line(c[1], x - 6 + st, -1 + u, x - 9 + st, u); }); };
        leg(-7, -1, 1); leg(3, 1, 1); leg(13, -1, 1);
        p.part(q => {                                      // wing cases
            q.limb(R, [-2, y - 2, 8], [9, y - 3, 9], [19, y, 5.4]); q.poly('s5', [-9, y + 5], [22, y + 5], [18, y + 8], [-6, y + 8]);
            q.line('y3', -7, y - 6, 4, y - 9).line('y2', 4, y - 9, 14, y - 8).line('y3', 14, y - 8, 23, y - 1);
            // lava in the cracks: a red-hot rim round a bright core that pulses
            const core = o.f % 2 ? 'y1' : 'y2';
            for (const [x, d] of [[-1, 0], [6, 1], [13, 0]]) q.limb('r2', [x, y - 6 + d, 1.3], [x + 2, y - 2, 1.7], [x, y + 2, 1.7], [x + 2, y + 5, 1.3]).line('y3', x, y - 6 + d, x + 2, y - 2).line(core, x + 2, y - 2, x, y + 2).line('y3', x, y + 2, x + 2, y + 5);
            q.line('r3', 2, y, 6, y - 2).line('r3', 9, y + 1, 13, y - 2).line('r2', -5, y + 7, 17, y + 7).dots(core, -2, y + 7, 4, y + 7, 9, y + 7, 14, y + 7);
            q.line('s2', -5, y - 8, 3, y - 11).dots('w', -4, y - 8, -3, y - 8);
        });
        leg(-4, 1); leg(7, -1); leg(17, 1);
        p.part(q => { q.ball(-10 + l * 0.6, y - 1, 6.4, 8, T); q.line('y3', -7 + l * 0.6, y - 7, -6 + l * 0.6, y + 5); q.dots('s1', -13 + l * 0.6, y - 5, -12 + l * 0.6, y - 6); });
        p.save().move(-17 + l, y + 1 + tilt);
        p.part(q => q.ball(0, 0, 5, 5.4, T));
        p.part(q => { q.limb(['s1', 's3', 's5'], [0, -4, 2.4], [-5, -10 - o.b, 2], [-12, -13 - o.b, 1.4]); q.limb(['s1', 's3', 's5'], [-10, -12 - o.b, 1.3], [-13, -17 - o.b, 0.6]); q.limb(['s1', 's3', 's5'], [-11, -13 - o.b, 1.2], [-17, -13 - o.b, 0.5]); });
        for (const d of [1, 0]) p.part(q => q.limb(['r1', 'r3', 'r4'], [-3, 2 + d * 2, 1.6], [-8, 1 + d * 3 - o.m * (d ? -1 : 2), 1.4], [-11 + d, 3 + d * 2 - o.m * (d ? -2 : 2), 0.7]));
        o.z ? p.line('y4', -4, -1, -1, -1) : p.dots('y1', -4, -2, -3, -1, -2, -1).dots('r2', -4, -1).line('ink', -5, -3, -1, -2);
        p.restore();
    }, after: (p, o) => { const y = -22, k = o.f % 4; for (const [x, h] of [[6, 6], [11, 9], [16, 7]]) { const t = h + [0, 2, 1, 3][(k + x) % 4], s = (k + x) % 2; p.poly('r2', [x - 3, y + 1], [x - 1 + s, y - t], [x + 3, y + 1]).poly('y3', [x - 2, y + 1], [x + s, y - t * 0.6], [x + 2, y + 1]).dot(x, y, 'y1'); } p.dots('y2', [2, 20, 8, 14][k], [-38, -35, -40, -37][k]); if (o.anim === 'attack' && o.f === 1) p.ball(-29, -9, 2.4, 2.4, ['w', 'y1', 'y3']); } },
    mummy: { dies: 'fall', draw: (p, o) => {             // bent forward, reaching, wrappings torn open over dark flesh
        const R = ['w', 'd1', 'd3'], D = 'e8', sh = -28 + o.b + (o.anim === 'stunned' ? 2 : 0), l = o.a > 0 ? -4 : o.a < 0 ? 2 : 0;
        const wraps = (q, list, c = 'd4') => { for (const [a, b, x, y] of list) q.line(c, a, b, x, y); };
        for (const d of [1, -1]) { const st = d * o.s * (o.step ? 1.2 : 0) + (o.a > 0 ? d * 2 : 0), x = d * 4 + st, lift = o.step && d * o.s > 0 ? 2 : 0; p.part(q => { q.limb(R, [d * 3.4, -12, 3.2], [x + (d < 0 ? -1 : 0), -6 - lift, 2.7], [x, -2 - lift, 2.4]); q.poly(R, [x - 5, -lift], [x - 4, -3 - lift], [x + 2, -3 - lift], [x + 2.6, -lift]); wraps(q, [[x - 3, -8 - lift, x + 2, -9 - lift], [x - 3, -5 - lift, x + 2, -4 - lift]]); if (d > 0) q.dots(D, x, -7 - lift, x + 1, -7 - lift, x + 1, -6 - lift); }); }
        const claw = (H, r) => p.part(q => { q.ball(...H, r, r * 0.9, R); for (const [x, y] of [[-3.4, -2.6], [-4.4, 0], [-3.4, 2.4]]) q.limb(['o2', 'o3', 'o4'], [H[0] - 1, H[1] + y * 0.5, 0.9], [H[0] + x - 1.6, H[1] + y, 0.6]); });
        const reach = o.anim === 'attack' ? [[-7, -7], [-3, -13], [-16, 0], [-15, 3], [-12, 2], [-11, 1]][o.f] : o.anim === 'stunned' || o.dead ? [-4, 13] : o.anim === 'hit' ? [-7, -4] : [-12, o.s * 0.7];
        const S2 = [6 + l, sh + 4], HF = [S2[0] + reach[0] * 0.9 - 2, S2[1] + reach[1] - 2]; K.arm(p, S2, HF, { len: 17, r: 2.6, upper: R }, -1); claw(HF, 2.6);
        p.part(q => {
            q.poly(R, [-9 + l, sh + 3], [-4 + l, sh - 1], [6 + l, sh], [9 + l, sh + 4], [7, -10], [-6, -10]);
            wraps(q, [[-8 + l, sh + 7, 8, sh + 3], [-7, sh + 11, 8, sh + 8], [-7, sh + 12, 7, sh + 16], [-6, sh + 17, 7, sh + 13]]);
            q.poly(D, [-2 + l * 0.6, sh + 6], [4 + l * 0.6, sh + 5], [3, sh + 11], [-1, sh + 10]); q.line('d2', -1, sh + 7, 3, sh + 7).line('d3', -1, sh + 9, 2, sh + 9);
        });
        p.part(q => q.limb(['d1', 'd2', 'd4'], [7, sh + 14, 1.2], [10, sh + 19, 1], [9 + o.s, sh + 24, 0.7]));
        p.save().move(-4 + l * 1.7, sh + 1 + (o.dead ? 2 : 0));
        p.part(q => {
            q.ball(0, -6, 6.6, 7, R); q.poly(R, [-6, -4], [3, -3], [1, 2 + o.m], [-5, 2 + o.m]);
            wraps(q, [[-5, -11, 5, -9], [-6, -10, 2, -12], [2, -3, 6, -6]]);
            q.ball(-4.4, -5.6, 2.4, 2.2, 'ink'); q.ball(1.4, -5.4, 2.4, 2.2, 'ink'); q.line('ink', -7, -9, -3, -7).line('ink', 4, -9, 0, -7);
            q.poly('ink', [-6, -2], [2, -2], [1, 1 + o.m * 2], [-5, 1 + o.m * 2]); q.dots('w', -6, -2, -4, -2, -2, -2, 0, -2).dots('d2', -5, o.m * 2, -3, o.m * 2, -1, o.m * 2).line('d4', -7, 2 + o.m * 2, 1, 2 + o.m * 2);
        });
        o.z ? p.line('r3', -5, -5, -3, -5).line('r3', 0, -5, 2, -5) : p.dots('r2', -5, -6, -4, -6, 1, -6, 2, -6, -4, -5, 1, -5).dots('y1', -5, -6, 1, -6);
        p.part(q => {         // a loosened end of bandage: flat, limp and frayed
            const w = o.s; q.poly(['d1', 'd2', 'd3'], [4, -7], [7, -6], [9 + w * 0.5, 2], [9 + w, 9], [7.5 + w, 7], [6 + w, 10], [6 + w * 0.5, 2]);
            q.line('d4', 5, -3, 8, -4).line('d4', 6 + w * 0.4, 1, 9 + w * 0.4, 0).line('d4', 6 + w, 5, 9 + w, 4);
        });
        p.restore();
        const S1 = [-7 + l, sh + 5], HN = [S1[0] + reach[0], S1[1] + reach[1] + 1];
        K.arm(p, S1, HN, { len: 17, r: 2.9, upper: R, cuff: (q, E, H) => { const m = [(E[0] + H[0]) / 2, (E[1] + H[1]) / 2]; q.line('d4', E[0] - 1, E[1] - 2, E[0] + 1, E[1] + 2).line('d4', m[0] - 1, m[1] - 2, m[0] + 1, m[1] + 2); } }, -1); claw(HN, 3);
        p.part(q => q.limb(['d1', 'd2', 'd4'], [HN[0] + 3, HN[1] + 2, 1], [HN[0] + 4, HN[1] + 7 + o.s, 0.9], [HN[0] + 2, HN[1] + 11 + o.s, 0.6]));
    }, after: (p, o) => { const k = o.f % 4; p.dots('o1', [-16, 12, 16, -12][k], [-4, -30, -14, -36][k]).dots('d3', [14, -14, 8, 18][k], [-3, -2, -1, -6][k]); } },
    djinn: { dies: 'fade', draw: (p, o) => {
        const R = ['b1', 'b2', 'b3', 'b4'], y = -14 - o.fly, sh = y - 15, l = o.a > 0 ? -3 : 0;
        p.part(q => { q.limb(R, [0, y, 6], [3 + o.s, y + 5, 4], [-2 - o.s, y + 9, 2.6], [2, y + 12, 1.4]); q.line('b1', -4, y + 2, 3, y + 3).line('b1', -3, y + 7, 2, y + 6); });
        const ar = o.a < 0 ? mix(1.0, 2.8, -o.a) : mix(1.0, 1.6, o.a), S = [-7.4 + l, sh + 2.8], H = [S[0] - Math.sin(ar) * 10, S[1] + Math.cos(ar) * 10], E = K.joint(S, H, 12);
        p.part(q => { q.limb(R, [7.4 + l, sh + 2.8, 3.2], [13, sh + 7.5, 2.8], [10, sh + 12.5, 2.4]); q.ball(11.4, sh + 10.4, 2.8, 1.6, HIDE.gold); q.ball(9.8, sh + 13, 2.4, 2.4, R); });
        p.part(q => { q.poly(R, [-9 + l, sh], [9 + l, sh], [5, y + 1], [-5, y + 1]); q.line('b4', l, sh + 3, l, y - 3).line('b4', -5 + l, sh + 6, 5 + l, sh + 6); q.rect(HIDE.gold, -6, y - 1, 12, 3); q.dots('r2', -1, y, 0, y); });
        p.part(q => { q.limb(R, [...S, 3.2], [...E, 2.8], [...H, 2.4]); q.ball(mix(E[0], H[0], 0.55), mix(E[1], H[1], 0.55), 2.8, 2, HIDE.gold); q.ball(...H, 2.6, 2.6, R); });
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
        skin: HIDE.troll, top: HIDE.troll, legs: HIDE.troll, feet: HIDE.troll, tw: 8.5, th: 16, leg: 9, r: 3.6, arm: 16.5,
        belly: (q, sh) => { q.line('g5', 0, sh + 4, 0, sh + 10); q.poly(['e4', 'e6', 'e7'], [-8, sh + 13], [8, sh + 13], [9, sh + 21], [4, sh + 18], [0, sh + 22], [-4, sh + 18], [-9, sh + 21]); q.line('d2', -7, sh + 13, 7, sh + 13); q.dots('g1', -5, sh + 4, -4, sh + 4, 4, sh + 5); },
        weapon: z => { z.limb(HIDE.bark, [0, 6, 1.5], [0, -10, 1.8]); z.poly(HIDE.stone, [-5, -9], [-6.5, -16], [-2, -20], [4, -19], [6.5, -13], [4, -9]); z.line('e6', -5, -13, 5, -14).line('e6', -5, -15, 5, -12); },
        head: (p) => { for (const d of [1, -1]) p.part(q => q.poly(HIDE.troll, [d * 5, -6], [d * 14, -11], [d * 6, -1])); p.part(q => { q.ball(0, -4, 7.4, 6.6, HIDE.troll); q.ball(-1, -0.5, 6, 3.6, HIDE.troll); }); p.part(q => { for (const x of [-4, -1, 2, 5]) q.poly(['r1', 'r2', 'r3'], [x - 2, -9], [x, -16 + o.b], [x + 2, -9]); }); K.eyes(p, o, -5, 2, -6, 'y2', 2, 2); p.line('g5', -6, -7, 4, -7); p.ball(-2, -2.5, 2, 1.6, ['g1', 'g2', 'g3']); p.line(o.m ? 'r4' : 'ink', -5, 1, 3, 1, o.m ? 3 : 1); p.dots('w', -5, 0, -5, -1, 3, 0, 3, -1); }
    })) },
    harpee: { dies: 'fall', draw: (p, o) => {            // same purple feathers and pink hair, now a snarling hunter with real talons
        const R = ['p1', 'p2', 'p3', 'p4'], B = ['w', 'k1', 'k3'], y = -27 - o.fly * 1.4 + (o.anim === 'stunned' ? 4 : 0), l = o.a > 0 ? -5 : o.a < 0 ? 4 : 0, up = o.anim === 'attack' ? [6, 13, 11, 8, 4, 3][o.f] : o.dead ? -8 : [4, 0, -5, 0][o.f % 4];
        // Wings: long separate feathers, darker toward the tips, a hooked thumb at the bend
        const wing = (d) => p.part(q => {
            const S = [d * 4, y - 5], E = [d * 13, y - 11 - up * 0.7], W = [d * 22, y - 9 - up * 1.1];
            for (let i = 0; i < 9; i++) { const t = i / 8, a = [mix(S[0], W[0], t), mix(S[1], W[1], t) - Math.sin(t * Math.PI) * 3], len = 8 + 9 * t, dx = d * (t * t * 12 - 1), dy = len * (1 - t * 0.42) - up * t * 0.55; q.limb([R[1], R[2], R[3]], [...a, 1.9], [a[0] + dx, a[1] + dy, 1.1]); q.dots('ink', Math.round(a[0] + dx), Math.round(a[1] + dy)); if (i) q.line('p4', a[0] - d * 1.6, a[1] + 3, a[0] + dx * 0.8 - d * 1.6, a[1] + dy * 0.8); }
            q.limb(R, [...S, 2.6], [...E, 2.4], [...W, 1.7]); for (let i = 1; i < 6; i++) q.dots('p1', Math.round(mix(S[0], W[0], i / 6)), Math.round(mix(S[1], W[1], i / 6) - Math.sin(i / 6 * Math.PI) * 3));
            q.limb(HIDE.bone, [W[0], W[1] - 1, 1], [W[0] - d * 1, W[1] - 5, 0.5]);
        });
        wing(1); wing(-1);
        p.part(q => { for (const x of [-3, 0, 3]) q.limb([R[1], R[2], R[3]], [x * 0.5 + 2, y + 9, 1.8], [x + 5 + o.s * 0.5, y + 19 - Math.abs(x), 0.9]); });
        const talon = (d) => { const strike = o.a > 0, fx = strike ? -14 + d * 3 : d * 4 - 1 + l * 0.3, fy = strike ? y + 9 + d * 2 : y + 17 + (o.a < 0 ? -5 : 0); p.part(q => { q.limb(R, [d * 3 + l * 0.4, y + 7, 3], [mix(d * 3, fx, 0.45), mix(y + 8, fy, 0.5), 2.2]); q.limb(HIDE.gold, [mix(d * 3, fx, 0.45), mix(y + 8, fy, 0.5), 1.5], [fx, fy, 1.4]); }); p.part(q => { for (const [x, yy] of strike ? [[-5, -3], [-6, 1], [-3, 4], [3, 3]] : [[-4, 3], [-1, 4], [3, 3]]) { q.limb(HIDE.gold, [fx, fy, 1.3], [fx + x * 0.7, fy + yy * 0.6, 1]); q.limb('ink', [fx + x * 0.7, fy + yy * 0.6, 0.8], [fx + x - (strike ? 1 : 0.6), fy + yy + 1.4, 0.6]); } }); };
        talon(1);
        p.part(q => { q.ball(l * 0.6, y + 1, 6, 8.6, R); q.poly(B, [-5 + l, y - 5], [1 + l, y - 6], [2 + l * 0.6, y + 2], [-2 + l * 0.6, y + 7], [-5 + l * 0.7, y + 1]); q.dots('k3', -3 + l, y - 2, -1 + l, y, -3 + l, y + 2, 0 + l, y - 3); });
        talon(-1);
        p.save().move(l * 1.3 - 1, y - 9 + (o.dead ? 2 : 0));
        p.part(q => { for (const [x, yy] of [[8, -9], [11, -5], [10, 0], [7, 5], [4, -11], [-1, -12]]) q.limb(['k1', 'k2', 'k3'], [1, -3, 2.6], [x * 0.7, yy * 0.8, 1.7], [x + o.s * 0.6, yy, 0.6]); });   // wild hair
        p.part(q => { q.ball(-0.4, -2.5, 5.4, 5.4, ['e1', 'e2', 'e4']); q.poly(['e1', 'e2', 'e4'], [-5, -1], [1, 1], [-1, 5 + o.m * 2], [-4, 4 + o.m * 2]); });
        p.part(q => { q.poly(['k1', 'k2', 'k3'], [-6, -5], [-3, -8], [3, -8], [5, -3], [3, -5], [0, -4], [-2, -6], [-4, -4]); });
        p.poly(['y1', 'y3', 'y4'], [-4, -3], [-1, -2], [-3, 1], [-7, 3], [-6, 0]);      // hooked beak of a nose
        p.poly('ink', [-5, 2], [0, 1], [-1, 3 + o.m * 2.4], [-4, 3 + o.m * 2.4]); p.dots('w', -5, 2, -3, 2, -1, 2); if (o.m) p.dots('w', -4, 4, -2, 4).dots('r2', -3, 4);
        p.line('ink', -6, -5, -3, -3).line('ink', 3, -5, 0, -3);
        o.z ? p.line('ink', -5, -3, -4, -3).line('ink', 0, -2, 2, -2) : p.dots('y2', -5, -3, -4, -2, 1, -3, 2, -3, 1, -2).dots('r2', -4, -3, 0, -2);
        p.line('r3', 1, 0, 3, 1);
        p.restore();
    }, after: (p, o) => { const k = o.f % 4; p.dots('p2', [-24, 26, -18, 20][k], [-10, -16, -6, -4][k]).dots('p1', [18, -22, 24, -28][k], [-6, -4, -12, -14][k]); } },
    ogre: { draw: giantKin(o => ({
        skin: HIDE.ogre, top: HIDE.ogre, legs: ['e5', 'e6', 'e7'], feet: HIDE.ogre, tw: 10, th: 16, leg: 9, r: 4,
        belly: (q, sh) => { q.ball(-1, sh + 11, 9.6, 6.6, HIDE.ogre); q.dot(-1, sh + 13, 'e6'); q.limb(['e5', 'e6', 'e7'], [-9, sh + 2, 1.6], [7, sh + 15, 1.6]); q.rect(['e5', 'e6', 'e7'], -9, sh + 15, 18, 3); q.dots('s1', -5, sh + 5, -1, sh + 9, 3, sh + 12).rect('y2', -2, sh + 15, 3, 3); },
        weapon: z => { z.limb(['e3', 'e4', 'e6'], [0, 6, 2], [0, 0, 1.6], [0, -8, 2.6], [0, -20, 4.8]); z.line('e7', -2, 2, 1, 2).line('e7', -2, 4, 1, 4); for (const [x, y, d] of [[-5, -20, -1], [5, -17, 1], [-4, -13, -1], [4, -11, 1]]) z.poly(['w', 's1', 's3'], [x, y - 1.8], [x + d * 4, y], [x, y + 1.8]); z.poly(['w', 's1', 's3'], [-1.8, -24], [0, -28], [1.8, -24]); },
        head: (p) => { p.part(q => q.ball(7, -4, 2, 2.6, HIDE.ogre)); p.part(q => { q.ball(-0.5, -4.6, 7.4, 6.8, HIDE.ogre); q.ball(-1, -0.6, 7, 4, HIDE.ogre); }); p.part(q => q.limb(['e6', 'e7', 'e8'], [0, -11, 2], [3, -15 + o.b, 1.4])); K.eyes(p, o, -5, 2, -6, 'w', 2, 2); if (!o.z) p.dots('ink', -5, -5, 2, -5); p.line('e7', -7, -9, -2, -7, 2).line('e7', 5, -9, 1, -7, 2); p.ball(-2, -3, 2, 1.6, ['e1', 'e2', 'e3']); p.line(o.m ? 'r4' : 'ink', -5, 1, 3, 1, o.m ? 3 : 1); p.part(q => { q.poly('w', [-6, 1], [-5, -3], [-3, 1]); q.poly('w', [2, 1], [3, -3], [5, 1]); }); }
    })) },
    stone_golem: { dies: 'crumble', draw: (p, o) => {
        const R = HIDE.stone, sh = -33 + o.b, l = o.a > 0 ? -3 : 0, glow = o.f % 2 ? 'c1' : 'b1';
        for (const d of [1, -1]) p.part(q => { const x = d * 6 + d * o.s * 0.6; q.poly(R, [x - 5, -11], [x + 5, -11], [x + 6, -3], [x + 6, 0], [x - 6, 0], [x - 6, -3]); q.line('s4', x - 4, -5, x + 3, -5); });
        const ar = o.a < 0 ? mix(0.4, 2.4, -o.a) : mix(0.4, 1.3, o.a), arm = (S, H) => { const E = K.joint(S, H, 15.4); p.part(q => q.limb(R, [...S, 3.6], [...E, 3.6])); p.part(q => q.ball(...S, 5.6, 5.2, R)); p.part(q => q.limb(R, [...E, 3.6], [...H, 4.2])); p.part(q => { q.ball(...H, 6, 5.6, R); q.line('s4', H[0] - 3, H[1] + 2, H[0] - 3, H[1] + 4).line('s4', H[0] + 1, H[1] + 2, H[0] + 1, H[1] + 4); }); };
        arm([12 + l, sh + 4], [16, sh + 17]);
        p.part(q => { q.poly(R, [-13 + l, sh + 1], [-8 + l, sh - 3], [9 + l, sh - 3], [13 + l, sh + 1], [10, -10], [-10, -10]); q.line('s4', 5, sh + 4, 8, sh + 12).line('s4', 8, sh + 12, 6, -12); q.dots('g3', -10 + l, sh - 1, -9 + l, sh - 2, -8 + l, sh - 3, 8 + l, sh - 3, 9 + l, sh - 2).dots('g2', -9 + l, sh - 3, 7 + l, sh - 4); });
        p.line(glow, -1 + l, sh + 5, -1 + l, sh + 13).line(glow, -6 + l, sh + 5, -1 + l, sh + 11).line(glow, 4 + l, sh + 5, -1 + l, sh + 11);
        p.save().move(l * 1.4, sh - 3); p.part(q => { q.poly(R, [-7, 1], [-7, -8], [-4, -11], [5, -11], [7, -8], [7, 1]); q.dots('g2', 2, -12, 3, -12, 4, -11).dots('g3', 5, -11, 6, -10); }); p.rect('s5', -6, -7, 11, 4); if (!o.z) p.dots(glow, -5, -6, -4, -6, -3, -6, 1, -6, 2, -6, 3, -6, -5, -5, -4, -5, 2, -5, 3, -5); p.line('s4', -4, -1, 3, -1); p.restore();
        arm([-12 + l, sh + 4], [-12 + l - Math.sin(ar) * 14, sh + 4 + Math.cos(ar) * 14]);
    } },
    elemental: { dies: 'fade', draw: (p, o) => {
        const T = { Fire: [HIDE.fire, 'w', ['r1', 'r2', 'r4']], Ice: [['w', 'b1', 'b2'], 'b4', ['b1', 'b2', 'b4']], Lightning: [['w', 'y1', 'y2'], 'b4', ['y1', 'y2', 'y4']], Earth: [['o1', 'o2', 'o4'], 'g1', ['e3', 'e5', 'e7']] }[o.kind] || [HIDE.fire, 'w', ['r1', 'r2', 'r4']], [R, eye, D] = T, y = -20 - o.fly * 1.4, l = o.a > 0 ? -3 : 0;
        p.part(q => { q.limb(D, [0, y + 4, 7], [4 + o.s, y + 11, 4.4], [-2 - o.s, y + 16, 2.6], [1, y + 19, 1.2]); });
        const ar = o.a < 0 ? mix(1.5, 2.7, -o.a) : mix(1.5, 1.4, o.a), H = [-7 + l * 1.5 - Math.sin(ar) * 9, y - 4 + Math.cos(ar) * 10];
        p.part(q => { q.limb(D, [7 + l, y - 5, 2.6], [14, y - 5, 2.2], [16, y - 13 + o.s, 1.8]); q.ball(16, y - 14 + o.s, 3, 3, R); });
        p.part(q => { q.poly(R, [-9 + l, y - 8], [9 + l, y - 8], [7, y + 4], [0, y + 8], [-7, y + 4]); q.line(D[1], -4 + l, y - 3, 0 + l, y + 1).line(D[1], 0 + l, y + 1, 4 + l, y - 3); });
        p.part(q => { const A = [-7 + l, y - 5]; q.limb(D, [...A, 2.6], [...K.joint(A, H, 12), 2.2], [...H, 1.8]); q.ball(...H, 3.2, 3.2, R); });
        p.save().move(l * 1.4, y - 8); p.part(q => { const k = o.kind; if (k === 'Ice') for (const [x, h] of [[-5, 9], [0, 14], [5, 10]]) q.poly(R, [x - 3, -6], [x, -6 - h], [x + 3, -6]); else if (k === 'Earth') for (const [x, h] of [[-4, 4], [2, 6]]) q.poly(R, [x - 4, -6], [x - 2, -6 - h], [x + 3, -6 - h], [x + 4, -6]); else for (const [x, h] of [[-5, 7], [0, 13], [5, 8]]) q.poly(R, [x - 3, -5], [x + [1, -1, 2, 0][o.f % 4], -5 - h], [x + 3, -5]); q.ball(0, -4, 6, 5.6, R); }); K.eyes(p, o, -5, 1, -5, eye, 3, 2); if (!o.z) p.line(D[2], -6, -6, -3, -5).line(D[2], 4, -6, 1, -5); o.m ? p.ball(-1, 0, 3, 1.6, D[2]) : p.line(D[2], -3, -1, 1, -1); p.restore();
    }, after: (p, o) => { const c = { Ice: ['w', 'b1'], Lightning: ['y1', 'w'], Earth: ['o1', 'd3'] }[o.kind] || ['y2', 'r2'], k = o.f % 4; p.dots(c[0], [-18, 20, -22, 12][k], [-8, -20, -30, -46][k]).dots(c[1], [16, -20, 8, 22][k], [-8, -42, -3, -34][k], [-12, 14, 20, -18][k], [-2, -4, -40, -16][k]); if (o.kind === 'Lightning' && o.f % 2) p.line('w', 16, -38, 20, -34).line('y1', 20, -34, 18, -31).line('w', 18, -31, 23, -27); if (o.anim === 'attack' && o.f > 1 && o.f < 5) p.ball(-18 - o.f * 3, -22, 4.4, 3.6, ['w', ...c]).dots(c[0], -10 - o.f * 3, -22, -8 - o.f * 3, -25); } },
    cyclops: { draw: giantKin(o => ({
        skin: ['y3', 'y4', 'e6'], top: ['y3', 'y4', 'e6'], legs: ['e5', 'e6', 'e7'], feet: ['e5', 'e6', 'e7'], tw: 11, th: 18, leg: 10, r: 4.2, rest: [-0.42, 0.62, -26],
        belly: (q, sh) => { q.line('e6', -1, sh + 4, -1, sh + 13).line('e6', -8, sh + 7, 6, sh + 7); q.rect(['e6', 'e7', 'e8'], -9, sh + 14, 18, 4); q.ball(-1, sh + 16, 2.4, 2, HIDE.gold); q.poly(['e5', 'e6', 'e7'], [-8, sh + 18], [8, sh + 18], [6, sh + 24], [0, sh + 21], [-6, sh + 24]); q.limb(['s1', 's2', 's4'], [6, sh + 1, 2], [11, sh + 3, 2]); },
        weapon: z => { z.limb(HIDE.bark, [0, 10, 1.4], [0, -13, 1.6]); z.rect(HIDE.stone, -8, -22, 16, 10); z.line('s4', -5, -19, 4, -16); z.rect('y4', -2, -22, 3, 10); },
        head: (p) => { p.part(q => q.ball(7, -5, 2, 2.6, ['y3', 'y4', 'e6'])); p.part(q => { q.ball(0, -6, 7.6, 7.6, ['y3', 'y4', 'e6']); q.ball(-1, -1, 6.4, 3.6, ['y3', 'y4', 'e6']); }); p.part(q => q.poly(HIDE.bone, [-2, -12], [0, -21], [3, -12])); if (o.z) p.line('ink', -4, -6, 2, -6); else p.ball(-1, -6.5, 3.6, 3.2, ['w', 'w', 's1']).ball(-1.6, -6.5, 1.8, 1.8, ['r1', 'r2', 'r3']).dots('ink', -2, -7); p.line('e6', -5, -10, 3, -10, 1.6); p.line(o.m ? 'r4' : 'ink', -5, 0, 3, 0, o.m ? 3 : 1); p.dots('w', -4, -1, -1, -1, 2, -1); }
    })) },
    griffin: { dies: 'sink', draw: (p, o) => {
        const lift = o.anim === 'attack' ? [6, 12, -2, 0, 2, 4][o.f] : o.dead ? -8 : o.fly * 2 + 3, y = -21 + o.b;
        // Arm of the wing, then long feathers fanning back from it
        const wing = (far) => p.part(q => {
            const R = far ? ['s2', 's3', 's4'] : ['w', 's1', 's2'], S = far ? [-6, y - 2] : [-3, y - 1], E = [S[0] + 3, S[1] - 9 - lift * 0.5], W = [S[0] + 16, S[1] - 14 - lift * 1.2];
            for (let i = 0; i < 9; i++) { const t = i / 8, a = [mix(S[0], W[0], t), mix(S[1], W[1], t) - Math.sin(t * Math.PI) * 4], dx = 9 + t * 11, dy = 9 - t * 6 - lift * t * 0.5; q.limb(i % 2 ? R : [R[1], R[1], R[2]], [...a, 2.2], [a[0] + dx, a[1] + dy, 1.3]); q.dots(far ? 's5' : 's4', Math.round(a[0] + dx), Math.round(a[1] + dy)); if (i) q.line(far ? 's4' : 's3', a[0] + 2, a[1] + 3, a[0] + dx * 0.8, a[1] + dy * 0.8 + 2); }
            q.limb(R, [...S, 3], [...E, 2.8], [...W, 1.8]);
        });
        wing(true);
        quadruped(p, o, { R: ['y2', 'y3', 'y4'], body: 11, h: 16, fat: 6.4, lr: 2, paw: ['y1', 'y2', 'y4'],
            tail: (p, b, y) => p.part(q => { q.limb(['y2', 'y3', 'y4'], [b, y, 1.4], [b + 8, y + 1 - o.s, 1.2], [b + 12, y - 5 - o.s, 1.1]); q.ball(b + 12, y - 7 - o.s, 2.6, 2.6, ['e4', 'e6', 'e7']); }),
            back: (q, y) => { q.ball(-9, y - 1, 6, 7, ['w', 's1', 's2']); q.dots('s2', -8, y + 2, -11, y, -6, y - 1, -9, y - 3); },
            head: (p) => { p.part(q => { q.limb(['w', 's1', 's2'], [4, 3, 5.4], [1, -5, 4.6]); q.ball(0, -8, 5.6, 5, ['w', 's1', 's2']); for (const [x, yy] of [[7, -14], [9, -9], [9, -4]]) q.poly(['w', 's1', 's2'], [3, yy + 5], [x, yy], [5, yy + 8]); }); p.part(q => { q.poly(HIDE.gold, [-4, -11], [-9, -10], [-12, -6], [-11, -2], [-9, -5], [-4, -5]); if (o.m) q.poly(['y2', 'y3', 'y4'], [-4, -4], [-9, -1], [-3, -2]); }); if (o.z) p.line('ink', -4, -9, -1, -9); else p.dots('y2', -4, -9, -3, -9, -2, -9).dots('ink', -3, -9); p.line('ink', -6, -12, -1, -10).line('s3', -5, -13, 0, -11); } });
        wing(false);
    } },
    giant: { draw: giantKin(o => ({
        skin: ['b1', 'b2', 'b3'], top: ['s2', 's3', 's4'], legs: ['b3', 'b4', 'b5'], feet: ['w', 's1', 's2'], tw: 11, th: 18, leg: 11, r: 4.2, rest: [-0.42, 0.62, -26],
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
    wyvern: { dies: 'sink', draw: (p, o) => {            // two legs, wings for arms, a whip of a tail: lean and quick where the dragon is heavy
        const R = ['b1', 'b2', 'b3', 'b4'], Mn = ['b2', 'b3', 'b4'], Mf = ['b3', 'b4', 'b5'], B = ['w', 'w', 'b1'], l = o.a > 0 ? -8 : o.a < 0 ? 6 : 0, dn = o.a > 0 ? 7 : o.a < 0 ? -4 : o.anim === 'stunned' ? 8 : o.dead * 14, y = -25 + o.b, u = o.anim === 'attack' ? [0.7, 1, 0.1, 0, 0.3, 0.5][o.f] : o.dead ? 0.1 : [0.55, 0.75, 0.55, 0.4][o.f % 4];
        const wing = (far) => { const d = far ? -1 : 1, S = far ? [-3, y - 5] : [6, y - 6], E = far ? [-9, y - 17 - u * 6] : [16, y - 14 - u * 7], W = far ? [-20, y - 21 - u * 11] : [24, y - 23 - u * 12]; const T = far ? [[-34, y - 14 - u * 15], [-32, y - 3 - u * 9], [-22, y + 2 - u * 5]] : [[43, y - 19 - u * 14], [43, y - 5 - u * 8], [33, y + 3 - u * 4], [22, y + 5 - u * 2]]; K.batWing(p, far ? ['b2', 'b3', 'b4'] : R, far ? Mf : Mn, S, E, W, T, far ? [-5, y - 1] : [10, y + 1], 1.7); };
        wing(true);
        p.part(q => { q.limb(R, [9, y + 4, 5], [18, y + 13, 3.6], [29, y + 19, 2.4], [39, y + 15 - o.s, 1.6], [43, y + 7 - o.s * 1.4, 1]); }); p.part(q => { q.poly(HIDE.ice, [41, y + 8 - o.s * 1.4], [42, y - 3 - o.s * 1.4], [46, y + 6 - o.s * 1.4]); });
        for (const [x, yy] of [[17, 9], [23, 13], [30, 14], [36, 12]]) p.part(q => q.poly(HIDE.ice, [x - 2, y + yy + 1], [x + 1.5, y + yy - 4], [x + 2.4, y + yy + 1]));
        const leg = (x, k, far) => { const st = k * o.s * (o.step ? 1.8 : 0) + (o.a > 0 ? (far ? -4 : 2) : 0), c = far ? ['b2', 'b3', 'b4', 'b5'] : R, lift = o.step && k * o.s > 0 ? 3 : 0; p.part(q => { q.ball(x, y + 8, 5.4, 6.4, c); q.limb(c, [x, y + 10, 4], [x + 4 + st * 0.3, -9 - lift, 2.4], [x - 1 + st, -3 - lift, 1.8]); }); p.part(q => { for (const t of [-5, -1.5, 2.5]) { q.limb(c, [x - 1 + st, -2.4 - lift, 1.5], [x - 1 + st + t, -1.4 - lift, 1.1]); q.dots('w', Math.round(x - 2 + st + t), -1 - lift, Math.round(x - 3 + st + t), -1 - lift); } }); };
        leg(-1, -1, true);
        const N = [[-4, y - 4, 6], [-11 + l * 0.4, y - 13 + dn * 0.4, 4.6], [-9 + l * 0.8, y - 21 + dn * 0.8, 3.8], [-15 + l, y - 27 + dn, 3.6]];
        p.part(q => { q.limb(R, [-4, y - 1, 8], [5, y + 4, 8], [10, y + 6, 5.4]); K.texture(q, 'b2', 'b3', 6, 4); q.poly(B, [-11, y - 3], [-5, y - 5], [-1, y + 4], [1, y + 12], [-6, y + 9], [-10, y + 3]); for (const j of [0, 4, 8]) q.line('b2', -10 + j * 0.6, y + j - 1, -3 + j * 0.4, y + j); });
        leg(8, 1);
        for (let i = 0; i < 3; i++) { const [a, b] = [N[i], N[i + 1]]; for (const t of [0.35, 0.85]) p.part(q => { const x = mix(a[0], b[0], t) + 4, yy = mix(a[1], b[1], t); q.poly(HIDE.ice, [x - 1, yy - 2], [x + 5, yy - 4], [x, yy + 2]); }); }
        p.part(q => { q.limb(R, ...N); for (let i = 0; i < 7; i++) { const t = i / 6 * 3, a = N[Math.min(2, Math.floor(t))], b = N[Math.min(2, Math.floor(t)) + 1], k = t - Math.min(2, Math.floor(t)); q.line(i % 2 ? 'b1' : 'w', mix(a[0], b[0], k) - 4, mix(a[1], b[1], k) + 1, mix(a[0], b[0], k) - 1, mix(a[1], b[1], k) + 1); } });
        p.save().move(N[3][0], N[3][1]); p.turn(o.a > 0 ? -0.32 : o.a < 0 ? 0.3 : 0);
        p.part(q => { q.poly(HIDE.ice, [2, -2], [15, -9], [7, 0]); q.poly(HIDE.ice, [2, 1], [13, 0], [5, 4]); });
        const J = o.m * 5; p.part(q => { q.poly(R, [-2, 2], [-15, 3 + J], [-14, 5 + J], [-3, 6 + J * 0.4]); }); if (o.m) { p.poly('r4', [-2, 1], [-14, 2], [-13, 3 + J], [-3, 4 + J * 0.3]); p.line('r2', -4, 4, -11, 3 + J * 0.6); }
        p.part(q => { q.poly(R, [4, 3], [5, -3], [0, -6], [-6, -4], [-17, -1], [-18, 2], [-6, 3]); q.line('w', -2, -5, -8, -3); }); for (const x of [-16, -13, -10, -7]) p.dots('w', x, 2, x, 3); if (o.m) for (const x of [-12, -8]) p.dot(x, 1 + J, 'w');
        p.dots('b5', -16, -1).line('ink', -6, -4, -1, -2); o.z ? p.line('ink', -5, -1, -2, -1) : p.dots('y2', -5, -2, -4, -2, -3, -1).dots('w', -5, -3).dots('ink', -4, -1);
        p.restore();
        wing(false);
    }, after: (p, o) => { const k = o.f % 4; p.dots('w', [-24, 34, -32, 28][k], [-8, -6, -16, -2][k]).dots('b1', [30, -28, 20, -20][k], [-30, -4, -3, -12][k]); } },
    titan: { dies: 'fall', draw: (p, o) => {
        for (let i = 0; i < 12; i++) { const a = i * 0.5236 + (o.f % 2) * 0.26, x = Math.cos(a), y = Math.sin(a); p.line(i % 2 ? 'y2' : 'y1', x * 11, -42 + y * 11, x * (i % 2 ? 14 : 16), -42 + y * (i % 2 ? 14 : 16)); }
        giantKin(o => ({
            skin: ['w', 'w', 's1', 's2'], top: ['w', 'w', 's1', 's2'], legs: ['y1', 'y2', 'y4'], feet: ['y2', 'y3', 'y4'], fore: ['y1', 'y2', 'y4'], tw: 11, th: 18, leg: 11, r: 4.2,
            belly: (q, sh) => { q.line('s2', 0, sh + 4, 0, sh + 12).line('s2', -7, sh + 7, 7, sh + 7); for (const d of [1, -1]) q.ball(d * 11, sh + 1, 4, 3, HIDE.gold); q.ball(0, sh + 6, 2.6, 2.6, ['w', 'y1', 'y2']); q.rect(HIDE.gold, -9, sh + 14, 18, 4); q.poly(HIDE.gold, [-8, sh + 18], [8, sh + 18], [6, sh + 25], [2, sh + 21], [-2, sh + 25], [-6, sh + 21]); },
            weapon: z => { z.line('y4', 0, 11, 0, -9, 2); z.poly(['w', 'y1', 'y3'], [-3, -8], [-4, -15], [-1, -14], [-2, -25], [4, -13], [1, -14], [3, -8]); z.poly(['w', 'y1', 'y3'], [-2, 9], [0, 16], [2, 9]); },
            head: (p) => { p.part(q => { q.ball(0, -5.5, 6.4, 6.8, ['w', 'w', 's1', 's2']); q.poly(['w', 's1', 's2'], [-6, -3], [6, -3], [5, 3], [0, 8], [-5, 3]); }); p.part(q => { q.poly(HIDE.gold, [-7, -8], [-8, -16], [-4, -12], [0, -18], [4, -12], [8, -16], [7, -8]); q.dots('b2', -1, -10, 0, -10); }); K.eyes(p, o, -5, 2, -6, 'b2', 3, 2); if (o.m) p.rect('r4', -2, 0, 4, 2); }
        }))(p, o);
    }, after: (p, o) => { if (o.anim === 'attack' && (o.f === 2 || o.f === 3)) p.line('w', -34, -40, -30, -28).line('y1', -30, -28, -36, -24).line('w', -36, -24, -32, -8).line('y1', -33, -40, -29, -28); } },
    ancient_dragon: { dies: 'custom', draw: (p, o) => {  // the last enemy in the game: the biggest and most detailed sprite
        const A = o.anim === 'attack' ? o.f : -1, D = o.dead, st = o.anim === 'stunned', hit = o.anim === 'hit';
        const R = ['r1', 'r2', 'r3', 'r4'], F = ['r2', 'r3', 'r4', 'e8'], GOLD = HIDE.gold, HORN = ['w', 'd1', 'd3', 'e5'], b = o.b, y = -30 + b + D * 11;
        const u = D ? 0.9 - D : A >= 0 ? [0.75, 1, 0.55, 0.45, 0.45, 0.5][A] : hit ? 0.2 : [0.45, 0.6, 0.45, 0.3][o.f % 4], ash = A === 1 || A === 0;
        // Neck and head targets: rest, rear back, lunge
        const H = D ? [mix(-31, -44, D), mix(-58, -9, D)] : A >= 0 ? [[-24, -64], [-16, -67], [-42, -47], [-43, -45], [-38, -52], [-33, -56]][A] : hit ? [-23, -63] : st ? [-35, -40 + o.f * 2] : [-31 + o.s * 0.5, -58 + b];
        const N0 = [-7, y - 10], c1 = D ? [mix(-24, -26, D), mix(-42, -16, D)] : [mix(N0[0], H[0], 0.42) - 7 + (A === 1 ? 4 : 0), mix(N0[1], H[1], 0.42) + 4], c2 = D ? [mix(-17, -36, D), mix(-60, -12, D)] : [mix(N0[0], H[0], 0.8) + 6, H[1] - 1 + (A > 1 ? -2 : 0)];
        const neck = []; for (let i = 0; i <= 10; i++) { const t = i / 10, v = 1 - t, X = (k) => v * v * v * N0[k] + 3 * v * v * t * c1[k] + 3 * v * t * t * c2[k] + t * t * t * (H[k] + (k ? 1 : 4)); neck.push([X(0), X(1), mix(10, 5.6, Math.min(1, t * 1.15))]); }

        const wing = (far) => {
            const S = far ? [-1, y - 13] : [9, y - 13], E = far ? [-3, y - 27 - u * 9] : [22, y - 25 - u * 9], W = far ? [-14 + u * 4, y - 33 - u * 15] : [35, y - 34 - u * 14];
            const T = far ? [[-36 + u * 10, y - 31 - u * 21], [-37 + u * 7, y - 19 - u * 14], [-28 + u * 4, y - 12 - u * 7]] : [[62, y - 30 - u * 18], [65, y - 13 - u * 12], [56, y - 1 - u * 7], [41, y + 4 - u * 4], [27, y + 3 - u * 2]];
            K.batWing(p, far ? F : R, far ? ['r3', 'r4', 'e8'] : ['y4', 'r3', 'r4'], S, E, W, T, far ? [-6, y - 8] : [17, y - 3], far ? 2.2 : 2.7);
        };
        const claws = (q, x, yy, n = 3) => { for (let i = 0; i < n; i++) q.poly(['w', 'd1', 'd3'], [x - 5 + i * 3.6, yy - 2.4], [x - 7.5 + i * 3.6, yy + 0.4], [x - 3 + i * 3.6, yy + 0.4]); };
        const walk = (k) => (o.step ? k * o.s * 1.7 : 0), lift = (k) => (o.step && k * o.s > 0 ? 3 : 0);
        const foreleg = (x, k, far) => { const c = far ? F : R, s = walk(k), up = lift(k) + (A === 1 && !far ? 7 : 0), fx = x - 7 + s + (A > 1 && A < 4 && !far ? -7 : 0); p.part(q => { q.ball(x, y + 1, 6, 7.6, c); q.limb(c, [x, y + 2, 5], [x + 3 + s * 0.4, mix(y, 0, 0.55) - up * 0.6 + D * 3, 3.6], [fx, -3.4 - up, 3]); if (!far) K.texture(q, 'r2', 'r3', 6, 4); }); p.part(q => { q.ball(fx - 1, -2.4 - up, 5, 2.8, c, 0, [-99, -up]); claws(q, fx, -up); }); };

        wing(true);
        // Tail: sweeps back and curls up to a bladed end
        const w = o.s * 1.3 * (D ? 0 : 1), Tl = D ? [[20, -9, 8], [36, -5, 5.6], [52, -4, 3.4], [66, -3, 1.6]] : [[20, y + 13, 8.6], [34, y + 23, 6], [48, y + 25, 4.4], [59, y + 17 - w, 3], [62, y + 6 - w * 1.6, 1.8]], te = Tl[Tl.length - 1];
        p.part(q => { q.limb(R, ...Tl); K.texture(q, 'r2', 'r3', 6, 4); });
        for (let i = 0; i < Tl.length - 1; i++) for (const t of [0.25, 0.7]) p.part(q => { const x = mix(Tl[i][0], Tl[i + 1][0], t), yy = mix(Tl[i][1], Tl[i + 1][1], t), r = mix(Tl[i][2], Tl[i + 1][2], t), out = i > 2 ? [r, 0] : [0.5, -r]; q.poly(HORN, [x + out[0] * 0.7 - 2, yy + out[1] * 0.8 + 1], [x + out[0] * 1.6 + 2.4, yy + out[1] * 1.55 - 1], [x + out[0] * 0.7 + 2.4, yy + out[1] * 0.7 + 1]); });
        p.part(q => { D ? q.poly(GOLD, [te[0] - 2, te[1] - 1], [te[0] + 5, te[1] - 6], [te[0] + 11, te[1] + 1], [te[0] + 2, te[1] + 3]) : q.poly(GOLD, [te[0] - 1, te[1] + 2], [te[0] - 7, te[1] - 4], [te[0] - 1, te[1] - 14], [te[0] + 5, te[1] - 4], [te[0] + 2, te[1] + 2]); });
        // Far legs
        foreleg(-14, -1, true);
        { const s = walk(1); p.part(q => { q.limb(F, [13, y + 10, 6], [17 + s * 0.5, -9 - lift(1), 4], [9 + s, -3 - lift(1), 3]); q.ball(8 + s, -2.4 - lift(1), 5, 2.8, F, 0, [-99, 0]); claws(q, 8 + s, -lift(1)); }); }
        // Body
        p.part(q => {
            q.limb(R, [-7, y - 2, 14 + (ash ? 1 : 0)], [8, y + 2, 12.6], [19, y + 6, 11]); K.texture(q, 'r2', 'r3', 6, 4); K.texture(q, 'r3', 'r4', 6, 6);
        });
        for (const [x, yy, h] of [[2, -11, 7], [9, -10, 7], [16, -7, 6], [22, -4, 5]]) p.part(q => q.poly(HORN, [x - 3, y + yy + 1], [x + 3, y + yy - h], [x + 4, y + yy + 2]));
        // Neck, with a crest of spines behind and gold plates down the front
        for (let i = 1; i < 10; i++) p.part(q => { const [x, yy, r] = neck[i], [x2, y2] = neck[i + 1], dx = x2 - x, dy = y2 - yy, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L; q.poly(HORN, [x + nx * r * 0.6 - dx * 0.4, yy + ny * r * 0.6 - dy * 0.4], [x + nx * (r + 5), yy + ny * (r + 5) - 1], [x + nx * r * 0.6 + dx * 0.5, yy + ny * r * 0.6 + dy * 0.5]); });
        p.part(q => { q.limb(R, ...neck); K.texture(q, 'r2', 'r3', 6, 4); });
        {   // plates: from under the jaw to the belly, one path so that they never break
            const hot = A === 1 ? ['w', 'y1', 'y2'] : A === 0 || A === 2 || A === 3 ? ['w', 'y1', 'y3'] : GOLD, path = [];
            for (let i = 9; i >= 0; i--) { const [x, yy, r] = neck[i], [x2, y2] = neck[i + 1], dx = x2 - x, dy = y2 - yy, L = Math.hypot(dx, dy) || 1; path.push([x + dy / L * r * 0.72, yy - dx / L * r * 0.72, r * 0.62]); }
            path.push([-17, y - 6, 6.4], [-18, y + 1, 7], [-14, y + 8, 6.6], [-6, y + 12, 5]);
            // plates and their seams are cut to the shape of neck and trunk, so they lie on the body and never stick out past it
            const flesh = new Px(p.w, p.h, p.ox, p.oy); flesh.m = p.m.slice(); flesh.limb(R, ...neck).limb(R, [-7, y - 2, 14 + (ash ? 1 : 0)], [8, y + 2, 12.6]);
            p.part(q => {
                q.limb(hot, ...path);
                path.forEach(([x, yy, r], i) => { if (!i) return; const [x0, y0] = path[i - 1], dx = x - x0, dy = yy - y0, L = Math.hypot(dx, dy) || 1; for (const t of i > 9 ? [0.3, 0.85] : [0.7]) { const X = x0 + dx * t, Y = y0 + dy * t; q.line(A === 1 ? 'y3' : 'y4', X - dy / L * r * 0.85, Y + dx / L * r * 0.85, X + dy / L * r * 0.85, Y - dx / L * r * 0.85); } });
                for (let i = 0; i < q.buf.length; i++) if (!flesh.buf[i]) q.buf[i] = 0;
            }, 'r4');
        }
        // Near haunch and legs
        { const s = walk(-1), up = lift(-1); p.part(q => { q.ball(20, y + 11 + D * 4, 10.6, 11, R); q.limb(R, [22, y + 15 + D * 3, 6], [29 + s * 0.4, -9 - up, 4], [21 + s, -3.4 - up, 3.2]); K.texture(q, 'r2', 'r3', 6, 4); q.line('r1', 13, y + 5 + D * 4, 18, y + 1 + D * 4); }); p.part(q => { q.ball(19 + s, -2.6 - up, 6, 3, R, 0, [-99, -up]); claws(q, 19 + s, -up); }); }
        foreleg(-5, 1, false);

        // Head
        p.save().move(H[0], H[1]).turn(D ? D * 0.1 : A === 1 ? 0.42 : A === 0 ? 0.2 : A === 2 || A === 3 ? -0.16 : hit ? 0.3 : st ? -0.3 : 0);
        const J = D ? 0.25 : A === 2 || A === 3 ? 1 : A === 1 ? 0.35 : hit ? 0.7 : A === 4 ? 0.4 : 0;
        for (const [a, c, k] of [[0, F, 0], [1, HORN, 1]]) p.part(q => { q.limb(k ? HORN : ['d2', 'd3', 'e5'], [4 + a * 1.5, -5 + a * 2, 3], [12 + a, -11 + a * 3, 2.5], [20 + a, -11 + a * 3, 1.8], [26 + a, -16 + a * 3, 0.7]); for (const x of [9, 13]) q.dots('d4', x + a, -9 + a * 3 - (x > 9 ? 2 : 0)); });
        p.part(q => { q.poly(HORN, [6, 3], [14, 2], [8, 6]); q.poly(HORN, [4, 6], [10, 9], [3, 9]); });
        p.save().move(3, 5).turn(-J * 0.52); p.part(q => { q.poly(['r2', 'r3', 'r4'], [2, -2], [-20, 0], [-22, 2], [-18, 5], [-4, 6], [3, 4]); q.poly(HORN, [-15, 4], [-13, 9], [-11, 5]); }); if (J > 0.3) { p.poly('r4', [0, -2], [-18, 0], [-17, 2], [-1, 2]); p.limb(['r1', 'k2', 'r3'], [-3, 0, 1.4], [-13, -1, 1.2], [-17, -3, 0.7]); } for (const x of [-20, -16, -12, -8]) p.poly('w', [x - 1, 1], [x + 0.6, -3], [x + 2, 1]); p.restore();
        if (J > 0.6) { p.poly('ink', [3, 3], [-17, 3], [-13, 9], [0, 8]); p.poly('y3', [2, 4], [-8, 5], [-6, 8], [0, 8]).poly('y1', [1, 5], [-4, 5], [-3, 7], [0, 7]); }
        p.part(q => {
            q.ball(3, -1, 7.6, 7, R); q.poly(R, [6, 5], [4, -7], [-3, -8], [-8, -4], [-18, -5], [-23, -3], [-24, 1], [-22, 4], [-12, 4], [-4, 5]);
            q.line('r1', -2, -7, -8, -4).line('r1', -10, -5, -18, -5).line('r4', -21, 3, -8, 2); q.poly(HORN, [-20, -4], [-19, -9], [-16, -4]);
            for (const [x, yy] of [[4, 2], [7, 0], [2, 4], [6, 4]]) q.dots('r3', x, yy); q.poly('r4', [-10, -3], [-1, -5], [2, -2], [-6, 0]);
        });
        for (const x of [-21, -17, -13, -9, -5]) p.poly('w', [x - 1, 3], [x + 0.5, x < -15 ? 8 : 6], [x + 2, 3]);
        p.dots('ink', -22, -1, -21, -1, -21, -2);
        p.poly('ink', [-8, -4], [2, -4], [1, 0], [-6, 0]); D || hit || st ? p.line('r1', -6, -2, -1, -2) : p.poly(['w', 'y1', 'y2'], [-7, -3], [0, -4], [0, -1], [-5, -1]).dots('ink', -4, -3, -4, -2, -3, -2);
        p.part(q => q.poly(['r1', 'r2', 'r4'], [-10, -5], [0, -9], [5, -7], [1, -4], [-8, -3]));
        p.restore();
        p.part(q => { q.ball(9, y - 9, 7, 5.6, R); K.texture(q, 'r2', 'r3', 6, 4); });      // shoulder muscle that carries the wing
        wing(false);
    }, after: (p, o) => {
        const k = o.f % 4; for (let i = 0; i < 5; i++) { const t = (k * 7 + i * 11) % 28; p.dot([-26, -8, 14, 38, 52][i] + Math.round(Math.sin(t) * 2), -4 - t * 1.6, t > 16 ? 'r2' : 'y2'); }
        if (o.anim === 'idle' || o.anim === 'walk') { const r = [0, 1, 2, 3][k]; if (k) p.ball(-56 - r * 2, -60 - r * 3, r * 0.7 + 0.6, r * 0.7 + 0.4, 's2'); }
        if (o.anim === 'attack' && o.f === 1) for (let i = 0; i < 8; i++) { const a = i * 0.785; p.dots(i % 2 ? 'y1' : 'y3', Math.round(-37 + Math.cos(a) * 8), Math.round(-68 + Math.sin(a) * 8)); }
    } }
};
// =========================================================================
// LETTERS AND ICONS
// The game's typeface is built here from the little pixel pictures below and handed to the browser as a font.
// Three cuts from one set of letters: "Oakhaven Bold" (7 x 11 with two-pixel strokes, sharp at 18px) for reading,
// "Oakhaven Tall" (5 x 9, sharp at 14px and 28px) for small print and big titles, "Oakhaven" (5 x 7, sharp at 20px) for headings.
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

    // Bold cut: wider letters whose upright strokes are two pixels thick; letters with a middle stem get room on both sides of it
    static TALLER = [0, 1, 1, 1, 2, 3, 4, 5, 5, 5, 6, 7, 8];
    static thick(rows, w) {
        const busy = rows.some(r => /#.#.#/.test(r)), cols = w === 5 ? (busy ? [0, 1, 1, 2, 3, 3, 4] : [0, 1, 2, 2, 3, 4]) : w === 4 ? [0, 1, 2, 2, 3] : [...Array(w).keys()];
        return { W: cols.length + 1, on: (x, y) => rows[y][cols[x]] === '#' || x > 0 && rows[y][cols[x - 1]] === '#' };
    }

    // ---- TrueType file, written by hand ----
    static build(family, cut, icons) {
        const tall = cut === 'tall', bold = cut === 'bold', U = 100, glyphs = [{ rects: [], adv: 5 }], cmap = new Map(), color = [];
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
        const stretch = bold ? PixelFont.TALLER : tall ? [0, 1, 1, 2, 3, 4, 5, 5, 6, 7, 8] : [0, 1, 2, 3, 4, 5, 6, 7, 8], capTop = bold ? 11 : tall ? 9 : 7;
        for (const [ch, src] of Object.entries(PixelFont.letters())) {
            const rows = stretch.filter(i => src[i] !== undefined).map(i => src[i]), w = Math.max(...src.map(r => r.length));
            if (bold) {
                const { W, on } = PixelFont.thick(rows, w);
                cmap.set(ch.codePointAt(0), add(toRects(W, rows.length, on, capTop), W + 1));
                continue;
            }
            cmap.set(ch.codePointAt(0), add(toRects(w, rows.length, (x, y) => rows[y][x] === '#', capTop), w + 1));
        }
        cmap.set(32, add([], bold ? 5 : tall ? 4 : 3)); cmap.set(160, cmap.get(32)); cmap.set(0x200D, add([], 0)); cmap.set(0xFE0F, cmap.get(0x200D));
        const used = [];
        for (const [code, px] of Object.entries(icons)) {
            const set = [...new Set(px.buf)].filter(Boolean), top = (bold ? 12 : tall ? 10 : 9) + (px.h - 12) / 2;
            // Outlines are worked out once and only moved for the second size
            if (!px.outlines) px.outlines = [toRects(px.w, px.h, (x, y) => !!px.buf[y * px.w + x], 0), ...set.map(c => toRects(px.w, px.h, (x, y) => px.buf[y * px.w + x] === c, 0))];
            const place = i => px.outlines[i].map(r => [r[0], r[1] + top, r[2], r[3] + top]), base = add(place(0), px.w + 1);
            const layers = set.map((c, i) => { if (!used.includes(c)) used.push(c); return [add(place(i + 1), px.w + 1), used.indexOf(c)]; });
            cmap.set(Number(code), base); color.push([base, layers]);
        }
        // Byte writing
        const W = () => { const b = []; return { b, u8: v => b.push(v & 255), u16(v) { b.push(v >> 8 & 255, v & 255); }, u32(v) { b.push(v >>> 24, v >> 16 & 255, v >> 8 & 255, v & 255); }, tag(s) { for (const c of s) b.push(c.charCodeAt(0)); } }; };
        const n = glyphs.length, em = (bold ? 18 : tall ? 14 : 10) * U, asc = (bold ? 14 : tall ? 11 : 8) * U, desc = (bold ? 4 : tall ? 3 : 2) * U, glyf = W(), loca = W(), hmtx = W();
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
        t('OS/2', w => { w.u16(4); w.u16(6 * U); w.u16(400); w.u16(5); w.u16(0); for (const v of [500, 500, 0, 100, 500, 500, 0, 300, 50, 300]) w.u16(v); w.u16(0); for (let i = 0; i < 10; i++) w.u8(0); w.u32(1); w.u32(0); w.u32(0); w.u32(0); w.tag('OAKH'); w.u16(0x40); w.u16(bmp[0]); w.u16(bmp[bmp.length - 1]); w.u16(asc); w.u16(-desc); w.u16(0); w.u16(asc); w.u16(desc); w.u32(1); w.u32(0); w.u16((bold ? 7 : tall ? 6 : 5) * U); w.u16(capTop * U); w.u16(0); w.u16(32); w.u16(1); });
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
        for (const [family, cut] of [['Oakhaven', 'small'], ['Oakhaven Tall', 'tall'], ['Oakhaven Bold', 'bold']]) {
            const face = new FontFace(family, PixelFont.build(family, cut, icons));
            document.fonts.add(face);
            face.load().catch(e => console.warn('Pixel font not available:', e.message));
        }
    }
}

if (typeof window !== 'undefined') { window.PixelFont = PixelFont; PixelFont.install(); }
// =========================================================================
// BATTLE SCENERY
// =========================================================================
class BattleBackdrop {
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

// Shadow and boss sparks under and behind a fighter
class BattleScene {
    static shadow(ctx, x, w, ground) {
        ctx.drawImage(FrameStore.get('shadow:' + w, () => { const p = new Px(w * 2 + 2, 9, w + 1, 4); return p.haze('ink', 0, 0, w, 3.6).canvas(); }), Math.round(x) - w - 1, ground - 5);
    }
    // Ring of rising sparks behind bosses and special creatures
    static aura(ctx, x, c, tick, ground) {
        const f = Math.floor(tick / 6) % 8;
        ctx.drawImage(FrameStore.get(`aura:${c}:${f}`, () => {
            const p = new Px(128, 62, 64, 58), d = c === 'r2' ? 'r3' : 'y4';
            for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2, rise = (i * 5 + f * 4) % 32, x = Math.round(Math.cos(a) * (40 + (i % 3) * 6)), y = -4 - rise - (i % 4) * 5; p.rect(rise < 16 ? c : d, x, y, 2, rise < 10 ? 3 : 2); }
            return p.canvas();
        }), x - 64, ground - 58);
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
        ctx.drawImage(HeroSprite.frame(bare, 'down', 'idle', 0), HeroSprite.OX - 11, HeroSprite.OY - 33, 22, 22, 0, 0, w, h);
    }
});

// =========================================================================
// BATTLE EFFECTS: small pixel pictures that pop up over a fighter
// =========================================================================
class CombatVFXRenderer {
    static STAR = ['..#..', '..#..', '#####', '.###.', '#...#'];
    static icon(type) {                                       // one still picture per effect, 22 x 22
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
}

// =========================================================================
// PIXEL TEXT: the game's letters and icons drawn straight into a scene, with a dark edge
// =========================================================================
class PixelText {
    static glyph(ch) {
        const T = PixelText;
        if (!T.letters) { T.letters = PixelFont.letters(); T.icons = PixelFont.icons(); }
        const code = ch.codePointAt(0);
        if (T.icons[code]) return { icon: T.icons[code], w: 12 };
        const src = T.letters[ch];
        if (!src) return ch === ' ' ? { W: 4, h: 0 } : null;
        const rows = PixelFont.TALLER.filter(i => src[i] !== undefined).map(i => src[i]), t = PixelFont.thick(rows, Math.max(...src.map(r => r.length)));
        return { W: t.W, h: rows.length, on: t.on };
    }
    // Finished picture of one line. k: size of a letter pixel
    static image(text, color, k = 1) {
        return FrameStore.get(`text:${text}:${color}:${k}`, () => {
            const G = [...String(text)].map(PixelText.glyph).filter(Boolean), W = G.reduce((s, g) => s + (g.W || g.w) + 1, -1) * k + 2, p = new Px(W, 15 * k + 2);
            let x = 1;
            const block = (c, a, b) => { for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) p.put(x + a * k + i, 1 + b * k + j, c); };
            for (const g of G) {
                for (let b = 0; b < (g.icon ? 12 : g.h); b++) for (let a = 0; a < (g.W || g.w); a++) { const c = g.icon ? PAL_NAMES[g.icon.buf[b * 12 + a] - 1] : g.on(a, b) && color; if (c) block(c, a, b); }
                x += ((g.W || g.w) + 1) * k;
            }
            return p.outline().canvas();
        });
    }
}

// =========================================================================
// THE ARENA: one scene shared by both fighters
// Distances are scene pixels. The fighters stand apart, close in for blows, and a weapon always reaches its target on the blow's frame.
// =========================================================================
class FightStage {
    static H = 96; static GROUND = 86;
    // Creatures that strike from where they stand, and the colours of what they send
    static SHOTS = { witch: ['w', 'c1', 'c2'], pixie: ['w', 'y1', 'k2'], druid: ['g1', 'g2', 'g3'], djinn: ['w', 'y1', 'y3'] };
    static ELEMENTS = { Fire: ['y1', 'y3', 'r2'], Ice: ['w', 'b1', 'b2'], Lightning: ['w', 'y1', 'y2'], Earth: ['d2', 'd4', 'e6'] };

    constructor(holder) {
        this.holder = holder; this.small = document.createElement('canvas'); this.g = this.small.getContext('2d');
        this.canvas = document.createElement('canvas'); this.ctx = this.canvas.getContext('2d');
        for (const c of holder.querySelectorAll('canvas')) c.remove();
        holder.prepend(this.canvas);
        this.calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.reset(null, null);
    }
    reset(player, mob, now = performance.now(), speed = 1) {
        this.player = player; this.mob = mob; this.speed = speed; this.fx = []; this.labels = []; this.said = {}; this.rounds = 0; this.swings = []; this.plan = null; this.shake = 0; this.frames = 0; this.last = now; this.won = false; this.volley = 0;
        const f = () => ({ near: 0, enter: now, react: null, dead: 0, leave: 0, flash: null });
        this.f = { player: f(), mob: f() };
        this.gap = 0;
        this.layout(true);
        this.toWarm = player && mob ? this.warmList() : [];
    }
    // The scene is as wide as its frame, in pixels as large as the window allows while both fighters fit whole.
    // sky: rows above the fighters' heads, kept for words and numbers
    layout(force) {
        const w = Math.floor(this.holder.clientWidth) || 660, dpr = Math.max(1, window.devicePixelRatio || 1), low = window.innerHeight < 520, room = Math.min(308, window.innerHeight * (low ? 0.34 : 0.385));
        if (!force && this.sized === w + ':' + room + ':' + dpr) return;
        this.sized = w + ':' + room + ':' + dpr;
        const need = this.need(), tall = this.mob ? Math.max(14, this.span('mob').top + 28 - FightStage.GROUND) : 14, fits = (s) => w / s >= Math.max(164, need) && FightStage.H * s + (w / s >= 400 ? 9 : tall) * s <= room;
        const k = [3, 2.5, 2, 1.5, 1.25, 1].find(fits) || 1, W = Math.min(900, Math.ceil(w / k)), px = Math.max(1, Math.round(k * dpr)), H = FightStage.H + (this.sky = Math.max(4, Math.min(36, Math.floor(room / k) - FightStage.H)));
        this.W = this.small.width = W; this.H = this.small.height = H; this.labels = [];
        this.canvas.width = W * px; this.canvas.height = H * px;
        this.canvas.style.width = Math.min(w, W * k) + 'px'; this.canvas.style.height = H * k + 'px';
        this.place();
    }

    // ---- sprites and their measurements ----
    get hero2() { return !!this.mob && (this.mob.isForsakenHero || this.mob.id === 'forsaken_hero'); }
    get kind() { return MonsterSpriteRenderer.kind(this.mob); }
    look(side) {
        if (side === 'player') return this.player;
        const m = this.mob;
        if (this._proxyOf !== m) { this._proxyOf = m; this._proxy = Object.assign({ gear: {}, canFly: false }, m.heroVisualProxy, { eyesGlow: true }); }
        return this._proxy;
    }
    sprite(side, anim, f) {
        if (side === 'player' || this.hero2) return { img: HeroSprite.battle(this.look(side), anim, f), ox: HeroSprite.BX, oy: HeroSprite.BY, flip: side === 'mob' };
        return { img: CreatureArt.frame(this.kind, anim, f, this.kind === 'elemental' ? this.mob.elementType || 'Fire' : ''), ox: CreatureArt.OX, oy: CreatureArt.OY, flip: false };
    }
    // How far a sprite reaches toward the enemy, behind itself and upward, measured from its pixels.
    // chest: the same at the height where blows land (a dragon's head hangs far out over the hero)
    span(side, anim = 'idle', f = 0) {
        const s = this.sprite(side, anim, f);
        if (!s.img.span) {
            const { width: w, height: h } = s.img, d = s.img.getContext('2d').getImageData(0, 0, w, h).data; let l = 0, r = 0, t = 0, ll = 0, lr = 0;
            for (let y = 0; y < h; y++) { let n = 0; for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3]) { n++; if (y > s.oy - 52 && y < s.oy - 2) { l = Math.max(l, s.ox - x); r = Math.max(r, x - s.ox + 1); if (y > s.oy - 27) { ll = Math.max(ll, s.ox - x); lr = Math.max(lr, x - s.ox + 1); } } } if (n > 2) t = Math.max(t, s.oy - y); }
            s.img.span = { l, r, t, ll, lr }; s.img.cols = FightStage.columns(d, w, h);
        }
        const { l, r, t, ll, lr } = s.img.span, ahead = side === 'player' || s.flip;
        return { front: ahead ? r : l, back: ahead ? l : r, top: t, chest: ahead ? lr : ll };
    }
    // For every column of a picture: its highest and lowest painted pixel
    static columns(d, w, h) {
        const cols = [];
        for (let x = 0; x < w; x++) { let t = -1, b = -1; for (let y = 0; y < h; y++) if (d[(y * w + x) * 4 + 3]) { if (t < 0) t = y; b = y; } cols.push(t < 0 ? null : [t, b]); }
        return cols;
    }
    // How far the enemy stretches behind itself in any stance
    rear() { return Math.max(...[['idle', 0], ['attack', 1], ['attack', 2], ['hit', 0]].map(([a, f]) => this.span('mob', a, f).back)); }
    apart() { const h = this.span('player'), m = this.span('mob'); return h.chest + Math.min(m.front, m.chest + 22) + 5; }
    need() { return this.mob && this.player ? 26 + this.apart() + (this.ranged('player') || this.ranged('mob') ? 22 : 0) + this.rear() + 9 : 0; }
    weapon(side) { return GearArt.style(HeroSprite.kit(this.look(side)).gear.mainHand); }
    ranged(side, forced) {
        if (side === 'player' || this.hero2) return forced || /shoot|cast|sling/.test(this.weapon(side));
        return !!FightStage.SHOTS[this.kind] || this.kind === 'elemental';
    }
    // Which movement shows a blow: a spell sent from an off-hand staff or wand is cast with that hand
    action(b) { return b.off && b.ranged && b.style === 'cast' && !/shoot|sling/.test(this.weapon(b.side)) ? 'offcast' : 'attack'; }
    shotLook(side, b) {
        if (side === 'mob' && !this.hero2) return this.kind === 'elemental' ? FightStage.ELEMENTS[this.mob.elementType] || FightStage.ELEMENTS.Fire : FightStage.SHOTS[this.kind];
        const st = this.action(b) === 'offcast' ? 'cast' : this.weapon(side), el = side === 'player' && this.player.imbuedElement;
        return st === 'shoot' ? (GearArt.id(HeroSprite.kit(this.look(side)).gear.mainHand) === 'arcane_bow' ? 'spellarrow' : 'arrow') : st === 'sling' ? 'stone' : FightStage.ELEMENTS[el] || ['w', 'p1', 'p2'];
    }
    place() {
        if (!this.mob || !this.player) return;
        const W = this.W, C = W / 2, h = this.span('player'), m = this.span('mob'), gap = this.apart() + this.gap, back = this.rear() + 7;
        let mm = Math.min(C + gap * 0.54, W - back), hm = mm - gap; if (hm < 26) { hm = 26; mm = Math.min(26 + gap, Math.max(26 + gap - this.gap, W - back)); }
        this.spot = { player: [Math.min(hm, Math.max(16, C - 84)), hm], mob: [Math.max(mm, Math.min(W - back, C + 84)), mm] };
        this.head = { player: FightStage.GROUND - h.top, mob: FightStage.GROUND - m.top };
    }

    // Every pose the fight can need, drawn ahead during the walk-in so that no blow has to wait for its picture
    warmList() {
        const list = [];
        for (const [anim, n] of [['attack', 6], ['hit', 2], ['stunned', 2], ['block', 1], ['walk', 4], ['idle', 8], ['dodge', 3], ['death', 5]]) for (const side of ['player', 'mob']) {
            const N = (side === 'player' || this.hero2 ? HeroSprite : CreatureArt).FRAMES;
            for (let f = 0; f < Math.min(n, N[anim] || n); f++) list.push([side, anim, f]);
        }
        if (GearArt.style(HeroSprite.kit(this.player).gear.offHand) === 'cast') for (let f = 0; f < 6; f++) list.unshift(['player', 'offcast', f]);
        return list;
    }
    // A slow computer can miss the moment of a blow. The swing is then moved to the frame that shows it, so it is always seen to land
    late(b, now, key) {
        const s = this.swings.find(q => q.beat === b);
        if (!s) return;
        if (key === 'release') { const d = Math.max(0, now - s.hit); s.hit += d; s.end += d; }
        else if (s.land === s.hit) { const d = Math.max(0, now - s.hit); s.hit += d; s.land += d; s.end += d; }
        else s.end = Math.max(s.end, now + 60);
    }
    delay(b, d) { const s = this.swings.find(q => q.beat === b); if (s) for (const k of ['start', 'hit', 'land', 'end']) s[k] += d; }

    // ---- one round: when each blow is swung and when it lands ----
    round(start, length, speed, beats, volley) {
        this.rounds++; this.speed = speed; this.volley = volley; this.plan = { from: start, to: start + length * 0.86, length };
        this.gap = beats.some(b => b.kind === 'strike' && this.ranged(b.side, b.ranged)) ? 22 : 0; this.place();
        this.swings = this.swings.filter(s => s.end > start);
        for (const b of beats) if (b.kind === 'strike') this.swings.push({ side: b.side, start: b.start, hit: b.release, land: b.at, end: b.at + b.slot * 0.62, beat: b });
    }
    engaged(now) { return !!this.plan && now >= this.plan.from && now < this.plan.to; }
    step(now) {
        const dt = Math.min(60, now - this.last); this.last = now;
        const T = this.plan ? this.plan.length : 1000, rest = this.speed >= 4 ? 1 : this.speed === 2 ? 0.5 : 0;
        for (const side of ['player', 'mob']) {
            const F = this.f[side], on = this.engaged(now), stay = this.won || this.f.player.dead || this.f.mob.dead;
            const want = stay ? F.near : this.volley ? (side === 'player' ? 0 : Math.min(0.6, this.volley * 0.15)) : on ? 1 : this.plan ? rest : 0, d = want - F.near, max = dt / (T * 0.14);
            F.moving = Math.abs(d) > 0.01; F.near += Math.max(-max, Math.min(max, d));
            if (now - F.enter < 420 / this.speed) F.moving = true;
        }
    }
    // [animation, frame, x, mirrored] of a fighter
    pose(side, now) {
        const F = this.f[side], heroic = side === 'player' || this.hero2, N = (heroic ? HeroSprite : CreatureArt).FRAMES, away = side === 'mob' ? 1 : -1, [home, meet] = this.spot[side], e = F.near * F.near * (3 - 2 * F.near);
        let x = home + (meet - home) * e;
        if (F.dead) return ['death', Math.min((heroic ? 5 : N.death) - 1, Math.floor((now - F.dead) / 110)), x];
        if (F.leave) { const t = (now - F.leave) / 330; return t >= 1 ? ['gone', 0, x] : ['walk', Math.floor((now - F.leave) / 70) % 4, x + t * 90 * away, true]; }
        const inn = (now - F.enter) / (420 / this.speed);
        if (inn < 1) return ['walk', Math.floor((now - F.enter) / 80) % 4, x + (1 - inn) * 70 * away];
        let sw = null; for (const s of this.swings) if (s.side === side && now >= s.start && now < s.end) sw = s;
        let re = F.react && now < F.react.at + F.react.dur ? F.react : null;
        if (sw && re) { if (sw.start >= re.at) re = null; else if (now - sw.hit < (sw.end - sw.hit) * 0.36) re = null; else sw = null; }        // a blow under way is always seen to land
        if (sw) {
            const b = sw.beat, act = this.action(b), reach = b.reach === undefined ? (b.reach = this.reach(side, b)) : b.reach;
            if (now < sw.hit) { const p = (now - sw.start) / Math.max(1, sw.hit - sw.start); return [act, p < 0.45 ? 0 : 1, x + away * 2 * Math.min(1, p * 3) - away * Math.max(0, (p - 0.75) / 0.25) * (reach * 0.55 + 2)]; }
            const q = (now - sw.hit) / Math.max(1, sw.end - sw.hit);
            return [act, q < 0.36 ? 2 : q < 0.58 ? 3 : q < 0.8 ? 4 : 5, x - away * reach * (q < 0.5 ? 1 : 2 - q * 2)];
        }
        if (re) {
            const t = (now - re.at) / re.dur, k = re.type;
            if (k === 'dodge') return ['dodge', Math.min(N.dodge - 1, Math.floor(t * N.dodge)), x + away * 11 * Math.sin(Math.PI * t)];
            if (k === 'block') return ['block', 0, x + away * 3 * (1 - t)];
            if (k === 'stunned') return ['stunned', Math.floor(now / 160) % 2, x];
            return ['hit', Math.min(N.hit - 1, Math.floor(t * N.hit)), x + away * (re.big ? 7 : 4) * (1 - t)];
        }
        const v = this.view && this.view[side];
        if (v && v.stun > 0) return ['stunned', Math.floor(now / 260) % 2, x];
        if (F.moving) return ['walk', Math.floor(now / 70) % 4, x];
        if (side === 'player' && this.won) return ['cheer', Math.floor(now / 260) % 2, x];
        return ['idle', Math.floor(now / (heroic ? 170 : 210)) % (heroic ? 8 : 4), x];
    }
    // Extra step that carries the weapon's tip just inside the target
    reach(side, b) {
        if (this.ranged(side, b.ranged)) return 0;
        const other = side === 'mob' ? 'player' : 'mob', d = this.spot.mob[1] - this.spot.player[1];
        return Math.max(0, Math.round(d - this.span(side, 'attack', 2).front - this.span(other).chest + 7));
    }
    at(side, now) { return Math.round(this.pose(side, now)[2]); }

    // ---- what a blow looks like ----
    windUp(b, now) {
        const x = this.at(b.side, now);
        if (b.unstoppable) { this.fx.push({ type: 'charge', side: b.side, at: now, dur: b.release - now }); }
        this.say(b.side, b.marks.filter(m => m.early), now, Math.max(620, b.at - now + 380) / Math.sqrt(this.speed));
        return x;
    }
    release(b, now) {
        // A hero's shot leaves from the bow, sling, staff tip or palm that sent it
        const from = this.pose(b.side, now)[2], dir = b.side === 'mob' ? -1 : 1, other = b.side === 'mob' ? 'player' : 'mob', tip = this.sprite(b.side, this.action(b), 2).img.muzzle, x0 = from + dir * (tip ? tip[0] : Math.min(24, this.span(b.side, 'attack', 2).front - 4)), x1 = this.spot[other][0] + (this.spot[other][1] - this.spot[other][0]) * this.f[other].near - dir * (this.span(other).chest - 5);
        this.fx.push({ type: 'shot', look: this.shotLook(b.side, b), x: x0, x1, y: FightStage.GROUND + (tip ? tip[1] : -24), y1: FightStage.GROUND - 20, dir, big: b.unstoppable || b.crit, at: now, dur: Math.max(16, b.at - now) });
    }
    impact(b, now) {
        const G = FightStage.GROUND, has = (side, key) => b.marks.some(m => m.side === side && m.key === key && !m.early), num = (side, ...k) => b.numbers.find(n => n.side === side && k.includes(n.kind)), sp = Math.sqrt(this.speed);
        for (const side of ['player', 'mob']) {
            const F = this.f[side], other = side === 'mob' ? 'player' : 'mob', dir = side === 'mob' ? 1 : -1, target = b.kind === 'strike' && b.side === other, body = this.span(side);
            const x = this.at(side, now), cx = x - dir * Math.max(3, body.chest - 5), cy = G - Math.min(26, Math.max(12, body.top * 0.45)), mid = G - Math.min(34, body.top * 0.5), add = (type, dur, o = {}) => this.fx.push(Object.assign({ type, side, x: cx, y: cy, dir, at: now, dur: dur / sp, seed: Math.floor(Math.random() * 99) }, o));
            const hit = num(side, 'hit', 'crit'), sh = num(side, 'shield'), react = (type, dur, big) => { F.react = { type, at: now, dur: dur / sp, big }; };
            if (has(side, 'dodge')) { react('dodge', 300); add('swish', 260, { x, y: mid }); }
            if (has(side, 'block')) { if (!has(side, 'dodge')) react('block', 260); add('clang', 260); add('shieldmark', 340); F.flash = ['b1', now, 50]; }
            if (target && (hit || sh)) {
                const crit = b.crit, el = b.side === 'player' && this.player.imbuedElement;
                if (!has(side, 'block') && !has(side, 'dodge')) react('hit', crit ? 260 : 190, crit || b.unstoppable);
                F.flash = [sh ? 'b1' : 'w', now, crit ? 90 : 60, sh ? null : side === 'player' ? 'r2' : null];
                add(crit ? 'crit' : 'hit', crit ? 340 : 220, { colors: FightStage.ELEMENTS[el] || ['w', 'y1', side === 'player' ? 'r2' : 'y3'] });
                if (!sh) add('drops', 380, { n: crit ? 9 : 4, color: this.blood(side) });
                if (crit) this.shake = now + 190;
                if (b.side === 'mob' && this.kind === 'ancient_dragon') { const X = this.at('mob', now); this.fx.push({ type: 'breath', x: X - 64, y: G - 37, x1: x + 2, y1: G - 15, at: now, dur: Math.max(130, (b.slot || 400) * 0.36) }); }
                if (b.unstoppable) { this.shake = now + 260; add('shock', 420, { y: G - 2 }); add('ring', 340, { r: 34, color: 'y2' }); }
            }
            if (sh) { add('bubble', 420, { x, y: mid, broken: sh.broken }); }
            if (num(side, 'bleed')) { add('drops', 560, { x, y: mid, n: 12, color: 'r2', wide: 1 }); F.flash = ['r2', now, 90]; if (!F.react || now > F.react.at + F.react.dur) react('hit', 150); }
            if (has(side, 'bleed')) add('gash', 420, { x: cx, n: 8 });
            if (has(side, 'poison')) { add('cloud', 620, { x, y: mid, colors: ['g1', 'g2', 'g4'] }); F.flash = ['g2', now, 90]; }
            if (has(side, 'stun')) { add('stars', 520, { x, y: G - body.top - 2 }); if (b.kind === 'skip') react('stunned', 420); }
            if (has(side, 'oppressive')) add('shards', 460, { colors: ['w', 's1', 's3'], n: 7 });
            if (has(side, 'clever')) add('shards', 460, { colors: ['w', 'p1', 'p3'], n: 7 });
            if (num(side, 'heal')) { add('plus', 700, { x, y: mid }); F.flash = ['g1', now, 80]; }
            if (num(side, 'zap')) { add('bolt', 260, { x, y: G - 4, top: Math.max(4, G - body.top - 16) }); F.flash = ['y1', now, 80]; }
            if (num(side, 'reflect')) { add('spikes', 320); F.flash = ['w', now, 60]; react('hit', 170); }
            const dur = (b.crit || b.unstoppable ? 1000 : 850) / sp;
            this.count(side, b.numbers.filter(n => n.side === side), now, dur);
            this.say(side, b.marks.filter(m => m.side === side && !m.early), now, dur);
        }
        if (b.fall) { this.f[b.fall].dead = now; if (b.fall === 'mob') this.won = true; }
        if (b.leave) this.f[b.leave].leave = now;
    }
    blood(side) { return side === 'mob' && !this.hero2 ? { slime: 'g1', skeleton: 'w', stone_golem: 's2', elemental: 'y2', treant: 'e4', mummy: 'd3', fire_beatle: 'y3', giant_scorpion: 'g2', giant_spider: 'g2', sand_worm: 'g2', djinn: 'b1', pixie: 'y1' }[this.kind] || 'r2' : 'r2'; }
    // ---- words and numbers ----
    // Damage appears right above the fighter who takes it. Words stand in that fighter's own top corner, under their health bar.
    // A label is only put where it touches no other label and no fighter, in any stance the two may still take.
    static LASTING = { bleed: 1, poison: 1, chill: 1, oppressive: 1, clever: 1 };      // applied again with nearly every blow: said once, then left to the badges
    bounds(side, own) {
        const T = new Array(this.W).fill(999), B = new Array(this.W).fill(-999), [home, meet] = this.spot[side], away = side === 'mob' ? 1 : -1;
        const add = (anim, f, x) => { this.span(side, anim, f); const s = this.sprite(side, anim, f), n = s.img.width; s.img.cols.forEach((c, i) => { if (!c) return; const X = Math.round(x) + (s.flip ? s.ox - i - 1 : i - s.ox); if (X < 0 || X >= this.W) return; T[X] = Math.min(T[X], c[0] - s.oy + FightStage.GROUND); B[X] = Math.max(B[X], c[1] - s.oy + FightStage.GROUND); }); };
        for (const x of [meet, (home + meet) / 2, home]) for (const f of [0, 1, 2, 3]) { add('idle', f, x); add('walk', f, x); }
        add('hit', 0, meet + away * 5); add('stunned', 0, meet);
        if (own !== 'calm') { const d = this.spot.mob[1] - this.spot.player[1], other = side === 'mob' ? 'player' : 'mob', reach = this.ranged(side) ? 0 : Math.max(0, d - this.span(side, 'attack', 2).front - this.span(other).chest + 7); for (const f of [0, 1]) add('attack', f, meet); for (const f of [2, 3, 4]) for (const u of [1, 0.5, 0]) add('attack', f, meet - away * reach * u); }
        return { T, B };
    }
    // Everything the labels of one side must stay clear of, worked out once per position
    solid(side) {
        const key = `${this.spot.player}:${this.spot.mob}:${this.W}`;
        if (this._solidKey !== key) { this._solidKey = key; this._solid = {}; }
        return this._solid[side] || (this._solid[side] = { calm: this.bounds(side, 'calm'), own: this.bounds(side), foe: this.bounds(side === 'mob' ? 'player' : 'mob') });
    }
    clear(side, x, y, w, h, skip, calm, number) {
        if (x < 1 || x + w > this.W - 1 || y < -this.sky || y + h > FightStage.GROUND) return false;
        for (const o of this.labels) { const gap = number && o.number && o.side !== side ? 9 : 1; if (o !== skip && x < o.x + o.w + gap && o.x < x + w + gap && y < o.y + o.h && o.y < y + h) return false; }
        const S = this.solid(side);
        for (const { T, B } of [calm ? S.calm : S.own, S.foe]) for (let i = Math.max(0, x - 1); i < Math.min(this.W, x + w + 1); i++) if (y < B[i] + 2 && T[i] - 2 < y + h) return false;
        return true;
    }
    count(side, numbers, now, dur) {
        if (!numbers.length) return;
        const away = side === 'mob' ? 1 : -1, X = this.spot[side][1], old = this.labels.filter(o => o.side === side && o.number);
        for (const o of old) { const up = o.y - 34; o.y -= 999; if (this.clear(side, o.x, up, o.w, o.h, o, side === 'player', true)) o.y = up; else this.labels.splice(this.labels.indexOf(o), 1); }
        for (const n of numbers) {
            const plain = n.text.replace(/^[^-+A-Z]+/, ''), tries = [...(n.big ? [[n.text, 2]] : []), [n.text, 1], [plain, 1]];
            const spot = (img, k) => {
                for (const [reach, calm] of side === 'player' ? [[8, true], [46, true]] : [[8], [46], [30, true]]) for (const d of [0, 4, 8, 12, 16, 20, 26, 32, 38, -4, -8, -12]) {
                    const x = Math.max(1, Math.min(this.W - 1 - img.width, Math.round(X + away * d - img.width / 2)));
                    for (let y = this.head[side] - 3 - img.height + k * 4, to = y - reach; y >= to; y--) if (this.clear(side, x, y, img.width, img.height - k * 4, null, calm, true)) return [x, y];
                }
            };
            let at = null, img = null, size = 1;
            for (const [t, k] of tries) {
                img = PixelText.image(t, n.color, size = k);
                if ((at = spot(img, k))) break;
                const all = this.labels; this.labels = all.filter(o => o.at === now || (o.number && o.side !== side));         // damage comes before older labels
                if ((at = spot(img, k))) break;
                this.labels = all;
            }
            if (at) this.labels.push({ side, number: true, img, x: at[0], y: at[1], w: img.width, h: img.height - size * 4, at: now, dur });
        }
    }
    say(side, marks, now, dur) {
        const news = marks.filter(m => { if (!FightStage.LASTING[m.key]) return true; const k = side + m.key, last = this.said[k]; this.said[k] = this.rounds; return last === undefined || this.rounds - last > 3; }).sort((p, q) => q.rank - p.rank);
        if (!news.length) return;
        this.labels = this.labels.filter(o => o.side !== side || o.number || now - o.at < 200);
        const most = this.W >= 300 ? 3 : 2, half = Math.floor(this.W / 2) - 3;
        let line = 0; dur *= 0.7;        // gone before the next blow, so a word that comes again is seen to come again
        for (const m of news) {
            let img = PixelText.image(m.text, m.color, 1); if (img.width > half) img = PixelText.image(m.text.replace(/^[^A-Z0-9]+/, ''), m.color, 1);
            const x = side === 'mob' ? this.W - 2 - img.width : 2;
            for (; line < most; line++) { const y = 1 - this.sky + line * 15; if (this.clear(side, x, y, img.width, img.height - 2)) { this.labels.push({ side, img, x, y, w: img.width, h: img.height - 2, at: now, dur, key: m.key }); line++; break; } }
        }
    }

    // ---- drawing ----
    static tint(img, color) {
        const key = 'tint' + color;
        if (!img[key]) { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = PAL[color]; g.fillRect(0, 0, c.width, c.height); img[key] = c; }
        return img[key];
    }
    static put(g, img, x, y, flip) { if (!flip) return g.drawImage(img, x, y); g.save(); g.translate(x + img.width, y); g.scale(-1, 1); g.drawImage(img, 0, 0); g.restore(); }
    draw(now, view) {
        if (!this.mob || !this.player) return;
        this.view = view; if (this.frames++ % 20 === 0) this.layout();
        this.step(now);
        for (let k = 0; k < 2 && this.toWarm.length; k++) this.sprite(...this.toWarm.shift());
        const g = this.g, W = this.W, H = this.H, G = FightStage.GROUND, mob = this.mob, tick = Math.floor(now / 16.7);
        const biome = mob.bossBiome || mob.biome || 'Plains', back = FrameStore.get(`arena:${biome}:${!!mob.isBoss}:${W}:${H}`, () => { const p = new Px(W, H); BattleBackdrop.paint(p, biome, !!mob.isBoss, 3); return p.canvas(); });
        const shaking = !this.calm && now < this.shake, sx = shaking ? (Math.floor(now / 32) % 2 ? 2 : -2) : 0, sy = shaking ? (Math.floor(now / 48) % 2 ? 1 : 0) : 0;
        g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(back, 0, 0); g.setTransform(1, 0, 0, 1, sx, sy); g.drawImage(back, 0, 0); g.setTransform(1, 0, 0, 1, sx, sy + this.sky);
        this.fx = this.fx.filter(e => now < e.at + e.dur);
        const P = { player: this.pose('player', now), mob: this.pose('mob', now) }, swinging = (s) => P[s][0] === 'attack' || P[s][0] === 'offcast', order = swinging('mob') && !(swinging('player') && P.player[1] >= 2 && P.mob[1] < 2) ? ['player', 'mob'] : ['mob', 'player'];
        this.shown = P;
        for (const side of order) this.fighter(g, side, P[side], now, tick);
        for (const e of this.fx) if (e.type !== 'charge') FightFx.draw(g, e, (now - e.at) / e.dur, now - e.at);
        for (const side of order) if (!this.f[side].dead && P[side][0] !== 'gone') this.status(g, side, P[side][2], view[side], tick);
        g.setTransform(1, 0, 0, 1, 0, this.sky);
        this.words(g, now);
        blitPixels(this.ctx, this.small, 0, 0, this.canvas.width, this.canvas.height);
    }
    fighter(g, side, [anim, f, fx, mirrored], now, tick) {
        if (anim === 'gone') return;
        const s = this.sprite(side, anim, f), x = Math.round(fx), G = FightStage.GROUND, F = this.f[side], span = this.span(side), flip = s.flip !== !!mirrored;
        BattleScene.shadow(g, x, Math.max(10, Math.min(34, Math.round((span.front + span.back) * 0.36))), G);
        if (side === 'mob' && anim !== 'death' && (this.mob.isBoss || this.mob.isSpecial || this.hero2)) BattleScene.aura(g, x, this.mob.isBoss || this.hero2 ? 'r2' : 'y2', tick, G);
        const px = flip ? x - (s.img.width - s.ox) : x - s.ox, py = G - s.oy, charge = this.fx.find(e => e.type === 'charge' && e.side === side);
        if (charge) {      // an unstoppable blow is seen coming: the attacker blazes
            const t = (now - charge.at) / charge.dur, c = Math.floor(now / 45) % 2 ? 'y1' : 'y3', r = t > 0.5 ? 2 : 1, glow = FightStage.tint(s.img, c);
            for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r], [1, 1], [-1, -1], [1, -1], [-1, 1]]) FightStage.put(g, glow, px + a, py + b, flip);
            for (let i = 0; i < 12; i++) { const u = ((now / 260 + i * 0.37) % 1), a = x - span.front + ((i * 13) % (span.front + span.back)); g.fillStyle = PAL[i % 2 ? 'y2' : 'r2']; g.fillRect(Math.round(a), Math.round(G - u * (span.top + 10)), 2, 5); }
        }
        const fl = F.flash && now - F.flash[1] < F.flash[2] * (F.flash[3] ? 2 : 1) ? (now - F.flash[1] < F.flash[2] ? F.flash[0] : F.flash[3]) : null;
        FightStage.put(g, fl ? FightStage.tint(s.img, fl) : s.img, px, py, flip);
    }
    words(g, now) {
        this.labels = this.labels.filter(o => now < o.at + o.dur);
        for (const o of this.labels) { const age = now - o.at; if (age > o.dur * 0.85 && Math.floor(age / 45) % 2) continue; g.drawImage(o.img, o.x, o.y + (age < 50 ? 1 : 0)); }
    }
    // Lasting conditions: circling stars, falling blood, bubbling poison, snow, and the shimmer of a life shield
    status(g, side, fx, v, tick) {
        if (!v) return;
        const X = Math.round(fx), G = FightStage.GROUND, top = this.head[side], h = G - top, wide = Math.min(26, (this.span(side).front + this.span(side).back) * 0.36), k = Math.floor(tick / 5), dot = (c, x, y, w = 2, t = 2) => { g.fillStyle = PAL[c]; g.fillRect(Math.round(x), Math.round(y), w, t); };
        if (v.stun > 0) for (let i = 0; i < 4; i++) { const a = k * 0.5 + i * 1.571, x = X + Math.cos(a) * 13, y = Math.max(5, top - 2) + Math.sin(a) * 3; dot('ink', x - 3, y - 1, 7, 3); dot('ink', x - 1, y - 3, 3, 7); dot('y2', x - 2, y, 5, 1); dot('y2', x, y - 2, 1, 5); }
        if (v.bleed > 0) { const n = Math.min(8, 2 + v.bleed); for (let i = 0; i < n; i++) { const u = (tick * 0.6 + i * 17) % 34; dot('r2', X - wide + ((i * 11) % Math.max(4, wide * 2)), G - Math.min(34, h * 0.6) + u, 1, 3); } for (let i = 0; i < Math.min(5, v.bleed); i++) dot('r3', X - 10 + i * 5, G - 1 + (i % 2), 4, 1); }
        if (v.poison) for (let i = 0; i < 6; i++) { const u = (k * 2 + i * 9) % 40; dot(u % 3 ? 'g1' : 'g2', X - wide + (i * 9) % (wide * 2), G - 4 - u, u > 24 ? 1 : 3, u > 24 ? 1 : 3); }
        if (v.chill) for (let i = 0; i < 8; i++) dot(i % 2 ? 'w' : 'b1', X - wide - 4 + (i * 9) % (wide * 2 + 8) + Math.round(Math.sin(k * 0.3 + i) * 2), G - Math.min(46, h) + ((k + i * 11) % 44), i % 3 ? 1 : 2, i % 3 ? 1 : 2);
        if (v.shield > 0) for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; if ((i + k) % 5 < 3) dot(i % 2 ? 'b1' : 'p1', X + Math.cos(a) * 19, G - 18 + Math.sin(a) * 23, 1, 1); }
    }
}

// Short pictures in the arena. t runs from 0 to 1
class FightFx {
    static draw(g, e, t, age) {
        const X = Math.round(e.x), Y = Math.round(e.y), rnd = (i) => { const v = Math.sin((i + 1) * 12.9898 + (e.seed || 0)) * 43758.5453; return v - Math.floor(v); };
        const box = (c, x, y, w = 2, h = 2) => { g.fillStyle = PAL[c]; g.fillRect(Math.round(x), Math.round(y), w, h); };
        const ray = (c, a, r0, r1, w = 2) => { for (let r = r0; r < r1; r++) box(c, X + Math.cos(a) * r - w / 2, Y + Math.sin(a) * r - w / 2, w, w); };
        const star = (R, cols, n) => { const pic = FrameStore.get(`fx:star:${R}:${cols}:${n}`, () => { const p = new Px(R * 2 + 6, R * 2 + 6, R + 3, R + 3); cols.forEach((c, k) => { const o = R * (1 - k * 0.3), pts = []; for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, r = i % 2 ? o * 0.45 : o * (i % 4 ? 0.8 : 1); pts.push([Math.cos(a) * r, Math.sin(a) * r]); } p.poly(c, ...pts); }); return p.outline().canvas(); }); g.drawImage(pic, X - (pic.width >> 1), Y - (pic.height >> 1)); };
        switch (e.type) {
            case 'hit': if (t < 0.55) star(t < 0.25 ? 9 : 7, [e.colors[2], e.colors[1], e.colors[0]], 5); for (let i = 0; i < 6; i++) { const a = i * 1.047 + rnd(1); ray(e.colors[1], a, 6 + t * 14, 9 + t * 14 + (t < 0.5 ? 2 : 0), 1); } break;
            case 'crit': if (t < 0.6) star(t < 0.2 ? 17 : 14, ['r2', 'y2', 'w'], 7); for (let i = 0; i < 10; i++) { const a = i * 0.628 + 0.2; ray(i % 2 ? 'y2' : 'w', a, 12 + t * 22, 17 + t * 22 + (t < 0.5 ? 4 : 0), t < 0.6 ? 2 : 1); } break;
            case 'clang': for (let i = 0; i < 9; i++) { const a = (e.dir > 0 ? Math.PI : 0) + (rnd(i) - 0.5) * 2.6, r = 4 + t * (14 + rnd(i + 9) * 14); box(i % 3 ? 'w' : 'b1', X + Math.cos(a) * r, Y + Math.sin(a) * r + t * t * 8, t < 0.5 ? 2 : 1, t < 0.5 ? 2 : 1); } break;
            case 'shieldmark': { if (t > 0.75 && Math.floor(age / 40) % 2) break; const pic = CombatVFXRenderer.icon('block'); g.drawImage(pic, X - 11, Y - 11 - Math.round(t * 3)); break; }
            case 'swish': for (let i = 0; i < 3; i++) { const l = 14 - i * 3; box(i ? 'b1' : 'w', X - e.dir * (4 + t * 16) - (e.dir > 0 ? 0 : l), Y - 10 + i * 10, Math.round(l * (1 - t * 0.5)), 2); } break;
            case 'drops': for (let i = 0; i < e.n; i++) { const a = -Math.PI / 2 + (rnd(i) - 0.5) * (e.wide ? 3 : 2.2) + e.dir * 0.4, v = 16 + rnd(i + 20) * 22, x = X + Math.cos(a) * v * t, y = Y + Math.sin(a) * v * t + 44 * t * t; if (y < FightStage.GROUND + 2) { box('ink', x - 1, y, 4, 3); box('ink', x, y - 1, 2, 5); box(e.color, x, y, 2, 3); } else box(e.color, x, FightStage.GROUND + 1, 3, 1); } break;
            case 'gash': for (const o of [-6, 0, 6]) { const n = Math.min(1, t * 4) * 14; if (t < 0.8) for (let i = 0; i < n; i++) { box('r4', X + o + 6 - i * 0.7, Y - 8 + i, 4, 1); box(t < 0.15 ? 'w' : 'r2', X + o + 7 - i * 0.7, Y - 8 + i, 2, 1); } } break;
            case 'cloud': for (let i = 0; i < 9; i++) { const a = i * 0.7 + t, r = 6 + t * 12 + rnd(i) * 5, s = Math.max(1, Math.round((1 - t) * 4)); g.fillStyle = PAL[e.colors[i % 3]]; const x = X + Math.cos(a) * r * 1.2, y = Y + Math.sin(a) * r - t * 10; g.fillRect(Math.round(x) - s, Math.round(y) - s + 1, s * 2, s * 2 - 2); g.fillRect(Math.round(x) - s + 1, Math.round(y) - s, s * 2 - 2, s * 2); } break;
            case 'stars': for (let i = 0; i < 5; i++) { const a = i * 1.257 - 1.57, r = 5 + t * 15, x = X + Math.cos(a) * r, y = Math.max(4, Y) + Math.sin(a) * r * 0.6; box('ink', x - 3, y - 1, 7, 3); box('ink', x - 1, y - 3, 3, 7); box('y2', x - 2, y, 5, 1); box('y2', x, y - 2, 1, 5); } break;
            case 'shards': for (let i = 0; i < e.n; i++) { const a = -1.57 + (rnd(i) - 0.5) * 3, v = 18 + rnd(i + 5) * 20, x = X + Math.cos(a) * v * t, y = Y + Math.sin(a) * v * t + 40 * t * t; box('ink', x - 1, y - 1, 6, 5); box(e.colors[i % 3], x, y, 4, 3); box(e.colors[0], x, y, 2, 1); } break;
            case 'plus': for (let i = 0; i < 6; i++) { const x = X - 14 + ((i * 11) % 29), y = Y + 12 - t * 26 - (i % 3) * 6; if (t > 0.8 && Math.floor(age / 40) % 2) break; box('g5', x - 3, y - 1, 7, 3); box('g5', x - 1, y - 3, 3, 7); box('g1', x - 2, y, 5, 1); box('g1', x, y - 2, 1, 5); } break;
            case 'bolt': { let x = X + 6; const flick = Math.floor(age / 35) % 2, w = flick ? 3 : 5; for (let y = e.top; y < Y; y++) { if ((y - e.top) % 7 === 0) x += rnd(y + (flick ? 3 : 0)) > 0.5 ? 5 : -5; box('y3', x - 1, y, w + 2, 1); box(flick ? 'y1' : 'w', x, y, w, 1); } break; }
            case 'spikes': for (let i = -2; i <= 2; i++) { const a = (e.dir > 0 ? 0 : Math.PI) + i * 0.32, r = Math.min(1, t * 3) * 14; if (t < 0.8) { ray('ink', a, 0, r + 1, 4); ray(i % 2 ? 's1' : 'w', a, 0, r, 2); } } break;
            case 'ring': { const r = 6 + t * e.r; for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; if (t < 0.6 || i % 2) box(t < 0.4 ? 'w' : e.color, X + Math.cos(a) * r, Y + Math.sin(a) * r * 0.8, 2, 2); } break; }
            case 'shock': for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = X + s * (6 + t * 40 + i * 5), h = Math.round((1 - t) * (12 - i * 3)); if (h > 0) { box('ink', x - 1, Y - h - 1, 5, h + 3); box(i % 2 ? 'y3' : 'y1', x, Y - h, 3, h + 1); } } break;
            case 'bubble': if (e.broken) { for (let i = 0; i < 14; i++) { const a = i * 0.449, r = 18 + t * 18, x = X + Math.cos(a) * r, y = Y + Math.sin(a) * r * 1.15 + t * t * 14; box('ink', x - 1, y - 1, 5, 5); box(i % 2 ? 'b1' : 'p1', x, y, 3, 3); } } else for (let i = 0; i < 44; i++) { const a = i / 44 * 6.283, lit = Math.abs(i / 44 - t) < 0.12; if (t < 0.7 || i % 2) box(lit ? 'w' : i % 2 ? 'b2' : 'b1', X + Math.cos(a) * 20, Y + Math.sin(a) * 24, 2, 2); } break;
            case 'breath': {       // the dragon's fire: from its jaws all the way to the hero, dying down from the jaws outward
                const disc = (c, x, y, r) => { g.fillStyle = PAL[c]; for (let j = -Math.floor(r); j <= r; j++) { const w = Math.round(Math.sqrt(Math.max(0, r * r - j * j))); g.fillRect(Math.round(x) - w, Math.round(y) + j, w * 2, 1); } }, k = Math.floor(age / 40);
                const n = 12, from = t < 0.55 ? 0 : (t - 0.55) / 0.45;
                for (const [c, grow] of [['ink', 2], ['r3', 1], ['r2', 0], ['y3', -1.6], ['y1', -3.6]]) for (let i = 0; i <= n; i++) { const u = i / n; if (u < from) continue; const r = 2.4 + u * 7.5 + ((i * 7 + k * 5) % 4) * 0.7 + grow; if (r > 0.6) disc(c, e.x + (e.x1 - e.x) * u, e.y + (e.y1 - e.y) * u + ((i + k) % 3 - 1) * u * 2.4, r); }
                for (let i = 0; i < 8; i++) box(i % 2 ? 'y2' : 'r2', e.x1 + (rnd(i + k) - 0.6) * 34, e.y1 - rnd(i * 3 + k) * 30, 2, 3);
                break;
            }
            case 'shot': {
                const x = e.x + (e.x1 - e.x) * t, y = e.y + (e.y1 - e.y) * t, d = e.dir;
                if (e.look === 'arrow' || e.look === 'spellarrow') { const L = 15, [shaft, head, fletch] = e.look === 'arrow' ? ['d3', 'w', 'g2'] : ['c1', 'p1', 'p2']; box('ink', x - (d > 0 ? L : 0) - 1, y - 2, L + 2, 4); box(shaft, x - (d > 0 ? L : 0), y - 1, L, 2); box(head, d > 0 ? x - 3 : x, y - 2, 4, 4); box(fletch, d > 0 ? x - L - 1 : x + L - 2, y - 3, 3, 2); box(fletch, d > 0 ? x - L - 1 : x + L - 2, y + 1, 3, 2); }
                else if (e.look === 'stone') { const u = y - Math.sin(t * Math.PI) * 8; box('ink', x - 3, u - 3, 7, 7); box('s2', x - 2, u - 2, 5, 5); box('w', x - 2, u - 2, 2, 2); }
                else { const r = e.big ? 7 : 5, [a, b, c] = e.look; for (let i = 1; i < 7; i++) box(i % 2 ? b : c, x - d * (r + i * 4) + (i % 3) - 1, y - 2 + Math.sin(i * 2 + age / 30) * 3, i < 4 ? 3 : 2, i < 4 ? 3 : 2); const pic = FrameStore.get(`shot:${e.look}:${r}`, () => { const p = new Px(18, 18, 9, 9); p.ball(0, 0, r, r, c).ball(0, 0, r - 1.6, r - 1.6, b).ball(-0.6, -0.6, r - 3.2, r - 3.2, a); return p.outline().canvas(); }); g.drawImage(pic, Math.round(x) - 9, Math.round(y) - 9); }
            }
        }
    }
}

if (typeof window !== 'undefined') Object.assign(window, { PAL, Px, GearArt, HeroSprite, CreatureArt, CREATURES, MonsterSpriteRenderer, HeroBattlerRenderer, CombatVFXRenderer, BattleBackdrop, BattleScene, FightStage, FightFx, PixelText, TownArt, FrameStore });
if (typeof module !== 'undefined' && module.exports) module.exports = { MonsterSpriteRenderer, HeroBattlerRenderer, CombatVFXRenderer };
