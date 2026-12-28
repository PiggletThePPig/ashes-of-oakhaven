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

        for (let dy = -half - 1; dy <= half + 1; dy++) {
            for (let dx = -half - 1; dx <= half + 1; dx++) {
                const wx = baseTileX + dx;
                const wy = baseTileY + dy;

                const screenX = Math.round((wx - camX + half) * TILE_SIZE);
                const screenY = Math.round((wy - camY + half) * TILE_SIZE);

                const tile = this.getTile(wx, wy);
                if (!tile) {
                    this.drawBorderTile(ctx, screenX, screenY);
                } else {
                    this.drawTile(ctx, tile, screenX, screenY, wx, wy, animTick);
                }
            }
        }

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

    drawTile(ctx, tile, x, y, wx, wy, animTick) {
        switch (tile.type) {
            case TILE_TYPES.GROUND:
                this.drawBiomeGroundTile(ctx, tile, x, y, wx, wy, animTick);
                break;
            case TILE_TYPES.ROAD:
                this.drawBiomeGroundTile(ctx, tile, x, y, wx, wy, animTick);
                this.drawRoadOverlay(ctx, tile, x, y, wx, wy);
                break;
            case TILE_TYPES.BRIDGE:
                this.drawWaterTile(ctx, tile, x, y, wx, wy, animTick);
                this.drawBridgeOverlay(ctx, tile, x, y);
                break;
            case TILE_TYPES.WATER:
                this.drawWaterTile(ctx, tile, x, y, wx, wy, animTick);
                break;
            case TILE_TYPES.TOWN:
                this.drawBiomeGroundTile(ctx, tile, x, y, wx, wy, animTick);
                this.drawRoadOverlay(ctx, tile, x, y, wx, wy);
                this.drawTownTile(ctx, tile, x, y, animTick);
                break;
            case TILE_TYPES.BOSS_LAIR:
                this.drawBiomeGroundTile(ctx, tile, x, y, wx, wy, animTick);
                this.drawBossLairTile(ctx, tile, x, y, animTick);
                break;
            case TILE_TYPES.SHRINE:
                this.drawBiomeGroundTile(ctx, tile, x, y, wx, wy, animTick);
                this.drawShrineTile(ctx, tile, x, y, animTick);
                break;
            case TILE_TYPES.OBSTACLE:
                this.drawBiomeGroundTile(ctx, tile, x, y, wx, wy, animTick);
                this.drawBiomeObstacle(ctx, tile, x, y, wx, wy);
                break;
            case TILE_TYPES.BORDER:
            default:
                this.drawBorderTile(ctx, x, y);
                break;
        }

        // Draw Corpse / Pile of Bodies overlay if any fallen characters lie at (wx, wy)
        if (this._hasAnyCorpses) {
            const corpses = this.getCorpsesAt(wx, wy);
            if (corpses && corpses.length > 0) {
                this.drawCorpseOverlay(ctx, x, y, corpses, animTick);
            }
        }

        ctx.strokeStyle = 'rgba(0, 0, 0, 0.06)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
    }

    // =========================================================================
    // 1. BIOME GROUND TILES (WITH 3 SHADE TEXTURES: LIGHT -> MEDIUM -> DARK)
    // =========================================================================
    drawBiomeGroundTile(ctx, tile, x, y, wx, wy, animTick) {
        const b = tile.biome || BIOMES.PLAINS;
        const sub = tile.subTerrain || 'standard';
        const shade = tile.shadeTier || (sub === 'rugged' ? SHADE_TIERS.DARK : (sub === 'lush' ? SHADE_TIERS.MEDIUM : SHADE_TIERS.LIGHT));
        const v = tile.variant || 0;

        if (b === BIOMES.PLAINS) {
            // Lightest (#4caf50) -> Slightly Darker (#43a047) -> Darkest (#558b2f)
            ctx.fillStyle = shade === SHADE_TIERS.MEDIUM ? '#43a047' : (shade === SHADE_TIERS.DARK ? '#558b2f' : '#4caf50');
            ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

            // Soft clover/meadow patch on medium shade
            if (shade === SHADE_TIERS.MEDIUM) {
                ctx.fillStyle = 'rgba(129, 199, 132, 0.28)';
                ctx.beginPath();
                safeEllipse(ctx, x + 32, y + 32, 22, 16, 0, 0, Math.PI * 2);
                ctx.fill();
            }

            // Grass blades
            ctx.fillStyle = '#2e7d32';
            ctx.fillRect(x + 10, y + 14, 3, 8);
            ctx.fillRect(x + 13, y + 12, 3, 10);
            ctx.fillRect(x + 44, y + 38, 3, 8);
            ctx.fillRect(x + 47, y + 36, 3, 10);

            if (v === 1) {
                // Golden dandelion
                ctx.fillStyle = '#fdd835';
                ctx.beginPath();
                ctx.arc(x + 24, y + 44, 3.5, 0, Math.PI * 2);
                ctx.fill();
            } else if (v === 2) {
                // Red poppy
                ctx.fillStyle = '#e53935';
                ctx.beginPath();
                ctx.arc(x + 38, y + 20, 3.5, 0, Math.PI * 2);
                ctx.fill();
            } else if (v === 3 && shade === SHADE_TIERS.MEDIUM) {
                // Sky bluebell
                ctx.fillStyle = '#29b6f6';
                ctx.beginPath();
                ctx.arc(x + 28, y + 26, 3, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (b === BIOMES.FOREST) {
            // Lightest (#2e7d32) -> Slightly Darker (#33691e) -> Darkest (#1b5e20)
            ctx.fillStyle = shade === SHADE_TIERS.MEDIUM ? '#33691e' : (shade === SHADE_TIERS.DARK ? '#1b5e20' : '#2e7d32');
            ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

            // Dappled canopy shadow
            ctx.fillStyle = 'rgba(10, 35, 15, 0.22)';
            ctx.beginPath();
            safeEllipse(ctx, x + 28, y + 34, 20, 14, 0, 0, Math.PI * 2);
            ctx.fill();

            // Ferns & fallen leaves
            ctx.fillStyle = '#4caf50';
            ctx.fillRect(x + 14, y + 18, 5, 3);
            ctx.fillRect(x + 16, y + 15, 3, 6);
            if (v === 1) {
                // Small red cap mushroom
                ctx.fillStyle = '#d7ccc8';
                ctx.fillRect(x + 45, y + 44, 3, 5);
                ctx.fillStyle = '#ef5350';
                ctx.beginPath();
                ctx.arc(x + 46.5, y + 44, 4.5, Math.PI, 0);
                ctx.fill();
            } else if (v === 2) {
                // Autumn leaf speck
                ctx.fillStyle = '#ff8f00';
                ctx.fillRect(x + 22, y + 46, 4, 3);
            }
        } else if (b === BIOMES.DESERT) {
            // Lightest (#f0c274) -> Slightly Darker (#dfa650) -> Darkest (#c28232)
            ctx.fillStyle = shade === SHADE_TIERS.MEDIUM ? '#dfa650' : (shade === SHADE_TIERS.DARK ? '#c28232' : '#f0c274');
            ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

            // Wind-blown sand ripple arcs
            ctx.strokeStyle = 'rgba(180, 115, 35, 0.38)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x + 8, y + 22);
            ctx.quadraticCurveTo(x + 32, y + 16, x + 54, y + 24);
            ctx.moveTo(x + 12, y + 46);
            ctx.quadraticCurveTo(x + 34, y + 40, x + 52, y + 48);
            ctx.stroke();

            if (v === 1) {
                // Desert scrub tuft
                ctx.fillStyle = '#8d6e63';
                ctx.fillRect(x + 42, y + 28, 6, 4);
            } else if (v === 2) {
                // Sun-bleached pebbles
                ctx.fillStyle = '#fff8e1';
                ctx.fillRect(x + 18, y + 34, 4, 3);
                ctx.fillRect(x + 24, y + 36, 3, 2);
            }
        } else if (b === BIOMES.HILLS) {
            // Lightest (#748c56) -> Slightly Darker (#5e7248) -> Darkest (#475442)
            ctx.fillStyle = shade === SHADE_TIERS.MEDIUM ? '#5e7248' : (shade === SHADE_TIERS.DARK ? '#475442' : '#748c56');
            ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

            // Stepped highland contour line
            ctx.strokeStyle = 'rgba(38, 50, 56, 0.35)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x + 6, y + 38);
            ctx.lineTo(x + 26, y + 32);
            ctx.lineTo(x + 56, y + 36);
            ctx.stroke();

            if (v === 1) {
                // Purple highland heather
                ctx.fillStyle = '#ab47bc';
                ctx.beginPath();
                ctx.arc(x + 20, y + 20, 3.5, 0, Math.PI * 2);
                ctx.arc(x + 25, y + 22, 3, 0, Math.PI * 2);
                ctx.fill();
            } else if (v === 2) {
                // Exposed slate stones
                ctx.fillStyle = '#78909c';
                ctx.fillRect(x + 40, y + 44, 7, 5);
            }
        } else if (b === BIOMES.MOUNTAINS) {
            // Lightest (#64748b) -> Slightly Darker (#475569) -> Darkest (#334155)
            ctx.fillStyle = shade === SHADE_TIERS.MEDIUM ? '#475569' : (shade === SHADE_TIERS.DARK ? '#334155' : '#64748b');
            ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

            // Cracked granite texture
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(x + 14, y + 16);
            ctx.lineTo(x + 28, y + 28);
            ctx.lineTo(x + 22, y + 44);
            ctx.stroke();

            // Snow drift patches at high elevation
            if (shade === SHADE_TIERS.LIGHT || v === 1) {
                ctx.fillStyle = 'rgba(241, 245, 249, 0.65)';
                ctx.beginPath();
                safeEllipse(ctx, x + 42, y + 22, 12, 7, -0.2, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    // =========================================================================
    // 2. WATER & STRAIGHT CONTINUOUS BRIDGES
    // =========================================================================
    drawWaterTile(ctx, tile, x, y, wx, wy, animTick) {
        // Deep river water
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

        // Animated water currents
        const shift = Math.sin((animTick * 0.08) + (wx * 0.7) + (wy * 0.7)) * 4;
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 12 + shift, y + 20);
        ctx.lineTo(x + 30 + shift, y + 20);
        ctx.moveTo(x + 28 - shift, y + 44);
        ctx.lineTo(x + 48 - shift, y + 44);
        ctx.stroke();

        // Shoreline bank edges where adjacent to non-water/non-bridge
        ctx.fillStyle = 'rgba(224, 242, 254, 0.45)';
        const nTile = this.getTile(wx, wy - 1);
        const sTile = this.getTile(wx, wy + 1);
        const wTile = this.getTile(wx - 1, wy);
        const eTile = this.getTile(wx + 1, wy);
        if (nTile && nTile.type !== TILE_TYPES.WATER && nTile.type !== TILE_TYPES.BRIDGE) ctx.fillRect(x, y, TILE_SIZE, 5);
        if (sTile && sTile.type !== TILE_TYPES.WATER && sTile.type !== TILE_TYPES.BRIDGE) ctx.fillRect(x, y + TILE_SIZE - 5, TILE_SIZE, 5);
        if (wTile && wTile.type !== TILE_TYPES.WATER && wTile.type !== TILE_TYPES.BRIDGE) ctx.fillRect(x, y, 5, TILE_SIZE);
        if (eTile && eTile.type !== TILE_TYPES.WATER && eTile.type !== TILE_TYPES.BRIDGE) ctx.fillRect(x + TILE_SIZE - 5, y, 5, TILE_SIZE);
    }

    drawBridgeOverlay(ctx, tile, x, y) {
        if (ctx.save) ctx.save();
        const isVert = tile.bridgeDir !== 'horizontal';

        if (isVert) {
            // Continuous North-South Timber & Stone Bridge
            ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
            ctx.fillRect(x + 10, y, 44, TILE_SIZE);

            // Bridge deck
            ctx.fillStyle = '#8d6e63';
            ctx.fillRect(x + 12, y, 40, TILE_SIZE);

            // Horizontal wooden planks across the vertical deck
            ctx.fillStyle = '#5d4037';
            for (let py = y + 4; py < y + TILE_SIZE; py += 10) {
                ctx.fillRect(x + 12, py, 40, 3);
            }

            // Left & right continuous stone/timber railings
            ctx.fillStyle = '#4e342e';
            ctx.fillRect(x + 10, y, 5, TILE_SIZE);
            ctx.fillRect(x + 49, y, 5, TILE_SIZE);
            ctx.fillStyle = '#d7ccc8';
            ctx.fillRect(x + 9, y + 14, 7, 6);
            ctx.fillRect(x + 48, y + 14, 7, 6);
            ctx.fillRect(x + 9, y + 44, 7, 6);
            ctx.fillRect(x + 48, y + 44, 7, 6);
        } else {
            // Continuous East-West Stone Arch Bridge
            ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
            ctx.fillRect(x, y + 10, TILE_SIZE, 44);

            // Bridge deck
            ctx.fillStyle = '#94a3b8';
            ctx.fillRect(x, y + 12, TILE_SIZE, 40);

            // Vertical stone joints across the horizontal deck
            ctx.fillStyle = '#475569';
            for (let px = x + 4; px < x + TILE_SIZE; px += 10) {
                ctx.fillRect(px, y + 12, 3, 40);
            }

            // Top & bottom continuous stone parapets
            ctx.fillStyle = '#334155';
            ctx.fillRect(x, y + 10, TILE_SIZE, 5);
            ctx.fillRect(x, y + 49, TILE_SIZE, 5);
            ctx.fillStyle = '#cbd5e1';
            ctx.fillRect(x + 14, y + 9, 6, 7);
            ctx.fillRect(x + 14, y + 48, 6, 7);
            ctx.fillRect(x + 44, y + 9, 6, 7);
            ctx.fillRect(x + 44, y + 48, 6, 7);
        }
        if (ctx.restore) ctx.restore();
    }

    // =========================================================================
    // 3. AUTO-CONNECTING 4-WAY ROADS
    // =========================================================================
    drawRoadOverlay(ctx, tile, x, y, wx, wy) {
        const mask = this.getRoadConnectionsMask(wx, wy);
        const b = tile.biome || BIOMES.PLAINS;

        // Biome-tinted road palette
        let borderColor = '#785a3c';
        let fillColor = '#c2a278';
        let pebbleColor = '#9c7e54';

        if (b === BIOMES.FOREST) {
            borderColor = '#5d4037';
            fillColor = '#a1887f';
            pebbleColor = '#795548';
        } else if (b === BIOMES.DESERT) {
            borderColor = '#b45309';
            fillColor = '#fcd34d';
            pebbleColor = '#d97706';
        } else if (b === BIOMES.HILLS) {
            borderColor = '#475569';
            fillColor = '#94a3b8';
            pebbleColor = '#64748b';
        } else if (b === BIOMES.MOUNTAINS) {
            borderColor = '#1e293b';
            fillColor = '#cbd5e1';
            pebbleColor = '#64748b';
        }

        const c = 32;
        const halfW = 14;   // Road width = 28px
        const curbW = 17;   // Outer curb width = 34px

        // Pass A: Outer Curb
        ctx.fillStyle = borderColor;
        ctx.beginPath();
        ctx.arc(x + c, y + c, curbW, 0, Math.PI * 2);
        ctx.fill();
        if (mask & 1) ctx.fillRect(x + c - curbW, y, curbW * 2, c);             // North
        if (mask & 2) ctx.fillRect(x + c, y + c - curbW, TILE_SIZE - c, curbW * 2); // East
        if (mask & 4) ctx.fillRect(x + c - curbW, y + c, curbW * 2, TILE_SIZE - c); // South
        if (mask & 8) ctx.fillRect(x, y + c - curbW, c, curbW * 2);             // West

        // Pass B: Inner Road Surface
        ctx.fillStyle = fillColor;
        ctx.beginPath();
        ctx.arc(x + c, y + c, halfW, 0, Math.PI * 2);
        ctx.fill();
        if (mask & 1) ctx.fillRect(x + c - halfW, y, halfW * 2, c);
        if (mask & 2) ctx.fillRect(x + c, y + c - halfW, TILE_SIZE - c, halfW * 2);
        if (mask & 4) ctx.fillRect(x + c - halfW, y + c, halfW * 2, TILE_SIZE - c);
        if (mask & 8) ctx.fillRect(x, y + c - halfW, c, halfW * 2);

        // Pass C: Cobblestone / Paver accents
        ctx.fillStyle = pebbleColor;
        ctx.fillRect(x + 27, y + 26, 5, 4);
        ctx.fillRect(x + 34, y + 33, 6, 4);
        if (mask & 1) ctx.fillRect(x + 29, y + 10, 5, 4);
        if (mask & 4) ctx.fillRect(x + 31, y + 48, 5, 4);
        if (mask & 2) ctx.fillRect(x + 48, y + 29, 4, 5);
        if (mask & 8) ctx.fillRect(x + 10, y + 31, 4, 5);
    }

    // =========================================================================
    // 4. BIOME OBSTACLES
    // =========================================================================
    drawBiomeObstacle(ctx, tile, x, y, wx, wy) {
        const b = tile.biome || BIOMES.PLAINS;
        if (ctx.save) ctx.save();

        // Ground shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
        ctx.beginPath();
        safeEllipse(ctx, x + 32, y + 52, 20, 7, 0, 0, Math.PI * 2);
        ctx.fill();

        if (b === BIOMES.PLAINS) {
            if ((wx + wy) % 2 === 0) {
                // Lush Meadow Berry Bush / Hedgerow Thicket
                ctx.fillStyle = '#1b5e20';
                ctx.beginPath();
                ctx.arc(x + 22, y + 36, 13, 0, Math.PI * 2);
                ctx.arc(x + 42, y + 37, 12, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = '#2e7d32';
                ctx.beginPath();
                ctx.arc(x + 32, y + 29, 15, 0, Math.PI * 2);
                ctx.arc(x + 24, y + 34, 11, 0, Math.PI * 2);
                ctx.arc(x + 40, y + 34, 11, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = '#43a047';
                ctx.beginPath();
                ctx.arc(x + 30, y + 25, 10, 0, Math.PI * 2);
                ctx.arc(x + 38, y + 30, 8, 0, Math.PI * 2);
                ctx.fill();

                // Wild berries / blossoms on the bush
                ctx.fillStyle = '#ef5350';
                ctx.beginPath();
                ctx.arc(x + 24, y + 28, 2.2, 0, Math.PI * 2);
                ctx.arc(x + 37, y + 24, 2.2, 0, Math.PI * 2);
                ctx.arc(x + 41, y + 35, 2.2, 0, Math.PI * 2);
                ctx.arc(x + 28, y + 37, 2.2, 0, Math.PI * 2);
                ctx.fill();
            } else {
                // Natural Wide Mossy Field Boulder Cluster (irregular multi-rock cluster, no cross)
                ctx.fillStyle = '#607d8b';
                ctx.beginPath();
                safeEllipse(ctx, x + 28, y + 38, 16, 12, 0, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = '#78909c';
                ctx.beginPath();
                safeEllipse(ctx, x + 26, y + 35, 12, 8, 0, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = '#455a64';
                ctx.beginPath();
                safeEllipse(ctx, x + 41, y + 42, 10, 8, 0, 0, Math.PI * 2);
                ctx.fill();

                // Green moss cap on top of the fieldstones
                ctx.fillStyle = '#43a047';
                ctx.beginPath();
                safeEllipse(ctx, x + 27, y + 30, 10, 4, 0, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (b === BIOMES.FOREST) {
            // Lush Layered Pine / Ancient Oak Tree
            ctx.fillStyle = '#4e342e';
            ctx.fillRect(x + 27, y + 38, 10, 16);
            // 3-tier pine canopy
            const greens = ['#1b5e20', '#2e7d32', '#43a047'];
            [0, 1, 2].forEach((tier) => {
                ctx.fillStyle = greens[tier];
                const topY = y + 6 + tier * 8;
                const bottomY = y + 28 + tier * 8;
                const halfSpread = 22 - tier * 3;
                ctx.beginPath();
                ctx.moveTo(x + 32, topY);
                ctx.lineTo(x + 32 + halfSpread, bottomY);
                ctx.lineTo(x + 32 - halfSpread, bottomY);
                ctx.closePath();
                ctx.fill();
            });
        } else if (b === BIOMES.DESERT) {
            if ((wx + wy) % 2 === 0) {
                // Tall Saguaro Cactus
                ctx.fillStyle = '#2e7d32';
                safeRoundRect(ctx, x + 27, y + 14, 10, 40, 5);
                ctx.fill();
                // Left & right cactus arms
                safeRoundRect(ctx, x + 16, y + 24, 12, 7, 3);
                ctx.fill();
                safeRoundRect(ctx, x + 16, y + 16, 7, 14, 3);
                ctx.fill();
                safeRoundRect(ctx, x + 36, y + 28, 12, 7, 3);
                ctx.fill();
                safeRoundRect(ctx, x + 41, y + 20, 7, 14, 3);
                ctx.fill();
            } else {
                // Red Sandstone Mesa Spire
                ctx.fillStyle = '#b45309';
                ctx.beginPath();
                ctx.moveTo(x + 12, y + 52);
                ctx.lineTo(x + 20, y + 14);
                ctx.lineTo(x + 44, y + 14);
                ctx.lineTo(x + 52, y + 52);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle = '#d97706';
                ctx.fillRect(x + 20, y + 14, 24, 6);
            }
        } else if (b === BIOMES.HILLS) {
            // Craggy Highland Boulder Cluster
            ctx.fillStyle = '#475569';
            ctx.beginPath();
            ctx.arc(x + 28, y + 34, 16, 0, Math.PI * 2);
            ctx.arc(x + 40, y + 38, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#94a3b8';
            ctx.beginPath();
            ctx.arc(x + 24, y + 29, 8, 0, Math.PI * 2);
            ctx.fill();
        } else if (b === BIOMES.MOUNTAINS) {
            // Jagged Snow-Capped Alpine Peak
            ctx.fillStyle = '#1e293b';
            ctx.beginPath();
            ctx.moveTo(x + 6, y + 54);
            ctx.lineTo(x + 32, y + 6);
            ctx.lineTo(x + 58, y + 54);
            ctx.closePath();
            ctx.fill();

            // Snow cap
            ctx.fillStyle = '#f8fafc';
            ctx.beginPath();
            ctx.moveTo(x + 32, y + 6);
            ctx.lineTo(x + 43, y + 26);
            ctx.lineTo(x + 35, y + 23);
            ctx.lineTo(x + 32, y + 28);
            ctx.lineTo(x + 27, y + 22);
            ctx.lineTo(x + 21, y + 26);
            ctx.closePath();
            ctx.fill();
        }

        if (ctx.restore) ctx.restore();
    }

    // =========================================================================
    // 5. UNIQUE 1-TILE BIOME TOWNS (STYLIZED MINIMAP ICON WITH ANIMATED LIFE)
    // =========================================================================
    drawTownTile(ctx, tile, x, y, animTick = 0) {
        if (ctx.save) ctx.save();
        const b = tile.biome || BIOMES.PLAINS;
        const pulse = Math.sin(animTick * 0.12) * 2;

        // Town square stone plinth ring
        ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
        ctx.beginPath();
        ctx.arc(x + 32, y + 34, 26, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x + 32, y + 34, 25, 0, Math.PI * 2);
        ctx.stroke();

        if (b === BIOMES.PLAINS) {
            // Oakhaven: Timber cottage + spinning windmill + chimney smoke
            ctx.fillStyle = '#f5f5dc';
            ctx.fillRect(x + 16, y + 26, 22, 18);
            // Red peaked roof
            ctx.fillStyle = '#dc2626';
            ctx.beginPath();
            ctx.moveTo(x + 12, y + 26);
            ctx.lineTo(x + 27, y + 12);
            ctx.lineTo(x + 42, y + 26);
            ctx.closePath();
            ctx.fill();
            // Warm glowing window
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(x + 20, y + 31, 6, 6);
            // Windmill tower on right
            ctx.fillStyle = '#78350f';
            ctx.fillRect(x + 40, y + 20, 8, 22);
            // Rotating windmill blades
            ctx.strokeStyle = '#fef3c7';
            ctx.lineWidth = 2;
            const angle = animTick * 0.06;
            for (let i = 0; i < 4; i++) {
                const a = angle + i * (Math.PI / 2);
                ctx.beginPath();
                ctx.moveTo(x + 44, y + 22);
                ctx.lineTo(x + 44 + Math.cos(a) * 11, y + 22 + Math.sin(a) * 11);
                ctx.stroke();
            }
        } else if (b === BIOMES.FOREST) {
            // Sylvan Hollow: Great Tree Sanctuary with glowing lanterns & fireflies
            ctx.fillStyle = '#5d4037';
            ctx.fillRect(x + 24, y + 22, 16, 24);
            // Lush canopy crown
            ctx.fillStyle = '#15803d';
            ctx.beginPath();
            ctx.arc(x + 32, y + 20, 18, 0, Math.PI * 2);
            ctx.fill();
            // Golden arched tree-door & hanging lanterns
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            ctx.arc(x + 32, y + 40, 5, Math.PI, 0);
            ctx.fill();
            // Floating fireflies
            const fx = x + 18 + Math.sin(animTick * 0.1) * 6;
            const fy = y + 18 + Math.cos(animTick * 0.12) * 4;
            ctx.fillStyle = '#bef264';
            ctx.beginPath();
            ctx.arc(fx, fy, 2.5, 0, Math.PI * 2);
            ctx.arc(x + 46, y + 24 - pulse, 2.5, 0, Math.PI * 2);
            ctx.fill();
        } else if (b === BIOMES.DESERT) {
            // Sunspire Oasis: Sandstone bazaar + gleaming gold dome + palm
            ctx.fillStyle = '#fde68a';
            ctx.fillRect(x + 16, y + 26, 28, 18);
            // Golden onion dome
            ctx.fillStyle = '#f59e0b';
            ctx.beginPath();
            ctx.arc(x + 30, y + 26, 12, Math.PI, 0);
            ctx.fill();
            // Spire tip
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x + 30, y + 14);
            ctx.lineTo(x + 30, y + 8);
            ctx.stroke();
            // Oasis pool & palm on right
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            safeEllipse(ctx, x + 44, y + 44, 7, 4, 0, 0, Math.PI * 2);
            ctx.fill();
        } else if (b === BIOMES.HILLS) {
            // Cragwatch: Stone Watchtower + fluttering banner + beacon fire
            ctx.fillStyle = '#64748b';
            ctx.fillRect(x + 20, y + 16, 24, 28);
            // Battlements
            ctx.fillStyle = '#94a3b8';
            ctx.fillRect(x + 18, y + 14, 6, 5);
            ctx.fillRect(x + 29, y + 14, 6, 5);
            ctx.fillRect(x + 40, y + 14, 6, 5);
            // Flickering watchfire beacon on roof
            ctx.fillStyle = '#f97316';
            ctx.beginPath();
            ctx.arc(x + 32, y + 11, 4 + pulse * 0.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            ctx.arc(x + 32, y + 11, 2, 0, Math.PI * 2);
            ctx.fill();
        } else if (b === BIOMES.MOUNTAINS) {
            // Frostpeak Citadel: Alpine Fortress with glowing forge heart
            ctx.fillStyle = '#334155';
            ctx.fillRect(x + 14, y + 20, 36, 24);
            // Twin towers
            ctx.fillStyle = '#475569';
            ctx.fillRect(x + 12, y + 12, 12, 32);
            ctx.fillRect(x + 40, y + 12, 12, 32);
            // Snow-capped tower roofs
            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(x + 12, y + 10, 12, 4);
            ctx.fillRect(x + 40, y + 10, 12, 4);
            // Glowing molten forge gate
            ctx.fillStyle = '#fb923c';
            ctx.beginPath();
            ctx.arc(x + 32, y + 44, 7, Math.PI, 0);
            ctx.fill();
        }

        if (ctx.restore) ctx.restore();
    }

    // =========================================================================
    // 6. UNIQUE 1-TILE BOSS LAIRS (ONE PER BIOME)
    // =========================================================================
    drawBossLairTile(ctx, tile, x, y, animTick = 0) {
        if (ctx.save) ctx.save();
        const b = tile.biome || BIOMES.PLAINS;
        const defeated = this.isBossDefeated(b);
        const pulse = Math.sin(animTick * 0.14) * 3;

        // Lair ritual circle base
        ctx.fillStyle = b === BIOMES.DESERT ? '#92400e' : (b === BIOMES.MOUNTAINS ? '#1e293b' : '#1b5e20');
        ctx.beginPath();
        ctx.arc(x + 32, y + 32, 26, 0, Math.PI * 2);
        ctx.fill();

        // 5 Standing Pillars / Megaliths around the altar
        const stones = [[20, 18], [44, 18], [50, 36], [32, 48], [14, 36]];
        ctx.fillStyle = b === BIOMES.DESERT ? '#fbbf24' : (b === BIOMES.MOUNTAINS ? '#475569' : '#64748b');
        stones.forEach(([sx, sy]) => {
            safeRoundRect(ctx, x + sx - 4, y + sy - 8, 8, 16, 3);
            ctx.fill();
        });

        // Center altar slab
        ctx.fillStyle = '#334155';
        safeRoundRect(ctx, x + 24, y + 26, 16, 12, 3);
        ctx.fill();

        if (!defeated) {
            // Active Boss: Glowing crimson aura
            ctx.fillStyle = '#ef4444';
            ctx.shadowColor = '#ef4444';
            ctx.shadowBlur = 8 + pulse;
            ctx.beginPath();
            ctx.arc(x + 32, y + 32, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;
        } else {
            // Defeated Boss: Calm emerald rune
            ctx.fillStyle = '#4ade80';
            ctx.beginPath();
            ctx.arc(x + 32, y + 32, 4.5, 0, Math.PI * 2);
            ctx.fill();
        }

        if (ctx.restore) ctx.restore();
    }

    // =========================================================================
    // 8. SHRINE TILES & CORPSE / PILE OF BODIES OVERLAYS
    // =========================================================================
    drawShrineTile(ctx, tile, x, y, animTick) {
        if (ctx.save) ctx.save();
        const s = tile.shrineData || { rarity: 'common', color: '#94a3b8', used: false };
        const pulse = Math.sin(animTick * 0.12) * 2.5;

        // Stone pedestal base
        ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
        ctx.beginPath();
        safeEllipse(ctx, x + 32, y + 52, 18, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#475569';
        safeRoundRect(ctx, x + 18, y + 44, 28, 8, 2);
        ctx.fill();
        ctx.fillStyle = '#64748b';
        safeRoundRect(ctx, x + 22, y + 22, 20, 24, 3);
        ctx.fill();

        // Carved obelisk top
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(x + 22, y + 22);
        ctx.lineTo(x + 32, y + 11);
        ctx.lineTo(x + 42, y + 22);
        ctx.closePath();
        ctx.fill();

        if (!s.used) {
            // Active glowing crystal & aura
            ctx.fillStyle = s.color || '#38bdf8';
            ctx.shadowColor = s.color || '#38bdf8';
            ctx.shadowBlur = 9 + pulse;
            ctx.beginPath();
            ctx.arc(x + 32, y + 30, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;
        } else {
            // Dormant / Spent Shrine
            ctx.fillStyle = '#334155';
            ctx.beginPath();
            ctx.arc(x + 32, y + 30, 4, 0, Math.PI * 2);
            ctx.fill();
        }
        if (ctx.restore) ctx.restore();
    }

    drawCorpseOverlay(ctx, x, y, corpses, animTick) {
        if (ctx.save) ctx.save();
        const isPile = corpses.length > 1;
        const glow = Math.sin(animTick * 0.15) * 2;

        // Ground shadow under gravestone
        ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
        ctx.beginPath();
        safeEllipse(ctx, x + 32, y + 53, isPile ? 24 : 18, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        // If a pile of multiple fallen bodies, draw a secondary smaller gravestone slightly behind/right
        if (isPile) {
            ctx.fillStyle = '#455a64';
            ctx.beginPath();
            safeRoundRect(ctx, x + 36, y + 22, 18, 28, 5);
            ctx.fill();
            ctx.fillStyle = '#fbbf24';
            ctx.fillRect(x + 44, y + 29, 2.5, 9);
            ctx.fillRect(x + 41, y + 32, 8.5, 2.5);
        }

        // Main Fallen Hero Gravestone (Slate headstone with rounded top & golden cross)
        const gx = isPile ? (x + 14) : (x + 18);
        ctx.fillStyle = '#546e7a';
        ctx.beginPath();
        safeRoundRect(ctx, gx, y + 14, 28, 38, 7);
        ctx.fill();

        // Lighter stone highlight bevel
        ctx.fillStyle = '#78909c';
        ctx.beginPath();
        safeRoundRect(ctx, gx + 2, y + 16, 12, 30, 4);
        ctx.fill();

        // Stone base plinth
        ctx.fillStyle = '#37474f';
        safeRoundRect(ctx, gx - 2, y + 47, 32, 6, 2);
        ctx.fill();

        // Glowing golden cross emblem on the gravestone
        ctx.fillStyle = '#ffd54f';
        ctx.shadowColor = '#fbbf24';
        ctx.shadowBlur = 4 + glow;
        ctx.fillRect(gx + 12, y + 24, 4, 15);
        ctx.fillRect(gx + 7, y + 28, 14, 4);
        ctx.shadowBlur = 0;

        if (ctx.restore) ctx.restore();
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
            [BIOMES.PLAINS]:    { light: '#4caf50', medium: '#43a047', dark: '#558b2f', obs: '#334e40' },
            [BIOMES.FOREST]:    { light: '#2e7d32', medium: '#33691e', dark: '#1b5e20', obs: '#0f3818' },
            [BIOMES.DESERT]:    { light: '#f0c274', medium: '#dfa650', dark: '#c28232', obs: '#9c5a18' },
            [BIOMES.HILLS]:     { light: '#748c56', medium: '#5e7248', dark: '#475442', obs: '#3b493f' },
            [BIOMES.MOUNTAINS]: { light: '#64748b', medium: '#475569', dark: '#334155', obs: '#1e293b' }
        };

        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                const tile = this.tiles[y][x];
                const pal = biomeColors[tile.biome] || biomeColors[BIOMES.PLAINS];
                let color = pal.light;

                if (tile.type === TILE_TYPES.BORDER) color = '#090d16';
                else if (tile.type === TILE_TYPES.WATER) color = '#0284c7';
                else if (tile.type === TILE_TYPES.BRIDGE) color = '#fde68a';
                else if (tile.type === TILE_TYPES.ROAD) color = '#e5c07b';
                else if (tile.type === TILE_TYPES.OBSTACLE) color = pal.obs;
                else if (tile.shadeTier === SHADE_TIERS.MEDIUM || tile.subTerrain === 'lush') color = pal.medium;
                else if (tile.shadeTier === SHADE_TIERS.DARK || tile.subTerrain === 'rugged') color = pal.dark;

                ctx.fillStyle = color;
                ctx.fillRect(
                    Math.floor(x * scaleX),
                    Math.floor(y * scaleY),
                    Math.ceil(scaleX),
                    Math.ceil(scaleY)
                );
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

            ctx.fillStyle = '#fbbf24';
            ctx.beginPath();
            ctx.arc(px, py, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#090d16';
            ctx.lineWidth = 2;
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.shadowColor = '#000000';
            ctx.shadowBlur = 4;
            ctx.fillText(`${biome} Town`, px, py - 9);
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
