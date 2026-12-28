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

class MonsterSpriteRenderer {
    static drawMonster(ctx, mob, width = 120, height = 120, animTick = 0) {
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

        const id = (mob && mob.id) ? mob.id : '';

        // Ground shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.beginPath();
        safeEllipse(ctx, cx, height - 12, 36, 9, 0, 0, Math.PI * 2);
        ctx.fill();

        if (isBoss) {
            ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
            ctx.beginPath();
            ctx.arc(cx, cy, 48 + Math.sin(animTick * 0.12) * 3, 0, Math.PI * 2);
            ctx.fill();
        } else if (mob && mob.isSpecial) {
            ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
            ctx.beginPath();
            ctx.arc(cx, cy, 44 + Math.sin(animTick * 0.15) * 3, 0, Math.PI * 2);
            ctx.fill();
        }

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

    // 1. Field Slime (Plains Common) - Cute gelatinous emerald droplet
    static drawFieldSlime(ctx, cx, cy, animTick) {
        const squish = Math.sin(animTick * 0.15) * 4;
        const w = 38 + squish;
        const h = 32 - squish;
        const y = cy + 10;

        // Outer glow
        ctx.fillStyle = 'rgba(76, 175, 80, 0.2)';
        ctx.beginPath();
        safeEllipse(ctx, cx, y + 4, w + 6, h + 4, 0, 0, Math.PI * 2);
        ctx.fill();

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

    // 2. Wild Boar (Plains Uncommon) - Fierce bristled russet boar
    static drawWildBoar(ctx, cx, cy, animTick) {
        const bob = Math.sin(animTick * 0.12) * 2;
        const y = cy + 4 + bob;

        // Legs
        ctx.fillStyle = '#3e2723';
        ctx.fillRect(cx - 26, y + 16, 7, 18);
        ctx.fillRect(cx - 14, y + 18, 7, 16);
        ctx.fillRect(cx + 8, y + 18, 7, 16);
        ctx.fillRect(cx + 20, y + 16, 7, 18);

        // Body
        ctx.fillStyle = '#6d4c41';
        ctx.beginPath();
        safeEllipse(ctx, cx, y + 4, 30, 20, 0, 0, Math.PI * 2);
        ctx.fill();

        // Dorsal spine bristles
        ctx.fillStyle = '#3e2723';
        for (let bx = cx - 22; bx <= cx + 18; bx += 7) {
            ctx.beginPath();
            ctx.moveTo(bx, y - 14);
            ctx.lineTo(bx + 3, y - 24);
            ctx.lineTo(bx + 6, y - 14);
            ctx.fill();
        }

        // Boar head & snout
        ctx.fillStyle = '#795548';
        ctx.beginPath();
        safeEllipse(ctx, cx - 18, y - 4, 16, 14, -0.2, 0, Math.PI * 2);
        ctx.fill();

        // Snout
        ctx.fillStyle = '#d7ccc8';
        ctx.beginPath();
        safeEllipse(ctx, cx - 30, y - 2, 7, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3e2723';
        ctx.fillRect(cx - 32, y - 4, 3, 4);
        ctx.fillRect(cx - 32, y, 3, 4);

        // Fierce red eye
        ctx.fillStyle = '#d50000';
        ctx.beginPath();
        ctx.arc(cx - 16, y - 8, 3.5, 0, Math.PI * 2);
        ctx.fill();

        // Sharp upward-curving ivory tusks
        ctx.fillStyle = '#fff9c4';
        ctx.beginPath();
        ctx.moveTo(cx - 27, y + 5);
        ctx.quadraticCurveTo(cx - 32, y - 10, cx - 35, y - 12);
        ctx.quadraticCurveTo(cx - 26, y - 4, cx - 23, y + 5);
        ctx.fill();
    }

    // 3. Alpha Wolf (Plains Rare) - Sleek silver-gray dire wolf
    static drawAlphaWolf(ctx, cx, cy, animTick, isAlpha = false) {
        const bob = Math.sin(animTick * 0.14) * 2;
        const y = cy + 2 + bob;

        if (isAlpha) {
            // Crimson Boss Aura for Alpha Wolf
            ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
            ctx.beginPath();
            safeEllipse(ctx, cx, y + 2, 42, 28, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        // Tail
        ctx.fillStyle = isAlpha ? '#37474f' : '#78909c';
        ctx.beginPath();
        ctx.moveTo(cx + 26, y + 6);
        ctx.quadraticCurveTo(cx + 44, y + 14, cx + 46, y + 2);
        ctx.quadraticCurveTo(cx + 36, y + 2, cx + 24, y);
        ctx.fill();

        // Legs
        ctx.fillStyle = isAlpha ? '#263238' : '#455a64';
        ctx.fillRect(cx - 22, y + 16, 6, 20);
        ctx.fillRect(cx - 10, y + 18, 6, 18);
        ctx.fillRect(cx + 10, y + 18, 6, 18);
        ctx.fillRect(cx + 22, y + 16, 6, 20);

        // Muscular torso
        ctx.fillStyle = isAlpha ? '#37474f' : '#607d8b';
        ctx.beginPath();
        safeEllipse(ctx, cx + 4, y + 4, 26, 16, 0.1, 0, Math.PI * 2);
        ctx.fill();

        // Neck ruff
        ctx.fillStyle = isAlpha ? '#546e7a' : '#90a4ae';
        ctx.beginPath();
        safeEllipse(ctx, cx - 12, y - 2, 14, 18, -0.3, 0, Math.PI * 2);
        ctx.fill();

        // Wolf head
        ctx.fillStyle = isAlpha ? '#455a64' : '#78909c';
        ctx.beginPath();
        ctx.moveTo(cx - 16, y - 18);
        ctx.lineTo(cx - 34, y - 4);
        ctx.lineTo(cx - 18, y + 6);
        ctx.closePath();
        ctx.fill();

        // Pointed ears
        ctx.fillStyle = isAlpha ? '#263238' : '#455a64';
        ctx.beginPath();
        ctx.moveTo(cx - 12, y - 14);
        ctx.lineTo(cx - 14, y - 28);
        ctx.lineTo(cx - 6, y - 14);
        ctx.fill();

        // Predatory glowing eye (crimson for Alpha Wolf, amber for Wolf)
        ctx.fillStyle = isAlpha ? '#ef4444' : '#ffb300';
        ctx.beginPath();
        ctx.arc(cx - 20, y - 6, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#000000';
        ctx.fillRect(cx - 21, y - 8, 1.5, 4);

        // Snarl jaw & fangs
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(cx - 27, y);
        ctx.lineTo(cx - 25, y + 4);
        ctx.lineTo(cx - 23, y);
        ctx.fill();
    }

    static drawTreasureGoblin(ctx, cx, cy, animTick) {
        const bob = Math.sin(animTick * 0.18) * 2.5;
        const y = cy + 6 + bob;

        // Golden aura
        ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
        ctx.beginPath();
        safeEllipse(ctx, cx, y, 38, 30, 0, 0, Math.PI * 2);
        ctx.fill();

        // Giant overflowing Treasure Sack on back
        ctx.fillStyle = '#b45309';
        ctx.beginPath();
        safeEllipse(ctx, cx + 14, y - 2, 18, 22, 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(cx + 16, y - 18, 4, 0, Math.PI * 2);
        ctx.arc(cx + 22, y - 14, 3.5, 0, Math.PI * 2);
        ctx.arc(cx + 10, y - 15, 3.5, 0, Math.PI * 2);
        ctx.fill();

        // Reuse goblin body shifted slightly left
        MonsterSpriteRenderer.drawForestGoblin(ctx, cx - 6, cy, animTick);
    }

    // 4. Forest Goblin (Forest Common) - Crafty green goblin with cleaver
    static drawForestGoblin(ctx, cx, cy, animTick) {
        const bob = Math.sin(animTick * 0.15) * 2;
        const y = cy + 6 + bob;

        // Legs
        ctx.fillStyle = '#558b2f';
        ctx.fillRect(cx - 14, y + 20, 7, 16);
        ctx.fillRect(cx + 6, y + 20, 7, 16);

        // Body & leather vest
        ctx.fillStyle = '#689f38';
        ctx.beginPath();
        safeEllipse(ctx, cx - 2, y + 8, 16, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4e342e';
        ctx.fillRect(cx - 14, y - 4, 24, 18);

        // Goblin head
        ctx.fillStyle = '#7cb342';
        ctx.beginPath();
        ctx.arc(cx - 2, y - 12, 16, 0, Math.PI * 2);
        ctx.fill();

        // Pointed goblin ears
        ctx.fillStyle = '#689f38';
        ctx.beginPath();
        ctx.moveTo(cx - 14, y - 10);
        ctx.lineTo(cx - 36, y - 14);
        ctx.lineTo(cx - 14, y - 4);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx + 10, y - 10);
        ctx.lineTo(cx + 32, y - 14);
        ctx.lineTo(cx + 10, y - 4);
        ctx.fill();

        // Earring
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx - 28, y - 12, 3, 0, Math.PI * 2);
        ctx.stroke();

        // Wicked yellow eyes & smile
        ctx.fillStyle = '#ffeb3b';
        ctx.fillRect(cx - 10, y - 16, 5, 4);
        ctx.fillRect(cx + 2, y - 16, 5, 4);
        ctx.fillStyle = '#000000';
        ctx.fillRect(cx - 8, y - 15, 2, 2);
        ctx.fillRect(cx + 4, y - 15, 2, 2);

        // Crooked mouth with fangs
        ctx.fillStyle = '#b71c1c';
        ctx.fillRect(cx - 8, y - 6, 12, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 6, y - 7, 2, 3);
        ctx.fillRect(cx + 2, y - 7, 2, 3);

        // Arm with iron cleaver
        ctx.fillStyle = '#689f38';
        ctx.fillRect(cx + 12, y + 2, 12, 6);
        ctx.fillStyle = '#b0bec5';
        ctx.fillRect(cx + 22, y - 16, 8, 22);
        ctx.fillStyle = '#37474f';
        ctx.fillRect(cx + 20, y + 2, 4, 8);
    }

    // 4b. Skeleton Warrior (Forest Tier 1) - Undead skeletal soldier with skull, ribcage, buckler & notched sword
    static drawSkeleton(ctx, cx, cy, animTick) {
        const bob = Math.sin(animTick * 0.14) * 2;
        const y = cy + 4 + bob;

        // Skeletal femur & tibia leg bones
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cx - 8, y + 14);
        ctx.lineTo(cx - 10, y + 26);
        ctx.lineTo(cx - 12, y + 38);
        ctx.moveTo(cx + 8, y + 14);
        ctx.lineTo(cx + 10, y + 26);
        ctx.lineTo(cx + 12, y + 38);
        ctx.stroke();

        // Bone knee & foot joints
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(cx - 10, y + 26, 3, 0, Math.PI * 2);
        ctx.arc(cx + 10, y + 26, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(cx - 16, y + 36, 7, 3);
        ctx.fillRect(cx + 9, y + 36, 7, 3);

        // Pelvis bone
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        safeEllipse(ctx, cx, y + 13, 11, 5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Dark hollow chest cavity behind ribs
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        safeEllipse(ctx, cx, y - 1, 12, 13, 0, 0, Math.PI * 2);
        ctx.fill();

        // Spine & horizontal ribcage bars
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(cx - 2, y - 14, 4, 26);
        for (let ry = y - 10; ry <= y + 4; ry += 5) {
            const rw = ry === y + 4 ? 18 : 24;
            ctx.beginPath();
            safeRoundRect(ctx, cx - rw / 2, ry, rw, 3, 1.5);
            ctx.fill();
        }

        // Bony arms
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(cx - 12, y - 10);
        ctx.lineTo(cx - 24, y + 2);
        ctx.moveTo(cx + 12, y - 10);
        ctx.lineTo(cx + 24, y + 2);
        ctx.stroke();

        // Cranium & skull jaw
        ctx.fillStyle = '#f1f5f9';
        ctx.beginPath();
        ctx.arc(cx, y - 24, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(cx - 7, y - 15, 14, 7);

        // Skull teeth striations
        ctx.fillStyle = '#334155';
        for (let tx = cx - 5; tx <= cx + 5; tx += 3) {
            ctx.fillRect(tx, y - 13, 1.5, 4);
        }

        // Dark hollow eye sockets with eerie crimson pinpricks
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(cx - 5, y - 24, 4, 0, Math.PI * 2);
        ctx.arc(cx + 5, y - 24, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 5;
        ctx.beginPath();
        ctx.arc(cx - 5, y - 24, 1.6, 0, Math.PI * 2);
        ctx.arc(cx + 5, y - 24, 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Nasal cavity triangle
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.moveTo(cx, y - 21);
        ctx.lineTo(cx - 2, y - 17);
        ctx.lineTo(cx + 2, y - 17);
        ctx.closePath();
        ctx.fill();

        // Battered wooden & iron buckler shield (left hand)
        ctx.fillStyle = '#78350f';
        ctx.beginPath();
        ctx.arc(cx - 26, y + 4, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(cx - 26, y + 4, 3.5, 0, Math.PI * 2);
        ctx.fill();

        // Notched ancient broadsword (right hand)
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(cx + 23, y + 2);
        ctx.lineTo(cx + 34, y - 26);
        ctx.lineTo(cx + 39, y - 24);
        ctx.lineTo(cx + 28, y + 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#475569';
        ctx.fillRect(cx + 20, y, 10, 3);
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

    // 7. Sand Scorpion (Desert Common) - Golden chitin scorpion with venom tail
    static drawSandScorpion(ctx, cx, cy, animTick) {
        const stingWobble = Math.sin(animTick * 0.18) * 3;
        const y = cy + 10;

        // Legs
        ctx.strokeStyle = '#b26a00';
        ctx.lineWidth = 2.5;
        for (let i = -1; i <= 1; i++) {
            ctx.beginPath();
            ctx.moveTo(cx - 16, y + (i * 8));
            ctx.lineTo(cx - 32, y + (i * 10) + 4);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx + 16, y + (i * 8));
            ctx.lineTo(cx + 32, y + (i * 10) + 4);
            ctx.stroke();
        }

        // Armored segmented carapace
        ctx.fillStyle = '#ff9800';
        ctx.beginPath();
        safeEllipse(ctx, cx, y, 20, 14, 0, 0, Math.PI * 2);
        ctx.fill();

        // Pincer claws
        ctx.fillStyle = '#f57c00';
        ctx.beginPath();
        safeEllipse(ctx, cx - 26, y - 12, 10, 6, -0.6, 0, Math.PI * 2);
        safeEllipse(ctx, cx + 26, y - 12, 10, 6, 0.6, 0, Math.PI * 2);
        ctx.fill();

        // Claws tips
        ctx.fillStyle = '#e65100';
        ctx.fillRect(cx - 34, y - 18, 5, 8);
        ctx.fillRect(cx + 29, y - 18, 5, 8);

        // Arched segmented tail
        ctx.strokeStyle = '#f57c00';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(cx, y - 6);
        ctx.quadraticCurveTo(cx + 18, y - 30, cx + 8 + stingWobble, y - 44);
        ctx.stroke();

        // Venomous curved stinger
        ctx.fillStyle = '#b71c1c';
        ctx.beginPath();
        ctx.moveTo(cx + 8 + stingWobble, y - 44);
        ctx.lineTo(cx - 4 + stingWobble, y - 46);
        ctx.lineTo(cx + 6 + stingWobble, y - 50);
        ctx.closePath();
        ctx.fill();

        // Dripping green venom droplet
        ctx.fillStyle = '#00e676';
        ctx.shadowColor = '#00e676';
        ctx.shadowBlur = 4;
        ctx.beginPath();
        ctx.arc(cx - 6 + stingWobble, y - 43, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    }

    // 8. Dune Raider (Desert Uncommon) - Masked desert bandit with dual scimitars
    static drawDuneRaider(ctx, cx, cy, animTick) {
        const bob = Math.sin(animTick * 0.14) * 2;
        const y = cy + 4 + bob;

        // Desert robe legs
        ctx.fillStyle = '#c79a5b';
        ctx.fillRect(cx - 12, y + 20, 8, 16);
        ctx.fillRect(cx + 4, y + 20, 8, 16);

        // Body with crossed baldric straps
        ctx.fillStyle = '#d7ccc8';
        ctx.beginPath();
        safeRoundRect(ctx, cx - 16, y - 2, 32, 26, 6);
        ctx.fill();
        ctx.fillStyle = '#8d6e63';
        ctx.fillRect(cx - 16, y + 10, 32, 5); // sash

        // Head with crimson turban & face wrap
        ctx.fillStyle = '#c62828';
        ctx.beginPath();
        ctx.arc(cx, y - 16, 16, 0, Math.PI * 2);
        ctx.fill();

        // Turban fold
        ctx.fillStyle = '#e53935';
        ctx.fillRect(cx - 16, y - 24, 32, 8);

        // Face wrap slit
        ctx.fillStyle = '#ffcc80'; // skin slit
        ctx.fillRect(cx - 12, y - 16, 24, 8);
        ctx.fillStyle = '#3e2723'; // face mask lower
        ctx.fillRect(cx - 14, y - 10, 28, 12);

        // Intense eyes
        ctx.fillStyle = '#212121';
        ctx.fillRect(cx - 8, y - 14, 4, 3);
        ctx.fillRect(cx + 4, y - 14, 4, 3);

        // Dual steel scimitars
        ctx.fillStyle = '#cfd8dc';
        ctx.beginPath();
        // Left blade
        ctx.moveTo(cx - 16, y + 6);
        ctx.quadraticCurveTo(cx - 36, y - 10, cx - 26, y - 26);
        ctx.quadraticCurveTo(cx - 24, y - 12, cx - 14, y + 2);
        ctx.fill();
        // Right blade
        ctx.moveTo(cx + 16, y + 6);
        ctx.quadraticCurveTo(cx + 36, y - 10, cx + 26, y - 26);
        ctx.quadraticCurveTo(cx + 24, y - 12, cx + 14, y + 2);
        ctx.fill();
    }

    // 9. Mummy Champion (Desert Rare) - Ancient embalmed pharaoh with bandaged arms & golden khopesh
    static drawMummyChampion(ctx, cx, cy, animTick) {
        const floatBob = Math.sin(animTick * 0.12) * 2;
        const y = cy + 2 + floatBob;

        // Bandaged legs
        ctx.fillStyle = '#d7ccc8';
        ctx.fillRect(cx - 14, y + 18, 9, 20);
        ctx.fillRect(cx + 5, y + 18, 9, 20);

        // Bandaged Left Arm (outstretched with dangling linen strips) & Right Arm (wielding khopesh)
        ctx.fillStyle = '#d7ccc8';
        // Left shoulder, upper arm & forearm reaching out
        ctx.beginPath();
        safeRoundRect(ctx, cx - 34, y - 5, 20, 8, 4);
        ctx.fill();
        // Left bandaged hand
        ctx.fillStyle = '#efebe9';
        ctx.beginPath();
        ctx.arc(cx - 34, y - 1, 4.5, 0, Math.PI * 2);
        ctx.fill();
        // Dangling loose linen bandage strips from left arm
        ctx.strokeStyle = '#d7ccc8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cx - 26, y + 3);
        ctx.quadraticCurveTo(cx - 28, y + 13, cx - 24, y + 20);
        ctx.moveTo(cx - 33, y + 3);
        ctx.quadraticCurveTo(cx - 35, y + 10, cx - 32, y + 16);
        ctx.stroke();

        // Right arm extending to grip the golden khopesh
        ctx.fillStyle = '#d7ccc8';
        ctx.beginPath();
        safeRoundRect(ctx, cx + 14, y - 5, 16, 8, 4);
        ctx.fill();
        ctx.fillStyle = '#efebe9';
        ctx.beginPath();
        ctx.arc(cx + 28, y - 1, 4.5, 0, Math.PI * 2);
        ctx.fill();

        // Arm bandage wrap lines
        ctx.strokeStyle = '#a1887f';
        ctx.lineWidth = 1.5;
        for (const ax of [cx - 30, cx - 25, cx - 20, cx + 18, cx + 23]) {
            ctx.beginPath();
            ctx.moveTo(ax, y - 5);
            ctx.lineTo(ax + 1, y + 3);
            ctx.stroke();
        }

        // Bandaged torso
        ctx.fillStyle = '#efebe9';
        ctx.beginPath();
        safeRoundRect(ctx, cx - 16, y - 6, 32, 28, 6);
        ctx.fill();

        // Tattered bandage lines across torso & legs
        ctx.strokeStyle = '#bcaaa4';
        ctx.lineWidth = 1.5;
        for (let by = y - 4; by <= y + 18; by += 5) {
            ctx.beginPath();
            ctx.moveTo(cx - 16, by);
            ctx.lineTo(cx + 16, by + 2);
            ctx.stroke();
        }

        // Royal pharaoh nemes collar (Turquoise & Gold)
        ctx.fillStyle = '#00acc1';
        ctx.fillRect(cx - 18, y - 12, 36, 8);
        ctx.fillStyle = '#ffd700';
        ctx.fillRect(cx - 14, y - 12, 6, 8);
        ctx.fillRect(cx + 8, y - 12, 6, 8);

        // Bandaged head
        ctx.fillStyle = '#d7ccc8';
        ctx.beginPath();
        ctx.arc(cx, y - 20, 15, 0, Math.PI * 2);
        ctx.fill();
        // Head bandage wraps
        ctx.strokeStyle = '#bcaaa4';
        ctx.beginPath();
        ctx.moveTo(cx - 14, y - 26);
        ctx.lineTo(cx + 14, y - 24);
        ctx.moveTo(cx - 13, y - 14);
        ctx.lineTo(cx + 13, y - 16);
        ctx.stroke();

        // Eerie glowing cyan spirit eyes
        ctx.fillStyle = '#00e5ff';
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 8;
        ctx.fillRect(cx - 8, y - 22, 5, 4);
        ctx.fillRect(cx + 3, y - 22, 5, 4);
        ctx.shadowBlur = 0;

        // Golden khopesh sword held in right hand
        ctx.fillStyle = '#78350f';
        ctx.fillRect(cx + 26, y - 6, 4, 10);
        ctx.fillStyle = '#ffd700';
        ctx.beginPath();
        ctx.moveTo(cx + 26, y - 6);
        ctx.lineTo(cx + 32, y - 16);
        ctx.quadraticCurveTo(cx + 42, y - 28, cx + 28, y - 36);
        ctx.quadraticCurveTo(cx + 35, y - 25, cx + 27, y - 14);
        ctx.closePath();
        ctx.fill();
    }

    // 10. Hill Harpy (Hills Common) - Avian harpy with plum plumage wings
    static drawHillHarpy(ctx, cx, cy, animTick) {
        const wingFlap = Math.sin(animTick * 0.2) * 6;
        const y = cy + 4;

        // Rock perch
        ctx.fillStyle = '#546e7a';
        ctx.beginPath();
        safeEllipse(ctx, cx, y + 36, 26, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        // Talons
        ctx.fillStyle = '#ffa000';
        ctx.fillRect(cx - 10, y + 26, 6, 12);
        ctx.fillRect(cx + 4, y + 26, 6, 12);

        // Plumage wings spread wide
        ctx.fillStyle = '#6a1b9a';
        ctx.beginPath();
        // Left wing
        ctx.moveTo(cx - 8, y + 4);
        ctx.quadraticCurveTo(cx - 40, y - 14 + wingFlap, cx - 48, y - 32 + wingFlap);
        ctx.quadraticCurveTo(cx - 32, y - 8, cx - 8, y + 16);
        ctx.fill();
        // Right wing
        ctx.moveTo(cx + 8, y + 4);
        ctx.quadraticCurveTo(cx + 40, y - 14 - wingFlap, cx + 48, y - 32 - wingFlap);
        ctx.quadraticCurveTo(cx + 32, y - 8, cx + 8, y + 16);
        ctx.fill();

        // Feathered torso
        ctx.fillStyle = '#8e24aa';
        ctx.beginPath();
        safeEllipse(ctx, cx, y + 8, 14, 20, 0, 0, Math.PI * 2);
        ctx.fill();

        // Harpy head & wild plumage hair
        ctx.fillStyle = '#ba68c8';
        ctx.beginPath();
        ctx.arc(cx, y - 14, 14, 0, Math.PI * 2);
        ctx.fill();

        // Piercing raptor eyes
        ctx.fillStyle = '#ffd600';
        ctx.beginPath();
        ctx.arc(cx - 6, y - 15, 3.5, 0, Math.PI * 2);
        ctx.arc(cx + 6, y - 15, 3.5, 0, Math.PI * 2);
        ctx.fill();

        // Sharp hooked beak
        ctx.fillStyle = '#ffa000';
        ctx.beginPath();
        ctx.moveTo(cx - 4, y - 10);
        ctx.lineTo(cx, y - 2);
        ctx.lineTo(cx + 4, y - 10);
        ctx.fill();
    }

    // 11. Stone Golem (Hills Uncommon) - Megalith boulder titan with cyan runes
    static drawStoneGolem(ctx, cx, cy, animTick) {
        const pulse = Math.sin(animTick * 0.12) * 2;
        const y = cy + 6;

        // Heavy stone legs
        ctx.fillStyle = '#455a64';
        ctx.fillRect(cx - 24, y + 16, 16, 20);
        ctx.fillRect(cx + 8, y + 16, 16, 20);

        // Colossal boulder torso
        ctx.fillStyle = '#607d8b';
        ctx.beginPath();
        safeRoundRect(ctx, cx - 28, y - 16, 56, 36, 10);
        ctx.fill();

        // Stone boulder fists
        ctx.fillStyle = '#546e7a';
        ctx.beginPath();
        ctx.arc(cx - 36, y + 8, 14, 0, Math.PI * 2);
        ctx.arc(cx + 36, y + 8, 14, 0, Math.PI * 2);
        ctx.fill();

        // Heavy stone head
        ctx.fillStyle = '#78909c';
        ctx.beginPath();
        safeRoundRect(ctx, cx - 16, y - 34, 32, 22, 6);
        ctx.fill();

        // Glowing cyan ancient runes
        ctx.strokeStyle = '#00e5ff';
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 8 + pulse;
        ctx.lineWidth = 2.5;

        // Chest rune
        ctx.beginPath();
        ctx.moveTo(cx - 10, y - 8);
        ctx.lineTo(cx, y + 6);
        ctx.lineTo(cx + 10, y - 8);
        ctx.moveTo(cx, y - 10);
        ctx.lineTo(cx, y + 12);
        ctx.stroke();

        // Glowing rune eyes
        ctx.fillStyle = '#00e5ff';
        ctx.fillRect(cx - 10, y - 26, 7, 4);
        ctx.fillRect(cx + 3, y - 26, 7, 4);
        ctx.shadowBlur = 0;
    }

    // 12. Hill Giant (Hills Rare) - Muscular mountain giant with spiked warclub
    static drawHillGiant(ctx, cx, cy, animTick) {
        const bob = Math.sin(animTick * 0.1) * 2;
        const y = cy + 2 + bob;

        // Thick legs
        ctx.fillStyle = '#5d4037';
        ctx.fillRect(cx - 20, y + 20, 14, 20);
        ctx.fillRect(cx + 6, y + 20, 14, 20);

        // Massive muscular torso
        ctx.fillStyle = '#bcaaa4';
        ctx.beginPath();
        safeRoundRect(ctx, cx - 26, y - 14, 52, 38, 12);
        ctx.fill();

        // Fur pelt sash
        ctx.fillStyle = '#4e342e';
        ctx.beginPath();
        ctx.moveTo(cx - 26, y - 14);
        ctx.lineTo(cx + 20, y + 18);
        ctx.lineTo(cx + 6, y + 24);
        ctx.lineTo(cx - 26, y - 2);
        ctx.fill();

        // Massive giant head & wild beard
        ctx.fillStyle = '#d7ccc8';
        ctx.beginPath();
        ctx.arc(cx - 4, y - 26, 18, 0, Math.PI * 2);
        ctx.fill();

        // Brown bushy beard
        ctx.fillStyle = '#5d4037';
        ctx.beginPath();
        ctx.moveTo(cx - 18, y - 24);
        ctx.lineTo(cx - 4, y - 6);
        ctx.lineTo(cx + 10, y - 24);
        ctx.fill();

        // Fierce brow & eyes
        ctx.fillStyle = '#212121';
        ctx.fillRect(cx - 12, y - 28, 6, 4);
        ctx.fillRect(cx + 2, y - 28, 6, 4);

        // Spiked warclub in hand
        ctx.fillStyle = '#3e2723';
        ctx.beginPath();
        ctx.moveTo(cx + 22, y + 12);
        ctx.lineTo(cx + 42, y - 36);
        ctx.lineTo(cx + 34, y - 38);
        ctx.lineTo(cx + 18, y + 10);
        ctx.fill();

        // Spikes on club
        ctx.fillStyle = '#cfd8dc';
        ctx.fillRect(cx + 40, y - 34, 6, 4);
        ctx.fillRect(cx + 32, y - 28, 6, 4);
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

    // 15. Infernal Behemoth (Mountains Tier 3) - Colossal quadrupedal horned apex beast with massive clawed limbs, dorsal spikes & tusks
    static drawInfernalBehemoth(ctx, cx, cy, animTick) {
        const stomp = Math.sin(animTick * 0.14) * 2;
        const y = cy + 4 + stomp;

        // Spiked beast tail behind hindquarters
        ctx.strokeStyle = '#450a0a';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(cx + 24, y + 6);
        ctx.quadraticCurveTo(cx + 42, y + 2, cx + 48, y - 10);
        ctx.stroke();

        // Jagged dorsal spine armor plates erupting along the hunched back
        ctx.fillStyle = '#d6d3d1';
        for (let i = 0; i < 5; i++) {
            const sx = cx - 12 + (i * 8);
            const sy = y - 18 + Math.abs(i - 1.5) * 2.5;
            ctx.beginPath();
            ctx.moveTo(sx - 4, sy + 4);
            ctx.lineTo(sx + 2, sy - 10);
            ctx.lineTo(sx + 6, sy + 5);
            ctx.closePath();
            ctx.fill();
        }

        // Hind legs (thick muscular rear beast legs)
        ctx.fillStyle = '#450a0a';
        ctx.beginPath();
        safeRoundRect(ctx, cx + 10, y + 10, 12, 24, 5);
        safeRoundRect(ctx, cx + 22, y + 8, 12, 26, 5);
        ctx.fill();

        // Colossal hunched muscular beast torso & shoulder hump
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        safeEllipse(ctx, cx + 4, y + 2, 28, 20, -0.1, 0, Math.PI * 2);
        ctx.fill();
        // Massive armored shoulder hump
        ctx.fillStyle = '#991b1b';
        ctx.beginPath();
        safeEllipse(ctx, cx - 6, y - 4, 20, 16, 0, 0, Math.PI * 2);
        ctx.fill();

        // Glowing magma veins across shoulder armor
        ctx.strokeStyle = '#f97316';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 6;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 8, y - 14);
        ctx.lineTo(cx - 2, y - 2);
        ctx.lineTo(cx - 10, y + 8);
        ctx.moveTo(cx + 8, y - 10);
        ctx.lineTo(cx + 14, y + 4);
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Massive Gorilla/Behemoth Forelimbs planted in front with huge ivory claws
        ctx.fillStyle = '#5c1111';
        ctx.beginPath();
        safeRoundRect(ctx, cx - 32, y + 2, 13, 32, 6);
        safeRoundRect(ctx, cx - 14, y + 4, 13, 30, 6);
        ctx.fill();
        // Ivory rending claws on front & rear paws
        ctx.fillStyle = '#fef3c7';
        for (const px of [cx - 31, cx - 27, cx - 23, cx - 13, cx - 9, cx - 5, cx + 12, cx + 24]) {
            ctx.beginPath();
            ctx.moveTo(px, y + 32);
            ctx.lineTo(px - 2, y + 38);
            ctx.lineTo(px + 2, y + 33);
            ctx.fill();
        }

        // Brutal armored Behemoth head set low & forward on the shoulders
        const hx = cx - 20;
        const hy = y - 6;
        ctx.fillStyle = '#450a0a';
        ctx.beginPath();
        safeRoundRect(ctx, hx - 16, hy - 14, 30, 22, 7);
        ctx.fill();

        // Massive forward-sweeping Behemoth bull horns
        ctx.fillStyle = '#e7e5e4';
        ctx.beginPath();
        // Left horn curving out and forward
        ctx.moveTo(hx - 10, hy - 12);
        ctx.quadraticCurveTo(hx - 32, hy - 26, hx - 24, hy - 4);
        ctx.quadraticCurveTo(hx - 22, hy - 16, hx - 6, hy - 6);
        ctx.closePath();
        // Right horn curving up and out
        ctx.moveTo(hx + 8, hy - 12);
        ctx.quadraticCurveTo(hx + 28, hy - 28, hx + 24, hy - 6);
        ctx.quadraticCurveTo(hx + 18, hy - 18, hx + 4, hy - 6);
        ctx.closePath();
        ctx.fill();

        // Heavy jutting lower jaw & giant upward-curving ivory tusks
        ctx.fillStyle = '#290707';
        ctx.beginPath();
        safeRoundRect(ctx, hx - 18, hy + 2, 28, 11, 4);
        ctx.fill();

        // Giant lower tusks
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.moveTo(hx - 15, hy + 8);
        ctx.lineTo(hx - 20, hy - 6);
        ctx.lineTo(hx - 10, hy + 5);
        ctx.closePath();
        ctx.moveTo(hx + 3, hy + 8);
        ctx.lineTo(hx + 8, hy - 6);
        ctx.lineTo(hx - 2, hy + 5);
        ctx.closePath();
        ctx.fill();

        // Row of snarling teeth between tusks
        for (let tx = hx - 9; tx <= hx; tx += 3) {
            ctx.fillRect(tx, hy + 2, 2, 3.5);
        }

        // Furious glowing amber-crimson eyes beneath scowling brow ridge
        ctx.fillStyle = '#facc15';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 6;
        ctx.fillRect(hx - 11, hy - 7, 5, 3.5);
        ctx.fillRect(hx - 1, hy - 7, 5, 3.5);
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#1c0404';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(hx - 13, hy - 10);
        ctx.lineTo(hx - 5, hy - 7);
        ctx.moveTo(hx + 6, hy - 10);
        ctx.lineTo(hx - 2, hy - 7);
        ctx.stroke();
    }

    // 15b. Fire Beatle (Desert Tier 3) - Scarab beetle with glowing magma elytra & horned mandibles
    static drawFireBeatle(ctx, cx, cy, animTick) {
        const scurry = Math.sin(animTick * 0.2) * 2.5;
        const y = cy + 6;

        // 6 Chitin legs
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 3;
        for (let i = -1; i <= 1; i++) {
            const dy = i * 11;
            ctx.beginPath();
            ctx.moveTo(cx - 16, y + dy);
            ctx.lineTo(cx - 34, y + dy + (i % 2 === 0 ? scurry : -scurry));
            ctx.moveTo(cx + 16, y + dy);
            ctx.lineTo(cx + 34, y + dy - (i % 2 === 0 ? scurry : -scurry));
            ctx.stroke();
        }

        // Fiery oval elytra shell
        ctx.fillStyle = '#ea580c';
        ctx.beginPath();
        safeEllipse(ctx, cx, y + 4, 22, 24, 0, 0, Math.PI * 2);
        ctx.fill();

        // Center wing seam & glowing magma spots
        ctx.strokeStyle = '#431407';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, y - 16);
        ctx.lineTo(cx, y + 28);
        ctx.stroke();

        ctx.fillStyle = '#fde047';
        ctx.shadowColor = '#f97316';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(cx - 9, y + 2, 4, 0, Math.PI * 2);
        ctx.arc(cx + 9, y + 2, 4, 0, Math.PI * 2);
        ctx.arc(cx - 8, y + 14, 3, 0, Math.PI * 2);
        ctx.arc(cx + 8, y + 14, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Armored head & pincer horn mandibles
        ctx.fillStyle = '#9a3412';
        ctx.beginPath();
        safeEllipse(ctx, cx, y - 18, 15, 9, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(cx - 8, y - 24);
        ctx.quadraticCurveTo(cx - 16, y - 38, cx - 4, y - 40);
        ctx.moveTo(cx + 8, y - 24);
        ctx.quadraticCurveTo(cx + 16, y - 38, cx + 4, y - 40);
        ctx.stroke();
    }

    // 15c. Desert Djinn (Desert Tier 4 Special) - Floating azure genie with whirlwind tail & golden bracers
    static drawDesertDjinn(ctx, cx, cy, animTick) {
        const hover = Math.sin(animTick * 0.16) * 4;
        const swirl = Math.sin(animTick * 0.22) * 5;
        const y = cy + hover;

        // Whirling sand & arcane cyclone lower tail
        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.moveTo(cx - 14, y + 6);
        ctx.quadraticCurveTo(cx - 18 + swirl, y + 24, cx, y + 40);
        ctx.quadraticCurveTo(cx + 18 + swirl, y + 24, cx + 14, y + 6);
        ctx.closePath();
        ctx.fill();

        // Muscular azure genie torso
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        safeRoundRect(ctx, cx - 20, y - 16, 40, 26, 10);
        ctx.fill();

        // Golden waist sash & shoulder pauldrons
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(cx - 16, y + 4, 32, 6);
        ctx.beginPath();
        ctx.arc(cx - 22, y - 10, 7, 0, Math.PI * 2);
        ctx.arc(cx + 22, y - 10, 7, 0, Math.PI * 2);
        ctx.fill();

        // Head, topknot & glowing white-gold eyes
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(cx, y - 26, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.moveTo(cx - 3, y - 38);
        ctx.lineTo(cx, y - 50);
        ctx.lineTo(cx + 5, y - 38);
        ctx.fill();

        ctx.fillStyle = '#fef08a';
        ctx.shadowColor = '#fef08a';
        ctx.shadowBlur = 8;
        ctx.fillRect(cx - 7, y - 28, 5, 3.5);
        ctx.fillRect(cx + 2, y - 28, 5, 3.5);
        ctx.shadowBlur = 0;
    }

    // 15d. Sand Worm (Desert Boss) - Colossal segmented desert leviathan with circular tooth-lined maw
    static drawSandWorm(ctx, cx, cy, animTick) {
        const sway = Math.sin(animTick * 0.14) * 4;
        const y = cy + 6;

        // Churning sand dune base
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        safeEllipse(ctx, cx, y + 32, 42, 10, 0, 0, Math.PI * 2);
        ctx.fill();

        // Segmented worm body rings curving upward
        const rings = [
            { ox: 12, oy: 20, rx: 24, ry: 13, col: '#a16207' },
            { ox: 6 + sway * 0.4, oy: 8, rx: 23, ry: 13, col: '#ca8a04' },
            { ox: sway * 0.8, oy: -6, rx: 22, ry: 13, col: '#a16207' },
            { ox: -4 + sway, oy: -20, rx: 21, ry: 14, col: '#ca8a04' }
        ];
        for (const r of rings) {
            ctx.fillStyle = r.col;
            ctx.beginPath();
            safeEllipse(ctx, cx + r.ox, y + r.oy, r.rx, r.ry, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        // Gaping circular tooth-ringed maw at top
        const mx = cx - 4 + sway;
        const my = y - 22;
        ctx.fillStyle = '#451a03';
        ctx.beginPath();
        ctx.arc(mx, my, 15, 0, Math.PI * 2);
        ctx.fill();

        // Radial teeth around the maw
        ctx.fillStyle = '#fef3c7';
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
            const tx1 = mx + Math.cos(a) * 14;
            const ty1 = my + Math.sin(a) * 14;
            const tx2 = mx + Math.cos(a) * 6;
            const ty2 = my + Math.sin(a) * 6;
            ctx.beginPath();
            ctx.arc((tx1 + tx2) / 2, (ty1 + ty2) / 2, 2.2, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // 15e. Hill Troll (Hills Tier 1) - Moss-skinned regenerating troll with tusks, long ears & boulder club
    static drawHillTroll(ctx, cx, cy, animTick) {
        const bob = Math.sin(animTick * 0.12) * 2;
        const y = cy + 4 + bob;

        // Legs
        ctx.fillStyle = '#3f6212';
        ctx.fillRect(cx - 18, y + 18, 11, 20);
        ctx.fillRect(cx + 7, y + 18, 11, 20);

        // Hunched mossy green torso
        ctx.fillStyle = '#65a30d';
        ctx.beginPath();
        safeRoundRect(ctx, cx - 22, y - 12, 44, 34, 10);
        ctx.fill();

        // Tattered hide loincloth & belt
        ctx.fillStyle = '#78350f';
        ctx.fillRect(cx - 20, y + 12, 40, 8);

        // Troll head, long ears & lower tusks
        ctx.fillStyle = '#84cc16';
        ctx.beginPath();
        ctx.arc(cx, y - 22, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(cx - 8, y - 16, 3, 6);
        ctx.fillRect(cx + 5, y - 16, 3, 6);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(cx - 7, y - 25, 4, 3.5);
        ctx.fillRect(cx + 3, y - 25, 4, 3.5);

        // Heavy stone club
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        safeRoundRect(ctx, cx + 22, y - 28, 12, 34, 5);
        ctx.fill();
    }

    // 15f. Elemental Spirit (Hills Tier 4 Special) - Swirling elemental vortex colored by elementType
    static drawElementalSpirit(ctx, cx, cy, animTick, mob) {
        const hover = Math.sin(animTick * 0.18) * 4;
        const y = cy + hover;
        const primary = (mob && mob.color) ? mob.color : '#06b6d4';

        // Outer elemental energy rings
        ctx.strokeStyle = primary;
        ctx.shadowColor = primary;
        ctx.shadowBlur = 12;
        ctx.lineWidth = 3;
        ctx.beginPath();
        safeEllipse(ctx, cx, y + 4, 32, 12, Math.sin(animTick * 0.1) * 0.3, 0, Math.PI * 2);
        ctx.stroke();

        // Vortex body
        ctx.fillStyle = primary;
        ctx.beginPath();
        ctx.moveTo(cx - 18, y - 14);
        ctx.lineTo(cx + 18, y - 14);
        ctx.lineTo(cx, y + 32);
        ctx.closePath();
        ctx.fill();

        // Elemental head & blazing core eyes
        ctx.beginPath();
        ctx.arc(cx, y - 24, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 7, y - 26, 5, 4);
        ctx.fillRect(cx + 2, y - 26, 5, 4);
        ctx.shadowBlur = 0;
    }

    // 15g. Cyclops (Hills Boss) - Towering one-eyed colossus with bronze horn & monolith maul
    static drawCyclopsBoss(ctx, cx, cy, animTick) {
        const bob = Math.sin(animTick * 0.11) * 2.5;
        const y = cy + 2 + bob;

        // Massive legs
        ctx.fillStyle = '#7c2d12';
        ctx.fillRect(cx - 22, y + 18, 15, 22);
        ctx.fillRect(cx + 7, y + 18, 15, 22);

        // Brawny crimson-tan torso
        ctx.fillStyle = '#b45309';
        ctx.beginPath();
        safeRoundRect(ctx, cx - 28, y - 16, 56, 38, 12);
        ctx.fill();

        // Cyclops head with single large blazing central eye & forehead horn
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.arc(cx, y - 26, 17, 0, Math.PI * 2);
        ctx.fill();

        // Horn above eye
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.moveTo(cx - 4, y - 40);
        ctx.lineTo(cx, y - 54);
        ctx.lineTo(cx + 4, y - 40);
        ctx.closePath();
        ctx.fill();

        // Single giant central Cyclops eye
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, y - 26, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(cx, y - 26, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.arc(cx, y - 26, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Monolith stone hammer
        ctx.fillStyle = '#78350f';
        ctx.fillRect(cx + 28, y - 34, 5, 62);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(cx + 18, y - 44, 24, 14);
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

    // 15i. Blue-Skinned Mountain Giant (Mountains Tier 2) - Towering frost-blue giant with braided white beard & two-handed glacier battleaxe
    static drawBlueGiant(ctx, cx, cy, animTick) {
        const bob = Math.sin(animTick * 0.1) * 2;
        const y = cy + 2 + bob;

        // Thick frost-booted legs
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(cx - 21, y + 18, 14, 21);
        ctx.fillRect(cx + 7, y + 18, 14, 21);
        // Mammoth-fur boot cuffs
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(cx - 22, y + 20, 16, 5);
        ctx.fillRect(cx + 6, y + 20, 16, 5);

        // Massive muscular Frost-Blue torso
        ctx.fillStyle = '#3b82f6';
        ctx.beginPath();
        safeRoundRect(ctx, cx - 27, y - 15, 54, 36, 12);
        ctx.fill();

        // Muscular blue chest definition & frost-blue arms
        ctx.fillStyle = '#60a5fa';
        ctx.beginPath();
        safeRoundRect(ctx, cx - 37, y - 10, 12, 26, 6);
        safeRoundRect(ctx, cx + 25, y - 10, 12, 26, 6);
        ctx.fill();
        // Iron wrist bracers
        ctx.fillStyle = '#475569';
        ctx.fillRect(cx - 37, y + 6, 12, 6);
        ctx.fillRect(cx + 25, y + 6, 12, 6);

        // Crossed mammoth-hide baldric strap & skull/iron waist belt
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.moveTo(cx - 26, y - 14);
        ctx.lineTo(cx + 22, y + 16);
        ctx.lineTo(cx + 12, y + 20);
        ctx.lineTo(cx - 26, y - 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(cx - 26, y + 14, 52, 7);
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(cx, y + 17.5, 5, 0, Math.PI * 2);
        ctx.fill();

        // Blue-skinned Giant head & braided white frost-beard
        ctx.fillStyle = '#60a5fa';
        ctx.beginPath();
        ctx.arc(cx, y - 26, 17, 0, Math.PI * 2);
        ctx.fill();

        // Thick braided white/icy beard with twin braids
        ctx.fillStyle = '#f1f5f9';
        ctx.beginPath();
        ctx.moveTo(cx - 15, y - 22);
        ctx.lineTo(cx - 10, y - 2);
        ctx.lineTo(cx, y - 8);
        ctx.lineTo(cx + 10, y - 2);
        ctx.lineTo(cx + 15, y - 22);
        ctx.closePath();
        ctx.fill();

        // Glowing ice-white eyes & heavy blue brow
        ctx.fillStyle = '#e0f2fe';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 6;
        ctx.fillRect(cx - 10, y - 29, 6, 3.5);
        ctx.fillRect(cx + 4, y - 29, 6, 3.5);
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#1d4ed8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cx - 12, y - 32);
        ctx.lineTo(cx - 3, y - 29);
        ctx.moveTo(cx + 12, y - 32);
        ctx.lineTo(cx + 3, y - 29);
        ctx.stroke();

        // Colossal Frost-Iron Great Battleaxe in right hand
        ctx.fillStyle = '#475569';
        ctx.fillRect(cx + 29, y - 40, 5, 68);
        ctx.fillStyle = '#93c5fd';
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx + 31, y - 34);
        ctx.quadraticCurveTo(cx + 54, y - 46, cx + 52, y - 16);
        ctx.quadraticCurveTo(cx + 42, y - 20, cx + 31, y - 22);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }

    // 15j. Titan Colossus (Mountains Tier 4 Special) - Godlike marble & golden-armored Astral Titan wielding a crackling golden Lightning Great-Spear
    static drawTitanColossus(ctx, cx, cy, animTick) {
        const floatY = Math.sin(animTick * 0.12) * 2.5;
        const pulse = Math.sin(animTick * 0.18) * 3;
        const y = cy + 2 + floatY;

        // Radiant golden divine halo ring behind shoulders
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, y - 14, 34 + pulse * 0.5, 0, Math.PI * 2);
        ctx.stroke();

        // Marble legs clad in ornate golden greaves
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(cx - 18, y + 16, 12, 22);
        ctx.fillRect(cx + 6, y + 16, 12, 22);
        ctx.fillStyle = '#d97706';
        ctx.fillRect(cx - 19, y + 22, 14, 16);
        ctx.fillRect(cx + 5, y + 22, 14, 16);

        // Sculpted Marble-White & Slate Godlike Torso
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        safeRoundRect(ctx, cx - 24, y - 16, 48, 34, 10);
        ctx.fill();

        // Ornate Golden Cuirass Trim, Tassets & Glowing Solar Core
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(cx - 22, y + 12, 44, 7);
        // Golden tasset plates
        ctx.beginPath();
        ctx.moveTo(cx - 18, y + 19);
        ctx.lineTo(cx - 8, y + 19);
        ctx.lineTo(cx - 13, y + 29);
        ctx.closePath();
        ctx.moveTo(cx + 8, y + 19);
        ctx.lineTo(cx + 18, y + 19);
        ctx.lineTo(cx + 13, y + 29);
        ctx.closePath();
        ctx.fill();

        // Blazing Solar Core on chest
        ctx.fillStyle = '#fef08a';
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(cx, y - 2, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Massive Winged Golden Shoulder Pauldrons
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(cx - 20, y - 16);
        ctx.lineTo(cx - 42, y - 24);
        ctx.lineTo(cx - 36, y - 4);
        ctx.closePath();
        ctx.moveTo(cx + 20, y - 16);
        ctx.lineTo(cx + 42, y - 24);
        ctx.lineTo(cx + 36, y - 4);
        ctx.closePath();
        ctx.fill();

        // Marble Head crowned with a Golden Corinthian/Sun-Crest War-Helm
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(cx, y - 27, 15, 0, Math.PI * 2);
        ctx.fill();

        // Golden Sun-Crest Helm & Cheekguards
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(cx, y - 29, 16, Math.PI, 0);
        ctx.fill();
        // Radiant sun-spires on helm crown
        for (const ang of [-0.6, -0.3, 0, 0.3, 0.6]) {
            const sx = cx + Math.sin(ang) * 14;
            const sy = y - 29 - Math.cos(ang) * 14;
            const tx = cx + Math.sin(ang) * 25;
            const ty = y - 29 - Math.cos(ang) * 25;
            ctx.beginPath();
            ctx.moveTo(sx - 2, sy);
            ctx.lineTo(tx, ty);
            ctx.lineTo(sx + 2, sy);
            ctx.closePath();
            ctx.fill();
        }

        // Blazing celestial eyes
        ctx.fillStyle = '#38bdf8';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 8;
        ctx.fillRect(cx - 8, y - 28, 5, 3.5);
        ctx.fillRect(cx + 3, y - 28, 5, 3.5);
        ctx.shadowBlur = 0;

        // Crackling Golden Thunderbolt Great-Spear in right hand
        ctx.strokeStyle = '#fef08a';
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(cx + 34, y - 48);
        ctx.lineTo(cx + 30, y - 22);
        ctx.lineTo(cx + 36, y - 16);
        ctx.lineTo(cx + 31, y + 12);
        ctx.lineTo(cx + 35, y + 18);
        ctx.lineTo(cx + 32, y + 38);
        ctx.stroke();
        ctx.shadowBlur = 0;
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

    static drawHero(ctx, player, width = 120, height = 120, animTick = 0, opts = null) {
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
