// main.js - Game Controller, 5-Region Progression, Goodman & Town Shops, Equipment UI, Shrines, Corpses & Admin Panel

const CURRENT_GAME_VERSION = (typeof GAME_VERSION !== 'undefined') ? GAME_VERSION : '0.6.1';
// Earlier versions whose saves are identical in format: everything from 0.4.11 to 0.6.1 only changed graphics and sound, so older heroes carry on.
const COMPATIBLE_SAVE_VERSIONS = [CURRENT_GAME_VERSION, '0.6.0', '0.5.0', '0.4.11', '0.4.10'];
const SAVE_STORAGE_KEY = 'ashes_of_oakhaven_save_v1';
const SAVE_SHOPS_STORAGE_KEY = 'ashes_of_oakhaven_shops_v1';

const fc = (v) => (typeof fmtCompact === 'function' ? fmtCompact(v, true) : fmt1(v));
const fci = (v) => (typeof fmtCompactInt === 'function' ? fmtCompactInt(v) : String(Math.round(Number(v) || 0)));

const SHOP_STAT_FILTERS = [
    { id: 'str', label: 'STR' },
    { id: 'dex', label: 'DEX' },
    { id: 'int', label: 'INT' },
    { id: 'con', label: 'CON' },
    { id: 'cha', label: 'CHA' },
    { id: 'wiz', label: 'WIZ' }
];

const RANDOM_HERO_NAMES = [
    'Wanderer', 'Alden', 'Rowan', 'Kaelen', 'Lyra', 'Thorne', 'Garrick', 'Sylas',
    'Freya', 'Bram', 'Vesper', 'Orin', 'Maeve', 'Corin', 'Elara', 'Dorian',
    'Soren', 'Talia', 'Ronan', 'Astrid', 'Fenris', 'Mira', 'Cassian', 'Nyx'
];

class GameController {
    constructor() {
        this.canvas = document.getElementById('game-canvas');
        this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
        // The canvas is an exact multiple of the 216-pixel picture (4x, or 6x on high-density screens); game code still draws in 576 x 576 units
        if (this.ctx) {
            this.canvas.width = this.canvas.height = (window.devicePixelRatio || 1) > 1.25 ? 1296 : 864;
            this.ctx.scale(this.canvas.width / 576, this.canvas.width / 576);
        }

        this.gameMap = new GameMap(111, 111);
        this.player = new Player(this.gameMap.playerSpawn.x, this.gameMap.playerSpawn.y, 'Wanderer');
        this.gameMap.revealShrinesInViewport(this.player.x, this.player.y);

        // Persistent Run / Meta State across character deaths
        this.runState = this.createDefaultRunState();
        this.autoSaveReady = false;
        this.autoSaveTimer = null;
        this.townShopsDirty = true;
        this._lastHudBiome = null;
        this._lastHudBossDefeated = null;
        this.isPlayerDead = false;
        this.awaitingNewHeroAfterDeath = false;
        this.lastDeathSummaryHtml = '';

        // Town shop inventories per biome (rerolled on new character)
        this.townShops = {};
        this.regenerateAllTownShops();
        this.currentTownBiome = 'Plains';
        this.activeTownTab = 'goodman';
        this.shopStatFilters = new Set();
        this.lastRerollHighlightUids = new Set();
        this.lastRerollAddedMap = {};
        this.lastRerollSummaryHtml = '';
        this.lastRerollBiome = null;
        this.lastGoodmanDialogue = null;
        this.goodmanHelpMode = false;
        this.activeGoodmanHelpTopicId = null;
        this.activeHelpGuideTab = 'overview';

        // Pending post-combat special modals (Djinn Wish / Titan Ancient Blessing / Lair Entry Prompt)
        this.pendingSpecialEvent = null;
        this.pendingLairEntryPrompt = false;
        this.lastFrameTime = 0;

        this.animTick = 0;
        this.stepsSinceLastCombat = 0;

        // Movement input state
        this.heldDirections = [];
        this.nextStepAllowedTime = 0;
        this.nextHoldStepTime = 0;
        this.minTapCooldownMs = 150;
        this.initialHoldDelayMs = 290;
        this.repeatHoldStepMs = 190;

        this.activeTooltipTarget = null;
        this.adminEnemyRegionFilter = 'Plains';
        this.adminActiveTab = 'combat';
        this.expandedEquipSlot = null;
        this.activeInventorySlotTab = 'mainHand';

        // 5-Message World Log State
        this.worldLogMessages = [];
        this.maxWorldLogs = 5;
        this.activeEncounterLogEntry = null;

        this.combatEngine = new CombatEngine({
            onCombatEnd: (killedMob) => this.handleCombatEnd(killedMob),
            onMobSlain: (mob, gold, effExp, expRes) => this.handleMobSlain(mob, gold, effExp, expRes),
            onPlayerFlee: (mob) => this.handlePlayerFlee(mob),
            onBossDefeated: (bossMob) => this.handleBossDefeated(bossMob),
            onDjinnDefeated: (mob) => this.queueDjinnWishEvent(mob),
            onTitanDefeated: (mob) => this.queueTitanAncientEvent(mob),
            onPlayerDeath: (killer) => this.handlePlayerDeath(killer)
        });

        this.cacheDOM();
        this.pendingHeroAppearance = (typeof HeroAppearance !== 'undefined')
            ? HeroAppearance.clone(this.player && this.player.appearance)
            : null;
        this._lastHudAvatarSig = null;
        this.syncVersionLabels();
        this.bindEvents();
        this.setupHoverTooltips();
        this.renderCharacterCreationPreview();
        this.renderAdminPanel();
        this.updateUI();
        this.checkForSavedGameOnStartup();
        this.startRenderLoop();
    }

    createDefaultRunState() {
        return {
            deathCount: 0,
            deathHistory: [],          // [{ name, level, hadGoodmanKnife, x, y }]
            knifeRetrievedFrom: null,  // Name of fallen character whose Goodman's Knife was recovered
            everReceivedGoodmanKnife: false,
            witchesKilled: 0,
            townVisitedAfterPlainsBoss: false,
            hasSeenHelpGuide: false,
            forsakenHeroBoss: null,    // Snapshot of the fallen victorious hero who became the new Mountains Boss
            lairCyclesCount: 0,        // How many times a hero descended into the lair & became the Forsaken Hero
            // Goodman Help? progressive unlock milestones
            foughtInDarkerShade: false,
            everLeveledItem: false,
            potionsBoughtTotal: 0,
            everUpgradedPotion: false,
            statPointsSpentTotal: 0,
            everReachedLv3: false,
            everDiedToBoss: false,
            everSeenOrUsedShrine: false,
            shrineClaimedAfterBoss: false,
            everUsedReroll: false,
            declinedLairAfterVictory: false
        };
    }

    syncRunStateMilestones() {
        if (!this.runState) this.runState = this.createDefaultRunState();
        const p = this.player;
        if (p) {
            if ((p.level || 1) >= 3) this.runState.everReachedLv3 = true;
            if ((p.potionUpgradeLevel || 0) >= 1) this.runState.everUpgradedPotion = true;
            if ((p.shopRerollsUsed || 0) > 0) this.runState.everUsedReroll = true;
            if (p.fistsWeapon && (p.fistsWeapon.level || 1) >= 2) this.runState.everLeveledItem = true;
            if (!this.runState.everLeveledItem && p.equipment) {
                for (const it of Object.values(p.equipment)) {
                    if (it && (it.level || 1) >= 2) {
                        this.runState.everLeveledItem = true;
                        break;
                    }
                }
            }
            if (!this.runState.everLeveledItem && Array.isArray(p.inventory)) {
                if (p.inventory.some(it => it && (it.level || 1) >= 2)) {
                    this.runState.everLeveledItem = true;
                }
            }
        }
        if (this.gameMap && Array.isArray(this.gameMap.shrines)) {
            if (this.gameMap.shrines.some(s => s && (s.revealed || s.used))) {
                this.runState.everSeenOrUsedShrine = true;
            }
        }
    }

    // =========================================================================
    // FULL BROWSER AUTO-SAVE & CONTINUE / NEW GAME SYSTEM (VERSION-GATED)
    // =========================================================================
    syncVersionLabels() {
        const verStr = `v${CURRENT_GAME_VERSION}`;
        if (typeof document !== 'undefined') {
            document.title = `Ashes of Oakhaven ${verStr}`;
            const adminBadge = document.getElementById('game-version-badge');
            if (adminBadge) adminBadge.textContent = verStr;
            const charVer = document.getElementById('char-create-version');
            if (charVer) charVer.textContent = `(${verStr})`;
        }
    }

    serializePlayerState() {
        const p = this.player;
        if (!p) return null;
        let saveX = p.x;
        let saveY = p.y;
        if (p.isFlying && this.gameMap && typeof this.gameMap.findNearestWalkableTile === 'function') {
            const safeSpot = this.gameMap.findNearestWalkableTile(p.flyX, p.flyY);
            saveX = safeSpot.x;
            saveY = safeSpot.y;
        }
        return {
            name: p.name,
            appearance: (typeof HeroAppearance !== 'undefined' && p.appearance) ? HeroAppearance.clone(p.appearance) : (p.appearance || null),
            x: saveX,
            y: saveY,
            level: p.level,
            exp: p.exp,
            totalExp: p.totalExp,
            stats: p.stats || {},
            unspentStatPoints: p.unspentStatPoints || 0,
            pendingLevelUps: Array.isArray(p.pendingLevelUps) ? p.pendingLevelUps : [],
            weaponId: p.weaponId || 'fists',
            fistsWeapon: p.fistsWeapon || null,
            equipment: p.equipment || {},
            slotInventory: p.slotInventory || {},
            potionUpgradeLevel: p.potionUpgradeLevel || 0,
            potionCountsByTier: Array.isArray(p.potionCountsByTier) ? p.potionCountsByTier : [0, 0, 0, 0],
            potionPurchasePricesByTier: Array.isArray(p.potionPurchasePricesByTier)
                ? p.potionPurchasePricesByTier
                : [[], [], [], []],
            lifeShields: Array.isArray(p.lifeShields) ? p.lifeShields : [],
            shopRerollsUsed: p.shopRerollsUsed || 0,
            combatsBeforeFirstTown: p.combatsBeforeFirstTown || 0,
            hasVisitedFirstTown: !!p.hasVisitedFirstTown,
            visitedTownBiomes: p.visitedTownBiomes && typeof p.visitedTownBiomes === 'object' ? { ...p.visitedTownBiomes } : {},
            receivedGoodmanKnife: !!p.receivedGoodmanKnife,
            djinnWishesGranted: p.djinnWishesGranted || 0,
            usedDjinnWishes: Array.isArray(p.usedDjinnWishes) ? p.usedDjinnWishes : [],
            noLevelUpStatPoints: !!p.noLevelUpStatPoints,
            masteredAttribute: p.masteredAttribute || null,
            canDualWield2H: !!p.canDualWield2H,
            canFly: !!p.canFly,
            activeWildcardWish: p.activeWildcardWish || null,
            imbuedElement: p.imbuedElement || null,
            currentHp: p.currentHp,
            gold: p.gold || 0,
            dptTracker: p.dptTracker ? {
                totalDamage: Number(p.dptTracker.totalDamage) || 0,
                totalTicks: Math.max(0, Math.floor(Number(p.dptTracker.totalTicks) || 0)),
                fightsCounted: Math.max(0, Math.floor(Number(p.dptTracker.fightsCounted) || 0))
            } : { totalDamage: 0, totalTicks: 0, fightsCounted: 0 }
        };
    }

    restorePlayerState(savedP) {
        if (!savedP || typeof savedP !== 'object') return false;
        const p = new Player(
            typeof savedP.x === 'number' ? savedP.x : this.gameMap.playerSpawn.x,
            typeof savedP.y === 'number' ? savedP.y : this.gameMap.playerSpawn.y,
            savedP.name || 'Wanderer',
            savedP.appearance || null
        );
        p.level = Math.max(1, Number(savedP.level) || 1);
        p.exp = Math.max(0, Number(savedP.exp) || 0);
        p.totalExp = Math.max(0, Number(savedP.totalExp) || 0);
        if (savedP.stats && typeof savedP.stats === 'object') {
            p.stats = Object.assign({ ...GAME_CONFIG.startingStats }, savedP.stats);
        }
        p.unspentStatPoints = Math.max(0, Math.floor(Number(savedP.unspentStatPoints) || 0));
        p.pendingLevelUps = Array.isArray(savedP.pendingLevelUps) ? [...savedP.pendingLevelUps] : [];
        p.weaponId = savedP.weaponId || 'fists';
        if (savedP.fistsWeapon && typeof savedP.fistsWeapon === 'object') {
            p.fistsWeapon = JSON.parse(JSON.stringify(savedP.fistsWeapon));
        }
        if (savedP.equipment && typeof savedP.equipment === 'object') {
            for (const s of EQUIPMENT_SLOT_DEFS) {
                p.equipment[s.key] = savedP.equipment[s.key] ? JSON.parse(JSON.stringify(savedP.equipment[s.key])) : null;
            }
        }
        if (savedP.slotInventory && typeof savedP.slotInventory === 'object') {
            for (const s of EQUIPMENT_SLOT_DEFS) {
                p.slotInventory[s.key] = Array.isArray(savedP.slotInventory[s.key])
                    ? JSON.parse(JSON.stringify(savedP.slotInventory[s.key]))
                    : [];
            }
        }
        p.potionUpgradeLevel = Math.max(0, Math.min(POTION_UPGRADE_TIERS.length - 1, Number(savedP.potionUpgradeLevel) || 0));
        p.potionCountsByTier = Array.isArray(savedP.potionCountsByTier)
            ? savedP.potionCountsByTier.slice(0, POTION_UPGRADE_TIERS.length).map(c => Math.max(0, Math.floor(Number(c) || 0)))
            : new Array(POTION_UPGRADE_TIERS.length).fill(0);
        while (p.potionCountsByTier.length < POTION_UPGRADE_TIERS.length) p.potionCountsByTier.push(0);
        p.potionPurchasePricesByTier = Array.isArray(savedP.potionPurchasePricesByTier)
            ? savedP.potionPurchasePricesByTier.slice(0, POTION_UPGRADE_TIERS.length).map(q => Array.isArray(q) ? q.map(v => Math.max(0, Number(v) || 0)) : [])
            : Array.from({ length: POTION_UPGRADE_TIERS.length }, () => []);
        while (p.potionPurchasePricesByTier.length < POTION_UPGRADE_TIERS.length) p.potionPurchasePricesByTier.push([]);
        p.lifeShields = Array.isArray(savedP.lifeShields) ? savedP.lifeShields.map(v => Math.max(0, round1(v))) : [];
        p.shopRerollsUsed = Math.max(0, Math.floor(Number(savedP.shopRerollsUsed) || 0));
        p.combatsBeforeFirstTown = Math.max(0, Math.floor(Number(savedP.combatsBeforeFirstTown) || 0));
        p.hasVisitedFirstTown = !!savedP.hasVisitedFirstTown;
        p.visitedTownBiomes = savedP.visitedTownBiomes && typeof savedP.visitedTownBiomes === 'object'
            ? { ...savedP.visitedTownBiomes }
            : (p.hasVisitedFirstTown ? { Plains: true } : {});
        p.receivedGoodmanKnife = !!savedP.receivedGoodmanKnife;
        p.djinnWishesGranted = Math.max(0, Math.floor(Number(savedP.djinnWishesGranted) || 0));
        p.usedDjinnWishes = Array.isArray(savedP.usedDjinnWishes) ? [...savedP.usedDjinnWishes] : [];
        p.noLevelUpStatPoints = !!savedP.noLevelUpStatPoints;
        p.masteredAttribute = savedP.masteredAttribute || null;
        p.canDualWield2H = !!savedP.canDualWield2H;
        p.canFly = !!savedP.canFly;
        p.activeWildcardWish = savedP.activeWildcardWish || null;
        p.isFlying = false;
        p.flyX = p.x;
        p.flyY = p.y;
        p.imbuedElement = savedP.imbuedElement || null;
        p.gold = Math.max(0, Math.round(Number(savedP.gold) || 0));
        if (savedP.dptTracker && typeof savedP.dptTracker === 'object') {
            p.dptTracker = {
                totalDamage: Math.max(0, round1(Number(savedP.dptTracker.totalDamage) || 0)),
                totalTicks: Math.max(0, Math.floor(Number(savedP.dptTracker.totalTicks) || 0)),
                fightsCounted: Math.max(0, Math.floor(Number(savedP.dptTracker.fightsCounted) || 0))
            };
        }
        p.currentHp = Math.max(0, Math.min(p.maxHp, savedP.currentHp !== undefined ? round1(savedP.currentHp) : p.maxHp));
        p.syncVisualGearStubs();
        this.player = p;
        return true;
    }

    serializeGameState() {
        return {
            gameVersion: CURRENT_GAME_VERSION,
            savedAt: Date.now(),
            player: this.serializePlayerState(),
            gameMap: this.gameMap && typeof this.gameMap.serializeState === 'function' ? this.gameMap.serializeState() : null,
            runState: this.runState || this.createDefaultRunState(),
            worldLogMessages: Array.isArray(this.worldLogMessages) ? this.worldLogMessages.map(m => ({ text: m.text })) : [],
            stepsSinceLastCombat: this.stepsSinceLastCombat || 0,
            isPlayerDead: !!this.isPlayerDead,
            awaitingNewHeroAfterDeath: !!this.awaitingNewHeroAfterDeath,
            lastDeathSummaryHtml: this.lastDeathSummaryHtml || '',
            pendingSpecialEvent: this.pendingSpecialEvent || null
        };
    }

    scheduleAutoSave(delayMs = 1200) {
        if (!this.autoSaveReady || typeof localStorage === 'undefined') return;
        if (this.autoSaveTimer) {
            clearTimeout(this.autoSaveTimer);
        }
        this.autoSaveTimer = setTimeout(() => {
            this.autoSaveTimer = null;
            this.saveGameState();
        }, Math.max(50, delayMs));
    }

    saveGameState(forceShopsSave = false) {
        if (this.autoSaveTimer) {
            clearTimeout(this.autoSaveTimer);
            this.autoSaveTimer = null;
        }
        if (!this.autoSaveReady || typeof localStorage === 'undefined') return false;
        try {
            const payload = this.serializeGameState();
            localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
            // Persist large townShops payload ONLY when shops were regenerated or rerolled!
            if (forceShopsSave || this.townShopsDirty) {
                localStorage.setItem(SAVE_SHOPS_STORAGE_KEY, JSON.stringify({
                    gameVersion: CURRENT_GAME_VERSION,
                    townShops: this.townShops || {}
                }));
                this.townShopsDirty = false;
            }
            return true;
        } catch (err) {
            return false;
        }
    }

    loadSavedGameState() {
        if (typeof localStorage === 'undefined') return null;
        try {
            const raw = localStorage.getItem(SAVE_STORAGE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw.replaceAll('Fire Beatle', 'Fire Beetle'));     // the name's old spelling, kept with fallen heroes
            if (!parsed || typeof parsed !== 'object' || !parsed.player) return null;
            // Ignore saves from any incompatible (or unversioned) version — start fresh from naming screen!
            if (!COMPATIBLE_SAVE_VERSIONS.includes(parsed.gameVersion)) {
                this.clearSavedGameState();
                return null;
            }
            return parsed;
        } catch (err) {
            return null;
        }
    }

    loadSavedTownShops() {
        if (typeof localStorage === 'undefined') return null;
        try {
            const raw = localStorage.getItem(SAVE_SHOPS_STORAGE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || !COMPATIBLE_SAVE_VERSIONS.includes(parsed.gameVersion) || !parsed.townShops) {
                return null;
            }
            return parsed.townShops;
        } catch (err) {
            return null;
        }
    }

    clearSavedGameState() {
        if (this.autoSaveTimer) {
            clearTimeout(this.autoSaveTimer);
            this.autoSaveTimer = null;
        }
        if (typeof localStorage === 'undefined') return;
        try {
            localStorage.removeItem(SAVE_STORAGE_KEY);
            localStorage.removeItem(SAVE_SHOPS_STORAGE_KEY);
        } catch (err) {
            // ignore storage errors
        }
    }

    checkForSavedGameOnStartup() {
        const saved = this.loadSavedGameState();
        if (!saved || !this.saveResumeModal) {
            return;
        }
        if (this.charCreateModal) this.charCreateModal.classList.remove('active');
        if (this.saveResumeSummary) {
            const sp = saved.player || {};
            const rs = saved.runState || {};
            const gm = saved.gameMap || {};
            const bossesObj = gm.bossesDefeated || {};
            const bossesCount = BIOME_ORDER.filter(b => !!bossesObj[b]).length;
            const biome = (typeof sp.x === 'number' && typeof sp.y === 'number')
                ? this.gameMap.getBiome(sp.x, sp.y)
                : 'Plains';
            const statusTag = saved.isPlayerDead
                ? '☠️ Fallen (Awaiting New Hero)'
                : (saved.awaitingNewHeroAfterDeath ? '✨ Ready for Next Hero' : `📍 ${biome}`);
            const whenStr = saved.savedAt ? new Date(saved.savedAt).toLocaleString() : 'Recently';
            this.saveResumeSummary.innerHTML = `
                <div class="save-summary-title">
                    <span>🧙 ${sp.name || 'Wanderer'}</span>
                    <span>Lv. ${sp.level || 1}</span>
                </div>
                <div class="save-summary-meta">
                    <div>${statusTag}</div>
                    <div>👑 Bosses: <strong>${bossesCount} / 5</strong></div>
                    <div>💰 Gold: <strong>${(sp.gold || 0).toLocaleString()}g</strong></div>
                    <div>🪦 Deaths: <strong>${rs.deathCount || 0}</strong></div>
                </div>
                <div class="save-summary-time">Version v${saved.gameVersion || CURRENT_GAME_VERSION} • Last auto-saved: ${whenStr}</div>
            `;
        }
        this.saveResumeModal.classList.add('active');
    }

    continueFromSavedGame() {
        const saved = this.loadSavedGameState();
        if (!saved) {
            if (this.saveResumeModal) this.saveResumeModal.classList.remove('active');
            this.openCharacterCreationModal(false);
            return;
        }
        if (this.saveResumeModal) this.saveResumeModal.classList.remove('active');
        if (this.charCreateModal) this.charCreateModal.classList.remove('active');

        if (saved.gameMap && typeof this.gameMap.restoreState === 'function') {
            this.gameMap.restoreState(saved.gameMap);
        }
        const savedShops = this.loadSavedTownShops() || saved.townShops;
        if (savedShops && typeof savedShops === 'object' && Object.keys(savedShops).length > 0) {
            this.townShops = savedShops;
            this.townShopsDirty = false;
        } else {
            this.regenerateAllTownShops();
        }
        this.runState = Object.assign(this.createDefaultRunState(), saved.runState || {});
        if (typeof this.gameMap.setMountainsBossInfo === 'function') {
            this.gameMap.setMountainsBossInfo(this.runState.forsakenHeroBoss || null);
        }
        this.restorePlayerState(saved.player);
        if (typeof PixelFont !== 'undefined') { PixelFont.refreshIcons(this.player); PixelFont.refreshIcons(this.townShops); }
        this.worldLogMessages = Array.isArray(saved.worldLogMessages) ? saved.worldLogMessages.map(m => ({ text: m.text })) : [];
        this.stepsSinceLastCombat = Math.max(0, Number(saved.stepsSinceLastCombat) || 0);
        this.isPlayerDead = !!saved.isPlayerDead;
        this.awaitingNewHeroAfterDeath = !!saved.awaitingNewHeroAfterDeath;
        this.lastDeathSummaryHtml = saved.lastDeathSummaryHtml || '';
        this.pendingSpecialEvent = saved.pendingSpecialEvent ? { ...saved.pendingSpecialEvent } : null;
        this.lastGoodmanDialogue = null;

        this.gameMap.revealShrinesInViewport(this.player.x, this.player.y);
        this.autoSaveReady = true;
        this.renderWorldLog();
        this.updateUI();
        this.syncAdminPanel();

        if (window.soundManager) {
            window.soundManager.init();
            window.soundManager.playClick();
        }

        if (this.isPlayerDead) {
            if (this.deathMessage && this.lastDeathSummaryHtml) {
                this.deathMessage.innerHTML = this.lastDeathSummaryHtml;
            }
            if (this.deathModal) this.deathModal.classList.add('active');
        } else if (this.awaitingNewHeroAfterDeath) {
            this.openCharacterCreationModal(false);
        } else {
            this.addWorldLog(`💾 Resumed adventure as ${this.player.name} (Lv. ${this.player.level})!`);
            if (this.pendingSpecialEvent) {
                this.openPendingSpecialEventModal();
            } else if (this.player.unspentStatPoints > 0) {
                this.openLevelUpModal();
            }
        }
    }

    startCompletelyFreshNewGame() {
        this.clearSavedGameState();
        this.autoSaveReady = false;
        this.isPlayerDead = false;
        this.awaitingNewHeroAfterDeath = false;
        this.lastDeathSummaryHtml = '';
        this.pendingSpecialEvent = null;

        if (this.saveResumeModal) this.saveResumeModal.classList.remove('active');
        if (this.deathModal) this.deathModal.classList.remove('active');
        if (this.townModal) this.townModal.classList.remove('active');
        if (this.inventoryModal) this.inventoryModal.classList.remove('active');
        if (this.worldMapModal) this.worldMapModal.classList.remove('active');
        if (this.helpGuideModal) this.helpGuideModal.classList.remove('active');
        if (this.lairEntryModal) this.lairEntryModal.classList.remove('active');
        if (this.trueEndingModal) this.trueEndingModal.classList.remove('active');

        this.gameMap = new GameMap(111, 111);
        this.runState = this.createDefaultRunState();
        if (typeof this.gameMap.setMountainsBossInfo === 'function') {
            this.gameMap.setMountainsBossInfo(null);
        }
        this.pendingLairEntryPrompt = false;
        this.regenerateAllTownShops();
        this.lastGoodmanDialogue = null;
        this.worldLogMessages = [];
        this.activeEncounterLogEntry = null;
        this.stepsSinceLastCombat = 0;

        this.player = new Player(this.gameMap.playerSpawn.x, this.gameMap.playerSpawn.y, 'Wanderer');
        this.gameMap.revealShrinesInViewport(this.player.x, this.player.y);
        this.renderWorldLog();
        this.updateUI();
        this.syncAdminPanel();
        this.openCharacterCreationModal(false);
    }

    regenerateAllTownShops() {
        this.townShops = EquipmentFactory.generateAllTownShops();
        this.townShopsDirty = true;
    }

    cacheDOM() {
        // Left Panel HUD & Mobile-Only Hero Drawer / Strip
        this.hudPanel = document.getElementById('hud-panel');
        this.mobileHudBackdrop = document.getElementById('mobile-hud-backdrop');
        this.btnMobileOpenHud = document.getElementById('btn-mobile-open-hud');
        this.btnMobileCloseHud = document.getElementById('btn-mobile-close-hud');
        this.mobileHeroAvatarCanvas = document.getElementById('mobile-hero-avatar-canvas');
        this.mobileHeroAvatarCtx = this.mobileHeroAvatarCanvas ? this.mobileHeroAvatarCanvas.getContext('2d') : null;
        this.mobileHeroName = document.getElementById('mobile-hero-name');
        this.mobileHeroLevel = document.getElementById('mobile-hero-level');
        this.mobileHudUnspentDot = document.getElementById('mobile-hud-unspent-dot');
        this.mobileHpBar = document.getElementById('mobile-hp-bar');
        this.mobileShieldBars = [
            document.getElementById('mobile-shield-bar-1'),
            document.getElementById('mobile-shield-bar-2'),
            document.getElementById('mobile-shield-bar-3')
        ];
        this.mobileHpText = document.getElementById('mobile-hp-text');
        this.mobileExpBar = document.getElementById('mobile-exp-bar');
        this.mobileGoldText = document.getElementById('mobile-gold-text');

        this.hudHeroAvatarCanvas = document.getElementById('hud-hero-avatar-canvas');
        this.hudHeroAvatarCtx = this.hudHeroAvatarCanvas ? this.hudHeroAvatarCanvas.getContext('2d') : null;
        this.heroNameDisplay = document.getElementById('hero-name-display');
        this.heroElementSubtitle = document.getElementById('hero-element-subtitle');
        this.levelBadge = document.getElementById('player-level-badge');
        this.unspentBanner = document.getElementById('unspent-points-banner');
        this.unspentCountEl = document.getElementById('unspent-points-count');

        this.hpBar = document.getElementById('player-hp-bar');
        this.shieldBars = [
            document.getElementById('player-shield-bar-1'),
            document.getElementById('player-shield-bar-2'),
            document.getElementById('player-shield-bar-3')
        ];
        this.hpText = document.getElementById('player-hp-text');
        this.expBar = document.getElementById('player-exp-bar');
        this.expText = document.getElementById('player-exp-text');
        this.goldText = document.getElementById('player-gold-text');
        this.potionsCountEl = document.getElementById('player-potions-count');
        this.btnUsePotion = document.getElementById('btn-use-potion');
        this.btnSellLesserPotionsHud = document.getElementById('btn-sell-lesser-potions-hud');

        this.statEls = {
            str: document.getElementById('stat-val-str'),
            dex: document.getElementById('stat-val-dex'),
            con: document.getElementById('stat-val-con'),
            wiz: document.getElementById('stat-val-wiz'),
            cha: document.getElementById('stat-val-cha'),
            int: document.getElementById('stat-val-int')
        };
        this.statBaseEls = {
            str: document.getElementById('stat-base-str'),
            dex: document.getElementById('stat-base-dex'),
            con: document.getElementById('stat-base-con'),
            wiz: document.getElementById('stat-base-wiz'),
            cha: document.getElementById('stat-base-cha'),
            int: document.getElementById('stat-base-int')
        };

        this.weaponNameEl = document.getElementById('weapon-name');
        this.atkRangeEl = document.getElementById('stat-atk-range');
        this.critChanceEl = document.getElementById('stat-crit-chance');
        this.dodgeChanceEl = document.getElementById('stat-dodge-chance');
        this.armorValEl = document.getElementById('stat-armor-val');
        this.magicArmorValEl = document.getElementById('stat-magic-armor-val');
        this.hudAvgDptVal = document.getElementById('hud-avg-dpt-val');
        this.hudAvgDptMeta = document.getElementById('hud-avg-dpt-meta');
        this.btnResetAvgDpt = document.getElementById('btn-reset-avg-dpt');

        this.equipmentSlotsGrid = document.getElementById('equipment-slots-grid');
        this.btnOpenInventoryModal = document.getElementById('btn-open-inventory-modal');
        this.inventoryBagSection = document.getElementById('inventory-bag-section');
        this.inventoryBagList = document.getElementById('inventory-bag-list');

        // Center Stage
        this.currentBiomeDisplay = document.getElementById('current-biome-display');
        this.coordsEl = document.getElementById('player-coords');
        this.bossStatusEl = document.getElementById('boss-status-text');
        this.statusBanner = document.getElementById('game-status-banner');
        this.btnSoundToggle = document.getElementById('btn-sound-toggle');
        this.soundVolumeSlider = document.getElementById('sound-volume-slider');
        this.btnFullscreenToggle = document.getElementById('btn-fullscreen-toggle');
        this.btnWorldMap = document.getElementById('btn-world-map');
        this.btnOpenHelpGuide = document.getElementById('btn-open-help-guide');
        this.btnOpenTown = document.getElementById('btn-open-town');
        this.btnToggleFlight = document.getElementById('btn-toggle-flight');

        // Bottom Controls Panel Action Buttons
        this.controlsActionsGrid = document.getElementById('controls-actions-grid');
        this.btnCtrlInv = document.getElementById('btn-ctrl-inv');
        this.btnCtrlMap = document.getElementById('btn-ctrl-map');
        this.btnCtrlPotion = document.getElementById('btn-ctrl-potion');
        this.ctrlPotionsCount = document.getElementById('ctrl-potions-count');
        this.btnCtrlStats = document.getElementById('btn-ctrl-stats');
        this.ctrlStatsLabel = document.getElementById('ctrl-stats-label');
        this.btnCtrlTown = document.getElementById('btn-ctrl-town');
        this.btnCtrlGuide = document.getElementById('btn-ctrl-guide');
        this.btnCtrlFly = document.getElementById('btn-ctrl-fly');
        this.ctrlFlyLabel = document.getElementById('ctrl-fly-label');

        // Modals
        this.saveResumeModal = document.getElementById('save-resume-modal');
        this.saveResumeSummary = document.getElementById('save-resume-summary');
        this.btnContinueSave = document.getElementById('btn-continue-save');
        this.lairEntryModal = document.getElementById('lair-entry-modal');
        this.lairEntryTitle = document.getElementById('lair-entry-title');
        this.lairEntryBody = document.getElementById('lair-entry-body');
        this.lairEntryActions = document.getElementById('lair-entry-actions');
        this.trueEndingModal = document.getElementById('true-ending-modal');
        this.trueEndingTitle = document.getElementById('true-ending-title');
        this.trueEndingBody = document.getElementById('true-ending-body');
        this.btnTrueEndingNewGame = document.getElementById('btn-true-ending-new-game');
        this.btnNewGameWipe = document.getElementById('btn-new-game-wipe');

        this.charCreateModal = document.getElementById('char-create-modal');
        this.charPreviewCanvas = document.getElementById('char-create-preview-canvas');
        this.charPreviewCtx = this.charPreviewCanvas ? this.charPreviewCanvas.getContext('2d') : null;
        this.charCreateTraitsEl = document.getElementById('char-create-traits');
        this.heroNameInput = document.getElementById('hero-name-input');
        this.btnRandomName = document.getElementById('btn-random-name');
        this.btnRandomAppearance = document.getElementById('btn-random-appearance');
        this.btnStartGame = document.getElementById('btn-start-game');

        this.levelUpModal = document.getElementById('level-up-modal');
        this.levelUpTitle = document.getElementById('level-up-title');
        this.levelUpQueueBadge = document.getElementById('level-up-queue-badge');
        this.levelUpSubtitle = document.getElementById('level-up-subtitle');
        this.levelUpStatsGrid = document.getElementById('level-up-stats-grid');

        this.deathModal = document.getElementById('death-modal');
        this.deathMessage = document.getElementById('death-message');
        this.btnNewCharDeath = document.getElementById('btn-new-char-death');

        this.worldMapModal = document.getElementById('world-map-modal');
        this.worldMapCanvas = document.getElementById('world-map-canvas');
        this.worldMapCtx = this.worldMapCanvas ? this.worldMapCanvas.getContext('2d') : null;
        this.worldMapShrineSummary = document.getElementById('world-map-shrine-summary');
        this.worldMapFastTravelBar = document.getElementById('world-map-fast-travel-bar');
        this.btnCloseWorldMap = document.getElementById('btn-close-world-map');

        this.townModal = document.getElementById('town-modal');
        this.townModalTitle = document.getElementById('town-modal-title');
        this.townModalSubtitle = document.getElementById('town-modal-subtitle');
        this.townPlayerGoldEl = document.getElementById('town-player-gold');
        this.townChaDiscountNoteEl = document.getElementById('town-cha-discount-note');
        this.btnTownReroll = document.getElementById('btn-town-reroll');
        this.townRerollsLeftEl = document.getElementById('town-rerolls-left');
        this.townFastTravelBar = document.getElementById('town-fast-travel-bar');
        this.townRerollSummaryBanner = document.getElementById('town-reroll-summary-banner');
        this.townTabsBar = document.getElementById('town-tabs-bar');
        this.btnTownTabDummy = document.getElementById('btn-town-tab-dummy');
        this.townTabContent = document.getElementById('town-tab-content');
        this.btnCloseTown = document.getElementById('btn-close-town');

        this.specialEventModal = document.getElementById('special-event-modal');
        this.specialEventTitle = document.getElementById('special-event-title');
        this.specialEventDesc = document.getElementById('special-event-desc');
        this.specialEventOptions = document.getElementById('special-event-options');

        this.inventoryModal = document.getElementById('inventory-modal');
        this.inventoryModalTitle = document.getElementById('inventory-modal-title');
        this.inventoryModalSummary = document.getElementById('inventory-modal-summary');
        this.inventorySlotTabs = document.getElementById('inventory-slot-tabs');
        this.inventoryPaperdollPane = document.getElementById('inventory-paperdoll-pane');
        this.inventorySlotItemsPane = document.getElementById('inventory-slot-items-pane');
        this.btnCloseInventory = document.getElementById('btn-close-inventory');

        this.helpGuideModal = document.getElementById('help-guide-modal');
        this.helpGuideTabs = document.getElementById('help-guide-tabs');
        this.helpGuideBody = document.getElementById('help-guide-body');
        this.btnCloseHelpGuide = document.getElementById('btn-close-help-guide');

        // Hover Info Box & Admin Panel
        this.hoverInfoBox = document.getElementById('hover-info-box');
        this.adminContent = document.getElementById('admin-panel-content');
    }

    bindEvents() {
        if (this.btnContinueSave) {
            this.btnContinueSave.addEventListener('click', () => this.continueFromSavedGame());
        }
        if (this.btnNewGameWipe) {
            this.btnNewGameWipe.addEventListener('click', () => this.startCompletelyFreshNewGame());
        }
        if (typeof window !== 'undefined') {
            window.addEventListener('beforeunload', () => this.saveGameState());
            document.addEventListener('visibilitychange', () => {
                if (document.hidden) this.saveGameState();
            });
        }
        if (this.btnStartGame) {
            this.btnStartGame.addEventListener('click', () => this.confirmCharacterCreation());
        }
        if (this.btnRandomName) {
            this.btnRandomName.addEventListener('click', () => this.randomizeCharacterName());
        }
        if (this.btnRandomAppearance) {
            this.btnRandomAppearance.addEventListener('click', () => this.randomizeCharacterAppearance());
        }
        if (this.heroNameInput) {
            this.heroNameInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.confirmCharacterCreation();
                }
            });
        }
        if (this.unspentBanner) {
            this.unspentBanner.addEventListener('click', () => this.openLevelUpModal());
        }
        if (this.btnNewCharDeath) {
            this.btnNewCharDeath.addEventListener('click', () => {
                if (this.deathModal) this.deathModal.classList.remove('active');
                this.openCharacterCreationModal(true);
            });
        }
        if (this.btnUsePotion) {
            this.btnUsePotion.addEventListener('click', () => this.drinkHealingPotion());
        }
        if (this.btnSellLesserPotionsHud) {
            this.btnSellLesserPotionsHud.addEventListener('click', () => this.sellLesserPotionsAction());
        }
        this.syncAudioControlsUI();
        if (this.btnSoundToggle) {
            this.btnSoundToggle.addEventListener('click', () => {
                if (window.soundManager) {
                    window.soundManager.toggle();
                    this.syncAudioControlsUI();
                    if (!window.soundManager.muted) window.soundManager.playClick();
                }
            });
        }
        if (this.soundVolumeSlider) {
            this.soundVolumeSlider.addEventListener('input', (e) => {
                const pct = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                if (window.soundManager && typeof window.soundManager.setVolume === 'function') {
                    window.soundManager.setVolume(pct / 100);
                }
                this.syncAudioControlsUI();
            });
        }
        if (this.btnFullscreenToggle) {
            this.btnFullscreenToggle.addEventListener('click', () => this.toggleFullscreenMode());
        }
        if (typeof document !== 'undefined') {
            document.addEventListener('fullscreenchange', () => this.syncFullscreenButtonUI());
            this.syncFullscreenButtonUI();
        }
        if (this.btnWorldMap) {
            this.btnWorldMap.addEventListener('click', () => this.toggleWorldMapModal(true));
        }
        if (this.btnCloseWorldMap) {
            this.btnCloseWorldMap.addEventListener('click', () => this.toggleWorldMapModal(false));
        }
        if (this.btnOpenTown) {
            this.btnOpenTown.addEventListener('click', () => {
                const tile = this.gameMap.getTile(this.player.x, this.player.y);
                if (tile && tile.type === TILE_TYPES.TOWN) {
                    this.openTownModal(tile.biome);
                }
            });
        }
        if (this.btnToggleFlight) {
            this.btnToggleFlight.addEventListener('click', () => this.togglePlayerFlight());
        }

        // Mobile Hero HUD Slide-Over Drawer
        if (this.btnMobileOpenHud) {
            this.btnMobileOpenHud.addEventListener('click', () => this.toggleMobileHudDrawer(true));
        }
        if (this.btnMobileCloseHud) {
            this.btnMobileCloseHud.addEventListener('click', () => this.toggleMobileHudDrawer(false));
        }
        if (this.mobileHudBackdrop) {
            this.mobileHudBackdrop.addEventListener('click', () => this.toggleMobileHudDrawer(false));
        }

        // Bottom Controls Panel Action Buttons (Full Click / Touch Playability)
        if (this.btnCtrlInv) {
            this.btnCtrlInv.addEventListener('click', () => {
                if (this.isPlayerDead) return;
                const isInvOpen = this.inventoryModal && this.inventoryModal.classList.contains('active');
                if (isInvOpen) this.closeInventoryModal();
                else this.openInventoryModal(this.activeInventorySlotTab || 'mainHand');
            });
        }
        if (this.btnCtrlMap) {
            this.btnCtrlMap.addEventListener('click', () => {
                const isOpen = this.worldMapModal && this.worldMapModal.classList.contains('active');
                this.toggleWorldMapModal(!isOpen);
            });
        }
        if (this.btnCtrlPotion) {
            this.btnCtrlPotion.addEventListener('click', () => this.drinkHealingPotion());
        }
        if (this.btnCtrlStats) {
            this.btnCtrlStats.addEventListener('click', () => {
                if (this.player && this.player.unspentStatPoints > 0) {
                    this.openLevelUpModal();
                }
            });
        }
        if (this.btnCtrlTown) {
            this.btnCtrlTown.addEventListener('click', () => {
                if (!this.player || this.player.isFlying) return;
                const tile = this.gameMap.getTile(this.player.x, this.player.y);
                if (tile && tile.type === TILE_TYPES.TOWN) {
                    this.openTownModal(tile.biome);
                }
            });
        }
        if (this.btnCtrlGuide) {
            this.btnCtrlGuide.addEventListener('click', () => {
                this.openHelpGuideModal(this.activeHelpGuideTab || 'overview');
            });
        }
        if (this.btnCtrlFly) {
            this.btnCtrlFly.addEventListener('click', () => this.togglePlayerFlight());
        }
        if (this.btnTrueEndingNewGame) {
            this.btnTrueEndingNewGame.addEventListener('click', () => {
                this.startCompletelyFreshNewGame();
            });
        }
        if (this.btnCloseTown) {
            this.btnCloseTown.addEventListener('click', () => {
                if (this.townModal) this.townModal.classList.remove('active');
            });
        }
        if (this.btnOpenInventoryModal) {
            this.btnOpenInventoryModal.addEventListener('click', () => {
                this.openInventoryModal(this.activeInventorySlotTab || 'mainHand');
            });
        }
        if (this.btnResetAvgDpt) {
            this.btnResetAvgDpt.addEventListener('click', (e) => {
                e.stopPropagation();
                if (this.player && typeof this.player.resetDptTracker === 'function') {
                    this.player.resetDptTracker();
                }
                if (window.soundManager) window.soundManager.playClick();
                this.hideHoverBox();
                this.updateUI();
                this.saveGameState(true);
            });
        }
        if (this.btnCloseInventory) {
            this.btnCloseInventory.addEventListener('click', () => {
                this.closeInventoryModal();
            });
        }
        if (this.btnOpenHelpGuide) {
            this.btnOpenHelpGuide.addEventListener('click', () => {
                this.openHelpGuideModal(this.activeHelpGuideTab || 'overview');
            });
        }
        if (this.btnCloseHelpGuide) {
            this.btnCloseHelpGuide.addEventListener('click', () => {
                this.closeHelpGuideModal();
            });
        }
        if (this.helpGuideTabs) {
            this.helpGuideTabs.querySelectorAll('[data-guide-tab]').forEach(btn => {
                btn.addEventListener('click', () => {
                    this.activeHelpGuideTab = btn.getAttribute('data-guide-tab') || 'overview';
                    this.renderHelpGuideContent();
                });
            });
        }
        if (this.btnTownReroll) {
            this.btnTownReroll.addEventListener('click', () => this.handleTownShopReroll());
        }

        // Town Tab Buttons
        document.querySelectorAll('.town-tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const tab = btn.getAttribute('data-town-tab');
                this.switchTownTab(tab);
            });
        });

        // Keyboard Movement & Shortcuts
        window.addEventListener('keydown', (e) => {
            const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
            if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

            // Combat Hotkeys: F = Flee during active combat, E = Continue after combat, H = Full Heal Dummy, R = Reset Dummy
            if (this.combatEngine) {
                if ((e.key === 'h' || e.key === 'H') && this.combatEngine.isCombatActive && this.combatEngine.isDummyCombat) {
                    e.preventDefault();
                    this.combatEngine.fullHealDummyPlayer();
                    return;
                }
                if ((e.key === 'r' || e.key === 'R') && this.combatEngine.isCombatActive && this.combatEngine.isDummyCombat) {
                    e.preventDefault();
                    this.combatEngine.resetDummyCombat();
                    return;
                }
                if ((e.key === 'f' || e.key === 'F') && this.combatEngine.isCombatActive) {
                    e.preventDefault();
                    this.combatEngine.handleFlee();
                    return;
                }
                if ((e.key === '1' || e.key === '2' || e.key === '4') && this.combatEngine.isCombatActive) {
                    e.preventDefault();
                    this.combatEngine.setSpeedMultiplier(Number(e.key));
                    return;
                }
                if ((e.key === 'e' || e.key === 'E') && this.combatEngine.combatFinished && (!this.combatEngine.modal || this.combatEngine.modal.classList.contains('active'))) {
                    e.preventDefault();
                    if (this.combatEngine.btnFinish && typeof this.combatEngine.btnFinish.click === 'function') {
                        this.combatEngine.btnFinish.click();
                    } else {
                        this.combatEngine.closeCombat(this.combatEngine.mob);
                    }
                    return;
                }
            }

            if (e.key === 'm' || e.key === 'M') {
                e.preventDefault();
                const isOpen = this.worldMapModal && this.worldMapModal.classList.contains('active');
                this.toggleWorldMapModal(!isOpen);
                return;
            }
            if (e.key === 'i' || e.key === 'I') {
                e.preventDefault();
                const isInvOpen = this.inventoryModal && this.inventoryModal.classList.contains('active');
                if (isInvOpen) this.closeInventoryModal();
                else this.openInventoryModal(this.activeInventorySlotTab || 'mainHand');
                return;
            }
            if ((e.key === 'f' || e.key === 'F') && !this.isAnyModalOpen() && this.player && this.player.canFly) {
                e.preventDefault();
                this.togglePlayerFlight();
                return;
            }
            if (e.key === 'Escape') {
                this.toggleMobileHudDrawer(false);
                if (this.helpGuideModal && this.helpGuideModal.classList.contains('active')) {
                    this.closeHelpGuideModal();
                }
                if (this.inventoryModal && this.inventoryModal.classList.contains('active')) {
                    this.closeInventoryModal();
                }
                if (this.worldMapModal && this.worldMapModal.classList.contains('active')) {
                    this.toggleWorldMapModal(false);
                }
                if (this.townModal && this.townModal.classList.contains('active')) {
                    this.townModal.classList.remove('active');
                }
                return;
            }

            const dir = this.keyToDir(e.key);
            if (!dir) return;
            e.preventDefault();
            if (e.repeat) return;

            const exists = this.heldDirections.some(d => d.dx === dir.dx && d.dy === dir.dy);
            if (!exists) {
                this.heldDirections.unshift(dir);
            }

            if (this.isAnyModalOpen()) return;
            if (this.player && this.player.canFly && this.player.isFlying) return; // Continuous flight handled in render loop!
            const now = performance.now();
            if (now >= this.nextStepAllowedTime) {
                this.nextStepAllowedTime = now + this.minTapCooldownMs;
                this.nextHoldStepTime = now + this.initialHoldDelayMs;
                this.tryMovePlayer(dir.dx, dir.dy);
            }
        });

        window.addEventListener('keyup', (e) => {
            const dir = this.keyToDir(e.key);
            if (!dir) return;
            this.heldDirections = this.heldDirections.filter(d => !(d.dx === dir.dx && d.dy === dir.dy));
        });

        window.addEventListener('blur', () => {
            this.heldDirections = [];
        });

        const bindDpad = (id, dx, dy) => {
            const btn = document.getElementById(id);
            if (!btn) return;
            const releaseDir = () => {
                btn.classList.remove('is-pressed');
                this.heldDirections = this.heldDirections.filter(d => !(d.dx === dx && d.dy === dy));
            };
            btn.addEventListener('pointerdown', (e) => {
                if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
                e.preventDefault();
                btn._lastPointerDownTs = performance.now();
                btn.classList.add('is-pressed');
                if (btn.setPointerCapture && e.pointerId !== undefined) {
                    try { btn.setPointerCapture(e.pointerId); } catch (_) {}
                }
                const exists = this.heldDirections.some(d => d.dx === dx && d.dy === dy);
                if (!exists) {
                    this.heldDirections.unshift({ dx, dy });
                }
                if (this.isAnyModalOpen()) return;
                if (this.player && this.player.canFly && this.player.isFlying) return;
                const now = performance.now();
                if (now >= this.nextStepAllowedTime) {
                    this.nextStepAllowedTime = now + this.minTapCooldownMs;
                    this.nextHoldStepTime = now + this.initialHoldDelayMs;
                    this.tryMovePlayer(dx, dy);
                }
            });
            btn.addEventListener('pointerup', releaseDir);
            btn.addEventListener('pointercancel', releaseDir);
            btn.addEventListener('lostpointercapture', releaseDir);
            btn.addEventListener('contextmenu', (e) => e.preventDefault());
            // Fallback for programmatic .click() or keyboard Enter/Space activation
            btn.addEventListener('click', () => {
                const now = performance.now();
                if (btn._lastPointerDownTs && (now - btn._lastPointerDownTs) < 400) return;
                if (this.isAnyModalOpen()) return;
                if (now < this.nextStepAllowedTime) return;
                this.nextStepAllowedTime = now + this.minTapCooldownMs;
                this.tryMovePlayer(dx, dy);
            });
        };
        bindDpad('btn-up', 0, -1);
        bindDpad('btn-down', 0, 1);
        bindDpad('btn-left', -1, 0);
        bindDpad('btn-right', 1, 0);
    }

    randomizeCharacterName() {
        if (!this.heroNameInput) return;
        const current = this.heroNameInput.value.trim();
        const candidates = RANDOM_HERO_NAMES.filter(n => n !== current);
        const pick = candidates[Math.floor(Math.random() * candidates.length)] || 'Wanderer';
        this.heroNameInput.value = pick;
        if (window.soundManager) window.soundManager.playClick();
    }

    randomizeCharacterAppearance() {
        if (typeof HeroAppearance === 'undefined') return;
        this.pendingHeroAppearance = HeroAppearance.randomize(Math.random, this.pendingHeroAppearance);
        this.renderCharacterCreationPreview();
        if (window.soundManager) window.soundManager.playClick();
    }

    renderCharacterCreationPreview() {
        if (!this.pendingHeroAppearance && typeof HeroAppearance !== 'undefined') {
            this.pendingHeroAppearance = HeroAppearance.randomize();
        }
        const app = this.pendingHeroAppearance;
        if (this.charPreviewCtx && typeof HeroBattlerRenderer !== 'undefined') {
            const w = this.charPreviewCanvas ? this.charPreviewCanvas.width : 144;
            const h = this.charPreviewCanvas ? this.charPreviewCanvas.height : 128;
            this.charPreviewCtx.clearRect(0, 0, w, h);
            HeroBattlerRenderer.drawHero(this.charPreviewCtx, { appearance: app, gear: {}, canFly: false }, w, h, this.animTick || 0);
        }
        if (this.charCreateTraitsEl && app && typeof HeroAppearance !== 'undefined') {
            const pal = HeroAppearance.resolvePalette(app);
            const hairText = pal.hairStyle === 'bald' ? pal.hairStyleLabel : `${pal.hairColorLabel} ${pal.hairStyleLabel}`;
            const hairSwatch = pal.hairStyle === 'bald' ? pal.skin : pal.hair;
            this.charCreateTraitsEl.innerHTML = `
                <div class="char-trait-pill" title="Pants Color: ${pal.bottomColorLabel}">
                    <span class="char-trait-swatch" style="background:${pal.bottom};"></span>
                    <span class="trait-val">${pal.bottomColorLabel} Pants</span>
                </div>
                <div class="char-trait-pill" title="Hair: ${hairText}">
                    <span class="char-trait-swatch" style="background:${hairSwatch};"></span>
                    <span class="trait-val">${hairText}</span>
                </div>
                <div class="char-trait-pill" title="Skin Tone: ${pal.skinLabel}">
                    <span class="char-trait-swatch" style="background:${pal.skin};"></span>
                    <span class="trait-val">${pal.skinLabel}</span>
                </div>
                <div class="char-trait-pill" title="Shirt: ${pal.shirtLabel}">
                    <span class="char-trait-swatch" style="background:${pal.shirt};"></span>
                    <span class="trait-val">${pal.shirtLabel} Shirt</span>
                </div>
                <div class="char-trait-pill" title="Shoes: ${pal.shoeLabel}">
                    <span class="char-trait-swatch" style="background:${pal.shoe};"></span>
                    <span class="trait-val">${pal.shoeLabel}</span>
                </div>
                <div class="char-trait-pill" title="Belt Buckle: ${pal.buckleColorLabel} ${pal.buckleStyleLabel}">
                    <span class="char-trait-swatch" style="background:${pal.buckle};"></span>
                    <span class="trait-val">${pal.buckleColorLabel} ${pal.buckleStyleLabel}</span>
                </div>
            `;
        }
    }

    renderHudHeroAvatar(force = false) {
        if (!this.player || typeof HeroBattlerRenderer === 'undefined') return;
        const p = this.player;
        const gearSlots = ['head', 'chest', 'legs', 'feet', 'back', 'neck', 'ring', 'mainHand', 'offHand'];
        const gearSig = p.gear
            ? gearSlots.map(k => {
                const it = p.gear[k];
                if (!it) return '';
                const tid = it.templateId || it.catalogId || it.id || '';
                const enh = Array.isArray(it.enhancements) ? it.enhancements.join(',') : '';
                return `${tid}:${it.region || ''}:${it.tier || 1}:${it.isGoodmanKnife ? 1 : 0}:${enh}`;
            }).join('|')
            : '';
        const appSig = p.appearance ? JSON.stringify(p.appearance) : '';
        const sig = `${appSig}__${gearSig}__${p.canFly ? 1 : 0}`;
        if (!force && this._lastHudAvatarSig === sig) return;
        this._lastHudAvatarSig = sig;
        if (this.hudHeroAvatarCtx) {
            const w = this.hudHeroAvatarCanvas ? this.hudHeroAvatarCanvas.width : 44;
            const h = this.hudHeroAvatarCanvas ? this.hudHeroAvatarCanvas.height : 44;
            HeroBattlerRenderer.drawPortrait(this.hudHeroAvatarCtx, p, w, h);
        }
        if (this.mobileHeroAvatarCtx) {
            const mw = this.mobileHeroAvatarCanvas ? this.mobileHeroAvatarCanvas.width : 32;
            const mh = this.mobileHeroAvatarCanvas ? this.mobileHeroAvatarCanvas.height : 32;
            HeroBattlerRenderer.drawPortrait(this.mobileHeroAvatarCtx, p, mw, mh);
        }
    }

    toggleMobileHudDrawer(open) {
        if (!this.hudPanel) return;
        const shouldOpen = !!open;
        this.hudPanel.classList.toggle('mobile-drawer-open', shouldOpen);
        if (this.mobileHudBackdrop) {
            this.mobileHudBackdrop.classList.toggle('active', shouldOpen);
        }
        if (shouldOpen) {
            this.heldDirections = [];
            this.hideHoverBox();
        }
    }

    buildFallenHeroRecord(corpseEntry, killer, hadGoodmanKnife) {
        const p = this.player;
        const cx = corpseEntry ? corpseEntry.x : p.x;
        const cy = corpseEntry ? corpseEntry.y : p.y;
        const deathBiome = (this.gameMap && typeof this.gameMap.getBiome === 'function')
            ? this.gameMap.getBiome(cx, cy)
            : 'Plains';
        return {
            id: `fallen_${Date.now()}_${this.runState.deathCount}`,
            name: p.name,
            level: p.level,
            totalExp: round1(p.totalExp),
            appearance: (typeof HeroAppearance !== 'undefined') ? HeroAppearance.clone(p.appearance) : null,
            gearVisual: typeof p.getVisualGearSnapshot === 'function' ? p.getVisualGearSnapshot() : {},
            canFly: !!p.canFly,
            imbuedElement: p.imbuedElement || null,
            causeOfDeath: killer ? killer.name : 'Djinn Wish for Death',
            killerId: killer ? (killer.id || null) : 'djinn_wish_death',
            biome: deathBiome,
            hadGoodmanKnife: !!hadGoodmanKnife,
            x: cx,
            y: cy,
            diedAt: Date.now()
        };
    }

    keyToDir(key) {
        switch (key) {
            case 'ArrowUp':
            case 'w':
            case 'W':
                return { dx: 0, dy: -1 };
            case 'ArrowDown':
            case 's':
            case 'S':
                return { dx: 0, dy: 1 };
            case 'ArrowLeft':
            case 'a':
            case 'A':
                return { dx: -1, dy: 0 };
            case 'ArrowRight':
            case 'd':
            case 'D':
                return { dx: 1, dy: 0 };
            default:
                return null;
        }
    }

    isAnyModalOpen() {
        return !!(
            this.combatEngine.isCombatActive ||
            (this.combatEngine.modal && this.combatEngine.modal.classList.contains('active')) ||
            (this.saveResumeModal && this.saveResumeModal.classList.contains('active')) ||
            (this.charCreateModal && this.charCreateModal.classList.contains('active')) ||
            (this.levelUpModal && this.levelUpModal.classList.contains('active')) ||
            (this.deathModal && this.deathModal.classList.contains('active')) ||
            (this.worldMapModal && this.worldMapModal.classList.contains('active')) ||
            (this.townModal && this.townModal.classList.contains('active')) ||
            (this.specialEventModal && this.specialEventModal.classList.contains('active')) ||
            (this.inventoryModal && this.inventoryModal.classList.contains('active')) ||
            (this.helpGuideModal && this.helpGuideModal.classList.contains('active')) ||
            (this.lairEntryModal && this.lairEntryModal.classList.contains('active')) ||
            (this.trueEndingModal && this.trueEndingModal.classList.contains('active'))
        );
    }

    renderWorldMapShrineSummary() {
        if (!this.worldMapShrineSummary) return;
        if (this.player) {
            this.gameMap.revealShrinesInViewport(this.player.x, this.player.y);
        }
        const pills = BIOME_ORDER.map(biome => {
            const c = this.gameMap.getRegionShrineCounts(biome);
            if (c.revealed) {
                return `<span class="map-shrine-pill revealed">💎 <strong>${biome}:</strong> ${c.claimed}/${c.total} Claimed (${c.unclaimed} Unclaimed)</span>`;
            }
            if (c.discovered > 0) {
                return `<span class="map-shrine-pill revealed">💎 <strong>${biome}:</strong> ${c.discovered} Found (${c.claimed} Claimed, ${c.discoveredUnclaimed} Unclaimed)</span>`;
            }
            return `<span class="map-shrine-pill locked">🔒 <strong>${biome}:</strong> Slay Boss to Reveal All</span>`;
        });
        const corpseLocs = typeof this.gameMap.getActiveCorpseLocations === 'function'
            ? this.gameMap.getActiveCorpseLocations()
            : [];
        if (corpseLocs.length > 0) {
            const locStr = corpseLocs.map(l => `(${l.x}, ${l.y})${l.count > 1 ? ` ×${l.count}` : ''}`).join(', ');
            pills.push(`<span class="map-shrine-pill corpse">🪦 <strong>Fallen Body:</strong> ${locStr}</span>`);
        }
        this.worldMapShrineSummary.innerHTML = pills.join('');
    }

    syncAudioControlsUI() {
        const sm = (typeof window !== 'undefined' && window.soundManager) ? window.soundManager : null;
        const muted = sm ? !!sm.muted : false;
        const vol = sm && typeof sm.volume === 'number' ? sm.volume : 0.8;
        if (this.btnSoundToggle) {
            this.btnSoundToggle.textContent = (muted || vol <= 0) ? '🔇' : (vol <= 0.45 ? '🔉' : '🔊');
            this.btnSoundToggle.title = muted ? 'Unmute Sound' : `Mute Sound (${Math.round(vol * 100)}%)`;
        }
        if (this.soundVolumeSlider) {
            this.soundVolumeSlider.value = String(muted ? 0 : Math.round(vol * 100));
        }
    }

    syncFullscreenButtonUI() {
        if (!this.btnFullscreenToggle || typeof document === 'undefined') return;
        const isFs = !!document.fullscreenElement;
        this.btnFullscreenToggle.textContent = isFs ? '🗗' : '⛶';
        this.btnFullscreenToggle.title = isFs ? 'Exit Fullscreen' : 'Enter Fullscreen';
        this.btnFullscreenToggle.classList.toggle('active', isFs);
    }

    toggleFullscreenMode() {
        if (typeof document === 'undefined') return;
        try {
            if (!document.fullscreenElement) {
                const root = document.documentElement;
                if (root && typeof root.requestFullscreen === 'function') {
                    root.requestFullscreen().catch(() => {});
                }
            } else if (typeof document.exitFullscreen === 'function') {
                document.exitFullscreen().catch(() => {});
            }
        } catch (e) {}
    }

    getVisitedTownBiomes() {
        if (!this.player || !this.player.visitedTownBiomes) return [];
        return REGION_ORDER.filter(b => !!this.player.visitedTownBiomes[b]);
    }

    fastTravelToTown(targetBiome, openTownAfter = true) {
        if (!this.player || this.isPlayerDead) return false;
        if (this.combatEngine && this.combatEngine.isCombatActive) return false;
        if (!this.player.visitedTownBiomes || !this.player.visitedTownBiomes[targetBiome]) return false;
        const townInfo = this.gameMap && this.gameMap.towns ? this.gameMap.towns[targetBiome] : null;
        if (!townInfo) return false;

        this.heldDirections = [];
        if (this.player.isFlying) {
            this.player.isFlying = false;
        }
        this.player.x = townInfo.x;
        this.player.y = townInfo.y;
        this.player.flyX = townInfo.x;
        this.player.flyY = townInfo.y;
        this.gameMap.revealShrinesInViewport(this.player.x, this.player.y);

        if (this.worldMapModal && this.worldMapModal.classList.contains('active')) {
            this.worldMapModal.classList.remove('active');
        }
        if (window.soundManager) window.soundManager.playClick();
        this.addWorldLog(`🧭 Fast-traveled to ${townInfo.name} (${targetBiome} Town)!`);

        if (openTownAfter) {
            this.openTownModal(targetBiome);
        } else {
            this.updateUI();
        }
        this.saveGameState();
        return true;
    }

    renderFastTravelBar(containerEl, excludeBiome = null, openTownAfter = true) {
        if (!containerEl) return;
        const visited = this.getVisitedTownBiomes();
        const destinations = visited.filter(b => b !== excludeBiome);
        if (destinations.length === 0) {
            containerEl.style.display = 'none';
            containerEl.innerHTML = '';
            return;
        }
        const btnsHtml = destinations.map(b => {
            const tInfo = this.gameMap && this.gameMap.towns && this.gameMap.towns[b];
            const tName = tInfo ? tInfo.name : `${b} Town`;
            return `<button type="button" class="fast-travel-btn" data-ft-biome="${b}" title="Fast travel directly to ${tName} (${b})">🏘️ ${tName} <small>(${b})</small></button>`;
        }).join('');
        containerEl.innerHTML = `<span class="fast-travel-label">🧭 Fast Travel:</span><div class="fast-travel-btns">${btnsHtml}</div>`;
        containerEl.style.display = 'flex';
        containerEl.querySelectorAll('[data-ft-biome]').forEach(btn => {
            btn.addEventListener('click', () => {
                const dest = btn.getAttribute('data-ft-biome');
                this.fastTravelToTown(dest, openTownAfter);
            });
        });
    }

    toggleWorldMapModal(show) {
        if (!this.worldMapModal) return;
        if (show) {
            this.toggleMobileHudDrawer(false);
            this.heldDirections = [];
            this.renderWorldMapShrineSummary();
            this.renderFastTravelBar(this.worldMapFastTravelBar, null, true);
            if (this.worldMapCtx) {
                this.gameMap.renderWorldOverview(this.worldMapCtx, 555, 555, this.player);
            }
            this.worldMapModal.classList.add('active');
        } else {
            this.worldMapModal.classList.remove('active');
        }
    }

    openCharacterCreationModal(resetRun = false) {
        if (resetRun) {
            // Reset bosses, re-randomize Shrines [10, 15] per biome, and reroll town shops
            BIOME_ORDER.forEach(b => this.gameMap.setBossDefeated(b, false));
            this.gameMap.regenerateShrines();
            this.regenerateAllTownShops();
            this.runState.townVisitedAfterPlainsBoss = false;
            this.lastGoodmanDialogue = null;

            this.player = new Player(this.gameMap.playerSpawn.x, this.gameMap.playerSpawn.y, 'Wanderer');
            this.gameMap.revealShrinesInViewport(this.player.x, this.player.y);
            this.stepsSinceLastCombat = 0;
            this.isPlayerDead = false;
            this.awaitingNewHeroAfterDeath = true;
            this.updateUI();
            this.syncAdminPanel();
            this.saveGameState();
        }
        // Roll a fresh randomized appearance for every new hero entering the creation modal
        if (typeof HeroAppearance !== 'undefined') {
            this.pendingHeroAppearance = HeroAppearance.randomize(Math.random, this.pendingHeroAppearance);
        }
        this.renderCharacterCreationPreview();
        if (this.charCreateModal) {
            this.charCreateModal.classList.add('active');
            if (this.heroNameInput) {
                this.heroNameInput.value = 'Wanderer';
                setTimeout(() => {
                    this.heroNameInput.focus();
                    this.heroNameInput.select();
                }, 50);
            }
        }
    }

    confirmCharacterCreation() {
        let name = this.heroNameInput ? this.heroNameInput.value.trim() : '';
        if (!name) name = 'Wanderer';

        // Re-randomize Shrines for the new character
        this.gameMap.regenerateShrines();
        this.regenerateAllTownShops();
        this.lastGoodmanDialogue = null;

        const chosenAppearance = (typeof HeroAppearance !== 'undefined')
            ? HeroAppearance.normalize(this.pendingHeroAppearance)
            : null;
        this.player = new Player(this.gameMap.playerSpawn.x, this.gameMap.playerSpawn.y, name, chosenAppearance);
        this.gameMap.revealShrinesInViewport(this.player.x, this.player.y);
        this.stepsSinceLastCombat = 0;
        this.isPlayerDead = false;
        this.awaitingNewHeroAfterDeath = false;
        this.autoSaveReady = true;

        if (this.charCreateModal) {
            this.charCreateModal.classList.remove('active');
        }
        if (window.soundManager) {
            window.soundManager.init();
            window.soundManager.playClick();
        }

        this.worldLogMessages = [];
        this.activeEncounterLogEntry = null;
        this.addWorldLog(
            `🌿 ${this.player.name} begins 2 tiles South of Oakhaven at (${this.player.x}, ${this.player.y}). Head North to Town!`
        );
        // Automatically open the Game Guide the first time a player creates a hero
        if (!this.runState.hasSeenHelpGuide) {
            this.runState.hasSeenHelpGuide = true;
            this.openHelpGuideModal('overview');
        }
        this.updateUI();
        this.syncAdminPanel();
        this.saveGameState();
    }

    // =========================================================================
    // 5-MESSAGE WORLD LOG FEED
    // =========================================================================
    addWorldLog(text) {
        const entry = { text };
        this.worldLogMessages.push(entry);
        while (this.worldLogMessages.length > this.maxWorldLogs) {
            this.worldLogMessages.shift();
        }
        this.renderWorldLog();
        return entry;
    }

    setStatusBanner(msg) {
        this.addWorldLog(msg);
    }

    renderWorldLog() {
        if (!this.statusBanner) return;
        this.statusBanner.innerHTML = this.worldLogMessages
            .map((item, idx) => {
                const isLatest = idx === this.worldLogMessages.length - 1;
                return `<div class="world-log-line ${isLatest ? 'latest' : ''}">${item.text}</div>`;
            })
            .join('');
        this.statusBanner.scrollTop = this.statusBanner.scrollHeight;
    }

    getMobArticlePrefix(mob) {
        if (!mob) return 'An enemy';
        if (mob.isBoss) return `The ${mob.name}`;
        const first = (mob.name || 'E')[0].toLowerCase();
        const article = ['a', 'e', 'i', 'o', 'u'].includes(first) ? 'An' : 'A';
        return `${article} ${mob.name}`;
    }

    startEncounterWithMob(mob) {
        this.toggleMobileHudDrawer(false);
        this.heldDirections = [];
        this.hideHoverBox();
        if (this.townModal && this.townModal.classList.contains('active')) {
            this.townModal.classList.remove('active');
        }
        if (this.worldMapModal && this.worldMapModal.classList.contains('active')) {
            this.worldMapModal.classList.remove('active');
        }
        if (this.player && this.gameMap && typeof this.gameMap.getTile === 'function') {
            const curTile = this.gameMap.getTile(this.player.x, this.player.y);
            if (curTile && curTile.type === TILE_TYPES.GROUND) {
                const st = typeof this.gameMap.getTileShadeTier === 'function'
                    ? this.gameMap.getTileShadeTier(this.player.x, this.player.y)
                    : curTile.shadeTier;
                if (st === SHADE_TIERS.MEDIUM || st === SHADE_TIERS.DARK) {
                    this.runState.foughtInDarkerShade = true;
                }
            }
        }
        const prefix = this.getMobArticlePrefix(mob);
        const icon = mob.isBoss ? '👑' : (mob.isSpecial ? '✨' : '⚔️');
        this.activeEncounterLogEntry = this.addWorldLog(`${icon} ${prefix} appeared!`);
        this.combatEngine.startCombat(this.player, mob);
    }

    handleMobSlain(mob, goldReward, effExp, expResult) {
        if (mob && mob.id === 'witch') {
            this.runState.witchesKilled = (this.runState.witchesKilled || 0) + 1;
        }
        const prefix = this.getMobArticlePrefix(mob);
        const icon = mob.isBoss ? '👑' : (mob.isSpecial ? '✨' : '⚔️');
        let extraNote = '';
        if (mob.id === 'pixie') {
            const pb = expResult && expResult.pixieBlessing;
            if (pb && pb.grantedPotion) {
                extraNote = ` (Pixie granted +1 ${pb.potionName}!)`;
            } else if (pb && pb.shieldCount > 0) {
                extraNote = ` (Full HP & +${fmt1(pb.totalShield)} Life Shield!)`;
            } else {
                extraNote = ' (Full HP restored!)';
            }
        } else if (mob.id === 'elemental') {
            extraNote = ` (Imbued with ${this.player.imbuedElement}!)`;
        }

        const expandedMsg = `${icon} ${prefix} appeared, you killed it and looted ${goldReward} gold, and gained ${fmt1(effExp)} exp.${extraNote}`;

        if (this.activeEncounterLogEntry && this.worldLogMessages.includes(this.activeEncounterLogEntry)) {
            this.activeEncounterLogEntry.text = expandedMsg;
            this.renderWorldLog();
        } else {
            this.addWorldLog(expandedMsg);
        }
        this.activeEncounterLogEntry = null;

        if (expResult && expResult.equipmentLevelUps && expResult.equipmentLevelUps.length > 0) {
            this.runState.everLeveledItem = true;
            for (const eqUp of expResult.equipmentLevelUps) {
                const upDesc = eqUp.upgrades.map(u => u.label).join(', ');
                this.addWorldLog(`⚒️ ${eqUp.item.name} reached Lv. ${eqUp.newLevel} (${upDesc})!`);
            }
        }
        if (this.player && (this.player.level || 1) >= 3) {
            this.runState.everReachedLv3 = true;
        }
    }

    performCorpseLootingAt(x, y) {
        const lootData = this.gameMap.lootCorpsesAt(x, y);
        if (!lootData) return null;

        const recoveredGold = this.player.calculateRecoveredCorpseGold(lootData.totalDeadGold || 0);
        if (recoveredGold > 0) {
            this.player.gold += recoveredGold;
        }

        const itemNames = [];
        if (lootData.items && lootData.items.length > 0) {
            for (const item of lootData.items) {
                itemNames.push(item.name);
                const mh = this.player.equipment.mainHand;
                const blockedBy2H = item.slot === 'offHand' && mh && mh.isTwoHanded && !(mh.subtype === 'bow' && item.subtype === 'arrows');
                if (!this.player.equipment[item.slot] && !blockedBy2H) {
                    this.player.equipItem(item);
                } else {
                    this.player.addItemToSlotInventory(item);
                }
            }
        }

        const summaryParts = [];
        if (itemNames.length > 0) summaryParts.push(itemNames.join(', '));
        if (recoveredGold > 0) summaryParts.push(`${recoveredGold} recovered gold`);

        if (summaryParts.length > 0) {
            this.addWorldLog(`🪦 Searched ${lootData.label} and looted: ${summaryParts.join(' + ')}!`);
        } else {
            this.addWorldLog(`🪦 Searched ${lootData.label}, but no equipment or gold remained.`);
        }
        this.updateUI();
        return { lootData, recoveredGold };
    }

    handlePlayerFlee(mob) {
        const prefix = this.getMobArticlePrefix(mob);
        const fledMsg = `🏃 ${prefix} appeared, and you fled the battle.`;
        if (this.activeEncounterLogEntry && this.worldLogMessages.includes(this.activeEncounterLogEntry)) {
            this.activeEncounterLogEntry.text = fledMsg;
            this.renderWorldLog();
        } else {
            this.addWorldLog(fledMsg);
        }
        this.activeEncounterLogEntry = null;
    }

    togglePlayerFlight() {
        const p = this.player;
        if (!p || !p.canFly || this.isAnyModalOpen()) return false;
        if (!p.isFlying) {
            p.isFlying = true;
            p.flyX = p.x;
            p.flyY = p.y;
            p.moveAnimStart = null;
            p.bumpAnimStart = null;
            if (window.soundManager) window.soundManager.playClick();
            this.addWorldLog('🪽 Spread your wings and soared into the sky! Move freely off the grid; press [F] to land.');
            this.updateMovementHUD(true);
            return true;
        } else {
            const spot = this.gameMap.findNearestWalkableTile(p.flyX, p.flyY);
            p.isFlying = false;
            p.x = spot.x;
            p.y = spot.y;
            p.visualX = spot.x;
            p.visualY = spot.y;
            p.flyX = spot.x;
            p.flyY = spot.y;
            if (window.soundManager) window.soundManager.playStep();
            this.addWorldLog(`🛬 Landed safely at (${spot.x}, ${spot.y}).`);
            this.updateMovementHUD(true);
            this.scheduleAutoSave(500);
            this.checkTileInteraction(spot.x, spot.y);
            return true;
        }
    }

    updateFlightMovement(dtSec) {
        const p = this.player;
        if (!p || !p.canFly || !p.isFlying) return;
        if (this.isAnyModalOpen() || this.heldDirections.length === 0) return;

        let vx = 0;
        let vy = 0;
        for (const d of this.heldDirections) {
            vx += d.dx;
            vy += d.dy;
        }
        if (vx === 0 && vy === 0) return;
        const mag = Math.hypot(vx, vy);
        vx /= mag;
        vy /= mag;

        const flightSpeedTilesPerSec = 13.5;
        p.flyX = Math.max(1, Math.min(this.gameMap.width - 2, p.flyX + vx * flightSpeedTilesPerSec * dtSec));
        p.flyY = Math.max(1, Math.min(this.gameMap.height - 2, p.flyY + vy * flightSpeedTilesPerSec * dtSec));
        p.x = Math.round(p.flyX);
        p.y = Math.round(p.flyY);
        this.gameMap.revealShrinesInViewport(p.x, p.y);
        this.updateMovementHUD();
    }

    processHeldMovement() {
        if (this.player && this.player.canFly && this.player.isFlying) return;
        if (this.heldDirections.length === 0) return;
        if (this.isAnyModalOpen()) return;

        const now = performance.now();
        if (now < this.nextHoldStepTime) return;

        const dir = this.heldDirections[0];
        this.nextHoldStepTime = now + this.repeatHoldStepMs;
        this.nextStepAllowedTime = now + this.minTapCooldownMs;
        this.tryMovePlayer(dir.dx, dir.dy);
    }

    tryMovePlayer(dx, dy) {
        if (this.isAnyModalOpen()) return false;
        if (this.player && this.player.canFly && this.player.isFlying) {
            // D-pad click nudges flight smoothly too!
            this.player.flyX = Math.max(1, Math.min(this.gameMap.width - 2, this.player.flyX + dx * 1.5));
            this.player.flyY = Math.max(1, Math.min(this.gameMap.height - 2, this.player.flyY + dy * 1.5));
            this.player.x = Math.round(this.player.flyX);
            this.player.y = Math.round(this.player.flyY);
            this.gameMap.revealShrinesInViewport(this.player.x, this.player.y);
            this.updateMovementHUD();
            return true;
        }

        const targetX = this.player.x + dx;
        const targetY = this.player.y + dy;

        if (!this.gameMap.isWalkable(targetX, targetY)) {
            this.player.startBumpAnimation(dx, dy);
            return false;
        }

        const prevX = this.player.x;
        const prevY = this.player.y;
        this.player.x = targetX;
        this.player.y = targetY;
        this.player.startMoveAnimation(prevX, prevY, targetX, targetY, dx, dy, false);

        if (window.soundManager) window.soundManager.playStep();

        this.updateMovementHUD();
        this.scheduleAutoSave(1200);
        this.checkTileInteraction(targetX, targetY);
        return true;
    }

    resolveAutoClearedEncounter(mob) {
        if (!mob || !this.player) return null;
        const res = this.player.resolveInstantMobKill(mob);
        if (!res) return null;
        if (window.soundManager) window.soundManager.playBuy();
        if (res.triggeredDjinnWish) {
            this.queueDjinnWishEvent(mob);
        }
        if (res.triggeredTitanBlessing) {
            this.queueTitanAncientEvent(mob);
        }
        this.handleMobSlain(mob, res.goldReward, res.effExp, res.expResult);
        this.handleCombatEnd(mob);
        return res;
    }

    checkTileInteraction(x, y) {
        const newlyRevealed = this.gameMap.revealShrinesInViewport(x, y);
        if (newlyRevealed && newlyRevealed.length > 0) {
            this.runState.everSeenOrUsedShrine = true;
        }
        const tile = this.gameMap.getTile(x, y);
        if (!tile) return;

        // 0. Check for Fallen Character Corpse / Pile of Bodies at (x, y)
        // No defending monster — loot immediately and continue to normal encounter check below!
        const corpsesHere = this.gameMap.getCorpsesAt(x, y);
        if (corpsesHere && corpsesHere.length > 0) {
            this.performCorpseLootingAt(x, y);
        }

        // 1. Town Tile
        if (tile.type === TILE_TYPES.TOWN) {
            if (this.gameMap.isBossDefeated('Plains')) {
                this.runState.townVisitedAfterPlainsBoss = true;
            }
            this.openTownModal(tile.biome);
            return;
        }

        // 2. Shrine Tile (10-15 per biome, usable once)
        if (tile.type === TILE_TYPES.SHRINE && tile.shrineData) {
            const s = tile.shrineData;
            s.revealed = true;
            this.runState.everSeenOrUsedShrine = true;
            if (!s.used) {
                s.used = true;
                if (this.gameMap.isAnyBossDefeated() || (s.buffLevel || 0) > 0) {
                    s.claimedAfterBoss = true;
                    this.runState.shrineClaimedAfterBoss = true;
                }
                const shrineRes = this.player.applyShrineStatBonus(s.statKey, s.bonus);
                if (window.soundManager) window.soundManager.playQuestFanfare();
                if (shrineRes && typeof shrineRes === 'object' && shrineRes.transmutedGold > 0) {
                    this.addWorldLog(
                        `💰 Midas's Transmutation! ${s.rarityLabel} Shrine of ${s.statName} turned into +${shrineRes.transmutedGold.toLocaleString()}g!`
                    );
                } else {
                    const hpGained = typeof shrineRes === 'number' ? shrineRes : 0;
                    const hpGainNote = hpGained > 0 ? ` (+${fmt1(hpGained)} HP)` : '';
                    this.addWorldLog(
                        `⛩️ Activated ${s.rarityLabel} Shrine of ${s.statName}! Permanent +${s.bonus} ${s.statShort}${hpGainNote}!`
                    );
                }
                this.updateUI();
                this.syncAdminPanel();
            } else {
                this.addWorldLog(`⛩️ This Shrine of ${s.statName} is already spent. Its fire is out.`);
            }
            return;
        }

        // 3. Unique Biome Boss Square
        if (tile.type === TILE_TYPES.BOSS_LAIR) {
            if (!this.gameMap.isBossDefeated(tile.biome)) {
                const boss = MobFactory.createRegionBoss(tile.biome, Math.random, this.runState.forsakenHeroBoss || null);
                this.startEncounterWithMob(boss);
            } else if (tile.biome === BIOMES.MOUNTAINS) {
                // Player previously defeated Mountains Boss and declined to enter — re-ask whenever they return!
                this.openLairEntryPromptModal();
            } else {
                this.addWorldLog(`🪨 ${tile.lairTitle || 'The Boss Lair'} lies silent. Its guardian has been slain.`);
            }
            return;
        }

        // 4. Wilderness & Road Random Encounters (Roads have 0.03x encounter rate; Ground shade restricts max enemy tier)
        if (tile.type === TILE_TYPES.GROUND || tile.type === TILE_TYPES.ROAD || tile.type === TILE_TYPES.BRIDGE) {
            this.stepsSinceLastCombat++;
            const rateMult = this.gameMap.getEncounterRateMultiplier(x, y);
            const effectiveRate = GAME_CONFIG.encounterRate * rateMult;
            if (
                this.stepsSinceLastCombat >= GAME_CONFIG.minCombatSteps &&
                Math.random() < effectiveRate
            ) {
                this.stepsSinceLastCombat = 0;
                const shadeTier = typeof this.gameMap.getTileShadeTier === 'function'
                    ? this.gameMap.getTileShadeTier(x, y)
                    : (tile.shadeTier || 'dark');
                const mob = MobFactory.createRandomRegionMob(tile.biome, Math.random, this.player, shadeTier);
                if (tile.type === TILE_TYPES.GROUND && (shadeTier === SHADE_TIERS.MEDIUM || shadeTier === SHADE_TIERS.DARK)) {
                    this.runState.foughtInDarkerShade = true;
                }
                if (typeof this.gameMap.isRegionAutoCleared === 'function' && this.gameMap.isRegionAutoCleared(tile.biome)) {
                    this.resolveAutoClearedEncounter(mob);
                } else {
                    this.startEncounterWithMob(mob);
                }
            }
        }
    }

    // =========================================================================
    // TOWN SERVICES MODAL (THE GOODMAN, WEAPONSMITH, ARMORER, ENCHANTER)
    // =========================================================================
    isEquipmentUnlockMet(unlockBoss) {
        if (!unlockBoss) return true; // Main Hand 1H, Sling, Boots, Potions unlocked from start
        if (unlockBoss === 'Plains') {
            // Requires slaying Alpha Wolf AND returning to town
            return !!(this.gameMap.isBossDefeated('Plains') && this.runState.townVisitedAfterPlainsBoss);
        }
        return !!this.gameMap.isBossDefeated(unlockBoss);
    }

    getUnlockRequirementText(unlockBoss) {
        if (!unlockBoss) return '';
        if (unlockBoss === 'Plains') return '🔒 Slay Alpha Wolf (Plains Boss) & return to Town to unlock';
        if (unlockBoss === 'Forest') return '🔒 Slay the Druid (Forest Boss) to unlock';
        if (unlockBoss === 'Desert') return '🔒 Slay the Sand Worm (Desert Boss) to unlock';
        if (unlockBoss === 'Hills')  return '🔒 Slay the Cyclops (Hills Boss) to unlock';
        return `🔒 Defeat ${unlockBoss} Boss to unlock`;
    }

    openTownModal(biome = 'Plains') {
        this.toggleMobileHudDrawer(false);
        this.heldDirections = [];
        this.currentTownBiome = biome;
        this.goodmanHelpMode = false;
        this.activeGoodmanHelpTopicId = null;
        this.syncRunStateMilestones();
        if (this.gameMap.isBossDefeated('Plains')) {
            this.runState.townVisitedAfterPlainsBoss = true;
        }

        const townInfo = this.gameMap.towns[biome] || this.gameMap.towns.Plains;
        if (this.townModalTitle) {
            this.townModalTitle.textContent = `🏘️ ${townInfo.name} (${biome} Town)`;
        }
        if (this.townModalSubtitle) {
            this.townModalSubtitle.textContent = townInfo.desc;
        }

        if (!this.player.visitedTownBiomes) {
            this.player.visitedTownBiomes = {};
        }
        const isSubsequentVisit = !!this.player.visitedTownBiomes[biome];
        this.lastGoodmanDialogue = GoodmanDialogue.buildGreeting(this.player, this.runState, biome, isSubsequentVisit);

        // First visit to Plains Town triggers The Goodman's greeting & potential Knife gift!
        if (biome === 'Plains' && !isSubsequentVisit && !this.player.hasVisitedFirstTown) {
            this.player.hasVisitedFirstTown = true;

            if (this.lastGoodmanDialogue.giftedKnife && !this.player.receivedGoodmanKnife) {
                const knife = EquipmentFactory.createGoodmanKnife();
                this.player.receivedGoodmanKnife = true;
                this.runState.everReceivedGoodmanKnife = true;
                this.player.equipItem(knife);
                this.runState.knifeRetrievedFrom = null; // Now held by current player
                const fromNote = this.lastGoodmanDialogue.knifeFromCorpseName
                    ? ` (retrieved from ${this.lastGoodmanDialogue.knifeFromCorpseName}'s body)`
                    : '';
                this.addWorldLog(`🔪 The Goodman gifted you Goodman's Knife${fromNote}!`);
            } else {
                this.addWorldLog(`🏘️ Entered ${townInfo.name}. The Goodman greets you.`);
            }
            this.activeTownTab = 'goodman';
        } else {
            this.addWorldLog(`🏘️ Entered ${townInfo.name} (${biome} Town).`);
        }

        this.player.visitedTownBiomes[biome] = true;
        if (this.lastRerollBiome !== biome) {
            this.lastRerollHighlightUids = new Set();
            this.lastRerollAddedMap = {};
            this.lastRerollSummaryHtml = '';
            this.lastRerollBiome = null;
        }
        this.renderFastTravelBar(this.townFastTravelBar, biome, true);
        this.renderTownRerollBanner();

        this.updateTownShopHeaderUI();
        this.switchTownTab(this.activeTownTab);
        if (this.townModal) {
            this.townModal.classList.add('active');
        }
        this.updateUI();
    }

    renderTownRerollBanner() {
        if (!this.townRerollSummaryBanner) return;
        if (!this.lastRerollSummaryHtml || this.lastRerollBiome !== this.currentTownBiome) {
            this.townRerollSummaryBanner.style.display = 'none';
            this.townRerollSummaryBanner.innerHTML = '';
            return;
        }
        this.townRerollSummaryBanner.innerHTML = `
            <div class="reroll-summary-text">${this.lastRerollSummaryHtml}</div>
            <button type="button" id="btn-dismiss-reroll-banner" class="reroll-dismiss-btn" title="Dismiss">✕</button>
        `;
        this.townRerollSummaryBanner.style.display = 'flex';
        const dismissBtn = document.getElementById('btn-dismiss-reroll-banner');
        if (dismissBtn) {
            dismissBtn.addEventListener('click', () => {
                this.lastRerollSummaryHtml = '';
                this.renderTownRerollBanner();
            });
        }
    }

    updateTownShopHeaderUI() {
        const p = this.player;
        if (!p) return;
        if (this.townPlayerGoldEl) {
            this.townPlayerGoldEl.textContent = `${fci(p.gold)}g`;
            this.townPlayerGoldEl.title = `${p.gold.toLocaleString()}g`;
        }
        if (this.townChaDiscountNoteEl) {
            const pct = Math.round((1 - p.chaShopDiscountMultiplier) * 100);
            this.townChaDiscountNoteEl.textContent = `(CHA ${p.cha}: -${pct}% or -${p.cha}g)`;
        }
        if (this.townRerollsLeftEl) {
            this.townRerollsLeftEl.textContent = p.shopRerollsRemaining;
        }
        if (this.btnTownReroll) {
            const rem = p.shopRerollsRemaining;
            this.btnTownReroll.disabled = rem <= 0;
            this.btnTownReroll.title = rem > 0
                ? `Roll 10% enhancement chance on all items in this shop (existing enhancements stay & propagate to next towns). Next +1 reroll at CHA ${p.nextRerollChaThreshold}.`
                : `No shop rerolls remaining (increase CHA to ${p.nextRerollChaThreshold} for +1 reroll).`;
        }
        const dummyUnlocked = this.gameMap && typeof this.gameMap.isAnyBossDefeated === 'function'
            ? this.gameMap.isAnyBossDefeated()
            : this.gameMap.isBossDefeated('Plains');
        if (this.btnTownTabDummy) {
            this.btnTownTabDummy.style.display = dummyUnlocked ? 'inline-block' : 'none';
        }
        if (this.townTabsBar) {
            this.townTabsBar.style.gridTemplateColumns = dummyUnlocked ? 'repeat(5, 1fr)' : 'repeat(4, 1fr)';
        }
        if (!dummyUnlocked && this.activeTownTab === 'dummy') {
            this.activeTownTab = 'goodman';
        }
    }

    handleTownShopReroll() {
        if (!this.player || !this.player.useShopReroll()) return false;
        this.runState.everUsedReroll = true;
        const biome = this.currentTownBiome || 'Plains';
        const shop = this.townShops[biome];
        if (!shop) return false;

        const rerollRes = EquipmentFactory.rerollShopInventoryEnhancements(shop);
        const addedCount = (rerollRes && typeof rerollRes === 'object') ? (rerollRes.newEnhancementsAdded || 0) : (Number(rerollRes) || 0);
        const addedDetails = (rerollRes && Array.isArray(rerollRes.addedDetails)) ? rerollRes.addedDetails : [];
        EquipmentFactory.propagateEnhancementsToSubsequentTowns(this.townShops, biome);
        this.townShopsDirty = true;

        this.lastRerollBiome = biome;
        this.lastRerollHighlightUids = new Set(addedDetails.map(d => d.uid));
        this.lastRerollAddedMap = {};
        for (const d of addedDetails) {
            this.lastRerollAddedMap[d.uid] = d.addedEnhancements || [];
        }

        if (addedCount > 0 && addedDetails.length > 0) {
            const previewList = addedDetails.slice(0, 6).map(d => {
                const tags = (d.addedEnhancements || []).map(e => `+${e.toUpperCase()}`).join(' ');
                return `${d.icon} <strong>${d.name}</strong> <span class="reroll-tag-pill">${tags}</span>`;
            }).join(' • ');
            const overflowNote = addedDetails.length > 6 ? ` <small>(+${addedDetails.length - 6} more)</small>` : '';
            this.lastRerollSummaryHtml = `✨ <strong>Reroll added ${addedCount} enhancement${addedCount === 1 ? '' : 's'}!</strong> ${previewList}${overflowNote}`;
        } else {
            this.lastRerollSummaryHtml = `🎲 <strong>Reroll complete:</strong> No new enhancements rolled this time (${this.player.shopRerollsRemaining} left).`;
        }

        if (window.soundManager) window.soundManager.playQuestFanfare();
        this.addWorldLog(
            `🎲 Rerolled ${biome} Town shops (+${addedCount} new enhancement${addedCount === 1 ? '' : 's'} rolled; ${this.player.shopRerollsRemaining} reroll${this.player.shopRerollsRemaining === 1 ? '' : 's'} remaining)!`
        );
        this.renderTownRerollBanner();
        this.updateTownShopHeaderUI();
        this.renderTownTabContent();
        this.updateUI();
        this.saveGameState(true);
        return true;
    }

    switchTownTab(tabName) {
        const normalized = tabName === 'enchanter' ? 'magician' : (tabName || 'goodman');
        if (this.activeTownTab !== normalized && this.shopStatFilters instanceof Set) {
            this.shopStatFilters.clear();
        }
        this.activeTownTab = normalized;
        document.querySelectorAll('.town-tab-btn').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-town-tab') === this.activeTownTab);
        });
        this.renderTownTabContent();
    }

    getItemSlotOrHandednessLabel(item) {
        if (!item) return '';
        if (item.handedness) return item.handedness;
        if (item.isTwoHanded) return '2H';
        if (item.canOffHand || (item.slot === 'mainHand' && !item.isTwoHanded)) return '1H';
        const slotDef = EQUIPMENT_SLOT_DEFS.find(s => s.key === item.slot);
        return slotDef ? slotDef.label : item.slot;
    }

    getItemInnateBonusBadgeList(item) {
        if (!item || !item.innateBonuses) return [];
        const p = this.player;
        const badges = [];
        for (const [bKey, bState] of Object.entries(item.innateBonuses)) {
            if (!bState) continue;
            const def = (typeof INNATE_BONUS_DEFS !== 'undefined' && INNATE_BONUS_DEFS[bKey]) ? INNATE_BONUS_DEFS[bKey] : null;
            const icon = def ? def.icon : '✨';
            const lvl = bState.lvl || bState.level || 1;
            if (bKey === 'bleed') {
                const dLvl = Player.getItemBonusLevel(item, 'bleed') || 1;
                const coeff = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.bleedMaxStatPerLevel !== undefined) ? GAME_CONFIG.bleedMaxStatPerLevel : 0.10;
                const statVal = p
                    ? (typeof p.getItemBleedStatValue === 'function' ? p.getItemBleedStatValue(item) : p.getStat(item.maxStat || item.blockStat || 'str'))
                    : 1;
                const dotVal = p ? round1(Math.max(0.5, statVal * coeff * dLvl)) : dLvl;
                badges.push(`${icon} Bleed +${fmt1(dotVal)}/t per hit${dLvl > 1 ? ` (Lv.${dLvl})` : ''}`);
            } else if (bKey === 'poison') {
                const cLvl = Player.getItemBonusLevel(item, 'poison') || 1;
                badges.push(`${icon} Poison ${cLvl * 5}% (-50% Atk)${cLvl > 1 ? ` (Lv.${cLvl})` : ''}`);
            } else if (bKey === 'stun') {
                badges.push(`${icon} Stun ${(lvl * 2.5).toFixed(1)}%${lvl > 1 ? ` (Lv.${lvl})` : ''}`);
            } else if (bKey === 'double') {
                badges.push(`${icon} Double ${lvl * 5}%${lvl > 1 ? ` (Lv.${lvl})` : ''}`);
            } else if (bKey === 'crit_chance') {
                badges.push(`${icon} Crit +${lvl * 5}%${lvl > 1 ? ` (Lv.${lvl})` : ''}`);
            } else if (bKey === 'crit_damage') {
                badges.push(`${icon} Crit Dmg +${lvl * 5}%${lvl > 1 ? ` (Lv.${lvl})` : ''}`);
            } else if (bKey === 'oppressive') {
                const ignPct = round1(ArmorSystem.getArmorIgnorePctForBonusLevel(lvl) * 100);
                badges.push(`${icon} Oppressive -${ignPct}% Arm${lvl > 1 ? ` (Lv.${lvl})` : ''}`);
            } else if (bKey === 'clever') {
                const ignPct = round1(ArmorSystem.getArmorIgnorePctForBonusLevel(lvl) * 100);
                badges.push(`${icon} Clever -${ignPct}% M.Arm${lvl > 1 ? ` (Lv.${lvl})` : ''}`);
            } else if (bKey === 'unstoppable') {
                badges.push(`${icon} Unstoppable ${(lvl * 2.5).toFixed(1)}%${lvl > 1 ? ` (Lv.${lvl})` : ''}`);
            }
        }
        return badges;
    }

    formatItemInnateBonusesShort(item) {
        return this.getItemInnateBonusBadgeList(item).join(' • ');
    }

    formatItemLevelAndUpgrades(item, includeName = true) {
        if (!item) return includeName ? 'Empty' : 'Lv.1';
        const lvl = item.level || 1;
        const upgShort = (typeof EquipmentFactory !== 'undefined' && typeof EquipmentFactory.formatItemUpgradesShort === 'function')
            ? EquipmentFactory.formatItemUpgradesShort(item)
            : '';
        const upgSuffix = upgShort ? ` [${upgShort}]` : '';
        return includeName ? `${item.name} Lv.${lvl}${upgSuffix}` : `Lv.${lvl}${upgSuffix}`;
    }

    formatItemLevelBadgeHtml(item) {
        if (!item) return '';
        const lvl = item.level || 1;
        const upgShort = (typeof EquipmentFactory !== 'undefined' && typeof EquipmentFactory.formatItemUpgradesShort === 'function')
            ? EquipmentFactory.formatItemUpgradesShort(item)
            : '';
        return `<span class="item-lvl-badge">Lv.${lvl}${upgShort ? ` (${upgShort})` : ''}</span>`;
    }

    // Universal equipment stat matcher: looks anywhere on the item (weapon/ranged/shield equations, statBonuses, statMultipliers)
    // and requires ALL selected stats to be present (strict AND multi-select).
    doesShopItemMatchFilters(item, selectedFilters = this.shopStatFilters) {
        if (typeof EquipmentFactory !== 'undefined' && typeof EquipmentFactory.itemMatchesStatFilters === 'function') {
            return EquipmentFactory.itemMatchesStatFilters(item, selectedFilters);
        }
        return true;
    }

    renderOrganizedShopCategories(items, shopKey, extraTopHtml = '') {
        const allItems = items || [];
        const lockedItems = allItems.filter(it => !this.isEquipmentUnlockMet(it.unlockBoss));
        const lockedCount = lockedItems.length;
        const showLocked = !!this.showLockedShopItems;
        const selectedFilters = this.shopStatFilters instanceof Set ? this.shopStatFilters : new Set();
        const hasActiveFilters = selectedFilters.size > 0;

        const toggleBtnHtml = lockedCount > 0 ? `
            <button type="button" id="btn-toggle-locked-gear" class="secondary-btn shop-toggle-locked-btn">
                ${showLocked ? `🙈 Hide Locked Equipment (${lockedCount})` : `👁️ Show Locked Equipment (${lockedCount})`}
            </button>
        ` : '';

        // Visible items (respecting lock toggle) for live AND-narrowed filter counts
        const visibleByLock = allItems.filter(it => this.isEquipmentUnlockMet(it.unlockBoss) || showLocked);
        const matchedVisibleCount = hasActiveFilters
            ? visibleByLock.filter(it => this.doesShopItemMatchFilters(it, selectedFilters)).length
            : visibleByLock.length;

        const allPillHtml = `<button type="button" class="shop-filter-pill ${!hasActiveFilters ? 'active' : ''}" data-shop-filter="all" aria-pressed="${!hasActiveFilters}">All <span class="filter-count">${visibleByLock.length}</span></button>`;

        const statPillsHtml = SHOP_STAT_FILTERS.map((f, i) => {
            const isSelected = selectedFilters.has(f.id);
            const candidate = new Set(selectedFilters);
            candidate.add(f.id);
            const candidateCount = visibleByLock.filter(it => this.doesShopItemMatchFilters(it, candidate)).length;
            const sepHtml = i === 3 ? '<span class="shop-filter-sep" aria-hidden="true"></span>' : '';
            const zeroClass = (!isSelected && candidateCount === 0) ? ' zero-matches' : '';
            const innerHtml = isSelected
                ? `<span class="filter-check">✓</span>${f.label}`
                : `${f.label} <span class="filter-count">${candidateCount}</span>`;
            return `${sepHtml}<button type="button" class="shop-filter-pill ${isSelected ? 'active' : ''}${zeroClass}" data-shop-filter="${f.id}" aria-pressed="${isSelected}">${innerHtml}</button>`;
        }).join('');

        const filterStatusHtml = hasActiveFilters
            ? `<span class="shop-filter-status">${matchedVisibleCount} / ${visibleByLock.length}</span>`
            : '';

        const filterBarHtml = `
            <div class="shop-filter-bar" role="group" aria-label="Filter by Equipment Stats">
                <span class="shop-filter-label">🔍 Filter:</span>
                ${allPillHtml}
                <span class="shop-filter-sep" aria-hidden="true"></span>
                ${statPillsHtml}
                ${filterStatusHtml}
            </div>
        `;

        // Group items by category while preserving their original index in `allItems`
        const categoryGroups = new Map();
        allItems.forEach((item, idx) => {
            const unlocked = this.isEquipmentUnlockMet(item.unlockBoss);
            if (!unlocked && !showLocked) return;
            if (!this.doesShopItemMatchFilters(item, selectedFilters)) return;
            const cat = item.category || 'Equipment';
            if (!categoryGroups.has(cat)) {
                categoryGroups.set(cat, []);
            }
            categoryGroups.get(cat).push({ item, idx });
        });

        let groupsHtml = '';
        for (const [catName, entries] of categoryGroups.entries()) {
            groupsHtml += `
                <div class="shop-category-block">
                    <div class="shop-category-title">${catName}</div>
                    <div class="shop-items-grid">
                        ${entries.map(({ item, idx }) => this.renderShopItemCard(item, shopKey, idx)).join('')}
                    </div>
                </div>
            `;
        }

        if (!groupsHtml && (hasActiveFilters || !extraTopHtml)) {
            const activeLabel = Array.from(selectedFilters).map(s => s.toUpperCase()).join(' + ');
            groupsHtml = hasActiveFilters
                ? `<div class="shop-empty-note">No equipment matches <strong>${activeLabel}</strong>. Deselect a stat, click <strong>All</strong>, or show locked equipment.</div>`
                : `<div class="shop-empty-note">All equipment in this shop is currently locked behind Regional Bosses. Click "Show Locked Equipment" above to preview.</div>`;
        }

        return {
            toggleBtnHtml,
            bodyHtml: `${filterBarHtml}${extraTopHtml}${groupsHtml}`
        };
    }

    bindLockedToggleBtn() {
        const btn = document.getElementById('btn-toggle-locked-gear');
        if (btn) {
            btn.addEventListener('click', () => {
                this.showLockedShopItems = !this.showLockedShopItems;
                this.renderTownTabContent();
            });
        }
        if (this.townTabContent) {
            this.townTabContent.querySelectorAll('[data-shop-filter]').forEach(fBtn => {
                fBtn.addEventListener('click', () => {
                    const statId = fBtn.getAttribute('data-shop-filter') || 'all';
                    if (!(this.shopStatFilters instanceof Set)) {
                        this.shopStatFilters = new Set();
                    }
                    if (statId === 'all') {
                        this.shopStatFilters.clear();
                    } else if (this.shopStatFilters.has(statId)) {
                        this.shopStatFilters.delete(statId);
                    } else {
                        this.shopStatFilters.add(statId);
                    }
                    if (window.soundManager) window.soundManager.playClick();
                    this.renderTownTabContent();
                });
            });
        }
    }

    renderTownTabContent() {
        if (!this.townTabContent) return;
        this.updateTownShopHeaderUI();
        const biome = this.currentTownBiome || 'Plains';
        const shop = this.townShops[biome] || this.townShops.Plains;

        if (this.activeTownTab === 'goodman') {
            const dlg = this.lastGoodmanDialogue || GoodmanDialogue.buildGreeting(this.player, this.runState, biome, true);
            const deaths = this.runState.deathCount;
            // Only Plains Goodman knows about the knife; minimize it on subsequent visits!
            let knifeBadge = '';
            if (biome === 'Plains' && this.player.receivedGoodmanKnife) {
                if (dlg.minimizedKnifeNote) {
                    knifeBadge = `<div class="goodman-gift-banner minimized">${dlg.minimizedKnifeNote}</div>`;
                } else {
                    knifeBadge = `<div class="goodman-gift-banner">🔪 <strong>Gift Received:</strong> Goodman's Knife (2√(DEX·STR) × 0.9–1.3) is in your possession!</div>`;
                }
            }

            let bodyHtml = '';
            if (this.goodmanHelpMode) {
                this.syncRunStateMilestones();
                const topics = GoodmanDialogue.getHelpTopics(this.player, this.runState, this.gameMap);
                const selectedTopic = topics.find(t => t.id === this.activeGoodmanHelpTopicId) || null;
                const promptLine = GoodmanDialogue.getHelpPrompt(this.runState);
                const answerHtml = selectedTopic ? `
                    <div class="goodman-help-answer">
                        <div class="goodman-help-answer-q">💬 "${selectedTopic.question}"</div>
                        <div>${selectedTopic.answer}</div>
                    </div>
                ` : '';
                const optionsHtml = topics.map(t => `
                    <button type="button" class="goodman-help-option-btn ${selectedTopic && selectedTopic.id === t.id ? 'active' : ''}" data-goodman-topic="${t.id}">
                        <span>💬 ${t.question}</span>
                        <span>➔</span>
                    </button>
                `).join('');

                bodyHtml = `
                    <div class="goodman-paragraphs">
                        <p>${promptLine}</p>
                    </div>
                    ${answerHtml}
                    <div class="goodman-help-options">
                        ${optionsHtml}
                    </div>
                `;
            } else {
                bodyHtml = `
                    <div class="goodman-paragraphs">
                        ${dlg.paragraphs.map(p => `<p>${p}</p>`).join('')}
                    </div>
                    ${knifeBadge}
                `;
            }

            this.townTabContent.innerHTML = `
                <div class="goodman-dialogue-box">
                    <div class="goodman-header">
                        <div class="goodman-header-left">
                            <canvas class="goodman-avatar" width="96" height="96"></canvas>
                            <div>
                                <strong>The Goodman of ${this.gameMap.towns[biome].name}</strong>
                                <div class="goodman-meta">Fallen Travellers Remembered: ${deaths}</div>
                            </div>
                        </div>
                        <button type="button" id="btn-goodman-help" class="goodman-help-btn ${this.goodmanHelpMode ? 'is-back' : ''}">
                            ${this.goodmanHelpMode ? '← Back' : 'Help?'}
                        </button>
                    </div>
                    ${bodyHtml}
                </div>
            `;

            const goodmanAvatar = this.townTabContent.querySelector('.goodman-avatar');
            if (goodmanAvatar && typeof TownArt !== 'undefined') {
                TownArt.goodman(goodmanAvatar.getContext('2d'), 96, !!dlg.isSilentStare);
                if (!this.goodmanHelpMode) {
                    this.townTabContent.querySelector('.goodman-dialogue-box').appendChild(TownArt.vista(biome));
                }
            }

            const btnGoodmanHelp = document.getElementById('btn-goodman-help');
            if (btnGoodmanHelp) {
                btnGoodmanHelp.addEventListener('click', () => {
                    this.goodmanHelpMode = !this.goodmanHelpMode;
                    if (!this.goodmanHelpMode) {
                        this.activeGoodmanHelpTopicId = null;
                    }
                    if (window.soundManager) window.soundManager.playClick();
                    this.renderTownTabContent();
                });
            }
            this.townTabContent.querySelectorAll('[data-goodman-topic]').forEach(btn => {
                btn.addEventListener('click', () => {
                    this.activeGoodmanHelpTopicId = btn.getAttribute('data-goodman-topic');
                    if (window.soundManager) window.soundManager.playClick();
                    this.renderTownTabContent();
                    if (this.townTabContent) this.townTabContent.scrollTop = 0;
                });
            });
            return;
        }

        if (this.activeTownTab === 'weaponsmith') {
            const { toggleBtnHtml, bodyHtml } = this.renderOrganizedShopCategories(shop.weaponsmith, 'weaponsmith');
            this.townTabContent.innerHTML = `
                <div class="shop-section">
                    <div class="shop-intro">
                        <div><strong>⚒️ ${biome} Weaponsmith</strong></div>
                        ${toggleBtnHtml}
                    </div>
                    ${bodyHtml}
                </div>
            `;
            this.bindLockedToggleBtn();
            this.bindShopBuyButtons(shop.weaponsmith);
            return;
        }

        if (this.activeTownTab === 'armorer') {
            const { toggleBtnHtml, bodyHtml } = this.renderOrganizedShopCategories(shop.armorer, 'armorer');
            this.townTabContent.innerHTML = `
                <div class="shop-section">
                    <div class="shop-intro">
                        <div><strong>🛡️ ${biome} Armorer</strong></div>
                        ${toggleBtnHtml}
                    </div>
                    ${bodyHtml}
                </div>
            `;
            this.bindLockedToggleBtn();
            this.bindShopBuyButtons(shop.armorer);
            return;
        }

        if (this.activeTownTab === 'magician' || this.activeTownTab === 'enchanter') {
            const magicianItems = shop.magician || shop.enchanter || [];
            const pot = this.player.getCurrentPotionConfig();
            const potCost = typeof this.player.getPotionCost === 'function' ? this.player.getPotionCost(pot.cost) : this.player.getDiscountedCost(pot.cost);
            const canAffordPot = this.player.gold >= potCost;
            const healPreview = fc(this.player.getPotionHealAmount(this.player.potionUpgradeLevel || 0));

            const upgInfo = this.player.getNextPotionUpgradeConfig();
            let potionUpgradeCardHtml = '';
            if (upgInfo) {
                const upgCost = this.player.getDiscountedCost(upgInfo.upgradeCost);
                const nextPotDiscountedCost = typeof this.player.getPotionCost === 'function' ? this.player.getPotionCost(upgInfo.nextTier.cost) : this.player.getDiscountedCost(upgInfo.nextTier.cost);
                const canAffordUpg = this.player.gold >= upgCost;
                potionUpgradeCardHtml = `
                    <div class="shop-item-card unlocked">
                        <div class="shop-item-top">
                            <span>🔮 <strong>${upgInfo.upgradeName}</strong> <span class="item-slot-badge">Upgrade</span></span>
                            <span class="gold-val" title="${upgCost.toLocaleString()}g">${fci(upgCost)}g</span>
                        </div>
                        <div class="shop-item-stats">
                            <strong>${upgInfo.nextTier.name}:</strong> ${upgInfo.nextTier.desc}
                            <div style="margin-top:4px;color:#ffd042;">Potion cost increases: ${fci(potCost)}g ➔ ${fci(nextPotDiscountedCost)}g (existing lower-power potions retained &amp; used first).</div>
                        </div>
                        <button type="button" id="btn-buy-potion-upgrade" class="primary-btn shop-buy-btn" ${canAffordUpg ? '' : 'disabled'}>
                            ${canAffordUpg ? `Buy ${upgInfo.upgradeName} (${fci(upgCost)}g)` : `Need ${fci(upgCost)}g`}
                        </button>
                    </div>
                `;
            } else {
                potionUpgradeCardHtml = `
                    <div class="shop-item-card unlocked grayed-out is-equipped">
                        <div class="shop-item-top">
                            <span>🔮 <strong>Potion Upgrade III (MAX)</strong> <span class="item-slot-badge">Upgrade</span></span>
                            <span class="gold-val">MAX</span>
                        </div>
                        <div class="shop-item-stats"><strong>${pot.name}:</strong> ${pot.desc}</div>
                        <button type="button" class="primary-btn shop-buy-btn" disabled>MAXED OUT</button>
                    </div>
                `;
            }

            const lesserSummary = this.player.getLesserPotionsSummary();
            const sellLesserCardHtml = lesserSummary.totalCount > 0 ? `
                <div class="shop-item-card unlocked">
                    <div class="shop-item-top">
                        <span>💰 <strong>Sell Lesser Potions (${lesserSummary.totalCount}×)</strong> <span class="item-slot-badge">Full Refund</span></span>
                        <span class="gold-val">+${fci(lesserSummary.totalGold)}g</span>
                    </div>
                    <div class="shop-item-stats">
                        ${lesserSummary.items.map(it => `${it.count}× ${it.name} (${fci(it.unitCost)}g each)`).join(' • ')}
                    </div>
                    <button type="button" id="btn-sell-lesser-potions" class="secondary-btn shop-buy-btn">
                        Sell Lesser Potions (+${fci(lesserSummary.totalGold)}g)
                    </button>
                </div>
            ` : '';

            const potionBlockHtml = `
                <div class="shop-category-block">
                    <div class="shop-category-title">Potions</div>
                    <div class="shop-items-grid">
                        <div class="shop-item-card unlocked">
                            <div class="shop-item-top">
                                <span>${pot.icon} <strong>${pot.name}</strong> <span class="item-slot-badge">Consumable</span></span>
                                <span class="gold-val" title="${potCost.toLocaleString()}g">${fci(potCost)}g</span>
                            </div>
                            <div class="shop-item-stats">${pot.desc} (Heal: <strong>+${healPreview} HP</strong>)</div>
                            <button type="button" id="btn-buy-potion" class="primary-btn shop-buy-btn" ${canAffordPot ? '' : 'disabled'}>
                                ${canAffordPot ? `Buy Potion (${fci(potCost)}g)` : `Need ${fci(potCost)}g`}
                            </button>
                        </div>
                        ${potionUpgradeCardHtml}
                        ${sellLesserCardHtml}
                    </div>
                </div>
            `;
            const { toggleBtnHtml, bodyHtml } = this.renderOrganizedShopCategories(magicianItems, 'magician', potionBlockHtml);
            this.townTabContent.innerHTML = `
                <div class="shop-section">
                    <div class="shop-intro">
                        <div><strong>🔮 ${biome} Magician</strong></div>
                        ${toggleBtnHtml}
                    </div>
                    ${bodyHtml}
                </div>
            `;
            this.bindLockedToggleBtn();
            const btnPot = document.getElementById('btn-buy-potion');
            if (btnPot) {
                btnPot.addEventListener('click', () => {
                    const curTier = this.player.potionUpgradeLevel || 0;
                    const curPot = this.player.getCurrentPotionConfig();
                    const effectivePotCost = typeof this.player.getPotionCost === 'function' ? this.player.getPotionCost(curPot.cost) : this.player.getDiscountedCost(curPot.cost);
                    if (this.player.gold < effectivePotCost) return;
                    this.player.gold -= effectivePotCost;
                    this.player.addPotion(1, curTier, effectivePotCost);
                    this.runState.potionsBoughtTotal = (this.runState.potionsBoughtTotal || 0) + 1;
                    this.addWorldLog(`🧪 Bought ${curPot.name} for ${effectivePotCost}g (Potions: ${this.player.potions})!`);
                    if (window.soundManager) window.soundManager.playBuy();
                    this.updateUI();
                    this.renderTownTabContent();
                });
            }
            const btnPotUpg = document.getElementById('btn-buy-potion-upgrade');
            if (btnPotUpg) {
                btnPotUpg.addEventListener('click', () => {
                    const nextUpg = this.player.getNextPotionUpgradeConfig();
                    if (!nextUpg) return;
                    const effectiveUpgCost = this.player.getDiscountedCost(nextUpg.upgradeCost);
                    if (this.player.gold < effectiveUpgCost) return;
                    this.player.gold -= effectiveUpgCost;
                    this.player.potionUpgradeLevel = (this.player.potionUpgradeLevel || 0) + 1;
                    this.runState.everUpgradedPotion = true;
                    const newPot = this.player.getCurrentPotionConfig();
                    if (window.soundManager) window.soundManager.playQuestFanfare();
                    this.addWorldLog(`🔮 Purchased ${nextUpg.upgradeName}! All potions are now ${newPot.name} (${newPot.desc})!`);
                    this.updateUI();
                    this.renderTownTabContent();
                });
            }
            const btnSellLesser = document.getElementById('btn-sell-lesser-potions');
            if (btnSellLesser) {
                btnSellLesser.addEventListener('click', () => this.sellLesserPotionsAction());
            }
            this.bindShopBuyButtons(magicianItems);
            return;
        }

        if (this.activeTownTab === 'dummy') {
            const dummy = MobFactory.createRegionDummy(biome, Math.random, this.runState.forsakenHeroBoss || null);
            const p = this.player;
            const isMagicMob = dummy.damageType === 'magical';
            const playerDefVal = isMagicMob ? p.totalMagicArmor : p.totalArmor;
            const playerDefK = isMagicMob ? GAME_CONFIG.magicalArmorK : GAME_CONFIG.physicalArmorK;
            const minMit = ArmorSystem.mitigateDamage(dummy.minAtk, playerDefVal, playerDefK);
            const maxMit = ArmorSystem.mitigateDamage(dummy.maxAtk, playerDefVal, playerDefK);

            const w = p.weapon;
            const isPlayerMagic = !!(w && w.damageType === 'magical');
            const oppressiveLvl = typeof p.getAttackBonusLevel === 'function' ? p.getAttackBonusLevel(w, 'oppressive') : Player.getItemBonusLevel(w, 'oppressive');
            const cleverLvl = typeof p.getAttackBonusLevel === 'function' ? p.getAttackBonusLevel(w, 'clever') : Player.getItemBonusLevel(w, 'clever');
            const effDummyArmor = round1((dummy.armor || 0) - ArmorSystem.getIgnoredArmorForBonusLevel(oppressiveLvl, dummy.armor || 0));
            const effDummyMagArmor = round1((dummy.magicArmor || 0) - ArmorSystem.getIgnoredArmorForBonusLevel(cleverLvl, dummy.magicArmor || 0));
            const dummyDefVal = isPlayerMagic ? effDummyMagArmor : effDummyArmor;
            const dummyDefK = typeof ArmorSystem.getEnemyArmorK === 'function'
                ? ArmorSystem.getEnemyArmorK(biome, isPlayerMagic)
                : (isPlayerMagic ? GAME_CONFIG.magicalArmorK : GAME_CONFIG.physicalArmorK);
            const pMinMit = ArmorSystem.mitigateDamage(p.minAtk, dummyDefVal, dummyDefK);
            const pMaxMit = ArmorSystem.mitigateDamage(p.maxAtk, dummyDefVal, dummyDefK);

            this.townTabContent.innerHTML = `
                <div class="shop-section">
                    <div class="shop-category-block">
                        <div class="shop-category-title">👑 ${biome} Boss Dummy (${dummy.bossSourceName})</div>
                        <div class="dummy-preview-card">
                            <div class="dummy-preview-header">
                                <div>
                                    <strong>🎯 ${dummy.name}</strong>
                                    <span class="item-slot-badge">${dummy.damageType === 'magical' ? '🔮 Magical' : '⚔️ Physical'}</span>
                                    <span class="item-lvl-badge">Tier ${dummy.tier} • ${dummy.traitPoints} Trait Pts</span>
                                </div>
                                <span class="gold-val">∞ HP</span>
                            </div>

                            <div class="telem-columns">
                                <div class="telem-col">
                                    <div class="telem-col-title">👹 Dummy Stats (${dummy.bossSourceName})</div>
                                    <div class="telem-row"><span>Attack Range:</span> <strong>${fmt1(dummy.minAtk)} – ${fmt1(dummy.maxAtk)} (${dummy.damageType})</strong></div>
                                    <div class="telem-row"><span>Physical Armor:</span> <strong>🛡️ ${dummy.armor} (Lv.${dummy.armorLevel})</strong></div>
                                    <div class="telem-row"><span>Magical Armor:</span> <strong>🔮 ${dummy.magicArmor} (Lv.${dummy.magicArmorLevel})</strong></div>
                                    <div class="telem-row"><span>Crit / Dodge / Block:</span> <strong>🎯 ${(dummy.critChance * 100).toFixed(1)}% | 💨 ${(dummy.dodgeChance * 100).toFixed(1)}% (-${fmt1(dummy.dodgeNegated)}) | 🛡️ ${(dummy.blockChance * 100).toFixed(1)}% (-${fmt1(dummy.blockNegated)})</strong></div>
                                </div>
                                <div class="telem-col">
                                    <div class="telem-col-title">⚖️ Build Preview vs. ${dummy.bossSourceName}</div>
                                    <div class="telem-row"><span>Your Raw Weapon Atk:</span> <strong>${fmt1(p.minAtk)} – ${fmt1(p.maxAtk)} (${isPlayerMagic ? 'Magical' : 'Physical'})</strong></div>
                                    <div class="telem-row"><span>Going Through Dummy Def:</span> <strong style="color:#3fc2a6;">${fmt1(pMinMit.finalDamage)} – ${fmt1(pMaxMit.finalDamage)} Dmg</strong> <small>(${fmt1(pMinMit.totalNegated)}–${fmt1(pMaxMit.totalNegated)} negated)</small></div>
                                    <div class="telem-row"><span>Your Defense vs. Dummy:</span> <strong>${isMagicMob ? `🔮 ${p.totalMagicArmor} M.Armor` : `🛡️ ${p.totalArmor} Armor`}</strong></div>
                                    <div class="telem-row"><span>Dummy Dmg Going Through:</span> <strong style="color:#e85a9c;">${fmt1(minMit.finalDamage)} – ${fmt1(maxMit.finalDamage)} Dmg</strong> <small>(${fmt1(minMit.totalNegated)}–${fmt1(maxMit.totalNegated)} negated)</small></div>
                                </div>
                            </div>

                            <div class="dummy-launch-actions">
                                <button type="button" id="btn-fight-current-dummy" class="primary-btn">
                                    🎯 Fight ${biome} Boss Dummy (${dummy.bossSourceName})
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            const btnCurDummy = document.getElementById('btn-fight-current-dummy');
            if (btnCurDummy) {
                btnCurDummy.addEventListener('click', () => this.startDummyEncounter(biome));
            }
        }
    }

    startDummyEncounter(biome = 'Plains') {
        const dummy = MobFactory.createRegionDummy(biome, Math.random, this.runState.forsakenHeroBoss || null);
        this.heldDirections = [];
        this.hideHoverBox();
        if (this.townModal && this.townModal.classList.contains('active')) {
            this.townModal.classList.remove('active');
        }
        if (this.worldMapModal && this.worldMapModal.classList.contains('active')) {
            this.worldMapModal.classList.remove('active');
        }
        this.addWorldLog(`🎯 Started Training Dummy session against ${dummy.name}!`);
        this.combatEngine.startCombat(this.player, dummy);
    }

    formatWeaponScalingTag(item, useRangedMods = false) {
        if (!item) return 'None';
        const isMagic = !!(item.hasMagicRangedShot || item.subtype === 'staff');
        let s1 = (item.minStat || item.secondaryStat || 'dex').toUpperCase();
        let s2 = (item.maxStat || item.primaryStat || 'str').toUpperCase();
        let m1 = item.effectiveMinMod !== undefined ? item.effectiveMinMod : (item.minMod || 1);
        let m2 = item.effectiveMaxMod !== undefined ? item.effectiveMaxMod : (item.maxMod || 2);

        if (useRangedMods && isMagic) {
            const hasExplicitRanged = (item.rangedMaxMod > 0 || item.baseRangedMaxMod > 0);
            if (hasExplicitRanged) {
                const rm1 = item.effectiveRangedMinMod !== undefined ? item.effectiveRangedMinMod : (item.rangedMinMod || m1);
                const rm2 = item.effectiveRangedMaxMod !== undefined ? item.effectiveRangedMaxMod : (item.rangedMaxMod || m2);
                if (s1 !== s2) return `2√(${s1}·${s2}) × ${rm1}–${rm2}`;
                return `${s2} × ${rm1}–${rm2}`;
            }
            if (s1 !== s2) {
                const effMin = Math.max(m1, round1(0.5 * m2));
                return `2√(${s1}·${s2}) × ${effMin}–${m2}`;
            }
            return `${s2} × ${round1(0.5 * m2)}–${m2}`;
        }

        if (useRangedMods && (item.subtype === 'sling' || item.subtype === 'bow' || item.isRanged)) {
            s1 = (item.rangedMinStat || item.minStat || 'dex').toUpperCase();
            s2 = (item.rangedMaxStat || item.maxStat || 'str').toUpperCase();
            m1 = item.effectiveRangedMinMod !== undefined ? item.effectiveRangedMinMod : (item.rangedMinMod || m1);
            m2 = item.effectiveRangedMaxMod !== undefined ? item.effectiveRangedMaxMod : (item.rangedMaxMod || m2);
        }

        if (s1 !== s2) {
            return `2√(${s1}·${s2}) × ${m1}–${m2}`;
        }
        return `${s1} × ${m1}–${m2}`;
    }

    describeItemStatsShort(item) {
        if (!item) return '';
        const parts = [];
        if (item.slot === 'mainHand' || item.subtype === 'offhand_weapon' || item.subtype === 'arrows' || item.subtype === 'unarmed') {
            parts.push(`[${this.formatWeaponScalingTag(item, false)}]`);
            if (item.subtype === 'sling' || item.subtype === 'bow') {
                parts.push(`Ranged: [${this.formatWeaponScalingTag(item, true)}]`);
            } else if (item.hasMagicRangedShot || item.subtype === 'staff') {
                parts.push(`Ranged: [${this.formatWeaponScalingTag(item, true)}]`);
            }
        } else if (item.subtype === 'shield') {
            const bStat = (item.blockStat || 'dex').toUpperCase();
            const n1 = (item.negateStat1 || (item.strMod ? 'str' : 'dex')).toUpperCase();
            const m1 = item.negate1Mod !== undefined ? item.negate1Mod : (n1 === 'STR' ? item.strMod : item.dexMod);
            const n2 = (item.negateStat2 || 'con').toUpperCase();
            const m2 = item.negate2Mod !== undefined ? item.negate2Mod : item.conMod;
            parts.push(`Block: [${bStat}×${(item.effectiveBlockChanceMod * 100).toFixed(1)}%]`);
            parts.push(`Negate: [${n1}×${m1} + ${n2}×${m2}]`);
        } else if (item.armor > 0) {
            parts.push(`+${item.armor} Armor`);
        } else if (item.magicArmor > 0) {
            parts.push(`+${item.magicArmor} Magic Armor`);
        }

        if (item.statBonuses && Object.keys(item.statBonuses).length > 0) {
            const bonusTags = Object.entries(item.statBonuses)
                .filter(([, val]) => typeof val === 'number' && val !== 0)
                .map(([k, val]) => `${val > 0 ? '+' : ''}${val} ${k.toUpperCase()}`);
            if (bonusTags.length > 0) {
                parts.push(`🌟 ${bonusTags.join(', ')}`);
            }
        }

        if (item.statMultipliers && Object.keys(item.statMultipliers).length > 0) {
            const multTags = Object.entries(item.statMultipliers)
                .filter(([, val]) => typeof val === 'number' && val !== 1)
                .map(([k, val]) => `${k.toUpperCase()}×${Number(val).toFixed(2)}`);
            if (multTags.length > 0) {
                parts.push(`⚡ ${multTags.join(', ')}`);
            }
        }

        const innateText = this.formatItemInnateBonusesShort(item);
        if (innateText) {
            parts.push(innateText);
        }

        if (item.enhancements && item.enhancements.length > 0) {
            const tags = item.enhancements.map(e => e.toUpperCase());
            if (item.enchantment) tags.push(item.enchantment.label);
            parts.push(`✨ ${tags.join(' • ')}`);
        }
        return parts.join(' | ');
    }

    // Basic primary stat info for compact HUD & Paper-Doll slot cards (no long trailing bonus lists that truncate)
    summarizeItemBasicHud(item, slotKey = null) {
        if (!item) return '';
        const p = this.player;
        const isOffHandWep = (slotKey === 'offHand' && item.canOffHand);

        if (item.slot === 'mainHand' || item.subtype === 'unarmed' || item.canOffHand) {
            if (p) {
                const bounds = p.computeSingleWeaponBounds(item, false, isOffHandWep);
                return `⚔️ ${fc(bounds.low)}–${fc(bounds.high)} Dmg`;
            }
            return `⚔️ ${(item.minStat || 'dex').toUpperCase()}/${(item.maxStat || 'str').toUpperCase()}`;
        }
        if (item.subtype === 'shield') {
            if (p) {
                const bStat = item.blockStat || 'dex';
                const bPct = Math.min(100, p.getStat(bStat) * (item.effectiveBlockChanceMod || item.blockChanceMod || 0) * 100);
                const s1 = item.negateStat1 || 'dex';
                const m1 = item.negate1Mod || 0;
                const s2 = item.negateStat2 || 'con';
                const m2 = item.negate2Mod || 0;
                const neg = round1(p.getStat(s1) * m1 + p.getStat(s2) * m2);
                return `🛡️ ${bPct.toFixed(0)}% Blk (-${fc(neg)})`;
            }
            return '🛡️ Shield';
        }
        if (item.armor > 0) {
            return `🛡️ +${fci(item.armor)} Arm`;
        }
        if (item.magicArmor > 0) {
            return `🔮 +${fci(item.magicArmor)} M.Arm`;
        }
        return `Lv.${item.level || 1}`;
    }

    // Compact summary of an equipped item's key power for the Left HUD Equipment Slot sub-row
    summarizeItemForSlotRow(item, slotKey = null) {
        if (!item) return '';
        const p = this.player;
        const segments = [];
        const isOffHandWep = (slotKey === 'offHand' && item.canOffHand);

        if (item.slot === 'mainHand' || item.subtype === 'unarmed' || item.canOffHand) {
            if (p) {
                const bounds = p.computeSingleWeaponBounds(item, false, isOffHandWep);
                segments.push(`⚔️ ${fmt1(bounds.low)}–${fmt1(bounds.high)} Dmg`);
            } else {
                segments.push(`[${this.formatWeaponScalingTag(item, false)}]`);
            }
        } else if (item.subtype === 'shield') {
            if (p) {
                const bStat = item.blockStat || 'dex';
                const bPct = Math.min(100, p.getStat(bStat) * (item.effectiveBlockChanceMod || item.blockChanceMod || 0) * 100);
                const s1 = item.negateStat1 || 'dex';
                const m1 = item.negate1Mod || 0;
                const s2 = item.negateStat2 || 'con';
                const m2 = item.negate2Mod || 0;
                const neg = round1(p.getStat(s1) * m1 + p.getStat(s2) * m2);
                segments.push(`🛡️ ${bPct.toFixed(0)}% Block (-${fmt1(neg)})`);
            }
        } else if (item.armor > 0) {
            segments.push(`🛡️ +${item.armor} Arm`);
        } else if (item.magicArmor > 0) {
            segments.push(`🔮 +${item.magicArmor} M.Arm`);
        }

        if (item.statBonuses && Object.keys(item.statBonuses).length > 0) {
            const flatStr = Object.entries(item.statBonuses)
                .filter(([, val]) => typeof val === 'number' && val !== 0)
                .map(([k, val]) => `+${val} ${k.toUpperCase()}`)
                .join(', ');
            if (flatStr) segments.push(flatStr);
        }

        if (item.statMultipliers && Object.keys(item.statMultipliers).length > 0) {
            const multStr = Object.entries(item.statMultipliers)
                .filter(([, val]) => typeof val === 'number' && val !== 1)
                .map(([k, val]) => `${k.toUpperCase()}×${Number(val).toFixed(2)}`)
                .join(', ');
            if (multStr) segments.push(multStr);
        }

        const bonusBadges = this.getItemInnateBonusBadgeList(item);
        if (bonusBadges.length > 0) {
            segments.push(bonusBadges.slice(0, 2).join(' • ') + (bonusBadges.length > 2 ? ` +${bonusBadges.length - 2}` : ''));
        }

        return segments.join(' • ');
    }

    // Concise comparison vs currently equipped item(s) (for Shop & Drawer cards)
    // - Weapons: compares Main Hand and Off-Hand (0.5×), and for 2H weapons accounts for Total Combined Damage (Main + Off-Hand).
    // - Also displays each item's Level and exact level-up upgrades (e.g. Dagger Lv.5 [Poison +3, Min Dmg +1]).
    buildQuickItemDeltaHtml(candItem, preferSlot = null) {
        const p = this.player;
        if (!p || !candItem) return '';
        const slotKey = preferSlot || candItem.slot || 'mainHand';
        const curEquipped = (slotKey === 'mainHand') ? p.weapon : p.equipment[slotKey];

        if (curEquipped && curEquipped.uid && candItem.uid && curEquipped.uid === candItem.uid) {
            return `<div class="item-quick-compare is-current">✓ Equipped in ${slotKey === 'offHand' ? 'Off-Hand' : 'Slot'}</div>`;
        }

        const isWeapon = candItem.slot === 'mainHand' || candItem.canOffHand || candItem.subtype === 'unarmed';
        if (isWeapon) {
            const mh = p.weapon;
            const ohWep = p.offHandWeapon;
            const ohShield = p.equippedShield;

            const curMainBounds = p.computeSingleWeaponBounds(mh, false, false);
            const curMainAvg = (curMainBounds.low + curMainBounds.high) / 2;
            const curOffBounds = ohWep ? p.computeSingleWeaponBounds(ohWep, false, true) : { low: 0, high: 0 };
            const curOffAvg = (curOffBounds.low + curOffBounds.high) / 2;

            const curTotalLow = round1(curMainBounds.low + curOffBounds.low);
            const curTotalHigh = round1(curMainBounds.high + curOffBounds.high);
            const curTotalAvg = (curTotalLow + curTotalHigh) / 2;

            const mhLabel = this.formatItemLevelAndUpgrades(mh, true);

            // 2-Handed Weapon: Replaces BOTH Main Hand and Off-Hand — compare against Total Combined Damage!
            if (candItem.isTwoHanded) {
                const candBounds = p.computeSingleWeaponBounds(candItem, false, false);
                const candAvg = (candBounds.low + candBounds.high) / 2;
                let vsTargetLabel = mhLabel;
                let breakdownNote = '';
                if (ohWep) {
                    const ohLabel = this.formatItemLevelAndUpgrades(ohWep, true);
                    vsTargetLabel = `${mhLabel} + ${ohLabel} (0.5×)`;
                    breakdownNote = ` <small>(${fmt1(curMainBounds.low)}–${fmt1(curMainBounds.high)} + ${fmt1(curOffBounds.low)}–${fmt1(curOffBounds.high)})</small>`;
                } else if (ohShield) {
                    const shLabel = this.formatItemLevelAndUpgrades(ohShield, true);
                    vsTargetLabel = `${mhLabel} + ${shLabel}`;
                    breakdownNote = ` <small>(replaces shield)</small>`;
                }
                return `
                    <div class="item-quick-compare">
                        <div>vs <strong>${vsTargetLabel}</strong>:</div>
                        <div>Total Dmg ${fmt1(curTotalLow)}–${fmt1(curTotalHigh)}${breakdownNote} ➔ <strong>${fmt1(candBounds.low)}–${fmt1(candBounds.high)}</strong> ${this.formatDeltaBadge(candAvg - curTotalAvg, ' avg')}</div>
                    </div>
                `;
            }

            // 1-Handed Weapon: Compare against BOTH Main Hand (1.0×) and Off-Hand (0.5×) + show Total Combined Damage!
            const candMainBounds = p.computeSingleWeaponBounds(candItem, false, false);
            const candMainAvg = (candMainBounds.low + candMainBounds.high) / 2;
            const candOffBounds = p.computeSingleWeaponBounds(candItem, false, true);
            const candOffAvg = (candOffBounds.low + candOffBounds.high) / 2;

            let mainRowHtml = '';
            if (mh && mh.isTwoHanded) {
                mainRowHtml = `<div><strong>Main Hand</strong> vs ${mhLabel} (2H): ${fmt1(curMainBounds.low)}–${fmt1(curMainBounds.high)} ➔ <strong>${fmt1(candMainBounds.low)}–${fmt1(candMainBounds.high)}</strong> ${this.formatDeltaBadge(candMainAvg - curMainAvg, ' avg')}</div>`;
            } else if (ohWep) {
                const newTotLow = round1(candMainBounds.low + curOffBounds.low);
                const newTotHigh = round1(candMainBounds.high + curOffBounds.high);
                mainRowHtml = `<div><strong>Main Hand</strong> vs ${mhLabel}: ${fmt1(curMainBounds.low)}–${fmt1(curMainBounds.high)} ➔ <strong>${fmt1(candMainBounds.low)}–${fmt1(candMainBounds.high)}</strong> ${this.formatDeltaBadge(candMainAvg - curMainAvg, ' avg')} <small>(Total: ${fmt1(curTotalLow)}–${fmt1(curTotalHigh)} ➔ ${fmt1(newTotLow)}–${fmt1(newTotHigh)})</small></div>`;
            } else {
                mainRowHtml = `<div><strong>Main Hand</strong> vs ${mhLabel}: ${fmt1(curMainBounds.low)}–${fmt1(curMainBounds.high)} ➔ <strong>${fmt1(candMainBounds.low)}–${fmt1(candMainBounds.high)}</strong> ${this.formatDeltaBadge(candMainAvg - curMainAvg, ' avg')}</div>`;
            }

            let offRowHtml = '';
            if (ohWep) {
                const ohLabel = this.formatItemLevelAndUpgrades(ohWep, true);
                const newTotLow = round1(curMainBounds.low + candOffBounds.low);
                const newTotHigh = round1(curMainBounds.high + candOffBounds.high);
                offRowHtml = `<div><strong>Off-Hand (0.5×)</strong> vs ${ohLabel}: ${fmt1(curOffBounds.low)}–${fmt1(curOffBounds.high)} ➔ <strong>${fmt1(candOffBounds.low)}–${fmt1(candOffBounds.high)}</strong> ${this.formatDeltaBadge(candOffAvg - curOffAvg, ' avg')} <small>(Total: ${fmt1(curTotalLow)}–${fmt1(curTotalHigh)} ➔ ${fmt1(newTotLow)}–${fmt1(newTotHigh)})</small></div>`;
            } else if (ohShield) {
                const shLabel = this.formatItemLevelAndUpgrades(ohShield, true);
                const newTotLow = round1(curMainBounds.low + candOffBounds.low);
                const newTotHigh = round1(curMainBounds.high + candOffBounds.high);
                offRowHtml = `<div><strong>Off-Hand (0.5×)</strong> vs ${shLabel}: <strong>+${fmt1(candOffBounds.low)}–${fmt1(candOffBounds.high)}</strong> ${this.formatDeltaBadge(candOffAvg, ' avg')} <small>(Total: ${fmt1(curTotalLow)}–${fmt1(curTotalHigh)} ➔ ${fmt1(newTotLow)}–${fmt1(newTotHigh)})</small></div>`;
            } else if (!mh || !mh.isTwoHanded) {
                const newTotLow = round1(curMainBounds.low + candOffBounds.low);
                const newTotHigh = round1(curMainBounds.high + candOffBounds.high);
                offRowHtml = `<div><strong>Off-Hand (0.5×)</strong> vs Empty: <strong>+${fmt1(candOffBounds.low)}–${fmt1(candOffBounds.high)}</strong> ${this.formatDeltaBadge(candOffAvg, ' avg')} <small>(Total: ${fmt1(curTotalLow)}–${fmt1(curTotalHigh)} ➔ ${fmt1(newTotLow)}–${fmt1(newTotHigh)})</small></div>`;
            } else {
                offRowHtml = `<div><strong>Off-Hand (0.5×):</strong> <strong>${fmt1(candOffBounds.low)}–${fmt1(candOffBounds.high)} Dmg</strong> <small>(with 1H Main Hand)</small></div>`;
            }

            return `
                <div class="item-quick-compare">
                    ${mainRowHtml}
                    ${offRowHtml}
                </div>
            `;
        }

        const curLabel = curEquipped ? this.formatItemLevelAndUpgrades(curEquipped, true) : 'Empty';
        const deltas = [];

        if (candItem.subtype === 'shield') {
            const curSh = p.equippedShield;
            const curBlockPct = curSh ? (p.shieldBlockChance * 100) : 0;
            const curRedPct = curSh ? (p.shieldBlockReductionPct * 100) : 0;
            const curNeg = curSh ? p.shieldDamageNegated : 0;
            const bStat = candItem.blockStat || 'dex';
            const candBlockPct = Math.min(100, p.getStat(bStat) * (candItem.effectiveBlockChanceMod || candItem.blockChanceMod || 0) * 100);
            const candRedPct = ((candItem.effectiveBlockMitigationPct !== undefined ? candItem.effectiveBlockMitigationPct : (candItem.blockMitigationPct || 0.25)) * 100);
            const s1 = candItem.negateStat1 || 'dex';
            const m1 = candItem.effectiveNegate1Mod !== undefined ? candItem.effectiveNegate1Mod : (candItem.negate1Mod || 0);
            const s2 = candItem.negateStat2 || 'con';
            const m2 = candItem.effectiveNegate2Mod !== undefined ? candItem.effectiveNegate2Mod : (candItem.negate2Mod || 0);
            const candNeg = round1(p.getStat(s1) * m1 + p.getStat(s2) * m2);
            deltas.push(`Block ${this.formatDeltaBadge(candBlockPct - curBlockPct, '%', 1)}`);
            deltas.push(`Red. ${this.formatDeltaBadge(candRedPct - curRedPct, '%', 0)}`);
            deltas.push(`Flat ${this.formatDeltaBadge(candNeg - curNeg, ' dmg', 1)}`);
            if (p.offHandWeapon) {
                const ohLabel = this.formatItemLevelAndUpgrades(p.offHandWeapon, true);
                deltas.push(`Replaces Off-Hand ${ohLabel} (-${fmt1(p.offHandMinAtk)}–${fmt1(p.offHandMaxAtk)} Dmg)`);
            }
        } else {
            if (candItem.armor > 0 || (curEquipped && curEquipped.armor > 0)) {
                const curA = (curEquipped && curEquipped.armor) || 0;
                const candA = candItem.armor || 0;
                deltas.push(`Armor ${this.formatDeltaBadge(candA - curA, '', 0)}`);
            }
            if (candItem.magicArmor > 0 || (curEquipped && curEquipped.magicArmor > 0)) {
                const curMA = (curEquipped && curEquipped.magicArmor) || 0;
                const candMA = candItem.magicArmor || 0;
                deltas.push(`M.Armor ${this.formatDeltaBadge(candMA - curMA, '', 0)}`);
            }
            const affectedStats = new Set([
                ...Object.keys((curEquipped && curEquipped.statBonuses) || {}),
                ...Object.keys(candItem.statBonuses || {}),
                ...Object.keys((curEquipped && curEquipped.statMultipliers) || {}),
                ...Object.keys(candItem.statMultipliers || {})
            ]);
            for (const sk of affectedStats) {
                const curEff = p.getStat(sk);
                const cFlat = (curEquipped && curEquipped.statBonuses && curEquipped.statBonuses[sk]) || 0;
                const nFlat = (candItem.statBonuses && candItem.statBonuses[sk]) || 0;
                const cMult = (curEquipped && curEquipped.statMultipliers && curEquipped.statMultipliers[sk]) || 1;
                const nMult = (candItem.statMultipliers && candItem.statMultipliers[sk]) || 1;
                const newPreMult = p.getPreMultiplierStat(sk) - cFlat + nFlat;
                const newTotalMult = (p.getEquipmentStatMultiplier(sk) / (cMult > 0 ? cMult : 1)) * (nMult > 0 ? nMult : 1);
                const newEff = Math.round(newPreMult * newTotalMult);
                if (newEff !== curEff) {
                    deltas.push(`${sk.toUpperCase()} ${this.formatDeltaBadge(newEff - curEff, '', 0)}`);
                }
            }
        }

        if (deltas.length === 0) return '';
        return `<div class="item-quick-compare">vs <strong>${curLabel}</strong>: ${deltas.join(' • ')}</div>`;
    }

    // Structured, easy-to-scan HTML breakdown for Shop Cards and Inventory Drawer Cards
    renderItemCardStatsHtml(item, options = {}) {
        if (!item) return '';
        const p = this.player;
        const isOffHand = !!options.isOffHand;
        const showExpBar = !!options.showExpBar;
        const showComparison = !!options.showComparison;
        const preferSlot = options.preferSlot || null;

        // 1. Primary Power Row (Actual Damage / Block+Negate / Armor with clear formula pill)
        let primaryRowHtml = '';
        if (item.slot === 'mainHand' || item.subtype === 'unarmed' || item.canOffHand || item.subtype === 'offhand_weapon' || item.subtype === 'arrows') {
            const bounds = p ? p.computeSingleWeaponBounds(item, false, isOffHand) : { low: 0, high: 0 };
            let rangedBadge = '';
            if (item.subtype === 'sling' || item.subtype === 'bow') {
                const rBounds = p ? p.computeSingleWeaponBounds(item, true, false) : { low: 0, high: 0 };
                rangedBadge = `<div class="item-subpower-line">🏹 Free Shot: <strong title="${fmt1(rBounds.low)}–${fmt1(rBounds.high)}">${fc(rBounds.low)}–${fc(rBounds.high)} Dmg</strong> <span class="item-formula-tag">${this.formatWeaponScalingTag(item, true)}</span></div>`;
            } else if (item.hasMagicRangedShot || item.subtype === 'staff') {
                const rBounds = p ? p.computeSingleWeaponBounds(item, true, false) : { low: 0, high: 0 };
                rangedBadge = `<div class="item-subpower-line">🔮 Magic Free Shot: <strong title="${fmt1(rBounds.low)}–${fmt1(rBounds.high)}">${fc(rBounds.low)}–${fc(rBounds.high)} Dmg</strong> <span class="item-formula-tag">${this.formatWeaponScalingTag(item, true)}</span></div>`;
            }
            const isBrutalWep = !!(item.enhancements && item.enhancements.includes('brutal'));
            const brutalFormulaNote = isBrutalWep ? ' + MIN (Brutal)' : '';
            primaryRowHtml = `
                <div class="item-primary-power">
                    <span class="power-main" title="${fmt1(bounds.low)} – ${fmt1(bounds.high)} Dmg">⚔️ <strong>${fc(bounds.low)} – ${fc(bounds.high)} Dmg</strong>${isOffHand ? ' <small>(0.5× Off-Hand)</small>' : ''}</span>
                    <span class="item-formula-tag">${this.formatWeaponScalingTag(item, false)}${brutalFormulaNote}</span>
                </div>
                ${rangedBadge}
            `;
        } else if (item.subtype === 'shield') {
            const bStat = (item.blockStat || 'dex').toUpperCase();
            const n1 = (item.negateStat1 || (item.strMod ? 'str' : 'dex')).toUpperCase();
            const m1 = item.effectiveNegate1Mod !== undefined ? item.effectiveNegate1Mod : (item.negate1Mod !== undefined ? item.negate1Mod : (n1 === 'STR' ? item.strMod : item.dexMod));
            const n2 = (item.negateStat2 || 'con').toUpperCase();
            const m2 = item.effectiveNegate2Mod !== undefined ? item.effectiveNegate2Mod : (item.negate2Mod !== undefined ? item.negate2Mod : item.conMod);
            const blockPct = p ? Math.min(100, p.getStat(item.blockStat || 'dex') * (item.effectiveBlockChanceMod || 0) * 100) : (item.effectiveBlockChanceMod * 100);
            const redPct = Math.round(((item.effectiveBlockMitigationPct !== undefined ? item.effectiveBlockMitigationPct : (item.blockMitigationPct || 0.25))) * 100);
            const negDmg = p ? round1(p.getStat(item.negateStat1 || 'dex') * m1 + p.getStat(item.negateStat2 || 'con') * m2) : 0;
            primaryRowHtml = `
                <div class="item-primary-power">
                    <span class="power-main" title="Negates -${redPct}% + ${fmt1(negDmg)} Dmg">🛡️ <strong>${blockPct.toFixed(1)}% Block</strong> • <strong>-${redPct}% + ${fc(negDmg)} Dmg</strong></span>
                    <span class="item-formula-tag">${bStat}×${(item.effectiveBlockChanceMod * 100).toFixed(1)}% | -${redPct}% + ${n1}×${m1}+${n2}×${m2}</span>
                </div>
            `;
        } else if (item.armor > 0) {
            primaryRowHtml = `
                <div class="item-primary-power">
                    <span class="power-main" title="+${item.armor.toLocaleString()} Physical Armor">🛡️ <strong>+${fci(item.armor)} Physical Armor</strong></span>
                    <span class="item-formula-tag">Tier ${EquipmentFactory.getItemTier(item)}</span>
                </div>
            `;
        } else if (item.magicArmor > 0) {
            primaryRowHtml = `
                <div class="item-primary-power">
                    <span class="power-main" title="+${item.magicArmor.toLocaleString()} Magic Armor">🔮 <strong>+${fci(item.magicArmor)} Magic Armor</strong></span>
                    <span class="item-formula-tag">Tier ${EquipmentFactory.getItemTier(item)}</span>
                </div>
            `;
        }

        // 2. Color-Coded Chips for Flat Stat Bonuses, Stat Multipliers, Innate Bonuses, and Enhancements
        const chips = [];
        if (item.statBonuses && Object.keys(item.statBonuses).length > 0) {
            for (const [k, val] of Object.entries(item.statBonuses)) {
                if (typeof val === 'number' && val !== 0) {
                    chips.push(`<span class="item-chip chip-stat">${val > 0 ? '+' : ''}${val} ${k.toUpperCase()}</span>`);
                }
            }
        }
        if (item.statMultipliers && Object.keys(item.statMultipliers).length > 0) {
            for (const [k, val] of Object.entries(item.statMultipliers)) {
                if (typeof val === 'number' && val !== 1) {
                    chips.push(`<span class="item-chip chip-mult">${k.toUpperCase()} ×${Number(val).toFixed(2)}</span>`);
                }
            }
        }
        for (const bBadge of this.getItemInnateBonusBadgeList(item)) {
            chips.push(`<span class="item-chip chip-bonus">${bBadge}</span>`);
        }
        if (item.enhancements && item.enhancements.length > 0) {
            for (const e of item.enhancements) {
                const enhLabel = e === 'enchanted' ? 'ENCHANTED (-50% EXP)' : e.toUpperCase();
                chips.push(`<span class="item-chip chip-enh">✨ ${enhLabel}</span>`);
            }
        }
        const chipsRowHtml = chips.length > 0 ? `<div class="item-chips-wrap">${chips.join('')}</div>` : '';

        // 3. Level-Up Upgrades Breakdown (if leveled) & Optional Item EXP Progress Bar
        const upgShort = (typeof EquipmentFactory !== 'undefined' && typeof EquipmentFactory.formatItemUpgradesShort === 'function')
            ? EquipmentFactory.formatItemUpgradesShort(item)
            : '';
        const levelUpgradesHtml = upgShort
            ? `<div class="item-subpower-line" style="color:#ffd042;">🔼 <strong>Lv.${item.level || 1} Upgrades:</strong> ${upgShort}</div>`
            : '';

        let expBarHtml = '';
        if (showExpBar) {
            const curExp = round1(item.exp || 0);
            const reqExp = Math.max(1, round1(item.expToNextLevel || 100));
            const pct = Math.max(0, Math.min(100, (curExp / reqExp) * 100));
            const tier = EquipmentFactory.getItemTier(item);
            expBarHtml = `
                <div class="item-exp-row">
                    <div class="item-exp-track"><div class="item-exp-fill" style="width:${pct}%"></div></div>
                    <span class="item-exp-label" title="EXP ${fmt1(curExp)} / ${fmt1(reqExp)}">EXP ${fc(curExp)} / ${fc(reqExp)} (Tier ${tier})</span>
                </div>
            `;
        }

        // 4. Optional Quick Comparison vs Equipped
        const compareHtml = showComparison ? this.buildQuickItemDeltaHtml(item, preferSlot) : '';

        return `
            <div class="item-structured-stats">
                ${primaryRowHtml}
                ${levelUpgradesHtml}
                ${chipsRowHtml}
                ${expBarHtml}
                ${compareHtml}
            </div>
        `;
    }

    renderShopItemCard(item, shopKey, idx) {
        const unlocked = this.isEquipmentUnlockMet(item.unlockBoss);
        const discountedCost = this.player.getDiscountedCost(item.cost);
        const canAfford = this.player.gold >= discountedCost;
        const lockNote = !unlocked ? `<div class="shop-lock-banner">${this.getUnlockRequirementText(item.unlockBoss)}</div>` : '';

        const isExactEquipped = this.player.hasExactItemEquipped(item);
        const curEnhSig = EquipmentFactory.getEnhancementSignature(item);
        const isPurchasedAtCurEnh = (item.purchasedEnhancementSig !== undefined && item.purchasedEnhancementSig === curEnhSig) ||
            this.player.hasExactItemInSlotInventory(item);

        const isNewlyEnhanced = (this.lastRerollBiome === this.currentTownBiome) && this.lastRerollHighlightUids && this.lastRerollHighlightUids.has(item.uid);
        const newEnhList = isNewlyEnhanced && this.lastRerollAddedMap ? (this.lastRerollAddedMap[item.uid] || []) : [];
        const newEnhBadgeHtml = isNewlyEnhanced
            ? `<span class="shop-new-enh-badge">✨ ${newEnhList.length > 0 ? newEnhList.map(e => `+${e.toUpperCase()}`).join(' ') : 'NEW!'}</span>`
            : '';

        const isGrayedOut = isExactEquipped || isPurchasedAtCurEnh;
        let stateClasses = unlocked ? 'unlocked' : 'locked';
        if (isNewlyEnhanced) stateClasses += ' newly-enhanced';
        if (isGrayedOut) {
            stateClasses += ' grayed-out';
            if (isExactEquipped) stateClasses += ' is-equipped';
            else stateClasses += ' is-purchased';
        }

        const costLabel = `${fci(discountedCost)}g`;
        const blockedByTitanGrip = this.player.isWeaponBlockedByTitanGrip(item);
        let btnLabel = '';
        let btnDisabled = false;
        if (isExactEquipped) {
            btnLabel = '✓ EQUIPPED';
            btnDisabled = true;
        } else if (isPurchasedAtCurEnh) {
            btnLabel = 'Purchased (In Bag)';
            btnDisabled = true;
        } else if (!unlocked) {
            btnLabel = '🔒 Locked';
            btnDisabled = true;
        } else if (blockedByTitanGrip) {
            btnLabel = "🚫 Sealed (Titan's Grip)";
            btnDisabled = true;
        } else if (!canAfford) {
            btnLabel = `Need ${costLabel}`;
            btnDisabled = true;
        } else {
            btnLabel = `Buy & Equip (${costLabel})`;
            btnDisabled = false;
        }

        const slotOrHand = this.getItemSlotOrHandednessLabel(item);
        const lvlBadge = this.formatItemLevelBadgeHtml(item);
        const canBuyOffHand = !btnDisabled && !blockedByTitanGrip && (item.canOffHand || (this.player.canDualWield2H && item.slot === 'mainHand')) && this.isEquipmentUnlockMet('Plains');
        const offHandBtnHtml = canBuyOffHand ? `
            <button type="button" class="secondary-btn shop-buy-offhand-btn" data-shop-buy-idx="${idx}" data-shop-buy-slot="offHand" title="Buy and equip directly in your Off-Hand (0.5x damage + full innate bonuses)">
                Off-Hand (0.5×)
            </button>
        ` : '';

        return `
            <div class="shop-item-card ${stateClasses}">
                <div class="shop-item-top">
                    <span class="shop-item-title-wrap">
                        ${item.icon} <strong>${item.name}</strong>
                        ${newEnhBadgeHtml}
                        ${lvlBadge}
                        <span class="item-slot-badge">${slotOrHand}</span>
                    </span>
                    <span class="shop-item-top-right">
                        <span class="compare-trigger-box hoverable-info" data-tooltip="shop-item-${shopKey}-${idx}">⚖️ Compare</span>
                        <span class="gold-val" title="${discountedCost.toLocaleString()}g">${costLabel}</span>
                    </span>
                </div>
                ${this.renderItemCardStatsHtml(item, { showComparison: !isExactEquipped, showExpBar: false })}
                ${lockNote}
                <div class="shop-card-actions">
                    <button type="button" class="primary-btn shop-buy-btn" data-shop-buy-idx="${idx}" data-shop-buy-slot="${item.slot}" ${btnDisabled ? 'disabled' : ''}>
                        ${btnLabel}
                    </button>
                    ${offHandBtnHtml}
                </div>
            </div>
        `;
    }

    bindShopBuyButtons(itemList) {
        if (!this.townTabContent) return;
        this.townTabContent.querySelectorAll('[data-shop-buy-idx]').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.getAttribute('data-shop-buy-idx'), 10);
                const targetSlot = btn.getAttribute('data-shop-buy-slot') || null;
                const item = itemList[idx];
                if (!item) return;
                if (!this.isEquipmentUnlockMet(item.unlockBoss)) return;
                if (this.player.hasExactItemEquipped(item)) return;
                const curEnhSig = EquipmentFactory.getEnhancementSignature(item);
                if ((item.purchasedEnhancementSig !== undefined && item.purchasedEnhancementSig === curEnhSig) ||
                    this.player.hasExactItemInSlotInventory(item)) {
                    return;
                }

                const effectiveCost = this.player.getDiscountedCost(item.cost);
                if (this.player.gold < effectiveCost) return;

                this.player.gold -= effectiveCost;
                item.purchasedEnhancementSig = curEnhSig;

                const baseEquipExp = EquipmentFactory.getBaseExpForItem(item);
                const purchasedCopy = Object.assign({}, item, {
                    uid: `item_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
                    level: 1,
                    exp: 0,
                    totalExp: 0,
                    expToNextLevel: baseEquipExp,
                    upgradeHistory: [],
                    enhancements: [...(item.enhancements || [])],
                    statBonuses: item.statBonuses ? { ...item.statBonuses } : {},
                    statMultipliers: item.statMultipliers ? { ...item.statMultipliers } : {},
                    innateBonuses: item.innateBonuses ? JSON.parse(JSON.stringify(item.innateBonuses)) : {}
                });
                const canUseInOff = !!(purchasedCopy.canOffHand || (this.player.canDualWield2H && purchasedCopy.slot === 'mainHand'));
                const equipSlot = (targetSlot === 'offHand' && canUseInOff) ? 'offHand' : purchasedCopy.slot;
                const prevItem = this.player.equipment[equipSlot];
                const didEquip = this.player.equipItem(purchasedCopy, equipSlot);
                if (!didEquip) {
                    this.player.addItemToSlotInventory(purchasedCopy);
                }
                if (window.soundManager) window.soundManager.playBuy();
                if (didEquip) {
                    const movedNote = prevItem ? ` (${prevItem.name} Lv.${prevItem.level || 1} moved to inventory)` : '';
                    const handNote = equipSlot === 'offHand' && canUseInOff ? ' in Off-Hand (0.5× Dmg)' : '';
                    this.addWorldLog(`🛒 Purchased & equipped ${purchasedCopy.name} (Lv.1, 0/100 EXP)${handNote}${movedNote}!`);
                } else {
                    this.addWorldLog(`🛒 Purchased ${purchasedCopy.name} (stored in inventory — slot is bound by the Djinn)!`);
                }
                this.updateUI();
                this.renderTownTabContent();
            });
        });
    }

    drinkHealingPotion() {
        if (this.player.potions <= 0) return;
        const eff = this.player.consumeLowestTierPotion();
        if (!eff) return;
        if (window.soundManager) window.soundManager.playBuy();
        const shieldMsg = eff.shieldCount > 0
            ? ` & +${fmt1(eff.totalShield)} Life Shield${eff.shieldCount > 1 ? ` (${eff.shieldCount} layers)` : ''}`
            : '';
        this.addWorldLog(`🧪 Drank ${eff.potionName} (+${fmt1(eff.healed)} HP${shieldMsg})!`);
        if (this.combatEngine && this.combatEngine.isCombatActive) {
            this.combatEngine.updateCombatVitalsUI();
        }
        this.updateUI();
        if (this.townModal && this.townModal.classList.contains('active')) {
            this.renderTownTabContent();
        }
    }

    sellLesserPotionsAction() {
        if (!this.player) return;
        const res = this.player.sellLesserPotions();
        if (!res || res.soldCount <= 0) return;
        if (window.soundManager) window.soundManager.playBuy();
        this.addWorldLog(`💰 Sold ${res.soldCount}× Lesser Potion${res.soldCount > 1 ? 's' : ''} for +${res.goldGained}g (original cost)!`);
        this.updateUI();
        if (this.townModal && this.townModal.classList.contains('active')) {
            this.renderTownTabContent();
        }
    }

    // =========================================================================
    // BOSS DEFEAT, LAIR ENTRY CYCLE (FORSAKEN HERO), TRUE ENDING & DJINN 5-WISH SYSTEM
    // =========================================================================
    handleBossDefeated(bossMob) {
        const biome = (bossMob && bossMob.bossBiome) ? bossMob.bossBiome : BIOMES.PLAINS;
        this.gameMap.setBossDefeated(biome, true);
        if (biome === BIOMES.PLAINS) {
            this.runState.townVisitedAfterPlainsBoss = true;
        }

        if (typeof this.gameMap.buffRemainingShrines === 'function') {
            this.gameMap.buffRemainingShrines();
        }
        this.addWorldLog(`⛩️ Evil is purged from the world. The remaining shrines grow stronger.`);

        const unlockMsg = EquipmentFactory.getBossShopUnlockMessage(biome);
        this.addWorldLog(`🔓 ${unlockMsg}`);

        if (biome === BIOMES.MOUNTAINS) {
            this.pendingLairEntryPrompt = true;
            this.addWorldLog(`👑 All enemies across all 5 regions now fall automatically before you!`);
        }
    }

    getCurrentMountainsBossLabel() {
        return this.runState && this.runState.forsakenHeroBoss ? 'Forsaken Hero' : 'Ancient Dragon';
    }

    openLairEntryPromptModal() {
        if (!this.lairEntryModal) return;
        this.heldDirections = [];
        this.hideHoverBox();
        const isForsaken = !!(this.runState && this.runState.forsakenHeroBoss);
        const bossLabel = isForsaken ? 'Forsaken Hero' : 'Ancient Dragon';
        const bossFull = isForsaken && this.runState.forsakenHeroBoss.heroName
            ? `Forsaken Hero (${this.runState.forsakenHeroBoss.heroName})`
            : bossLabel;

        if (this.lairEntryTitle) {
            this.lairEntryTitle.textContent = isForsaken
                ? `👑 Enter the Forsaken Hero's Lair?`
                : `🐉 Enter the Ancient Dragon's Lair?`;
        }
        if (this.lairEntryBody) {
            this.lairEntryBody.innerHTML = `
                <p>The <strong>${bossFull}</strong> lies defeated at your feet. Beyond the shattered summit archway yawns the entrance to the <strong>${bossLabel}'s lair</strong>, gleaming with unfathomable gold and ancient power.</p>
                <p style="color:#8e9ab0;font-size: 18px; font-family: var(--type-bold);">Do you want to enter the <strong>${bossLabel}'s lair</strong>?</p>
            `;
        }
        if (this.lairEntryActions) {
            this.lairEntryActions.innerHTML = `
                <button type="button" id="btn-lair-decline" class="secondary-btn">🚶 No — Remain in the World</button>
                <button type="button" id="btn-lair-enter" class="primary-btn">👑 Yes — Enter the Lair</button>
            `;
            const btnNo = document.getElementById('btn-lair-decline');
            const btnYes = document.getElementById('btn-lair-enter');
            if (btnNo) {
                btnNo.addEventListener('click', () => {
                    this.runState.declinedLairAfterVictory = true;
                    this.lairEntryModal.classList.remove('active');
                    this.addWorldLog(`🚶 You step back from the ${bossLabel}'s lair. You may roam freely (all foes are insta-defeated) or return here anytime.`);
                    this.saveGameState();
                });
            }
            if (btnYes) {
                btnYes.addEventListener('click', () => {
                    this.renderLairDescentScreen();
                });
            }
        }
        this.lairEntryModal.classList.add('active');
    }

    renderLairDescentScreen() {
        const isForsaken = !!(this.runState && this.runState.forsakenHeroBoss);
        const bossLabel = isForsaken ? 'Forsaken Hero' : 'Ancient Dragon';
        const nextCycleNum = (this.runState.lairCyclesCount || 0) + 1;
        const dragonHpMin = 1 + (GAME_CONFIG.enemies.ancient_dragon.traitPoints * 4);
        const dragonHpMax = 1 + (GAME_CONFIG.enemies.ancient_dragon.traitPoints * 5);

        if (this.lairEntryTitle) {
            this.lairEntryTitle.textContent = `👑 The Hoard Claims Its New Master`;
        }
        const cheekyHintHtml = nextCycleNum >= 2
            ? `<div class="lair-cheeky-hint">…If only there were a way to end the cycle of destruction…</div>`
            : '';

        if (this.lairEntryBody) {
            this.lairEntryBody.innerHTML = `
                <div class="lair-descent-quote">
                    You descend into the ${bossLabel}'s lair. Mountains of gold, priceless relics, and pulsing tides of ancient power surround you. You have defeated the ${bossLabel} and claimed all that it owned… and it feels… <strong>good</strong>.
                </div>
                <p>The darkness of the summit coils around <strong>${this.player.name}</strong>. Your gear, your stats, your strength—everything you forged now crowns the Mountains as the new <strong>Forsaken Hero</strong> (infused with ${dragonHpMin.toLocaleString()}–${dragonHpMax.toLocaleString()} HP).</p>
                <p style="color:#8e9ab0;font-size: 18px; font-family: var(--type-bold);">A new era begins. Another adventurer will rise south of Oakhaven to challenge the <strong>Forsaken Hero</strong>.</p>
                ${cheekyHintHtml}
            `;
        }
        if (this.lairEntryActions) {
            this.lairEntryActions.innerHTML = `
                <button type="button" id="btn-lair-ascend-confirm" class="primary-btn full-width">👑 Become the Forsaken Hero (Start New Era)</button>
            `;
            const btnAscend = document.getElementById('btn-lair-ascend-confirm');
            if (btnAscend) {
                btnAscend.addEventListener('click', () => this.completeForsakenHeroAscension());
            }
        }
    }

    completeForsakenHeroAscension() {
        const snapshot = MobFactory.createForsakenHeroSnapshot(this.player);
        const nextCycleCount = (this.runState.lairCyclesCount || 0) + 1;

        if (this.lairEntryModal) this.lairEntryModal.classList.remove('active');
        if (this.townModal) this.townModal.classList.remove('active');
        if (this.inventoryModal) this.inventoryModal.classList.remove('active');
        if (this.worldMapModal) this.worldMapModal.classList.remove('active');

        // Start a New Game cycle where the previous victorious player is now the Mountains Boss ("Forsaken Hero")!
        this.gameMap = new GameMap(111, 111);
        this.runState = this.createDefaultRunState();
        this.runState.forsakenHeroBoss = snapshot;
        this.runState.lairCyclesCount = nextCycleCount;
        this.runState.hasSeenHelpGuide = true;
        this.gameMap.setMountainsBossInfo(snapshot);

        this.regenerateAllTownShops();
        this.lastGoodmanDialogue = null;
        this.worldLogMessages = [];
        this.activeEncounterLogEntry = null;
        this.pendingSpecialEvent = null;
        this.pendingLairEntryPrompt = false;
        this.stepsSinceLastCombat = 0;
        this.isPlayerDead = false;
        this.awaitingNewHeroAfterDeath = true;

        this.player = new Player(this.gameMap.playerSpawn.x, this.gameMap.playerSpawn.y, 'Wanderer');
        this.gameMap.revealShrinesInViewport(this.player.x, this.player.y);
        this.renderWorldLog();
        this.renderAdminPanel();
        this.updateUI();
        this.syncAdminPanel();
        this.saveGameState(true);
        this.openCharacterCreationModal(false);
    }

    triggerTrueEnding() {
        this.heldDirections = [];
        this.hideHoverBox();
        if (this.specialEventModal) this.specialEventModal.classList.remove('active');
        if (this.lairEntryModal) this.lairEntryModal.classList.remove('active');

        this.player.markDjinnWishUsed('wish_death');
        if (window.soundManager) window.soundManager.playQuestFanfare();

        const p = this.player;
        const bossLabel = this.getCurrentMountainsBossLabel();
        const cyclesBroken = (this.runState.lairCyclesCount || 0) + 1;
        const weaponStr = p.weapon ? `${p.weapon.name} Lv.${p.weapon.level || 1}` : 'Fists';
        const ohStr = p.offHandWeapon ? ` + ${p.offHandWeapon.name} Lv.${p.offHandWeapon.level || 1}` : (p.equippedShield ? ` + ${p.equippedShield.name}` : '');

        if (this.trueEndingTitle) {
            this.trueEndingTitle.textContent = `🕊️ The Cycle Ends — True Ending`;
        }
        if (this.trueEndingBody) {
            this.trueEndingBody.innerHTML = `
                <div class="true-ending-epilogue">
                    Having vanquished the <strong>${bossLabel}</strong> and turned away from the cursed riches of the summit lair, <strong>${p.name}</strong> sought out the Djinn one final time and made the ultimate sacrifice.<br><br>
                    With your final breath, no new tyrant rises atop the Mountains. The shadow lifts from the Plains, Forest, Desert, Hills, and alpine peaks. <strong>The world returns to lasting peace</strong>, and songs of the legendary hero <strong>${p.name}</strong> are honored in Oakhaven for generations to come.
                </div>
                <div class="true-ending-stats-grid">
                    <div>🧙 Legendary Hero: <strong>${p.name} (Lv. ${p.level})</strong></div>
                    <div>👑 Final Foe Slain: <strong>${bossLabel}</strong></div>
                    <div>⭐ Total EXP: <strong>${fmt1(p.totalExp)}</strong></div>
                    <div>🔄 Cycles Ended: <strong>${cyclesBroken}</strong></div>
                    <div>⚔️ Final Loadout: <strong>${weaponStr}${ohStr}</strong></div>
                    <div>🪦 Fallen Predecessors: <strong>${this.runState.deathCount}</strong></div>
                    <div>💪 Combat Stats: <strong>STR ${p.str} • DEX ${p.dex} • INT ${p.int}</strong></div>
                    <div>❤️ Utility Stats: <strong>CON ${p.con} • CHA ${p.cha} • WIZ ${p.wiz}</strong></div>
                </div>
            `;
        }
        this.addWorldLog(`🕊️ TRUE ENDING ACHIEVED! ${p.name} sacrificed their life to end the cycle forever. Peace returns to the realm!`);
        this.clearSavedGameState();
        this.autoSaveReady = false;
        if (this.trueEndingModal) {
            this.trueEndingModal.classList.add('active');
        }
    }

    // Wish for Death (when Mountains Boss is NOT defeated):
    // Silently ends the run and places the hero's body at the tile just south of Oakhaven (24, 83)!
    triggerDjinnDeathWish() {
        this.heldDirections = [];
        this.hideHoverBox();
        if (this.specialEventModal) this.specialEventModal.classList.remove('active');
        this.player.markDjinnWishUsed('wish_death');
        this.player.isFlying = false;

        // Place hero at the tile just south of Oakhaven (Oakhaven is (24, 82) -> (24, 83))
        const oakhaven = this.gameMap.towns[BIOMES.PLAINS] || { x: 24, y: 82 };
        const dropX = oakhaven.x;
        const dropY = oakhaven.y + 1;

        const { lootItems, hadGoodmanKnife } = this.player.extractCorpseLootOnDeath();
        if (hadGoodmanKnife) {
            this.runState.knifeRetrievedFrom = this.player.name;
        }
        const corpseEntry = this.gameMap.addCorpse(
            dropX,
            dropY,
            this.player.name,
            lootItems,
            this.player.gold,
            null,
            this.player.appearance
        );

        this.runState.deathCount += 1;
        this.runState.deathHistory.push(this.buildFallenHeroRecord(corpseEntry, null, hadGoodmanKnife));

        this.player.currentHp = 0;
        this.isPlayerDead = true;
        this.awaitingNewHeroAfterDeath = false;
        if (window.soundManager) window.soundManager.playGameOver();

        this.addWorldLog(`💀 The Djinn granted ${this.player.name}'s wish for death...`);
        if (this.deathMessage) {
            this.lastDeathSummaryHtml = `<strong>${this.player.name}</strong> (Lv. ${this.player.level}) wished for death before the Djinn, and the wish was granted.<br>Total EXP: ${fmt1(this.player.totalExp)} • Deaths this session: ${this.runState.deathCount}`;
            this.deathMessage.innerHTML = this.lastDeathSummaryHtml;
        }
        this.updateUI();
        this.syncAdminPanel();
        this.saveGameState();
        if (this.deathModal) {
            this.deathModal.classList.add('active');
        }
    }

    queueDjinnWishEvent() {
        const randWild = DJINN_WILDCARD_POOL[Math.floor(Math.random() * DJINN_WILDCARD_POOL.length)];
        this.pendingSpecialEvent = {
            type: 'djinn',
            wildcardId: randWild ? randWild.id : DJINN_WILDCARD_POOL[0].id
        };
    }

    queueTitanAncientEvent() {
        this.pendingSpecialEvent = { type: 'titan' };
    }

    openPendingSpecialEventModal() {
        if (!this.pendingSpecialEvent || !this.specialEventModal) return false;
        const ev = this.pendingSpecialEvent;
        this.pendingSpecialEvent = null;

        if (ev.type === 'djinn') {
            const wildcardId = ev.wildcardId || DJINN_WILDCARD_POOL[Math.floor(Math.random() * DJINN_WILDCARD_POOL.length)].id;
            this.renderDjinnMainWishScreen(wildcardId);
            this.specialEventModal.classList.add('active');
            return true;
        }

        if (ev.type === 'titan') {
            const equippedItems = EQUIPMENT_SLOT_DEFS
                .map(s => ({ slotDef: s, item: this.player.equipment[s.key] }))
                .filter(entry => entry.item);

            if (equippedItems.length === 0) {
                this.addWorldLog(`⚡ The Titan's Ancient power dissipates (no equipment worn to imbue).`);
                return false;
            }

            this.specialEventTitle.textContent = `⚡ Titan's Ancient Blessing`;
            this.specialEventDesc.textContent = `Choose one of your equipped items to imbue with the "Ancient" attribute (+25% power):`;
            this.specialEventOptions.innerHTML = equippedItems.map((entry, idx) => `
                <button type="button" class="level-stat-choice-btn" data-ancient-idx="${idx}">
                    <div class="stat-choice-header">
                        <span>${entry.item.icon} ${entry.item.name}</span>
                        <span class="stat-choice-values">${entry.slotDef.label}</span>
                    </div>
                    <div class="modal-desc">${this.describeItemStatsShort(entry.item)}</div>
                </button>
            `).join('');

            this.specialEventOptions.querySelectorAll('[data-ancient-idx]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const idx = parseInt(btn.getAttribute('data-ancient-idx'), 10);
                    const chosen = equippedItems[idx];
                    if (chosen && chosen.item) {
                        EquipmentFactory.applyEnhancementToItem(chosen.item, 'ancient');
                        this.addWorldLog(`⚡ Imbued ${chosen.item.name} with the Ancient enhancement!`);
                    }
                    this.specialEventModal.classList.remove('active');
                    this.updateUI();
                });
            });

            this.specialEventModal.classList.add('active');
            return true;
        }

        return false;
    }

    renderDjinnMainWishScreen(wildcardId) {
        const p = this.player;
        const wildcardDef = DJINN_WILDCARD_POOL.find(w => w.id === wildcardId) || DJINN_WILDCARD_POOL[0];
        const equippedGearCount = EQUIPMENT_SLOT_DEFS.filter(s => !!p.equipment[s.key]).length;

        if (this.specialEventTitle) {
            this.specialEventTitle.textContent = `🧞 The Djinn's Wish (${p.djinnWishesGranted} / 3)`;
        }
        if (this.specialEventDesc) {
            this.specialEventDesc.textContent = `Choose 1 of 5 wishes. Each wish can only be claimed once per run:`;
        }

        const fixedButtonsHtml = DJINN_WISH_POOL.map(w => {
            const alreadyUsed = p.hasUsedDjinnWish(w.id);
            const noGearBlocked = (w.id === 'all_enhancements' && equippedGearCount === 0);
            const isDisabled = alreadyUsed || noGearBlocked;
            const statusTag = alreadyUsed
                ? `<span class="wish-tag used">✓ Used This Run</span>`
                : (noGearBlocked ? `<span class="wish-tag used">Equip Gear First</span>` : '');
            return `
                <button type="button" class="level-stat-choice-btn ${isDisabled ? 'wish-used' : ''}" data-djinn-wish="${w.id}" ${isDisabled ? 'disabled' : ''}>
                    <div class="stat-choice-header">
                        <span>${w.icon} ${w.title}</span>
                        ${statusTag}
                    </div>
                    <div class="modal-desc">${w.desc}</div>
                </button>
            `;
        }).join('');

        const wildUsed = p.hasUsedDjinnWish('wildcard');
        const wildTag = wildUsed
            ? `<span class="wish-tag used">✓ Wildcard Used</span>`
            : `<span class="wish-tag wildcard">✨ Random Wildcard</span>`;
        const wildcardBtnHtml = `
            <button type="button" class="level-stat-choice-btn wish-wildcard ${wildUsed ? 'wish-used' : ''}" data-djinn-wish="wildcard" ${wildUsed ? 'disabled' : ''}>
                <div class="stat-choice-header">
                    <span>${wildcardDef.icon} ${wildcardDef.title}</span>
                    ${wildTag}
                </div>
                <div class="modal-desc">${wildcardDef.desc}</div>
            </button>
        `;

        this.specialEventOptions.innerHTML = fixedButtonsHtml + wildcardBtnHtml;

        this.specialEventOptions.querySelectorAll('[data-djinn-wish]').forEach(btn => {
            btn.addEventListener('click', () => {
                const wId = btn.getAttribute('data-djinn-wish');
                if (wId === 'reclaim_stats') {
                    const res = p.reclaimAllStatPoints();
                    this.specialEventModal.classList.remove('active');
                    if (window.soundManager) window.soundManager.playQuestFanfare();
                    this.addWorldLog(
                        `🔄 Djinn Wish (Reclaim All Skill Points): Refunded ${res.refunded} stat points! (Catch: level-ups no longer grant stat points.)`
                    );
                    this.updateUI();
                    this.syncAdminPanel();
                    this.saveGameState();
                    if (p.unspentStatPoints > 0) {
                        this.openLevelUpModal();
                    }
                } else if (wId === 'all_enhancements') {
                    this.renderDjinnEnhanceGearSubscreen(wildcardId);
                } else if (wId === 'wish_death') {
                    if (this.gameMap && this.gameMap.isBossDefeated(BIOMES.MOUNTAINS)) {
                        this.triggerTrueEnding();
                    } else {
                        this.triggerDjinnDeathWish();
                    }
                } else if (wId === 'master_attribute') {
                    this.renderDjinnMasterAttributeSubscreen(wildcardId);
                } else if (wId === 'wildcard') {
                    const res = p.applyWildcardWish(wildcardDef.id);
                    this.specialEventModal.classList.remove('active');
                    if (window.soundManager) window.soundManager.playQuestFanfare();
                    if (res) {
                        this.addWorldLog(`✨ Djinn Wildcard (${res.title}): ${res.detailMsg}`);
                    }
                    this.updateUI();
                    this.syncAdminPanel();
                    this.saveGameState();
                    if (p.unspentStatPoints > 0) {
                        this.openLevelUpModal();
                    }
                }
            });
        });
    }

    renderDjinnEnhanceGearSubscreen(wildcardId) {
        const p = this.player;
        const equippedList = EQUIPMENT_SLOT_DEFS
            .map(s => ({ slotDef: s, item: p.equipment[s.key] }))
            .filter(entry => !!entry.item);

        if (this.specialEventTitle) {
            this.specialEventTitle.textContent = `👑 Crown of Perfection — Choose 1 Equipped Item`;
        }
        if (this.specialEventDesc) {
            this.specialEventDesc.textContent = `Adds ALL enhancements (Brutal, Enchanted, Masterwork, Runic, Ancient). Warning: the chosen item becomes permanently bound and can NEVER be unequipped!`;
        }

        this.specialEventOptions.innerHTML = equippedList.map(entry => `
            <button type="button" class="level-stat-choice-btn" data-djinn-enh-slot="${entry.slotDef.key}">
                <div class="stat-choice-header">
                    <span>${entry.item.icon} ${entry.item.name} (Lv.${entry.item.level || 1})</span>
                    <span class="stat-choice-values">${entry.slotDef.label}</span>
                </div>
                <div class="modal-desc">${this.describeItemStatsShort(entry.item)}</div>
            </button>
        `).join('') + `<button type="button" id="btn-djinn-back" class="secondary-btn wish-back-btn">← Back to Wishes</button>`;

        this.specialEventOptions.querySelectorAll('[data-djinn-enh-slot]').forEach(btn => {
            btn.addEventListener('click', () => {
                const slotKey = btn.getAttribute('data-djinn-enh-slot');
                const updated = p.applyAllEnhancementsWish(slotKey);
                this.specialEventModal.classList.remove('active');
                if (window.soundManager) window.soundManager.playQuestFanfare();
                if (updated) {
                    this.addWorldLog(`👑 Djinn Wish (Crown of Perfection): ${updated.name} received ALL 5 enhancements and is now permanently bound!`);
                }
                this.updateUI();
                this.syncAdminPanel();
                this.saveGameState();
                if (p.unspentStatPoints > 0) {
                    this.openLevelUpModal();
                }
            });
        });

        const btnBack = document.getElementById('btn-djinn-back');
        if (btnBack) {
            btnBack.addEventListener('click', () => this.renderDjinnMainWishScreen(wildcardId));
        }
    }

    renderDjinnMasterAttributeSubscreen(wildcardId) {
        const p = this.player;
        if (this.specialEventTitle) {
            this.specialEventTitle.textContent = `🎯 Master One Attribute — Choose Your Focus`;
        }
        if (this.specialEventDesc) {
            this.specialEventDesc.textContent = `Gear with this attribute funnels ALL attribute upgrade levels into it. Gear without it loses its attribute upgrade levels, and future gear level-ups can only upgrade this attribute or base stats.`;
        }

        const attrKeys = Object.keys(INNATE_BONUS_DEFS);
        const gridHtml = `<div class="wish-subgrid">` + attrKeys.map(ak => {
            const def = INNATE_BONUS_DEFS[ak];
            return `
                <button type="button" class="level-stat-choice-btn" data-djinn-attr="${ak}" style="padding:9px 10px;">
                    <div class="stat-choice-header" style="padding-bottom:4px;">
                        <span style="font-size: 18px; font-family: var(--type-bold);">${def.icon} ${def.name}</span>
                    </div>
                    <div class="modal-desc" style="font-size: 18px; font-family: var(--type-bold);">${def.desc}</div>
                </button>
            `;
        }).join('') + `</div><button type="button" id="btn-djinn-back" class="secondary-btn wish-back-btn">← Back to Wishes</button>`;

        this.specialEventOptions.innerHTML = gridHtml;

        this.specialEventOptions.querySelectorAll('[data-djinn-attr]').forEach(btn => {
            btn.addEventListener('click', () => {
                const attrKey = btn.getAttribute('data-djinn-attr');
                const def = INNATE_BONUS_DEFS[attrKey];
                const res = p.applyMasteredAttributeWish(attrKey);
                this.specialEventModal.classList.remove('active');
                if (window.soundManager) window.soundManager.playQuestFanfare();
                if (res && def) {
                    this.addWorldLog(
                        `🎯 Djinn Wish (Master ${def.name}): Funneled +${res.totalTransferred} attribute level${res.totalTransferred === 1 ? '' : 's'} into ${def.name} (${res.totalLost} stripped from non-${def.name} gear)!`
                    );
                }
                this.updateUI();
                this.syncAdminPanel();
                this.saveGameState();
                if (p.unspentStatPoints > 0) {
                    this.openLevelUpModal();
                }
            });
        });

        const btnBack = document.getElementById('btn-djinn-back');
        if (btnBack) {
            btnBack.addEventListener('click', () => this.renderDjinnMainWishScreen(wildcardId));
        }
    }

    handleCombatEnd() {
        this.hideHoverBox();
        this.updateUI();
        this.syncAdminPanel();
        this.saveGameState();

        if (!this.player.isAlive()) return;

        // 0. If the Mountains Boss (Ancient Dragon / Forsaken Hero) was just defeated, prompt to enter the lair!
        if (this.pendingLairEntryPrompt) {
            this.pendingLairEntryPrompt = false;
            this.openLairEntryPromptModal();
            return;
        }

        // 1. Check if a Special Event Modal (Djinn Wish / Titan Ancient Blessing) is queued
        if (this.openPendingSpecialEventModal()) {
            return;
        }

        // 2. Check if player has queued level-up stat selections
        if (this.player.unspentStatPoints > 0) {
            this.openLevelUpModal();
        }
    }

    handlePlayerDeath(killer) {
        this.heldDirections = [];
        this.hideHoverBox();
        this.syncRunStateMilestones();

        const deathTile = this.gameMap ? this.gameMap.getTile(this.player.x, this.player.y) : null;
        if ((killer && killer.isBoss) || (deathTile && deathTile.type === TILE_TYPES.BOSS_LAIR)) {
            this.runState.everDiedToBoss = true;
        }

        // Extract corpse loot (Up to 3 random EQUIPPED items reset to Lv.1 / 0 EXP; EXCLUDING Goodman's Knife!)
        const { lootItems, hadGoodmanKnife } = this.player.extractCorpseLootOnDeath();
        if (hadGoodmanKnife) {
            this.runState.knifeRetrievedFrom = this.player.name;
        }

        // Place corpse on map (if on world spawn, addCorpse shifts it 1 tile right) with gold, appearance & killer guardian
        const corpseEntry = this.gameMap.addCorpse(
            this.player.x,
            this.player.y,
            this.player.name,
            lootItems,
            this.player.gold,
            killer,
            this.player.appearance
        );

        // Record fallen character & full visual look in runState for the Fallen Adventurer Log
        this.runState.deathCount += 1;
        this.runState.deathHistory.push(this.buildFallenHeroRecord(corpseEntry, killer, hadGoodmanKnife));

        if (killer) {
            const prefix = this.getMobArticlePrefix(killer);
            const deathMsg = `☠️ ${prefix} appeared, and you were slain in battle at (${corpseEntry.x}, ${corpseEntry.y}).`;
            if (this.activeEncounterLogEntry && this.worldLogMessages.includes(this.activeEncounterLogEntry)) {
                this.activeEncounterLogEntry.text = deathMsg;
                this.renderWorldLog();
            } else {
                this.addWorldLog(deathMsg);
            }
            this.activeEncounterLogEntry = null;
        }

        this.isPlayerDead = true;
        this.awaitingNewHeroAfterDeath = false;

        if (this.deathMessage) {
            const killerName = killer ? killer.name : 'an enemy';
            const droppedSummary = lootItems.length > 0
                ? `${lootItems.length} random equipped item${lootItems.length === 1 ? '' : 's'} (reset to Lv.1): ${lootItems.map(i => i.name).join(', ')}`
                : 'no equipped gear dropped';
            const corpseNote = `<br><small>🪦 Your body rests at (${corpseEntry.x}, ${corpseEntry.y}) (${droppedSummary}; ${this.player.gold}g carried).</small>`;
            this.lastDeathSummaryHtml = `<strong>${this.player.name}</strong> (Lv. ${this.player.level}) was slain by <strong>${killerName}</strong>.<br>Total EXP: ${fmt1(this.player.totalExp)} • Deaths this session: ${this.runState.deathCount}${corpseNote}`;
            this.deathMessage.innerHTML = this.lastDeathSummaryHtml;
        }
        this.updateUI();
        this.syncAdminPanel();
        this.saveGameState();
        if (this.deathModal) {
            this.deathModal.classList.add('active');
        }
    }

    // =========================================================================
    // HOVER INFO BOX SYSTEM (IN-DEPTH DETAILS & FORMULAS ON HOVER)
    // =========================================================================
    setupHoverTooltips() {
        this._lastTouchTs = 0;
        document.addEventListener('touchstart', () => {
            this._lastTouchTs = Date.now();
        }, { passive: true });

        document.addEventListener('mouseover', (e) => {
            // Suppress synthetic touch-hover so tapping buttons on mobile never leaves a sticky tooltip
            if (Date.now() - (this._lastTouchTs || 0) < 700) return;
            const target = e.target.closest('[data-tooltip]');
            if (!target) return;
            this.activeTooltipTarget = target;
            const key = target.getAttribute('data-tooltip');
            const html = this.buildTooltipHtml(key);
            if (html && this.hoverInfoBox) {
                const isDiabloCompare = html.includes('diablo-compare-wrapper');
                this.hoverInfoBox.classList.toggle('is-diablo-compare', isDiabloCompare);
                this.hoverInfoBox.innerHTML = html;
                this.hoverInfoBox.style.display = 'block';
                this.positionHoverBox(e.clientX, e.clientY);
            }
        });

        document.addEventListener('mousemove', (e) => {
            if (Date.now() - (this._lastTouchTs || 0) < 700) return;
            if (this.hoverInfoBox && this.hoverInfoBox.style.display === 'block') {
                this.positionHoverBox(e.clientX, e.clientY);
            }
        });

        document.addEventListener('mouseout', (e) => {
            const target = e.target.closest('[data-tooltip]');
            if (!target) return;
            const related = e.relatedTarget ? e.relatedTarget.closest('[data-tooltip]') : null;
            if (related !== target) {
                this.hideHoverBox();
            }
        });

        // Mobile touch tap-to-inspect for Compare chips and non-button info boxes; tap anywhere else to dismiss
        document.addEventListener('click', (e) => {
            const isTouchDevice = (Date.now() - (this._lastTouchTs || 0) < 1200) ||
                (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(hover: none)').matches);
            if (!isTouchDevice) return;
            const target = e.target.closest('[data-tooltip]');
            if (!target) {
                this.hideHoverBox();
                return;
            }
            const key = target.getAttribute('data-tooltip') || '';
            const isCompareBadge = key.startsWith('shop-') || key.startsWith('compare-');
            const isButton = target.tagName === 'BUTTON' || !!target.closest('button');
            if (isButton && !isCompareBadge) {
                this.hideHoverBox();
                return;
            }
            if (this.activeTooltipTarget === target && this.hoverInfoBox && this.hoverInfoBox.style.display === 'block') {
                this.hideHoverBox();
                return;
            }
            const html = this.buildTooltipHtml(key);
            if (html && this.hoverInfoBox) {
                const isDiabloCompare = html.includes('diablo-compare-wrapper');
                this.activeTooltipTarget = target;
                this.hoverInfoBox.classList.toggle('is-diablo-compare', isDiabloCompare);
                this.hoverInfoBox.innerHTML = html;
                this.hoverInfoBox.style.display = 'block';
                const rect = target.getBoundingClientRect();
                this.positionHoverBox(rect.left + rect.width / 2, rect.bottom + 8);
            }
        });
    }

    positionHoverBox(clientX, clientY) {
        if (!this.hoverInfoBox) return;
        const pad = 14;
        const rect = this.hoverInfoBox.getBoundingClientRect();
        let left = clientX + pad;
        let top = clientY + pad;

        if (left + rect.width > window.innerWidth - 10) {
            left = Math.max(10, clientX - rect.width - pad);
        }
        if (top + rect.height > window.innerHeight - 10) {
            top = Math.max(10, clientY - rect.height - pad);
        }

        this.hoverInfoBox.style.left = `${left}px`;
        this.hoverInfoBox.style.top = `${top}px`;
    }

    hideHoverBox() {
        this.activeTooltipTarget = null;
        if (this.hoverInfoBox) {
            this.hoverInfoBox.style.display = 'none';
        }
    }

    getWeaponRelationNoteForStat(statKey) {
        const w = this.player.weapon;
        if (!w) return '';
        const notes = [];
        const maxStat = w.maxStat || w.primaryStat;
        const minStat = w.minStat || w.secondaryStat;
        const maxMod = w.effectiveMaxMod !== undefined ? w.effectiveMaxMod : (w.maxMod || w.primaryMult || 2);
        const minMod = w.effectiveMinMod !== undefined ? w.effectiveMinMod : (w.minMod || w.secondaryMult || 1);

        if (minStat && maxStat && minStat !== maxStat) {
            if (minStat === statKey || maxStat === statKey) {
                const s1 = minStat.toUpperCase();
                const s2 = maxStat.toUpperCase();
                const dualPow = round1(this.player.getWeaponScalingStatValue(w, false));
                const b = this.player.computeSingleWeaponBounds(w, false, false);
                notes.push(`<div>• <strong>${w.name} Dual-Stat (${s1}+${s2}):</strong> 2√(${s1}·${s2}) = <strong>${fmt1(dualPow)}</strong> × ${minMod}–${maxMod} = <strong>${fmt1(b.low)}–${fmt1(b.high)}</strong> dmg</div>`);
            }
        } else if (maxStat === statKey || minStat === statKey) {
            const statUpper = statKey.toUpperCase();
            const b = this.player.computeSingleWeaponBounds(w, false, false);
            notes.push(`<div>• <strong>${w.name} Single-Stat (${statUpper}):</strong> ${statUpper} × ${minMod}–${maxMod} = <strong>${fmt1(b.low)}–${fmt1(b.high)}</strong> dmg</div>`);
        }
        return notes.join('');
    }

    formatDeltaBadge(delta, suffix = '', decimals = 1) {
        if (Math.abs(delta) < 1e-6) return `<span style="color:#8e9ab0;">(±0${suffix})</span>`;
        const sign = delta > 0 ? '+' : '';
        const color = delta > 0 ? '#4ade80' : '#f87171';
        const valStr = Math.abs(delta) >= 10000
            ? (decimals === 0 ? fci(Math.abs(delta)) : fc(Math.abs(delta)))
            : (decimals === 0 ? Math.round(Math.abs(delta)) : Math.abs(delta).toFixed(decimals));
        const signedStr = delta < 0 ? `-${valStr}` : `${sign}${valStr}`;
        return `<span style="color:${color};">(${signedStr}${suffix})</span>`;
    }

    formatItemInnateBonusesDetailed(item) {
        if (!item || !item.innateBonuses || Object.keys(item.innateBonuses).length === 0) {
            return '<div>• <em>No innate special bonuses</em></div>';
        }
        const p = this.player;
        const rows = [];
        for (const [bKey, bState] of Object.entries(item.innateBonuses)) {
            if (!bState) continue;
            const def = (typeof INNATE_BONUS_DEFS !== 'undefined' && INNATE_BONUS_DEFS[bKey]) ? INNATE_BONUS_DEFS[bKey] : null;
            const icon = def ? def.icon : '✨';
            const lvl = bState.lvl || bState.level || 1;
            if (bKey === 'stun') {
                rows.push(`<div>• ${icon} <strong>Stun (Lv.${lvl}):</strong> <strong>${(lvl * 2.5).toFixed(1)}%</strong> chance to make enemy fail to attack next tick</div>`);
            } else if (bKey === 'bleed') {
                const dLvl = Player.getItemBonusLevel(item, 'bleed') || 1;
                const coeff = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.bleedMaxStatPerLevel !== undefined) ? GAME_CONFIG.bleedMaxStatPerLevel : 0.10;
                const statVal = p
                    ? (typeof p.getItemBleedStatValue === 'function' ? p.getItemBleedStatValue(item) : p.getStat(item.maxStat || item.blockStat || 'str'))
                    : 1;
                const dotVal = p ? round1(Math.max(0.5, statVal * coeff * dLvl)) : dLvl;
                const scaleLbl = (item.subtype !== 'shield' && item.minStat && item.maxStat && item.minStat !== item.maxStat)
                    ? `2√(${item.minStat.toUpperCase()}·${item.maxStat.toUpperCase()})`
                    : (item.maxStat || item.blockStat || 'str').toUpperCase();
                rows.push(`<div>• ${icon} <strong>Bleed (Lv.${dLvl}):</strong> Automatically applies on every hit, adding <strong>+${fmt1(dotVal)} dmg/tick</strong> (${scaleLbl} scaled) that stacks on each subsequent hit</div>`);
            } else if (bKey === 'poison') {
                const cLvl = Player.getItemBonusLevel(item, 'poison') || 1;
                rows.push(`<div>• ${icon} <strong>Poison (Lv.${cLvl}):</strong> <strong>${cLvl * 5}%</strong> chance on hit to apply to the enemy's current attack and halve (<strong>-50%</strong>) its damage</div>`);
            } else if (bKey === 'double') {
                rows.push(`<div>• ${icon} <strong>Double (Lv.${lvl}):</strong> <strong>${lvl * 5}%</strong> chance to deal 2 attacks in one tick (applies to ranged free shots too)</div>`);
            } else if (bKey === 'crit_chance') {
                rows.push(`<div>• ${icon} <strong>Crit Chance (Lv.${lvl}):</strong> <strong>+${lvl * 5}%</strong> Crit Chance (excess above 100% increases Crit Damage)</div>`);
            } else if (bKey === 'crit_damage') {
                rows.push(`<div>• ${icon} <strong>Crit Damage (Lv.${lvl}):</strong> <strong>+${lvl * 5}%</strong> Critical Hit Damage</div>`);
            } else if (bKey === 'oppressive') {
                const ignPct = round1(ArmorSystem.getArmorIgnorePctForBonusLevel(lvl) * 100);
                rows.push(`<div>• ${icon} <strong>Oppressive (Lv.${lvl}):</strong> Ignores <strong>${ignPct}%</strong> of enemy Physical Armor (2.5%/LVL; excess &gt;100% causes negative armor bonus dmg)</div>`);
            } else if (bKey === 'clever') {
                const ignPct = round1(ArmorSystem.getArmorIgnorePctForBonusLevel(lvl) * 100);
                rows.push(`<div>• ${icon} <strong>Clever (Lv.${lvl}):</strong> Ignores <strong>${ignPct}%</strong> of enemy Magical Armor (2.5%/LVL; excess &gt;100% causes negative armor bonus dmg)</div>`);
            } else if (bKey === 'unstoppable') {
                rows.push(`<div>• ${icon} <strong>Unstoppable (Lv.${lvl}):</strong> <strong>${(lvl * 2.5).toFixed(1)}%</strong> chance to set enemy Armor &amp; Magic Armor to 0 for that hit</div>`);
            }
        }
        return rows.join('');
    }

    formatDiabloDeltaHtml(delta, suffix = '', decimals = 1) {
        if (Math.abs(delta) < 1e-6) {
            return `<span class="diablo-delta same">±0${suffix}</span>`;
        }
        const sign = delta > 0 ? '+' : '';
        const cls = delta > 0 ? 'pos' : 'neg';
        const valStr = Math.abs(delta) >= 10000
            ? (decimals === 0 ? fci(Math.abs(delta)) : fc(Math.abs(delta)))
            : (decimals === 0 ? Math.round(Math.abs(delta)) : Math.abs(delta).toFixed(decimals));
        const signedStr = delta < 0 ? `-${valStr}` : `${sign}${valStr}`;
        return `<span class="diablo-delta ${cls}">${signedStr}${suffix}</span>`;
    }

    getDiabloRowClass(delta) {
        if (Math.abs(delta) < 1e-6) return '';
        return delta > 0 ? 'row-increase' : 'row-decrease';
    }

    // Diablo-style side-by-side dual comprehensive dialog boxes:
    // Left box = ✓ CURRENTLY EQUIPPED (obvious green border & banner)
    // Right box = COMPARING ITEM (with aligned comparable stat rows & green/red delta badges)
    buildEquipmentComparisonHtml(candItem, preferSlot = null) {
        const p = this.player;
        if (!p || !candItem) return '';

        const slotKey = preferSlot || candItem.slot || 'mainHand';
        const slotDef = EQUIPMENT_SLOT_DEFS.find(s => s.key === slotKey) || { key: slotKey, label: slotKey, icon: '🎒' };
        const isWeapon = candItem.slot === 'mainHand' || candItem.canOffHand || candItem.subtype === 'unarmed';
        const mh = p.weapon;
        const ohWep = p.offHandWeapon;
        const ohShield = p.equippedShield;

        const curEquipped = isWeapon
            ? ((slotKey === 'offHand' && ohWep) ? ohWep : mh)
            : p.equipment[slotKey];

        const buildHeaderBlock = (item, fallbackTitle, subNote = '') => {
            if (!item) {
                return `
                    <div class="diablo-item-header">
                        <div class="diablo-item-icon">${slotDef.icon || '🎒'}</div>
                        <div class="diablo-item-title-block">
                            <div class="diablo-item-name">${fallbackTitle}</div>
                            <div class="diablo-item-meta"><span>${slotDef.label}</span> • <span>No item equipped</span></div>
                        </div>
                    </div>
                `;
            }
            const upgStr = (typeof EquipmentFactory !== 'undefined' && typeof EquipmentFactory.formatItemUpgradesShort === 'function')
                ? EquipmentFactory.formatItemUpgradesShort(item)
                : '';
            const handLabel = this.getItemSlotOrHandednessLabel(item);
            const tier = EquipmentFactory.getItemTier(item);
            const enhList = Array.isArray(item.enhancements) && item.enhancements.length > 0
                ? item.enhancements.map(e => e === 'enchanted' ? 'Enchanted (-50% EXP)' : e.toUpperCase()).join(' • ')
                : '';
            return `
                <div class="diablo-item-header">
                    <div class="diablo-item-icon">${item.icon || '⚔️'}</div>
                    <div class="diablo-item-title-block">
                        <div class="diablo-item-name">${item.name} <span class="item-lvl-badge">Lv.${item.level || 1}</span></div>
                        <div class="diablo-item-meta">
                            <span class="item-slot-badge">${handLabel}</span>
                            <span>Tier ${tier} (${item.region || 'Plains'})</span>
                            <span>• EXP ${fmt1(item.exp || 0)}/${fmt1(item.expToNextLevel || 100)}</span>
                        </div>
                        ${upgStr ? `<div class="diablo-item-upgrades">🔼 Lv.${item.level || 1} Upgrades: ${upgStr}</div>` : ''}
                        ${enhList ? `<div class="diablo-item-upgrades" style="color:#ffd042;">✨ ${enhList}</div>` : ''}
                        ${subNote ? `<div class="diablo-item-meta" style="color:#5cb8f4;">${subNote}</div>` : ''}
                    </div>
                </div>
            `;
        };

        const leftRows = [];
        const rightRows = [];
        const addAlignedRow = (label, leftValHtml, rightValHtml, delta = 0, suffix = '', decimals = 1, showDelta = true) => {
            const rCls = showDelta ? this.getDiabloRowClass(delta) : '';
            const deltaHtml = showDelta ? this.formatDiabloDeltaHtml(delta, suffix, decimals) : '';
            leftRows.push(`
                <div class="diablo-stat-row">
                    <span class="diablo-stat-label">${label}</span>
                    <span class="diablo-stat-val-wrap"><span class="diablo-stat-val">${leftValHtml}</span></span>
                </div>
            `);
            rightRows.push(`
                <div class="diablo-stat-row ${rCls}">
                    <span class="diablo-stat-label">${label}</span>
                    <span class="diablo-stat-val-wrap"><span class="diablo-stat-val">${rightValHtml}</span>${deltaHtml}</span>
                </div>
            `);
        };

        // 1. WEAPON ALIGNED ROWS
        if (isWeapon) {
            const curMainBounds = p.computeSingleWeaponBounds(mh, false, false);
            const curMainAvg = (curMainBounds.low + curMainBounds.high) / 2;
            const curOffBounds = ohWep ? p.computeSingleWeaponBounds(ohWep, false, true) : { low: 0, high: 0 };
            const curOffAvg = (curOffBounds.low + curOffBounds.high) / 2;
            const curTotalLow = round1(curMainBounds.low + curOffBounds.low);
            const curTotalHigh = round1(curMainBounds.high + curOffBounds.high);
            const curTotalAvg = (curTotalLow + curTotalHigh) / 2;

            const candMainBounds = p.computeSingleWeaponBounds(candItem, false, false);
            const candMainAvg = (candMainBounds.low + candMainBounds.high) / 2;

            addAlignedRow(
                'Main Hand Dmg',
                `${fmt1(curMainBounds.low)} – ${fmt1(curMainBounds.high)}`,
                `${fmt1(candMainBounds.low)} – ${fmt1(candMainBounds.high)}`,
                candMainAvg - curMainAvg,
                ' avg',
                1,
                true
            );

            addAlignedRow(
                'Stat Scaling',
                `[${this.formatWeaponScalingTag(mh, false)}]`,
                `[${this.formatWeaponScalingTag(candItem, false)}]`,
                0,
                '',
                1,
                false
            );

            const curOffDisplay = ohWep
                ? `${fmt1(curOffBounds.low)} – ${fmt1(curOffBounds.high)} (${ohWep.name} Lv.${ohWep.level || 1})`
                : (ohShield ? `🛡️ ${ohShield.name} Lv.${ohShield.level || 1}` : (mh.isTwoHanded ? '2H Occupied' : 'Empty (0.0)'));

            if (candItem.isTwoHanded) {
                addAlignedRow(
                    'Off-Hand Slot',
                    curOffDisplay,
                    '2H (Uses Both Hands)',
                    ohWep ? -curOffAvg : 0,
                    ' avg',
                    1,
                    !!ohWep
                );
                addAlignedRow(
                    'Total Combined Dmg',
                    `${fmt1(curTotalLow)} – ${fmt1(curTotalHigh)}`,
                    `${fmt1(candMainBounds.low)} – ${fmt1(candMainBounds.high)}`,
                    candMainAvg - curTotalAvg,
                    ' avg',
                    1,
                    true
                );
            } else {
                const candOffBounds = p.computeSingleWeaponBounds(candItem, false, true);
                const candOffAvg = (candOffBounds.low + candOffBounds.high) / 2;
                const newTotalIfMainLow = round1(candMainBounds.low + (mh.isTwoHanded ? 0 : curOffBounds.low));
                const newTotalIfMainHigh = round1(candMainBounds.high + (mh.isTwoHanded ? 0 : curOffBounds.high));
                const newTotalIfMainAvg = (newTotalIfMainLow + newTotalIfMainHigh) / 2;

                addAlignedRow(
                    'As Off-Hand (0.5×)',
                    curOffDisplay,
                    `${fmt1(candOffBounds.low)} – ${fmt1(candOffBounds.high)}`,
                    candOffAvg - curOffAvg,
                    ' avg',
                    1,
                    true
                );
                addAlignedRow(
                    'Total Dmg (as Main)',
                    `${fmt1(curTotalLow)} – ${fmt1(curTotalHigh)}`,
                    `${fmt1(newTotalIfMainLow)} – ${fmt1(newTotalIfMainHigh)}`,
                    newTotalIfMainAvg - curTotalAvg,
                    ' avg',
                    1,
                    true
                );
                if (!mh.isTwoHanded && candItem.canOffHand) {
                    const newTotalIfOffLow = round1(curMainBounds.low + candOffBounds.low);
                    const newTotalIfOffHigh = round1(curMainBounds.high + candOffBounds.high);
                    const newTotalIfOffAvg = (newTotalIfOffLow + newTotalIfOffHigh) / 2;
                    addAlignedRow(
                        'Total Dmg (as Off-Hand)',
                        `${fmt1(curTotalLow)} – ${fmt1(curTotalHigh)}`,
                        `${fmt1(newTotalIfOffLow)} – ${fmt1(newTotalIfOffHigh)}`,
                        newTotalIfOffAvg - curTotalAvg,
                        ' avg',
                        1,
                        true
                    );
                }
            }

            const curHasRanged = !!(mh.isRanged || mh.hasMagicRangedShot || mh.subtype === 'staff');
            const candHasRanged = !!(candItem.isRanged || candItem.hasMagicRangedShot || candItem.subtype === 'staff');
            if (curHasRanged || candHasRanged) {
                const curRanged = curHasRanged ? p.computeSingleWeaponBounds(mh, true, false) : { low: 0, high: 0 };
                const candRanged = candHasRanged ? p.computeSingleWeaponBounds(candItem, true, false) : { low: 0, high: 0 };
                const curRangedAvg = (curRanged.low + curRanged.high) / 2;
                const candRangedAvg = (candRanged.low + candRanged.high) / 2;
                addAlignedRow(
                    'Free Ranged Shot',
                    curHasRanged ? `${fmt1(curRanged.low)} – ${fmt1(curRanged.high)}` : 'None (0.0)',
                    candHasRanged ? `${fmt1(candRanged.low)} – ${fmt1(candRanged.high)}` : 'None (0.0)',
                    candRangedAvg - curRangedAvg,
                    ' avg',
                    1,
                    true
                );
            }
        }

        // 2. SHIELD ALIGNED ROWS
        if (candItem.subtype === 'shield') {
            const curSh = p.equippedShield;
            const curBlockPct = curSh ? (p.shieldBlockChance * 100) : 0;
            const curRedPct = curSh ? (p.shieldBlockReductionPct * 100) : 0;
            const curNeg = curSh ? p.shieldDamageNegated : 0;

            const bStat = candItem.blockStat || 'dex';
            const candBlockPct = Math.min(100, p.getStat(bStat) * (candItem.effectiveBlockChanceMod || candItem.blockChanceMod || 0) * 100);
            const candRedPct = ((candItem.effectiveBlockMitigationPct !== undefined ? candItem.effectiveBlockMitigationPct : (candItem.blockMitigationPct || 0.25)) * 100);
            const s1 = candItem.negateStat1 || (candItem.strMod ? 'str' : 'dex');
            const m1 = candItem.effectiveNegate1Mod !== undefined ? candItem.effectiveNegate1Mod : (candItem.negate1Mod !== undefined ? candItem.negate1Mod : (s1 === 'str' ? (candItem.strMod || 0) : (candItem.dexMod || 0)));
            const s2 = candItem.negateStat2 || 'con';
            const m2 = candItem.effectiveNegate2Mod !== undefined ? candItem.effectiveNegate2Mod : (candItem.negate2Mod !== undefined ? candItem.negate2Mod : (candItem.conMod || 0));
            const candNeg = round1((p.getStat(s1) * m1) + (p.getStat(s2) * m2));

            addAlignedRow(
                'Block Chance',
                `${curBlockPct.toFixed(1)}%`,
                `${candBlockPct.toFixed(1)}% [${bStat.toUpperCase()}]`,
                candBlockPct - curBlockPct,
                '%',
                1,
                true
            );
            addAlignedRow(
                'Block % Reduction',
                `-${curRedPct.toFixed(0)}%`,
                `-${candRedPct.toFixed(0)}%`,
                candRedPct - curRedPct,
                '%',
                0,
                true
            );
            addAlignedRow(
                'Block Flat Negated',
                `-${fmt1(curNeg)} Dmg`,
                `-${fmt1(candNeg)} Dmg [${s1.toUpperCase()}+${s2.toUpperCase()}]`,
                candNeg - curNeg,
                ' dmg',
                1,
                true
            );
            if (ohWep) {
                const ohAvg = (p.offHandMinAtk + p.offHandMaxAtk) / 2;
                addAlignedRow(
                    'Off-Hand Attack',
                    `${fmt1(p.offHandMinAtk)} – ${fmt1(p.offHandMaxAtk)} Dmg`,
                    '0.0 Dmg (Shield)',
                    -ohAvg,
                    ' avg',
                    1,
                    true
                );
            }
        }

        // 3. ARMOR, MAGIC ARMOR, FLAT STATS, MULTIPLIERS & TOTAL HERO STATS
        if (!isWeapon && candItem.subtype !== 'shield') {
            if (candItem.armor > 0 || (curEquipped && curEquipped.armor > 0)) {
                const curA = (curEquipped && curEquipped.armor) ? curEquipped.armor : 0;
                const candA = candItem.armor || 0;
                addAlignedRow('Physical Armor', `+${curA}`, `+${candA}`, candA - curA, '', 0, true);
            }
            if (candItem.magicArmor > 0 || (curEquipped && curEquipped.magicArmor > 0)) {
                const curMA = (curEquipped && curEquipped.magicArmor) ? curEquipped.magicArmor : 0;
                const candMA = candItem.magicArmor || 0;
                addAlignedRow('Magical Armor', `+${curMA}`, `+${candMA}`, candMA - curMA, '', 0, true);
            }
        }

        const allStatKeys = new Set([
            ...Object.keys((curEquipped && curEquipped.statBonuses) || {}),
            ...Object.keys(candItem.statBonuses || {})
        ]);
        const allMultKeys = new Set([
            ...Object.keys((curEquipped && curEquipped.statMultipliers) || {}),
            ...Object.keys(candItem.statMultipliers || {})
        ]);
        const orderedStatKeys = ['str', 'con', 'dex', 'cha', 'int', 'wiz'];

        for (const sk of orderedStatKeys) {
            const hasFlat = allStatKeys.has(sk);
            const hasMult = allMultKeys.has(sk);
            if (!hasFlat && !hasMult) continue;

            const cFlat = (curEquipped && curEquipped.statBonuses && curEquipped.statBonuses[sk]) || 0;
            const nFlat = (candItem.statBonuses && candItem.statBonuses[sk]) || 0;
            if (hasFlat && (cFlat !== 0 || nFlat !== 0)) {
                addAlignedRow(`Flat ${sk.toUpperCase()}`, `+${cFlat}`, `+${nFlat}`, nFlat - cFlat, '', 0, true);
            }

            const cMult = (curEquipped && curEquipped.statMultipliers && curEquipped.statMultipliers[sk]) || 1;
            const nMult = (candItem.statMultipliers && candItem.statMultipliers[sk]) || 1;
            if (hasMult && (cMult !== 1 || nMult !== 1)) {
                addAlignedRow(`${sk.toUpperCase()} Multiplier`, `×${Number(cMult).toFixed(2)}`, `×${Number(nMult).toFixed(2)}`, nMult - cMult, '×', 2, true);
            }

            const curEff = p.getStat(sk);
            const newPreMult = p.getPreMultiplierStat(sk) - cFlat + nFlat;
            const newTotalMult = (p.getEquipmentStatMultiplier(sk) / (cMult > 0 ? cMult : 1)) * (nMult > 0 ? nMult : 1);
            const newEff = Math.round(newPreMult * newTotalMult);
            addAlignedRow(`Hero Total ${sk.toUpperCase()}`, `${curEff}`, `${newEff}`, newEff - curEff, '', 0, true);
        }

        // 4. INNATE BONUSES SIDE-BY-SIDE COMPARISON
        const allBonusKeys = new Set([
            ...Object.keys((curEquipped && curEquipped.innateBonuses) || {}),
            ...Object.keys(candItem.innateBonuses || {})
        ]);
        if (allBonusKeys.size > 0) {
            for (const bKey of allBonusKeys) {
                const def = (typeof INNATE_BONUS_DEFS !== 'undefined' && INNATE_BONUS_DEFS[bKey]) ? INNATE_BONUS_DEFS[bKey] : { name: bKey, icon: '✨' };
                const cLvl = curEquipped ? Player.getItemBonusLevel(curEquipped, bKey) : 0;
                const nLvl = Player.getItemBonusLevel(candItem, bKey);
                const formatBonusVal = (it, lvl) => {
                    if (!lvl || lvl <= 0) return 'None';
                    if (bKey === 'oppressive' || bKey === 'clever') {
                        const pct = round1(ArmorSystem.getArmorIgnorePctForBonusLevel(lvl) * 100);
                        return `Lv.${lvl} (-${pct}%)`;
                    }
                    if (bKey === 'unstoppable' || bKey === 'stun') return `Lv.${lvl} (${(lvl * 2.5).toFixed(1)}%)`;
                    if (bKey === 'bleed') {
                        const coeff = GAME_CONFIG.bleedMaxStatPerLevel !== undefined ? GAME_CONFIG.bleedMaxStatPerLevel : 0.10;
                        const statVal = (it && typeof p.getItemBleedStatValue === 'function')
                            ? p.getItemBleedStatValue(it)
                            : p.getStat(((it && (it.maxStat || it.blockStat)) || 'str'));
                        const dot = round1(Math.max(0.5, statVal * coeff * lvl));
                        return `Lv.${lvl} (+${fmt1(dot)}/t)`;
                    }
                    return `Lv.${lvl} (${lvl * 5}%)`;
                };
                addAlignedRow(
                    `${def.icon} ${def.name}`,
                    formatBonusVal(curEquipped, cLvl),
                    formatBonusVal(candItem, nLvl),
                    nLvl - cLvl,
                    ' Lv',
                    0,
                    true
                );
            }
        }

        const equippedSubNote = (isWeapon && ohWep && curEquipped === mh)
            ? `+ Off-Hand: ${ohWep.icon || '🗡️'} ${ohWep.name} Lv.${ohWep.level || 1} (0.5×)`
            : ((isWeapon && ohShield && curEquipped === mh) ? `+ Shield: 🛡️ ${ohShield.name} Lv.${ohShield.level || 1}` : '');

        const leftCardHtml = `
            <div class="diablo-card equipped-card">
                <div class="diablo-status-banner equipped-banner">
                    <span>✓ CURRENTLY EQUIPPED</span>
                    <span>${slotDef.label}</span>
                </div>
                <div class="diablo-card-body">
                    ${buildHeaderBlock(curEquipped, `Empty ${slotDef.label}`, equippedSubNote)}
                    <div class="diablo-section-title">Comparable Stats</div>
                    <div class="diablo-stat-table">${leftRows.join('')}</div>
                    <div class="diablo-section-title">Innate Bonuses</div>
                    <div class="diablo-bonus-list">${curEquipped ? this.formatItemInnateBonusesDetailed(curEquipped) : '<div>• <em>No item equipped</em></div>'}</div>
                </div>
            </div>
        `;

        const isSameItem = !!(curEquipped && curEquipped.uid && candItem.uid && curEquipped.uid === candItem.uid);
        const rightCardHtml = `
            <div class="diablo-card ${isSameItem ? 'equipped-card' : 'candidate-card'}">
                <div class="diablo-status-banner ${isSameItem ? 'equipped-banner' : 'candidate-banner'}">
                    <span>${isSameItem ? '✓ CURRENTLY EQUIPPED' : '⚖️ COMPARING ITEM'}</span>
                    <span>${this.getItemSlotOrHandednessLabel(candItem)}</span>
                </div>
                <div class="diablo-card-body">
                    ${buildHeaderBlock(candItem, candItem.name)}
                    <div class="diablo-section-title">Comparable Stats (vs. Equipped)</div>
                    <div class="diablo-stat-table">${rightRows.join('')}</div>
                    <div class="diablo-section-title">Innate Bonuses</div>
                    <div class="diablo-bonus-list">${this.formatItemInnateBonusesDetailed(candItem)}</div>
                </div>
            </div>
        `;

        return `<div class="diablo-compare-wrapper">${leftCardHtml}${rightCardHtml}</div>`;
    }

    // Diablo-style side-by-side comparison for swapping Main Hand and Off-Hand weapons
    buildSwapHandsComparisonHtml() {
        const p = this.player;
        if (!p || !p.canSwapMainAndOffHand()) return '';

        const curMain = p.equipment.mainHand; // null if Fists
        const curMainEff = p.weapon;          // Fists if mainHand is null
        const curOff = p.offHandWeapon;       // 1H weapon or null

        const newMain = curOff || null;
        const newMainEff = newMain || (p.fistsWeapon || GAME_CONFIG.weapons.fists);
        const newOff = (curMain && !curMain.isTwoHanded && curMain.canOffHand) ? curMain : null;

        const curMainBounds = p.computeSingleWeaponBounds(curMainEff, false, false);
        const curOffBounds = curOff ? p.computeSingleWeaponBounds(curOff, false, true) : { low: 0, high: 0 };
        const curTotLow = round1(curMainBounds.low + curOffBounds.low);
        const curTotHigh = round1(curMainBounds.high + curOffBounds.high);

        const newMainBounds = p.computeSingleWeaponBounds(newMainEff, false, false);
        const newOffBounds = newOff ? p.computeSingleWeaponBounds(newOff, false, true) : { low: 0, high: 0 };
        const newTotLow = round1(newMainBounds.low + newOffBounds.low);
        const newTotHigh = round1(newMainBounds.high + newOffBounds.high);

        const curMainAvg = (curMainBounds.low + curMainBounds.high) / 2;
        const newMainAvg = (newMainBounds.low + newMainBounds.high) / 2;
        const curOffAvg = (curOffBounds.low + curOffBounds.high) / 2;
        const newOffAvg = (newOffBounds.low + newOffBounds.high) / 2;
        const curTotAvg = (curTotLow + curTotHigh) / 2;
        const newTotAvg = (newTotLow + newTotHigh) / 2;

        const leftRows = [];
        const rightRows = [];
        const addAlignedRow = (label, leftValHtml, rightValHtml, delta = 0, suffix = '', decimals = 1, showDelta = true) => {
            const rCls = showDelta ? this.getDiabloRowClass(delta) : '';
            const deltaHtml = showDelta ? this.formatDiabloDeltaHtml(delta, suffix, decimals) : '';
            leftRows.push(`
                <div class="diablo-stat-row">
                    <span class="diablo-stat-label">${label}</span>
                    <span class="diablo-stat-val-wrap"><span class="diablo-stat-val">${leftValHtml}</span></span>
                </div>
            `);
            rightRows.push(`
                <div class="diablo-stat-row ${rCls}">
                    <span class="diablo-stat-label">${label}</span>
                    <span class="diablo-stat-val-wrap"><span class="diablo-stat-val">${rightValHtml}</span>${deltaHtml}</span>
                </div>
            `);
        };

        addAlignedRow(
            'Main Hand (1.0×)',
            `${fmt1(curMainBounds.low)} – ${fmt1(curMainBounds.high)}`,
            `${fmt1(newMainBounds.low)} – ${fmt1(newMainBounds.high)}`,
            newMainAvg - curMainAvg,
            ' avg',
            1,
            true
        );
        addAlignedRow(
            'Off-Hand (0.5×)',
            curOff ? `${fmt1(curOffBounds.low)} – ${fmt1(curOffBounds.high)}` : 'Empty (0.0)',
            newOff ? `${fmt1(newOffBounds.low)} – ${fmt1(newOffBounds.high)}` : 'Empty (0.0)',
            newOffAvg - curOffAvg,
            ' avg',
            1,
            true
        );
        addAlignedRow(
            'Total Combined Dmg',
            `${fmt1(curTotLow)} – ${fmt1(curTotHigh)}`,
            `${fmt1(newTotLow)} – ${fmt1(newTotHigh)}`,
            newTotAvg - curTotAvg,
            ' avg',
            1,
            true
        );

        const formatScale = (w) => w ? `[${this.formatWeaponScalingTag(w, false)}]` : 'None';
        addAlignedRow('Main Scaling', formatScale(curMainEff), formatScale(newMainEff), 0, '', 1, false);
        addAlignedRow('Off-Hand Scaling', formatScale(curOff), formatScale(newOff), 0, '', 1, false);

        const curHasRanged = !!(curMainEff && (curMainEff.isRanged || curMainEff.hasMagicRangedShot || curMainEff.subtype === 'staff'));
        const newHasRanged = !!(newMainEff && (newMainEff.isRanged || newMainEff.hasMagicRangedShot || newMainEff.subtype === 'staff'));
        if (curHasRanged || newHasRanged) {
            const curR = curHasRanged ? p.computeSingleWeaponBounds(curMainEff, true, false) : { low: 0, high: 0 };
            const newR = newHasRanged ? p.computeSingleWeaponBounds(newMainEff, true, false) : { low: 0, high: 0 };
            const curRAvg = (curR.low + curR.high) / 2;
            const newRAvg = (newR.low + newR.high) / 2;
            addAlignedRow(
                'Free Ranged Shot',
                curHasRanged ? `${fmt1(curR.low)} – ${fmt1(curR.high)}` : 'None (0.0)',
                newHasRanged ? `${fmt1(newR.low)} – ${fmt1(newR.high)}` : 'None (0.0)',
                newRAvg - curRAvg,
                ' avg',
                1,
                true
            );
        }

        const buildPairHeader = (mWep, oWep) => `
            <div class="diablo-item-header">
                <div class="diablo-item-icon">${(mWep && mWep.icon) || '👊'}</div>
                <div class="diablo-item-title-block">
                    <div class="diablo-item-name">Main: ${mWep ? `${mWep.name} <span class="item-lvl-badge">Lv.${mWep.level || 1}</span>` : 'Fists'}</div>
                    <div class="diablo-item-meta">Off-Hand (0.5×): <strong>${oWep ? `${oWep.icon || '🗡️'} ${oWep.name} Lv.${oWep.level || 1}` : 'Empty'}</strong></div>
                </div>
            </div>
        `;

        const leftCardHtml = `
            <div class="diablo-card equipped-card">
                <div class="diablo-status-banner equipped-banner">
                    <span>✓ CURRENT HANDS</span>
                    <span>Main + Off</span>
                </div>
                <div class="diablo-card-body">
                    ${buildPairHeader(curMainEff, curOff)}
                    <div class="diablo-section-title">Current Attack Output</div>
                    <div class="diablo-stat-table">${leftRows.join('')}</div>
                </div>
            </div>
        `;

        const rightCardHtml = `
            <div class="diablo-card candidate-card">
                <div class="diablo-status-banner candidate-banner">
                    <span>🔄 IF SWAPPED</span>
                    <span>Off ⇄ Main</span>
                </div>
                <div class="diablo-card-body">
                    ${buildPairHeader(newMainEff, newOff)}
                    <div class="diablo-section-title">Swapped Attack Output</div>
                    <div class="diablo-stat-table">${rightRows.join('')}</div>
                </div>
            </div>
        `;

        return `<div class="diablo-compare-wrapper">${leftCardHtml}${rightCardHtml}</div>`;
    }

    formatStatBreakdownInfo(statKey) {
        const p = this.player;
        if (!p) return { titleNote: '', bodyRow: '' };
        const base = p.stats[statKey] || 0;
        const flat = p.getEquipmentStatBonus(statKey);
        const mult = p.getEquipmentStatMultiplier(statKey);
        const preMult = base + flat;
        const effective = p.getStat(statKey);
        if (flat === 0 && mult === 1) {
            return { titleNote: '', bodyRow: '' };
        }
        const rawUnrounded = preMult * mult;
        const titleNote = mult !== 1
            ? ` [(${base}${flat ? ` + ${flat}` : ''}) × ${mult.toFixed(2)} ➔ ${effective}]`
            : ` (${base} Base + ${flat} Gear)`;
        const bodyRow = `<div>• Stat Calculation: <strong>(${base} Base + ${flat} Flat Gear) × ${mult.toFixed(2)} Armor Mult = ${rawUnrounded.toFixed(2)} ➔ Rounded to ${effective}</strong></div>`;
        return { titleNote, bodyRow };
    }

    buildTooltipHtml(key) {
        const p = this.player;
        const cfg = GAME_CONFIG;
        if (!p) return '';

        // Hovering Compare Swap in Main Hand / Off-Hand -> Pop up Swap Hands Comparison!
        if (key === 'swap-hands') {
            return this.buildSwapHandsComparisonHtml();
        }

        // Hovering a Shop Equipment Compare Box -> Pop up Comparison between Equipped and Hovered!
        if (key && key.startsWith('shop-item-')) {
            const parts = key.replace('shop-item-', '').split('-');
            const shopKey = parts[0];
            const idx = parseInt(parts[1], 10);
            const biome = this.currentTownBiome || 'Plains';
            const shop = this.townShops[biome] || this.townShops.Plains;
            const list = shopKey === 'magician' ? (shop.magician || shop.enchanter) : shop[shopKey];
            const candItem = list && list[idx];
            if (candItem) {
                return this.buildEquipmentComparisonHtml(candItem);
            }
        }

        // Hovering an Inventory Item inside an expanded Slot Drawer -> Pop up Comparison!
        if (key && key.startsWith('inv-item-')) {
            const parts = key.replace('inv-item-', '').split('-');
            const slotKey = parts[0];
            const idx = parseInt(parts[1], 10);
            const list = p.getEquippableItemsForSlot(slotKey);
            const candItem = list && list[idx];
            if (candItem) {
                return this.buildEquipmentComparisonHtml(candItem, slotKey);
            }
        }

        if (key && key.startsWith('slot-')) {
            const slotKey = key.replace('slot-', '');
            const slotDef = EQUIPMENT_SLOT_DEFS.find(s => s.key === slotKey);
            const item = p.equipment[slotKey];
            const slotInv = p.getEquippableItemsForSlot(slotKey);
            const unlocked = this.isEquipmentUnlockMet(slotDef ? slotDef.unlockBoss : null);
            if (!item) {
                const fists = p.fistsWeapon || p.weapon || GAME_CONFIG.weapons.fists;
                const defaultNote = slotKey === 'mainHand'
                    ? `<div>• Active: <strong>👊 ${this.formatItemLevelAndUpgrades(fists, true)} (2H)</strong> — ${this.describeItemStatsShort(fists)}</div>
                       <div>• EXP: <strong>${fmt1(fists.exp || 0)} / ${fmt1(fists.expToNextLevel || 100)} EXP</strong></div>`
                    : `<div>Empty</div>`;
                return `
                    <div class="tt-title">${slotDef ? slotDef.icon : '🎒'} ${slotDef ? slotDef.label : slotKey} (Empty)</div>
                    <div class="tt-body">
                        ${defaultNote}
                        <div>• Stored in Bag: <strong>${slotInv.length}</strong></div>
                    </div>
                `;
            }
            const handLabel = this.getItemSlotOrHandednessLabel(item);
            const itemTier = EquipmentFactory.getItemTier(item);
            const upgShort = (typeof EquipmentFactory !== 'undefined' && typeof EquipmentFactory.formatItemUpgradesShort === 'function')
                ? EquipmentFactory.formatItemUpgradesShort(item)
                : '';
            const upgLine = upgShort
                ? `<div>• <strong>Lv.${item.level || 1} Upgrades:</strong> <span style="color:#ffd042;">${upgShort}</span></div>`
                : '';
            const offHandPenaltyNote = (slotKey === 'offHand' && item.canOffHand)
                ? `<div>• <strong>Off-Hand (0.5×):</strong> <strong>${fmt1(p.offHandMinAtk)}–${fmt1(p.offHandMaxAtk)} Dmg</strong> + full innate bonuses</div>`
                : '';
            return `
                <div class="tt-title">${item.icon} ${this.formatItemLevelAndUpgrades(item, true)} — ${handLabel}</div>
                <div class="tt-formula">${this.describeItemStatsShort(item)}</div>
                <div class="tt-body">
                    <div>• Level &amp; EXP: <strong>Lv.${item.level || 1} (${fmt1(item.exp || 0)} / ${fmt1(item.expToNextLevel || 100)} EXP)</strong> • Tier ${itemTier} (${item.region || 'Plains'})</div>
                    ${upgLine}
                    ${offHandPenaltyNote}
                    ${this.formatItemInnateBonusesDetailed(item)}
                    <div>• Stored in Bag: <strong>${slotInv.length}</strong></div>
                </div>
            `;
        }

        switch (key) {
            case 'hero':
                return `
                    <div class="tt-title">🧙 ${p.name} (Level ${p.level})</div>
                    <div class="tt-formula">Level EXP Curve = ${cfg.level1To2Exp} × ${cfg.levelExpMultiplier}^(Level - 1)</div>
                    <div class="tt-body">
                        <div>• Cumulative EXP Earned: <strong>${fmt1(p.totalExp)}</strong></div>
                        <div>• Imbued Element: <strong>${p.imbuedElement || 'None'}</strong></div>
                        <div>• Djinn Wishes Used: <strong>${p.djinnWishesGranted} / 3</strong></div>
                        <div>• Fallen Characters: <strong>${this.runState.deathCount}</strong></div>
                    </div>
                `;
            case 'hp': {
                const shieldInfo = p.totalLifeShield > 0
                    ? `<div>• 🔮 Active Life Shield (${p.lifeShieldCount} layer${p.lifeShieldCount > 1 ? 's' : ''}): <strong>${p.lifeShields.map(s => fmt1(s)).join(' + ')} HP</strong> (Takes un-negated post-dodge/block dmg; excess over-damage beyond a shield layer is ignored!)</div>`
                    : '';
                return `
                    <div class="tt-title">❤️ Hit Points (${fmt1(p.currentHp)} / ${fmt1(p.maxHp)}${p.totalLifeShield > 0 ? ` • 🔮 ${fmt1(p.totalLifeShield)} Shield` : ''})</div>
                    <div class="tt-formula">Max HP = Base (${cfg.baseHp}) + (CON × ${cfg.conHpPerPoint})</div>
                    <div class="tt-body">
                        <div>• Base HP: <strong>${fmt1(cfg.baseHp)}</strong></div>
                        <div>• Constitution (${p.con}): <strong>+${fmt1(p.con * cfg.conHpPerPoint)} Max HP</strong></div>
                        ${shieldInfo}
                    </div>
                `;
            }
            case 'exp':
                return `
                    <div class="tt-title">⭐ Experience (${fmt1(p.exp)} / ${fmt1(p.expToNextLevel)})</div>
                    <div class="tt-formula">Effective EXP = round1(Base EXP × (1 + WIZ² × ${cfg.wizExpCoeff}))</div>
                    <div class="tt-body">
                        <div>• Current WIZ (${p.wiz}): <strong>${p.expMultiplier.toFixed(2)}× EXP</strong></div>
                        <div>• Carry-over EXP rolls into the next level automatically.</div>
                        <div>• All equipped gear (including Fists) gains the same EXP as you!</div>
                    </div>
                `;
            case 'gold':
                return `
                    <div class="tt-title">💰 Gold (${p.gold})</div>
                    <div class="tt-body">
                        <div>Used to buy Weapons, Armor, Shields, Rings, Amulets &amp; Potions in Town.</div>
                        <div>• CHA Town Discount: <strong>-${Math.round((1 - p.chaShopDiscountMultiplier) * 100)}% OR -${p.cha}g</strong> (whichever is greater, down to wholesale cost)</div>
                        <div>• CHA Monster Gold Bonus: <strong>+${Math.round((p.chaGoldLootMultiplier - 1) * 100)}%</strong></div>
                        <div>• Enchanted Gold Bonus: <strong>+${Math.round(p.getEnchantmentBonuses().goldBonus * 100)}%</strong></div>
                    </div>
                `;
            case 'potion': {
                const nextCfg = p.getNextPotionToDrinkConfig();
                const curShopCfg = p.getCurrentPotionConfig();
                const healAmt = p.getPotionHealAmount();
                const breakdown = p.getPotionInventoryBreakdown();
                const pouchLines = breakdown.length > 0
                    ? breakdown.map(b => `<div>• <strong>${b.count}× ${b.config.name} (Tier ${b.tier}):</strong> ${b.config.desc}</div>`).join('')
                    : `<div>• <em>Potion Pouch is empty.</em></div>`;
                return `
                    <div class="tt-title">${nextCfg.icon} Next Potion: ${nextCfg.name} (${p.potions} in Pouch • Lvl ${(p.potionUpgradeLevel || 0) + 1}/${POTION_UPGRADE_TIERS.length})</div>
                    <div class="tt-formula">${nextCfg.desc} (Lower-power potions are always used first!)</div>
                    <div class="tt-body">
                        <div>• Next Drink Heal Cap: <strong>+${fmt1(healAmt)} HP</strong> [min(${Math.round(nextCfg.healPct * 100)}% Max HP = ${fmt1(p.maxHp * nextCfg.healPct)}, CON×${nextCfg.conMult} = ${fmt1(p.con * nextCfg.conMult)})]</div>
                        ${nextCfg.shields && nextCfg.shields.length > 0 ? `<div>• Life Shield Granted: <strong>${nextCfg.shields.map(s => `${Math.round(s * 100)}% (${fmt1(p.maxHp * s)} HP)`).join(' + ')}</strong></div>` : ''}
                        <div style="margin-top:4px;color:#ffd042;">Potion Pouch Inventory (FIFO — Lowest Tier Used First):</div>
                        ${pouchLines}
                        <div>• Currently Sold in Shops: <strong>${curShopCfg.name}</strong> (${p.getDiscountedCost(curShopCfg.cost)}g)</div>
                    </div>
                `;
            }
            case 'stat-str': {
                const weaponNote = this.getWeaponRelationNoteForStat('str');
                const brk = this.formatStatBreakdownInfo('str');
                const strArm = p.strArmorBonus;
                return `
                    <div class="tt-title">💪 Strength (STR: ${p.str}${brk.titleNote})</div>
                    <div class="tt-formula">Weapon Stat: +${cfg.strArmorPerPoint !== undefined ? cfg.strArmorPerPoint : 0.5} Physical Armor per point, scales physical/hybrid weapons &amp; heavy shields</div>
                    <div class="tt-body">
                        ${brk.bodyRow}
                        <div>• Physical Armor Contribution: <strong>+${fmt1(strArm)} Armor</strong></div>
                        ${weaponNote}
                    </div>
                `;
            }
            case 'stat-dex': {
                const weaponNote = this.getWeaponRelationNoteForStat('dex');
                const brk = this.formatStatBreakdownInfo('dex');
                const rangedPerDex = cfg.rangedExtraChancePerDex !== undefined ? cfg.rangedExtraChancePerDex : 0.005;
                const rangedDecay = cfg.rangedChainDecayPerShot !== undefined ? cfg.rangedChainDecayPerShot : 0.10;
                const rangedBasePct = Math.min(95, round1(p.dex * rangedPerDex * 100));
                return `
                    <div class="tt-title">💨 Dexterity (DEX: ${p.dex}${brk.titleNote})</div>
                    <div class="tt-formula">Weapon Stat: +1% Dodge, +2 Dodge Negation, +1% Early Flee, +${(rangedPerDex * 100).toFixed(1)}% Extra Ranged Shot &amp; Shield Block</div>
                    <div class="tt-body">
                        ${brk.bodyRow}
                        <div>• Dodge Chance: <strong>${(p.dodgeChance * 100).toFixed(0)}%</strong> (Negates <strong>${fmt1(p.dodgeDamageNegated)}</strong> dmg)</div>
                        <div>• Early Flee Unscathed Chance: <strong>${p.dex}%</strong></div>
                        <div>• Ranged Bonus Shot Chance: <strong>${rangedBasePct}%</strong> (-${Math.round(rangedDecay * 100)}% after each extra shot)</div>
                        ${p.equippedShield ? `<div>• Shield Block Chance: <strong>${(p.shieldBlockChance * 100).toFixed(0)}%</strong></div>` : ''}
                        ${weaponNote}
                    </div>
                `;
            }
            case 'stat-con': {
                const brk = this.formatStatBreakdownInfo('con');
                return `
                    <div class="tt-title">❤️ Constitution (CON: ${p.con}${brk.titleNote})</div>
                    <div class="tt-formula">Non-Weapon Stat: +${cfg.conHpPerPoint} Max HP per point, Potion Heal Cap &amp; Shield Negation</div>
                    <div class="tt-body">
                        ${brk.bodyRow}
                        <div>• HP Contribution: <strong>+${fmt1(p.con * cfg.conHpPerPoint)} Max HP</strong></div>
                        <div>• Potion Heal Cap: <strong>${fmt1(p.con * 5)} HP</strong> (Base) / <strong>${fmt1(p.con * 10)} HP</strong> (Upgraded)</div>
                        ${p.equippedShield ? `<div>• Shield Damage Negation: <strong>${fmt1(p.shieldDamageNegated)} dmg</strong></div>` : ''}
                    </div>
                `;
            }
            case 'stat-wiz': {
                const brk = this.formatStatBreakdownInfo('wiz');
                return `
                    <div class="tt-title">📘 Wizdom (WIZ: ${p.wiz}${brk.titleNote})</div>
                    <div class="tt-formula">Non-Weapon Stat: +1 Stat Pt/Lvl at WIZ 1, +2 at WIZ 3, +3 at WIZ 6, +4 at WIZ 10... | EXP = Base × (1 + WIZ² × ${cfg.wizExpCoeff})</div>
                    <div class="tt-body">
                        ${brk.bodyRow}
                        <div>• Level-Up Stat Points: <strong>+${p.statPointsPerLevelUp} Stat Pt${p.statPointsPerLevelUp > 1 ? 's' : ''}/Level</strong> (1 Base + <strong>${p.wizBonusStatPointsPerLevel} Bonus from WIZ</strong>; next +1 at <strong>WIZ ${p.nextWizBonusStatPointThreshold}</strong>)</div>
                        <div>• EXP Multiplier: <strong>${p.expMultiplier.toFixed(2)}×</strong></div>
                    </div>
                `;
            }
            case 'stat-cha': {
                const weaponNote = this.getWeaponRelationNoteForStat('cha');
                const brk = this.formatStatBreakdownInfo('cha');
                const discPct = Math.round((1 - p.chaShopDiscountMultiplier) * 100);
                return `
                    <div class="tt-title">✨ Charisma (CHA: ${p.cha}${brk.titleNote})</div>
                    <div class="tt-formula">Shop Discount: max(CHA/(CHA+50), flat CHA) up to 75% off | Shop Rerolls: 1 at CHA 1, +1 at CHA 3, 6, 10, 15...</div>
                    <div class="tt-body">
                        ${brk.bodyRow}
                        <div>• Town Shop Cost Reduction: <strong>-${discPct}% OR -${p.cha}g</strong> (whichever is greater, 25% wholesale floor)</div>
                        <div>• Shop Rerolls: <strong>${p.shopRerollsRemaining} remaining</strong> (${p.maxShopRerolls} total; next +1 at <strong>CHA ${p.nextRerollChaThreshold}</strong>)</div>
                        <div>• Monster Gold Loot Multiplier: <strong>${p.chaGoldLootMultiplier.toFixed(2)}×</strong> (+${Math.round((p.chaGoldLootMultiplier - 1) * 100)}%)</div>
                        <div>• Corpse Gold Recovery: <strong>[10%, 20%] × ${p.chaCorpseGoldMultiplier.toFixed(2)}</strong></div>
                        ${weaponNote}
                    </div>
                `;
            }
            case 'stat-int': {
                const weaponNote = this.getWeaponRelationNoteForStat('int');
                const brk = this.formatStatBreakdownInfo('int');
                return `
                    <div class="tt-title">🧠 Inteligence (INT: ${p.int}${brk.titleNote})</div>
                    <div class="tt-formula">Crit % = ${(cfg.baseCrit * 100).toFixed(0)}% Base + (INT × ${(cfg.intCritPerPoint * 100).toFixed(0)}%) + Weapon Crit Chance</div>
                    <div class="tt-body">
                        ${brk.bodyRow}
                        <div>• Total Crit Chance: <strong>${(p.critChance * 100).toFixed(0)}%</strong>${p.excessCritChance > 0 ? ` (+${Math.round(p.excessCritChance * 100)}% Excess ➔ +${(p.excessCritDamageBonus * 100).toFixed(1)}% Crit Dmg via √excess!)` : ''}</div>
                        <div>• Also scales Magic Weapons (Staff, Relic Sword, Great Staff, Tome)!</div>
                        ${weaponNote}
                    </div>
                `;
            }
            case 'weapon': {
                const w = p.weapon;
                const ohw = p.offHandWeapon;
                const wTier = EquipmentFactory.getItemTier(w);
                const wUpg = EquipmentFactory.formatItemUpgradesShort(w);
                const wUpgLine = wUpg ? `<div>• <strong>Main Hand Upgrades:</strong> <span style="color:#ffd042;">${wUpg}</span></div>` : '';
                const totLow = round1(p.minAtk + (ohw ? p.offHandMinAtk : 0));
                const totHigh = round1(p.maxAtk + (ohw ? p.offHandMaxAtk : 0));
                const dualNote = ohw
                    ? `<div>• <strong>Off-Hand (${this.formatItemLevelAndUpgrades(ohw, true)}, 0.5×):</strong> <strong>${fmt1(p.offHandMinAtk)}–${fmt1(p.offHandMaxAtk)} Dmg</strong> • EXP: ${fmt1(ohw.exp || 0)}/${fmt1(ohw.expToNextLevel || 100)}</div>
                       <div>• <strong>Total Combined Attack:</strong> <strong>${fmt1(totLow)}–${fmt1(totHigh)} Dmg</strong></div>`
                    : '';
                return `
                    <div class="tt-title">${w.icon || '👊'} ${this.formatItemLevelAndUpgrades(w, true)} (${fmt1(totLow)} – ${fmt1(totHigh)} Dmg)</div>
                    <div class="tt-formula">${this.describeItemStatsShort(w)}</div>
                    <div class="tt-body">
                        <div>• Main Hand: <strong>${fmt1(p.minAtk)}–${fmt1(p.maxAtk)} Dmg</strong> • EXP: <strong>${fmt1(w.exp || 0)} / ${fmt1(w.expToNextLevel || 100)}</strong> (Tier ${wTier})</div>
                        ${wUpgLine}
                        ${dualNote}
                        <div>• Critical Hit: <strong>${fmt1(p.critDamage)} Dmg</strong> (${(p.critDamageMultiplier * 100).toFixed(0)}% mult)</div>
                        ${this.formatItemInnateBonusesDetailed(w)}
                    </div>
                `;
            }
            case 'crit':
                return `
                    <div class="tt-title">🎯 Critical Hit (${(p.critChance * 100).toFixed(0)}%)</div>
                    <div class="tt-formula">Crit Dmg = (Min + Max) × ${(p.critDamageMultiplier).toFixed(2)} (Masterwork: ×2 | Excess Crit adds √(excess)%)</div>
                    <div class="tt-body">
                        <div>• Primary Crit Damage: <strong>${fmt1(p.critDamage)} dmg</strong></div>
                        <div>• Crit Damage Bonus: <strong>+${(p.critDamageBonusPct * 100).toFixed(1)}%</strong>${p.excessCritChance > 0 ? ` (includes +${(p.excessCritDamageBonus * 100).toFixed(1)}% from √(${Math.round(p.excessCritChance * 100)}) excess Crit)` : ''}</div>
                    </div>
                `;
            case 'dodge':
                return `
                    <div class="tt-title">💨 Dodge (${(p.dodgeChance * 100).toFixed(0)}%)</div>
                    <div class="tt-formula">Dodge Negation = 2 × DEX = ${fmt1(p.dodgeDamageNegated)} Dmg</div>
                    <div class="tt-body">
                        ${p.equippedShield ? `<div>• Equipped Shield Block: <strong>${(p.shieldBlockChance * 100).toFixed(0)}%</strong> (Negates <strong>-${Math.round(p.shieldBlockReductionPct * 100)}% + ${fmt1(p.shieldDamageNegated)} flat</strong> dmg; Crits bypass shields)</div>` : ''}
                    </div>
                `;
            case 'armor': {
                const a = p.totalArmor;
                const strArm = p.strArmorBonus;
                const gearArm = Math.max(0, round1((p.imbuedElement === 'Earth' ? (a / 1.25) : a) - strArm));
                const flat = ArmorSystem.getFlatNegation(a);
                const mult = ArmorSystem.getDamageMultiplierAfterFlat(a, cfg.physicalArmorK);
                const pctRed = ((1 - mult) * 100).toFixed(1);
                return `
                    <div class="tt-title">🛡️ Physical Armor (${a})</div>
                    <div class="tt-formula">Total = Gear (${gearArm}) + STR×0.5 (${fmt1(strArm)})${p.imbuedElement === 'Earth' ? ' × 1.25 (Earth)' : ''} | Flat + Raw×(A/(A+${cfg.physicalArmorK}))</div>
                    <div class="tt-body">
                        <div>• Flat Physical Damage Negated: <strong>-${fmt1(flat)} dmg</strong></div>
                        <div>• Percentage Negation (additive): <strong>-${pctRed}%</strong> (${(mult * 100).toFixed(1)}% received)</div>
                        <div>• Brutal Armor Reflect: Deals portion (Count/4 rounded up, min 1 per piece) of negated damage back to attacker.</div>
                    </div>
                `;
            }
            case 'magic-armor': {
                const ma = p.totalMagicArmor;
                const flat = ArmorSystem.getFlatNegation(ma);
                const mult = ArmorSystem.getDamageMultiplierAfterFlat(ma, cfg.magicalArmorK);
                const pctRed = ((1 - mult) * 100).toFixed(1);
                return `
                    <div class="tt-title">🔮 Magical Armor (${ma})</div>
                    <div class="tt-formula">Flat (1➔1, 3➔2, 6➔3, 10➔4...) + Raw × (M.Armor / (M.Armor + ${cfg.magicalArmorK}))</div>
                    <div class="tt-body">
                        <div>• Flat Magical Damage Negated: <strong>-${fmt1(flat)} dmg</strong></div>
                        <div>• Percentage Negation (additive): <strong>-${pctRed}%</strong> (${(mult * 100).toFixed(1)}% received)</div>
                        <div>• Brutal Magic Armor Reflect: Portion is 1/2 per piece (Rings &amp; Amulets).</div>
                    </div>
                `;
            }
            case 'dpt-tracker': {
                const tr = p.dptTracker || { totalDamage: 0, totalTicks: 0, fightsCounted: 0 };
                const avgDpt = p.averageDpt || 0;
                return `
                    <div class="tt-title">📈 Average Damage / Tick (${fc(avgDpt)}/t)</div>
                    <div class="tt-formula">Total Combat Damage ÷ Total Combat Ticks (across fights)</div>
                    <div class="tt-body">
                        <div>• Cumulative Damage: <strong>${fmt1(tr.totalDamage || 0)}</strong></div>
                        <div>• Cumulative Ticks: <strong>${(tr.totalTicks || 0).toLocaleString()}</strong> across <strong>${tr.fightsCounted || 0}</strong> fight${tr.fightsCounted === 1 ? '' : 's'}</div>
                        <div>• Accumulates across real fights (Training Dummy excluded). Click <strong>↺</strong> anytime to reset.</div>
                    </div>
                `;
            }
            case 'biome': {
                const curBiome = this.gameMap.getBiome(p.x, p.y);
                const town = this.gameMap.towns[curBiome];
                const lair = this.gameMap.bossLairs[curBiome];
                return `
                    <div class="tt-title">🗺️ Region: ${curBiome}</div>
                    <div class="tt-formula">Progression: Plains ➔ Forest ➔ Desert ➔ Hills ➔ Mountains</div>
                    <div class="tt-body">
                        <div>• Region Town: <strong>${town ? `${town.name} (${town.x}, ${town.y})` : 'None'}</strong></div>
                        <div>• Region Boss: <strong>${lair ? `${lair.bossName} at (${lair.x}, ${lair.y})` : 'None'}</strong></div>
                        <div>• Roads &amp; Bridges have <strong>1/10th (10%)</strong> normal monster encounter rate.</div>
                    </div>
                `;
            }
            case 'boss': {
                const curBiome = this.gameMap.getBiome(p.x, p.y);
                const lair = this.gameMap.bossLairs[curBiome] || this.gameMap.bossLairs[BIOMES.PLAINS];
                const defeated = this.gameMap.isBossDefeated(curBiome);
                const bonusStats = (typeof BOSS_BONUS_STAT_POINTS !== 'undefined' && BOSS_BONUS_STAT_POINTS[curBiome]) ? BOSS_BONUS_STAT_POINTS[curBiome] : 1;
                return `
                    <div class="tt-title">👑 ${curBiome} Boss: ${lair.bossName} (${lair.x}, ${lair.y})</div>
                    <div class="tt-formula">${lair.title} — ${defeated ? 'Defeated' : 'Alive'}</div>
                    <div class="tt-body">
                        <div>• Trait Points: <strong>3× highest tier monster in ${curBiome}</strong></div>
                        <div>• Defeat Reward: <strong>Full Current Level's EXP + ${bonusStats} Free Bonus Stat Pt${bonusStats > 1 ? 's' : ''}</strong>, and unlocks new equipment categories in Town shops!</div>
                    </div>
                `;
            }
            case 'combat-player':
                return `
                    <div class="tt-title">🧙 ${p.name} — Combat Breakdown</div>
                    <div class="tt-formula">Atk: ${fmt1(p.minAtk)}–${fmt1(p.maxAtk)}${p.isDualWielding ? ` + Off-Hand ${fmt1(p.offHandMinAtk)}–${fmt1(p.offHandMaxAtk)}` : ''} (Crit: ${fmt1(p.critDamage)}) | Armor: ${p.totalArmor} | M.Armor: ${p.totalMagicArmor}</div>
                    <div class="tt-body">
                        <div>• Crit Chance: <strong>${(p.critChance * 100).toFixed(0)}%</strong> (Crit Dmg Mult: <strong>${(p.critDamageMultiplier * 100).toFixed(0)}%</strong>)</div>
                        <div>• Dodge Chance: <strong>${(p.dodgeChance * 100).toFixed(0)}%</strong> (Negates <strong>${fmt1(p.dodgeDamageNegated)}</strong> dmg)</div>
                        ${p.equippedShield ? `<div>• Shield Block: <strong>${(p.shieldBlockChance * 100).toFixed(0)}%</strong> (Negates <strong>-${Math.round(p.shieldBlockReductionPct * 100)}% + ${fmt1(p.shieldDamageNegated)} flat</strong> dmg)</div>` : ''}
                    </div>
                `;
            case 'combat-mob': {
                const m = this.combatEngine.mob;
                if (!m) return '';
                const mPhysK = ArmorSystem.getEnemyArmorK(m.biome || 'Plains', false);
                const mMagK = ArmorSystem.getEnemyArmorK(m.biome || 'Plains', true);
                const mPhysPct = ((1 - ArmorSystem.getDamageMultiplierAfterFlat(m.armor || 0, mPhysK)) * 100).toFixed(1);
                const mMagPct = ((1 - ArmorSystem.getDamageMultiplierAfterFlat(m.magicArmor || 0, mMagK)) * 100).toFixed(1);
                const attrBadges = (typeof Mob !== 'undefined' && typeof Mob.formatEnemyAttributeBadges === 'function')
                    ? Mob.formatEnemyAttributeBadges(m)
                    : [];
                const legacyParts = [];
                if ((m.blockChance || 0) > 0) legacyParts.push(`Block ${(m.blockChance * 100).toFixed(1)}%`);
                if ((m.dodgeChance || 0) > 0) legacyParts.push(`Dodge ${(m.dodgeChance * 100).toFixed(1)}%`);
                const legacyNote = legacyParts.length > 0 ? ` | ${legacyParts.join(', ')}` : '';
                return `
                    <div class="tt-title">⚔️ ${m.name} (Tier ${m.tier} • ${(m.traitPoints || 0).toLocaleString()} Trait Pts)</div>
                    <div class="tt-formula">HP: ${fmt1(m.currentHp)}/${fmt1(m.maxHp)} | Dmg: ${fmt1(m.minAtk)}–${fmt1(m.effectiveMaxAtk || m.maxAtk)} (${m.damageType})</div>
                    <div class="tt-body">
                        <div>• Core Traits: HP <strong>${(m.traits.hp || 0).toLocaleString()}</strong>, MinD <strong>${(m.traits.minDmg || 0).toLocaleString()}</strong>, MaxD <strong>${(m.traits.maxDmg || 0).toLocaleString()}</strong>, Arm <strong>${(m.traits.armor || 0).toLocaleString()}</strong>, M.Arm <strong>${(m.traits.magicArmor || 0).toLocaleString()}</strong>${legacyNote}</div>
                        ${attrBadges.length > 0 ? `<div>• Attributes (${attrBadges.length}): <strong style="color:#ebbeff;">${attrBadges.join(' • ')}</strong></div>` : ''}
                        <div>• Armor: <strong>${(m.armor || 0).toLocaleString()}</strong> (-${mPhysPct}%, Flat -${ArmorSystem.getFlatNegation(m.armor || 0)}, K=${mPhysK.toLocaleString()}) | M.Armor: <strong>${(m.magicArmor || 0).toLocaleString()}</strong> (-${mMagPct}%, Flat -${ArmorSystem.getFlatNegation(m.magicArmor || 0)}, K=${mMagK.toLocaleString()})</div>
                        ${m.bleedDmgPerTick > 0 ? `<div>• 🩸 Bleeding: <strong>${fmt1(m.bleedDmgPerTick)} dmg/tick (${m.bleedStacks}x)</strong></div>` : ''}
                        ${(m.poisonedCurrentAttack || m.poisonRounds > 0) ? `<div>• ☠️ Poisoned: <strong>Next attack damage halved (-50%)</strong></div>` : ''}
                        <div>• Base EXP: <strong>${fmt1(m.exp)}</strong> ➔ Effective: <strong>${fmt1(p.calculateEffectiveExp(m.exp))} EXP</strong></div>
                    </div>
                `;
            }
            default:
                return '';
        }
    }

    // =========================================================================
    // QUEUED LEVEL-UP STAT SELECTION MODAL
    // =========================================================================
    openLevelUpModal() {
        if (!this.levelUpModal || this.player.unspentStatPoints <= 0) return;
        this.toggleMobileHudDrawer(false);
        this.heldDirections = [];
        this.renderLevelUpChoices();
        this.levelUpModal.classList.add('active');
    }

    renderLevelUpChoices() {
        if (!this.levelUpStatsGrid) return;

        const pendingLvl = this.player.pendingLevelUps.length > 0
            ? this.player.pendingLevelUps[0]
            : this.player.level;
        const remaining = this.player.unspentStatPoints;

        if (this.levelUpTitle) {
            this.levelUpTitle.textContent = `🌟 Level ${pendingLvl} Reached!`;
        }
        if (this.levelUpQueueBadge) {
            this.levelUpQueueBadge.textContent = `+${remaining} Stat Point${remaining === 1 ? '' : 's'}`;
            this.levelUpQueueBadge.classList.remove('multi');
        }
        if (this.levelUpSubtitle) {
            this.levelUpSubtitle.textContent = `Spend Stat Point${remaining === 1 ? '' : 's'}`;
        }

        const buildImpactHtml = (statKey, count = 1) => {
            const p = this.player;
            const pts = Math.max(1, Math.floor(Number(count) || 1));
            const curMin = p.minAtk, curMax = p.maxAtk;
            const curArm = p.totalArmor;
            const curHp = p.maxHp;
            const curPot = typeof p.getPotionHealAmount === 'function' ? p.getPotionHealAmount() : 0;
            const curDodge = Math.round((p.dodgeChance || 0) * 100);
            const curDodgeNeg = p.dodgeDamageNegated || 0;
            const curCrit = Math.round((p.critChance || 0) * 100);
            const curCritDmg = Math.round((p.critDamageBonus || 0) * 100);
            const curDisc = Math.round((1 - (p.chaShopDiscountMultiplier || 1)) * 100);
            const curGoldPct = Math.round(((p.chaGoldLootMultiplier || 1) - 1) * 100);
            const curRerolls = p.maxShopRerolls || 1;
            const curExpMult = p.expMultiplier || 1;
            const curPtsLvl = 1 + (p.wizBonusStatPointsPerLevel || 0);
            const curShNeg = p.equippedShield ? (p.shieldDamageNegated || 0) : 0;

            const origBase = p.stats[statKey];
            let nextMin = curMin, nextMax = curMax, nextArm = curArm, nextHp = curHp, nextPot = curPot;
            let nextDodge = curDodge, nextDodgeNeg = curDodgeNeg, nextCrit = curCrit, nextCritDmg = curCritDmg;
            let nextDisc = curDisc, nextGoldPct = curGoldPct, nextRerolls = curRerolls, nextExpMult = curExpMult;
            let nextPtsLvl = curPtsLvl, nextShNeg = curShNeg, nextWiz = p.wiz;
            try {
                p.stats[statKey] = origBase + pts;
                nextMin = p.minAtk; nextMax = p.maxAtk;
                nextArm = p.totalArmor;
                nextHp = p.maxHp;
                nextPot = typeof p.getPotionHealAmount === 'function' ? p.getPotionHealAmount() : 0;
                nextDodge = Math.round((p.dodgeChance || 0) * 100);
                nextDodgeNeg = p.dodgeDamageNegated || 0;
                nextCrit = Math.round((p.critChance || 0) * 100);
                nextCritDmg = Math.round((p.critDamageBonus || 0) * 100);
                nextDisc = Math.round((1 - (p.chaShopDiscountMultiplier || 1)) * 100);
                nextGoldPct = Math.round(((p.chaGoldLootMultiplier || 1) - 1) * 100);
                nextRerolls = p.maxShopRerolls || 1;
                nextExpMult = p.expMultiplier || 1;
                nextPtsLvl = 1 + (p.wizBonusStatPointsPerLevel || 0);
                nextShNeg = p.equippedShield ? (p.shieldDamageNegated || 0) : 0;
                nextWiz = p.wiz;
            } finally {
                p.stats[statKey] = origBase;
            }

            const parts = [];
            const atkChanged = Math.abs(nextMin - curMin) > 0.05 || Math.abs(nextMax - curMax) > 0.05;
            if (statKey === 'str') {
                if (atkChanged) parts.push(`⚔️ ${fc(curMin)}–${fc(curMax)} ➔ <strong>${fc(nextMin)}–${fc(nextMax)}</strong>`);
                const armDiff = round1(nextArm - curArm);
                if (armDiff > 0) parts.push(`🛡️ <strong>+${fc(armDiff)}</strong> Arm`);
                const shDiff = round1(nextShNeg - curShNeg);
                if (!atkChanged && shDiff > 0) parts.push(`🛡️ <strong>+${fc(shDiff)}</strong> Blk Neg`);
                if (parts.length === 0) parts.push(`🛡️ +0.5 Arm/pt • Melee scaling`);
            } else if (statKey === 'con') {
                const hpDiff = round1(nextHp - curHp);
                parts.push(`❤️ <strong>+${fci(hpDiff)}</strong> Max HP`);
                const potDiff = round1(nextPot - curPot);
                if (potDiff > 0) parts.push(`🧪 <strong>+${fc(potDiff)}</strong> Pot`);
                const shDiff = round1(nextShNeg - curShNeg);
                if (shDiff > 0) parts.push(`🛡️ <strong>+${fc(shDiff)}</strong> Blk`);
            } else if (statKey === 'dex') {
                if (atkChanged) parts.push(`⚔️ ${fc(curMin)}–${fc(curMax)} ➔ <strong>${fc(nextMin)}–${fc(nextMax)}</strong>`);
                if (nextDodge > curDodge) {
                    parts.push(`💨 Dodge ${curDodge}% ➔ <strong>${nextDodge}%</strong>`);
                } else {
                    parts.push(`💨 Dodge Neg <strong>+${fci(nextDodgeNeg - curDodgeNeg)}</strong>`);
                }
            } else if (statKey === 'cha') {
                if (nextDisc > curDisc) parts.push(`🏷️ Shop -${curDisc}% ➔ <strong>-${nextDisc}%</strong>`);
                else parts.push(`🏷️ Shop <strong>-${nextDisc}%</strong> (cap)`);
                if (nextRerolls > curRerolls) {
                    parts.push(`🎲 <strong>+${nextRerolls - curRerolls}</strong> Reroll`);
                } else {
                    parts.push(`💰 Gold <strong>+${nextGoldPct}%</strong>`);
                }
            } else if (statKey === 'int') {
                if (atkChanged) parts.push(`⚔️ ${fc(curMin)}–${fc(curMax)} ➔ <strong>${fc(nextMin)}–${fc(nextMax)}</strong>`);
                if (nextCrit > curCrit) {
                    parts.push(`🎯 Crit ${curCrit}% ➔ <strong>${nextCrit}%</strong>`);
                } else if (nextCritDmg > curCritDmg) {
                    parts.push(`💥 Crit Dmg +${curCritDmg}% ➔ <strong>+${nextCritDmg}%</strong>`);
                } else {
                    parts.push(`🎯 Crit <strong>${nextCrit}%</strong>`);
                }
            } else if (statKey === 'wiz') {
                parts.push(`⭐ EXP ${fc(curExpMult)}× ➔ <strong>${fc(nextExpMult)}×</strong>`);
                if (nextPtsLvl > curPtsLvl) {
                    parts.push(`🌟 <strong>${curPtsLvl} ➔ ${nextPtsLvl}</strong> pts/lv`);
                } else {
                    const nextThresh = p.nextWizBonusStatPointThreshold || (((curPtsLvl + 1) * (curPtsLvl + 2)) / 2);
                    parts.push(`🌟 ${curPtsLvl} pts/lv (next @ ${fci(nextThresh)})`);
                }
            }
            return parts.join(' • ');
        };

        const fmtStatNum = (n, delta) => (Math.abs(n) >= 100000 || (Math.abs(n) >= 10000 && delta >= 100)) ? fci(n) : String(Math.round(n));

        this.levelUpStatsGrid.innerHTML = STAT_KEYS.map(s => {
            const prev = this.player.getStatPointPreview(s.key, 1);
            const gearParts = [];
            if (prev.flatGear !== 0) gearParts.push(`${prev.flatGear > 0 ? '+' : ''}${fci(prev.flatGear)}`);
            if (prev.mult !== 1) gearParts.push(`×${prev.mult.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}`);
            const gearBadge = gearParts.length > 0
                ? `<span class="stat-choice-gear-pill">${gearParts.join(' • ')}</span>`
                : '';

            // Fixed 5-column slot bar (+1 | +5 | +10 | +50 | All) so appearing/disappearing bulk buttons
            // NEVER shift existing buttons horizontally or resize the stat cards / modal vertically!
            const emptySlot = `<span class="stat-spend-slot-empty" aria-hidden="true"></span>`;
            const btn1Html = `<button type="button" class="stat-spend-btn spend-1" data-stat="${s.key}" data-spend-count="1" title="Spend 1 point into ${s.short}">+1</button>`;
            const btn5Html = remaining >= 5
                ? `<button type="button" class="stat-spend-btn spend-5" data-stat="${s.key}" data-spend-count="5" title="Spend 5 points into ${s.short}">+5</button>`
                : emptySlot;
            const btn10Html = remaining >= 10
                ? `<button type="button" class="stat-spend-btn spend-10" data-stat="${s.key}" data-spend-count="10" title="Spend 10 points into ${s.short}">+10</button>`
                : emptySlot;
            const btn50Html = remaining >= 50
                ? `<button type="button" class="stat-spend-btn spend-50" data-stat="${s.key}" data-spend-count="50" title="Spend 50 points into ${s.short}">+50</button>`
                : emptySlot;
            const btnAllHtml = remaining > 1
                ? `<button type="button" class="stat-spend-btn spend-all" data-stat="${s.key}" data-spend-count="${remaining}" title="Spend all ${remaining} points into ${s.short}">All (${fci(remaining)})</button>`
                : emptySlot;
            const spendActionsHtml = `<div class="stat-spend-actions">${btn1Html}${btn5Html}${btn10Html}${btn50Html}${btnAllHtml}</div>`;
            const impactHtml = buildImpactHtml(s.key, 1);

            return `
                <div class="level-stat-choice-card hoverable-info" data-stat-card="${s.key}" data-tooltip="stat-${s.key}">
                    <div class="stat-choice-header">
                        <span class="stat-choice-name">${s.icon} ${s.name}</span>
                        <span class="stat-choice-tags">${gearBadge}<span class="stat-choice-short">${s.short}</span></span>
                    </div>
                    <div class="stat-choice-compare-strip" data-preview-rows="${s.key}">
                        <div class="stat-cmp-box is-base">
                            <span class="stat-cmp-lbl">Base</span>
                            <span class="stat-cmp-val" data-base-val="${s.key}">${fmtStatNum(prev.curBase, prev.baseDelta)}➔<strong>${fmtStatNum(prev.nextBase, prev.baseDelta)}</strong> <span class="stat-row-delta base">(+${fci(prev.baseDelta)})</span></span>
                        </div>
                        <div class="stat-cmp-box is-total">
                            <span class="stat-cmp-lbl">Total</span>
                            <span class="stat-cmp-val" data-total-val="${s.key}">${fmtStatNum(prev.curTotal, prev.totalDelta)}➔<strong>${fmtStatNum(prev.nextTotal, prev.totalDelta)}</strong> <span class="stat-row-delta total">(+${fci(prev.totalDelta)})</span></span>
                        </div>
                    </div>
                    <div class="stat-choice-impact" data-impact-val="${s.key}">${impactHtml}</div>
                    ${spendActionsHtml}
                </div>
            `;
        }).join('');

        const updateCardPreviewForCount = (statKey, count = 1) => {
            const p = this.player.getStatPointPreview(statKey, count);
            const baseEl = this.levelUpStatsGrid.querySelector(`[data-base-val="${statKey}"]`);
            const totalEl = this.levelUpStatsGrid.querySelector(`[data-total-val="${statKey}"]`);
            const impactEl = this.levelUpStatsGrid.querySelector(`[data-impact-val="${statKey}"]`);
            if (baseEl) {
                baseEl.innerHTML = `${fmtStatNum(p.curBase, p.baseDelta)}➔<strong>${fmtStatNum(p.nextBase, p.baseDelta)}</strong> <span class="stat-row-delta base">(+${fci(p.baseDelta)})</span>`;
            }
            if (totalEl) {
                totalEl.innerHTML = `${fmtStatNum(p.curTotal, p.totalDelta)}➔<strong>${fmtStatNum(p.nextTotal, p.totalDelta)}</strong> <span class="stat-row-delta total">(+${fci(p.totalDelta)})</span>`;
            }
            if (impactEl) {
                impactEl.innerHTML = buildImpactHtml(statKey, count);
            }
        };

        this.levelUpStatsGrid.querySelectorAll('[data-spend-count]').forEach(btn => {
            const statKey = btn.getAttribute('data-stat');
            const count = parseInt(btn.getAttribute('data-spend-count'), 10) || 1;
            btn.addEventListener('mouseenter', () => updateCardPreviewForCount(statKey, count));
            btn.addEventListener('mouseleave', () => updateCardPreviewForCount(statKey, 1));
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.handleStatPointSelection(statKey, count);
            });
        });

        this.levelUpStatsGrid.querySelectorAll('[data-stat-card]').forEach(card => {
            card.addEventListener('click', () => {
                const statKey = card.getAttribute('data-stat-card');
                this.handleStatPointSelection(statKey, 1);
            });
        });
    }

    handleStatPointSelection(statKey, count = 1) {
        const beforeUnspent = this.player.unspentStatPoints || 0;
        const spent = this.player.spendStatPoint(statKey, count);
        if (!spent) return;
        const actualSpent = Math.max(1, beforeUnspent - (this.player.unspentStatPoints || 0));
        this.runState.statPointsSpentTotal = (this.runState.statPointsSpentTotal || 0) + actualSpent;

        if (window.soundManager) window.soundManager.playClick();
        this.updateUI();
        this.syncAdminPanel();

        if (this.player.unspentStatPoints > 0) {
            this.renderLevelUpChoices();
        } else {
            this.hideHoverBox();
            if (this.levelUpModal) this.levelUpModal.classList.remove('active');
        }
    }

    // =========================================================================
    // MAIN HUD & EQUIPMENT SLOTS UPDATE
    // =========================================================================
    updateUI() {
        const p = this.player;
        if (!p) return;

        if (this.heroNameDisplay) this.heroNameDisplay.textContent = p.name;
        this.renderHudHeroAvatar();
        if (this.heroElementSubtitle) {
            const tags = [];
            if (p.imbuedElement && ELEMENTAL_IMBUE_TYPES[p.imbuedElement]) {
                const el = ELEMENTAL_IMBUE_TYPES[p.imbuedElement];
                tags.push(`${el.icon} <strong>${el.name}</strong>`);
            }
            if (p.canFly) tags.push(`🪽 Wings`);
            if (p.canDualWield2H) tags.push(`⚔️ Titan's Grip`);
            if (p.activeWildcardWish === 'glass_cannon') tags.push(`🔥 Berserker 2×`);
            if (p.activeWildcardWish === 'golden_alchemist') tags.push(`💰 Midas`);
            if (p.activeWildcardWish === 'iron_juggernaut') tags.push(`🛡️ Fortress`);
            if (p.masteredAttribute && INNATE_BONUS_DEFS[p.masteredAttribute]) {
                tags.push(`🎯 ${INNATE_BONUS_DEFS[p.masteredAttribute].name}`);
            }
            if (p.noLevelUpStatPoints) tags.push(`🚫 No Lv Pts`);
            this.heroElementSubtitle.innerHTML = tags.join(' • ');
        }
        if (this.levelBadge) this.levelBadge.textContent = `Lv. ${p.level}`;

        if (this.unspentBanner) {
            if (p.unspentStatPoints > 0) {
                this.unspentBanner.style.display = 'flex';
                if (this.unspentCountEl) this.unspentCountEl.textContent = p.unspentStatPoints;
            } else {
                this.unspentBanner.style.display = 'none';
            }
        }

        const hpPct = Math.max(0, Math.min(100, (p.currentHp / Math.max(1, p.maxHp)) * 100));
        if (this.hpBar) this.hpBar.style.width = `${hpPct}%`;
        if (this.shieldBars) {
            const shields = Array.isArray(p.lifeShields) ? p.lifeShields : [];
            const n = shields.length;
            const maxHp = Math.max(1, p.maxHp || 1);
            // lifeShields[0] is outermost (breaks first), lifeShields[n-1] is innermost (1st shield = Green, 2nd = Blue, 3rd = Purple)
            for (let layer = 0; layer < 3; layer++) {
                const barEl = this.shieldBars[layer];
                if (!barEl) continue;
                const shieldVal = (n >= layer + 1) ? Math.max(0, Number(shields[n - 1 - layer]) || 0) : 0;
                const pct = Math.max(0, Math.min(100, (shieldVal / maxHp) * 100));
                barEl.style.width = `${pct}%`;
            }
        }
        if (this.hpText) {
            if (p.totalLifeShield > 0) {
                const shieldStr = p.lifeShields.map(s => fc(s)).join('+');
                this.hpText.textContent = `${fc(p.currentHp)} / ${fc(p.maxHp)} (🔮${shieldStr})`;
                this.hpText.title = `${fmt1(p.currentHp)} / ${fmt1(p.maxHp)} HP (Shield: ${p.lifeShields.map(s => fmt1(s)).join(' + ')})`;
            } else {
                this.hpText.textContent = `${fc(p.currentHp)} / ${fc(p.maxHp)}`;
                this.hpText.title = `${fmt1(p.currentHp)} / ${fmt1(p.maxHp)} HP`;
            }
        }

        const reqExp = p.expToNextLevel;
        const expPct = Math.max(0, Math.min(100, (p.exp / Math.max(1, reqExp)) * 100));
        if (this.expBar) this.expBar.style.width = `${expPct}%`;
        if (this.expText) {
            this.expText.textContent = `${fc(p.exp)} / ${fc(reqExp)}`;
            this.expText.title = `${fmt1(p.exp)} / ${fmt1(reqExp)} EXP`;
        }

        if (this.goldText) {
            this.goldText.textContent = fci(p.gold);
            this.goldText.title = `${p.gold.toLocaleString()} Gold`;
        }
        if (this.potionsCountEl) this.potionsCountEl.textContent = p.potions;
        if (this.btnSellLesserPotionsHud) {
            const lesser = p.getLesserPotionsSummary();
            if (lesser.totalCount > 0) {
                this.btnSellLesserPotionsHud.style.display = 'block';
                this.btnSellLesserPotionsHud.textContent = `💰 Sell Lesser Potions (${lesser.totalCount}× ➔ +${fci(lesser.totalGold)}g)`;
            } else {
                this.btnSellLesserPotionsHud.style.display = 'none';
            }
        }
        this.updateTownShopHeaderUI();

        for (const s of STAT_KEYS) {
            const baseVal = Math.round(Number((p.stats && p.stats[s.key]) || 0));
            const sv = p.getStat(s.key);
            if (this.statBaseEls && this.statBaseEls[s.key]) {
                this.statBaseEls[s.key].textContent = fci(baseVal);
                this.statBaseEls[s.key].title = `Base ${s.name}: ${baseVal.toLocaleString()}`;
            }
            if (this.statEls[s.key]) {
                this.statEls[s.key].textContent = fci(sv);
                this.statEls[s.key].title = `${s.name}: ${sv.toLocaleString()} (Base: ${baseVal.toLocaleString()})`;
            }
        }

        const w = p.weapon;
        const ohw = p.offHandWeapon;
        if (this.weaponNameEl) {
            this.weaponNameEl.textContent = ohw
                ? `${w.icon || '👊'} ${w.name} Lv.${w.level || 1} + ${ohw.icon || '🗡️'} ${ohw.name} Lv.${ohw.level || 1}`
                : `${w.icon || '👊'} ${w.name} Lv.${w.level || 1}`;
        }
        if (this.atkRangeEl) {
            this.atkRangeEl.textContent = ohw
                ? `${fc(p.minAtk)}-${fc(p.maxAtk)} + ${fc(p.offHandMinAtk)}-${fc(p.offHandMaxAtk)}`
                : `${fc(p.minAtk)} - ${fc(p.maxAtk)} Dmg`;
            this.atkRangeEl.title = ohw
                ? `Main: ${fmt1(p.minAtk)}–${fmt1(p.maxAtk)} | Off-Hand: ${fmt1(p.offHandMinAtk)}–${fmt1(p.offHandMaxAtk)}`
                : `${fmt1(p.minAtk)} – ${fmt1(p.maxAtk)} Dmg`;
        }
        if (this.critChanceEl) this.critChanceEl.textContent = `${(p.critChance * 100).toFixed(0)}%`;
        if (this.dodgeChanceEl) this.dodgeChanceEl.textContent = `${(p.dodgeChance * 100).toFixed(0)}%`;
        if (this.armorValEl) {
            this.armorValEl.textContent = fci(p.totalArmor);
            this.armorValEl.title = `Physical Armor: ${p.totalArmor.toLocaleString()}`;
        }
        if (this.magicArmorValEl) {
            this.magicArmorValEl.textContent = fci(p.totalMagicArmor);
            this.magicArmorValEl.title = `Magic Armor: ${p.totalMagicArmor.toLocaleString()}`;
        }
        if (this.hudAvgDptVal) {
            const avg = p.averageDpt || 0;
            this.hudAvgDptVal.textContent = `${fc(avg)}/t`;
            this.hudAvgDptVal.title = `Exact Avg DPT: ${fmt1(avg)} dmg/tick`;
        }
        if (this.hudAvgDptMeta) {
            const tr = p.dptTracker || { totalTicks: 0, fightsCounted: 0 };
            const fCount = tr.fightsCounted || 0;
            const tCount = tr.totalTicks || 0;
            this.hudAvgDptMeta.textContent = `${fCount} ${fCount === 1 ? 'fight' : 'fights'} • ${fci(tCount)} ${tCount === 1 ? 'tick' : 'ticks'}`;
        }
        const invAvgDptVal = document.getElementById('inv-avg-dpt-val');
        const invAvgDptMeta = document.getElementById('inv-avg-dpt-meta');
        if (invAvgDptVal) {
            const avg = p.averageDpt || 0;
            invAvgDptVal.textContent = `${fc(avg)}/t`;
            invAvgDptVal.title = `Exact Avg DPT: ${fmt1(avg)} dmg/tick`;
        }
        if (invAvgDptMeta) {
            const tr = p.dptTracker || { totalTicks: 0, fightsCounted: 0 };
            const fCount = tr.fightsCounted || 0;
            const tCount = tr.totalTicks || 0;
            invAvgDptMeta.textContent = `${fCount} ${fCount === 1 ? 'fight' : 'fights'} • ${fci(tCount)} ${tCount === 1 ? 'tick' : 'ticks'}`;
        }

        // Sync Bottom Controls Panel Action Buttons
        if (this.ctrlPotionsCount) this.ctrlPotionsCount.textContent = p.potions;
        if (this.btnCtrlPotion) {
            this.btnCtrlPotion.classList.toggle('has-ready', p.potions > 0);
            this.btnCtrlPotion.disabled = p.potions <= 0;
        }
        if (this.btnCtrlStats) {
            const hasPts = p.unspentStatPoints > 0;
            this.btnCtrlStats.disabled = !hasPts;
            this.btnCtrlStats.classList.toggle('has-alert', hasPts);
            if (this.ctrlStatsLabel) {
                this.ctrlStatsLabel.textContent = hasPts ? `🌟 Stats (+${p.unspentStatPoints})` : '🌟 Stats';
            }
        }

        // Sync Mobile-Only Compact Vitals Strip
        if (this.mobileHeroName) this.mobileHeroName.textContent = p.name;
        if (this.mobileHeroLevel) this.mobileHeroLevel.textContent = `Lv. ${p.level}`;
        if (this.mobileHudUnspentDot) {
            if (p.unspentStatPoints > 0) {
                this.mobileHudUnspentDot.style.display = 'inline-flex';
                this.mobileHudUnspentDot.textContent = `+${p.unspentStatPoints}`;
            } else {
                this.mobileHudUnspentDot.style.display = 'none';
            }
        }
        if (this.mobileHpBar) this.mobileHpBar.style.width = `${hpPct}%`;
        if (this.mobileShieldBars) {
            const shields = Array.isArray(p.lifeShields) ? p.lifeShields : [];
            const n = shields.length;
            const maxHpVal = Math.max(1, p.maxHp || 1);
            for (let layer = 0; layer < 3; layer++) {
                const barEl = this.mobileShieldBars[layer];
                if (!barEl) continue;
                const shieldVal = (n >= layer + 1) ? Math.max(0, Number(shields[n - 1 - layer]) || 0) : 0;
                barEl.style.width = `${Math.max(0, Math.min(100, (shieldVal / maxHpVal) * 100))}%`;
            }
        }
        if (this.mobileHpText) {
            this.mobileHpText.textContent = p.totalLifeShield > 0
                ? `${fc(p.currentHp)}/${fc(p.maxHp)} 🔮`
                : `${fc(p.currentHp)}/${fc(p.maxHp)}`;
        }
        if (this.mobileExpBar) this.mobileExpBar.style.width = `${expPct}%`;
        if (this.mobileGoldText) this.mobileGoldText.textContent = fci(p.gold);

        this.renderEquipmentSlotsUI();
        this.updateAdminDefenseSummary();

        this.updateMovementHUD(true);
        this.scheduleAutoSave(350);
    }

    // Ultra-lightweight HUD update for tile-to-tile walking (avoids rebuilding Equipment sidebar DOM & Admin HTML on every step!)
    updateMovementHUD(forceBiomeRefresh = false) {
        const p = this.player;
        if (!p) return;

        if (this.coordsEl) this.coordsEl.textContent = p.isFlying ? `🪽 (${p.x}, ${p.y})` : `(${p.x}, ${p.y})`;
        if (this.btnToggleFlight) {
            if (p.canFly) {
                this.btnToggleFlight.style.display = 'inline-flex';
                this.btnToggleFlight.textContent = p.isFlying ? '🛬 Land (F)' : '🪽 Fly (F)';
                this.btnToggleFlight.classList.toggle('is-flying', !!p.isFlying);
            } else {
                this.btnToggleFlight.style.display = 'none';
            }
        }
        if (this.btnCtrlFly) {
            if (p.canFly) {
                this.btnCtrlFly.style.display = 'inline-flex';
                this.btnCtrlFly.classList.toggle('is-flying', !!p.isFlying);
                if (this.ctrlFlyLabel) this.ctrlFlyLabel.textContent = p.isFlying ? '🛬 Land' : '🪽 Fly';
                if (this.controlsActionsGrid) this.controlsActionsGrid.classList.add('has-flight');
            } else {
                this.btnCtrlFly.style.display = 'none';
                if (this.controlsActionsGrid) this.controlsActionsGrid.classList.remove('has-flight');
            }
        }

        const curTile = this.gameMap.getTile(p.x, p.y);
        const curBiome = curTile ? curTile.biome : BIOMES.PLAINS;
        const onTownTile = !!( !p.isFlying && curTile && curTile.type === TILE_TYPES.TOWN );
        if (this.btnOpenTown) {
            this.btnOpenTown.style.display = onTownTile ? 'inline-flex' : 'none';
        }
        if (this.btnCtrlTown) {
            this.btnCtrlTown.disabled = !onTownTile;
            this.btnCtrlTown.classList.toggle('has-alert', onTownTile);
        }

        const bossDefeated = this.gameMap.isBossDefeated(curBiome);
        if (forceBiomeRefresh || curBiome !== this._lastHudBiome || bossDefeated !== this._lastHudBossDefeated) {
            this._lastHudBiome = curBiome;
            this._lastHudBossDefeated = bossDefeated;

            const biomeIcons = {
                [BIOMES.PLAINS]: '🌿',
                [BIOMES.FOREST]: '🌲',
                [BIOMES.DESERT]: '🏜️',
                [BIOMES.HILLS]: '⛰️',
                [BIOMES.MOUNTAINS]: '🏔️'
            };
            if (this.currentBiomeDisplay) {
                this.currentBiomeDisplay.textContent = `${biomeIcons[curBiome] || '🌿'} ${curBiome}`;
            }

            const curBossLair = this.gameMap.bossLairs[curBiome] || this.gameMap.bossLairs[BIOMES.PLAINS];
            if (this.bossStatusEl && curBossLair) {
                if (bossDefeated) {
                    this.bossStatusEl.textContent = 'Defeated ✓';
                    this.bossStatusEl.className = 'boss-status defeated';
                } else {
                    this.bossStatusEl.textContent = `${curBossLair.bossName} (${curBossLair.x}, ${curBossLair.y})`;
                    this.bossStatusEl.className = 'boss-status alive';
                }
            }
        }
    }

    renderEquipmentSlotsUI() {
        if (!this.equipmentSlotsGrid) return;
        const p = this.player;
        const mh = p.equipment.mainHand;

        this.equipmentSlotsGrid.innerHTML = EQUIPMENT_SLOT_DEFS.map(slotDef => {
            const item = p.equipment[slotDef.key];
            const slotItems = p.getEquippableItemsForSlot(slotDef.key);
            const isExpanded = this.expandedEquipSlot === slotDef.key;
            const isOccupiedBy2H = slotDef.key === 'offHand' && mh && mh.isTwoHanded && !(mh.subtype === 'bow' && item && item.subtype === 'arrows');
            const unlockedInShop = this.isEquipmentUnlockMet(slotDef.unlockBoss);

            const activeItem = item || (slotDef.key === 'mainHand' ? (p.fistsWeapon || p.weapon) : null);
            let displayLabel = 'Empty';
            let statusCls = unlockedInShop ? 'slot-empty' : 'slot-locked-purchase';
            if (item) {
                const simpleLvlTag = `<span class="item-lvl-badge">Lv.${item.level || 1}</span>`;
                displayLabel = `<span class="slot-item-name-text">${item.icon} ${item.name}</span>${simpleLvlTag}`;
                statusCls = 'slot-equipped';
            } else if (slotDef.key === 'mainHand' && activeItem) {
                const simpleLvlTag = `<span class="item-lvl-badge">Lv.${activeItem.level || 1}</span>`;
                displayLabel = `<span class="slot-item-name-text">👊 Fists</span>${simpleLvlTag}`;
                statusCls = 'slot-equipped';
            } else if (isOccupiedBy2H) {
                displayLabel = `<span class="slot-item-name-text">2H (${mh.name})</span>`;
                statusCls = 'slot-occupied-2h';
            } else if (!unlockedInShop) {
                displayLabel = '🔒 Locked';
            }

            let subRowHtml = '';
            if (activeItem) {
                const basicText = this.summarizeItemBasicHud(activeItem, slotDef.key);
                const curExp = round1(activeItem.exp || 0);
                const reqExp = Math.max(1, round1(activeItem.expToNextLevel || 100));
                const expPct = Math.max(0, Math.min(100, (curExp / reqExp) * 100));
                subRowHtml = `
                    <div class="equip-slot-sub">
                        <span class="equip-slot-summary">${basicText}</span>
                        <span class="equip-slot-exp-pill" title="Item EXP: ${fmt1(curExp)} / ${fmt1(reqExp)}">
                            <span class="mini-exp-track"><span class="mini-exp-fill" style="width:${expPct}%"></span></span>
                            <span class="mini-exp-text">${fci(Math.floor(curExp))}/${fci(Math.floor(reqExp))}</span>
                        </span>
                    </div>
                `;
            }

            const countBadge = slotItems.length > 0
                ? `<span class="slot-inv-badge" title="${slotItems.length} item(s) stored in ${slotDef.label} bag">+${slotItems.length}</span>`
                : '';
            const caret = isExpanded ? '▾' : '▸';

            return `
                <div class="equip-slot-group">
                    <div class="equip-slot-row hoverable-info ${statusCls}" data-slot-key="${slotDef.key}" data-tooltip="slot-${slotDef.key}" title="Click to open ${slotDef.label} in the Paper-Doll Inventory">
                        <div class="equip-slot-top">
                            <span class="equip-slot-type">${slotDef.icon} ${slotDef.label} ${countBadge}</span>
                            <strong class="equip-slot-item">${displayLabel}</strong>
                        </div>
                        ${subRowHtml}
                    </div>
                </div>
            `;
        }).join('');

        // Clicking any slot row opens the Paper-Doll Inventory Modal directly to that slot's tab!
        this.equipmentSlotsGrid.querySelectorAll('.equip-slot-row').forEach(row => {
            row.addEventListener('click', () => {
                const slotKey = row.getAttribute('data-slot-key') || 'mainHand';
                this.openInventoryModal(slotKey);
            });
        });

        if (this.inventoryBagSection) {
            this.inventoryBagSection.style.display = 'none';
        }
        if (this.inventoryModal && this.inventoryModal.classList.contains('active')) {
            this.renderInventoryModal();
        }
    }

    // =========================================================================
    // MODAL 8: PAPER-DOLL EQUIPMENT & TABBED 9-SLOT INVENTORY SCREEN
    // =========================================================================
    openInventoryModal(slotKey = 'mainHand') {
        if (!this.inventoryModal) return;
        this.toggleMobileHudDrawer(false);
        this.heldDirections = [];
        this.hideHoverBox();
        if (slotKey && EQUIPMENT_SLOT_DEFS.some(s => s.key === slotKey)) {
            this.activeInventorySlotTab = slotKey;
        }
        this.inventoryModal.classList.add('active');
        this.renderInventoryModal();
    }

    closeInventoryModal() {
        this.hideHoverBox();
        if (this.inventoryModal) {
            this.inventoryModal.classList.remove('active');
        }
    }

    // =========================================================================
    // MODAL 9: GAME GUIDE & MECHANICS REFERENCE
    // =========================================================================
    openHelpGuideModal(tab = 'overview') {
        if (!this.helpGuideModal) return;
        this.heldDirections = [];
        this.hideHoverBox();
        this.activeHelpGuideTab = tab || 'overview';
        this.renderHelpGuideContent();
        this.helpGuideModal.classList.add('active');
    }

    closeHelpGuideModal() {
        this.hideHoverBox();
        if (this.helpGuideModal) {
            this.helpGuideModal.classList.remove('active');
        }
    }

    renderHelpGuideContent() {
        if (!this.helpGuideBody) return;
        const tab = this.activeHelpGuideTab || 'overview';
        if (this.helpGuideTabs) {
            this.helpGuideTabs.querySelectorAll('[data-guide-tab]').forEach(btn => {
                btn.classList.toggle('active', btn.getAttribute('data-guide-tab') === tab);
            });
        }

        if (tab === 'overview') {
            this.helpGuideBody.innerHTML = `
                <div class="guide-section">
                    <div class="guide-section-title">🗺️ World Structure &amp; Progression</div>
                    <div class="guide-list">
                        <div>• <strong>5 Escalating Regions:</strong> <strong>Plains ➔ Forest ➔ Desert ➔ Hills ➔ Mountains</strong>. Each region has its own Town, 4 tiers of monsters, a special monster, 10–15 Shrines, and a Regional Boss (ending with the <strong>${this.getCurrentMountainsBossLabel()}</strong>).</div>
                        <div>• <strong>Regional Difficulty Jump:</strong> Each new region jumps <strong>4×</strong> in monster Trait Points from the previous region's top tier, then doubles (<strong>2×</strong>) per tier within the region.</div>
                        <div>• <strong>Ground Danger Shades:</strong> <strong>Roads/Bridges</strong> have <strong>0.03×</strong> encounter rate and only spawn Tier 1 foes. <strong>Lightest ground</strong> spawns Tiers 1–2; <strong>Medium</strong> spawns Tiers 1–3; <strong>Darkest ground</strong> spawns all 4 tiers + special enemies.</div>
                    </div>
                </div>
                <div class="guide-section">
                    <div class="guide-section-title">👑 Bosses, Shrines &amp; Permadeath Legacy</div>
                    <div class="guide-list">
                        <div>• <strong>Boss Defeat Rewards:</strong> Grants a full current level's EXP + <strong>bonus Stat Points</strong> (1 / 3 / 9 / 27 / 81), unlocks new equipment slots in all shops, reveals all shrines in that region, and <strong>doubles the power of every remaining uncollected shrine</strong> on the map.</div>
                        <div>• <strong>Auto-Clear Previous Region:</strong> Once you defeat a region's Boss (e.g., Forest Boss), encounters in the <em>previous</em> region (Plains) resolve instantly for full Gold &amp; EXP without opening combat.</div>
                        <div>• <strong>Permadeath &amp; Corpses:</strong> If you die, your body remains on the map holding <strong>up to 3 random equipped items</strong> (reset to <strong>Lv.1 / 0 EXP</strong>, keeping their region &amp; enhancements; bag items are lost) and your gold (10%–20% recovered, boosted by CHA). Dying to a Boss places your body <strong>1 tile South</strong> of the Boss Lair so you can reclaim it safely.</div>
                        <div>• <strong>Shrine Discovery:</strong> Step onto a shrine with a lit ring to gain its stat, once. Any shrine visible on your 9×9 screen is automatically recorded on your World Map (<strong>M</strong>).</div>
                    </div>
                </div>
                <div class="guide-section">
                    <div class="guide-section-title">⌨️ Controls</div>
                    <div class="guide-formula">WASD / Arrows: Move  |  I: Equipment &amp; Inventory  |  M: World Map  |  F: Flee Combat  |  E: Continue  |  Esc: Close Modal</div>
                </div>
            `;
            return;
        }

        if (tab === 'stats') {
            this.helpGuideBody.innerHTML = `
                <div class="guide-section">
                    <div class="guide-section-title">📊 Core Attributes (Combat vs. Utility)</div>
                    <div class="guide-grid-2">
                        <div class="guide-card">
                            <strong>💪 Strength (STR) — Combat</strong><br>
                            <strong>+0.5 Physical Armor</strong> per point. Scales physical &amp; hybrid weapon damage and heavy Shields.
                        </div>
                        <div class="guide-card">
                            <strong>❤️ Constitution (CON) — Utility</strong><br>
                            <strong>+10 Max HP</strong> per point, scales Potion Heal Cap (<code>CON×5</code> base / <code>CON×10</code> upgraded), and scales Shield Damage Negation.
                        </div>
                        <div class="guide-card">
                            <strong>💨 Dexterity (DEX) — Combat</strong><br>
                            Scales weapon damage, <strong>+1% Dodge</strong> (negates <code>2×DEX</code> dmg), <strong>+1% Early Flee</strong>, <strong>+0.5% Extra Ranged Shot</strong> chain (max 95%, -10% after each roll), and Shield Block.
                        </div>
                        <div class="guide-card">
                            <strong>✨ Charisma (CHA) — Utility</strong><br>
                            Shop Discount: <code>max(CHA/(CHA+50), flat CHA)</code> up to 75% off (25% wholesale floor). Grants <strong>Shop Rerolls</strong> (1 at CHA 1, 2 at 3, 3 at 6, 4 at 10...), <strong>+3% Monster Gold</strong>, and <strong>+5% Corpse Gold Recovery</strong>.
                        </div>
                        <div class="guide-card">
                            <strong>🧠 Inteligence (INT) — Combat</strong><br>
                            Scales Magic &amp; hybrid weapons, plus <strong>+1% Crit Chance</strong>. Excess Crit Chance <strong>above 100%</strong> adds <code>√(excess)%</code> to bonus <strong>Crit Damage</strong> (e.g., +100% excess ➔ +10% Crit Dmg)!
                        </div>
                        <div class="guide-card">
                            <strong>📘 Wizdom (WIZ) — Utility</strong><br>
                            Boosts EXP gain by <code>1 + WIZ² × 0.01</code> and increases <strong>Stat Points per Level-Up</strong>: <strong>1</strong> at WIZ 1, <strong>2</strong> at WIZ 3, <strong>3</strong> at WIZ 6, <strong>4</strong> at WIZ 10, <strong>5</strong> at WIZ 15...
                        </div>
                    </div>
                </div>
                <div class="guide-section">
                    <div class="guide-section-title">🧮 Flat Modifiers vs. Multipliers</div>
                    <div class="guide-formula">Effective Stat = round( (Base Stat + Flat Gear Bonuses) × Gear Multipliers )</div>
                    <div class="guide-list">
                        <div>• <strong>Flat Stat Bonuses</strong> (e.g. <code>+6 STR</code> on armor, or high hard stats on Rings/Amulets) add directly to your Base Stat <em>before</em> multipliers.</div>
                        <div>• <strong>Stat Multipliers</strong> (e.g. <code>STR ×1.24</code>, <code>CON ×1.60</code>) multiply your total <code>(Base + Flat)</code> and <strong>stack multiplicatively</strong> across slots (e.g., <code>1.20×</code> and <code>1.50×</code> = <code>1.80×</code>).</div>
                        <div>• <strong>Armor Slot Scaling:</strong> Multipliers grow strictly by slot (<code>Boots &lt; Headgear &lt; Trousers &lt; Cloak &lt; Chest</code>) and by Region. Single-focus armors grant larger bonuses than dual-focus armors.</div>
                        <div>• <strong>Rings &amp; Amulets:</strong> Grant Magic Armor, large flat combat stats (2–3× armor), a strong <code>WIZ</code> or <code>CHA</code> multiplier, and either <strong>Oppressive</strong> or <strong>Clever</strong> that adds to your attacks.</div>
                    </div>
                </div>
            `;
            return;
        }

        if (tab === 'combat') {
            this.helpGuideBody.innerHTML = `
                <div class="guide-section">
                    <div class="guide-section-title">📐 Damage &amp; Defense Equations</div>
                    <div class="guide-formula">
                        Single-Stat Weapon: [ Stat × MinMod , Stat × MaxMod ]  — wider swings, highest peak damage<br>
                        Dual-Stat Weapon: Dual Power = 2×√(StatA × StatB)  ➔  [ Dual × MinMod , Dual × MaxMod ]  — peaks at 50/50 split (= StatA + StatB) for higher floor &amp; solid consistent damage!<br>
                        Critical Hit: (Min + Max) × (1 + Crit Dmg Bonus + √(Excess Crit %))  [Masterwork: ×2 | Bypasses Block]<br>
                        Max HP: 4 + (CON × 10)<br>
                        Armor Mitigation: Negated = Flat (1➔1, 3➔2, 6➔3, 10➔4...) + Raw × (Armor / (Armor + K))<br>
                        Final Damage = max(0, Raw - Negated)  |  Player K: Phys 500, Mag 100  |  Enemy K scales by Region  |  Negative Armor amplifies damage!
                    </div>
                </div>
                <div class="guide-section">
                    <div class="guide-section-title">⚔️ 1H vs. 2H, Off-Hand, Ranged &amp; Shields</div>
                    <div class="guide-grid-2">
                        <div class="guide-card">
                            <strong>🗡️ 1-Handed (1H) Weapons</strong><br>
                            Equip in Main Hand (<strong>1.0×</strong> dmg) or Off-Hand (<strong>0.5×</strong> dmg + <strong>full Attributes</strong>). Dual-wielding strikes with both hands every tick. Gains <strong>1</strong> stat point per item level.
                        </div>
                        <div class="guide-card">
                            <strong>🪓 2-Handed (2H) Weapons</strong><br>
                            Uses both hands (cannot pair with Off-Hand). Has <strong>~2× as many Attributes</strong> (3–4) and gains <strong>2</strong> stat points per item level.
                        </div>
                        <div class="guide-card">
                            <strong>🏹 Ranged &amp; Magic Weapons</strong><br>
                            Open combat with high-powered free ranged attack(s) strung across separate ticks, followed by weaker close-range attacks afterwards. Bows/Slings hit harder on ranged volleys than comparable 2H melee and chain extra shots at <strong>0.5% per DEX</strong> (max 95%, <strong>-10%</strong> per roll). Magic weapons unleash a devastating single opening blast (with 2H Single-Stat INT staffs holding the highest single-hit damage potential in the game). Ranged weapons can <strong>Flee safely at any time</strong>.
                        </div>
                        <div class="guide-card">
                            <strong>🛡️ Shields (Off-Hand)</strong><br>
                            Roll <code>BlockStat × BlockMod</code> to block enemy hits, negating <strong>% of incoming dmg + Flat (Stat1×Mod1 + Stat2×Mod2)</strong> (always uses CON + DEX/STR/INT). Enemy Crits bypass shields.
                        </div>
                    </div>
                </div>
                <div class="guide-section">
                    <div class="guide-section-title">🏃 Fleeing Combat</div>
                    <div class="guide-list">
                        <div>• <strong>Ranged Weapon Equipped or After Tick 1:</strong> Pressing <strong>Flee (F)</strong> escapes immediately without taking damage.</div>
                        <div>• <strong>Melee Weapon Before Tick 1:</strong> Rolls <strong>DEX%</strong> to escape unscathed; if the roll fails, the enemy lands 1 hit before you escape.</div>
                    </div>
                </div>
            `;
            return;
        }

        if (tab === 'attributes') {
            this.helpGuideBody.innerHTML = `
                <div class="guide-section">
                    <div class="guide-section-title">✨ Equipment Attributes (Innate Abilities)</div>
                    <div class="guide-list">
                        <div><em>Attributes are innate combat abilities built into weapons, shields, rings, and amulets. They level up when the item levels up (distinct from shop <strong>Enhancements</strong>).</em></div>
                    </div>
                    <div class="guide-grid-2">
                        <div class="guide-card"><span class="guide-badge attr">Attribute</span><strong>🩸 Bleed</strong><br>Applies <strong>automatically on every hit</strong>. Adds <code>MaxStat × 0.10 × Lv</code> dmg/tick and <strong>stacks</strong> on every hit (e.g., 10 ➔ 20 ➔ 30/tick).</div>
                        <div class="guide-card"><span class="guide-badge attr">Attribute</span><strong>☠️ Poison</strong><br><strong>5% per Lv</strong> chance on hit to afflict the enemy's current attack and <strong>halve (-50%)</strong> its damage.</div>
                        <div class="guide-card"><span class="guide-badge attr">Attribute</span><strong>💫 Stun</strong><br><strong>2.5% per Lv</strong> chance on hit to make the enemy fail to attack on its next tick.</div>
                        <div class="guide-card"><span class="guide-badge attr">Attribute</span><strong>⚡ Double</strong><br><strong>5% per Lv</strong> chance to strike twice in a single tick (applies to Main Hand, Off-Hand, and Ranged free shots).</div>
                        <div class="guide-card"><span class="guide-badge attr">Attribute</span><strong>🎯 Crit Chance</strong><br><strong>+5% per Lv</strong> Crit Chance. Excess Crit Chance above 100% adds <code>√(excess)%</code> to Crit Damage.</div>
                        <div class="guide-card"><span class="guide-badge attr">Attribute</span><strong>💥 Crit Damage</strong><br><strong>+5% per Lv</strong> bonus Critical Hit Damage multiplier.</div>
                        <div class="guide-card"><span class="guide-badge attr">Attribute</span><strong>🔨 Oppressive</strong><br>Ignores <strong>2.5% per Lv</strong> of enemy Physical Armor (stacks from Weapon + Ring + Amulet + Shield; &gt;100% creates negative armor).</div>
                        <div class="guide-card"><span class="guide-badge attr">Attribute</span><strong>✨ Clever</strong><br>Ignores <strong>2.5% per Lv</strong> of enemy Magical Armor (stacks from Weapon + Ring + Amulet + Shield; &gt;100% creates negative armor).</div>
                        <div class="guide-card"><span class="guide-badge attr">Attribute</span><strong>☄️ Unstoppable</strong><br><strong>2.5% per Lv</strong> chance to set enemy Armor &amp; Magic Armor to <strong>0</strong> for that hit (Oppressive/Clever still push it negative!).</div>
                    </div>
                </div>
            `;
            return;
        }

        if (tab === 'gear') {
            this.helpGuideBody.innerHTML = `
                <div class="guide-section">
                    <div class="guide-section-title">🔼 Equipment EXP &amp; Leveling</div>
                    <div class="guide-list">
                        <div>• Every equipped item (including bare <strong>Fists</strong>) gains the exact same EXP as your hero. Base cost is <strong>100 EXP</strong> for Lv.1➔2, doubling each level (<code>100 ➔ 200 ➔ 400...</code>).</div>
                        <div>• Each level upgrades a random stat or <strong>Attribute</strong> already on that item, scaled by its regional <strong>Tier (T = 1..5)</strong>: Weapons gain <code>+0.1×T</code> MinMod, <code>+0.2×T</code> MaxMod, or <code>+1 Lv</code> Attribute (<strong>2H weapons gain 2 upgrades/level</strong>). Armor gains <code>+5×T</code> Armor, <code>+1×T</code> Flat Stat, or <code>+0.05×T</code> Multiplier.</div>
                    </div>
                </div>
                <div class="guide-section">
                    <div class="guide-section-title">✨ Shop Enhancements (Distinct from Attributes)</div>
                    <div class="guide-grid-2">
                        <div class="guide-card"><span class="item-chip chip-enh" style="margin-right:5px;">✨ BRUTAL</span><strong>(Plains+)</strong><br><strong>Weapons:</strong> Adds <code>+MIN</code> to <code>MAX</code> dmg (<code>[MIN, MAX+MIN]</code>).<br><strong>Shields:</strong> Reflects <strong>50%</strong> of blocked dmg (<strong>100%</strong> if Masterwork).<br><strong>Armor:</strong> Reflects negated dmg back (<code>pieces/4</code> rounded up, min 1/piece; Rings/Amulets <code>1/2</code>).</div>
                        <div class="guide-card"><span class="item-chip chip-enh" style="margin-right:5px;">✨ ENCHANTED (-50% EXP)</span><strong>(Forest+)</strong><br><strong>Halves (-50%)</strong> the EXP required for every level of that piece of equipment (<code>50 ➔ 100 ➔ 200...</code>).</div>
                        <div class="guide-card"><span class="item-chip chip-enh" style="margin-right:5px;">✨ MASTERWORK</span><strong>(Desert+)</strong><br><code>1.25×</code> Weapon &amp; Shield Flat Negate mods, <code>1.5×</code> Armor / M.Armor / Shield Block, <strong>+10% Shield Block Reduction</strong>, <strong>(MIN + MAX) × 2</strong> Weapon Crits, and <code>2×</code> Brutal reflect.</div>
                        <div class="guide-card"><span class="item-chip chip-enh" style="margin-right:5px;">✨ RUNIC</span><strong>(Hills+, Weapons)</strong><br><code>1.15×</code> Weapon scaling modifiers.</div>
                        <div class="guide-card"><span class="item-chip chip-enh" style="margin-right:5px;">✨ ANCIENT</span><strong>(Mountains+ / Titan)</strong><br><code>1.25×</code> all primary item stats &amp; <strong>+10% Shield Block Reduction</strong>. Stacks multiplicatively with Masterwork &amp; Runic!</div>
                    </div>
                </div>
                <div class="guide-section">
                    <div class="guide-section-title">🎲 How "Reroll Enhancements" Works</div>
                    <div class="guide-list">
                        <div>• Uses 1 shared <strong>CHA Reroll</strong> in any Town Shop to roll a <strong>10% chance</strong> for each Enhancement available in that region onto every item in that town's shops.</div>
                        <div>• <strong>Existing Enhancements NEVER disappear</strong>—new ones only stack on top.</div>
                        <div>• Any Enhancement rolled in a town <strong>automatically carries forward</strong> to the same item template in all subsequent towns, and unlocks any already-owned shop item so you can buy the newly enhanced version.</div>
                    </div>
                </div>
                <div class="guide-section">
                    <div class="guide-section-title">🧪 How Potion Upgrades Work</div>
                    <div class="guide-list">
                        <div>• Permanent upgrades sold by the <strong>Magician</strong> (each costs <strong>3×</strong> the next tier's potion price: <code>450g ➔ 4,500g ➔ 45,000g</code>):</div>
                        <div>• <strong>Lvl 1 (15g):</strong> Heals <code>min(50% Max HP, CON×5)</code>.</div>
                        <div>• <strong>Lvl 2 (150g):</strong> Heals <code>min(100% Max HP, CON×10)</code> + <strong>1× 100% Life Shield</strong>.</div>
                        <div>• <strong>Lvl 3 (1,500g):</strong> Heals <code>min(100% Max HP, CON×10)</code> + <strong>2× separate 100% Life Shields</strong>.</div>
                        <div>• <strong>Lvl 4 (15,000g):</strong> Heals <code>min(100% Max HP, CON×10)</code> + <strong>3× separate 100% Life Shields</strong>.</div>
                        <div>• <strong>Life Shields &amp; Cost Note:</strong> Life Shields absorb un-negated post-dodge/block damage and <strong>ignore all excess over-damage</strong> when a shield breaks. Upgrading permanently raises shop potion prices (10× per tier). Any lower-tier potions you already own are kept and <strong>used first</strong>, or can be refunded for the exact gold you spent on them via <strong>Sell Lesser Potions</strong>.</div>
                    </div>
                </div>
            `;
        }
    }

    renderInventoryModal() {
        const p = this.player;
        if (!p || !this.inventoryModal) return;
        const activeSlot = this.activeInventorySlotTab || 'mainHand';
        const activeSlotDef = EQUIPMENT_SLOT_DEFS.find(s => s.key === activeSlot) || EQUIPMENT_SLOT_DEFS[0];
        const mh = p.equipment.mainHand;
        const ohw = p.offHandWeapon;

        // 1. Header Summary: Full-width structured Attributes row + Combat/Defense/Gold/Potions row
        if (this.inventoryModalSummary) {
            const atkStr = ohw
                ? `${fc(p.minAtk)}–${fc(p.maxAtk)} + ${fc(p.offHandMinAtk)}–${fc(p.offHandMaxAtk)}`
                : `${fc(p.minAtk)}–${fc(p.maxAtk)}`;
            const oppPct = round1(ArmorSystem.getArmorIgnorePctForBonusLevel(p.getAttackBonusLevel(p.weapon, 'oppressive')) * 100);
            const clvPct = round1(ArmorSystem.getArmorIgnorePctForBonusLevel(p.getAttackBonusLevel(p.weapon, 'clever')) * 100);
            const potLvl = (p.potionUpgradeLevel || 0) + 1;
            const potCount = p.potions || 0;
            const curPotCfg = typeof p.getCurrentPotionConfig === 'function' ? p.getCurrentPotionConfig() : null;
            const shieldTotal = p.totalLifeShield || 0;
            const hpStr = shieldTotal > 0 ? `${fc(p.currentHp)}/${fc(p.maxHp)} (+${fc(shieldTotal)})` : `${fc(p.currentHp)}/${fc(p.maxHp)}`;

            const attrDefs = [
                { key: 'str', icon: '💪', label: 'STR', val: p.str },
                { key: 'dex', icon: '💨', label: 'DEX', val: p.dex },
                { key: 'int', icon: '🧠', label: 'INT', val: p.int },
                { key: 'con', icon: '❤️', label: 'CON', val: p.con },
                { key: 'cha', icon: '✨', label: 'CHA', val: p.cha },
                { key: 'wiz', icon: '📘', label: 'WIZ', val: p.wiz }
            ];
            const attrChipsHtml = attrDefs.map(a => {
                const baseVal = Math.round(Number((p.stats && p.stats[a.key]) || 0));
                const mult = typeof p.getEquipmentStatMultiplier === 'function' ? p.getEquipmentStatMultiplier(a.key) : 1;
                const multTag = mult > 1.001 ? `<span class="inv-stat-chip-mult">×${mult.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}</span>` : '';
                return `
                    <div class="inv-stat-chip is-attr hoverable-info" data-tooltip="stat-${a.key}" title="${a.label}: ${a.val.toLocaleString()} (Base: ${baseVal.toLocaleString()})">
                        <span class="inv-stat-chip-label">${a.icon} ${a.label}</span>
                        <span class="inv-stat-chip-base" title="Base ${a.label}: ${baseVal.toLocaleString()}">${fci(baseVal)}</span>
                        <span class="inv-stat-chip-val">${fci(a.val)}${multTag}</span>
                    </div>
                `;
            }).join('');

            this.inventoryModalSummary.innerHTML = `
                <div class="inv-header-stats-row primary-attributes">
                    ${attrChipsHtml}
                </div>
                <div class="inv-header-stats-row combat-totals">
                    <div class="inv-stat-chip is-combat is-hp hoverable-info" data-tooltip="hp" title="HP: ${fmt1(p.currentHp)} / ${fmt1(p.maxHp)}">
                        <span class="inv-stat-chip-label">❤️ HP</span>
                        <span class="inv-stat-chip-val">${hpStr}</span>
                    </div>
                    <div class="inv-stat-chip is-combat hoverable-info" data-tooltip="weapon" title="Attack Range: ${atkStr}">
                        <span class="inv-stat-chip-label">⚔️ Atk</span>
                        <span class="inv-stat-chip-val">${atkStr}</span>
                    </div>
                    <div class="inv-stat-chip is-combat hoverable-info" data-tooltip="crit" title="Crit Chance">
                        <span class="inv-stat-chip-label">🎯 Crit</span>
                        <span class="inv-stat-chip-val">${Math.round((p.critChance || 0) * 100)}%</span>
                    </div>
                    <div class="inv-stat-chip is-combat hoverable-info" data-tooltip="dodge" title="Dodge Chance">
                        <span class="inv-stat-chip-label">💨 Dodge</span>
                        <span class="inv-stat-chip-val">${Math.round((p.dodgeChance || 0) * 100)}%</span>
                    </div>
                    <div class="inv-stat-chip is-combat hoverable-info" data-tooltip="armor" title="Physical Armor: ${p.totalArmor.toLocaleString()} • Oppressive: -${oppPct}%">
                        <span class="inv-stat-chip-label">🛡️ Arm</span>
                        <span class="inv-stat-chip-val">${fci(p.totalArmor)}${oppPct > 0 ? ` <small style="color:#ffd042;">(-${oppPct}%)</small>` : ''}</span>
                    </div>
                    <div class="inv-stat-chip is-combat hoverable-info" data-tooltip="magic-armor" title="Magic Armor: ${p.totalMagicArmor.toLocaleString()} • Clever: -${clvPct}%">
                        <span class="inv-stat-chip-label">🔮 M.Arm</span>
                        <span class="inv-stat-chip-val">${fci(p.totalMagicArmor)}${clvPct > 0 ? ` <small style="color:#b26ae2;">(-${clvPct}%)</small>` : ''}</span>
                    </div>
                    <div class="inv-stat-chip is-combat is-gold hoverable-info" data-tooltip="gold" title="Gold: ${Math.round(p.gold || 0).toLocaleString()}g">
                        <span class="inv-stat-chip-label">💰 Gold</span>
                        <span class="inv-stat-chip-val">${fci(p.gold || 0)}g</span>
                    </div>
                    <div class="inv-stat-chip is-combat is-potion hoverable-info" data-tooltip="potion" title="${curPotCfg ? curPotCfg.name : 'Healing Potion'} (Tier Lv.${potLvl}) — ${potCount} in pouch">
                        <span class="inv-stat-chip-label">🧪 Pot</span>
                        <span class="inv-stat-chip-val">Lv.${potLvl} • ${potCount}</span>
                    </div>
                </div>
            `;
        }

        // 2. Render 9 Slot Tabs
        if (this.inventorySlotTabs) {
            this.inventorySlotTabs.innerHTML = EQUIPMENT_SLOT_DEFS.map(slotDef => {
                const bagCount = p.getEquippableItemsForSlot(slotDef.key).length;
                const badgeHtml = bagCount > 0 ? `<span class="tab-bag-count">+${bagCount}</span>` : '';
                const isActive = slotDef.key === activeSlot;
                return `
                    <button type="button" class="inv-slot-tab-btn ${isActive ? 'active' : ''}" data-inv-tab="${slotDef.key}">
                        <span>${slotDef.icon}</span>
                        <span>${slotDef.label}</span>
                        ${badgeHtml}
                    </button>
                `;
            }).join('');

            this.inventorySlotTabs.querySelectorAll('[data-inv-tab]').forEach(btn => {
                btn.addEventListener('click', () => {
                    this.activeInventorySlotTab = btn.getAttribute('data-inv-tab') || 'mainHand';
                    this.renderInventoryModal();
                });
            });
        }

        // 3. Left Pane: Player Model / Paper-Doll Diagram of all 9 Equipped Slots
        if (this.inventoryPaperdollPane) {
            const buildAtAGlanceTags = (item) => {
                if (!item) return '';
                const bits = [];
                if (Array.isArray(item.enhancements) && item.enhancements.length > 0) {
                    const enhShort = { brutal: 'Brutal', enchanted: 'Ench', masterwork: 'MW', runic: 'Runic', ancient: 'Ancient' };
                    bits.push(item.enhancements.map(e => enhShort[e] || e).slice(0, 2).join('/'));
                }
                if (item.statMultipliers) {
                    for (const [k, v] of Object.entries(item.statMultipliers)) {
                        if (v && v > 1.001) bits.push(`${k.toUpperCase()}×${Number(v).toFixed(2).replace(/0$/, '')}`);
                    }
                }
                if (item.statBonuses) {
                    for (const [k, v] of Object.entries(item.statBonuses)) {
                        if (v && v > 0) bits.push(`+${fci(v)} ${k.toUpperCase()}`);
                    }
                }
                if (item.innateBonuses && bits.length < 2) {
                    for (const [ak, bObj] of Object.entries(item.innateBonuses)) {
                        const lvl = (bObj && (bObj.level || bObj.lvl)) || 0;
                        if (lvl <= 0) continue;
                        const def = INNATE_BONUS_DEFS[ak];
                        if (def) bits.push(`${def.icon}${def.name}`);
                        if (bits.length >= 2) break;
                    }
                }
                if (bits.length === 0 && item.region) {
                    bits.push(item.region);
                }
                return bits.slice(0, 2).join(' • ');
            };

            const buildNode = (slotKey, gridCol, gridRow) => {
                const sDef = EQUIPMENT_SLOT_DEFS.find(s => s.key === slotKey) || { key: slotKey, label: slotKey, icon: '🎒' };
                const eqItem = p.equipment[slotKey];
                const effectiveItem = eqItem || (slotKey === 'mainHand' ? (p.fistsWeapon || p.weapon) : null);
                const isOccupied2H = (slotKey === 'offHand' && !eqItem && mh && mh.isTwoHanded);
                const bagItems = p.getEquippableItemsForSlot(slotKey);
                const isSelected = slotKey === activeSlot;

                let hasItemCls = '';
                let bodyHtml = '';
                let footerHtml = '';

                if (eqItem || (slotKey === 'mainHand' && effectiveItem)) {
                    const showItem = eqItem || effectiveItem;
                    hasItemCls = 'has-item';
                    const curExp = round1(showItem.exp || 0);
                    const reqExp = Math.max(1, round1(showItem.expToNextLevel || 100));
                    const expPct = Math.max(0, Math.min(100, (curExp / reqExp) * 100));
                    const primaryStat = this.summarizeItemBasicHud(showItem, slotKey);
                    const extraTags = buildAtAGlanceTags(showItem);
                    const iconTxt = eqItem ? (showItem.icon || sDef.icon) : '👊';
                    bodyHtml = `
                        <div class="pd-node-item" title="${showItem.name} Lv.${showItem.level || 1}">
                            <span class="slot-item-name-text">${iconTxt} ${showItem.name}</span>
                            <span class="item-lvl-badge">Lv.${showItem.level || 1}</span>
                        </div>
                        <div class="pd-node-primary">${primaryStat}</div>
                        ${extraTags ? `<div class="pd-node-tags">${extraTags}</div>` : ''}
                    `;
                    footerHtml = `
                        <div class="pd-node-sub">
                            <span class="equip-slot-exp-pill">
                                <span class="mini-exp-track"><span class="mini-exp-fill" style="width:${expPct}%"></span></span>
                                <span class="mini-exp-text">${fci(Math.floor(curExp))}/${fci(Math.floor(reqExp))}</span>
                            </span>
                        </div>
                    `;
                } else if (isOccupied2H) {
                    bodyHtml = `
                        <div class="pd-node-2h-label">⚔️ 2H Active</div>
                        <div class="pd-node-tags">${mh.name}</div>
                    `;
                    footerHtml = `
                        <div class="pd-node-sub">
                            <span class="pd-node-bag-pill ${bagItems.length > 0 ? 'has-spares' : ''}">${bagItems.length > 0 ? `🎒 ${bagItems.length} in bag` : 'Both hands'}</span>
                        </div>
                    `;
                } else {
                    bodyHtml = `<div class="pd-node-empty-label">Empty</div>`;
                    footerHtml = `
                        <div class="pd-node-sub">
                            <span class="pd-node-bag-pill ${bagItems.length > 0 ? 'has-spares' : ''}">${bagItems.length > 0 ? `🎒 ${bagItems.length} in bag` : '0 in bag'}</span>
                        </div>
                    `;
                }

                const bagPill = bagItems.length > 0 ? `<span class="slot-inv-badge">+${bagItems.length}</span>` : '';
                return `
                    <div class="paperdoll-slot-node hoverable-info ${hasItemCls} ${isSelected ? 'active-slot' : ''}"
                         style="grid-column:${gridCol};grid-row:${gridRow};"
                         data-pd-slot="${slotKey}"
                         data-tooltip="slot-${slotKey}">
                        <div class="pd-node-top">
                            <span>${sDef.icon} ${sDef.label}</span>
                            ${bagPill}
                        </div>
                        <div class="pd-node-body">${bodyHtml}</div>
                        ${footerHtml}
                    </div>
                `;
            };

            // Build each of the 9 transparent anatomical clickable hotspots overlaid onto the live Hero Model:
            const buildHeroHotspot = (slotKey) => {
                const sDef = EQUIPMENT_SLOT_DEFS.find(s => s.key === slotKey) || { label: slotKey, icon: '' };
                const eq = p.equipment[slotKey];
                const isSelected = slotKey === activeSlot;
                const itemDesc = eq ? eq.name : (slotKey === 'mainHand' ? 'Fists (2H)' : 'Empty');
                return `
                    <button type="button"
                            class="paperdoll-hotspot hs-${slotKey} ${isSelected ? 'is-selected' : ''} hoverable-info"
                            data-pd-slot="${slotKey}"
                            data-tooltip="slot-${slotKey}"
                            aria-label="${sDef.label}: ${itemDesc}"
                            title="${sDef.label}: ${itemDesc}"></button>
                `;
            };

            const activeSlotMeta = EQUIPMENT_SLOT_DEFS.find(s => s.key === activeSlot) || EQUIPMENT_SLOT_DEFS[0];
            const dptTracker = p.dptTracker || { totalTicks: 0, fightsCounted: 0 };
            const avgDpt = p.averageDpt || 0;
            const dptFights = dptTracker.fightsCounted || 0;
            const dptTicks = dptTracker.totalTicks || 0;

            this.inventoryPaperdollPane.innerHTML = `
                <div class="paperdoll-title">${p.name} • Lv. ${p.level}</div>
                <div class="paperdoll-grid">
                    ${buildNode('cloak', 1, 1)}
                    ${buildNode('head', 2, 1)}
                    ${buildNode('amulet', 3, 1)}

                    ${buildNode('mainHand', 1, 2)}
                    <div class="paperdoll-hero-figure">
                        <div class="paperdoll-model-stage" id="inv-paperdoll-model-stage">
                            <canvas id="inv-paperdoll-hero-canvas" class="paperdoll-hero-canvas"></canvas>
                            ${buildHeroHotspot('head')}
                            ${buildHeroHotspot('cloak')}
                            ${buildHeroHotspot('amulet')}
                            ${buildHeroHotspot('chest')}
                            ${buildHeroHotspot('mainHand')}
                            ${buildHeroHotspot('offHand')}
                            ${buildHeroHotspot('ring')}
                            ${buildHeroHotspot('trousers')}
                            ${buildHeroHotspot('boots')}
                        </div>
                        <div class="paperdoll-model-caption" id="paperdoll-model-caption">${activeSlotMeta.icon} ${activeSlotMeta.label}</div>
                    </div>
                    ${buildNode('offHand', 3, 2)}

                    ${buildNode('chest', 1, 3)}
                    ${buildNode('ring', 3, 3)}

                    ${buildNode('trousers', 1, 4)}
                    ${buildNode('boots', 2, 4)}
                    <div class="paperdoll-dpt-card hoverable-info" style="grid-column:3;grid-row:4;" data-tooltip="dpt-tracker">
                        <div class="paperdoll-dpt-top">
                            <span class="paperdoll-dpt-label">📈 Avg DPT</span>
                            <button type="button" id="btn-inv-reset-avg-dpt" class="dpt-reset-btn" title="Reset Avg DPT Counter">↺</button>
                        </div>
                        <strong id="inv-avg-dpt-val" class="paperdoll-dpt-val" title="Exact Avg DPT: ${fmt1(avgDpt)} dmg/tick">${fc(avgDpt)}/t</strong>
                        <span id="inv-avg-dpt-meta" class="paperdoll-dpt-meta">${dptFights} ${dptFights === 1 ? 'fight' : 'fights'} • ${fci(dptTicks)} ${dptTicks === 1 ? 'tick' : 'ticks'}</span>
                    </div>
                </div>
            `;

            const invStageEl = this.inventoryPaperdollPane.querySelector('#inv-paperdoll-model-stage');
            const invHeroCanvas = this.inventoryPaperdollPane.querySelector('#inv-paperdoll-hero-canvas');
            // Click areas in sprite pixels, measured from between the hero's feet
            const spriteHotspots = {
                head: [-8, -31, 8, -18], amulet: [-3, -18, 3, -15], chest: [-6, -15, 6, -8], trousers: [-6, -8, 6, -4], boots: [-7, -4, 7, 2],
                cloak: [6, -20, 13, -13], offHand: [6, -13, 17, 0], ring: [6, -17, 11, -13], mainHand: [-22, -24, -8, -2]
            };

            const redrawPaperdollHero = (hoverSlot = null) => {
                if (!invHeroCanvas || !invStageEl || typeof HeroSprite === 'undefined') return;
                const stageW = invStageEl.clientWidth || 158;
                const stageH = invStageEl.clientHeight || 224;
                const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
                const targetW = Math.max(1, Math.round(stageW * dpr));
                const targetH = Math.max(1, Math.round(stageH * dpr));
                if (invHeroCanvas.width !== targetW || invHeroCanvas.height !== targetH) {
                    invHeroCanvas.width = targetW;
                    invHeroCanvas.height = targetH;
                }
                // Largest whole-number enlargement that fits, so every pixel stays square
                const wide = p.equipment && (p.equipment.mainHand || p.equipment.offHand) || p.canFly;
                const k = Math.max(1, Math.floor(Math.min(targetW / (wide ? 46 : 28), targetH / 42)));
                const footX = Math.round(targetW / 2), footY = Math.round(targetH / 2 + 17 * k);
                invStageEl.querySelectorAll('.paperdoll-hotspot[data-pd-slot]').forEach(hs => {
                    const b = spriteHotspots[hs.getAttribute('data-pd-slot')];
                    if (!b) return;
                    const left = Math.max(0, (footX + b[0] * k) / dpr), top = Math.max(0, (footY + b[1] * k) / dpr);
                    hs.style.left = `${left}px`;
                    hs.style.top = `${top}px`;
                    hs.style.width = `${Math.min(stageW - left, (b[2] - b[0]) * k / dpr)}px`;
                    hs.style.height = `${Math.min(stageH - top, (b[3] - b[1]) * k / dpr)}px`;
                });
                const invHeroCtx = invHeroCanvas.getContext('2d');
                if (!invHeroCtx) return;
                invHeroCtx.clearRect(0, 0, targetW, targetH);
                const light = hoverSlot || activeSlot;
                const img = HeroSprite.frame(p, 'down', 'idle', Math.floor((this.animTick || 0) / 12) % HeroSprite.FRAMES.idle, light);
                blitPixels(invHeroCtx, img, footX - HeroSprite.OX * k, footY - HeroSprite.OY * k, img.width * k, img.height * k);
                this._paperdoll = { canvas: invHeroCanvas, redraw: () => redrawPaperdollHero(hoverSlot) };
            };
            redrawPaperdollHero(null);
            if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(() => redrawPaperdollHero(null));
            }

            const modelCaptionEl = this.inventoryPaperdollPane.querySelector('#paperdoll-model-caption');
            this.inventoryPaperdollPane.querySelectorAll('.paperdoll-hotspot').forEach(hs => {
                hs.addEventListener('mouseenter', () => {
                    const sk = hs.getAttribute('data-pd-slot');
                    redrawPaperdollHero(sk);
                    if (!modelCaptionEl) return;
                    const sDef = EQUIPMENT_SLOT_DEFS.find(s => s.key === sk);
                    if (sDef) modelCaptionEl.textContent = `${sDef.icon} ${sDef.label}`;
                });
                hs.addEventListener('mouseleave', () => {
                    redrawPaperdollHero(null);
                    if (modelCaptionEl) modelCaptionEl.textContent = `${activeSlotMeta.icon} ${activeSlotMeta.label}`;
                });
            });

            // Also glow the matching item directly on the hero when hovering any of the surrounding 9 slot cards!
            this.inventoryPaperdollPane.querySelectorAll('.paperdoll-slot-node[data-pd-slot]').forEach(card => {
                card.addEventListener('mouseenter', () => {
                    const sk = card.getAttribute('data-pd-slot');
                    redrawPaperdollHero(sk);
                });
                card.addEventListener('mouseleave', () => {
                    redrawPaperdollHero(null);
                });
            });

            const btnInvResetDpt = this.inventoryPaperdollPane.querySelector('#btn-inv-reset-avg-dpt');
            if (btnInvResetDpt) {
                btnInvResetDpt.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (this.player && typeof this.player.resetDptTracker === 'function') {
                        this.player.resetDptTracker();
                    }
                    if (window.soundManager) window.soundManager.playClick();
                    this.hideHoverBox();
                    this.updateUI();
                    this.saveGameState(true);
                });
            }

            this.inventoryPaperdollPane.querySelectorAll('[data-pd-slot]').forEach(node => {
                node.addEventListener('click', () => {
                    this.activeInventorySlotTab = node.getAttribute('data-pd-slot') || 'mainHand';
                    if (window.soundManager) window.soundManager.playClick();
                    this.renderInventoryModal();
                });
            });
        }

        // 4. Right Pane: Equipped Item in Active Slot + All Owned Items for Active Slot
        if (this.inventorySlotItemsPane) {
            const eqItem = p.equipment[activeSlot];
            const slotItems = p.getEquippableItemsForSlot(activeSlot);

            const canSwapHands = (activeSlot === 'mainHand' || activeSlot === 'offHand') && p.canSwapMainAndOffHand();
            const swapControlsHtml = canSwapHands ? `
                <span class="compare-trigger-box hoverable-info" data-tooltip="swap-hands">⚖️ Compare Swap</span>
                <button type="button" class="slot-drawer-btn equip offhand" style="flex:0 0 auto;" data-modal-swap-hands="1">🔄 Swap Hands</button>
            ` : '';

            let equippedSectionHtml = '';
            if (eqItem) {
                const isSoulbound = !!eqItem.lockedByDjinn;
                const soulboundBadge = isSoulbound ? `<span class="item-chip chip-soulbound">🔒 Bound (Djinn)</span>` : '';
                const unequipBtnHtml = isSoulbound
                    ? `<button type="button" class="slot-drawer-btn unequip" style="flex:0 0 auto;opacity:0.45;cursor:not-allowed;" disabled title="Permanently bound by the Djinn — cannot be unequipped or replaced">🔒 Bound</button>`
                    : `<button type="button" class="slot-drawer-btn unequip" style="flex:0 0 auto;" data-modal-unequip="${activeSlot}">Unequip</button>`;
                equippedSectionHtml = `
                    <div class="inv-item-card is-equipped-card">
                        <div class="inv-item-card-header">
                            <div class="inv-item-card-title">
                                <strong>${eqItem.icon} ${eqItem.name}</strong>
                                ${this.formatItemLevelBadgeHtml(eqItem)}
                                <span class="item-slot-badge">${this.getItemSlotOrHandednessLabel(eqItem)}</span>
                                <span class="drawer-equipped-tag">✓ CURRENTLY EQUIPPED</span>
                                ${soulboundBadge}
                            </div>
                            <div class="inv-card-header-actions">
                                ${swapControlsHtml}
                                ${unequipBtnHtml}
                            </div>
                        </div>
                        ${this.renderItemCardStatsHtml(eqItem, { showExpBar: true, showComparison: false, isOffHand: activeSlot === 'offHand' && (eqItem.canOffHand || p.canDualWield2H) })}
                    </div>
                `;
            } else if (activeSlot === 'mainHand' && p.fistsWeapon) {
                equippedSectionHtml = `
                    <div class="inv-item-card is-equipped-card">
                        <div class="inv-item-card-header">
                            <div class="inv-item-card-title">
                                <strong>👊 ${p.fistsWeapon.name}</strong>
                                ${this.formatItemLevelBadgeHtml(p.fistsWeapon)}
                                <span class="item-slot-badge">2H Unarmed</span>
                                <span class="drawer-equipped-tag">✓ ACTIVE DEFAULT</span>
                            </div>
                            ${swapControlsHtml ? `<div class="inv-card-header-actions">${swapControlsHtml}</div>` : ''}
                        </div>
                        ${this.renderItemCardStatsHtml(p.fistsWeapon, { showExpBar: true, showComparison: false })}
                    </div>
                `;
            } else {
                const occNote = (activeSlot === 'offHand' && mh && mh.isTwoHanded && !p.canDualWield2H)
                    ? `Occupied by 2-Handed weapon (${mh.name} Lv.${mh.level || 1}). Equipping an Off-Hand item moves ${mh.name} to bag.`
                    : `None equipped.${p.canDualWield2H && activeSlot === 'offHand' ? " (Titan's Grip active: pair 2H weapons or Shields here!)" : ''}`;
                equippedSectionHtml = `
                    <div class="shop-empty-note">
                        ${occNote}
                        ${swapControlsHtml ? `<div class="inv-card-header-actions" style="justify-content:center;margin-top:8px;">${swapControlsHtml}</div>` : ''}
                    </div>
                `;
            }

            const oppositeHandItem = (canSwapHands && activeSlot === 'mainHand')
                ? p.equipment.offHand
                : ((canSwapHands && activeSlot === 'offHand') ? p.equipment.mainHand : null);

            let swapListCardHtml = '';
            if (oppositeHandItem) {
                const oppHandTag = this.getItemSlotOrHandednessLabel(oppositeHandItem);
                const oppLvlTag = this.formatItemLevelBadgeHtml(oppositeHandItem);
                const currentlyInLabel = activeSlot === 'mainHand' ? '🛡️ EQUIPPED IN OFF-HAND' : '⚔️ EQUIPPED IN MAIN HAND';
                const swapPreviewStats = this.renderItemCardStatsHtml(oppositeHandItem, {
                    showExpBar: true,
                    showComparison: false,
                    isOffHand: activeSlot === 'offHand' && oppositeHandItem.canOffHand
                });
                swapListCardHtml = `
                    <div class="inv-item-card is-swap-candidate-card">
                        <div class="inv-item-card-header">
                            <div class="inv-item-card-title">
                                <strong>${oppositeHandItem.icon} ${oppositeHandItem.name}</strong>
                                ${oppLvlTag}
                                <span class="item-slot-badge">${oppHandTag}</span>
                                <span class="drawer-swap-tag">${currentlyInLabel}</span>
                            </div>
                            <div class="slot-drawer-actions" style="width:auto;align-items:center;">
                                <span class="compare-trigger-box hoverable-info" data-tooltip="swap-hands">⚖️ Compare Swap</span>
                                <button type="button" class="slot-drawer-btn equip offhand" data-modal-swap-hands="1">🔄 Swap Main ⇄ Off-Hand</button>
                            </div>
                        </div>
                        ${swapPreviewStats}
                    </div>
                `;
            }

            const totalListedCount = slotItems.length + (oppositeHandItem ? 1 : 0);
            const bagCardsHtml = totalListedCount > 0
                ? swapListCardHtml + slotItems.map((invItem, idx) => {
                    const handTag = this.getItemSlotOrHandednessLabel(invItem);
                    const lvlTag = this.formatItemLevelBadgeHtml(invItem);
                    const blockedByTitanGrip = p.isWeaponBlockedByTitanGrip(invItem);
                    const slotLocked = p.isSlotLockedByDjinn(activeSlot);
                    const canEquipOffHandBtn = (activeSlot === 'mainHand' && !blockedByTitanGrip && (invItem.canOffHand || p.canDualWield2H) && this.isEquipmentUnlockMet('Plains') && !p.isSlotLockedByDjinn('offHand'));
                    const extraOffHandBtn = canEquipOffHandBtn
                        ? `<button type="button" class="slot-drawer-btn equip offhand" data-modal-equip-slot="${activeSlot}" data-modal-equip-target="offHand" data-modal-equip-idx="${idx}" title="Equip in Off-Hand (0.5x damage + full innate bonuses)">Equip Off-Hand (0.5×)</button>`
                        : '';
                    const primaryEquipDisabled = blockedByTitanGrip || slotLocked;
                    const primaryEquipLabel = blockedByTitanGrip
                        ? `🚫 Sealed (Titan's Grip)`
                        : (slotLocked ? `🔒 Slot Bound` : `Equip in ${activeSlotDef.label}`);
                    return `
                        <div class="inv-item-card">
                            <div class="inv-item-card-header">
                                <div class="inv-item-card-title">
                                    <strong>${invItem.icon} ${invItem.name}</strong>
                                    ${lvlTag}
                                    <span class="item-slot-badge">${handTag}</span>
                                    ${blockedByTitanGrip ? `<span class="item-chip chip-blocked">🚫 Ranged Sealed</span>` : ''}
                                </div>
                                <div class="slot-drawer-actions" style="width:auto;align-items:center;">
                                    <span class="compare-trigger-box hoverable-info" data-tooltip="inv-item-${activeSlot}-${idx}">⚖️ Compare</span>
                                    <button type="button" class="slot-drawer-btn equip" ${primaryEquipDisabled ? 'disabled style="opacity:0.45;cursor:not-allowed;"' : ''} data-modal-equip-slot="${activeSlot}" data-modal-equip-target="${activeSlot}" data-modal-equip-idx="${idx}">${primaryEquipLabel}</button>
                                    ${extraOffHandBtn}
                                </div>
                            </div>
                            ${this.renderItemCardStatsHtml(invItem, { showExpBar: true, showComparison: true, preferSlot: activeSlot })}
                        </div>
                    `;
                }).join('')
                : `<div class="shop-empty-note">No items in bag.</div>`;

            this.inventorySlotItemsPane.innerHTML = `
                <div class="inv-pane-slot-header">
                    <span class="inv-pane-slot-title">${activeSlotDef.icon} ${activeSlotDef.label}</span>
                    <span class="inv-pane-slot-count">${totalListedCount} in bag</span>
                </div>
                <div class="inv-pane-section-title">
                    <span>Equipped</span>
                </div>
                ${equippedSectionHtml}
                <div class="inv-pane-section-title" style="margin-top:4px;">
                    <span>In Bag (${totalListedCount})</span>
                </div>
                <div class="inv-bag-items-grid">
                    ${bagCardsHtml}
                </div>
            `;

            this.inventorySlotItemsPane.querySelectorAll('[data-modal-swap-hands]').forEach(btn => {
                btn.addEventListener('click', () => {
                    if (this.player.swapMainAndOffHand()) {
                        if (window.soundManager) window.soundManager.playClick();
                        const newMh = this.player.equipment.mainHand ? this.player.equipment.mainHand.name : 'Fists';
                        const newOh = this.player.equipment.offHand ? this.player.equipment.offHand.name : 'Empty';
                        this.addWorldLog(`🔄 Swapped hands: Main Hand = ${newMh}, Off-Hand = ${newOh}!`);
                        this.hideHoverBox();
                        this.updateUI();
                    }
                });
            });

            this.inventorySlotItemsPane.querySelectorAll('[data-modal-unequip]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const sKey = btn.getAttribute('data-modal-unequip');
                    const removed = this.player.unequipSlot(sKey);
                    if (removed) {
                        if (window.soundManager) window.soundManager.playClick();
                        this.addWorldLog(`🎒 Unequipped ${removed.name} to ${activeSlotDef.label} inventory.`);
                        this.hideHoverBox();
                        this.updateUI();
                    }
                });
            });

            this.inventorySlotItemsPane.querySelectorAll('[data-modal-equip-slot]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const sKey = btn.getAttribute('data-modal-equip-slot');
                    const targetSlot = btn.getAttribute('data-modal-equip-target') || sKey;
                    const idx = parseInt(btn.getAttribute('data-modal-equip-idx'), 10);
                    const slotList = this.player.getEquippableItemsForSlot(sKey);
                    const chosen = slotList[idx];
                    if (chosen) {
                        this.player.equipItem(chosen, targetSlot);
                        if (window.soundManager) window.soundManager.playClick();
                        const note = (targetSlot === 'offHand' && chosen.canOffHand) ? ' in Off-Hand (0.5× Dmg)' : ` in ${targetSlot}`;
                        this.addWorldLog(`⚔️ Equipped ${chosen.name}${note}!`);
                        this.hideHoverBox();
                        this.updateUI();
                    }
                });
            });
        }
    }

    // =========================================================================
    // LIVE ADMIN & BALANCE PLAYTESTING PANEL
    // =========================================================================
    buildAdminDefenseSummaryHtml() {
        const p = this.player;
        const cfg = GAME_CONFIG;
        if (!p) return '';
        const physA = p.totalArmor;
        const strArm = p.strArmorBonus || 0;
        const gearArm = Math.max(0, round1((p.imbuedElement === 'Earth' ? (physA / 1.25) : physA) - strArm));
        const physFlat = ArmorSystem.getFlatNegation(physA);
        const physMult = ArmorSystem.getDamageMultiplierAfterFlat(physA, cfg.physicalArmorK);
        const physNegPct = ((1 - physMult) * 100).toFixed(1);
        const physThroughPct = (physMult * 100).toFixed(1);

        const magA = p.totalMagicArmor;
        const magFlat = ArmorSystem.getFlatNegation(magA);
        const magMult = ArmorSystem.getDamageMultiplierAfterFlat(magA, cfg.magicalArmorK);
        const magNegPct = ((1 - magMult) * 100).toFixed(1);
        const magThroughPct = (magMult * 100).toFixed(1);

        const w = p.weapon;
        const isMagicWep = !!(w && w.damageType === 'magical');
        const oppLvl = typeof p.getAttackBonusLevel === 'function' ? p.getAttackBonusLevel(w, 'oppressive') : Player.getItemBonusLevel(w, 'oppressive');
        const clvLvl = typeof p.getAttackBonusLevel === 'function' ? p.getAttackBonusLevel(w, 'clever') : Player.getItemBonusLevel(w, 'clever');
        const ignPhysPct = round1(ArmorSystem.getArmorIgnorePctForBonusLevel(oppLvl) * 100);
        const ignMagPct = round1(ArmorSystem.getArmorIgnorePctForBonusLevel(clvLvl) * 100);
        const shieldRow = p.equippedShield
            ? `<div class="telem-row"><span>🧱 Shield Block (${p.equippedShield.name}):</span> <strong>${(p.shieldBlockChance * 100).toFixed(0)}% • -${Math.round(p.shieldBlockReductionPct * 100)}% + ${fmt1(p.shieldDamageNegated)} flat</strong></div>`
            : '';

        return `
            <div class="admin-defense-grid">
                <div class="telem-row"><span>Your Weapon Type:</span> <strong>${isMagicWep ? '🔮 Magical' : '⚔️ Physical'} (${fmt1(p.minAtk)}–${fmt1(p.maxAtk)}${p.isDualWielding ? ` + OH ${fmt1(p.offHandMinAtk)}–${fmt1(p.offHandMaxAtk)}` : ''} Dmg)</strong></div>
                <div class="telem-row"><span>Crit / Dodge:</span> <strong>🎯 ${(p.critChance * 100).toFixed(0)}% (${(p.critDamageMultiplier * 100).toFixed(0)}%) | 💨 ${(p.dodgeChance * 100).toFixed(0)}% (-${fmt1(p.dodgeDamageNegated)})</strong></div>
                <div class="telem-row"><span>Your Armor Ignore:</span> <strong>🔨 -${ignPhysPct}% Phys Arm | ✨ -${ignMagPct}% Magic Arm</strong></div>
                ${shieldRow}
                <div class="telem-row"><span>🛡️ Physical Armor (${physA} = ${gearArm} Gear + ${fmt1(strArm)} STR):</span> <strong>-${fmt1(physFlat)} flat + -${physNegPct}% (${physThroughPct}% through)</strong></div>
                <div class="telem-row"><span>🔮 Magical Armor (${magA}):</span> <strong>-${fmt1(magFlat)} flat + -${magNegPct}% (${magThroughPct}% through)</strong></div>
            </div>
        `;
    }

    updateAdminDefenseSummary() {
        const el = document.getElementById('admin-player-defense-summary');
        if (el) {
            el.innerHTML = this.buildAdminDefenseSummaryHtml();
        }
    }

    renderAdminPanel() {
        if (!this.adminContent) return;
        const p = this.player;
        const cfg = GAME_CONFIG;
        const activeTab = this.adminActiveTab || 'combat';
        const showPane = (tabName) => (activeTab === 'all' || activeTab === tabName);
        const regionIds = REGION_ENEMY_POOLS[this.adminEnemyRegionFilter] || REGION_ENEMY_POOLS.Plains;
        const bossId = REGION_BOSS_IDS[this.adminEnemyRegionFilter] || 'alpha_wolf';
        const displayEnemyIds = [...regionIds, bossId];
        const liveTelemHtml = (this.combatEngine && this.combatEngine.mob)
            ? this.combatEngine.buildTelemetryHtml()
            : `<div class="admin-telem-empty">Enter any combat or click a <strong>🎯 Boss Dummy</strong> above to view live per-tick Armor, Magic Damage, Crits, Ranged, Bleed/Slow, and DPT telemetry.</div>`;

        this.adminContent.innerHTML = `
            <!-- Pinned Quick Playtest Toolbar -->
            <div class="admin-toolbar-card">
                <div class="admin-quick-buttons">
                    <button type="button" id="admin-btn-heal" class="admin-btn success" title="Restore Full HP">❤️ Heal</button>
                    <button type="button" id="admin-btn-lvlup" class="admin-btn accent" title="Grant 1 Level Up">🌟 +1 Lv</button>
                    <button type="button" id="admin-btn-gold" class="admin-btn warn" title="Add 500 Gold">💰 +500g</button>
                    <button type="button" id="admin-btn-unlock-all" class="admin-btn accent" title="Unlock All Boss Shop Tiers">🔓 Unlock Gear</button>
                    <button type="button" id="admin-btn-reset-char" class="admin-btn danger" title="Start a New Character">🔄 New Hero</button>
                </div>

                <!-- Segmented Admin Category Tabs -->
                <div class="admin-nav-tabs">
                    <button type="button" class="admin-tab-btn ${activeTab === 'combat' ? 'active' : ''}" data-admin-tab="combat">📊 Combat</button>
                    <button type="button" class="admin-tab-btn ${activeTab === 'hero' ? 'active' : ''}" data-admin-tab="hero">🧙 Hero &amp; Map</button>
                    <button type="button" class="admin-tab-btn ${activeTab === 'enemies' ? 'active' : ''}" data-admin-tab="enemies">👹 Enemies</button>
                    <button type="button" class="admin-tab-btn ${activeTab === 'balance' ? 'active' : ''}" data-admin-tab="balance">📐 Balance</button>
                    <button type="button" class="admin-tab-btn ${activeTab === 'all' ? 'active' : ''}" data-admin-tab="all" title="Show All Sections">📑 All</button>
                </div>
            </div>

            <!-- TAB 1: COMBAT TELEMETRY, MITIGATION & BOSS DUMMIES -->
            <div class="admin-tab-pane ${showPane('combat') ? 'active' : ''}" data-admin-pane="combat">
                <div class="admin-section">
                    <div class="admin-section-title">🎯 Fight Regional Boss Dummies</div>
                    <div class="admin-quick-buttons">
                        ${BIOME_ORDER.map(b => `<button type="button" class="admin-btn accent" data-admin-dummy="${b}">🎯 ${b}</button>`).join('')}
                    </div>
                </div>

                <div class="admin-section">
                    <div class="admin-section-title">🛡️ Your Build Mitigation &amp; Penetration</div>
                    <div id="admin-player-defense-summary">${this.buildAdminDefenseSummaryHtml()}</div>
                </div>

                <div class="admin-section">
                    <div class="admin-section-title">📊 Live Fight Telemetry</div>
                    <div id="admin-live-combat-telemetry" class="admin-live-telemetry-box">${liveTelemHtml}</div>
                </div>
            </div>

            <!-- TAB 2: HERO STATS, TELEPORTS & RUN STATE -->
            <div class="admin-tab-pane ${showPane('hero') ? 'active' : ''}" data-admin-pane="hero">
                <div class="admin-section">
                    <div class="admin-section-title">🧙 Hero Attributes &amp; Level</div>
                    <div class="admin-grid-3">
                        <label>Level <input type="number" id="admin-p-level" value="${p.level}" min="1" step="1" /></label>
                        <label>EXP <input type="number" id="admin-p-exp" value="${Math.round(p.exp)}" min="0" step="1" /></label>
                        <label>Stat Pts <input type="number" id="admin-p-pts" value="${p.unspentStatPoints}" min="0" step="1" /></label>
                    </div>
                    <div class="admin-grid-2" style="margin-top:6px;">
                        <label>💪 STR <input type="number" id="admin-p-str" value="${p.str}" min="0" step="1" /></label>
                        <label>❤️ CON <input type="number" id="admin-p-con" value="${p.con}" min="0" step="1" /></label>
                        <label>💨 DEX <input type="number" id="admin-p-dex" value="${p.dex}" min="0" step="1" /></label>
                        <label>✨ CHA <input type="number" id="admin-p-cha" value="${p.cha}" min="0" step="1" /></label>
                        <label>🧠 INT <input type="number" id="admin-p-int" value="${p.int}" min="0" step="1" /></label>
                        <label>📘 WIZ <input type="number" id="admin-p-wiz" value="${p.wiz}" min="0" step="1" /></label>
                    </div>
                </div>

                <div class="admin-section">
                    <div class="admin-section-title">🗺️ Region Teleports</div>
                    <div class="admin-sub-label">🏘️ Towns</div>
                    <div class="admin-quick-buttons">
                        ${BIOME_ORDER.map(b => `<button type="button" class="admin-btn" data-tp-town="${b}">🏘️ ${b}</button>`).join('')}
                    </div>
                    <div class="admin-sub-label" style="margin-top:4px;">👑 Boss Lairs</div>
                    <div class="admin-quick-buttons">
                        ${BIOME_ORDER.map(b => `<button type="button" class="admin-btn warn" data-tp-boss="${b}">👑 ${b}</button>`).join('')}
                    </div>
                </div>

                <div class="admin-section">
                    <div class="admin-section-title">👨 Goodman &amp; Run State</div>
                    <div class="admin-grid-2">
                        <label>Death Count
                            <input type="number" id="admin-death-count" value="${this.runState.deathCount}" min="0" step="1" />
                        </label>
                        <label>Djinn Wishes (0–3)
                            <input type="number" id="admin-djinn-wishes" value="${p.djinnWishesGranted}" min="0" max="3" step="1" />
                        </label>
                    </div>
                    <div class="admin-quick-buttons" style="margin-top:6px;">
                        <button type="button" id="admin-btn-djinn-wish" class="admin-btn accent" title="Open the 5-Wish Djinn Modal">🧞 Djinn Wish</button>
                        <button type="button" id="admin-btn-lair-prompt" class="admin-btn warn" title="Preview Mountains Lair Entry / Forsaken Hero Cycle">👑 Lair Prompt</button>
                        <button type="button" id="admin-btn-toggle-wings" class="admin-btn ${p.canFly ? 'success' : ''}" title="Grant/Remove Wings of the Sky">🪽 Wings: ${p.canFly ? 'ON' : 'OFF'}</button>
                        <button type="button" id="admin-btn-toggle-titangrip" class="admin-btn ${p.canDualWield2H ? 'success' : ''}" title="Grant/Remove Titan's Grip (2H Dual-Wield)">⚔️ 2H DW: ${p.canDualWield2H ? 'ON' : 'OFF'}</button>
                        <button type="button" id="admin-btn-wipe-save" class="admin-btn danger" title="Clear browser auto-save from localStorage">🗑️ Wipe Auto-Save</button>
                    </div>
                    <div style="font-size: 18px; font-family: var(--type-bold);color:#8e9ab0;margin-top:5px;">
                        Mountains Boss: <strong style="color:#fff2a6;">${this.runState.forsakenHeroBoss ? `Forsaken Hero (${this.runState.forsakenHeroBoss.heroName} Lv.${this.runState.forsakenHeroBoss.level})` : 'Ancient Dragon'}</strong> • Cycles: <strong>${this.runState.lairCyclesCount || 0}</strong>
                        ${this.runState.forsakenHeroBoss ? ` <button type="button" id="admin-btn-reset-dragon" class="admin-btn" style="padding:1px 6px;font-size: 14px; font-family: var(--type-tall);margin-left:4px;">Reset to Dragon</button>` : ''}
                    </div>
                </div>
            </div>

            <!-- TAB 3: REGIONAL ENEMIES & BOSSES -->
            <div class="admin-tab-pane ${showPane('enemies') ? 'active' : ''}" data-admin-pane="enemies">
                <div class="admin-section">
                    <div class="admin-section-title">👹 Enemies by Region</div>
                    <div class="admin-quick-buttons">
                        ${BIOME_ORDER.map(b => `
                            <button type="button" class="admin-btn ${this.adminEnemyRegionFilter === b ? 'accent' : ''}" data-admin-region="${b}">${b}</button>
                        `).join('')}
                    </div>
                    <div class="admin-enemies-list">
                        ${displayEnemyIds.map(id => (id === 'ancient_dragon' && this.runState.forsakenHeroBoss) ? this.renderAdminForsakenHeroRow(this.runState.forsakenHeroBoss) : this.renderAdminEnemyRow(cfg.enemies[id])).join('')}
                    </div>
                </div>
            </div>

            <!-- TAB 4: CORE FORMULAS & SCALING CONSTANTS -->
            <div class="admin-tab-pane ${showPane('balance') ? 'active' : ''}" data-admin-pane="balance">
                <div class="admin-section">
                    <div class="admin-section-title">📐 Core Player &amp; Combat Constants</div>
                    <div class="admin-grid-2">
                        <label>Player Phys K <input type="number" id="admin-cfg-phys-k" value="${cfg.physicalArmorK}" step="10" min="1" /></label>
                        <label>Player Mag K <input type="number" id="admin-cfg-mag-k" value="${cfg.magicalArmorK}" step="10" min="1" /></label>
                        <label>STR Armor / pt <input type="number" id="admin-cfg-str-arm" value="${cfg.strArmorPerPoint !== undefined ? cfg.strArmorPerPoint : 0.5}" step="0.1" min="0" /></label>
                        <label>CON HP / pt <input type="number" id="admin-cfg-con-hp" value="${cfg.conHpPerPoint}" step="1" min="1" /></label>
                        <label>Bleed ×MaxStat/Lv <input type="number" id="admin-cfg-bleed-coeff" value="${cfg.bleedMaxStatPerLevel !== undefined ? cfg.bleedMaxStatPerLevel : 0.10}" step="0.01" min="0" /></label>
                        <label>Enemy Bleed % <input type="number" id="admin-cfg-enemy-bleed-chance" value="${cfg.enemyBleedApplyChance !== undefined ? cfg.enemyBleedApplyChance : 0.50}" step="0.05" min="0" max="1" /></label>
                        <label>Stun Chance / Lv <input type="number" id="admin-cfg-stun-lvl" value="${cfg.stunChancePerLevel !== undefined ? cfg.stunChancePerLevel : 0.025}" step="0.005" min="0" max="1" /></label>
                        <label>Ranged / DEX <input type="number" id="admin-cfg-ranged-dex" value="${cfg.rangedExtraChancePerDex !== undefined ? cfg.rangedExtraChancePerDex : 0.005}" step="0.001" min="0" max="0.1" /></label>
                        <label>Ranged Decay <input type="number" id="admin-cfg-ranged-decay" value="${cfg.rangedChainDecayPerShot !== undefined ? cfg.rangedChainDecayPerShot : 0.10}" step="0.01" min="0" max="1" /></label>
                        <label>CHA Discount K <input type="number" id="admin-cfg-cha-k" value="${cfg.chaShopDiscountK !== undefined ? cfg.chaShopDiscountK : 50}" step="5" min="1" /></label>
                        <label>CHA Floor Ratio <input type="number" id="admin-cfg-cha-floor" value="${cfg.chaShopMinCostRatio !== undefined ? cfg.chaShopMinCostRatio : 0.25}" step="0.05" min="0.05" max="1" /></label>
                        <label>Encounter Rate <input type="number" id="admin-cfg-enc-rate" value="${cfg.encounterRate}" step="0.01" min="0" max="1" /></label>
                        <label>Combat Tick (ms) <input type="number" id="admin-cfg-tick-ms" value="${cfg.combatTickMs}" step="50" min="100" /></label>
                    </div>
                </div>

                <div class="admin-section">
                    <div class="admin-section-title">🛡️ Regional Enemy Armor K</div>
                    <div class="admin-region-grid">
                        <div class="admin-region-head">Region</div>
                        <div class="admin-region-head">Phys K</div>
                        <div class="admin-region-head">Mag K</div>
                        ${BIOME_ORDER.map(b => {
                            const rk = (cfg.enemyArmorKByRegion && cfg.enemyArmorKByRegion[b]) || { physical: cfg.physicalArmorK, magical: cfg.magicalArmorK };
                            return `
                                <div><strong>${b}</strong></div>
                                <input type="number" data-admin-region-k="${b}" data-k-kind="physical" value="${rk.physical}" min="1" step="50" />
                                <input type="number" data-admin-region-k="${b}" data-k-kind="magical" value="${rk.magical}" min="1" step="50" />
                            `;
                        }).join('')}
                    </div>
                </div>

                <div class="admin-section">
                    <div class="admin-section-title">✨ Regional Enemy Attribute Scale (TP / Rank)</div>
                    <div class="admin-region-grid-2">
                        <div class="admin-region-head">Region</div>
                        <div class="admin-region-head">Points per Rank</div>
                        ${BIOME_ORDER.map(b => {
                            const sc = (cfg.enemyAttrRegionScale && cfg.enemyAttrRegionScale[b]) || 1;
                            return `
                                <div><strong>${b}</strong></div>
                                <input type="number" data-admin-attr-scale="${b}" value="${sc}" min="1" step="1" />
                            `;
                        }).join('')}
                    </div>
                </div>
            </div>
        `;

        this.bindAdminEvents();
    }

    getAdminEnemyTraitSum(e) {
        if (!e || !e.traits) return 0;
        const t = e.traits;
        let sum = (t.hp || 0) + (t.minDmg || 0) + (t.maxDmg || 0) + (t.armor || 0) + (t.magicArmor || 0);
        const attrKeys = (typeof ENEMY_ATTRIBUTE_KEYS !== 'undefined' && Array.isArray(ENEMY_ATTRIBUTE_KEYS))
            ? ENEMY_ATTRIBUTE_KEYS
            : ['poison', 'bleed', 'stun', 'double', 'crit_chance', 'crit_damage', 'oppressive', 'clever', 'unstoppable'];
        for (const k of attrKeys) {
            sum += (t[k] || 0);
        }
        return sum;
    }

    getAdminEnemyAttrLabel(attrKey) {
        const labels = {
            poison: '☠️ Poison',
            bleed: '🩸 Bleed',
            stun: '💫 Stun',
            double: '⚡ Double',
            crit_chance: '🎯 Crit%',
            crit_damage: '💥 CritDmg',
            oppressive: '🔨 Oppress',
            clever: '✨ Clever',
            unstoppable: '☄️ Unstop'
        };
        return labels[attrKey] || attrKey;
    }

    buildAdminEnemySummaryLine(e) {
        const armVal = ArmorSystem.getArmorForLevel(e.traits.armor || 0);
        const magArmVal = ArmorSystem.getArmorForLevel(e.traits.magicArmor || 0);
        const hpMin = 1 + (e.traits.hp || 0) * 4;
        const hpMax = 1 + (e.traits.hp || 0) * 5;
        const dmgTypeBadge = e.damageType === 'magical' ? '🔮 Magic' : '⚔️ Phys';
        return `${dmgTypeBadge} ${fmt1(e.minAtk)}–${fmt1(e.maxAtk)} | ❤️ ${hpMin.toLocaleString()}–${hpMax.toLocaleString()} | 🛡️ ${armVal.toLocaleString()} | 🔮 ${magArmVal.toLocaleString()}`;
    }

    renderAdminEnemyRow(e) {
        if (!e) return '';
        const tpSum = this.getAdminEnemyTraitSum(e);
        const tpMismatch = tpSum !== e.traitPoints;
        const attrBadges = (typeof Mob !== 'undefined' && typeof Mob.formatEnemyAttributeBadges === 'function')
            ? Mob.formatEnemyAttributeBadges(e)
            : [];
        const attrKeys = Array.isArray(e.attributes) ? e.attributes : [];
        const attrsBarHtml = attrBadges.length > 0
            ? attrBadges.map(b => `<span class="admin-attr-chip">${b}</span>`).join('')
            : `<span style="font-size: 14px; font-family: var(--type-tall);color:#8e9ab0;">No active attributes</span>`;

        const attrInputsHtml = attrKeys.length > 0
            ? `<div class="admin-enemy-attrs-inputs">
                ${attrKeys.map(ak => `
                    <label>${this.getAdminEnemyAttrLabel(ak)} Pts
                        <input type="number" data-enemy-trait="${ak}" value="${e.traits[ak] || 0}" min="0" step="1" />
                    </label>
                `).join('')}
               </div>`
            : '';

        return `
            <div class="admin-enemy-card" data-enemy-id="${e.id}">
                <div class="admin-enemy-header">
                    <div>
                        <strong>${e.isBoss ? '👑 ' : (e.isSpecial ? '✨ ' : '')}${e.name} (T${e.tier})</strong>
                        <span class="admin-enemy-tp-badge ${tpMismatch ? 'mismatch' : ''}" data-enemy-tp-badge>${tpSum.toLocaleString()} / ${e.traitPoints.toLocaleString()} TP</span>
                        <div class="admin-enemy-summary-line" data-enemy-summary style="font-size: 18px; font-family: var(--type-bold);color:#8e9ab0;margin-top:2px;">${this.buildAdminEnemySummaryLine(e)}</div>
                    </div>
                    <button type="button" class="admin-fight-btn" data-fight-enemy="${e.id}">⚔️ Fight</button>
                </div>
                <div class="admin-enemy-attrs-bar" data-enemy-attrs-bar>${attrsBarHtml}</div>
                <div class="admin-enemy-grid">
                    <label>HP Pts <input type="number" data-enemy-trait="hp" value="${e.traits.hp || 0}" min="0" step="1" /></label>
                    <label>MinD Pts <input type="number" data-enemy-trait="minDmg" value="${e.traits.minDmg || 0}" min="0" step="1" /></label>
                    <label>MaxD Pts <input type="number" data-enemy-trait="maxDmg" value="${e.traits.maxDmg || 0}" min="0" step="1" /></label>
                    <label>Arm Pts <input type="number" data-enemy-trait="armor" value="${e.traits.armor || 0}" min="0" step="1" /></label>
                    <label>M.Arm Pts <input type="number" data-enemy-trait="magicArmor" value="${e.traits.magicArmor || 0}" min="0" step="1" /></label>
                    <label>EXP <input type="number" data-enemy-field="exp" value="${e.exp}" min="0" step="1" /></label>
                </div>
                ${attrInputsHtml}
            </div>
        `;
    }

    bindAdminEvents() {
        const bindNum = (id, callback) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.addEventListener('input', () => {
                const v = parseFloat(el.value);
                if (!Number.isNaN(v)) {
                    callback(v);
                    this.updateUI();
                }
            });
        };

        this.adminContent.querySelectorAll('[data-admin-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                this.adminActiveTab = btn.getAttribute('data-admin-tab') || 'combat';
                this.adminContent.querySelectorAll('[data-admin-tab]').forEach(b => {
                    b.classList.toggle('active', b.getAttribute('data-admin-tab') === this.adminActiveTab);
                });
                this.adminContent.querySelectorAll('[data-admin-pane]').forEach(pane => {
                    const paneName = pane.getAttribute('data-admin-pane');
                    pane.classList.toggle('active', this.adminActiveTab === 'all' || paneName === this.adminActiveTab);
                });
            });
        });

        this.adminContent.querySelectorAll('[data-admin-dummy]').forEach(btn => {
            btn.addEventListener('click', () => {
                const biome = btn.getAttribute('data-admin-dummy') || 'Plains';
                this.startDummyEncounter(biome);
            });
        });

        const btnHeal = document.getElementById('admin-btn-heal');
        if (btnHeal) {
            btnHeal.addEventListener('click', () => {
                this.player.fullHeal();
                this.updateUI();
            });
        }

        const btnLvlUp = document.getElementById('admin-btn-lvlup');
        if (btnLvlUp) {
            btnLvlUp.addEventListener('click', () => {
                const needed = Math.max(1, this.player.expToNextLevel - this.player.exp);
                this.player.gainExp(needed, true);
                this.updateUI();
                this.syncAdminPanel();
                this.openLevelUpModal();
            });
        }

        const btnGold = document.getElementById('admin-btn-gold');
        if (btnGold) {
            btnGold.addEventListener('click', () => {
                this.player.gold += 500;
                this.updateUI();
            });
        }

        const btnUnlockAll = document.getElementById('admin-btn-unlock-all');
        if (btnUnlockAll) {
            btnUnlockAll.addEventListener('click', () => {
                BIOME_ORDER.forEach(b => this.gameMap.setBossDefeated(b, true));
                this.runState.townVisitedAfterPlainsBoss = true;
                this.addWorldLog(`🔓 Admin: All regional Boss equipment unlocks activated!`);
                this.updateUI();
            });
        }

        const btnResetChar = document.getElementById('admin-btn-reset-char');
        if (btnResetChar) {
            btnResetChar.addEventListener('click', () => {
                this.openCharacterCreationModal(true);
            });
        }

        bindNum('admin-death-count', (v) => {
            this.runState.deathCount = Math.max(0, Math.round(v));
            this.lastGoodmanDialogue = null;
        });
        bindNum('admin-djinn-wishes', (v) => {
            this.player.djinnWishesGranted = Math.max(0, Math.min(3, Math.round(v)));
        });

        const btnWipeSave = document.getElementById('admin-btn-wipe-save');
        if (btnWipeSave) {
            btnWipeSave.addEventListener('click', () => {
                this.clearSavedGameState();
                this.addWorldLog('🗑️ Admin: Cleared browser auto-save from localStorage.');
            });
        }

        const btnDjinnWish = document.getElementById('admin-btn-djinn-wish');
        if (btnDjinnWish) {
            btnDjinnWish.addEventListener('click', () => {
                this.queueDjinnWishEvent();
                this.openPendingSpecialEventModal();
            });
        }

        const btnLairPrompt = document.getElementById('admin-btn-lair-prompt');
        if (btnLairPrompt) {
            btnLairPrompt.addEventListener('click', () => {
                this.openLairEntryPromptModal();
            });
        }

        const btnToggleWings = document.getElementById('admin-btn-toggle-wings');
        if (btnToggleWings) {
            btnToggleWings.addEventListener('click', () => {
                this.player.canFly = !this.player.canFly;
                if (!this.player.canFly && this.player.isFlying) {
                    const spot = this.gameMap.findNearestWalkableTile(this.player.flyX, this.player.flyY);
                    this.player.isFlying = false;
                    this.player.x = spot.x;
                    this.player.y = spot.y;
                }
                this.renderAdminPanel();
                this.updateUI();
            });
        }

        const btnToggleTitanGrip = document.getElementById('admin-btn-toggle-titangrip');
        if (btnToggleTitanGrip) {
            btnToggleTitanGrip.addEventListener('click', () => {
                this.player.canDualWield2H = !this.player.canDualWield2H;
                this.renderAdminPanel();
                this.updateUI();
            });
        }

        const btnResetDragon = document.getElementById('admin-btn-reset-dragon');
        if (btnResetDragon) {
            btnResetDragon.addEventListener('click', () => {
                this.runState.forsakenHeroBoss = null;
                this.runState.lairCyclesCount = 0;
                this.gameMap.setMountainsBossInfo(null);
                this.addWorldLog('🐉 Admin: Reset Mountains Boss back to the Ancient Dragon.');
                this.renderAdminPanel();
                this.updateUI();
            });
        }

        // Town Teleports
        this.adminContent.querySelectorAll('[data-tp-town]').forEach(btn => {
            btn.addEventListener('click', () => {
                const biome = btn.getAttribute('data-tp-town');
                const town = this.gameMap.towns[biome];
                if (!town) return;
                this.player.x = town.x;
                this.player.y = town.y;
                this.player.visualX = town.x;
                this.player.visualY = town.y;
                this.updateUI();
                this.checkTileInteraction(town.x, town.y);
            });
        });

        // Boss Lair Teleports
        this.adminContent.querySelectorAll('[data-tp-boss]').forEach(btn => {
            btn.addEventListener('click', () => {
                const biome = btn.getAttribute('data-tp-boss');
                const lair = this.gameMap.bossLairs[biome];
                if (!lair) return;
                this.gameMap.setBossDefeated(biome, false);
                this.player.x = lair.x;
                this.player.y = lair.y;
                this.player.visualX = lair.x;
                this.player.visualY = lair.y;
                this.updateUI();
                this.checkTileInteraction(lair.x, lair.y);
            });
        });

        // Region Enemy Filter Tabs
        this.adminContent.querySelectorAll('[data-admin-region]').forEach(btn => {
            btn.addEventListener('click', () => {
                this.adminEnemyRegionFilter = btn.getAttribute('data-admin-region');
                this.renderAdminPanel();
            });
        });

        bindNum('admin-p-level', (v) => { this.player.level = Math.max(1, Math.round(v)); });
        bindNum('admin-p-exp', (v) => { this.player.exp = Math.max(0, Math.round(v)); });
        bindNum('admin-p-pts', (v) => { this.player.unspentStatPoints = Math.max(0, Math.round(v)); });
        bindNum('admin-p-str', (v) => { this.player.str = v; this.player.currentHp = Math.min(this.player.currentHp, this.player.maxHp); });
        bindNum('admin-p-dex', (v) => { this.player.dex = v; });
        bindNum('admin-p-con', (v) => { this.player.con = v; this.player.currentHp = Math.min(this.player.currentHp, this.player.maxHp); });
        bindNum('admin-p-wiz', (v) => { this.player.wiz = v; });
        bindNum('admin-p-cha', (v) => { this.player.cha = v; });
        bindNum('admin-p-int', (v) => { this.player.int = v; });

        bindNum('admin-cfg-phys-k', (v) => { GAME_CONFIG.physicalArmorK = Math.max(1, v); });
        bindNum('admin-cfg-mag-k', (v) => { GAME_CONFIG.magicalArmorK = Math.max(1, v); });
        bindNum('admin-cfg-str-arm', (v) => { GAME_CONFIG.strArmorPerPoint = Math.max(0, v); });
        bindNum('admin-cfg-con-hp', (v) => {
            GAME_CONFIG.conHpPerPoint = Math.max(1, v);
            this.player.currentHp = Math.min(this.player.currentHp, this.player.maxHp);
        });
        bindNum('admin-cfg-bleed-coeff', (v) => { GAME_CONFIG.bleedMaxStatPerLevel = Math.max(0, v); });
        bindNum('admin-cfg-enemy-bleed-chance', (v) => {
            GAME_CONFIG.enemyBleedApplyChance = Math.max(0, Math.min(1, v));
            this.refreshAllAdminEnemyCards();
        });
        bindNum('admin-cfg-stun-lvl', (v) => { GAME_CONFIG.stunChancePerLevel = Math.max(0, Math.min(1, v)); });
        bindNum('admin-cfg-ranged-dex', (v) => { GAME_CONFIG.rangedExtraChancePerDex = Math.max(0, Math.min(0.1, v)); });
        bindNum('admin-cfg-ranged-decay', (v) => { GAME_CONFIG.rangedChainDecayPerShot = Math.max(0, Math.min(1, v)); });
        bindNum('admin-cfg-cha-k', (v) => { GAME_CONFIG.chaShopDiscountK = Math.max(1, v); });
        bindNum('admin-cfg-cha-floor', (v) => { GAME_CONFIG.chaShopMinCostRatio = Math.max(0.05, Math.min(1, v)); });
        bindNum('admin-cfg-enc-rate', (v) => { GAME_CONFIG.encounterRate = Math.max(0, Math.min(1, v)); });
        bindNum('admin-cfg-tick-ms', (v) => { GAME_CONFIG.combatTickMs = Math.max(100, Math.round(v)); });

        this.adminContent.querySelectorAll('input[data-admin-region-k]').forEach(inp => {
            inp.addEventListener('input', () => {
                const biome = inp.getAttribute('data-admin-region-k');
                const kind = inp.getAttribute('data-k-kind');
                const v = parseFloat(inp.value);
                if (!Number.isNaN(v) && biome && kind && GAME_CONFIG.enemyArmorKByRegion && GAME_CONFIG.enemyArmorKByRegion[biome]) {
                    GAME_CONFIG.enemyArmorKByRegion[biome][kind] = Math.max(1, Math.round(v));
                    this.updateUI();
                }
            });
        });

        this.adminContent.querySelectorAll('input[data-admin-attr-scale]').forEach(inp => {
            inp.addEventListener('input', () => {
                const biome = inp.getAttribute('data-admin-attr-scale');
                const v = parseFloat(inp.value);
                if (!Number.isNaN(v) && biome && GAME_CONFIG.enemyAttrRegionScale) {
                    GAME_CONFIG.enemyAttrRegionScale[biome] = Math.max(1, Math.round(v));
                    this.refreshAllAdminEnemyCards();
                }
            });
        });

        this.adminContent.querySelectorAll('.admin-enemy-card').forEach(card => {
            const enemyId = card.getAttribute('data-enemy-id');
            const enemyCfg = GAME_CONFIG.enemies[enemyId];
            if (!enemyCfg) return;

            card.querySelectorAll('input[data-enemy-trait]').forEach(inp => {
                inp.addEventListener('input', () => {
                    const traitKey = inp.getAttribute('data-enemy-trait');
                    const val = parseInt(inp.value, 10);
                    if (!Number.isNaN(val)) {
                        enemyCfg.traits[traitKey] = Math.max(0, val);
                        enemyCfg.hpMin = 1 + (enemyCfg.traits.hp || 0) * 4;
                        enemyCfg.hpMax = 1 + (enemyCfg.traits.hp || 0) * 5;
                        enemyCfg.minAtk = round1(1 + (enemyCfg.traits.minDmg || 0));
                        enemyCfg.maxAtk = round1(Math.max(enemyCfg.minAtk, 1 + (enemyCfg.traits.maxDmg || 0) * 2));
                        enemyCfg.armor = ArmorSystem.getArmorForLevel(enemyCfg.traits.armor || 0);
                        enemyCfg.magicArmor = ArmorSystem.getArmorForLevel(enemyCfg.traits.magicArmor || 0);
                        this.refreshAdminEnemyCardDisplay(card, enemyCfg);
                    }
                });
            });

            card.querySelectorAll('input[data-enemy-field]').forEach(inp => {
                inp.addEventListener('input', () => {
                    const field = inp.getAttribute('data-enemy-field');
                    const val = parseFloat(inp.value);
                    if (!Number.isNaN(val)) {
                        enemyCfg[field] = val;
                    }
                });
            });
        });

        this.adminContent.querySelectorAll('[data-fight-enemy]').forEach(btn => {
            btn.addEventListener('click', () => {
                const enemyId = btn.getAttribute('data-fight-enemy');
                if (enemyId === 'forsaken_hero' && this.runState.forsakenHeroBoss) {
                    const mob = MobFactory.createForsakenHeroBoss(this.runState.forsakenHeroBoss);
                    this.startEncounterWithMob(mob);
                    return;
                }
                const mob = MobFactory.createMobById(enemyId);
                if (mob.isBoss) mob.bossBiome = mob.biome;
                this.startEncounterWithMob(mob);
            });
        });
    }

    renderAdminForsakenHeroRow(snap) {
        if (!snap) return '';
        const previewMob = MobFactory.createForsakenHeroBoss(snap, () => 0.5, false);
        const badges = Mob.formatEnemyAttributeBadges(previewMob);
        const hpMin = 1 + (snap.traitPoints || 75497472) * 4;
        const hpMax = 1 + (snap.traitPoints || 75497472) * 5;
        return `
            <div class="admin-enemy-card" style="border-color:#ea4f48;">
                <div class="admin-enemy-header">
                    <div>
                        <strong>👑 Forsaken Hero (${snap.heroName} Lv.${snap.level})</strong>
                        <div style="font-size: 18px; font-family: var(--type-bold);color:#8e9ab0;margin-top:2px;">
                            ${snap.damageType === 'magical' ? '🔮 Magic' : '⚔️ Phys'} ${fmt1(snap.minAtk)}–${fmt1(snap.maxAtk)} | ❤️ ${hpMin.toLocaleString()}–${hpMax.toLocaleString()} | 🛡️ ${snap.armor} | 🔮 ${snap.magicArmor}
                        </div>
                        <div style="font-size: 18px; font-family: var(--type-bold);color:#fff2a6;margin-top:2px;">Gear: ${snap.weaponSummary || 'Fists'}</div>
                    </div>
                    <button type="button" class="admin-fight-btn" data-fight-enemy="forsaken_hero">⚔️ Fight</button>
                </div>
                <div class="admin-enemy-attrs-bar">
                    ${badges.length > 0 ? badges.map(b => `<span class="admin-attr-chip">${b}</span>`).join('') : `<span style="font-size: 14px; font-family: var(--type-tall);color:#8e9ab0;">No active attributes</span>`}
                </div>
            </div>
        `;
    }

    refreshAdminEnemyCardDisplay(card, enemyCfg) {
        if (!card || !enemyCfg) return;
        const tpSum = this.getAdminEnemyTraitSum(enemyCfg);
        const tpBadge = card.querySelector('[data-enemy-tp-badge]');
        if (tpBadge) {
            tpBadge.textContent = `${tpSum.toLocaleString()} / ${enemyCfg.traitPoints.toLocaleString()} TP`;
            tpBadge.classList.toggle('mismatch', tpSum !== enemyCfg.traitPoints);
        }
        const sumEl = card.querySelector('[data-enemy-summary]');
        if (sumEl) {
            sumEl.textContent = this.buildAdminEnemySummaryLine(enemyCfg);
        }
        const attrsBar = card.querySelector('[data-enemy-attrs-bar]');
        if (attrsBar && typeof Mob !== 'undefined' && typeof Mob.formatEnemyAttributeBadges === 'function') {
            const badges = Mob.formatEnemyAttributeBadges(enemyCfg);
            attrsBar.innerHTML = badges.length > 0
                ? badges.map(b => `<span class="admin-attr-chip">${b}</span>`).join('')
                : `<span style="font-size: 14px; font-family: var(--type-tall);color:#8e9ab0;">No active attributes</span>`;
        }
    }

    refreshAllAdminEnemyCards() {
        if (!this.adminContent) return;
        this.adminContent.querySelectorAll('.admin-enemy-card').forEach(card => {
            const enemyId = card.getAttribute('data-enemy-id');
            const enemyCfg = GAME_CONFIG.enemies[enemyId];
            if (enemyCfg) this.refreshAdminEnemyCardDisplay(card, enemyCfg);
        });
    }

    syncAdminPanel() {
        const p = this.player;
        if (!p) return;
        const setVal = (id, v) => {
            const el = document.getElementById(id);
            if (el && document.activeElement !== el) el.value = v;
        };
        setVal('admin-p-level', p.level);
        setVal('admin-p-exp', Math.round(p.exp));
        setVal('admin-p-pts', p.unspentStatPoints);
        setVal('admin-p-str', p.str);
        setVal('admin-p-dex', p.dex);
        setVal('admin-p-con', p.con);
        setVal('admin-p-wiz', p.wiz);
        setVal('admin-p-cha', p.cha);
        setVal('admin-p-int', p.int);
        setVal('admin-death-count', this.runState.deathCount);
        setVal('admin-djinn-wishes', p.djinnWishesGranted);
    }

    // =========================================================================
    // MAIN RENDER LOOP
    // =========================================================================
    // Chooses the tune for what is on screen; it starts only once the player has clicked into the game.
    // The fight's tune plays on through the victory window; the region's tune then goes on from where it stopped
    updateMusic() {
        const sm = window.soundManager, ce = this.combatEngine;
        if (!sm || !sm.ctx) return;
        const shown = (el) => !!el && el.classList.contains('active');
        let tune = this.player ? this.gameMap.getBiome(this.player.x, this.player.y) : null;
        if (shown(this.townModal)) tune = 'town';
        if (ce && shown(ce.modal)) tune = ce.mob && this.player.isAlive() ? (ce.mob.isBoss ? 'boss' : 'battle') : null;
        if (this.isPlayerDead || shown(this.charCreateModal) || shown(this.saveResumeModal)) tune = null;
        sm.setScene(tune);
    }

    startRenderLoop() {
        this.lastFrameTime = performance.now();
        if (typeof MapArt !== 'undefined') MapArt.prepare();
        const loop = (now) => {
            const ts = typeof now === 'number' ? now : performance.now();
            const dtSec = Math.min(0.05, Math.max(0.001, (ts - (this.lastFrameTime || ts)) / 1000));
            this.lastFrameTime = ts;
            this.animTick++;
            if (this.player && this.player.canFly && this.player.isFlying) {
                this.updateFlightMovement(dtSec);
            } else {
                this.processHeldMovement();
            }
            // Behind an open window the map is dimmed and blurred, so a slow refresh is enough there
            if (this.ctx && (this.animTick % 12 === 0 || !this.isAnyModalOpen())) {
                this.gameMap.render(this.ctx, this.player, this.animTick);
            }
            if (this.animTick % 15 === 0) this.updateMusic();
            if (this._paperdoll && this.animTick % 12 === 0 && this._paperdoll.canvas.offsetParent) this._paperdoll.redraw();
            if (this.charCreateModal && this.charCreateModal.classList.contains('active') && this.charPreviewCtx && typeof HeroBattlerRenderer !== 'undefined') {
                const pw = this.charPreviewCanvas ? this.charPreviewCanvas.width : 144;
                const ph = this.charPreviewCanvas ? this.charPreviewCanvas.height : 128;
                this.charPreviewCtx.clearRect(0, 0, pw, ph);
                HeroBattlerRenderer.drawHero(this.charPreviewCtx, { appearance: this.pendingHeroAppearance, gear: {}, canFly: false }, pw, ph, this.animTick);
            }
            requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
    }
}

window.addEventListener('DOMContentLoaded', () => {
    window.game = new GameController();
});
