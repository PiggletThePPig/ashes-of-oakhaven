// combat_sprites.js - 16-Bit / 32-Bit Procedural Canvas Sprite Renderers & Combat VFX
// Features: 16 unique monster sprites, equipment-reactive hero battler, and tactical combat VFX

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

// =============================================================================
// SPRITE FINISH: gives every creature and hero the same lit, outlined look.
// The original drawing is painted to a scratch canvas, then a dark outline, a warm
// light from the upper left and a cool shadow are added to its solid parts only,
// so glows, auras and magic keep their own colours.
// =============================================================================
class SpriteFinish {
    static scratch(name, w, h, keep = false) {
        if (!SpriteFinish._pool) SpriteFinish._pool = {};
        const key = `${name}:${w}x${h}`;
        let s = SpriteFinish._pool[key];
        if (!s) {
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            s = SpriteFinish._pool[key] = { c, g: c.getContext('2d') };
        }
        if (keep) return s;
        s.g.setTransform(1, 0, 0, 1, 0, 0);
        s.g.globalCompositeOperation = 'source-over';
        s.g.globalAlpha = 1;
        s.g.clearRect(0, 0, w, h);
        return s;
    }

    // paint(ctx) draws in a w x h box whose top-left corner is (x, y) in ctx's own units.
    // With reuse = { key, tick } the finished picture is kept for a few animation ticks, so the
    // outline and lighting are not rebuilt on every frame.
    static render(ctx, x, y, w, h, paint, reuse = null) {
        if (SpriteFinish._busy || typeof document === 'undefined' || !ctx.drawImage) {
            paint(ctx);
            return;
        }
        const K = 2, W = Math.round(w * K), H = Math.round(h * K);
        const done = SpriteFinish.scratch(reuse ? 'done-' + reuse.key : 'done', W, H, true);
        const step = reuse ? Math.floor(reuse.tick / 3) : null;
        if (!reuse || done.step !== step || done.subject !== reuse.subject) {
            SpriteFinish.build(done.g, x, y, W, H, K, paint);
            done.step = step;
            done.subject = reuse ? reuse.subject : null;
        }
        ctx.drawImage(done.c, x, y, w, h);
    }

    static build(target, x, y, W, H, K, paint) {
        const art = SpriteFinish.scratch('art', W, H);
        SpriteFinish._busy = true;
        try {
            art.g.save();
            art.g.setTransform(K, 0, 0, K, -x * K, -y * K);
            paint(art.g);
            art.g.restore();
        } finally {
            SpriteFinish._busy = false;
        }
        // Solid parts only: multiplying opacity by itself removes soft glows
        let solid = SpriteFinish.scratch('solidA', W, H), spare = SpriteFinish.scratch('solidB', W, H);
        solid.g.drawImage(art.c, 0, 0);
        for (let i = 0; i < 3; i++) {
            spare.g.globalCompositeOperation = 'copy';
            spare.g.drawImage(solid.c, 0, 0);
            spare.g.globalCompositeOperation = 'destination-in';
            spare.g.drawImage(solid.c, 0, 0);
            [solid, spare] = [spare, solid];
        }

        const layer = SpriteFinish.scratch('layer', W, H);
        const tint = (fill, dx, dy) => {
            layer.g.globalCompositeOperation = 'copy';
            layer.g.drawImage(solid.c, 0, 0);
            if (dx || dy) {
                layer.g.globalCompositeOperation = 'destination-out';
                layer.g.drawImage(solid.c, dx * K, dy * K);
            }
            layer.g.globalCompositeOperation = 'source-in';
            layer.g.fillStyle = fill;
            layer.g.fillRect(0, 0, W, H);
        };
        const over = () => art.g.drawImage(layer.c, 0, 0);
        art.g.globalCompositeOperation = 'source-atop';
        const down = art.g.createLinearGradient(0, H * 0.1, W * 0.12, H * 0.94);
        down.addColorStop(0, 'rgba(255,240,205,0.20)');
        down.addColorStop(0.42, 'rgba(255,240,205,0)');
        down.addColorStop(1, 'rgba(12,14,40,0.40)');
        tint(down, 0, 0); over();
        tint('rgba(10,12,36,0.40)', -3, -2.6); over();
        tint('rgba(255,244,214,0.46)', 1.1, 1.2); over();

        tint('#0d0f1a', 0, 0);
        target.setTransform(1, 0, 0, 1, 0, 0);
        target.clearRect(0, 0, W, H);
        const r = 1.05 * K, d = r * 0.72;
        for (const [ox, oy] of [[r, 0], [-r, 0], [0, r], [0, -r], [d, d], [-d, d], [d, -d], [-d, -d]]) target.drawImage(layer.c, ox, oy);
        target.drawImage(art.c, 0, 0);
    }

    static groundShadow(ctx, x, y, rx, ry, alpha) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, ry / rx);
        const l = ctx.createRadialGradient(0, 0, rx * 0.2, 0, 0, rx);
        l.addColorStop(0, `rgba(4,6,14,${alpha})`);
        l.addColorStop(0.65, `rgba(4,6,14,${alpha * 0.7})`);
        l.addColorStop(1, 'rgba(4,6,14,0)');
        ctx.fillStyle = l;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    static aura(ctx, x, y, r, rgb, alpha) {
        const l = ctx.createRadialGradient(x, y, r * 0.15, x, y, r);
        l.addColorStop(0, `rgba(${rgb},${alpha})`);
        l.addColorStop(0.6, `rgba(${rgb},${alpha * 0.5})`);
        l.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = l;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }
}

// Small drawing kit for creatures: shapes are written as SVG path strings around (0,0)
class CreatureKit {
    static fill(ctx, color, d) {
        if (!CreatureKit._paths) CreatureKit._paths = new Map();
        let p = CreatureKit._paths.get(d);
        if (!p) CreatureKit._paths.set(d, p = new Path2D(d));
        ctx.fillStyle = color;
        ctx.fill(p);
    }

    static line(ctx, color, width, d) {
        if (!CreatureKit._paths) CreatureKit._paths = new Map();
        let p = CreatureKit._paths.get(d);
        if (!p) CreatureKit._paths.set(d, p = new Path2D(d));
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke(p);
    }

    static oval(ctx, color, x, y, rx, ry = rx, rot = 0) {
        ctx.fillStyle = color;
        ctx.beginPath();
        safeEllipse(ctx, x, y, rx, ry, rot, 0, Math.PI * 2);
        ctx.fill();
    }

    // Tapered limb through [x, y, radius] joints
    static limb(ctx, color, joints) {
        for (let i = 0; i < joints.length; i++) {
            const [x, y, r] = joints[i];
            CreatureKit.oval(ctx, color, x, y, r);
            if (!i) continue;
            const [px, py, pr] = joints[i - 1], a = Math.atan2(y - py, x - px) + Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
            ctx.beginPath();
            ctx.moveTo(px + c * pr, py + s * pr);
            ctx.lineTo(x + c * r, y + s * r);
            ctx.lineTo(x - c * r, y - s * r);
            ctx.lineTo(px - c * pr, py - s * pr);
            ctx.fill();
        }
    }

    static glowing(ctx, color, blur, draw) {
        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = blur;
        draw();
        ctx.restore();
    }

    // Shared muscular body for the big two-legged monsters
    static brute(ctx, c, rightHand = [37, 6], leftHand = [-37, 20]) {
        const F = CreatureKit.fill, L = CreatureKit.limb;
        F(ctx, c.legs, 'M-24 12C-28 24-26 33-25 36L-31 40Q-31 43-27 43L-7 43L-6 30L-1 18ZM24 12C28 24 26 33 25 36L31 40Q31 43 27 43L7 43L6 30L1 18Z');
        F(ctx, c.legsDark || c.dark, 'M-9 20L-1 18L-6 30L-7 43L-12 43C-14 34-12 26-9 20ZM19 18L25 14C28 24 26 33 25 36L31 40Q31 43 27 43L20 43C23 34 22 26 19 18Z');
        L(ctx, c.dark, [[-28, -8, 9], [-38, 5, 7.5], [leftHand[0], leftHand[1], 6.5]]);
        F(ctx, c.skin, 'M-31-10C-27-21-12-23 0-21C12-23 27-21 31-10C31 2 24 11 23 23L-23 23C-24 11-31 2-31-10Z');
        F(ctx, c.dark, 'M31-10C31 2 24 11 23 23L8 23C18 12 22-2 20-19C26-18 30-15 31-10Z');
        F(ctx, c.light, 'M-25-13C-20-20-8-19-3-15C-4-6-11-3-18-5C-24-6-26-9-25-13ZM5-15C10-19 19-19 23-13C23-8 19-5 14-4C8-4 5-8 5-15Z');
        CreatureKit.line(ctx, c.dark, 1.6, 'M0-13L0 8M-11 4Q-6 7 0 5Q6 7 11 4M-10 11Q-5 14 0 12Q5 14 10 11');
        L(ctx, c.skin, [[29, -9, 9], [38, 1, 7.5], [rightHand[0], rightHand[1], 6.5]]);
        CreatureKit.oval(ctx, c.light, 27, -12, 5, 4);
        CreatureKit.oval(ctx, c.skin, -29, -9, 8, 8);
        CreatureKit.oval(ctx, c.light, -31, -12, 4.6, 3.6);
    }
}

// Painted scenery behind the fighters. Both cards share one wide scene, half each.
class BattleBackdrop {
    static scene(biome, isBoss, side) {
        const key = `${biome}:${isBoss}:${side}`;
        if (!BattleBackdrop._cache) BattleBackdrop._cache = {};
        if (BattleBackdrop._cache[key]) return BattleBackdrop._cache[key];
        const c = document.createElement('canvas');
        c.width = 720;
        c.height = 232;
        const g = c.getContext('2d');
        g.scale(2, 2);
        g.beginPath();
        safeRoundRect(g, 0, 0, 360, 116, 9);
        g.clip();
        g.translate(side === 'right' ? -360 : 0, 0);
        BattleBackdrop.paint(g, biome, isBoss, 720, 116);
        return (BattleBackdrop._cache[key] = c);
    }

    static draw(ctx, biome, isBoss, side) {
        if (typeof document === 'undefined' || !ctx.drawImage) return;
        ctx.drawImage(BattleBackdrop.scene(biome || 'Plains', !!isBoss, side), 0, 0, 360, 116);
    }

    static paint(g, biome, isBoss, W, H) {
        let s = { Plains: 11, Forest: 23, Desert: 37, Hills: 41, Mountains: 59 }[biome] || 11;
        const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
        const P = {
            Plains:    { sky: ['#26345f', '#7a5f86', '#e79a62', '#ffd58a'], far: '#4a5678', mid: '#3c5a4a', near: '#2c4a30', ground: ['#4c7a3c', '#223d24'] },
            Forest:    { sky: ['#0f2430', '#1f4744', '#3f7259', '#8fb374'], far: '#234a45', mid: '#173630', near: '#0d231f', ground: ['#2f5a30', '#11281a'] },
            Desert:    { sky: ['#4b2f5e', '#a8516a', '#f08a52', '#ffd48a'], far: '#a5604f', mid: '#b8743f', near: '#8d5430', ground: ['#d29a55', '#6f4423'] },
            Hills:     { sky: ['#263750', '#54708a', '#a9b7a8', '#e8dcae'], far: '#5d7383', mid: '#4d6354', near: '#374a3a', ground: ['#6f8250', '#2d3b28'] },
            Mountains: { sky: ['#0f1a38', '#2f4675', '#7288b4', '#c4d2e8'], far: '#5b6f96', mid: '#3d4d70', near: '#28344f', ground: ['#a9b8cc', '#3a4763'] }
        }[biome] || null;
        if (!P) return;
        const horizon = 74;
        const sky = g.createLinearGradient(0, 0, 0, horizon + 4);
        (isBoss ? ['#1b0f22', '#4d1730', '#a8322f', '#f07a45'] : P.sky).forEach((col, i) => sky.addColorStop([0, 0.45, 0.82, 1][i], col));
        g.fillStyle = sky;
        g.fillRect(0, 0, W, H);
        // Low sun or moon between the two fighters
        const sun = g.createRadialGradient(W / 2, 56, 2, W / 2, 56, 170);
        sun.addColorStop(0, isBoss ? 'rgba(255,120,70,0.75)' : 'rgba(255,236,180,0.7)');
        sun.addColorStop(1, 'rgba(255,220,160,0)');
        g.fillStyle = sun;
        g.fillRect(0, 0, W, H);
        for (let i = 0; i < 9; i++) {
            const x = r() * W, y = 8 + r() * 34, w = 40 + r() * 80;
            g.fillStyle = `rgba(255,235,215,${0.05 + r() * 0.07})`;
            for (let k = 0; k < 4; k++) { g.beginPath(); safeEllipse(g, x + (k - 1.5) * w * 0.24, y + (k % 2) * 3, w * 0.28, 4 + r() * 4, 0, 0, Math.PI * 2); g.fill(); }
        }
        const ridge = (col, base, amp, step, sharp) => {
            g.fillStyle = col;
            g.beginPath();
            g.moveTo(-10, H);
            let px = -10, py = base - r() * amp;
            g.lineTo(px, py);
            while (px < W + 20) {
                const nx = px + step * (0.6 + r() * 0.8), ny = base - r() * amp;
                if (sharp) g.lineTo(nx, ny); else g.quadraticCurveTo((px + nx) / 2, Math.min(py, ny) - amp * 0.25, nx, ny);
                px = nx; py = ny;
            }
            g.lineTo(W + 20, H);
            g.fill();
        };
        if (biome === 'Mountains') {
            for (const [col, n, hgt, snow] of [[P.far, 12, 54, '#cfdcef'], [P.mid, 9, 44, '#aebfd9']]) for (let i = 0; i < n; i++) {
                const x = (i + r()) * W / n, h = hgt * (0.6 + r() * 0.5), w = h * (0.8 + r() * 0.4);
                g.fillStyle = col; g.beginPath(); g.moveTo(x - w, horizon + 6); g.lineTo(x, horizon + 4 - h); g.lineTo(x + w, horizon + 6); g.fill();
                g.fillStyle = snow; g.beginPath(); g.moveTo(x, horizon + 4 - h); g.lineTo(x + w * 0.3, horizon + 4 - h * 0.7); g.lineTo(x + w * 0.1, horizon + 4 - h * 0.76); g.lineTo(x - w * 0.05, horizon + 4 - h * 0.62); g.lineTo(x - w * 0.27, horizon + 4 - h * 0.73); g.fill();
            }
        } else {
            ridge(P.far, horizon - 8, biome === 'Hills' ? 30 : 16, biome === 'Hills' ? 70 : 100, false);
            ridge(P.mid, horizon - 1, biome === 'Desert' ? 13 : 9, 90, false);
        }
        if (biome === 'Forest') {
            for (const [col, n, h0] of [[P.mid, 34, 52], [P.near, 20, 74]]) for (let i = 0; i < n; i++) {
                const x = (i + r()) * W / n, h = h0 * (0.7 + r() * 0.5), w = h * 0.24;
                g.fillStyle = col; g.fillRect(x - 1.6, horizon - 8, 3.2, 14);
                for (let k = 0; k < 4; k++) { const t = horizon - h + k * h * 0.2; g.beginPath(); g.moveTo(x, t); g.lineTo(x + w * (0.45 + k * 0.19), t + h * 0.32); g.lineTo(x - w * (0.45 + k * 0.19), t + h * 0.32); g.fill(); }
            }
        } else if (biome === 'Plains') {
            // Oakhaven on the horizon
            g.fillStyle = P.near;
            for (const x of [86, 104, 121, 560, 577]) { const h = 7 + r() * 4; g.fillRect(x, horizon - h, 13, h + 2); g.beginPath(); g.moveTo(x - 2, horizon - h); g.lineTo(x + 6.5, horizon - h - 7); g.lineTo(x + 15, horizon - h); g.fill(); }
            g.fillStyle = '#ffd873'; for (const x of [90, 108, 126, 565, 581]) g.fillRect(x, horizon - 5, 2, 2.4);
            g.fillStyle = P.near; for (let i = 0; i < 16; i++) { const x = r() * W, q = 4 + r() * 6; g.beginPath(); g.arc(x, horizon - 1, q, 0, Math.PI * 2); g.arc(x + q, horizon, q * 0.8, 0, Math.PI * 2); g.fill(); }
        } else if (biome === 'Desert') {
            g.fillStyle = P.near;
            for (const x of [60, 78, 96, 610, 632]) { const h = 14 + r() * 22; g.fillRect(x, horizon - h, 7, h + 3); g.fillRect(x - 1.5, horizon - h, 10, 3); }
            for (const x of [205, 480]) { g.fillRect(x, horizon - 20, 5, 22); g.fillRect(x - 7, horizon - 14, 4, 8); g.fillRect(x - 7, horizon - 8, 8, 3.4); g.fillRect(x + 8, horizon - 17, 4, 8); g.fillRect(x + 4, horizon - 11, 8, 3.4); }
        } else if (biome === 'Hills') {
            g.fillStyle = P.near;
            for (const x of [110, 590]) { g.fillRect(x, horizon - 34, 13, 36); g.fillRect(x - 2, horizon - 38, 17, 5); g.fillStyle = '#ffb04a'; g.fillRect(x + 5, horizon - 26, 3, 5); g.fillStyle = P.near; }
            for (let i = 0; i < 12; i++) { const x = r() * W, h = 5 + r() * 12; g.beginPath(); g.moveTo(x - h, horizon + 2); g.lineTo(x - h * 0.4, horizon - h); g.lineTo(x + h * 0.5, horizon - h * 0.7); g.lineTo(x + h, horizon + 2); g.fill(); }
        }
        const gr = g.createLinearGradient(0, horizon - 2, 0, H);
        gr.addColorStop(0, P.ground[0]);
        gr.addColorStop(1, P.ground[1]);
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(0, horizon + 1); for (let x = 0; x <= W; x += 24) g.lineTo(x, horizon + Math.sin(x * 0.021) * 2); g.lineTo(W, H); g.lineTo(0, H); g.fill();
        for (let i = 0; i < 190; i++) {
            const y = horizon + 3 + r() * r() * 40, x = r() * W, k = (y - horizon) / 42;
            if (biome === 'Desert' || biome === 'Mountains') { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.13)' : 'rgba(20,16,40,0.16)'; g.beginPath(); safeEllipse(g, x, y, 5 + k * 18, 0.8 + k * 1.6, 0, 0, Math.PI * 2); g.fill(); }
            else { g.strokeStyle = r() < 0.45 ? 'rgba(190,220,120,0.32)' : 'rgba(8,24,14,0.45)'; g.lineWidth = 0.8 + k * 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y - 3 - k * 6); g.stroke(); }
        }
        if (isBoss) { g.fillStyle = 'rgba(90,10,20,0.24)'; g.fillRect(0, 0, W, H); }
        // Keep the middle distance calm so fighters and damage numbers stand out
        g.fillStyle = 'rgba(12,16,34,0.20)';
        g.fillRect(0, 0, W, H);
        const v = g.createLinearGradient(0, 0, 0, H);
        v.addColorStop(0, 'rgba(8,10,24,0.45)'); v.addColorStop(0.35, 'rgba(8,10,24,0)'); v.addColorStop(1, 'rgba(8,10,24,0.42)');
        g.fillStyle = v;
        g.fillRect(0, 0, W, H);
    }
}

// Pictures for the town window: a view of the town and the Goodman's portrait
class TownArt {
    static vista(biome) {
        const c = document.createElement('canvas');
        c.width = 1440;
        c.height = 336;
        c.className = 'town-vista';
        const g = c.getContext('2d');
        g.scale(2.9, 2.9);
        const W = c.width / 2.9;
        BattleBackdrop.paint(g, biome, false, W, 116);
        const glow = g.createRadialGradient(W / 2, 82, 4, W / 2, 82, 120);
        glow.addColorStop(0, 'rgba(255,205,110,0.55)');
        glow.addColorStop(1, 'rgba(255,205,110,0)');
        g.fillStyle = glow;
        g.fillRect(0, 0, W, 116);
        // Road leading in from the foreground
        const road = ROAD_PALETTES[biome] || ROAD_PALETTES.Plains;
        g.fillStyle = road.edge; g.beginPath(); g.moveTo(W / 2 - 9, 94); g.quadraticCurveTo(W / 2 - 14, 104, W / 2 - 62, 117); g.lineTo(W / 2 + 26, 117); g.quadraticCurveTo(W / 2 + 12, 104, W / 2 + 9, 94); g.fill();
        g.fillStyle = road.mid; g.beginPath(); g.moveTo(W / 2 - 7, 94); g.quadraticCurveTo(W / 2 - 11, 104, W / 2 - 55, 117); g.lineTo(W / 2 + 20, 117); g.quadraticCurveTo(W / 2 + 9, 104, W / 2 + 7, 94); g.fill();
        const big = MapArt.town(biome, 6), k = 1.02;
        g.drawImage(big, W / 2 - (SPRITE_X + 32) * k, 101 - (SPRITE_Y + 58) * k, SPRITE_W * k, SPRITE_H * k);
        if (biome === 'Plains') {
            // Mill sails (they turn on the map, and rest here)
            g.translate(W / 2 + 21 * k, 101 - 54 * k);
            g.rotate(0.5);
            for (let i = 0; i < 4; i++) {
                g.rotate(Math.PI / 2);
                g.fillStyle = '#2a1a12'; g.fillRect(-1.3, 0, 2.6, 21); g.fillRect(0, 5, 7.4, 16.4);
                g.fillStyle = '#fbf0d6'; g.fillRect(1.2, 6, 5.2, 14.4);
                g.fillStyle = '#c9b48a'; g.fillRect(1.2, 10.4, 5.2, 0.9); g.fillRect(1.2, 15, 5.2, 0.9);
            }
        }
        return c;
    }

    static goodman(ctx, size, stare) {
        const { fill: F, line: N, oval: O } = CreatureKit;
        ctx.save();
        ctx.scale(size / 48, size / 48);
        const bg = ctx.createLinearGradient(0, 0, 0, 48);
        bg.addColorStop(0, '#e0a35c'); bg.addColorStop(1, '#4b5a35');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, 48, 48);
        O(ctx, 'rgba(255,240,190,0.6)', 38, 10, 7);
        SpriteFinish.render(ctx, 0, 0, 48, 52, (g) => {
            g.translate(24, 26);
            F(g, '#5d7a48', 'M-21 26C-20 14-10 11 0 11C10 11 20 14 21 26Z'); F(g, '#e6d9ba', 'M-6 11L6 11L3 26L-3 26Z'); N(g, '#6b4528', 3, 'M-11 13L-8 26M11 13L8 26');
            F(g, '#d9a077', 'M-11-6L-14-3L-11 3ZM11-6L14-3L11 3Z');
            F(g, '#e3ad83', 'M-11-9L11-9C12 4 8 12 0 13C-8 12-12 4-11-9Z');
            F(g, '#eceae2', 'M-11-1C-10 2-5 3-3 1Q0-0.5 3 1C5 3 10 2 11-1C13 9 8 19 0 21C-8 19-13 9-11-1Z'); F(g, '#c9c5b8', 'M11-1C13 9 8 19 0 21C5 15 8 8 7 2Z'); N(g, '#b3ae9f', 0.9, 'M-6 8L-4 14M-1 9L0 16M5 8L3 14');
            F(g, '#c98a66', 'M-2-5L-3 0Q0 2.4 3 0L2-5Z');
            if (stare) { O(g, '#fff', -5, -4.6, 2.3, 2.3); O(g, '#fff', 5, -4.6, 2.3, 2.3); O(g, '#24160e', -5, -4.6, 1.1); O(g, '#24160e', 5, -4.6, 1.1); N(g, '#d9d5c8', 1.7, 'M-8-8L-3-8.4M8-8L3-8.4'); N(g, '#6e4033', 1.2, 'M-2.4 4.4L2.4 4.4'); }
            else { N(g, '#24160e', 1.4, 'M-7-4.4Q-5-6.4-3-4.4M3-4.4Q5-6.4 7-4.4'); N(g, '#d9d5c8', 1.7, 'M-8-7.6Q-5-9.6-3-7.8M8-7.6Q5-9.6 3-7.8'); F(g, '#7d3a30', 'M-3.4 3.6Q0 7.4 3.4 3.6Z'); O(g, 'rgba(210,90,60,0.35)', -7, -0.6, 2.4, 1.6); O(g, 'rgba(210,90,60,0.35)', 7, -0.6, 2.4, 1.6); }
            F(g, '#c9962f', 'M-22-8Q0-16 22-8Q16-5 0-7Q-16-5-22-8Z'); F(g, '#e6bd5a', 'M-11-11C-11-24 11-24 11-11Q0-14-11-11Z'); F(g, '#a33a2c', 'M-11.4-12.6Q0-16 11.4-12.6L11.2-9.6Q0-13-11.2-9.6Z'); N(g, '#a87420', 0.8, 'M-6-19L-7-14M0-20.6L0-15.4M6-19L7-14M-16-8.6L-12-8M16-8.6L12-8');
        });
        ctx.restore();
    }
}

class MonsterSpriteRenderer {
    static drawMonster(ctx, mob, width = 120, height = 120, animTick = 0, reuse = false) {
        if (!ctx) return;
        if (ctx.save) ctx.save();

        // Freeze enemy animation tick immediately when the enemy dies (currentHp <= 0)
        const isDead = !!(mob && ((typeof mob.isAlive === 'function' && !mob.isAlive()) || (typeof mob.currentHp === 'number' && mob.currentHp <= 0)));
        if (mob) {
            if (!isDead) {
                mob._lastAliveAnimTick = animTick;
            } else {
                animTick = (mob._lastAliveAnimTick !== undefined) ? mob._lastAliveAnimTick : 0;
            }
        }

        const cx = width / 2;
        const cy = height / 2;
        const name = (mob && mob.name) ? mob.name : '';
        const isBoss = (mob && mob.isBoss) || name.includes('Dragon');

        SpriteFinish.groundShadow(ctx, cx, height - 14, 48, 10, 0.62);
        if (isBoss) {
            SpriteFinish.aura(ctx, cx, cy, 62 + Math.sin(animTick * 0.08) * 4, '255,66,56', 0.42);
        } else if (mob && mob.isSpecial) {
            SpriteFinish.aura(ctx, cx, cy, 56 + Math.sin(animTick * 0.1) * 4, '255,200,60', 0.38);
        }

        SpriteFinish.render(ctx, cx - 110, 0, 220, height, (g) => MonsterSpriteRenderer.paintMonster(g, mob, width, height, animTick), reuse ? { key: 'mob', tick: animTick, subject: mob } : null);
        if (ctx.restore) ctx.restore();
    }

    static paintMonster(ctx, mob, width, height, animTick) {
        const cx = width / 2;
        const cy = height / 2;
        const name = (mob && mob.name) ? mob.name : '';
        const id = (mob && mob.id) ? mob.id : '';
        ctx.save();
        if (mob && (mob.isForsakenHero || id === 'forsaken_hero')) {
            MonsterSpriteRenderer.drawForsakenHero(ctx, mob, width, height, animTick);
        } else if (name.includes('Dragon') || id === 'ancient_dragon') {
            MonsterSpriteRenderer.drawTheAncientDragon(ctx, cx, cy, animTick);
        } else if (name === 'Slime' || id === 'slime') {
            MonsterSpriteRenderer.drawFieldSlime(ctx, cx, cy, animTick);
        } else if (name === 'Boar' || id === 'boar') {
            MonsterSpriteRenderer.drawWildBoar(ctx, cx, cy, animTick);
        } else if (name === 'Alpha Wolf' || id === 'alpha_wolf') {
            MonsterSpriteRenderer.drawAlphaWolf(ctx, cx, cy, animTick, true);
        } else if (name === 'Wolf' || id === 'wolf') {
            MonsterSpriteRenderer.drawAlphaWolf(ctx, cx, cy, animTick, false);
        } else if (name === 'Treasure Goblin' || id === 'treasure_goblin') {
            MonsterSpriteRenderer.drawTreasureGoblin(ctx, cx, cy, animTick);
        } else if (name === 'Goblin' || id === 'goblin') {
            MonsterSpriteRenderer.drawForestGoblin(ctx, cx, cy, animTick);
        } else if (name === 'Skeleton' || id === 'skeleton') {
            MonsterSpriteRenderer.drawSkeleton(ctx, cx, cy, animTick);
        } else if (name === 'Giant Spider' || id === 'giant_spider') {
            MonsterSpriteRenderer.drawGiantSpider(ctx, cx, cy, animTick);
        } else if (name.includes('Treant') || id === 'treant') {
            MonsterSpriteRenderer.drawTreantSapling(ctx, cx, cy, animTick);
        } else if (name === 'Witch' || id === 'witch') {
            MonsterSpriteRenderer.drawForestWitch(ctx, cx, cy, animTick);
        } else if (name === 'Pixie' || id === 'pixie') {
            MonsterSpriteRenderer.drawForestPixie(ctx, cx, cy, animTick);
        } else if (name === 'Druid' || id === 'druid') {
            MonsterSpriteRenderer.drawElderDruid(ctx, cx, cy, animTick);
        } else if (name === 'Shadow Stalker') {
            MonsterSpriteRenderer.drawShadowStalker(ctx, cx, cy, animTick);
        } else if (name.includes('Beatle') || name.includes('Beetle') || id === 'fire_beatle') {
            MonsterSpriteRenderer.drawFireBeatle(ctx, cx, cy, animTick);
        } else if (name.includes('Sand Worm') || id === 'sand_worm') {
            MonsterSpriteRenderer.drawSandWorm(ctx, cx, cy, animTick);
        } else if (name.includes('Scorpion') || id === 'giant_scorpion') {
            MonsterSpriteRenderer.drawSandScorpion(ctx, cx, cy, animTick);
        } else if (name.includes('Djinn') || id === 'djinn') {
            MonsterSpriteRenderer.drawDesertDjinn(ctx, cx, cy, animTick);
        } else if (name.includes('Raider') || id === 'raider') {
            MonsterSpriteRenderer.drawDuneRaider(ctx, cx, cy, animTick);
        } else if (name.includes('Mummy') || id === 'mummy') {
            MonsterSpriteRenderer.drawMummyChampion(ctx, cx, cy, animTick);
        } else if (name.includes('Griffin') || id === 'griffin') {
            MonsterSpriteRenderer.drawRoyalGriffin(ctx, cx, cy, animTick);
        } else if (name.includes('Harpy') || name.includes('Harpee') || id === 'harpee') {
            MonsterSpriteRenderer.drawHillHarpy(ctx, cx, cy, animTick);
        } else if (name.includes('Elemental') || id === 'elemental') {
            MonsterSpriteRenderer.drawElementalSpirit(ctx, cx, cy, animTick, mob);
        } else if (name === 'Stone Golem' || id === 'stone_golem') {
            MonsterSpriteRenderer.drawStoneGolem(ctx, cx, cy, animTick);
        } else if (name === 'Cyclops' || id === 'cyclops') {
            MonsterSpriteRenderer.drawCyclopsBoss(ctx, cx, cy, animTick);
        } else if (name === 'Troll' || id === 'troll') {
            MonsterSpriteRenderer.drawHillTroll(ctx, cx, cy, animTick);
        } else if (name === 'Giant' || id === 'giant') {
            MonsterSpriteRenderer.drawBlueGiant(ctx, cx, cy, animTick);
        } else if (name === 'Titan' || id === 'titan') {
            MonsterSpriteRenderer.drawTitanColossus(ctx, cx, cy, animTick);
        } else if (id === 'ogre' || name === 'Ogre' || name === 'Hill Giant') {
            MonsterSpriteRenderer.drawHillGiant(ctx, cx, cy, animTick);
        } else if (name === 'Mountain Drake') {
            MonsterSpriteRenderer.drawMountainDrake(ctx, cx, cy, animTick);
        } else if (name.includes('Wyvern') || id === 'wyvern') {
            MonsterSpriteRenderer.drawFrostWyvern(ctx, cx, cy, animTick);
        } else if (name.includes('Behemoth') || id === 'behemoth') {
            MonsterSpriteRenderer.drawInfernalBehemoth(ctx, cx, cy, animTick);
        } else {
            MonsterSpriteRenderer.drawFieldSlime(ctx, cx, cy, animTick);
        }

        if (ctx.restore) ctx.restore();
    }

    // Wolf & Alpha Wolf - lean silver hunter / scarred black pack leader with crimson eyes
    static drawAlphaWolf(ctx, cx, cy, animTick, isAlpha = false) {
        const { fill: F, line: N, oval: O } = CreatureKit;
        const breathe = Math.sin(animTick * 0.09), c = isAlpha
            ? { far: '#141b22', dark: '#232d36', body: '#38454f', light: '#586975', fur: '#7e909c', eye: '#ff4a3d' }
            : { far: '#36454e', dark: '#50626d', body: '#738893', light: '#9db0b9', fur: '#cfdade', eye: '#ffb928' };
        ctx.save();
        ctx.translate(cx + 2, cy + (isAlpha ? 0 : 3));
        if (isAlpha) ctx.scale(1.12, 1.06);
        ctx.save();
        ctx.translate(30, 0); ctx.rotate(Math.sin(animTick * 0.12) * 0.09);
        F(ctx, c.dark, 'M-6-7C8-14 21-10 26 4L22 3L24 13L17 9L15 18C10 10 2 8-6 7Z');
        F(ctx, c.light, 'M4-7C13-10 20-6 24 3C16-1 10-2 4-2Z');
        ctx.restore();
        F(ctx, c.far, 'M-12 8L-20 25L-19 36L-26 40L-13 40L-12 26L-2 12ZM18 8L31 22L26 36L20 40L32 40L38 22L32 2Z');
        ctx.save();
        ctx.translate(0, breathe * 0.7);
        F(ctx, c.body, 'M-20-12C-8-19 8-15 22-14C37-13 42-2 39 9C35 18 22 14 12 12C2 17-10 21-20 14Z');
        F(ctx, c.dark, 'M-14-14L-8-20L-3-16L4-20L9-15L17-18L22-14L30-15L33-10C20-9 0-7-14-8Z');
        F(ctx, c.light, 'M-16 13C-6 18 4 15 13 12C6 7-8 7-16 13Z');
        ctx.restore();
        F(ctx, c.body, 'M20-6C38-8 42 8 34 17L37 27L31 37L31 40L20 40L25 35L29 27L18 15Z');
        F(ctx, c.body, 'M-22 6L-7 8L-9 24L-10 36L-10 40L-22 40L-17 35L-18 24Z');
        F(ctx, c.light, 'M22-3C29-6 35-1 34 6C29 8 24 4 22-3Z');
        N(ctx, c.fur, 1, 'M-20 39L-20 37M-16 39L-16 37M22 39L22 37M26 39L26 37');
        ctx.save();
        ctx.translate(0, breathe);
        F(ctx, c.dark, 'M-24-21L-26-37L-14-23Z');
        F(ctx, c.light, 'M-8-22L-2-10L-7-6L-3 3L-9 5L-9 14L-16 11L-20 18L-25 9L-32 6L-30-12Z');
        F(ctx, c.fur, 'M-14-8L-10 1L-15 0L-14 9L-20 6L-23 11L-28 2L-28-6Z');
        F(ctx, '#3a0d10', 'M-42-5L-41 1L-24 1L-20-8Z');
        F(ctx, c.body, 'M-9-20L-18-27L-30-20L-46-13L-48-7L-40-5L-25-3L-13-7Z');
        F(ctx, c.dark, 'M-9-20L-18-27L-30-20L-46-13L-34-14L-20-16Z');
        F(ctx, c.light, 'M-41-1L-43 3L-29 6L-19 1L-21-3Z');
        F(ctx, '#fff8ea', 'M-45-6L-43 0L-41-5ZM-37-5L-36-1L-34-4.6ZM-31-4L-30-1L-28-3.6ZM-41 1L-39.5-4L-37.6 1.4Z');
        F(ctx, c.body, 'M-19-23L-13-41L-6-19Z'); F(ctx, '#6b4a4d', 'M-16-24L-13-35L-9-21Z');
        O(ctx, '#0d0f14', -47, -11, 2.4, 2);
        if (isAlpha) { N(ctx, '#c08a86', 1.1, 'M-31-22L-24-9M-28-23L-22-12M10-10L20 0M15-11L24-1'); }
        CreatureKit.glowing(ctx, c.eye, isAlpha ? 8 : 4, () => F(ctx, c.eye, 'M-33-14L-24-17L-26-12Z'));
        O(ctx, '#160a0a', -28, -14.2, 0.9, 1.5);
        ctx.restore();
        ctx.restore();
    }

    // Wild Boar - hump-backed russet charger
    static drawWildBoar(ctx, cx, cy, animTick) {
        const { fill: F, line: N, oval: O } = CreatureKit;
        ctx.save();
        ctx.translate(cx + 4, cy + 1);
        const b = Math.sin(animTick * 0.1), snort = Math.max(0, Math.sin(animTick * 0.05));
        F(ctx, '#2c1b16', 'M-16 16L-17 38L-23 41L-10 41L-8 18ZM16 16L22 38L17 41L30 41L30 14Z');
        N(ctx, '#4a3028', 3, 'M36-2C44-4 46 4 41 6C38 8 40 11 44 11');
        F(ctx, '#74503f', `M-30 0C-28-19-10-${28 + b}  8-23C28-19 40-6 38 10C36 23 20 25 2 25C-18 27-30 15-30 0Z`);
        F(ctx, '#553728', 'M-20 20C-4 27 20 26 32 18C38 12 38 4 37 0C32 13 10 19-20 20Z');
        F(ctx, '#936a53', 'M-6-20C8-23 22-18 28-10C16-13 4-13-6-12Z');
        F(ctx, '#2a1713', 'M-26-10L-24-26L-17-18L-13-33L-6-22L-1-36L5-23L12-33L16-20L24-26L24-15C10-22-8-20-26-10Z');
        F(ctx, '#452b21', 'M-26 14L-24 28L-27 38L-32 41L-17 41L-15 28L-10 16ZM6 18L10 30L8 38L3 41L18 41L21 28L24 12Z');
        F(ctx, '#1c110e', 'M-29 37L-32 41L-17 41L-17 37ZM7 37L3 41L18 41L18 37Z');
        F(ctx, '#7d5745', 'M-12-15C-28-18-36-6-47 0L-50 11L-42 15C-34 21-20 22-12 13Z');
        F(ctx, '#5c3e31', 'M-42 15C-34 21-20 22-12 13L-14 5C-22 13-34 13-46 10Z');
        N(ctx, '#5c3e31', 1.2, 'M-22-6L-14-9M-24-2L-15-3M-23 3L-14 3');
        O(ctx, '#c79a86', -49, 5.5, 4, 6.4, 0.15); O(ctx, '#3a201b', -50, 3, 1.1, 1.9); O(ctx, '#3a201b', -49.4, 8.4, 1.1, 1.9);
        F(ctx, '#fff3d0', 'M-41 13C-49 10-50-1-46-9C-44-2-41 3-34 7ZM-33 15C-39 12-40 4-37-2C-35 4-32 8-28 10Z');
        F(ctx, '#4a2f26', 'M-20-13L-19-29L-7-14Z'); F(ctx, '#a06d62', 'M-17-15L-17-24L-11-15Z');
        N(ctx, '#2a1713', 2.4, 'M-35-9L-25-7');
        CreatureKit.glowing(ctx, '#ff3b2f', 4, () => O(ctx, '#ff4a3a', -29, -4.4, 2.6, 2.2)); O(ctx, '#1a0605', -29.6, -4.2, 1);
        if (snort > 0.35) for (let i = 0; i < 3; i++) O(ctx, `rgba(235,235,240,${0.32 * snort})`, -55 - i * 4 - snort * 3, 8 + i * 1.5, 2.4 + i);
        ctx.restore();
    }

    static drawTreasureGoblin(ctx, cx, cy, animTick) {
        const { fill: F, line: N, oval: O } = CreatureKit;
        const hop = Math.abs(Math.sin(animTick * 0.1)) * 2;
        ctx.save();
        ctx.translate(cx + 15, cy - hop);
        F(ctx, '#8a4b1f', 'M-10-16C-24-2-22 26-4 32C14 36 30 24 27 6C25-6 16-14 8-18Z');
        F(ctx, '#b06a30', 'M-8-14C-18-2-16 14-6 20C4 12 6-6 4-17Z');
        N(ctx, '#5c2f12', 1.6, 'M10-10C18 0 20 14 14 28M-14 6C-10 16-8 22-4 28');
        N(ctx, '#e8c46a', 2.4, 'M-11-14Q0-9 11-15');
        for (const [x, y, q] of [[-7, -20, 4], [0, -23, 4.6], [7, -20, 4.2], [12, -17, 3], [-2, -17, 3.6]]) { O(ctx, '#a86b10', x, y + 0.8, q); O(ctx, '#ffce3f', x, y, q); O(ctx, '#fff0a8', x - q * 0.3, y - q * 0.35, q * 0.35); }
        F(ctx, '#e0455a', 'M4-29L9-25L5-19L0-25Z'); F(ctx, '#ff9aa6', 'M4-29L5-24L0-25Z');
        for (let i = 0; i < 4; i++) {
            const t = (animTick * 0.02 + i * 0.25) % 1, a = Math.sin(t * Math.PI);
            F(ctx, `rgba(255,240,170,${a})`, ['M-14-26L-13-22L-9-21L-13-20L-14-16L-15-20L-19-21L-15-22Z', 'M24-22L25-19L28-18L25-17L24-14L23-17L20-18L23-19Z', 'M30 4L31 7L34 8L31 9L30 12L29 9L26 8L29 7Z', 'M12-32L13-29L16-28L13-27L12-24L11-27L8-28L11-29Z'][i]);
        }
        ctx.restore();
        MonsterSpriteRenderer.drawForestGoblin(ctx, cx - 8, cy, animTick);
    }

    // Forest Goblin - hunched, big-eared, all grin and cleaver
    static drawForestGoblin(ctx, cx, cy, animTick) {
        const { fill: F, line: N, oval: O, limb: M } = CreatureKit;
        const bob = Math.sin(animTick * 0.13) * 1.4, twitch = Math.sin(animTick * 0.07) * 1.5;
        ctx.save();
        ctx.translate(cx, cy + 1);
        F(ctx, '#58802f', 'M-13 16C-22 24-19 31-17 37L-27 41L-8 41L-8 30L-2 20ZM11 16C20 24 17 31 15 37L25 41L6 41L6 30L0 20Z');
        F(ctx, '#4c3323', 'M-20 32L-18 41L-27 41ZM-20 31L-7 32L-8 36L-19 35ZM18 31L5 32L6 36L17 35Z');
        ctx.translate(0, bob);
        M(ctx, '#58802f', [[-14, 3, 5], [-25, 11, 4], [-22, 20, 3.4]]);
        N(ctx, '#e8dfb8', 1.4, 'M-25 22L-26 26M-22 23L-22 27M-19 22L-18 26');
        F(ctx, '#7ba33f', 'M-16-3C-20 8-16 20-13 24L13 24C17 14 17 4 13-3Z');
        F(ctx, '#5b3b29', 'M-15-3L-4 0L-3 22L-14 23C-18 12-18 4-15-3ZM13-3L4 0L3 22L13 23C17 12 16 4 13-3Z');
        N(ctx, '#d9b98a', 1.1, 'M-5 5L4 7M-4 11L4 12M-4 16L4 17');
        F(ctx, '#33211a', 'M-15 18L14 18L13 25L6 24L3 30L-2 25L-7 29L-9 24L-14 25Z'); O(ctx, '#e0a922', 0, 21, 2.6);
        F(ctx, '#7ba33f', `M-13-17L-41-${25 + twitch}L-32-13L-14-7ZM11-17L39-${25 - twitch}L30-13L12-7Z`);
        F(ctx, '#b77a5b', 'M-15-15L-34-21L-28-13L-15-10ZM13-15L32-21L26-13L13-10Z');
        N(ctx, '#ffd24a', 1.8, 'M-33-14A3.2 3.2 0 1 0-29-13');
        F(ctx, '#8fbd4a', 'M-17-17C-17-34 15-34 15-17C15-6 7 1-1 3C-9 1-17-6-17-17Z');
        F(ctx, '#6d9a38', 'M15-17C15-6 7 1-1 3C-5 2-9 0-12-4C2-4 10-14 8-28C13-26 15-22 15-17Z');
        F(ctx, '#2c0f12', 'M-12-7Q-1-2 10-8Q8 0-1 0Q-9 0-12-7Z');
        F(ctx, '#fff6dc', 'M-10-6.4L-8-2.4L-6-5ZM-3-4.4L-1-1L1-4.4ZM5-5.4L7-2.6L8.4-7ZM-6 0L-4.4-3.6L-3 0ZM3-0.4L4.6-3.8L6-1Z');
        F(ctx, '#a5cf5c', 'M-3-18L-7-8Q-1-5 4-9L1-18Z'); O(ctx, '#4d7026', -4.4, -8.4, 1.1, 0.8); O(ctx, '#4d7026', 1.4, -8.8, 1.1, 0.8);
        F(ctx, '#ffe34d', 'M-13-20L-5-16L-7-13L-12-14ZM11-20L3-16L5-13L10-14Z'); O(ctx, '#1b1205', -8, -15.4, 1.2, 1.7); O(ctx, '#1b1205', 6, -15.4, 1.2, 1.7);
        N(ctx, '#4d7026', 2, 'M-14-22L-5-18M12-22L3-18');
        ctx.save();
        ctx.translate(13, 3); ctx.rotate(Math.sin(animTick * 0.08) * 0.07);
        F(ctx, '#6b4528', 'M9 8L13 9L18-9L14-10Z');
        F(ctx, '#b9c6cf', 'M12-9L20-7L29-9L31-34L15-29Z'); F(ctx, '#e9f1f5', 'M27-9L29-9L31-34L28-33Z'); F(ctx, '#7f909b', 'M12-9L15-29L18-30L16-8Z');
        N(ctx, '#7a3a2a', 1.6, 'M21-14L23-20M25-12L26-18'); O(ctx, '#46545d', 19, -26, 1.5);
        M(ctx, '#7ba33f', [[0, 0, 5], [10, 7, 4], [14, 1, 4]]);
        ctx.restore();
        ctx.restore();
    }

    // Giant Scorpion - glossy amber plates, open claws, dripping sting
    static drawSandScorpion(ctx, cx, cy, animTick) {
        const { fill: F, line: N, oval: O, limb: M } = CreatureKit;
        const w = Math.sin(animTick * 0.11), snap = Math.max(0, Math.sin(animTick * 0.09)) * 0.22;
        ctx.save();
        ctx.translate(cx, cy + 14);
        const seg = [[0, -8, 9], [12, -17, 8], [20, -28, 7.2], [21, -40, 6.4], [14, -50 + w, 5.6], [4 + w, -55 + w, 4.8]];
        for (let i = 0; i < seg.length; i++) { const [x, y, q] = seg[i]; O(ctx, '#8a4308', x, y, q + 1.1); O(ctx, '#d97c17', x, y, q); O(ctx, '#f8b04a', x - q * 0.28, y - q * 0.32, q * 0.42); }
        ctx.save(); ctx.translate(-3 + w, -55 + w);
        F(ctx, '#8f1d1d', 'M4-5C-5-8-12-2-13 8C-8 3-3 5 3 4Z'); F(ctx, '#d34a3a', 'M3-4C-4-6-8-2-10 3C-5 0 0 0 3-1Z');
        const drip = (animTick * 0.02) % 1;
        CreatureKit.glowing(ctx, '#3dff8a', 6, () => O(ctx, `rgba(80,255,150,${1 - drip * 0.7})`, -13, 9 + drip * 14, 2, 2.6));
        ctx.restore();
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
            const k = Math.sin(animTick * 0.12 + i * 1.6 + s) * 1.3, x = s * 13, y = -4 + i * 5;
            N(ctx, '#7a3a08', 4.4, `M${x} ${y}L${s * (27 + i * 2)} ${y - 7 + k}L${s * (37 + i * 1.5)} ${y + 13}`);
            N(ctx, '#c86e14', 2.4, `M${x} ${y}L${s * (27 + i * 2)} ${y - 7 + k}L${s * (37 + i * 1.5)} ${y + 13}`);
        }
        F(ctx, '#7f3c07', 'M-19 0C-19-14 19-14 19 0C20 13 10 22 0 22C-10 22-20 13-19 0Z');
        for (const [y, rx, ry, col] of [[-3, 17, 8, '#e08a1e'], [3, 16.4, 7, '#ee9a2a'], [9, 14, 6.4, '#e08a1e'], [14.4, 10.6, 5.6, '#f5ab42']]) { O(ctx, '#7f3c07', 0, y + 1.6, rx, ry); O(ctx, col, 0, y, rx, ry); O(ctx, 'rgba(255,226,150,0.55)', -rx * 0.35, y - ry * 0.4, rx * 0.4, ry * 0.26); }
        for (const s of [-1, 1]) {
            M(ctx, '#a8570d', [[s * 12, 12, 4], [s * 27, 14, 3.6], [s * 34, 2, 4]]);
            ctx.save(); ctx.translate(s * 35, -3); ctx.scale(s, 1); ctx.rotate(-0.35);
            O(ctx, '#d97c17', 0, 0, 9, 7.4); O(ctx, '#f8b04a', -2, -3, 4, 2.2);
            ctx.save(); ctx.rotate(-snap); F(ctx, '#e8851a', 'M2-6C13-13 18-10 21-1C14-5 9-3 5-1Z'); ctx.restore();
            ctx.save(); ctx.rotate(snap); F(ctx, '#b35c0c', 'M3 5C12 10 18 7 20 1C14 2 9 1 5 0Z'); ctx.restore();
            ctx.restore();
        }
        for (const x of [-5, -1.8, 1.8, 5]) { O(ctx, '#1a0a05', x, 17.4, 1.7); O(ctx, '#ff5b3a', x - 0.3, 17, 0.7); }
        F(ctx, '#7f3c07', 'M-5 20L-2 26L-1 20ZM5 20L2 26L1 20Z');
        ctx.restore();
    }

    // Dune Raider - crimson turban, veiled face, twin scimitars
    static drawDuneRaider(ctx, cx, cy, animTick) {
        const { fill: F, line: N, oval: O, limb: M } = CreatureKit;
        const bob = Math.sin(animTick * 0.12) * 1.3, wind = Math.sin(animTick * 0.09) * 3;
        ctx.save();
        ctx.translate(cx, cy);
        F(ctx, '#8a6a43', 'M-12 14C-19 24-17 32-15 36L-6 36L-2 20L2 20L6 36L15 36C17 32 19 24 12 14Z');
        F(ctx, '#3e2920', 'M-16 34L-5 34L-5 42L-20 42Q-20 39-16 38ZM16 34L5 34L5 42L20 42Q20 39 16 38Z');
        ctx.translate(0, bob);
        F(ctx, '#8f1f22', `M10-12C22-6 ${26 + wind} 8 ${23 + wind} 26L${15 + wind} 20L10 26Z`);
        const blade = (s) => {
            ctx.save(); ctx.scale(s, 1); ctx.translate(26, 6); ctx.rotate(0.12 + Math.sin(animTick * 0.1 + s) * 0.05);
            F(ctx, '#dfe8ed', 'M-2-4C4-18 8-30-2-44C14-34 17-16 4-3Z'); F(ctx, '#8fa1ad', 'M-2-4C4-18 8-30-2-44C9-30 9-16 1-3.4Z');
            F(ctx, '#e0a922', 'M-7-4L8-1L7 2L-8-1Z'); F(ctx, '#4a2c1a', 'M-2 0L3 1L1 9L-4 8Z'); O(ctx, '#e0a922', -1.4, 9.4, 2.2);
            ctx.restore();
        };
        blade(-1); blade(1);
        M(ctx, '#c9bba4', [[-14, -4, 6], [-24, 3, 5], [-26, 9, 4]]); M(ctx, '#e3d8c4', [[14, -4, 6], [24, 3, 5], [26, 9, 4]]);
        O(ctx, '#b57d4f', -26, 9.6, 3.8); O(ctx, '#b57d4f', 26, 9.6, 3.8);
        F(ctx, '#e8dfcd', 'M-17-7C-10-12 10-12 17-7L15 14L21 31L10 27L4 32L0 27L-5 32L-10 27L-21 31L-15 14Z');
        F(ctx, '#bfb299', 'M17-7L15 14L21 31L10 27L6 14L8-10C12-10 15-9 17-7Z');
        N(ctx, '#6b4528', 3.4, 'M-13-8L11 14M13-8L-11 14'); O(ctx, '#e0a922', 0, 3, 3);
        F(ctx, '#a83036', 'M-16 11L16 11L15 17L-15 17Z'); F(ctx, '#7c1f26', 'M-9 16L-5 16L-7 31L-14 28Z');
        F(ctx, '#c58a5a', 'M-12-26L12-26L12-14L-12-14Z');
        F(ctx, '#3a2620', 'M-13-19Q0-16 13-19L12-8Q0 0-12-8Z'); F(ctx, '#543a30', 'M-13-19Q0-16 4-18L2-5Q-8-4-12-8Z');
        F(ctx, '#fff3df', 'M-9-23L-3-21L-4-19.6L-8-20ZM9-23L3-21L4-19.6L8-20Z'); O(ctx, '#20130c', -5.4, -20.8, 1.2, 1.4); O(ctx, '#20130c', 5.4, -20.8, 1.2, 1.4);
        N(ctx, '#20130c', 1.8, 'M-11-25L-3-22.6M11-25L3-22.6');
        F(ctx, '#b52a2e', 'M-16-25C-19-41-6-46 1-45C13-45 19-36 16-25Q0-31-16-25Z');
        F(ctx, '#dc4a46', 'M-16-26C-12-36 2-40 14-36C17-33 17-29 16-25Q0-31-16-26Z'); N(ctx, '#8a1d22', 1.4, 'M-14-30Q0-39 14-32M-9-38Q2-42 11-39');
        F(ctx, '#e0a922', 'M0-38L4-34L0-29L-4-34Z'); O(ctx, '#48c6d8', 0, -33.6, 1.9);
        ctx.restore();
    }

    // Harpy - feathered wings with long primaries, hooked beak and grasping talons
    static drawHillHarpy(ctx, cx, cy, animTick) {
        const { fill: F, line: N, oval: O } = CreatureKit;
        const flap = Math.sin(animTick * 0.14), hover = Math.sin(animTick * 0.14 + 1) * 2;
        ctx.save();
        ctx.translate(cx, cy);
        F(ctx, '#3c4a52', 'M-27 42L-20 33L-6 31L10 32L22 35L28 42Z'); F(ctx, '#6d7d85', 'M-20 33L-6 31L10 32L4 36L-14 37Z');
        ctx.translate(0, hover - 1);
        for (const s of [-1, 1]) {
            ctx.save(); ctx.scale(s, 1); ctx.translate(9, -4); ctx.rotate(-flap * 0.2 - 0.05);
            const tips = [[50, -34], [54, -24], [54, -13], [50, -2], [43, 7], [34, 13], [24, 16]];
            tips.forEach(([x, y], i) => { ctx.fillStyle = i % 2 ? '#3d1560' : '#54207f'; ctx.beginPath(); ctx.moveTo(4, -4); ctx.quadraticCurveTo(x * 0.62, y - 9, x, y); ctx.quadraticCurveTo(x * 0.6, y + 7, 2, 8); ctx.fill(); });
            [[34, -24], [38, -16], [36, -7], [29, 1], [20, 7]].forEach(([x, y]) => { ctx.fillStyle = '#8a3fbe'; ctx.beginPath(); ctx.moveTo(2, -5); ctx.quadraticCurveTo(x * 0.6, y - 7, x, y); ctx.quadraticCurveTo(x * 0.55, y + 6, 2, 6); ctx.fill(); });
            N(ctx, '#b77be0', 3.4, 'M0-3Q16-18 34-26');
            ctx.restore();
        }
        F(ctx, '#54207f', 'M-8 16L-12 36L-4 30L0 38L4 30L12 36L8 16Z');
        for (const s of [-1, 1]) { ctx.save(); ctx.scale(s, 1); F(ctx, '#7a34ac', 'M2 12C12 12 14 20 9 27L4 26Z'); N(ctx, '#e8a020', 3, 'M7 25L8 34'); N(ctx, '#e8a020', 2.2, 'M8 34L3 38M8 34L9 39M8 34L14 38'); N(ctx, '#2a1a08', 1.3, 'M3 38L2 40M9 39L9 41M14 38L15 40'); ctx.restore(); }
        F(ctx, '#8a3fbe', 'M-13-8C-17 6-12 20 0 23C12 20 17 6 13-8Z');
        F(ctx, '#e6cdf2', 'M-7-7C-9 5-6 14 0 17C6 14 9 5 7-7Z'); N(ctx, '#b48ccb', 1.2, 'M-5-1L-2 2L0-1L2 2L5-1M-5 5L-2 8L0 5L2 8L5 5M-3 11L0 14L3 11');
        F(ctx, '#d58ae8', 'M-12-20L-22-36L-11-32L-10-46L-1-35L5-48L8-33L20-40L13-20Z'); F(ctx, '#a04fc4', 'M-9-24L-15-33L-7-30L-5-40L0-31L4-41L6-30L14-35L10-22Z');
        F(ctx, '#ecd0f5', 'M-12-20C-12-32 12-32 12-20C12-11 6-6 0-5C-6-6-12-11-12-20Z');
        F(ctx, '#c79ad8', 'M12-20C12-11 6-6 0-5L3-14L6-29C10-27 12-24 12-20Z');
        F(ctx, '#f2ab1f', 'M-4-18L4-18L3-10L0-3L-2-9Z'); F(ctx, '#b87510', 'M-3-11L3-11L0-3Z');
        F(ctx, '#ffe34d', 'M-11-23L-3-19L-5-16L-10-18ZM11-23L3-19L5-16L10-18Z'); O(ctx, '#1b0a24', -6.6, -18.8, 1.2, 1.7); O(ctx, '#1b0a24', 6.6, -18.8, 1.2, 1.7);
        N(ctx, '#5c2380', 2, 'M-12-25L-3-21M12-25L3-21');
        ctx.restore();
    }

    // Stone Golem - stacked, mossy, cracked rock held together by runes
    static drawStoneGolem(ctx, cx, cy, animTick) {
        const { fill: F, line: N, oval: O } = CreatureKit;
        const p = Math.sin(animTick * 0.09), rune = '#4df0ff';
        ctx.save();
        ctx.translate(cx, cy + 1);
        const rock = (body, lit, dark) => { F(ctx, '#66757c', body); F(ctx, '#93a3a8', lit); F(ctx, '#414e55', dark); };
        rock('M-26 18L-8 17L-6 32L-8 42L-30 42L-29 30Z', 'M-26 18L-14 17L-18 26L-28 28Z', 'M-8 17L-6 32L-8 42L-15 42L-13 28Z');
        rock('M26 18L8 17L6 32L8 42L30 42L29 30Z', 'M8 17L18 17L14 26L7 28Z', 'M26 18L29 30L30 42L21 42L22 28Z');
        ctx.save(); ctx.translate(0, p * 0.8);
        for (const s of [-1, 1]) {
            ctx.save(); ctx.translate(0, p * s * 1.2);
            if (s < 0) { rock('M-47-11L-36-20L-25-14L-26 0L-37 5L-46 0Z', 'M-47-11L-36-20L-28-15L-38-9Z', 'M-26 0L-37 5L-46 0L-36-3Z'); rock('M-54 9L-46 0L-33 2L-28 12L-32 26L-46 28L-55 20Z', 'M-54 9L-46 0L-36 2L-44 10Z', 'M-28 12L-32 26L-46 28L-39 17Z'); }
            else { rock('M47-11L36-20L25-14L26 0L37 5L46 0Z', 'M25-14L36-20L42-15L32-9Z', 'M47-11L46 0L37 5L38-6Z'); rock('M54 9L46 0L33 2L28 12L32 26L46 28L55 20Z', 'M28 12L33 2L43 1L36 10Z', 'M54 9L55 20L46 28L32 26L45 17Z'); }
            ctx.restore();
        }
        rock('M-29-8L-20-20L0-23L20-20L29-8L24 14L12 22L-12 22L-24 14Z', 'M-29-8L-20-20L0-23L8-21L-6-12L-16-2L-26 2Z', 'M29-8L24 14L12 22L-12 22L6 12L16-4Z');
        rock('M-15-24L-13-41L-4-46L9-44L16-36L15-23L6-18L-9-18Z', 'M-15-24L-13-41L-4-46L5-45L-5-37L-8-27Z', 'M16-36L15-23L6-18L-9-18L6-25Z');
        N(ctx, '#2f3a40', 1.5, 'M-22-6L-15 3L-18 10M20-14L15-6L20 2M-6-46L-3-39M9 14L14 9');
        for (const [x, y, q] of [[-22, -19, 5], [-15, -21.5, 4], [-40, -18, 4.4], [6, -45, 4], [11, -42, 3], [36, -19, 4], [-10, 21, 3.6]]) { O(ctx, '#3f6b34', x, y + 1, q, q * 0.55); O(ctx, '#6d9b4a', x - 0.6, y, q * 0.8, q * 0.4); }
        F(ctx, '#1b2429', 'M-12-36L12-36L11-28L-11-28Z');
        CreatureKit.glowing(ctx, rune, 9 + p * 3, () => {
            F(ctx, rune, 'M-10-34L-3-32.6L-4-29.6L-9-30ZM10-34L3-32.6L4-29.6L9-30Z');
            N(ctx, rune, 2.3, 'M-11-9L0 6L11-9M0-13L0 13M-6 11L6 11');
            N(ctx, rune, 1.6, 'M-44 12L-39 18L-44 23M44 12L39 18L44 23');
        });
        N(ctx, '#d8fdff', 0.9, 'M-11-9L0 6L11-9M0-13L0 13');
        ctx.restore();
        ctx.restore();
    }

    // Ogre - pot-bellied brute with a wild beard, hide sash and spiked club
    static drawHillGiant(ctx, cx, cy, animTick) {
        const { fill: F, line: N, oval: O, limb: M, brute } = CreatureKit;
        const b = Math.sin(animTick * 0.08);
        ctx.save();
        ctx.translate(cx - 3, cy - 1);
        ctx.translate(0, 43); ctx.scale(0.93, 0.93); ctx.translate(0, -43);
        ctx.save(); ctx.translate(38, 8); ctx.rotate(0.2 + b * 0.03);
        F(ctx, '#4a2f20', 'M-3 12L3 12L6-14L11-44Q3-52-7-45L-5-14Z'); F(ctx, '#74503a', 'M-3 12L0 12L0-14L-1-47Q-5-47-7-45L-5-14Z');
        F(ctx, '#dbe3e8', 'M-7-40L-16-42L-7-34ZM10-42L19-46L10-35ZM-6-28L-14-28L-5-22ZM9-29L17-31L8-23ZM0-48L3-57L6-47Z'); N(ctx, '#8b9aa3', 2.4, 'M-6-31L9-32M-5-18L7-18');
        ctx.restore();
        brute(ctx, { skin: '#c7aa9b', dark: '#997a6c', light: '#e0c8bb', legs: '#6a4a3a', legsDark: '#4b3227' }, [38, 7]);
        O(ctx, '#d6bbad', 0, 9 + b * 0.5, 22, 15); O(ctx, '#e8d3c7', -5, 4, 11, 7); O(ctx, '#8a6a5c', 1, 13, 1.5, 1.9);
        F(ctx, '#4b3024', 'M-31-14L-20-21L24 12L22 24L10 24Z'); F(ctx, '#6f4a37', 'M-28-15L-21-19L20 12L14 15Z'); N(ctx, '#2c1a13', 1.4, 'M-20-6L-23-2M-10 2L-13 6M0 9L-3 13M10 17L7 21');
        F(ctx, '#4b3024', 'M-24 20L24 20L25 27L17 25L13 35L6 26L0 37L-6 26L-13 34L-17 25L-25 27Z'); F(ctx, '#e6dcc2', 'M-5 19Q0 15 5 19L4 25L-4 25Z'); O(ctx, '#33211a', -2, 21, 1.2); O(ctx, '#33211a', 2, 21, 1.2);
        ctx.translate(-2, b * 0.6);
        F(ctx, '#c7aa9b', 'M-17-32L-24-38L-22-27ZM17-32L24-38L22-27Z');
        F(ctx, '#d6bbad', 'M-17-30C-18-48-8-51 0-51C8-51 18-48 17-30C16-21 8-17 0-17C-8-17-16-21-17-30Z');
        F(ctx, '#5a3b2b', 'M-18-32L-12-28Q0-23 12-28L18-32L19-20L14-15L13-6L7-11L2-1L-3-10L-9-4L-12-14L-19-19Z'); F(ctx, '#7d5640', 'M-15-27Q0-20 9-26L8-17L4-9L0-14L-6-9L-10-18Z');
        F(ctx, '#2c0f0f', 'M-7-24Q0-21 7-24L5-20L-5-20Z'); F(ctx, '#fff3d6', 'M-7-21L-5-28L-3-21ZM7-21L5-28L3-21Z');
        O(ctx, '#c39a88', 0, -31, 4.2, 3.4); F(ctx, '#fff1c9', 'M-11-37L-3-34L-5-32L-10-33ZM11-37L3-34L5-32L10-33Z'); O(ctx, '#1b0f0a', -6.6, -34, 1.2, 1.4); O(ctx, '#1b0f0a', 6.6, -34, 1.2, 1.4);
        F(ctx, '#7a5a4c', 'M-14-41L-2-36L-3-34L-13-37ZM14-41L2-36L3-34L13-37Z'); F(ctx, '#5a3b2b', 'M-5-50L-3-58L1-51L4-57L6-49Z');
        ctx.restore();
        M(ctx, '#d6bbad', [[cx + 32, cy + 9, 5.6]]);
    }

    // Desert Djinn - azure storm-spirit pouring out of a whirl of sand
    static drawDesertDjinn(ctx, cx, cy, animTick) {
        const { fill: F, line: N, oval: O, limb: M, glowing } = CreatureKit;
        const h = Math.sin(animTick * 0.1) * 2.5;
        ctx.save();
        ctx.translate(cx, cy + 2);
        ctx.translate(0, 43); ctx.scale(0.88, 0.88); ctx.translate(0, -43);
        for (let i = 0; i < 9; i++) {
            const k = i / 8, y = 42 - k * 34, w = 6 + k * 12, x = Math.sin(animTick * 0.1 + i * 0.75) * (6 - k * 4);
            O(ctx, i % 2 ? '#1479b8' : '#0d5f98', x, y, w, 4.4); O(ctx, 'rgba(150,226,255,0.65)', x - w * 0.35, y - 1.4, w * 0.4, 1.1);
        }
        for (let i = 0; i < 12; i++) { const a = animTick * 0.09 + i * 0.52, k = (i % 6) / 6; O(ctx, Math.sin(a) > 0 ? '#f6cf7a' : 'rgba(190,140,60,0.6)', Math.cos(a) * (13 + k * 15), 40 - k * 30 + Math.sin(a) * 3, 1.4); }
        ctx.translate(0, h);
        M(ctx, '#2288c4', [[-20, -14, 7.5], [-32, -4, 6], [-20, 1, 5]]); M(ctx, '#2f9ad6', [[20, -14, 7.5], [34, -21, 6], [32, -34, 5]]);
        F(ctx, '#3fb0e8', 'M-24-17C-14-25 14-25 24-17C24-4 15 4 14 12L-14 12C-15 4-24-4-24-17Z'); F(ctx, '#1f82bd', 'M24-17C24-4 15 4 14 12L4 12C13 2 16-10 15-22C19-21 22-19 24-17Z');
        F(ctx, '#7fd2f7', 'M-19-17C-13-22-5-21-2-17C-4-9-15-9-19-17ZM3-17C6-21 13-22 18-17C15-9 5-9 3-17Z'); N(ctx, '#1f82bd', 1.4, 'M0-15L0 6M-7-2L7-2M-7 3L7 3');
        F(ctx, '#e6a823', 'M-15 7L15 7L17 14L5 13L0 20L-5 13L-17 14Z'); O(ctx, '#e0455a', 0, 11, 2.8); O(ctx, '#ffb3bd', -0.8, 10, 0.9);
        F(ctx, '#f2b92f', 'M-31-12C-31-23-19-25-14-20L-18-9ZM31-12C31-23 19-25 14-20L18-9Z'); F(ctx, '#ffe48a', 'M-28-16C-26-22-20-23-16-20L-22-15ZM28-16C26-22 20-23 16-20L22-15Z');
        N(ctx, '#f2b92f', 3.4, 'M-24 0L-19-4M29-29L35-27');
        glowing(ctx, '#7fe9ff', 12, () => { O(ctx, '#bdf4ff', 32, -42, 5.4); O(ctx, '#ffffff', 31, -43, 2.4); });
        F(ctx, '#3fb0e8', 'M-12-32C-13-45 13-45 12-32C12-24 6-19 0-18C-6-19-12-24-12-32Z'); F(ctx, '#1f82bd', 'M12-32C12-24 6-19 0-18C5-24 8-34 5-41C10-40 12-37 12-32Z');
        F(ctx, '#3fb0e8', 'M-11-33L-20-39L-12-27ZM11-33L20-39L12-27Z'); N(ctx, '#ffd24a', 1.6, 'M-17-34A2.4 2.4 0 1 0-15-31');
        F(ctx, '#121a33', 'M-5-25L5-25L2-14L0-10L-2-14Z'); F(ctx, '#121a33', 'M-6-42Q0-47 6-42L4-48C10-52 9-59 1-61C5-57 2-53-2-50Z'); N(ctx, '#f2b92f', 2.4, 'M-4-45L4-45');
        N(ctx, '#121a33', 2, 'M-10-37L-3-34M10-37L3-34');
        glowing(ctx, '#fff0a0', 8, () => F(ctx, '#fff4b8', 'M-9-34L-3-32L-4-29.4L-8-30ZM9-34L3-32L4-29.4L8-30Z'));
        ctx.restore();
    }

    // Sand Worm - armoured rings erupting from the dune, triple rows of teeth
    static drawSandWorm(ctx, cx, cy, animTick) {
        const { fill: F, oval: O } = CreatureKit;
        const sway = Math.sin(animTick * 0.09), gape = 1 + Math.sin(animTick * 0.12) * 0.07;
        ctx.save();
        ctx.translate(cx, cy);
        O(ctx, '#8a5522', 0, 38, 48, 9); O(ctx, '#c98a43', 0, 36, 45, 7.4);
        const n = 11, at = (k) => [18 - Math.sin(k * 2.5) * 6 - k * k * 24 + sway * 6 * k, 34 - Math.sin(k * 1.55) * 54, 22 - k * 3.6];
        for (let i = 0; i <= n; i++) {
            const [x, y, q] = at(i / n), tilt = -0.15 - (i / n) * 0.45;
            O(ctx, '#4f2c0b', x, y + 1.6, q + 1.2, q * 0.62, tilt); O(ctx, i % 2 ? '#a8701c' : '#c78b27', x, y, q, q * 0.58, tilt);
            O(ctx, 'rgba(255,224,140,0.5)', x - q * 0.4, y - q * 0.2, q * 0.42, q * 0.16, tilt - 0.2);
            if (i > 0 && i < n) { ctx.fillStyle = '#5c3510'; ctx.beginPath(); ctx.moveTo(x + q * 0.86, y - 4); ctx.lineTo(x + q + 8, y - 9); ctx.lineTo(x + q * 0.96, y + 3); ctx.fill(); }
        }
        for (const [x, y, w] of [[-20, 36, 13], [24, 38, 15], [2, 40, 16]]) { O(ctx, '#a86c30', x, y + 1, w, 4.6); O(ctx, '#e6b066', x - 1, y - 0.6, w * 0.8, 2.8); }
        const [hx, hy] = at(1);
        ctx.translate(hx - 5, hy - 2); ctx.rotate(-0.32 + sway * 0.05); ctx.scale(1, gape);
        for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3; ctx.save(); ctx.rotate(a); F(ctx, '#6d3f10', 'M-9-15L0-29L9-15Z'); F(ctx, '#d9a03a', 'M-7-16L0-26L2-15Z'); ctx.restore(); }
        O(ctx, '#7a4714', 0, 0, 19); O(ctx, '#b06a3c', 0, 0, 16.6); O(ctx, '#7c1f22', 0, 0, 14.6); O(ctx, '#3a0a0e', 0, 0.6, 10); O(ctx, '#12030a', 0, 1, 5.6);
        for (const [q, cnt, len, w, rot] of [[15.6, 14, 6.4, 2.1, 0], [10.6, 11, 4.6, 1.7, 0.2], [6.4, 8, 3, 1.3, 0.4]]) for (let i = 0; i < cnt; i++) {
            const a = (i / cnt) * Math.PI * 2 + rot + animTick * 0.004, ca = Math.cos(a), sa = Math.sin(a);
            ctx.fillStyle = '#fff0cc'; ctx.beginPath(); ctx.moveTo(ca * q - sa * w, sa * q + ca * w); ctx.lineTo(ca * (q - len), sa * (q - len)); ctx.lineTo(ca * q + sa * w, sa * q - ca * w); ctx.fill();
        }
        ctx.restore();
    }

    // Troll - mossy green, long-armed, hook-nosed, lugging a boulder club
    static drawHillTroll(ctx, cx, cy, animTick) {
        const { fill: F, line: N, oval: O, limb: M, brute } = CreatureKit;
        const b = Math.sin(animTick * 0.09);
        ctx.save();
        ctx.translate(cx - 2, cy - 1);
        ctx.translate(0, 43); ctx.scale(0.93, 0.93); ctx.translate(0, -43);
        ctx.save(); ctx.translate(40, 6); ctx.rotate(0.1 + b * 0.04);
        F(ctx, '#5b3d29', 'M-3 16L3 16L4-20L-4-20Z'); F(ctx, '#59676d', 'M-12-20L-14-38L-5-48L8-46L14-34L11-19L0-14Z'); F(ctx, '#90a0a5', 'M-14-38L-5-48L4-47L-3-36L-10-26Z'); F(ctx, '#3b464b', 'M14-34L11-19L0-14L-6-17L7-26Z'); N(ctx, '#7d5a38', 2.4, 'M-10-24L10-29M-9-30L9-23');
        ctx.restore();
        brute(ctx, { skin: '#6f9a34', dark: '#4a6d22', light: '#98c04e', legs: '#557a28', legsDark: '#38531a' }, [40, 8], [-40, 24]);
        N(ctx, '#e6e0bd', 1.8, 'M-44 28L-45 33M-40 30L-40 35M-36 29L-35 33');
        F(ctx, '#5e3d25', 'M-24 17L24 17L26 25L19 24L15 34L8 26L2 36L-5 26L-11 35L-17 24L-26 26Z'); F(ctx, '#8a5f3b', 'M-24 17L24 17L24 21L-24 21Z');
        for (const [x, y] of [[-14, 19], [0, 19.4], [13, 19]]) { O(ctx, '#e6dcc2', x, y, 3, 2.7); O(ctx, '#33211a', x - 1, y, 0.8); O(ctx, '#33211a', x + 1, y, 0.8); }
        for (const [x, y, q] of [[-27, -15, 5], [-20, -19, 4], [24, -16, 4.6], [12, 8, 2.6], [-15, 9, 2.2], [31, -4, 2.2]]) { O(ctx, '#33541d', x, y + 0.6, q, q * 0.6); O(ctx, '#83a83f', x - 0.6, y - 0.2, q * 0.7, q * 0.36); }
        ctx.translate(-1, b * 0.8 + 1);
        F(ctx, '#6f9a34', 'M-14-30L-35-40L-28-26L-14-20ZM14-30L35-40L28-26L14-20Z'); F(ctx, '#a9705c', 'M-15-29L-29-36L-25-27L-15-23ZM15-29L29-36L25-27L15-23Z');
        F(ctx, '#2b3517', 'M-10-42L-14-53L-6-46L-3-57L1-46L7-55L8-44L14-49L12-38Z');
        F(ctx, '#7fae3c', 'M-16-30C-17-47 17-47 16-30C16-20 9-12 0-12C-9-12-16-20-16-30Z'); F(ctx, '#56802a', 'M16-30C16-20 9-12 0-12C-4-12-8-14-11-17C4-17 11-29 8-42C14-39 16-35 16-30Z');
        F(ctx, '#2a120f', 'M-11-20Q0-16 11-20L8-14L-8-14Z'); F(ctx, '#fff3cf', 'M-9-15L-7-26L-4-15ZM9-15L7-26L4-15ZM-2-15L0-18L2-15Z');
        F(ctx, '#98c04e', 'M-3-33L-6-23Q0-15 5-23L3-33Z'); O(ctx, '#4a6d22', 2, -21, 1.3);
        F(ctx, '#3b571b', 'M-14-37L-2-32L-3-29L-13-31ZM14-37L2-32L3-29L13-31Z');
        CreatureKit.glowing(ctx, '#ff5b3a', 5, () => F(ctx, '#ff6a45', 'M-11-32L-4-30L-5-28L-10-29ZM11-32L4-30L5-28L10-29Z'));
        ctx.restore();
        M(ctx, '#7fae3c', [[cx + 35, cy + 10, 5.6]]);
    }

    // Elementals - a churning vortex in the element's own colour
    static drawElementalSpirit(ctx, cx, cy, animTick, mob) {
        const { oval: O, fill: F, glowing } = CreatureKit;
        const primary = (mob && mob.color) ? mob.color : '#06b6d4', y = cy + Math.sin(animTick * 0.12) * 3;
        const hex = /^#[0-9a-f]{6}$/i.test(primary) ? primary : '#06b6d4', rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
        const mix = (to, k, a = 1) => `rgba(${rgb.map((v) => Math.round(v + (to - v) * k)).join(',')},${a})`;
        const name = (mob && mob.name) || '', lightning = name.includes('Lightning'), earth = name.includes('Earth'), ice = name.includes('Ice');
        ctx.save();
        ctx.translate(cx, y);
        const orbit = (front) => {
            for (let i = 0; i < 10; i++) {
                const a = animTick * 0.05 + i * 0.628, z = Math.sin(a);
                if ((z > 0) !== front) continue;
                const x = Math.cos(a) * 42, oy = 4 + z * 11, q = 2.2 + z * 0.9;
                ctx.save(); ctx.translate(x, oy); ctx.rotate(a * 2);
                if (earth || ice) F(ctx, mix(front ? 255 : 0, 0.35), 'M-4-2L0-5L4-1L2 4L-3 3Z'); else O(ctx, mix(255, front ? 0.6 : 0.1), 0, 0, q);
                ctx.restore();
            }
        };
        orbit(false);
        glowing(ctx, primary, 14, () => {
            for (let i = 0; i < 12; i++) {
                const k = i / 11, w = 4 + Math.pow(k, 0.8) * 22, sx = Math.sin(animTick * 0.11 + i * 0.7) * (5 - k * 4);
                O(ctx, i % 2 ? mix(0, 0.28) : mix(0, 0.05), sx, 38 - k * 48, w, 5.4);
            }
        });
        for (let i = 0; i < 12; i++) { const k = i / 11, w = 4 + Math.pow(k, 0.8) * 22, sx = Math.sin(animTick * 0.11 + i * 0.7) * (5 - k * 4); O(ctx, mix(255, 0.55, 0.8), sx - w * 0.3, 36.4 - k * 48, w * 0.45, 1.3); }
        for (const s of [-1, 1]) {
            const r = Math.sin(animTick * 0.1 + s) * 3;
            ctx.save(); ctx.scale(s, 1);
            CreatureKit.limb(ctx, mix(0, 0.12), [[20, -12, 7], [33, -6 + r, 5], [36, -19 + r, 4.4]]); CreatureKit.limb(ctx, mix(255, 0.45), [[19, -14, 3], [31, -9 + r, 2], [35, -19 + r, 2]]);
            F(ctx, mix(255, 0.5), `M32-${22 - r}L31-${31 - r}L35-${25 - r}L38-${33 - r}L39-${24 - r}L43-${28 - r}L40-${19 - r}Z`);
            ctx.restore();
        }
        // Crown of flame, frost, bolts or rock
        const f = Math.sin(animTick * 0.17) * 2;
        glowing(ctx, primary, 10, () => F(ctx, mix(0, 0.1), lightning ? 'M-14-26L-20-42L-9-37L-8-53L0-41L7-55L9-38L20-44L14-26Z' : earth ? 'M-15-26L-18-40L-8-38L-6-49L4-46L7-39L18-42L15-26Z' : ice ? 'M-15-26L-17-46L-9-38L-5-56L1-40L8-52L9-38L18-44L15-26Z' : `M-15-26C-22-38-14-42-12-${50 + f}C-6-46-6-42-3-${56 - f}C4-48 4-44 8-${51 + f}C14-42 21-38 15-26Z`));
        F(ctx, mix(255, 0.45), 'M-9-28L-9-39L-3-35L0-46L4-35L10-39L9-28Z');
        F(ctx, mix(0, 0.02), 'M-15-24C-16-38 16-38 15-24C15-14 7-9 0-8C-7-9-15-14-15-24Z'); F(ctx, mix(255, 0.4), 'M-12-25C-12-34 2-36 8-32C0-30-6-24-7-15C-10-17-12-21-12-25Z');
        F(ctx, mix(0, 0.82), 'M-11-29L-2-24L-3-20L-10-22ZM11-29L2-24L3-20L10-22ZM-7-15L-3-17L0-14L3-17L7-15L3-11L0-12L-3-11Z');
        glowing(ctx, '#ffffff', 7, () => F(ctx, '#ffffff', 'M-9-26L-3-23.4L-4-21.4L-8.6-23ZM9-26L3-23.4L4-21.4L8.6-23Z'));
        orbit(true);
        ctx.restore();
    }

    // Cyclops - one furious eye, forehead horn and a monolith hammer
    static drawCyclopsBoss(ctx, cx, cy, animTick) {
        const { fill: F, line: N, oval: O, limb: M, brute, glowing } = CreatureKit;
        const b = Math.sin(animTick * 0.08), look = Math.sin(animTick * 0.03) * 1.6;
        ctx.save();
        ctx.translate(cx - 2, cy);
        ctx.translate(0, 43); ctx.scale(0.9, 0.9); ctx.translate(0, -43);
        ctx.save(); ctx.translate(38, 8); ctx.rotate(0.06 + b * 0.02);
        F(ctx, '#5a3a22', 'M-3 26L3 26L3-40L-3-40Z'); F(ctx, '#8a6240', 'M-3 26L-1 26L-1-40L-3-40Z');
        F(ctx, '#5b6870', 'M-19-54L17-56L20-34L-17-32Z'); F(ctx, '#94a4ac', 'M-19-54L17-56L14-49L-15-47Z'); F(ctx, '#3a454c', 'M17-56L20-34L-17-32L-14-38L13-40Z'); N(ctx, '#ffb04a', 1.6, 'M-9-45L-4-39L-9-37M1-46L1-38M7-45L11-41L6-38'); N(ctx, '#2c1c12', 2.4, 'M-4-30L4-26M-4-26L4-30');
        ctx.restore();
        brute(ctx, { skin: '#c4702c', dark: '#8f481a', light: '#e59a52', legs: '#8a4420', legsDark: '#602c13' }, [38, 8]);
        F(ctx, '#4b3024', 'M-25 15L25 15L27 25L19 24L15 35L8 26L1 38L-6 26L-13 35L-18 24L-27 26Z'); F(ctx, '#e0a922', 'M-25 15L25 15L25 20L-25 20Z'); O(ctx, '#7c1f22', 0, 17.6, 4.4); O(ctx, '#ff7a5c', -1.2, 16.4, 1.4);
        F(ctx, '#e0a922', 'M-46 7L-34 11L-35 17L-46 14Z');
        N(ctx, '#7a3a14', 1.5, 'M-20-2L-12 4M-19 3L-14 7M14-17L20-10');
        ctx.translate(0, b * 0.7);
        F(ctx, '#c4702c', 'M-17-32L-26-37L-23-25ZM17-32L26-37L23-25Z');
        F(ctx, '#cf7a34', 'M-18-30C-20-50 20-50 18-30C18-20 10-13 0-13C-10-13-18-20-18-30Z'); F(ctx, '#97501f', 'M18-30C18-20 10-13 0-13C-5-13-9-15-12-18C5-18 13-31 9-45C16-42 18-36 18-30Z');
        F(ctx, '#fff0cd', 'M-6-43C-6-52-2-57 5-61C4-54 6-49 6-43Q0-40-6-43Z'); F(ctx, '#c9a877', 'M1-42C2-50 2-55 5-61C4-54 6-49 6-43Q4-41 1-42Z'); N(ctx, '#a98656', 1, 'M-5-46Q0-44 5-47M-4-50Q0-49 4-51');
        F(ctx, '#2a100b', 'M-11-21Q0-24 11-21L8-15Q0-13-8-15Z'); F(ctx, '#fff3cf', 'M-9-21L-7-16L-5-22ZM9-21L7-16L5-22ZM-6-15L-4-19L-2-14.6ZM6-15L4-19L2-14.6Z');
        O(ctx, '#7a3a14', 0, -32, 10.6, 9.4); O(ctx, '#fff8ea', 0, -32, 9, 7.8);
        glowing(ctx, '#ff4a3a', 8, () => O(ctx, '#e5352a', look, -31.6, 5)); O(ctx, '#ffb03a', look, -31.6, 3.2); O(ctx, '#170505', look, -31.6, 1.7, 2.6); O(ctx, '#ffffff', look - 1.8, -34, 1.3);
        F(ctx, '#7a3a14', 'M-14-41L0-37L14-41L13-37L0-33.6L-13-37Z');
        ctx.restore();
        M(ctx, '#cf7a34', [[cx + 32, cy + 12, 5.6]]);
    }

    // Frost Giant - braided white beard, fur mantle, great ice-iron axe
    static drawBlueGiant(ctx, cx, cy, animTick) {
        const { fill: F, line: N, oval: O, limb: M, brute, glowing } = CreatureKit;
        const b = Math.sin(animTick * 0.08);
        ctx.save();
        ctx.translate(cx - 3, cy);
        ctx.translate(0, 43); ctx.scale(0.93, 0.93); ctx.translate(0, -43);
        ctx.save(); ctx.translate(39, 6); ctx.rotate(0.05 + b * 0.02);
        F(ctx, '#3b4757', 'M-2.6 34L2.6 34L2.6-52L-2.6-52Z'); F(ctx, '#6d7d92', 'M-2.6 34L-0.8 34L-0.8-52L-2.6-52Z');
        F(ctx, '#7fb4ea', 'M2-46C12-56 24-50 23-32C22-22 14-18 2-22Z'); F(ctx, '#d9f0ff', 'M19-50C24-46 24-36 23-32C22-24 18-20 14-20C21-30 21-42 16-52Z'); F(ctx, '#7fb4ea', 'M-2-44C-9-49-15-44-14-34C-13-28-8-26-2-28Z'); N(ctx, '#3f77b0', 1.3, 'M6-42L14-36L7-28M6-35L12-33');
        F(ctx, '#d9f0ff', 'M-3-51L0-60L3-51Z');
        ctx.restore();
        brute(ctx, { skin: '#4b8be0', dark: '#2f60ad', light: '#86b8f7', legs: '#28468a', legsDark: '#192e60' }, [38, 7]);
        F(ctx, '#dfe6ee', 'M-30 29L-6 29L-7 36L-13 33L-17 37L-22 33L-28 36ZM30 29L6 29L7 36L13 33L17 37L22 33L28 36Z');
        F(ctx, '#2b3546', 'M-31-12L-22-20L22 13L20 22L10 22Z'); F(ctx, '#46546b', 'M-28-14L-22-18L18 12L13 14Z');
        F(ctx, '#1c2536', 'M-25 15L25 15L25 23L15 23L10 34L3 25L-3 25L-10 34L-15 23L-25 23Z'); O(ctx, '#e6edf5', 0, 19, 5.4, 5); O(ctx, '#1c2536', -2, 18.6, 1.3); O(ctx, '#1c2536', 2, 18.6, 1.3); N(ctx, '#1c2536', 1, 'M-1.6 22L-1.6 23M0 22L0 23.4M1.6 22L1.6 23');
        F(ctx, '#56657a', 'M-46 8L-33 11L-34 18L-45 16ZM45-3L36 9L32 4L40-7Z');
        ctx.translate(0, b * 0.7);
        F(ctx, '#c3cedb', 'M-36-10L-34-20L-27-19L-24-26L-17-22L-10-26L0-22L10-26L17-22L24-26L27-19L34-20L36-10L27-13L20-8L10-14L0-9L-10-14L-20-8L-27-13Z'); F(ctx, '#f3f7fb', 'M-32-16L-24-22L-17-19L-10-23L0-19L10-23L16-20L8-17L0-14L-10-18L-19-13Z');
        F(ctx, '#5a98ea', 'M-17-32C-18-50 18-50 17-32C17-22 10-17 0-17C-10-17-17-22-17-32Z'); F(ctx, '#386dbd', 'M17-32C17-22 10-17 4-17C10-26 12-38 8-46C15-43 17-38 17-32Z');
        F(ctx, '#eef4fa', 'M-17-34L-12-29Q0-24 12-29L17-34L18-20L13-13L11-3L8 3L5-4L2-12L0-9L-2-12L-5-4L-8 3L-11-3L-13-13L-18-20Z'); F(ctx, '#b4c6da', 'M17-34L18-20L13-13L11-3L8 3L6-2L9-16Z'); N(ctx, '#9db2c9', 1.2, 'M-11-14L-6-12M-11-9L-6-7M-10-4L-6-2M11-14L6-12M11-9L6-7M10-4L6-2M-5-22L-4-15M4-22L4-15'); O(ctx, '#e0a922', -8, -0.6, 2.4, 1.6); O(ctx, '#e0a922', 8, -0.6, 2.4, 1.6);
        O(ctx, '#7fb3f5', 0, -31, 4, 3.6); F(ctx, '#17305f', 'M-5-25Q0-23 5-25L3-22L-3-22Z');
        F(ctx, '#eef4fa', 'M-15-41L-2-36L-3-33L-14-36ZM15-41L2-36L3-33L14-36Z');
        glowing(ctx, '#8fe3ff', 7, () => F(ctx, '#e6fbff', 'M-11-35L-4-33L-5-31L-10-32ZM11-35L4-33L5-31L10-32Z'));
        F(ctx, '#4d5b70', 'M-18-38C-17-53 17-53 18-38Q0-45-18-38Z'); F(ctx, '#8c9cb2', 'M-14-43C-9-50 2-51 8-49C0-47-6-45-8-41Z'); F(ctx, '#f1e4c6', 'M-16-42C-26-42-29-50-26-58C-23-50-18-49-13-48ZM16-42C26-42 29-50 26-58C23-50 18-49 13-48Z');
        ctx.restore();
        M(ctx, '#5a98ea', [[cx + 32, cy + 10, 5.8]]);
    }

    // Titan - marble-skinned, gilded, wreathed in light and holding a living thunderbolt
    static drawTitanColossus(ctx, cx, cy, animTick) {
        const { fill: F, line: N, oval: O, limb: M, brute, glowing } = CreatureKit;
        const b = Math.sin(animTick * 0.07);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.translate(0, 43); ctx.scale(0.9, 0.9); ctx.translate(0, -43);
        ctx.save(); ctx.translate(0, -24); ctx.rotate(animTick * 0.004);
        for (let i = 0; i < 16; i++) { ctx.rotate(Math.PI / 8); F(ctx, i % 2 ? 'rgba(255,214,102,0.55)' : 'rgba(255,190,60,0.35)', i % 2 ? 'M-2-26L0-38L2-26Z' : 'M-2.4-26L0-34L2.4-26Z'); }
        N(ctx, 'rgba(255,214,102,0.6)', 2.2, 'M-26 0A26 26 0 1 0 26 0A26 26 0 1 0-26 0');
        ctx.restore();
        const jag = Math.floor(animTick / 5) % 3;
        glowing(ctx, '#ffe066', 14, () => N(ctx, '#ffe88a', 4.4, ['M37-54L31-36L41-28L33-8L41 2L34 28', 'M34-54L40-38L32-26L41-10L34 4L40 28', 'M39-54L33-40L39-28L31-12L40 0L36 28'][jag]));
        N(ctx, '#ffffff', 1.6, ['M37-54L31-36L41-28L33-8L41 2L34 28', 'M34-54L40-38L32-26L41-10L34 4L40 28', 'M39-54L33-40L39-28L31-12L40 0L36 28'][jag]);
        brute(ctx, { skin: '#d5dbe6', dark: '#98a3b8', light: '#f8fbff', legs: '#c3cbd9', legsDark: '#8a95ab' }, [37, 4]);
        F(ctx, '#e0a02a', 'M-29 26L-7 26L-7 41L-10 43L-29 43ZM29 26L7 26L7 41L10 43L29 43Z'); F(ctx, '#ffd873', 'M-27 27L-18 27L-19 41L-27 41ZM9 27L17 27L16 41L9 41Z'); F(ctx, '#9c6414', 'M-20 24L-18 20L-15 24L-15 30L-18 33L-21 30ZM20 24L18 20L15 24L15 30L18 33L21 30Z');
        F(ctx, '#e0a02a', 'M-25 15L25 15L27 22L18 23L20 35L10 28L6 38L0 27L-6 38L-10 28L-20 35L-18 23L-27 22Z'); F(ctx, '#ffd873', 'M-25 15L25 15L25 19L-25 19Z'); F(ctx, '#f4f1e8', 'M-5 22L5 22L3 38L-3 38Z');
        F(ctx, '#e0a02a', 'M-41-6L-38-18L-26-24L-17-18L-20-6L-30-3ZM41-6L38-18L26-24L17-18L20-6L30-3Z'); F(ctx, '#ffe08a', 'M-37-10L-35-17L-26-21L-20-17L-28-13ZM21-17L26-21L34-18L28-13Z'); F(ctx, '#e0a02a', 'M-38-17L-46-26L-33-21ZM38-17L46-26L33-21Z');
        F(ctx, '#e0a02a', 'M-45 7L-33 11L-34 19L-45 16Z');
        glowing(ctx, '#ffd84a', 12 + b * 3, () => O(ctx, '#ffe27a', 0, -6, 6.4)); O(ctx, '#ffffff', 0, -6, 3.4); N(ctx, '#ffd873', 1.8, 'M-17-13Q-8-6-7-6M17-13Q8-6 7-6M0 0L0 13');
        ctx.translate(0, b * 0.6);
        F(ctx, '#dfe5ee', 'M-14-32C-15-47 15-47 14-32C14-22 8-16 0-15C-8-16-14-22-14-32Z'); F(ctx, '#a5b0c4', 'M14-32C14-22 8-16 0-15C6-22 9-34 6-43C12-41 14-37 14-32Z');
        F(ctx, '#f3e3b4', 'M-14-31L-10-25Q0-21 10-25L14-31L13-19L8-14L5-8L0-12L-5-8L-8-14L-13-19Z'); F(ctx, '#cfae66', 'M14-31L13-19L8-14L5-8L3-10L8-22Z'); N(ctx, '#8d97ab', 1.6, 'M-5-22Q0-21 5-22M0-31L-2-26L1-25.6');
        N(ctx, '#8d97ab', 1.8, 'M-11-35L-3-33M11-35L3-33');
        glowing(ctx, '#5fd0ff', 8, () => F(ctx, '#7fdcff', 'M-10-33L-3-31.4L-4-29L-9-29.6ZM10-33L3-31.4L4-29L9-29.6Z'));
        F(ctx, '#e0a02a', 'M-16-36L-20-52L-11-44L-7-57L-2-45L0-60L2-45L7-57L11-44L20-52L16-36Q0-42-16-36Z'); F(ctx, '#ffe08a', 'M-14-38L-16-46L-10-41L-7-50L-3-42L0-53L2-43L-3-41Z'); O(ctx, '#4fb7ff', 0, -42.6, 2.3);
        ctx.restore();
        M(ctx, '#dfe5ee', [[cx + 33, cy + 9, 5.6]]);
    }

    // Skeleton - rattling warrior with notched blade and battered round shield
    static drawSkeleton(ctx, cx, cy, animTick) {
        const { fill: F, line: N, oval: O } = CreatureKit;
        const b = Math.sin(animTick * 0.12), bone = '#ece5d0', dim = '#b3a88c', ink = '#1a1620';
        const stick = (d, w) => { N(ctx, dim, w + 1.2, d); N(ctx, bone, w, d); };
        ctx.save();
        ctx.translate(cx, cy + 1);
        stick('M-6 17L-11 28L-9 39M6 17L11 28L9 39', 3.6);
        for (const s of [-1, 1]) { O(ctx, bone, s * 11, 28, 3.4, 3.2); O(ctx, dim, s * 11, 29.6, 1.8, 1.1); F(ctx, bone, s < 0 ? 'M-6 37L-10 37L-19 41L-19 43L-6 43Z' : 'M6 37L10 37L19 41L19 43L6 43Z'); N(ctx, dim, 1, s < 0 ? 'M-15 40L-16 43M-11 39L-12 43' : 'M15 40L16 43M11 39L12 43'); }
        ctx.translate(0, b);
        F(ctx, '#5a2027', `M-14-11L-22 6L-${24 + b * 2} 26L-15 21L-12 29L-6 18L6 18L10 27L15 20L22 24L18 4L13-11Z`); F(ctx, '#3c141b', 'M-8-6L8-6L9 20L6 18L-6 18L-9 22Z');
        N(ctx, dim, 5.4, 'M0-12L0 15'); for (let i = 0; i < 7; i++) O(ctx, bone, 0, -11 + i * 4.2, 2.8, 1.8);
        for (const [y, w] of [[-9, 13], [-4, 14.4], [1, 13], [6, 9.6]]) stick(`M0 ${y}Q-${w} ${y - 3}-${w} ${y + 4}M0 ${y}Q${w} ${y - 3} ${w} ${y + 4}`, 2.3);
        F(ctx, bone, 'M-11 13Q0 9 11 13L8 20L3 18L0 21L-3 18L-8 20Z'); O(ctx, ink, -4.6, 15.6, 1.9, 1.4); O(ctx, ink, 4.6, 15.6, 1.9, 1.4);
        stick('M-14-11Q0-15 14-11', 3); stick('M14-11L23-2L29-9', 3.2); stick('M-14-11L-22 0L-25 5', 3.2);
        ctx.save(); ctx.translate(30, -9); ctx.rotate(0.3 + b * 0.03);
        F(ctx, '#a7b4bc', 'M-3-3L-4-22L-2-24L-4-29L-3-38L1-44L4-36L3-20L1-18L3.4-12L3-3Z'); F(ctx, '#e4edf1', 'M1-44L4-36L3-20L1-18L3.4-12L3-3L1-3Z'); N(ctx, '#7a4a2c', 1.3, 'M-1-31L-1-22M0-13L0-7'); F(ctx, '#8c6a2c', 'M-8-4L8-4L8-1L-8-1Z'); N(ctx, '#4a2c1a', 3, 'M0 0L0 6'); O(ctx, '#8c6a2c', 0, 8, 2);
        ctx.restore(); O(ctx, bone, 29.6, -7.6, 3.2);
        O(ctx, '#3c2a1c', -28, 6, 14.6); O(ctx, '#8b5e38', -28, 6, 12.4); N(ctx, '#5c3b22', 1.1, 'M-34-4L-34 16M-28-6L-28 18M-22-4L-22 16'); ctx.strokeStyle = '#8d9aa3'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(-28, 6, 13, 0, Math.PI * 2); ctx.stroke(); O(ctx, '#6d7a83', -28, 6, 4.8); O(ctx, '#c4d0d7', -29.2, 4.8, 2.2); N(ctx, ink, 1.4, 'M-38 1L-33 5L-35 10');
        ctx.translate(0, -b * 0.4); ctx.rotate(Math.sin(animTick * 0.06) * 0.04);
        F(ctx, bone, 'M-15-33C-16-50 16-50 15-33C15-28 12-25 11-23L9-17L-9-17L-11-23C-12-25-15-28-15-33Z'); F(ctx, '#cbc1a4', 'M15-33C15-28 12-25 11-23L9-17L3-17C8-24 11-34 7-44C13-42 15-38 15-33Z');
        F(ctx, bone, `M-9-15L9-15L7-${8 - b * 0.6}L-7-${8 - b * 0.6}Z`); F(ctx, ink, 'M-8.6-18L8.6-18L8-14.4L-8-14.4Z');
        for (let i = 0; i < 6; i++) { F(ctx, '#f7f1dd', `M${-7.6 + i * 2.6}-18.4L${-5.6 + i * 2.6}-18.4L${-5.8 + i * 2.6}-15L${-7.4 + i * 2.6}-15Z`); }
        F(ctx, ink, 'M-12-32C-12-38-4-37-3-33C-2-27-6-25-9-26C-11-27-12-29-12-32ZM12-32C12-38 4-37 3-33C2-27 6-25 9-26C11-27 12-29 12-32ZM0-27L-2.4-22L0-23L2.4-22Z'); N(ctx, '#8e8468', 1.1, 'M6-45L4-40L7-37M-12-39L-9-40');
        CreatureKit.glowing(ctx, '#ff4a3a', 7, () => { O(ctx, '#ff5b45', -7, -31, 2.3); O(ctx, '#ff5b45', 7, -31, 2.3); }); O(ctx, '#ffe0c2', -7.4, -31.5, 0.9); O(ctx, '#ffe0c2', 6.6, -31.5, 0.9);
        ctx.restore();
    }

    // Fire Beetle - horned, with magma glowing through its cracked shell
    static drawFireBeatle(ctx, cx, cy, animTick) {
        const { fill: F, line: N, oval: O, glowing } = CreatureKit;
        const p = 0.5 + Math.sin(animTick * 0.09) * 0.5;
        ctx.save();
        ctx.translate(cx, cy + 10);
        ctx.translate(0, 32); ctx.scale(0.96, 0.96); ctx.translate(0, -32);
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
            const k = Math.sin(animTick * 0.14 + i * 2 + s) * 1.6, y = -3 + i * 9;
            const d = `M${s * 14} ${y}L${s * (31 + i)} ${y - 9 + i * 4 + k}L${s * (41 - i * 2)} ${y + 11 + i * 2}`;
            N(ctx, '#3a140c', 5, d); N(ctx, '#8a3318', 2.6, d);
        }
        F(ctx, '#3a140c', 'M-24 4C-26-16-12-22 0-22C12-22 26-16 24 4C23 22 10 32 0 32C-10 32-23 22-24 4Z');
        F(ctx, '#c2401a', 'M-1.4-19C-14-20-23-13-22 4C-21 19-10 28-1.4 29Z'); F(ctx, '#a83314', 'M1.4-19C14-20 23-13 22 4C21 19 10 28 1.4 29Z');
        F(ctx, '#ef7a35', 'M-5-17C-14-16-20-9-19 2C-14-6-10-11-5-17ZM5-17C10-16 13-14 16-10C12-11 8-12 5-17Z');
        glowing(ctx, '#ffb020', 6 + p * 6, () => {
            N(ctx, `rgba(255,${190 + p * 50 | 0},70,0.98)`, 2.4, 'M-18-4L-12 0L-14 7L-7 12L-9 20M-12 0L-6-5L-7-12M18-4L12 0L14 7L7 12L9 20M12 0L6-5L7-12');
            N(ctx, 'rgba(255,190,70,0.9)', 1.7, 'M0-18L0 28');
        });
        N(ctx, '#fff3b0', 0.9, 'M-12 0L-14 7L-7 12M12 0L14 7L7 12');
        F(ctx, '#3a140c', 'M-17-14C-17-27 17-27 17-14C12-9-12-9-17-14Z'); F(ctx, '#8a2f16', 'M-15-15C-14-25 14-25 15-15C10-11-10-11-15-15Z'); F(ctx, '#d0602c', 'M-12-18C-9-23 2-23 5-21C0-20-8-20-12-18Z');
        F(ctx, '#3a140c', 'M-10-23C-11-34 11-34 10-23Z'); F(ctx, '#7a2a14', 'M-8-24C-8-31 8-31 8-24Z');
        F(ctx, '#5c2010', 'M-7-28C-20-34-20-50-8-57C-13-47-11-40-3-34ZM7-28C20-34 20-50 8-57C13-47 11-40 3-34Z'); F(ctx, '#e8925a', 'M-14-37C-17-44-14-51-8-57C-12-49-12-43-10-38ZM13-37C15-41 15-49 8-57C16-51 18-43 15-36Z');
        F(ctx, '#5c2010', 'M-17-46L-23-49L-17-42ZM17-46L23-49L17-42Z');
        glowing(ctx, '#ffd040', 5, () => { O(ctx, '#ffe36a', -6, -25.6, 2.2, 1.8); O(ctx, '#ffe36a', 6, -25.6, 2.2, 1.8); });
        for (let i = 0; i < 5; i++) { const t = (animTick * 0.013 + i * 0.2) % 1; O(ctx, `rgba(255,${150 + i * 15},60,${1 - t})`, Math.sin(i * 2.6 + t * 4) * 20, 6 - t * 46, 1.7 * (1 - t) + 0.4); }
        ctx.restore();
    }

    // Mummy Champion - linen-bound pharaoh's guard with gold collar and khopesh
    static drawMummyChampion(ctx, cx, cy, animTick) {
        const { fill: F, line: N, oval: O, limb: M, glowing } = CreatureKit;
        const b = Math.sin(animTick * 0.08), linen = '#d8ccb0', dim = '#a39677', lit = '#efe6cf';
        const wave = Math.sin(animTick * 0.1) * 4;
        ctx.save();
        ctx.translate(cx, cy);
        F(ctx, dim, 'M-14 14L-1 18L-5 34L-4 43L-20 43L-16 36L-19 26ZM14 14L1 18L5 34L4 43L20 43L16 36L19 26Z'); F(ctx, linen, 'M-14 14L-5 16L-9 34L-9 43L-20 43L-16 36L-19 26ZM1 18L10 15L12 34L13 43L4 43L5 34Z');
        N(ctx, '#857857', 1.3, 'M-18 22L-3 26M-17 29L-5 31M-16 36L-5 37M18 22L3 26M17 29L5 31M16 36L5 37');
        ctx.translate(0, b);
        N(ctx, dim, 3.4, `M-28 8Q-34 18-${29 + wave} 30`); N(ctx, linen, 2.6, `M-24 9Q-25 20-${21 + wave * 0.7} 34`); N(ctx, dim, 2.8, `M12 16Q20 24 ${19 + wave} 36`);
        M(ctx, dim, [[-16, -8, 7], [-27, -4, 5.6], [-32, 6, 4.8]]); M(ctx, linen, [[16, -8, 7], [28, -1, 5.6], [33, -11, 4.8]]); N(ctx, '#857857', 1.2, 'M-20-14L-22-2M-26-9L-30-1M-34 0L-27 4M20-14L21-1M26-7L25 4M36-8L28-11');
        F(ctx, linen, 'M-20-12C-12-18 12-18 20-12C20 2 15 10 15 19L-15 19C-15 10-20 2-20-12Z'); F(ctx, dim, 'M20-12C20 2 15 10 15 19L6 19C10 6 12-6 10-16C15-15 18-14 20-12Z'); F(ctx, lit, 'M-18-10L6-3L6 1L-18-5ZM-15 5L8 1L8 4L-15 10Z'); N(ctx, '#857857', 1.3, 'M-19-4L12 3M-17 3L13-2M-16 10L14 5M-15 15L14 12M-10-15L16-6');
        F(ctx, '#d69a24', 'M-15 14L15 14L15 20L6 20L5 34L0 38L-5 34L-6 20L-15 20Z'); F(ctx, '#ffd76a', 'M-15 14L15 14L15 16.4L-15 16.4Z'); F(ctx, '#1e8c93', 'M-3 21L3 21L2.6 32L0 34L-2.6 32Z'); O(ctx, '#c9403a', 0, 17.4, 2.6);
        F(ctx, '#d69a24', 'M-21-14Q0-22 21-14Q17 0 0 2Q-17 0-21-14Z'); F(ctx, '#1e8c93', 'M-18-12.4Q0-18 18-12.4Q14-4 0-2.4Q-14-4-18-12.4Z'); F(ctx, '#ffd76a', 'M-15-11Q0-15 15-11Q11-6 0-5Q-11-6-15-11Z'); N(ctx, '#7a4f10', 1, 'M-12-13L-10-3M-6-14L-5-1M0-15L0-1M6-14L5-1M12-13L10-3');
        ctx.save(); ctx.translate(34, -13); ctx.rotate(0.05 + b * 0.04);
        N(ctx, '#5b3716', 3.6, 'M0 11L0-9'); F(ctx, '#c08a22', 'M-2-9L2-9L3-18C15-23 14-38 1-45C5-35 2-29-3-22Z'); F(ctx, '#ffe08a', 'M3-18C15-23 14-38 1-45C9-35 10-26 1-20Z'); O(ctx, '#ffd76a', 0, 12, 2.4);
        ctx.restore(); O(ctx, linen, 34, -11, 4.6);
        F(ctx, linen, 'M-14-31C-15-48 15-48 14-31C14-22 8-15 0-15C-8-15-14-22-14-31Z'); F(ctx, dim, 'M14-31C14-22 8-15 0-15C7-21 9-34 5-43C12-41 14-37 14-31Z'); F(ctx, lit, 'M-13-36Q-2-34 9-42Q2-45-5-43Q-11-41-13-36Z'); N(ctx, '#857857', 1.3, 'M-14-34Q0-33 11-41M-13-25Q0-21 14-27M-10-20Q0-17 10-21M-8-43Q4-42 13-36');
        F(ctx, '#1c1420', 'M-12-32L12-33L12-26L-12-25Z');
        glowing(ctx, '#3fe8ff', 9, () => { O(ctx, '#7ff4ff', -5.4, -29, 2.8, 2.1); O(ctx, '#7ff4ff', 5.4, -29.4, 2.8, 2.1); }); O(ctx, '#ffffff', -5.4, -29, 1.1); O(ctx, '#ffffff', 5.4, -29.4, 1.1);
        N(ctx, linen, 2.4, `M13-36Q20-34 ${22 + wave * 0.6}-25`); F(ctx, '#d69a24', 'M-14-37Q0-44 14-37L13-33.6Q0-40-13-33.6Z'); F(ctx, '#ffd76a', 'M-2.4-39L-3-46Q0-51 3-46L2.4-39Z');
        ctx.restore();
    }

    // Infernal Behemoth - armoured hell-bull with molten seams
    static drawInfernalBehemoth(ctx, cx, cy, animTick) {
        const { fill: F, line: N, oval: O, glowing } = CreatureKit;
        const b = Math.sin(animTick * 0.09), p = 0.5 + b * 0.5;
        ctx.save();
        ctx.translate(cx + 3, cy);
        ctx.save(); ctx.translate(38, -4); ctx.rotate(b * 0.07);
        N(ctx, '#4a0f12', 6, 'M0 0C12 2 18-6 16-18'); N(ctx, '#8c1f1f', 3, 'M0-1C11 1 16-6 15-17'); F(ctx, '#3a0a0e', 'M10-16L16-32L23-15L16-19Z');
        glowing(ctx, '#ff8a2a', 7, () => F(ctx, '#ff9a3a', `M13-24C10-31 15-35 15-${42 + b * 2}C21-36 23-30 19-24Z`)); ctx.restore();
        F(ctx, '#330a0d', 'M-14 14L-12 32L-17 42L-2 42L0 14ZM20 14L22 32L18 42L33 42L34 10Z');
        F(ctx, '#7d1b1c', `M-30-2C-30-24-10-${33 + b}  8-27C28-24 44-10 42 8C40 22 24 26 4 24C-16 28-30 16-30-2Z`); F(ctx, '#4f0f13', 'M-22 18C-6 26 20 26 34 18C42 12 43 4 42 0C34 14 10 18-22 18Z'); F(ctx, '#a92d27', 'M-10-26C6-32 24-24 32-14C18-19 2-19-12-17Z');
        F(ctx, '#e8dcc0', 'M-16-26L-14-40L-6-28ZM-3-29L2-44L8-28ZM11-27L18-40L21-24ZM24-22L32-32L33-15Z'); F(ctx, '#a8946c', 'M-11-28L-14-40L-6-28ZM4-29L2-44L8-28ZM17-26L18-40L21-24ZM29-19L32-32L33-15Z');
        glowing(ctx, '#ff7a20', 6 + p * 6, () => N(ctx, `rgba(255,${150 + p * 60 | 0},50,1)`, 2.6, 'M2-16L8-8L4 2L10 10M18-15L22-5L17 4L21 13M31-8L32 2L27 9')); N(ctx, '#fff0a8', 0.9, 'M2-16L8-8L4 2L10 10M18-15L22-5L17 4');
        F(ctx, '#7d1b1c', 'M-28 6L-6 8L-8 24L-7 34L-4 42L-26 42L-22 34L-24 22ZM22 0C40-2 42 14 35 22L37 33L41 42L20 42L25 33L22 20Z'); F(ctx, '#a92d27', 'M-26 8L-16 9L-19 24L-23 22ZM25 3C32 1 36 6 34 12C30 13 26 9 25 3Z');
        F(ctx, '#f2e6c8', 'M-26 42L-23 35L-20 42ZM-19 42L-16 35L-13 42ZM-12 42L-9 35L-5 42ZM20 42L23 35L26 42ZM27 42L30 35L33 42ZM34 42L37 35L41 42Z');
        ctx.translate(0, b * 0.8);
        F(ctx, '#5c1417', 'M-8-20C-26-28-46-20-48-4L-50 10L-40 20L-22 20L-8 12Z'); F(ctx, '#8c2321', 'M-10-19C-26-26-43-19-46-6L-36-8L-24-12Z'); F(ctx, '#3a0a0e', 'M-49 6L-20 4L-16 13L-24 18L-40 18Z');
        glowing(ctx, '#ff6a20', 8, () => F(ctx, '#ff8a30', 'M-44 9L-22 8L-24 14L-39 15Z')); F(ctx, '#fff0cf', 'M-48 5L-45 15L-42 5.6ZM-40 5.4L-38 11L-35 5ZM-33 5L-31 11L-28 4.8ZM-26 4.6L-23 14L-20 4ZM-41 18L-39 11L-36 18ZM-31 18L-29 11L-26 18Z');
        O(ctx, '#1d0507', -46, 0, 2, 1.5); O(ctx, '#1d0507', -40, -1, 1.8, 1.4);
        F(ctx, '#efe2c2', 'M-22-20C-26-36-44-38-54-28C-46-29-38-26-35-16ZM-10-18C-6-36 6-40 14-32C6-31 0-24 1-12Z'); F(ctx, '#a8946c', 'M-35-16C-38-26-46-29-54-28C-44-24-40-20-37-14ZM1-12C0-24 6-31 14-32C4-26 4-20 5-14Z'); N(ctx, '#8b7750', 1.1, 'M-29-32L-33-22M-39-34L-39-27M-5-28L1-23M2-34L4-28');
        F(ctx, '#3a0a0e', 'M-40-14L-28-9L-29-6L-41-9ZM-12-15L-22-9L-21-6L-11-10Z'); glowing(ctx, '#ffd040', 7, () => F(ctx, '#ffe36a', 'M-39-9L-30-6L-32-3L-38-5ZM-13-10L-20-6L-18-3L-14-5Z'));
        ctx.restore();
    }

    // 1. Field Slime (Plains Common) - Cute gelatinous emerald droplet
    static drawFieldSlime(ctx, cx, cy, animTick) {
        const squish = Math.sin(animTick * 0.15) * 4;
        const w = 38 + squish;
        const h = 32 - squish;
        const y = cy + 10;

        // Outer glow
        SpriteFinish.aura(ctx, cx, y, 54, '110,220,110', 0.3);

        // Dark green base/shadow
        ctx.fillStyle = '#2e7d32';
        ctx.beginPath();
        safeEllipse(ctx, cx, y + 4, w, h * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();

        // Main gelatinous body
        ctx.fillStyle = '#66bb6a';
        ctx.beginPath();
        ctx.moveTo(cx - w, y + 6);
        ctx.quadraticCurveTo(cx - w, y - h, cx, y - h - 10);
        ctx.quadraticCurveTo(cx + w, y - h, cx + w, y + 6);
        ctx.quadraticCurveTo(cx, y + h + 4, cx - w, y + 6);
        ctx.fill();

        // Top glossy specular highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.beginPath();
        safeEllipse(ctx, cx - 14, y - h + 2, 9, 5, -0.3, 0, Math.PI * 2);
        ctx.fill();

        // Cute eyes
        ctx.fillStyle = '#1b5e20';
        ctx.beginPath();
        ctx.arc(cx - 10, y - 4, 4, 0, Math.PI * 2);
        ctx.arc(cx + 10, y - 4, 4, 0, Math.PI * 2);
        ctx.fill();

        // Eye glints
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx - 11, y - 6, 1.5, 0, Math.PI * 2);
        ctx.arc(cx + 9, y - 6, 1.5, 0, Math.PI * 2);
        ctx.fill();

        // Cute smile
        ctx.strokeStyle = '#1b5e20';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, y + 2, 4, 0.2, Math.PI - 0.2);
        ctx.stroke();
    }

    // 4c. Giant Spider (Forest Tier 2) - 8-legged venomous forest arachnid with web strand & multi-eye cluster
    static drawGiantSpider(ctx, cx, cy, animTick) {
        const crawl = Math.sin(animTick * 0.22) * 3;
        const y = cy + 6 + Math.sin(animTick * 0.14) * 2;

        // Silken web thread descending from canopy above
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, 0);
        ctx.lineTo(cx, y - 12);
        ctx.stroke();

        // 8 jointed spider legs (4 per side, alternating crawl motion)
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        for (let i = 0; i < 4; i++) {
            const legShift = ((i % 2 === 0) ? crawl : -crawl) * 0.8;
            const spreadY = (i - 1.5) * 8;
            const kneeOut = 28 + (i === 1 || i === 2 ? 6 : 0);
            const footOut = 44 + (i === 1 || i === 2 ? 4 : -2);

            // Left leg (coxa -> knee -> tarsus)
            ctx.beginPath();
            ctx.moveTo(cx - 10, y + spreadY * 0.35);
            ctx.lineTo(cx - kneeOut, y - 12 + spreadY + legShift);
            ctx.lineTo(cx - footOut, y + 18 + spreadY * 0.9 - legShift);
            ctx.stroke();

            // Right leg
            ctx.beginPath();
            ctx.moveTo(cx + 10, y + spreadY * 0.35);
            ctx.lineTo(cx + kneeOut, y - 12 + spreadY - legShift);
            ctx.lineTo(cx + footOut, y + 18 + spreadY * 0.9 + legShift);
            ctx.stroke();
        }

        // Bulbous rear abdomen (opisthosoma)
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        safeEllipse(ctx, cx, y - 12, 21, 17, 0, 0, Math.PI * 2);
        ctx.fill();

        // Crimson warning hourglass / widow chevron on abdomen
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(cx - 6, y - 19);
        ctx.lineTo(cx + 6, y - 19);
        ctx.lineTo(cx, y - 12);
        ctx.lineTo(cx + 6, y - 5);
        ctx.lineTo(cx - 6, y - 5);
        ctx.lineTo(cx, y - 12);
        ctx.closePath();
        ctx.fill();

        // Front cephalothorax (head-thorax)
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        safeEllipse(ctx, cx, y + 6, 15, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        // Cluster of 8 glowing red spider eyes (2 large primary + 6 secondary)
        ctx.fillStyle = '#ff1744';
        ctx.shadowColor = '#ff1744';
        ctx.shadowBlur = 5;
        const eyeCoords = [
            [-5, 6, 2.6], [5, 6, 2.6],
            [-10, 4, 1.8], [10, 4, 1.8],
            [-7, 1, 1.6], [-2, 1, 1.6], [2, 1, 1.6], [7, 1, 1.6]
        ];
        for (const [ex, ey, er] of eyeCoords) {
            ctx.beginPath();
            ctx.arc(cx + ex, y + ey, er, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.shadowBlur = 0;

        // Curved venomous chelicerae / fangs
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(cx - 8, y + 15);
        ctx.quadraticCurveTo(cx - 10, y + 25, cx - 3, y + 26);
        ctx.lineTo(cx - 4, y + 15);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx + 8, y + 15);
        ctx.quadraticCurveTo(cx + 10, y + 25, cx + 3, y + 26);
        ctx.lineTo(cx + 4, y + 15);
        ctx.fill();

        // Green venom droplets on fang tips
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(cx - 3, y + 27, 2, 0, Math.PI * 2);
        ctx.arc(cx + 3, y + 27, 2, 0, Math.PI * 2);
        ctx.fill();
    }

    // 5. Treant (Forest Tier 3) - Ancient mossy great tree with solid outward-flaring trunk base & leafy crown
    static drawTreantSapling(ctx, cx, cy, animTick) {
        const sway = Math.sin(animTick * 0.1) * 2.5;
        const y = cy + 6;

        // Branch arms & leafy boughs extending from upper trunk
        ctx.fillStyle = '#4e342e';
        ctx.beginPath();
        ctx.moveTo(cx - 16, y - 6);
        ctx.lineTo(cx - 34, y - 10);
        ctx.lineTo(cx - 34, y - 2);
        ctx.lineTo(cx - 16, y + 2);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx + 16, y - 6);
        ctx.lineTo(cx + 34, y - 10);
        ctx.lineTo(cx + 34, y - 2);
        ctx.lineTo(cx + 16, y + 2);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#2e7d32';
        ctx.beginPath();
        ctx.arc(cx - 35, y - 8, 8, 0, Math.PI * 2);
        ctx.arc(cx + 35, y - 8, 8, 0, Math.PI * 2);
        ctx.fill();

        // Solid great tree trunk that expands smoothly outwards at the bottom (no separate legs or tail!)
        ctx.fillStyle = '#5d4037';
        ctx.beginPath();
        ctx.moveTo(cx - 18, y - 18);
        ctx.lineTo(cx + 18, y - 18);
        // Right side of trunk flaring smoothly outward to wide solid root base
        ctx.quadraticCurveTo(cx + 19, y + 14, cx + 34, y + 36);
        // Solid flat/slightly curved grounded tree base with gentle root flares
        ctx.quadraticCurveTo(cx + 16, y + 39, cx, y + 38);
        ctx.quadraticCurveTo(cx - 16, y + 39, cx - 34, y + 36);
        // Left side of trunk curving back up to canopy
        ctx.quadraticCurveTo(cx - 19, y + 14, cx - 18, y - 18);
        ctx.closePath();
        ctx.fill();

        // Subtle darker bark shading along flared base edges & woodgrain furrows
        ctx.strokeStyle = '#3e2723';
        ctx.lineWidth = 2;
        ctx.beginPath();
        // Left & right flared bark ridges on the solid trunk
        ctx.moveTo(cx - 12, y - 10);
        ctx.quadraticCurveTo(cx - 12, y + 16, cx - 22, y + 36);
        ctx.moveTo(cx - 3, y + 16);
        ctx.quadraticCurveTo(cx - 4, y + 28, cx - 8, y + 37);
        ctx.moveTo(cx + 4, y + 16);
        ctx.quadraticCurveTo(cx + 5, y + 28, cx + 9, y + 37);
        ctx.moveTo(cx + 12, y - 10);
        ctx.quadraticCurveTo(cx + 12, y + 16, cx + 22, y + 36);
        ctx.stroke();

        // Multi-layered lush green foliage canopy crown
        ctx.fillStyle = '#1b5e20';
        ctx.beginPath();
        ctx.arc(cx - 16 + sway, y - 24, 18, 0, Math.PI * 2);
        ctx.arc(cx + 16 + sway, y - 24, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2e7d32';
        ctx.beginPath();
        ctx.arc(cx - 10 + sway, y - 28, 17, 0, Math.PI * 2);
        ctx.arc(cx + 10 + sway, y - 28, 17, 0, Math.PI * 2);
        ctx.arc(cx + sway, y - 37, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4caf50';
        ctx.beginPath();
        ctx.arc(cx - 6 + sway, y - 34, 9, 0, Math.PI * 2);
        ctx.arc(cx + 8 + sway, y - 30, 8, 0, Math.PI * 2);
        ctx.fill();

        // Hollow glowing amber eye knots & jagged bark mouth
        ctx.fillStyle = '#ff8f00';
        ctx.shadowColor = '#ff8f00';
        ctx.shadowBlur = 6;
        ctx.beginPath();
        safeEllipse(ctx, cx - 8, y - 3, 4, 5, -0.15, 0, Math.PI * 2);
        safeEllipse(ctx, cx + 8, y - 3, 4, 5, 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.fillStyle = '#271914';
        ctx.beginPath();
        ctx.moveTo(cx - 9, y + 9);
        ctx.lineTo(cx, y + 6);
        ctx.lineTo(cx + 9, y + 9);
        ctx.lineTo(cx, y + 13);
        ctx.closePath();
        ctx.fill();
    }

    // 5b. Forest Witch (Forest Tier 4 Magical) - Wicked crone with angry/evil face, crooked witch hat, broomstaff & hex orb
    static drawForestWitch(ctx, cx, cy, animTick) {
        const floatY = Math.sin(animTick * 0.15) * 2.5;
        const y = cy + 6 + floatY;

        // Hexing purple/emerald ground mist
        ctx.fillStyle = 'rgba(168, 85, 247, 0.22)';
        ctx.beginPath();
        safeEllipse(ctx, cx, y + 26, 32, 10, 0, 0, Math.PI * 2);
        ctx.fill();

        // Layered dark violet witch robe skirt
        ctx.fillStyle = '#3b0764';
        ctx.beginPath();
        ctx.moveTo(cx - 14, y - 6);
        ctx.lineTo(cx - 24, y + 32);
        ctx.lineTo(cx + 24, y + 32);
        ctx.lineTo(cx + 14, y - 6);
        ctx.closePath();
        ctx.fill();

        // Purple bodice & shawl
        ctx.fillStyle = '#581c87';
        ctx.beginPath();
        safeRoundRect(ctx, cx - 15, y - 10, 30, 24, 6);
        ctx.fill();
        ctx.fillStyle = '#a855f7';
        ctx.fillRect(cx - 3, y - 8, 6, 38);

        // Pale green-tinged witch face & wild silver-gray hair
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(cx - 12, y - 18, 7, 0, Math.PI * 2);
        ctx.arc(cx + 12, y - 18, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#a3e635';
        ctx.beginPath();
        ctx.arc(cx, y - 20, 12, 0, Math.PI * 2);
        ctx.fill();

        // Angry / Evil glowing crimson-gold eyes
        ctx.fillStyle = '#dc2626';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 4;
        ctx.fillRect(cx - 8, y - 22, 5, 3.5);
        ctx.fillRect(cx + 3, y - 22, 5, 3.5);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(cx - 6, y - 21.5, 2, 2);
        ctx.fillRect(cx + 4, y - 21.5, 2, 2);
        ctx.shadowBlur = 0;

        // Sharp furrowed V-shaped angry eyebrows
        ctx.strokeStyle = '#1e1b4b';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(cx - 9, y - 25);
        ctx.lineTo(cx - 2, y - 21.5);
        ctx.moveTo(cx + 9, y - 25);
        ctx.lineTo(cx + 2, y - 21.5);
        ctx.stroke();

        // Hooked witch nose
        ctx.fillStyle = '#65a30d';
        ctx.beginPath();
        ctx.moveTo(cx, y - 20);
        ctx.lineTo(cx - 3, y - 15);
        ctx.lineTo(cx + 2, y - 15);
        ctx.closePath();
        ctx.fill();

        // Evil fanged scowl / wicked sneering mouth (curved downward with sharp teeth)
        ctx.fillStyle = '#1e1b4b';
        ctx.beginPath();
        ctx.moveTo(cx - 7, y - 11);
        ctx.quadraticCurveTo(cx, y - 16, cx + 7, y - 11);
        ctx.quadraticCurveTo(cx, y - 12, cx - 7, y - 11);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 4, y - 13.5, 2, 2.5);
        ctx.fillRect(cx + 2, y - 13.5, 2, 2.5);

        // Iconic wide-brimmed crooked pointed Witch Hat
        ctx.fillStyle = '#1e1b4b';
        ctx.beginPath();
        safeEllipse(ctx, cx, y - 28, 26, 6, -0.05, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx - 14, y - 29);
        ctx.quadraticCurveTo(cx - 4, y - 52, cx + 14, y - 58);
        ctx.quadraticCurveTo(cx + 8, y - 42, cx + 14, y - 29);
        ctx.closePath();
        ctx.fill();

        // Gold buckle hatband
        ctx.fillStyle = '#9333ea';
        ctx.fillRect(cx - 13, y - 33, 26, 4);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(cx - 4, y - 34, 8, 6);

        // Gnarled wooden broom/staff in right hand
        ctx.fillStyle = '#78350f';
        ctx.fillRect(cx + 20, y - 28, 4, 58);
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.moveTo(cx + 22, y + 22);
        ctx.lineTo(cx + 14, y + 36);
        ctx.lineTo(cx + 30, y + 36);
        ctx.closePath();
        ctx.fill();

        // Swirling green & violet hex orb floating above left hand
        const orbY = y - 8 + Math.sin(animTick * 0.25) * 3;
        ctx.fillStyle = '#22c55e';
        ctx.shadowColor = '#4ade80';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(cx - 26, orbY, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f0fdf4';
        ctx.beginPath();
        ctx.arc(cx - 28, orbY - 2, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    }

    // 5c. Forest Pixie (Forest Tier 4 Special) - Unseelie Dark Fairy with dusk-blue skin, tattered green/brown woodland dress, jagged dark-veined moth wings, thorn horns & sinister fae eyes
    static drawForestPixie(ctx, cx, cy, animTick) {
        const hover = Math.sin(animTick * 0.18) * 3.5;
        // Synchronous wingbeat (both left and right wings beat together!)
        const flap = Math.sin(animTick * 0.36) * 5;
        const y = cy + 2 + hover;

        // Shadowy Unseelie fae aura
        ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
        ctx.beginPath();
        ctx.arc(cx, y - 2, 37, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(34, 197, 94, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // 1. Four Jagged Dark-Fae Moth/Butterfly Wings (Symmetric & Dark-Veined!)
        // Upper Dark Fae Wings (obsidian-edged twilight emerald/teal with bioluminescent eyespots)
        ctx.fillStyle = 'rgba(6, 78, 59, 0.88)';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        // Upper Left Wing (sweeping up to a sharp dark-fairy tip)
        ctx.moveTo(cx - 5, y - 8);
        ctx.quadraticCurveTo(cx - 28, y - 38 + flap, cx - 50, y - 32 + flap);
        ctx.lineTo(cx - 42, y - 16 + flap * 0.7);
        ctx.lineTo(cx - 47, y - 8 + flap * 0.5);
        ctx.quadraticCurveTo(cx - 26, y - 1, cx - 6, y - 2);
        ctx.closePath();
        // Upper Right Wing (symmetric!)
        ctx.moveTo(cx + 5, y - 8);
        ctx.quadraticCurveTo(cx + 28, y - 38 + flap, cx + 50, y - 32 + flap);
        ctx.lineTo(cx + 42, y - 16 + flap * 0.7);
        ctx.lineTo(cx + 47, y - 8 + flap * 0.5);
        ctx.quadraticCurveTo(cx + 26, y - 1, cx + 6, y - 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Inner wing membrane veins & eerie glowing eyespots on upper wings
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx - 8, y - 6);
        ctx.lineTo(cx - 38, y - 24 + flap * 0.8);
        ctx.moveTo(cx - 8, y - 5);
        ctx.lineTo(cx - 34, y - 12 + flap * 0.5);
        ctx.moveTo(cx + 8, y - 6);
        ctx.lineTo(cx + 38, y - 24 + flap * 0.8);
        ctx.moveTo(cx + 8, y - 5);
        ctx.lineTo(cx + 34, y - 12 + flap * 0.5);
        ctx.stroke();

        ctx.fillStyle = '#4ade80';
        ctx.shadowColor = '#22c55e';
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(cx - 32, y - 22 + flap * 0.8, 3, 0, Math.PI * 2);
        ctx.arc(cx + 32, y - 22 + flap * 0.8, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Lower Swallowtail Dark Fae Wings (deep midnight-cyan with jagged tails)
        ctx.fillStyle = 'rgba(12, 74, 110, 0.86)';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        // Lower Left Wing
        ctx.moveTo(cx - 6, y - 1);
        ctx.lineTo(cx - 36, y + 6 + flap * 0.4);
        ctx.lineTo(cx - 32, y + 26 + flap * 0.4);
        ctx.lineTo(cx - 22, y + 17 + flap * 0.2);
        ctx.lineTo(cx - 18, y + 24 + flap * 0.2);
        ctx.lineTo(cx - 6, y + 8);
        ctx.closePath();
        // Lower Right Wing
        ctx.moveTo(cx + 6, y - 1);
        ctx.lineTo(cx + 36, y + 6 + flap * 0.4);
        ctx.lineTo(cx + 32, y + 26 + flap * 0.4);
        ctx.lineTo(cx + 22, y + 17 + flap * 0.2);
        ctx.lineTo(cx + 18, y + 24 + flap * 0.2);
        ctx.lineTo(cx + 6, y + 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 2. Flowing Midnight-Raven Hair behind shoulders
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.moveTo(cx - 11, y - 22);
        ctx.quadraticCurveTo(cx - 18, y - 8, cx - 15, y + 6);
        ctx.lineTo(cx + 15, y + 6);
        ctx.quadraticCurveTo(cx + 18, y - 8, cx + 11, y - 22);
        ctx.closePath();
        ctx.fill();

        // 3. Tapered Dusk-Blue Fae Legs & Clawed Arms
        ctx.fillStyle = '#0284c7';
        // Left & right tapered legs
        ctx.beginPath();
        ctx.moveTo(cx - 7, y + 14);
        ctx.lineTo(cx - 10, y + 32);
        ctx.lineTo(cx - 6, y + 34);
        ctx.lineTo(cx - 2, y + 14);
        ctx.closePath();
        ctx.moveTo(cx + 2, y + 14);
        ctx.lineTo(cx + 6, y + 34);
        ctx.lineTo(cx + 10, y + 32);
        ctx.lineTo(cx + 7, y + 14);
        ctx.closePath();
        ctx.fill();

        // Slender blue arms with dark clawed hands
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(cx - 8, y - 9);
        ctx.lineTo(cx - 23, y + 2);
        ctx.lineTo(cx - 20, y + 5);
        ctx.lineTo(cx - 7, y - 4);
        ctx.closePath();
        ctx.moveTo(cx + 8, y - 9);
        ctx.lineTo(cx + 23, y + 2);
        ctx.lineTo(cx + 20, y + 5);
        ctx.lineTo(cx + 7, y - 4);
        ctx.closePath();
        ctx.fill();

        // Dark fae claws on hands
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(cx - 22, y + 4, 2.5, 0, Math.PI * 2);
        ctx.arc(cx + 22, y + 4, 2.5, 0, Math.PI * 2);
        ctx.fill();

        // 4. Tattered Green & Brown Dark-Woodland Dress
        // Jagged layered dark forest-green skirt (#14532d outer, #15803d inner)
        ctx.fillStyle = '#14532d';
        ctx.beginPath();
        ctx.moveTo(cx - 10, y + 1);
        ctx.lineTo(cx - 17, y + 20);
        ctx.lineTo(cx - 10, y + 15);
        ctx.lineTo(cx - 5, y + 22);
        ctx.lineTo(cx, y + 16);
        ctx.lineTo(cx + 5, y + 22);
        ctx.lineTo(cx + 10, y + 15);
        ctx.lineTo(cx + 17, y + 20);
        ctx.lineTo(cx + 10, y + 1);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#15803d';
        ctx.beginPath();
        ctx.moveTo(cx - 8, y + 1);
        ctx.lineTo(cx - 12, y + 15);
        ctx.lineTo(cx - 6, y + 12);
        ctx.lineTo(cx, y + 18);
        ctx.lineTo(cx + 6, y + 12);
        ctx.lineTo(cx + 12, y + 15);
        ctx.lineTo(cx + 8, y + 1);
        ctx.closePath();
        ctx.fill();

        // Dark bark-brown thorny corset bodice with vine lacing & shoulder thorns
        ctx.fillStyle = '#3e2723';
        ctx.beginPath();
        ctx.moveTo(cx - 11, y - 10);
        ctx.lineTo(cx - 8, y + 2);
        ctx.lineTo(cx + 8, y + 2);
        ctx.lineTo(cx + 11, y - 10);
        ctx.closePath();
        ctx.fill();
        // Thorny dark-brown shoulder pads
        ctx.fillStyle = '#4e342e';
        ctx.beginPath();
        ctx.moveTo(cx - 8, y - 10);
        ctx.lineTo(cx - 16, y - 13);
        ctx.lineTo(cx - 10, y - 6);
        ctx.closePath();
        ctx.moveTo(cx + 8, y - 10);
        ctx.lineTo(cx + 16, y - 13);
        ctx.lineTo(cx + 10, y - 6);
        ctx.closePath();
        ctx.fill();
        // Green vine belt sash & corset lacing
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(cx - 9, y, 18, 2.5);
        ctx.strokeStyle = '#15803d';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx - 4, y - 8);
        ctx.lineTo(cx + 4, y - 3);
        ctx.moveTo(cx + 4, y - 8);
        ctx.lineTo(cx - 4, y - 3);
        ctx.stroke();

        // 5. Sculpted Angular Dusk-Blue Fae Head, Long Swept-Back Ears & Twisted Thorn Horns
        // Long razor-pointed blue fae ears
        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.moveTo(cx - 9, y - 19);
        ctx.lineTo(cx - 24, y - 25);
        ctx.lineTo(cx - 9, y - 14);
        ctx.closePath();
        ctx.moveTo(cx + 9, y - 19);
        ctx.lineTo(cx + 24, y - 25);
        ctx.lineTo(cx + 9, y - 14);
        ctx.closePath();
        ctx.fill();

        // Sculpted angular blue fae head (wider cheekbones tapering to a sharp elfin chin)
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(cx, y - 29);
        ctx.quadraticCurveTo(cx + 12, y - 29, cx + 11, y - 19);
        ctx.quadraticCurveTo(cx + 9, y - 12, cx, y - 9);
        ctx.quadraticCurveTo(cx - 9, y - 12, cx - 11, y - 19);
        ctx.quadraticCurveTo(cx - 12, y - 29, cx, y - 29);
        ctx.closePath();
        ctx.fill();

        // Dark raven bangs & twisted obsidian Thorn-Horns crown
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        // Swept hair bangs
        ctx.moveTo(cx - 11, y - 22);
        ctx.quadraticCurveTo(cx, y - 31, cx + 11, y - 22);
        ctx.lineTo(cx + 7, y - 25);
        ctx.lineTo(cx, y - 21);
        ctx.lineTo(cx - 7, y - 25);
        ctx.closePath();
        // Left & Right twisted dark fae thorn horns
        ctx.moveTo(cx - 7, y - 26);
        ctx.quadraticCurveTo(cx - 15, y - 36, cx - 11, y - 43);
        ctx.quadraticCurveTo(cx - 9, y - 35, cx - 3, y - 28);
        ctx.closePath();
        ctx.moveTo(cx + 7, y - 26);
        ctx.quadraticCurveTo(cx + 15, y - 36, cx + 11, y - 43);
        ctx.quadraticCurveTo(cx + 9, y - 35, cx + 3, y - 28);
        ctx.closePath();
        ctx.fill();

        // Slanted menacing glowing emerald-gold fae eyes & sharp dark brows
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.moveTo(cx - 8, y - 21);
        ctx.lineTo(cx - 2, y - 18.5);
        ctx.lineTo(cx - 3, y - 16);
        ctx.lineTo(cx - 9, y - 18);
        ctx.closePath();
        ctx.moveTo(cx + 8, y - 21);
        ctx.lineTo(cx + 2, y - 18.5);
        ctx.lineTo(cx + 3, y - 16);
        ctx.lineTo(cx + 9, y - 18);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#4ade80';
        ctx.shadowColor = '#22c55e';
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(cx - 5.5, y - 18.5, 1.8, 0, Math.PI * 2);
        ctx.arc(cx + 5.5, y - 18.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Wicked dark-fairy fanged smirk
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx - 4, y - 13.5);
        ctx.quadraticCurveTo(cx, y - 12, cx + 4.5, y - 14.5);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 3, y - 13.5, 1.3, 2);
        ctx.fillRect(cx + 2, y - 14, 1.3, 2);

        // Orbiting dark-emerald & twilight-cyan hex motes
        for (let i = 0; i < 4; i++) {
            const ang = (animTick * 0.12) + (i * Math.PI * 0.5);
            const sx = cx + Math.cos(ang) * 32;
            const sy = y + Math.sin(ang * 1.3) * 20;
            ctx.fillStyle = i % 2 === 0 ? '#22c55e' : '#38bdf8';
            ctx.beginPath();
            ctx.arc(sx, sy, 2, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // 5d. Elder Druid (Forest Boss) - Stag-antlered Archdruid in emerald vestments with living vine staff
    static drawElderDruid(ctx, cx, cy, animTick) {
        const bob = Math.sin(animTick * 0.12) * 2;
        const y = cy + 4 + bob;

        // Nature sanctuary rune circle at feet
        ctx.strokeStyle = 'rgba(34, 197, 94, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        safeEllipse(ctx, cx, y + 32, 36, 9, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Flowing bark-brown & deep emerald Archdruid robes
        ctx.fillStyle = '#14532d';
        ctx.beginPath();
        ctx.moveTo(cx - 18, y - 10);
        ctx.lineTo(cx - 26, y + 34);
        ctx.lineTo(cx + 26, y + 34);
        ctx.lineTo(cx + 18, y - 10);
        ctx.closePath();
        ctx.fill();

        // Golden Celtic/Druidic stole & leaf mantle
        ctx.fillStyle = '#15803d';
        ctx.beginPath();
        safeRoundRect(ctx, cx - 20, y - 12, 40, 14, 6);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(cx - 5, y - 10, 10, 42);
        ctx.fillStyle = '#166534';
        ctx.fillRect(cx - 2, y - 8, 4, 38);

        // Hooded head & flowing white-silver archdruid beard
        ctx.fillStyle = '#14532d';
        ctx.beginPath();
        ctx.arc(cx, y - 22, 15, 0, Math.PI * 2);
        ctx.fill();

        // Silver-white beard
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(cx - 10, y - 16);
        ctx.lineTo(cx, y + 4);
        ctx.lineTo(cx + 10, y - 16);
        ctx.closePath();
        ctx.fill();

        // Glowing emerald spirit eyes beneath hood
        ctx.fillStyle = '#4ade80';
        ctx.shadowColor = '#22c55e';
        ctx.shadowBlur = 8;
        ctx.fillRect(cx - 8, y - 23, 5, 3.5);
        ctx.fillRect(cx + 3, y - 23, 5, 3.5);
        ctx.shadowBlur = 0;

        // Majestic branching Stag Antler Crown
        ctx.strokeStyle = '#d6d3d1';
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        // Left antler + tines
        ctx.beginPath();
        ctx.moveTo(cx - 10, y - 32);
        ctx.quadraticCurveTo(cx - 28, y - 40, cx - 32, y - 54);
        ctx.moveTo(cx - 20, y - 38);
        ctx.lineTo(cx - 22, y - 50);
        ctx.moveTo(cx - 26, y - 44);
        ctx.lineTo(cx - 38, y - 46);
        ctx.stroke();
        // Right antler + tines
        ctx.beginPath();
        ctx.moveTo(cx + 10, y - 32);
        ctx.quadraticCurveTo(cx + 28, y - 40, cx + 32, y - 54);
        ctx.moveTo(cx + 20, y - 38);
        ctx.lineTo(cx + 22, y - 50);
        ctx.moveTo(cx + 26, y - 44);
        ctx.lineTo(cx + 38, y - 46);
        ctx.stroke();

        // Living Twisted Oak Staff with levitating Emerald Heartstone (right hand)
        ctx.fillStyle = '#78350f';
        ctx.fillRect(cx + 24, y - 32, 5, 66);
        // Wooden staff crescent cradle
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx + 26.5, y - 38, 9, 0.2, Math.PI - 0.2);
        ctx.stroke();
        // Glowing emerald crystal in staff crown
        ctx.fillStyle = '#22c55e';
        ctx.shadowColor = '#4ade80';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(cx + 26.5, y - 40, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Orbiting emerald leaves
        for (let i = 0; i < 4; i++) {
            const lx = cx - 28 + (i * 18) + Math.sin(animTick * 0.15 + i) * 5;
            const ly = y - 10 - ((animTick * 1.2 + i * 11) % 28);
            ctx.fillStyle = i % 2 === 0 ? '#4ade80' : '#fbbf24';
            ctx.beginPath();
            safeEllipse(ctx, lx, ly, 4, 2, 0.5, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // 6. Shadow Stalker (Forest Rare) - Obsidian panther with violet flame wisps
    static drawShadowStalker(ctx, cx, cy, animTick) {
        const floatY = Math.sin(animTick * 0.16) * 3;
        const y = cy + 4 + floatY;

        // Violet shadow flame aura
        ctx.fillStyle = 'rgba(156, 39, 176, 0.25)';
        ctx.beginPath();
        safeEllipse(ctx, cx, y + 2, 38, 26, 0, 0, Math.PI * 2);
        ctx.fill();

        // Shadow limbs
        ctx.fillStyle = '#120024';
        ctx.fillRect(cx - 24, y + 10, 8, 24);
        ctx.fillRect(cx + 16, y + 10, 8, 24);

        // Sleek panther body
        ctx.fillStyle = '#1e0836';
        ctx.beginPath();
        safeEllipse(ctx, cx, y + 4, 28, 16, 0, 0, Math.PI * 2);
        ctx.fill();

        // Head
        ctx.fillStyle = '#2c0c4d';
        ctx.beginPath();
        ctx.arc(cx - 16, y - 6, 16, 0, Math.PI * 2);
        ctx.fill();

        // Pointed ears
        ctx.fillStyle = '#120024';
        ctx.beginPath();
        ctx.moveTo(cx - 20, y - 18);
        ctx.lineTo(cx - 24, y - 28);
        ctx.lineTo(cx - 14, y - 18);
        ctx.fill();

        // Piercing violet eyes
        ctx.fillStyle = '#e040fb';
        ctx.shadowColor = '#e040fb';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(cx - 22, y - 8, 3.5, 0, Math.PI * 2);
        ctx.arc(cx - 10, y - 8, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Wispy flame particles
        for (let i = 0; i < 3; i++) {
            const px = cx + (i * 14) - 14 + Math.sin(animTick * 0.2 + i) * 4;
            const py = y - 10 - ((animTick * 2 + i * 10) % 20);
            ctx.fillStyle = 'rgba(186, 104, 200, 0.6)';
            ctx.fillRect(px, py, 3, 5);
        }
    }

    // 13. Mountain Drake (Mountain Common) - Winged crimson drake
    static drawMountainDrake(ctx, cx, cy, animTick) {
        const flap = Math.sin(animTick * 0.18) * 4;
        const y = cy + 4;

        // Leathery red wings
        ctx.fillStyle = '#b71c1c';
        ctx.beginPath();
        // Left wing
        ctx.moveTo(cx - 8, y);
        ctx.quadraticCurveTo(cx - 40, y - 24 + flap, cx - 48, y - 40 + flap);
        ctx.lineTo(cx - 36, y - 10);
        ctx.lineTo(cx - 8, y + 14);
        ctx.fill();
        // Right wing
        ctx.moveTo(cx + 8, y);
        ctx.quadraticCurveTo(cx + 40, y - 24 - flap, cx + 48, y - 40 - flap);
        ctx.lineTo(cx + 36, y - 10);
        ctx.lineTo(cx + 8, y + 14);
        ctx.fill();

        // Serpentine neck & body
        ctx.fillStyle = '#d32f2f';
        ctx.beginPath();
        safeEllipse(ctx, cx, y + 10, 22, 16, 0, 0, Math.PI * 2);
        ctx.fill();

        // Neck
        ctx.fillStyle = '#e53935';
        ctx.beginPath();
        ctx.moveTo(cx - 10, y + 6);
        ctx.quadraticCurveTo(cx - 20, y - 14, cx - 12, y - 26);
        ctx.lineTo(cx + 4, y - 24);
        ctx.quadraticCurveTo(cx - 4, y - 10, cx + 6, y + 6);
        ctx.fill();

        // Spiky spine ridge
        ctx.fillStyle = '#ffd700';
        for (let sy = y - 20; sy <= y + 6; sy += 8) {
            ctx.beginPath();
            ctx.moveTo(cx - 16, sy);
            ctx.lineTo(cx - 22, sy - 3);
            ctx.lineTo(cx - 14, sy + 3);
            ctx.fill();
        }

        // Horned drake head
        ctx.fillStyle = '#c62828';
        ctx.beginPath();
        safeEllipse(ctx, cx - 16, y - 28, 14, 9, -0.2, 0, Math.PI * 2);
        ctx.fill();

        // Blazing yellow slit eye
        ctx.fillStyle = '#ffea00';
        ctx.beginPath();
        ctx.arc(cx - 18, y - 30, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#000000';
        ctx.fillRect(cx - 19, y - 32, 1.5, 4);
    }

    // 14. Frost Wyvern (Mountains Tier 4) - Ferocious winged azure dragon with S-neck, ribbed bat-wings, toothed jaws & barbed tail
    static drawFrostWyvern(ctx, cx, cy, animTick) {
        const wingBeat = Math.sin(animTick * 0.16) * 5;
        const y = cy + 6;

        // Sinuous barbed dragon tail sweeping out behind
        ctx.strokeStyle = '#0369a1';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx + 12, y + 14);
        ctx.quadraticCurveTo(cx + 34, y + 26, cx + 46, y + 16);
        ctx.stroke();
        // Barbed tail spade at tip
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(cx + 44, y + 16);
        ctx.lineTo(cx + 54, y + 10);
        ctx.lineTo(cx + 50, y + 22);
        ctx.closePath();
        ctx.fill();

        // Synchronous bat-like ribbed Dragon Wings (both beat together!)
        // Wing membranes
        ctx.fillStyle = 'rgba(14, 165, 233, 0.78)';
        ctx.beginPath();
        // Left dragon wing membrane with scalloped bat-wing arches
        ctx.moveTo(cx - 8, y - 4);
        ctx.lineTo(cx - 34, y - 34 + wingBeat);
        ctx.lineTo(cx - 54, y - 24 + wingBeat);
        ctx.quadraticCurveTo(cx - 42, y - 8 + wingBeat * 0.6, cx - 38, y + 6 + wingBeat * 0.5);
        ctx.quadraticCurveTo(cx - 24, y + 4, cx - 10, y + 12);
        ctx.closePath();
        // Right dragon wing membrane
        ctx.moveTo(cx + 8, y - 4);
        ctx.lineTo(cx + 34, y - 34 + wingBeat);
        ctx.lineTo(cx + 54, y - 24 + wingBeat);
        ctx.quadraticCurveTo(cx + 42, y - 8 + wingBeat * 0.6, cx + 38, y + 6 + wingBeat * 0.5);
        ctx.quadraticCurveTo(cx + 24, y + 4, cx + 10, y + 12);
        ctx.closePath();
        ctx.fill();

        // Wing leading-edge bone spars & inner wing finger ribs
        ctx.strokeStyle = '#075985';
        ctx.lineWidth = 3;
        ctx.beginPath();
        // Left wing spars
        ctx.moveTo(cx - 8, y - 4);
        ctx.lineTo(cx - 34, y - 34 + wingBeat);
        ctx.lineTo(cx - 54, y - 24 + wingBeat);
        ctx.moveTo(cx - 34, y - 34 + wingBeat);
        ctx.lineTo(cx - 38, y + 6 + wingBeat * 0.5);
        ctx.moveTo(cx - 34, y - 34 + wingBeat);
        ctx.lineTo(cx - 24, y + 6 + wingBeat * 0.3);
        // Right wing spars
        ctx.moveTo(cx + 8, y - 4);
        ctx.lineTo(cx + 34, y - 34 + wingBeat);
        ctx.lineTo(cx + 54, y - 24 + wingBeat);
        ctx.moveTo(cx + 34, y - 34 + wingBeat);
        ctx.lineTo(cx + 38, y + 6 + wingBeat * 0.5);
        ctx.moveTo(cx + 34, y - 34 + wingBeat);
        ctx.lineTo(cx + 24, y + 6 + wingBeat * 0.3);
        ctx.stroke();

        // Taloned dragon hind legs
        ctx.fillStyle = '#0369a1';
        ctx.fillRect(cx - 14, y + 18, 7, 16);
        ctx.fillRect(cx + 8, y + 18, 7, 16);
        ctx.fillStyle = '#e0f2fe';
        for (const lx of [cx - 16, cx - 12, cx + 7, cx + 11]) {
            ctx.beginPath();
            ctx.moveTo(lx, y + 34);
            ctx.lineTo(lx - 2, y + 39);
            ctx.lineTo(lx + 2, y + 34);
            ctx.fill();
        }

        // Scaled dragon torso & segmented ice-blue belly plates
        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        safeEllipse(ctx, cx, y + 8, 20, 16, -0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#bae6fd';
        ctx.beginPath();
        safeEllipse(ctx, cx - 3, y + 9, 11, 12, -0.1, 0, Math.PI * 2);
        ctx.fill();
        // Horizontal belly scale lines
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.2;
        for (let by = y + 1; by <= y + 16; by += 4) {
            ctx.beginPath();
            ctx.moveTo(cx - 11, by);
            ctx.lineTo(cx + 5, by);
            ctx.stroke();
        }

        // Muscular S-curved dragon neck connecting chest to head
        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.moveTo(cx - 10, y - 2);
        ctx.quadraticCurveTo(cx - 16, y - 14, cx - 10, y - 24);
        ctx.lineTo(cx + 2, y - 22);
        ctx.quadraticCurveTo(cx - 2, y - 10, cx + 4, y + 2);
        ctx.closePath();
        ctx.fill();

        // Dorsal dragon spine spikes along neck
        ctx.fillStyle = '#e0f2fe';
        for (let sy = y - 20; sy <= y - 2; sy += 6) {
            ctx.beginPath();
            ctx.moveTo(cx + 1, sy);
            ctx.lineTo(cx + 8, sy - 3);
            ctx.lineTo(cx + 2, sy + 3);
            ctx.closePath();
            ctx.fill();
        }

        // Swept-back crystalline dragon horns
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.moveTo(cx - 6, y - 28);
        ctx.quadraticCurveTo(cx + 4, y - 38, cx + 16, y - 42);
        ctx.lineTo(cx - 1, y - 24);
        ctx.closePath();
        ctx.moveTo(cx - 2, y - 25);
        ctx.quadraticCurveTo(cx + 8, y - 31, cx + 18, y - 33);
        ctx.lineTo(cx + 1, y - 21);
        ctx.closePath();
        ctx.fill();

        // Sculpted dragon skull & elongated toothed upper snout
        ctx.fillStyle = '#0ea5e9';
        ctx.beginPath();
        ctx.moveTo(cx - 2, y - 28);
        ctx.lineTo(cx - 16, y - 30);
        ctx.lineTo(cx - 34, y - 23);
        ctx.lineTo(cx - 32, y - 18);
        ctx.lineTo(cx - 8, y - 18);
        ctx.closePath();
        ctx.fill();

        // Lower roaring dragon jaw
        ctx.fillStyle = '#0369a1';
        ctx.beginPath();
        ctx.moveTo(cx - 8, y - 18);
        ctx.lineTo(cx - 29, y - 13);
        ctx.lineTo(cx - 26, y - 10);
        ctx.lineTo(cx - 4, y - 14);
        ctx.closePath();
        ctx.fill();

        // Sharp white dragon fangs inside jaws
        ctx.fillStyle = '#ffffff';
        for (const fx of [cx - 28, cx - 23, cx - 18]) {
            ctx.beginPath();
            ctx.moveTo(fx, y - 19);
            ctx.lineTo(fx - 1, y - 15);
            ctx.lineTo(fx + 2, y - 19);
            ctx.fill();
        }

        // Fierce slitted golden-cyan dragon eye & angled brow ridge
        ctx.fillStyle = '#fef08a';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(cx - 13, y - 24, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx - 13.7, y - 26.5, 1.4, 5);
    }

    // 15h. Royal Griffin (Mountains Tier 1) - Majestic half-Eagle, half-Lion quadruped with lion hindquarters, tufted tail, feathered eagle forequarters & wings
    static drawRoyalGriffin(ctx, cx, cy, animTick) {
        const wingBeat = Math.sin(animTick * 0.18) * 5;
        const y = cy + 6;

        // Sweeping golden Lion Tail with dark-brown fur tuft at the tip
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(cx + 26, y + 4);
        ctx.quadraticCurveTo(cx + 46, y - 6, cx + 44, y - 20);
        ctx.stroke();
        ctx.fillStyle = '#78350f';
        ctx.beginPath();
        safeEllipse(ctx, cx + 44, y - 22, 5, 3.5, -0.4, 0, Math.PI * 2);
        ctx.fill();

        // Layered Feathered Eagle Wings rising from the shoulders (both wings beat in sync!)
        // Far wing (behind)
        ctx.fillStyle = '#b45309';
        ctx.beginPath();
        ctx.moveTo(cx - 2, y - 4);
        ctx.quadraticCurveTo(cx + 12, y - 38 + wingBeat, cx + 34, y - 44 + wingBeat);
        ctx.lineTo(cx + 24, y - 20 + wingBeat * 0.5);
        ctx.lineTo(cx + 8, y + 2);
        ctx.closePath();
        ctx.fill();

        // Near wing (layered golden & white primaries)
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(cx - 8, y - 2);
        ctx.quadraticCurveTo(cx - 6, y - 36 + wingBeat, cx + 22, y - 46 + wingBeat);
        ctx.lineTo(cx + 20, y - 34 + wingBeat * 0.8);
        ctx.lineTo(cx + 26, y - 28 + wingBeat * 0.6);
        ctx.lineTo(cx + 18, y - 18 + wingBeat * 0.4);
        ctx.lineTo(cx + 6, y + 6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.moveTo(cx - 6, y);
        ctx.quadraticCurveTo(cx - 2, y - 24 + wingBeat * 0.7, cx + 14, y - 30 + wingBeat * 0.7);
        ctx.lineTo(cx + 4, y + 4);
        ctx.closePath();
        ctx.fill();

        // 4 Quadruped Legs:
        // Rear Pair: Muscular Tawny-Gold Lion Hind Legs & Paws
        ctx.fillStyle = '#b45309';
        ctx.fillRect(cx + 10, y + 14, 7, 19);
        ctx.fillStyle = '#d97706';
        ctx.fillRect(cx + 18, y + 12, 8, 21);
        // Lion rear paws
        ctx.fillStyle = '#b45309';
        ctx.beginPath();
        safeEllipse(ctx, cx + 12, y + 34, 5, 3, 0, 0, Math.PI * 2);
        safeEllipse(ctx, cx + 21, y + 34, 5.5, 3, 0, 0, Math.PI * 2);
        ctx.fill();

        // Golden Muscular Lion Hindquarters & Haunches (Back Half of Body)
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        safeEllipse(ctx, cx + 8, y + 7, 22, 13, 0.05, 0, Math.PI * 2);
        ctx.fill();
        // Muscular lion thigh contour
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        safeEllipse(ctx, cx + 18, y + 7, 11, 11, -0.2, 0, Math.PI * 2);
        ctx.fill();

        // Front Pair: Golden Eagle-Scaled Forelegs & Sharp Raptor Talons
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(cx - 18, y + 14, 6, 18);
        ctx.fillRect(cx - 9, y + 15, 6, 17);
        // White feathered upper foreleg cuffs
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(cx - 15, y + 15, 5, 0, Math.PI * 2);
        ctx.arc(cx - 6, y + 16, 5, 0, Math.PI * 2);
        ctx.fill();
        // Curved black eagle talons on front feet
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 18, y + 32);
        ctx.lineTo(cx - 23, y + 35);
        ctx.moveTo(cx - 15, y + 32);
        ctx.lineTo(cx - 19, y + 36);
        ctx.moveTo(cx - 9, y + 32);
        ctx.lineTo(cx - 14, y + 35);
        ctx.stroke();

        // Snowy-White Feathered Eagle Chest & Neck Ruff (Front Half of Body overlapping Lion torso)
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(cx - 20, y - 10);
        ctx.quadraticCurveTo(cx - 24, y + 6, cx - 16, y + 16);
        ctx.lineTo(cx - 2, y + 14);
        ctx.lineTo(cx - 6, y + 6);
        ctx.lineTo(cx, y + 4);
        ctx.lineTo(cx - 4, y - 4);
        ctx.lineTo(cx + 2, y - 6);
        ctx.closePath();
        ctx.fill();

        // Sculpted White Eagle Head, Feathered Ear-Tufts & Fierce Hooked Raptor Beak
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        safeEllipse(ctx, cx - 17, y - 14, 13, 10, -0.15, 0, Math.PI * 2);
        ctx.fill();
        // Swept-back Griffin feathered crest & ear tufts
        ctx.beginPath();
        ctx.moveTo(cx - 12, y - 22);
        ctx.lineTo(cx - 2, y - 30);
        ctx.lineTo(cx - 6, y - 18);
        ctx.moveTo(cx - 8, y - 18);
        ctx.lineTo(cx + 2, y - 23);
        ctx.lineTo(cx - 5, y - 13);
        ctx.closePath();
        ctx.fill();

        // Hooked Golden Raptor Beak with curved tip
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(cx - 27, y - 18);
        ctx.quadraticCurveTo(cx - 40, y - 17, cx - 39, y - 8);
        ctx.lineTo(cx - 34, y - 11);
        ctx.lineTo(cx - 26, y - 10);
        ctx.closePath();
        ctx.fill();

        // Fierce amber raptor eye & angled eagle brow
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.arc(cx - 20, y - 15, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(cx - 20.5, y - 15, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 25, y - 18);
        ctx.lineTo(cx - 16, y - 16);
        ctx.stroke();
    }

    // 16. The Ancient Dragon (Final Mountains Boss) - Menacing colossal crimson & obsidian archdragon with synchronous ribbed wings, curved neck, horned fang-filled jaws & barbed tail
    static drawTheAncientDragon(ctx, cx, cy, animTick) {
        // Synchronous menacing wingbeat (BOTH wings rise and fall together — no alternating disco arms!)
        const wingBeat = Math.sin(animTick * 0.12) * 5;
        const breathe = Math.sin(animTick * 0.10) * 1.5;
        const y = cy + 6 + breathe;

        // 1. Coiled Spiked Dragon Tail sweeping around the right flank
        ctx.strokeStyle = '#7f1d1d';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx + 16, y + 18);
        ctx.quadraticCurveTo(cx + 46, y + 28, cx + 52, y + 8);
        ctx.stroke();
        // Lethal obsidian & gold barbed tail-blade
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(cx + 50, y + 10);
        ctx.lineTo(cx + 59, y - 2);
        ctx.lineTo(cx + 46, y + 3);
        ctx.closePath();
        ctx.fill();

        // 2. Colossal Ribbed Bat/Dragon Wings (Both wings beat symmetrically!)
        // Dark crimson leathery wing membranes with scalloped bat-wing webbing
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        // Left colossal wing membrane
        ctx.moveTo(cx - 12, y - 4);
        ctx.lineTo(cx - 38, y - 44 + wingBeat);
        ctx.lineTo(cx - 58, y - 34 + wingBeat);
        ctx.quadraticCurveTo(cx - 48, y - 14 + wingBeat * 0.7, cx - 48, y + 4 + wingBeat * 0.5);
        ctx.quadraticCurveTo(cx - 34, y + 2 + wingBeat * 0.3, cx - 28, y + 16);
        ctx.quadraticCurveTo(cx - 20, y + 10, cx - 12, y + 14);
        ctx.closePath();
        // Right colossal wing membrane
        ctx.moveTo(cx + 12, y - 4);
        ctx.lineTo(cx + 38, y - 44 + wingBeat);
        ctx.lineTo(cx + 58, y - 34 + wingBeat);
        ctx.quadraticCurveTo(cx + 48, y - 14 + wingBeat * 0.7, cx + 48, y + 4 + wingBeat * 0.5);
        ctx.quadraticCurveTo(cx + 34, y + 2 + wingBeat * 0.3, cx + 28, y + 16);
        ctx.quadraticCurveTo(cx + 20, y + 10, cx + 12, y + 14);
        ctx.closePath();
        ctx.fill();

        // Heavy crimson wing-arm bones & inner wing finger ribs
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        // Left wing bones & ribs
        ctx.moveTo(cx - 12, y - 4);
        ctx.lineTo(cx - 38, y - 44 + wingBeat);
        ctx.lineTo(cx - 58, y - 34 + wingBeat);
        ctx.moveTo(cx - 38, y - 44 + wingBeat);
        ctx.lineTo(cx - 48, y + 4 + wingBeat * 0.5);
        ctx.moveTo(cx - 38, y - 44 + wingBeat);
        ctx.lineTo(cx - 28, y + 16);
        // Right wing bones & ribs
        ctx.moveTo(cx + 12, y - 4);
        ctx.lineTo(cx + 38, y - 44 + wingBeat);
        ctx.lineTo(cx + 58, y - 34 + wingBeat);
        ctx.moveTo(cx + 38, y - 44 + wingBeat);
        ctx.lineTo(cx + 48, y + 4 + wingBeat * 0.5);
        ctx.moveTo(cx + 38, y - 44 + wingBeat);
        ctx.lineTo(cx + 28, y + 16);
        ctx.stroke();

        // Golden wing-joint thumb talons at the upper wing bends
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(cx - 38, y - 44 + wingBeat);
        ctx.lineTo(cx - 42, y - 53 + wingBeat);
        ctx.lineTo(cx - 34, y - 46 + wingBeat);
        ctx.closePath();
        ctx.moveTo(cx + 38, y - 44 + wingBeat);
        ctx.lineTo(cx + 42, y - 53 + wingBeat);
        ctx.lineTo(cx + 34, y - 46 + wingBeat);
        ctx.closePath();
        ctx.fill();

        // 3. Powerful Clawed Dragon Haunches & Talons gripping the ground
        ctx.fillStyle = '#991b1b';
        ctx.beginPath();
        safeRoundRect(ctx, cx - 24, y + 14, 12, 20, 5);
        safeRoundRect(ctx, cx + 12, y + 14, 12, 20, 5);
        ctx.fill();
        // Razor obsidian-gold dragon claws
        ctx.fillStyle = '#fef08a';
        for (const tx of [cx - 23, cx - 19, cx - 15, cx + 14, cx + 18, cx + 22]) {
            ctx.beginPath();
            ctx.moveTo(tx, y + 32);
            ctx.lineTo(tx - 2, y + 39);
            ctx.lineTo(tx + 2, y + 33);
            ctx.fill();
        }

        // 4. Broad Armored Crimson Dragon Torso & Segmented Golden Belly Scales
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath();
        safeEllipse(ctx, cx, y + 8, 25, 20, 0, 0, Math.PI * 2);
        ctx.fill();

        // Segmented golden-amber dragon chest & belly armor plates
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        safeEllipse(ctx, cx, y + 10, 14, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.6;
        for (let py = y - 2; py <= y + 20; py += 4.5) {
            ctx.beginPath();
            ctx.moveTo(cx - 11, py);
            ctx.quadraticCurveTo(cx, py + 2.5, cx + 11, py);
            ctx.stroke();
        }

        // 5. Muscular S-Curved Dragon Neck & Dorsal Spines
        ctx.fillStyle = '#991b1b';
        ctx.beginPath();
        ctx.moveTo(cx - 12, y - 4);
        ctx.quadraticCurveTo(cx - 16, y - 16, cx - 10, y - 26);
        ctx.lineTo(cx + 8, y - 26);
        ctx.quadraticCurveTo(cx + 14, y - 16, cx + 12, y - 4);
        ctx.closePath();
        ctx.fill();

        // Swept-back Obsidian & Gold Archdragon Horns
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        // Left great horn
        ctx.moveTo(cx - 10, y - 34);
        ctx.quadraticCurveTo(cx - 28, y - 48, cx - 34, y - 58);
        ctx.quadraticCurveTo(cx - 18, y - 46, cx - 4, y - 36);
        ctx.closePath();
        // Right great horn
        ctx.moveTo(cx + 10, y - 34);
        ctx.quadraticCurveTo(cx + 28, y - 48, cx + 34, y - 58);
        ctx.quadraticCurveTo(cx + 18, y - 46, cx + 4, y - 36);
        ctx.closePath();
        // Secondary lower cheek horns
        ctx.moveTo(cx - 13, y - 26);
        ctx.lineTo(cx - 27, y - 33);
        ctx.lineTo(cx - 12, y - 21);
        ctx.closePath();
        ctx.moveTo(cx + 13, y - 26);
        ctx.lineTo(cx + 27, y - 33);
        ctx.lineTo(cx + 12, y - 21);
        ctx.closePath();
        ctx.fill();

        // 6. Menacing Angular Dragon Skull, Snarling Snout & Fang-Filled Fiery Maw
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(cx, y - 40);
        ctx.lineTo(cx - 16, y - 32);
        ctx.lineTo(cx - 14, y - 16);
        ctx.lineTo(cx - 8, y - 10);
        ctx.lineTo(cx + 8, y - 10);
        ctx.lineTo(cx + 14, y - 16);
        ctx.lineTo(cx + 16, y - 32);
        ctx.closePath();
        ctx.fill();

        // Open glowing molten dragon maw & jagged interlocking white fangs
        ctx.fillStyle = '#450a0a';
        ctx.beginPath();
        ctx.moveTo(cx - 10, y - 18);
        ctx.lineTo(cx + 10, y - 18);
        ctx.lineTo(cx + 7, y - 11);
        ctx.lineTo(cx - 7, y - 11);
        ctx.closePath();
        ctx.fill();
        // Inner hellfire glow in throat
        ctx.fillStyle = '#f97316';
        ctx.shadowColor = '#f97316';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        safeEllipse(ctx, cx, y - 14.5, 5, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Sharp white dragon fangs
        ctx.fillStyle = '#ffffff';
        for (const fx of [cx - 8, cx - 4, cx + 2, cx + 6]) {
            ctx.beginPath();
            ctx.moveTo(fx, y - 18);
            ctx.lineTo(fx + 1, y - 14);
            ctx.lineTo(fx + 2.5, y - 18);
            ctx.fill();
        }

        // Smoldering nostrils on snout bridge
        ctx.fillStyle = '#450a0a';
        ctx.fillRect(cx - 4, y - 22, 2.5, 2);
        ctx.fillRect(cx + 1.5, y - 22, 2.5, 2);

        // Fierce angled predator reptile eyes with vertical black slits & heavy scowling brow plates
        ctx.fillStyle = '#fef08a';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(cx - 12, y - 29);
        ctx.lineTo(cx - 4, y - 26);
        ctx.lineTo(cx - 5, y - 24);
        ctx.lineTo(cx - 13, y - 26);
        ctx.closePath();
        ctx.moveTo(cx + 12, y - 29);
        ctx.lineTo(cx + 4, y - 26);
        ctx.lineTo(cx + 5, y - 24);
        ctx.lineTo(cx + 13, y - 26);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;

        // Vertical reptile slit pupils
        ctx.fillStyle = '#000000';
        ctx.fillRect(cx - 8.5, y - 28, 1.5, 3.5);
        ctx.fillRect(cx + 7, y - 28, 1.5, 3.5);

        // Heavy armored crimson brow ridge
        ctx.strokeStyle = '#450a0a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cx - 14, y - 31);
        ctx.lineTo(cx - 3, y - 27);
        ctx.moveTo(cx + 14, y - 31);
        ctx.lineTo(cx + 3, y - 27);
        ctx.stroke();

        // Molten embers & smoke rising from jaws
        for (let i = 0; i < 4; i++) {
            const ex = cx + Math.sin(animTick * 0.15 + i * 1.7) * 24;
            const ey = y - 22 - ((animTick * 1.4 + i * 12) % 28);
            ctx.fillStyle = i % 2 === 0 ? '#fbbf24' : '#ef4444';
            ctx.fillRect(ex, ey, 2.5, 2.5);
        }
    }

    static drawForsakenHero(ctx, mob, width = 120, height = 120, animTick = 0) {
        const cx = width / 2;
        const cy = height / 2;
        const pulse = Math.sin(animTick * 0.14) * 4;

        // Dark void-crimson corruption halo behind the Forsaken Hero
        ctx.save();
        ctx.fillStyle = 'rgba(127, 29, 29, 0.34)';
        ctx.beginPath();
        ctx.arc(cx, cy, 44 + pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 38 + pulse * 0.5, 0, Math.PI * 2);
        ctx.stroke();

        // Render the former hero's actual gear & wings horizontally mirrored facing the challenger!
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
        const proxy = (mob && mob.heroVisualProxy) ? mob.heroVisualProxy : { gear: {}, canFly: false };
        if (typeof HeroBattlerRenderer !== 'undefined') {
            HeroBattlerRenderer.drawHero(ctx, proxy, width, height, animTick);
        }
        ctx.restore();

        // Glowing crimson corrupted eyes (aligned with eye/visor line) & rising golden/crimson hoard embers
        const bob = Math.sin(animTick * 0.15) * 2;
        ctx.save();
        ctx.fillStyle = '#ef4444';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 7;
        ctx.fillRect(cx - 6.5, cy - 19.5 + bob, 3.6, 2.8);
        ctx.fillRect(cx + 2.5, cy - 19.5 + bob, 3.6, 2.8);
        ctx.shadowBlur = 0;

        for (let i = 0; i < 5; i++) {
            const ex = cx + Math.sin(animTick * 0.12 + i * 1.4) * 32;
            const ey = cy + 28 - ((animTick * 1.1 + i * 16) % 72);
            ctx.fillStyle = i % 2 === 0 ? '#fbbf24' : '#ef4444';
            ctx.fillRect(ex, ey, 3, 3);
        }
        ctx.restore();
    }
}

class HeroBattlerRenderer {
    static resolveAppearance(player) {
        const raw = player && player.appearance ? player.appearance : null;
        if (typeof HeroAppearance !== 'undefined' && typeof HeroAppearance.resolvePalette === 'function') {
            return HeroAppearance.resolvePalette(raw);
        }
        return {
            bodyType: 'boy', bottomType: 'pants',
            skin: '#ffcc99', skinShade: '#e2a36b',
            hairStyle: 'parted', hair: '#5d4037', hairHighlight: '#8d6e63',
            shirt: '#8d6e63', shirtTrim: '#bcaaa4',
            bottom: '#4e342e', bottomShade: '#36211c',
            shoe: '#3e2723', shoeTrim: '#5d4037',
            buckleStyle: 'square', buckle: '#fbbf24', buckleRim: '#fef08a'
        };
    }

    static drawHairBack(ctx, cx, headY, pal, headR = 14, animTick = 0) {
        const style = pal.hairStyle;
        const sway = Math.sin(animTick * 0.14) * 1.6;
        ctx.save();
        ctx.fillStyle = pal.hair;
        ctx.strokeStyle = 'rgba(0,0,0,0.28)';
        ctx.lineWidth = Math.max(0.8, headR * 0.08);

        if (style === 'long_straight') {
            // Flowing shoulder-length hair curtain framing behind head & shoulders
            ctx.beginPath();
            ctx.moveTo(cx - headR * 1.06, headY - headR * 0.25);
            ctx.quadraticCurveTo(cx - headR * 1.28 + sway * 0.4, headY + headR * 0.95, cx - headR * 1.08 + sway, headY + headR * 2.02);
            ctx.quadraticCurveTo(cx, headY + headR * 2.22, cx + headR * 1.08 + sway, headY + headR * 2.02);
            ctx.quadraticCurveTo(cx + headR * 1.28 + sway * 0.4, headY + headR * 0.95, cx + headR * 1.06, headY - headR * 0.25);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Subtle glossy sheen streaks
            ctx.strokeStyle = pal.hairHighlight;
            ctx.lineWidth = Math.max(1, headR * 0.11);
            ctx.beginPath();
            ctx.moveTo(cx - headR * 0.85, headY + headR * 0.4);
            ctx.lineTo(cx - headR * 0.88 + sway * 0.6, headY + headR * 1.55);
            ctx.moveTo(cx + headR * 0.85, headY + headR * 0.4);
            ctx.lineTo(cx + headR * 0.88 + sway * 0.6, headY + headR * 1.55);
            ctx.stroke();
        } else if (style === 'ponytail') {
            // High arched ponytail swaying behind the right side of the head
            const px = cx + headR * 0.82;
            const py = headY - headR * 0.55;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.quadraticCurveTo(px + headR * 0.95, py - headR * 0.15, px + headR * 0.82 + sway, py + headR * 1.45);
            ctx.quadraticCurveTo(px + headR * 0.42 + sway * 0.6, py + headR * 1.65, px + headR * 0.15, py + headR * 0.72);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Highlight strand
            ctx.strokeStyle = pal.hairHighlight;
            ctx.lineWidth = Math.max(1, headR * 0.12);
            ctx.beginPath();
            ctx.moveTo(px + headR * 0.25, py + headR * 0.15);
            ctx.quadraticCurveTo(px + headR * 0.62, py + headR * 0.45, px + headR * 0.58 + sway * 0.7, py + headR * 1.15);
            ctx.stroke();
            // Hair tie band
            ctx.fillStyle = pal.shirtTrim || '#fbbf24';
            ctx.beginPath();
            safeEllipse(ctx, px + headR * 0.14, py + headR * 0.12, headR * 0.24, headR * 0.16, 0.5, 0, Math.PI * 2);
            ctx.fill();
        } else if (style === 'twin_tails') {
            // Symmetrical bouncing twin tails on left & right sides
            for (const dir of [-1, 1]) {
                const tx = cx + dir * headR * 0.88;
                const ty = headY - headR * 0.35;
                ctx.fillStyle = pal.hair;
                ctx.beginPath();
                ctx.moveTo(tx, ty);
                ctx.quadraticCurveTo(tx + dir * headR * 0.72, ty + headR * 0.1, tx + dir * headR * 0.58 + sway * 0.7, ty + headR * 1.38);
                ctx.quadraticCurveTo(tx + dir * headR * 0.22 + sway * 0.4, ty + headR * 1.42, tx - dir * headR * 0.04, ty + headR * 0.52);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                // Hair ribbon tie
                ctx.fillStyle = pal.shirtTrim || '#fbbf24';
                ctx.beginPath();
                ctx.arc(tx + dir * headR * 0.08, ty + headR * 0.08, headR * 0.18, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (style === 'bob_cut') {
            // Smooth chin-length rounded bob curving inward beneath cheeks
            ctx.beginPath();
            ctx.moveTo(cx - headR * 1.08, headY - headR * 0.2);
            ctx.quadraticCurveTo(cx - headR * 1.24, headY + headR * 0.85, cx - headR * 0.72, headY + headR * 1.16);
            ctx.lineTo(cx + headR * 0.72, headY + headR * 1.16);
            ctx.quadraticCurveTo(cx + headR * 1.24, headY + headR * 0.85, cx + headR * 1.08, headY - headR * 0.2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        } else if (style === 'curly_afro') {
            // Lush back halo of soft curls framing the head
            const puffs = [
                [-0.98, -0.35, 0.56], [0.98, -0.35, 0.56],
                [-1.02, 0.22, 0.48],  [1.02, 0.22, 0.48],
                [-0.74, -0.82, 0.58], [0.74, -0.82, 0.58],
                [0, -1.04, 0.62]
            ];
            for (const [ox, oy, rr] of puffs) {
                ctx.beginPath();
                ctx.arc(cx + ox * headR, headY + oy * headR, rr * headR, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (style === 'braid') {
            // Woven side braid draping over right shoulder
            const bxBase = cx + headR * 0.78;
            const byBase = headY + headR * 0.15;
            for (let seg = 0; seg < 5; seg++) {
                const sx = bxBase + Math.sin(seg * 0.9) * (headR * 0.12) + sway * (seg * 0.16);
                const sy = byBase + seg * (headR * 0.36);
                ctx.fillStyle = seg % 2 === 0 ? pal.hair : pal.hairHighlight;
                ctx.beginPath();
                safeEllipse(ctx, sx, sy, headR * 0.28, headR * 0.22, seg % 2 === 0 ? 0.35 : -0.35, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            }
            // Braid end tie & tassel
            const endX = bxBase + sway * 0.75;
            const endY = byBase + 5 * (headR * 0.36);
            ctx.fillStyle = pal.buckle || '#fbbf24';
            ctx.fillRect(endX - headR * 0.18, endY - headR * 0.14, headR * 0.36, headR * 0.16);
            ctx.fillStyle = pal.hair;
            ctx.beginPath();
            ctx.moveTo(endX - headR * 0.16, endY);
            ctx.lineTo(endX, endY + headR * 0.42);
            ctx.lineTo(endX + headR * 0.16, endY);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    }

    static drawHairFront(ctx, cx, headY, pal, headR = 14) {
        const style = pal.hairStyle;
        ctx.save();
        ctx.fillStyle = pal.hair;

        if (style === 'bald') {
            // Subtle matte crown sheen (not overly shiny/plastic)
            ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
            ctx.beginPath();
            safeEllipse(ctx, cx - headR * 0.28, headY - headR * 0.54, headR * 0.28, headR * 0.12, -0.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            return;
        }

        if (style === 'short_spiky') {
            // Energetic spiky adventurer crown
            ctx.beginPath();
            ctx.arc(cx, headY - headR * 0.15, headR * 1.02, Math.PI * 0.96, Math.PI * 2.04);
            ctx.lineTo(cx + headR * 0.92, headY - headR * 0.12);
            ctx.lineTo(cx + headR * 0.56, headY - headR * 0.46);
            ctx.lineTo(cx + headR * 0.24, headY - headR * 0.16);
            ctx.lineTo(cx - headR * 0.08, headY - headR * 0.5);
            ctx.lineTo(cx - headR * 0.44, headY - headR * 0.16);
            ctx.lineTo(cx - headR * 0.88, headY - headR * 0.12);
            ctx.closePath();
            ctx.fill();
            // Upward crown spikes
            const spikes = [
                [-0.78, -0.62, -1.06, -1.16, -0.34, -0.95],
                [-0.36, -0.92, -0.26, -1.48,  0.14, -0.96],
                [ 0.12, -0.96,  0.42, -1.44,  0.58, -0.86],
                [ 0.52, -0.82,  1.05, -1.14,  0.90, -0.48]
            ];
            for (const [x1, y1, tx, ty, x2, y2] of spikes) {
                ctx.beginPath();
                ctx.moveTo(cx + x1 * headR, headY + y1 * headR);
                ctx.lineTo(cx + tx * headR, headY + ty * headR);
                ctx.lineTo(cx + x2 * headR, headY + y2 * headR);
                ctx.closePath();
                ctx.fill();
            }
            // Highlight accent
            ctx.strokeStyle = pal.hairHighlight;
            ctx.lineWidth = Math.max(1, headR * 0.11);
            ctx.beginPath();
            ctx.moveTo(cx - headR * 0.25, headY - headR * 1.24);
            ctx.lineTo(cx - headR * 0.04, headY - headR * 0.82);
            ctx.moveTo(cx + headR * 0.36, headY - headR * 1.22);
            ctx.lineTo(cx + headR * 0.42, headY - headR * 0.78);
            ctx.stroke();
        } else if (style === 'parted') {
            // Classic neat side-part with swooping fringe
            ctx.beginPath();
            ctx.arc(cx, headY - headR * 0.18, headR * 1.05, Math.PI * 0.92, Math.PI * 2.08);
            ctx.quadraticCurveTo(cx + headR * 0.65, headY - headR * 0.22, cx + headR * 0.22, headY - headR * 0.52);
            ctx.quadraticCurveTo(cx - headR * 0.28, headY - headR * 0.14, cx - headR * 1.02, headY - headR * 0.18);
            ctx.closePath();
            ctx.fill();
            // Shine arc
            ctx.strokeStyle = pal.hairHighlight;
            ctx.lineWidth = Math.max(1.1, headR * 0.12);
            ctx.beginPath();
            ctx.arc(cx - headR * 0.1, headY - headR * 0.35, headR * 0.65, Math.PI * 1.15, Math.PI * 1.72);
            ctx.stroke();
        } else if (style === 'long_straight' || style === 'braid') {
            // Full smooth dome with graceful parted forehead bangs
            ctx.beginPath();
            ctx.arc(cx, headY - headR * 0.18, headR * 1.06, Math.PI * 0.88, Math.PI * 2.12);
            ctx.quadraticCurveTo(cx + headR * 0.52, headY - headR * 0.18, cx, headY - headR * 0.52);
            ctx.quadraticCurveTo(cx - headR * 0.52, headY - headR * 0.18, cx - headR * 1.04, headY - headR * 0.08);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = pal.hairHighlight;
            ctx.lineWidth = Math.max(1, headR * 0.12);
            ctx.beginPath();
            ctx.arc(cx, headY - headR * 0.26, headR * 0.72, Math.PI * 1.18, Math.PI * 1.82);
            ctx.stroke();
        } else if (style === 'ponytail') {
            // Swept-back crown with clean hairline & temple wisps
            ctx.beginPath();
            ctx.arc(cx, headY - headR * 0.2, headR * 1.04, Math.PI * 0.94, Math.PI * 2.06);
            ctx.quadraticCurveTo(cx, headY - headR * 0.56, cx - headR * 1.0, headY - headR * 0.14);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = pal.hairHighlight;
            ctx.lineWidth = Math.max(1, headR * 0.12);
            ctx.beginPath();
            ctx.arc(cx, headY - headR * 0.3, headR * 0.68, Math.PI * 1.2, Math.PI * 1.8);
            ctx.stroke();
        } else if (style === 'twin_tails' || style === 'bob_cut') {
            // Smooth rounded crown with cute straight/soft bangs across brow
            ctx.beginPath();
            ctx.arc(cx, headY - headR * 0.16, headR * 1.07, Math.PI * 0.9, Math.PI * 2.1);
            ctx.lineTo(cx + headR * 0.98, headY - headR * 0.12);
            ctx.quadraticCurveTo(cx + headR * 0.42, headY - headR * 0.28, cx, headY - headR * 0.26);
            ctx.quadraticCurveTo(cx - headR * 0.42, headY - headR * 0.28, cx - headR * 0.98, headY - headR * 0.12);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = pal.hairHighlight;
            ctx.lineWidth = Math.max(1, headR * 0.12);
            ctx.beginPath();
            ctx.arc(cx, headY - headR * 0.28, headR * 0.72, Math.PI * 1.18, Math.PI * 1.82);
            ctx.stroke();
        } else if (style === 'curly_afro') {
            // Fluffy front crown curls across the forehead
            const topCurls = [
                [-0.68, -0.74, 0.44], [-0.22, -0.92, 0.46],
                [ 0.26, -0.90, 0.46], [ 0.70, -0.72, 0.44],
                [-0.45, -0.52, 0.34], [ 0.02, -0.58, 0.36], [ 0.46, -0.52, 0.34]
            ];
            for (const [ox, oy, rr] of topCurls) {
                ctx.fillStyle = pal.hair;
                ctx.beginPath();
                ctx.arc(cx + ox * headR, headY + oy * headR, rr * headR, 0, Math.PI * 2);
                ctx.fill();
            }
            // Bright curl highlights
            ctx.strokeStyle = pal.hairHighlight;
            ctx.lineWidth = Math.max(1, headR * 0.11);
            for (const [ox, oy, rr] of [[-0.48, -0.82, 0.2], [0.06, -0.96, 0.22], [0.54, -0.78, 0.2]]) {
                ctx.beginPath();
                ctx.arc(cx + ox * headR, headY + oy * headR, rr * headR, Math.PI * 1.1, Math.PI * 1.8);
                ctx.stroke();
            }
        } else if (style === 'mohawk') {
            // Bold tall central crest along top of head
            ctx.beginPath();
            ctx.moveTo(cx - headR * 0.32, headY - headR * 0.42);
            ctx.lineTo(cx - headR * 0.38, headY - headR * 1.48);
            ctx.lineTo(cx - headR * 0.10, headY - headR * 1.32);
            ctx.lineTo(cx, headY - headR * 1.62);
            ctx.lineTo(cx + headR * 0.14, headY - headR * 1.32);
            ctx.lineTo(cx + headR * 0.38, headY - headR * 1.48);
            ctx.lineTo(cx + headR * 0.32, headY - headR * 0.42);
            ctx.closePath();
            ctx.fill();
            // Highlight center streak
            ctx.fillStyle = pal.hairHighlight;
            ctx.fillRect(cx - headR * 0.08, headY - headR * 1.44, headR * 0.16, headR * 0.88);
        }
        ctx.restore();
    }

    static drawBeltBuckle(ctx, cx, by, style, color, rim, scale = 1) {
        ctx.save();
        ctx.translate(cx, by);
        ctx.scale(scale, scale);
        ctx.fillStyle = color;
        ctx.strokeStyle = rim || '#fef08a';
        ctx.lineWidth = 1.25;

        if (style === 'round') {
            ctx.beginPath();
            ctx.arc(0, 0, 4.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#271712';
            ctx.beginPath();
            ctx.arc(0, 0, 2.0, 0, Math.PI * 2);
            ctx.fill();
        } else if (style === 'diamond') {
            ctx.beginPath();
            ctx.moveTo(0, -5.2);
            ctx.lineTo(5.6, 0);
            ctx.lineTo(0, 5.2);
            ctx.lineTo(-5.6, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = rim || '#ffffff';
            ctx.beginPath();
            ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
            ctx.fill();
        } else if (style === 'shield') {
            ctx.beginPath();
            ctx.moveTo(-4.4, -4.0);
            ctx.lineTo(4.4, -4.0);
            ctx.lineTo(4.0, 1.4);
            ctx.lineTo(0, 5.2);
            ctx.lineTo(-4.0, 1.4);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#271712';
            ctx.fillRect(-1, -2.2, 2, 4.4);
        } else if (style === 'star') {
            ctx.beginPath();
            for (let i = 0; i < 8; i++) {
                const rad = (i % 2 === 0) ? 5.6 : 2.3;
                const a = (i * Math.PI) / 4 - Math.PI / 2;
                const px = Math.cos(a) * rad;
                const py = Math.sin(a) * rad;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        } else if (style === 'double_ring') {
            ctx.lineWidth = 2.0;
            ctx.strokeStyle = color;
            ctx.beginPath();
            ctx.arc(-2.6, 0, 3.2, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(2.6, 0, 3.2, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = rim || '#fef08a';
            ctx.beginPath();
            ctx.arc(0, 0, 1.3, 0, Math.PI * 2);
            ctx.fill();
        } else if (style === 'bar_clasp') {
            ctx.beginPath();
            safeRoundRect(ctx, -6.5, -3.2, 13, 6.4, 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#271712';
            ctx.fillRect(-2.5, -1.2, 5, 2.4);
            ctx.fillStyle = rim || '#ffffff';
            ctx.beginPath();
            ctx.arc(-4.6, 0, 1.0, 0, Math.PI * 2);
            ctx.arc(4.6, 0, 1.0, 0, Math.PI * 2);
            ctx.fill();
        } else {
            // Classic hollow square adventurer buckle
            ctx.beginPath();
            safeRoundRect(ctx, -4.6, -3.8, 9.2, 7.6, 1.5);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#271712';
            ctx.fillRect(-2.2, -1.7, 4.4, 3.4);
            ctx.fillStyle = rim || '#fef08a';
            ctx.fillRect(-2.2, -0.6, 2.4, 1.2);
        }
        ctx.restore();
    }

    static drawPortrait(ctx, player, width = 48, height = 48) {
        if (!ctx) return;
        ctx.clearRect(0, 0, width, height);
        ctx.save();
        // Frame tightly on the hero's head, headgear, cloak collar, amulet, and upper chest
        const scale = (width / 120) * 1.82;
        ctx.translate(width / 2, height * 0.72);
        ctx.scale(scale, scale);
        ctx.translate(-60, -48);
        HeroBattlerRenderer.drawHero(ctx, player, 120, 120, 0, { skipGroundShadow: true, isPortrait: true });
        ctx.restore();
    }

    // =========================================================================
    // 5-REGION PROGRESSIVE VISUAL THEMES & FULL 9-SLOT ACCURATE GEAR ENGINE
    // =========================================================================
    static getItemId(item) {
        if (!item) return '';
        if (item.isGoodmanKnife) return 'goodman_knife';
        return String(item.templateId || item.canonicalTemplateId || item.catalogId || item.id || '').toLowerCase();
    }

    static getGearSlots(player) {
        const eq = (player && player.equipment) ? player.equipment : {};
        const g = (player && player.gear) ? player.gear : {};
        return {
            head:     eq.head     || g.head     || null,
            chest:    eq.chest    || g.chest    || null,
            legs:     eq.trousers || g.legs     || g.trousers || null,
            feet:     eq.boots    || g.feet     || g.boots    || null,
            back:     eq.cloak    || g.back     || g.cloak    || null,
            neck:     eq.amulet   || g.neck     || g.amulet   || null,
            ring:     eq.ring     || g.ring     || null,
            mainHand: eq.mainHand || g.mainHand || null,
            offHand:  eq.offHand  || g.offHand  || null
        };
    }

    static isItemArrows(item) {
        if (!item) return false;
        const id = HeroBattlerRenderer.getItemId(item);
        return item.subtype === 'arrows' || id === 'wooden_arrows' || id === 'bodkin_arrows' || id.includes('arrow');
    }

    static isItemShield(item) {
        if (!item) return false;
        const id = HeroBattlerRenderer.getItemId(item);
        return item.subtype === 'shield' || !!item.isShield || id.includes('shield') || id.includes('buckler') || id.includes('targe') || id.includes('aegis');
    }

    static isItemEnclosedHelm(item) {
        if (!item) return false;
        const id = HeroBattlerRenderer.getItemId(item);
        return id === 'knight_helm' || id === 'warlord_helm' || id === 'inquisitor_helm' || id === 'skirmisher_helm';
    }

    static isItemOpenCrown(item) {
        if (!item) return false;
        const id = HeroBattlerRenderer.getItemId(item);
        return id === 'sage_circlet' || id === 'spellweaver_crown';
    }

    static getRegionGearPalette(item) {
        const rawRegion = (item && item.region) ? String(item.region) : '';
        const tierNum = (item && item.tier) ? Number(item.tier) : 1;
        let region = rawRegion;
        if (!region) {
            if (tierNum >= 5) region = 'Mountains';
            else if (tierNum === 4) region = 'Hills';
            else if (tierNum === 3) region = 'Desert';
            else if (tierNum === 2) region = 'Forest';
            else region = 'Plains';
        }
        const palettes = {
            Plains: {
                region: 'Plains', tier: 1,
                metal: '#8e98a1', metalHi: '#bfc7cf', metalDark: '#58626b',
                leather: '#8a6949', leatherDark: '#59422b',
                cloth: '#7a7162', clothDark: '#524b40',
                trim: '#a9977b', accent: '#c4b59b',
                gem: '#b6c0c9', glow: null,
                wood: '#7a5230', woodDark: '#4a2f1a',
                feather: '#d6cec0'
            },
            Forest: {
                region: 'Forest', tier: 2,
                metal: '#3c8d60', metalHi: '#86efac', metalDark: '#1c4d32',
                leather: '#5c4128', leatherDark: '#332213',
                cloth: '#15803d', clothDark: '#14532d',
                trim: '#4ade80', accent: '#d4a259',
                gem: '#34d399', glow: 'rgba(52, 211, 153, 0.48)',
                wood: '#6d4423', woodDark: '#3b220f',
                feather: '#4ade80'
            },
            Desert: {
                region: 'Desert', tier: 3,
                metal: '#e5a832', metalHi: '#fef08a', metalDark: '#925b10',
                leather: '#c2712c', leatherDark: '#7a3e11',
                cloth: '#d97706', clothDark: '#8c3b09',
                trim: '#fef3c7', accent: '#fbbf24',
                gem: '#f43f5e', glow: 'rgba(251, 191, 36, 0.58)',
                wood: '#b46926', woodDark: '#6b380e',
                feather: '#fde047'
            },
            Hills: {
                region: 'Hills', tier: 4,
                metal: '#648ec8', metalHi: '#e0f2fe', metalDark: '#26416b',
                leather: '#354b6e', leatherDark: '#1b2840',
                cloth: '#1d4ed8', clothDark: '#1e3a8a',
                trim: '#e2e8f0', accent: '#38bdf8',
                gem: '#38bdf8', glow: 'rgba(56, 189, 248, 0.72)',
                wood: '#475569', woodDark: '#1e293b',
                feather: '#7dd3fc'
            },
            Mountains: {
                region: 'Mountains', tier: 5,
                metal: '#241c2b', metalHi: '#f5ead6', metalDark: '#0c0810',
                leather: '#4b1626', leatherDark: '#220811',
                cloth: '#881337', clothDark: '#4a0418',
                trim: '#f5ead6', accent: '#fbbf24',
                gem: '#ff3b1f', glow: 'rgba(255, 68, 34, 0.85)',
                wood: '#3a2229', woodDark: '#190c11',
                feather: '#ff6b35'
            }
        };
        return palettes[region] || palettes.Plains;
    }

    static getBuildAccentColor(itemId, rp) {
        if (itemId.includes('brawler') || itemId.includes('warlord') || itemId.includes('titan') || itemId.includes('vanguard')) return '#ef4444';
        if (itemId.includes('windrunner') || itemId.includes('stalker')) return '#22c55e';
        if (itemId.includes('archmage') || itemId.includes('sage') || itemId.includes('arcane') || itemId.includes('enchanted') || itemId.includes('mystic_leggings')) return '#a855f7';
        if (itemId.includes('skirmisher')) return '#f59e0b';
        if (itemId.includes('inquisitor')) return '#38bdf8';
        if (itemId.includes('spellweaver') || itemId.includes('spellsword') || itemId.includes('mystic_boots')) return '#2dd4bf';
        return rp.gem;
    }

    static _setGlow(ctx, color, blur) {
        if (color && ctx && typeof ctx.shadowBlur !== 'undefined') {
            ctx.shadowColor = color;
            ctx.shadowBlur = blur;
        }
    }

    static _clearGlow(ctx) {
        if (ctx && typeof ctx.shadowBlur !== 'undefined') {
            ctx.shadowBlur = 0;
        }
    }

    // Soft form-fitting silhouette highlight for selected/hovered gear in Inventory Paper-Doll
    static _withSlotHighlight(ctx, slotKey, opts, drawFn) {
        const hlSlot = opts && opts.highlightSlot ? opts.highlightSlot : null;
        const hvSlot = opts && opts.hoverSlot ? opts.hoverSlot : null;
        const isHovered = !!(hvSlot && hvSlot === slotKey);
        const isSelected = !!(hlSlot && hlSlot === slotKey);
        if (!isHovered && !isSelected) {
            drawFn();
            return;
        }
        const glowColor = isHovered ? 'rgba(56, 189, 248, 0.95)' : 'rgba(251, 191, 36, 0.92)';
        const glowBlur = isHovered ? 13 : 10;
        ctx.save();
        HeroBattlerRenderer._setGlow(ctx, glowColor, glowBlur);
        drawFn();
        HeroBattlerRenderer._setGlow(ctx, glowColor, Math.max(4, Math.round(glowBlur * 0.45)));
        drawFn();
        HeroBattlerRenderer._clearGlow(ctx);
        ctx.restore();
    }

    static _isSlotHighlighted(slotKey, opts) {
        if (!opts) return null;
        if (opts.hoverSlot === slotKey) return 'hover';
        if (opts.highlightSlot === slotKey) return 'select';
        return null;
    }

    // -------------------------------------------------------------------------
    // QUIVER OF ARROWS (Off-hand wooden_arrows / bodkin_arrows behind shoulder)
    // -------------------------------------------------------------------------
    static drawQuiver(ctx, item, cx, y) {
        if (!item) return;
        const id = HeroBattlerRenderer.getItemId(item);
        const rp = HeroBattlerRenderer.getRegionGearPalette(item);
        const isBodkin = id === 'bodkin_arrows';

        ctx.save();
        // Angled quiver cylinder peeking cleanly over the left shoulder
        ctx.translate(cx - 14, y - 6);
        ctx.rotate(-0.46);

        // Quiver body
        ctx.fillStyle = rp.leather;
        ctx.strokeStyle = rp.leatherDark;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        safeRoundRect(ctx, -4.5, -10, 9, 26, 2.5);
        ctx.fill();
        ctx.stroke();

        // Regional reinforcement bands on quiver
        ctx.fillStyle = rp.tier >= 3 ? rp.accent : rp.trim;
        ctx.fillRect(-4.8, -9, 9.6, 2.5);
        ctx.fillRect(-4.5, 4, 9, 2);
        if (rp.tier === 5) {
            // Dragonbone spines along quiver spine
            ctx.fillStyle = rp.trim;
            ctx.beginPath();
            ctx.moveTo(-4.5, -5); ctx.lineTo(-8, -7); ctx.lineTo(-4.5, -2);
            ctx.moveTo(-4.5, 1);  ctx.lineTo(-7.5, -0.5); ctx.lineTo(-4.5, 4);
            ctx.fill();
        } else if (rp.tier === 4) {
            ctx.fillStyle = rp.accent;
            ctx.fillRect(-1.2, -5, 2.4, 7);
        } else if (rp.tier === 3) {
            ctx.fillStyle = rp.gem;
            ctx.beginPath();
            ctx.arc(0, -2, 1.8, 0, Math.PI * 2);
            ctx.fill();
        }

        // Arrows sticking out of top of quiver
        const count = isBodkin ? 4 : 3;
        for (let i = 0; i < count; i++) {
            const ax = -3.2 + (i * (6.4 / Math.max(1, count - 1)));
            const topY = isBodkin ? -22 - (i % 2) * 2.5 : -19 - (i % 2) * 2;
            // Shaft
            ctx.strokeStyle = isBodkin ? rp.metalHi : rp.wood;
            ctx.lineWidth = 1.35;
            ctx.beginPath();
            ctx.moveTo(ax, -9);
            ctx.lineTo(ax, topY);
            ctx.stroke();

            // Fletching feathers (vibrant regional color; split-fletched for Bodkin)
            ctx.fillStyle = isBodkin ? (rp.tier === 1 ? '#ef4444' : rp.gem) : rp.feather;
            ctx.beginPath();
            ctx.moveTo(ax, topY + 1);
            ctx.lineTo(ax - 2.6, topY + 5);
            ctx.lineTo(ax, topY + 6.5);
            ctx.lineTo(ax + 2.6, topY + 5);
            ctx.closePath();
            ctx.fill();

            if (isBodkin) {
                // Sharp bodkin steel nock glint
                ctx.fillStyle = rp.metalHi;
                ctx.fillRect(ax - 0.8, topY - 1.5, 1.6, 2.2);
            }
        }
        ctx.restore();
    }

    // -------------------------------------------------------------------------
    // CLOAK (Back Drape Layer + Front Collar/Clasp Layer — 8 Archetypes × 5 Regions)
    // -------------------------------------------------------------------------
    static drawCloakBack(ctx, item, cx, y, animTick = 0) {
        if (!item) return;
        const id = HeroBattlerRenderer.getItemId(item);
        const rp = HeroBattlerRenderer.getRegionGearPalette(item);
        const flutter = Math.sin(animTick * 0.16) * 2.4;

        ctx.save();
        const isGreat = id === 'fortress_drape';
        const isWarlord = id === 'warlord_cloak';
        const isStalker = id === 'stalker_mantle';
        const isArchmage = id === 'archmage_cloak';
        const isSkirmisher = id === 'skirmisher_cloak';
        const isInquisitor = id === 'inquisitor_mantle';
        const isSpellweaver = id === 'spellweaver_cloak';

        const mainFill = isWarlord ? rp.leatherDark : (isGreat || isInquisitor ? rp.clothDark : rp.cloth);
        const borderStroke = rp.tier === 1 ? rp.clothDark : (rp.tier >= 4 ? rp.accent : rp.trim);

        if (rp.tier === 5) {
            HeroBattlerRenderer._setGlow(ctx, 'rgba(239, 68, 68, 0.35)', 6);
        }

        ctx.fillStyle = mainFill;
        ctx.strokeStyle = borderStroke;
        ctx.lineWidth = rp.tier === 1 ? 1.1 : 1.7;

        ctx.beginPath();
        if (isSkirmisher) {
            // Dramatic asymmetric half-cape swept to the left
            ctx.moveTo(cx - 17, y - 11);
            ctx.lineTo(cx + 4, y - 10);
            ctx.lineTo(cx - 4 + flutter * 0.6, y + 27);
            ctx.lineTo(cx - 28 + flutter, y + 24);
            ctx.closePath();
        } else if (isStalker) {
            // Split-tail notched agile ranger cloak
            ctx.moveTo(cx - 17, y - 11);
            ctx.lineTo(cx + 17, y - 11);
            ctx.lineTo(cx + 24 + flutter, y + 27);
            ctx.lineTo(cx + 9 + flutter * 0.5, y + 20);
            ctx.lineTo(cx + flutter * 0.3, y + 29);
            ctx.lineTo(cx - 9 + flutter * 0.5, y + 20);
            ctx.lineTo(cx - 25 + flutter, y + 27);
            ctx.closePath();
        } else if (isSpellweaver) {
            // Twin flowing gossamer ribbon-tails
            ctx.moveTo(cx - 17, y - 11);
            ctx.lineTo(cx + 17, y - 11);
            ctx.quadraticCurveTo(cx + 25 + flutter, y + 10, cx + 22 + flutter * 1.2, y + 31);
            ctx.lineTo(cx + 6 + flutter * 0.4, y + 22);
            ctx.lineTo(cx - 6 + flutter * 0.4, y + 22);
            ctx.lineTo(cx - 22 + flutter * 1.2, y + 31);
            ctx.quadraticCurveTo(cx - 25 + flutter, y + 10, cx - 17, y - 11);
            ctx.closePath();
        } else if (isWarlord) {
            // Heavy jagged battle-cloak with wide fur/scale shoulder mantle
            ctx.moveTo(cx - 21, y - 12);
            ctx.lineTo(cx + 21, y - 12);
            ctx.lineTo(cx + 27 + flutter, y + 26);
            ctx.lineTo(cx + 16 + flutter * 0.7, y + 22);
            ctx.lineTo(cx + 6 + flutter * 0.5, y + 29);
            ctx.lineTo(cx - 6 + flutter * 0.5, y + 24);
            ctx.lineTo(cx - 18 + flutter * 0.8, y + 30);
            ctx.lineTo(cx - 27 + flutter, y + 24);
            ctx.closePath();
        } else if (isGreat || isInquisitor) {
            // Broad imperial full-width cloak
            ctx.moveTo(cx - 20, y - 12);
            ctx.lineTo(cx + 20, y - 12);
            ctx.lineTo(cx + 28 + flutter, y + 30);
            ctx.lineTo(cx - 28 + flutter, y + 30);
            ctx.closePath();
        } else {
            // Initiate / Archmage classic flowing cloak
            ctx.moveTo(cx - 17, y - 11);
            ctx.lineTo(cx + 17, y - 11);
            ctx.lineTo(cx + 24 + flutter, y + 29);
            ctx.lineTo(cx - 24 + flutter, y + 29);
            ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();
        HeroBattlerRenderer._clearGlow(ctx);

        // Archmage high upturned mystic collar rising behind head!
        if (isArchmage) {
            ctx.fillStyle = rp.clothDark;
            ctx.strokeStyle = rp.tier === 1 ? rp.trim : rp.accent;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(cx - 17, y - 10);
            ctx.lineTo(cx - 22, y - 28);
            ctx.quadraticCurveTo(cx, y - 34, cx + 22, y - 28);
            ctx.lineTo(cx + 17, y - 10);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }

        // Regional progressive cloak hem & crest patterns (strictly bounded within each cloak's exact hem width!)
        const hemLeft = isSkirmisher ? (cx - 26 + flutter) : (isGreat || isInquisitor || isWarlord ? (cx - 25 + flutter * 0.85) : (cx - 22 + flutter * 0.8));
        const hemRight = isSkirmisher ? (cx - 4 + flutter * 0.6) : (isGreat || isInquisitor || isWarlord ? (cx + 25 + flutter * 0.85) : (cx + 22 + flutter * 0.8));
        const hemW = Math.max(4, hemRight - hemLeft);
        if (rp.tier === 2) {
            // Forest: emerald leaf-scallop lower hem + bronze vine border
            ctx.strokeStyle = rp.trim;
            ctx.lineWidth = 1.8;
            const hemMid = (hemLeft + hemRight) / 2;
            ctx.beginPath();
            ctx.moveTo(hemLeft, y + 24);
            ctx.quadraticCurveTo((hemLeft + hemMid) / 2, y + 20.5, hemMid, y + 24.5);
            ctx.quadraticCurveTo((hemMid + hemRight) / 2, y + 20.5, hemRight, y + 24);
            ctx.stroke();
        } else if (rp.tier === 3) {
            // Desert: gilded gold sunburst border & sandstone-ivory double hem
            ctx.strokeStyle = rp.trim;
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(hemLeft, y + 23.5);
            ctx.lineTo(hemRight, y + 23.5);
            ctx.stroke();
            ctx.fillStyle = rp.accent;
            ctx.fillRect(hemLeft, y + 25.5, hemW, 1.8);
        } else if (rp.tier === 4) {
            // Hills: glowing electric cyan runic border & angled titansteel side bars
            HeroBattlerRenderer._setGlow(ctx, rp.glow, 5);
            ctx.strokeStyle = rp.accent;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(hemLeft, y + 24);
            ctx.lineTo(hemRight, y + 24);
            ctx.stroke();
            HeroBattlerRenderer._clearGlow(ctx);
        } else if (rp.tier === 5) {
            // Mountains: ivory dragonbone spine fins + blazing magma hem glow!
            ctx.fillStyle = rp.trim;
            const finDirs = isSkirmisher ? [-1] : [-1, 1];
            for (const dir of finDirs) {
                ctx.beginPath();
                ctx.moveTo(cx + dir * 20, y - 6);
                ctx.lineTo(cx + dir * 27, y - 12);
                ctx.lineTo(cx + dir * 21, y + 1);
                ctx.closePath();
                ctx.fill();
            }
            HeroBattlerRenderer._setGlow(ctx, rp.glow, 6);
            ctx.strokeStyle = rp.gem;
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(hemLeft, y + 25);
            ctx.lineTo(hemRight, y + 25);
            ctx.stroke();
            HeroBattlerRenderer._clearGlow(ctx);
        }
        ctx.restore();
    }

    static drawCloakCollar(ctx, item, cx, y) {
        if (!item) return;
        const id = HeroBattlerRenderer.getItemId(item);
        const rp = HeroBattlerRenderer.getRegionGearPalette(item);
        const isWarlord = id === 'warlord_cloak';
        const isStalker = id === 'stalker_mantle';

        ctx.save();
        if (isWarlord) {
            // Rugged fur / drakescale mantle rim hugging the upper shoulder line cleanly above any amulet
            ctx.fillStyle = rp.tier === 5 ? rp.trim : (rp.tier === 3 ? rp.trim : rp.leather);
            ctx.strokeStyle = rp.leatherDark;
            ctx.lineWidth = 1;
            for (let i = -3; i <= 3; i++) {
                ctx.beginPath();
                safeEllipse(ctx, cx + i * 5.0, y - 11.4, 3.8, 2.5, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            }
        } else if (isStalker) {
            // Wrapped scout scarf cowl around neck
            ctx.fillStyle = rp.cloth;
            ctx.strokeStyle = rp.trim;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            safeRoundRect(ctx, cx - 14, y - 12, 28, 5.5, 3);
            ctx.fill();
            ctx.stroke();
        } else {
            // Fastened cloak collar trim & twin shoulder brooches with connecting chain
            ctx.strokeStyle = rp.tier === 1 ? rp.trim : rp.accent;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(cx - 13, y - 10.5);
            ctx.quadraticCurveTo(cx, y - 6.5, cx + 13, y - 10.5);
            ctx.stroke();
            // Twin brooches
            ctx.fillStyle = rp.tier === 1 ? rp.metalHi : rp.accent;
            ctx.beginPath();
            ctx.arc(cx - 12.5, y - 10.5, 2.5, 0, Math.PI * 2);
            ctx.arc(cx + 12.5, y - 10.5, 2.5, 0, Math.PI * 2);
            ctx.fill();
            if (rp.tier >= 3) {
                ctx.fillStyle = rp.gem;
                ctx.beginPath();
                ctx.arc(cx - 12.5, y - 10.5, 1.2, 0, Math.PI * 2);
                ctx.arc(cx + 12.5, y - 10.5, 1.2, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();
    }

    // -------------------------------------------------------------------------
    // TROUSERS / LEG ARMOR (8 Archetypes × 5 Unmistakable Regional Themes!)
    // -------------------------------------------------------------------------
    static drawTrousers(ctx, item, cx, y, pal) {
        if (!item) {
            // Unarmored worn traveler pants (weathered v0.4.2 style)
            ctx.fillStyle = pal.bottom;
            ctx.fillRect(cx - 14, y + 13, 28, 6);
            ctx.fillRect(cx - 14, y + 14, 10, 18);
            ctx.fillRect(cx + 4, y + 14, 10, 18);
            ctx.fillStyle = pal.bottomShade;
            ctx.fillRect(cx - 6, y + 16, 2, 15);
            ctx.fillRect(cx + 4, y + 16, 2, 15);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
            ctx.fillRect(cx - 14, y + 14, 2, 17);
            ctx.fillRect(cx + 12, y + 14, 2, 17);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
            ctx.fillRect(cx - 13, y + 19, 8, 1);
            ctx.fillRect(cx + 5, y + 21, 8, 1);
            ctx.fillStyle = 'rgba(218, 200, 172, 0.22)';
            ctx.fillRect(cx - 12, y + 20, 6, 5);
            ctx.fillRect(cx + 6, y + 20, 6, 4);
            ctx.strokeStyle = 'rgba(28, 20, 14, 0.45)';
            ctx.lineWidth = 0.8;
            ctx.strokeRect(cx - 12, y + 20, 6, 5);
            ctx.fillStyle = 'rgba(84, 62, 40, 0.42)';
            ctx.fillRect(cx - 14, y + 27, 10, 3);
            ctx.fillRect(cx + 4, y + 27, 10, 3);
            ctx.fillStyle = 'rgba(130, 104, 72, 0.34)';
            ctx.fillRect(cx - 13, y + 25, 3, 2);
            ctx.fillRect(cx - 8, y + 26, 2, 2);
            ctx.fillRect(cx + 6, y + 26, 3, 2);
            ctx.fillRect(cx + 11, y + 25, 2, 2);
            return;
        }

        const id = HeroBattlerRenderer.getItemId(item);
        const rp = HeroBattlerRenderer.getRegionGearPalette(item);
        const isPlate = id === 'plate_cuisses' || id === 'vanguard_tassets' || id === 'inquisitor_greaves';
        const isRobeSkirt = id === 'mystic_leggings';
        const isSilkWrap = id === 'spellweaver_leggings';
        const isWindrunner = id === 'windrunner_trousers';
        const isSkirmisher = id === 'skirmisher_tassets';
        const isWarlord = id === 'vanguard_tassets';
        const isRuneknight = id === 'inquisitor_greaves';

        ctx.save();
        if (isRobeSkirt) {
            // Archmage flowing split-front arcane lower vestments!
            ctx.fillStyle = rp.cloth;
            ctx.strokeStyle = rp.clothDark;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(cx - 15, y + 13);
            ctx.lineTo(cx + 15, y + 13);
            ctx.lineTo(cx + 17, y + 31);
            ctx.lineTo(cx - 17, y + 31);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Central embroidered stole stripe
            ctx.fillStyle = rp.tier === 1 ? rp.trim : rp.accent;
            ctx.fillRect(cx - 3.5, y + 13, 7, 18);
            // Regional lower border
            ctx.fillStyle = rp.trim;
            ctx.fillRect(cx - 16.5, y + 28, 33, 2.5);
        } else {
            // Base legs fill colored unmistakably by region & material
            const legFill = isPlate ? rp.metal : (isSilkWrap ? rp.cloth : (isWindrunner ? rp.leather : rp.leather));
            const legShade = isPlate ? rp.metalDark : (isSilkWrap ? rp.clothDark : rp.leatherDark);

            ctx.fillStyle = legFill;
            ctx.fillRect(cx - 14.5, y + 13, 29, 6);
            ctx.fillRect(cx - 14.5, y + 14, 10.5, 17);
            ctx.fillRect(cx + 4, y + 14, 10.5, 17);

            // Inner leg shading & seam
            ctx.fillStyle = legShade;
            ctx.fillRect(cx - 5.5, y + 16, 1.8, 14);
            ctx.fillRect(cx + 4, y + 16, 1.8, 14);
            ctx.strokeStyle = legShade;
            ctx.lineWidth = 1;
            ctx.strokeRect(cx - 14.5, y + 14, 10.5, 16.5);
            ctx.strokeRect(cx + 4, y + 14, 10.5, 16.5);

            if (isPlate) {
                // Horizontal overlapping plate lames across thighs
                ctx.fillStyle = rp.metalHi;
                ctx.fillRect(cx - 13.5, y + 16, 8.5, 1.6);
                ctx.fillRect(cx + 5, y + 16, 8.5, 1.6);
                ctx.fillRect(cx - 13.5, y + 20, 8.5, 1.6);
                ctx.fillRect(cx + 5, y + 20, 8.5, 1.6);
                // Articulated armored kneecaps
                ctx.fillStyle = rp.tier >= 3 ? rp.accent : rp.metalHi;
                ctx.beginPath();
                safeRoundRect(ctx, cx - 13, y + 22, 8, 5, 2);
                safeRoundRect(ctx, cx + 5, y + 22, 8, 5, 2);
                ctx.fill();
            }

            if (isWarlord) {
                // Flaring heavy hip tassets & central battle-tabard
                ctx.fillStyle = rp.metalDark;
                ctx.strokeStyle = rp.trim;
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.moveTo(cx - 15, y + 13); ctx.lineTo(cx - 18, y + 21); ctx.lineTo(cx - 9, y + 22); ctx.lineTo(cx - 8, y + 13);
                ctx.closePath(); ctx.fill(); ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(cx + 15, y + 13); ctx.lineTo(cx + 18, y + 21); ctx.lineTo(cx + 9, y + 22); ctx.lineTo(cx + 8, y + 13);
                ctx.closePath(); ctx.fill(); ctx.stroke();
                // Central cloth war-tabard
                ctx.fillStyle = rp.cloth;
                ctx.fillRect(cx - 4, y + 14, 8, 13);
            } else if (isSkirmisher) {
                // Asymmetric angled duelist tasset flap on right hip + diagonal thigh strap
                ctx.fillStyle = rp.metal;
                ctx.strokeStyle = rp.trim;
                ctx.lineWidth = 1.1;
                ctx.beginPath();
                ctx.moveTo(cx + 3, y + 13); ctx.lineTo(cx + 16, y + 13); ctx.lineTo(cx + 15, y + 23); ctx.lineTo(cx + 4, y + 21);
                ctx.closePath(); ctx.fill(); ctx.stroke();
                ctx.fillStyle = rp.accent;
                ctx.fillRect(cx - 14.5, y + 19, 10.5, 2.2);
            } else if (isWindrunner) {
                // Sleek outer-thigh speed stripe + cross-wrapped leather thigh straps
                ctx.fillStyle = rp.cloth;
                ctx.fillRect(cx - 14.5, y + 15, 3, 14);
                ctx.fillRect(cx + 11.5, y + 15, 3, 14);
                ctx.fillStyle = rp.trim;
                ctx.fillRect(cx - 14.5, y + 21, 10.5, 2);
                ctx.fillRect(cx + 4, y + 21, 10.5, 2);
            } else if (isSilkWrap) {
                // Enchanted geometric side trim bands
                ctx.fillStyle = rp.tier === 1 ? rp.trim : rp.accent;
                ctx.fillRect(cx - 13, y + 15, 2.2, 14);
                ctx.fillRect(cx + 10.8, y + 15, 2.2, 14);
            } else if (isRuneknight) {
                // Central runic tabard panel
                ctx.fillStyle = rp.cloth;
                ctx.fillRect(cx - 4.2, y + 14, 8.4, 15);
                ctx.fillStyle = rp.accent;
                ctx.fillRect(cx - 1.2, y + 16, 2.4, 10);
            } else {
                // Initiate Trousers: stitched knee patches + regional hem band
                ctx.fillStyle = rp.cloth;
                ctx.fillRect(cx - 13, y + 20, 7.5, 5);
                ctx.fillRect(cx + 5.5, y + 20, 7.5, 5);
            }
        }

        // UNMISTAKABLE REGIONAL SIGNATURE ON EVERY PAIR OF TROUSERS!
        if (rp.tier === 2) {
            // Forest: bright emerald leaf knee emblems & vibrant green piping!
            ctx.fillStyle = '#4ade80';
            ctx.beginPath();
            ctx.moveTo(cx - 9.5, y + 20.5); ctx.lineTo(cx - 6.5, y + 23.5); ctx.lineTo(cx - 9.5, y + 26.5); ctx.lineTo(cx - 12.5, y + 23.5);
            ctx.closePath(); ctx.fill();
            ctx.beginPath();
            ctx.moveTo(cx + 9.5, y + 20.5); ctx.lineTo(cx + 12.5, y + 23.5); ctx.lineTo(cx + 9.5, y + 26.5); ctx.lineTo(cx + 6.5, y + 23.5);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = rp.cloth;
            ctx.fillRect(cx - 14.5, y + 14, 29, 2.2);
        } else if (rp.tier === 3) {
            // Desert: gilded golden trim & ruby knee-gems!
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(cx - 14.5, y + 14, 29, 2.2);
            ctx.fillStyle = '#f43f5e';
            ctx.beginPath();
            ctx.arc(cx - 9.2, y + 24, 2.2, 0, Math.PI * 2);
            ctx.arc(cx + 9.2, y + 24, 2.2, 0, Math.PI * 2);
            ctx.fill();
        } else if (rp.tier === 4) {
            // Hills: glowing electric cyan knee runes & silver bevel strip!
            HeroBattlerRenderer._setGlow(ctx, rp.glow, 4);
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(cx - 10.5, y + 21.5, 2.6, 5.5);
            ctx.fillRect(cx + 7.9, y + 21.5, 2.6, 5.5);
            HeroBattlerRenderer._clearGlow(ctx);
            ctx.fillStyle = '#e2e8f0';
            ctx.fillRect(cx - 14.5, y + 14, 29, 2);
        } else if (rp.tier === 5) {
            // Mountains: stark ivory dragonbone knee fangs + glowing crimson magma veins!
            ctx.fillStyle = '#f5ead6';
            ctx.beginPath();
            ctx.moveTo(cx - 14.5, y + 21); ctx.lineTo(cx - 18.5, y + 24); ctx.lineTo(cx - 14.5, y + 26);
            ctx.moveTo(cx + 14.5, y + 21); ctx.lineTo(cx + 18.5, y + 24); ctx.lineTo(cx + 14.5, y + 26);
            ctx.fill();
            HeroBattlerRenderer._setGlow(ctx, rp.glow, 5);
            ctx.fillStyle = '#ff3b1f';
            ctx.fillRect(cx - 10.5, y + 22, 3, 4.5);
            ctx.fillRect(cx + 7.5, y + 22, 3, 4.5);
            HeroBattlerRenderer._clearGlow(ctx);
        }
        ctx.restore();
    }

    // -------------------------------------------------------------------------
    // BOOTS / GREAVES / SABATONS (8 Archetypes × 5 Unmistakable Regional Themes!)
    // -------------------------------------------------------------------------
    static drawBoots(ctx, item, cx, y, pal) {
        if (!item) {
            // Worn dusty traveler boots (v0.4.2 look)
            ctx.fillStyle = pal.shoe;
            ctx.beginPath();
            safeRoundRect(ctx, cx - 16, y + 27, 12, 7, 2.5);
            safeRoundRect(ctx, cx + 3, y + 27, 12, 7, 2.5);
            ctx.fill();
            ctx.fillStyle = pal.shoeTrim;
            ctx.fillRect(cx - 15, y + 27, 10, 1.8);
            ctx.fillRect(cx + 4, y + 27, 10, 1.8);
            ctx.fillStyle = 'rgba(18, 12, 9, 0.62)';
            ctx.fillRect(cx - 16, y + 32, 12, 2);
            ctx.fillRect(cx + 3, y + 32, 12, 2);
            ctx.fillStyle = 'rgba(116, 88, 56, 0.52)';
            ctx.fillRect(cx - 15, y + 30.5, 5, 2);
            ctx.fillRect(cx - 8, y + 31, 3, 1.5);
            ctx.fillRect(cx + 5, y + 31, 4, 1.5);
            ctx.fillRect(cx + 10, y + 30.5, 4, 2);
            return;
        }

        const id = HeroBattlerRenderer.getItemId(item);
        const rp = HeroBattlerRenderer.getRegionGearPalette(item);
        const isHeavy = id === 'iron_greaves' || id === 'brawler_boots' || id === 'inquisitor_boots';
        const isWarlord = id === 'brawler_boots';
        const isWindrunner = id === 'windrunner_boots';
        const isSlipper = id === 'archmage_boots';
        const isSkirmisher = id === 'skirmisher_boots';
        const isRuneknight = id === 'inquisitor_boots';
        const isMystic = id === 'mystic_boots';

        ctx.save();
        const bootFill = isHeavy ? rp.metal : (isSlipper || isMystic ? rp.cloth : rp.leather);
        const bootDark = isHeavy ? rp.metalDark : (isSlipper || isMystic ? rp.clothDark : rp.leatherDark);

        // Tall armored shin cuff for greaves/sabatons/windrunner
        const cuffTop = (isHeavy || isWindrunner || isSkirmisher) ? (y + 24) : (y + 26.5);
        const cuffH = (y + 34) - cuffTop;

        for (const dir of [-1, 1]) {
            const bx = dir === -1 ? (cx - 16.5) : (cx + 3.5);
            // Reset base boot fill & stroke cleanly for BOTH left and right boots!
            ctx.fillStyle = bootFill;
            ctx.strokeStyle = bootDark;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            if (isSlipper) {
                // Upturned arcane curled-toe slippers!
                ctx.moveTo(bx + (dir === -1 ? 12 : 1), cuffTop);
                ctx.lineTo(bx + (dir === -1 ? 2 : 11), cuffTop);
                ctx.lineTo(bx + (dir === -1 ? -2.5 : 15.5), y + 30);
                ctx.quadraticCurveTo(bx + (dir === -1 ? 0 : 13), y + 34.5, bx + (dir === -1 ? 12 : 1), y + 34);
                ctx.closePath();
            } else {
                safeRoundRect(ctx, bx, cuffTop, 13, cuffH, isHeavy ? 2 : 3);
            }
            ctx.fill();
            ctx.stroke();

            // Sole
            ctx.fillStyle = bootDark;
            ctx.fillRect(bx + 0.5, y + 32, 12, 2);

            // Top cuff trim
            ctx.fillStyle = rp.tier >= 3 ? rp.accent : rp.trim;
            ctx.fillRect(bx + 0.5, cuffTop, 12, 2.2);

            // Archetype details
            if (isWarlord) {
                // Spiked heavy toe cap
                ctx.fillStyle = rp.metalHi;
                ctx.beginPath();
                ctx.moveTo(dir === -1 ? bx : bx + 13, y + 29);
                ctx.lineTo(dir === -1 ? bx - 3 : bx + 16, y + 31);
                ctx.lineTo(dir === -1 ? bx : bx + 13, y + 33);
                ctx.closePath();
                ctx.fill();
            } else if (isWindrunner) {
                // Swept winglet flare on outer ankle!
                ctx.fillStyle = rp.tier === 1 ? rp.trim : rp.accent;
                ctx.beginPath();
                ctx.moveTo(dir === -1 ? bx : bx + 13, y + 26.5);
                ctx.lineTo(dir === -1 ? bx - 4.5 : bx + 17.5, y + 23.5);
                ctx.lineTo(dir === -1 ? bx : bx + 13, y + 29.5);
                ctx.closePath();
                ctx.fill();
            } else if (isSkirmisher) {
                // Cross-buckle strap
                ctx.fillStyle = rp.metalHi;
                ctx.fillRect(bx + 1, y + 28, 11, 1.8);
            } else if (isRuneknight || isMystic) {
                // Vertical glowing shin rune
                HeroBattlerRenderer._setGlow(ctx, rp.glow, 4);
                ctx.fillStyle = rp.gem;
                ctx.fillRect(bx + 5.5, cuffTop + 2.5, 2, 5.5);
                HeroBattlerRenderer._clearGlow(ctx);
            }

            // Regional boot signature
            if (rp.tier === 2) {
                // Forest: bright emerald cuff & bark ridge
                ctx.fillStyle = '#4ade80';
                ctx.fillRect(bx + 1, cuffTop + 0.5, 11, 2);
            } else if (rp.tier === 3) {
                // Desert: gilded gold toe plate & ruby stud
                ctx.fillStyle = '#fef08a';
                ctx.fillRect(bx + (dir === -1 ? 1 : 8), y + 29.5, 4, 2.5);
                ctx.fillStyle = '#f43f5e';
                ctx.fillRect(bx + 5.5, y + 28.5, 2, 2);
            } else if (rp.tier === 4) {
                // Hills: glowing cyan ankle rune & bright silver rim
                HeroBattlerRenderer._setGlow(ctx, rp.glow, 4);
                ctx.fillStyle = '#38bdf8';
                ctx.fillRect(bx + 4.5, y + 28.5, 4, 2);
                HeroBattlerRenderer._clearGlow(ctx);
            } else if (rp.tier === 5) {
                // Mountains: ivory dragonbone claw-toe + molten glow!
                ctx.fillStyle = '#f5ead6';
                ctx.beginPath();
                ctx.moveTo(dir === -1 ? bx + 1 : bx + 12, y + 28);
                ctx.lineTo(dir === -1 ? bx - 3.5 : bx + 16.5, y + 32);
                ctx.lineTo(dir === -1 ? bx + 2 : bx + 11, y + 33);
                ctx.closePath();
                ctx.fill();
                HeroBattlerRenderer._setGlow(ctx, rp.glow, 5);
                ctx.fillStyle = '#ff3b1f';
                ctx.fillRect(bx + 5, cuffTop + 3, 3, 2);
                HeroBattlerRenderer._clearGlow(ctx);
            }
        }
        ctx.restore();
    }

    // -------------------------------------------------------------------------
    // CHEST ARMOR / VESTMENTS / TUNIC (8 Archetypes × 5 Unmistakable Regional Themes!)
    // -------------------------------------------------------------------------
    static drawChestArmor(ctx, item, cx, y, pal) {
        if (!item) {
            // Unarmored worn traveler shirt tunic + road smudges + belt & custom buckle (v0.4.2 look)
            ctx.fillStyle = pal.shirt;
            ctx.beginPath();
            safeRoundRect(ctx, cx - 18, y - 12, 36, 26, 6);
            ctx.fill();

            ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
            ctx.fillRect(cx - 18, y - 8, 3.5, 18);
            ctx.fillRect(cx + 14.5, y - 8, 3.5, 18);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.10)';
            ctx.fillRect(cx - 14, y - 6, 28, 1);
            ctx.fillRect(cx - 14, y - 1, 28, 1);
            ctx.fillRect(cx - 14, y + 4, 28, 1);
            ctx.fillStyle = 'rgba(255, 245, 225, 0.08)';
            ctx.fillRect(cx - 12, y - 9, 24, 1);
            ctx.fillRect(cx - 12, y + 1, 24, 1);

            ctx.fillStyle = pal.shirtTrim;
            ctx.beginPath();
            ctx.moveTo(cx - 7, y - 12);
            ctx.lineTo(cx, y - 4);
            ctx.lineTo(cx + 7, y - 12);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = 'rgba(25, 18, 12, 0.38)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(cx - 7, y - 11.5);
            ctx.lineTo(cx, y - 4);
            ctx.lineTo(cx + 7, y - 11.5);
            ctx.stroke();

            ctx.fillStyle = 'rgba(25, 18, 14, 0.24)';
            ctx.fillRect(cx + 5, y - 2, 7.5, 7);
            ctx.strokeStyle = 'rgba(220, 206, 182, 0.45)';
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(cx + 4.5, y - 0.5); ctx.lineTo(cx + 6.5, y - 0.5);
            ctx.moveTo(cx + 4.5, y + 3.5); ctx.lineTo(cx + 6.5, y + 3.5);
            ctx.moveTo(cx + 11.5, y + 1.5); ctx.lineTo(cx + 13.5, y + 1.5);
            ctx.moveTo(cx + 8.5, y - 2.6); ctx.lineTo(cx + 8.5, y - 0.8);
            ctx.stroke();

            ctx.fillStyle = 'rgba(82, 60, 38, 0.30)';
            ctx.beginPath();
            safeEllipse(ctx, cx - 10, y + 5, 5.5, 2.8, -0.2, 0, Math.PI * 2);
            safeEllipse(ctx, cx - 12, y - 6, 3.8, 2.0, 0.3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(54, 38, 24, 0.28)';
            ctx.fillRect(cx - 6, y + 6, 4, 2);
            ctx.fillRect(cx + 2, y + 5.5, 3, 2);
            ctx.fillRect(cx - 14, y + 2, 2.5, 2);

            ctx.fillStyle = '#2d1c16';
            ctx.fillRect(cx - 18, y + 9, 36, 5);
            ctx.fillStyle = 'rgba(255, 230, 195, 0.12)';
            ctx.fillRect(cx - 17, y + 9.5, 34, 1);
            ctx.fillStyle = '#140c09';
            ctx.fillRect(cx - 12, y + 11, 1.6, 1.6);
            ctx.fillRect(cx - 8.5, y + 11, 1.6, 1.6);
            ctx.fillRect(cx + 7.5, y + 11, 1.6, 1.6);
            ctx.fillRect(cx + 11, y + 11, 1.6, 1.6);
            HeroBattlerRenderer.drawBeltBuckle(ctx, cx, y + 11.5, pal.buckleStyle, pal.buckle, pal.buckleRim, 1.05);
            return;
        }

        const id = HeroBattlerRenderer.getItemId(item);
        const rp = HeroBattlerRenderer.getRegionGearPalette(item);
        const isBrigandine = id === 'plate_chest';
        const isFullPlate = id === 'citadel_plate';
        const isWarlord = id === 'titan_cuirass';
        const isWindrunner = id === 'windrunner_vest';
        const isArchmage = id === 'archmage_robe';
        const isSkirmisher = id === 'skirmisher_cuirass';
        const isRuneknight = id === 'inquisitor_plate';
        const isBattlemage = id === 'spellsword_mail';

        ctx.save();
        // Base torso silhouette
        const bodyFill = (isFullPlate || isWarlord || isRuneknight || isSkirmisher) ? rp.metal
            : (isArchmage || isBattlemage ? rp.cloth : rp.leather);
        const bodyStroke = (isFullPlate || isWarlord || isRuneknight || isSkirmisher) ? rp.metalDark
            : (isArchmage || isBattlemage ? rp.clothDark : rp.leatherDark);

        ctx.fillStyle = bodyFill;
        ctx.strokeStyle = bodyStroke;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        safeRoundRect(ctx, cx - 19, y - 12, 38, 27, 6);
        ctx.fill();
        ctx.stroke();

        // Archetype torso construction
        if (isBrigandine) {
            // Studded leather brigandine vest with central lacing & steel rivets
            ctx.fillStyle = rp.clothDark;
            ctx.fillRect(cx - 4, y - 11, 8, 22);
            ctx.strokeStyle = rp.trim;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(cx - 3, y - 8); ctx.lineTo(cx + 3, y - 5);
            ctx.moveTo(cx + 3, y - 8); ctx.lineTo(cx - 3, y - 5);
            ctx.moveTo(cx - 3, y - 2); ctx.lineTo(cx + 3, y + 1);
            ctx.moveTo(cx + 3, y - 2); ctx.lineTo(cx - 3, y + 1);
            ctx.stroke();
            ctx.fillStyle = rp.metalHi;
            for (const sx of [-13, -8, 8, 13]) {
                ctx.fillRect(sx + cx - 0.8, y - 6, 1.8, 1.8);
                ctx.fillRect(sx + cx - 0.8, y + 1, 1.8, 1.8);
            }
        } else if (isFullPlate || isWarlord || isRuneknight) {
            // Sculpted breastplate pec bevels + gorget collar
            ctx.fillStyle = rp.metalHi;
            ctx.beginPath();
            ctx.moveTo(cx - 14, y - 9);
            ctx.lineTo(cx, y - 4);
            ctx.lineTo(cx + 14, y - 9);
            ctx.lineTo(cx + 12, y - 2);
            ctx.lineTo(cx, y + 3);
            ctx.lineTo(cx - 12, y - 2);
            ctx.closePath();
            ctx.globalAlpha = 0.25;
            ctx.fill();
            ctx.globalAlpha = 1;

            // Armored gorget collar
            ctx.fillStyle = rp.metalDark;
            ctx.fillRect(cx - 12, y - 12.5, 24, 3.8);
            ctx.fillStyle = rp.tier >= 3 ? rp.accent : rp.metalHi;
            ctx.fillRect(cx - 11, y - 12, 22, 1.6);

            // Central sternum ridge or runic sigil
            if (isRuneknight) {
                HeroBattlerRenderer._setGlow(ctx, rp.glow, 6);
                ctx.fillStyle = rp.tier === 1 ? rp.metalHi : rp.accent;
                ctx.fillRect(cx - 2, y - 8, 4, 16);
                ctx.fillRect(cx - 7, y - 3, 14, 3);
                HeroBattlerRenderer._clearGlow(ctx);
            } else if (isWarlord) {
                // Bold V-ribbed warlord chest plates
                ctx.strokeStyle = rp.tier >= 3 ? rp.accent : rp.metalHi;
                ctx.lineWidth = 2.0;
                ctx.beginPath();
                ctx.moveTo(cx - 14, y - 7); ctx.lineTo(cx, y + 2); ctx.lineTo(cx + 14, y - 7);
                ctx.moveTo(cx - 11, y - 1); ctx.lineTo(cx, y + 6); ctx.lineTo(cx + 11, y - 1);
                ctx.stroke();
            } else {
                // Knight crest vertical bevel
                ctx.fillStyle = rp.tier >= 3 ? rp.accent : rp.metalHi;
                ctx.fillRect(cx - 1.5, y - 9, 3, 17);
            }
        } else if (isWindrunner) {
            // Sleek ranger jerkin with diagonal leather bandolier & buckle
            ctx.fillStyle = rp.cloth;
            ctx.beginPath();
            ctx.moveTo(cx - 11, y - 11); ctx.lineTo(cx, y - 2); ctx.lineTo(cx + 11, y - 11);
            ctx.closePath(); ctx.fill();
            ctx.strokeStyle = rp.leatherDark;
            ctx.lineWidth = 4.2;
            ctx.beginPath();
            ctx.moveTo(cx - 16, y - 10); ctx.lineTo(cx + 15, y + 10);
            ctx.stroke();
            ctx.strokeStyle = rp.trim;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(cx - 16, y - 10); ctx.lineTo(cx + 15, y + 10);
            ctx.stroke();
        } else if (isArchmage) {
            // Grand wizard robe-vestments with central ornate mystic stole & glowing sigil
            ctx.fillStyle = rp.clothDark;
            ctx.fillRect(cx - 7, y - 12, 14, 26);
            ctx.fillStyle = rp.tier === 1 ? rp.trim : rp.accent;
            ctx.fillRect(cx - 5, y - 12, 2.2, 26);
            ctx.fillRect(cx + 2.8, y - 12, 2.2, 26);
            // Arcane diamond chest crest
            HeroBattlerRenderer._setGlow(ctx, rp.glow, 6);
            ctx.fillStyle = rp.gem;
            ctx.beginPath();
            ctx.moveTo(cx, y - 7); ctx.lineTo(cx + 4.5, y - 2); ctx.lineTo(cx, y + 3); ctx.lineTo(cx - 4.5, y - 2);
            ctx.closePath(); ctx.fill();
            HeroBattlerRenderer._clearGlow(ctx);
        } else if (isSkirmisher) {
            // Half-plate duelist chest with cloth surcoat half & diagonal cross-strap
            ctx.fillStyle = rp.cloth;
            ctx.beginPath();
            safeRoundRect(ctx, cx, y - 11, 18, 24, 4);
            ctx.fill();
            ctx.strokeStyle = rp.leatherDark;
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.moveTo(cx + 15, y - 10); ctx.lineTo(cx - 15, y + 10);
            ctx.stroke();
        } else if (isBattlemage) {
            // Spellsword mail-and-silk surcoat: central metallic scale panel + arcane sash
            ctx.fillStyle = rp.metal;
            ctx.beginPath();
            safeRoundRect(ctx, cx - 10, y - 10, 20, 21, 3);
            ctx.fill();
            ctx.strokeStyle = rp.metalHi;
            ctx.lineWidth = 0.9;
            for (let row = -6; row <= 6; row += 4) {
                ctx.beginPath();
                ctx.moveTo(cx - 9, y + row); ctx.lineTo(cx + 9, y + row);
                ctx.stroke();
            }
            ctx.strokeStyle = rp.tier === 1 ? rp.trim : rp.accent;
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(cx - 16, y - 10); ctx.lineTo(cx + 16, y + 9);
            ctx.stroke();
        }

        // Shoulder Pauldrons / Mantle Caps (scale dramatically from Plains -> Mountains!)
        const drawPauldrons = (leftOn, rightOn) => {
            for (const dir of [-1, 1]) {
                if (dir === -1 && !leftOn) continue;
                if (dir === 1 && !rightOn) continue;
                const px = cx + dir * 18.5;
                const py = y - 8;
                const pw = isWarlord ? 8.5 : (isFullPlate || isRuneknight ? 7.2 : 5.5);
                const ph = isWarlord ? 7.5 : (isFullPlate || isRuneknight ? 6.2 : 4.8);
                ctx.fillStyle = (isArchmage || isWindrunner) ? rp.clothDark : rp.metal;
                ctx.strokeStyle = rp.tier >= 3 ? rp.accent : rp.metalDark;
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                safeEllipse(ctx, px, py, pw, ph, dir * 0.25, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                // Progressive regional shoulder crest!
                if (rp.tier === 2) {
                    // Forest: curved emerald leaf ridge on shoulder
                    ctx.fillStyle = '#4ade80';
                    ctx.beginPath();
                    ctx.moveTo(px - dir * 2, py - 3);
                    ctx.lineTo(px + dir * 6.5, py - 6.5);
                    ctx.lineTo(px + dir * 3, py + 1);
                    ctx.closePath(); ctx.fill();
                } else if (rp.tier === 3) {
                    // Desert: golden sun-ray crest & ruby stud
                    ctx.fillStyle = '#fef08a';
                    ctx.beginPath();
                    ctx.moveTo(px, py - ph); ctx.lineTo(px + dir * 5, py - ph - 4); ctx.lineTo(px + dir * 4, py - 1);
                    ctx.closePath(); ctx.fill();
                    ctx.fillStyle = '#f43f5e';
                    ctx.beginPath(); ctx.arc(px, py, 2, 0, Math.PI * 2); ctx.fill();
                } else if (rp.tier === 4) {
                    // Hills: angular silver-winged storm pauldron with glowing cyan chevron
                    ctx.fillStyle = '#e2e8f0';
                    ctx.beginPath();
                    ctx.moveTo(px - dir * 1, py - ph); ctx.lineTo(px + dir * 8, py - ph - 5); ctx.lineTo(px + dir * 5, py + 2);
                    ctx.closePath(); ctx.fill();
                    HeroBattlerRenderer._setGlow(ctx, rp.glow, 4);
                    ctx.fillStyle = '#38bdf8';
                    ctx.beginPath(); ctx.arc(px, py, 2.2, 0, Math.PI * 2); ctx.fill();
                    HeroBattlerRenderer._clearGlow(ctx);
                } else if (rp.tier === 5) {
                    // Mountains: EPIC curved ivory dragonbone horn-pauldrons & molten magma core!
                    ctx.fillStyle = '#f5ead6';
                    ctx.strokeStyle = '#3a2229';
                    ctx.lineWidth = 0.9;
                    ctx.beginPath();
                    ctx.moveTo(px - dir * 2, py - 3);
                    ctx.quadraticCurveTo(px + dir * 9, py - 15, px + dir * 12, py - 11);
                    ctx.quadraticCurveTo(px + dir * 7, py - 4, px + dir * 3, py + 2);
                    ctx.closePath(); ctx.fill(); ctx.stroke();
                    HeroBattlerRenderer._setGlow(ctx, rp.glow, 6);
                    ctx.fillStyle = '#ff3b1f';
                    ctx.beginPath(); ctx.arc(px, py, 2.5, 0, Math.PI * 2); ctx.fill();
                    HeroBattlerRenderer._clearGlow(ctx);
                }
            }
        };

        if (isFullPlate || isWarlord || isRuneknight || isArchmage || isBattlemage) {
            drawPauldrons(true, true);
        } else if (isSkirmisher) {
            drawPauldrons(true, false); // Asymmetric single duelist pauldron!
        } else if (isWindrunner && rp.tier >= 2) {
            drawPauldrons(true, true);
        } else if (isBrigandine && rp.tier >= 3) {
            drawPauldrons(true, true);
        }

        // Regional chest centerpiece accents (Tier 2–5 escalation!)
        if (rp.tier === 2 && !isArchmage) {
            // Forest: emerald leaf clasp at center chest
            ctx.fillStyle = '#4ade80';
            ctx.beginPath();
            ctx.moveTo(cx, y - 6); ctx.lineTo(cx + 3.5, y - 1); ctx.lineTo(cx, y + 4); ctx.lineTo(cx - 3.5, y - 1);
            ctx.closePath(); ctx.fill();
        } else if (rp.tier === 3 && !isArchmage) {
            // Desert: golden solar disk + ruby core
            ctx.fillStyle = '#fef08a';
            ctx.beginPath(); ctx.arc(cx, y - 1, 4.2, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#f43f5e';
            ctx.beginPath(); ctx.arc(cx, y - 1, 2.2, 0, Math.PI * 2); ctx.fill();
        } else if (rp.tier === 4 && !isRuneknight && !isArchmage) {
            // Hills: glowing cyan storm-rune diamond
            HeroBattlerRenderer._setGlow(ctx, rp.glow, 5);
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.moveTo(cx, y - 6); ctx.lineTo(cx + 4, y - 1); ctx.lineTo(cx, y + 4); ctx.lineTo(cx - 4, y - 1);
            ctx.closePath(); ctx.fill();
            HeroBattlerRenderer._clearGlow(ctx);
        } else if (rp.tier === 5) {
            // Mountains: jagged molten magma fissure veins across chestplate!
            HeroBattlerRenderer._setGlow(ctx, rp.glow, 7);
            ctx.strokeStyle = '#ff3b1f';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(cx - 10, y - 6); ctx.lineTo(cx - 3, y - 1); ctx.lineTo(cx, y + 4);
            ctx.lineTo(cx + 4, y - 1); ctx.lineTo(cx + 10, y - 6);
            ctx.stroke();
            ctx.fillStyle = '#fbbf24';
            ctx.beginPath(); ctx.arc(cx, y - 1, 2.6, 0, Math.PI * 2); ctx.fill();
            HeroBattlerRenderer._clearGlow(ctx);
        }

        // Waist Belt (harmonizes regional belt with hero's custom buckle!)
        ctx.fillStyle = rp.tier >= 4 ? rp.metalDark : rp.leatherDark;
        ctx.fillRect(cx - 19, y + 9, 38, 5.2);
        ctx.fillStyle = rp.tier >= 3 ? rp.accent : rp.trim;
        ctx.fillRect(cx - 18, y + 9.2, 36, 1.1);
        const bCol = rp.tier === 1 ? pal.buckle : (rp.tier >= 3 ? rp.accent : rp.trim);
        const bRim = rp.tier === 1 ? pal.buckleRim : (rp.tier === 5 ? rp.gem : rp.metalHi);
        HeroBattlerRenderer.drawBeltBuckle(ctx, cx, y + 11.6, pal.buckleStyle, bCol, bRim, 1.0);
        ctx.restore();
    }

    // -------------------------------------------------------------------------
    // AMULET (6 Distinct Build Pendants × 5 Regions — sits cleanly on upper chest!)
    // -------------------------------------------------------------------------
    static drawAmulet(ctx, item, cx, y, animTick = 0) {
        if (!item) return;
        const id = HeroBattlerRenderer.getItemId(item);
        const rp = HeroBattlerRenderer.getRegionGearPalette(item);
        const buildCol = HeroBattlerRenderer.getBuildAccentColor(id, rp);
        const chainCol = rp.tier === 1 ? '#b8c0c8' : (rp.tier === 2 ? '#d4a259' : (rp.tier === 3 ? '#fbbf24' : (rp.tier === 4 ? '#e2e8f0' : '#fbbf24')));

        ctx.save();
        // Metallic neck chain draping naturally around collar
        ctx.strokeStyle = chainCol;
        ctx.lineWidth = rp.tier >= 4 ? 1.8 : 1.35;
        ctx.beginPath();
        ctx.moveTo(cx - 8.5, y - 11.5);
        ctx.quadraticCurveTo(cx, y - 3.5, cx + 8.5, y - 11.5);
        ctx.stroke();

        const py = y - 4.2;
        if (rp.tier >= 2) {
            HeroBattlerRenderer._setGlow(ctx, rp.tier === 5 ? '#ff3b1f' : buildCol, rp.tier >= 4 ? 7 : 4);
        }

        if (id === 'brawler_amulet') {
            // Spiked war-torc fang medallion
            ctx.fillStyle = chainCol;
            ctx.beginPath();
            ctx.moveTo(cx - 5.2, py - 2.2); ctx.lineTo(cx + 5.2, py - 2.2);
            ctx.lineTo(cx, py + 5.4);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = buildCol;
            ctx.beginPath(); ctx.arc(cx, py + 0.5, 2.2, 0, Math.PI * 2); ctx.fill();
        } else if (id === 'windrunner_amulet') {
            // Swept emerald winged feather charm
            ctx.fillStyle = chainCol;
            ctx.beginPath();
            ctx.moveTo(cx - 6.2, py - 1); ctx.lineTo(cx, py + 4.5); ctx.lineTo(cx + 6.2, py - 1); ctx.lineTo(cx, py - 2.5);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = buildCol;
            ctx.beginPath(); safeEllipse(ctx, cx, py + 0.5, 2.2, 3, 0, 0, Math.PI * 2); ctx.fill();
        } else if (id === 'arcane_amulet') {
            // Radiant Arcane Orb / Eye of the Dragon!
            ctx.fillStyle = chainCol;
            ctx.beginPath();
            safeEllipse(ctx, cx, py + 0.5, 5.2, 3.8, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = rp.tier === 5 ? '#ff3b1f' : buildCol;
            ctx.beginPath();
            safeEllipse(ctx, cx, py + 0.5, 3.6, 2.6, 0, 0, Math.PI * 2);
            ctx.fill();
            // Slit dragon pupil in Mountains, bright star core otherwise!
            ctx.fillStyle = rp.tier === 5 ? '#1a0505' : '#ffffff';
            if (rp.tier === 5) {
                ctx.fillRect(cx - 0.7, py - 1.8, 1.4, 4.6);
            } else {
                ctx.beginPath(); ctx.arc(cx, py + 0.5, 1.3, 0, Math.PI * 2); ctx.fill();
            }
        } else if (id === 'skirmisher_amulet') {
            // Faceted amber-gold chevron emblem
            ctx.fillStyle = chainCol;
            ctx.beginPath();
            ctx.moveTo(cx, py - 3.2); ctx.lineTo(cx + 4.8, py + 0.8); ctx.lineTo(cx, py + 4.8); ctx.lineTo(cx - 4.8, py + 0.8);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = buildCol;
            ctx.beginPath();
            ctx.moveTo(cx, py - 1.8); ctx.lineTo(cx + 2.8, py + 0.8); ctx.lineTo(cx, py + 3.2); ctx.lineTo(cx - 2.8, py + 0.8);
            ctx.closePath(); ctx.fill();
        } else if (id === 'inquisitor_amulet') {
            // Runic shield-cross medallion
            ctx.fillStyle = chainCol;
            ctx.fillRect(cx - 4.5, py - 1.4, 9, 3.2);
            ctx.fillRect(cx - 1.6, py - 3.6, 3.2, 8.2);
            ctx.fillStyle = buildCol;
            ctx.fillRect(cx - 1.2, py - 1.2, 2.4, 2.4);
        } else {
            // Spellweaver twin-gem crescent talisman
            ctx.fillStyle = chainCol;
            ctx.beginPath(); ctx.arc(cx, py + 0.6, 4.3, 0.2, Math.PI - 0.2); ctx.fill();
            ctx.fillStyle = buildCol;
            ctx.beginPath(); ctx.arc(cx, py + 0.2, 2.4, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(cx - 0.7, py - 0.5, 0.9, 0, Math.PI * 2); ctx.fill();
        }
        HeroBattlerRenderer._clearGlow(ctx);
        ctx.restore();
    }

    // -------------------------------------------------------------------------
    // HEADGEAR (8 Distinct Archetypes × 5 Unmistakable Regional Themes!)
    // Open crowns/diadems preserve hero's custom front hair; helms/hoods hug head cleanly!
    // -------------------------------------------------------------------------
    static drawHeadgear(ctx, item, cx, headY, pal) {
        if (!item) return;
        const id = HeroBattlerRenderer.getItemId(item);
        const rp = HeroBattlerRenderer.getRegionGearPalette(item);

        ctx.save();
        if (id === 'scout_hood') {
            // Initiate Cap / Hood: fitted adventurer hood/cap with brow cuff
            ctx.fillStyle = rp.tier === 1 ? rp.leather : rp.cloth;
            ctx.strokeStyle = rp.tier === 1 ? rp.leatherDark : rp.clothDark;
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.arc(cx, headY - 1, 15.2, Math.PI * 0.96, Math.PI * 2.04);
            ctx.lineTo(cx + 15, headY - 2);
            ctx.quadraticCurveTo(cx, headY - 8, cx - 15, headY - 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Folded brow rim band
            ctx.fillStyle = rp.trim;
            ctx.beginPath();
            safeRoundRect(ctx, cx - 15.2, headY - 7.5, 30.4, 3.6, 1.5);
            ctx.fill();
            // Regional cap badge/crest
            if (rp.tier === 2) {
                // Forest leaf feather tucked in cap
                ctx.fillStyle = '#4ade80';
                ctx.beginPath();
                ctx.moveTo(cx + 9, headY - 8); ctx.quadraticCurveTo(cx + 18, headY - 19, cx + 15, headY - 22);
                ctx.quadraticCurveTo(cx + 10, headY - 15, cx + 6, headY - 8);
                ctx.closePath(); ctx.fill();
            } else if (rp.tier === 3) {
                // Desert gold sunburst medallion & tail veil
                ctx.fillStyle = '#fbbf24';
                ctx.beginPath(); ctx.arc(cx, headY - 10, 3.2, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#f43f5e';
                ctx.beginPath(); ctx.arc(cx, headY - 10, 1.6, 0, Math.PI * 2); ctx.fill();
            } else if (rp.tier === 4) {
                HeroBattlerRenderer._setGlow(ctx, rp.glow, 4);
                ctx.fillStyle = '#38bdf8';
                ctx.fillRect(cx - 2, headY - 13, 4, 5);
                HeroBattlerRenderer._clearGlow(ctx);
            } else if (rp.tier === 5) {
                // Drakeskin cap with twin short ivory dragonbone horns!
                ctx.fillStyle = '#f5ead6';
                ctx.beginPath();
                ctx.moveTo(cx - 10, headY - 11); ctx.lineTo(cx - 17, headY - 21); ctx.lineTo(cx - 6, headY - 14);
                ctx.moveTo(cx + 10, headY - 11); ctx.lineTo(cx + 17, headY - 21); ctx.lineTo(cx + 6, headY - 14);
                ctx.fill();
            }
        } else if (id === 'knight_helm') {
            // Full Enclosed Regional Greathelm (Plains Iron -> Forest Ironbark Antlers -> Desert Colossus -> Hills Citadel Wings -> Mountains Impervious Dragonhelm!)
            ctx.fillStyle = rp.metal;
            ctx.strokeStyle = rp.metalDark;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(cx, headY - 1, 15.5, Math.PI, 0);
            ctx.lineTo(cx + 15.5, headY + 9.5);
            ctx.lineTo(cx + 8, headY + 14.5);
            ctx.lineTo(cx - 8, headY + 14.5);
            ctx.lineTo(cx - 15.5, headY + 9.5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Specular helm dome highlight
            ctx.fillStyle = rp.metalHi;
            ctx.globalAlpha = 0.25;
            ctx.beginPath();
            safeEllipse(ctx, cx - 5, headY - 8, 5, 3, -0.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;

            // Dark visor slit & breathing slots
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(cx - 11.5, headY - 2.5, 23, 3.6);
            ctx.fillRect(cx - 2, headY + 1, 4, 10.5);
            // Center vertical metal ridge
            ctx.fillStyle = rp.tier >= 3 ? rp.accent : rp.metalHi;
            ctx.fillRect(cx - 1.3, headY - 16, 2.6, 13.5);
            // Visor brow trim
            ctx.fillRect(cx - 12.5, headY - 4.2, 25, 1.8);

            // Progressive Regional Greathelm Crests!
            if (rp.tier === 1) {
                // Plains: simple modest iron crest comb
                ctx.fillStyle = rp.metalDark;
                ctx.fillRect(cx - 2, headY - 19, 4, 4);
            } else if (rp.tier === 2) {
                // Forest: branching living antlers + emerald leaf gem
                ctx.strokeStyle = rp.accent;
                ctx.lineWidth = 2.2;
                ctx.lineCap = 'round';
                for (const dir of [-1, 1]) {
                    ctx.beginPath();
                    ctx.moveTo(cx + dir * 9, headY - 11);
                    ctx.lineTo(cx + dir * 18, headY - 23);
                    ctx.moveTo(cx + dir * 14, headY - 17);
                    ctx.lineTo(cx + dir * 12, headY - 24);
                    ctx.stroke();
                }
                ctx.fillStyle = '#4ade80';
                ctx.beginPath(); ctx.arc(cx, headY - 10, 2.5, 0, Math.PI * 2); ctx.fill();
            } else if (rp.tier === 3) {
                // Desert: Colossus gilded sun-crest & glowing ruby visor eyes
                ctx.fillStyle = '#fbbf24';
                ctx.beginPath();
                ctx.moveTo(cx - 6, headY - 15); ctx.lineTo(cx, headY - 26); ctx.lineTo(cx + 6, headY - 15);
                ctx.closePath(); ctx.fill();
                ctx.fillStyle = '#f43f5e';
                ctx.fillRect(cx - 7, headY - 1.8, 3.5, 2);
                ctx.fillRect(cx + 3.5, headY - 1.8, 3.5, 2);
            } else if (rp.tier === 4) {
                // Hills: Silver Titansteel side-wings + glowing cyan visor eyes!
                ctx.fillStyle = '#e2e8f0';
                for (const dir of [-1, 1]) {
                    ctx.beginPath();
                    ctx.moveTo(cx + dir * 13, headY - 5);
                    ctx.lineTo(cx + dir * 23, headY - 20);
                    ctx.lineTo(cx + dir * 18, headY - 8);
                    ctx.lineTo(cx + dir * 14, headY - 1);
                    ctx.closePath(); ctx.fill();
                }
                HeroBattlerRenderer._setGlow(ctx, rp.glow, 6);
                ctx.fillStyle = '#38bdf8';
                ctx.fillRect(cx - 7.5, headY - 1.8, 4, 2.2);
                ctx.fillRect(cx + 3.5, headY - 1.8, 4, 2.2);
                HeroBattlerRenderer._clearGlow(ctx);
            } else if (rp.tier === 5) {
                // Mountains: EPIC Impervious Dragonhelm with sweeping curved ivory dragon horns & blazing magma eyes!
                ctx.fillStyle = '#f5ead6';
                ctx.strokeStyle = '#3a2229';
                ctx.lineWidth = 1.0;
                for (const dir of [-1, 1]) {
                    ctx.beginPath();
                    ctx.moveTo(cx + dir * 10, headY - 10);
                    ctx.quadraticCurveTo(cx + dir * 23, headY - 18, cx + dir * 19, headY - 29);
                    ctx.quadraticCurveTo(cx + dir * 15, headY - 20, cx + dir * 6, headY - 14);
                    ctx.closePath(); ctx.fill(); ctx.stroke();
                }
                // Center dragonbone crest ridge
                ctx.fillStyle = '#fbbf24';
                ctx.beginPath();
                ctx.moveTo(cx - 3, headY - 15); ctx.lineTo(cx, headY - 24); ctx.lineTo(cx + 3, headY - 15);
                ctx.closePath(); ctx.fill();
                // Blazing molten eyes inside visor!
                HeroBattlerRenderer._setGlow(ctx, rp.glow, 7);
                ctx.fillStyle = '#ff3b1f';
                ctx.fillRect(cx - 8, headY - 2, 4.5, 2.4);
                ctx.fillRect(cx + 3.5, headY - 2, 4.5, 2.4);
                HeroBattlerRenderer._clearGlow(ctx);
            }
        } else if (id === 'warlord_helm') {
            // Fierce Warlord Open-Jaw Horned Helm with nose-guard & heavy cheek plates
            ctx.fillStyle = rp.metal;
            ctx.strokeStyle = rp.metalDark;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(cx, headY - 1, 15.6, Math.PI * 0.92, Math.PI * 2.08);
            ctx.lineTo(cx + 15.5, headY + 9);
            ctx.lineTo(cx + 9.5, headY + 10);
            ctx.lineTo(cx + 9.5, headY - 3);
            ctx.lineTo(cx - 9.5, headY - 3);
            ctx.lineTo(cx - 9.5, headY + 10);
            ctx.lineTo(cx - 15.5, headY + 9);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Heavy vertical nose-guard
            ctx.fillStyle = rp.tier >= 3 ? rp.accent : rp.metalHi;
            ctx.fillRect(cx - 2, headY - 7, 4, 11);
            ctx.fillRect(cx - 12, headY - 6.5, 24, 2.5);
            // Warlord Horns (short iron spikes in Plains -> huge curved ivory horns in Mountains!)
            const hornLen = 7 + rp.tier * 2.4;
            ctx.fillStyle = rp.tier === 5 ? '#f5ead6' : (rp.tier === 3 ? '#fbbf24' : rp.metalHi);
            ctx.strokeStyle = rp.metalDark;
            ctx.lineWidth = 1;
            for (const dir of [-1, 1]) {
                ctx.beginPath();
                ctx.moveTo(cx + dir * 11, headY - 9);
                ctx.quadraticCurveTo(cx + dir * (13 + hornLen * 0.6), headY - 11, cx + dir * (10 + hornLen * 0.7), headY - 10 - hornLen);
                ctx.quadraticCurveTo(cx + dir * (10 + hornLen * 0.25), headY - 13, cx + dir * 8, headY - 13);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
            }
            if (rp.tier >= 4) {
                HeroBattlerRenderer._setGlow(ctx, rp.glow, 5);
                ctx.fillStyle = rp.gem;
                ctx.beginPath(); ctx.arc(cx, headY - 11, 2.5, 0, Math.PI * 2); ctx.fill();
                HeroBattlerRenderer._clearGlow(ctx);
            }
        } else if (id === 'windrunner_hood') {
            // Sleek Windrunner Visor Cowl with swept side wing-cheeks
            ctx.fillStyle = rp.cloth;
            ctx.strokeStyle = rp.clothDark;
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(cx - 16, headY + 3);
            ctx.quadraticCurveTo(cx - 18, headY - 16, cx, headY - 19);
            ctx.quadraticCurveTo(cx + 18, headY - 16, cx + 16, headY + 3);
            ctx.lineTo(cx + 11, headY - 3);
            ctx.quadraticCurveTo(cx, headY - 9, cx - 11, headY - 3);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Swept aerodynamic side visor fins
            ctx.fillStyle = rp.tier === 1 ? rp.trim : rp.accent;
            for (const dir of [-1, 1]) {
                ctx.beginPath();
                ctx.moveTo(cx + dir * 13, headY - 6);
                ctx.lineTo(cx + dir * (18 + rp.tier * 1.1), headY - 14 - rp.tier);
                ctx.lineTo(cx + dir * 14, headY - 1);
                ctx.closePath(); ctx.fill();
            }
            // Forehead visor clasp
            ctx.fillStyle = rp.gem;
            ctx.beginPath(); ctx.arc(cx, headY - 9.5, 2.2, 0, Math.PI * 2); ctx.fill();
        } else if (id === 'sage_circlet') {
            // OPEN Archmage Crown / Circlet / Mitre (Sits neatly OVER custom hair!)
            const bandCol = rp.tier === 1 ? rp.metalHi : (rp.tier === 2 ? '#d4a259' : (rp.tier === 3 ? '#fbbf24' : (rp.tier === 4 ? '#e2e8f0' : '#fbbf24')));
            ctx.fillStyle = bandCol;
            ctx.strokeStyle = rp.metalDark;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            safeRoundRect(ctx, cx - 13.5, headY - 11.5, 27, 4, 1.5);
            ctx.fill();
            ctx.stroke();
            // Rising crown points (modest circlet in Plains -> radiant 5-point Celestial Dragon Crown in Mountains!)
            const crownH = 5 + rp.tier * 2.6;
            ctx.beginPath();
            ctx.moveTo(cx - 10, headY - 11.5);
            ctx.lineTo(cx - 8, headY - 11.5 - crownH * 0.55);
            ctx.lineTo(cx - 4, headY - 11.5);
            ctx.lineTo(cx, headY - 11.5 - crownH);
            ctx.lineTo(cx + 4, headY - 11.5);
            ctx.lineTo(cx + 8, headY - 11.5 - crownH * 0.55);
            ctx.lineTo(cx + 10, headY - 11.5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Center radiant gem
            if (rp.tier >= 2) HeroBattlerRenderer._setGlow(ctx, rp.glow, 6);
            ctx.fillStyle = rp.gem;
            ctx.beginPath();
            ctx.moveTo(cx, headY - 13.5); ctx.lineTo(cx + 3, headY - 9.5); ctx.lineTo(cx, headY - 5.5); ctx.lineTo(cx - 3, headY - 9.5);
            ctx.closePath(); ctx.fill();
            HeroBattlerRenderer._clearGlow(ctx);
        } else if (id === 'skirmisher_helm') {
            // Open-face Duelist Barbute / Casque with sweeping side crest plume!
            ctx.fillStyle = rp.metal;
            ctx.strokeStyle = rp.metalDark;
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.arc(cx, headY - 1, 15.2, Math.PI * 0.92, Math.PI * 2.08);
            ctx.lineTo(cx + 14.5, headY + 7);
            ctx.lineTo(cx + 10, headY + 7);
            ctx.lineTo(cx + 10, headY - 4);
            ctx.quadraticCurveTo(cx, headY - 8, cx - 10, headY - 4);
            ctx.lineTo(cx - 10, headY + 7);
            ctx.lineTo(cx - 14.5, headY + 7);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Sweeping plume crest
            ctx.fillStyle = rp.tier === 1 ? '#b45309' : (rp.tier === 2 ? '#22c55e' : (rp.tier === 3 ? '#f43f5e' : (rp.tier === 4 ? '#38bdf8' : '#ff3b1f')));
            ctx.beginPath();
            ctx.moveTo(cx - 2, headY - 15);
            ctx.quadraticCurveTo(cx - 14, headY - 26, cx - 20, headY - 14);
            ctx.quadraticCurveTo(cx - 10, headY - 18, cx + 2, headY - 14);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = rp.accent;
            ctx.fillRect(cx - 12, headY - 6.5, 24, 2);
        } else if (id === 'inquisitor_helm') {
            // Angular Runeknight Templar Helm with glowing T-visor & forehead rune
            ctx.fillStyle = rp.metal;
            ctx.strokeStyle = rp.metalDark;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(cx - 15, headY + 8);
            ctx.lineTo(cx - 15.5, headY - 8);
            ctx.lineTo(cx, headY - 19);
            ctx.lineTo(cx + 15.5, headY - 8);
            ctx.lineTo(cx + 15, headY + 8);
            ctx.lineTo(cx + 6, headY + 13);
            ctx.lineTo(cx - 6, headY + 13);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // T-visor slit
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(cx - 10, headY - 2.5, 20, 3.5);
            ctx.fillRect(cx - 2.2, headY - 2, 4.4, 12);
            // Glowing forehead runic cross
            if (rp.tier >= 2) HeroBattlerRenderer._setGlow(ctx, rp.glow, 6);
            ctx.fillStyle = rp.tier === 1 ? rp.metalHi : rp.accent;
            ctx.fillRect(cx - 1.5, headY - 15, 3, 9);
            ctx.fillRect(cx - 5, headY - 11.5, 10, 2.5);
            HeroBattlerRenderer._clearGlow(ctx);
            if (rp.tier === 5) {
                // Dragonbone finned brow spikes
                ctx.fillStyle = '#f5ead6';
                ctx.beginPath();
                ctx.moveTo(cx - 13, headY - 8); ctx.lineTo(cx - 20, headY - 19); ctx.lineTo(cx - 8, headY - 12);
                ctx.moveTo(cx + 13, headY - 8); ctx.lineTo(cx + 20, headY - 19); ctx.lineTo(cx + 8, headY - 12);
                ctx.fill();
            }
        } else {
            // spellweaver_crown: OPEN Delicate Winged Arcane Diadem (preserves custom hair!)
            const bandCol = rp.tier === 1 ? rp.metalHi : (rp.tier >= 3 ? rp.accent : '#4ade80');
            ctx.strokeStyle = bandCol;
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(cx - 13, headY - 8);
            ctx.quadraticCurveTo(cx, headY - 13, cx + 13, headY - 8);
            ctx.stroke();
            // Twin swept mystic wings
            ctx.fillStyle = bandCol;
            for (const dir of [-1, 1]) {
                ctx.beginPath();
                ctx.moveTo(cx + dir * 7, headY - 10);
                ctx.lineTo(cx + dir * (13 + rp.tier * 1.4), headY - 18 - rp.tier * 1.5);
                ctx.lineTo(cx + dir * 11, headY - 8);
                ctx.closePath(); ctx.fill();
            }
            // Center glowing gem
            if (rp.tier >= 2) HeroBattlerRenderer._setGlow(ctx, rp.glow, 6);
            ctx.fillStyle = rp.gem;
            ctx.beginPath(); ctx.arc(cx, headY - 10.5, 2.8, 0, Math.PI * 2); ctx.fill();
            HeroBattlerRenderer._clearGlow(ctx);
        }
        ctx.restore();
    }

    // -------------------------------------------------------------------------
    // SHIELDS (ALL 7 Shield Templates × 5 Unmistakable Regional Themes!)
    // -------------------------------------------------------------------------
    static drawShield(ctx, item, cx, y, animTick = 0) {
        if (!item) return;
        const id = HeroBattlerRenderer.getItemId(item);
        const rp = HeroBattlerRenderer.getRegionGearPalette(item);
        const sx = cx - 23;
        const sy = y + 3;

        ctx.save();
        ctx.translate(sx, sy);

        const isBuckler = id === 'buckler_shield';
        const isTarge = id === 'targe_shield';
        const isKite = id === 'kite_shield';
        const isTower = id === 'tower_shield';
        const isSpellBuckler = id === 'spellguard_buckler';
        const isRunicKite = id === 'runic_kiteshield';
        const isAegis = id === 'aegis_tower_shield';
        const isMagicShield = isSpellBuckler || isRunicKite || isAegis;

        if (isMagicShield || rp.tier === 5) {
            HeroBattlerRenderer._setGlow(ctx, isMagicShield ? (rp.glow || 'rgba(56, 189, 248, 0.55)') : rp.glow, rp.tier >= 4 ? 8 : 5);
        }

        const faceFill = isMagicShield ? rp.cloth : (isBuckler || isTarge ? rp.wood : rp.metal);
        const rimCol = rp.tier === 1 ? rp.metalHi : (rp.tier >= 3 ? rp.accent : rp.trim);

        ctx.fillStyle = faceFill;
        ctx.strokeStyle = rimCol;
        ctx.lineWidth = isTower || isAegis ? 2.4 : 2.0;

        if (isBuckler || isSpellBuckler) {
            // Small agile round buckler (r = 10)
            ctx.beginPath();
            ctx.arc(0, 0, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            HeroBattlerRenderer._clearGlow(ctx);
            if (isSpellBuckler) {
                ctx.strokeStyle = rp.gem;
                ctx.lineWidth = 1.2;
                ctx.beginPath(); ctx.arc(0, 0, 6.2, 0, Math.PI * 2); ctx.stroke();
                ctx.fillStyle = rp.gem;
                ctx.beginPath();
                ctx.moveTo(0, -4); ctx.lineTo(3.2, 0); ctx.lineTo(0, 4); ctx.lineTo(-3.2, 0);
                ctx.closePath(); ctx.fill();
            } else {
                // Raised metal center boss + 4 rivets
                ctx.fillStyle = rp.metalHi;
                ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = rp.metalDark;
                for (const [rx, ry] of [[-6, 0], [6, 0], [0, -6], [0, 6]]) {
                    ctx.fillRect(rx - 0.8, ry - 0.8, 1.6, 1.6);
                }
            }
        } else if (isTarge) {
            // Medium round banded highland targe (r = 13) with radial straps & central boss
            ctx.beginPath();
            ctx.arc(0, 0, 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            HeroBattlerRenderer._clearGlow(ctx);
            ctx.strokeStyle = rp.metal;
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(-12, 0); ctx.lineTo(12, 0);
            ctx.moveTo(0, -12); ctx.lineTo(0, 12);
            ctx.stroke();
            ctx.fillStyle = rp.tier >= 3 ? rp.accent : rp.metalHi;
            ctx.beginPath(); ctx.arc(0, 0, 4.2, 0, Math.PI * 2); ctx.fill();
            if (rp.tier >= 2) {
                ctx.fillStyle = rp.gem;
                ctx.beginPath(); ctx.arc(0, 0, 2, 0, Math.PI * 2); ctx.fill();
            }
        } else if (isKite || isRunicKite) {
            // Classic elongated teardrop Kite Shield
            ctx.beginPath();
            ctx.moveTo(-11, -14);
            ctx.quadraticCurveTo(0, -17, 11, -14);
            ctx.lineTo(10, 4);
            ctx.quadraticCurveTo(6, 14, 0, 20);
            ctx.quadraticCurveTo(-6, 14, -10, 4);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            HeroBattlerRenderer._clearGlow(ctx);
            if (isRunicKite) {
                // Glowing runic lattice & diamond core
                HeroBattlerRenderer._setGlow(ctx, rp.glow || '#38bdf8', 6);
                ctx.strokeStyle = rp.gem;
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(0, -11); ctx.lineTo(0, 14);
                ctx.moveTo(-7, -3); ctx.lineTo(7, -3);
                ctx.stroke();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.moveTo(0, -7); ctx.lineTo(4, -3); ctx.lineTo(0, 1); ctx.lineTo(-4, -3);
                ctx.closePath(); ctx.fill();
                HeroBattlerRenderer._clearGlow(ctx);
            } else {
                // Heraldic vertical stripe + regional crest
                ctx.fillStyle = rp.cloth;
                ctx.fillRect(-3.2, -13, 6.4, 29);
                ctx.fillStyle = rimCol;
                ctx.fillRect(-8.5, -5, 17, 3);
            }
        } else if (isTower) {
            // Massive Tall Rectangular Fortress Tower Shield
            ctx.beginPath();
            safeRoundRect(ctx, -12, -20, 24, 41, 3);
            ctx.fill();
            ctx.stroke();
            HeroBattlerRenderer._clearGlow(ctx);
            // Horizontal riveted reinforcing bars
            ctx.fillStyle = rp.metalDark;
            ctx.fillRect(-11, -11, 22, 3);
            ctx.fillRect(-11, 8, 22, 3);
            // Center fortress crest
            ctx.fillStyle = rimCol;
            ctx.fillRect(-2.5, -18, 5, 37);
            ctx.fillStyle = rp.gem;
            ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2); ctx.fill();
        } else {
            // aegis_tower_shield: Majestic Winged Hexagonal Arcane Aegis!
            ctx.beginPath();
            ctx.moveTo(0, -22);
            ctx.lineTo(13, -14);
            ctx.lineTo(12, 11);
            ctx.lineTo(0, 22);
            ctx.lineTo(-12, 11);
            ctx.lineTo(-13, -14);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Inner glowing energy barrier hexagon
            ctx.strokeStyle = rp.gem;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(0, -15); ctx.lineTo(8, -9); ctx.lineTo(7, 7); ctx.lineTo(0, 15); ctx.lineTo(-7, 7); ctx.lineTo(-8, -9);
            ctx.closePath();
            ctx.stroke();
            // Radiant central core star
            const pulse = 3.5 + Math.sin(animTick * 0.16) * 0.8;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(0, -1, pulse, 0, Math.PI * 2); ctx.fill();
            HeroBattlerRenderer._clearGlow(ctx);
        }

        // Regional crest overlay for Tiers 2–5 on physical shields so region is unmistakable!
        if (rp.tier === 2 && !isMagicShield) {
            ctx.fillStyle = '#4ade80';
            ctx.beginPath();
            ctx.moveTo(0, -7); ctx.lineTo(4, 0); ctx.lineTo(0, 6); ctx.lineTo(-4, 0);
            ctx.closePath(); ctx.fill();
        } else if (rp.tier === 3 && !isMagicShield) {
            ctx.fillStyle = '#f43f5e';
            ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, Math.PI * 2); ctx.fill();
        } else if (rp.tier === 4 && !isMagicShield) {
            HeroBattlerRenderer._setGlow(ctx, rp.glow, 4);
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(-1.8, -6, 3.6, 12);
            HeroBattlerRenderer._clearGlow(ctx);
        } else if (rp.tier === 5) {
            // Dragonbone top & bottom shield fangs!
            ctx.fillStyle = '#f5ead6';
            ctx.beginPath();
            ctx.moveTo(-7, -14); ctx.lineTo(-12, -22); ctx.lineTo(-3, -15);
            ctx.moveTo(7, -14); ctx.lineTo(12, -22); ctx.lineTo(3, -15);
            ctx.fill();
        }
        ctx.restore();
    }

    // -------------------------------------------------------------------------
    // ALL 24 WEAPONS (23 Catalog + Goodman's Knife) × 5 Regions!
    // Works cleanly for Main Hand ('main') AND Off-Hand Dual-Wield / Titan's Grip ('off')!
    // Origin (0, 0) in local space = exact hand grip center!
    // -------------------------------------------------------------------------
    static drawWeapon(ctx, item, handSide, gripX, gripY, animTick = 0) {
        if (!item) return;
        const id = HeroBattlerRenderer.getItemId(item);
        const rp = HeroBattlerRenderer.getRegionGearPalette(item);
        const isOff = handSide === 'off';

        ctx.save();
        ctx.translate(gripX, gripY);
        if (isOff) {
            // Mirror cleanly to the left hand so dual-wield / Titan's Grip fans outward heroically!
            ctx.scale(-1, 1);
        }

        // Subtle regional edge glow for Desert+ magic weapons & all Mountains Dragonbone weapons!
        const isMagicWeapon = item.damageType === 'magical' || id === 'staff' || id === 'relic_sword' || id === 'mystic_wand' || id === 'great_staff' || id === 'tome' || id === 'archmage_staff' || id === 'spell_dagger' || id === 'runed_glaive' || id === 'arcane_bow';
        const bladeCol = rp.tier === 5 ? '#f5ead6' : rp.metal; // Mountains blades feature carved ivory dragonbone + obsidian core!
        const bladeHi = rp.tier === 5 ? '#ffffff' : rp.metalHi;
        const bladeDark = rp.metalDark;
        const guardCol = rp.tier === 1 ? '#8b7a62' : (rp.tier >= 3 ? rp.accent : rp.trim);

        const drawBladeVein = (x1, y1, x2, y2) => {
            if (rp.tier === 2) {
                ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 1.2;
                ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
            } else if (rp.tier === 3) {
                ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.3;
                ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
            } else if (rp.tier === 4) {
                HeroBattlerRenderer._setGlow(ctx, rp.glow, 5);
                ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.6;
                ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
                HeroBattlerRenderer._clearGlow(ctx);
            } else if (rp.tier === 5) {
                HeroBattlerRenderer._setGlow(ctx, rp.glow, 7);
                ctx.strokeStyle = '#ff3b1f'; ctx.lineWidth = 1.9;
                ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
                HeroBattlerRenderer._clearGlow(ctx);
            }
        };

        // ---- 1. GOODMAN'S KNIFE (Rustic village utility hunting knife) ----
        if (id === 'goodman_knife') {
            ctx.rotate(0.28);
            // Wooden handle with brass rivets
            ctx.fillStyle = '#6d4c41';
            ctx.fillRect(-2.2, -1, 4.4, 10);
            ctx.fillStyle = '#d4a259';
            ctx.fillRect(-0.8, 2, 1.6, 1.6);
            ctx.fillRect(-0.8, 6, 1.6, 1.6);
            // Small iron bolster
            ctx.fillStyle = '#78909c';
            ctx.fillRect(-3.4, -2.5, 6.8, 2.2);
            // Short broad carbon-steel hunting blade with single edge & subtle notch
            ctx.fillStyle = '#b0bec5';
            ctx.strokeStyle = '#455a64';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(-2.4, -2.5);
            ctx.lineTo(-2.4, -18);
            ctx.quadraticCurveTo(1.8, -16, 2.8, -2.5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }
        // ---- 2. SHORT SWORD (1H straight double-edged blade) ----
        else if (id === 'short_sword') {
            ctx.rotate(0.32);
            ctx.fillStyle = rp.woodDark;
            ctx.fillRect(-2, -1, 4, 10);
            ctx.fillStyle = guardCol;
            ctx.fillRect(-6.5, -3.5, 13, 3);
            ctx.beginPath(); ctx.arc(0, 9.5, 2.5, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = bladeCol;
            ctx.strokeStyle = bladeDark;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(-3.2, -3.5); ctx.lineTo(-2.6, -24); ctx.lineTo(0, -30); ctx.lineTo(2.6, -24); ctx.lineTo(3.2, -3.5);
            ctx.closePath(); ctx.fill(); ctx.stroke();
            drawBladeVein(0, -5, 0, -25);
        }
        // ---- 3. HAMMER (1H flanged war-mallet with rear spike) ----
        else if (id === 'hammer') {
            ctx.rotate(0.28);
            ctx.fillStyle = rp.wood;
            ctx.fillRect(-2, -26, 4, 36);
            ctx.fillStyle = guardCol;
            ctx.fillRect(-2.6, 8, 5.2, 3);
            // Heavy mallet head + rear beak
            ctx.fillStyle = rp.metal;
            ctx.strokeStyle = bladeDark;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            safeRoundRect(ctx, -6, -31, 14, 10, 2);
            ctx.fill(); ctx.stroke();
            ctx.fillStyle = bladeHi;
            ctx.fillRect(5.5, -30.5, 2.5, 9);
            // Rear spike
            ctx.fillStyle = guardCol;
            ctx.beginPath();
            ctx.moveTo(-6, -28); ctx.lineTo(-12, -26); ctx.lineTo(-6, -24);
            ctx.closePath(); ctx.fill();
            drawBladeVein(-3, -26, 5, -26);
        }
        // ---- 4. AXE (1H curved bearded battle-axe) ----
        else if (id === 'axe') {
            ctx.rotate(0.28);
            ctx.fillStyle = rp.wood;
            ctx.fillRect(-2, -28, 4, 38);
            ctx.fillStyle = guardCol;
            ctx.fillRect(-2.8, -27, 5.6, 4);
            // Sweeping bearded single-bit axe head
            ctx.fillStyle = bladeCol;
            ctx.strokeStyle = bladeDark;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(2, -26);
            ctx.quadraticCurveTo(13, -32, 16, -22);
            ctx.quadraticCurveTo(15, -12, 8, -11);
            ctx.quadraticCurveTo(6, -18, 2, -19);
            ctx.closePath();
            ctx.fill(); ctx.stroke();
            drawBladeVein(4, -22, 13, -21);
        }
        // ---- 5. SCIMITAR (1H sweeping curved crescent blade) ----
        else if (id === 'scimitar') {
            ctx.rotate(0.22);
            ctx.fillStyle = rp.woodDark;
            ctx.fillRect(-2, -1, 4, 10);
            ctx.strokeStyle = guardCol;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(-5, -2); ctx.lineTo(6, -2);
            ctx.quadraticCurveTo(8, 5, 2, 9);
            ctx.stroke();
            // Curved swept scimitar blade widening toward clip point!
            ctx.fillStyle = bladeCol;
            ctx.strokeStyle = bladeDark;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(-2.5, -2.5);
            ctx.quadraticCurveTo(-5, -18, 4, -32);
            ctx.lineTo(9.5, -26);
            ctx.quadraticCurveTo(3, -15, 2.5, -2.5);
            ctx.closePath();
            ctx.fill(); ctx.stroke();
            drawBladeVein(0, -5, 5, -27);
        }
        // ---- 6. SPELL DAGGER / ARCANE KRIS (1H wavy flame-bladed kris!) ----
        else if (id === 'spell_dagger') {
            ctx.rotate(0.32);
            ctx.fillStyle = rp.clothDark;
            ctx.fillRect(-1.8, -1, 3.6, 9);
            ctx.fillStyle = guardCol;
            ctx.beginPath();
            ctx.moveTo(-6, -2); ctx.lineTo(0, -5); ctx.lineTo(6, -2); ctx.lineTo(0, 0.5);
            ctx.closePath(); ctx.fill();
            if (rp.tier >= 2) HeroBattlerRenderer._setGlow(ctx, rp.glow, 5);
            // Wavy sinuous flame kris blade!
            ctx.fillStyle = bladeCol;
            ctx.strokeStyle = isMagicWeapon && rp.tier >= 2 ? rp.gem : bladeDark;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(-2.4, -3);
            ctx.quadraticCurveTo(-5, -8, -1.5, -13);
            ctx.quadraticCurveTo(2.5, -18, -1.5, -25);
            ctx.lineTo(1.8, -24);
            ctx.quadraticCurveTo(5.5, -18, 2.0, -13);
            ctx.quadraticCurveTo(-1.2, -8, 2.4, -3);
            ctx.closePath();
            ctx.fill(); ctx.stroke();
            ctx.fillStyle = rp.gem;
            ctx.beginPath(); ctx.arc(0, -2.5, 2, 0, Math.PI * 2); ctx.fill();
            HeroBattlerRenderer._clearGlow(ctx);
        }
        // ---- 7. DAGGER (1H sleek narrow assassin stiletto) ----
        else if (id === 'dagger') {
            ctx.rotate(0.35);
            ctx.fillStyle = rp.leatherDark;
            ctx.fillRect(-1.7, -1, 3.4, 8.5);
            ctx.fillStyle = guardCol;
            ctx.beginPath();
            ctx.moveTo(-5.5, -1); ctx.lineTo(0, -4); ctx.lineTo(5.5, -1); ctx.lineTo(0, -2);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = bladeCol;
            ctx.strokeStyle = bladeDark;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(-2.2, -3); ctx.lineTo(0, -23); ctx.lineTo(2.2, -3);
            ctx.closePath(); ctx.fill(); ctx.stroke();
            drawBladeVein(0, -4, 0, -20);
        }
        // ---- 8. RAPIER (1H ultra-slender thrusting blade + ornate swept basket cup hilt!) ----
        else if (id === 'rapier') {
            ctx.rotate(0.35);
            ctx.fillStyle = rp.leatherDark;
            ctx.fillRect(-1.6, 0, 3.2, 9);
            // Ornate swept basket/cup guard!
            ctx.fillStyle = guardCol;
            ctx.strokeStyle = bladeDark;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(0, -1, 6, Math.PI, 0);
            ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.strokeStyle = guardCol;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(-7, -2); ctx.lineTo(7, -2);
            ctx.moveTo(5.5, -1); ctx.quadraticCurveTo(9, 4, 2, 9);
            ctx.stroke();
            // Long needle-slender rapier blade
            ctx.fillStyle = bladeHi;
            ctx.strokeStyle = bladeDark;
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(-1.5, -5); ctx.lineTo(0, -37); ctx.lineTo(1.5, -5);
            ctx.closePath(); ctx.fill(); ctx.stroke();
            drawBladeVein(0, -6, 0, -33);
        }
        // ---- 9. SPEAR (2H long polearm with broad leaf spearhead & collar wings) ----
        else if (id === 'spear') {
            ctx.rotate(0.24);
            // Long shaft spanning nicely inside frame
            ctx.fillStyle = rp.wood;
            ctx.fillRect(-1.8, -32, 3.6, 56);
            // Butt-spike
            ctx.fillStyle = rp.metal;
            ctx.beginPath(); ctx.moveTo(-2, 24); ctx.lineTo(0, 29); ctx.lineTo(2, 24); ctx.closePath(); ctx.fill();
            // Collar tassel / cross-wings
            ctx.fillStyle = rp.tier === 1 ? '#b45309' : rp.cloth;
            ctx.fillRect(-4.5, -31, 9, 3.5);
            ctx.fillStyle = guardCol;
            ctx.fillRect(-5.5, -33, 11, 2.2);
            // Broad leaf spearhead!
            ctx.fillStyle = bladeCol;
            ctx.strokeStyle = bladeDark;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(0, -33);
            ctx.lineTo(-5.5, -39);
            ctx.lineTo(0, -52);
            ctx.lineTo(5.5, -39);
            ctx.closePath(); ctx.fill(); ctx.stroke();
            drawBladeVein(0, -34, 0, -49);
        }
        // ---- 10. LONGSWORD / 2H CLAYMORE (Grand sweeping two-handed greatsword!) ----
        else if (id === 'longsword') {
            ctx.rotate(0.32);
            // Long two-handed hilt & heavy counter-pommel
            ctx.fillStyle = rp.leatherDark;
            ctx.fillRect(-2.2, -2, 4.4, 15);
            ctx.fillStyle = guardCol;
            ctx.beginPath(); ctx.arc(0, 14.5, 3.4, 0, Math.PI * 2); ctx.fill();
            // Wide angled claymore crossguard
            ctx.beginPath();
            ctx.moveTo(-11, -6.5); ctx.lineTo(0, -2.5); ctx.lineTo(11, -6.5);
            ctx.lineTo(10, -2); ctx.lineTo(0, 0.5); ctx.lineTo(-10, -2);
            ctx.closePath(); ctx.fill();
            // Massive broad greatsword blade
            ctx.fillStyle = bladeCol;
            ctx.strokeStyle = bladeDark;
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(-4.6, -4); ctx.lineTo(-3.8, -41); ctx.lineTo(0, -49); ctx.lineTo(3.8, -41); ctx.lineTo(4.6, -4);
            ctx.closePath(); ctx.fill(); ctx.stroke();
            // Center fuller / glowing vein
            ctx.fillStyle = bladeHi;
            ctx.fillRect(-1.2, -41, 2.4, 35);
            drawBladeVein(0, -6, 0, -43);
        }
        // ---- 11. GREAT AXE (2H colossal double-bitted sweeping battle-greataxe!) ----
        else if (id === 'great_axe') {
            ctx.rotate(0.36);
            ctx.fillStyle = rp.wood;
            ctx.strokeStyle = rp.tier === 5 ? '#57435c' : rp.woodDark;
            ctx.lineWidth = 0.8;
            ctx.fillRect(-2.4, -40, 4.8, 60);
            ctx.strokeRect(-2.4, -40, 4.8, 60);
            ctx.fillStyle = guardCol;
            ctx.fillRect(-3.2, 18, 6.4, 4);
            // Top spear finial
            ctx.fillStyle = bladeHi;
            ctx.beginPath(); ctx.moveTo(-2.5, -40); ctx.lineTo(0, -49); ctx.lineTo(2.5, -40); ctx.closePath(); ctx.fill();
            // Colossal double-bitted crescent blades (obsidian core + sharp ivory dragonbone edges in Mountains!)
            for (const dir of [-1, 1]) {
                ctx.fillStyle = rp.tier === 5 ? rp.metal : bladeCol;
                ctx.strokeStyle = rp.tier === 5 ? '#f5ead6' : bladeDark;
                ctx.lineWidth = rp.tier === 5 ? 2.1 : 1.3;
                ctx.beginPath();
                ctx.moveTo(dir * 2.4, -36);
                ctx.quadraticCurveTo(dir * 13.5, -43, dir * 16, -29);
                ctx.quadraticCurveTo(dir * 13.5, -15, dir * 2.4, -22);
                ctx.closePath();
                ctx.fill(); ctx.stroke();
                if (rp.tier === 5) {
                    // Crisp molten vein inside dark obsidian axe head
                    HeroBattlerRenderer._setGlow(ctx, rp.glow, 5);
                    ctx.strokeStyle = '#ff3b1f';
                    ctx.lineWidth = 1.3;
                    ctx.beginPath();
                    ctx.moveTo(dir * 4, -29); ctx.lineTo(dir * 11, -33);
                    ctx.moveTo(dir * 4, -29); ctx.lineTo(dir * 11, -25);
                    ctx.stroke();
                    HeroBattlerRenderer._clearGlow(ctx);
                } else {
                    drawBladeVein(dir * 4, -29, dir * 12.5, -29);
                }
            }
            // Central hub stud/gem
            if (rp.tier === 5) HeroBattlerRenderer._setGlow(ctx, rp.glow, 6);
            ctx.fillStyle = rp.tier >= 2 ? rp.gem : guardCol;
            ctx.beginPath(); ctx.arc(0, -29, 3.2, 0, Math.PI * 2); ctx.fill();
            HeroBattlerRenderer._clearGlow(ctx);
        }
        // ---- 12. WAR HAMMER (2H massive beveled crag-crusher maul!) ----
        else if (id === 'war_hammer') {
            ctx.rotate(0.32);
            ctx.fillStyle = rp.wood;
            ctx.strokeStyle = rp.tier === 5 ? '#57435c' : rp.woodDark;
            ctx.lineWidth = 0.8;
            ctx.fillRect(-2.5, -38, 5, 58);
            ctx.strokeRect(-2.5, -38, 5, 58);
            ctx.fillStyle = guardCol;
            ctx.fillRect(-3.5, 18, 7, 4);
            // Huge beveled twin-faced warhammer head!
            ctx.fillStyle = rp.metal;
            ctx.strokeStyle = rp.tier === 5 ? '#f5ead6' : bladeDark;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            safeRoundRect(ctx, -14, -43, 28, 15, 2.5);
            ctx.fill(); ctx.stroke();
            // Flared striking faces
            ctx.fillStyle = bladeHi;
            ctx.fillRect(-15.5, -44.5, 3.8, 18);
            ctx.fillRect(11.7, -44.5, 3.8, 18);
            // Top crown spike
            ctx.fillStyle = guardCol;
            ctx.beginPath(); ctx.moveTo(-3.5, -43); ctx.lineTo(0, -51); ctx.lineTo(3.5, -43); ctx.closePath(); ctx.fill();
            drawBladeVein(-9, -35.5, 9, -35.5);
            if (rp.tier >= 2) {
                if (rp.tier >= 4) HeroBattlerRenderer._setGlow(ctx, rp.glow, 5);
                ctx.fillStyle = rp.gem;
                ctx.beginPath(); ctx.arc(0, -35.5, 3, 0, Math.PI * 2); ctx.fill();
                HeroBattlerRenderer._clearGlow(ctx);
            }
        }
        // ---- 13. RUNED GLAIVE (2H tall polearm with sweeping curved runic glaive blade!) ----
        else if (id === 'runed_glaive') {
            ctx.rotate(0.24);
            ctx.fillStyle = rp.woodDark;
            ctx.fillRect(-2, -24, 4, 46);
            ctx.fillStyle = guardCol;
            ctx.fillRect(-4.5, -26, 9, 3.5);
            // Sweeping curved single-edged glaive blade!
            if (rp.tier >= 2) HeroBattlerRenderer._setGlow(ctx, rp.glow, 6);
            ctx.fillStyle = bladeCol;
            ctx.strokeStyle = bladeDark;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(-2, -25);
            ctx.quadraticCurveTo(-5, -38, 4, -52);
            ctx.quadraticCurveTo(13, -40, 6, -24);
            ctx.closePath();
            ctx.fill(); ctx.stroke();
            // Glowing carved runes along glaive blade
            ctx.strokeStyle = rp.tier === 1 ? '#38bdf8' : rp.gem;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(2, -28); ctx.lineTo(5, -34); ctx.lineTo(2, -39); ctx.lineTo(4.5, -45);
            ctx.stroke();
            HeroBattlerRenderer._clearGlow(ctx);
        }
        // ---- 14. TWINBLADE (2H dramatic double-ended curved blades on BOTH ends!) ----
        else if (id === 'twinblade') {
            ctx.rotate(0.42);
            // Central reinforced grip shaft
            ctx.fillStyle = rp.leatherDark;
            ctx.fillRect(-2, -10, 4, 20);
            ctx.fillStyle = guardCol;
            ctx.fillRect(-4.5, -11.5, 9, 2.5);
            ctx.fillRect(-4.5, 9, 9, 2.5);
            // Top sweeping curved blade
            ctx.fillStyle = bladeCol;
            ctx.strokeStyle = bladeDark;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(-2.5, -11.5);
            ctx.quadraticCurveTo(-5, -26, 3, -38);
            ctx.quadraticCurveTo(7, -26, 2.5, -11.5);
            ctx.closePath(); ctx.fill(); ctx.stroke();
            drawBladeVein(0, -13, 2.5, -34);
            // Bottom mirrored sweeping curved blade!
            ctx.fillStyle = bladeCol;
            ctx.beginPath();
            ctx.moveTo(2.5, 11.5);
            ctx.quadraticCurveTo(5, 25, -3, 35);
            ctx.quadraticCurveTo(-7, 24, -2.5, 11.5);
            ctx.closePath(); ctx.fill(); ctx.stroke();
            drawBladeVein(0, 13, -2.5, 31);
        }
        // ---- 15. HUNTING SLING (2H Ranged — braided leather sling + loaded stone/orb pouch!) ----
        else if (id === 'hunting_sling') {
            const swing = Math.sin(animTick * 0.22) * 0.16;
            ctx.rotate(swing);
            // Forked leather cords hanging/whirling cleanly from grip
            ctx.strokeStyle = rp.tier === 1 ? '#8a6949' : rp.trim;
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(-1, -1); ctx.quadraticCurveTo(9, -12, 13, -24);
            ctx.moveTo(1, 1);  ctx.quadraticCurveTo(14, -10, 13, -24);
            ctx.stroke();
            // Leather cradle pouch
            ctx.fillStyle = rp.leather;
            ctx.strokeStyle = rp.leatherDark;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            safeEllipse(ctx, 13, -25, 5.5, 4, -0.5, 0, Math.PI * 2);
            ctx.fill(); ctx.stroke();
            // Loaded sling bullet / glowing regional orb inside pouch!
            if (rp.tier >= 3) HeroBattlerRenderer._setGlow(ctx, rp.glow, 5);
            ctx.fillStyle = rp.tier === 1 ? '#94a3b8' : (rp.tier === 2 ? '#4ade80' : rp.gem);
            ctx.beginPath(); ctx.arc(13, -25, 3.0, 0, Math.PI * 2); ctx.fill();
            HeroBattlerRenderer._clearGlow(ctx);
        }
        // ---- 16–18. BOWS: composite_bow, great_bow, arcane_bow (2H Ranged!) ----
        else if (id === 'composite_bow' || id === 'great_bow' || id === 'arcane_bow') {
            const isGreatBow = id === 'great_bow';
            const isSpellBow = id === 'arcane_bow';
            const bowH = isGreatBow ? 36 : 27;
            const bowCurve = isGreatBow ? 11 : 9;

            // Taut bowstring pulled back toward hero's draw hand
            if (isSpellBow) HeroBattlerRenderer._setGlow(ctx, rp.glow || '#38bdf8', 7);
            ctx.strokeStyle = isSpellBow ? (rp.tier === 1 ? '#38bdf8' : rp.gem) : '#e2e8f0';
            ctx.lineWidth = isSpellBow ? 1.8 : 1.1;
            ctx.beginPath();
            ctx.moveTo(-4, -bowH);
            ctx.lineTo(-13, 0);
            ctx.lineTo(-4, bowH);
            ctx.stroke();
            HeroBattlerRenderer._clearGlow(ctx);

            // Bow limbs — center riser passes directly through right fist at (0, 0)!
            ctx.strokeStyle = isSpellBow ? (rp.tier === 1 ? '#648ec8' : rp.metal) : rp.wood;
            ctx.lineWidth = isGreatBow ? 4.4 : 3.4;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(-4, -bowH);
            ctx.quadraticCurveTo(bowCurve, -bowH * 0.45, 0, 0);
            ctx.quadraticCurveTo(bowCurve, bowH * 0.45, -4, bowH);
            ctx.stroke();

            // Regional limb trim / dragonbone horns / gold inlays
            ctx.strokeStyle = rp.tier >= 3 ? rp.accent : rp.trim;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(-3, -bowH + 2);
            ctx.quadraticCurveTo(bowCurve - 2, -bowH * 0.45, 0, 0);
            ctx.quadraticCurveTo(bowCurve - 2, bowH * 0.45, -3, bowH - 2);
            ctx.stroke();

            // Nocked arrow resting cleanly across bow grip!
            const arrowGlow = isSpellBow || rp.tier >= 4;
            if (arrowGlow) HeroBattlerRenderer._setGlow(ctx, isSpellBow ? (rp.glow || '#38bdf8') : rp.glow, 6);
            ctx.strokeStyle = isSpellBow ? (rp.tier === 1 ? '#7dd3fc' : rp.gem) : rp.metalHi;
            ctx.lineWidth = isGreatBow ? 2.0 : 1.5;
            ctx.beginPath();
            ctx.moveTo(-13, 0);
            ctx.lineTo(isGreatBow ? 14 : 11, 0);
            ctx.stroke();
            // Arrowhead tip
            ctx.fillStyle = isSpellBow ? '#ffffff' : bladeHi;
            ctx.beginPath();
            const tipX = isGreatBow ? 17 : 14;
            ctx.moveTo(tipX, 0); ctx.lineTo(tipX - 5.5, -3); ctx.lineTo(tipX - 5.5, 3);
            ctx.closePath(); ctx.fill();
            // Fletching at back of nocked arrow
            ctx.fillStyle = isSpellBow ? rp.gem : rp.feather;
            ctx.beginPath();
            ctx.moveTo(-13, 0); ctx.lineTo(-17, -2.8); ctx.lineTo(-11, -2.5);
            ctx.moveTo(-13, 0); ctx.lineTo(-17, 2.8);  ctx.lineTo(-11, 2.5);
            ctx.fill();
            HeroBattlerRenderer._clearGlow(ctx);
        }
        // ---- 19. STAFF (1H Magic caster quarterstaff / scepter with crystal orb) ----
        else if (id === 'staff') {
            ctx.rotate(0.22);
            ctx.fillStyle = rp.wood;
            ctx.fillRect(-1.8, -28, 3.6, 40);
            ctx.fillStyle = guardCol;
            ctx.fillRect(-3.2, -29, 6.4, 3);
            // Cradled glowing orb
            HeroBattlerRenderer._setGlow(ctx, rp.glow || '#a855f7', 7);
            ctx.fillStyle = rp.tier === 1 ? '#a855f7' : rp.gem;
            ctx.beginPath(); ctx.arc(0, -33.5, 5.2, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(-1.5, -35, 1.8, 0, Math.PI * 2); ctx.fill();
            HeroBattlerRenderer._clearGlow(ctx);
        }
        // ---- 20. RELIC SWORD (1H Magic runic spellblade with glowing arcane core!) ----
        else if (id === 'relic_sword') {
            ctx.rotate(0.32);
            ctx.fillStyle = rp.clothDark;
            ctx.fillRect(-2, -1, 4, 10);
            // Winged mystical crossguard
            ctx.fillStyle = guardCol;
            ctx.beginPath();
            ctx.moveTo(-9, -6); ctx.lineTo(0, -2); ctx.lineTo(9, -6);
            ctx.lineTo(7, -1); ctx.lineTo(0, 1); ctx.lineTo(-7, -1);
            ctx.closePath(); ctx.fill();
            // Blade with luminous arcane center channel!
            HeroBattlerRenderer._setGlow(ctx, rp.glow || '#38bdf8', 6);
            ctx.fillStyle = bladeCol;
            ctx.strokeStyle = rp.tier === 1 ? '#38bdf8' : rp.gem;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(-3.6, -3); ctx.lineTo(-3, -27); ctx.lineTo(0, -34); ctx.lineTo(3, -27); ctx.lineTo(3.6, -3);
            ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = rp.tier === 1 ? '#7dd3fc' : rp.gem;
            ctx.fillRect(-1.2, -28, 2.4, 24);
            HeroBattlerRenderer._clearGlow(ctx);
        }
        // ---- 21. MYSTIC WAND / RUNED WAND (1H Magic sleek tapered wand with sparkling tip!) ----
        else if (id === 'mystic_wand') {
            ctx.rotate(0.45);
            ctx.fillStyle = rp.wood;
            ctx.strokeStyle = guardCol;
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.moveTo(-2.4, 5); ctx.lineTo(-1.2, -20); ctx.lineTo(1.2, -20); ctx.lineTo(2.4, 5);
            ctx.closePath(); ctx.fill(); ctx.stroke();
            // Spiral rune rings around wand
            ctx.fillStyle = guardCol;
            ctx.fillRect(-2, -5, 4, 1.8);
            ctx.fillRect(-1.6, -12, 3.2, 1.6);
            // Glowing crystal tip + sparkling motes
            const spark = Math.sin(animTick * 0.25) * 1.4;
            HeroBattlerRenderer._setGlow(ctx, rp.glow || '#c084fc', 8);
            ctx.fillStyle = rp.tier === 1 ? '#c084fc' : rp.gem;
            ctx.beginPath(); ctx.arc(0, -22, 3.6 + spark * 0.3, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(0, -22, 1.6, 0, Math.PI * 2); ctx.fill();
            // Orbiting tiny magic sparks
            ctx.fillRect(-5.5, -26 + spark, 1.8, 1.8);
            ctx.fillRect(4.5, -24 - spark, 1.8, 1.8);
            HeroBattlerRenderer._clearGlow(ctx);
        }
        // ---- 22. GREAT STAFF (2H Magic tall battle-staff with crescent/forked prongs + big orb!) ----
        else if (id === 'great_staff') {
            ctx.rotate(0.20);
            ctx.fillStyle = rp.wood;
            ctx.fillRect(-2.2, -34, 4.4, 56);
            // Ornate crescent prong cradle
            ctx.strokeStyle = guardCol;
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.arc(0, -40, 8.5, 0.25 * Math.PI, 0.75 * Math.PI, true);
            ctx.stroke();
            // Large glowing arcane orb
            const pulse = Math.sin(animTick * 0.16) * 0.9;
            HeroBattlerRenderer._setGlow(ctx, rp.glow || '#c084fc', 9);
            ctx.fillStyle = rp.tier === 1 ? '#a855f7' : rp.gem;
            ctx.beginPath(); ctx.arc(0, -41, 6.4 + pulse, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(-2, -43, 2.2, 0, Math.PI * 2); ctx.fill();
            HeroBattlerRenderer._clearGlow(ctx);
        }
        // ---- 23. TOME (2H Magic open ancient grimoire with glowing arcane pages & rising glyphs!) ----
        else if (id === 'tome') {
            const hover = Math.sin(animTick * 0.18) * 1.8;
            ctx.translate(4, -6 + hover);
            // Leather/obsidian open book cover
            ctx.fillStyle = rp.clothDark;
            ctx.strokeStyle = guardCol;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(-13, -10); ctx.lineTo(0, -7); ctx.lineTo(13, -10);
            ctx.lineTo(12, 11); ctx.lineTo(0, 14); ctx.lineTo(-12, 11);
            ctx.closePath(); ctx.fill(); ctx.stroke();
            // Glowing cream/parchment open pages
            ctx.fillStyle = '#fef3c7';
            ctx.beginPath();
            ctx.moveTo(-10.5, -8); ctx.lineTo(-0.8, -5.5); ctx.lineTo(-0.8, 11.5); ctx.lineTo(-10, 9);
            ctx.closePath(); ctx.fill();
            ctx.beginPath();
            ctx.moveTo(10.5, -8); ctx.lineTo(0.8, -5.5); ctx.lineTo(0.8, 11.5); ctx.lineTo(10, 9);
            ctx.closePath(); ctx.fill();
            // Glowing rune text lines & rising arcane energy motes!
            HeroBattlerRenderer._setGlow(ctx, rp.glow || '#a855f7', 8);
            ctx.fillStyle = rp.tier === 1 ? '#7c3aed' : rp.gem;
            ctx.fillRect(-8.5, -3.5, 6, 1.4);
            ctx.fillRect(-8.5, 0, 5.5, 1.4);
            ctx.fillRect(-8.5, 3.5, 6, 1.4);
            ctx.fillRect(2.5, -3.5, 6, 1.4);
            ctx.fillRect(2.5, 0, 5.5, 1.4);
            ctx.fillRect(2.5, 3.5, 6, 1.4);
            // Rising magic sparks above open pages
            const sp = (animTick * 0.6) % 10;
            ctx.fillStyle = rp.tier === 1 ? '#c084fc' : rp.gem;
            ctx.fillRect(-4, -12 - sp * 0.8, 2.2, 2.2);
            ctx.fillRect(3, -15 - ((sp + 5) % 10) * 0.7, 2.2, 2.2);
            HeroBattlerRenderer._clearGlow(ctx);
        }
        // ---- 24. ARCHMAGE STAFF (2H Magic apex halo-crowned grand archstaff, escalating Plains -> Mountains!) ----
        else if (id === 'archmage_staff') {
            ctx.rotate(0.18);
            // Tall gilded/obsidian archstaff shaft (with crisp edge highlight so Mountains shaft stands out clearly!)
            ctx.fillStyle = rp.tier === 5 ? '#3a2b42' : rp.wood;
            ctx.strokeStyle = rp.tier === 5 ? '#b89f8d' : rp.woodDark;
            ctx.lineWidth = 0.9;
            ctx.fillRect(-2.4, -36, 4.8, 58);
            ctx.strokeRect(-2.4, -36, 4.8, 58);
            ctx.fillStyle = guardCol;
            ctx.fillRect(-3.6, -34, 7.2, 3.5);
            ctx.fillRect(-3.2, -16, 6.4, 2.5);
            if (rp.tier >= 4) {
                // Spiral gold/silver bands along upper shaft
                ctx.fillRect(-2.6, -25, 5.2, 2);
                ctx.fillRect(-2.6, -7, 5.2, 2);
            }
            // Halo ring crown (modest in Plains -> grand winged dragon-halo in Mountains!)
            const haloR = rp.tier === 1 ? 8.2 : (8.8 + rp.tier * 0.45);
            ctx.strokeStyle = guardCol;
            ctx.lineWidth = rp.tier === 1 ? 1.8 : 2.3;
            ctx.beginPath(); ctx.arc(0, -43, haloR, 0, Math.PI * 2); ctx.stroke();
            if (rp.tier >= 2) {
                // Outer crown wings / dragon horns (Tier 2+)
                ctx.fillStyle = rp.tier === 5 ? '#f5ead6' : guardCol;
                const wingOut = 12 + rp.tier * 0.9;
                for (const dir of [-1, 1]) {
                    ctx.beginPath();
                    ctx.moveTo(dir * (haloR - 1), -41);
                    ctx.lineTo(dir * wingOut, -46 - rp.tier * 0.7);
                    ctx.lineTo(dir * (haloR + 0.5), -37);
                    ctx.closePath(); ctx.fill();
                }
            }
            // Floating inner arcane orb (subtle in Plains -> radiant + orbiting sparks in Tier 3-5!)
            const pulse = rp.tier === 1 ? 0.3 : (Math.sin(animTick * 0.18) * 1.0);
            if (rp.tier >= 2) {
                HeroBattlerRenderer._setGlow(ctx, rp.glow || '#e879f9', 6 + rp.tier);
            }
            ctx.fillStyle = rp.tier === 1 ? '#b794d6' : rp.gem;
            ctx.beginPath(); ctx.arc(0, -43, (rp.tier === 1 ? 4.6 : 5.8) + pulse, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(0, -43, rp.tier === 1 ? 1.8 : 2.6, 0, Math.PI * 2); ctx.fill();
            if (rp.tier >= 3) {
                const orbA = animTick * 0.12;
                ctx.fillStyle = '#fef08a';
                ctx.beginPath();
                ctx.arc(Math.cos(orbA) * (haloR + 1), -43 + Math.sin(orbA) * 6, 1.8, 0, Math.PI * 2);
                ctx.arc(Math.cos(orbA + Math.PI) * (haloR + 1), -43 + Math.sin(orbA + Math.PI) * 6, 1.8, 0, Math.PI * 2);
                ctx.fill();
            }
            HeroBattlerRenderer._clearGlow(ctx);
        }
        // Fallback (should never trigger for any catalog item)
        else {
            ctx.rotate(0.32);
            ctx.fillStyle = bladeCol;
            ctx.fillRect(-2.5, -28, 5, 26);
            ctx.fillStyle = guardCol;
            ctx.fillRect(-6, -3, 12, 3);
        }
        ctx.restore();
    }

    // -------------------------------------------------------------------------
    // EQUIPPED RING (Sits directly on the hero's front hand with band + gem + glint!)
    // -------------------------------------------------------------------------
    static drawRing(ctx, item, handX, handY, animTick = 0) {
        if (!item) return;
        const id = HeroBattlerRenderer.getItemId(item);
        const rp = HeroBattlerRenderer.getRegionGearPalette(item);
        const gemCol = HeroBattlerRenderer.getBuildAccentColor(id, rp);
        const bandCol = rp.tier === 1 ? '#cbd5e1' : (rp.tier === 2 ? '#d4a259' : (rp.tier === 3 ? '#fbbf24' : (rp.tier === 4 ? '#e2e8f0' : '#fbbf24')));

        ctx.save();
        // Gleaming metallic band wrapped snugly across the front finger knuckle
        ctx.strokeStyle = bandCol;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(handX, handY + 0.6, 3.6, -0.3, Math.PI + 0.3);
        ctx.stroke();

        // Faceted gemstone mounted on top of the ring band
        HeroBattlerRenderer._setGlow(ctx, gemCol, rp.tier >= 3 ? 7 : 4);
        ctx.fillStyle = gemCol;
        ctx.beginPath();
        ctx.arc(handX, handY + 0.5, rp.tier >= 4 ? 2.5 : 2.1, 0, Math.PI * 2);
        ctx.fill();

        // Crisp specular glint / 4-point star sparkle
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(handX - 0.6, handY - 0.2, 0.9, 0, Math.PI * 2);
        ctx.fill();
        if (rp.tier >= 3) {
            const twinkle = 0.55 + 0.45 * Math.sin(animTick * 0.24);
            ctx.globalAlpha = twinkle;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(handX - 4.5, handY + 0.5); ctx.lineTo(handX + 4.5, handY + 0.5);
            ctx.moveTo(handX, handY - 4); ctx.lineTo(handX, handY + 5);
            ctx.stroke();
        }
        HeroBattlerRenderer._clearGlow(ctx);
        ctx.restore();
    }

    // Helper: draw connected arm sleeve + gripping hand/gauntlet so gear never floats!
    static drawArmAndHand(ctx, shoulderX, shoulderY, handX, handY, chestItem, pal, drawHandOnTop = true) {
        ctx.save();
        let sleeveCol = pal.shirt;
        let cuffCol = pal.shirtTrim;
        let handFill = pal.skin;
        let handStroke = pal.skinShade;
        if (chestItem) {
            const rp = HeroBattlerRenderer.getRegionGearPalette(chestItem);
            const cid = HeroBattlerRenderer.getItemId(chestItem);
            const armoredGauntlet = cid === 'citadel_plate' || cid === 'titan_cuirass' || cid === 'inquisitor_plate' || cid === 'skirmisher_cuirass';
            sleeveCol = armoredGauntlet ? rp.metal : (cid === 'archmage_robe' || cid === 'spellsword_mail' ? rp.cloth : rp.leather);
            cuffCol = rp.tier >= 3 ? rp.accent : rp.trim;
            if (armoredGauntlet) {
                handFill = rp.metal;
                handStroke = rp.metalDark;
            }
        }
        // Connected upper arm / sleeve
        ctx.strokeStyle = sleeveCol;
        ctx.lineWidth = 6.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(shoulderX, shoulderY);
        ctx.lineTo(handX, handY);
        ctx.stroke();
        // Wrist cuff
        ctx.strokeStyle = cuffCol;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(handX, handY, 4.4, 0, Math.PI * 2);
        ctx.stroke();

        if (drawHandOnTop) {
            ctx.fillStyle = handFill;
            ctx.strokeStyle = handStroke;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(handX, handY, 4.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }
        ctx.restore();
    }

    // Draws the hero with the shared outline and lighting; paintHero below holds the original gear-accurate drawing
    static drawHero(ctx, player, width = 120, height = 120, animTick = 0, opts = null) {
        if (!ctx) return;
        const cx = width / 2;
        if (!opts || !opts.skipGroundShadow) {
            if (opts && opts.highDetail) SpriteFinish.aura(ctx, cx, height / 2, 48, '56,189,248', 0.16);
            SpriteFinish.groundShadow(ctx, cx, height - 13, 36, 9, 0.62);
        }
        const inner = Object.assign({}, opts || {}, { skipGroundShadow: true });
        SpriteFinish.render(ctx, cx - 75, -20, 150, height + 24, (g) => HeroBattlerRenderer.paintHero(g, player, width, height, animTick, inner),
            opts && opts.reuseKey ? { key: opts.reuseKey, tick: animTick, subject: player } : null);
    }

    static paintHero(ctx, player, width = 120, height = 120, animTick = 0, opts = null) {
        if (!ctx) return;
        if (ctx.save) ctx.save();
        const cx = width / 2;
        const cy = height / 2;
        const isFlying = !!(player && player.canFly && ((opts && opts.isFlying) || player.isFlying));
        const bob = (opts && typeof opts.bobOffset === 'number')
            ? opts.bobOffset
            : (isFlying ? Math.sin(animTick * 0.28) * 3 : Math.sin(animTick * 0.15) * 2);
        const y = cy + 4 + bob;
        const pal = HeroBattlerRenderer.resolveAppearance(player);
        const headY = y - 22;
        const gear = HeroBattlerRenderer.getGearSlots(player);

        // 1. Ground Shadow (+ soft ambient pedestal backlight when rendered large in highDetail showcase!)
        if (!opts || !opts.skipGroundShadow) {
            if (opts && opts.highDetail) {
                const auraGrad = ctx.createRadialGradient
                    ? ctx.createRadialGradient(cx, cy, 8, cx, cy, 48)
                    : null;
                if (auraGrad) {
                    auraGrad.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
                    auraGrad.addColorStop(0.65, 'rgba(56, 189, 248, 0.04)');
                    auraGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
                    ctx.fillStyle = auraGrad;
                    ctx.beginPath();
                    ctx.arc(cx, cy, 48, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
            ctx.beginPath();
            safeEllipse(ctx, cx, height - 12, 28, 8, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        // 1b. Wings of the Sky (if player unlocked Wings via Djinn Wildcard Wish)
        if (player && player.canFly) {
            const flap = isFlying ? Math.sin(animTick * 0.45) * 14 : Math.sin(animTick * 0.22) * 8;
            ctx.save();
            if (isFlying) {
                HeroBattlerRenderer._setGlow(ctx, 'rgba(251, 191, 36, 0.55)', 8);
            }
            ctx.fillStyle = 'rgba(254, 243, 199, 0.92)';
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(cx - 12, y - 4);
            ctx.quadraticCurveTo(cx - 34, y - 28 + flap, cx - 50, y - 10 + flap);
            ctx.quadraticCurveTo(cx - 38, y + 14 + flap * 0.4, cx - 12, y + 10);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx + 12, y - 4);
            ctx.quadraticCurveTo(cx + 34, y - 28 + flap, cx + 50, y - 10 + flap);
            ctx.quadraticCurveTo(cx + 38, y + 14 + flap * 0.4, cx + 12, y + 10);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            HeroBattlerRenderer._clearGlow(ctx);
            ctx.restore();
        }

        // 2. Cloak Back Layer (or soft feathered shoulder shimmer when empty & highlighted in Inventory)
        if (gear.back) {
            HeroBattlerRenderer._withSlotHighlight(ctx, 'cloak', opts, () => {
                HeroBattlerRenderer.drawCloakBack(ctx, gear.back, cx, y, animTick);
            });
        } else {
            const cloakHl = HeroBattlerRenderer._isSlotHighlighted('cloak', opts);
            if (cloakHl) {
                ctx.save();
                const col = cloakHl === 'hover' ? 'rgba(56, 189, 248, 0.28)' : 'rgba(251, 191, 36, 0.24)';
                const stroke = cloakHl === 'hover' ? 'rgba(125, 211, 252, 0.65)' : 'rgba(253, 224, 71, 0.58)';
                HeroBattlerRenderer._setGlow(ctx, stroke, 10);
                ctx.fillStyle = col;
                ctx.beginPath();
                ctx.moveTo(cx - 17, y - 10);
                ctx.lineTo(cx + 17, y - 10);
                ctx.lineTo(cx + 24, y + 27);
                ctx.lineTo(cx - 24, y + 27);
                ctx.closePath();
                ctx.fill();
                HeroBattlerRenderer._clearGlow(ctx);
                ctx.restore();
            }
        }

        // 2b. Quiver of Arrows behind shoulder (when wooden_arrows / bodkin_arrows equipped in offHand!)
        const offIsArrows = HeroBattlerRenderer.isItemArrows(gear.offHand);
        if (offIsArrows) {
            HeroBattlerRenderer._withSlotHighlight(ctx, 'offHand', opts, () => {
                HeroBattlerRenderer.drawQuiver(ctx, gear.offHand, cx, y);
            });
        }

        // 2c. Back Hair Layer (tuck curly top halo under enclosed helms, preserve flowing locks!)
        const enclosedHelm = HeroBattlerRenderer.isItemEnclosedHelm(gear.head);
        if (!enclosedHelm || pal.hairStyle !== 'curly_afro') {
            HeroBattlerRenderer.drawHairBack(ctx, cx, headY, pal, 14, animTick);
        }

        // 3. Trousers / Leg Armor & Boots / Greaves
        HeroBattlerRenderer._withSlotHighlight(ctx, 'trousers', opts, () => {
            HeroBattlerRenderer.drawTrousers(ctx, gear.legs, cx, y, pal);
        });
        HeroBattlerRenderer._withSlotHighlight(ctx, 'boots', opts, () => {
            HeroBattlerRenderer.drawBoots(ctx, gear.feet, cx, y, pal);
        });

        // Determine hand anchor positions based on exact equipped Main Hand & Off-Hand!
        const mainItem = gear.mainHand;
        const offItem = gear.offHand;
        const offIsShield = HeroBattlerRenderer.isItemShield(offItem);
        const offIsWeapon = !!(offItem && !offIsShield && !offIsArrows);
        const mainId = HeroBattlerRenderer.getItemId(mainItem);
        const mainIsBow = mainId === 'composite_bow' || mainId === 'great_bow' || mainId === 'arcane_bow';
        const mainIsTome = mainId === 'tome';
        const mainIsSling = mainId === 'hunting_sling';
        const mainIs2H = !!(mainItem && (mainItem.isTwoHanded || mainItem.twoHanded));
        const useTwoHandStance = !!(mainItem && mainIs2H && !offIsShield && !offIsWeapon && !mainIsSling);

        const mainIsTwinblade = mainId === 'twinblade';
        const rightHand = mainIsBow
            ? { x: cx + 24, y: y + 1 }
            : (mainIsTome ? { x: cx + 22, y: y + 5 } : { x: cx + 22, y: y + 4 });
        const leftHand = useTwoHandStance
            ? (mainIsBow ? { x: cx + 11, y: y + 1 } : (mainIsTome ? { x: cx + 12, y: y + 7 } : (mainIsTwinblade ? { x: cx + 17, y: y + 8 } : { x: cx + 15, y: y + 9 })))
            : { x: cx - 22, y: y + 4 };

        // 4. Arms connecting shoulders to hands (drawn behind chest torso edges for clean layering)
        if (!useTwoHandStance) {
            HeroBattlerRenderer.drawArmAndHand(ctx, cx - 16, y - 5, leftHand.x, leftHand.y, gear.chest, pal, false);
        }
        HeroBattlerRenderer.drawArmAndHand(ctx, cx + 16, y - 5, rightHand.x, rightHand.y, gear.chest, pal, false);

        // 5. Chest Armor / Worn Traveler Shirt Tunic + Cloak Collar + Amulet
        HeroBattlerRenderer._withSlotHighlight(ctx, 'chest', opts, () => {
            HeroBattlerRenderer.drawChestArmor(ctx, gear.chest, cx, y, pal);
        });
        if (gear.back) {
            HeroBattlerRenderer._withSlotHighlight(ctx, 'cloak', opts, () => {
                HeroBattlerRenderer.drawCloakCollar(ctx, gear.back, cx, y);
            });
        }
        if (gear.neck) {
            HeroBattlerRenderer._withSlotHighlight(ctx, 'amulet', opts, () => {
                HeroBattlerRenderer.drawAmulet(ctx, gear.neck, cx, y, animTick);
            });
        } else {
            const amuletHl = HeroBattlerRenderer._isSlotHighlighted('amulet', opts);
            if (amuletHl) {
                ctx.save();
                const col = amuletHl === 'hover' ? 'rgba(56, 189, 248, 0.9)' : 'rgba(251, 191, 36, 0.9)';
                HeroBattlerRenderer._setGlow(ctx, col, 9);
                ctx.strokeStyle = col;
                ctx.lineWidth = 1.8;
                ctx.beginPath();
                ctx.moveTo(cx - 8, y - 11);
                ctx.quadraticCurveTo(cx, y - 3, cx + 8, y - 11);
                ctx.stroke();
                ctx.fillStyle = col;
                ctx.beginPath();
                ctx.arc(cx, y - 4.2, 2.8, 0, Math.PI * 2);
                ctx.fill();
                HeroBattlerRenderer._clearGlow(ctx);
                ctx.restore();
            }
        }

        // 6. Head, Stoic Neutral Face, Front Hair & Headgear
        const isHighDetail = !!(opts && opts.highDetail);
        const drawHeadBase = () => {
            // Subtle ears peeking cleanly on open-head views in high-detail showcase!
            if (isHighDetail && !enclosedHelm) {
                ctx.fillStyle = pal.skin;
                ctx.strokeStyle = pal.skinShade;
                ctx.lineWidth = 1.0;
                ctx.beginPath();
                safeEllipse(ctx, cx - 13.6, headY + 0.5, 2.3, 3.3, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.beginPath();
                safeEllipse(ctx, cx + 13.6, headY + 0.5, 2.3, 3.3, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            }

            ctx.fillStyle = pal.skin;
            ctx.beginPath();
            ctx.arc(cx, headY, 14, 0, Math.PI * 2);
            ctx.fill();
            if (isHighDetail) {
                // Soft dimensional forehead/cheek shading & subtle top-left rim highlight for crisp upscaled clarity
                ctx.fillStyle = 'rgba(255, 245, 232, 0.14)';
                ctx.beginPath();
                safeEllipse(ctx, cx - 4.2, headY - 5.2, 5.4, 3.4, -0.35, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = 'rgba(24, 16, 10, 0.28)';
                ctx.lineWidth = 0.9;
                ctx.beginPath();
                ctx.arc(cx, headY, 14, 0, Math.PI * 2);
                ctx.stroke();
            }
            ctx.strokeStyle = pal.skinShade;
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.arc(cx, headY, 13.5, Math.PI * 0.12, Math.PI * 0.88);
            ctx.stroke();
            ctx.fillStyle = 'rgba(84, 58, 36, 0.18)';
            ctx.beginPath();
            safeEllipse(ctx, cx + 7.5, headY + 3.2, 2.8, 1.2, -0.25, 0, Math.PI * 2);
            ctx.fill();

            // Subtle nose bridge accent in highDetail
            if (isHighDetail) {
                ctx.fillStyle = pal.skinShade;
                ctx.beginPath();
                safeEllipse(ctx, cx, headY + 1.9, 1.2, 1.5, 0, 0, Math.PI * 2);
                ctx.fill();
            }

            // Stoic neutral eyes & subtle under-eye grit
            ctx.fillStyle = pal.skinShade;
            ctx.fillRect(cx - 6.2, headY + 2.1, 3.4, 1);
            ctx.fillRect(cx + 2.8, headY + 2.1, 3.4, 1);
            ctx.fillStyle = '#1b1714';
            ctx.fillRect(cx - 6, headY - 1.8, 3.1, 3.6);
            ctx.fillRect(cx + 2.9, headY - 1.8, 3.1, 3.6);
            if (isHighDetail) {
                // Crisp subtle specular eye glint for upscaled clarity (keeps stoic grounded expression!)
                ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
                ctx.fillRect(cx - 5.5, headY - 1.3, 1.0, 1.0);
                ctx.fillRect(cx + 3.4, headY - 1.3, 1.0, 1.0);
            }

            // Straight, level stoic brows
            ctx.fillStyle = pal.hairStyle === 'bald' ? pal.skinShade : pal.hair;
            ctx.fillRect(cx - 7, headY - 4.3, 4.8, 1.5);
            ctx.fillRect(cx + 2.2, headY - 4.3, 4.8, 1.5);

            // Flat neutral mouth
            ctx.strokeStyle = 'rgba(42, 26, 16, 0.72)';
            ctx.lineWidth = 1.35;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(cx - 3.2, headY + 5.2);
            ctx.lineTo(cx + 3.2, headY + 5.2);
            ctx.stroke();
        };

        if (!gear.head) {
            HeroBattlerRenderer._withSlotHighlight(ctx, 'head', opts, () => {
                drawHeadBase();
                HeroBattlerRenderer.drawHairFront(ctx, cx, headY, pal, 14);
            });
        } else if (HeroBattlerRenderer.isItemOpenCrown(gear.head)) {
            drawHeadBase();
            HeroBattlerRenderer.drawHairFront(ctx, cx, headY, pal, 14);
            HeroBattlerRenderer._withSlotHighlight(ctx, 'head', opts, () => {
                HeroBattlerRenderer.drawHeadgear(ctx, gear.head, cx, headY, pal);
            });
        } else {
            drawHeadBase();
            HeroBattlerRenderer._withSlotHighlight(ctx, 'head', opts, () => {
                HeroBattlerRenderer.drawHeadgear(ctx, gear.head, cx, headY, pal);
            });
        }

        // 7. Off-Hand (Exact Shield OR Exact Dual-Wield/Titan's Grip Weapon OR Supporting 2H Hand — NEVER a fake shield!)
        if (!opts || !opts.isPortrait) {
            if (offIsShield) {
                HeroBattlerRenderer._withSlotHighlight(ctx, 'offHand', opts, () => {
                    HeroBattlerRenderer.drawShield(ctx, offItem, cx, y, animTick);
                });
            } else if (offIsWeapon) {
                HeroBattlerRenderer._withSlotHighlight(ctx, 'offHand', opts, () => {
                    HeroBattlerRenderer.drawWeapon(ctx, offItem, 'off', leftHand.x, leftHand.y, animTick);
                });
                HeroBattlerRenderer.drawArmAndHand(ctx, cx - 16, y - 5, leftHand.x, leftHand.y, gear.chest, pal, true);
            } else if (!useTwoHandStance) {
                // Free left hand (glows gently if Off-Hand slot is selected/hovered while empty!)
                if (!offIsArrows) {
                    HeroBattlerRenderer._withSlotHighlight(ctx, 'offHand', opts, () => {
                        HeroBattlerRenderer.drawArmAndHand(ctx, cx - 16, y - 5, leftHand.x, leftHand.y, gear.chest, pal, true);
                    });
                } else {
                    HeroBattlerRenderer.drawArmAndHand(ctx, cx - 16, y - 5, leftHand.x, leftHand.y, gear.chest, pal, true);
                }
            }

            // 8. Main-Hand Weapon (Exact weapon of all 24 types!) + Gripping Hand(s)
            if (mainItem) {
                HeroBattlerRenderer._withSlotHighlight(ctx, 'mainHand', opts, () => {
                    HeroBattlerRenderer.drawWeapon(ctx, mainItem, 'main', rightHand.x, rightHand.y, animTick);
                });
            }
            if (useTwoHandStance) {
                // Left arm sweeps across cleanly to grip the 2H weapon handle / bowstring / tome!
                HeroBattlerRenderer.drawArmAndHand(ctx, cx - 16, y - 4, leftHand.x, leftHand.y, gear.chest, pal, true);
            }
            // Right hand firmly gripping the main-hand weapon hilt (or glowing bare Fists if Main Hand empty & highlighted!)
            if (!mainItem) {
                HeroBattlerRenderer._withSlotHighlight(ctx, 'mainHand', opts, () => {
                    HeroBattlerRenderer.drawArmAndHand(ctx, cx + 16, y - 5, rightHand.x, rightHand.y, gear.chest, pal, true);
                });
            } else {
                HeroBattlerRenderer.drawArmAndHand(ctx, cx + 16, y - 5, rightHand.x, rightHand.y, gear.chest, pal, true);
            }

            // 9. Equipped Ring (gleaming band + build gemstone right on the visible front hand, or subtle finger halo when empty & highlighted!)
            if (gear.ring) {
                HeroBattlerRenderer._withSlotHighlight(ctx, 'ring', opts, () => {
                    HeroBattlerRenderer.drawRing(ctx, gear.ring, rightHand.x, rightHand.y, animTick);
                });
            } else {
                const ringHl = HeroBattlerRenderer._isSlotHighlighted('ring', opts);
                if (ringHl) {
                    ctx.save();
                    const col = ringHl === 'hover' ? 'rgba(56, 189, 248, 0.95)' : 'rgba(251, 191, 36, 0.95)';
                    HeroBattlerRenderer._setGlow(ctx, col, 9);
                    ctx.strokeStyle = col;
                    ctx.lineWidth = 2.0;
                    ctx.beginPath();
                    ctx.arc(rightHand.x, rightHand.y + 0.5, 4.6, 0, Math.PI * 2);
                    ctx.stroke();
                    HeroBattlerRenderer._clearGlow(ctx);
                    ctx.restore();
                }
            }
        }

        // 10. Magic Aura Swirl if magicToggleActive is ON!
        if (player && player.magicToggleActive) {
            const spell = player.getLearnedSpellData ? player.getLearnedSpellData() : null;
            let auraColor = '#c084fc';
            if (spell) {
                if (spell.id === 'flame_infusion') auraColor = '#ff6d00';
                else if (spell.id === 'life_vampire') auraColor = '#ef4444';
                else if (spell.id === 'fatal_focus') auraColor = '#ffd600';
                else if (spell.id === 'midas_greed') auraColor = '#fbbf24';
                else if (spell.id === 'frost_armor') auraColor = '#00e5ff';
            }
            const pulse = Math.sin(animTick * 0.14) * 3;
            if (ctx.save) ctx.save();
            ctx.strokeStyle = auraColor;
            ctx.shadowColor = auraColor;
            ctx.shadowBlur = 10 + pulse;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(cx, y, 32 + pulse, 0, Math.PI * 2);
            ctx.stroke();

            for (let i = 0; i < 4; i++) {
                const angle = (animTick * 0.1) + (i * (Math.PI * 2 / 4));
                const px = cx + Math.cos(angle) * (30 + pulse);
                const pyAura = y + Math.sin(angle) * (20 + pulse);
                ctx.fillStyle = auraColor;
                ctx.fillRect(px - 2, pyAura - 2, 4, 4);
            }
            if (ctx.restore) ctx.restore();
        }

        if (ctx.restore) ctx.restore();
    }
}

class CombatVFXRenderer {
    // -------------------------------------------------------------------------
    // SHARED VECTOR PRIMITIVES FOR CRISP, UNMISTAKABLE STATUS & PROC ANIMATIONS
    // -------------------------------------------------------------------------
    static _drawBloodDrop(ctx, x, y, r, alpha = 1) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(x, y);
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 4;
        // Glossy teardrop blood drop
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#7f1d1d';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.48);
        ctx.bezierCurveTo(r * 0.98, -r * 0.2, r * 1.08, r * 0.78, 0, r);
        ctx.bezierCurveTo(-r * 1.08, r * 0.78, -r * 0.98, -r * 0.2, 0, -r * 1.48);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Specular wet glint
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(254, 226, 226, 0.92)';
        ctx.beginPath();
        ctx.arc(-r * 0.28, r * 0.12, Math.max(0.9, r * 0.27), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    static _drawDizzyStar(ctx, x, y, r, rot = 0, alpha = 1) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 7;
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
            const rad = (i % 2 === 0) ? r : r * 0.36;
            const a = (i * Math.PI) / 4;
            const px = Math.cos(a) * rad;
            const py = Math.sin(a) * rad;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Bright white core
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    static _drawSnowflake(ctx, x, y, r, rot = 0, alpha = 1) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.strokeStyle = '#bae6fd';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 6;
        ctx.lineWidth = Math.max(1.2, r * 0.22);
        ctx.lineCap = 'round';
        for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3;
            const ex = Math.cos(a) * r;
            const ey = Math.sin(a) * r;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(ex, ey);
            // Branch ticks
            const bx = Math.cos(a) * r * 0.58;
            const by = Math.sin(a) * r * 0.58;
            const bl = r * 0.34;
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + Math.cos(a + 0.75) * bl, by + Math.sin(a + 0.75) * bl);
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + Math.cos(a - 0.75) * bl, by + Math.sin(a - 0.75) * bl);
            ctx.stroke();
        }
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(1.2, r * 0.18), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    static _drawMiniSkull(ctx, x, y, s, alpha = 1) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(x, y);
        ctx.scale(s, s);
        ctx.shadowColor = '#84cc16';
        ctx.shadowBlur = 8;
        // Cranium
        ctx.fillStyle = '#ecfccb';
        ctx.strokeStyle = '#365314';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, -2, 7.5, Math.PI * 0.82, Math.PI * 2.18);
        ctx.lineTo(4.5, 6);
        ctx.lineTo(-4.5, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Eye sockets
        ctx.fillStyle = '#1a2e05';
        ctx.beginPath();
        ctx.arc(-2.8, -1.2, 2.0, 0, Math.PI * 2);
        ctx.arc(2.8, -1.2, 2.0, 0, Math.PI * 2);
        ctx.fill();
        // Glowing lime pupils
        ctx.fillStyle = '#a3e635';
        ctx.beginPath();
        ctx.arc(-2.8, -1.2, 0.85, 0, Math.PI * 2);
        ctx.arc(2.8, -1.2, 0.85, 0, Math.PI * 2);
        ctx.fill();
        // Teeth notches
        ctx.strokeStyle = '#365314';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-1.8, 3.2); ctx.lineTo(-1.8, 6);
        ctx.moveTo(0, 3.2); ctx.lineTo(0, 6);
        ctx.moveTo(1.8, 3.2); ctx.lineTo(1.8, 6);
        ctx.stroke();
        ctx.restore();
    }

    static _drawLightningBolt(ctx, cx, cy, scale = 1, rot = 0, fill = '#fef08a', glow = '#38bdf8', alpha = 1) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.scale(scale, scale);
        ctx.shadowColor = glow;
        ctx.shadowBlur = 12;
        // Sharp iconic electric lightning bolt polygon (⚡)
        ctx.fillStyle = fill;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.lineJoin = 'miter';
        ctx.beginPath();
        ctx.moveTo(4, -22);
        ctx.lineTo(-10, -2);
        ctx.lineTo(-1, -2);
        ctx.lineTo(-7, 22);
        ctx.lineTo(11, -5);
        ctx.lineTo(2, -5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    static _drawShieldCrest(ctx, x, y, s, alpha = 1, splitOffset = 0) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(x, y);
        ctx.scale(s, s);
        if (splitOffset > 0) {
            // Left cracked bright steel half tumbling left
            ctx.save();
            ctx.translate(-splitOffset, splitOffset * 0.35);
            ctx.rotate(-splitOffset * 0.032);
            ctx.shadowColor = '#f97316';
            ctx.shadowBlur = 8;
            ctx.fillStyle = '#e2e8f0';
            ctx.strokeStyle = '#f97316';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(0, -15);
            ctx.lineTo(-13, -10);
            ctx.lineTo(-11, 5);
            ctx.lineTo(-2, 15);
            ctx.lineTo(2, 4);
            ctx.lineTo(-3, -3);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            // Right cracked bright steel half tumbling right
            ctx.save();
            ctx.translate(splitOffset, splitOffset * 0.4);
            ctx.rotate(splitOffset * 0.035);
            ctx.shadowColor = '#f97316';
            ctx.shadowBlur = 8;
            ctx.fillStyle = '#cbd5e1';
            ctx.strokeStyle = '#f97316';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(0, -15);
            ctx.lineTo(13, -10);
            ctx.lineTo(11, 5);
            ctx.lineTo(2, 15);
            ctx.lineTo(2, 4);
            ctx.lineTo(-3, -3);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        } else {
            // Glowing intact Azure Energy Shield
            ctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
            ctx.strokeStyle = '#7dd3fc';
            ctx.shadowColor = '#38bdf8';
            ctx.shadowBlur = 12;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(0, -16);
            ctx.lineTo(14, -10);
            ctx.lineTo(12, 5);
            ctx.lineTo(0, 17);
            ctx.lineTo(-12, 5);
            ctx.lineTo(-14, -10);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Inner golden chevron cross
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(0, -9); ctx.lineTo(0, 10);
            ctx.moveTo(-7, -2); ctx.lineTo(7, -2);
            ctx.stroke();
        }
        ctx.restore();
    }

    // -------------------------------------------------------------------------
    // PERSISTENT CONTINUOUS STATUS ANIMATIONS (DRAWN EVERY FRAME ON PLAYER & MOB)
    // -------------------------------------------------------------------------
    static drawStatusOverlays(ctx, status, width = 140, height = 116, animTick = 0) {
        if (!ctx || !status) return;
        const cx = width / 2;
        const cy = height / 2;
        const groundY = height - 11;

        // 1) SLOW / CHILL: Translucent jagged ice crystals at feet + slowly drifting 6-point snowflakes
        if (status.chilled) {
            ctx.save();
            // Cold icy ground rim
            const icePulse = 0.22 + 0.08 * Math.sin(animTick * 0.10);
            ctx.fillStyle = `rgba(56, 189, 248, ${icePulse})`;
            ctx.beginPath();
            safeEllipse(ctx, cx, groundY, 34, 8, 0, 0, Math.PI * 2);
            ctx.fill();

            // 3 crystalline ice shards around feet
            const shards = [
                { x: cx - 26, h: 15, tilt: -5 },
                { x: cx + 25, h: 17, tilt: 6 },
                { x: cx - 10, h: 11, tilt: -2 }
            ];
            for (const sh of shards) {
                ctx.fillStyle = 'rgba(186, 230, 253, 0.58)';
                ctx.strokeStyle = '#38bdf8';
                ctx.lineWidth = 1.1;
                ctx.beginPath();
                ctx.moveTo(sh.x - 4, groundY + 1);
                ctx.lineTo(sh.x + sh.tilt, groundY - sh.h);
                ctx.lineTo(sh.x + 5, groundY + 1);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
            }

            // 4 drifting spinning snowflakes falling slowly
            for (let i = 0; i < 4; i++) {
                const cycle = ((animTick * 0.0085) + i * 0.25) % 1;
                const sx = cx + Math.sin(animTick * 0.04 + i * 1.9) * 32 + (i % 2 === 0 ? -12 : 12);
                const sy = 10 + cycle * (height - 24);
                const fade = cycle < 0.15 ? (cycle / 0.15) : (cycle > 0.85 ? (1 - cycle) / 0.15 : 1);
                CombatVFXRenderer._drawSnowflake(ctx, sx, sy, 4.8 + (i % 2) * 1.3, animTick * 0.03 + i, 0.9 * fade);
            }
            ctx.restore();
        }

        // 2) POISON: Bubbling neon-lime venom fumes rising upward + floating glowing skull
        if (status.poisoned) {
            ctx.save();
            // Toxic green base haze
            const toxPulse = 0.15 + 0.07 * Math.sin(animTick * 0.14);
            ctx.fillStyle = `rgba(132, 204, 22, ${toxPulse})`;
            ctx.beginPath();
            safeEllipse(ctx, cx, cy + 8, 36, 28, 0, 0, Math.PI * 2);
            ctx.fill();

            // 5 rising toxic bubbles that wobble and pop at the top
            for (let i = 0; i < 5; i++) {
                const cycle = ((animTick * 0.017) + i * 0.2) % 1;
                const baseOff = (i - 2) * 15;
                const bx = cx + baseOff + Math.sin(cycle * 7 + i * 2.1) * 6;
                const by = (groundY - 4) - cycle * (height - 28);
                const br = 2.6 + Math.sin(cycle * Math.PI) * 2.4;
                if (cycle > 0.86) {
                    // Bubble pop ring
                    const popP = (cycle - 0.86) / 0.14;
                    ctx.strokeStyle = `rgba(163, 230, 53, ${1 - popP})`;
                    ctx.lineWidth = 1.2;
                    ctx.beginPath();
                    ctx.arc(bx, by, br + popP * 5, 0, Math.PI * 2);
                    ctx.stroke();
                } else {
                    const fade = cycle < 0.12 ? cycle / 0.12 : 0.92;
                    ctx.fillStyle = `rgba(132, 204, 22, ${0.42 * fade})`;
                    ctx.strokeStyle = `rgba(217, 249, 157, ${0.95 * fade})`;
                    ctx.lineWidth = 1.1;
                    ctx.beginPath();
                    ctx.arc(bx, by, br, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                    // Tiny specular highlight
                    ctx.fillStyle = `rgba(255, 255, 255, ${0.8 * fade})`;
                    ctx.beginPath();
                    ctx.arc(bx - br * 0.3, by - br * 0.3, Math.max(0.7, br * 0.26), 0, Math.PI * 2);
                    ctx.fill();
                }
            }

            // Floating toxic skull gently bobbing in the upper-right fumes (clear of stun halo)
            const skullX = cx + 38 + Math.sin(animTick * 0.07) * 5;
            const skullY = 32 + Math.cos(animTick * 0.09) * 4;
            CombatVFXRenderer._drawMiniSkull(ctx, skullX, skullY, 0.92, 0.92);
            ctx.restore();
        }

        // 3) BLEED: Glossy crimson blood droplets continuously dripping down off the fighter & splattering!
        const bleedStacks = Math.max(0, Number(status.bleedStacks) || 0);
        if (bleedStacks > 0) {
            ctx.save();
            // Subtle crimson pool under feet
            ctx.fillStyle = `rgba(220, 38, 38, ${Math.min(0.42, 0.16 + bleedStacks * 0.04)})`;
            ctx.beginPath();
            safeEllipse(ctx, cx, groundY + 1, Math.min(34, 16 + bleedStacks * 3), 4.5, 0, 0, Math.PI * 2);
            ctx.fill();

            const dropCount = Math.min(6, 2 + bleedStacks);
            const dropAnchors = [-20, 18, -7, 8, -26, 25];
            for (let i = 0; i < dropCount; i++) {
                const speed = 0.022 + (i % 3) * 0.004;
                const cycle = ((animTick * speed) + i * 0.19) % 1;
                const dx = cx + dropAnchors[i % dropAnchors.length];
                const startY = cy - 8 + (i % 3) * 8;
                const dropEnd = 0.80;
                if (cycle < dropEnd) {
                    const fallT = cycle / dropEnd;
                    // Hang briefly as droplet forms, then accelerate downward with gravity
                    const ease = fallT < 0.22 ? 0 : Math.pow((fallT - 0.22) / 0.78, 2);
                    const grow = fallT < 0.22 ? (0.45 + 0.55 * (fallT / 0.22)) : 1;
                    const dy = startY + ease * (groundY - startY);
                    CombatVFXRenderer._drawBloodDrop(ctx, dx, dy, 4.7 * grow, 0.98);
                } else {
                    // Ground splatter ring!
                    const sp = (cycle - dropEnd) / (1 - dropEnd);
                    ctx.strokeStyle = `rgba(239, 68, 68, ${0.9 * (1 - sp)})`;
                    ctx.lineWidth = 1.4;
                    ctx.beginPath();
                    safeEllipse(ctx, dx, groundY, 2 + sp * 7, 1 + sp * 2.5, 0, 0, Math.PI * 2);
                    ctx.stroke();
                }
            }
            ctx.restore();
        }

        // 4) STUN: Classic 3D perspective orbiting spinning stars circling above the fighter's head!
        if (status.stunned) {
            ctx.save();
            const headY = 17;
            const rx = 28;
            const ry = 7.5;

            // Faint golden dizzy halo orbit path
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
            ctx.lineWidth = 1.3;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            safeEllipse(ctx, cx, headY, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);

            // 3 orbiting stars sorted back-to-front by sin(angle)
            const stars = [];
            for (let i = 0; i < 3; i++) {
                const a = (animTick * 0.11) + (i * (Math.PI * 2) / 3);
                stars.push({ a, depth: Math.sin(a), idx: i });
            }
            stars.sort((u, v) => u.depth - v.depth);

            for (const st of stars) {
                const sx = cx + Math.cos(st.a) * rx;
                const sy = headY + Math.sin(st.a) * ry;
                const scale = 0.78 + ((st.depth + 1) * 0.22); // 0.78 back -> 1.22 front
                const alpha = 0.62 + ((st.depth + 1) * 0.19);
                // Short glowing golden motion arc behind each star
                const tailA = st.a - 0.38;
                ctx.strokeStyle = `rgba(253, 224, 71, ${0.65 * alpha})`;
                ctx.lineWidth = 2.0 * scale;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(cx + Math.cos(tailA) * rx, headY + Math.sin(tailA) * ry);
                ctx.lineTo(sx, sy);
                ctx.stroke();

                CombatVFXRenderer._drawDizzyStar(ctx, sx, sy, 6.2 * scale, animTick * 0.18 + st.idx, alpha);
            }
            ctx.restore();
        }
    }

    // -------------------------------------------------------------------------
    // ONE-SHOT APPLICATION / PROC ANIMATIONS (SYMMETRIC FOR PLAYER & ENEMY)
    // -------------------------------------------------------------------------
    static drawVfx(ctx, vfxOrType, width = 360, height = 116, explicitProgress = null) {
        if (!ctx || !vfxOrType) return;
        const cx = width / 2;
        const cy = height / 2;
        const isObj = typeof vfxOrType === 'object';
        const vfxType = isObj ? vfxOrType.type : vfxOrType;
        const offsetX = (isObj && Number.isFinite(vfxOrType.offsetX)) ? vfxOrType.offsetX : 0;
        const offsetY = (isObj && Number.isFinite(vfxOrType.offsetY)) ? vfxOrType.offsetY : 0;
        const vfxScale = (isObj && Number.isFinite(vfxOrType.scale) && vfxOrType.scale > 0) ? vfxOrType.scale : 1;
        let progress = explicitProgress;
        if (progress === null || progress === undefined) {
            const maxDur = (isObj && vfxOrType.maxDuration) || 24;
            const dur = (isObj && vfxOrType.duration !== undefined) ? vfxOrType.duration : 12;
            progress = Math.max(0, Math.min(1, 1 - (dur / maxDur)));
        }
        const inv = 1 - progress;

        if (ctx.save) ctx.save();
        if ((offsetX !== 0 || offsetY !== 0 || vfxScale !== 1) && ctx.translate) {
            ctx.translate(cx + offsetX, cy + offsetY);
            if (vfxScale !== 1 && ctx.scale) ctx.scale(vfxScale, vfxScale);
            ctx.translate(-cx, -cy);
        }

        if (vfxType === 'slash') {
            // Subtle silvery-blue crescent slash arc (leaves room for status VFX to shine)
            ctx.strokeStyle = `rgba(226, 232, 240, ${0.85 * inv})`;
            ctx.shadowColor = '#60a5fa';
            ctx.shadowBlur = 10;
            ctx.lineWidth = 3.5 * inv;
            ctx.lineCap = 'round';
            ctx.beginPath();
            const startAngle = Math.PI * 0.8 + (progress * 0.75);
            const endAngle = Math.PI * 1.72 + (progress * 0.75);
            ctx.arc(cx, cy, 34, startAngle, endAngle);
            ctx.stroke();
        } else if (vfxType === 'bleed') {
            // Crimson diagonal laceration slash + arcing blood droplets dripping down!
            ctx.strokeStyle = `rgba(239, 68, 68, ${Math.min(1, inv * 1.45)})`;
            ctx.shadowColor = '#dc2626';
            ctx.shadowBlur = 12;
            ctx.lineWidth = Math.max(1.5, 5.2 * inv);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(cx - 34, cy - 22);
            ctx.quadraticCurveTo(cx, cy - 4, cx + 34, cy + 18);
            ctx.stroke();
            // Bright white-pink slash highlight
            ctx.strokeStyle = `rgba(254, 202, 202, ${0.7 * inv})`;
            ctx.lineWidth = Math.max(0.8, 1.8 * inv);
            ctx.stroke();

            // 6 bold glossy blood drops flinging out in a wide arc & falling with gravity
            const dirs = [
                { vx: -36, vy: -20 },
                { vx: -20, vy: -30 },
                { vx: -4,  vy: -26 },
                { vx: 14,  vy: -28 },
                { vx: 30,  vy: -20 },
                { vx: 40,  vy: -12 }
            ];
            for (const d of dirs) {
                const bx = cx + d.vx * progress;
                const by = cy - 4 + d.vy * progress + 64 * progress * progress;
                CombatVFXRenderer._drawBloodDrop(ctx, bx, Math.min(height - 9, by), 5.6 * (0.7 + 0.3 * inv), Math.min(1, inv * 1.25));
            }
        } else if (vfxType === 'stun') {
            // Dramatic tilted golden daze impact ring + radial BONK zip-lines + 3 bold spiraling stars!
            const headY = 20;
            ctx.save();
            ctx.translate(cx, headY);
            ctx.rotate(-0.14);
            const ringR = 14 + progress * 24;
            ctx.strokeStyle = `rgba(253, 224, 71, ${inv})`;
            ctx.shadowColor = '#f59e0b';
            ctx.shadowBlur = 14;
            ctx.lineWidth = 3.2 * inv;
            ctx.beginPath();
            safeEllipse(ctx, 0, 0, ringR, ringR * 0.38, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();

            // Radial golden impact zip-lines around the crown
            ctx.strokeStyle = `rgba(254, 240, 138, ${0.88 * inv})`;
            ctx.lineWidth = 2.0 * inv;
            ctx.lineCap = 'round';
            for (let i = 0; i < 6; i++) {
                const a = -Math.PI + (i * Math.PI / 5);
                const r1 = 16 + progress * 10;
                const r2 = r1 + 11 * inv;
                ctx.beginPath();
                ctx.moveTo(cx + Math.cos(a) * r1, headY + Math.sin(a) * r1 * 0.55);
                ctx.lineTo(cx + Math.cos(a) * r2, headY + Math.sin(a) * r2 * 0.55);
                ctx.stroke();
            }

            // 3 large spinning stars orbiting cleanly at varied heights above head
            for (let i = 0; i < 3; i++) {
                const a = progress * Math.PI * 3.1 + (i * Math.PI * 2 / 3) + 0.45;
                const rx = 18 + progress * 18;
                const ry = 8 + progress * 4;
                const sx = cx + Math.cos(a) * rx;
                const sy = headY + Math.sin(a) * ry + (i === 1 ? -4 : 2);
                // Curved comet tail
                const ta = a - 0.55;
                ctx.strokeStyle = `rgba(253, 224, 71, ${0.75 * inv})`;
                ctx.lineWidth = 2.4 * inv;
                ctx.beginPath();
                ctx.moveTo(cx + Math.cos(ta) * rx, headY + Math.sin(ta) * ry + (i === 1 ? -4 : 2));
                ctx.lineTo(sx, sy);
                ctx.stroke();
                CombatVFXRenderer._drawDizzyStar(ctx, sx, sy, 8.6 * (0.68 + 0.32 * inv), a * 2.2, Math.min(1, inv * 1.3));
            }
        } else if (vfxType === 'poison') {
            // Toxic green splash burst + swirling bubbles + rising glowing skull!
            const splatR = 12 + progress * 34;
            ctx.fillStyle = `rgba(132, 204, 22, ${0.28 * inv})`;
            ctx.strokeStyle = `rgba(163, 230, 53, ${0.9 * inv})`;
            ctx.lineWidth = 2.5 * inv;
            ctx.beginPath();
            ctx.arc(cx, cy, splatR, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Swirling venom droplets rising
            for (let i = 0; i < 6; i++) {
                const a = (i * Math.PI / 3) + progress * 2.6;
                const r = 10 + progress * 28;
                const px = cx + Math.cos(a) * r;
                const py = cy + Math.sin(a) * (r * 0.65) - progress * 18;
                ctx.fillStyle = `rgba(163, 230, 53, ${inv})`;
                ctx.beginPath();
                ctx.arc(px, py, Math.max(1.5, 4.2 * inv), 0, Math.PI * 2);
                ctx.fill();
            }

            // Rising skull pop in the middle of the toxic cloud
            const skullScale = 0.8 + Math.sin(Math.min(1, progress * 1.5) * Math.PI) * 0.55;
            CombatVFXRenderer._drawMiniSkull(ctx, cx, cy - 4 - progress * 24, skullScale, Math.min(1, inv * 1.35));
        } else if (vfxType === 'chill' || vfxType === 'slow') {
            // Expanding crystalline 6-point ice star snapping into focus + drifting cyan shards!
            const starR = 12 + Math.sin(Math.min(1, progress * 1.4) * Math.PI * 0.5) * 26;
            CombatVFXRenderer._drawSnowflake(ctx, cx, cy - 2, starR, progress * 0.85, Math.min(1, inv * 1.25));

            // 6 sparkling frost crystals scattering outward & drifting down
            for (let i = 0; i < 6; i++) {
                const a = (i * Math.PI / 3) + 0.3;
                const dist = 14 + progress * 32;
                const fx = cx + Math.cos(a) * dist;
                const fy = cy + Math.sin(a) * dist + progress * 14;
                CombatVFXRenderer._drawSnowflake(ctx, fx, fy, 5 * inv + 1.5, -progress * 2 + i, inv);
            }
        } else if (vfxType === 'crit' || vfxType === 'heavy') {
            // Explosive 8-point golden-crimson comic starburst + shockwave ring + fiery flying sparks!
            const r = 14 + progress * 38;
            // Outer shockwave ring
            ctx.strokeStyle = `rgba(249, 115, 22, ${inv})`;
            ctx.shadowColor = '#f59e0b';
            ctx.shadowBlur = 14;
            ctx.lineWidth = Math.max(1, 5 * inv);
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.stroke();

            // Jagged 8-point starburst polygon
            const starOuter = 16 + progress * 28;
            const starInner = starOuter * 0.42;
            ctx.fillStyle = `rgba(251, 191, 36, ${0.42 * inv})`;
            ctx.strokeStyle = `rgba(254, 240, 138, ${inv})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (let i = 0; i < 16; i++) {
                const rad = (i % 2 === 0) ? starOuter : starInner;
                const a = (i * Math.PI) / 8 + progress * 0.35;
                const px = cx + Math.cos(a) * rad;
                const py = cy + Math.sin(a) * rad;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // 8 streaking fiery sparks
            for (let i = 0; i < 8; i++) {
                const a = (i * Math.PI) / 4 + 0.2;
                const s1 = 10 + progress * 24;
                const s2 = s1 + 12 * inv;
                ctx.strokeStyle = i % 2 === 0 ? `rgba(254, 249, 195, ${inv})` : `rgba(239, 68, 68, ${inv})`;
                ctx.lineWidth = 2.2 * inv + 0.6;
                ctx.beginPath();
                ctx.moveTo(cx + Math.cos(a) * s1, cy + Math.sin(a) * s1);
                ctx.lineTo(cx + Math.cos(a) * s2, cy + Math.sin(a) * s2);
                ctx.stroke();
            }
        } else if (vfxType === 'dodge' || vfxType === 'barrier') {
            // Crisp emerald-white wind-dash swooshes (💨 motif!) + sleek side-step motion arcs (no muddy face oval)
            ctx.lineCap = 'round';
            // 2 crisp crescent sidestep motion arcs trailing behind the fighter
            for (let g = 0; g < 2; g++) {
                const gx = cx - 32 + progress * 16 + g * 11;
                ctx.strokeStyle = `rgba(74, 222, 128, ${(0.75 - g * 0.25) * inv})`;
                ctx.shadowColor = '#22c55e';
                ctx.shadowBlur = 8;
                ctx.lineWidth = (3.0 - g * 0.8) * inv;
                ctx.beginPath();
                ctx.arc(gx + 14, cy, 30, Math.PI * 0.68, Math.PI * 1.32);
                ctx.stroke();
            }

            // 3 razor-sharp horizontal wind-gust ribbons with curled leading tips (💨)
            const gusts = [
                { y: cy - 26, off: -8, len: 42, curl: -1, w: 3.0 },
                { y: cy + 4,  off: 4,  len: 48, curl: 1,  w: 3.6 },
                { y: cy + 28, off: -4, len: 38, curl: 1,  w: 2.6 }
            ];
            for (const g of gusts) {
                const startX = cx - 50 + progress * 38 + g.off;
                const endX = startX + g.len * (0.5 + 0.5 * inv);
                const grad = ctx.createLinearGradient(startX, g.y, endX, g.y);
                grad.addColorStop(0, 'rgba(74, 222, 128, 0)');
                grad.addColorStop(0.6, `rgba(134, 239, 172, ${0.95 * inv})`);
                grad.addColorStop(1, `rgba(255, 255, 255, ${inv})`);
                ctx.strokeStyle = grad;
                ctx.shadowColor = '#22c55e';
                ctx.shadowBlur = 10;
                ctx.lineWidth = g.w * inv + 0.8;
                ctx.beginPath();
                ctx.moveTo(startX, g.y);
                ctx.lineTo(endX, g.y);
                ctx.arc(endX, g.y + g.curl * 5.2, 5.2, g.curl === -1 ? Math.PI * 0.5 : -Math.PI * 0.5, g.curl === -1 ? -Math.PI * 0.85 : Math.PI * 0.85, g.curl === -1);
                ctx.stroke();
            }
        } else if (vfxType === 'block') {
            // Glowing Azure Kite-Shield energy barrier + expanding deflection ripple + steel sparks!
            const popScale = 0.72 + Math.sin(Math.min(1, progress * 1.6) * Math.PI * 0.5) * 0.55;
            CombatVFXRenderer._drawShieldCrest(ctx, cx, cy, popScale, Math.min(1, inv * 1.35), 0);

            // Expanding deflection shockwave ring
            const ringR = 16 + progress * 34;
            ctx.strokeStyle = `rgba(125, 211, 252, ${inv})`;
            ctx.shadowColor = '#38bdf8';
            ctx.shadowBlur = 12;
            ctx.lineWidth = 3 * inv;
            ctx.beginPath();
            ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
            ctx.stroke();

            // Ricocheting golden-white sparks bouncing off shield face
            for (let i = 0; i < 6; i++) {
                const a = (i * Math.PI / 3) - 0.5 + progress * 0.6;
                const dist = 14 + progress * 28;
                ctx.fillStyle = i % 2 === 0 ? `rgba(255, 255, 255, ${inv})` : `rgba(253, 224, 71, ${inv})`;
                ctx.beginPath();
                ctx.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, Math.max(1.2, 3 * inv), 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (vfxType === 'double') {
            // Twin sharp iconic electric lightning bolts (⚡ ⚡) flanking the attacker + electric speed arcs!
            const pop = 0.78 + Math.sin(Math.min(1, progress * 1.8) * Math.PI * 0.5) * 0.42;
            const spread = 24 + progress * 10;
            CombatVFXRenderer._drawLightningBolt(ctx, cx - spread, cy - 2 - progress * 6, 1.05 * pop, -0.18, '#fef08a', '#38bdf8', Math.min(1, inv * 1.35));
            CombatVFXRenderer._drawLightningBolt(ctx, cx + spread, cy + 2 - progress * 6, 1.05 * pop, 0.18, '#7dd3fc', '#fbbf24', Math.min(1, inv * 1.35));

            // Overlapping twin high-speed crescent arcs
            ctx.strokeStyle = `rgba(56, 189, 248, ${0.9 * inv})`;
            ctx.shadowColor = '#38bdf8';
            ctx.shadowBlur = 8;
            ctx.lineWidth = 2.6 * inv;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.arc(cx - 4, cy, 24 + progress * 12, Math.PI * 0.85, Math.PI * 1.52);
            ctx.stroke();
            ctx.strokeStyle = `rgba(253, 224, 71, ${0.9 * inv})`;
            ctx.beginPath();
            ctx.arc(cx + 4, cy, 24 + progress * 12, -Math.PI * 0.15, Math.PI * 0.52);
            ctx.stroke();
        } else if (vfxType === 'oppressive') {
            // Forged warhammer slamming down and splitting a bright steel shield in two with orange impact flash!
            const split = Math.max(0, (progress - 0.22) / 0.78) * 16;
            CombatVFXRenderer._drawShieldCrest(ctx, cx + 8, cy + 4, 1.15, Math.min(1, inv * 1.35), split);

            // Bright orange fracture flash at impact point
            if (progress > 0.18 && progress < 0.72) {
                const fp = 1 - Math.abs((progress - 0.36) / 0.36);
                CombatVFXRenderer._drawDizzyStar(ctx, cx + 6, cy + 2, 13 * Math.max(0.2, fp), progress * 2, Math.max(0, fp));
            }

            // Sleek beveled warhammer swinging down cleanly from top-left
            const swingT = Math.min(1, progress / 0.36);
            const rot = -1.35 + swingT * 1.52;
            ctx.save();
            ctx.globalAlpha = Math.min(1, inv * 1.4);
            ctx.translate(cx - 18, cy + 16);
            ctx.rotate(rot);
            ctx.shadowColor = '#f97316';
            ctx.shadowBlur = 10;
            // Wooden/iron grip handle with pommel
            ctx.fillStyle = '#92400e';
            ctx.strokeStyle = '#fde68a';
            ctx.lineWidth = 0.9;
            ctx.fillRect(-2.5, -34, 5, 32);
            ctx.strokeRect(-2.5, -34, 5, 32);
            // Beveled forged warhammer head
            ctx.fillStyle = '#fb923c';
            ctx.strokeStyle = '#fff7ed';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(-12, -41);
            ctx.lineTo(12, -41);
            ctx.lineTo(14, -36);
            ctx.lineTo(12, -31);
            ctx.lineTo(-12, -31);
            ctx.lineTo(-14, -36);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            // Flying metallic & ember shatter shards
            if (progress > 0.22) {
                const sp = (progress - 0.22) / 0.78;
                for (let i = 0; i < 8; i++) {
                    const a = (i * Math.PI / 4) + 0.25;
                    const d = 8 + sp * 32;
                    ctx.fillStyle = i % 2 === 0 ? `rgba(251, 146, 60, ${1 - sp})` : `rgba(226, 232, 240, ${1 - sp})`;
                    ctx.fillRect(cx + 8 + Math.cos(a) * d - 2.2, cy + 4 + Math.sin(a) * d - 2.2, 4.4, 4.4);
                }
            }
        } else if (vfxType === 'clever') {
            // Shattering luminous violet hexagonal magic-ward pierced by 3 bold white-purple arcane star-lances (✨)!
            const wardR = 26 + progress * 10;
            ctx.save();
            ctx.shadowColor = '#c084fc';
            ctx.shadowBlur = 14;
            // Outer glowing translucent purple barrier fill fading as it shatters
            ctx.fillStyle = `rgba(168, 85, 247, ${0.22 * inv})`;
            ctx.beginPath();
            ctx.arc(cx, cy, wardR, 0, Math.PI * 2);
            ctx.fill();

            // 6 cracking hexagonal ward segments separating outward
            ctx.strokeStyle = `rgba(233, 213, 255, ${0.95 * inv})`;
            ctx.lineWidth = 3.0 * inv + 0.8;
            const sep = progress * 8;
            for (let i = 0; i < 6; i++) {
                const a0 = i * (Math.PI / 3);
                const a1 = (i + 1) * (Math.PI / 3);
                const midA = (a0 + a1) / 2;
                const ox = Math.cos(midA) * sep;
                const oy = Math.sin(midA) * sep;
                ctx.beginPath();
                ctx.moveTo(cx + ox + Math.cos(a0) * wardR, cy + oy + Math.sin(a0) * wardR);
                ctx.lineTo(cx + ox + Math.cos(a1) * wardR, cy + oy + Math.sin(a1) * wardR);
                ctx.stroke();
            }
            ctx.restore();

            // 3 bold luminous violet-white piercing arcane lances with sparkling diamond tips (✨)
            const lanes = [
                { dx: -16, dy: -16 },
                { dx: 0,   dy: 0 },
                { dx: 16,  dy: 16 }
            ];
            for (const l of lanes) {
                const t = Math.min(1, progress * 1.45);
                const x1 = cx - 44 + t * 34 + l.dx * 0.5;
                const y1 = cy - 30 + t * 24 + l.dy;
                const x2 = x1 + 36 * (0.45 + 0.55 * inv);
                const y2 = y1 + 22 * (0.45 + 0.55 * inv);
                const grad = ctx.createLinearGradient(x1, y1, x2, y2);
                grad.addColorStop(0, 'rgba(168, 85, 247, 0)');
                grad.addColorStop(0.55, `rgba(216, 180, 254, ${0.95 * inv})`);
                grad.addColorStop(1, `rgba(255, 255, 255, ${inv})`);
                ctx.strokeStyle = grad;
                ctx.shadowColor = '#a855f7';
                ctx.shadowBlur = 12;
                ctx.lineWidth = 3.8 * inv + 0.9;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
                ctx.stroke();
                // Bright glowing arcane 4-point sparkle tip
                ctx.save();
                ctx.translate(x2, y2);
                ctx.fillStyle = '#ffffff';
                ctx.shadowColor = '#e879f9';
                ctx.shadowBlur = 10;
                const sr = 6.5 * inv + 2;
                ctx.beginPath();
                for (let k = 0; k < 8; k++) {
                    const rr = k % 2 === 0 ? sr : sr * 0.3;
                    const ka = k * Math.PI / 4;
                    if (k === 0) ctx.moveTo(Math.cos(ka) * rr, Math.sin(ka) * rr);
                    else ctx.lineTo(Math.cos(ka) * rr, Math.sin(ka) * rr);
                }
                ctx.closePath();
                ctx.fill();
                ctx.restore();
            }
        } else if (vfxType === 'unstoppable' || vfxType === 'meteor') {
            // Blazing diagonal comet streaking from top-left to center & detonating in fiery shockwave!
            const hitT = Math.min(1, progress / 0.45);
            const mx = (cx - 50) + hitT * 50;
            const my = (cy - 40) + hitT * 40;

            // Long fiery comet tail
            if (progress < 0.78) {
                const tailAlpha = Math.min(1, (0.78 - progress) / 0.4);
                const grad = ctx.createLinearGradient(mx - 46, my - 36, mx, my);
                grad.addColorStop(0, 'rgba(239, 68, 68, 0)');
                grad.addColorStop(0.5, `rgba(249, 115, 22, ${0.85 * tailAlpha})`);
                grad.addColorStop(1, `rgba(254, 240, 138, ${tailAlpha})`);
                ctx.strokeStyle = grad;
                ctx.lineWidth = 10 * tailAlpha;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(mx - 46, my - 36);
                ctx.lineTo(mx, my);
                ctx.stroke();

                // Molten comet core
                ctx.fillStyle = '#fef08a';
                ctx.shadowColor = '#f97316';
                ctx.shadowBlur = 16;
                ctx.beginPath();
                ctx.arc(mx, my, 7.5 * tailAlpha, 0, Math.PI * 2);
                ctx.fill();
            }

            // Cataclysmic detonation shockwave on impact
            if (progress >= 0.35) {
                const bp = (progress - 0.35) / 0.65;
                const r = 10 + bp * 42;
                ctx.fillStyle = `rgba(239, 68, 68, ${0.35 * (1 - bp)})`;
                ctx.strokeStyle = `rgba(251, 191, 36, ${1 - bp})`;
                ctx.shadowColor = '#ef4444';
                ctx.shadowBlur = 14;
                ctx.lineWidth = 4 * (1 - bp);
                ctx.beginPath();
                ctx.arc(cx, cy, r, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                for (let i = 0; i < 6; i++) {
                    const a = (i * Math.PI / 3) + bp * 1.8;
                    ctx.fillStyle = i % 2 === 0 ? '#fbbf24' : '#ef4444';
                    ctx.fillRect(cx + Math.cos(a) * (r + 4) - 2, cy + Math.sin(a) * (r + 4) - 2, 4, 4);
                }
            }
        } else if (vfxType === 'parry') {
            const r = 8 + (progress * 28);
            ctx.fillStyle = '#ffffff';
            ctx.shadowColor = '#38bdf8';
            ctx.shadowBlur = 12;
            for (let i = 0; i < 8; i++) {
                const angle = i * (Math.PI / 4) + (progress * 0.5);
                ctx.beginPath();
                ctx.arc(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r, Math.max(1, 3.5 * inv), 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (vfxType === 'heal') {
            ctx.fillStyle = `rgba(74, 222, 128, ${inv})`;
            ctx.shadowColor = '#22c55e';
            ctx.shadowBlur = 10;
            for (let i = 0; i < 5; i++) {
                const hx = cx + ((i - 2) * 16) + (Math.sin(progress * 5 + i) * 6);
                const hy = cy + 20 - (progress * 45);
                ctx.fillRect(hx - 1.5, hy - 5, 3, 10);
                ctx.fillRect(hx - 5, hy - 1.5, 10, 3);
            }
        }

        if (ctx.restore) ctx.restore();
    }
}

// Global & Node export
if (typeof window !== 'undefined') {
    window.MonsterSpriteRenderer = MonsterSpriteRenderer;
    window.HeroBattlerRenderer = HeroBattlerRenderer;
    window.HeroCombatRenderer = HeroBattlerRenderer;
    window.CombatVFXRenderer = CombatVFXRenderer;
    window.CombatVfxRenderer = CombatVFXRenderer;
}
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        MonsterSpriteRenderer,
        HeroBattlerRenderer,
        HeroCombatRenderer: HeroBattlerRenderer,
        CombatVFXRenderer,
        CombatVfxRenderer: CombatVFXRenderer
    };
}
