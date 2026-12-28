// entity.js - Core Stats, 1-Decimal HP/Damage/EXP, Charisma Economy, Per-Slot Inventories, Ranged 2H, Nerfed Shields & 5-Region Enemies

const GAME_VERSION = '0.4.10';

function round1(val) {
    return Math.round((Number(val) || 0) * 10) / 10;
}

function fmt1(val) {
    return round1(val).toFixed(1);
}

// Compact number formatter for large late-game values (keeps < 10,000 exact for crisp early/mid game):
// e.g. 24.0 -> "24.0", 12450 -> "12.5K", 219600001 -> "219.6M", 39200140000 -> "39.2B"
function fmtCompact(val, forceDecimalSmall = true) {
    const num = Number(val) || 0;
    const sign = num < 0 ? '-' : '';
    const abs = Math.abs(num);
    if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}T`;
    if (abs >= 1e9)  return `${sign}${(abs / 1e9).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}B`;
    if (abs >= 1e6)  return `${sign}${(abs / 1e6).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}M`;
    if (abs >= 1e4)  return `${sign}${(abs / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
    if (forceDecimalSmall) return fmt1(num);
    return Math.abs(num - Math.round(num)) < 1e-6 ? Math.round(num).toLocaleString() : fmt1(num);
}

function fmtCompactInt(val) {
    return fmtCompact(Math.round(Number(val) || 0), false);
}

// Ordered in 2-column row-major pairs so 2-column grids render Combat Stats on Left, Utility Stats on Right:
// Row 1: STR | CON
// Row 2: DEX | CHA
// Row 3: INT | WIZ
const STAT_KEYS = [
    { key: 'str', name: 'Strength',     short: 'STR', icon: '💪', desc: 'Weapon Stat: +0.5 Physical Armor per point. Scales physical melee, heavy, and hybrid weapon damage, plus heavy shield block/negation.' },
    { key: 'con', name: 'Constitution', short: 'CON', icon: '❤️', desc: 'Non-Weapon Stat: +10 Max HP per point. Scales potion healing caps and shield damage negation.' },
    { key: 'dex', name: 'Dexterity',    short: 'DEX', icon: '💨', desc: 'Weapon Stat: +1% Dodge Chance & +2 Dodge Dmg Negated per point. Scales agile & ranged weapon damage, bonus ranged shots, early flee & shield block.' },
    { key: 'cha', name: 'Charisma',     short: 'CHA', icon: '✨', desc: 'Non-Weapon Stat: Decreases town shop costs via CHA/(CHA+50) (up to 75% off, or flat CHA), grants shop rerolls, increases monster gold looted (+3%/pt), and increases corpse gold recovered (+5%/pt).' },
    { key: 'int', name: 'Inteligence',  short: 'INT', icon: '🧠', desc: 'Weapon Stat: +1% Crit Chance per point. Scales magical staffs, tomes, hybrid blades, ranged weapons, and INT shields.' },
    { key: 'wiz', name: 'Wizdom',       short: 'WIZ', icon: '📘', desc: 'Non-Weapon Stat: Scales total Stat Points gained per Level-Up (1 pt at WIZ 1, 2 pts at WIZ 3, 3 pts at WIZ 6, 4 pts at WIZ 10...) and increases EXP gained: Base EXP × (1 + Wiz² × 0.01).' }
];

const REGION_ORDER = ['Plains', 'Forest', 'Desert', 'Hills', 'Mountains'];

const EQUIPMENT_SLOT_DEFS = [
    { key: 'mainHand', label: 'Main Hand', icon: '⚔️', unlockBoss: null },
    { key: 'offHand',  label: 'Off-Hand',  icon: '🛡️', unlockBoss: 'Plains' },
    { key: 'head',     label: 'Headgear',  icon: '👑', unlockBoss: 'Plains' },
    { key: 'chest',    label: 'Chest',     icon: '🥋', unlockBoss: 'Hills' },
    { key: 'trousers', label: 'Trousers',  icon: '👖', unlockBoss: 'Forest' },
    { key: 'boots',    label: 'Boots',     icon: '🥾', unlockBoss: null },
    { key: 'cloak',    label: 'Cloak',     icon: '🧥', unlockBoss: 'Desert' },
    { key: 'ring',     label: 'Ring',      icon: '💍', unlockBoss: 'Plains' },
    { key: 'amulet',   label: 'Amulet',    icon: '📿', unlockBoss: 'Desert' }
];

// =========================================================================
// HERO APPEARANCE COMPONENTS & RANDOMIZER (Stored on Player, Corpses, & Fallen Log)
// =========================================================================
const HERO_APPEARANCE_OPTIONS = {
    skinColors: [
        { id: 'porcelain',     label: 'Fair',       hex: '#f5d5bb', shade: '#d4a684' },
        { id: 'peach',         label: 'Peach',      hex: '#f2bf92', shade: '#cf9260' },
        { id: 'warm_beige',    label: 'Warm Sand',  hex: '#dfb084', shade: '#ba8556' },
        { id: 'olive',         label: 'Olive',      hex: '#c99b6d', shade: '#a27347' },
        { id: 'tan',           label: 'Golden Tan', hex: '#bd8042', shade: '#925b24' },
        { id: 'caramel',       label: 'Caramel',    hex: '#9d643b', shade: '#744422' },
        { id: 'chestnut_skin', label: 'Deep Brown', hex: '#764829', shade: '#522f17' },
        { id: 'ebony',         label: 'Ebony',      hex: '#4c2e1e', shade: '#2f1a0f' }
    ],
    hairStyles: [
        { id: 'short_spiky',   label: 'Spiky' },
        { id: 'parted',        label: 'Side Part' },
        { id: 'long_straight', label: 'Long Straight' },
        { id: 'ponytail',      label: 'Ponytail' },
        { id: 'twin_tails',    label: 'Twin Tails' },
        { id: 'bob_cut',       label: 'Bob Cut' },
        { id: 'curly_afro',    label: 'Curly' },
        { id: 'braid',         label: 'Side Braid' },
        { id: 'mohawk',        label: 'Mohawk' },
        { id: 'bald',          label: 'Shaved' }
    ],
    hairColors: [
        { id: 'chestnut',      label: 'Chestnut',   hex: '#5d4037', highlight: '#85655a' },
        { id: 'raven',         label: 'Raven',      hex: '#1e293b', highlight: '#475569' },
        { id: 'golden',        label: 'Golden',     hex: '#cfa01e', highlight: '#ecd16b' },
        { id: 'auburn',        label: 'Auburn',     hex: '#a84c14', highlight: '#d97a30' },
        { id: 'crimson',       label: 'Crimson',    hex: '#9e2424', highlight: '#cf5353' },
        { id: 'silver',        label: 'Silver',     hex: '#b8c4d1', highlight: '#dde5ee' },
        { id: 'espresso',      label: 'Dark Brown', hex: '#3b2314', highlight: '#654434' },
        { id: 'ash_blonde',    label: 'Ash Blonde', hex: '#c4b18f', highlight: '#dfd1b6' },
        { id: 'midnight_blue', label: 'Sapphire',   hex: '#22469c', highlight: '#5278cf' },
        { id: 'plum',          label: 'Plum',       hex: '#6d259e', highlight: '#a15ccf' }
    ],
    shirtColors: [
        { id: 'crimson',   label: 'Crimson',  hex: '#9e2a2b', trim: '#c74c4d' },
        { id: 'cobalt',    label: 'Cobalt',   hex: '#275494', trim: '#4b7ec2' },
        { id: 'forest',    label: 'Forest',   hex: '#2f6b36', trim: '#4f9157' },
        { id: 'ochre',     label: 'Amber',    hex: '#b86c14', trim: '#d99138' },
        { id: 'amethyst',  label: 'Amethyst', hex: '#5f2680', trim: '#8b4db0' },
        { id: 'teal',      label: 'Teal',     hex: '#196660', trim: '#388f88' },
        { id: 'charcoal',  label: 'Charcoal', hex: '#384352', trim: '#59677a' },
        { id: 'ivory',     label: 'Linen',    hex: '#bdb7ad', trim: '#d6d1c7' },
        { id: 'rose',      label: 'Rose',     hex: '#9c2557', trim: '#c44b7e' },
        { id: 'rust',      label: 'Russet',   hex: '#8a391b', trim: '#b85c39' }
    ],
    bottomColors: [
        { id: 'slate_navy',    label: 'Navy',      hex: '#334155', shade: '#1e293b' },
        { id: 'umber',         label: 'Umber',     hex: '#4e342e', shade: '#36211c' },
        { id: 'forest_dark',   label: 'Pine',      hex: '#214a3b', shade: '#143026' },
        { id: 'burgundy',      label: 'Burgundy',  hex: '#632231', shade: '#451420' },
        { id: 'indigo',        label: 'Indigo',    hex: '#31326e', shade: '#1e1f4a' },
        { id: 'khaki',         label: 'Khaki',     hex: '#786747', shade: '#574a32' },
        { id: 'charcoal_dark', label: 'Onyx',      hex: '#2a2b30', shade: '#191a1e' },
        { id: 'olive_drab',    label: 'Olive',     hex: '#4a5432', shade: '#323a21' },
        { id: 'weathered_tan', label: 'Sandstone', hex: '#8a7254', shade: '#635039' },
        { id: 'rust_brown',    label: 'Russet',    hex: '#693422', shade: '#4a2215' }
    ],
    shoeColors: [
        { id: 'dark_leather', label: 'Dark Leather', hex: '#3b2621', trim: '#593d35' },
        { id: 'tan_leather',  label: 'Saddle Tan',   hex: '#7d4d25', trim: '#a36b3b' },
        { id: 'obsidian',     label: 'Obsidian',     hex: '#1c1d21', trim: '#3a3c42' },
        { id: 'crimson_boot', label: 'Burgundy',     hex: '#731c33', trim: '#9c324e' },
        { id: 'cobalt_boot',  label: 'Navy',         hex: '#22386e', trim: '#3b5899' },
        { id: 'forest_boot',  label: 'Moss',         hex: '#1c472c', trim: '#326b47' },
        { id: 'steel_boot',   label: 'Steel',        hex: '#596575', trim: '#7e8c9e' },
        { id: 'ivory_boot',   label: 'Worn Suede',   hex: '#ada59a', trim: '#c9c1b6' }
    ],
    buckleStyles: [
        { id: 'square',      label: 'Square' },
        { id: 'round',       label: 'Round' },
        { id: 'diamond',     label: 'Diamond' },
        { id: 'shield',      label: 'Shield' },
        { id: 'star',        label: 'Star' },
        { id: 'double_ring', label: 'Twin Rings' },
        { id: 'bar_clasp',   label: 'Bar Clasp' }
    ],
    buckleColors: [
        { id: 'gold',          label: 'Gold',     hex: '#e0a922', rim: '#f5da78' },
        { id: 'silver',        label: 'Silver',   hex: '#b8c4d1', rim: '#e2e8f0' },
        { id: 'bronze',        label: 'Bronze',   hex: '#bf6d1b', rim: '#e8aa6b' },
        { id: 'emerald',       label: 'Emerald',  hex: '#17996e', rim: '#78d4b3' },
        { id: 'ruby',          label: 'Ruby',     hex: '#c93838', rim: '#f09999' },
        { id: 'sapphire',      label: 'Sapphire', hex: '#2e95c9', rim: '#93d4f5' },
        { id: 'obsidian_trim', label: 'Iron',     hex: '#5f6c7d', rim: '#a5b2c2' }
    ]
};
HERO_APPEARANCE_OPTIONS.pantsColors = HERO_APPEARANCE_OPTIONS.bottomColors;

class HeroAppearance {
    static _pick(list, rng = Math.random) {
        if (!Array.isArray(list) || list.length === 0) return null;
        const idx = Math.floor(Math.max(0, Math.min(0.9999999, rng())) * list.length);
        return list[idx].id;
    }

    static _find(list, id) {
        if (!Array.isArray(list) || list.length === 0) return null;
        return list.find(entry => entry.id === id) || list[0];
    }

    static randomize(rng = Math.random, prevAppearance = null) {
        const rollOnce = () => ({
            skinColor:   HeroAppearance._pick(HERO_APPEARANCE_OPTIONS.skinColors, rng),
            hairStyle:   HeroAppearance._pick(HERO_APPEARANCE_OPTIONS.hairStyles, rng),
            hairColor:   HeroAppearance._pick(HERO_APPEARANCE_OPTIONS.hairColors, rng),
            shirtColor:  HeroAppearance._pick(HERO_APPEARANCE_OPTIONS.shirtColors, rng),
            bottomColor: HeroAppearance._pick(HERO_APPEARANCE_OPTIONS.bottomColors, rng),
            shoeColor:   HeroAppearance._pick(HERO_APPEARANCE_OPTIONS.shoeColors, rng),
            buckleStyle: HeroAppearance._pick(HERO_APPEARANCE_OPTIONS.buckleStyles, rng),
            buckleColor: HeroAppearance._pick(HERO_APPEARANCE_OPTIONS.buckleColors, rng)
        });
        let next = rollOnce();
        if (prevAppearance && typeof prevAppearance === 'object') {
            let guard = 0;
            while (
                guard < 6 &&
                next.hairStyle === prevAppearance.hairStyle &&
                next.shirtColor === prevAppearance.shirtColor &&
                next.skinColor === prevAppearance.skinColor &&
                next.bottomColor === prevAppearance.bottomColor
            ) {
                next = rollOnce();
                guard++;
            }
        }
        return next;
    }

    static normalize(raw, rng = Math.random) {
        const base = (raw && typeof raw === 'object') ? raw : HeroAppearance.randomize(rng);
        const pickValid = (list, val) => {
            const found = list.find(e => e.id === val);
            return found ? found.id : HeroAppearance._pick(list, rng);
        };
        return {
            skinColor:   pickValid(HERO_APPEARANCE_OPTIONS.skinColors, base.skinColor),
            hairStyle:   pickValid(HERO_APPEARANCE_OPTIONS.hairStyles, base.hairStyle),
            hairColor:   pickValid(HERO_APPEARANCE_OPTIONS.hairColors, base.hairColor),
            shirtColor:  pickValid(HERO_APPEARANCE_OPTIONS.shirtColors, base.shirtColor),
            bottomColor: pickValid(HERO_APPEARANCE_OPTIONS.bottomColors, base.bottomColor || base.pantsColor),
            shoeColor:   pickValid(HERO_APPEARANCE_OPTIONS.shoeColors, base.shoeColor),
            buckleStyle: pickValid(HERO_APPEARANCE_OPTIONS.buckleStyles, base.buckleStyle),
            buckleColor: pickValid(HERO_APPEARANCE_OPTIONS.buckleColors, base.buckleColor)
        };
    }

    static clone(app) {
        if (!app || typeof app !== 'object') return HeroAppearance.randomize();
        return HeroAppearance.normalize(app);
    }

    static resolvePalette(app) {
        const norm = HeroAppearance.normalize(app, () => 0);
        const skin = HeroAppearance._find(HERO_APPEARANCE_OPTIONS.skinColors, norm.skinColor);
        const hairStyle = HeroAppearance._find(HERO_APPEARANCE_OPTIONS.hairStyles, norm.hairStyle);
        const hair = HeroAppearance._find(HERO_APPEARANCE_OPTIONS.hairColors, norm.hairColor);
        const shirt = HeroAppearance._find(HERO_APPEARANCE_OPTIONS.shirtColors, norm.shirtColor);
        const bottom = HeroAppearance._find(HERO_APPEARANCE_OPTIONS.bottomColors, norm.bottomColor);
        const shoe = HeroAppearance._find(HERO_APPEARANCE_OPTIONS.shoeColors, norm.shoeColor);
        const buckleStyle = HeroAppearance._find(HERO_APPEARANCE_OPTIONS.buckleStyles, norm.buckleStyle);
        const buckle = HeroAppearance._find(HERO_APPEARANCE_OPTIONS.buckleColors, norm.buckleColor);

        return {
            raw: norm,
            bottomType: 'pants',
            bottomLabel: 'Pants',
            skin: skin.hex,
            skinShade: skin.shade,
            skinLabel: skin.label,
            hairStyle: hairStyle.id,
            hairStyleLabel: hairStyle.label,
            hair: hair.hex,
            hairHighlight: hair.highlight,
            hairColorLabel: hair.label,
            shirt: shirt.hex,
            shirtTrim: shirt.trim,
            shirtLabel: shirt.label,
            bottom: bottom.hex,
            bottomShade: bottom.shade,
            bottomColorLabel: bottom.label,
            shoe: shoe.hex,
            shoeTrim: shoe.trim,
            shoeLabel: shoe.label,
            buckleStyle: buckleStyle.id,
            buckleStyleLabel: buckleStyle.label,
            buckle: buckle.hex,
            buckleRim: buckle.rim,
            buckleColorLabel: buckle.label
        };
    }

    static describe(app) {
        const p = HeroAppearance.resolvePalette(app);
        const hairStr = p.hairStyle === 'bald' ? p.hairStyleLabel : `${p.hairColorLabel} ${p.hairStyleLabel}`;
        return `${hairStr} • ${p.shirtLabel} Shirt • ${p.bottomColorLabel} Pants • ${p.buckleColorLabel} ${p.buckleStyleLabel} Buckle`;
    }
}

// Enchanted enhancement now halves (-50%) the EXP required for each level of that piece of equipment (no sub-enchantment types)
const ENCHANTMENT_TYPES = [];

const ELEMENTAL_IMBUE_TYPES = {
    Fire: {
        id: 'Fire',
        name: 'Fire',
        icon: '🔥',
        color: '#ef4444',
        desc: 'Ignites weapons to deal +20% bonus burn damage on every strike.'
    },
    Ice: {
        id: 'Ice',
        name: 'Ice',
        icon: '❄️',
        color: '#38bdf8',
        desc: 'Chills enemies in combat, reducing their attack damage by 15%.'
    },
    Lightning: {
        id: 'Lightning',
        name: 'Lightning',
        icon: '⚡',
        color: '#facc15',
        desc: '20% chance on hit to unleash a chain lightning strike for +50% damage.'
    },
    Earth: {
        id: 'Earth',
        name: 'Earth',
        icon: '🪨',
        color: '#a3e635',
        desc: 'Fortifies skin for +25% Armor & Magic Armor and regenerates 5% Max HP each round.'
    }
};

// Fixed 4 Djinn Wishes (plus 5th Wildcard slot rolled from DJINN_WILDCARD_POOL).
// Each wish slot can only be selected once per run (up to 3 total Djinn wishes per character).
const DJINN_WISH_POOL = [
    {
        id: 'reclaim_stats',
        title: 'Reclaim All Skill Points',
        icon: '🔄',
        requiresModalFlow: true,
        desc: 'Refund every stat point earned from levels, bosses, and shrines into unspent points to reallocate freely. Catch: you can no longer gain stat points from leveling up (bosses & shrines still grant points).'
    },
    {
        id: 'all_enhancements',
        title: 'Crown of Perfection',
        icon: '👑',
        requiresModalFlow: true,
        desc: 'Select one equipped piece of gear to imbue with ALL enhancements (Brutal, Enchanted, Masterwork, Runic, and Ancient). Catch: that item becomes permanently bound—you can never unequip or sell it.'
    },
    {
        id: 'wish_death',
        title: 'Wish for Death',
        icon: '💀',
        requiresModalFlow: true,
        desc: 'Ask the Djinn to end your journey here and now.'
    },
    {
        id: 'master_attribute',
        title: 'Master One Attribute',
        icon: '🎯',
        requiresModalFlow: true,
        desc: 'Choose 1 combat attribute to master. Gear with that attribute funnels all attribute upgrade levels into it; gear without it loses its attribute upgrade levels. Future gear level-ups can only upgrade that attribute or base stats.'
    }
];

// 5th Djinn Wish Slot — Random Wildcard Pool (game-changing build pacts with meaningful tradeoffs!)
const DJINN_WILDCARD_POOL = [
    {
        id: 'titan_grip',
        title: "Titan's Grip (2H Dual-Wield)",
        icon: '⚔️',
        desc: 'Dual-wield with 2-Handed weapons! Pair 2H + 2H, 2H + Shield, or 2H + 1H freely. Catch: you can no longer equip or use any Ranged weapons (and cannot fire free ranged opening volleys).'
    },
    {
        id: 'wings_of_wind',
        title: 'Wings of the Sky (Flight)',
        icon: '🪽',
        desc: 'Grow wings! Press [F] in the overworld to take flight off the grid—soar rapidly across water, mountains, and walls without collision or encounters, and press [F] again to descend to the nearest free tile.'
    },
    {
        id: 'glass_cannon',
        title: 'Pact of the Berserker',
        icon: '🔥',
        desc: 'Permanently DOUBLE (2.0×) all weapon damage dealt (melee, off-hand, and ranged). Catch: your Physical Armor, Magical Armor, and Shield Block Chance are permanently locked to 0.'
    },
    {
        id: 'golden_alchemist',
        title: "Midas's Transmutation",
        icon: '💰',
        desc: 'Permanently gain +100% monster Gold, +3 extra Shop Rerolls, -50% Potion cost, and an instant treasury burst. Catch: Shrines can no longer grant stats—they transmute into Gold instead.'
    },
    {
        id: 'iron_juggernaut',
        title: 'Living Fortress',
        icon: '🛡️',
        desc: 'Permanently DOUBLE (2.0×) your Physical & Magical Armor and automatically reflect 50% of all armor-negated damage back to attackers. Catch: your Crit Chance and Dodge Chance become 0%.'
    }
];

const SHRINE_RARITIES = [
    { id: 'common',    name: 'Common',    chance: 0.75,     bonus: 1,  color: '#94a3b8' },
    { id: 'rare',      name: 'Rare',      chance: 0.1875,   bonus: 3,  color: '#38bdf8' },
    { id: 'epic',      name: 'Epic',      chance: 0.046875, bonus: 10, color: '#a855f7' },
    { id: 'legendary', name: 'Legendary', chance: 0.015625, bonus: 33, color: '#fbbf24' }
];

// Free bonus stat points granted upon slaying each regional Boss (increases 3x per boss):
// Plains: 1, Forest: 3, Desert: 9, Hills: 27, Mountains: 81
const BOSS_BONUS_STAT_POINTS = {
    Plains:    1,
    Forest:    3,
    Desert:    9,
    Hills:     27,
    Mountains: 81
};

const BOSS_SHOP_UNLOCK_MESSAGES = {
    Plains:    'Now, 2-Handed Weapons, Off-Hand Shields, Headgear, and Rings are available in shops!',
    Forest:    'Now, Trousers are available in shops!',
    Desert:    'Now, Cloaks and Amulets items are available in shops!',
    Hills:     'Now, Chestplates items are available in shops!',
    Mountains: 'Now, all legendary Mountain items are available in shops!'
};

// Global Potion Upgrade Tiers (All potions in all towns cost the same; upgraded permanently at the Magician):
// - Lvl 1 (index 0, Base): Heals min(50% Max HP, CON * 5)
// - Lvl 2 (index 1, Upgrade I): Heals min(100% Max HP, CON * 10) + grants 1× 100% Life Shield
// - Lvl 3 (index 2, Upgrade II): Heals min(100% Max HP, CON * 10) + grants 2× separate 100% Life Shields
// - Lvl 4 (index 3, Upgrade III): Heals min(100% Max HP, CON * 10) + grants 3× separate 100% Life Shields
const POTION_UPGRADE_TIERS = [
    {
        level: 0,
        name: 'Healing Potion',
        icon: '🧪',
        cost: 15,
        upgradeCost: 450,
        upgradeName: 'Potion Upgrade I (100% Heal + 1 Life Shield)',
        healPct: 0.50,
        conMult: 5,
        shields: [],
        desc: 'Heals min(50% Max HP, CON×5).'
    },
    {
        level: 1,
        name: 'Aegis Healing Potion',
        icon: '🛡️🧪',
        cost: 150,
        upgradeCost: 4500,
        upgradeName: 'Potion Upgrade II (2× Separate Life Shields)',
        healPct: 1.00,
        conMult: 10,
        shields: [1.00],
        desc: 'Heals min(100% Max HP, CON×10) and grants 1× 100% Max HP Life Shield (absorbs un-negated damage & ignores over-damage).'
    },
    {
        level: 2,
        name: 'Twin-Aegis Elixir',
        icon: '✨🧪',
        cost: 1500,
        upgradeCost: 45000,
        upgradeName: 'Potion Upgrade III (3× Separate Life Shields)',
        healPct: 1.00,
        conMult: 10,
        shields: [1.00, 1.00],
        desc: 'Heals min(100% Max HP, CON×10) and grants 2× separate 100% Max HP Life Shields (guarantees surviving at least 3 hits!).'
    },
    {
        level: 3,
        name: 'Tri-Aegis Elixir',
        icon: '🌟🧪',
        cost: 15000,
        upgradeCost: null,
        upgradeName: null,
        healPct: 1.00,
        conMult: 10,
        shields: [1.00, 1.00, 1.00],
        desc: 'Heals min(100% Max HP, CON×10) and grants 3× separate 100% Max HP Life Shields (guarantees surviving at least 4 hits!).'
    }
];

// Helper for triangular armor math (with 1-decimal damage mitigation):
// Level 1 -> 1 armor, Level 2 -> 3 armor, Level 3 -> 6 armor, Level 4 -> 10 armor, Level 5 -> 15, Level 6 -> 21...
class ArmorSystem {
    static getArmorForLevel(level) {
        const n = Math.max(0, Math.floor(level));
        return Math.round((n * (n + 1)) / 2);
    }

    // Percentage armor ignore for Oppressive (Physical) and Clever (Magical): 2.5% per level (0.025 * level)
    static getArmorIgnorePctForBonusLevel(level) {
        const lvl = Math.max(0, Number(level) || 0);
        const perLvl = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.armorIgnorePctPerLevel) ? GAME_CONFIG.armorIgnorePctPerLevel : 0.025;
        return Number((lvl * perLvl).toFixed(4));
    }

    // When `baseArmor` is provided, returns the amount of armor ignored (`baseArmor * 2.5% * level`).
    // When `baseArmor` is omitted, returns the percentage points ignored (`2.5 * level`, e.g. 2.5 for Lv.1, 10.0 for Lv.4).
    static getIgnoredArmorForBonusLevel(level, baseArmor = null) {
        const pct = ArmorSystem.getArmorIgnorePctForBonusLevel(level);
        if (typeof baseArmor === 'number') {
            return round1(baseArmor * pct);
        }
        return round1(pct * 100);
    }

    // Flat negation: 1->1, 3->2, 6->3, 10->4, 15->5, 21->6...
    static getFlatNegation(armorValue) {
        const a = Math.max(0, Number(armorValue) || 0);
        if (a < 1) return 0;
        return Math.floor((-1 + Math.sqrt(1 + 8 * a)) / 2);
    }

    // Region-tied enemy armor K constant so tanky enemies retain high relative % mitigation while squishy enemies stay squishy!
    static getEnemyArmorK(biome = 'Plains', isMagical = false) {
        const table = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.enemyArmorKByRegion)
            ? GAME_CONFIG.enemyArmorKByRegion
            : null;
        if (table && table[biome]) {
            return isMagical ? table[biome].magical : table[biome].physical;
        }
        return isMagical
            ? ((typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.magicalArmorK) || 100)
            : ((typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.physicalArmorK) || 500);
    }

    // Percentage multiplier after flat negation:
    // Player Physical K = 500, Magical K = 100; Enemy K scales by region
    static getDamageMultiplierAfterFlat(armorValue, K = 500) {
        const a = Math.max(0, Number(armorValue) || 0);
        if (a <= 0) return 1.0;
        const kVal = Math.max(1, Number(K) || 500);
        return Math.max(0.05, 1 - (a / (a + kVal)));
    }

    static mitigateDamage(rawDamage, armorValue, K = 500) {
        const raw = Math.max(0, round1(rawDamage));
        if (raw <= 0 || armorValue === 0) {
            return { finalDamage: raw, flatNegated: 0, pctNegated: 0, totalNegated: 0, bonusDamage: 0 };
        }
        // Negative Armor (from excessive Oppressive/Clever armor ignore or Unstoppable): enemy takes MORE damage!
        // Additive amplification: Bonus Damage = Flat(|A|) + Raw * (|A| / (|A| + K))
        if (armorValue < 0) {
            const absA = Math.abs(Number(armorValue) || 0);
            const flatBonus = round1(ArmorSystem.getFlatNegation(absA));
            const kVal = Math.max(1, Number(K) || 500);
            const pctBonus = round1(raw * (absA / (absA + kVal)));
            const bonusDamage = Math.max(0, round1(flatBonus + pctBonus));
            const finalDamage = round1(raw + bonusDamage);
            return {
                finalDamage,
                flatNegated: -flatBonus,
                pctNegated: -pctBonus,
                totalNegated: -bonusDamage,
                bonusDamage
            };
        }
        // Additive Armor Mitigation: Total Negated = Flat(A) + Raw * (A / (A + K)) (capped at raw)
        const mult = ArmorSystem.getDamageMultiplierAfterFlat(armorValue, K);
        const pctNegRaw = Math.max(0, round1(raw * (1 - mult)));
        const flatNegRaw = round1(ArmorSystem.getFlatNegation(armorValue));
        const totalNegated = round1(Math.min(raw, flatNegRaw + pctNegRaw));
        const finalDamage = Math.max(0, round1(raw - totalNegated));
        const flatNegated = round1(Math.min(raw, flatNegRaw));
        const pctNegated = Math.max(0, round1(totalNegated - flatNegated));
        return {
            finalDamage,
            flatNegated,
            pctNegated,
            totalNegated,
            bonusDamage: 0
        };
    }
}

// =========================================================================
// INNATE SPECIAL BONUSES FOR WEAPONS & SHIELDS
// =========================================================================
const INNATE_BONUS_DEFS = {
    stun: {
        id: 'stun',
        name: 'Stun',
        icon: '💫',
        parts: ['lvl'],
        desc: '2.5%/LVL chance to make an enemy fail to attack on the next tick.'
    },
    bleed: {
        id: 'bleed',
        name: 'Bleed',
        icon: '🩸',
        parts: ['lvl'],
        desc: 'Applies automatically on every hit, adding stacking Bleed dmg/tick (+0.10×MaxStat per LVL) that stacks on each subsequent hit.'
    },
    poison: {
        id: 'poison',
        name: 'Poison',
        icon: '☠️',
        parts: ['lvl'],
        desc: '5%/LVL chance on hit to poison the enemy for their current attack, halving (-50%) their attack damage.'
    },
    double: {
        id: 'double',
        name: 'Double',
        icon: '⚡',
        parts: ['lvl'],
        desc: '5%/LVL chance for this weapon to deal 2 attacks in one tick (including ranged free attacks).'
    },
    crit_damage: {
        id: 'crit_damage',
        name: 'Crit Damage',
        icon: '💥',
        parts: ['lvl'],
        desc: '+5%/LVL increase to critical hit damage.'
    },
    crit_chance: {
        id: 'crit_chance',
        name: 'Crit Chance',
        icon: '🎯',
        parts: ['lvl'],
        desc: '+5%/LVL critical hit chance. Excess crit chance above 100% adds √(excess)% to Crit Damage (e.g. +100% excess → +10% Crit Dmg).'
    },
    oppressive: {
        id: 'oppressive',
        name: 'Oppressive',
        icon: '🔨',
        parts: ['lvl'],
        desc: 'Ignores 2.5%/LVL of enemy Physical Armor. Excess ignore above 100% treats enemy as negative armor (takes bonus dmg).'
    },
    clever: {
        id: 'clever',
        name: 'Clever',
        icon: '✨',
        parts: ['lvl'],
        desc: 'Ignores 2.5%/LVL of enemy Magical Armor. Excess ignore above 100% treats enemy as negative magic armor (takes bonus dmg).'
    },
    unstoppable: {
        id: 'unstoppable',
        name: 'Unstoppable',
        icon: '☄️',
        parts: ['lvl'],
        desc: '2.5%/LVL chance to ignore all enemy Physical and Magical Armor (treats enemy armor as 0 before Oppressive/Clever).'
    }
};

const ENEMY_ATTRIBUTE_KEYS = ['poison', 'bleed', 'stun', 'double', 'crit_chance', 'crit_damage', 'oppressive', 'clever', 'unstoppable'];

function createTraitEnemyConfig(opts) {
    const traits = Object.assign({
        hp: 0,
        minDmg: 0,
        maxDmg: 0,
        armor: 0,
        magicArmor: 0,
        // Legacy fields kept at 0 for backward compatibility with custom Mob tests
        crit: 0,
        block: 0,
        dodge: 0,
        // Enemy Attribute Trait Point buckets
        poison: 0,
        bleed: 0,
        stun: 0,
        double: 0,
        crit_chance: 0,
        crit_damage: 0,
        oppressive: 0,
        clever: 0,
        unstoppable: 0
    }, opts.traits || {});

    const computedSum = traits.hp + traits.minDmg + traits.maxDmg + traits.armor + traits.magicArmor +
        traits.crit + traits.block + traits.dodge +
        ENEMY_ATTRIBUTE_KEYS.reduce((s, k) => s + (traits[k] || 0), 0);
    const traitPoints = opts.traitPoints || computedSum;
    const attributes = Array.isArray(opts.attributes)
        ? [...opts.attributes]
        : ENEMY_ATTRIBUTE_KEYS.filter(k => (traits[k] || 0) > 0);
    const hpMin = 1 + traits.hp * 4;
    const hpMax = 1 + traits.hp * 5;
    const minAtk = 1 + traits.minDmg * 1;
    const maxAtk = Math.max(minAtk, 1 + traits.maxDmg * 2);

    // Scale enemy gold drops directly with their traitPoints:
    // - Regular enemies: average gold = traitPoints (e.g. Slime [3 TP] -> [2, 4] avg 3g; Skeleton [96 TP] -> avg 96g)
    // - Treasure Goblin: 3x traitPoints average gold (72g -> [54, 90])
    // - Bosses: 2x traitPoints gold (doubled boss gold!)
    let avgGold = traitPoints;
    if (opts.id === 'treasure_goblin') {
        avgGold = traitPoints * 3;
    } else if (opts.isBoss) {
        avgGold = traitPoints * 2;
    }
    const goldMin = opts.isBoss
        ? avgGold
        : (opts.id === 'treasure_goblin' ? Math.round(avgGold * 0.75) : Math.max(1, Math.round(avgGold * (2 / 3))));
    const goldMax = opts.isBoss
        ? avgGold
        : Math.max(goldMin, (2 * avgGold) - goldMin);

    return {
        id: opts.id,
        name: opts.name,
        biome: opts.biome || 'Plains',
        tier: opts.tier || 1,
        traitPoints,
        traits,
        attributes,
        hpMin,
        hpMax,
        hp: round1((hpMin + hpMax) / 2),
        minAtk,
        maxAtk,
        exp: opts.exp,
        goldMin,
        goldMax,
        avgGold,
        isBoss: !!opts.isBoss,
        isSpecial: !!opts.isSpecial,
        damageType: opts.damageType || 'physical',
        color: opts.color || '#66bb6a',
        spawnWeight: opts.spawnWeight !== undefined ? opts.spawnWeight : 0
    };
}

// Centralized Mutable Configuration (Editable Live via Admin Panel)
const GAME_CONFIG = {
    // Player Base & Stat Scaling
    baseHp: 4,
    startingStats: {
        str: 2,
        dex: 2,
        con: 2,
        wiz: 1,
        cha: 1,
        int: 1
    },
    strHpPerPoint: 0,           // STR is a weapon stat and grants +0 Max HP
    strArmorPerPoint: 0.5,      // Each STR adds +0.5 Physical Armor -> +1.0 Armor at Lv 1 (STR 2)
    conHpPerPoint: 10,          // Each CON adds +10 Max HP -> 4 + 20 = 24.0 HP at Lv 1
    baseDodge: 0.02,            // 2% base dodge chance
    dexDodgePerPoint: 0.01,     // +1% dodge chance per DEX -> 4% at Lv 1
    dodgeNegatePerDex: 2,       // Successful dodge negates 2x DEX worth of damage
    wizExpCoeff: 0.01,          // Effective EXP = Base EXP * (1 + Wiz^2 * 0.01)
    wizPerBonusStatPoint: 3,    // Triangular stat point thresholds: 1 at WIZ 1, 2 at WIZ 3, 3 at WIZ 6, 4 at WIZ 10...
    bleedMaxStatPerLevel: 0.10, // Automatic Bleed per hit adds +0.10 * MaxStat * BleedLvl dmg/tick
    poisonChancePerLevel: 0.05, // 5% / LVL chance to halve enemy's current attack damage
    stunChancePerLevel: 0.025,  // 2.5% / LVL chance to make enemy fail to attack on the next tick
    armorIgnorePctPerLevel: 0.025, // Oppressive & Clever ignore 2.5% / LVL of enemy Armor / Magic Armor
    rangedExtraChancePerDex: 0.005, // 0.5% per DEX (max 95%) for bonus ranged attacks
    rangedChainDecayPerShot: 0.10,  // -10% chance after each successful bonus ranged roll
    baseCrit: 0.02,             // 2% base crit chance
    intCritPerPoint: 0.01,      // +1% crit chance per INT -> 3% at Lv 1

    // Charisma Economy Scaling (smooth hyperbolic discount: CHA / (CHA + 50), max 75% off)
    chaShopDiscountPerPoint: 0.02, // Legacy reference; active curve uses chaShopDiscountK
    chaShopDiscountK: 50,          // Hyperbolic curve: CHA / (CHA + 50)
    chaShopMinCostRatio: 0.25,     // Wholesale floor: max 75% discount (25% of base retail price, min 1g)
    chaGoldLootPerPoint: 0.03,     // +3% gold looted from enemies per point of CHA
    chaCorpseGoldPerPoint: 0.05,   // +5% relative increase per CHA to the [10%, 20%] corpse gold recovery
    statBonusCostPerPoint: 100,    // ~100gp per flat stat point markup on equipment in Plains (scaled by region costMult)

    // Armor Constants (Player uses 500/100; Enemy K scales by Region so tanky vs squishy foes stay distinct!)
    physicalArmorK: 500,
    magicalArmorK: 100,
    enemyArmorKByRegion: {
        Plains:    { physical: 500,        magical: 100 },
        Forest:    { physical: 500,        magical: 100 },
        Desert:    { physical: 65000,      magical: 40000 },
        Hills:     { physical: 18000000,   magical: 10000000 },
        Mountains: { physical: 8000000000, magical: 6000000000 }
    },
    // Enemy Attribute Regional Point Divisors (1 effective Enemy Attribute Rank = scale trait points)
    enemyAttrRegionScale: {
        Plains:    1,
        Forest:    8,
        Desert:    256,
        Hills:     8192,
        Mountains: 262144
    },
    // Enemy Attribute Strength per Regional Rank (with fair caps so no enemy stun-locks or breaks combat)
    enemyBleedApplyChance: 0.50, // 50% chance per enemy hit to apply stacking Bleed
    enemyAttrRates: {
        poison:      { perRank: 0.06,  cap: 0.55 }, // Chance to halve (-50%) player's next attack
        bleed:       { perRank: 0.015, cap: 0.25 }, // 50% chance on hit: fraction of mob's avg atk added as stacking bleed/tick (min 0.3)
        stun:        { perRank: 0.03,  cap: 0.30 }, // Chance to stun player (skip next attack)
        double:      { perRank: 0.04,  cap: 0.40 }, // Chance to strike twice in one tick
        crit_chance: { perRank: 0.04,  cap: 0.55 }, // Critical hit chance
        crit_damage: { perRank: 0.10,  cap: 1.50 }, // Bonus crit multiplier (+10%/rank, up to +150% -> 2.5x)
        oppressive:  { perRank: 0.05,  cap: 0.75 }, // Ignores % of player Physical Armor
        clever:      { perRank: 0.05,  cap: 0.75 }, // Ignores % of player Magical Armor
        unstoppable: { perRank: 0.035, cap: 0.35 }  // Chance to ignore all player Armor/M.Armor on that hit
    },
    brutalArmorSlotsDenominator: 4,
    brutalMagicArmorSlotsDenominator: 2,
    enhancementRollChance: 0.10, // 10% per enhancement type per region

    // Leveling Curve (Player & Equipment)
    level1To2Exp: 2,            // Lv 1 -> 2 requires 2 EXP
    levelExpMultiplier: 2,      // Lv 2 -> 3 requires 4, Lv 3 -> 4 requires 8, etc.
    statPointsPerLevel: 1,
    equipmentBaseLevelExp: 100, // Initial equipment level-up cost is 100 EXP
    equipmentLevelExpMultiplier: 2, // Each next equipment level costs 2x previous cost (100, 200, 400, 800...)

    // Exploration & Combat Pacing
    encounterRate: 0.15,
    roadEncounterMultiplier: 0.03, // Decreased road spawn rate (3% of base encounter rate = 0.45% per step)
    minCombatSteps: 3,
    combatTickMs: 1000,

    // Base Weapons Catalog (Default Fists [2H, Stun] & Secondary Default Goodman's Knife [1H, Poison])
    weapons: {
        fists: {
            id: 'fists',
            templateId: 'fists',
            name: 'Fists',
            icon: '👊',
            slot: 'mainHand',
            subtype: 'unarmed',
            handedness: '2H',
            isTwoHanded: true,
            canOffHand: false,
            isRanged: false,
            region: 'Plains',
            tier: 1,
            level: 1,
            exp: 0,
            totalExp: 0,
            expToNextLevel: 100,
            minStat: 'dex',
            baseMinMod: 0.5,
            minMod: 0.5,
            maxStat: 'str',
            baseMaxMod: 1.0,
            maxMod: 1.0,
            effectiveMinMod: 0.5,
            effectiveMaxMod: 1.0,
            primaryStat: 'str',
            primaryMult: 1.0,
            secondaryStat: 'dex',
            secondaryMult: 0.5,
            bonuses: ['stun'],
            innateBonuses: {
                stun: { lvl: 1 }
            },
            enhancements: [],
            upgradeHistory: []
        },
        goodman_knife: {
            id: 'goodman_knife',
            templateId: 'goodman_knife',
            name: "Goodman's Knife",
            icon: '🔪',
            slot: 'mainHand',
            subtype: 'melee_1h',
            handedness: '1H',
            isTwoHanded: false,
            canOffHand: true,
            isRanged: false,
            region: 'Plains',
            tier: 1,
            level: 1,
            exp: 0,
            totalExp: 0,
            expToNextLevel: 100,
            minStat: 'dex',
            baseMinMod: 0.9,
            minMod: 0.9,
            maxStat: 'str',
            baseMaxMod: 1.3,
            maxMod: 1.3,
            effectiveMinMod: 0.9,
            effectiveMaxMod: 1.3,
            primaryStat: 'str',
            primaryMult: 1.3,
            secondaryStat: 'dex',
            secondaryMult: 0.9,
            isGoodmanKnife: true,
            bonuses: ['poison'],
            innateBonuses: {
                poison: { lvl: 1, level: 1, chanceLvl: 1 }
            },
            enhancements: [],
            upgradeHistory: []
        }
    },

    // =========================================================================
    // ALL 30 ENEMIES ACROSS THE 5 REGIONS (EXACT TRAIT POINTS + REGIONAL ATTRIBUTE SPECS)
    // Attribute counts: Plains 1 (Boss 2), Forest 2 (Boss 3), Desert 3 (Boss 4), Hills 4 (Boss 5), Mountains 5 (Boss 6)
    // =========================================================================
    enemies: {
        // ------------------- REGION 1: PLAINS (1 Attribute | Boss: 2 Attributes) -------------------
        slime: createTraitEnemyConfig({
            id: 'slime', name: 'Slime', biome: 'Plains', tier: 1, traitPoints: 3,
            attributes: ['poison'],
            traits: { hp: 1, minDmg: 0, maxDmg: 1, armor: 0, magicArmor: 0, poison: 1 }, // 5-6 HP, 1-3 dmg, 6% Poison
            exp: 1, goldMin: 1, goldMax: 2, color: '#66bb6a', spawnWeight: 50.0
        }),
        goblin: createTraitEnemyConfig({
            id: 'goblin', name: 'Goblin', biome: 'Plains', tier: 2, traitPoints: 6,
            attributes: ['bleed'],
            traits: { hp: 3, minDmg: 0, maxDmg: 2, armor: 0, magicArmor: 0, bleed: 1 }, // 13-16 HP, 1-5 dmg, Bleed
            exp: 2, goldMin: 2, goldMax: 4, color: '#7cb342', spawnWeight: 25.0
        }),
        boar: createTraitEnemyConfig({
            id: 'boar', name: 'Boar', biome: 'Plains', tier: 3, traitPoints: 12,
            attributes: ['stun'],
            traits: { hp: 6, minDmg: 1, maxDmg: 3, armor: 0, magicArmor: 0, stun: 2 }, // 25-31 HP, 2-7 dmg, 6% Stun
            exp: 4, goldMin: 4, goldMax: 6, color: '#8d6e63', spawnWeight: 12.5
        }),
        wolf: createTraitEnemyConfig({
            id: 'wolf', name: 'Wolf', biome: 'Plains', tier: 4, traitPoints: 24,
            attributes: ['crit_chance'],
            traits: { hp: 14, minDmg: 3, maxDmg: 4, armor: 0, magicArmor: 0, crit_chance: 3 }, // 57-71 HP, 4-9 dmg, 12% Crit
            exp: 8, goldMin: 5, goldMax: 9, color: '#78909c', spawnWeight: 6.25
        }),
        treasure_goblin: createTraitEnemyConfig({
            id: 'treasure_goblin', name: 'Treasure Goblin', biome: 'Plains', tier: 4, traitPoints: 24,
            attributes: ['double'],
            traits: { hp: 21, minDmg: 0, maxDmg: 2, armor: 0, magicArmor: 0, double: 1 }, // 85-106 HP, 1-5 dmg, 4% Double
            exp: 8, goldMin: 18, goldMax: 30, isSpecial: true, color: '#fbbf24', spawnWeight: 6.25
        }),
        alpha_wolf: createTraitEnemyConfig({
            id: 'alpha_wolf', name: 'Alpha Wolf', biome: 'Plains', tier: 4, traitPoints: 72,
            attributes: ['crit_chance', 'crit_damage'],
            traits: { hp: 42, minDmg: 8, maxDmg: 12, armor: 0, magicArmor: 0, crit_chance: 6, crit_damage: 4 }, // 169-211 HP, 9-25 dmg, 24% Crit (+40% Crit Dmg)
            exp: 24, goldMin: 70, goldMax: 70, isBoss: true, color: '#ef4444', spawnWeight: 0
        }),

        // ------------------- REGION 2: FOREST (2 Attributes | Boss: 3 Attributes; Druid sets armor ceiling: 26 Phys / 10 Mag) -------------------
        skeleton: createTraitEnemyConfig({
            id: 'skeleton', name: 'Skeleton', biome: 'Forest', tier: 5, traitPoints: 96,
            attributes: ['bleed', 'oppressive'],
            traits: { hp: 52, minDmg: 12, maxDmg: 16, armor: 6, magicArmor: 0, bleed: 5, oppressive: 5 },
            exp: 32, goldMin: 10, goldMax: 16, color: '#cbd5e1', spawnWeight: 50.0
        }),
        giant_spider: createTraitEnemyConfig({
            id: 'giant_spider', name: 'Giant Spider', biome: 'Forest', tier: 6, traitPoints: 192,
            attributes: ['poison', 'stun'],
            traits: { hp: 108, minDmg: 20, maxDmg: 32, armor: 4, magicArmor: 2, poison: 16, stun: 10 },
            exp: 64, goldMin: 18, goldMax: 28, color: '#64748b', spawnWeight: 25.0
        }),
        treant: createTraitEnemyConfig({
            id: 'treant', name: 'Treant', biome: 'Forest', tier: 7, traitPoints: 384,
            attributes: ['stun', 'oppressive'],
            traits: { hp: 244, minDmg: 30, maxDmg: 50, armor: 20, magicArmor: 2, stun: 18, oppressive: 20 },
            exp: 128, goldMin: 30, goldMax: 45, color: '#15803d', spawnWeight: 12.5
        }),
        witch: createTraitEnemyConfig({
            id: 'witch', name: 'Witch', biome: 'Forest', tier: 8, traitPoints: 768,
            attributes: ['poison', 'clever'],
            traits: { hp: 486, minDmg: 58, maxDmg: 128, armor: 4, magicArmor: 9, poison: 40, clever: 43 },
            exp: 256, goldMin: 50, goldMax: 75, damageType: 'magical', color: '#a855f7', spawnWeight: 6.25
        }),
        pixie: createTraitEnemyConfig({
            id: 'pixie', name: 'Pixie', biome: 'Forest', tier: 8, traitPoints: 768,
            attributes: ['double', 'stun'],
            traits: { hp: 590, minDmg: 28, maxDmg: 68, armor: 0, magicArmor: 8, double: 44, stun: 30 },
            exp: 360, goldMin: 80, goldMax: 120, isSpecial: true, damageType: 'magical', color: '#f472b6', spawnWeight: 6.25
        }),
        druid: createTraitEnemyConfig({
            id: 'druid', name: 'Druid', biome: 'Forest', tier: 8, traitPoints: 2304,
            attributes: ['poison', 'clever', 'crit_chance'],
            traits: { hp: 1660, minDmg: 150, maxDmg: 350, armor: 26, magicArmor: 10, poison: 36, clever: 40, crit_chance: 32 },
            exp: 800, goldMin: 360, goldMax: 360, isBoss: true, damageType: 'magical', color: '#22c55e', spawnWeight: 0
        }),

        // ------------------- REGION 3: DESERT (3 Attributes | Boss: 4 Attributes) -------------------
        raider: createTraitEnemyConfig({
            id: 'raider', name: 'Raider', biome: 'Desert', tier: 9, traitPoints: 3072,
            attributes: ['bleed', 'double', 'crit_chance'],
            traits: { hp: 1920, minDmg: 210, maxDmg: 500, armor: 80, magicArmor: 20, bleed: 100, double: 122, crit_chance: 120 },
            exp: 1024, goldMin: 90, goldMax: 130, color: '#d97706', spawnWeight: 50.0
        }),
        giant_scorpion: createTraitEnemyConfig({
            id: 'giant_scorpion', name: 'Giant Scorpion', biome: 'Desert', tier: 10, traitPoints: 6144,
            attributes: ['poison', 'bleed', 'oppressive'],
            traits: { hp: 3820, minDmg: 420, maxDmg: 980, armor: 220, magicArmor: 40, poison: 240, bleed: 204, oppressive: 220 },
            exp: 2048, goldMin: 150, goldMax: 220, color: '#b45309', spawnWeight: 25.0
        }),
        fire_beatle: createTraitEnemyConfig({
            id: 'fire_beatle', name: 'Fire Beatle', biome: 'Desert', tier: 11, traitPoints: 12288,
            attributes: ['oppressive', 'stun', 'double'],
            traits: { hp: 7800, minDmg: 840, maxDmg: 1960, armor: 300, magicArmor: 160, oppressive: 440, stun: 368, double: 420 },
            exp: 4096, goldMin: 250, goldMax: 360, color: '#ea580c', spawnWeight: 12.5
        }),
        mummy: createTraitEnemyConfig({
            id: 'mummy', name: 'Mummy', biome: 'Desert', tier: 12, traitPoints: 24576,
            attributes: ['poison', 'stun', 'oppressive'],
            traits: { hp: 16000, minDmg: 1700, maxDmg: 3900, armor: 380, magicArmor: 280, poison: 840, stun: 676, oppressive: 800 },
            exp: 8192, goldMin: 400, goldMax: 600, color: '#eab308', spawnWeight: 6.25
        }),
        djinn: createTraitEnemyConfig({
            id: 'djinn', name: 'Djinn', biome: 'Desert', tier: 12, traitPoints: 24576,
            attributes: ['clever', 'double', 'crit_chance'],
            traits: { hp: 16600, minDmg: 1500, maxDmg: 3480, armor: 60, magicArmor: 420, clever: 900, double: 816, crit_chance: 800 },
            exp: 8192, goldMin: 500, goldMax: 750, isSpecial: true, damageType: 'magical', color: '#38bdf8', spawnWeight: 6.25
        }),
        sand_worm: createTraitEnemyConfig({
            id: 'sand_worm', name: 'Sand Worm', biome: 'Desert', tier: 12, traitPoints: 73728,
            attributes: ['bleed', 'stun', 'oppressive', 'unstoppable'],
            traits: { hp: 48600, minDmg: 5100, maxDmg: 12200, armor: 720, magicArmor: 460, bleed: 1600, stun: 1548, oppressive: 1900, unstoppable: 1600 },
            exp: 24000, goldMin: 2400, goldMax: 2400, isBoss: true, color: '#ca8a04', spawnWeight: 0
        }),

        // ------------------- REGION 4: HILLS (4 Attributes | Boss: 5 Attributes) -------------------
        troll: createTraitEnemyConfig({
            id: 'troll', name: 'Troll', biome: 'Hills', tier: 13, traitPoints: 98304,
            attributes: ['bleed', 'stun', 'oppressive', 'double'],
            traits: { hp: 62000, minDmg: 6800, maxDmg: 16000, armor: 1500, magicArmor: 700, bleed: 2800, stun: 2504, oppressive: 3000, double: 3000 },
            exp: 32768, goldMin: 700, goldMax: 1000, color: '#65a30d', spawnWeight: 50.0
        }),
        harpee: createTraitEnemyConfig({
            id: 'harpee', name: 'Harpee', biome: 'Hills', tier: 14, traitPoints: 196608,
            attributes: ['bleed', 'double', 'crit_chance', 'crit_damage'],
            traits: { hp: 124000, minDmg: 13600, maxDmg: 33000, armor: 2000, magicArmor: 1400, bleed: 5200, double: 6208, crit_chance: 6200, crit_damage: 5000 },
            exp: 65536, goldMin: 1100, goldMax: 1600, color: '#ec4899', spawnWeight: 25.0
        }),
        ogre: createTraitEnemyConfig({
            id: 'ogre', name: 'Ogre', biome: 'Hills', tier: 15, traitPoints: 393216,
            attributes: ['stun', 'oppressive', 'crit_chance', 'crit_damage'],
            traits: { hp: 254000, minDmg: 27000, maxDmg: 64000, armor: 4200, magicArmor: 2200, stun: 9600, oppressive: 11016, crit_chance: 11200, crit_damage: 10000 },
            exp: 131072, goldMin: 1800, goldMax: 2600, color: '#a16207', spawnWeight: 12.5
        }),
        stone_golem: createTraitEnemyConfig({
            id: 'stone_golem', name: 'Stone Golem', biome: 'Hills', tier: 16, traitPoints: 786432,
            attributes: ['stun', 'oppressive', 'unstoppable', 'poison'],
            traits: { hp: 520000, minDmg: 51000, maxDmg: 124000, armor: 8800, magicArmor: 4400, stun: 18000, oppressive: 22000, unstoppable: 19232, poison: 19000 },
            exp: 262144, goldMin: 3000, goldMax: 4500, color: '#94a3b8', spawnWeight: 6.25
        }),
        elemental: createTraitEnemyConfig({
            id: 'elemental', name: 'Elemental', biome: 'Hills', tier: 16, traitPoints: 786432,
            attributes: ['clever', 'double', 'crit_chance', 'crit_damage'],
            traits: { hp: 514000, minDmg: 53000, maxDmg: 128000, armor: 4600, magicArmor: 7600, clever: 22000, double: 20232, crit_chance: 20000, crit_damage: 17000 },
            exp: 262144, goldMin: 3200, goldMax: 4800, isSpecial: true, damageType: 'magical', color: '#06b6d4', spawnWeight: 6.25
        }),
        cyclops: createTraitEnemyConfig({
            id: 'cyclops', name: 'Cyclops', biome: 'Hills', tier: 16, traitPoints: 2359296,
            attributes: ['stun', 'oppressive', 'unstoppable', 'crit_chance', 'crit_damage'],
            traits: { hp: 1550000, minDmg: 160000, maxDmg: 386000, armor: 13600, magicArmor: 8600, stun: 44000, oppressive: 56000, unstoppable: 45096, crit_chance: 52000, crit_damage: 44000 },
            exp: 800000, goldMin: 18000, goldMax: 18000, isBoss: true, color: '#dc2626', spawnWeight: 0
        }),

        // ------------------- REGION 5: MOUNTAINS (5 Attributes | Boss: 6 Attributes) -------------------
        griffin: createTraitEnemyConfig({
            id: 'griffin', name: 'Griffin', biome: 'Mountains', tier: 17, traitPoints: 3145728,
            attributes: ['bleed', 'double', 'crit_chance', 'crit_damage', 'oppressive'],
            traits: { hp: 1980000, minDmg: 212000, maxDmg: 510000, armor: 30000, magicArmor: 20000, bleed: 76000, double: 84000, crit_chance: 84000, crit_damage: 73728, oppressive: 76000 },
            exp: 1048576, goldMin: 5000, goldMax: 7500, color: '#f59e0b', spawnWeight: 50.0
        }),
        giant: createTraitEnemyConfig({
            id: 'giant', name: 'Giant', biome: 'Mountains', tier: 18, traitPoints: 6291456,
            attributes: ['stun', 'oppressive', 'unstoppable', 'crit_chance', 'crit_damage'],
            traits: { hp: 4040000, minDmg: 432000, maxDmg: 1020000, armor: 52000, magicArmor: 30000, stun: 136000, oppressive: 156000, unstoppable: 135456, crit_chance: 150000, crit_damage: 140000 },
            exp: 2097152, goldMin: 8000, goldMax: 12000, color: '#64748b', spawnWeight: 25.0
        }),
        behemoth: createTraitEnemyConfig({
            id: 'behemoth', name: 'Behemoth', biome: 'Mountains', tier: 19, traitPoints: 12582912,
            attributes: ['bleed', 'stun', 'oppressive', 'unstoppable', 'double'],
            traits: { hp: 8200000, minDmg: 860000, maxDmg: 2040000, armor: 96000, magicArmor: 54000, bleed: 260000, stun: 250000, oppressive: 290000, unstoppable: 262912, double: 270000 },
            exp: 4194304, goldMin: 14000, goldMax: 20000, color: '#991b1b', spawnWeight: 12.5
        }),
        wyvern: createTraitEnemyConfig({
            id: 'wyvern', name: 'Wyvern', biome: 'Mountains', tier: 20, traitPoints: 25165824,
            attributes: ['poison', 'bleed', 'double', 'crit_chance', 'crit_damage'],
            traits: { hp: 16400000, minDmg: 1720000, maxDmg: 4160000, armor: 148000, magicArmor: 112000, poison: 540000, bleed: 500000, double: 540000, crit_chance: 565824, crit_damage: 480000 },
            exp: 8388608, goldMin: 22000, goldMax: 32000, color: '#0284c7', spawnWeight: 6.25
        }),
        titan: createTraitEnemyConfig({
            id: 'titan', name: 'Titan', biome: 'Mountains', tier: 20, traitPoints: 25165824,
            attributes: ['stun', 'oppressive', 'crit_chance', 'unstoppable', 'double'],
            traits: { hp: 16500000, minDmg: 1660000, maxDmg: 4040000, armor: 180000, magicArmor: 152000, stun: 500000, oppressive: 560000, crit_chance: 560000, unstoppable: 513824, double: 500000 },
            exp: 8388608, goldMin: 25000, goldMax: 38000, isSpecial: true, color: '#fbbf24', spawnWeight: 6.25
        }),
        ancient_dragon: createTraitEnemyConfig({
            id: 'ancient_dragon', name: 'Ancient Dragon', biome: 'Mountains', tier: 20, traitPoints: 75497472,
            attributes: ['clever', 'unstoppable', 'double', 'crit_chance', 'crit_damage', 'poison'],
            traits: { hp: 48800000, minDmg: 5100000, maxDmg: 12600000, armor: 280000, magicArmor: 260000, clever: 1500000, unstoppable: 1350000, double: 1500000, crit_chance: 1550000, crit_damage: 1300000, poison: 1257472 },
            exp: 32000000, goldMin: 200000, goldMax: 200000, isBoss: true, damageType: 'magical', color: '#ef4444', spawnWeight: 0
        })
    }
};

const REGION_ENEMY_POOLS = {
    Plains:    ['slime', 'goblin', 'boar', 'wolf', 'treasure_goblin'],
    Forest:    ['skeleton', 'giant_spider', 'treant', 'witch', 'pixie'],
    Desert:    ['raider', 'giant_scorpion', 'fire_beatle', 'mummy', 'djinn'],
    Hills:     ['troll', 'harpee', 'ogre', 'stone_golem', 'elemental'],
    Mountains: ['griffin', 'giant', 'behemoth', 'wyvern', 'titan']
};

const REGION_BOSS_IDS = {
    Plains:    'alpha_wolf',
    Forest:    'druid',
    Desert:    'sand_worm',
    Hills:     'cyclops',
    Mountains: 'ancient_dragon'
};

// =========================================================================
// STANDARDIZED EQUIPMENT CATALOG, INNATE BONUSES & LEVEL SYSTEM
// =========================================================================
const LEGACY_TEMPLATE_ID_ALIASES = {
    short_blade: 'short_sword',
    broadsword: 'axe',
    war_mace: 'hammer',
    duelist_rapier: 'rapier',
    parrying_dagger: 'dagger',
    offhand_hatchet: 'axe',
    runeblade: 'relic_sword',
    ash_bow: 'composite_bow',
    greatsword: 'longsword',
    greataxe: 'great_axe',
    mystic_staff: 'great_staff',
    sling: 'hunting_sling',
    buckler: 'buckler_shield',
    targe: 'targe_shield'
};

// Helper builders for Low-Tier, Regional-Focus Mid-Tier, and 6 Build-Combo High-Tier Armors across all 5 Slots & 5 Regions
const ARMOR_SLOT_PROGRESSION = [
    { slot: 'boots',    category: 'Boots',       handedness: 'Boots',    icon: '🥾', unlockBoss: null,     baseArmor: 2,  baseCost: 15, slotIdx: 0 },
    { slot: 'head',     category: 'Headgear',    handedness: 'Headgear', icon: '👑', unlockBoss: 'Plains', baseArmor: 6,  baseCost: 30, slotIdx: 1 },
    { slot: 'trousers', category: 'Trousers',    handedness: 'Trousers', icon: '👖', unlockBoss: 'Forest', baseArmor: 9,  baseCost: 45, slotIdx: 2 },
    { slot: 'cloak',    category: 'Cloaks',      handedness: 'Cloak',    icon: '🧥', unlockBoss: 'Desert', baseArmor: 12, baseCost: 60, slotIdx: 3 },
    { slot: 'chest',    category: 'Chestplates', handedness: 'Chest',    icon: '🥋', unlockBoss: 'Hills',  baseArmor: 18, baseCost: 85, slotIdx: 4 }
];

// Strictly increasing multipliers by Slot (0..4) and by Region (Plains..Mountains):
const LOW_TIER_MULT_BY_SLOT = [
    { Plains: 1.05, Forest: 1.10, Desert: 1.18, Hills: 1.28, Mountains: 1.40 }, // boots
    { Plains: 1.08, Forest: 1.15, Desert: 1.25, Hills: 1.38, Mountains: 1.55 }, // head
    { Plains: 1.12, Forest: 1.22, Desert: 1.35, Hills: 1.50, Mountains: 1.70 }, // trousers
    { Plains: 1.16, Forest: 1.28, Desert: 1.45, Hills: 1.65, Mountains: 1.90 }, // cloak
    { Plains: 1.22, Forest: 1.38, Desert: 1.60, Hills: 1.85, Mountains: 2.20 }  // chest
];

const MID_TIER_MULT_BY_SLOT = [
    { Plains: 1.08, Forest: 1.15, Desert: 1.24, Hills: 1.35, Mountains: 1.50 }, // boots
    { Plains: 1.12, Forest: 1.20, Desert: 1.32, Hills: 1.48, Mountains: 1.68 }, // head
    { Plains: 1.16, Forest: 1.28, Desert: 1.42, Hills: 1.60, Mountains: 1.85 }, // trousers
    { Plains: 1.20, Forest: 1.36, Desert: 1.55, Hills: 1.80, Mountains: 2.10 }, // cloak
    { Plains: 1.28, Forest: 1.50, Desert: 1.75, Hills: 2.05, Mountains: 2.45 }  // chest
];

// Dual-focus High-Tier multipliers (strictly smaller than Single-focus High-Tier multipliers at every slot & region!)
const HIGH_DUAL_MULT_BY_SLOT = [
    { Plains: 1.10, Forest: 1.18, Desert: 1.28, Hills: 1.42, Mountains: 1.60 }, // boots
    { Plains: 1.15, Forest: 1.25, Desert: 1.38, Hills: 1.55, Mountains: 1.80 }, // head
    { Plains: 1.20, Forest: 1.35, Desert: 1.50, Hills: 1.72, Mountains: 2.00 }, // trousers
    { Plains: 1.25, Forest: 1.45, Desert: 1.65, Hills: 1.92, Mountains: 2.25 }, // cloak
    { Plains: 1.35, Forest: 1.60, Desert: 1.85, Hills: 2.20, Mountains: 2.65 }  // chest
];

// Single-focus High-Tier multipliers (strictly BIGGER than Dual-focus High-Tier multipliers at every slot & region!)
const HIGH_SINGLE_MULT_BY_SLOT = [
    { Plains: 1.14, Forest: 1.24, Desert: 1.36, Hills: 1.52, Mountains: 1.74 }, // boots
    { Plains: 1.20, Forest: 1.33, Desert: 1.48, Hills: 1.68, Mountains: 1.96 }, // head
    { Plains: 1.26, Forest: 1.42, Desert: 1.60, Hills: 1.84, Mountains: 2.18 }, // trousers
    { Plains: 1.33, Forest: 1.52, Desert: 1.75, Hills: 2.04, Mountains: 2.42 }, // cloak
    { Plains: 1.42, Forest: 1.68, Desert: 1.96, Hills: 2.32, Mountains: 2.80 }  // chest
];

// CON Armor Multipliers: Ramps up much more strongly in later regions so player HP scales for longer combats!
const CON_ARMOR_MULT_BY_SLOT = [
    { Plains: 1.08, Forest: 1.22, Desert: 1.45, Hills: 1.80, Mountains: 2.30 }, // boots
    { Plains: 1.12, Forest: 1.30, Desert: 1.60, Hills: 2.05, Mountains: 2.65 }, // head
    { Plains: 1.16, Forest: 1.38, Desert: 1.75, Hills: 2.30, Mountains: 3.05 }, // trousers
    { Plains: 1.20, Forest: 1.48, Desert: 1.95, Hills: 2.65, Mountains: 3.55 }, // cloak
    { Plains: 1.26, Forest: 1.62, Desert: 2.20, Hills: 3.05, Mountains: 4.20 }  // chest
];

function buildLowTierArmorTemplate(slotIdx, templateId, name, regionNames, armorByRegion, baseCost) {
    const sDef = ARMOR_SLOT_PROGRESSION[slotIdx];
    const mults = LOW_TIER_MULT_BY_SLOT[slotIdx];
    const baseWizByReg = { Plains: 1 + Math.floor(slotIdx / 2), Forest: 2 + slotIdx, Desert: 4 + slotIdx, Hills: 6 + slotIdx * 2, Mountains: 10 + slotIdx * 3 };
    return {
        templateId,
        name,
        icon: sDef.icon,
        slot: sDef.slot,
        subtype: 'armor',
        armorTier: 'low',
        category: sDef.category,
        handedness: sDef.handedness,
        regionNames,
        shop: 'armorer',
        unlockBoss: sDef.unlockBoss,
        armor: armorByRegion.Plains,
        armorByRegion,
        statsByRegion: {
            Plains:    { wiz: baseWizByReg.Plains },
            Forest:    { wiz: baseWizByReg.Forest },
            Desert:    { wiz: baseWizByReg.Desert },
            Hills:     { wiz: baseWizByReg.Hills },
            Mountains: { wiz: baseWizByReg.Mountains }
        },
        statMultipliersByRegion: {
            Plains:    { wiz: mults.Plains },
            Forest:    { wiz: mults.Forest },
            Desert:    { wiz: mults.Desert },
            Hills:     { wiz: mults.Hills },
            Mountains: { wiz: mults.Mountains }
        },
        baseCost
    };
}

// Medium Tier Armor: Higher armor than Low Tier, small WIZ boost + town-specific regional stat focus:
// - Plains: STR (+ WIZ)
// - Forest: DEX (+ WIZ)
// - Desert: INT (+ WIZ)
// - Hills: STR + INT (+ WIZ)
// - Mountains: ALL 6 STATS (STR, DEX, INT, CON, WIZ, CHA)
function buildMidTierArmorTemplate(slotIdx, templateId, name, regionNames, armorByRegion, baseCost) {
    const sDef = ARMOR_SLOT_PROGRESSION[slotIdx];
    const mults = MID_TIER_MULT_BY_SLOT[slotIdx];
    const sBonus = slotIdx;
    return {
        templateId,
        name,
        icon: sDef.icon,
        slot: sDef.slot,
        subtype: 'armor',
        armorTier: 'mid',
        category: sDef.category,
        handedness: sDef.handedness,
        regionNames,
        shop: 'armorer',
        unlockBoss: sDef.unlockBoss,
        armor: armorByRegion.Plains,
        armorByRegion,
        statsByRegion: {
            Plains:    { str: 2 + sBonus, wiz: 1 + Math.floor(sBonus / 2) },
            Forest:    { dex: 4 + sBonus, wiz: 2 + Math.floor(sBonus / 2) },
            Desert:    { int: 7 + sBonus * 2, wiz: 3 + sBonus },
            Hills:     { str: 9 + sBonus * 2, int: 9 + sBonus * 2, wiz: 5 + sBonus },
            Mountains: { str: 12 + sBonus * 3, dex: 12 + sBonus * 3, int: 12 + sBonus * 3, con: 8 + sBonus * 2, wiz: 8 + sBonus * 2, cha: 8 + sBonus * 2 }
        },
        statMultipliersByRegion: {
            Plains:    { str: mults.Plains, wiz: mults.Plains },
            Forest:    { dex: mults.Forest, wiz: mults.Forest },
            Desert:    { int: mults.Desert, wiz: mults.Desert },
            Hills:     { str: mults.Hills, int: mults.Hills, wiz: mults.Hills },
            Mountains: { str: mults.Mountains, dex: mults.Mountains, int: mults.Mountains, con: mults.Mountains, wiz: mults.Mountains, cha: mults.Mountains }
        },
        baseCost
    };
}

// High Tier Armor Builder:
// - Every High-Tier piece has at least a small CON boost AND either a WIZ or CHA boost.
// - Single-stat focus sets ('str', 'dex', 'int') grant BIGGER flat bonuses and multipliers to their focus stat than Dual-stat focus sets ('str+dex', 'int+str', 'dex+int').
function buildHighTierArmorTemplate(opts) {
    const { slotIdx, templateId, name, icon, regionNames, focusStats, utilityStat, armorByRegion, baseCost } = opts;
    const sDef = ARMOR_SLOT_PROGRESSION[slotIdx];
    const isSingleFocus = focusStats.length === 1;
    const multTable = isSingleFocus ? HIGH_SINGLE_MULT_BY_SLOT[slotIdx] : HIGH_DUAL_MULT_BY_SLOT[slotIdx];
    const utilMultTable = LOW_TIER_MULT_BY_SLOT[slotIdx];
    const conMultTable = CON_ARMOR_MULT_BY_SLOT[slotIdx];

    // Single-stat focus flat bonuses are strictly larger than Dual-stat focus flat bonuses at every slot & region:
    const singleFlatByReg = {
        Plains:    3 + slotIdx,
        Forest:    6 + slotIdx,
        Desert:    10 + slotIdx * 2,
        Hills:     16 + slotIdx * 3,
        Mountains: 25 + slotIdx * 4
    };
    const dualFlatByReg = {
        Plains:    2 + Math.floor(slotIdx / 2),
        Forest:    4 + Math.floor(slotIdx / 2),
        Desert:    6 + slotIdx,
        Hills:     10 + slotIdx * 2,
        Mountains: 16 + slotIdx * 3
    };
    const conFlatByReg = {
        Plains:    1 + Math.floor(slotIdx / 2),
        Forest:    3 + slotIdx,
        Desert:    8 + slotIdx * 2,
        Hills:     18 + slotIdx * 3,
        Mountains: 36 + slotIdx * 6
    };
    const utilFlatByReg = {
        Plains:    1 + Math.floor(slotIdx / 3),
        Forest:    2 + Math.floor(slotIdx / 2),
        Desert:    3 + slotIdx,
        Hills:     5 + slotIdx,
        Mountains: 8 + slotIdx * 2
    };

    const statsByRegion = {};
    const statMultipliersByRegion = {};

    for (const reg of REGION_ORDER) {
        const st = {};
        const mt = {};
        const primaryFlat = isSingleFocus ? singleFlatByReg[reg] : dualFlatByReg[reg];
        const primaryMult = multTable[reg];

        for (const fKey of focusStats) {
            st[fKey] = primaryFlat;
            mt[fKey] = primaryMult;
        }
        st.con = conFlatByReg[reg];
        mt.con = conMultTable[reg];

        const uKey = utilityStat === 'cha' ? 'cha' : 'wiz';
        st[uKey] = utilFlatByReg[reg];
        mt[uKey] = utilMultTable[reg];

        statsByRegion[reg] = st;
        statMultipliersByRegion[reg] = mt;
    }

    const focusLabel = focusStats.map(s => s.toUpperCase()).join('+');
    return {
        templateId,
        name,
        icon: icon || sDef.icon,
        slot: sDef.slot,
        subtype: 'armor',
        armorTier: 'high',
        focusType: isSingleFocus ? 'single' : 'dual',
        focusStats: [...focusStats],
        utilityStat,
        category: sDef.category,
        handedness: sDef.handedness,
        regionNames,
        shop: 'armorer',
        unlockBoss: sDef.unlockBoss,
        armor: armorByRegion.Plains,
        armorByRegion,
        statsByRegion,
        statMultipliersByRegion,
        baseCost
    };
}

// Accessory Builder (Rings & Amulets):
// - In addition to Magic Armor, provides 6 build options for Rings and 6 build options for Amulets:
//   Only STR, Only DEX, Only INT, STR+DEX, INT+STR, DEX+INT.
// - Hard (flat) stats only for STR/DEX/INT (no STR/DEX/INT multipliers!), ~2-3x what you get from armor in the same store.
// - Substantial WIZ or CHA multiplier (bigger than on armors).
// - Logical attack penetration bonus: 'oppressive' for physical builds (STR, DEX, STR+DEX), 'clever' for magic builds (INT, INT+STR, DEX+INT).
const ACCESSORY_UTILITY_MULT = {
    ring:   { Plains: 1.30, Forest: 1.55, Desert: 1.90, Hills: 2.35, Mountains: 2.95 },
    amulet: { Plains: 1.40, Forest: 1.70, Desert: 2.10, Hills: 2.60, Mountains: 3.30 }
};

function buildAccessoryTemplate(opts) {
    const { slot, templateId, name, icon, regionNames, focusStats, utilityStat, attackBonus, magicArmor, baseCost } = opts;
    const isRing = slot === 'ring';
    const isSingle = focusStats.length === 1;
    const multTable = isRing ? ACCESSORY_UTILITY_MULT.ring : ACCESSORY_UTILITY_MULT.amulet;

    // Hard stats ~2.5x armor (Rings) to ~3x armor (Amulets) in the same store; Single-stat > Dual-stat
    const singleFlatByReg = isRing
        ? { Plains: 12, Forest: 21, Desert: 36, Hills: 58, Mountains: 90 }
        : { Plains: 15, Forest: 25, Desert: 44, Hills: 70, Mountains: 108 };
    const dualFlatByReg = isRing
        ? { Plains: 8,  Forest: 14, Desert: 23, Hills: 38, Mountains: 60 }
        : { Plains: 10, Forest: 17, Desert: 28, Hills: 45, Mountains: 72 };

    const statsByRegion = {};
    const statMultipliersByRegion = {};
    const uKey = utilityStat === 'cha' ? 'cha' : 'wiz';

    for (const reg of REGION_ORDER) {
        const st = {};
        const flatVal = isSingle ? singleFlatByReg[reg] : dualFlatByReg[reg];
        for (const fKey of focusStats) {
            st[fKey] = flatVal;
        }
        statsByRegion[reg] = st;
        // Only WIZ or CHA multiplier — no STR/DEX/INT modifiers!
        statMultipliersByRegion[reg] = { [uKey]: multTable[reg] };
    }

    return {
        templateId,
        name,
        icon: icon || (isRing ? '💍' : '📿'),
        slot,
        subtype: 'magic_armor',
        focusType: isSingle ? 'single' : 'dual',
        focusStats: [...focusStats],
        utilityStat: uKey,
        category: isRing ? 'Rings' : 'Amulets',
        handedness: isRing ? 'Ring' : 'Amulet',
        regionNames,
        shop: 'magician',
        unlockBoss: isRing ? 'Plains' : 'Desert',
        magicArmor,
        statsByRegion,
        statMultipliersByRegion,
        bonuses: [attackBonus],
        statCostFactor: 0.45,
        baseCost
    };
}

const BASE_EQUIPMENT_CATALOG = [
    // =========================================================================
    // WEAPONSMITH: 1H MELEE WEAPONS (Only STR, DEX, INT — 1 to 2 Innate Bonuses)
    // - Single-Stat [X, X]: wider variance, highest peak max damage.
    // - Dual-Stat [A, B]: scales off Dual Power 2*sqrt(A*B), delivering a high floor & solid consistent damage!
    // =========================================================================
    {
        templateId: 'short_sword', name: 'Short Sword', icon: '🗡️', slot: 'mainHand', subtype: 'melee_1h',
        category: '1H Weapons', handedness: '1H', canOffHand: true, isTwoHanded: false, isShopDefault: true,
        regionNames: { Plains: 'Short Sword', Forest: 'Sylvan Short Sword', Desert: 'Sunforged Short Sword', Hills: 'Titansteel Short Sword', Mountains: 'Dragonbone Short Sword' },
        shop: 'weaponsmith', unlockBoss: null,
        minStat: 'dex', minMod: 1.15, maxStat: 'str', maxMod: 1.55,
        bonuses: ['crit_chance'],
        baseCost: 16
    },
    {
        templateId: 'hammer', name: 'Hammer', icon: '🔨', slot: 'mainHand', subtype: 'melee_1h',
        category: '1H Weapons', handedness: '1H', canOffHand: true, isTwoHanded: false,
        regionNames: { Plains: 'Hammer', Forest: 'Sylvan Hammer', Desert: 'Sunforged Hammer', Hills: 'Titansteel Hammer', Mountains: 'Dragonbone Hammer' },
        shop: 'weaponsmith', unlockBoss: null,
        minStat: 'str', minMod: 0.80, maxStat: 'str', maxMod: 2.80,
        bonuses: ['stun', 'oppressive'],
        baseCost: 34
    },
    {
        templateId: 'axe', name: 'Axe', icon: '🪓', slot: 'mainHand', subtype: 'melee_1h',
        category: '1H Weapons', handedness: '1H', canOffHand: true, isTwoHanded: false,
        regionNames: { Plains: 'Axe', Forest: 'Sylvan Axe', Desert: 'Sunforged Axe', Hills: 'Titansteel Axe', Mountains: 'Dragonbone Axe' },
        shop: 'weaponsmith', unlockBoss: null,
        minStat: 'dex', minMod: 1.45, maxStat: 'str', maxMod: 2.15,
        bonuses: ['bleed', 'oppressive'],
        baseCost: 34
    },
    {
        templateId: 'scimitar', name: 'Scimitar', icon: '⚔️', slot: 'mainHand', subtype: 'melee_1h',
        category: '1H Weapons', handedness: '1H', canOffHand: true, isTwoHanded: false,
        regionNames: { Plains: 'Scimitar', Forest: 'Sylvan Scimitar', Desert: 'Sunforged Scimitar', Hills: 'Titansteel Scimitar', Mountains: 'Dragonbone Scimitar' },
        shop: 'weaponsmith', unlockBoss: null,
        minStat: 'str', minMod: 1.55, maxStat: 'dex', maxMod: 2.00,
        bonuses: ['bleed', 'double'],
        baseCost: 36
    },
    {
        templateId: 'spell_dagger', name: 'Arcane Kris', icon: '🗡️', slot: 'mainHand', subtype: 'melee_1h',
        category: '1H Weapons', handedness: '1H', canOffHand: true, isTwoHanded: false,
        regionNames: { Plains: 'Arcane Kris', Forest: 'Sylvan Kris', Desert: 'Sunforged Kris', Hills: 'Titansteel Kris', Mountains: 'Dragonbone Kris' },
        shop: 'weaponsmith', unlockBoss: null,
        minStat: 'int', minMod: 1.50, maxStat: 'dex', maxMod: 1.95,
        bonuses: ['poison', 'crit_chance'],
        baseCost: 38
    },
    {
        templateId: 'dagger', name: 'Dagger', icon: '🔪', slot: 'mainHand', subtype: 'melee_1h',
        category: '1H Weapons', handedness: '1H', canOffHand: true, isTwoHanded: false,
        regionNames: { Plains: 'Dagger', Forest: 'Sylvan Dagger', Desert: 'Sunforged Dagger', Hills: 'Titansteel Dagger', Mountains: 'Dragonbone Dagger' },
        shop: 'weaponsmith', unlockBoss: null,
        minStat: 'dex', minMod: 0.70, maxStat: 'dex', maxMod: 2.50,
        bonuses: ['poison', 'crit_damage'],
        baseCost: 40
    },
    {
        templateId: 'rapier', name: 'Rapier', icon: '🤺', slot: 'mainHand', subtype: 'melee_1h',
        category: '1H Weapons', handedness: '1H', canOffHand: true, isTwoHanded: false,
        regionNames: { Plains: 'Rapier', Forest: 'Sylvan Rapier', Desert: 'Sunforged Rapier', Hills: 'Titansteel Rapier', Mountains: 'Dragonbone Rapier' },
        shop: 'weaponsmith', unlockBoss: null,
        minStat: 'dex', minMod: 0.75, maxStat: 'dex', maxMod: 2.65,
        bonuses: ['bleed', 'double'],
        baseCost: 38
    },

    // =========================================================================
    // WEAPONSMITH: 2H MELEE WEAPONS (~Double the Innate Bonuses of 1H: 3 to 4 Bonuses, +2 Stat Pts/Lvl)
    // - Single-Stat [X, X]: War Hammer [STR], Twinblade [DEX] — swingy, highest peak damage.
    // - Dual-Stat [A, B]: Spear, Longsword, Great Axe, Runed Glaive — high floor, solid consistent damage!
    // =========================================================================
    {
        templateId: 'spear', name: 'Spear', icon: '🔱', slot: 'mainHand', subtype: 'melee_2h',
        category: '2H Weapons', handedness: '2H', canOffHand: false, isTwoHanded: true, isShopDefault: true,
        regionNames: { Plains: 'Spear', Forest: 'Sylvan Spear', Desert: 'Sunforged Spear', Hills: 'Titansteel Spear', Mountains: 'Dragonbone Spear' },
        shop: 'weaponsmith', unlockBoss: null,
        minStat: 'str', minMod: 1.90, maxStat: 'dex', maxMod: 2.50,
        bonuses: ['double', 'crit_chance', 'bleed'],
        baseCost: 45
    },
    {
        templateId: 'longsword', name: 'Longsword', icon: '🗡️', slot: 'mainHand', subtype: 'melee_2h',
        category: '2H Weapons', handedness: '2H', canOffHand: false, isTwoHanded: true,
        regionNames: { Plains: 'Longsword', Forest: 'Sylvan Longsword', Desert: 'Sunforged Longsword', Hills: 'Titansteel Longsword', Mountains: 'Dragonbone Longsword' },
        shop: 'weaponsmith', unlockBoss: 'Plains',
        minStat: 'str', minMod: 2.35, maxStat: 'dex', maxMod: 2.95,
        bonuses: ['double', 'bleed', 'crit_chance', 'crit_damage'],
        baseCost: 75
    },
    {
        templateId: 'great_axe', name: 'Great Axe', icon: '🪓', slot: 'mainHand', subtype: 'melee_2h',
        category: '2H Weapons', handedness: '2H', canOffHand: false, isTwoHanded: true,
        regionNames: { Plains: 'Great Axe', Forest: 'Sylvan Great Axe', Desert: 'Sunforged Great Axe', Hills: 'Titansteel Great Axe', Mountains: 'Dragonbone Great Axe' },
        shop: 'weaponsmith', unlockBoss: 'Plains',
        minStat: 'dex', minMod: 2.25, maxStat: 'str', maxMod: 3.35,
        bonuses: ['bleed', 'double', 'oppressive', 'crit_damage'],
        baseCost: 90
    },
    {
        templateId: 'war_hammer', name: 'War Hammer', icon: '⚒️', slot: 'mainHand', subtype: 'melee_2h',
        category: '2H Weapons', handedness: '2H', canOffHand: false, isTwoHanded: true,
        regionNames: { Plains: 'War Hammer', Forest: 'Sylvan War Hammer', Desert: 'Sunforged War Hammer', Hills: 'Titansteel War Hammer', Mountains: 'Dragonbone War Hammer' },
        shop: 'weaponsmith', unlockBoss: 'Plains',
        minStat: 'str', minMod: 1.00, maxStat: 'str', maxMod: 4.40,
        bonuses: ['stun', 'oppressive', 'unstoppable', 'crit_damage'],
        baseCost: 85
    },
    {
        templateId: 'runed_glaive', name: 'Runed Glaive', icon: '🔱', slot: 'mainHand', subtype: 'melee_2h',
        category: '2H Weapons', handedness: '2H', canOffHand: false, isTwoHanded: true,
        regionNames: { Plains: 'Runed Glaive', Forest: 'Sylvan Glaive', Desert: 'Sunforged Glaive', Hills: 'Titansteel Glaive', Mountains: 'Dragonbone Glaive' },
        shop: 'weaponsmith', unlockBoss: 'Plains',
        minStat: 'str', minMod: 2.35, maxStat: 'int', maxMod: 3.15,
        bonuses: ['oppressive', 'crit_damage', 'unstoppable', 'stun'],
        baseCost: 88
    },
    {
        templateId: 'twinblade', name: 'Twinblade', icon: '⚔️', slot: 'mainHand', subtype: 'melee_2h',
        category: '2H Weapons', handedness: '2H', canOffHand: false, isTwoHanded: true,
        regionNames: { Plains: 'Twinblade', Forest: 'Sylvan Twinblade', Desert: 'Sunforged Twinblade', Hills: 'Titansteel Twinblade', Mountains: 'Dragonbone Twinblade' },
        shop: 'weaponsmith', unlockBoss: 'Plains',
        minStat: 'dex', minMod: 0.90, maxStat: 'dex', maxMod: 4.10,
        bonuses: ['double', 'bleed', 'poison', 'crit_chance'],
        baseCost: 82
    },

    // =========================================================================
    // WEAPONSMITH: 2H RANGED WEAPONS [Normal] [Ranged] (3 to 4 Innate Bonuses, +2 Stat Pts/Lvl)
    // - Ranged volley shots hit harder than comparable 2H Melee, while close-range follow-up attacks afterwards are weaker.
    // - Composite Bow [DEX, DEX]: Single-Stat sniper with high peak shots & DEX volley chains.
    // - Sling / Great Bow / Spellbow: Dual-Stat ranged weapons with solid, consistent volleys!
    // =========================================================================
    {
        templateId: 'hunting_sling', name: 'Sling', icon: '🏹', slot: 'mainHand', subtype: 'sling',
        category: 'Ranged Weapons', handedness: '2H Ranged', canOffHand: false, isRanged: true, isTwoHanded: true, isShopDefault: true,
        regionNames: { Plains: 'Sling', Forest: 'Sylvan Sling', Desert: 'Sunforged Sling', Hills: 'Titansteel Sling', Mountains: 'Dragonbone Sling' },
        shop: 'weaponsmith', unlockBoss: null,
        minStat: 'int', minMod: 0.95, maxStat: 'dex', maxMod: 1.30,
        rangedMinStat: 'dex', rangedMinMod: 2.10, rangedMaxStat: 'int', rangedMaxMod: 2.75,
        freeAttacks: 1, extraAttackStat: 'dex',
        bonuses: ['stun', 'double', 'crit_chance'],
        baseCost: 22
    },
    {
        templateId: 'composite_bow', name: 'Composite Bow', icon: '🏹', slot: 'mainHand', subtype: 'bow',
        category: 'Ranged Weapons', handedness: '2H Ranged', canOffHand: false, isRanged: true, isTwoHanded: true, requiresArrows: false,
        regionNames: { Plains: 'Composite Bow', Forest: 'Sylvan Composite Bow', Desert: 'Sunforged Composite Bow', Hills: 'Titansteel Composite Bow', Mountains: 'Dragonbone Composite Bow' },
        shop: 'weaponsmith', unlockBoss: 'Plains',
        minStat: 'dex', minMod: 0.65, maxStat: 'dex', maxMod: 2.05,
        rangedMinStat: 'dex', rangedMinMod: 1.30, rangedMaxStat: 'dex', rangedMaxMod: 4.60,
        freeAttacks: 1, extraAttackStat: 'dex',
        bonuses: ['double', 'bleed', 'crit_chance', 'oppressive'],
        baseCost: 60
    },
    {
        templateId: 'great_bow', name: 'Great Bow', icon: '🏹', slot: 'mainHand', subtype: 'bow',
        category: 'Ranged Weapons', handedness: '2H Ranged', canOffHand: false, isRanged: true, isTwoHanded: true, requiresArrows: false,
        regionNames: { Plains: 'Great Bow', Forest: 'Sylvan Great Bow', Desert: 'Sunforged Great Bow', Hills: 'Titansteel Great Bow', Mountains: 'Dragonbone Great Bow' },
        shop: 'weaponsmith', unlockBoss: 'Plains',
        minStat: 'dex', minMod: 1.20, maxStat: 'str', maxMod: 1.70,
        rangedMinStat: 'str', rangedMinMod: 2.60, rangedMaxStat: 'dex', rangedMaxMod: 3.55,
        freeAttacks: 1, extraAttackStat: 'dex',
        bonuses: ['oppressive', 'unstoppable', 'stun', 'crit_damage'],
        baseCost: 75
    },
    {
        templateId: 'arcane_bow', name: 'Spellbow', icon: '🏹', slot: 'mainHand', subtype: 'bow',
        category: 'Ranged Weapons', handedness: '2H Ranged', canOffHand: false, isRanged: true, isTwoHanded: true, requiresArrows: false,
        regionNames: { Plains: 'Spellbow', Forest: 'Sylvan Spellbow', Desert: 'Sunforged Spellbow', Hills: 'Titansteel Spellbow', Mountains: 'Dragonbone Spellbow' },
        shop: 'weaponsmith', unlockBoss: 'Plains',
        minStat: 'dex', minMod: 1.20, maxStat: 'int', maxMod: 1.60,
        rangedMinStat: 'int', rangedMinMod: 2.65, rangedMaxStat: 'dex', rangedMaxMod: 3.40,
        freeAttacks: 1, extraAttackStat: 'dex',
        bonuses: ['oppressive', 'double', 'poison', 'crit_chance'],
        baseCost: 70
    },
    {
        templateId: 'wooden_arrows', name: 'Wooden Arrows', icon: '🪶', slot: 'offHand', subtype: 'arrows',
        category: 'Ranged Weapons', handedness: 'Off-Hand Quiver', canOffHand: false, isTwoHanded: false,
        regionNames: { Plains: 'Wooden Arrows', Forest: 'Sylvan Arrows', Desert: 'Sunforged Arrows', Hills: 'Titansteel Arrows', Mountains: 'Dragonbone Arrows' },
        shop: null, unlockBoss: 'Plains',
        minStat: 'dex', minMod: 0.6, maxStat: 'dex', maxMod: 1.2,
        bonuses: ['crit_chance'],
        baseCost: 25
    },
    {
        templateId: 'bodkin_arrows', name: 'Bodkin Arrows', icon: '💘', slot: 'offHand', subtype: 'arrows',
        category: 'Ranged Weapons', handedness: 'Off-Hand Quiver', canOffHand: false, isTwoHanded: false,
        regionNames: { Plains: 'Bodkin Arrows', Forest: 'Sylvan Bodkin Arrows', Desert: 'Sunforged Bodkin Arrows', Hills: 'Titansteel Bodkin Arrows', Mountains: 'Dragonbone Bodkin Arrows' },
        shop: null, unlockBoss: 'Plains',
        minStat: 'dex', minMod: 0.55, maxStat: 'str', maxMod: 0.90,
        bonuses: ['oppressive'],
        baseCost: 50
    },

    // =========================================================================
    // MAGICIAN: MAGIC WEAPONS [Normal] [Ranged] (1H = 2 Bonuses, 2H = 4 Bonuses)
    // - Massive opening Magic Free Shot, with weaker follow-up attacks afterwards (most pronounced on 2H Magic!).
    // - Archmage Staff [INT, INT] opening shot delivers the highest single-hit damage potential in the entire game.
    // =========================================================================
    {
        templateId: 'staff', name: 'Staff', icon: '🪄', slot: 'mainHand', subtype: 'staff',
        category: '1H Magic Weapons', handedness: '1H', canOffHand: true, isTwoHanded: false, isRanged: true, hasMagicRangedShot: true, damageType: 'magical', isShopDefault: true,
        regionNames: { Plains: 'Staff', Forest: 'Sylvan Staff', Desert: 'Sunforged Staff', Hills: 'Titansteel Staff', Mountains: 'Dragonbone Staff' },
        shop: 'magician', unlockBoss: null,
        minStat: 'int', minMod: 0.55, maxStat: 'int', maxMod: 1.95,
        rangedMinStat: 'int', rangedMinMod: 1.30, rangedMaxStat: 'int', rangedMaxMod: 3.40,
        freeAttacks: 1, extraAttackStat: null,
        bonuses: ['clever', 'crit_chance'],
        baseCost: 35
    },
    {
        templateId: 'relic_sword', name: 'Relic Sword', icon: '🔮', slot: 'mainHand', subtype: 'staff',
        category: '1H Magic Weapons', handedness: '1H', canOffHand: true, isTwoHanded: false, isRanged: true, hasMagicRangedShot: true, damageType: 'magical',
        regionNames: { Plains: 'Relic Sword', Forest: 'Sylvan Relic Sword', Desert: 'Sunforged Relic Sword', Hills: 'Titansteel Relic Sword', Mountains: 'Dragonbone Relic Sword' },
        shop: 'magician', unlockBoss: null,
        minStat: 'str', minMod: 1.15, maxStat: 'int', maxMod: 1.55,
        rangedMinStat: 'str', rangedMinMod: 1.95, rangedMaxStat: 'int', rangedMaxMod: 2.65,
        freeAttacks: 1, extraAttackStat: null,
        bonuses: ['double', 'bleed'],
        baseCost: 45
    },
    {
        templateId: 'mystic_wand', name: 'Runed Wand', icon: '🪄', slot: 'mainHand', subtype: 'staff',
        category: '1H Magic Weapons', handedness: '1H', canOffHand: true, isTwoHanded: false, isRanged: true, hasMagicRangedShot: true, damageType: 'magical',
        regionNames: { Plains: 'Runed Wand', Forest: 'Sylvan Wand', Desert: 'Sunforged Wand', Hills: 'Titansteel Wand', Mountains: 'Dragonbone Wand' },
        shop: 'magician', unlockBoss: null,
        minStat: 'dex', minMod: 1.10, maxStat: 'int', maxMod: 1.45,
        rangedMinStat: 'dex', rangedMinMod: 1.95, rangedMaxStat: 'int', rangedMaxMod: 2.55,
        freeAttacks: 1, extraAttackStat: null,
        bonuses: ['poison', 'double'],
        baseCost: 42
    },
    {
        templateId: 'great_staff', name: 'Great Staff', icon: '🪄', slot: 'mainHand', subtype: 'staff',
        category: '2H Magic Weapons', handedness: '2H', canOffHand: false, isTwoHanded: true, isRanged: true, hasMagicRangedShot: true, damageType: 'magical',
        regionNames: { Plains: 'Great Staff', Forest: 'Sylvan Great Staff', Desert: 'Sunforged Great Staff', Hills: 'Titansteel Great Staff', Mountains: 'Dragonbone Great Staff' },
        shop: 'magician', unlockBoss: 'Plains',
        minStat: 'str', minMod: 1.05, maxStat: 'int', maxMod: 1.50,
        rangedMinStat: 'str', rangedMinMod: 3.30, rangedMaxStat: 'int', rangedMaxMod: 4.50,
        freeAttacks: 1, extraAttackStat: null,
        bonuses: ['clever', 'stun', 'crit_damage', 'crit_chance'],
        baseCost: 85
    },
    {
        templateId: 'tome', name: 'Tome', icon: '📖', slot: 'mainHand', subtype: 'staff',
        category: '2H Magic Weapons', handedness: '2H', canOffHand: false, isTwoHanded: true, isRanged: true, hasMagicRangedShot: true, damageType: 'magical',
        regionNames: { Plains: 'Tome', Forest: 'Sylvan Tome', Desert: 'Sunforged Tome', Hills: 'Titansteel Tome', Mountains: 'Dragonbone Tome' },
        shop: 'magician', unlockBoss: 'Plains',
        minStat: 'dex', minMod: 1.10, maxStat: 'int', maxMod: 1.40,
        rangedMinStat: 'dex', rangedMinMod: 3.45, rangedMaxStat: 'int', rangedMaxMod: 4.25,
        freeAttacks: 1, extraAttackStat: null,
        bonuses: ['poison', 'stun', 'bleed', 'double'],
        baseCost: 90
    },
    {
        templateId: 'archmage_staff', name: 'Archmage Staff', icon: '🌟', slot: 'mainHand', subtype: 'staff',
        category: '2H Magic Weapons', handedness: '2H', canOffHand: false, isTwoHanded: true, isRanged: true, hasMagicRangedShot: true, damageType: 'magical',
        regionNames: { Plains: 'Archmage Staff', Forest: 'Sylvan Archstaff', Desert: 'Sunforged Archstaff', Hills: 'Titansteel Archstaff', Mountains: 'Dragonbone Archstaff' },
        shop: 'magician', unlockBoss: 'Plains',
        minStat: 'int', minMod: 0.55, maxStat: 'int', maxMod: 1.85,
        rangedMinStat: 'int', rangedMinMod: 2.40, rangedMaxStat: 'int', rangedMaxMod: 6.40,
        freeAttacks: 1, extraAttackStat: null,
        bonuses: ['clever', 'crit_chance', 'crit_damage', 'unstoppable'],
        baseCost: 95
    },

    // =========================================================================
    // ARMORER: SHIELDS [Block rate] [Negate] (CON still applies to shields + new INT options!)
    // - Buckler [DEX] [DEX+CON] Bleed
    // - Targe [DEX] [DEX+CON] Stun
    // - Kite Shield [DEX] [STR+CON]
    // - Tower Shield [STR] [STR+CON]
    // - Spellguard Buckler [INT] [INT+CON] Poison
    // - Runic Kite Shield [DEX] [INT+CON] Clever
    // - Arcane Aegis Shield [INT] [INT+CON] Stun
    // =========================================================================
    {
        templateId: 'buckler_shield', name: 'Buckler', icon: '🛡️', slot: 'offHand', subtype: 'shield',
        category: 'Shields', handedness: 'Off-Hand Shield',
        regionNames: { Plains: 'Buckler', Forest: 'Sylvan Buckler', Desert: 'Sunforged Buckler', Hills: 'Titansteel Buckler', Mountains: 'Dragonbone Buckler' },
        shop: 'armorer', unlockBoss: 'Plains',
        blockStat: 'dex', blockChanceMod: 0.025, blockMitigationPct: 0.25,
        negateStat1: 'dex', negate1Mod: 0.35, negateStat2: 'con', negate2Mod: 0.10,
        dexMod: 0.35, conMod: 0.10,
        bonuses: ['bleed'],
        baseCost: 45
    },
    {
        templateId: 'targe_shield', name: 'Targe', icon: '🛡️', slot: 'offHand', subtype: 'shield',
        category: 'Shields', handedness: 'Off-Hand Shield',
        regionNames: { Plains: 'Targe', Forest: 'Sylvan Targe', Desert: 'Sunforged Targe', Hills: 'Titansteel Targe', Mountains: 'Dragonbone Targe' },
        shop: 'armorer', unlockBoss: 'Plains',
        blockStat: 'dex', blockChanceMod: 0.028, blockMitigationPct: 0.30,
        negateStat1: 'dex', negate1Mod: 0.30, negateStat2: 'con', negate2Mod: 0.20,
        dexMod: 0.30, conMod: 0.20,
        bonuses: ['stun'],
        baseCost: 52
    },
    {
        templateId: 'kite_shield', name: 'Kite Shield', icon: '🛡️', slot: 'offHand', subtype: 'shield',
        category: 'Shields', handedness: 'Off-Hand Shield',
        regionNames: { Plains: 'Kite Shield', Forest: 'Sylvan Kite Shield', Desert: 'Sunforged Kite Shield', Hills: 'Titansteel Kite Shield', Mountains: 'Dragonbone Kite Shield' },
        shop: 'armorer', unlockBoss: 'Plains',
        blockStat: 'dex', blockChanceMod: 0.032, blockMitigationPct: 0.35,
        negateStat1: 'str', negate1Mod: 0.20, negateStat2: 'con', negate2Mod: 0.35,
        dexMod: 0.20, conMod: 0.35,
        bonuses: [],
        baseCost: 62
    },
    {
        templateId: 'tower_shield', name: 'Tower Shield', icon: '🛡️', slot: 'offHand', subtype: 'shield',
        category: 'Shields', handedness: 'Off-Hand Shield',
        regionNames: { Plains: 'Tower Shield', Forest: 'Sylvan Tower Shield', Desert: 'Sunforged Tower Shield', Hills: 'Titansteel Tower Shield', Mountains: 'Dragonbone Tower Shield' },
        shop: 'armorer', unlockBoss: 'Plains',
        blockStat: 'str', blockChanceMod: 0.035, blockMitigationPct: 0.40,
        negateStat1: 'str', negate1Mod: 0.15, negateStat2: 'con', negate2Mod: 0.45,
        dexMod: 0.15, conMod: 0.45,
        bonuses: [],
        baseCost: 75
    },
    {
        templateId: 'spellguard_buckler', name: 'Spellguard Buckler', icon: '🔮', slot: 'offHand', subtype: 'shield',
        category: 'Shields', handedness: 'Off-Hand Shield',
        regionNames: { Plains: 'Spellguard Buckler', Forest: 'Sylvan Spellbuckler', Desert: 'Sunforged Spellbuckler', Hills: 'Titansteel Spellbuckler', Mountains: 'Dragonbone Spellbuckler' },
        shop: 'armorer', unlockBoss: 'Plains',
        blockStat: 'int', blockChanceMod: 0.026, blockMitigationPct: 0.25,
        negateStat1: 'int', negate1Mod: 0.35, negateStat2: 'con', negate2Mod: 0.15,
        dexMod: 0.35, conMod: 0.15,
        bonuses: ['poison'],
        baseCost: 50
    },
    {
        templateId: 'runic_kiteshield', name: 'Runic Kite Shield', icon: '🛡️', slot: 'offHand', subtype: 'shield',
        category: 'Shields', handedness: 'Off-Hand Shield',
        regionNames: { Plains: 'Runic Kite Shield', Forest: 'Sylvan Runeshield', Desert: 'Sunforged Runeshield', Hills: 'Titansteel Runeshield', Mountains: 'Dragonbone Runeshield' },
        shop: 'armorer', unlockBoss: 'Plains',
        blockStat: 'dex', blockChanceMod: 0.030, blockMitigationPct: 0.35,
        negateStat1: 'int', negate1Mod: 0.25, negateStat2: 'con', negate2Mod: 0.35,
        dexMod: 0.25, conMod: 0.35,
        bonuses: ['clever'],
        baseCost: 65
    },
    {
        templateId: 'aegis_tower_shield', name: 'Arcane Aegis', icon: '🛡️', slot: 'offHand', subtype: 'shield',
        category: 'Shields', handedness: 'Off-Hand Shield',
        regionNames: { Plains: 'Arcane Aegis', Forest: 'Sylvan Aegis', Desert: 'Sunforged Aegis', Hills: 'Titansteel Aegis', Mountains: 'Dragonbone Aegis' },
        shop: 'armorer', unlockBoss: 'Plains',
        blockStat: 'int', blockChanceMod: 0.034, blockMitigationPct: 0.40,
        negateStat1: 'int', negate1Mod: 0.20, negateStat2: 'con', negate2Mod: 0.45,
        dexMod: 0.20, conMod: 0.45,
        bonuses: ['stun'],
        baseCost: 78
    },

    // =========================================================================
    // ARMORER: LOW-COST TIER (Small Armor, Small WIZ Boost across all 5 Slots)
    // =========================================================================
    buildLowTierArmorTemplate(0, 'leather_boots', 'Initiate Boots', {
        Plains: 'Leather Boots', Forest: 'Barkskin Boots', Desert: 'Dune Striders', Hills: 'Crag Boots', Mountains: 'Drakeskin Boots'
    }, { Plains: 2, Forest: 10, Desert: 28, Hills: 65, Mountains: 145 }, 15),
    buildLowTierArmorTemplate(1, 'scout_hood', 'Initiate Cap', {
        Plains: 'Leather Cap', Forest: 'Ranger Hood', Desert: 'Nomad Turban', Hills: 'Highland Coif', Mountains: 'Drakehide Helm'
    }, { Plains: 6, Forest: 20, Desert: 52, Hills: 120, Mountains: 260 }, 30),
    buildLowTierArmorTemplate(2, 'ranger_trousers', 'Initiate Trousers', {
        Plains: 'Padded Breeches', Forest: 'Reinforced Trousers', Desert: 'Dune Legwraps', Hills: 'Crag Chausses', Mountains: 'Scaleskin Leggings'
    }, { Plains: 8, Forest: 26, Desert: 68, Hills: 155, Mountains: 330 }, 45),
    buildLowTierArmorTemplate(3, 'warden_cloak', 'Initiate Cloak', {
        Plains: 'Traveler Cloak', Forest: 'Leafweave Cloak', Desert: 'Warden Cloak', Hills: 'Windbreaker Mantle', Mountains: 'Wyrmhide Cloak'
    }, { Plains: 10, Forest: 32, Desert: 82, Hills: 185, Mountains: 390 }, 55),
    buildLowTierArmorTemplate(4, 'plate_chest', 'Initiate Tunic', {
        Plains: 'Brigandine Vest', Forest: 'Barkmail Hauberk', Desert: 'Lamellar Cuirass', Hills: 'Warlord Chestplate', Mountains: 'Drakescale Hauberk'
    }, { Plains: 16, Forest: 50, Desert: 125, Hills: 280, Mountains: 590 }, 85),

    // =========================================================================
    // ARMORER: MEDIUM-COST TIER (Higher Armor, Small WIZ + Regional Stat Focus)
    // - Plains: STR + WIZ | Forest: DEX + WIZ | Desert: INT + WIZ | Hills: STR + INT + WIZ | Mountains: ALL 6 STATS
    // =========================================================================
    buildMidTierArmorTemplate(0, 'iron_greaves', 'Regional Greaves', {
        Plains: 'Iron Greaves', Forest: 'Ironwood Greaves', Desert: 'Obsidian Greaves', Hills: 'Granite Sabatons', Mountains: 'Adamant Greaves'
    }, { Plains: 10, Forest: 30, Desert: 75, Hills: 165, Mountains: 350 }, 55),
    buildMidTierArmorTemplate(1, 'knight_helm', 'Regional Greathelm', {
        Plains: 'Knight Greathelm', Forest: 'Ironbark Greathelm', Desert: 'Colossus Helm', Hills: 'Citadel Greathelm', Mountains: 'Impervious Dragonhelm'
    }, { Plains: 22, Forest: 65, Desert: 150, Hills: 330, Mountains: 700 }, 95),
    buildMidTierArmorTemplate(2, 'plate_cuisses', 'Regional Cuisses', {
        Plains: 'Iron Cuisses', Forest: 'Heartwood Cuisses', Desert: 'Sunplate Legguards', Hills: 'Fortress Cuisses', Mountains: 'Adamant Legplates'
    }, { Plains: 30, Forest: 85, Desert: 195, Hills: 420, Mountains: 880 }, 130),
    buildMidTierArmorTemplate(3, 'fortress_drape', 'Regional Greatcloak', {
        Plains: 'Chain-Lined Cloak', Forest: 'Thornmail Cloak', Desert: 'Sandstorm Greatcloak', Hills: 'Stoneguard Drape', Mountains: 'Dragonscale Greatcloak'
    }, { Plains: 38, Forest: 105, Desert: 240, Hills: 520, Mountains: 1080 }, 165),
    buildMidTierArmorTemplate(4, 'citadel_plate', 'Regional Full Plate', {
        Plains: 'Full Iron Plate', Forest: 'Elderwood Full Plate', Desert: 'Gilded Bastion Plate', Hills: 'Citadel Full Plate', Mountains: 'Unbreakable Dragonplate'
    }, { Plains: 60, Forest: 165, Desert: 375, Hills: 810, Mountains: 1680 }, 240),

    // =========================================================================
    // ARMORER: HIGH-COST TIER — SET 1: ONLY STR (+CON +CHA) (Bigger STR bonus than multi-stat sets!)
    // =========================================================================
    buildHighTierArmorTemplate({
        slotIdx: 0, templateId: 'brawler_boots', name: 'Warlord Sabatons', icon: '🥾',
        focusStats: ['str'], utilityStat: 'cha',
        regionNames: { Plains: 'Brawler Treads', Forest: 'Warden Warboots', Desert: 'Sandcrusher Sabatons', Hills: 'Juggernaut Treads', Mountains: 'Dragonforged Sabatons' },
        armorByRegion: { Plains: 14, Forest: 42, Desert: 100, Hills: 220, Mountains: 460 }, baseCost: 90
    }),
    buildHighTierArmorTemplate({
        slotIdx: 1, templateId: 'warlord_helm', name: 'Warlord Greathelm', icon: '👑',
        focusStats: ['str'], utilityStat: 'cha',
        regionNames: { Plains: 'Brawler Barbute', Forest: 'Staghorn Helm', Desert: 'Warlord Casque', Hills: 'Goliath Warhelm', Mountains: 'Dragoncrest Visor' },
        armorByRegion: { Plains: 32, Forest: 90, Desert: 205, Hills: 440, Mountains: 920 }, baseCost: 150
    }),
    buildHighTierArmorTemplate({
        slotIdx: 2, templateId: 'vanguard_tassets', name: 'Warlord Tassets', icon: '👖',
        focusStats: ['str'], utilityStat: 'cha',
        regionNames: { Plains: 'Militia Tassets', Forest: 'Berserker Legguards', Desert: 'Gladiator Tassets', Hills: 'Titan Legplates', Mountains: 'Warlord Cuisses' },
        armorByRegion: { Plains: 42, Forest: 115, Desert: 260, Hills: 560, Mountains: 1160 }, baseCost: 195
    }),
    buildHighTierArmorTemplate({
        slotIdx: 3, templateId: 'warlord_cloak', name: 'Warlord Mantle', icon: '🧥',
        focusStats: ['str'], utilityStat: 'cha',
        regionNames: { Plains: 'Warlord Cape', Forest: 'Oakheart Warcloak', Desert: 'Conqueror Drape', Hills: 'Colossus Mantle', Mountains: 'Dragonslayer Greatcloak' },
        armorByRegion: { Plains: 52, Forest: 140, Desert: 320, Hills: 680, Mountains: 1400 }, baseCost: 240
    }),
    buildHighTierArmorTemplate({
        slotIdx: 4, templateId: 'titan_cuirass', name: 'Warlord Cuirass', icon: '🥋',
        focusStats: ['str'], utilityStat: 'cha',
        regionNames: { Plains: 'Champion Breastplate', Forest: 'Oaken Warplate', Desert: 'Pharaoh Cuirass', Hills: 'Titan Harness', Mountains: 'Dragonlord Chestplate' },
        armorByRegion: { Plains: 85, Forest: 225, Desert: 510, Hills: 1080, Mountains: 2250 }, baseCost: 340
    }),

    // =========================================================================
    // ARMORER: HIGH-COST TIER — SET 2: ONLY DEX (+CON +CHA) (Bigger DEX bonus than multi-stat sets!)
    // =========================================================================
    buildHighTierArmorTemplate({
        slotIdx: 0, templateId: 'windrunner_boots', name: 'Windrunner Boots', icon: '🥾',
        focusStats: ['dex'], utilityStat: 'cha',
        regionNames: { Plains: 'Fleetfoot Boots', Forest: 'Windrunner Treads', Desert: 'Zephyr Striders', Hills: 'Gale Sabatons', Mountains: 'Dragonwing Treads' },
        armorByRegion: { Plains: 12, Forest: 36, Desert: 85, Hills: 185, Mountains: 390 }, baseCost: 85
    }),
    buildHighTierArmorTemplate({
        slotIdx: 1, templateId: 'windrunner_hood', name: 'Windrunner Visor', icon: '👑',
        focusStats: ['dex'], utilityStat: 'cha',
        regionNames: { Plains: 'Fleetfoot Hood', Forest: 'Windrunner Cowl', Desert: 'Zephyr Mask', Hills: 'Gale Crest', Mountains: 'Dragonwing Visor' },
        armorByRegion: { Plains: 26, Forest: 72, Desert: 165, Hills: 355, Mountains: 740 }, baseCost: 140
    }),
    buildHighTierArmorTemplate({
        slotIdx: 2, templateId: 'windrunner_trousers', name: 'Windrunner Leggings', icon: '👖',
        focusStats: ['dex'], utilityStat: 'cha',
        regionNames: { Plains: 'Fleetfoot Breeches', Forest: 'Windrunner Leggings', Desert: 'Zephyr Chausses', Hills: 'Gale Legguards', Mountains: 'Dragonwing Cuisses' },
        armorByRegion: { Plains: 34, Forest: 94, Desert: 215, Hills: 460, Mountains: 960 }, baseCost: 180
    }),
    buildHighTierArmorTemplate({
        slotIdx: 3, templateId: 'stalker_mantle', name: 'Windrunner Mantle', icon: '🧥',
        focusStats: ['dex'], utilityStat: 'cha',
        regionNames: { Plains: 'Rogue Cape', Forest: 'Nightstalker Shroud', Desert: 'Mirage Mantle', Hills: 'Harpy-Feather Cloak', Mountains: 'Shadowwing Drape' },
        armorByRegion: { Plains: 44, Forest: 120, Desert: 270, Hills: 580, Mountains: 1200 }, baseCost: 225
    }),
    buildHighTierArmorTemplate({
        slotIdx: 4, templateId: 'windrunner_vest', name: 'Windrunner Cuirass', icon: '🥋',
        focusStats: ['dex'], utilityStat: 'cha',
        regionNames: { Plains: 'Fleetfoot Jerkin', Forest: 'Windrunner Harness', Desert: 'Zephyr Mail', Hills: 'Gale Breastplate', Mountains: 'Dragonwing Cuirass' },
        armorByRegion: { Plains: 70, Forest: 185, Desert: 420, Hills: 900, Mountains: 1860 }, baseCost: 315
    }),

    // =========================================================================
    // ARMORER: HIGH-COST TIER — SET 3: ONLY INT (+CON +WIZ) (Bigger INT bonus than multi-stat sets!)
    // =========================================================================
    buildHighTierArmorTemplate({
        slotIdx: 0, templateId: 'archmage_boots', name: 'Archmage Slippers', icon: '👢',
        focusStats: ['int'], utilityStat: 'wiz',
        regionNames: { Plains: 'Sage Slippers', Forest: 'Sylvan Spellshoes', Desert: 'Sunweaver Sandals', Hills: 'Runelord Treads', Mountains: 'Dragonmind Striders' },
        armorByRegion: { Plains: 10, Forest: 30, Desert: 72, Hills: 155, Mountains: 330 }, baseCost: 85
    }),
    buildHighTierArmorTemplate({
        slotIdx: 1, templateId: 'sage_circlet', name: 'Archmage Crown', icon: '👑',
        focusStats: ['int'], utilityStat: 'wiz',
        regionNames: { Plains: 'Scholar Circlet', Forest: 'Feywoven Diadem', Desert: 'Oracle Crown', Hills: 'Runesage Mitre', Mountains: 'Celestial Crown' },
        armorByRegion: { Plains: 22, Forest: 62, Desert: 142, Hills: 310, Mountains: 650 }, baseCost: 140
    }),
    buildHighTierArmorTemplate({
        slotIdx: 2, templateId: 'mystic_leggings', name: 'Archmage Leggings', icon: '👖',
        focusStats: ['int'], utilityStat: 'wiz',
        regionNames: { Plains: 'Silk Trousers', Forest: 'Spellweave Leggings', Desert: 'Djinn Pantaloons', Hills: 'Runic Legwraps', Mountains: 'Astral Leggings' },
        armorByRegion: { Plains: 30, Forest: 82, Desert: 188, Hills: 405, Mountains: 840 }, baseCost: 180
    }),
    buildHighTierArmorTemplate({
        slotIdx: 3, templateId: 'archmage_cloak', name: 'Archmage Mantle', icon: '🧥',
        focusStats: ['int'], utilityStat: 'wiz',
        regionNames: { Plains: 'Acolyte Shawl', Forest: 'Druidic Mantle', Desert: 'Vizier Vestment', Hills: 'Elemental Shroud', Mountains: 'Cosmic Mantle' },
        armorByRegion: { Plains: 38, Forest: 104, Desert: 238, Hills: 510, Mountains: 1060 }, baseCost: 225
    }),
    buildHighTierArmorTemplate({
        slotIdx: 4, templateId: 'archmage_robe', name: 'Archmage Vestments', icon: '🥋',
        focusStats: ['int'], utilityStat: 'wiz',
        regionNames: { Plains: 'Archmage Robe', Forest: 'Sylvan Archrobe', Desert: 'Sunforged Vestments', Hills: 'Runelord Raiment', Mountains: 'Dragonmind Raiment' },
        armorByRegion: { Plains: 62, Forest: 165, Desert: 375, Hills: 800, Mountains: 1660 }, baseCost: 315
    }),

    // =========================================================================
    // ARMORER: HIGH-COST TIER — SET 4: STR + DEX (+CON +CHA)
    // =========================================================================
    buildHighTierArmorTemplate({
        slotIdx: 0, templateId: 'skirmisher_boots', name: 'Skirmisher Greaves', icon: '🥾',
        focusStats: ['str', 'dex'], utilityStat: 'cha',
        regionNames: { Plains: 'Duelist Boots', Forest: 'Skirmisher Treads', Desert: 'Dervish Sabatons', Hills: 'Valkyrie Greaves', Mountains: 'Drakehunter Treads' },
        armorByRegion: { Plains: 13, Forest: 39, Desert: 92, Hills: 200, Mountains: 420 }, baseCost: 88
    }),
    buildHighTierArmorTemplate({
        slotIdx: 1, templateId: 'skirmisher_helm', name: 'Skirmisher Helm', icon: '👑',
        focusStats: ['str', 'dex'], utilityStat: 'cha',
        regionNames: { Plains: 'Duelist Helm', Forest: 'Skirmisher Crest', Desert: 'Dervish Casque', Hills: 'Valkyrie Visor', Mountains: 'Drakehunter Greathelm' },
        armorByRegion: { Plains: 28, Forest: 80, Desert: 185, Hills: 395, Mountains: 820 }, baseCost: 145
    }),
    buildHighTierArmorTemplate({
        slotIdx: 2, templateId: 'skirmisher_tassets', name: 'Skirmisher Tassets', icon: '👖',
        focusStats: ['str', 'dex'], utilityStat: 'cha',
        regionNames: { Plains: 'Duelist Tassets', Forest: 'Skirmisher Cuisses', Desert: 'Dervish Legguards', Hills: 'Valkyrie Tassets', Mountains: 'Drakehunter Legplates' },
        armorByRegion: { Plains: 38, Forest: 105, Desert: 238, Hills: 510, Mountains: 1060 }, baseCost: 188
    }),
    buildHighTierArmorTemplate({
        slotIdx: 3, templateId: 'skirmisher_cloak', name: 'Skirmisher Cloak', icon: '🧥',
        focusStats: ['str', 'dex'], utilityStat: 'cha',
        regionNames: { Plains: 'Duelist Cloak', Forest: 'Skirmisher Mantle', Desert: 'Dervish Drape', Hills: 'Valkyrie Greatcloak', Mountains: 'Drakehunter Mantle' },
        armorByRegion: { Plains: 48, Forest: 130, Desert: 295, Hills: 630, Mountains: 1300 }, baseCost: 232
    }),
    buildHighTierArmorTemplate({
        slotIdx: 4, templateId: 'skirmisher_cuirass', name: 'Skirmisher Cuirass', icon: '🥋',
        focusStats: ['str', 'dex'], utilityStat: 'cha',
        regionNames: { Plains: 'Duelist Breastplate', Forest: 'Skirmisher Hauberk', Desert: 'Dervish Cuirass', Hills: 'Valkyrie Warplate', Mountains: 'Drakehunter Cuirass' },
        armorByRegion: { Plains: 76, Forest: 205, Desert: 465, Hills: 990, Mountains: 2050 }, baseCost: 328
    }),

    // =========================================================================
    // ARMORER: HIGH-COST TIER — SET 5: INT + STR (+CON +WIZ)
    // =========================================================================
    buildHighTierArmorTemplate({
        slotIdx: 0, templateId: 'inquisitor_boots', name: 'Runeknight Sabatons', icon: '🥾',
        focusStats: ['int', 'str'], utilityStat: 'wiz',
        regionNames: { Plains: 'Templar Sabatons', Forest: 'Runeknight Treads', Desert: 'Sunpaladin Greaves', Hills: 'Inquisitor Sabatons', Mountains: 'Dragonknight Sabatons' },
        armorByRegion: { Plains: 13, Forest: 40, Desert: 95, Hills: 208, Mountains: 435 }, baseCost: 88
    }),
    buildHighTierArmorTemplate({
        slotIdx: 1, templateId: 'inquisitor_helm', name: 'Runeknight Helm', icon: '👑',
        focusStats: ['int', 'str'], utilityStat: 'wiz',
        regionNames: { Plains: 'Templar Barbute', Forest: 'Runeknight Helm', Desert: 'Sunpaladin Casque', Hills: 'Inquisitor Greathelm', Mountains: 'Dragonknight Visor' },
        armorByRegion: { Plains: 29, Forest: 82, Desert: 190, Hills: 410, Mountains: 850 }, baseCost: 145
    }),
    buildHighTierArmorTemplate({
        slotIdx: 2, templateId: 'inquisitor_greaves', name: 'Runeknight Cuisses', icon: '👖',
        focusStats: ['int', 'str'], utilityStat: 'wiz',
        regionNames: { Plains: 'Templar Cuisses', Forest: 'Runeknight Tassets', Desert: 'Sunpaladin Legguards', Hills: 'Inquisitor Cuisses', Mountains: 'Dragonknight Legplates' },
        armorByRegion: { Plains: 39, Forest: 108, Desert: 245, Hills: 525, Mountains: 1090 }, baseCost: 188
    }),
    buildHighTierArmorTemplate({
        slotIdx: 3, templateId: 'inquisitor_mantle', name: 'Runeknight Mantle', icon: '🧥',
        focusStats: ['int', 'str'], utilityStat: 'wiz',
        regionNames: { Plains: 'Templar Drape', Forest: 'Runeknight Mantle', Desert: 'Sunpaladin Cloak', Hills: 'Inquisitor Greatcloak', Mountains: 'Dragonknight Drape' },
        armorByRegion: { Plains: 49, Forest: 132, Desert: 300, Hills: 645, Mountains: 1340 }, baseCost: 232
    }),
    buildHighTierArmorTemplate({
        slotIdx: 4, templateId: 'inquisitor_plate', name: 'Runeknight Cuirass', icon: '🥋',
        focusStats: ['int', 'str'], utilityStat: 'wiz',
        regionNames: { Plains: 'Templar Breastplate', Forest: 'Runeknight Warplate', Desert: 'Sunpaladin Cuirass', Hills: 'Inquisitor Full Plate', Mountains: 'Dragonknight Cuirass' },
        armorByRegion: { Plains: 78, Forest: 210, Desert: 475, Hills: 1020, Mountains: 2100 }, baseCost: 328
    }),

    // =========================================================================
    // ARMORER: HIGH-COST TIER — SET 6: DEX + INT (+CON +WIZ)
    // =========================================================================
    buildHighTierArmorTemplate({
        slotIdx: 0, templateId: 'mystic_boots', name: 'Spellweaver Boots', icon: '👢',
        focusStats: ['dex', 'int'], utilityStat: 'wiz',
        regionNames: { Plains: 'Magic Slippers', Forest: 'Feystep Boots', Desert: 'Mirage Sandals', Hills: 'Stormrunner Boots', Mountains: 'Archon Striders' },
        armorByRegion: { Plains: 11, Forest: 33, Desert: 78, Hills: 170, Mountains: 360 }, baseCost: 85
    }),
    buildHighTierArmorTemplate({
        slotIdx: 1, templateId: 'spellweaver_crown', name: 'Spellweaver Diadem', icon: '👑',
        focusStats: ['dex', 'int'], utilityStat: 'wiz',
        regionNames: { Plains: 'Spellweaver Hood', Forest: 'Feystep Diadem', Desert: 'Mirage Circlet', Hills: 'Stormrunner Crown', Mountains: 'Archon Diadem' },
        armorByRegion: { Plains: 24, Forest: 68, Desert: 155, Hills: 335, Mountains: 700 }, baseCost: 140
    }),
    buildHighTierArmorTemplate({
        slotIdx: 2, templateId: 'spellweaver_leggings', name: 'Spellweaver Leggings', icon: '👖',
        focusStats: ['dex', 'int'], utilityStat: 'wiz',
        regionNames: { Plains: 'Spellweaver Breeches', Forest: 'Feystep Leggings', Desert: 'Mirage Legwraps', Hills: 'Stormrunner Chausses', Mountains: 'Archon Leggings' },
        armorByRegion: { Plains: 32, Forest: 88, Desert: 200, Hills: 430, Mountains: 900 }, baseCost: 180
    }),
    buildHighTierArmorTemplate({
        slotIdx: 3, templateId: 'spellweaver_cloak', name: 'Spellweaver Mantle', icon: '🧥',
        focusStats: ['dex', 'int'], utilityStat: 'wiz',
        regionNames: { Plains: 'Spellweaver Cloak', Forest: 'Feystep Shroud', Desert: 'Mirage Cloak', Hills: 'Stormrunner Mantle', Mountains: 'Archon Greatcloak' },
        armorByRegion: { Plains: 40, Forest: 110, Desert: 250, Hills: 540, Mountains: 1120 }, baseCost: 225
    }),
    buildHighTierArmorTemplate({
        slotIdx: 4, templateId: 'spellsword_mail', name: 'Battlemage Vestments', icon: '🥋',
        focusStats: ['dex', 'int'], utilityStat: 'wiz',
        regionNames: { Plains: 'Mageweave Tunic', Forest: 'Archdruid Robes', Desert: 'Djinn Silk Mail', Hills: 'Tempest Battlerobe', Mountains: 'Celestial Armor' },
        armorByRegion: { Plains: 66, Forest: 175, Desert: 400, Hills: 850, Mountains: 1760 }, baseCost: 315
    }),

    // =========================================================================
    // MAGICIAN: RINGS & AMULETS (6 Build Focuses Each: Magic Armor + Hard Stats 2-3x Armor + WIZ/CHA Mult + Oppressive/Clever)
    // =========================================================================
    buildAccessoryTemplate({
        slot: 'ring', templateId: 'brawler_ring', name: 'Warlord Ring', icon: '💍',
        focusStats: ['str'], utilityStat: 'cha', attackBonus: 'oppressive', magicArmor: 10, baseCost: 125,
        regionNames: { Plains: 'Brawler Signet', Forest: 'Warden Signet', Desert: 'Sandcrusher Ring', Hills: 'Juggernaut Band', Mountains: 'Dragonlord Signet' }
    }),
    buildAccessoryTemplate({
        slot: 'ring', templateId: 'windrunner_ring', name: 'Windrunner Ring', icon: '💍',
        focusStats: ['dex'], utilityStat: 'cha', attackBonus: 'oppressive', magicArmor: 10, baseCost: 125,
        regionNames: { Plains: 'Fleetfoot Ring', Forest: 'Windrunner Band', Desert: 'Zephyr Ring', Hills: 'Gale Signet', Mountains: 'Dragonwing Ring' }
    }),
    buildAccessoryTemplate({
        slot: 'ring', templateId: 'enchanted_ring', name: 'Ward Ring', icon: '💍',
        focusStats: ['int'], utilityStat: 'wiz', attackBonus: 'clever', magicArmor: 12, baseCost: 125,
        regionNames: { Plains: 'Copper Ward Ring', Forest: 'Emerald Ward Ring', Desert: 'Ruby Scarab Ring', Hills: 'Sapphire Runering', Mountains: 'Dragonheart Signet' }
    }),
    buildAccessoryTemplate({
        slot: 'ring', templateId: 'skirmisher_ring', name: 'Skirmisher Ring', icon: '💍',
        focusStats: ['str', 'dex'], utilityStat: 'cha', attackBonus: 'oppressive', magicArmor: 10, baseCost: 125,
        regionNames: { Plains: 'Duelist Band', Forest: 'Skirmisher Ring', Desert: 'Dervish Signet', Hills: 'Valkyrie Ring', Mountains: 'Drakehunter Signet' }
    }),
    buildAccessoryTemplate({
        slot: 'ring', templateId: 'inquisitor_ring', name: 'Runeknight Ring', icon: '💍',
        focusStats: ['int', 'str'], utilityStat: 'wiz', attackBonus: 'clever', magicArmor: 11, baseCost: 125,
        regionNames: { Plains: 'Templar Signet', Forest: 'Runeknight Band', Desert: 'Sunpaladin Ring', Hills: 'Inquisitor Signet', Mountains: 'Dragonknight Ring' }
    }),
    buildAccessoryTemplate({
        slot: 'ring', templateId: 'spellweaver_ring', name: 'Spellweaver Ring', icon: '💍',
        focusStats: ['dex', 'int'], utilityStat: 'wiz', attackBonus: 'clever', magicArmor: 11, baseCost: 125,
        regionNames: { Plains: 'Spellweaver Band', Forest: 'Feystep Ring', Desert: 'Mirage Signet', Hills: 'Stormrunner Ring', Mountains: 'Archon Signet' }
    }),

    buildAccessoryTemplate({
        slot: 'amulet', templateId: 'brawler_amulet', name: 'Warlord Amulet', icon: '📿',
        focusStats: ['str'], utilityStat: 'cha', attackBonus: 'oppressive', magicArmor: 34, baseCost: 280,
        regionNames: { Plains: 'Brawler Pendant', Forest: 'Warden Talisman', Desert: 'Sandcrusher Torc', Hills: 'Juggernaut Medallion', Mountains: 'Dragonlord Amulet' }
    }),
    buildAccessoryTemplate({
        slot: 'amulet', templateId: 'windrunner_amulet', name: 'Windrunner Amulet', icon: '📿',
        focusStats: ['dex'], utilityStat: 'cha', attackBonus: 'oppressive', magicArmor: 34, baseCost: 280,
        regionNames: { Plains: 'Fleetfoot Charm', Forest: 'Windrunner Pendant', Desert: 'Zephyr Talisman', Hills: 'Gale Medallion', Mountains: 'Dragonwing Amulet' }
    }),
    buildAccessoryTemplate({
        slot: 'amulet', templateId: 'arcane_amulet', name: 'Arcane Amulet', icon: '📿',
        focusStats: ['int'], utilityStat: 'wiz', attackBonus: 'clever', magicArmor: 36, baseCost: 280,
        regionNames: { Plains: 'Charm Pendant', Forest: 'Sylvan Talisman', Desert: 'Arcane Amulet', Hills: 'Stormstone Medallion', Mountains: 'Eye of the Dragon' }
    }),
    buildAccessoryTemplate({
        slot: 'amulet', templateId: 'skirmisher_amulet', name: 'Skirmisher Amulet', icon: '📿',
        focusStats: ['str', 'dex'], utilityStat: 'cha', attackBonus: 'oppressive', magicArmor: 34, baseCost: 280,
        regionNames: { Plains: 'Duelist Pendant', Forest: 'Skirmisher Talisman', Desert: 'Dervish Amulet', Hills: 'Valkyrie Medallion', Mountains: 'Drakehunter Amulet' }
    }),
    buildAccessoryTemplate({
        slot: 'amulet', templateId: 'inquisitor_amulet', name: 'Runeknight Amulet', icon: '📿',
        focusStats: ['int', 'str'], utilityStat: 'wiz', attackBonus: 'clever', magicArmor: 35, baseCost: 280,
        regionNames: { Plains: 'Templar Pendant', Forest: 'Runeknight Talisman', Desert: 'Sunpaladin Amulet', Hills: 'Inquisitor Medallion', Mountains: 'Dragonknight Amulet' }
    }),
    buildAccessoryTemplate({
        slot: 'amulet', templateId: 'spellweaver_amulet', name: 'Spellweaver Amulet', icon: '📿',
        focusStats: ['dex', 'int'], utilityStat: 'wiz', attackBonus: 'clever', magicArmor: 35, baseCost: 280,
        regionNames: { Plains: 'Spellweaver Pendant', Forest: 'Feystep Talisman', Desert: 'Mirage Amulet', Hills: 'Stormrunner Medallion', Mountains: 'Archon Amulet' }
    })
];

// Regional scaling:
// - `wepMult` scales weapon base modifiers gradually so player damage does not turn into a 1-shot fest
// - `mult` scales shield & magic armor base values
// - All equipment in all shops starts at Level 1 with 0 EXP (`baseLevel: 1`), and grows per level based on regional Tier (1..5)!
// - `costMult` scales item prices EXACTLY with the region's 32x enemy gold growth (Plains 1x -> Forest 32x -> Desert 1,024x -> Hills 32,768x -> Mountains 1,048,576x)
const REGION_TIER_PREFIXES = {
    Plains:    { prefix: 'Iron',       mult: 1.0,  wepMult: 1.0,  baseLevel: 1, costMult: 1.0 },
    Forest:    { prefix: 'Sylvan',     mult: 1.8,  wepMult: 1.35, baseLevel: 1, costMult: 32.0 },
    Desert:    { prefix: 'Sunforged',  mult: 3.2,  wepMult: 1.85, baseLevel: 1, costMult: 1024.0 },
    Hills:     { prefix: 'Titansteel', mult: 6.0,  wepMult: 2.5,  baseLevel: 1, costMult: 32768.0 },
    Mountains: { prefix: 'Dragonbone', mult: 11.0, wepMult: 3.4,  baseLevel: 1, costMult: 1048576.0 }
};

class EquipmentFactory {
    static getRegionTier(region = 'Plains') {
        const idx = REGION_ORDER.indexOf(region);
        return idx >= 0 ? (idx + 1) : 1;
    }

    static getItemTier(item) {
        if (!item) return 1;
        if (typeof item.tier === 'number' && item.tier >= 1) return item.tier;
        return EquipmentFactory.getRegionTier(item.region || 'Plains');
    }

    static getAvailableEnhancementsForRegion(region = 'Plains', isWeapon = false) {
        const idx = Math.max(0, REGION_ORDER.indexOf(region));
        const list = ['brutal'];
        if (idx >= 1) list.push('enchanted');
        if (idx >= 2) list.push('masterwork');
        if (idx >= 3 && isWeapon) list.push('runic');
        if (idx >= 4) list.push('ancient');
        return list;
    }

    static createInitialInnateBonuses(bonusKeys = []) {
        const map = {};
        for (const key of bonusKeys) {
            if (key === 'bleed') {
                map.bleed = { lvl: 1, level: 1, chanceLvl: 20, dmgLvl: 1 };
            } else if (key === 'poison') {
                map.poison = { lvl: 1, level: 1, chanceLvl: 1 };
            } else if (INNATE_BONUS_DEFS[key]) {
                map[key] = { lvl: 1, level: 1 };
            }
        }
        return map;
    }

    // 2H Weapons (including 2H Fists, 2H Melee, 2H Ranged, and 2H Magic weapons) gain 2 weapon stat points per level instead of 1!
    static getStatPointsPerLevelForItem(item) {
        if (!item) return 1;
        const isWeapon = item.slot === 'mainHand' || item.canOffHand || item.subtype === 'unarmed' || item.subtype === 'offhand_weapon' || item.subtype === 'arrows';
        return (isWeapon && item.isTwoHanded) ? 2 : 1;
    }

    static cloneInnateBonuses(innateBonuses = {}) {
        const out = {};
        for (const [k, v] of Object.entries(innateBonuses || {})) {
            if (v && typeof v === 'object') {
                out[k] = { ...v };
            }
        }
        return out;
    }

    static getInnateBonusesSignature(item) {
        if (!item || !item.innateBonuses) return '';
        const keys = Object.keys(item.innateBonuses).sort();
        return keys.map(k => {
            const b = item.innateBonuses[k];
            if (!b) return k;
            const partStr = Object.keys(b).sort().map(pk => `${pk}:${b[pk]}`).join('.');
            return `${k}(${partStr})`;
        }).join(';');
    }

    static getEnhancementSignature(item) {
        if (!item) return '';
        const enhPart = Array.isArray(item.enhancements) && item.enhancements.length > 0
            ? item.enhancements.slice().sort().join(',')
            : '';
        return enhPart;
    }

    static getItemExactSignature(item) {
        if (!item) return '';
        return `${item.canonicalTemplateId || item.templateId || item.id || ''}|${item.region || 'Plains'}|${EquipmentFactory.getEnhancementSignature(item)}`;
    }

    // Build the pool of upgradeable stats/bonus-parts that the piece of equipment ALREADY has:
    // - Weapons (including Fists): minMod (+0.1*T), maxMod (+0.2*T), or any innate bonus part (+1 LVL)
    // - Shields: blockChanceMod (+0.5%*T), lower negate stat multiplier (+0.1*T), higher negate stat multiplier (+0.2*T), or any innate bonus part (+1 LVL)
    // - Armor / Magic Armor: armor (+5*T), any flat stat bonus it already has (+1*T), or any stat multiplier it already has (+0.05*T)
    static getUpgradePoolForItem(item, masteredAttribute = null) {
        if (!item) return [];
        const pool = [];
        const tier = EquipmentFactory.getItemTier(item);
        const isWeapon = item.slot === 'mainHand' || item.canOffHand || item.subtype === 'unarmed' || item.subtype === 'offhand_weapon' || item.subtype === 'arrows';
        const isShield = item.subtype === 'shield';
        const isArmor = item.subtype === 'armor' || (item.baseArmor && item.baseArmor > 0);
        const isMagicArmor = item.subtype === 'magic_armor' || (item.baseMagicArmor && item.baseMagicArmor > 0);

        if (isWeapon) {
            const m1Stat = (item.minStat || 'dex').toUpperCase();
            const m2Stat = (item.maxStat || 'str').toUpperCase();
            const isDual = m1Stat !== m2Stat;
            pool.push({
                type: 'minMod',
                label: `${isDual ? `${m1Stat}+${m2Stat}` : m1Stat} Min +${Number((0.1 * tier).toFixed(2))}×`
            });
            pool.push({
                type: 'maxMod',
                label: `${isDual ? `${m1Stat}+${m2Stat}` : m2Stat} Max +${Number((0.2 * tier).toFixed(2))}×`
            });
        } else if (isShield) {
            const n1Base = item.baseNegate1Mod !== undefined ? item.baseNegate1Mod : (item.negate1Mod || 0);
            const n2Base = item.baseNegate2Mod !== undefined ? item.baseNegate2Mod : (item.negate2Mod || 0);
            const neg1Step = n1Base <= n2Base ? Number((0.1 * tier).toFixed(2)) : Number((0.2 * tier).toFixed(2));
            const neg2Step = n1Base <= n2Base ? Number((0.2 * tier).toFixed(2)) : Number((0.1 * tier).toFixed(2));

            pool.push({
                type: 'blockChanceMod',
                label: `${(item.blockStat || 'dex').toUpperCase()} Block +${Number((0.5 * tier).toFixed(1))}%`
            });
            if ((item.blockMitigationPct || 0) < 0.85 - 1e-6) {
                pool.push({
                    type: 'blockMitigationPct',
                    label: `Block Red. +1%`
                });
            }
            pool.push({
                type: 'negate1Mod',
                step: neg1Step,
                label: `${(item.negateStat1 || 'dex').toUpperCase()} Negate +${neg1Step}×`
            });
            pool.push({
                type: 'negate2Mod',
                step: neg2Step,
                label: `${(item.negateStat2 || 'con').toUpperCase()} Negate +${neg2Step}×`
            });
        } else if (isArmor || isMagicArmor) {
            if (isArmor && (item.baseArmor > 0 || item.armor > 0)) {
                pool.push({
                    type: 'armor',
                    label: `+${5 * tier} Armor`
                });
            }
            if (isMagicArmor && (item.baseMagicArmor > 0 || item.magicArmor > 0)) {
                pool.push({
                    type: 'magicArmor',
                    label: `+${5 * tier} Magic Armor`
                });
            }
            if (item.statBonuses && typeof item.statBonuses === 'object') {
                for (const [statKey, val] of Object.entries(item.statBonuses)) {
                    if (typeof val === 'number' && val > 0) {
                        pool.push({
                            type: 'statBonus',
                            statKey,
                            label: `+${1 * tier} ${statKey.toUpperCase()}`
                        });
                    }
                }
            }
            if (item.statMultipliers && typeof item.statMultipliers === 'object') {
                for (const [statKey, val] of Object.entries(item.statMultipliers)) {
                    if (typeof val === 'number' && val > 1) {
                        pool.push({
                            type: 'statMult',
                            statKey,
                            label: `+${Number((0.05 * tier).toFixed(2))}× ${statKey.toUpperCase()} Mult`
                        });
                    }
                }
            }
        }

        if (item.bonuses && item.innateBonuses) {
            for (const bKey of item.bonuses) {
                // If player mastered a single attribute via Djinn wish, ONLY that attribute can ever receive levels!
                if (masteredAttribute && bKey !== masteredAttribute) continue;
                const def = INNATE_BONUS_DEFS[bKey];
                if (!def || !item.innateBonuses[bKey]) continue;
                for (const partKey of def.parts) {
                    pool.push({
                        type: 'bonus',
                        bonusKey: bKey,
                        partKey,
                        label: def.parts.length > 1 ? `${def.name} (${partKey.replace('Lvl', '')})` : def.name
                    });
                }
            }
        }
        return pool;
    }

    // Apply a single random stat or bonus-part upgrade to any piece of Equipment (Weapon, Shield, Armor, Magic Armor, Fists)
    // Growth scales by the item's regional Tier (Plains = Tier 1, Forest = Tier 2, Desert = Tier 3, Hills = Tier 4, Mountains = Tier 5):
    // - Weapons: Min +0.1*T, Max +0.2*T (or +1 LVL to an innate bonus part)
    // - Shields: Block +0.5%*T (+0.005*T), lower negate stat +0.1*T, higher negate stat +0.2*T (or +1 LVL to an innate bonus part)
    // - Armor: +5*T Armor, +1*T to a flat stat it already has, or +0.05*T to a stat multiplier it already has
    static applyRandomStatOrBonusUpgrade(item, rng = Math.random, incrementItemLevel = false, masteredAttribute = null) {
        if (!item) return null;
        const pool = EquipmentFactory.getUpgradePoolForItem(item, masteredAttribute);
        if (pool.length === 0) return null;

        const tier = EquipmentFactory.getItemTier(item);
        const idx = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
        const pick = pool[idx];

        if (pick.type === 'minMod') {
            item.minModUpgrades = (item.minModUpgrades || 0) + 1;
            const step = Number((0.1 * tier).toFixed(2));
            item.minMod = Number(((item.minMod || 0) + step).toFixed(2));
            if (item.rangedMinMod > 0) {
                item.rangedMinMod = Number((item.rangedMinMod + step).toFixed(2));
            }
        } else if (pick.type === 'maxMod') {
            item.maxModUpgrades = (item.maxModUpgrades || 0) + 1;
            const step = Number((0.2 * tier).toFixed(2));
            item.maxMod = Number(((item.maxMod || 0) + step).toFixed(2));
            if (item.rangedMaxMod > 0) {
                item.rangedMaxMod = Number((item.rangedMaxMod + step).toFixed(2));
            }
        } else if (pick.type === 'blockChanceMod') {
            item.blockModUpgrades = (item.blockModUpgrades || 0) + 1;
            const step = Number((0.005 * tier).toFixed(4));
            item.blockChanceMod = Number(((item.blockChanceMod || 0) + step).toFixed(4));
        } else if (pick.type === 'blockMitigationPct') {
            item.blockMitPctUpgrades = (item.blockMitPctUpgrades || 0) + 1;
            item.blockMitigationPct = Math.min(0.85, Number(((item.blockMitigationPct || 0.25) + 0.01).toFixed(4)));
        } else if (pick.type === 'negate1Mod') {
            item.negate1Upgrades = (item.negate1Upgrades || 0) + 1;
            const n1Base = item.baseNegate1Mod !== undefined ? item.baseNegate1Mod : (item.negate1Mod || 0);
            const n2Base = item.baseNegate2Mod !== undefined ? item.baseNegate2Mod : (item.negate2Mod || 0);
            const step = pick.step !== undefined ? pick.step : (n1Base <= n2Base ? Number((0.1 * tier).toFixed(2)) : Number((0.2 * tier).toFixed(2)));
            item.negate1Mod = Number(((item.negate1Mod || 0) + step).toFixed(2));
            item.dexMod = item.negate1Mod;
        } else if (pick.type === 'negate2Mod') {
            item.negate2Upgrades = (item.negate2Upgrades || 0) + 1;
            const n1Base = item.baseNegate1Mod !== undefined ? item.baseNegate1Mod : (item.negate1Mod || 0);
            const n2Base = item.baseNegate2Mod !== undefined ? item.baseNegate2Mod : (item.negate2Mod || 0);
            const step = pick.step !== undefined ? pick.step : (n1Base <= n2Base ? Number((0.2 * tier).toFixed(2)) : Number((0.1 * tier).toFixed(2)));
            item.negate2Mod = Number(((item.negate2Mod || 0) + step).toFixed(2));
            item.conMod = item.negate2Mod;
        } else if (pick.type === 'armor') {
            item.armorUpgrades = (item.armorUpgrades || 0) + 1;
            item.baseArmor = (item.baseArmor || 0) + (5 * tier);
        } else if (pick.type === 'magicArmor') {
            item.magicArmorUpgrades = (item.magicArmorUpgrades || 0) + 1;
            item.baseMagicArmor = (item.baseMagicArmor || 0) + (5 * tier);
        } else if (pick.type === 'statBonus' && item.statBonuses) {
            if (!item.statBonusUpgrades) item.statBonusUpgrades = {};
            item.statBonusUpgrades[pick.statKey] = (item.statBonusUpgrades[pick.statKey] || 0) + 1;
            item.statBonuses[pick.statKey] = (item.statBonuses[pick.statKey] || 0) + (1 * tier);
        } else if (pick.type === 'statMult' && item.statMultipliers) {
            if (!item.statMultUpgrades) item.statMultUpgrades = {};
            item.statMultUpgrades[pick.statKey] = (item.statMultUpgrades[pick.statKey] || 0) + 1;
            const step = Number((0.05 * tier).toFixed(4));
            item.statMultipliers[pick.statKey] = Number(((item.statMultipliers[pick.statKey] || 1) + step).toFixed(4));
        } else if (pick.type === 'bonus' && item.innateBonuses && item.innateBonuses[pick.bonusKey]) {
            if (!item.bonusUpgrades) item.bonusUpgrades = {};
            item.bonusUpgrades[pick.bonusKey] = (item.bonusUpgrades[pick.bonusKey] || 0) + 1;
            const bObj = item.innateBonuses[pick.bonusKey];
            const curVal = (pick.partKey === 'lvl' || pick.partKey === 'level')
                ? (bObj.level || bObj.lvl || bObj.dmgLvl || bObj.chanceLvl || 1)
                : (bObj[pick.partKey] || 1);
            const nextVal = curVal + 1;
            bObj[pick.partKey] = nextVal;
            if (pick.partKey === 'lvl' || pick.partKey === 'level') {
                bObj.lvl = nextVal;
                bObj.level = nextVal;
                if (pick.bonusKey === 'bleed') bObj.dmgLvl = nextVal;
                if (pick.bonusKey === 'poison') bObj.chanceLvl = nextVal;
            }
        }

        if (incrementItemLevel) {
            item.level = (item.level || 1) + 1;
        }
        if (!item.upgradeHistory) item.upgradeHistory = [];
        item.upgradeHistory.push(pick.label);
        EquipmentFactory.recomputeItemNameAndStats(item);
        return pick;
    }

    // Returns a structured breakdown of what the item's level-ups have upgraded:
    // e.g. [{ key: 'bonus_poison', label: 'Poison', count: 3, text: 'Poison +3' }, { key: 'minMod', label: 'Min Dmg', count: 1, text: 'Min Dmg +1' }]
    static getItemUpgradeBreakdown(item) {
        if (!item) return [];
        const tier = EquipmentFactory.getItemTier(item);
        const list = [];

        const minCount = item.minModUpgrades || ((item.baseMinMod !== undefined && item.minMod > item.baseMinMod + 1e-6)
            ? Math.max(0, Math.round((item.minMod - item.baseMinMod) / (0.1 * tier)))
            : 0);
        if (minCount > 0) {
            list.push({ key: 'minMod', label: 'Min Dmg', count: minCount, text: `Min Dmg +${minCount}` });
        }

        const maxCount = item.maxModUpgrades || ((item.baseMaxMod !== undefined && item.maxMod > item.baseMaxMod + 1e-6)
            ? Math.max(0, Math.round((item.maxMod - item.baseMaxMod) / (0.2 * tier)))
            : 0);
        if (maxCount > 0) {
            list.push({ key: 'maxMod', label: 'Max Dmg', count: maxCount, text: `Max Dmg +${maxCount}` });
        }

        if (item.innateBonuses && typeof item.innateBonuses === 'object') {
            for (const [bKey, bObj] of Object.entries(item.innateBonuses)) {
                if (!bObj) continue;
                const def = INNATE_BONUS_DEFS[bKey];
                const bName = def ? def.name : bKey;
                const curLvl = (typeof Player !== 'undefined' && typeof Player.getItemBonusLevel === 'function')
                    ? Player.getItemBonusLevel(item, bKey)
                    : (bObj.lvl || bObj.level || 1);
                const tracked = (item.bonusUpgrades && item.bonusUpgrades[bKey]) ? item.bonusUpgrades[bKey] : 0;
                const bCount = Math.max(tracked, Math.max(0, curLvl - 1));
                if (bCount > 0) {
                    list.push({ key: `bonus_${bKey}`, label: bName, count: bCount, text: `${bName} +${bCount}` });
                }
            }
        }

        const blkCount = item.blockModUpgrades || ((item.baseBlockChanceMod !== undefined && item.blockChanceMod > item.baseBlockChanceMod + 1e-6)
            ? Math.max(0, Math.round((item.blockChanceMod - item.baseBlockChanceMod) / (0.005 * tier)))
            : 0);
        if (blkCount > 0) {
            list.push({ key: 'blockChanceMod', label: 'Block', count: blkCount, text: `Block +${blkCount}` });
        }
        if ((item.blockMitPctUpgrades || 0) > 0) {
            list.push({ key: 'blockMitigationPct', label: 'Block Red.', count: item.blockMitPctUpgrades, text: `Block Red. +${item.blockMitPctUpgrades}%` });
        }

        if ((item.negate1Upgrades || 0) > 0) {
            const lbl = `${(item.negateStat1 || 'dex').toUpperCase()} Negate`;
            list.push({ key: 'negate1Mod', label: lbl, count: item.negate1Upgrades, text: `${lbl} +${item.negate1Upgrades}` });
        }
        if ((item.negate2Upgrades || 0) > 0) {
            const lbl = `${(item.negateStat2 || 'con').toUpperCase()} Negate`;
            list.push({ key: 'negate2Mod', label: lbl, count: item.negate2Upgrades, text: `${lbl} +${item.negate2Upgrades}` });
        }
        if ((item.armorUpgrades || 0) > 0) {
            list.push({ key: 'armor', label: 'Armor', count: item.armorUpgrades, text: `Armor +${item.armorUpgrades}` });
        }
        if ((item.magicArmorUpgrades || 0) > 0) {
            list.push({ key: 'magicArmor', label: 'M.Armor', count: item.magicArmorUpgrades, text: `M.Armor +${item.magicArmorUpgrades}` });
        }

        if (item.statBonusUpgrades && typeof item.statBonusUpgrades === 'object') {
            for (const [sk, cnt] of Object.entries(item.statBonusUpgrades)) {
                if (cnt > 0) {
                    list.push({ key: `stat_${sk}`, label: sk.toUpperCase(), count: cnt, text: `${sk.toUpperCase()} +${cnt}` });
                }
            }
        }
        if (item.statMultUpgrades && typeof item.statMultUpgrades === 'object') {
            for (const [sk, cnt] of Object.entries(item.statMultUpgrades)) {
                if (cnt > 0) {
                    list.push({ key: `mult_${sk}`, label: `${sk.toUpperCase()} Mult`, count: cnt, text: `${sk.toUpperCase()} Mult +${cnt}` });
                }
            }
        }

        list.sort((a, b) => b.count - a.count);
        return list;
    }

    static formatItemUpgradesShort(item) {
        const list = EquipmentFactory.getItemUpgradeBreakdown(item);
        return list.map(u => u.text).join(', ');
    }

    static getBaseExpForItem(item) {
        const base = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.equipmentBaseLevelExp) ? GAME_CONFIG.equipmentBaseLevelExp : 100;
        const isEnchanted = !!(item && Array.isArray(item.enhancements) && item.enhancements.includes('enchanted'));
        return isEnchanted ? Math.max(1, round1(base * 0.5)) : base;
    }

    // Grant EXP to a piece of equipment (including Fists):
    // Initial level-up cost is 100 EXP (or 50 EXP if Enchanted); each subsequent level costs 2x the previous cost.
    // 2H Weapons gain 2 weapon stat points per level instead of 1!
    static gainItemExp(item, gainedExp, rng = Math.random, masteredAttribute = null) {
        if (!item || gainedExp <= 0) return { levelsGained: 0, upgrades: [] };
        if (typeof item.exp !== 'number') item.exp = 0;
        if (typeof item.totalExp !== 'number') item.totalExp = 0;
        if (typeof item.expToNextLevel !== 'number' || item.expToNextLevel <= 0) {
            item.expToNextLevel = EquipmentFactory.getBaseExpForItem(item);
        }

        const addExp = round1(gainedExp);
        item.exp = round1(item.exp + addExp);
        item.totalExp = round1(item.totalExp + addExp);

        const mult = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.equipmentLevelExpMultiplier) ? GAME_CONFIG.equipmentLevelExpMultiplier : 2;
        const ptsPerLvl = EquipmentFactory.getStatPointsPerLevelForItem(item);
        let levelsGained = 0;
        const upgrades = [];

        while (item.exp >= item.expToNextLevel - 1e-9) {
            const req = item.expToNextLevel;
            item.exp = Math.max(0, round1(item.exp - req));
            item.expToNextLevel = round1(req * mult);
            item.level = (item.level || 1) + 1;
            levelsGained += 1;
            for (let p = 0; p < ptsPerLvl; p++) {
                const upg = EquipmentFactory.applyRandomStatOrBonusUpgrade(item, rng, false, masteredAttribute);
                if (upg) upgrades.push(upg.label);
            }
        }

        return {
            item,
            levelsGained,
            statPointsGained: upgrades.length,
            newLevel: item.level || 1,
            upgrades
        };
    }

    // Djinn Wish ("Crown of Perfection"): Apply all 5 enhancements (even locked ones like Runic & Ancient) and bind the item forever.
    static applyAllEnhancementsAndBind(item, rng = Math.random) {
        if (!item) return null;
        const allEnh = ['brutal', 'enchanted', 'masterwork', 'runic', 'ancient'];
        for (const enh of allEnh) {
            EquipmentFactory.applyEnhancementToItem(item, enh, rng);
        }
        item.lockedByDjinn = true;
        EquipmentFactory.recomputeItemNameAndStats(item);
        return item;
    }

    // Djinn Wish ("Master One Attribute"):
    // - If `item` has `focusAttr`: transfers ALL attribute upgrade levels on this item into `focusAttr` and resets all other attributes to 0 upgrade levels (base Lv.1).
    // - If `item` does NOT have `focusAttr`: strips all attribute upgrade levels on this item back to 0 upgrade levels (base Lv.1).
    static applyMasteredAttributeToItem(item, focusAttr) {
        if (!item || !focusAttr || !item.innateBonuses || typeof item.innateBonuses !== 'object') {
            return { transferred: 0, lost: 0 };
        }
        const bonuses = Array.isArray(item.bonuses) ? item.bonuses : Object.keys(item.innateBonuses);
        const hasFocus = bonuses.includes(focusAttr) && !!item.innateBonuses[focusAttr];
        if (!item.bonusUpgrades) item.bonusUpgrades = {};

        let totalAttrUpgrades = 0;
        for (const bKey of Object.keys(item.innateBonuses)) {
            const bObj = item.innateBonuses[bKey];
            if (!bObj) continue;
            const curLvl = (typeof Player !== 'undefined' && typeof Player.getItemBonusLevel === 'function')
                ? Player.getItemBonusLevel(item, bKey)
                : Math.max(bObj.level || 0, bObj.lvl || 0, bObj.dmgLvl || 0, bObj.chanceLvl || 0, 1);
            const tracked = item.bonusUpgrades[bKey] || 0;
            const upgCount = Math.max(tracked, Math.max(0, curLvl - 1));
            totalAttrUpgrades += upgCount;
        }

        const setBonusLevel = (bKey, newLvl) => {
            const bObj = item.innateBonuses[bKey];
            if (!bObj) return;
            bObj.lvl = newLvl;
            bObj.level = newLvl;
            if (bKey === 'bleed') bObj.dmgLvl = newLvl;
            if (bKey === 'poison') bObj.chanceLvl = newLvl;
        };

        let transferred = 0;
        let lost = 0;
        if (hasFocus) {
            const prevFocusUpg = Math.max(
                item.bonusUpgrades[focusAttr] || 0,
                Math.max(0, ((typeof Player !== 'undefined' ? Player.getItemBonusLevel(item, focusAttr) : 1) - 1))
            );
            transferred = Math.max(0, totalAttrUpgrades - prevFocusUpg);
            for (const bKey of Object.keys(item.innateBonuses)) {
                if (bKey === focusAttr) {
                    setBonusLevel(bKey, 1 + totalAttrUpgrades);
                    item.bonusUpgrades[bKey] = totalAttrUpgrades;
                } else {
                    setBonusLevel(bKey, 1);
                    item.bonusUpgrades[bKey] = 0;
                }
            }
        } else {
            lost = totalAttrUpgrades;
            for (const bKey of Object.keys(item.innateBonuses)) {
                setBonusLevel(bKey, 1);
                item.bonusUpgrades[bKey] = 0;
            }
        }

        // Clean attribute labels from upgradeHistory and re-add consolidated focus upgrades if any
        if (Array.isArray(item.upgradeHistory)) {
            const attrNames = new Set(Object.values(INNATE_BONUS_DEFS).map(d => d.name));
            item.upgradeHistory = item.upgradeHistory.filter(lbl => !attrNames.has(lbl));
            if (hasFocus && totalAttrUpgrades > 0 && INNATE_BONUS_DEFS[focusAttr]) {
                for (let i = 0; i < totalAttrUpgrades; i++) {
                    item.upgradeHistory.push(INNATE_BONUS_DEFS[focusAttr].name);
                }
            }
        }

        EquipmentFactory.recomputeItemNameAndStats(item);
        return { transferred, lost, hasFocus, totalAttrUpgrades };
    }

    static createFistsWeapon() {
        const base = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.weapons && GAME_CONFIG.weapons.fists)
            ? GAME_CONFIG.weapons.fists
            : {};
        return Object.assign({}, base, {
            id: 'fists',
            templateId: 'fists',
            canonicalTemplateId: 'fists',
            baseName: 'Fists',
            regionalBaseName: 'Fists',
            name: 'Fists',
            icon: '👊',
            slot: 'mainHand',
            subtype: 'unarmed',
            handedness: '2H',
            isTwoHanded: true,
            canOffHand: false,
            isRanged: false,
            region: 'Plains',
            tier: 1,
            level: 1,
            exp: 0,
            totalExp: 0,
            expToNextLevel: (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.equipmentBaseLevelExp) ? GAME_CONFIG.equipmentBaseLevelExp : 100,
            minStat: 'dex',
            baseMinMod: 0.5,
            minMod: 0.5,
            maxStat: 'str',
            baseMaxMod: 1.0,
            maxMod: 1.0,
            effectiveMinMod: 0.5,
            effectiveMaxMod: 1.0,
            bonuses: ['stun'],
            innateBonuses: EquipmentFactory.createInitialInnateBonuses(['stun']),
            enhancements: [],
            upgradeHistory: []
        });
    }

    static resolveTemplate(templateOrId) {
        if (typeof templateOrId !== 'string') {
            return templateOrId || BASE_EQUIPMENT_CATALOG[0];
        }
        const resolvedId = LEGACY_TEMPLATE_ID_ALIASES[templateOrId] || templateOrId;
        return BASE_EQUIPMENT_CATALOG.find(t => t.templateId === resolvedId) || BASE_EQUIPMENT_CATALOG[0];
    }

    static createItem(templateOrId, region = 'Plains', rng = Math.random, forcedEnhancements = null, customLevel = null) {
        const tpl = EquipmentFactory.resolveTemplate(templateOrId);
        const rScale = REGION_TIER_PREFIXES[region] || REGION_TIER_PREFIXES.Plains;
        const isWeapon = tpl.slot === 'mainHand' || tpl.canOffHand || tpl.subtype === 'offhand_weapon' || tpl.subtype === 'arrows';
        const isShield = tpl.subtype === 'shield';
        const isArmor = tpl.subtype === 'armor';
        const isMagicArmor = tpl.subtype === 'magic_armor';

        const regionalBaseName = (tpl.regionNames && tpl.regionNames[region])
            ? tpl.regionNames[region]
            : `${rScale.prefix} ${tpl.name}`;

        const rawStatBonuses = (tpl.statsByRegion && tpl.statsByRegion[region])
            ? { ...tpl.statsByRegion[region] }
            : (tpl.statBonuses ? { ...tpl.statBonuses } : {});

        const rawStatMultipliers = (tpl.statMultipliersByRegion && tpl.statMultipliersByRegion[region])
            ? { ...tpl.statMultipliersByRegion[region] }
            : (tpl.statMultipliers ? { ...tpl.statMultipliers } : {});

        // Compute Plains-equivalent stat sum for the ~100gp/stat markup, then scale total cost by rScale.costMult
        const plainsStats = (tpl.statsByRegion && tpl.statsByRegion.Plains)
            ? tpl.statsByRegion.Plains
            : (tpl.statBonuses || {});
        const plainsStatSum = Object.values(plainsStats).reduce((acc, v) => acc + (Number(v) || 0), 0);
        const perStatMarkup = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.statBonusCostPerPoint)
            ? GAME_CONFIG.statBonusCostPerPoint
            : 100;
        const statCostFactor = tpl.statCostFactor !== undefined ? tpl.statCostFactor : 1.0;
        const plainsBaseTotalCost = (tpl.baseCost || 20) + Math.round(plainsStatSum * perStatMarkup * statCostFactor);
        const computedCost = Math.max(5, Math.round(plainsBaseTotalCost * rScale.costMult));

        const computedBaseArmor = isArmor
            ? ((tpl.armorByRegion && tpl.armorByRegion[region] !== undefined)
                ? tpl.armorByRegion[region]
                : Math.max(1, Math.round((tpl.armor || 1) * rScale.mult)))
            : 0;

        const wMult = rScale.wepMult !== undefined ? rScale.wepMult : rScale.mult;
        const baseMinMod = tpl.minMod ? Number((tpl.minMod * wMult).toFixed(2)) : 0;
        const baseMaxMod = tpl.maxMod ? Number((tpl.maxMod * wMult).toFixed(2)) : 0;
        const baseRangedMinMod = tpl.rangedMinMod ? Number((tpl.rangedMinMod * wMult).toFixed(2)) : 0;
        const baseRangedMaxMod = tpl.rangedMaxMod ? Number((tpl.rangedMaxMod * wMult).toFixed(2)) : 0;

        const baseBlockChanceMod = tpl.blockChanceMod ? Number((tpl.blockChanceMod * (1 + (rScale.mult - 1) * 0.2)).toFixed(4)) : 0;
        const baseBlockMitigationPct = isShield
            ? Math.min(0.80, Number(((tpl.blockMitigationPct !== undefined ? tpl.blockMitigationPct : 0.25) + ((EquipmentFactory.getRegionTier(region) - 1) * 0.05)).toFixed(4)))
            : 0;
        const baseNeg1 = (tpl.negate1Mod !== undefined ? tpl.negate1Mod : (tpl.dexMod || 0));
        const baseNeg2 = (tpl.negate2Mod !== undefined ? tpl.negate2Mod : (tpl.conMod || 0));
        const scaledNeg1 = baseNeg1 ? Number((baseNeg1 * rScale.mult).toFixed(2)) : 0;
        const scaledNeg2 = baseNeg2 ? Number((baseNeg2 * rScale.mult).toFixed(2)) : 0;

        const itemTier = EquipmentFactory.getRegionTier(region);
        const targetLevel = Math.max(1, customLevel !== null ? customLevel : 1);
        const initialUpgradeSteps = customLevel !== null ? Math.max(0, customLevel) : 0;
        const bonusesList = Array.isArray(tpl.bonuses) ? [...tpl.bonuses] : [];
        const baseEquipExp = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.equipmentBaseLevelExp) ? GAME_CONFIG.equipmentBaseLevelExp : 100;

        EquipmentFactory._uidCounter = (EquipmentFactory._uidCounter || 0) + 1;
        const item = {
            uid: `item_${Date.now()}_${EquipmentFactory._uidCounter}_${Math.floor(rng() * 100000)}`,
            templateId: typeof templateOrId === 'string' && templateOrId in LEGACY_TEMPLATE_ID_ALIASES && templateOrId === 'ash_bow'
                ? 'ash_bow' // Preserve templateId check for legacy bow test if queried by 'ash_bow'
                : tpl.templateId,
            canonicalTemplateId: tpl.templateId,
            baseName: tpl.name,
            regionalBaseName,
            name: regionalBaseName,
            icon: tpl.icon || '⚔️',
            slot: tpl.slot,
            subtype: tpl.subtype,
            category: tpl.category || 'Equipment',
            handedness: tpl.handedness || (tpl.isTwoHanded ? '2H' : (isWeapon ? '1H' : tpl.slot)),
            canOffHand: !!tpl.canOffHand,
            isShopDefault: !!tpl.isShopDefault,
            shop: tpl.shop === 'enchanter' ? 'magician' : tpl.shop,
            unlockBoss: tpl.unlockBoss || null,
            region,
            tier: itemTier,
            level: targetLevel,
            exp: 0,
            totalExp: 0,
            expToNextLevel: baseEquipExp,
            isTwoHanded: !!tpl.isTwoHanded,
            isRanged: !!tpl.isRanged,
            hasMagicRangedShot: !!tpl.hasMagicRangedShot,
            requiresArrows: !!tpl.requiresArrows,
            damageType: tpl.damageType || 'physical',
            freeAttacks: tpl.freeAttacks || 0,
            extraAttackStat: tpl.extraAttackStat || null,
            isGoodmanKnife: !!tpl.isGoodmanKnife,

            // Weapon stats & base modifiers
            minStat: tpl.minStat || 'dex',
            baseMinMod,
            minMod: baseMinMod,
            maxStat: tpl.maxStat || 'str',
            baseMaxMod,
            maxMod: baseMaxMod,
            rangedMinStat: tpl.rangedMinStat || tpl.minStat || 'dex',
            baseRangedMinMod,
            rangedMinMod: baseRangedMinMod,
            rangedMaxStat: tpl.rangedMaxStat || tpl.maxStat || 'str',
            baseRangedMaxMod,
            rangedMaxMod: baseRangedMaxMod,

            // Shield stats [Block rate] [Block % Reduction] [Flat Negate]
            blockStat: tpl.blockStat || 'dex',
            baseBlockChanceMod,
            blockChanceMod: baseBlockChanceMod,
            baseBlockMitigationPct,
            blockMitigationPct: baseBlockMitigationPct,
            effectiveBlockMitigationPct: baseBlockMitigationPct,
            negateStat1: tpl.negateStat1 || 'dex',
            baseNegate1Mod: scaledNeg1,
            negate1Mod: scaledNeg1,
            negateStat2: tpl.negateStat2 || 'con',
            baseNegate2Mod: scaledNeg2,
            negate2Mod: scaledNeg2,
            dexMod: scaledNeg1,
            conMod: scaledNeg2,

            // Armor / Magic Armor stats, Flat Stat Bonuses & Stat Multipliers
            baseArmor: computedBaseArmor,
            baseMagicArmor: isMagicArmor ? Math.max(1, Math.round((tpl.magicArmor || 1) * rScale.mult)) : 0,
            statBonuses: rawStatBonuses,
            statMultipliers: rawStatMultipliers,

            // Innate Special Bonuses & Upgrade History
            bonuses: bonusesList,
            innateBonuses: EquipmentFactory.createInitialInnateBonuses(bonusesList),
            upgradeHistory: [],

            // Enhancements & Shop Purchase Tracking
            enhancements: [],
            enchantment: null,
            purchasedEnhancementSig: undefined,
            cost: computedCost
        };

        // Apply any initial level upgrades (for higher-region shop baseLevel or explicit customLevel)
        if (isWeapon || isShield) {
            const ptsPerLvl = EquipmentFactory.getStatPointsPerLevelForItem(item);
            for (let lvlStep = 0; lvlStep < initialUpgradeSteps; lvlStep++) {
                for (let p = 0; p < ptsPerLvl; p++) {
                    EquipmentFactory.applyRandomStatOrBonusUpgrade(item, rng, false);
                }
            }
        }

        const avail = EquipmentFactory.getAvailableEnhancementsForRegion(region, isWeapon);
        const chance = GAME_CONFIG.enhancementRollChance !== undefined ? GAME_CONFIG.enhancementRollChance : 0.10;
        for (const enh of avail) {
            const shouldApply = Array.isArray(forcedEnhancements)
                ? forcedEnhancements.includes(enh)
                : (rng() < chance);
            if (shouldApply) {
                EquipmentFactory.applyEnhancementToItem(item, enh, rng);
            }
        }

        EquipmentFactory.recomputeItemNameAndStats(item);
        return item;
    }

    static applyEnhancementToItem(item, enh, rng = Math.random) {
        const hadEnh = item.enhancements.includes(enh);
        if (!hadEnh) {
            item.enhancements.push(enh);
        }
        if (enh === 'enchanted') {
            // Enchanted halves the EXP necessary for each level of this equipment!
            item.enchantment = null;
            if (!hadEnh) {
                const curReq = (typeof item.expToNextLevel === 'number' && item.expToNextLevel > 0)
                    ? item.expToNextLevel
                    : ((typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.equipmentBaseLevelExp) ? GAME_CONFIG.equipmentBaseLevelExp : 100);
                item.expToNextLevel = Math.max(1, round1(curReq * 0.5));
                if (typeof item.exp === 'number' && item.exp >= item.expToNextLevel) {
                    item.exp = Math.max(0, round1(item.expToNextLevel - 0.1));
                }
            }
        }
        EquipmentFactory.recomputeItemNameAndStats(item);
        return item;
    }

    static recomputeItemNameAndStats(item) {
        const isMasterwork = item.enhancements.includes('masterwork');
        const isRunic = item.enhancements.includes('runic');
        const isAncient = item.enhancements.includes('ancient');

        let modMult = 1.0;
        if (isMasterwork) modMult *= 1.25;
        if (isRunic) modMult *= 1.15;
        if (isAncient) modMult *= 1.25;

        item.effectiveMinMod = Number((item.minMod * modMult).toFixed(2));
        item.effectiveMaxMod = Number((item.maxMod * modMult).toFixed(2));
        item.effectiveRangedMinMod = Number(((item.rangedMinMod || item.minMod) * modMult).toFixed(2));
        item.effectiveRangedMaxMod = Number(((item.rangedMaxMod || item.maxMod) * modMult).toFixed(2));

        // Masterwork Shields: 1.5x block chance & +10% Block Reduction; Ancient Shields: 1.25x block chance & +10% Block Reduction (capped at 85%)
        const shieldMult = (isMasterwork ? 1.5 : 1.0) * (isAncient ? 1.25 : 1.0);
        item.effectiveBlockChanceMod = Number((item.blockChanceMod * shieldMult).toFixed(4));
        const basePct = item.blockMitigationPct !== undefined ? item.blockMitigationPct : (item.baseBlockMitigationPct || 0);
        const enhBlockPctBonus = (item.subtype === 'shield')
            ? ((isMasterwork ? 0.10 : 0) + (isAncient ? 0.10 : 0))
            : 0;
        item.effectiveBlockMitigationPct = item.subtype === 'shield'
            ? Math.min(0.85, Number((basePct + enhBlockPctBonus).toFixed(4)))
            : 0;
        item.effectiveNegate1Mod = Number(((item.negate1Mod || item.dexMod || 0) * modMult).toFixed(2));
        item.effectiveNegate2Mod = Number(((item.negate2Mod || item.conMod || 0) * modMult).toFixed(2));
        item.dexMod = item.effectiveNegate1Mod;
        item.conMod = item.effectiveNegate2Mod;

        // Masterwork Armor: 1.5x armor; Runic (via Djinn Crown of Perfection): 1.15x; Ancient: 1.25x
        const armorMult = (isMasterwork ? 1.5 : 1.0) * (isRunic ? 1.15 : 1.0) * (isAncient ? 1.25 : 1.0);
        item.armor = item.baseArmor > 0 ? Math.max(1, Math.round(item.baseArmor * armorMult)) : 0;
        item.magicArmor = item.baseMagicArmor > 0 ? Math.max(1, Math.round(item.baseMagicArmor * armorMult)) : 0;

        const tagMap = {
            ancient: 'Ancient',
            runic: 'Runic',
            masterwork: 'Masterwork',
            enchanted: 'Enchanted',
            brutal: 'Brutal'
        };
        const orderedTags = ['ancient', 'runic', 'masterwork', 'enchanted', 'brutal']
            .filter(k => item.enhancements.includes(k))
            .map(k => tagMap[k]);

        const rPrefix = (REGION_TIER_PREFIXES[item.region] || REGION_TIER_PREFIXES.Plains).prefix;
        const baseLabel = item.isGoodmanKnife
            ? item.baseName
            : (item.regionalBaseName || `${rPrefix} ${item.baseName}`);
        item.name = orderedTags.length > 0 ? `${orderedTags.join(' ')} ${baseLabel}` : baseLabel;
    }

    // Reroll enhancements on all items in a town shop:
    // - Keeps any enhancements an item already has!
    // - Rolls for any enhancement available in the shop's region that the item does not yet have.
    static rerollShopInventoryEnhancements(shopInventory, rng = Math.random) {
        if (!shopInventory) return { newEnhancementsAdded: 0, upgradedItems: [], addedDetails: [] };
        const region = shopInventory.region || 'Plains';
        const chance = GAME_CONFIG.enhancementRollChance !== undefined ? GAME_CONFIG.enhancementRollChance : 0.10;
        const magicianList = shopInventory.magician || shopInventory.enchanter || [];
        const keyedLists = [
            { shopKey: 'weaponsmith', list: shopInventory.weaponsmith || [] },
            { shopKey: 'armorer',     list: shopInventory.armorer || [] },
            { shopKey: 'magician',    list: magicianList }
        ];
        let newEnhancementsAdded = 0;
        const upgradedItems = [];
        const addedDetails = [];

        for (const { shopKey, list } of keyedLists) {
            for (const item of list) {
                if (!item) continue;
                const isWeapon = item.slot === 'mainHand' || item.canOffHand || item.subtype === 'offhand_weapon' || item.subtype === 'arrows';
                const avail = EquipmentFactory.getAvailableEnhancementsForRegion(region, isWeapon);
                const addedForItem = [];
                for (const enh of avail) {
                    if (item.enhancements.includes(enh)) continue; // Existing enhancements ALWAYS stay!
                    if (rng() < chance) {
                        EquipmentFactory.applyEnhancementToItem(item, enh, rng);
                        newEnhancementsAdded++;
                        addedForItem.push(enh);
                    }
                }
                if (addedForItem.length > 0) {
                    upgradedItems.push(item);
                    addedDetails.push({
                        uid: item.uid,
                        name: item.name,
                        icon: item.icon || '✨',
                        shopKey,
                        addedEnhancements: addedForItem
                    });
                }
            }
        }

        return { newEnhancementsAdded, upgradedItems, addedDetails };
    }

    // Reset an existing item back to Level 1 with 0 EXP (used when gear drops onto a fallen character's corpse).
    // Preserves template, region/tier, and all Enhancements (Brutal/Enchanted/Masterwork/Runic/Ancient),
    // while resetting all level-up upgrades back to fresh Lv.1 stats!
    static resetItemToLevelOne(item) {
        if (!item) return null;
        const tplId = item.canonicalTemplateId || item.templateId || item.id;
        const region = item.region || 'Plains';
        const enhList = Array.isArray(item.enhancements) ? [...item.enhancements] : [];
        const fresh = EquipmentFactory.createItem(tplId, region, () => 0.99, [], 0);
        for (const enh of enhList) {
            EquipmentFactory.applyEnhancementToItem(fresh, enh, () => 0.99);
        }
        fresh.uid = item.uid || fresh.uid;
        fresh.level = 1;
        fresh.exp = 0;
        fresh.totalExp = 0;
        fresh.expToNextLevel = EquipmentFactory.getBaseExpForItem(fresh);
        fresh.upgradeHistory = [];
        return fresh;
    }

    static createGoodmanKnife() {
        const baseEquipExp = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.equipmentBaseLevelExp) ? GAME_CONFIG.equipmentBaseLevelExp : 100;
        return {
            uid: `goodman_knife_${Date.now()}`,
            templateId: 'goodman_knife',
            canonicalTemplateId: 'goodman_knife',
            baseName: "Goodman's Knife",
            name: "Goodman's Knife",
            icon: '🔪',
            slot: 'mainHand',
            subtype: 'melee_1h',
            category: '1H Weapons',
            handedness: '1H',
            canOffHand: true,
            region: 'Plains',
            tier: 1,
            level: 1,
            exp: 0,
            totalExp: 0,
            expToNextLevel: baseEquipExp,
            isGoodmanKnife: true,
            isTwoHanded: false,
            isRanged: false,
            hasMagicRangedShot: false,
            requiresArrows: false,
            damageType: 'physical',
            freeAttacks: 0,
            extraAttackStat: null,
            minStat: 'dex',
            baseMinMod: 0.9,
            minMod: 0.9,
            maxStat: 'str',
            baseMaxMod: 1.3,
            maxMod: 1.3,
            effectiveMinMod: 0.9,
            effectiveMaxMod: 1.3,
            rangedMinStat: 'dex',
            rangedMinMod: 0,
            rangedMaxStat: 'str',
            rangedMaxMod: 0,
            effectiveRangedMinMod: 0,
            effectiveRangedMaxMod: 0,
            blockStat: 'dex',
            blockChanceMod: 0,
            effectiveBlockChanceMod: 0,
            negateStat1: 'dex',
            negate1Mod: 0,
            negateStat2: 'con',
            negate2Mod: 0,
            dexMod: 0,
            conMod: 0,
            baseArmor: 0,
            armor: 0,
            baseMagicArmor: 0,
            magicArmor: 0,
            bonuses: ['poison'],
            innateBonuses: {
                poison: { lvl: 1, level: 1, chanceLvl: 1 }
            },
            upgradeHistory: [],
            enhancements: [],
            enchantment: null,
            cost: 0
        };
    }

    // Bosses no longer drop free items upon defeat (instead they unlock shop tiers and grant bonus stat points + a full level's EXP)
    static createBossDropRewards() {
        return [];
    }

    static getBossShopUnlockMessage(bossBiome = 'Plains') {
        return BOSS_SHOP_UNLOCK_MESSAGES[bossBiome] || BOSS_SHOP_UNLOCK_MESSAGES.Plains;
    }

    static createTownShopInventory(region = 'Plains', rng = Math.random, inheritedEnhancementsMap = null) {
        return EquipmentFactory.generateTownShopInventory(region, rng, inheritedEnhancementsMap);
    }

    static generateTownShopInventory(region = 'Plains', rng = Math.random, inheritedEnhancementsMap = null) {
        const weaponsmith = [];
        const armorer = [];
        const magician = [];

        for (const tpl of BASE_EQUIPMENT_CATALOG) {
            const item = EquipmentFactory.createItem(tpl, region, rng);
            // Carry forward any enhancements this template already had in earlier towns so enhancements stack across towns!
            if (inheritedEnhancementsMap && Array.isArray(inheritedEnhancementsMap[tpl.templateId])) {
                for (const prevEnh of inheritedEnhancementsMap[tpl.templateId]) {
                    if (!item.enhancements.includes(prevEnh)) {
                        EquipmentFactory.applyEnhancementToItem(item, prevEnh, rng);
                    }
                }
            }
            if (tpl.shop === 'weaponsmith') weaponsmith.push(item);
            else if (tpl.shop === 'armorer') armorer.push(item);
            else if (tpl.shop === 'magician' || tpl.shop === 'enchanter') magician.push(item);
        }

        // All potions in all towns cost the same (dynamically upgraded via Player's potionUpgradeLevel at the Magician)
        const basePot = POTION_UPGRADE_TIERS[0];

        return {
            region,
            weaponsmith,
            armorer,
            magician,
            enchanter: magician, // Alias for backward compatibility
            healingPotion: {
                name: basePot.name,
                icon: basePot.icon,
                cost: basePot.cost,
                healPct: basePot.healPct,
                conMult: basePot.conMult,
                desc: basePot.desc
            }
        };
    }

    // Generate all 5 regional town shops in progression order so enhancements stack into subsequent towns
    static generateAllTownShops(rng = Math.random) {
        const shops = {};
        const cumulativeEnhancements = {}; // templateId -> Set of enhancements
        for (const biome of REGION_ORDER) {
            const inheritedMap = {};
            for (const [tid, enhSet] of Object.entries(cumulativeEnhancements)) {
                inheritedMap[tid] = Array.from(enhSet);
            }
            const shop = EquipmentFactory.generateTownShopInventory(biome, rng, inheritedMap);
            shops[biome] = shop;

            const allItems = [...shop.weaponsmith, ...shop.armorer, ...shop.magician];
            for (const item of allItems) {
                const key = item.canonicalTemplateId || item.templateId;
                if (!cumulativeEnhancements[key]) {
                    cumulativeEnhancements[key] = new Set();
                }
                for (const enh of (item.enhancements || [])) {
                    cumulativeEnhancements[key].add(enh);
                }
            }
        }
        return shops;
    }

    // Propagate any enhancements gained in `sourceBiome` forward to subsequent town shops
    static propagateEnhancementsToSubsequentTowns(townShops, sourceBiome = 'Plains', rng = Math.random) {
        if (!townShops || !townShops[sourceBiome]) return;
        const startIdx = REGION_ORDER.indexOf(sourceBiome);
        if (startIdx < 0) return;

        const sourceShop = townShops[sourceBiome];
        const sourceItems = [...(sourceShop.weaponsmith || []), ...(sourceShop.armorer || []), ...(sourceShop.magician || sourceShop.enchanter || [])];
        const mapByTemplate = {};
        for (const it of sourceItems) {
            const key = it ? (it.canonicalTemplateId || it.templateId) : null;
            if (key && it.enhancements && it.enhancements.length > 0) {
                mapByTemplate[key] = [...it.enhancements];
            }
        }

        for (let i = startIdx + 1; i < REGION_ORDER.length; i++) {
            const nextBiome = REGION_ORDER[i];
            const nextShop = townShops[nextBiome];
            if (!nextShop) continue;
            const nextItems = [...(nextShop.weaponsmith || []), ...(nextShop.armorer || []), ...(nextShop.magician || nextShop.enchanter || [])];
            for (const nextIt of nextItems) {
                const key = nextIt.canonicalTemplateId || nextIt.templateId;
                const inherited = mapByTemplate[key];
                if (inherited) {
                    for (const enh of inherited) {
                        if (!nextIt.enhancements.includes(enh)) {
                            EquipmentFactory.applyEnhancementToItem(nextIt, enh, rng);
                        }
                    }
                }
                if (nextIt.enhancements && nextIt.enhancements.length > 0) {
                    mapByTemplate[key] = [...nextIt.enhancements];
                }
            }
        }
    }

    // Returns a Set of all core stat keys ('str', 'dex', 'int', 'con', 'cha', 'wiz')
    // referenced ANYWHERE in the equipment's equations, bonuses, or multipliers.
    // Includes weapon scaling/ranged/extraAttack stats, shield block/negate stats (e.g., CON on all shields),
    // flat statBonuses, and non-1.0 statMultipliers.
    static getItemReferencedStats(item) {
        const stats = new Set();
        if (!item) return stats;
        const valid = new Set(['str', 'dex', 'int', 'con', 'cha', 'wiz']);
        const addStat = (s) => {
            if (typeof s === 'string') {
                const k = s.toLowerCase();
                if (valid.has(k)) stats.add(k);
            }
        };

        const isWeapon = item.slot === 'mainHand' || !!item.canOffHand || item.subtype === 'unarmed' || item.subtype === 'offhand_weapon' || item.subtype === 'arrows';
        const isShield = item.subtype === 'shield';

        // 1) Weapon attack, ranged shot, and bonus-volley scaling stats
        if (isWeapon) {
            if ((item.effectiveMinMod || item.minMod || item.baseMinMod || 0) > 0) addStat(item.minStat);
            if ((item.effectiveMaxMod || item.maxMod || item.baseMaxMod || 0) > 0) addStat(item.maxStat);
            if (item.isRanged || item.hasMagicRangedShot) {
                if ((item.effectiveRangedMinMod || item.rangedMinMod || item.baseRangedMinMod || 0) > 0) addStat(item.rangedMinStat);
                if ((item.effectiveRangedMaxMod || item.rangedMaxMod || item.baseRangedMaxMod || 0) > 0) addStat(item.rangedMaxStat);
            }
            if (item.extraAttackStat) addStat(item.extraAttackStat);
        }

        // 2) Shield block & flat negation equation stats (avoids legacy dexMod alias; every shield includes CON via negateStat2)
        if (isShield) {
            if ((item.effectiveBlockChanceMod || item.blockChanceMod || item.baseBlockChanceMod || 0) > 0) addStat(item.blockStat);
            if ((item.effectiveNegate1Mod || item.negate1Mod || item.baseNegate1Mod || 0) > 0) addStat(item.negateStat1);
            if ((item.effectiveNegate2Mod || item.negate2Mod || item.baseNegate2Mod || 0) > 0) addStat(item.negateStat2);
        }

        // 3) Flat stat bonuses (armors, rings, amulets, or any stat-bearing gear)
        if (item.statBonuses && typeof item.statBonuses === 'object') {
            for (const [k, val] of Object.entries(item.statBonuses)) {
                if (typeof val === 'number' && val !== 0) addStat(k);
            }
        }

        // 4) Stat multipliers (armors, rings, amulets, or any multiplier-bearing gear)
        if (item.statMultipliers && typeof item.statMultipliers === 'object') {
            for (const [k, val] of Object.entries(item.statMultipliers)) {
                if (typeof val === 'number' && val > 0 && Math.abs(val - 1) > 1e-6) addStat(k);
            }
        }

        return stats;
    }

    // Strict AND match: returns true when no stat filters are selected OR item references EVERY selected stat.
    static itemMatchesStatFilters(item, selectedStats) {
        if (!selectedStats) return true;
        const filterList = selectedStats instanceof Set
            ? Array.from(selectedStats)
            : (Array.isArray(selectedStats) ? selectedStats : []);
        if (filterList.length === 0) return true;
        const itemStats = EquipmentFactory.getItemReferencedStats(item);
        return filterList.every(s => itemStats.has(String(s).toLowerCase()));
    }
}

// =========================================================================
// THE GOODMAN DIALOGUE GENERATOR
// =========================================================================
class GoodmanDialogue {
    static buildGreeting(player, runState = {}, biome = 'Plains', isSubsequentVisit = false) {
        const deaths = Math.max(0, Number(runState.deathCount) || 0);
        const deathHistory = Array.isArray(runState.deathHistory) ? runState.deathHistory : [];
        const isPlains = !biome || biome === 'Plains';
        const foughtBeforeTown = !!(isPlains && player && player.combatsBeforeFirstTown > 0);
        const sharedNamePrior = deathHistory.find(
            d => d && d.name && player && player.name && d.name.trim().toLowerCase() === player.name.trim().toLowerCase()
        );
        const lastKnifeOwner = runState.knifeRetrievedFrom || null;

        const paragraphs = [];
        let giftedKnife = false;
        let knifeFromCorpseName = null;
        let minimizedKnifeNote = null;

        const isForsakenCycle = !!(runState && runState.forsakenHeroBoss);
        const bossTitle = isForsakenCycle ? 'Forsaken Hero' : 'Ancient Dragon';
        const bossVerb = isForsakenCycle ? 'arose' : 'awoke';
        const replaceBossText = (str) => {
            if (!isForsakenCycle || typeof str !== 'string') return str;
            return str
                .replace(/Ancient Dragon's/g, "Forsaken Hero's")
                .replace(/Ancient Dragon/g, 'Forsaken Hero')
                .replace(/Dragon's Peak/g, "Forsaken Peak")
                .replace(/awoke/g, bossVerb)
                .replace(/awakening/g, 'ascension');
        };

        // Non-Plains Goodmen (Forest, Desert, Hills, Mountains) know NOTHING about the Plains Goodman's Knife!
        if (!isPlains) {
            if (deaths >= 36) {
                paragraphs.push(
                    `The ${biome} Goodman stands motionless behind the town post. His eyes are fixed in a hollow, thousand-yard stare toward the horizon. He no longer speaks a word.`
                );
                return { paragraphs, giftedKnife: false, knifeFromCorpseName: null, minimizedKnifeNote: null, isSilentStare: true };
            }
            const regionalGreetings = {
                Forest: `"Welcome to Sylvan Glade, traveller. Few make it past the Alpha Wolf to reach our woods. Watch out for the Druid's magic and the venomous spiders among the roots — stay on the <strong>road</strong> or the <strong>lighter woodland turf</strong> when your strength wanes, for the <strong>darkest canopy shadows</strong> hide the deadliest foes."`,
                Desert: `"Shade and water be yours in Sunspire Oasis. The scorching dunes ahead are prowled by Raiders, Scorpions, and the colossal Sand Worm — stick to the <strong>road</strong> and the <strong>lighter sands</strong> until you are ready for the <strong>darkest dunes</strong>, where they say a defeated Djinn may grant a wish to the worthy."`,
                Hills: `"Hail, warrior! Welcome to Cragwatch. Trolls, Harpies, and Stone Golems rule these crags, and the Cyclops guards the mountain pass. Keep to the <strong>road</strong> and <strong>lighter ridges</strong> while training — only in the <strong>darkest slate crags</strong> will you find the Stone Golems and roaming Elementals."`,
                Mountains: replaceBossText(`"You have reached Dragon's Peak at the roof of the world. Giants, Wyverns, and Titans stand between you and the Ancient Dragon's Lair. Stick to the <strong>lighter frost-stone</strong> if you need breathing room, for the <strong>darkest peaks</strong> hold the Wyverns and Titans!"`)
            };
            paragraphs.push(regionalGreetings[biome] || regionalGreetings.Forest);
            if (deaths >= 5) {
                paragraphs.push(
                    `"Many brave heroes (${deaths} fallen souls so far) have perished trying to end the ${bossTitle}'s reign. Tread carefully."`
                );
            }
            return { paragraphs, giftedKnife: false, knifeFromCorpseName: null, minimizedKnifeNote: null, isSilentStare: false };
        }

        if (deaths >= 36) {
            paragraphs.push(
                `The Goodman stands motionless behind the town post. His eyes are fixed in a hollow, thousand-yard stare toward the horizon. He no longer speaks a word.`
            );
            if (sharedNamePrior) {
                paragraphs.push(
                    `When he glances at your name tag — <strong>${player.name}</strong> — his jaw trembles almost imperceptibly, as if recognizing a ghost that refuses to stay buried.`
                );
            }
            if (foughtBeforeTown && !player.receivedGoodmanKnife && !isSubsequentVisit) {
                giftedKnife = true;
                knifeFromCorpseName = lastKnifeOwner;
                if (lastKnifeOwner) {
                    paragraphs.push(
                        `Without breaking his silence, the villager beside him slides a worn blade across the counter — whispering that the Goodman had heard of your battle outside, and that this knife was retrieved from <strong>${lastKnifeOwner}'s</strong> body.`
                    );
                } else {
                    paragraphs.push(
                        `Without speaking, the Goodman slowly pushes a small hunting knife toward you — a silent acknowledgement of the battle you survived outside.`
                    );
                }
            } else if (isSubsequentVisit && player && player.receivedGoodmanKnife) {
                minimizedKnifeNote = `🔪 He glances briefly at the Goodman's Knife at your belt.`;
            }
            return { paragraphs, giftedKnife, knifeFromCorpseName, minimizedKnifeNote, isSilentStare: true };
        }

        if (deaths === 0) {
            paragraphs.push(
                `"Hello there, traveller! Welcome to Oakhaven. Watch your step beyond our fences — dangers nearby have grown fierce ever since the <strong>Ancient Dragon</strong> awoke in the Eastern Mountains."`
            );
            paragraphs.push(
                `"If you must travel, the <strong>safest place is the road</strong> where beasts rarely tread. When you step off the road, watch the color of the ground beneath your boots: the <strong>lightest-shaded squares are the safest</strong> where only weaker foes roam, <strong>slightly darker ground</strong> brings tougher beasts, and the <strong>darkest patches</strong> hide the deadliest monsters! And beware: far more dangerous enemies wait north in the <strong>Forest</strong>."`
            );
        } else if (deaths >= 1 && deaths <= 4) {
            if (foughtBeforeTown) {
                paragraphs.push(
                    `"Welcome, friend! Other travellers have perished to the monsters nearby lately... yet seeing how you held your own out there gives me real hope! Ever since the <strong>Ancient Dragon</strong> awoke, the wilds have grown cruel. Stick to the <strong>road</strong> when you can — it's the safest path — and keep to the <strong>lighter-shaded ground</strong> until you're ready for the harder beasts lurking in the <strong>darker patches</strong> and the <strong>Forest</strong>."`
                );
            } else {
                paragraphs.push(
                    `"Hello, traveller... Please be careful. Other travellers have perished to the monsters nearby since the <strong>Ancient Dragon</strong> awoke. The <strong>safest place is the road</strong>, and if you leave it, stay on the <strong>lighter-shaded squares</strong> where only weaker creatures prowl — the <strong>darker the ground</strong>, the deadlier the monsters, especially north in the <strong>Forest</strong>."`
                );
            }
        } else if (deaths >= 5 && deaths <= 9) {
            if (foughtBeforeTown) {
                paragraphs.push(
                    `"You survived a clash in the fields?! Merciful heavens... It seems everyone who passed through here lately dies to the monsters since the <strong>Ancient Dragon</strong> awoke. Perhaps your strength will finally turn the tide! Remember, the <strong>road</strong> is safest, and the <strong>lighter patches of ground</strong> spare you from the fiercest beasts that prowl the <strong>darkest turf</strong> and the <strong>Forest</strong> ahead."`
                );
            } else {
                paragraphs.push(
                    `"Another soul arrives... Listen to me: it seems everyone who passed through here dies to monsters now. Ever since the <strong>Ancient Dragon</strong> awoke, nobody comes back. Stay on the <strong>road</strong> or the <strong>lightest ground</strong> if you value your life — avoid the <strong>darkest patches</strong> and stay clear of the <strong>Forest</strong>!"`
                );
            }
        } else if (deaths >= 10 && deaths <= 15) {
            if (foughtBeforeTown) {
                paragraphs.push(
                    `"I... I had begun to fear that our town is cursed and all who pass through are doomed. Yet word just reached me that you slew a beast outside our gates! Could the curse be crackable after all? Still, keep to the <strong>road</strong> and the <strong>lighter ground</strong> — the <strong>Ancient Dragon's</strong> awakening has filled the <strong>darkest shadows</strong> and the <strong>Forest</strong> with nightmares."`
                );
            } else {
                paragraphs.push(
                    `"Forgive my shaking hands... I fear that this town is cursed, and that all those who pass through are doomed. So many graves since the <strong>Ancient Dragon</strong> awoke... Even the <strong>road</strong> and the <strong>lightest meadows</strong> barely spare the reckless who wander into the <strong>darkest ground</strong>, and the <strong>Forest</strong> is a slaughterhouse."`
                );
            }
        } else if (deaths >= 16 && deaths <= 25) {
            if (foughtBeforeTown) {
                paragraphs.push(
                    `"You fought a monster outside and lived?! Even so, I beg you: <strong>do not leave these walls!</strong> Out there, death is certain! Dozens have fallen since the <strong>Ancient Dragon</strong> awoke — though if anyone has a sliver of a chance on the <strong>road</strong>, perhaps it is you..."`
                );
            } else {
                paragraphs.push(
                    `"Stop right there! Do not leave this town — I warn you, <strong>death is certain</strong> beyond our gates! Every single traveller has been torn apart since the <strong>Ancient Dragon</strong> awoke. Not even the <strong>road</strong> can save you from what awaits in the <strong>Forest</strong>!"`
                );
            }
        } else if (deaths >= 26 && deaths <= 35) {
            if (foughtBeforeTown) {
                paragraphs.push(
                    `"I heard of your skill against the beasts outside, and it gives my weary heart a spark of hope — which is why I am on my knees pleading with you: <strong>please settle down here, marry, raise a family, and don't leave!</strong> We need someone strong like you alive in Oakhaven, not another corpse on the road!"`
                );
            } else {
                paragraphs.push(
                    `"Please... I am begging you with tears in my eyes! <strong>Please settle down here in Oakhaven, marry, build a cottage, and don't leave!</strong> Thirty graves line the hills since the <strong>Ancient Dragon</strong> awoke! Just stay here where it's warm and live!"`
                );
            }
        }

        if (sharedNamePrior) {
            if (deaths <= 4) {
                paragraphs.push(
                    `"Wait... did you say your name is <strong>${player.name}</strong>? How strange — another traveller by the exact same name passed through not long ago and fell to the beasts. Let's hope the name brings you better fortune."`
                );
            } else if (deaths <= 15) {
                paragraphs.push(
                    `"<strong>${player.name}</strong>?! The Goodman pales and crosses his fingers against evil. "Another <strong>${player.name}</strong> perished out there! Sharing a dead traveller's name in times like these... I pray it isn't an ill omen."`
                );
            } else {
                paragraphs.push(
                    `"No... <strong>${player.name}</strong>?! Not that name again!" The Goodman recoils in dread. "Bearing the name of the fallen after so much bloodshed is the darkest omen I have ever witnessed!"`
                );
            }
        }

        if (foughtBeforeTown && !player.receivedGoodmanKnife && !isSubsequentVisit) {
            giftedKnife = true;
            knifeFromCorpseName = lastKnifeOwner;
            if (lastKnifeOwner) {
                paragraphs.push(
                    `"Word travels fast — I've already heard of your skill in battle before you even stepped into town! I wish I could help you more, but here is what I have: take this <strong>Goodman's Knife</strong>. Truth be told... it was retrieved from <strong>${lastKnifeOwner}'s</strong> body."`
                );
            } else {
                paragraphs.push(
                    `"Word travels fast — I've already heard of your skill in battle before you even reached our gates! I wish I could help you more, but here is what I have: please take this <strong>Goodman's Knife</strong>. It hits harder than bare fists."`
                );
            }
        } else if (isSubsequentVisit && player && player.receivedGoodmanKnife) {
            minimizedKnifeNote = `🔪 <em>"Keep that Goodman's Knife sharp out there, friend."</em>`;
        }

        const finalParagraphs = isForsakenCycle ? paragraphs.map(replaceBossText) : paragraphs;
        return { paragraphs: finalParagraphs, giftedKnife, knifeFromCorpseName, minimizedKnifeNote, isSilentStare: false };
    }

    static getHelpPrompt(runState = {}) {
        const deaths = Math.max(0, Number(runState.deathCount) || 0);
        if (deaths >= 36) {
            return `The Goodman says nothing, only nodding faintly toward a worn ledger of notes left beside the counter.`;
        }
        return `"What weighs on your mind, traveller? Ask what you will, and I will tell you what I know."`;
    }

    // Unlockable Goodman Help? dialogue options (accessible from any town & any Goodman)
    static getHelpTopics(player = null, runState = {}, gameMap = null) {
        const rs = runState || {};
        const deaths = Math.max(0, Number(rs.deathCount) || 0);
        const hasReceivedKnife = !!(
            (player && player.receivedGoodmanKnife) ||
            rs.everReceivedGoodmanKnife ||
            rs.knifeRetrievedFrom
        );
        const defeatedAlphaWolf = !!(
            (gameMap && typeof gameMap.isBossDefeated === 'function' && gameMap.isBossDefeated('Plains')) ||
            rs.alphaWolfDefeated
        );
        const anyBossDefeated = !!(
            (gameMap && typeof gameMap.isAnyBossDefeated === 'function' && gameMap.isAnyBossDefeated()) ||
            defeatedAlphaWolf
        );
        const witchesKilled = Math.max(0, Number(rs.witchesKilled) || 0);

        const foughtInDarkerShade = !!rs.foughtInDarkerShade;

        let playerHasLeveledItem = false;
        if (player) {
            if (player.fistsWeapon && (player.fistsWeapon.level || 1) >= 2) {
                playerHasLeveledItem = true;
            }
            if (!playerHasLeveledItem && player.equipment) {
                for (const it of Object.values(player.equipment)) {
                    if (it && (it.level || 1) >= 2) {
                        playerHasLeveledItem = true;
                        break;
                    }
                }
            }
            if (!playerHasLeveledItem && Array.isArray(player.inventory)) {
                playerHasLeveledItem = player.inventory.some(it => it && (it.level || 1) >= 2);
            }
        }
        const everLeveledItem = !!(rs.everLeveledItem || playerHasLeveledItem);

        const potionsUnlocked = !!(
            (Number(rs.potionsBoughtTotal) || 0) >= 3 ||
            rs.everUpgradedPotion ||
            (player && (player.potionUpgradeLevel || 0) >= 1)
        );

        const wizdomUnlocked = !!(
            rs.everReachedLv3 ||
            (Number(rs.statPointsSpentTotal) || 0) >= 3 ||
            (player && (player.level || 1) >= 3)
        );

        const bossCorpseUnlocked = !!(
            rs.everDiedToBoss ||
            (deaths >= 2 && !defeatedAlphaWolf)
        );

        const hasSeenOrUsedShrine = !!(
            rs.everSeenOrUsedShrine ||
            (gameMap && Array.isArray(gameMap.shrines) && gameMap.shrines.some(s => s && (s.revealed || s.used)))
        );

        const shrineStrongerUnlocked = !!(
            rs.shrineClaimedAfterBoss ||
            (anyBossDefeated && gameMap && Array.isArray(gameMap.shrines) && gameMap.shrines.some(
                s => s && s.used && ((s.buffLevel || 0) > 0 || s.claimedAfterBoss)
            ))
        );

        const rerollUnlocked = !!(
            rs.everUsedReroll ||
            (player && ((player.shopRerollsUsed || 0) > 0 || (player.shopRerollsRemaining || 0) >= 5))
        );

        const lairCycles = Math.max(0, Number(rs.lairCyclesCount) || 0);
        const breakCycleUnlocked = !!(lairCycles >= 2 || rs.declinedLairAfterVictory);
        const breakCycleOpening = lairCycles >= 2
            ? `Two champions have claimed that cursed hoard, and twice the peaks only birthed a worse tyrant...`
            : `So you felled the master of the peaks and turned away from the hoard...`;

        const allTopics = [
            {
                id: 'stay_safe',
                question: 'How can I stay safe?',
                unlocked: true,
                answer: `"Truth be told, traveller, the only true safety left in these lands is right here behind town walls. If you must travel, keep your boots on the <strong>roads</strong>—beasts rarely stray onto them, though there is always a chance of an ambush. Step off into the <strong>lighter ground</strong> if you must hunt, and do not dare set foot in the Forest or beyond until you have armed and armored yourself properly, or you will surely perish."`
            },
            {
                id: 'ground_shades',
                question: 'What do the different shades of ground mean?',
                unlocked: foughtInDarkerShade,
                answer: `"Watch the soil beneath your boots, friend. The <strong>roads</strong> are quietest, though never truly safe. Off the road, the <strong>lightest ground</strong> holds only the weakest vermin, <strong>darker patches</strong> draw out fiercer prey, and the <strong>darkest turf</strong> belongs to the deadliest beasts—and the rare curiosities—of each land."`
            },
            {
                id: 'gear_leveling',
                question: 'Why do my fists and weapons get stronger on their own?',
                unlocked: everLeveledItem,
                answer: `"A blade learns the hand that swings it—and even bare knuckles harden with use. Every piece of gear you wear drinks in battle experience alongside you, sharpening its power or deepening its quirks each time it levels. Just mind your footing: <strong>two-handed arms</strong> grow twice as fast per level, though any gear left on a corpse loses all its hard-earned levels when the next soul claims it."`
            },
            {
                id: 'potion_upgrades',
                question: 'Are potions worth upgrading?',
                unlocked: potionsUnlocked,
                answer: `"A double-edged draught, that. Upgrading your brews at the Magician lets them mend deeper wounds and—from the second tier onward—wrap you in <strong>protective life shields</strong> before battle begins. Best of all, you keep your old flasks and drink the weaker ones first, or sell them back for full coin. Just beware: once you upgrade, fresh potions cost <strong>ten times more</strong>, so don't leap ahead before your purse can bear it!"`
            },
            {
                id: 'raising_wizdom',
                question: 'Should I bother raising Wizdom?',
                unlocked: wizdomUnlocked,
                answer: `"Muscle swings the sword, aye, but <strong>Wizdom</strong> is what turns a greenhand into a legend. Not only does it multiply every scrap of experience you earn, once you reach <strong>3 Wizdom</strong> you begin earning <strong>two</strong> stat points every level—then <strong>three</strong> at 6, <strong>four</strong> at 10, and so on. Many a seasoned soul regrets neglecting their studies early on."`
            },
            {
                id: 'goodman_knife',
                question: "How do I get the Goodman's Knife?",
                unlocked: deaths >= 1 || hasReceivedKnife,
                answer: `"Show me you have the mettle to survive out there—slay a beast in the wilds <strong>before</strong> stepping foot into Oakhaven for the very first time. My hunting knife is only a modest cut above bare fists, yet it has kept more than a few travellers from meeting an early grave. And know this: if you fall, I see to it the blade is brought back to me—it can <strong>never</strong> be looted from a dead body."`
            },
            {
                id: 'death_gear',
                question: 'What happens to my gear when I die?',
                unlocked: deaths >= 1,
                answer: `"When a traveller falls, their pack is lost to the wilds—only <strong>up to three pieces they were actually wearing</strong> remain on the body, stripped back to Level 1 (and my knife is always returned to me). A gravestone marks the spot on your map, and any future adventurer who steps onto those bones can claim both those relics and a share of the fallen's gold—all the more if they carry high <strong>Charisma</strong>."`
            },
            {
                id: 'boss_corpse',
                question: 'Can I get my body back if I die to a Boss?',
                unlocked: bossCorpseUnlocked,
                answer: `"Aye—small mercies in dark times. Whenever a challenger falls in a boss's lair, the townsfolk swear their remains end up <strong>one step south</strong> of the beast's den. You may walk right up and reclaim what was dropped without waking the monster again."`
            },
            {
                id: 'run_away',
                question: 'How can I run away from a fight?',
                unlocked: deaths >= 3,
                answer: `"There is no shame in living to fight another day. Press the <strong>Flee</strong> button (or <strong>F</strong>) at any point in battle. If you carry a melee weapon and try to bolt <strong>before</strong> the first blow is traded, you must slip past the beast's reach—fail, and it will land one parting strike before you break free. Once combat is underway—or at any moment if you carry a <strong>ranged weapon</strong>—you can always escape unscathed."`
            },
            {
                id: 'find_shrines',
                question: 'How can I find those glowing shrines?',
                unlocked: hasSeenOrUsedShrine,
                answer: `"Keep your eyes peeled out in the wilds, traveller. Any shrine you lay eyes upon is <strong>marked right onto your map</strong> so you will not lose track of it. Better still, the moment you defeat a realm's <strong>Boss</strong>, every hidden shrine across that entire realm reveals itself on your map at once."`
            },
            {
                id: 'shrines_stronger',
                question: 'Are the shrines getting stronger?',
                unlocked: shrineStrongerUnlocked,
                answer: `"Sharp eyes, friend—you are not imagining it! Each time a regional <strong>Boss</strong> is slain, evil loosens its grip on the land and every untouched shrine across the world <strong>doubles in strength</strong>. If you can bear to walk past one while you're still strong enough to press on, it may be wise to <strong>wait and collect shrines after felling a boss</strong> rather than claiming them too soon."`
            },
            {
                id: 'enhancements_rerolls',
                question: 'What are Weapon Enhancements and Rerolls?',
                unlocked: rerollUnlocked,
                answer: `"Every smithy rolls a handful of blessed stock when a new hero sets out—<strong>Brutal</strong> edges, <strong>Enchanted</strong> gear that levels in half the time, <strong>Masterwork</strong> craftsmanship, <strong>Runic</strong> steel, and in the high peaks, <strong>Ancient</strong> relics. If a town's shelves look bare, hit <strong>Reroll Enhancements</strong>—it never strips a blessing away, only adds new ones across the town's wares. Just remember your rerolls are shared across every town!"`
            },
            {
                id: 'get_stronger',
                question: 'How do I get stronger?',
                unlocked: defeatedAlphaWolf && witchesKilled >= 3,
                answer: `"You felt it too, didn't you? The moment you felled the <strong>Alpha Wolf</strong>, every untouched shrine across the realm doubled in strength! Beyond that... I am only a townsman, not a master of war. You could brave the <strong>Desert</strong> in search of finer arms and armor, though those dunes swallow the unprepared whole. I am sorry I cannot offer more. It feels terribly morbid to say, traveller... yet if you were to fall, another adventurer might claim your gear and strike down the Alpha Wolf <strong>before</strong> touching those shrines, drawing far greater power from them."`
            },
            {
                id: 'break_cycle',
                question: 'How do I break this endless cycle?',
                unlocked: breakCycleUnlocked,
                answer: `"${breakCycleOpening} Forgive an old man's ramblings, traveller, yet I wonder: what if a hero finally slew the master of the peaks, <strong>turned their back on the lair</strong>, and sought out the <strong>Desert Djinn</strong> with a wish still spared? No tyrant can be born from a hero willing to lay down their own life for peace..."`
            }
        ];

        return allTopics.filter(t => t.unlocked);
    }
}

const getNow = () => (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();

// =========================================================================
// PLAYER CLASS
// =========================================================================
class Player {
    constructor(startX = 24, startY = 84, name = 'Wanderer', appearance = null) {
        this.x = startX;
        this.y = startY;
        this.name = name;
        this.appearance = appearance ? HeroAppearance.normalize(appearance) : HeroAppearance.randomize();

        // 6 Core Base Stats
        this.stats = {
            str: GAME_CONFIG.startingStats.str,
            dex: GAME_CONFIG.startingStats.dex,
            con: GAME_CONFIG.startingStats.con,
            wiz: GAME_CONFIG.startingStats.wiz,
            cha: GAME_CONFIG.startingStats.cha,
            int: GAME_CONFIG.startingStats.int
        };

        // Level & Experience (1-decimal precision)
        this.level = 1;
        this.exp = 0.0;
        this.totalExp = 0.0;
        this.unspentStatPoints = 0;
        this.pendingLevelUps = [];

        // 9-Slot Equipment + Per-Slot Expandable Inventories + Per-Player Fists Instance (can level up with EXP!)
        this.weaponId = 'fists';
        this.fistsWeapon = EquipmentFactory.createFistsWeapon();
        this.equipment = {
            mainHand: null,
            offHand: null,
            head: null,
            chest: null,
            trousers: null,
            boots: null,
            cloak: null,
            ring: null,
            amulet: null
        };
        this.slotInventory = {
            mainHand: [],
            offHand: [],
            head: [],
            chest: [],
            trousers: [],
            boots: [],
            cloak: [],
            ring: [],
            amulet: []
        };
        this.potionUpgradeLevel = 0; // Permanent Magician Potion Upgrade Tier (0..3 -> Lvl 1..4)
        this.potionCountsByTier = [0, 0, 0, 0]; // Retains potions by tier (lowest power used first!)
        this.potionPurchasePricesByTier = [[], [], [], []]; // Tracks exact gold spent per potion for accurate refunds
        this.lifeShields = [];       // Active separate Life Shield layers (e.g. [50], [100], or [100, 100])
        this.recentEquipmentLevelUps = [];

        // Shared Shop Reroll tracking (total across all shops, not per shop)
        this.shopRerollsUsed = 0;

        // Special progression, Djinn Wish & Goodman tracking
        this.combatsBeforeFirstTown = 0;
        this.hasVisitedFirstTown = false;
        this.receivedGoodmanKnife = false;
        this.djinnWishesGranted = 0;
        this.usedDjinnWishes = [];       // Wish slot IDs used this run ('reclaim_stats', 'all_enhancements', 'wish_death', 'master_attribute', 'wildcard')
        this.noLevelUpStatPoints = false; // Catch from Reclaim All Skill Points wish
        this.masteredAttribute = null;    // Chosen focus attribute from Master One Attribute wish
        this.canDualWield2H = false;      // Titan's Grip wildcard wish
        this.canFly = false;              // Wings of the Sky wildcard wish
        this.activeWildcardWish = null;   // Wildcard ID ('titan_grip' | 'wings_of_wind' | 'glass_cannon' | 'golden_alchemist' | 'iron_juggernaut')
        this.imbuedElement = null;

        // Runtime untethered flight coordinates (when Wings of the Sky is active)
        this.isFlying = false;
        this.flyX = startX;
        this.flyY = startY;

        // Vitals & Gold
        this.currentHp = this.maxHp;
        this.gold = 0;

        // Cross-Fight Average Damage Per Tick (DPT) Tracker (persists across real fights; manually resettable on HUD)
        this.dptTracker = {
            totalDamage: 0,
            totalTicks: 0,
            fightsCounted: 0
        };

        // Compatibility stubs for map & combat sprite renderers (all 9 visual slots)
        this.gear = {
            head: null,
            neck: null,
            ring: null,
            mainHand: null,
            offHand: null,
            chest: null,
            legs: null,
            feet: null,
            back: null
        };

        // Movement animation state
        this.visualX = startX;
        this.visualY = startY;
        this.moveFromX = startX;
        this.moveFromY = startY;
        this.moveAnimStart = null;
        this.moveAnimDuration = 115;
        this.moveDirX = 0;
        this.moveDirY = 1;
        this.bumpAnimStart = null;
        this.bumpDuration = 75;
        this.bumpDirX = 0;
        this.bumpDirY = 0;
        this.stepPuffs = [];
    }

    recordCombatDpt(damageDealt, ticks, countFight = true) {
        const dmg = Math.max(0, Number(damageDealt) || 0);
        const tks = Math.max(0, Math.floor(Number(ticks) || 0));
        if (tks <= 0) return;
        if (!this.dptTracker || typeof this.dptTracker !== 'object') {
            this.dptTracker = { totalDamage: 0, totalTicks: 0, fightsCounted: 0 };
        }
        this.dptTracker.totalDamage = round1((this.dptTracker.totalDamage || 0) + dmg);
        this.dptTracker.totalTicks = (this.dptTracker.totalTicks || 0) + tks;
        if (countFight) {
            this.dptTracker.fightsCounted = (this.dptTracker.fightsCounted || 0) + 1;
        }
    }

    resetDptTracker() {
        this.dptTracker = { totalDamage: 0, totalTicks: 0, fightsCounted: 0 };
    }

    get averageDpt() {
        if (!this.dptTracker || !this.dptTracker.totalTicks) return 0;
        return round1(this.dptTracker.totalDamage / this.dptTracker.totalTicks);
    }

    // Backwards-compatible flat inventory getter/helper
    get inventory() {
        const all = [];
        for (const s of EQUIPMENT_SLOT_DEFS) {
            const arr = this.slotInventory[s.key];
            if (Array.isArray(arr)) all.push(...arr);
        }
        return all;
    }

    getSlotInventory(slot) {
        if (!this.slotInventory[slot]) this.slotInventory[slot] = [];
        return this.slotInventory[slot];
    }

    addItemToSlotInventory(item) {
        if (!item || !item.slot) return false;
        const arr = this.getSlotInventory(item.slot);
        if (!arr.some(i => i.uid === item.uid)) {
            arr.push(item);
        }
        return true;
    }

    removeItemFromSlotInventory(slot, uid) {
        const arr = this.getSlotInventory(slot);
        const idx = arr.findIndex(i => i.uid === uid);
        if (idx === -1) return null;
        return arr.splice(idx, 1)[0];
    }

    // Flat stat bonuses granted by currently equipped items (e.g. specialized armor)
    getEquipmentStatBonus(statKey) {
        if (!this.equipment) return 0;
        let bonus = 0;
        for (const item of Object.values(this.equipment)) {
            if (item && item.statBonuses && typeof item.statBonuses[statKey] === 'number') {
                bonus += item.statBonuses[statKey];
            }
        }
        return bonus;
    }

    // Multiplicative stat modifiers granted by currently equipped armor pieces
    // Scales from Boots (smallest multiplier) -> Headgear -> Trousers -> Cloaks -> Chestplate (highest multiplier)
    getEquipmentStatMultiplier(statKey) {
        if (!this.equipment) return 1;
        let mult = 1;
        for (const item of Object.values(this.equipment)) {
            if (item && item.statMultipliers && typeof item.statMultipliers[statKey] === 'number' && item.statMultipliers[statKey] > 0) {
                mult *= item.statMultipliers[statKey];
            }
        }
        return Number(mult.toFixed(6));
    }

    // Total stat before applying armor times multipliers (Base + Flat Gear Bonuses)
    getPreMultiplierStat(statKey) {
        const base = typeof this.stats[statKey] === 'number' ? this.stats[statKey] : 0;
        return base + this.getEquipmentStatBonus(statKey);
    }

    // Effective Stat Accessors:
    // Applies armor stat multipliers to (Base Stat + Flat Gear Stat Bonuses) and always rounds to the nearest whole number!
    get str() { return this.getStat('str'); }
    set str(v) { this.stats.str = v; }

    get dex() { return this.getStat('dex'); }
    set dex(v) { this.stats.dex = v; }

    get con() { return this.getStat('con'); }
    set con(v) { this.stats.con = v; }

    get wiz() { return this.getStat('wiz'); }
    set wiz(v) { this.stats.wiz = v; }

    get cha() { return this.getStat('cha'); }
    set cha(v) { this.stats.cha = v; }

    get int() { return this.getStat('int'); }
    set int(v) { this.stats.int = v; }

    getStat(key) {
        const preMult = this.getPreMultiplierStat(key);
        const mult = this.getEquipmentStatMultiplier(key);
        return Math.round(preMult * mult);
    }

    // Preview of spending `count` Base Stat Points on `statKey` (defaults to +1):
    // Shows Base Stat (curBase -> curBase + count) and Effective Total Stat after flat gear bonuses & armor multipliers (curTotal -> nextTotal)
    getStatPointPreview(statKey, count = 1) {
        const pts = Math.max(1, Math.floor(Number(count) || 1));
        const curBase = typeof this.stats[statKey] === 'number' ? this.stats[statKey] : 0;
        const nextBase = curBase + pts;
        const flatGear = this.getEquipmentStatBonus(statKey);
        const mult = this.getEquipmentStatMultiplier(statKey);
        const curTotal = Math.round((curBase + flatGear) * mult);
        const nextTotal = Math.round((nextBase + flatGear) * mult);
        const totalDelta = nextTotal - curTotal;
        return {
            curBase,
            nextBase,
            baseDelta: pts,
            flatGear,
            mult,
            curTotal,
            nextTotal,
            totalDelta
        };
    }

    // =========================================================================
    // CHARISMA (CHA) ECONOMY & SHOP REROLL BONUSES
    // =========================================================================
    // 1. Town Shop Cost Reduction (Hyperbolic Curve):
    //    Pct Discount = min(75%, CHA / (CHA + 50)) -> smooth scaling across all regions!
    //    Reduces item cost by max(Pct Discount, flat CHA), never falling below the 25% wholesale floor (min 1g).
    get chaShopDiscountMultiplier() {
        const k = GAME_CONFIG.chaShopDiscountK !== undefined ? GAME_CONFIG.chaShopDiscountK : 50;
        const minRatio = GAME_CONFIG.chaShopMinCostRatio !== undefined ? GAME_CONFIG.chaShopMinCostRatio : 0.25;
        const maxDisc = Math.max(0, 1 - minRatio);
        const effCha = Math.max(0, Number(this.cha) || 0);
        const disc = Math.min(maxDisc, effCha / (effCha + Math.max(1, k)));
        return Math.max(minRatio, Number((1 - disc).toFixed(6)));
    }

    getMinWholesaleCost(baseCost) {
        const raw = Math.max(1, Number(baseCost) || 1);
        const minRatio = GAME_CONFIG.chaShopMinCostRatio !== undefined ? GAME_CONFIG.chaShopMinCostRatio : 0.25;
        return Math.max(1, Math.ceil(raw * minRatio));
    }

    getDiscountedCost(baseCost) {
        const raw = Math.max(1, Number(baseCost) || 1);
        const minCost = this.getMinWholesaleCost(raw);
        const pctReduction = raw * (1 - this.chaShopDiscountMultiplier);
        const flatReduction = Math.max(0, Number(this.cha) || 0);
        const reduction = Math.max(pctReduction, flatReduction);
        const discounted = Math.round(raw - reduction);
        return Math.max(minCost, discounted);
    }

    // 2. Total Shop Rerolls from Charisma (1 at CHA 1; +1 at CHA 3 (+2); +1 at CHA 6 (+3); +1 at CHA 10 (+4); +1 at CHA 15 (+5)...)
    static getTotalRerollsForCha(chaVal) {
        const c = Math.max(1, Math.floor(Number(chaVal) || 1));
        return Math.max(1, Math.floor((Math.sqrt(8 * c + 1) - 1) / 2));
    }

    get maxShopRerolls() {
        const bonusRerolls = this.activeWildcardWish === 'golden_alchemist' ? 3 : 0;
        return Player.getTotalRerollsForCha(this.cha) + bonusRerolls;
    }

    get nextRerollChaThreshold() {
        const k = Player.getTotalRerollsForCha(this.cha);
        return ((k + 1) * (k + 2)) / 2;
    }

    getPotionCost(baseCost) {
        const baseDiscounted = this.getDiscountedCost(baseCost);
        if (this.activeWildcardWish === 'golden_alchemist') {
            return Math.max(1, Math.round(baseDiscounted * 0.5));
        }
        return baseDiscounted;
    }

    get shopRerollsRemaining() {
        return Math.max(0, this.maxShopRerolls - (this.shopRerollsUsed || 0));
    }

    useShopReroll() {
        if (this.shopRerollsRemaining <= 0) return false;
        this.shopRerollsUsed = (this.shopRerollsUsed || 0) + 1;
        return true;
    }

    // 3. Monster Gold Looted Multiplier: +3% per point of CHA (+100% if Midas's Transmutation)
    get chaGoldLootMultiplier() {
        const perPt = GAME_CONFIG.chaGoldLootPerPoint !== undefined ? GAME_CONFIG.chaGoldLootPerPoint : 0.03;
        const base = 1 + (this.cha * perPt);
        return this.activeWildcardWish === 'golden_alchemist' ? Number((base * 2).toFixed(4)) : base;
    }

    // 4. Corpse Gold Recovered Multiplier: +5% relative recovery per point of CHA on the [10%, 20%] base recovery
    get chaCorpseGoldMultiplier() {
        const perPt = GAME_CONFIG.chaCorpseGoldPerPoint !== undefined ? GAME_CONFIG.chaCorpseGoldPerPoint : 0.05;
        return 1 + (this.cha * perPt);
    }

    calculateRecoveredCorpseGold(deadCharacterGold, rng = Math.random) {
        const rawGold = Math.max(0, Number(deadCharacterGold) || 0);
        if (rawGold <= 0) return 0;
        // Base roll in [10%, 20%]
        const baseFraction = 0.10 + (rng() * 0.10);
        const boostedFraction = Math.min(1.0, baseFraction * this.chaCorpseGoldMultiplier);
        return Math.max(1, Math.round(rawGold * boostedFraction));
    }

    // Check if an exact item (including enhancements) is currently equipped or in slot inventory
    hasExactItemEquipped(shopItem) {
        if (!shopItem || !shopItem.slot) return false;
        const sig = EquipmentFactory.getItemExactSignature(shopItem);
        const eq = this.equipment[shopItem.slot];
        if (eq && EquipmentFactory.getItemExactSignature(eq) === sig) return true;
        if (shopItem.canOffHand && this.equipment.offHand && EquipmentFactory.getItemExactSignature(this.equipment.offHand) === sig) {
            return true;
        }
        return false;
    }

    hasExactItemInSlotInventory(shopItem) {
        if (!shopItem || !shopItem.slot) return false;
        const sig = EquipmentFactory.getItemExactSignature(shopItem);
        if (this.getSlotInventory(shopItem.slot).some(inv => EquipmentFactory.getItemExactSignature(inv) === sig)) {
            return true;
        }
        if (shopItem.canOffHand && this.getSlotInventory('offHand').some(inv => EquipmentFactory.getItemExactSignature(inv) === sig)) {
            return true;
        }
        return false;
    }

    isWeaponBlockedByTitanGrip(item) {
        if (!this.canDualWield2H || !item) return false;
        return item.subtype === 'bow' || item.subtype === 'sling' || item.category === 'Ranged Weapons';
    }

    isSlotLockedByDjinn(slot) {
        return !!(this.equipment && this.equipment[slot] && this.equipment[slot].lockedByDjinn);
    }

    getEquippableItemsForSlot(slot) {
        const direct = [...this.getSlotInventory(slot)];
        if (slot === 'offHand') {
            const mhItems = this.getSlotInventory('mainHand').filter(it => {
                if (!it) return false;
                if (this.isWeaponBlockedByTitanGrip(it)) return false;
                if (this.canDualWield2H) return true; // Titan's Grip: any non-ranged 2H or 1H weapon can go in Off-Hand!
                return !!(it.canOffHand || it.handedness === '1H' || !it.isTwoHanded);
            });
            for (const it of mhItems) {
                if (!direct.some(d => d.uid === it.uid)) {
                    direct.push(it);
                }
            }
        }
        return direct;
    }

    // =========================================================================
    // EQUIP / UNEQUIP WITH PER-SLOT INVENTORY, 1H/2H DUAL-WIELDING & DJINN BINDING
    // =========================================================================
    equipItem(item, targetSlot = null) {
        if (!item || !item.slot) return false;
        if (this.isWeaponBlockedByTitanGrip(item)) return false;

        const canUseInOffHand = !!(
            this.canDualWield2H && item.slot === 'mainHand'
                ? true
                : (item.canOffHand || item.handedness === '1H' || (item.slot === 'mainHand' && !item.isTwoHanded))
        );
        let slot = item.slot;
        if (targetSlot === 'offHand' && (item.slot === 'offHand' || canUseInOffHand)) {
            slot = 'offHand';
        } else if (targetSlot === 'mainHand' && item.slot === 'mainHand') {
            slot = 'mainHand';
        }

        // Cannot replace a Djinn-bound (Soulbound) item!
        if (this.isSlotLockedByDjinn(slot)) return false;

        // Check mutual exclusion when NOT using Titan's Grip:
        if (!this.canDualWield2H) {
            if (slot === 'mainHand' && item.isTwoHanded && this.equipment.offHand) {
                const canKeepArrowsWithBow = (item.subtype === 'bow' && this.equipment.offHand.subtype === 'arrows');
                if (!canKeepArrowsWithBow && this.isSlotLockedByDjinn('offHand')) return false;
            } else if (slot === 'offHand' && this.equipment.mainHand && this.equipment.mainHand.isTwoHanded) {
                const canPairArrowsWithBow = (this.equipment.mainHand.subtype === 'bow' && item.subtype === 'arrows');
                if (!canPairArrowsWithBow && this.isSlotLockedByDjinn('mainHand')) return false;
            }
        }

        // Remove from slot inventory if present (check both mainHand and offHand for weapons)
        this.removeItemFromSlotInventory(slot, item.uid);
        if (slot === 'mainHand' || slot === 'offHand') {
            this.removeItemFromSlotInventory('mainHand', item.uid);
            this.removeItemFromSlotInventory('offHand', item.uid);
        }

        // Mutual exclusion (bypassed completely when Titan's Grip is active!)
        if (!this.canDualWield2H) {
            if (slot === 'mainHand' && item.isTwoHanded) {
                if (this.equipment.offHand) {
                    const canKeepArrowsWithBow = (item.subtype === 'bow' && this.equipment.offHand.subtype === 'arrows');
                    if (!canKeepArrowsWithBow) {
                        this.addItemToSlotInventory(this.equipment.offHand);
                        this.equipment.offHand = null;
                    }
                }
            } else if (slot === 'offHand') {
                const mh = this.equipment.mainHand;
                if (mh && mh.isTwoHanded) {
                    const canPairArrowsWithBow = (mh.subtype === 'bow' && item.subtype === 'arrows');
                    if (!canPairArrowsWithBow) {
                        this.addItemToSlotInventory(mh);
                        this.equipment.mainHand = null;
                        this.weaponId = 'fists';
                    }
                }
            }
        }

        // Move previously equipped item in target slot to its natural slot inventory!
        if (this.equipment[slot]) {
            this.addItemToSlotInventory(this.equipment[slot]);
        }

        // If Master One Attribute wish is active, enforce attribute consolidation on newly equipped gear too
        if (this.masteredAttribute && typeof EquipmentFactory.applyMasteredAttributeToItem === 'function') {
            EquipmentFactory.applyMasteredAttributeToItem(item, this.masteredAttribute);
        }

        this.equipment[slot] = item;
        if (slot === 'mainHand') {
            this.weaponId = item.templateId || 'fists';
        }
        this.currentHp = Math.min(this.currentHp, this.maxHp);
        this.syncVisualGearStubs();
        return true;
    }

    unequipSlot(slot) {
        if (!this.equipment[slot]) return null;
        if (this.isSlotLockedByDjinn(slot)) return null;
        const removed = this.equipment[slot];
        this.equipment[slot] = null;
        this.addItemToSlotInventory(removed);
        if (slot === 'mainHand') {
            this.weaponId = 'fists';
        }
        this.currentHp = Math.min(this.currentHp, this.maxHp);
        this.syncVisualGearStubs();
        return removed;
    }

    // Swap Main Hand and Off-Hand weapons (supports 2H swapping when Titan's Grip is active; blocked if either is Djinn-bound)
    canSwapMainAndOffHand() {
        if (this.isSlotLockedByDjinn('mainHand') || this.isSlotLockedByDjinn('offHand')) return false;
        const mh = this.equipment.mainHand;
        const ohw = this.offHandWeapon;
        if (ohw) {
            if (this.canDualWield2H) return true;
            return !mh || !mh.isTwoHanded;
        }
        if (this.canDualWield2H) {
            return !!(mh && !this.isWeaponBlockedByTitanGrip(mh) && !this.equipment.offHand);
        }
        return !!(mh && !mh.isTwoHanded && mh.canOffHand && !this.equipment.offHand);
    }

    swapMainAndOffHand() {
        if (!this.canSwapMainAndOffHand()) return false;
        const mh = this.equipment.mainHand;
        const ohw = this.offHandWeapon;
        this.equipment.mainHand = ohw || null;
        const canPutMhInOff = this.canDualWield2H
            ? !!(mh && !this.isWeaponBlockedByTitanGrip(mh))
            : !!(mh && !mh.isTwoHanded && mh.canOffHand);
        this.equipment.offHand = canPutMhInOff ? mh : null;
        this.weaponId = this.equipment.mainHand ? (this.equipment.mainHand.templateId || 'fists') : 'fists';
        this.currentHp = Math.min(this.currentHp, this.maxHp);
        this.syncVisualGearStubs();
        return true;
    }

    // =========================================================================
    // DJINN WISHES EXECUTION METHODS
    // =========================================================================
    hasUsedDjinnWish(wishSlotId) {
        return Array.isArray(this.usedDjinnWishes) && this.usedDjinnWishes.includes(wishSlotId);
    }

    markDjinnWishUsed(wishSlotId) {
        if (!Array.isArray(this.usedDjinnWishes)) this.usedDjinnWishes = [];
        if (!this.usedDjinnWishes.includes(wishSlotId)) {
            this.usedDjinnWishes.push(wishSlotId);
        }
    }

    // Wish 1: Reclaim All Skill Points (levels + bosses + shrines) -> Catch: no more stat points from leveling up!
    reclaimAllStatPoints() {
        let refunded = 0;
        for (const s of STAT_KEYS) {
            const startVal = (GAME_CONFIG.startingStats && GAME_CONFIG.startingStats[s.key] !== undefined)
                ? GAME_CONFIG.startingStats[s.key]
                : 1;
            const curVal = Number(this.stats[s.key]) || startVal;
            const gained = Math.max(0, curVal - startVal);
            refunded += gained;
            this.stats[s.key] = startVal;
        }
        this.unspentStatPoints = (this.unspentStatPoints || 0) + refunded;
        for (let i = 0; i < refunded; i++) {
            this.pendingLevelUps.push(this.level);
        }
        this.noLevelUpStatPoints = true;
        this.markDjinnWishUsed('reclaim_stats');
        this.currentHp = Math.min(this.currentHp, this.maxHp);
        return { refunded, totalUnspent: this.unspentStatPoints };
    }

    // Wish 2: Crown of Perfection — imbue 1 equipped gear piece with ALL 5 enhancements, permanently bound!
    applyAllEnhancementsWish(slotKey, rng = Math.random) {
        const item = this.equipment ? this.equipment[slotKey] : null;
        if (!item) return null;
        EquipmentFactory.applyAllEnhancementsAndBind(item, rng);
        this.markDjinnWishUsed('all_enhancements');
        this.currentHp = Math.min(this.currentHp, this.maxHp);
        return item;
    }

    // Wish 4: Master One Attribute — consolidate all attribute upgrade levels into `attrKey` on items with it, strip on others
    applyMasteredAttributeWish(attrKey) {
        if (!attrKey || !INNATE_BONUS_DEFS[attrKey]) return null;
        this.masteredAttribute = attrKey;
        const allItems = [];
        if (this.fistsWeapon) allItems.push(this.fistsWeapon);
        for (const s of EQUIPMENT_SLOT_DEFS) {
            if (this.equipment[s.key]) allItems.push(this.equipment[s.key]);
            for (const invIt of this.getSlotInventory(s.key)) {
                if (invIt) allItems.push(invIt);
            }
        }
        let totalTransferred = 0;
        let totalLost = 0;
        let itemsAffected = 0;
        for (const it of allItems) {
            const res = EquipmentFactory.applyMasteredAttributeToItem(it, attrKey);
            if (res.transferred > 0 || res.lost > 0) itemsAffected++;
            totalTransferred += res.transferred;
            totalLost += res.lost;
        }
        this.markDjinnWishUsed('master_attribute');
        return { attrKey, totalTransferred, totalLost, itemsAffected };
    }

    // Wish 5: Random Wildcard Pool perk
    applyWildcardWish(wildcardId) {
        const def = DJINN_WILDCARD_POOL.find(w => w.id === wildcardId);
        if (!def) return null;
        this.activeWildcardWish = wildcardId;
        this.markDjinnWishUsed('wildcard');
        let detailMsg = def.desc;

        if (wildcardId === 'titan_grip') {
            this.canDualWield2H = true;
            // Unequip any currently worn Ranged weapons (Bows/Slings) back to bag!
            if (this.equipment.mainHand && this.isWeaponBlockedByTitanGrip(this.equipment.mainHand)) {
                const oldRanged = this.equipment.mainHand;
                oldRanged.lockedByDjinn = false; // Allow safe removal if somehow bound
                this.equipment.mainHand = null;
                this.addItemToSlotInventory(oldRanged);
                this.weaponId = 'fists';
            }
            if (this.equipment.offHand && (this.isWeaponBlockedByTitanGrip(this.equipment.offHand) || this.equipment.offHand.subtype === 'arrows')) {
                const oldOff = this.equipment.offHand;
                this.equipment.offHand = null;
                this.addItemToSlotInventory(oldOff);
            }
            detailMsg = "You can now dual-wield 2-Handed weapons (2H+2H, 2H+Shield, 2H+1H)! Ranged weapons are sealed.";
        } else if (wildcardId === 'wings_of_wind') {
            this.canFly = true;
            this.isFlying = false;
            this.flyX = this.x;
            this.flyY = this.y;
            detailMsg = 'Radiant wings burst from your shoulders! Press [F] in the overworld to fly freely off the grid, and [F] to land.';
        } else if (wildcardId === 'glass_cannon') {
            detailMsg = 'Your weapon damage is permanently DOUBLED (2.0×), but your Armor, Magic Armor, and Shield Block are now 0!';
        } else if (wildcardId === 'golden_alchemist') {
            const burst = Math.max(500, this.level * 1000);
            this.gold += burst;
            detailMsg = `Gained +${burst.toLocaleString()}g, +100% monster Gold, +3 Shop Rerolls, and -50% Potion cost! Shrines now transmute into Gold.`;
        } else if (wildcardId === 'iron_juggernaut') {
            detailMsg = 'Your Armor & Magic Armor are DOUBLED (2.0×) with 50% automatic reflect, but Crit Chance & Dodge Chance are now 0%!';
        }

        this.currentHp = Math.min(this.currentHp, this.maxHp);
        this.syncVisualGearStubs();
        return { wildcardId, title: def.title, detailMsg };
    }

    syncVisualGearStubs() {
        this.gear.head = this.equipment.head;
        this.gear.neck = this.equipment.amulet;
        this.gear.ring = this.equipment.ring;
        this.gear.mainHand = this.equipment.mainHand;
        this.gear.offHand = this.equipment.offHand;
        this.gear.chest = this.equipment.chest;
        this.gear.legs = this.equipment.trousers;
        this.gear.feet = this.equipment.boots;
        this.gear.back = this.equipment.cloak;
    }

    // Compact visual gear snapshot for Fallen Hero logs (small JSON safe to store per death)
    getVisualGearSnapshot() {
        this.syncVisualGearStubs();
        const snap = {};
        const slots = ['head', 'chest', 'legs', 'feet', 'back', 'neck', 'ring', 'mainHand', 'offHand'];
        for (const sk of slots) {
            const item = this.gear && this.gear[sk];
            if (item) {
                const tid = item.templateId || item.canonicalTemplateId || item.catalogId || item.id || '';
                snap[sk] = {
                    templateId: tid,
                    id: tid,
                    catalogId: tid,
                    name: item.name || '',
                    slot: item.slot || sk,
                    subtype: item.subtype || null,
                    region: item.region || 'Plains',
                    tier: item.tier || 1,
                    weaponType: item.weaponType || item.subtype || null,
                    damageType: item.damageType || 'physical',
                    isTwoHanded: !!(item.isTwoHanded || item.twoHanded),
                    twoHanded: !!(item.isTwoHanded || item.twoHanded),
                    isShield: !!(item.isShield || item.subtype === 'shield'),
                    isGoodmanKnife: !!item.isGoodmanKnife,
                    enhancements: Array.isArray(item.enhancements) ? [...item.enhancements] : []
                };
            } else {
                snap[sk] = null;
            }
        }
        return snap;
    }

    hasGoodmanKnife() {
        if (this.equipment.mainHand && this.equipment.mainHand.isGoodmanKnife) return true;
        if (this.equipment.offHand && this.equipment.offHand.isGoodmanKnife) return true;
        return this.getSlotInventory('mainHand').some(i => i && i.isGoodmanKnife) ||
            this.getSlotInventory('offHand').some(i => i && i.isGoodmanKnife);
    }

    // Gather lootable equipment on death:
    // - ONLY currently equipped items can drop (bag items are lost, and Goodman's Knife is returned to the Goodman)
    // - Randomly selects up to 3 equipped items
    // - Every dropped item loses its levels and returns to Level 1 with 0 EXP (retaining its region & enhancements)
    extractCorpseLootOnDeath(rng = Math.random) {
        const equippedCandidates = [];
        let hadKnife = false;
        for (const s of EQUIPMENT_SLOT_DEFS) {
            const it = this.equipment[s.key];
            if (it) {
                if (it.isGoodmanKnife) hadKnife = true;
                else equippedCandidates.push(it);
            }
            for (const invItem of this.getSlotInventory(s.key)) {
                if (invItem && invItem.isGoodmanKnife) {
                    hadKnife = true;
                }
            }
        }
        // Fisher-Yates shuffle of equipped candidates, then pick up to 3 random items
        const shuffled = [...equippedCandidates];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            const tmp = shuffled[i];
            shuffled[i] = shuffled[j];
            shuffled[j] = tmp;
        }
        const picked = shuffled.slice(0, 3);
        const resetItems = picked.map(it => EquipmentFactory.resetItemToLevelOne(it)).filter(Boolean);
        return {
            lootItems: resetItems,
            droppedCount: resetItems.length,
            totalEquippedCount: equippedCandidates.length,
            hadGoodmanKnife: hadKnife,
            gold: this.gold
        };
    }

    getEnchantmentBonuses() {
        let goldBonus = 0;
        let expBonus = 0;
        let dodgeBonus = 0;
        let lifeSteal = 0;
        for (const s of EQUIPMENT_SLOT_DEFS) {
            const it = this.equipment[s.key];
            if (it && it.enchantment) {
                if (it.enchantment.key === 'goldBonus') goldBonus += it.enchantment.val;
                if (it.enchantment.key === 'expBonus') expBonus += it.enchantment.val;
                if (it.enchantment.key === 'dodgeBonus') dodgeBonus += it.enchantment.val;
                if (it.enchantment.key === 'lifeSteal') lifeSteal += it.enchantment.val;
            }
        }
        return { goldBonus, expBonus, dodgeBonus, lifeSteal };
    }

    // Max HP = Base (4) + STR * 2 + CON * 6 (1-decimal precision)
    get maxHp() {
        const raw = GAME_CONFIG.baseHp +
            (this.str * GAME_CONFIG.strHpPerPoint) +
            (this.con * GAME_CONFIG.conHpPerPoint);
        return Math.max(1, round1(raw));
    }

    // Dodge Chance = Base (2%) + DEX * 1% + Enchanted Dodge Bonuses (0% if Living Fortress)
    get dodgeChance() {
        if (this.activeWildcardWish === 'iron_juggernaut') return 0;
        const ench = this.getEnchantmentBonuses();
        return Math.max(0, Math.min(0.95, GAME_CONFIG.baseDodge + (this.dex * GAME_CONFIG.dexDodgePerPoint) + ench.dodgeBonus));
    }

    get dodge() {
        return this.dodgeChance;
    }

    get dodgeDamageNegated() {
        return Math.max(0, round1(this.dex * GAME_CONFIG.dodgeNegatePerDex));
    }

    // =========================================================================
    // INNATE BONUS HELPERS & CRIT CHANCE / EXCESS CRIT -> CRIT DAMAGE
    // =========================================================================
    static getItemBonusLevel(item, bonusKey, partKey = null) {
        if (!item || !item.innateBonuses || !item.innateBonuses[bonusKey]) return 0;
        const b = item.innateBonuses[bonusKey];
        if (partKey && typeof b[partKey] === 'number') return b[partKey];
        if (bonusKey === 'bleed') {
            return Math.max(b.level || 0, b.lvl || 0, b.dmgLvl || 0);
        }
        if (bonusKey === 'poison') {
            return Math.max(b.level || 0, b.lvl || 0, b.chanceLvl || 0);
        }
        if (typeof b.level === 'number') return b.level;
        if (typeof b.lvl === 'number') return b.lvl;
        return 0;
    }

    getTotalInnateBonusLevel(bonusKey, partKey = null) {
        let total = 0;
        const w = this.weapon;
        if (w) total += Player.getItemBonusLevel(w, bonusKey, partKey);
        const oh = this.equipment.offHand;
        if (oh && (this.canDualWield2H || !w || !w.isTwoHanded || (w.subtype === 'bow' && oh.subtype === 'arrows'))) {
            total += Player.getItemBonusLevel(oh, bonusKey, partKey);
        }
        if (bonusKey === 'oppressive' || bonusKey === 'clever') {
            if (this.equipment.ring) total += Player.getItemBonusLevel(this.equipment.ring, bonusKey, partKey);
            if (this.equipment.amulet) total += Player.getItemBonusLevel(this.equipment.amulet, bonusKey, partKey);
        }
        return total;
    }

    // Total attack bonus level for a specific weapon strike (includes Ring, Amulet, and Shield for Oppressive & Clever!)
    getAttackBonusLevel(weaponItem, bonusKey, partKey = null) {
        let total = Player.getItemBonusLevel(weaponItem || this.weapon, bonusKey, partKey);
        if (bonusKey === 'oppressive' || bonusKey === 'clever') {
            if (this.equipment.ring) total += Player.getItemBonusLevel(this.equipment.ring, bonusKey, partKey);
            if (this.equipment.amulet) total += Player.getItemBonusLevel(this.equipment.amulet, bonusKey, partKey);
            const sh = this.equippedShield;
            if (sh && sh !== weaponItem) total += Player.getItemBonusLevel(sh, bonusKey, partKey);
        }
        return total;
    }

    // Raw Crit Chance = Base (2%) + INT * 1% + 5%/LVL from Crit Chance innate bonuses
    get rawCritChance() {
        const bonusLvls = this.getTotalInnateBonusLevel('crit_chance');
        return Math.max(0, GAME_CONFIG.baseCrit + (this.int * GAME_CONFIG.intCritPerPoint) + (bonusLvls * 0.05));
    }

    // Effective Crit Chance capped at 100% (excess overflows into Crit Damage! 0% if Living Fortress)
    get critChance() {
        if (this.activeWildcardWish === 'iron_juggernaut') return 0;
        return Math.max(0, Math.min(1.0, this.rawCritChance));
    }

    // Excess Crit Chance above 100% (decimal, e.g. 1.00 = 100 excess percentage points)
    get excessCritChance() {
        return Math.max(0, Math.round((this.rawCritChance - 1.0) * 1000) / 1000);
    }

    // Square-root conversion of Excess Crit above 100% into Crit Damage:
    // e.g. +100% excess crit (100 excess points) -> sqrt(100) = +10% (+0.10) Crit Damage!
    get excessCritDamageBonus() {
        const excessPts = this.excessCritChance * 100;
        if (excessPts <= 0) return 0;
        return Math.round((Math.sqrt(excessPts) / 100) * 10000) / 10000;
    }

    // Total Crit Damage Bonus % = 5%/LVL from Crit Damage innate bonuses + sqrt(Excess Crit % points)
    get critDamageBonusPct() {
        const critDmgLvls = this.getTotalInnateBonusLevel('crit_damage');
        return Math.round(((critDmgLvls * 0.05) + this.excessCritDamageBonus) * 10000) / 10000;
    }

    get critDamageMultiplier() {
        return 1 + this.critDamageBonusPct;
    }

    get crit() {
        return this.critChance;
    }

    get strArmorBonus() {
        const perPt = GAME_CONFIG.strArmorPerPoint !== undefined ? GAME_CONFIG.strArmorPerPoint : 0.5;
        return Math.max(0, round1(this.str * perPt));
    }

    get totalArmor() {
        if (this.activeWildcardWish === 'glass_cannon') return 0;
        const armorSlots = ['head', 'chest', 'trousers', 'boots', 'cloak'];
        let sum = this.strArmorBonus;
        for (const key of armorSlots) {
            const it = this.equipment[key];
            if (it && it.armor) sum += it.armor;
        }
        if (this.imbuedElement === 'Earth') {
            sum = round1(sum * 1.25);
        }
        if (this.activeWildcardWish === 'iron_juggernaut') {
            sum = round1(sum * 2.0);
        }
        return round1(sum);
    }

    get totalMagicArmor() {
        if (this.activeWildcardWish === 'glass_cannon') return 0;
        const magicSlots = ['ring', 'amulet'];
        let sum = 0;
        for (const key of magicSlots) {
            const it = this.equipment[key];
            if (it && it.magicArmor) sum += it.magicArmor;
        }
        if (this.imbuedElement === 'Earth') {
            sum = round1(sum * 1.25);
        }
        if (this.activeWildcardWish === 'iron_juggernaut') {
            sum = round1(sum * 2.0);
        }
        return sum;
    }

    get equippedShield() {
        const oh = this.equipment.offHand;
        return (oh && oh.subtype === 'shield') ? oh : null;
    }

    get shieldBlockChance() {
        if (this.activeWildcardWish === 'glass_cannon') return 0;
        const sh = this.equippedShield;
        if (!sh) return 0;
        const blockStat = sh.blockStat || 'dex';
        const mod = sh.effectiveBlockChanceMod !== undefined ? sh.effectiveBlockChanceMod : (sh.blockChanceMod || 0);
        return Math.max(0, Math.min(1.0, this.getStat(blockStat) * mod));
    }

    get shieldBlockReductionPct() {
        const sh = this.equippedShield;
        if (!sh) return 0;
        const pct = sh.effectiveBlockMitigationPct !== undefined
            ? sh.effectiveBlockMitigationPct
            : (sh.blockMitigationPct !== undefined ? sh.blockMitigationPct : 0.25);
        return Math.max(0, Math.min(0.85, Number(pct) || 0));
    }

    get shieldDamageNegated() {
        const sh = this.equippedShield;
        if (!sh) return 0;
        const s1 = sh.negateStat1 || (sh.strMod ? 'str' : 'dex');
        const m1 = sh.effectiveNegate1Mod !== undefined ? sh.effectiveNegate1Mod : (sh.negate1Mod !== undefined ? sh.negate1Mod : (s1 === 'str' ? (sh.strMod || 0) : (sh.dexMod || 0)));
        const s2 = sh.negateStat2 || 'con';
        const m2 = sh.effectiveNegate2Mod !== undefined ? sh.effectiveNegate2Mod : (sh.negate2Mod !== undefined ? sh.negate2Mod : (sh.conMod || 0));
        const raw = (this.getStat(s1) * m1) + (this.getStat(s2) * m2);
        return Math.max(0, round1(raw));
    }

    // Calculate total damage negated on a successful Shield Block:
    // Flat Negation + Percentage Reduction of incoming raw damage (capped at raw damage)
    calculateShieldBlockNegation(incomingRawDmg) {
        const raw = Math.max(0, round1(incomingRawDmg));
        const sh = this.equippedShield;
        if (!sh || raw <= 0) {
            return { totalNegated: 0, flatNegated: 0, pctNegated: 0, pct: 0 };
        }
        const pct = this.shieldBlockReductionPct;
        const pctNegRaw = round1(raw * pct);
        const flatNegRaw = this.shieldDamageNegated;
        const totalNegated = round1(Math.min(raw, flatNegRaw + pctNegRaw));
        const flatNegated = round1(Math.min(raw, flatNegRaw));
        const pctNegated = Math.max(0, round1(totalNegated - flatNegated));
        return { totalNegated, flatNegated, pctNegated, pct };
    }

    // Active Primary Weapon Resolution:
    // - Main-hand weapon replaces Fists (does not stack with Fists).
    // - When Main-hand is empty, returns this player's Fists instance (which gains EXP and levels up!).
    get weapon() {
        const mh = this.equipment.mainHand;
        if (mh) {
            if (mh.requiresArrows) {
                const oh = this.equipment.offHand;
                if (!oh || oh.subtype !== 'arrows') {
                    return this.fistsWeapon || GAME_CONFIG.weapons.fists;
                }
            }
            return mh;
        }
        if (this.weaponId === 'fists' && this.fistsWeapon) {
            return this.fistsWeapon;
        }
        return GAME_CONFIG.weapons[this.weaponId] || this.fistsWeapon || GAME_CONFIG.weapons.fists;
    }

    // Active Secondary (Off-Hand) Weapon Resolution (Dual-Wielding):
    // - Normally any 1H weapon equipped in offHand when primary weapon is not 2-handed.
    // - With Titan's Grip (`canDualWield2H`), ANY non-ranged 1H or 2H weapon can pair with a 2H or 1H Main Hand!
    // - Deals 0.5x damage on its own attack, while granting full innate bonuses!
    get offHandWeapon() {
        const oh = this.equipment.offHand;
        if (!oh || oh.subtype === 'shield' || oh.subtype === 'arrows') return null;
        if (this.isWeaponBlockedByTitanGrip(oh)) return null;
        const mh = this.equipment.mainHand;
        if (!this.canDualWield2H && mh && mh.isTwoHanded) return null;
        if (this.canDualWield2H || oh.canOffHand || oh.slot === 'mainHand' || oh.subtype === 'offhand_weapon' || oh.handedness === '1H') {
            return oh;
        }
        return null;
    }

    get isDualWielding() {
        return !!(this.offHandWeapon);
    }

    // Helper: check if weapon scales with two distinct stats (Dual-Stat) vs a single stat (Single-Stat)
    static isDualStatWeapon(w, useRangedMods = false) {
        if (!w) return false;
        let s1 = w.minStat || w.secondaryStat || 'dex';
        let s2 = w.maxStat || w.primaryStat || 'str';
        if (useRangedMods && w.isRanged && !(w.hasMagicRangedShot || w.subtype === 'staff')) {
            s1 = w.rangedMinStat || s1;
            s2 = w.rangedMaxStat || s2;
        }
        return s1 !== s2;
    }

    // Effective scaling stat value for a weapon:
    // - Single-Stat weapon ([X, X]): uses X directly
    // - Dual-Stat weapon ([A, B], A != B): uses Dual Stat Power `2 * sqrt(A * B)`
    //   (equals A + B at a 50/50 split, 98% at 60/40, 92% at 70/30, and never drops when gaining stats)
    getWeaponScalingStatValue(w, useRangedMods = false) {
        const targetW = w || this.weapon;
        if (!targetW) return 0;
        let minStatKey = targetW.minStat || targetW.secondaryStat || 'dex';
        let maxStatKey = targetW.maxStat || targetW.primaryStat || 'str';
        if (useRangedMods && targetW.isRanged && !(targetW.hasMagicRangedShot || targetW.subtype === 'staff')) {
            minStatKey = targetW.rangedMinStat || minStatKey;
            maxStatKey = targetW.rangedMaxStat || maxStatKey;
        }
        if (minStatKey !== maxStatKey) {
            const a = Math.max(0, this.getStat(minStatKey));
            const b = Math.max(0, this.getStat(maxStatKey));
            return 2 * Math.sqrt(a * b);
        }
        return Math.max(0, this.getStat(maxStatKey));
    }

    // Effective scaling stat value used for Bleed damage per hit on an item (Weapon or Shield)
    getItemBleedStatValue(item) {
        if (!item) return this.str;
        if (item.subtype === 'shield') {
            return Math.max(0, this.getStat(item.blockStat || 'dex'));
        }
        return this.getWeaponScalingStatValue(item, false);
    }

    // Compute bounds [low, high] for a specific weapon `w`
    // - Single-Stat weapons ([X, X]): `[X * minMod, X * maxMod]`
    // - Dual-Stat weapons ([A, B]): Dual Power `P = 2 * sqrt(A * B)` -> `[P * minMod, P * maxMod]`
    // - When `useRangedMods` is true:
    //   * Magic weapons (`hasMagicRangedShot || subtype === 'staff'`): `[max(P * minMod, 0.5 * P * maxMod), P * maxMod]`
    //     (Single-Stat INT weapons keep exact `[0.5 * INT * maxMod, INT * maxMod]`; Dual-Stat magic stays rock-solid!)
    //   * Ranged weapons (`isRanged`): uses ranged stats & `[rangedMinMod, rangedMaxMod]` with the same Single/Dual rule
    // - When `isSecondaryHand` is true (off-hand weapon), damage is halved (`0.5x`)!
    computeSingleWeaponBounds(w, useRangedMods = false, isSecondaryHand = false) {
        const targetW = w || this.weapon;
        let minStatKey = targetW.minStat || targetW.secondaryStat || 'dex';
        let maxStatKey = targetW.maxStat || targetW.primaryStat || 'str';

        let minMod = targetW.effectiveMinMod !== undefined ? targetW.effectiveMinMod : (targetW.minMod !== undefined ? targetW.minMod : (targetW.secondaryMult || 1));
        let maxMod = targetW.effectiveMaxMod !== undefined ? targetW.effectiveMaxMod : (targetW.maxMod !== undefined ? targetW.maxMod : (targetW.primaryMult || 2));

        // Magic Ranged Free Attack
        if (useRangedMods && (targetW.hasMagicRangedShot || targetW.subtype === 'staff')) {
            const effStat = this.getWeaponScalingStatValue(targetW, false);
            const hasExplicitRanged = (targetW.rangedMaxMod > 0 || targetW.baseRangedMaxMod > 0);
            let staffMin, staffMax, usedMaxMod;
            if (hasExplicitRanged) {
                const rMinMod = targetW.effectiveRangedMinMod || targetW.rangedMinMod || minMod;
                const rMaxMod = targetW.effectiveRangedMaxMod || targetW.rangedMaxMod || maxMod;
                staffMin = round1(effStat * rMinMod);
                staffMax = round1(effStat * rMaxMod);
                usedMaxMod = rMaxMod;
            } else {
                const halfMax = round1(0.5 * effStat * maxMod);
                const normalMin = round1(effStat * minMod);
                staffMin = (minStatKey !== maxStatKey) ? Math.max(normalMin, halfMax) : halfMax;
                staffMax = round1(effStat * maxMod);
                usedMaxMod = maxMod;
            }
            let low = staffMin;
            let high = staffMax < staffMin ? staffMin : staffMax;
            if (targetW.enhancements && targetW.enhancements.includes('brutal')) {
                high = round1(high + low);
            }
            if (isSecondaryHand) {
                low = round1(low * 0.5);
                high = round1(high * 0.5);
            }
            if (this.activeWildcardWish === 'glass_cannon') {
                low = round1(low * 2.0);
                high = round1(high * 2.0);
            }
            return { low, high, maxMod: usedMaxMod };
        }

        if (useRangedMods && targetW.isRanged) {
            minStatKey = targetW.rangedMinStat || minStatKey;
            maxStatKey = targetW.rangedMaxStat || maxStatKey;
            minMod = targetW.effectiveRangedMinMod || targetW.rangedMinMod || minMod;
            maxMod = targetW.effectiveRangedMaxMod || targetW.rangedMaxMod || maxMod;
        }

        const effStat = this.getWeaponScalingStatValue(targetW, useRangedMods);
        const minCalc = round1(effStat * minMod);
        const maxCalc = round1(effStat * maxMod);

        // Rule: If MAX calculation is lower than MIN calculation, it always deals the MIN calculation
        let low = minCalc;
        let high = maxCalc < minCalc ? minCalc : maxCalc;

        // Add Quiver Arrows if paired with a Bow in mainHand
        const oh = this.equipment.offHand;
        if (!isSecondaryHand && oh && targetW.subtype === 'bow' && oh.subtype === 'arrows') {
            const ohMinMod = oh.effectiveMinMod !== undefined ? oh.effectiveMinMod : (oh.minMod || 1);
            const ohMaxMod = oh.effectiveMaxMod !== undefined ? oh.effectiveMaxMod : (oh.maxMod || 1);
            const ohEffStat = this.getWeaponScalingStatValue(oh, false);
            const ohMinCalc = round1(ohEffStat * ohMinMod);
            const ohMaxCalc = round1(ohEffStat * ohMaxMod);
            let ohLow = ohMinCalc;
            let ohHigh = ohMaxCalc < ohMinCalc ? ohMinCalc : ohMaxCalc;
            if (oh.enhancements && oh.enhancements.includes('brutal')) {
                ohHigh = round1(ohHigh + ohLow);
            }
            low = round1(low + ohLow);
            high = round1(high + ohHigh);
        }

        // Brutal Weapon Enhancement: [MIN, OLD_MAX + MIN]
        if (targetW.enhancements && targetW.enhancements.includes('brutal')) {
            high = round1(high + low);
        }

        // Secondary Hand (Off-Hand weapon) deals 0.5x damage!
        if (isSecondaryHand) {
            low = round1(low * 0.5);
            high = round1(high * 0.5);
        }

        // Pact of the Berserker (Glass Cannon wildcard): 2.0x all weapon damage!
        if (this.activeWildcardWish === 'glass_cannon') {
            low = round1(low * 2.0);
            high = round1(high * 2.0);
        }

        return { low, high, maxMod };
    }

    _computeWeaponBounds(useRangedMods = false) {
        return this.computeSingleWeaponBounds(this.weapon, useRangedMods, false);
    }

    get primaryDamageVal() {
        const w = this.weapon;
        const maxMod = w.effectiveMaxMod !== undefined ? w.effectiveMaxMod : (w.maxMod !== undefined ? w.maxMod : (w.primaryMult || 2));
        return round1(this.getWeaponScalingStatValue(w, false) * maxMod);
    }

    get secondaryDamageVal() {
        const w = this.weapon;
        const minMod = w.effectiveMinMod !== undefined ? w.effectiveMinMod : (w.minMod !== undefined ? w.minMod : (w.secondaryMult || 1));
        return round1(this.getWeaponScalingStatValue(w, false) * minMod);
    }

    get minAtk() {
        return this._computeWeaponBounds(false).low;
    }

    get maxAtk() {
        return this._computeWeaponBounds(false).high;
    }

    get offHandMinAtk() {
        const ohw = this.offHandWeapon;
        return ohw ? this.computeSingleWeaponBounds(ohw, false, true).low : 0;
    }

    get offHandMaxAtk() {
        const ohw = this.offHandWeapon;
        return ohw ? this.computeSingleWeaponBounds(ohw, false, true).high : 0;
    }

    get critDamage() {
        return this.rollCritDamage(false);
    }

    rollWeaponDamage(w, useRangedMods = false, isSecondaryHand = false, rng = Math.random) {
        const { low, high } = this.computeSingleWeaponBounds(w || this.weapon, useRangedMods, isSecondaryHand);
        if (high <= low) return round1(low);
        const tenths = Math.round((high - low) * 10);
        const pickedTenths = Math.floor(rng() * (tenths + 1));
        return round1(low + (pickedTenths / 10));
    }

    rollWeaponCritDamage(w, useRangedMods = false, isSecondaryHand = false) {
        const targetW = w || this.weapon;
        const { low, high } = this.computeSingleWeaponBounds(targetW, useRangedMods, isSecondaryHand);
        let baseCrit = low + high;
        if (targetW && targetW.enhancements && targetW.enhancements.includes('masterwork')) {
            baseCrit = (low + high) * 2;
        }
        return round1(baseCrit * this.critDamageMultiplier);
    }

    // Roll attack damage in 0.1 increments between low and high (inclusive)
    rollAttackDamage(useRangedMods = false, rng = Math.random) {
        return this.rollWeaponDamage(this.weapon, useRangedMods, false, rng);
    }

    rollCritDamage(useRangedMods = false) {
        return this.rollWeaponCritDamage(this.weapon, useRangedMods, false);
    }

    calculateBrutalArmorReflect(negatedDamage, isMagical = false) {
        if (negatedDamage <= 0) return 0;
        const slots = isMagical ? ['ring', 'amulet'] : ['head', 'chest', 'trousers', 'boots', 'cloak'];
        const denom = isMagical
            ? (GAME_CONFIG.brutalMagicArmorSlotsDenominator || 2)
            : (GAME_CONFIG.brutalArmorSlotsDenominator || 4);

        let brutalCount = 0;
        let effectiveUnits = 0;
        for (const s of slots) {
            const it = this.equipment[s];
            if (it && it.enhancements && it.enhancements.includes('brutal')) {
                brutalCount += 1;
                const mult = it.enhancements.includes('masterwork') ? 2 : 1;
                effectiveUnits += mult;
            }
        }
        let brutalReflect = 0;
        if (brutalCount > 0) {
            const portion = Math.ceil(negatedDamage * (effectiveUnits / denom));
            const minGuaranteed = effectiveUnits;
            brutalReflect = round1(Math.max(minGuaranteed, portion));
        }
        // Living Fortress wildcard: automatically reflects 50% of all armor-negated damage!
        const fortressReflect = (this.activeWildcardWish === 'iron_juggernaut')
            ? Math.max(1, round1(negatedDamage * 0.5))
            : 0;
        return round1(brutalReflect + fortressReflect);
    }

    // Wizdom EXP Formula (1-decimal precision) & Total Stat Points per Level-Up:
    // 1 pt at WIZ 1, 2 pts at WIZ 3, 3 pts at WIZ 6, 4 pts at WIZ 10, 5 pts at WIZ 15...
    // (Extra bonus points above the 1 base point: 0 at WIZ 1..2, +1 at WIZ 3..5, +2 at WIZ 6..9, +3 at WIZ 10..14...)
    static getTotalStatPointsForWiz(wizVal) {
        const w = Math.max(1, Math.floor(Number(wizVal) || 1));
        return Math.max(1, Math.floor((Math.sqrt(8 * w + 1) - 1) / 2));
    }

    static getBonusStatPointsForWiz(wizVal) {
        return Math.max(0, Player.getTotalStatPointsForWiz(wizVal) - 1);
    }

    get expMultiplier() {
        const ench = this.getEnchantmentBonuses();
        return (1 + (Math.pow(this.wiz, 2) * GAME_CONFIG.wizExpCoeff)) * (1 + ench.expBonus);
    }

    get wizBonusStatPointsPerLevel() {
        return Player.getBonusStatPointsForWiz(this.wiz);
    }

    get statPointsPerLevelUp() {
        const basePts = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.statPointsPerLevel) ? GAME_CONFIG.statPointsPerLevel : 1;
        return basePts + this.wizBonusStatPointsPerLevel;
    }

    get nextWizBonusStatPointThreshold() {
        const k = Player.getTotalStatPointsForWiz(this.wiz);
        return ((k + 1) * (k + 2)) / 2;
    }

    calculateEffectiveExp(baseExp) {
        const raw = baseExp * this.expMultiplier;
        return round1(raw);
    }

    getExpRequiredForLevel(lvl = this.level) {
        return Math.max(1, round1(GAME_CONFIG.level1To2Exp * Math.pow(GAME_CONFIG.levelExpMultiplier, Math.max(0, lvl - 1))));
    }

    get expToNextLevel() {
        return this.getExpRequiredForLevel(this.level);
    }

    // =========================================================================
    // EQUIPMENT EXP & LEVELING (INCLUDING FISTS!)
    // =========================================================================
    // Returns all currently worn/active equipment items that gain EXP alongside the player
    // (includes Fists whenever Main Hand is empty!)
    getActiveEquippedItemsForExp() {
        const activeItems = [];
        const mh = this.equipment ? this.equipment.mainHand : null;
        if (mh) {
            activeItems.push(mh);
        } else if (this.fistsWeapon) {
            activeItems.push(this.fistsWeapon);
        }

        if (this.equipment) {
            for (const [slotKey, item] of Object.entries(this.equipment)) {
                if (slotKey === 'mainHand') continue;
                if (item) activeItems.push(item);
            }
        }
        return activeItems;
    }

    gainEquipmentExp(gainedExp, rng = Math.random) {
        if (gainedExp <= 0) return [];
        const prevMaxHp = this.maxHp;
        const activeItems = this.getActiveEquippedItemsForExp();
        const leveledItems = [];

        for (const item of activeItems) {
            const res = EquipmentFactory.gainItemExp(item, gainedExp, rng, this.masteredAttribute || null);
            if (res.levelsGained > 0) {
                leveledItems.push({
                    item,
                    name: item.name,
                    icon: item.icon || '⚔️',
                    levelsGained: res.levelsGained,
                    newLevel: res.newLevel,
                    upgrades: res.upgrades
                });
            }
        }

        // If an armor piece leveled up STR or CON, grant the corresponding Max HP gain
        const hpGained = Math.max(0, round1(this.maxHp - prevMaxHp));
        if (hpGained > 0) {
            this.heal(hpGained);
        }

        this.recentEquipmentLevelUps = leveledItems;
        return leveledItems;
    }

    gainExp(baseExp, isAlreadyEffective = false, rng = Math.random) {
        const gained = round1(isAlreadyEffective ? baseExp : this.calculateEffectiveExp(baseExp));
        this.exp = round1(this.exp + gained);
        this.totalExp = round1(this.totalExp + gained);

        let levelsGained = 0;
        let statPointsGained = 0;
        let wizBonusStatPointsGained = 0;
        while (this.exp >= this.expToNextLevel - 1e-9) {
            const req = this.expToNextLevel;
            this.exp = Math.max(0, round1(this.exp - req));
            this.level += 1;
            levelsGained += 1;
            const ptsThisLvl = this.noLevelUpStatPoints ? 0 : this.statPointsPerLevelUp;
            const wizBonus = this.noLevelUpStatPoints ? 0 : this.wizBonusStatPointsPerLevel;
            this.unspentStatPoints += ptsThisLvl;
            statPointsGained += ptsThisLvl;
            wizBonusStatPointsGained += wizBonus;
            for (let i = 0; i < ptsThisLvl; i++) {
                this.pendingLevelUps.push(this.level);
            }
            // Full heal upon level-up
            this.fullHeal();
        }

        // All equipped items (including Fists) gain the exact same EXP as the player!
        const equipmentLevelUps = this.gainEquipmentExp(gained, rng);

        return {
            effectiveExp: gained,
            levelsGained,
            statPointsGained,
            wizBonusStatPointsGained,
            newLevel: this.level,
            pendingCount: this.pendingLevelUps.length,
            equipmentLevelUps
        };
    }

    // Slaying a regional Boss grants:
    // 1. The player's current level's entire worth of EXP (e.g., if Lv.7 with 100 EXP towards Lv.8, gains full Lv.7->8 EXP and has 100 EXP towards Lv.9!)
    // 2. Free bonus stat points scaling 3x per boss (Plains: 1, Forest: 3, Desert: 9, Hills: 27, Mountains: 81)
    gainBossLevelUp(bossBiome = 'Plains', rng = Math.random) {
        const currentLevelExpWorth = Math.max(0.1, round1(this.expToNextLevel));
        const expRes = this.gainExp(currentLevelExpWorth, true, rng);

        const bonusStats = (typeof BOSS_BONUS_STAT_POINTS !== 'undefined' && BOSS_BONUS_STAT_POINTS[bossBiome] !== undefined)
            ? BOSS_BONUS_STAT_POINTS[bossBiome]
            : 1;
        this.unspentStatPoints += bonusStats;
        for (let i = 0; i < bonusStats; i++) {
            this.pendingLevelUps.push(this.level);
        }

        return Object.assign({}, expRes, {
            bonusStatsGranted: bonusStats,
            pendingCount: this.pendingLevelUps.length
        });
    }

    // Instant auto-kill resolution for encounters in regions whose subsequent Boss has already been defeated:
    // Grants the exact same Gold, EXP (including Equipment EXP), and special monster effects without opening the combat window!
    resolveInstantMobKill(mob, rng = Math.random) {
        if (!mob) return null;
        const ench = this.getEnchantmentBonuses();
        const rawGold = typeof mob.rollGold === 'function' ? mob.rollGold(rng) : (mob.goldMin || 1);
        const goldReward = Math.max(1, Math.round(rawGold * (1 + ench.goldBonus) * this.chaGoldLootMultiplier));
        this.gold += goldReward;

        const expResult = this.gainExp(mob.exp || 0, false, rng);
        const effExp = round1(expResult.effectiveExp);

        let triggeredDjinnWish = false;
        let triggeredTitanBlessing = false;
        let pixieBlessing = null;
        if (mob.id === 'pixie') {
            pixieBlessing = this.applyPixieBlessing();
        } else if (mob.id === 'elemental' && mob.elementType) {
            this.imbuedElement = mob.elementType;
        } else if (mob.id === 'djinn' && this.djinnWishesGranted < 3) {
            this.djinnWishesGranted += 1;
            triggeredDjinnWish = true;
        } else if (mob.id === 'titan') {
            triggeredTitanBlessing = true;
        }

        if (pixieBlessing) {
            expResult.pixieBlessing = pixieBlessing;
        }

        return {
            mob,
            goldReward,
            effExp,
            expResult,
            pixieBlessing,
            triggeredDjinnWish,
            triggeredTitanBlessing
        };
    }

    // =========================================================================
    // POTIONS, MAGICIAN POTION UPGRADES (10x COST SCALING), FIFO TIER POUCH & LIFE SHIELDS
    // =========================================================================
    _ensurePotionCountsArray() {
        if (!Array.isArray(this.potionCountsByTier) || this.potionCountsByTier.length < POTION_UPGRADE_TIERS.length) {
            this.potionCountsByTier = new Array(POTION_UPGRADE_TIERS.length).fill(0);
        }
        return this.potionCountsByTier;
    }

    _ensurePotionPricesArray() {
        if (!Array.isArray(this.potionPurchasePricesByTier) || this.potionPurchasePricesByTier.length < POTION_UPGRADE_TIERS.length) {
            this.potionPurchasePricesByTier = Array.from({ length: POTION_UPGRADE_TIERS.length }, () => []);
        }
        for (let i = 0; i < POTION_UPGRADE_TIERS.length; i++) {
            if (!Array.isArray(this.potionPurchasePricesByTier[i])) {
                this.potionPurchasePricesByTier[i] = [];
            }
        }
        return this.potionPurchasePricesByTier;
    }

    get potions() {
        const arr = this._ensurePotionCountsArray();
        return arr.reduce((sum, c) => sum + Math.max(0, Math.floor(Number(c) || 0)), 0);
    }

    set potions(newTotal) {
        const arr = this._ensurePotionCountsArray();
        const prices = this._ensurePotionPricesArray();
        const target = Math.max(0, Math.floor(Number(newTotal) || 0));
        const cur = this.potions;
        if (target === 0) {
            for (let i = 0; i < arr.length; i++) {
                arr[i] = 0;
                prices[i] = [];
            }
            return;
        }
        if (target > cur) {
            const diff = target - cur;
            const tier = Math.max(0, Math.min(POTION_UPGRADE_TIERS.length - 1, this.potionUpgradeLevel || 0));
            const cfg = POTION_UPGRADE_TIERS[tier];
            const defaultPaid = this.getDiscountedCost(cfg ? cfg.cost : 15);
            arr[tier] = (arr[tier] || 0) + diff;
            for (let k = 0; k < diff; k++) prices[tier].push(defaultPaid);
        } else if (target < cur) {
            let toRemove = cur - target;
            // Always consume lowest-power potions first!
            for (let t = 0; t < arr.length && toRemove > 0; t++) {
                const avail = arr[t] || 0;
                if (avail > 0) {
                    const take = Math.min(avail, toRemove);
                    arr[t] -= take;
                    for (let k = 0; k < take; k++) prices[t].shift();
                    toRemove -= take;
                    this._lastConsumedPotionTier = t;
                }
            }
        }
    }

    addPotion(count = 1, tier = null, paidUnitCost = null) {
        const arr = this._ensurePotionCountsArray();
        const prices = this._ensurePotionPricesArray();
        const targetTier = tier !== null
            ? Math.max(0, Math.min(POTION_UPGRADE_TIERS.length - 1, Math.floor(tier)))
            : Math.max(0, Math.min(POTION_UPGRADE_TIERS.length - 1, this.potionUpgradeLevel || 0));
        const addAmt = Math.max(0, Math.floor(Number(count) || 0));
        const cfg = POTION_UPGRADE_TIERS[targetTier];
        const recordedUnitCost = paidUnitCost !== null
            ? Math.max(0, Math.round(Number(paidUnitCost) || 0))
            : this.getDiscountedCost(cfg ? cfg.cost : 15);
        arr[targetTier] = (arr[targetTier] || 0) + addAmt;
        for (let k = 0; k < addAmt; k++) {
            prices[targetTier].push(recordedUnitCost);
        }
        return this.potions;
    }

    // Returns the lowest potion upgrade tier (0..4) currently held in the player's pouch,
    // or `this.potionUpgradeLevel` if the pouch is empty.
    getLowestAvailablePotionTier() {
        const arr = this._ensurePotionCountsArray();
        for (let t = 0; t < arr.length; t++) {
            if ((arr[t] || 0) > 0) return t;
        }
        return Math.max(0, Math.min(POTION_UPGRADE_TIERS.length - 1, this.potionUpgradeLevel || 0));
    }

    getPotionTierConfig(tierIdx = null) {
        const idx = tierIdx !== null
            ? Math.max(0, Math.min(POTION_UPGRADE_TIERS.length - 1, Math.floor(tierIdx)))
            : Math.max(0, Math.min(POTION_UPGRADE_TIERS.length - 1, this.potionUpgradeLevel || 0));
        return POTION_UPGRADE_TIERS[idx];
    }

    getCurrentPotionConfig() {
        return this.getPotionTierConfig(this.potionUpgradeLevel || 0);
    }

    getNextPotionToDrinkConfig() {
        return this.getPotionTierConfig(this.getLowestAvailablePotionTier());
    }

    getPotionInventoryBreakdown() {
        const arr = this._ensurePotionCountsArray();
        const breakdown = [];
        for (let t = 0; t < arr.length; t++) {
            const count = arr[t] || 0;
            if (count > 0) {
                breakdown.push({
                    tier: t,
                    count,
                    config: POTION_UPGRADE_TIERS[t]
                });
            }
        }
        return breakdown;
    }

    getNextPotionUpgradeConfig() {
        const nextIdx = (this.potionUpgradeLevel || 0) + 1;
        if (nextIdx >= POTION_UPGRADE_TIERS.length) return null;
        return {
            currentTier: this.getCurrentPotionConfig(),
            nextTier: POTION_UPGRADE_TIERS[nextIdx],
            upgradeCost: this.getCurrentPotionConfig().upgradeCost,
            upgradeName: this.getCurrentPotionConfig().upgradeName
        };
    }

    // Potion heal formula:
    // - Level 0 (Base): min(50% Max HP, CON * 5)
    // - Level 1..4 (Upgraded): min(100% Max HP, CON * 10)
    // Defaults to the lowest-tier potion currently in the player's pouch (or current upgrade level if pouch is empty).
    getPotionHealAmount(tierOverride = null) {
        const tierIdx = tierOverride !== null
            ? tierOverride
            : (this.potions > 0 ? this.getLowestAvailablePotionTier() : (this.potionUpgradeLevel || 0));
        const cfg = this.getPotionTierConfig(tierIdx);
        const pctCap = round1(this.maxHp * cfg.healPct);
        const conCap = round1(this.con * cfg.conMult);
        return Math.max(0.1, round1(Math.min(pctCap, conCap)));
    }

    get totalLifeShield() {
        if (!Array.isArray(this.lifeShields) || this.lifeShields.length === 0) return 0;
        return round1(this.lifeShields.reduce((sum, val) => sum + (Number(val) || 0), 0));
    }

    get lifeShieldCount() {
        return Array.isArray(this.lifeShields) ? this.lifeShields.length : 0;
    }

    hasFullPotionShields(tierOverride = null) {
        const tierIdx = tierOverride !== null
            ? tierOverride
            : (this.potions > 0 ? this.getLowestAvailablePotionTier() : (this.potionUpgradeLevel || 0));
        const cfg = this.getPotionTierConfig(tierIdx);
        if (!cfg.shields || cfg.shields.length === 0) return true;
        if (!Array.isArray(this.lifeShields) || this.lifeShields.length < cfg.shields.length) return false;
        for (let i = 0; i < cfg.shields.length; i++) {
            const targetVal = round1(this.maxHp * cfg.shields[i]);
            if ((this.lifeShields[i] || 0) < targetVal - 1e-6) return false;
        }
        return true;
    }

    // Players are allowed to use potions even while at full HP (e.g., to discard unwanted lower-tier potions or pre-cast Life Shields)
    canDrinkPotionNow() {
        return true;
    }

    // Summary of all lesser potions (potions of tiers < current potionUpgradeLevel) refunded at the exact gold the player spent on them
    getLesserPotionsSummary() {
        const arr = this._ensurePotionCountsArray();
        const prices = this._ensurePotionPricesArray();
        const curTier = Math.max(0, Math.min(POTION_UPGRADE_TIERS.length - 1, this.potionUpgradeLevel || 0));
        let totalCount = 0;
        let totalGold = 0;
        const items = [];

        for (let t = 0; t < curTier; t++) {
            const count = Math.max(0, Math.floor(Number(arr[t]) || 0));
            if (count > 0) {
                const cfg = POTION_UPGRADE_TIERS[t];
                const fallbackCost = cfg ? cfg.cost : 15;
                const priceQueue = prices[t] || [];
                let tierGold = 0;
                for (let k = 0; k < count; k++) {
                    tierGold += (k < priceQueue.length) ? Math.max(0, Number(priceQueue[k]) || 0) : fallbackCost;
                }
                const avgUnit = count > 0 ? Math.round(tierGold / count) : fallbackCost;
                totalCount += count;
                totalGold += tierGold;
                items.push({
                    tier: t,
                    count,
                    name: cfg ? cfg.name : `Tier ${t} Potion`,
                    unitCost: avgUnit,
                    totalGold: tierGold
                });
            }
        }
        return { totalCount, totalGold, items };
    }

    // Sell all potions from previous tiers (< current potionUpgradeLevel) for the exact gold the player spent on them
    sellLesserPotions() {
        const summary = this.getLesserPotionsSummary();
        if (summary.totalCount <= 0) {
            return { soldCount: 0, goldGained: 0, items: [] };
        }
        const arr = this._ensurePotionCountsArray();
        const prices = this._ensurePotionPricesArray();
        const curTier = Math.max(0, Math.min(POTION_UPGRADE_TIERS.length - 1, this.potionUpgradeLevel || 0));
        for (let t = 0; t < curTier; t++) {
            arr[t] = 0;
            prices[t] = [];
        }
        this.gold += summary.totalGold;
        return {
            soldCount: summary.totalCount,
            goldGained: summary.totalGold,
            items: summary.items
        };
    }

    // Drink a potion (uses `tierOverride` if specified, otherwise the lowest-tier potion in pouch, or `this.potionUpgradeLevel` if pouch is empty):
    // Heals min(healPct * MaxHP, CON * conMult) AND grants/refreshes any Life Shields from that potion's tier!
    applyPotionEffects(tierOverride = null) {
        const tierIdx = tierOverride !== null
            ? tierOverride
            : (this.potions > 0 ? this.getLowestAvailablePotionTier() : (this.potionUpgradeLevel || 0));
        const cfg = this.getPotionTierConfig(tierIdx);
        const maxHealAllowed = this.getPotionHealAmount(tierIdx);
        const healed = this.heal(maxHealAllowed);
        const shieldsGranted = [];

        if (cfg.shields && cfg.shields.length > 0) {
            this.lifeShields = cfg.shields.map(pct => round1(this.maxHp * pct));
            shieldsGranted.push(...this.lifeShields);
        }

        return {
            tierUsed: cfg.level,
            potionName: cfg.name,
            healed,
            maxHealAllowed,
            shieldsGranted,
            totalShield: this.totalLifeShield,
            shieldCount: this.lifeShieldCount
        };
    }

    // Consume 1 potion from the player's pouch (always consuming the lowest-power potion first!) and apply its effects.
    consumeLowestTierPotion() {
        if (this.potions <= 0) return null;
        const lowestTier = this.getLowestAvailablePotionTier();
        const arr = this._ensurePotionCountsArray();
        const prices = this._ensurePotionPricesArray();
        arr[lowestTier] = Math.max(0, (arr[lowestTier] || 0) - 1);
        if (prices[lowestTier] && prices[lowestTier].length > 0) {
            prices[lowestTier].shift();
        }
        this._lastConsumedPotionTier = lowestTier;
        return this.applyPotionEffects(lowestTier);
    }

    // Pixie's Blessing upon slaying a Forest Pixie:
    // - Does the maximum of a Full Heal or applying the player's current unlocked tier potion (granting max Life Shield if unlocked).
    // - If the player already has full HP and full Life Shield for their current unlocked tier (where applying the potion would do nothing),
    //   grants +1 potion of the current unlocked tier instead!
    applyPixieBlessing() {
        const curTier = Math.max(0, Math.min(POTION_UPGRADE_TIERS.length - 1, this.potionUpgradeLevel || 0));
        const cfg = this.getPotionTierConfig(curTier);
        const atFullHp = this.currentHp >= this.maxHp - 1e-6;
        const atFullShield = this.hasFullPotionShields(curTier);

        if (atFullHp && atFullShield) {
            this.addPotion(1, curTier, 0); // Free Pixie potion -> 0g spent (no refund exploit!)
            return {
                grantedPotion: true,
                tier: curTier,
                potionName: cfg.name,
                healed: 0,
                shieldsGranted: [],
                totalShield: this.totalLifeShield,
                shieldCount: this.lifeShieldCount
            };
        }

        const healed = this.fullHeal();
        const shieldsGranted = [];
        if (cfg.shields && cfg.shields.length > 0) {
            this.lifeShields = cfg.shields.map(pct => round1(this.maxHp * pct));
            shieldsGranted.push(...this.lifeShields);
        }

        return {
            grantedPotion: false,
            tier: curTier,
            potionName: cfg.name,
            healed,
            shieldsGranted,
            totalShield: this.totalLifeShield,
            shieldCount: this.lifeShieldCount
        };
    }

    // Absorb post-dodge / post-block UN-NEGATED damage with active Life Shield(s):
    // - Takes un-negated damage (Armor / Magic Armor does not reduce damage against a Life Shield).
    // - If over-damage exceeds the current shield layer, all excess damage is ignored and that 1 shield layer breaks!
    absorbDamageWithLifeShield(unmitigatedDamage) {
        const dmg = Math.max(0, round1(unmitigatedDamage));
        if (dmg <= 0 || !Array.isArray(this.lifeShields) || this.lifeShields.length === 0) {
            return {
                absorbedByShield: false,
                damageToShield: 0,
                shieldBroken: false,
                excessIgnored: 0,
                remainingShieldHp: this.totalLifeShield,
                remainingShieldCount: this.lifeShieldCount
            };
        }

        const currentLayerHp = round1(this.lifeShields[0]);
        if (dmg >= currentLayerHp - 1e-9) {
            // Shield layer breaks; ALL excess over-damage beyond this shield is ignored!
            this.lifeShields.shift();
            const excessIgnored = Math.max(0, round1(dmg - currentLayerHp));
            return {
                absorbedByShield: true,
                damageToShield: currentLayerHp,
                shieldBroken: true,
                excessIgnored,
                remainingShieldHp: this.totalLifeShield,
                remainingShieldCount: this.lifeShieldCount
            };
        } else {
            this.lifeShields[0] = round1(currentLayerHp - dmg);
            return {
                absorbedByShield: true,
                damageToShield: dmg,
                shieldBroken: false,
                excessIgnored: 0,
                remainingShieldHp: this.totalLifeShield,
                remainingShieldCount: this.lifeShieldCount
            };
        }
    }

    spendStatPoint(statKey, count = 1) {
        if (this.unspentStatPoints <= 0) return false;
        if (typeof this.stats[statKey] !== 'number') return false;

        const actual = Math.max(1, Math.min(this.unspentStatPoints, Math.floor(Number(count) || 1)));
        this.stats[statKey] += actual;
        this.unspentStatPoints -= actual;
        if (this.pendingLevelUps.length > 0) {
            this.pendingLevelUps.splice(0, Math.min(actual, this.pendingLevelUps.length));
        }

        this.currentHp = this.maxHp;
        return true;
    }

    // Apply Shrine Stat Bonus:
    // Rule: "When getting CON or STR from a shrine, the player only heals the amount HP gained, not max heal"
    // Catch for Midas's Transmutation (`golden_alchemist`): shrines transmute into Gold instead of stats!
    applyShrineStatBonus(statKey, bonusAmount) {
        if (this.activeWildcardWish === 'golden_alchemist') {
            const goldGain = Math.max(100, Math.round((Number(bonusAmount) || 1) * 500));
            this.gold += goldGain;
            return { hpGained: 0, transmutedGold: goldGain };
        }
        if (typeof this.stats[statKey] !== 'number') return 0;
        const prevMaxHp = this.maxHp;
        this.stats[statKey] += bonusAmount;
        const hpGained = Math.max(0, round1(this.maxHp - prevMaxHp));
        if (hpGained > 0) {
            this.heal(hpGained);
        }
        return hpGained;
    }

    fullHeal() {
        this.currentHp = this.maxHp;
        return this.currentHp;
    }

    heal(amount) {
        const prev = this.currentHp;
        this.currentHp = Math.min(this.maxHp, round1(this.currentHp + Math.max(0, round1(amount))));
        return round1(this.currentHp - prev);
    }

    takeDamage(amount) {
        const dmg = Math.max(0, round1(amount));
        this.currentHp = Math.max(0, round1(this.currentHp - dmg));
        return dmg;
    }

    isAlive() {
        return this.currentHp > 0;
    }

    getSlotTierData() {
        return null;
    }

    startMoveAnimation(fromX, fromY, toX, toY, dx, dy, isRunning = false) {
        const now = getNow();
        let curVx = fromX;
        let curVy = fromY;
        if (this.moveAnimStart) {
            const elapsed = now - this.moveAnimStart;
            const t = Math.min(1, Math.max(0, elapsed / this.moveAnimDuration));
            const ease = 1 - Math.pow(1 - t, 3);
            curVx = this.moveFromX + (this.x - this.moveFromX) * ease;
            curVy = this.moveFromY + (this.y - this.moveFromY) * ease;
        }

        this.moveFromX = curVx;
        this.moveFromY = curVy;
        this.moveAnimStart = now;
        this.moveAnimDuration = isRunning ? 80 : 115;
        this.moveDirX = dx;
        this.moveDirY = dy;

        if (!this.stepPuffs) this.stepPuffs = [];
        this.stepPuffs.push({
            wx: fromX,
            wy: fromY,
            dx: dx,
            dy: dy,
            startTime: now,
            duration: 160
        });
        if (this.stepPuffs.length > 6) {
            this.stepPuffs.shift();
        }
    }

    startBumpAnimation(dx, dy) {
        const now = getNow();
        this.bumpAnimStart = now;
        this.bumpDuration = 75;
        this.bumpDirX = dx;
        this.bumpDirY = dy;
        this.moveDirX = dx;
        this.moveDirY = dy;
    }

    getVisualPosition() {
        if (this.isFlying && typeof this.flyX === 'number' && typeof this.flyY === 'number') {
            this.visualX = this.flyX;
            this.visualY = this.flyY;
            return { vx: this.flyX, vy: this.flyY, progress: 1 };
        }
        const now = getNow();
        let vx = this.x;
        let vy = this.y;
        let progress = 1;

        if (this.moveAnimStart) {
            const elapsed = now - this.moveAnimStart;
            if (elapsed < this.moveAnimDuration) {
                progress = elapsed / this.moveAnimDuration;
                const ease = 1 - Math.pow(1 - progress, 3);
                vx = this.moveFromX + (this.x - this.moveFromX) * ease;
                vy = this.moveFromY + (this.y - this.moveFromY) * ease;
            } else {
                this.moveAnimStart = null;
                vx = this.x;
                vy = this.y;
                progress = 1;
            }
        }

        if (this.bumpAnimStart) {
            const elapsed = now - this.bumpAnimStart;
            if (elapsed < this.bumpDuration) {
                const bumpP = elapsed / this.bumpDuration;
                const bumpAmt = Math.sin(bumpP * Math.PI) * 0.12;
                vx += this.bumpDirX * bumpAmt;
                vy += this.bumpDirY * bumpAmt;
            } else {
                this.bumpAnimStart = null;
            }
        }

        this.visualX = vx;
        this.visualY = vy;
        return { vx, vy, progress };
    }
}

// =========================================================================
// MOB CLASS (TRAIT POINT STATS + 1-DECIMAL HP/DMG + CLONE FOR CORPSE GUARDIAN)
// =========================================================================
class Mob {
    constructor(template, rng = Math.random) {
        this._template = template;
        this.id = template.id || 'slime';
        this.name = template.name || 'Slime';
        this.biome = template.biome || 'Plains';
        this.tier = template.tier || 1;
        this.traitPoints = template.traitPoints || 3;
        this.traits = Object.assign({
            hp: 1, minDmg: 0, maxDmg: 1, armor: 0, magicArmor: 0,
            crit: 0, block: 0, dodge: 0,
            poison: 0, bleed: 0, stun: 0, double: 0,
            crit_chance: 0, crit_damage: 0, oppressive: 0, clever: 0, unstoppable: 0
        }, template.traits || {});
        this.attributes = Array.isArray(template.attributes)
            ? [...template.attributes]
            : ENEMY_ATTRIBUTE_KEYS.filter(k => (this.traits[k] || 0) > 0);

        if (template.forcedMaxHp !== undefined) {
            this.maxHp = round1(template.forcedMaxHp);
            this.hpMin = template.hpMin || this.maxHp;
            this.hpMax = template.hpMax || this.maxHp;
        } else if (template.traits && typeof template.traits.hp === 'number') {
            const hpPts = template.traits.hp;
            let rolledHp = 1;
            if (hpPts <= 60) {
                for (let i = 0; i < hpPts; i++) {
                    rolledHp += (rng() < 0.5 ? 4 : 5);
                }
            } else {
                rolledHp += Math.round(hpPts * (4 + rng()));
            }
            this.maxHp = Math.max(1, round1(rolledHp));
            this.hpMin = 1 + hpPts * 4;
            this.hpMax = 1 + hpPts * 5;
        } else {
            this.maxHp = Math.max(1, round1(template.hp || 10));
            this.hpMin = this.maxHp;
            this.hpMax = this.maxHp;
        }
        this.currentHp = this.maxHp;

        if (template.traits && (template.traits.minDmg !== undefined || template.traits.maxDmg !== undefined)) {
            this.minAtk = round1(1 + (template.traits.minDmg || 0));
            this.maxAtk = round1(Math.max(this.minAtk, 1 + (template.traits.maxDmg || 0) * 2));
        } else {
            this.minAtk = round1(template.minAtk !== undefined ? template.minAtk : 1);
            this.maxAtk = round1(template.maxAtk !== undefined ? template.maxAtk : 3);
        }

        const attrFx = Mob.computeEnemyAttributeEffects(this.biome, this.traits, this.minAtk, this.maxAtk);
        this.attrEffects = attrFx;
        // Legacy `crit` trait (if passed by custom test Mob) still works alongside new `crit_chance` attribute
        const legacyCrit = Math.min(0.75, (this.traits.crit || 0) * 0.025);
        this.critChance = attrFx.critChance > 0 ? attrFx.critChance : legacyCrit;
        this.critDamageBonus = attrFx.critDamageBonus;
        this.critDamageMultiplier = Number((1 + this.critDamageBonus).toFixed(4));
        this.attrPoisonChance = attrFx.poisonChance;
        this.attrBleedPerHit = attrFx.bleedPerHit;
        this.attrBleedChance = attrFx.bleedApplyChance;
        this.attrStunChance = attrFx.stunChance;
        this.attrDoubleChance = attrFx.doubleChance;
        this.attrOppressivePct = attrFx.oppressivePct;
        this.attrCleverPct = attrFx.cleverPct;
        this.attrUnstoppableChance = attrFx.unstoppableChance;

        this.blockChance = Math.min(0.75, (this.traits.block || 0) * 0.025);
        this.dodgeChance = Math.min(0.75, (this.traits.dodge || 0) * 0.025);
        this.blockNegated = this.traits.block > 0 ? Math.max(1, round1(this.tier * 2 + this.traits.block * 2.5)) : 0;
        this.dodgeNegated = this.traits.dodge > 0 ? Math.max(1, round1(this.tier * 2.5 + this.traits.dodge * 3)) : 0;
        this.armorLevel = this.traits.armor || 0;
        this.magicArmorLevel = this.traits.magicArmor || 0;
        this.armor = ArmorSystem.getArmorForLevel(this.armorLevel);
        this.magicArmor = ArmorSystem.getArmorForLevel(this.magicArmorLevel);

        this.exp = round1(template.exp !== undefined ? template.exp : 1);
        this.goldMin = template.goldMin !== undefined ? template.goldMin : 1;
        this.goldMax = template.goldMax !== undefined ? template.goldMax : 2;
        this.isBoss = !!template.isBoss;
        this.isDummy = !!template.isDummy;
        this.infiniteHp = !!template.infiniteHp;
        this.isSpecial = !!template.isSpecial;
        this.damageType = template.damageType || 'physical';
        this.color = template.color || '#66bb6a';

        if (this.id === 'elemental') {
            const elemKeys = Object.keys(ELEMENTAL_IMBUE_TYPES);
            const pickKey = template.elementType || elemKeys[Math.floor(rng() * elemKeys.length)] || 'Fire';
            this.elementType = pickKey;
            this.name = `${pickKey} Elemental`;
            this.color = ELEMENTAL_IMBUE_TYPES[pickKey].color;
        }
    }

    // Compute all effective Enemy Attribute stats from a mob's region & trait points
    static computeEnemyAttributeEffects(biome = 'Plains', traits = {}, minAtk = 1, maxAtk = 3) {
        const scaleTable = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.enemyAttrRegionScale)
            ? GAME_CONFIG.enemyAttrRegionScale
            : { Plains: 1, Forest: 8, Desert: 256, Hills: 8192, Mountains: 262144 };
        const rates = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.enemyAttrRates)
            ? GAME_CONFIG.enemyAttrRates
            : {
                poison:      { perRank: 0.06,  cap: 0.55 },
                bleed:       { perRank: 0.015, cap: 0.25 },
                stun:        { perRank: 0.03,  cap: 0.30 },
                double:      { perRank: 0.04,  cap: 0.40 },
                crit_chance: { perRank: 0.04,  cap: 0.55 },
                crit_damage: { perRank: 0.10,  cap: 1.50 },
                oppressive:  { perRank: 0.05,  cap: 0.75 },
                clever:      { perRank: 0.05,  cap: 0.75 },
                unstoppable: { perRank: 0.035, cap: 0.35 }
            };
        const scale = Math.max(1, Number(scaleTable[biome]) || 1);
        const rankOf = (key) => Math.max(0, Number(traits[key]) || 0) / scale;
        const valOf = (key) => {
            const r = rates[key] || { perRank: 0.04, cap: 0.50 };
            return Math.min(r.cap, Number((rankOf(key) * r.perRank).toFixed(4)));
        };

        const avgAtk = Math.max(1, (Number(minAtk) + Number(maxAtk)) / 2);
        const bleedPts = Math.max(0, Number(traits.bleed) || 0);
        const bleedFrac = valOf('bleed');
        const bleedPerHit = bleedPts > 0 ? Math.max(0.3, round1(avgAtk * bleedFrac)) : 0;
        const cfgBleedApplyChance = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.enemyBleedApplyChance !== undefined)
            ? GAME_CONFIG.enemyBleedApplyChance
            : 0.50;
        const bleedApplyChance = bleedPts > 0 ? Math.max(0, Math.min(1, cfgBleedApplyChance)) : 0;

        return {
            scale,
            poisonChance: valOf('poison'),
            bleedPerHit,
            bleedApplyChance,
            bleedFrac,
            stunChance: valOf('stun'),
            doubleChance: valOf('double'),
            critChance: valOf('crit_chance'),
            critDamageBonus: valOf('crit_damage'),
            oppressivePct: valOf('oppressive'),
            cleverPct: valOf('clever'),
            unstoppableChance: valOf('unstoppable')
        };
    }

    static formatEnemyAttributeBadges(enemyCfgOrMob) {
        if (!enemyCfgOrMob) return [];
        if (enemyCfgOrMob.isForsakenHero) {
            const m = enemyCfgOrMob;
            const list = [];
            if ((m.attrPoisonChance || 0) > 0)      list.push(`☠️ Poison ${(m.attrPoisonChance * 100).toFixed(1)}%`);
            if ((m.attrBleedPerHit || 0) > 0)       list.push(`🩸 Bleed ${Math.round((m.attrBleedChance || 0.5) * 100)}% (+${fmt1(m.attrBleedPerHit)}/t)`);
            if ((m.attrStunChance || 0) > 0)        list.push(`💫 Stun ${(m.attrStunChance * 100).toFixed(1)}%`);
            if ((m.attrDoubleChance || 0) > 0)      list.push(`⚡ Double ${(m.attrDoubleChance * 100).toFixed(1)}%`);
            if ((m.critChance || 0) > 0)            list.push(`🎯 Crit ${(m.critChance * 100).toFixed(1)}%`);
            if ((m.critDamageBonus || 0) > 0)       list.push(`💥 Crit Dmg +${Math.round(m.critDamageBonus * 100)}%`);
            if ((m.attrOppressivePct || 0) > 0)     list.push(`🔨 Oppressive -${(m.attrOppressivePct * 100).toFixed(1)}% Arm`);
            if ((m.attrCleverPct || 0) > 0)         list.push(`✨ Clever -${(m.attrCleverPct * 100).toFixed(1)}% M.Arm`);
            if ((m.attrUnstoppableChance || 0) > 0) list.push(`☄️ Unstoppable ${(m.attrUnstoppableChance * 100).toFixed(1)}%`);
            if (m.hasOffHandWeapon)                 list.push(`🗡️ Dual-Wield Off-Hand`);
            if ((m.dodgeChance || 0) > 0)           list.push(`💨 Dodge ${(m.dodgeChance * 100).toFixed(0)}%`);
            if ((m.blockChance || 0) > 0)           list.push(`🛡️ Block ${(m.blockChance * 100).toFixed(0)}%`);
            return list;
        }
        const traits = enemyCfgOrMob.traits || {};
        const biome = enemyCfgOrMob.biome || 'Plains';
        const minA = enemyCfgOrMob.minAtk !== undefined ? enemyCfgOrMob.minAtk : (1 + (traits.minDmg || 0));
        const maxA = enemyCfgOrMob.maxAtk !== undefined ? enemyCfgOrMob.maxAtk : Math.max(minA, 1 + (traits.maxDmg || 0) * 2);
        const fx = Mob.computeEnemyAttributeEffects(biome, traits, minA, maxA);
        const list = [];
        if ((traits.poison || 0) > 0)      list.push(`☠️ Poison ${(fx.poisonChance * 100).toFixed(1)}%`);
        if ((traits.bleed || 0) > 0)       list.push(`🩸 Bleed ${Math.round((fx.bleedApplyChance || 0.5) * 100)}% (+${fmt1(fx.bleedPerHit)}/t)`);
        if ((traits.stun || 0) > 0)        list.push(`💫 Stun ${(fx.stunChance * 100).toFixed(1)}%`);
        if ((traits.double || 0) > 0)      list.push(`⚡ Double ${(fx.doubleChance * 100).toFixed(1)}%`);
        if ((traits.crit_chance || 0) > 0) list.push(`🎯 Crit ${(fx.critChance * 100).toFixed(1)}%`);
        if ((traits.crit_damage || 0) > 0) list.push(`💥 Crit Dmg +${Math.round(fx.critDamageBonus * 100)}%`);
        if ((traits.oppressive || 0) > 0)  list.push(`🔨 Oppressive -${(fx.oppressivePct * 100).toFixed(1)}% Arm`);
        if ((traits.clever || 0) > 0)      list.push(`✨ Clever -${(fx.cleverPct * 100).toFixed(1)}% M.Arm`);
        if ((traits.unstoppable || 0) > 0) list.push(`☄️ Unstoppable ${(fx.unstoppableChance * 100).toFixed(1)}%`);
        return list;
    }

    // Create a fully healed copy of this monster to guard a slain character's corpse
    cloneHealed() {
        const copy = new Mob(Object.assign({}, this._template || {}, {
            id: this.id,
            name: this.name,
            biome: this.biome,
            tier: this.tier,
            traitPoints: this.traitPoints,
            attributes: [...(this.attributes || [])],
            traits: { ...this.traits },
            forcedMaxHp: this.maxHp,
            hpMin: this.hpMin,
            hpMax: this.hpMax,
            minAtk: this.minAtk,
            maxAtk: this.maxAtk,
            exp: this.exp,
            goldMin: this.goldMin,
            goldMax: this.goldMax,
            isBoss: this.isBoss,
            isSpecial: this.isSpecial,
            damageType: this.damageType,
            color: this.color,
            elementType: this.elementType
        }));
        copy.currentHp = copy.maxHp;
        return copy;
    }

    get effectiveMaxAtk() {
        const baseMin = Math.min(this.minAtk, this.maxAtk);
        const baseMax = Math.max(this.minAtk, this.maxAtk);
        if (this.poisonRounds > 0 && this.poisonAtkDecreasePct > 0) {
            const dec = Math.min(1.0, Math.max(0, this.poisonAtkDecreasePct));
            return Math.max(baseMin, round1(baseMin + (baseMax - baseMin) * (1 - dec)));
        }
        return baseMax;
    }

    rollAttackDamage(rng = Math.random) {
        const low = Math.min(this.minAtk, this.maxAtk);
        const high = this.effectiveMaxAtk;
        if (high <= low) return round1(low);
        const tenths = Math.round((high - low) * 10);
        return round1(low + (Math.floor(rng() * (tenths + 1)) / 10));
    }

    rollCritDamage() {
        const mult = this.critDamageMultiplier || 1;
        const base = this.weaponIsMasterwork
            ? (this.minAtk + this.effectiveMaxAtk) * 2
            : (this.minAtk + this.effectiveMaxAtk);
        return round1(base * mult);
    }

    rollGold(rng = Math.random) {
        const low = Math.min(this.goldMin, this.goldMax);
        const high = Math.max(this.goldMin, this.goldMax);
        return Math.floor(rng() * (high - low + 1)) + low;
    }

    takeDamage(amount) {
        const actual = Math.max(0, round1(amount));
        if (this.infiniteHp || this.isDummy) {
            this.currentHp = this.maxHp;
            return actual;
        }
        this.currentHp = Math.max(0, round1(this.currentHp - actual));
        return actual;
    }

    isAlive() {
        if (this.infiniteHp || this.isDummy) return true;
        return this.currentHp > 0;
    }
}

class MobFactory {
    // Filter a region's enemy pool based on ground shade texture / road:
    // - 'road' (Road & Bridge tiles): only the 1st tier enemy in the biome can spawn (e.g. Slime in Plains)
    // - 'light' (lightest shade): only the first 2 tiers of enemy in the biome can spawn
    // - 'medium' (slightly darker shade): the second-hardest tier is the hardest enemy that can spawn (first 3 tiers)
    // - 'dark' (darkest shade): all 4 tiers (including hardest tier & special enemy) spawn at normal rates
    static getAllowedPoolForShade(biome = 'Plains', shadeTier = 'dark') {
        const enemies = GAME_CONFIG.enemies;
        const poolIds = REGION_ENEMY_POOLS[biome] || REGION_ENEMY_POOLS.Plains;
        const fullPool = poolIds.map(id => enemies[id]).filter(Boolean);
        if (fullPool.length === 0) return [];

        const uniqueTiers = [...new Set(fullPool.map(e => e.tier))].sort((a, b) => a - b);
        let maxAllowedTier = uniqueTiers[uniqueTiers.length - 1];

        if (shadeTier === 'road' || shadeTier === 'bridge') {
            // Only the 1st tier enemy of the area can spawn on the road
            maxAllowedTier = uniqueTiers[0];
        } else if (shadeTier === 'light' || shadeTier === 'lightest') {
            // Only the first 2 tiers of enemy can spawn
            const tierIdx = Math.min(1, uniqueTiers.length - 1);
            maxAllowedTier = uniqueTiers[tierIdx];
        } else if (shadeTier === 'medium' || shadeTier === 'lighter') {
            // Second hardest tier is the hardest enemy that can spawn
            const tierIdx = Math.max(0, uniqueTiers.length - 2);
            maxAllowedTier = uniqueTiers[tierIdx];
        }

        const filtered = fullPool.filter(e => e.tier <= maxAllowedTier);
        return filtered.length > 0 ? filtered : fullPool;
    }

    static createRandomRegionMob(biome = 'Plains', rng = Math.random, player = null, shadeTier = 'dark') {
        const enemies = GAME_CONFIG.enemies;
        const pool = MobFactory.getAllowedPoolForShade(biome, shadeTier);

        const totalWeight = pool.reduce((sum, e) => sum + Math.max(0, Number(e.spawnWeight) || 0), 0);
        if (totalWeight <= 0) {
            return new Mob(pool[0] || enemies.slime, rng);
        }

        let chosenTemplate = pool[0];
        let roll = rng() * totalWeight;
        for (const template of pool) {
            const w = Math.max(0, Number(template.spawnWeight) || 0);
            if (roll < w) {
                chosenTemplate = template;
                break;
            }
            roll -= w;
        }

        if (chosenTemplate.id === 'djinn' && player && player.djinnWishesGranted >= 3) {
            chosenTemplate = enemies.mummy;
        }

        return new Mob(chosenTemplate, rng);
    }

    static createRandomPlainsMob(rng = Math.random) {
        return MobFactory.createRandomRegionMob('Plains', rng);
    }

    static createMobById(enemyId, rng = Math.random) {
        const template = GAME_CONFIG.enemies[enemyId] || GAME_CONFIG.enemies.slime;
        return new Mob(template, rng);
    }

    // Snapshot the victorious hero who descended into the Mountains Lair to become the next cycle's Forsaken Hero Boss!
    static createForsakenHeroSnapshot(player) {
        if (!player) return null;
        const w = player.weapon || GAME_CONFIG.weapons.fists;
        const ohw = player.offHandWeapon || null;
        const sh = player.equippedShield || null;
        const dragonCfg = GAME_CONFIG.enemies.ancient_dragon;
        const dragonTp = dragonCfg ? dragonCfg.traitPoints : 75497472;

        // Calculate bleed per hit if player had Bleed on active weapon(s)
        const bleedLvlMain = Player.getItemBonusLevel(w, 'bleed');
        const bleedLvlOff = ohw ? Player.getItemBonusLevel(ohw, 'bleed') : 0;
        const totalBleedLvl = bleedLvlMain + bleedLvlOff;
        const bleedCoeff = (GAME_CONFIG.bleedMaxStatPerLevel !== undefined) ? GAME_CONFIG.bleedMaxStatPerLevel : 0.10;
        const bleedStatVal = typeof player.getItemBleedStatValue === 'function'
            ? player.getItemBleedStatValue(w)
            : player.getStat(w.maxStat || 'str');
        const bleedPerHit = totalBleedLvl > 0
            ? Math.max(0.5, round1(bleedStatVal * bleedCoeff * totalBleedLvl))
            : 0;

        const poisonLvls = player.getTotalInnateBonusLevel('poison');
        const stunLvls = player.getTotalInnateBonusLevel('stun');
        const doubleLvls = player.getTotalInnateBonusLevel('double');
        const unstopLvls = player.getTotalInnateBonusLevel('unstoppable');
        const oppLvls = typeof player.getAttackBonusLevel === 'function' ? player.getAttackBonusLevel(w, 'oppressive') : Player.getItemBonusLevel(w, 'oppressive');
        const clvLvls = typeof player.getAttackBonusLevel === 'function' ? player.getAttackBonusLevel(w, 'clever') : Player.getItemBonusLevel(w, 'clever');

        const weaponParts = [w ? `${w.name} Lv.${w.level || 1}` : 'Fists'];
        if (ohw) weaponParts.push(`+ ${ohw.name} Lv.${ohw.level || 1}`);
        else if (sh) weaponParts.push(`+ ${sh.name} Lv.${sh.level || 1}`);

        if (typeof player.syncVisualGearStubs === 'function') {
            player.syncVisualGearStubs();
        }
        return {
            heroName: player.name || 'Wanderer',
            level: player.level || 1,
            traitPoints: dragonTp,
            stats: {
                str: player.str,
                dex: player.dex,
                con: player.con,
                wiz: player.wiz,
                cha: player.cha,
                int: player.int
            },
            gear: JSON.parse(JSON.stringify(player.gear || {})),
            appearance: HeroAppearance.clone(player.appearance),
            weaponSummary: weaponParts.join(' '),
            canFly: !!player.canFly,
            canDualWield2H: !!player.canDualWield2H,
            activeWildcardWish: player.activeWildcardWish || null,
            imbuedElement: player.imbuedElement || null,
            damageType: w.damageType || 'physical',
            minAtk: Math.max(1, round1(player.minAtk)),
            maxAtk: Math.max(1, round1(player.maxAtk)),
            weaponIsMasterwork: !!(w.enhancements && w.enhancements.includes('masterwork')),
            hasOffHandWeapon: !!ohw,
            offHandMinAtk: ohw ? Math.max(0.5, round1(player.offHandMinAtk)) : 0,
            offHandMaxAtk: ohw ? Math.max(0.5, round1(player.offHandMaxAtk)) : 0,
            offHandDamageType: ohw ? (ohw.damageType || 'physical') : 'physical',
            critChance: Math.max(0, Math.min(1.0, player.critChance)),
            critDamageMultiplier: Math.max(1.0, player.critDamageMultiplier || 1.0),
            dodgeChance: Math.max(0, Math.min(0.95, player.dodgeChance)),
            dodgeNegated: Math.max(0, round1(player.dodgeDamageNegated)),
            blockChance: sh ? Math.max(0, Math.min(1.0, player.shieldBlockChance)) : 0,
            blockReductionPct: sh ? Math.max(0, Math.min(0.85, player.shieldBlockReductionPct)) : 0,
            blockNegated: sh ? Math.max(0, round1(player.shieldDamageNegated)) : 0,
            armor: Math.max(0, round1(player.totalArmor)),
            magicArmor: Math.max(0, round1(player.totalMagicArmor)),
            attrPoisonChance: Math.min(0.65, Number((poisonLvls * (GAME_CONFIG.poisonChancePerLevel || 0.05)).toFixed(4))),
            attrBleedPerHit: bleedPerHit,
            attrStunChance: Math.min(0.35, Number((stunLvls * (GAME_CONFIG.stunChancePerLevel || 0.025)).toFixed(4))),
            attrDoubleChance: Math.min(0.55, Number((doubleLvls * 0.05).toFixed(4))),
            attrOppressivePct: Math.min(0.85, ArmorSystem.getArmorIgnorePctForBonusLevel(oppLvls)),
            attrCleverPct: Math.min(0.85, ArmorSystem.getArmorIgnorePctForBonusLevel(clvLvls)),
            attrUnstoppableChance: Math.min(0.45, Number((unstopLvls * 0.05).toFixed(4)))
        };
    }

    // Instantiate the Forsaken Hero boss Mob:
    // Uses ALL of the Ancient Dragon's trait points (75,497,472) dumped purely into HP (~302M–377M HP — big big boy!),
    // combined with the fallen hero's exact stats, gear, attacks, armor, dodge, shield, and combat attributes!
    static createForsakenHeroBoss(snapshot, rng = Math.random, isDummy = false) {
        const dragonCfg = GAME_CONFIG.enemies.ancient_dragon;
        const dragonTp = (snapshot && snapshot.traitPoints) || (dragonCfg ? dragonCfg.traitPoints : 75497472);
        const snap = snapshot || {};

        const bossMob = new Mob({
            id: 'forsaken_hero',
            name: snap.heroName ? `Forsaken Hero (${snap.heroName})` : 'Forsaken Hero',
            biome: 'Mountains',
            tier: 20,
            traitPoints: dragonTp,
            attributes: [],
            traits: { hp: dragonTp, minDmg: 0, maxDmg: 0, armor: 0, magicArmor: 0 },
            exp: dragonCfg ? dragonCfg.exp : 25000000,
            goldMin: dragonCfg ? dragonCfg.goldMin : 150994944,
            goldMax: dragonCfg ? dragonCfg.goldMax : 150994944,
            isBoss: !isDummy,
            isDummy: !!isDummy,
            infiniteHp: !!isDummy,
            damageType: snap.damageType || 'physical',
            color: '#dc2626'
        }, rng);

        // Apply exact player-derived combat stats & gear
        bossMob.isForsakenHero = true;
        bossMob.forsakenSnapshot = snap;
        bossMob.heroName = snap.heroName || 'Forsaken Hero';
        bossMob.heroLevel = snap.level || 1;
        bossMob.weaponSummary = snap.weaponSummary || 'Fists';
        bossMob.minAtk = Math.max(1, round1(snap.minAtk || 100));
        bossMob.maxAtk = Math.max(bossMob.minAtk, round1(snap.maxAtk || bossMob.minAtk));
        bossMob.weaponIsMasterwork = !!snap.weaponIsMasterwork;
        bossMob.hasOffHandWeapon = !!snap.hasOffHandWeapon;
        bossMob.offHandMinAtk = round1(snap.offHandMinAtk || 0);
        bossMob.offHandMaxAtk = round1(snap.offHandMaxAtk || 0);
        bossMob.offHandDamageType = snap.offHandDamageType || 'physical';

        bossMob.critChance = Math.max(0, Math.min(1.0, snap.critChance || 0));
        bossMob.critDamageMultiplier = Math.max(1.0, snap.critDamageMultiplier || 1.0);
        bossMob.critDamageBonus = Math.max(0, Number((bossMob.critDamageMultiplier - 1).toFixed(4)));
        bossMob.dodgeChance = Math.max(0, Math.min(0.95, snap.dodgeChance || 0));
        bossMob.dodgeNegated = Math.max(0, round1(snap.dodgeNegated || 0));
        bossMob.blockChance = Math.max(0, Math.min(1.0, snap.blockChance || 0));
        bossMob.blockReductionPct = Math.max(0, Math.min(0.85, snap.blockReductionPct || 0));
        bossMob.blockNegated = Math.max(0, round1(snap.blockNegated || 0));

        bossMob.armor = Math.max(0, round1(snap.armor || 0));
        bossMob.magicArmor = Math.max(0, round1(snap.magicArmor || 0));
        bossMob.attrPoisonChance = snap.attrPoisonChance || 0;
        bossMob.attrBleedPerHit = snap.attrBleedPerHit || 0;
        bossMob.attrBleedChance = bossMob.attrBleedPerHit > 0
            ? ((GAME_CONFIG.enemyBleedApplyChance !== undefined) ? GAME_CONFIG.enemyBleedApplyChance : 0.50)
            : 0;
        bossMob.attrStunChance = snap.attrStunChance || 0;
        bossMob.attrDoubleChance = snap.attrDoubleChance || 0;
        bossMob.attrOppressivePct = snap.attrOppressivePct || 0;
        bossMob.attrCleverPct = snap.attrCleverPct || 0;
        bossMob.attrUnstoppableChance = snap.attrUnstoppableChance || 0;

        // Visual proxy for HeroBattlerRenderer so combat literally renders the former hero!
        bossMob.heroVisualProxy = {
            name: bossMob.heroName,
            appearance: snap.appearance ? HeroAppearance.clone(snap.appearance) : null,
            gear: snap.gear || {},
            canFly: !!snap.canFly,
            imbuedElement: snap.imbuedElement || null
        };
        bossMob.bossBiome = 'Mountains';
        if (isDummy) {
            bossMob.bossSourceId = 'forsaken_hero';
            bossMob.bossSourceName = bossMob.name;
            bossMob.name = `Mountains Boss Dummy (${bossMob.name})`;
        }
        return bossMob;
    }

    static createRegionBoss(biome = 'Plains', rng = Math.random, forsakenHeroSnapshot = null) {
        if (biome === 'Mountains' && forsakenHeroSnapshot) {
            return MobFactory.createForsakenHeroBoss(forsakenHeroSnapshot, rng, false);
        }
        const bossId = REGION_BOSS_IDS[biome] || 'alpha_wolf';
        const mob = new Mob(GAME_CONFIG.enemies[bossId] || GAME_CONFIG.enemies.alpha_wolf, rng);
        mob.bossBiome = biome;
        return mob;
    }

    static createRegionDummy(biome = 'Plains', rng = Math.random, forsakenHeroSnapshot = null) {
        if (biome === 'Mountains' && forsakenHeroSnapshot) {
            return MobFactory.createForsakenHeroBoss(forsakenHeroSnapshot, rng, true);
        }
        const bossId = REGION_BOSS_IDS[biome] || 'alpha_wolf';
        const bossTemplate = GAME_CONFIG.enemies[bossId] || GAME_CONFIG.enemies.alpha_wolf;
        const dummy = new Mob(Object.assign({}, bossTemplate, {
            isBoss: false,
            isDummy: true,
            infiniteHp: true
        }), rng);
        dummy.isDummy = true;
        dummy.infiniteHp = true;
        dummy.isBoss = false;
        dummy.bossBiome = biome;
        dummy.bossSourceId = bossId;
        dummy.bossSourceName = bossTemplate.name;
        dummy.name = `${biome} Boss Dummy (${bossTemplate.name})`;
        return dummy;
    }

    static createAlphaWolfBoss(rng = Math.random) {
        return MobFactory.createRegionBoss('Plains', rng);
    }
}

if (typeof window !== 'undefined') {
    window.GAME_VERSION = GAME_VERSION;
    window.round1 = round1;
    window.fmt1 = fmt1;
    window.fmtCompact = fmtCompact;
    window.fmtCompactInt = fmtCompactInt;
    window.STAT_KEYS = STAT_KEYS;
    window.REGION_ORDER = REGION_ORDER;
    window.EQUIPMENT_SLOT_DEFS = EQUIPMENT_SLOT_DEFS;
    window.HERO_APPEARANCE_OPTIONS = HERO_APPEARANCE_OPTIONS;
    window.HeroAppearance = HeroAppearance;
    window.ENCHANTMENT_TYPES = ENCHANTMENT_TYPES;
    window.ELEMENTAL_IMBUE_TYPES = ELEMENTAL_IMBUE_TYPES;
    window.DJINN_WISH_POOL = DJINN_WISH_POOL;
    window.DJINN_WILDCARD_POOL = DJINN_WILDCARD_POOL;
    window.SHRINE_RARITIES = SHRINE_RARITIES;
    window.BOSS_BONUS_STAT_POINTS = BOSS_BONUS_STAT_POINTS;
    window.BOSS_SHOP_UNLOCK_MESSAGES = BOSS_SHOP_UNLOCK_MESSAGES;
    window.POTION_UPGRADE_TIERS = POTION_UPGRADE_TIERS;
    window.ArmorSystem = ArmorSystem;
    window.INNATE_BONUS_DEFS = INNATE_BONUS_DEFS;
    window.ENEMY_ATTRIBUTE_KEYS = ENEMY_ATTRIBUTE_KEYS;
    window.BASE_EQUIPMENT_CATALOG = BASE_EQUIPMENT_CATALOG;
    window.EquipmentFactory = EquipmentFactory;
    window.GoodmanDialogue = GoodmanDialogue;
    window.GAME_CONFIG = GAME_CONFIG;
    window.REGION_ENEMY_POOLS = REGION_ENEMY_POOLS;
    window.REGION_BOSS_IDS = REGION_BOSS_IDS;
    window.Player = Player;
    window.Mob = Mob;
    window.MobFactory = MobFactory;
}
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        GAME_VERSION,
        round1,
        fmt1,
        fmtCompact,
        fmtCompactInt,
        STAT_KEYS,
        REGION_ORDER,
        EQUIPMENT_SLOT_DEFS,
        HERO_APPEARANCE_OPTIONS,
        HeroAppearance,
        ENCHANTMENT_TYPES,
        ELEMENTAL_IMBUE_TYPES,
        DJINN_WISH_POOL,
        DJINN_WILDCARD_POOL,
        SHRINE_RARITIES,
        BOSS_BONUS_STAT_POINTS,
        BOSS_SHOP_UNLOCK_MESSAGES,
        POTION_UPGRADE_TIERS,
        ArmorSystem,
        INNATE_BONUS_DEFS,
        ENEMY_ATTRIBUTE_KEYS,
        BASE_EQUIPMENT_CATALOG,
        EquipmentFactory,
        GoodmanDialogue,
        GAME_CONFIG,
        REGION_ENEMY_POOLS,
        REGION_BOSS_IDS,
        Player,
        Mob,
        MobFactory
    };
}
