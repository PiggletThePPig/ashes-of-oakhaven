// combat.js - Simultaneous Combat Engine with 1-Decimal HP/Damage/EXP, Queued Early Flee (DEX% Roll), Ranged Instant Flee & Hotkeys

if (typeof GAME_CONFIG === 'undefined' && typeof require !== 'undefined') {
    const entityMod = require('./entity.js');
    global.GAME_CONFIG = entityMod.GAME_CONFIG;
    global.ArmorSystem = entityMod.ArmorSystem;
    global.EquipmentFactory = entityMod.EquipmentFactory;
    global.INNATE_BONUS_DEFS = entityMod.INNATE_BONUS_DEFS;
    global.ELEMENTAL_IMBUE_TYPES = entityMod.ELEMENTAL_IMBUE_TYPES;
    global.Player = entityMod.Player;
    global.Mob = entityMod.Mob;
    global.round1 = entityMod.round1;
    global.fmt1 = entityMod.fmt1;
    global.fmtCompact = entityMod.fmtCompact;
    global.fmtCompactInt = entityMod.fmtCompactInt;
}

const _r1 = (typeof round1 === 'function')
    ? round1
    : ((v) => Math.round((Number(v) || 0) * 10) / 10);
const _f1 = (typeof fmt1 === 'function')
    ? fmt1
    : ((v) => _r1(v).toFixed(1));
const _fc = (typeof fmtCompact === 'function')
    ? fmtCompact
    : ((v) => _f1(v));
const _fci = (typeof fmtCompactInt === 'function')
    ? fmtCompactInt
    : ((v) => String(Math.round(Number(v) || 0)));

class CombatEngine {
    constructor(callbacks = {}) {
        this.callbacks = callbacks;
        this.player = null;
        this.mob = null;
        this.timer = null;
        this.counterTimer = null;
        this.animFrameId = null;
        this.combatAnimTick = 0;
        this.activeVfx = [];
        this.tickCount = 0;
        this.isCombatActive = false;
        this.combatFinished = false;
        this.speedMultiplier = 1;
        this._loadSpeedPref();
        this.fleeQueued = false;
        this.isDummyCombat = false;
        this.simPlayerHp = 0;
        this.playerCombatStatus = {
            stunnedTicks: 0,
            bleedStacks: 0,
            bleedDmgPerTick: 0,
            poisonedNextAttack: false,
            chilled: false
        };
        this.combatStats = this.createInitialCombatStats();

        this.bindDOM();
    }

    createInitialCombatStats() {
        return {
            ticks: 0,
            // Player Overall Offense & Strike Counts
            playerAttacks: 0,
            playerHits: 0,
            playerRawDmgRolled: 0,
            playerTotalDmg: 0,
            playerDirectStrikeDmg: 0,
            playerPhysicalDmgDealt: 0,
            playerMagicDmgDealt: 0,
            playerDotDmgDealt: 0,
            playerReflectDmgDealt: 0,
            playerMaxHit: 0,
            playerMaxTotalHit: 0,
            playerMinDealtHit: null,
            playerMinRawRoll: null,
            playerMaxRawRoll: 0,
            playerRawRollSum: 0,
            playerRawRollCount: 0,
            playerNonCritMinRaw: null,
            playerNonCritMaxRaw: 0,
            playerNonCritRawSum: 0,
            // Crit Data (# of crits, total crit dmg, non-crit hits/dmg)
            playerCrits: 0,
            playerCritDmg: 0,
            playerMaxCritHit: 0,
            playerNonCritHits: 0,
            playerNonCritDmg: 0,
            // Ranged Attack Data (# of ranged attacks, hits, bonus DEX shots, double procs, total ranged dmg)
            rangedAttacks: 0,
            rangedHits: 0,
            rangedBonusDexShots: 0,
            rangedDoubleProcs: 0,
            rangedTotalDmg: 0,
            // Melee / Normal Tick Attack Data, Double Attack Procs & Dual-Wield Off-Hand Data
            meleeAttacks: 0,
            meleeHits: 0,
            meleeTotalDmg: 0,
            doubleProcs: 0,
            playerDoubleEligible: 0,
            doubleTotalDmg: 0,
            offHandAttacks: 0,
            offHandHits: 0,
            offHandTotalDmg: 0,
            // Bleed Data (# of procs, ticks active, total dmg, peak stacks, peak DPT)
            bleedProcs: 0,
            bleedTicks: 0,
            bleedTotalDmg: 0,
            maxBleedStacks: 0,
            peakBleedDpt: 0,
            // Poison, Stun & Ice Slow / Weakening / Control Data
            poisonProcs: 0,
            playerPoisonEligibleHits: 0,
            poisonTicks: 0,
            poisonTotalDmg: 0,
            poisonEnemyAttacksWeakened: 0,
            poisonEnemyDmgPrevented: 0,
            stunProcs: 0,
            playerStunEligibleHits: 0,
            enemyStunnedTicks: 0,
            stunEnemyDmgPrevented: 0,
            iceChillProcs: 0,
            iceChillDmgPrevented: 0,
            // Armor Penetration (with Exact Counterfactual Damage Value!), Elemental, Reflect & Sustain Data
            unstoppableProcs: 0,
            playerUnstoppableEligibleHits: 0,
            unstoppableValueDmg: 0,
            oppressiveHits: 0,
            oppressiveValueDmg: 0,
            cleverHits: 0,
            cleverValueDmg: 0,
            enemyDodges: 0,
            enemyDodgedDmg: 0,
            enemyBlocks: 0,
            enemyBlockedDmg: 0,
            enemyNegatedByArmor: 0,
            enemyNegatedByMagicArmor: 0,
            enemyBonusDmgFromNegArmor: 0,
            reflectProcs: 0,
            brutalShieldReflectDmg: 0,
            brutalArmorReflectDmg: 0,
            lightningArcProcs: 0,
            lightningArcDmg: 0,
            fireBurnBonusDmg: 0,
            lifeStealProcs: 0,
            lifeStealHealed: 0,
            earthRegenTicks: 0,
            earthRegenHealed: 0,
            // Enemy Offense & Enemy Attributes vs. Player Defense
            mobAttacks: 0,
            mobHitsLanded: 0,
            mobMinRawRoll: null,
            mobMaxRawRoll: 0,
            mobMinHitThrough: null,
            mobMaxHitThrough: 0,
            mobCrits: 0,
            mobCritDmgThrough: 0,
            mobDoubleProcs: 0,
            mobDoubleEligible: 0,
            mobDoubleDmgThrough: 0,
            mobBleedProcs: 0,
            mobBleedTicks: 0,
            mobBleedTotalDmg: 0,
            mobPoisonProcs: 0,
            mobPoisonPlayerAtksWeakened: 0,
            mobPoisonPlayerDmgLost: 0,
            mobStunProcs: 0,
            playerStunnedTicks: 0,
            playerStunDmgLostEst: 0,
            mobUnstoppableProcs: 0,
            mobUnstoppableValueDmg: 0,
            mobOppressiveHits: 0,
            mobOppressiveValueDmg: 0,
            mobCleverHits: 0,
            mobCleverValueDmg: 0,
            mobBlockableAttacks: 0,
            mobRawDmgRolled: 0,
            mobTotalDmgThrough: 0,
            mobPhysicalDmgThrough: 0,
            mobMagicDmgThrough: 0,
            playerDodgedDmg: 0,
            playerDodges: 0,
            playerBlockedDmg: 0,
            playerBlocks: 0,
            playerStartedWithLifeShields: false,
            playerLifeShieldHits: 0,
            playerLifeShieldBroken: 0,
            playerLifeShieldAbsorbed: 0,
            playerLifeShieldOverdmgIgnored: 0,
            playerNegatedByArmor: 0,
            playerNegatedByMagicArmor: 0,
            // Dummy / Simulated Survival, Boss Kill & Cross-Fight DPT Commit Flag
            simDeaths: 0,
            firstSimDeathTick: null,
            simBossKills: 0,
            firstBossKillTick: null,
            dptRecorded: false
        };
    }

    _loadSpeedPref() {
        try {
            if (typeof localStorage === 'undefined') return;
            const raw = localStorage.getItem('ashes_of_oakhaven_combat_speed_v1');
            const parsed = Number(raw);
            if (parsed === 1 || parsed === 2 || parsed === 4) {
                this.speedMultiplier = parsed;
            }
        } catch (e) {}
    }

    setSpeedMultiplier(mult) {
        const valid = (mult === 1 || mult === 2 || mult === 4) ? mult : 1;
        this.speedMultiplier = valid;
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem('ashes_of_oakhaven_combat_speed_v1', String(valid));
            }
        } catch (e) {}
        this.syncSpeedButtonsUI();
        // Immediately re-pace active combat timer if a fight is underway!
        if (this.isCombatActive && !this.combatFinished && this.timer) {
            clearInterval(this.timer);
            this.timer = setInterval(() => this.combatTick(), this.tickIntervalMs);
        }
        return this.speedMultiplier;
    }

    cycleSpeedMultiplier() {
        const next = this.speedMultiplier === 1 ? 2 : (this.speedMultiplier === 2 ? 4 : 1);
        return this.setSpeedMultiplier(next);
    }

    syncSpeedButtonsUI() {
        if (typeof document === 'undefined') return;
        const btns = document.querySelectorAll('.combat-speed-btn[data-speed]');
        btns.forEach(btn => {
            const val = Number(btn.getAttribute('data-speed'));
            btn.classList.toggle('active', val === this.speedMultiplier);
        });
    }

    get tickIntervalMs() {
        const base = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.combatTickMs) ? GAME_CONFIG.combatTickMs : 1000;
        const mult = (this.speedMultiplier === 2 || this.speedMultiplier === 4) ? this.speedMultiplier : 1;
        return Math.max(100, Math.round(base / mult));
    }

    bindDOM() {
        if (typeof document === 'undefined') return;
        this.modal = document.getElementById('combat-modal');
        this.combatWindow = this.modal ? this.modal.querySelector('.combat-window') : document.querySelector('.combat-window');
        this.mobNameHeader = document.getElementById('combat-mob-name');
        this.mobTitle = document.getElementById('combat-mob-title');
        this.playerTitle = document.getElementById('combat-player-title');
        this.mobVisual = document.getElementById('combat-mob-visual');
        this.playerVisual = document.getElementById('combat-player-visual');

        this.mobCard = document.getElementById('combat-mob-card');
        this.playerCard = document.getElementById('combat-player-card');
        this.mobFloatingLayer = document.getElementById('mob-floating-layer');
        this.playerFloatingLayer = document.getElementById('player-floating-layer');

        this.mobHpBar = document.getElementById('combat-mob-hp-bar');
        this.mobHpText = document.getElementById('combat-mob-hp-text');
        this.mobStatusTray = document.getElementById('mob-status-tray');
        this.playerStatusTray = document.getElementById('player-status-tray');
        this.playerAttrProcBar = document.getElementById('player-attr-proc-bar');
        this.mobAttrProcBar = document.getElementById('mob-attr-proc-bar');
        this.attrProcBar = this.mobAttrProcBar;
        this.playerHpBar = document.getElementById('combat-player-hp-bar');
        this.playerShieldBars = [
            document.getElementById('combat-player-shield-bar-1'),
            document.getElementById('combat-player-shield-bar-2'),
            document.getElementById('combat-player-shield-bar-3')
        ];
        this.playerHpText = document.getElementById('combat-player-hp-text');

        this.turnStatusEl = document.getElementById('combat-turn-status');
        this.telemetryEl = document.getElementById('combat-telemetry-panel');
        this.combatLog = document.getElementById('combat-log');

        this.btnDummyHeal = document.getElementById('btn-combat-dummy-heal');
        this.btnDummyReset = document.getElementById('btn-combat-dummy-reset');
        this.btnFlee = document.getElementById('btn-combat-flee');
        this.btnFinish = document.getElementById('btn-combat-finish');

        if (this.btnFlee) this.btnFlee.addEventListener('click', () => this.handleFlee());
        if (this.btnDummyHeal) this.btnDummyHeal.addEventListener('click', () => this.fullHealDummyPlayer());
        if (this.btnDummyReset) this.btnDummyReset.addEventListener('click', () => this.resetDummyCombat());

        const speedBtns = document.querySelectorAll('.combat-speed-btn[data-speed]');
        speedBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const spd = Number(btn.getAttribute('data-speed')) || 1;
                this.setSpeedMultiplier(spd);
                if (typeof window !== 'undefined' && window.soundManager) window.soundManager.playClick();
            });
        });
        this.syncSpeedButtonsUI();
    }

    clearCombatTimers() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
        if (this.counterTimer) {
            clearTimeout(this.counterTimer);
            this.counterTimer = null;
        }
    }

    startCombat(player, mob) {
        this.clearCombatTimers();
        this.stopCombatAnimation();

        // If transitioning out of a prior Dummy fight without closing, restore the player's pre-dummy Life Shields first
        if (this.isDummyCombat && this.player && Array.isArray(this.initialDummyLifeShields)) {
            this.player.lifeShields = [...this.initialDummyLifeShields];
        }

        this.player = player;
        this.mob = mob;
        this.tickCount = 0;
        this.isCombatActive = true;
        this.combatFinished = false;
        this.fleeQueued = false;
        this.activeVfx = [];
        this.isDummyCombat = !!(mob && (mob.isDummy || mob.infiniteHp));
        this.simPlayerHp = player ? player.maxHp : 20;
        this.initialDummyLifeShields = (this.isDummyCombat && player && Array.isArray(player.lifeShields))
            ? [...player.lifeShields]
            : null;
        this.combatStats = this.createInitialCombatStats();
        this.combatStats.playerStartedWithLifeShields = !!(player && player.lifeShieldCount > 0);
        this.playerCombatStatus = {
            stunnedTicks: 0,
            bleedStacks: 0,
            bleedDmgPerTick: 0,
            poisonedNextAttack: false,
            chilled: false
        };

        if (this.mob) {
            this.mob.stunnedTicks = 0;
            this.mob.bleedStacks = 0;
            this.mob.bleedDmgPerTick = 0;
            this.mob.poisonRounds = 0;
            this.mob.poisonedCurrentAttack = false;
            this.mob.poisonDmgPerTick = 0;
            this.mob.poisonAtkDecreasePct = 0;
        }
        this.initRangedVolleyPhase();

        if (this.player && !this.player.hasVisitedFirstTown && !this.isDummyCombat) {
            this.player.combatsBeforeFirstTown = (this.player.combatsBeforeFirstTown || 0) + 1;
        }

        if (typeof window !== 'undefined' && window.soundManager) {
            if (mob.isBoss) {
                window.soundManager.playBossRoar();
            } else {
                window.soundManager.playEncounter();
            }
        }

        if (this.mobNameHeader) {
            this.mobNameHeader.textContent = this.isDummyCombat
                ? `🎯 ${mob.name}`
                : (mob.isBoss ? `👑 ${mob.name}` : (mob.isCorpseGuardian ? `🪦 ${mob.name} (Guardian)` : `⚔️ ${mob.name}`));
        }
        if (this.mobTitle) {
            this.mobTitle.textContent = mob.name;
        }
        if (this.playerTitle) {
            this.playerTitle.textContent = this.isDummyCombat
                ? `${player.name || 'You'} (Simulated HP)`
                : (player.name || 'You');
        }

        this.renderMobVisual(mob);
        this.renderPlayerVisual();
        this.startCombatAnimation();

        if (this.combatLog) this.combatLog.innerHTML = '';
        if (this.mobFloatingLayer) this.mobFloatingLayer.innerHTML = '';
        if (this.playerFloatingLayer) this.playerFloatingLayer.innerHTML = '';
        if (this.playerAttrProcBar) this.playerAttrProcBar.innerHTML = '';
        if (this.mobAttrProcBar) this.mobAttrProcBar.innerHTML = '';

        const hpDesc = this.isDummyCombat ? '∞ HP (Infinite)' : `HP: ${_fc(mob.maxHp)}`;
        const dmgTypeLabel = mob.damageType === 'magical' ? '🔮 Magical' : '⚔️ Physical';
        this.addLog(
            `${this.isDummyCombat ? '🎯 Training against' : '⚔️ Encountered'} <strong>${mob.name}</strong> (${hpDesc}, Atk: ${_fc(mob.minAtk)}–${_fc(mob.maxAtk)} ${dmgTypeLabel}, Armor: ${_fci(mob.armor || 0)}, M.Armor: ${_fci(mob.magicArmor || 0)})!`,
            'info'
        );
        const mobAttrBadges = (typeof Mob !== 'undefined' && typeof Mob.formatEnemyAttributeBadges === 'function')
            ? Mob.formatEnemyAttributeBadges(mob)
            : [];
        if (mobAttrBadges.length > 0) {
            this.addLog(`✨ <strong>${mob.name} Attributes:</strong> ${mobAttrBadges.join(' • ')}`, 'info');
        }

        const rawMh = player.equipment && player.equipment.mainHand;
        if (rawMh && rawMh.requiresArrows && (!player.equipment.offHand || player.equipment.offHand.subtype !== 'arrows')) {
            this.addLog(`⚠️ <strong>${rawMh.name}</strong> has no Arrows in Off-Hand! Fighting with <strong>Fists</strong>.`, 'mob');
        }

        this.updateTurnStatus(this.isDummyCombat ? '🎯 Dummy Active' : '⏳ Ready...', 'neutral');
        if (this.btnFinish) this.btnFinish.style.display = 'none';
        if (this.btnDummyHeal) {
            this.btnDummyHeal.style.display = this.isDummyCombat ? 'inline-flex' : 'none';
            this.btnDummyHeal.disabled = false;
        }
        if (this.btnDummyReset) {
            this.btnDummyReset.style.display = this.isDummyCombat ? 'inline-flex' : 'none';
            this.btnDummyReset.disabled = false;
        }
        if (this.btnFlee) {
            this.btnFlee.textContent = this.isDummyCombat ? '🚶 Leave Dummy (F)' : '🏃 Flee (F)';
            this.btnFlee.style.display = 'inline-flex';
            this.btnFlee.disabled = false;
        }

        this.updateCombatVitalsUI();
        if (this.modal) this.modal.classList.add('active');

        // Ranged opening attacks are strung out across ticks (1 ranged volley per tick while rangedVolleyActive is true)
        this.timer = setInterval(() => this.combatTick(), this.tickIntervalMs);
    }

    initRangedVolleyPhase() {
        // Titan's Grip seals all ranged opening volleys!
        if (this.player && this.player.canDualWield2H) {
            this.rangedVolleyActive = false;
            this.rangedVolleyTickIndex = 0;
            this.rangedBonusShotsTaken = 0;
            this.lastRangedBonusChance = 0;
            return;
        }
        const w = this.player ? this.player.weapon : null;
        const ohw = this.player ? this.player.offHandWeapon : null;
        const hasMainRanged = !!(w && w.isRanged && w.freeAttacks);
        const hasOffRanged = !!(ohw && ohw.isRanged && ohw.freeAttacks);
        this.rangedVolleyActive = hasMainRanged || hasOffRanged;
        this.rangedVolleyTickIndex = 0;
        this.rangedBonusShotsTaken = 0;
        this.lastRangedBonusChance = 0;
    }

    // Bonus ranged shot chance: 0.5% per DEX (max 95%), decreasing by -10% after every successful bonus roll!
    getRangedBonusChance(bonusShotsAlreadyRolled = 0) {
        const perDex = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.rangedExtraChancePerDex !== undefined)
            ? GAME_CONFIG.rangedExtraChancePerDex
            : 0.005;
        const decay = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.rangedChainDecayPerShot !== undefined)
            ? GAME_CONFIG.rangedChainDecayPerShot
            : 0.10;
        const baseChance = Math.max(0, Math.min(0.95, ((this.player && this.player.dex) || 0) * perDex));
        return Math.max(0, Number((baseChance - (bonusShotsAlreadyRolled * decay)).toFixed(4)));
    }

    // Execute a single tick of the ranged opening volley (strung out across multiple ticks instead of all stacked on tick 0!)
    executeRangedVolleyTick(rng = Math.random) {
        if (!this.player || !this.mob || !this.mob.isAlive()) {
            this.rangedVolleyActive = false;
            return 0;
        }
        const w = this.player.weapon;
        const ohw = this.player.offHandWeapon;
        this.rangedVolleyTickIndex = (this.rangedVolleyTickIndex || 0) + 1;
        const isFirstVolleyTick = (this.rangedVolleyTickIndex === 1);
        let shotsThisTick = 0;

        const fireRangedWithDouble = (weaponItem, isSecondary, baseLabel, isBonusDexShot = false) => {
            if (!this.mob.isAlive()) return;
            shotsThisTick++;
            if (isBonusDexShot && this.combatStats) {
                this.combatStats.rangedBonusDexShots += 1;
            }
            this.executeSingleWeaponStrike(weaponItem, true, isSecondary, baseLabel, rng, false);
            const doubleLvl = Player.getItemBonusLevel(weaponItem, 'double');
            if (doubleLvl > 0 && this.mob.isAlive() && rng() < Math.min(1.0, doubleLvl * 0.05)) {
                shotsThisTick++;
                if (this.combatStats) {
                    this.combatStats.rangedDoubleProcs += 1;
                }
                this.executeSingleWeaponStrike(weaponItem, true, isSecondary, `⚡ Double ${baseLabel}`, rng, true);
            }
        };

        if (w && w.isRanged && w.freeAttacks) {
            if (isFirstVolleyTick) {
                const firstLabel = (w.hasMagicRangedShot || w.subtype === 'staff')
                    ? `🪄 ${w.name} Opening Volley`
                    : `🏹 Free Ranged Attack #1`;
                fireRangedWithDouble(w, false, firstLabel, false);
            } else {
                const rolledPct = _r1((this.lastRangedBonusChance || 0) * 100);
                fireRangedWithDouble(
                    w,
                    false,
                    `🏹 Bonus Ranged Shot #${this.rangedVolleyTickIndex} (${rolledPct}%)`,
                    true
                );
            }
        }

        // On the first ranged volley tick, if dual-wielding a 1H Magic Weapon in off-hand, fire its opening ranged shot too (at 0.5x damage)
        if (isFirstVolleyTick && ohw && ohw.isRanged && ohw.freeAttacks && this.mob.isAlive()) {
            const ohLabel = `🪄 Off-Hand ${ohw.name} Volley (0.5x)`;
            fireRangedWithDouble(ohw, true, ohLabel, false);
        }

        // Check if the string of ranged attacks continues onto the NEXT tick (0.5%/DEX max 95%, -10% after each successful roll!)
        if (w && w.isRanged && w.extraAttackStat === 'dex' && this.rangedVolleyTickIndex < 25 && this.mob.isAlive()) {
            const extraChance = this.getRangedBonusChance(this.rangedBonusShotsTaken || 0);
            if (extraChance > 0 && rng() < extraChance) {
                this.rangedBonusShotsTaken = (this.rangedBonusShotsTaken || 0) + 1;
                this.lastRangedBonusChance = extraChance;
                this.rangedVolleyActive = true;
                this.addLog(`🏹 <strong>Ranged Chain Continues!</strong> Rolled ${_r1(extraChance * 100)}% (next roll: ${_r1(this.getRangedBonusChance(this.rangedBonusShotsTaken) * 100)}%)!`, 'info');
            } else {
                this.rangedVolleyActive = false;
            }
        } else {
            this.rangedVolleyActive = false;
        }

        return shotsThisTick;
    }

    // Full Heal button in Dummy Combat: restores simulated HP to full (without resetting tick count or cumulative telemetry)
    fullHealDummyPlayer() {
        if (!this.isDummyCombat || !this.player) return false;
        this.simPlayerHp = this.player.maxHp;
        this.flashCard(this.playerCard, 'heal');
        this.spawnFloatingText(this.playerFloatingLayer, `💚 FULL HEAL`, 'dmg-dodge');
        this.addLog(`💚 <strong>Simulated Full Heal!</strong> Restored Simulated HP to <strong>${_f1(this.simPlayerHp)} / ${_f1(this.player.maxHp)}</strong>.`, 'heal');
        this.updateCombatVitalsUI();
        return true;
    }

    // Reset button in Dummy Combat: resets all stacking debuffs, cumulative telemetry numbers, tick count, simulated HP, and pre-dummy Life Shields, and restarts the fight!
    resetDummyCombat() {
        if (!this.isDummyCombat || !this.player || !this.mob) return false;
        this.clearCombatTimers();
        this.tickCount = 0;
        this.simPlayerHp = this.player.maxHp;
        if (Array.isArray(this.initialDummyLifeShields)) {
            this.player.lifeShields = [...this.initialDummyLifeShields];
        }
        this.combatStats = this.createInitialCombatStats();
        this.combatStats.playerStartedWithLifeShields = !!(this.player && this.player.lifeShieldCount > 0);
        this.playerCombatStatus = {
            stunnedTicks: 0,
            bleedStacks: 0,
            bleedDmgPerTick: 0,
            poisonedNextAttack: false,
            chilled: false
        };

        this.mob.currentHp = this.mob.maxHp;
        this.mob.stunnedTicks = 0;
        this.mob.bleedStacks = 0;
        this.mob.bleedDmgPerTick = 0;
        this.mob.poisonRounds = 0;
        this.mob.poisonedCurrentAttack = false;
        this.mob.poisonDmgPerTick = 0;
        this.mob.poisonAtkDecreasePct = 0;
        this.initRangedVolleyPhase();

        if (this.combatLog) this.combatLog.innerHTML = '';
        if (this.mobFloatingLayer) this.mobFloatingLayer.innerHTML = '';
        if (this.playerFloatingLayer) this.playerFloatingLayer.innerHTML = '';
        if (this.playerAttrProcBar) this.playerAttrProcBar.innerHTML = '';
        if (this.mobAttrProcBar) this.mobAttrProcBar.innerHTML = '';

        this.addLog(
            `🔄 <strong>Dummy Combat & Telemetry Reset!</strong> Simulated HP restored to ${_f1(this.simPlayerHp)} / ${_f1(this.player.maxHp)} and all stacking effects/stats cleared.`,
            'info'
        );
        this.updateTurnStatus('🎯 Dummy Reset (Tick 0)', 'ready');
        this.updateCombatVitalsUI();

        if (this.isCombatActive) {
            this.timer = setInterval(() => this.combatTick(), this.tickIntervalMs);
        }
        return true;
    }

    executeOpeningRangedVolley(rng = Math.random) {
        const w = this.player.weapon;
        const ohw = this.player.offHandWeapon;
        let shotsFired = 0;

        const fireRangedWithDouble = (weaponItem, isSecondary, baseLabel, isBonusDexShot = false) => {
            if (!this.mob.isAlive()) return;
            shotsFired++;
            if (isBonusDexShot && this.combatStats) {
                this.combatStats.rangedBonusDexShots += 1;
            }
            this.executeSingleWeaponStrike(weaponItem, true, isSecondary, baseLabel, rng, false);
            const doubleLvl = Player.getItemBonusLevel(weaponItem, 'double');
            if (doubleLvl > 0 && this.mob.isAlive()) {
                if (this.combatStats) this.combatStats.playerDoubleEligible += 1;
                if (rng() < Math.min(1.0, doubleLvl * 0.05)) {
                    shotsFired++;
                    if (this.combatStats) {
                        this.combatStats.rangedDoubleProcs += 1;
                    }
                    this.executeSingleWeaponStrike(weaponItem, true, isSecondary, `⚡ Double ${baseLabel}`, rng, true);
                }
            }
        };

        if (w && w.isRanged && w.freeAttacks) {
            const firstLabel = (w.hasMagicRangedShot || w.subtype === 'staff')
                ? `🪄 ${w.name} Opening Volley`
                : `🏹 Free Ranged Attack #1`;
            fireRangedWithDouble(w, false, firstLabel, false);

            if (w.extraAttackStat === 'dex') {
                let bonusShots = 0;
                let safetyCap = 25;
                while (this.mob.isAlive() && safetyCap-- > 0) {
                    const extraChance = this.getRangedBonusChance(bonusShots);
                    if (extraChance <= 0 || rng() >= extraChance) break;
                    bonusShots++;
                    fireRangedWithDouble(w, false, `🏹 Bonus Ranged Shot (${_r1(extraChance * 100)}%)`, true);
                }
            }
        }

        // If dual-wielding a 1H Magic Weapon (Staff / Relic Sword) in off-hand, fire its opening ranged shot too (at 0.5x damage)!
        if (ohw && ohw.isRanged && ohw.freeAttacks && this.mob.isAlive()) {
            const ohLabel = `🪄 Off-Hand ${ohw.name} Volley (0.5x)`;
            fireRangedWithDouble(ohw, true, ohLabel, false);
        }

        if (shotsFired > 0) {
            this.updateCombatVitalsUI();
        }
        return shotsFired;
    }

    addVfx(type, target = 'mob', duration = 20) {
        if (type === 'slash' || type === 'crit') this.animateFighter(target, 'hit');
        if (type === 'dodge' || type === 'block') {
            this.animateFighter(target, type);
            if (typeof window !== 'undefined' && window.soundManager) type === 'block' ? window.soundManager.playBlock() : target === 'mob' && window.soundManager.playDodge();
        }
        // Plain background slash stays lightly jittered near the sprite and does not crowd out icon slots
        if (type === 'slash') {
            this.activeVfx.push({
                type,
                target,
                duration,
                maxDuration: duration,
                framesRendered: 0,
                offsetX: Math.round((Math.random() - 0.5) * 20),
                offsetY: Math.round((Math.random() - 0.5) * 10),
                scale: 0.96
            });
            return;
        }

        // Deduplicate identical effect icons triggered multiple times in the exact same unrendered burst
        const samePending = this.activeVfx.find(
            v => v.target === target && v.type === type && (v.framesRendered || 0) === 0
        );
        if (samePending) {
            samePending.duration = Math.max(samePending.duration, duration);
            samePending.maxDuration = Math.max(samePending.maxDuration, duration);
            return;
        }

        this.activeVfx.push({
            type,
            target,
            duration,
            maxDuration: duration,
            framesRendered: 0,
            offsetX: 0,
            offsetY: 0,
            scale: 1
        });

        // Cap concurrent non-slash VFX per target so rapid 4x combat stays clean and readable
        const targetIcons = this.activeVfx.filter(v => v.target === target && v.type !== 'slash');
        if (targetIcons.length > 7) {
            const oldest = targetIcons.find(v => (v.framesRendered || 0) > 0) || targetIcons[0];
            const idx = this.activeVfx.indexOf(oldest);
            if (idx >= 0) this.activeVfx.splice(idx, 1);
        }

        this.layoutPendingVfxForTarget(target);
    }

    layoutPendingVfxForTarget(target) {
        const pending = this.activeVfx.filter(
            v => v.target === target && v.type !== 'slash' && (v.framesRendered || 0) === 0
        );
        if (pending.length === 0) return;

        // Icons from earlier ticks that are still clearly visible on this fighter
        const existing = this.activeVfx.filter(
            v => v.target === target && v.type !== 'slash' && (v.framesRendered || 0) > 0 && v.duration > Math.ceil((v.maxDuration || 20) * 0.2)
        );

        const clampX = (x) => Math.max(-132, Math.min(132, Math.round(x)));
        const clampY = (y, vfxType) => {
            const minY = vfxType === 'stun' ? -4 : -13;
            return Math.max(minY, Math.min(13, Math.round(y)));
        };
        const shuffle = (arr) => {
            const copy = arr.slice();
            for (let i = copy.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                const tmp = copy[i];
                copy[i] = copy[j];
                copy[j] = tmp;
            }
            return copy;
        };

        // Case 1: Single icon on a clear stage -> lively near-center placement
        if (pending.length === 1 && existing.length === 0) {
            const v = pending[0];
            v.offsetX = clampX((Math.random() - 0.5) * 44);
            v.offsetY = clampY((Math.random() - 0.5) * 10, v.type);
            v.scale = 1.0;
            return;
        }

        // Case 2: Multiple icons applying simultaneously -> semi-random left-to-right spread
        if (existing.length === 0) {
            const n = pending.length;
            let baseSlots;
            let scale;
            if (n === 2) {
                baseSlots = [-74, 74];
                scale = 0.92;
            } else if (n === 3) {
                baseSlots = [-108, 0, 108];
                scale = 0.86;
            } else if (n === 4) {
                baseSlots = [-122, -41, 41, 122];
                scale = 0.80;
            } else if (n === 5) {
                baseSlots = [-128, -64, 0, 64, 128];
                scale = 0.76;
            } else {
                baseSlots = [];
                for (let i = 0; i < n; i++) {
                    baseSlots.push(-130 + (260 * i) / Math.max(1, n - 1));
                }
                scale = 0.72;
            }

            const slotSpacing = n > 1 ? Math.abs(baseSlots[1] - baseSlots[0]) : 80;
            const maxJitterX = Math.min(12, slotSpacing * 0.16);
            const shuffledSlots = shuffle(baseSlots);
            const yFlip = Math.random() < 0.5 ? 1 : -1;

            for (let i = 0; i < n; i++) {
                const v = pending[i];
                const slotX = shuffledSlots[i];
                const jitterX = (Math.random() - 0.5) * 2 * maxJitterX;
                const waveY = ((i % 2 === 0) ? -7 : 7) * yFlip + (Math.random() - 0.5) * 6;
                v.offsetX = clampX(slotX + jitterX);
                v.offsetY = clampY(waveY, v.type);
                v.scale = scale;
            }
            return;
        }

        // Case 3: Previous tick's icons are still animating -> pick farthest open left-to-right lanes
        const anchors = [-128, -86, -43, 0, 43, 86, 128];
        const occupied = existing.map(v => ({ x: v.offsetX || 0, y: v.offsetY || 0 }));
        const totalConcurrent = existing.length + pending.length;
        const scale = totalConcurrent <= 2 ? 0.92 : (totalConcurrent === 3 ? 0.86 : (totalConcurrent === 4 ? 0.80 : 0.74));

        const order = shuffle(pending);
        for (const v of order) {
            let bestAnchor = 0;
            let bestScore = -Infinity;
            for (const ax of anchors) {
                let minDist = Infinity;
                for (const occ of occupied) {
                    const d = Math.abs(ax - occ.x);
                    if (d < minDist) minDist = d;
                }
                // Semi-random tie-break so equally open left/right lanes alternate naturally
                const score = minDist + (Math.random() * 14);
                if (score > bestScore) {
                    bestScore = score;
                    bestAnchor = ax;
                }
            }
            const ox = clampX(bestAnchor + (Math.random() - 0.5) * 18);
            let nearestY = 0;
            let nearestDist = Infinity;
            for (const occ of occupied) {
                const d = Math.abs(ox - occ.x);
                if (d < nearestDist) {
                    nearestDist = d;
                    nearestY = occ.y;
                }
            }
            const baseY = nearestDist < 55 ? (nearestY >= 0 ? -9 : 9) : (Math.random() - 0.5) * 14;
            const oy = clampY(baseY + (Math.random() - 0.5) * 6, v.type);
            v.offsetX = ox;
            v.offsetY = oy;
            v.scale = scale;
            occupied.push({ x: ox, y: oy });
        }
    }

    // =========================================================================
    // FIGHT ANIMATION (looks only: never touches timing, damage or rolls)
    // Each fighter plays a short queue of movements, then goes back to idling
    // =========================================================================
    static MOVES = { enter: 460, attack: 470, hit: 200, dodge: 300, block: 260, death: 560, leave: 340 };

    animateFighter(side, name) {
        if (!this.fighters) return;
        const F = this.fighters[side], now = performance.now();
        if (name === 'death' || name === 'leave') { F.queue = [{ name, start: now }]; return; }
        const last = F.queue[F.queue.length - 1];
        if (last && (last.name === 'death' || last.name === 'leave' || last.name === name && !last.start)) return;
        // A blow lands as the other side's swing reaches them
        const other = this.fighters[side === 'mob' ? 'player' : 'mob'].queue.find(m => m.name === 'attack');
        const wait = name !== 'attack' && other ? 150 / this.speedMultiplier : 0;
        if (F.queue.length < 3) F.queue.push({ name, start: 0, notBefore: now + wait });
    }

    // Current movement of one fighter: [animation, frame, sideways shift]
    fighterPose(side, now) {
        const F = this.fighters[side], hero = side === 'player' || (this.mob && (this.mob.isForsakenHero || this.mob.id === 'forsaken_hero')), idle = Math.floor(now / (hero ? 170 : 210)), away = side === 'mob' ? 1 : -1;
        while (F.queue.length) {
            const m = F.queue[0];
            if (!m.start) { if (now < m.notBefore) break; m.start = now; }
            const long = CombatEngine.MOVES[m.name] / (m.name === 'death' || m.name === 'leave' ? 1 : this.speedMultiplier), t = (now - m.start) / long;
            if (t >= 1 && m.name === 'death') return ['death', hero ? 4 : 5, 0];
            if (t >= 1 && m.name === 'leave') return ['gone', 0, 0];
            if (t >= 1) { F.queue.shift(); continue; }
            const name = m.name === 'enter' || m.name === 'leave' ? 'walk' : m.name;
            const frames = (hero ? HeroSprite : CreatureArt).FRAMES[name], f = name === 'walk' ? Math.floor((now - m.start) / 85) % 4 : Math.min(frames - 1, Math.floor(t * frames));
            return [name, f, m.name === 'enter' ? Math.round((1 - t) * 58) * away : m.name === 'leave' ? Math.round(t * 80) * away : 0];
        }
        if (side === 'player' && this.combatFinished && this.mob && this.mob.currentHp <= 0) return ['cheer', Math.floor(now / 260) % 2, 0];
        return ['idle', idle % (hero ? 8 : 4), 0];
    }

    // One 144 x 64 picture per fighter, enlarged in a single step so all pixels match
    setUpStage(holder) {
        holder.innerHTML = '';
        const canvas = document.createElement('canvas'), small = document.createElement('canvas');
        canvas.width = SCENE.W * 5; canvas.height = SCENE.H * 5;
        small.width = SCENE.W; small.height = SCENE.H;
        holder.appendChild(canvas);
        return { canvas, ctx: canvas.getContext('2d'), small, g: small.getContext('2d') };
    }

    renderMobVisual() {
        if (!this.mobVisual || typeof document === 'undefined' || typeof BattleScene === 'undefined') return;
        this.mobStage = this.setUpStage(this.mobVisual);
    }

    renderPlayerVisual() {
        if (!this.playerVisual || typeof document === 'undefined' || typeof BattleScene === 'undefined') return;
        this.playerStage = this.setUpStage(this.playerVisual);
        const enter = () => ({ queue: [{ name: 'enter', start: performance.now() }] });
        this.fighters = { player: enter(), mob: enter() };
    }

    drawStage(side, now) {
        const stage = side === 'mob' ? this.mobStage : this.playerStage, mob = this.mob;
        if (!stage || !stage.g || !mob || !this.player || !this.fighters) return;
        const g = stage.g, [anim, f, x] = this.fighterPose(side, now), tick = this.combatAnimTick;
        BattleBackdrop.draw(g, mob.bossBiome || mob.biome || 'Plains', !!mob.isBoss, side === 'mob' ? 'right' : 'left');
        if (side === 'mob') {
            if (anim !== 'gone') BattleScene.mob(g, mob, anim, f, x, tick);
            if (anim !== 'death') CombatVFXRenderer.drawStatus(g, {
                stunned: (mob.stunnedTicks || 0) > 0,
                bleedStacks: (mob.bleedDmgPerTick || 0) > 0 ? Math.max(1, mob.bleedStacks || 1) : 0,
                poisoned: Boolean(mob.poisonedCurrentAttack || (mob.poisonRounds || 0) > 0),
                chilled: Boolean(this.player.imbuedElement === 'Ice')
            }, 'mob', tick, 12);
        } else {
            const st = this.playerCombatStatus || {};
            if (anim !== 'gone') BattleScene.hero(g, this.player, anim, f, x, x < 0 && this.combatFinished);
            if (anim !== 'death' && anim !== 'gone') CombatVFXRenderer.drawStatus(g, {
                stunned: (st.stunnedTicks || 0) > 0,
                bleedStacks: (st.bleedDmgPerTick || 0) > 0 ? Math.max(1, st.bleedStacks || 1) : 0,
                poisoned: Boolean(st.poisonedNextAttack),
                chilled: Boolean(st.chilled)
            }, 'player', tick, 18);
        }
    }

    startCombatAnimation() {
        this.stopCombatAnimation();
        if (typeof requestAnimationFrame === 'undefined') return;
        const animate = () => {
            this.combatAnimTick++;
            const now = performance.now();
            this.drawStage('mob', now);
            this.drawStage('player', now);
            for (let i = this.activeVfx.length - 1; i >= 0; i--) {
                const vfx = this.activeVfx[i], stage = vfx.target === 'mob' ? this.mobStage : this.playerStage;
                if (stage && stage.g) CombatVFXRenderer.drawVfx(stage.g, vfx, 1 - (vfx.duration / vfx.maxDuration));
                vfx.framesRendered = (vfx.framesRendered || 0) + 1;
                vfx.duration--;
                if (vfx.duration <= 0) this.activeVfx.splice(i, 1);
            }
            for (const s of [this.mobStage, this.playerStage]) if (s && s.ctx) blitPixels(s.ctx, s.small, 0, 0, s.canvas.width, s.canvas.height);

            if (this.isCombatActive || (this.modal && this.modal.classList.contains('active'))) {
                this.animFrameId = requestAnimationFrame(animate);
            }
        };
        this.animFrameId = requestAnimationFrame(animate);
    }

    stopCombatAnimation() {
        if (this.animFrameId && typeof cancelAnimationFrame !== 'undefined') {
            cancelAnimationFrame(this.animFrameId);
            this.animFrameId = null;
        }
    }

    combatTick(rng = Math.random) {
        if (!this.isCombatActive) return;

        // If player queued a flee before the first attack, resolve it now!
        if (this.fleeQueued) {
            this.resolveQueuedFlee(rng);
            return;
        }

        this.tickCount++;
        if (this.combatStats) {
            this.combatStats.ticks = this.tickCount;
        }

        // 1. Tick existing Enemy & Player Bleed DoT at the start of the tick (before new hits add stacks)
        //    So if Bleed adds 10 dmg/tick on each hit: Tick 1 = 0 bleed, Tick 2 = 10 bleed, Tick 3 = 20 bleed, Tick 4 = 30 bleed!
        this.tickMobStatusDamage();
        if (!this.mob.isAlive()) {
            this.handleMobDeath();
            return;
        }
        this.tickPlayerStatusDamage();
        if (!this.isDummyCombat && !this.player.isAlive()) {
            this.handlePlayerDeath();
            return;
        }

        // 2. If in the Ranged Volley Phase, fire 1 ranged attack for this tick (strung out across ticks while enemy closes distance!)
        if (this.rangedVolleyActive) {
            this.executeRangedVolleyTick(rng);
            if (!this.mob.isAlive()) {
                this.handleMobDeath();
                return;
            }
        } else {
            // 2a. Normal Tick: Player Attacks Enemy (Primary Hand, then Off-Hand if Dual-Wielding, plus Double procs)
            this.executePlayerAttack(false, null, rng);
            if (!this.mob.isAlive()) {
                this.handleMobDeath();
                return;
            }

            // 2b. Enemy Attacks Player simultaneously (unless stunned or player dealt the death blow)
            this.executeMobAttack(rng);
            if (!this.mob.isAlive()) {
                this.handleMobDeath();
                return;
            }
            if (!this.isDummyCombat && !this.player.isAlive()) {
                this.handlePlayerDeath();
                return;
            }
        }

        // 3. Earth Elemental Imbuement Regeneration (5% Max HP per round)
        if (this.player.imbuedElement === 'Earth') {
            const regenAmt = Math.max(0.1, _r1(this.player.maxHp * 0.05));
            if (this.isDummyCombat) {
                if (this.simPlayerHp > 0 && this.simPlayerHp < this.player.maxHp) {
                    const prev = this.simPlayerHp;
                    this.simPlayerHp = Math.min(this.player.maxHp, _r1(this.simPlayerHp + regenAmt));
                    const healed = _r1(this.simPlayerHp - prev);
                    if (healed > 0) {
                        if (this.combatStats) {
                            this.combatStats.earthRegenTicks += 1;
                            this.combatStats.earthRegenHealed = _r1(this.combatStats.earthRegenHealed + healed);
                        }
                        this.addLog(`🪨 <strong>Earth Mend:</strong> Regenerated +${_f1(healed)} Simulated HP.`, 'heal');
                    }
                }
            } else if (this.player.currentHp < this.player.maxHp) {
                const healed = this.player.heal(regenAmt);
                if (healed > 0) {
                    if (this.combatStats) {
                        this.combatStats.earthRegenTicks += 1;
                        this.combatStats.earthRegenHealed = _r1(this.combatStats.earthRegenHealed + healed);
                    }
                    this.addLog(`🪨 <strong>Earth Mend:</strong> Regenerated +${_f1(healed)} HP.`, 'heal');
                }
            }
        }

        this.updateCombatVitalsUI();
        this.updateTurnStatus(`${this.isDummyCombat ? '🎯 Dummy Tick' : '⚔️ Round'} ${this.tickCount}`, 'ready');
    }

    checkDummyBossKillThreshold() {
        if (!this.isDummyCombat || !this.mob || !this.combatStats) return;
        const bossMaxHp = Math.max(1, this.mob.maxHp || 1);
        const totalDealt = this.combatStats.playerTotalDmg || 0;
        const newKills = Math.floor((totalDealt + 1e-9) / bossMaxHp);
        const prevKills = this.combatStats.simBossKills || 0;

        if (newKills > prevKills) {
            this.combatStats.simBossKills = newKills;
            const bossLabel = this.mob.bossSourceName || this.mob.name;
            if (this.combatStats.firstBossKillTick === null) {
                this.combatStats.firstBossKillTick = this.tickCount;
                const survivalNote = this.combatStats.firstSimDeathTick === null
                    ? `with <strong>${_f1(this.simPlayerHp)} / ${_f1(this.player.maxHp)} Sim HP</strong> remaining!`
                    : `(after Simulated Death on Tick ${this.combatStats.firstSimDeathTick})`;
                this.spawnFloatingText(this.mobFloatingLayer, `🏆 BOSS SLAIN (TICK ${this.tickCount})!`, 'dmg-crit');
                this.addLog(
                    `🏆 <strong>${bossLabel} Would Have Died on Tick ${this.tickCount}!</strong> You dealt <strong>${_f1(totalDealt)} / ${_f1(bossMaxHp)} HP</strong> ${survivalNote} (Dummy has ∞ HP — combat continues!)`,
                    'victory'
                );
            } else {
                this.spawnFloatingText(this.mobFloatingLayer, `🏆 ${newKills}× BOSS HP!`, 'dmg-crit');
                this.addLog(
                    `🏆 <strong>${newKills}× ${bossLabel} HP Dealt on Tick ${this.tickCount}!</strong> Total damage: <strong>${_f1(totalDealt)}</strong> (${newKills}× ${_f1(bossMaxHp)} Boss HP).`,
                    'victory'
                );
            }
        }
    }

    tickMobStatusDamage() {
        if (!this.mob || !this.mob.isAlive()) return;
        const s = this.combatStats;

        // Stacking Bleed DoT (Ticks existing Bleed stacks before the current tick's strike adds new stacks!)
        if (this.mob.bleedDmgPerTick > 0) {
            const bleedDealt = this.mob.takeDamage(this.mob.bleedDmgPerTick);
            if (s) {
                s.bleedTicks += 1;
                s.bleedTotalDmg = _r1(s.bleedTotalDmg + bleedDealt);
                s.playerTotalDmg = _r1(s.playerTotalDmg + bleedDealt);
                s.playerDotDmgDealt = _r1(s.playerDotDmgDealt + bleedDealt);
                s.playerPhysicalDmgDealt = _r1(s.playerPhysicalDmgDealt + bleedDealt);
                if ((this.mob.bleedStacks || 1) > s.maxBleedStacks) s.maxBleedStacks = (this.mob.bleedStacks || 1);
                if (this.mob.bleedDmgPerTick > s.peakBleedDpt) s.peakBleedDpt = _r1(this.mob.bleedDmgPerTick);
                if (bleedDealt > s.playerMaxTotalHit) s.playerMaxTotalHit = bleedDealt;
            }
            this.addVfx('bleed', 'mob', 22);
            this.spawnFloatingText(this.mobFloatingLayer, `🩸 -${_fc(bleedDealt)}`, 'dmg-crit');
            this.addLog(
                `🩸 <strong>Bleed (${this.mob.bleedStacks || 1}x):</strong> ${this.mob.name} suffers <span class="dmg-player">${_f1(bleedDealt)}</span> bleed dmg.`,
                'player'
            );
            this.checkDummyBossKillThreshold();
        }
    }

    tickPlayerStatusDamage() {
        if (!this.player || !this.playerCombatStatus) return;
        const bleedDpt = _r1(this.playerCombatStatus.bleedDmgPerTick || 0);
        if (bleedDpt <= 0) return;

        const s = this.combatStats;
        // Life Shield absorbs bleed DoT damage first if active
        if (this.player.lifeShieldCount > 0 && typeof this.player.absorbDamageWithLifeShield === 'function') {
            const shieldRes = this.player.absorbDamageWithLifeShield(bleedDpt);
            if (shieldRes.absorbedByShield) {
                if (s) {
                    s.mobBleedTicks = (s.mobBleedTicks || 0) + 1;
                    s.playerLifeShieldHits += 1;
                    if (shieldRes.shieldBroken) s.playerLifeShieldBroken += 1;
                    s.playerLifeShieldAbsorbed = _r1(s.playerLifeShieldAbsorbed + shieldRes.damageToShield);
                    s.playerLifeShieldOverdmgIgnored = _r1(s.playerLifeShieldOverdmgIgnored + (shieldRes.excessIgnored || 0));
                }
                this.addVfx('bleed', 'player', 22);
                this.spawnFloatingText(this.playerFloatingLayer, `🩸 -${_fc(shieldRes.damageToShield)} Shield`, 'dmg-mob-hit');
                this.addLog(
                    `🩸 <strong>Bleeding (${this.playerCombatStatus.bleedStacks || 1}×):</strong> Life Shield absorbed ${_f1(shieldRes.damageToShield)} bleed dmg${shieldRes.shieldBroken ? ' (Shield shattered!)' : ''}.`,
                    'mob'
                );
                return;
            }
        }

        let dealt = bleedDpt;
        if (this.isDummyCombat) {
            const prevSimHp = this.simPlayerHp;
            this.simPlayerHp = Math.max(0, _r1(this.simPlayerHp - bleedDpt));
            if (this.simPlayerHp === 0 && prevSimHp > 0) {
                if (s) {
                    s.simDeaths += 1;
                    if (s.firstSimDeathTick === null) s.firstSimDeathTick = this.tickCount;
                }
                this.spawnFloatingText(this.playerFloatingLayer, `💀 SIM DEATH!`, 'dmg-mob-hit');
                this.addLog(`💀 <strong>Simulated Death on Tick ${this.tickCount}!</strong> Bled out to 0.0 Simulated HP.`, 'mob');
            }
        } else {
            dealt = this.player.takeDamage(bleedDpt);
        }

        if (s) {
            s.mobBleedTicks = (s.mobBleedTicks || 0) + 1;
            s.mobBleedTotalDmg = _r1((s.mobBleedTotalDmg || 0) + dealt);
            s.mobTotalDmgThrough = _r1(s.mobTotalDmgThrough + dealt);
        }
        this.flashCard(this.playerCard, 'damage');
        this.addVfx('bleed', 'player', 22);
        this.spawnFloatingText(this.playerFloatingLayer, `🩸 -${_fc(dealt)}`, 'dmg-mob-hit');
        this.addLog(
            `🩸 <strong>Bleeding (${this.playerCombatStatus.bleedStacks || 1}×):</strong> You suffer <span class="dmg-mob">${_f1(dealt)}</span> bleed dmg.`,
            'mob'
        );
    }

    executePlayerAttack(isRangedVolley = false, customLabel = null, rng = Math.random) {
        if (!isRangedVolley && this.playerCombatStatus && this.playerCombatStatus.stunnedTicks > 0) {
            this.playerCombatStatus.stunnedTicks = Math.max(0, this.playerCombatStatus.stunnedTicks - 1);
            this.playerCombatStatus.poisonedNextAttack = false;
            if (this.combatStats) {
                this.combatStats.playerStunnedTicks = (this.combatStats.playerStunnedTicks || 0) + 1;
                const estLost = this.combatStats.playerHits > 0
                    ? _r1(this.combatStats.playerDirectStrikeDmg / this.combatStats.playerHits)
                    : _r1(((this.player.minAtk || 0) + (this.player.maxAtk || 0)) / 2);
                this.combatStats.playerStunDmgLostEst = _r1((this.combatStats.playerStunDmgLostEst || 0) + estLost);
            }
            this.showAttributeProc('stun', '💫 STUNNED!', 'player');
            this.addVfx('stun', 'player', 26);
            this.addLog(`💫 <strong>You are stunned</strong> and skip your attack!`, 'mob');
            this.updatePlayerStatusIndicators();
            return;
        }
        const w = this.player.weapon;
        const ohw = this.player.offHandWeapon;

        // 1. Primary Hand Attack
        this.executeSingleWeaponStrike(w, isRangedVolley, false, customLabel, rng, false);

        // Primary Hand Double Bonus (5% / LVL)
        if (!isRangedVolley && this.mob.isAlive()) {
            const doubleLvl = Player.getItemBonusLevel(w, 'double');
            if (doubleLvl > 0) {
                if (this.combatStats) this.combatStats.playerDoubleEligible += 1;
                if (rng() < Math.min(1.0, doubleLvl * 0.05)) {
                    this.executeSingleWeaponStrike(w, false, false, `⚡ Double Attack (${w.name})`, rng, true);
                }
            }
        }

        // 2. Dual-Wielding Off-Hand Attack (First Primary, Second Off-Hand at 0.5x damage + full innate bonuses!)
        if (!isRangedVolley && ohw && this.mob.isAlive()) {
            this.executeSingleWeaponStrike(ohw, false, true, `🗡️ Off-Hand (${ohw.name})`, rng, false);

            // Off-Hand Double Bonus (5% / LVL -> up to 4 attacks total in one tick!)
            if (this.mob.isAlive()) {
                const ohDoubleLvl = Player.getItemBonusLevel(ohw, 'double');
                if (ohDoubleLvl > 0) {
                    if (this.combatStats) this.combatStats.playerDoubleEligible += 1;
                    if (rng() < Math.min(1.0, ohDoubleLvl * 0.05)) {
                        this.executeSingleWeaponStrike(ohw, false, true, `⚡ Off-Hand Double (${ohw.name})`, rng, true);
                    }
                }
            }
        }
    }

    executeSingleWeaponStrike(w, isRangedVolley = false, isSecondaryHand = false, customLabel = null, rng = Math.random, isDoubleStrike = false) {
        this.animateFighter('player', 'attack');
        if (typeof window !== 'undefined' && window.soundManager) window.soundManager.playAttack(GearArt.style(w && (w.item || w.weapon || w)));
        const activeW = w || this.player.weapon;
        const s = this.combatStats;
        const isDouble = Boolean(isDoubleStrike || (customLabel && customLabel.includes('Double')));
        const isCrit = rng() < this.player.critChance;
        let rawDmg = isCrit
            ? this.player.rollWeaponCritDamage(activeW, isRangedVolley, isSecondaryHand)
            : this.player.rollWeaponDamage(activeW, isRangedVolley, isSecondaryHand, rng);

        // Record strict weapon damage roll (before Fire/Poison/Armor) for build evaluation
        if (s) {
            const wRoll = _r1(rawDmg);
            s.playerRawRollCount += 1;
            s.playerRawRollSum = _r1(s.playerRawRollSum + wRoll);
            if (s.playerMinRawRoll === null || wRoll < s.playerMinRawRoll) s.playerMinRawRoll = wRoll;
            if (wRoll > s.playerMaxRawRoll) s.playerMaxRawRoll = wRoll;
            if (!isCrit) {
                s.playerNonCritRawSum = _r1(s.playerNonCritRawSum + wRoll);
                if (s.playerNonCritMinRaw === null || wRoll < s.playerNonCritMinRaw) s.playerNonCritMinRaw = wRoll;
                if (wRoll > s.playerNonCritMaxRaw) s.playerNonCritMaxRaw = wRoll;
            }
        }

        // Fire Elemental Imbue: +20% burn damage
        if (this.player.imbuedElement === 'Fire') {
            const beforeFire = rawDmg;
            rawDmg = _r1(rawDmg * 1.20);
            if (s) {
                s.fireBurnBonusDmg = _r1(s.fireBurnBonusDmg + Math.max(0, _r1(rawDmg - beforeFire)));
            }
        }

        // Enemy Poison Attribute: halves (-50%) the player's next attack damage!
        if (this.playerCombatStatus && this.playerCombatStatus.poisonedNextAttack) {
            this.playerCombatStatus.poisonedNextAttack = false;
            const beforePoison = rawDmg;
            rawDmg = Math.max(0.1, _r1(rawDmg * 0.5));
            if (s) {
                s.mobPoisonPlayerAtksWeakened = (s.mobPoisonPlayerAtksWeakened || 0) + 1;
                s.mobPoisonPlayerDmgLost = _r1((s.mobPoisonPlayerDmgLost || 0) + Math.max(0, _r1(beforePoison - rawDmg)));
            }
            this.showAttributeProc('poison', '☠️ POISON (-50%)', 'player');
            this.addVfx('poison', 'player', 26);
            this.addLog(
                `☠️ <strong>Poisoned!</strong> Your attack damage was halved from ${_f1(beforePoison)} to ${_f1(rawDmg)} (-50%)!`,
                'mob'
            );
            this.updatePlayerStatusIndicators();
        }

        if (s) {
            s.playerAttacks += 1;
            if (isRangedVolley) s.rangedAttacks += 1;
            else s.meleeAttacks += 1;
            if (isSecondaryHand) s.offHandAttacks += 1;
            if (isDouble) s.doubleProcs += 1;
            s.playerRawDmgRolled = _r1(s.playerRawDmgRolled + rawDmg);
        }

        // Check Monster Dodge Trait
        if (this.mob.dodgeChance > 0 && rng() < this.mob.dodgeChance) {
            const neg = this.mob.dodgeNegated || 0;
            const actualDodgeNeg = _r1(Math.min(rawDmg, neg));
            if (s) {
                s.enemyDodges += 1;
                s.enemyDodgedDmg = _r1(s.enemyDodgedDmg + actualDodgeNeg);
            }
            rawDmg = Math.max(0, _r1(rawDmg - neg));
            this.addVfx('dodge', 'mob', 24);
            this.showAttributeProc('dodge', '💨 DODGE!', 'mob');
            if (rawDmg === 0) {
                this.addLog(`💨 ${this.mob.name} dodged your attack (-${_f1(actualDodgeNeg)} dmg)!`, 'dodge');
                return;
            }
        }

        // Check Monster Block Trait (Crits bypass block; Forsaken Hero shields also apply % reduction!)
        if (!isCrit && this.mob.blockChance > 0 && rng() < this.mob.blockChance) {
            const pctNeg = (this.mob.blockReductionPct || 0) > 0 ? _r1(rawDmg * this.mob.blockReductionPct) : 0;
            const neg = _r1((this.mob.blockNegated || 0) + pctNeg);
            const actualBlockNeg = _r1(Math.min(rawDmg, neg));
            if (s) {
                s.enemyBlocks += 1;
                s.enemyBlockedDmg = _r1(s.enemyBlockedDmg + actualBlockNeg);
            }
            rawDmg = Math.max(0, _r1(rawDmg - actualBlockNeg));
            this.addVfx('block', 'mob', 24);
            this.showAttributeProc('block', '🛡️ BLOCK!', 'mob');
            if (rawDmg === 0) {
                this.addLog(`🛡️ ${this.mob.name} blocked your attack (-${_f1(actualBlockNeg)} dmg)!`, 'dodge');
                return;
            }
        }

        // Check Unstoppable (2.5%/LVL), Oppressive (ignores 2.5%/LVL Physical Armor), and Clever (ignores 2.5%/LVL Magic Armor)
        // Excessive armor/magic armor ignore results in negative armor (amplifies damage).
        // When Unstoppable procs, for that hit the enemy starts at 0 Armor and 0 Magic Armor!
        const unstoppableLvl = Player.getItemBonusLevel(activeW, 'unstoppable');
        if (unstoppableLvl > 0 && s) s.playerUnstoppableEligibleHits += 1;
        const unstoppableProc = unstoppableLvl > 0 && (rng() < Math.min(1.0, unstoppableLvl * 0.025));
        if (unstoppableProc) {
            if (s) s.unstoppableProcs += 1;
            this.showAttributeProc('unstoppable', '☄️ UNSTOPPABLE!', 'mob');
            this.addVfx('unstoppable', 'mob', 28);
        }

        const oppressiveLvl = typeof this.player.getAttackBonusLevel === 'function'
            ? this.player.getAttackBonusLevel(activeW, 'oppressive')
            : Player.getItemBonusLevel(activeW, 'oppressive');
        const cleverLvl = typeof this.player.getAttackBonusLevel === 'function'
            ? this.player.getAttackBonusLevel(activeW, 'clever')
            : Player.getItemBonusLevel(activeW, 'clever');

        const rawMobPhys = this.mob.armor || 0;
        const rawMobMag = this.mob.magicArmor || 0;
        const ignoredPhys = rawMobPhys > 0
            ? ArmorSystem.getIgnoredArmorForBonusLevel(oppressiveLvl, rawMobPhys)
            : ArmorSystem.getIgnoredArmorForBonusLevel(oppressiveLvl);
        const ignoredMag = rawMobMag > 0
            ? ArmorSystem.getIgnoredArmorForBonusLevel(cleverLvl, rawMobMag)
            : ArmorSystem.getIgnoredArmorForBonusLevel(cleverLvl);

        const basePhys = unstoppableProc ? 0 : rawMobPhys;
        const baseMag = unstoppableProc ? 0 : rawMobMag;
        const effPhys = _r1(basePhys - ignoredPhys);
        const effMag = _r1(baseMag - ignoredMag);

        const isMagicWeapon = !!(activeW && activeW.damageType === 'magical');
        if (!isMagicWeapon && oppressiveLvl > 0) {
            const pct = _r1(ArmorSystem.getArmorIgnorePctForBonusLevel(oppressiveLvl) * 100);
            this.showAttributeProc('oppressive', `🔨 -${pct}% Arm`, 'mob');
            this.addVfx('oppressive', 'mob', 24);
        } else if (isMagicWeapon && cleverLvl > 0) {
            const pct = _r1(ArmorSystem.getArmorIgnorePctForBonusLevel(cleverLvl) * 100);
            this.showAttributeProc('clever', `✨ -${pct}% M.Arm`, 'mob');
            this.addVfx('clever', 'mob', 24);
        }
        const mobBiome = (this.mob && this.mob.biome) ? this.mob.biome : 'Plains';
        const mobPhysK = typeof ArmorSystem.getEnemyArmorK === 'function'
            ? ArmorSystem.getEnemyArmorK(mobBiome, false)
            : GAME_CONFIG.physicalArmorK;
        const mobMagK = typeof ArmorSystem.getEnemyArmorK === 'function'
            ? ArmorSystem.getEnemyArmorK(mobBiome, true)
            : GAME_CONFIG.magicalArmorK;

        let strikeNegatedNote = '';
        const preArmRaw = rawDmg;
        if (isMagicWeapon) {
            if (effMag !== 0) {
                const mitMag = ArmorSystem.mitigateDamage(rawDmg, effMag, mobMagK);
                if (s) {
                    if (mitMag.totalNegated > 0) s.enemyNegatedByMagicArmor = _r1(s.enemyNegatedByMagicArmor + mitMag.totalNegated);
                    else if (mitMag.bonusDamage > 0) s.enemyBonusDmgFromNegArmor = _r1(s.enemyBonusDmgFromNegArmor + mitMag.bonusDamage);
                }
                if (mitMag.totalNegated > 0) strikeNegatedNote = ` (${_fc(mitMag.totalNegated)} negated by ${_fci(effMag)} M.Armor)`;
                else if (mitMag.bonusDamage > 0) strikeNegatedNote = ` (+${_fc(mitMag.bonusDamage)} bonus from ${_fci(effMag)} M.Armor)`;
                rawDmg = mitMag.finalDamage;
            }
            // Counterfactual Clever & Unstoppable exact extra damage value (Magic)
            if (s) {
                if (cleverLvl > 0) {
                    const withoutClv = ArmorSystem.mitigateDamage(preArmRaw, baseMag, mobMagK).finalDamage;
                    s.cleverHits += 1;
                    s.cleverValueDmg = _r1(s.cleverValueDmg + Math.max(0, _r1(rawDmg - withoutClv)));
                }
                if (unstoppableProc && rawMobMag > 0) {
                    const withoutUnstop = ArmorSystem.mitigateDamage(preArmRaw, _r1(rawMobMag - ignoredMag), mobMagK).finalDamage;
                    s.unstoppableValueDmg = _r1(s.unstoppableValueDmg + Math.max(0, _r1(rawDmg - withoutUnstop)));
                }
            }
            if (effPhys < 0) {
                const mitPhys = ArmorSystem.mitigateDamage(rawDmg, effPhys, mobPhysK);
                if (s && mitPhys.bonusDamage > 0) s.enemyBonusDmgFromNegArmor = _r1(s.enemyBonusDmgFromNegArmor + mitPhys.bonusDamage);
                rawDmg = mitPhys.finalDamage;
            }
        } else {
            if (effPhys !== 0) {
                const mitPhys = ArmorSystem.mitigateDamage(rawDmg, effPhys, mobPhysK);
                if (s) {
                    if (mitPhys.totalNegated > 0) s.enemyNegatedByArmor = _r1(s.enemyNegatedByArmor + mitPhys.totalNegated);
                    else if (mitPhys.bonusDamage > 0) s.enemyBonusDmgFromNegArmor = _r1(s.enemyBonusDmgFromNegArmor + mitPhys.bonusDamage);
                }
                if (mitPhys.totalNegated > 0) strikeNegatedNote = ` (${_fc(mitPhys.totalNegated)} negated by ${_fci(effPhys)} Armor)`;
                else if (mitPhys.bonusDamage > 0) strikeNegatedNote = ` (+${_fc(mitPhys.bonusDamage)} bonus from ${_fci(effPhys)} Armor)`;
                rawDmg = mitPhys.finalDamage;
            }
            // Counterfactual Oppressive & Unstoppable exact extra damage value (Physical)
            if (s) {
                if (oppressiveLvl > 0) {
                    const withoutOpp = ArmorSystem.mitigateDamage(preArmRaw, basePhys, mobPhysK).finalDamage;
                    s.oppressiveHits += 1;
                    s.oppressiveValueDmg = _r1(s.oppressiveValueDmg + Math.max(0, _r1(rawDmg - withoutOpp)));
                }
                if (unstoppableProc && rawMobPhys > 0) {
                    const withoutUnstop = ArmorSystem.mitigateDamage(preArmRaw, _r1(rawMobPhys - ignoredPhys), mobPhysK).finalDamage;
                    s.unstoppableValueDmg = _r1(s.unstoppableValueDmg + Math.max(0, _r1(rawDmg - withoutUnstop)));
                }
            }
            if (effMag < 0) {
                const mitMag = ArmorSystem.mitigateDamage(rawDmg, effMag, mobMagK);
                if (s && mitMag.bonusDamage > 0) s.enemyBonusDmgFromNegArmor = _r1(s.enemyBonusDmgFromNegArmor + mitMag.bonusDamage);
                rawDmg = mitMag.finalDamage;
            }
        }

        const dealt = this.mob.takeDamage(rawDmg);
        let totalStrikeEventDmg = dealt;
        if (s) {
            s.playerHits += 1;
            s.playerDirectStrikeDmg = _r1(s.playerDirectStrikeDmg + dealt);
            if (s.playerMinDealtHit === null || dealt < s.playerMinDealtHit) s.playerMinDealtHit = dealt;
            if (dealt > s.playerMaxHit) s.playerMaxHit = dealt;
            if (totalStrikeEventDmg > s.playerMaxTotalHit) s.playerMaxTotalHit = totalStrikeEventDmg;

            if (isCrit) {
                s.playerCrits += 1;
                s.playerCritDmg = _r1(s.playerCritDmg + dealt);
                if (dealt > s.playerMaxCritHit) s.playerMaxCritHit = dealt;
            } else {
                s.playerNonCritHits += 1;
                s.playerNonCritDmg = _r1(s.playerNonCritDmg + dealt);
            }

            if (isRangedVolley) {
                s.rangedHits += 1;
                s.rangedTotalDmg = _r1(s.rangedTotalDmg + dealt);
            } else {
                s.meleeHits += 1;
                s.meleeTotalDmg = _r1(s.meleeTotalDmg + dealt);
            }

            if (isSecondaryHand) {
                s.offHandHits += 1;
                s.offHandTotalDmg = _r1(s.offHandTotalDmg + dealt);
            }
            if (isDouble) {
                s.doubleTotalDmg = _r1(s.doubleTotalDmg + dealt);
            }

            s.playerTotalDmg = _r1(s.playerTotalDmg + dealt);
            if (isMagicWeapon) s.playerMagicDmgDealt = _r1(s.playerMagicDmgDealt + dealt);
            else s.playerPhysicalDmgDealt = _r1(s.playerPhysicalDmgDealt + dealt);
        }

        this.flashCard(this.mobCard, 'damage');
        this.addVfx(isCrit ? 'crit' : 'slash', 'mob', isCrit ? 26 : 18);

        const prefix = customLabel ? `${customLabel}: ` : '';
        const dmgTypeTag = isMagicWeapon ? 'magic dmg' : 'phys dmg';
        const unstopNote = unstoppableProc ? ` <span style="color:#ffd042;">[🔥 UNSTOPPABLE!]</span>` : '';
        if (isDouble) {
            this.showAttributeProc('double', '⚡ DOUBLE!', 'player');
            this.addVfx('double', 'player', 24);
        }
        if (isCrit) {
            if (typeof window !== 'undefined' && window.soundManager) window.soundManager.playCrit();
            this.showAttributeProc('crit', '💥 CRIT!', 'mob');
            this.spawnFloatingText(this.mobFloatingLayer, `💥 -${_fc(dealt)}`, 'dmg-crit');
            this.addLog(`${prefix}💥 <strong>CRIT!</strong> Dealt <span class="dmg-player">${_fc(dealt)}</span> ${dmgTypeTag} to ${this.mob.name}${strikeNegatedNote}.${unstopNote}`, 'player');
        } else {
            if (typeof window !== 'undefined' && window.soundManager) window.soundManager.playHit();
            this.spawnFloatingText(this.mobFloatingLayer, `-${_fc(dealt)}`, 'dmg-normal');
            this.addLog(`${prefix}${activeW.icon || '👊'} Hit ${this.mob.name} for <span class="dmg-player">${_fc(dealt)}</span> ${dmgTypeTag}${strikeNegatedNote}.${unstopNote}`, 'player');
        }
        this.checkDummyBossKillThreshold();

        // Apply Innate On-Hit Status Bonuses (Stun, Bleed, Poison) — Off-Hand weapons grant full benefits!
        if (this.mob.isAlive()) {
            this.applyWeaponOnHitBonuses(activeW, rng);
        }

        // Enchanted Life Steal (+1% per enchanted life steal item)
        const ench = this.player.getEnchantmentBonuses();
        if (ench.lifeSteal > 0 && dealt > 0) {
            const stealAmt = Math.max(0.1, _r1(dealt * ench.lifeSteal));
            if (this.isDummyCombat) {
                if (this.simPlayerHp > 0 && this.simPlayerHp < this.player.maxHp) {
                    const prev = this.simPlayerHp;
                    this.simPlayerHp = Math.min(this.player.maxHp, _r1(this.simPlayerHp + stealAmt));
                    const stolen = _r1(this.simPlayerHp - prev);
                    if (stolen > 0) {
                        if (s) {
                            s.lifeStealProcs += 1;
                            s.lifeStealHealed = _r1(s.lifeStealHealed + stolen);
                        }
                        this.addLog(`🩸 <strong>Life Steal:</strong> Drained +${_f1(stolen)} Simulated HP.`, 'heal');
                    }
                }
            } else if (this.player.currentHp < this.player.maxHp) {
                const stolen = this.player.heal(stealAmt);
                if (stolen > 0) {
                    if (s) {
                        s.lifeStealProcs += 1;
                        s.lifeStealHealed = _r1(s.lifeStealHealed + stolen);
                    }
                    this.addLog(`🩸 <strong>Life Steal:</strong> Drained +${_f1(stolen)} HP.`, 'heal');
                }
            }
        }

        // Lightning Elemental Imbue: 20% chance for +50% chain strike
        if (this.player.imbuedElement === 'Lightning' && this.mob.isAlive() && rng() < 0.20) {
            const zap = this.mob.takeDamage(Math.max(0.1, _r1(dealt * 0.5)));
            totalStrikeEventDmg = _r1(totalStrikeEventDmg + zap);
            if (s) {
                s.lightningArcProcs += 1;
                s.lightningArcDmg = _r1(s.lightningArcDmg + zap);
                s.playerTotalDmg = _r1(s.playerTotalDmg + zap);
                s.playerMagicDmgDealt = _r1(s.playerMagicDmgDealt + zap);
                if (totalStrikeEventDmg > s.playerMaxTotalHit) s.playerMaxTotalHit = totalStrikeEventDmg;
            }
            this.spawnFloatingText(this.mobFloatingLayer, `⚡ -${_fc(zap)}`, 'dmg-crit');
            this.addLog(`⚡ <strong>Lightning Arc!</strong> Struck ${this.mob.name} for <span class="dmg-player">${_f1(zap)}</span> bonus magic dmg!`, 'player');
            this.checkDummyBossKillThreshold();
        }
    }

    applyWeaponOnHitBonuses(item, rng = Math.random) {
        if (!item || !item.innateBonuses || !this.mob || !this.mob.isAlive()) return;
        const s = this.combatStats;

        // 1. Stun: 2.5% / LVL chance to make enemy fail to attack on the next tick
        const stunLvl = Player.getItemBonusLevel(item, 'stun');
        const stunChancePerLvl = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.stunChancePerLevel) ? GAME_CONFIG.stunChancePerLevel : 0.025;
        if (stunLvl > 0 && s) s.playerStunEligibleHits += 1;
        if (stunLvl > 0 && rng() < Math.min(1.0, stunLvl * stunChancePerLvl)) {
            this.mob.stunnedTicks = Math.max(this.mob.stunnedTicks || 0, 1);
            if (s) {
                s.stunProcs += 1;
            }
            this.showAttributeProc('stun', '💫 STUNNED!', 'mob');
            this.addVfx('stun', 'mob', 28);
            this.addLog(`💫 <strong>Stunned!</strong> ${this.mob.name} will fail to attack next tick!`, 'player');
        }

        // 2. Bleed: Applies AUTOMATICALLY on every hit!
        //    Adds stacking bleed dmg/tick (+0.10 * WeaponStat * BleedLvl per hit; uses Dual Power 2*sqrt(A*B) on Dual-Stat weapons)
        const bleedLvl = Player.getItemBonusLevel(item, 'bleed');
        if (bleedLvl > 0) {
            const coeff = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.bleedMaxStatPerLevel !== undefined) ? GAME_CONFIG.bleedMaxStatPerLevel : 0.10;
            const bleedStatVal = typeof this.player.getItemBleedStatValue === 'function'
                ? this.player.getItemBleedStatValue(item)
                : this.player.getStat(item.maxStat || item.blockStat || 'str');
            const bleedAdd = Math.max(0.5, _r1(bleedStatVal * coeff * Math.max(1, bleedLvl)));
            this.mob.bleedStacks = (this.mob.bleedStacks || 0) + 1;
            this.mob.bleedDmgPerTick = _r1((this.mob.bleedDmgPerTick || 0) + bleedAdd);
            if (s) {
                s.bleedProcs += 1;
                if (this.mob.bleedStacks > s.maxBleedStacks) s.maxBleedStacks = this.mob.bleedStacks;
                if (this.mob.bleedDmgPerTick > s.peakBleedDpt) s.peakBleedDpt = _r1(this.mob.bleedDmgPerTick);
            }
            this.showAttributeProc('bleed', `🩸 Bleed +${_fc(bleedAdd)}/t`, 'mob');
            this.addVfx('bleed', 'mob', 26);
            this.addLog(
                `🩸 <strong>Bleed Applied!</strong> +${_fc(bleedAdd)} dmg/tick (Total: ${_fc(this.mob.bleedDmgPerTick)}/tick, ${this.mob.bleedStacks}x).`,
                'player'
            );
        }

        // 3. Poison: 5% / LVL chance to apply to the current enemy attack and halve (-50%) its damage!
        const poisonLvl = Player.getItemBonusLevel(item, 'poison');
        const pChancePerLvl = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.poisonChancePerLevel) ? GAME_CONFIG.poisonChancePerLevel : 0.05;
        if (poisonLvl > 0 && s) s.playerPoisonEligibleHits += 1;
        if (poisonLvl > 0 && rng() < Math.min(1.0, poisonLvl * pChancePerLvl)) {
            this.mob.poisonedCurrentAttack = true;
            this.mob.poisonRounds = 1;
            this.mob.poisonAtkDecreasePct = 0.50;
            if (s) {
                s.poisonProcs += 1;
            }
            this.showAttributeProc('poison', '☠️ POISON (-50%)', 'mob');
            this.addVfx('poison', 'mob', 28);
            this.addLog(
                `☠️ <strong>Poisoned!</strong> ${this.mob.name}'s current attack damage is halved (-50%)!`,
                'player'
            );
        }

        this.updateMobStatusIndicators();
    }

    executeMobAttack(rng = Math.random) {
        const s = this.combatStats;
        // Check if Enemy is Stunned for this tick!
        if (this.mob.stunnedTicks > 0) {
            this.mob.stunnedTicks = Math.max(0, this.mob.stunnedTicks - 1);
            if (s) {
                s.enemyStunnedTicks += 1;
                const estRaw = _r1((this.mob.minAtk + this.mob.maxAtk) / 2);
                const isMagMob = this.mob.damageType === 'magical';
                const pArm = this.player ? (isMagMob ? this.player.totalMagicArmor : this.player.totalArmor) : 0;
                const pK = isMagMob ? GAME_CONFIG.magicalArmorK : GAME_CONFIG.physicalArmorK;
                const estMit = ArmorSystem.mitigateDamage(estRaw, pArm, pK).finalDamage;
                const estPrevented = (s.mobHitsLanded > 0 && s.mobTotalDmgThrough > 0)
                    ? _r1(s.mobTotalDmgThrough / s.mobHitsLanded)
                    : (estMit > 0 ? estMit : estRaw);
                s.stunEnemyDmgPrevented = _r1(s.stunEnemyDmgPrevented + estPrevented);
            }
            this.mob.poisonedCurrentAttack = false;
            this.mob.poisonRounds = 0;
            this.showAttributeProc('stun', '💫 STUNNED!', 'mob');
            this.addVfx('stun', 'mob', 26);
            this.addLog(`💫 <strong>${this.mob.name}</strong> is stunned and fails to attack!`, 'dodge');
            this.updateMobStatusIndicators();
            return;
        }

        // Primary Enemy Strike
        this.executeSingleMobStrike(rng, false, null);

        // Enemy Double Strike Attribute
        const mobDoubleChance = this.mob.attrDoubleChance || 0;
        if (mobDoubleChance > 0 && this.mob.isAlive() && (this.isDummyCombat || this.player.isAlive())) {
            if (s) s.mobDoubleEligible = (s.mobDoubleEligible || 0) + 1;
            if (rng() < mobDoubleChance) {
                if (s) s.mobDoubleProcs = (s.mobDoubleProcs || 0) + 1;
                this.showAttributeProc('double', '⚡ DOUBLE!', 'mob');
                this.addVfx('double', 'mob', 24);
                this.addLog(`⚡ <strong>${this.mob.name} Double Strike!</strong> Attacks a second time!`, 'mob');
                this.executeSingleMobStrike(rng, true, null);
            }
        }

        // Forsaken Hero Dual-Wield Off-Hand Strike
        if (this.mob.isForsakenHero && this.mob.hasOffHandWeapon && (this.mob.offHandMaxAtk || 0) > 0 && this.mob.isAlive() && (this.isDummyCombat || this.player.isAlive())) {
            this.executeSingleMobStrike(rng, false, {
                label: '🗡️ Off-Hand',
                minAtk: this.mob.offHandMinAtk || 1,
                maxAtk: this.mob.offHandMaxAtk || 1,
                damageType: this.mob.offHandDamageType || this.mob.damageType || 'physical'
            });
        }
    }

    executeSingleMobStrike(rng = Math.random, isDoubleStrike = false, strikeOverride = null) {
        this.animateFighter('mob', 'attack');
        const s = this.combatStats;
        const isEnemyCrit = (this.mob.critChance > 0) && (rng() < this.mob.critChance);
        const isPoisonHalved = Boolean(this.mob.poisonedCurrentAttack || this.mob.poisonRounds > 0);
        // Clear poison so rollAttackDamage/rollCritDamage rolls full base damage before we halve it by 50%
        this.mob.poisonedCurrentAttack = false;
        this.mob.poisonRounds = 0;

        let rawDmg;
        if (strikeOverride) {
            const oLow = Math.min(strikeOverride.minAtk, strikeOverride.maxAtk);
            const oHigh = Math.max(strikeOverride.minAtk, strikeOverride.maxAtk);
            if (isEnemyCrit) {
                const mult = this.mob.critDamageMultiplier || 1;
                rawDmg = _r1((oLow + oHigh) * mult);
            } else if (oHigh <= oLow) {
                rawDmg = _r1(oLow);
            } else {
                const tenths = Math.round((oHigh - oLow) * 10);
                rawDmg = _r1(oLow + (Math.floor(rng() * (tenths + 1)) / 10));
            }
        } else {
            rawDmg = isEnemyCrit
                ? (typeof this.mob.rollCritDamage === 'function'
                    ? this.mob.rollCritDamage()
                    : _r1((this.mob.minAtk + Math.max(this.mob.minAtk, this.mob.maxAtk)) * (this.mob.critDamageMultiplier || 1)))
                : this.mob.rollAttackDamage(rng);
        }

        if (isPoisonHalved) {
            const beforePoison = rawDmg;
            rawDmg = Math.max(0.1, _r1(rawDmg * 0.5));
            const poisonSaved = Math.max(0, _r1(beforePoison - rawDmg));
            if (s) {
                s.poisonEnemyAttacksWeakened += 1;
                s.poisonEnemyDmgPrevented = _r1(s.poisonEnemyDmgPrevented + poisonSaved);
            }
            this.showAttributeProc('poison', '☠️ POISON (-50%)', 'mob');
            this.addVfx('poison', 'mob', 26);
            this.addLog(
                `☠️ <strong>Poison Weakening!</strong> Halved ${this.mob.name}'s attack from ${_f1(beforePoison)} to ${_f1(rawDmg)} (-${_f1(poisonSaved)} dmg)!`,
                'dodge'
            );
            this.updateMobStatusIndicators();
        }

        // Ice Elemental Imbue: chills enemy for -15% damage
        if (this.player.imbuedElement === 'Ice') {
            const beforeIce = rawDmg;
            rawDmg = Math.max(0.1, _r1(rawDmg * 0.85));
            if (s) {
                s.iceChillProcs += 1;
                s.iceChillDmgPrevented = _r1(s.iceChillDmgPrevented + Math.max(0, _r1(beforeIce - rawDmg)));
            }
            this.showAttributeProc('chill', '❄️ CHILLED (-15%)', 'mob');
            this.addVfx('chill', 'mob', 24);
        }

        if (s) {
            s.mobAttacks += 1;
            if (isEnemyCrit) s.mobCrits += 1;
            s.mobRawDmgRolled = _r1(s.mobRawDmgRolled + rawDmg);
            if (s.mobMinRawRoll === null || rawDmg < s.mobMinRawRoll) s.mobMinRawRoll = _r1(rawDmg);
            if (rawDmg > s.mobMaxRawRoll) s.mobMaxRawRoll = _r1(rawDmg);
        }

        // 1. Player Dodge Check
        const isDodged = rng() < this.player.dodgeChance;
        if (isDodged) {
            const negated = this.player.dodgeDamageNegated;
            const actualDodgeNeg = _r1(Math.min(rawDmg, negated));
            if (s) {
                s.playerDodges += 1;
                s.playerDodgedDmg = _r1(s.playerDodgedDmg + actualDodgeNeg);
            }
            rawDmg = Math.max(0, _r1(rawDmg - negated));
            this.addVfx('dodge', 'player', 24);
            this.showAttributeProc('dodge', '💨 DODGE!', 'player');
            if (rawDmg === 0) {
                if (typeof window !== 'undefined' && window.soundManager) window.soundManager.playDodge();
                this.addLog(`💨 <strong>Dodged!</strong> Negated ${_f1(actualDodgeNeg)} dmg (0.0 taken).`, 'dodge');
                return;
            } else {
                this.addLog(`💨 <strong>Partial Dodge!</strong> Negated ${_f1(actualDodgeNeg)} dmg.`, 'dodge');
            }
        }

        // 2. Player Shield Block Check (Flat + % Reduction of incoming hit; Shields do NOT block critical hits!)
        const shield = this.player.equippedShield;
        if (shield && !isEnemyCrit && rawDmg > 0 && s) {
            s.mobBlockableAttacks = (s.mobBlockableAttacks || 0) + 1;
        }
        if (shield && !isEnemyCrit && rawDmg > 0 && rng() < this.player.shieldBlockChance) {
            const blockCalc = typeof this.player.calculateShieldBlockNegation === 'function'
                ? this.player.calculateShieldBlockNegation(rawDmg)
                : { totalNegated: Math.min(rawDmg, this.player.shieldDamageNegated), flatNegated: Math.min(rawDmg, this.player.shieldDamageNegated), pctNegated: 0, pct: 0 };
            const actualShieldNeg = _r1(blockCalc.totalNegated);
            if (s) {
                s.playerBlocks += 1;
                s.playerBlockedDmg = _r1(s.playerBlockedDmg + actualShieldNeg);
            }
            rawDmg = Math.max(0, _r1(rawDmg - actualShieldNeg));
            this.addVfx('block', 'player', 24);
            this.showAttributeProc('block', `🛡️ BLOCK -${_fc(actualShieldNeg)}`, 'player');
            const pctLabel = blockCalc.pct > 0 ? ` (${Math.round(blockCalc.pct * 100)}% + ${_f1(blockCalc.flatNegated)} flat)` : '';
            this.addLog(`🛡️ <strong>Shield Block!</strong> Negated ${_f1(actualShieldNeg)} dmg${pctLabel}.`, 'dodge');

            // Shield Innate Bonuses on Block (e.g. Buckler Bleed, Targe Stun, Spellguard Poison)
            if (this.mob.isAlive()) {
                this.applyWeaponOnHitBonuses(shield, rng);
            }

            // Brutal Shield: reflects 50% of actual blocked damage back to the attacker (100% if Masterwork!)
            if (shield.enhancements && shield.enhancements.includes('brutal') && actualShieldNeg > 0) {
                const reflectRatio = shield.enhancements.includes('masterwork') ? 1.0 : 0.5;
                const reflect = Math.max(1, _r1(actualShieldNeg * reflectRatio));
                const dealtReflect = this.mob.takeDamage(reflect);
                if (s) {
                    s.reflectProcs += 1;
                    s.brutalShieldReflectDmg = _r1(s.brutalShieldReflectDmg + dealtReflect);
                    s.playerTotalDmg = _r1(s.playerTotalDmg + dealtReflect);
                    s.playerReflectDmgDealt = _r1(s.playerReflectDmgDealt + dealtReflect);
                    s.playerPhysicalDmgDealt = _r1(s.playerPhysicalDmgDealt + dealtReflect);
                    if (dealtReflect > s.playerMaxTotalHit) s.playerMaxTotalHit = dealtReflect;
                }
                this.spawnFloatingText(this.mobFloatingLayer, `🛡️⚡ -${_fc(dealtReflect)}`, 'dmg-crit');
                this.addLog(`🛡️ <strong>Brutal Shield!</strong> Reflected <span class="dmg-player">${_f1(dealtReflect)}</span> dmg to ${this.mob.name}!`, 'player');
                this.checkDummyBossKillThreshold();
                if (!this.mob.isAlive()) return;
            }
            if (rawDmg === 0) return;
        } else if (shield && isEnemyCrit) {
            this.addLog(`⚠️ <strong>Enemy CRIT!</strong> Bypassed your shield!`, 'mob');
        }

        // 2b. Player Life Shield Check (Takes un-negated post-dodge/post-block damage; excess over-damage beyond a broken shield layer is ignored!)
        if (this.player.lifeShieldCount > 0 && rawDmg > 0 && typeof this.player.absorbDamageWithLifeShield === 'function') {
            const shieldRes = this.player.absorbDamageWithLifeShield(rawDmg);
            if (shieldRes.absorbedByShield) {
                if (s) {
                    s.playerLifeShieldHits += 1;
                    if (shieldRes.shieldBroken) s.playerLifeShieldBroken += 1;
                    s.playerLifeShieldAbsorbed = _r1(s.playerLifeShieldAbsorbed + shieldRes.damageToShield);
                    s.playerLifeShieldOverdmgIgnored = _r1(s.playerLifeShieldOverdmgIgnored + (shieldRes.excessIgnored || 0));
                }
                this.updateCombatVitalsUI();
                if (typeof window !== 'undefined' && window.soundManager) window.soundManager.playHit();
                this.flashCard(this.playerCard, 'damage');
                this.addVfx(isEnemyCrit ? 'crit' : 'slash', 'player', isEnemyCrit ? 26 : 18);
                if (isEnemyCrit) {
                    this.showAttributeProc('crit', '💥 CRIT!', 'player');
                }
                if (shieldRes.shieldBroken) {
                    this.spawnFloatingText(this.playerFloatingLayer, `🔮 SHIELD BROKEN!`, 'dmg-dodge');
                    const excessNote = shieldRes.excessIgnored > 0 ? ` (${_f1(shieldRes.excessIgnored)} over-damage ignored!)` : '';
                    const remNote = shieldRes.remainingShieldCount > 0 ? ` [${shieldRes.remainingShieldCount} shield left: ${_f1(shieldRes.remainingShieldHp)} HP]` : '';
                    this.addLog(
                        `🔮 <strong>Life Shield Shattered!</strong> Absorbed ${_f1(shieldRes.damageToShield)} un-negated dmg from ${this.mob.name}${excessNote}.${remNote}`,
                        'dodge'
                    );
                } else {
                    this.spawnFloatingText(this.playerFloatingLayer, `🔮 -${_fc(shieldRes.damageToShield)} Shield`, 'dmg-dodge');
                    this.addLog(
                        `🔮 <strong>Life Shield</strong> absorbed ${_f1(shieldRes.damageToShield)} un-negated dmg (${_f1(shieldRes.remainingShieldHp)} Shield left).`,
                        'dodge'
                    );
                }
                return;
            }
        }

        // 3. Player Physical Armor / Magical Armor Mitigation (including Enemy Unstoppable, Oppressive & Clever penetration!)
        const isMagicAtk = (strikeOverride ? strikeOverride.damageType : this.mob.damageType) === 'magical';
        const baseArmorVal = isMagicAtk ? this.player.totalMagicArmor : this.player.totalArmor;
        const armorK = isMagicAtk ? GAME_CONFIG.magicalArmorK : GAME_CONFIG.physicalArmorK;

        let effectiveArmorVal = baseArmorVal;
        let mobPenNote = '';
        let mobUnstopTriggered = false;
        let mobOppTriggered = false;
        let mobClvTriggered = false;
        if ((this.mob.attrUnstoppableChance || 0) > 0 && rng() < this.mob.attrUnstoppableChance) {
            effectiveArmorVal = 0;
            mobUnstopTriggered = true;
            if (s) s.mobUnstoppableProcs = (s.mobUnstoppableProcs || 0) + 1;
            this.showAttributeProc('unstoppable', '☄️ UNSTOPPABLE!', 'player');
            this.addVfx('unstoppable', 'player', 28);
            mobPenNote = ' [☄️ Unstoppable: Armor Ignored]';
            this.addLog(`☄️ <strong>${this.mob.name} Unstoppable!</strong> Completely ignored your ${isMagicAtk ? 'Magic Armor' : 'Armor'}!`, 'mob');
        } else if (!isMagicAtk && (this.mob.attrOppressivePct || 0) > 0 && baseArmorVal > 0) {
            const penPct = Math.min(0.95, this.mob.attrOppressivePct);
            effectiveArmorVal = _r1(baseArmorVal * (1 - penPct));
            mobOppTriggered = true;
            this.showAttributeProc('oppressive', `🔨 -${Math.round(penPct * 100)}% Arm`, 'player');
            this.addVfx('oppressive', 'player', 24);
            mobPenNote = ` [🔨 Oppressive -${Math.round(penPct * 100)}% Arm]`;
        } else if (isMagicAtk && (this.mob.attrCleverPct || 0) > 0 && baseArmorVal > 0) {
            const penPct = Math.min(0.95, this.mob.attrCleverPct);
            effectiveArmorVal = _r1(baseArmorVal * (1 - penPct));
            mobClvTriggered = true;
            this.showAttributeProc('clever', `✨ -${Math.round(penPct * 100)}% M.Arm`, 'player');
            this.addVfx('clever', 'player', 24);
            mobPenNote = ` [✨ Clever -${Math.round(penPct * 100)}% M.Arm]`;
        }

        const mit = ArmorSystem.mitigateDamage(rawDmg, effectiveArmorVal, armorK);
        const finalDmg = mit.finalDamage;

        if (s) {
            if (baseArmorVal > 0 && (mobUnstopTriggered || mobOppTriggered || mobClvTriggered)) {
                const withoutPenDmg = ArmorSystem.mitigateDamage(rawDmg, baseArmorVal, armorK).finalDamage;
                const extraPenDmg = Math.max(0, _r1(finalDmg - withoutPenDmg));
                if (mobUnstopTriggered) s.mobUnstoppableValueDmg = _r1((s.mobUnstoppableValueDmg || 0) + extraPenDmg);
                else if (mobOppTriggered) {
                    s.mobOppressiveHits = (s.mobOppressiveHits || 0) + 1;
                    s.mobOppressiveValueDmg = _r1((s.mobOppressiveValueDmg || 0) + extraPenDmg);
                } else if (mobClvTriggered) {
                    s.mobCleverHits = (s.mobCleverHits || 0) + 1;
                    s.mobCleverValueDmg = _r1((s.mobCleverValueDmg || 0) + extraPenDmg);
                }
            }
            s.mobHitsLanded += 1;
            if (s.mobMinHitThrough === null || finalDmg < s.mobMinHitThrough) s.mobMinHitThrough = finalDmg;
            if (finalDmg > s.mobMaxHitThrough) s.mobMaxHitThrough = finalDmg;
            if (isDoubleStrike) s.mobDoubleDmgThrough = _r1((s.mobDoubleDmgThrough || 0) + finalDmg);
            if (isEnemyCrit) {
                s.mobCritDmgThrough = _r1(s.mobCritDmgThrough + finalDmg);
            }
            if (isMagicAtk) {
                s.playerNegatedByMagicArmor = _r1(s.playerNegatedByMagicArmor + mit.totalNegated);
                s.mobMagicDmgThrough = _r1(s.mobMagicDmgThrough + finalDmg);
            } else {
                s.playerNegatedByArmor = _r1(s.playerNegatedByArmor + mit.totalNegated);
                s.mobPhysicalDmgThrough = _r1(s.mobPhysicalDmgThrough + finalDmg);
            }
            s.mobTotalDmgThrough = _r1(s.mobTotalDmgThrough + finalDmg);
        }

        // Brutal Armor / Brutal Magical Armor Reflection
        if (mit.totalNegated > 0) {
            const reflectArmorDmg = this.player.calculateBrutalArmorReflect(mit.totalNegated, isMagicAtk);
            if (reflectArmorDmg > 0) {
                const dealtReflect = this.mob.takeDamage(reflectArmorDmg);
                if (s) {
                    s.reflectProcs += 1;
                    s.brutalArmorReflectDmg = _r1(s.brutalArmorReflectDmg + dealtReflect);
                    s.playerTotalDmg = _r1(s.playerTotalDmg + dealtReflect);
                    s.playerReflectDmgDealt = _r1(s.playerReflectDmgDealt + dealtReflect);
                    if (isMagicAtk) s.playerMagicDmgDealt = _r1(s.playerMagicDmgDealt + dealtReflect);
                    else s.playerPhysicalDmgDealt = _r1(s.playerPhysicalDmgDealt + dealtReflect);
                    if (dealtReflect > s.playerMaxTotalHit) s.playerMaxTotalHit = dealtReflect;
                }
                this.spawnFloatingText(this.mobFloatingLayer, `棘 -${_fc(dealtReflect)}`, 'dmg-crit');
                this.addLog(
                    `棘 <strong>Brutal ${isMagicAtk ? 'Ward' : 'Armor'}!</strong> Reflected <span class="dmg-player">${_fc(dealtReflect)}</span> dmg back to ${this.mob.name}!`,
                    'player'
                );
                this.checkDummyBossKillThreshold();
            }
        }

        let dealtToPlayer = finalDmg;
        if (this.isDummyCombat) {
            const prevSimHp = this.simPlayerHp;
            this.simPlayerHp = Math.max(0, _r1(this.simPlayerHp - finalDmg));
            if (this.simPlayerHp === 0 && prevSimHp > 0) {
                if (s) {
                    s.simDeaths += 1;
                    if (s.firstSimDeathTick === null) {
                        s.firstSimDeathTick = this.tickCount;
                    }
                }
                this.spawnFloatingText(this.playerFloatingLayer, `💀 SIM DEATH!`, 'dmg-mob-hit');
                this.addLog(
                    `💀 <strong>Simulated Death on Tick ${this.tickCount}!</strong> Your Simulated HP dropped to 0.0 (Build lasted <strong>${this.tickCount}</strong> tick${this.tickCount === 1 ? '' : 's'}). Combat continues — click <strong>Full Heal</strong> or <strong>Reset</strong> anytime!`,
                    'mob'
                );
            }
        } else {
            dealtToPlayer = this.player.takeDamage(finalDmg);
        }

        this.updateCombatVitalsUI();
        if (typeof window !== 'undefined' && window.soundManager) window.soundManager.playHit();
        this.flashCard(this.playerCard, 'damage');
        this.addVfx(isEnemyCrit ? 'crit' : 'slash', 'player', isEnemyCrit ? 26 : 18);
        if (isEnemyCrit) {
            this.showAttributeProc('crit', '💥 CRIT!', 'player');
        }
        this.spawnFloatingText(this.playerFloatingLayer, `${isEnemyCrit ? '💥 ' : ''}-${_fc(dealtToPlayer)}`, 'dmg-mob-hit');

        const dmgKindLabel = isMagicAtk ? 'magic dmg' : 'phys dmg';
        const doublePrefix = strikeOverride ? `${strikeOverride.label} ` : (isDoubleStrike ? '⚡ ' : '');
        const critMultNote = (isEnemyCrit && (this.mob.critDamageBonus || 0) > 0)
            ? ` (+${Math.round(this.mob.critDamageBonus * 100)}% Crit Dmg)`
            : '';
        const armorNote = mit.totalNegated > 0
            ? ` (${_fc(mit.totalNegated)} negated by ${_fci(effectiveArmorVal)} ${isMagicAtk ? 'Magic Armor' : 'Armor'})`
            : ` (0.0 negated by ${_fci(effectiveArmorVal)} ${isMagicAtk ? 'Magic Armor' : 'Armor'})`;
        this.addLog(
            `${doublePrefix}💥 ${this.mob.name} ${isEnemyCrit ? '<strong>CRITS</strong>' : 'hits'} you for <span class="dmg-mob">${_fc(dealtToPlayer)}</span> ${dmgKindLabel}${critMultNote}${armorNote}${mobPenNote}.`,
            'mob'
        );

        // 4. Enemy On-Hit Attributes (Bleed, Poison, Stun)
        if ((this.isDummyCombat || this.player.isAlive()) && this.mob.isAlive()) {
            this.applyMobOnHitAttributes(rng);
        }
    }

    applyMobOnHitAttributes(rng = Math.random) {
        if (!this.mob || !this.playerCombatStatus) return;
        const s = this.combatStats;

        // 1. Enemy Bleed (50% chance per hit to apply stacking bleed)
        const cfgBleedChance = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.enemyBleedApplyChance !== undefined)
            ? GAME_CONFIG.enemyBleedApplyChance
            : 0.50;
        const mobBleedChance = (this.mob.attrBleedChanceOverride !== undefined)
            ? this.mob.attrBleedChanceOverride
            : cfgBleedChance;
        if ((this.mob.attrBleedPerHit || 0) > 0 && rng() < mobBleedChance) {
            const added = _r1(this.mob.attrBleedPerHit);
            this.playerCombatStatus.bleedStacks = (this.playerCombatStatus.bleedStacks || 0) + 1;
            this.playerCombatStatus.bleedDmgPerTick = _r1((this.playerCombatStatus.bleedDmgPerTick || 0) + added);
            if (s) s.mobBleedProcs = (s.mobBleedProcs || 0) + 1;
            this.showAttributeProc('bleed', `🩸 Bleed +${_fc(added)}/t`, 'player');
            this.addVfx('bleed', 'player', 26);
            this.addLog(
                `🩸 <strong>${this.mob.name} Bleed!</strong> You bleed for ${_fc(this.playerCombatStatus.bleedDmgPerTick)} dmg/tick (${this.playerCombatStatus.bleedStacks}×).`,
                'mob'
            );
        }

        // 2. Enemy Poison (chance to halve player's next attack by -50%)
        if ((this.mob.attrPoisonChance || 0) > 0 && rng() < this.mob.attrPoisonChance) {
            this.playerCombatStatus.poisonedNextAttack = true;
            if (s) s.mobPoisonProcs = (s.mobPoisonProcs || 0) + 1;
            this.showAttributeProc('poison', `☠️ POISON (-50%)`, 'player');
            this.addVfx('poison', 'player', 28);
            this.addLog(
                `☠️ <strong>${this.mob.name} Poison!</strong> Your next attack damage will be halved (-50%)!`,
                'mob'
            );
        }

        // 3. Enemy Stun (chance to stun player for 1 tick)
        if ((this.mob.attrStunChance || 0) > 0 && rng() < this.mob.attrStunChance) {
            this.playerCombatStatus.stunnedTicks = 1;
            if (s) s.mobStunProcs = (s.mobStunProcs || 0) + 1;
            this.showAttributeProc('stun', `💫 STUNNED!`, 'player');
            this.addVfx('stun', 'player', 28);
            this.addLog(
                `💫 <strong>${this.mob.name} Stun!</strong> You are stunned and will skip your next attack!`,
                'mob'
            );
        }

        this.updatePlayerStatusIndicators();
    }

    // =========================================================================
    // FLEE MECHANICS:
    // - Flees after the first attack (`this.tickCount >= 1`) or with ranged weapons (or from Training Dummy) are immediately successful.
    // - If the player tries to flee before the first attack (`this.tickCount === 0` and not ranged), their flee is queued.
    // - When resolved: DEX% chance roll to flee without getting hit; if failed, takes 1 hit then flees!
    // =========================================================================
    handleFlee() {
        if (!this.isCombatActive || this.fleeQueued) return false;

        if (this.isDummyCombat) {
            if (this.player && Array.isArray(this.initialDummyLifeShields)) {
                this.player.lifeShields = [...this.initialDummyLifeShields];
            }
            this.completeFleeSuccess(`🎯 Finished training against ${this.mob.name}.`);
            return true;
        }

        const hasRangedWeapon = !!(this.player && this.player.weapon && this.player.weapon.isRanged);
        if (hasRangedWeapon || this.tickCount >= 1) {
            // Immediately successful!
            this.completeFleeSuccess(`🏃 You fled from ${this.mob.name}!`);
            return true;
        }

        // Before the first attack (and melee weapon) -> Queue the flee!
        this.fleeQueued = true;
        if (this.btnFlee) {
            this.btnFlee.disabled = true;
            this.btnFlee.textContent = '🏃 Flee Queued...';
        }
        this.updateTurnStatus('🏃 Flee Queued...', 'neutral');
        this.addLog(
            `🏃 <strong>Flee Queued!</strong> Rolling <strong>${_r1(this.player.dex)}%</strong> DEX chance to escape unscathed...`,
            'info'
        );
        return false;
    }

    resolveQueuedFlee(rng = Math.random) {
        if (!this.isCombatActive) return { escaped: false, tookHit: false };
        this.fleeQueued = false;
        const dexChance = Math.max(0, Math.min(1.0, (this.player.dex || 0) * 0.01));
        const roll = rng();

        if (roll < dexChance) {
            // Successful DEX% roll: flees without getting hit!
            this.completeFleeSuccess(
                `💨 <strong>Agile Escape (${_r1(this.player.dex)}% DEX)!</strong> You fled from ${this.mob.name} without getting hit!`
            );
            return { escaped: true, tookHit: false };
        }

        // Failed DEX% roll: takes damage from one hit, then flees (if alive)!
        this.addLog(
            `⚠️ <strong>Escape Roll Failed (${_r1(this.player.dex)}% DEX)!</strong> ${this.mob.name} lands one hit as you flee!`,
            'mob'
        );
        this.executeMobAttack(rng);
        this.updateCombatVitalsUI();

        if (!this.player.isAlive()) {
            this.handlePlayerDeath();
            return { escaped: false, tookHit: true, died: true };
        }

        this.completeFleeSuccess(`🏃 You took one hit and fled from ${this.mob.name}!`);
        return { escaped: true, tookHit: true, died: false };
    }

    commitFightToDptTracker() {
        if (this.isDummyCombat || !this.player || !this.combatStats || this.combatStats.dptRecorded) return;
        const ticks = Math.max(0, Math.floor(this.combatStats.ticks || 0));
        if (ticks <= 0) return;
        this.combatStats.dptRecorded = true;
        if (typeof this.player.recordCombatDpt === 'function') {
            this.player.recordCombatDpt(this.combatStats.playerTotalDmg || 0, ticks, true);
        }
    }

    completeFleeSuccess(logMsg) {
        this.clearCombatTimers();
        this.isCombatActive = false;
        this.combatFinished = true;
        this.fleeQueued = false;
        this.commitFightToDptTracker();
        this.addLog(logMsg, 'neutral');
        this.updateTurnStatus('🏃 Escaped', 'neutral');
        this.animateFighter('player', 'leave');
        if (this.btnFlee) this.btnFlee.disabled = true;

        if (this.callbacks.onPlayerFlee) {
            this.callbacks.onPlayerFlee(this.mob);
        }

        if (typeof document !== 'undefined' && typeof setTimeout !== 'undefined') {
            setTimeout(() => {
                this.closeCombat(null);
            }, 350);
        } else {
            this.closeCombat(null);
        }
    }

    handleMobDeath() {
        this.clearCombatTimers();
        this.animateFighter('mob', 'death');
        if (typeof window !== 'undefined' && window.soundManager) window.soundManager.playDefeat();
        this.isCombatActive = false;
        this.combatFinished = true;
        this.fleeQueued = false;
        this.commitFightToDptTracker();
        this.updateTurnStatus('🎉 Victory!', 'committed');

        const ench = this.player.getEnchantmentBonuses();
        const rawGold = this.mob.rollGold();
        const goldReward = Math.max(1, Math.round(rawGold * (1 + ench.goldBonus) * this.player.chaGoldLootMultiplier));
        this.player.gold += goldReward;

        const baseExp = this.mob.exp;
        const bossBiome = this.mob.bossBiome || this.mob.biome || 'Plains';
        const expResult = (this.mob.isBoss && typeof this.player.gainBossLevelUp === 'function')
            ? this.player.gainBossLevelUp(bossBiome)
            : this.player.gainExp(baseExp);
        const effExp = _r1(expResult.effectiveExp);

        if (typeof window !== 'undefined' && window.soundManager) {
            if (this.mob.isBoss) {
                window.soundManager.playVictory();
            } else {
                window.soundManager.playBuy();
            }
        }

        this.addLog(
            `🎉 <strong>${this.mob.name}</strong> defeated! <span class="gold-val">+${_fci(goldReward)} Gold</span>, <strong>+${_fc(effExp)} EXP</strong>.`,
            'victory'
        );

        // Special Enemy Rewards:
        if (this.mob.id === 'pixie') {
            const pixieRes = typeof this.player.applyPixieBlessing === 'function'
                ? this.player.applyPixieBlessing()
                : { grantedPotion: false, healed: this.player.fullHeal(), shieldCount: 0, totalShield: 0 };
            expResult.pixieBlessing = pixieRes;
            if (pixieRes.grantedPotion) {
                this.addLog(
                    `🧚 <strong>Pixie's Blessing!</strong> Already at full HP${pixieRes.totalShield > 0 ? ' &amp; Life Shield' : ''} — granted <strong>+1 ${pixieRes.potionName}</strong>!`,
                    'heal'
                );
            } else {
                const shieldMsg = pixieRes.shieldCount > 0
                    ? ` &amp; granted <strong>+${_f1(pixieRes.totalShield)} Life Shield</strong>${pixieRes.shieldCount > 1 ? ` (${pixieRes.shieldCount} layers)` : ''}`
                    : '';
                this.addLog(
                    `🧚 <strong>Pixie's Blessing!</strong> Restored full HP${shieldMsg}!`,
                    'heal'
                );
            }
        }

        if (this.mob.id === 'elemental' && this.mob.elementType) {
            const prev = this.player.imbuedElement;
            this.player.imbuedElement = this.mob.elementType;
            const elemInfo = ELEMENTAL_IMBUE_TYPES[this.mob.elementType];
            this.addLog(
                `${elemInfo.icon} <strong>Elemental Imbuement: ${elemInfo.name}!</strong> ${prev ? `(Replaced ${prev}) ` : ''}${elemInfo.desc}`,
                'heal'
            );
        }

        if (this.mob.id === 'djinn' && this.player.djinnWishesGranted < 3) {
            this.player.djinnWishesGranted += 1;
            if (this.callbacks.onDjinnDefeated) {
                this.callbacks.onDjinnDefeated(this.mob);
            }
        }

        if (this.mob.id === 'titan') {
            if (this.callbacks.onTitanDefeated) {
                this.callbacks.onTitanDefeated(this.mob);
            }
        }

        if (expResult.levelsGained > 0) {
            if (typeof window !== 'undefined' && window.soundManager) window.soundManager.playQuestFanfare();
            const ptsGained = expResult.statPointsGained || expResult.levelsGained;
            const wizNote = expResult.wizBonusStatPointsGained > 0 ? ` [incl. +${expResult.wizBonusStatPointsGained} from WIZ]` : '';
            this.addLog(
                `🌟 <strong>LEVEL UP!</strong> Reached <strong>Lv. ${expResult.newLevel}</strong> (+${ptsGained} Stat Pt${ptsGained > 1 ? 's' : ''}${wizNote})!`,
                'heal'
            );
        }

        if (expResult.bonusStatsGranted > 0) {
            this.addLog(
                `🏆 <strong>Boss Slain Bonus!</strong> Granted <strong>+${expResult.bonusStatsGranted} Free Bonus Stat Pt${expResult.bonusStatsGranted > 1 ? 's' : ''}</strong>!`,
                'heal'
            );
        }

        if (this.mob.isBoss) {
            this.addLog(
                `⛩️ <strong>Evil is purged from the world. The remaining shrines grow stronger.</strong>`,
                'heal'
            );
            if (typeof EquipmentFactory !== 'undefined' && typeof EquipmentFactory.getBossShopUnlockMessage === 'function') {
                this.addLog(
                    `🔓 <strong>${EquipmentFactory.getBossShopUnlockMessage(bossBiome)}</strong>`,
                    'victory'
                );
            }
        }

        if (expResult.equipmentLevelUps && expResult.equipmentLevelUps.length > 0) {
            for (const eqUp of expResult.equipmentLevelUps) {
                const upDesc = eqUp.upgrades.map(u => u.label).join(', ');
                this.addLog(
                    `⚒️ <strong>${eqUp.item.name}</strong> leveled up to <strong>Lv. ${eqUp.newLevel}</strong> (${upDesc})!`,
                    'heal'
                );
            }
        }

        if (this.callbacks.onMobSlain) {
            this.callbacks.onMobSlain(this.mob, goldReward, effExp, expResult);
        }

        if (this.mob.isBoss) {
            if (this.callbacks.onBossDefeated) {
                this.callbacks.onBossDefeated(this.mob);
            }
        }

        if (this.btnFlee) this.btnFlee.style.display = 'none';
        this.updateCombatVitalsUI();

        const killedMob = this.mob;
        if (this.btnFinish) {
            this.btnFinish.innerHTML = (expResult.levelsGained > 0 || expResult.bonusStatsGranted > 0 || this.player.unspentStatPoints > 0)
                ? `🌟 Spend Stat Points (${this.player.unspentStatPoints}) [E]`
                : `Continue (+${_fci(goldReward)}g, +${_fc(effExp)} EXP) [E]`;
            this.btnFinish.style.display = 'inline-block';
            this.btnFinish.onclick = () => this.closeCombat(killedMob);
        }
    }

    handlePlayerDeath() {
        this.clearCombatTimers();
        this.animateFighter('player', 'death');
        this.isCombatActive = false;
        this.fleeQueued = false;
        if (this.player) {
            this.player.currentHp = 0;
        }
        this.updateCombatVitalsUI();
        this.updateTurnStatus('☠️ Defeated', 'danger');

        if (typeof window !== 'undefined' && window.soundManager) window.soundManager.playGameOver();
        this.addLog(`☠️ Slain by ${this.mob.name} (HP dropped to 0.0)...`, 'mob');
        if (this.btnFlee) this.btnFlee.disabled = true;

        const killer = this.mob;
        if (typeof setTimeout !== 'undefined') {
            setTimeout(() => {
                this.closeCombat(null);
                if (this.callbacks.onPlayerDeath) {
                    this.callbacks.onPlayerDeath(killer);
                }
            }, 900);
        } else {
            this.closeCombat(null);
            if (this.callbacks.onPlayerDeath) {
                this.callbacks.onPlayerDeath(killer);
            }
        }
    }

    computeFloatingTextPlacement(activeItems = [], estW = 72, now = Date.now()) {
        const maxAbsX = Math.max(24, Math.round(196 - estW * 0.5));
        const clampX = (x) => Math.max(-maxAbsX, Math.min(maxAbsX, Math.round(x)));
        const clampY = (y) => Math.max(-30, Math.min(28, Math.round(y)));

        // Focus collision avoidance on currently legible popups (already-fading popups >520ms old are near-invisible)
        const visible = activeItems.filter(it => (now - (it.spawnAt || now)) < 520);
        if (visible.length === 0) {
            return {
                x: clampX((Math.random() - 0.5) * 44),
                y: clampY((Math.random() - 0.5) * 8)
            };
        }

        const xAnchors = [-156, -120, -84, -48, -12, 12, 48, 84, 120, 156];
        const yTiers = [0, -24, 24];
        const candidates = [];

        for (const ax of xAnchors) {
            if (Math.abs(ax) > maxAbsX + 12) continue;
            for (const ay of yTiers) {
                const cx = clampX(ax + (Math.random() - 0.5) * 14);
                const cy = clampY(ay + (Math.random() - 0.5) * 4);

                let minRectClear = Infinity;
                let minNx = Infinity;
                for (const sib of visible) {
                    const age = Math.max(0, now - (sib.spawnAt || now));
                    const sibCurY = (sib.y || 0) - Math.min(1, age / 900) * 38;
                    const reqX = Math.max(62, ((estW + (sib.estW || 78)) * 0.5) + 14);
                    const nx = Math.abs(cx - (sib.x || 0)) / reqX;
                    const ny = Math.abs(cy - sibCurY) / 22;
                    const rectClear = Math.max(nx, ny);
                    if (rectClear < minRectClear) minRectClear = rectClear;
                    if (nx < minNx) minNx = nx;
                }

                candidates.push({
                    x: cx,
                    y: cy,
                    minRectClear,
                    minNx,
                    // Score prioritizes horizontal left-to-right spread first, with gentle center-Y balance
                    horizScore: Math.min(1.5, minNx) + (ay === 0 ? 0.14 : 0)
                });
            }
        }

        // Strict tiering: if ANY collision-free spot exists (minRectClear >= 1.0), never pick an overlapping one!
        const clearPool = candidates.filter(c => c.minRectClear >= 1.0);
        let pool;
        if (clearPool.length > 0) {
            let bestH = -Infinity;
            for (const c of clearPool) {
                if (c.horizScore > bestH) bestH = c.horizScore;
            }
            // Pick semi-randomly among the most horizontally-spread collision-free spots
            pool = clearPool.filter(c => c.horizScore >= bestH - 0.28);
        } else {
            let bestClear = -Infinity;
            for (const c of candidates) {
                if (c.minRectClear > bestClear) bestClear = c.minRectClear;
            }
            pool = candidates.filter(c => c.minRectClear >= bestClear - 0.12);
        }

        const chosen = pool.length > 0
            ? pool[Math.floor(Math.random() * pool.length)]
            : { x: clampX((Math.random() - 0.5) * 2 * maxAbsX), y: 0 };
        return { x: chosen.x, y: chosen.y };
    }

    spawnFloatingText(container, text, type = 'dmg-normal') {
        if (!container || typeof document === 'undefined') return;
        const now = Date.now();
        const charPx = type === 'dmg-crit' ? 10.2 : 9.2;
        const estW = Math.max(58, Math.min(164, Math.round(String(text || '').length * charPx + 18)));
        const activeItems = [];
        for (let i = 0; i < container.children.length; i++) {
            const child = container.children[i];
            activeItems.push({
                x: parseFloat(child.dataset.fx) || 0,
                y: parseFloat(child.dataset.fy) || 0,
                estW: parseFloat(child.dataset.estW) || 78,
                spawnAt: parseFloat(child.dataset.spawnAt) || now
            });
        }
        const pos = this.computeFloatingTextPlacement(activeItems, estW, now);

        const el = document.createElement('div');
        el.className = `floating-text ${type}`;
        el.textContent = text;
        el.dataset.fx = String(pos.x);
        el.dataset.fy = String(pos.y);
        el.dataset.estW = String(estW);
        el.dataset.spawnAt = String(now);
        el.style.setProperty('--fx', `${pos.x}px`);
        el.style.setProperty('--fy', `${pos.y}px`);
        container.appendChild(el);
        setTimeout(() => {
            if (el.parentNode) el.parentNode.removeChild(el);
        }, 900);
    }

    showAttributeProc(attrKey, label, targetSide = 'mob') {
        if (typeof document === 'undefined') return;
        const bar = targetSide === 'player'
            ? (this.playerAttrProcBar || this.attrProcBar)
            : (this.mobAttrProcBar || this.attrProcBar);
        if (!bar) return;
        // Deduplicate by attrKey on the same fighter so back-to-back ticks refresh the pill instead of crowding with duplicates
        const existing = bar.querySelector(`.proc-${attrKey}`);
        if (existing && existing.parentNode) {
            existing.parentNode.removeChild(existing);
        }
        const pill = document.createElement('span');
        pill.className = `attr-proc-pill proc-${attrKey}`;
        pill.textContent = label;
        bar.appendChild(pill);
        while (bar.children.length > 4) {
            bar.removeChild(bar.firstChild);
        }
        setTimeout(() => {
            if (pill.parentNode) pill.parentNode.removeChild(pill);
        }, 1650);
    }

    updateMobStatusIndicators() {
        const m = this.mob;
        const p = this.player;
        const isChilled = Boolean(p && p.imbuedElement === 'Ice');
        if (this.mobCard) {
            this.mobCard.classList.toggle('is-stunned', !!(m && m.stunnedTicks > 0));
            this.mobCard.classList.toggle('is-poisoned', !!(m && (m.poisonedCurrentAttack || m.poisonRounds > 0)));
            this.mobCard.classList.toggle('is-bleeding', !!(m && m.bleedStacks > 0 && m.bleedDmgPerTick > 0));
            this.mobCard.classList.toggle('is-chilled', !!(m && isChilled));
        }
        if (!this.mobStatusTray) return;
        if (!m) {
            this.mobStatusTray.innerHTML = '';
            return;
        }
        const pills = [];
        if (m.stunnedTicks > 0) {
            pills.push(`<span class="status-pill status-stun" title="Stunned: enemy will skip its next attack">💫 STUNNED (${m.stunnedTicks}t)</span>`);
        }
        if (m.bleedStacks > 0 && m.bleedDmgPerTick > 0) {
            pills.push(`<span class="status-pill status-bleed" title="Active stacking Bleed DoT (${_f1(m.bleedDmgPerTick)}/t)">🩸 Bleed ${m.bleedStacks}× (${_fc(m.bleedDmgPerTick)}/t)</span>`);
        }
        if (m.poisonedCurrentAttack || m.poisonRounds > 0) {
            pills.push(`<span class="status-pill status-poison" title="Poisoned: next enemy attack deals -50% damage">☠️ Poisoned (-50% Atk)</span>`);
        }
        if (isChilled) {
            pills.push(`<span class="status-pill status-chill" title="Ice Imbue: enemy attacks deal -15% damage">❄️ Chilled (-15%)</span>`);
        }
        this.mobStatusTray.innerHTML = pills.join('');
    }

    updatePlayerStatusIndicators() {
        const st = this.playerCombatStatus || {};
        if (this.playerCard) {
            this.playerCard.classList.toggle('is-stunned', !!(st.stunnedTicks > 0));
            this.playerCard.classList.toggle('is-poisoned', !!st.poisonedNextAttack);
            this.playerCard.classList.toggle('is-bleeding', !!(st.bleedStacks > 0 && st.bleedDmgPerTick > 0));
            this.playerCard.classList.toggle('is-chilled', !!st.chilled);
        }
        if (!this.playerStatusTray) return;
        const pills = [];
        if (st.stunnedTicks > 0) {
            pills.push(`<span class="status-pill status-stun" title="Stunned: you will skip your next attack">💫 STUNNED (${st.stunnedTicks}t)</span>`);
        }
        if (st.bleedStacks > 0 && st.bleedDmgPerTick > 0) {
            pills.push(`<span class="status-pill status-bleed" title="Active stacking Bleed DoT on you (${_f1(st.bleedDmgPerTick)}/t)">🩸 Bleed ${st.bleedStacks}× (${_fc(st.bleedDmgPerTick)}/t)</span>`);
        }
        if (st.poisonedNextAttack) {
            pills.push(`<span class="status-pill status-poison" title="Poisoned: your next attack deals -50% damage">☠️ Poisoned (-50% Atk)</span>`);
        }
        if (st.chilled) {
            pills.push(`<span class="status-pill status-chill" title="Chilled: your attacks deal -15% damage">❄️ Chilled (-15%)</span>`);
        }
        this.playerStatusTray.innerHTML = pills.join('');
    }

    flashCard(cardEl, type) {
        if (!cardEl) return;
        const cls = type === 'heal' ? 'flash-heal' : 'flash-damage';
        if (cardEl._flashTimeout) {
            clearTimeout(cardEl._flashTimeout);
            cardEl._flashTimeout = null;
        }
        cardEl.classList.remove('flash-damage', 'flash-heal');
        void cardEl.offsetWidth;
        cardEl.classList.add(cls);
        cardEl._flashTimeout = setTimeout(() => {
            cardEl.classList.remove('flash-damage', 'flash-heal');
            cardEl._flashTimeout = null;
        }, 340);
    }

    updateTurnStatus(text, statusType = 'neutral') {
        if (!this.turnStatusEl) return;
        this.turnStatusEl.textContent = text;
        this.turnStatusEl.className = 'combat-turn-status';
        if (statusType === 'ready') this.turnStatusEl.classList.add('status-ready');
        else if (statusType === 'committed') this.turnStatusEl.classList.add('status-committed');
        else if (statusType === 'danger') this.turnStatusEl.classList.add('status-danger');
    }

    _updateBar(barEl, textEl, current, max, unit) {
        const pct = Math.max(0, Math.min(100, (current / Math.max(1, max)) * 100));
        if (barEl) barEl.style.width = `${pct}%`;
        if (textEl) {
            textEl.textContent = `${_fc(current)} / ${_fc(max)} ${unit}`;
            textEl.title = `${_f1(current)} / ${_f1(max)} ${unit}`;
        }
    }

    getComputedTelemetrySummary() {
        const p = this.player;
        const m = this.mob;
        const s = this.combatStats || this.createInitialCombatStats();
        const ticks = Math.max(0, s.ticks || 0);
        const effTicks = Math.max(1, ticks);
        const pctOf = (part, whole) => (whole > 0 ? _r1((part / whole) * 100) : 0);

        const dpt = _r1(s.playerTotalDmg / effTicks);
        const takenPerTick = _r1(s.mobTotalDmgThrough / effTicks);
        const avgHitDmg = s.playerHits > 0 ? _r1(s.playerDirectStrikeDmg / s.playerHits) : 0;
        const avgAllInPerHit = s.playerHits > 0 ? _r1(s.playerTotalDmg / s.playerHits) : 0;
        const avgAttackDmg = s.playerAttacks > 0 ? _r1(s.playerDirectStrikeDmg / s.playerAttacks) : 0;
        const avgRawRoll = s.playerRawRollCount > 0 ? _r1(s.playerRawRollSum / s.playerRawRollCount) : 0;
        const nonCritRolls = Math.max(0, (s.playerRawRollCount || 0) - (s.playerCrits || 0));
        const avgNonCritRawRoll = nonCritRolls > 0 ? _r1((s.playerNonCritRawSum || 0) / nonCritRolls) : 0;

        const avgCritDmg = s.playerCrits > 0 ? _r1(s.playerCritDmg / s.playerCrits) : 0;
        const avgNonCritDmg = s.playerNonCritHits > 0 ? _r1(s.playerNonCritDmg / s.playerNonCritHits) : 0;
        const obsCritRatePct = pctOf(s.playerCrits, s.playerAttacks);
        const buildCritChancePct = p ? _r1((p.critChance || 0) * 100) : 0;
        const buildCritMultPct = p ? Math.round((p.critDamageMultiplier || 1) * 100) : 100;

        const avgRangedDmg = s.rangedAttacks > 0 ? _r1(s.rangedTotalDmg / s.rangedAttacks) : 0;
        const avgMeleeDmg = s.meleeAttacks > 0 ? _r1(s.meleeTotalDmg / s.meleeAttacks) : 0;
        const avgDoubleDmg = s.doubleProcs > 0 ? _r1(s.doubleTotalDmg / s.doubleProcs) : 0;
        const obsDoubleRatePct = pctOf(s.doubleProcs, s.playerDoubleEligible);
        const avgOffHandDmg = s.offHandAttacks > 0 ? _r1(s.offHandTotalDmg / s.offHandAttacks) : 0;

        const avgBleedDmg = s.bleedTicks > 0 ? _r1(s.bleedTotalDmg / s.bleedTicks) : 0;
        const currentBleedStacks = m ? (m.bleedStacks || 0) : 0;
        const currentBleedDpt = m ? _r1(m.bleedDmgPerTick || 0) : 0;

        const obsStunRatePct = pctOf(s.stunProcs, s.playerStunEligibleHits);
        const obsPoisonRatePct = pctOf(s.poisonProcs, s.playerPoisonEligibleHits);
        const obsUnstoppableRatePct = pctOf(s.unstoppableProcs, s.playerUnstoppableEligibleHits);

        const avgPoisonDmg = s.poisonTicks > 0 ? _r1(s.poisonTotalDmg / s.poisonTicks) : 0;
        const currentPoisonRounds = m ? (m.poisonRounds || 0) : 0;
        const currentPoisonDpt = m ? _r1(m.poisonDmgPerTick || 0) : 0;
        const poisonAtkReductionPct = m ? Math.round((m.poisonAtkDecreasePct || 0) * 100) : 0;

        const totalSlowControlPrevented = _r1(s.poisonEnemyDmgPrevented + s.stunEnemyDmgPrevented + s.iceChillDmgPrevented);
        const avgReflectDmg = s.reflectProcs > 0 ? _r1(s.playerReflectDmgDealt / s.reflectProcs) : 0;
        const totalCombatHealed = _r1(s.lifeStealHealed + s.earthRegenHealed);

        const avgPlayerDodge = s.playerDodges > 0 ? _r1(s.playerDodgedDmg / s.playerDodges) : 0;
        const obsPlayerDodgePct = pctOf(s.playerDodges, s.mobAttacks);
        const avgPlayerBlock = s.playerBlocks > 0 ? _r1(s.playerBlockedDmg / s.playerBlocks) : 0;
        const obsPlayerBlockPct = pctOf(s.playerBlocks, s.mobBlockableAttacks);

        const enemyTotalNeg = _r1(s.enemyNegatedByArmor + s.enemyNegatedByMagicArmor + s.enemyBlockedDmg + s.enemyDodgedDmg);
        const enemyMitigatedPct = pctOf(enemyTotalNeg, s.playerRawDmgRolled);
        const playerDirectNeg = _r1(
            s.playerNegatedByArmor +
            s.playerNegatedByMagicArmor +
            s.playerBlockedDmg +
            s.playerDodgedDmg +
            s.playerLifeShieldAbsorbed +
            s.playerLifeShieldOverdmgIgnored
        );
        const playerTotalNeg = _r1(playerDirectNeg + totalSlowControlPrevented);
        const playerMitigatedPct = pctOf(playerTotalNeg, s.mobRawDmgRolled + totalSlowControlPrevented);

        // Damage share percentages (mutually exclusive buckets summing cleanly to 100%!)
        const totDmg = s.playerTotalDmg || 0;
        const nonCritSharePct = pctOf(s.playerNonCritDmg, totDmg);
        const critSharePct = pctOf(s.playerCritDmg, totDmg);
        const weaponDirectSharePct = pctOf(s.playerDirectStrikeDmg, totDmg);
        const bleedSharePct = pctOf(s.bleedTotalDmg, totDmg);
        const reflectSharePct = pctOf(s.playerReflectDmgDealt, totDmg);
        const lightningSharePct = pctOf(s.lightningArcDmg, totDmg);

        const avgMobHitThrough = s.mobHitsLanded > 0 ? _r1(s.mobTotalDmgThrough / s.mobHitsLanded) : 0;
        const avgMobCritThrough = s.mobCrits > 0 ? _r1(s.mobCritDmgThrough / s.mobCrits) : 0;
        const obsMobCritPct = pctOf(s.mobCrits, s.mobAttacks);

        return {
            ticks,
            dpt,
            takenPerTick,
            avgHitDmg,
            avgAllInPerHit,
            avgAttackDmg,
            avgRawRoll,
            avgNonCritRawRoll,
            avgCritDmg,
            avgNonCritDmg,
            obsCritRatePct,
            buildCritChancePct,
            buildCritMultPct,
            avgRangedDmg,
            avgMeleeDmg,
            avgDoubleDmg,
            obsDoubleRatePct,
            avgOffHandDmg,
            avgBleedDmg,
            currentBleedStacks,
            currentBleedDpt,
            obsStunRatePct,
            obsPoisonRatePct,
            obsUnstoppableRatePct,
            avgPoisonDmg,
            currentPoisonRounds,
            currentPoisonDpt,
            poisonAtkReductionPct,
            totalSlowControlPrevented,
            avgReflectDmg,
            totalCombatHealed,
            avgPlayerDodge,
            obsPlayerDodgePct,
            avgPlayerBlock,
            obsPlayerBlockPct,
            enemyTotalNeg,
            enemyMitigatedPct,
            playerDirectNeg,
            playerTotalNeg,
            playerMitigatedPct,
            nonCritSharePct,
            critSharePct,
            weaponDirectSharePct,
            bleedSharePct,
            reflectSharePct,
            lightningSharePct,
            avgMobHitThrough,
            avgMobCritThrough,
            obsMobCritPct
        };
    }

    buildTelemetryHtml() {
        const p = this.player;
        const m = this.mob;
        const s = this.combatStats || this.createInitialCombatStats();
        if (!p || !m) return '';

        const c = this.getComputedTelemetrySummary();
        const ticks = c.ticks;
        const pctOf = (part, whole) => (whole > 0 ? _r1((part / whole) * 100) : 0);

        const mainW = p.weapon;
        const ohW = p.offHandWeapon;
        const shield = p.equippedShield;

        // Inspect player's actual equipped gear & imbue capabilities so ONLY relevant stats appear!
        const hasBonusOnGear = (key) => {
            if (Player.getItemBonusLevel(mainW, key) > 0) return true;
            if (ohW && Player.getItemBonusLevel(ohW, key) > 0) return true;
            if (shield && Player.getItemBonusLevel(shield, key) > 0) return true;
            return false;
        };
        const maxBonusLvl = (key) => Math.max(
            Player.getItemBonusLevel(mainW, key),
            ohW ? Player.getItemBonusLevel(ohW, key) : 0,
            shield ? Player.getItemBonusLevel(shield, key) : 0
        );
        const hasBrutalDefense = Boolean(
            (shield && shield.enhancements && shield.enhancements.includes('brutal')) ||
            (p.equipment && Object.values(p.equipment).some(it => it && it.slot !== 'mainHand' && it.enhancements && it.enhancements.includes('brutal')))
        );

        const dealsPhysical = Boolean((mainW && mainW.damageType !== 'magical') || (ohW && ohW.damageType !== 'magical') || s.playerPhysicalDmgDealt > 0);
        const dealsMagic = Boolean((mainW && mainW.damageType === 'magical') || (ohW && ohW.damageType === 'magical') || s.playerMagicDmgDealt > 0);

        const oppLvl = Math.max(
            typeof p.getAttackBonusLevel === 'function' ? p.getAttackBonusLevel(mainW, 'oppressive') : Player.getItemBonusLevel(mainW, 'oppressive'),
            ohW ? (typeof p.getAttackBonusLevel === 'function' ? p.getAttackBonusLevel(ohW, 'oppressive') : Player.getItemBonusLevel(ohW, 'oppressive')) : 0
        );
        const clvLvl = Math.max(
            typeof p.getAttackBonusLevel === 'function' ? p.getAttackBonusLevel(mainW, 'clever') : Player.getItemBonusLevel(mainW, 'clever'),
            ohW ? (typeof p.getAttackBonusLevel === 'function' ? p.getAttackBonusLevel(ohW, 'clever') : Player.getItemBonusLevel(ohW, 'clever')) : 0
        );
        const oppIgnoredPct = _r1(ArmorSystem.getArmorIgnorePctForBonusLevel(oppLvl) * 100);
        const clvIgnoredPct = _r1(ArmorSystem.getArmorIgnorePctForBonusLevel(clvLvl) * 100);

        const hasRanged = Boolean((mainW && (mainW.isRanged || mainW.hasMagicRangedShot)) || (ohW && (ohW.isRanged || ohW.hasMagicRangedShot)) || s.rangedAttacks > 0);
        const hasOffHand = Boolean(ohW || s.offHandAttacks > 0);
        const hasDouble = Boolean(hasBonusOnGear('double') || s.doubleProcs > 0);
        const hasBleed = Boolean(hasBonusOnGear('bleed') || s.bleedProcs > 0 || s.bleedTotalDmg > 0);
        const hasPoison = Boolean(hasBonusOnGear('poison') || s.poisonProcs > 0);
        const hasStun = Boolean(hasBonusOnGear('stun') || s.stunProcs > 0);
        const hasUnstoppable = Boolean(hasBonusOnGear('unstoppable') || s.unstoppableProcs > 0);
        const hasOppressive = Boolean((dealsPhysical && oppLvl > 0) || s.oppressiveValueDmg > 0);
        const hasClever = Boolean((dealsMagic && clvLvl > 0) || s.cleverValueDmg > 0);
        const hasReflect = Boolean(hasBrutalDefense || s.reflectProcs > 0);
        const hasFire = Boolean(p.imbuedElement === 'Fire' || s.fireBurnBonusDmg > 0);
        const hasLightning = Boolean(p.imbuedElement === 'Lightning' || s.lightningArcProcs > 0);
        const hasIce = Boolean(p.imbuedElement === 'Ice' || s.iceChillProcs > 0);
        const hasSustain = Boolean(p.imbuedElement === 'Earth' || c.totalCombatHealed > 0);
        const hasDodge = Boolean((p.dodgeChance || 0) > 0 || s.playerDodges > 0);
        const hasShield = Boolean(shield || s.playerBlocks > 0);
        const hasLifeShield = Boolean(s.playerStartedWithLifeShields || (p.lifeShieldCount || 0) > 0 || s.playerLifeShieldHits > 0);

        // Armor reduction helpers
        const pPhysFlat = ArmorSystem.getFlatNegation(p.totalArmor);
        const pPhysPct = ((1 - ArmorSystem.getDamageMultiplierAfterFlat(p.totalArmor, GAME_CONFIG.physicalArmorK)) * 100).toFixed(1);
        const pMagFlat = ArmorSystem.getFlatNegation(p.totalMagicArmor);
        const pMagPct = ((1 - ArmorSystem.getDamageMultiplierAfterFlat(p.totalMagicArmor, GAME_CONFIG.magicalArmorK)) * 100).toFixed(1);

        const mobPhysK = typeof ArmorSystem.getEnemyArmorK === 'function' ? ArmorSystem.getEnemyArmorK(m.biome || 'Plains', false) : GAME_CONFIG.physicalArmorK;
        const mobMagK = typeof ArmorSystem.getEnemyArmorK === 'function' ? ArmorSystem.getEnemyArmorK(m.biome || 'Plains', true) : GAME_CONFIG.magicalArmorK;
        const mPhysFlat = ArmorSystem.getFlatNegation(m.armor || 0);
        const mPhysPct = ((1 - ArmorSystem.getDamageMultiplierAfterFlat(m.armor || 0, mobPhysK)) * 100).toFixed(1);
        const mMagFlat = ArmorSystem.getFlatNegation(m.magicArmor || 0);
        const mMagPct = ((1 - ArmorSystem.getDamageMultiplierAfterFlat(m.magicArmor || 0, mobMagK)) * 100).toFixed(1);

        const mobIsMagic = m.damageType === 'magical';
        const mobAlsoDealsPhys = !mobIsMagic || (m.isForsakenHero && m.hasOffHandWeapon && m.offHandDamageType !== 'magical') || s.mobPhysicalDmgThrough > 0 || s.playerNegatedByArmor > 0;
        const mobAlsoDealsMagic = mobIsMagic || (m.isForsakenHero && m.hasOffHandWeapon && m.offHandDamageType === 'magical') || s.mobMagicDmgThrough > 0 || s.playerNegatedByMagicArmor > 0;

        // =====================================================================
        // LEFT COLUMN: YOUR BUILD & OFFENSE (Core Rolls + Crits + ONLY Active Attributes)
        // =====================================================================
        const shareChips = [];
        if (s.playerTotalDmg > 0) {
            shareChips.push(`<span class="telem-share-chip chip-wep" title="Direct non-crit weapon strikes: ${_f1(s.playerNonCritDmg)}">⚔️ Weapon ${c.nonCritSharePct}%</span>`);
            if (s.playerCrits > 0 || c.buildCritChancePct > 0) {
                shareChips.push(`<span class="telem-share-chip chip-crit" title="Critical strike damage: ${_f1(s.playerCritDmg)}">💥 Crits ${c.critSharePct}%</span>`);
            }
            if (hasBleed) {
                shareChips.push(`<span class="telem-share-chip chip-bleed" title="Bleed DoT damage: ${_f1(s.bleedTotalDmg)}">🩸 Bleed ${c.bleedSharePct}%</span>`);
            }
            if (hasReflect && s.playerReflectDmgDealt > 0) {
                shareChips.push(`<span class="telem-share-chip chip-reflect" title="Brutal Reflect damage: ${_f1(s.playerReflectDmgDealt)}">棘 Reflect ${c.reflectSharePct}%</span>`);
            }
            if (hasLightning && s.lightningArcDmg > 0) {
                shareChips.push(`<span class="telem-share-chip chip-elec" title="Lightning Arc damage: ${_f1(s.lightningArcDmg)}">⚡ Arc ${c.lightningSharePct}%</span>`);
            }
        }
        const shareStripHtml = shareChips.length > 0
            ? `<div class="telem-share-strip">${shareChips.join('')}</div>`
            : '';

        const lowRollStr = s.playerNonCritMinRaw !== null ? _fc(s.playerNonCritMinRaw) : (s.playerMinRawRoll !== null ? _fc(s.playerMinRawRoll) : '—');
        const highRollStr = s.playerNonCritMaxRaw > 0 ? _fc(s.playerNonCritMaxRaw) : (s.playerMaxRawRoll > 0 ? _fc(s.playerMaxRawRoll) : '—');
        const avgRollStr = s.playerNonCritRawSum > 0 ? _fc(c.avgNonCritRawRoll) : (s.playerRawRollCount > 0 ? _fc(c.avgRawRoll) : '—');
        const lowHitStr = s.playerMinDealtHit !== null ? _fc(s.playerMinDealtHit) : '—';
        const bestAllInStr = _fc(Math.max(s.playerMaxTotalHit || 0, s.playerMaxHit || 0));

        // Enemy mitigation parts (ONLY list defenses this enemy actually uses!)
        const foeDefParts = [];
        if (dealsPhysical && ((m.armor || 0) > 0 || s.enemyNegatedByArmor > 0)) {
            foeDefParts.push(`🛡️${_fci(m.armor || 0)} (-${_fc(s.enemyNegatedByArmor)})`);
        }
        if (dealsMagic && ((m.magicArmor || 0) > 0 || s.enemyNegatedByMagicArmor > 0)) {
            foeDefParts.push(`🔮${_fci(m.magicArmor || 0)} (-${_fc(s.enemyNegatedByMagicArmor)})`);
        }
        if ((m.dodgeChance || 0) > 0 || s.enemyDodges > 0) {
            foeDefParts.push(`💨${s.enemyDodges}× (-${_fc(s.enemyDodgedDmg)})`);
        }
        if ((m.blockChance || 0) > 0 || s.enemyBlocks > 0) {
            foeDefParts.push(`🧱${s.enemyBlocks}× (-${_fc(s.enemyBlockedDmg)})`);
        }
        const foeDefDetail = foeDefParts.length > 0 ? foeDefParts.join(' • ') : 'No enemy mitigation';

        const offenseRows = [];
        offenseRows.push(
            `<div class="telem-row" title="Strict non-crit weapon roll range before enemy armor/dodge/block (All raw rolls avg: ${_f1(c.avgRawRoll)})"><span>Weapon Rolls (Raw):</span> <strong>Low ${lowRollStr} • Avg ${avgRollStr} • High ${highRollStr}</strong></div>`
        );
        offenseRows.push(
            `<div class="telem-row" title="Actual damage going through enemy defenses — Low Hit: ${lowHitStr} | Direct Avg: ${_f1(c.avgHitDmg)} | All-In Avg (incl. Bleed/Procs): ${_f1(c.avgAllInPerHit)} | Best Hit: ${_f1(Math.max(s.playerMaxTotalHit || 0, s.playerMaxHit || 0))}"><span>Landed Hits (Net):</span> <strong style="color:#3fc2a6;">Avg ${_fc(c.avgHitDmg)}/hit • All-In ${_fc(c.avgAllInPerHit)} • Best ${bestAllInStr}</strong></div>`
        );
        offenseRows.push(
            `<div class="telem-row" title="Build Crit Chance: ${_f1(c.buildCritChancePct)}% @ ${c.buildCritMultPct}% Mult | Max Crit: ${_f1(s.playerMaxCritHit)} | Total Crit Dmg: ${_f1(s.playerCritDmg)}"><span>💥 Crits (${_f1(c.buildCritChancePct)}% • ${c.buildCritMultPct}%×):</span> <strong style="color:#ffd042;">${s.playerCrits}/${s.playerAttacks} (${_f1(c.obsCritRatePct)}%) • Avg ${_fc(c.avgCritDmg)} • ${c.critSharePct}%</strong></div>`
        );
        offenseRows.push(
            `<div class="telem-row" title="Total enemy defense mitigation against your raw rolls (${_f1(c.enemyTotalNeg)} of ${_f1(s.playerRawDmgRolled)} raw). Enemy Phys Arm: ${(m.armor||0).toLocaleString()} (-${_f1(mPhysFlat)}, -${mPhysPct}%) | M.Arm: ${(m.magicArmor||0).toLocaleString()} (-${_f1(mMagFlat)}, -${mMagPct}%)"><span>Foe Blocked / Negated:</span> <strong><span style="color:#e85a9c;">${_f1(c.enemyMitigatedPct)}%</span> (${foeDefDetail})</strong></div>`
        );

        if (hasRanged) {
            const rngShare = pctOf(s.rangedTotalDmg, s.playerTotalDmg);
            const bonusNote = s.rangedBonusDexShots > 0 ? ` (+${s.rangedBonusDexShots} DEX)` : '';
            offenseRows.push(
                `<div class="telem-row" title="Opening/Volley Ranged vs Follow-Up Melee — Melee Avg: ${_f1(c.avgMeleeDmg)} (${s.meleeHits} hits)"><span>🏹 Ranged Volley:</span> <strong style="color:#5cb8f4;">${s.rangedAttacks}${bonusNote} • Avg ${_fc(c.avgRangedDmg)} • ${rngShare}% (Melee ${_fc(c.avgMeleeDmg)})</strong></div>`
            );
        }
        if (hasOffHand) {
            const ohShare = pctOf(s.offHandTotalDmg, s.playerTotalDmg);
            offenseRows.push(
                `<div class="telem-row" title="Off-Hand Weapon (0.5x dmg + full innate attributes): ${_f1(s.offHandTotalDmg)} total across ${s.offHandHits} hits"><span>🗡️ Off-Hand (${ohW ? ohW.name : 'OH'}):</span> <strong>${s.offHandHits} hits • Avg ${_fc(c.avgOffHandDmg)} • ${ohShare}%</strong></div>`
            );
        }
        if (hasDouble) {
            const dblBuildPct = Math.min(100, maxBonusLvl('double') * 5);
            const dblShare = pctOf(s.doubleTotalDmg, s.playerTotalDmg);
            offenseRows.push(
                `<div class="telem-row" title="Double Strike (${dblBuildPct}% build chance): ${s.doubleProcs}/${s.playerDoubleEligible} procs dealing ${_f1(s.doubleTotalDmg)} bonus dmg"><span>⚡ Double (${dblBuildPct}%):</span> <strong style="color:#5cb8f4;">${s.doubleProcs}× (${_f1(c.obsDoubleRatePct)}%) • +${_fc(s.doubleTotalDmg)} (${dblShare}%)</strong></div>`
            );
        }
        if (hasBleed) {
            offenseRows.push(
                `<div class="telem-row" title="Active: ${c.currentBleedStacks}x (${_f1(c.currentBleedDpt)}/t) | Peak: ${s.maxBleedStacks}x (${_f1(s.peakBleedDpt)}/t) | ${s.bleedTicks} ticks"><span>🩸 Bleed DoT:</span> <strong style="color:#e85a9c;">${c.currentBleedStacks}× (${_fc(c.currentBleedDpt)}/t) • ${_fc(s.bleedTotalDmg)} (${c.bleedSharePct}%)</strong></div>`
            );
        }
        if (hasOppressive) {
            const oppShare = pctOf(s.oppressiveValueDmg, s.playerTotalDmg);
            const oppAvg = s.oppressiveHits > 0 ? _r1(s.oppressiveValueDmg / s.oppressiveHits) : 0;
            offenseRows.push(
                `<div class="telem-row" title="Exact extra damage gained from Oppressive (-${oppIgnoredPct}% enemy Phys Armor) across ${s.oppressiveHits} hits (+${_f1(oppAvg)}/hit)"><span>🔨 Oppressive (-${oppIgnoredPct}%):</span> <strong style="color:#f09a28;">+${_fc(s.oppressiveValueDmg)} value (${oppShare}%) • +${_fc(oppAvg)}/hit</strong></div>`
            );
        }
        if (hasClever) {
            const clvShare = pctOf(s.cleverValueDmg, s.playerTotalDmg);
            const clvAvg = s.cleverHits > 0 ? _r1(s.cleverValueDmg / s.cleverHits) : 0;
            offenseRows.push(
                `<div class="telem-row" title="Exact extra damage gained from Clever (-${clvIgnoredPct}% enemy Magic Armor) across ${s.cleverHits} hits (+${_f1(clvAvg)}/hit)"><span>✨ Clever (-${clvIgnoredPct}%):</span> <strong style="color:#ebbeff;">+${_fc(s.cleverValueDmg)} value (${clvShare}%) • +${_fc(clvAvg)}/hit</strong></div>`
            );
        }
        if (hasUnstoppable) {
            const uBuildPct = _r1(Math.min(100, maxBonusLvl('unstoppable') * 2.5));
            const uAvg = s.unstoppableProcs > 0 ? _r1(s.unstoppableValueDmg / s.unstoppableProcs) : 0;
            offenseRows.push(
                `<div class="telem-row" title="Exact extra damage gained by ignoring enemy Armor/M.Armor on Unstoppable hits (+${_f1(uAvg)}/proc)"><span>☄️ Unstoppable (${uBuildPct}%):</span> <strong style="color:#ffd042;">${s.unstoppableProcs}× (${_f1(c.obsUnstoppableRatePct)}%) • +${_fc(s.unstoppableValueDmg)} value</strong></div>`
            );
        }
        if (hasFire) {
            const fireShare = pctOf(s.fireBurnBonusDmg, s.playerTotalDmg);
            offenseRows.push(
                `<div class="telem-row"><span>🔥 Fire Imbue (+20%):</span> <strong style="color:#f09a28;">+${_fc(s.fireBurnBonusDmg)} raw burn (${fireShare}%)</strong></div>`
            );
        }
        if (hasLightning) {
            offenseRows.push(
                `<div class="telem-row"><span>⚡ Lightning Arc (20%):</span> <strong style="color:#5cb8f4;">${s.lightningArcProcs}× • +${_fc(s.lightningArcDmg)} (${c.lightningSharePct}%)</strong></div>`
            );
        }
        if (hasReflect) {
            offenseRows.push(
                `<div class="telem-row" title="Brutal Shield: ${_f1(s.brutalShieldReflectDmg)} | Brutal Armor: ${_f1(s.brutalArmorReflectDmg)}"><span>棘 Brutal Reflect:</span> <strong style="color:#ff9c84;">${s.reflectProcs}× • ${_fc(s.playerReflectDmgDealt)} (${c.reflectSharePct}%)</strong></div>`
            );
        }
        if (hasStun) {
            const stunBuildPct = _r1(Math.min(100, maxBonusLvl('stun') * 2.5));
            offenseRows.push(
                `<div class="telem-row" title="Observed Stun: ${s.stunProcs}/${s.playerStunEligibleHits} hits | Defense Value estimated from enemy avg hit × ${s.enemyStunnedTicks} skipped turns"><span>💫 Stun (${stunBuildPct}%):</span> <strong style="color:#ffd042;">${s.stunProcs}× (${_f1(c.obsStunRatePct)}%) • ${s.enemyStunnedTicks}t skip • Est. ~${_fc(s.stunEnemyDmgPrevented)} saved</strong></div>`
            );
        }
        if (hasPoison) {
            const poisBuildPct = Math.min(100, maxBonusLvl('poison') * 5);
            offenseRows.push(
                `<div class="telem-row" title="Observed Poison: ${s.poisonProcs}/${s.playerPoisonEligibleHits} hits | Halved ${s.poisonEnemyAttacksWeakened} enemy attacks"><span>☠️ Poison (${poisBuildPct}%):</span> <strong style="color:#7ec24a;">${s.poisonProcs}× (${_f1(c.obsPoisonRatePct)}%) • ${s.poisonEnemyAttacksWeakened} halved • Saved ${_fc(s.poisonEnemyDmgPrevented)}</strong></div>`
            );
        }
        if (hasIce) {
            offenseRows.push(
                `<div class="telem-row"><span>❄️ Ice Chill (-15%):</span> <strong style="color:#5cb8f4;">${s.iceChillProcs} atks chilled • Saved ${_fc(s.iceChillDmgPrevented)}</strong></div>`
            );
        }

        // =====================================================================
        // RIGHT COLUMN: ENEMY THREAT & YOUR DEFENSE (Your Active Defenses + ONLY This Enemy's Attributes!)
        // =====================================================================
        const defenseRows = [];
        const mobLowStr = s.mobMinHitThrough !== null ? _fc(s.mobMinHitThrough) : '—';
        const mobHighStr = s.mobMaxHitThrough > 0 ? _fc(s.mobMaxHitThrough) : '—';
        defenseRows.push(
            `<div class="telem-row" title="Enemy hits through: ${s.mobHitsLanded}/${s.mobAttacks} (Low ${mobLowStr} • Avg ${_f1(c.avgMobHitThrough)} • High ${mobHighStr}) | Total prevented across all your defenses & control: ${_f1(c.playerTotalNeg)}"><span>Incoming Hits:</span> <strong><span style="color:#e85a9c;">${s.mobHitsLanded}/${s.mobAttacks}</span> (${mobLowStr}–${mobHighStr}, Avg ${_fc(c.avgMobHitThrough)}) • <span style="color:#5cb8f4;">${_f1(c.playerMitigatedPct)}% saved</span></strong></div>`
        );

        if (mobAlsoDealsPhys) {
            defenseRows.push(
                `<div class="telem-row" title="Your Phys Armor: ${p.totalArmor.toLocaleString()} (-${_f1(pPhysFlat)} flat + -${pPhysPct}%)"><span>🛡️ Your Phys Armor:</span> <strong style="color:#5cb8f4;">${_fci(p.totalArmor)} (-${pPhysPct}%) • Blocked ${_fc(s.playerNegatedByArmor)}</strong></div>`
            );
        }
        if (mobAlsoDealsMagic) {
            defenseRows.push(
                `<div class="telem-row" title="Your Magic Armor: ${p.totalMagicArmor.toLocaleString()} (-${_f1(pMagFlat)} flat + -${pMagPct}%)"><span>🔮 Your Magic Armor:</span> <strong style="color:#b26ae2;">${_fci(p.totalMagicArmor)} (-${pMagPct}%) • Blocked ${_fc(s.playerNegatedByMagicArmor)}</strong></div>`
            );
        }
        if (hasDodge) {
            const buildDdgPct = _r1((p.dodgeChance || 0) * 100);
            defenseRows.push(
                `<div class="telem-row" title="Build Dodge: ${_f1(buildDdgPct)}% (up to ${_f1(p.dodgeDamageNegated)}/dodge) | Avg dodged: ${_f1(c.avgPlayerDodge)}"><span>💨 Your Dodge (${_f1(buildDdgPct)}%):</span> <strong style="color:#aef2de;">${s.playerDodges}/${s.mobAttacks} (${_f1(c.obsPlayerDodgePct)}%) • Dodged ${_fc(s.playerDodgedDmg)}</strong></div>`
            );
        }
        if (hasShield) {
            const buildBlkPct = _r1((p.shieldBlockChance || 0) * 100);
            defenseRows.push(
                `<div class="telem-row" title="Build Shield Block: ${_f1(buildBlkPct)}% (-${Math.round((p.shieldBlockReductionPct||0)*100)}% + ${_f1(p.shieldDamageNegated)} flat) | Avg block: ${_f1(c.avgPlayerBlock)}"><span>🧱 Shield Block (${_f1(buildBlkPct)}%):</span> <strong style="color:#5cb8f4;">${s.playerBlocks}/${s.mobBlockableAttacks} (${_f1(c.obsPlayerBlockPct)}%) • Blocked ${_fc(s.playerBlockedDmg)}</strong></div>`
            );
        }
        if (hasLifeShield) {
            const overNote = s.playerLifeShieldOverdmgIgnored > 0 ? ` (+${_fc(s.playerLifeShieldOverdmgIgnored)} overdmg)` : '';
            defenseRows.push(
                `<div class="telem-row"><span>🔮 Life Shields:</span> <strong style="color:#b26ae2;">${s.playerLifeShieldHits} hits (${s.playerLifeShieldBroken} broke) • ${_fc(s.playerLifeShieldAbsorbed)}${overNote}</strong></div>`
            );
        }
        if (hasSustain) {
            defenseRows.push(
                `<div class="telem-row"><span>💚 Sustain Healed:</span> <strong style="color:#3fc2a6;">+${_fc(c.totalCombatHealed)} HP</strong></div>`
            );
        }

        // Dynamic Enemy Attributes sub-section (ONLY shows attributes THIS enemy actually has!)
        const enemyAttrRows = [];
        if ((m.critChance || 0) > 0 || s.mobCrits > 0) {
            const mCritPct = _r1((m.critChance || 0) * 100);
            const mCritBonusNote = (m.critDamageBonus || 0) > 0 ? ` +${Math.round(m.critDamageBonus * 100)}%` : '';
            enemyAttrRows.push(
                `<div class="telem-row" title="Enemy Crit Chance: ${_f1(mCritPct)}%${mCritBonusNote} | Total Enemy Crit Dmg: ${_f1(s.mobCritDmgThrough)}"><span>💥 Foe Crits (${_f1(mCritPct)}%${mCritBonusNote}):</span> <strong style="color:#ffd042;">${s.mobCrits}/${s.mobAttacks} (${_f1(c.obsMobCritPct)}%) • Avg ${_fc(c.avgMobCritThrough)}</strong></div>`
            );
        }
        if ((m.attrDoubleChance || 0) > 0 || s.mobDoubleProcs > 0) {
            const mDblPct = _r1((m.attrDoubleChance || 0) * 100);
            const obsMDblPct = pctOf(s.mobDoubleProcs, s.mobDoubleEligible);
            enemyAttrRows.push(
                `<div class="telem-row"><span>⚡ Foe Double (${_f1(mDblPct)}%):</span> <strong style="color:#ff9c84;">${s.mobDoubleProcs}× (${_f1(obsMDblPct)}%) • +${_fc(s.mobDoubleDmgThrough)} dmg</strong></div>`
            );
        }
        if ((m.attrBleedPerHit || 0) > 0 || s.mobBleedProcs > 0 || s.mobBleedTotalDmg > 0) {
            const pBleedStacks = (this.playerCombatStatus && this.playerCombatStatus.bleedStacks) || 0;
            const pBleedDpt = (this.playerCombatStatus && this.playerCombatStatus.bleedDmgPerTick) || 0;
            const bTakenShare = pctOf(s.mobBleedTotalDmg, s.mobTotalDmgThrough);
            enemyAttrRows.push(
                `<div class="telem-row" title="Enemy applies +${_f1(m.attrBleedPerHit || 0)}/t per proc (${s.mobBleedProcs} procs, ${s.mobBleedTicks} ticks)"><span>🩸 Foe Bleed (+${_fc(m.attrBleedPerHit || 0)}/hit):</span> <strong style="color:#e85a9c;">${pBleedStacks}× (${_fc(pBleedDpt)}/t) • ${_fc(s.mobBleedTotalDmg)} (${bTakenShare}%)</strong></div>`
            );
        }
        if ((m.attrPoisonChance || 0) > 0 || s.mobPoisonProcs > 0) {
            const mPoisPct = _r1((m.attrPoisonChance || 0) * 100);
            enemyAttrRows.push(
                `<div class="telem-row" title="Enemy Poison halved ${s.mobPoisonPlayerAtksWeakened} of your attacks, reducing your raw damage by ${_f1(s.mobPoisonPlayerDmgLost)}"><span>☠️ Foe Poison (${_f1(mPoisPct)}%):</span> <strong style="color:#7ec24a;">${s.mobPoisonProcs}× • ${s.mobPoisonPlayerAtksWeakened} atks halved (-${_fc(s.mobPoisonPlayerDmgLost)} lost)</strong></div>`
            );
        }
        if ((m.attrStunChance || 0) > 0 || s.mobStunProcs > 0) {
            const mStunPct = _r1((m.attrStunChance || 0) * 100);
            enemyAttrRows.push(
                `<div class="telem-row" title="Enemy stunned you ${s.mobStunProcs} times (${s.playerStunnedTicks} turns skipped)"><span>💫 Foe Stun (${_f1(mStunPct)}%):</span> <strong style="color:#ffd042;">${s.mobStunProcs}× • ${s.playerStunnedTicks}t skip (Est. -${_fc(s.playerStunDmgLostEst)} lost)</strong></div>`
            );
        }
        if ((m.attrOppressivePct || 0) > 0 || s.mobOppressiveValueDmg > 0) {
            const mOppPct = Math.round((m.attrOppressivePct || 0) * 100);
            enemyAttrRows.push(
                `<div class="telem-row"><span>🔨 Foe Oppressive (-${mOppPct}%):</span> <strong style="color:#f09a28;">+${_fc(s.mobOppressiveValueDmg)} extra dmg taken</strong></div>`
            );
        }
        if ((m.attrCleverPct || 0) > 0 || s.mobCleverValueDmg > 0) {
            const mClvPct = Math.round((m.attrCleverPct || 0) * 100);
            enemyAttrRows.push(
                `<div class="telem-row"><span>✨ Foe Clever (-${mClvPct}%):</span> <strong style="color:#ebbeff;">+${_fc(s.mobCleverValueDmg)} extra dmg taken</strong></div>`
            );
        }
        if ((m.attrUnstoppableChance || 0) > 0 || s.mobUnstoppableProcs > 0) {
            const mUnstPct = _r1((m.attrUnstoppableChance || 0) * 100);
            enemyAttrRows.push(
                `<div class="telem-row"><span>☄️ Foe Unstoppable (${_f1(mUnstPct)}%):</span> <strong style="color:#ffd042;">${s.mobUnstoppableProcs}× • +${_fc(s.mobUnstoppableValueDmg)} extra dmg taken</strong></div>`
            );
        }

        const enemyAttrBlockHtml = enemyAttrRows.length > 0
            ? `<div class="telem-subhead">👹 Enemy Attributes</div>${enemyAttrRows.join('')}`
            : '';

        const mobAtkTypeBadge = mobIsMagic
            ? `<span class="telem-badge magic">🔮 Magic</span>`
            : `<span class="telem-badge phys">⚔️ Phys</span>`;

        const simSurvivalBadge = this.isDummyCombat
            ? `<span class="telem-pill ${s.firstSimDeathTick !== null ? 'warn' : 'ok'}">${s.firstSimDeathTick !== null ? `💀 Died @ Tick ${s.firstSimDeathTick} (${s.simDeaths}×)` : `💚 Alive (${ticks}t)`}</span>`
            : '';

        const simBossRemHp = Math.max(0, _r1((m.maxHp || 1) - (s.playerTotalDmg || 0)));
        const simBossKillBadge = this.isDummyCombat
            ? `<span class="telem-pill ${s.firstBossKillTick !== null ? 'ok' : ''}" title="Sim Boss HP: ${_f1(simBossRemHp)} / ${_f1(m.maxHp)}">${s.firstBossKillTick !== null ? `🏆 Boss Would Die @ Tick ${s.firstBossKillTick} (${s.simBossKills}× HP)` : `🎯 Boss Sim HP: ${_fc(simBossRemHp)} / ${_fc(m.maxHp)}`}</span>`
            : '';

        return `
            <div class="telem-top-bar">
                <div class="telem-top-left">
                    <span class="telem-pill" title="Exact Total: ${_f1(s.playerTotalDmg)} | Best All-In Hit: ${_f1(Math.max(s.playerMaxTotalHit || 0, s.playerMaxHit || 0))}">⚔️ DPT: <strong>${_fc(c.dpt)}/t</strong> <small>(Tot ${_fc(s.playerTotalDmg)} • Best ${bestAllInStr})</small></span>
                    ${simSurvivalBadge}
                </div>
                <div class="telem-top-center">
                    <span class="telem-pill telem-pill-ticks">⏱️ Ticks: <strong>${ticks}</strong></span>
                </div>
                <div class="telem-top-right">
                    <span class="telem-pill" title="Exact Taken: ${_f1(s.mobTotalDmgThrough)} | Total Mitigated &amp; Prevented: ${_f1(c.playerTotalNeg)} (${_f1(c.playerMitigatedPct)}%)">💥 Taken: <strong>${_fc(c.takenPerTick)}/t</strong> <small>(Thru ${_fc(s.mobTotalDmgThrough)} • Saved ${_f1(c.playerMitigatedPct)}%)</small></span>
                    ${simBossKillBadge}
                </div>
            </div>
            <div class="telem-columns telem-columns-2">
                <div class="telem-col">
                    <div class="telem-col-title"><span>⚔️ Your Build &amp; Offense</span><small>${s.playerHits}/${s.playerAttacks} hits (${_fc(s.playerTotalDmg)} tot)</small></div>
                    ${shareStripHtml}
                    ${offenseRows.join('')}
                </div>
                <div class="telem-col">
                    <div class="telem-col-title"><span>🛡️ Enemy Threat &amp; Defense</span>${mobAtkTypeBadge}</div>
                    ${defenseRows.join('')}
                    ${enemyAttrBlockHtml}
                </div>
            </div>
        `;
    }

    updateCombatTelemetryUI() {
        const html = this.buildTelemetryHtml();
        if (this.telemetryEl && html) {
            this.telemetryEl.innerHTML = html;
        }
        if (typeof document !== 'undefined') {
            const adminTelemEl = document.getElementById('admin-live-combat-telemetry');
            if (adminTelemEl && html) {
                adminTelemEl.innerHTML = html;
            }
        }
        if (this.callbacks && typeof this.callbacks.onCombatTelemetryUpdate === 'function') {
            this.callbacks.onCombatTelemetryUpdate(this.combatStats, this.mob, this.isDummyCombat);
        }
    }

    updateCombatVitalsUI() {
        if (!this.player || !this.mob) return;
        if (this.isDummyCombat) {
            const s = this.combatStats;
            const bossMax = Math.max(1, this.mob.maxHp || 1);
            const totalDealt = s ? (s.playerTotalDmg || 0) : 0;
            const remBossHp = Math.max(0, _r1(bossMax - totalDealt));
            const bossBarPct = Math.max(0, Math.min(100, (remBossHp / bossMax) * 100));
            if (this.mobHpBar) this.mobHpBar.style.width = `${bossBarPct}%`;
            if (this.mobHpText) {
                if (s && s.firstBossKillTick !== null) {
                    this.mobHpText.textContent = `🏆 Would Die @ Tick ${s.firstBossKillTick} (${_fc(totalDealt)} / ${_fc(bossMax)} HP • ∞ Dummy)`;
                } else {
                    this.mobHpText.textContent = `${_fc(remBossHp)} / ${_fc(bossMax)} Boss HP (∞ Dummy)`;
                }
                this.mobHpText.title = `${_f1(remBossHp)} / ${_f1(bossMax)} HP`;
            }

            const maxSim = Math.max(1, this.player.maxHp);
            const curSim = Math.max(0, this.simPlayerHp);
            const simPct = Math.max(0, Math.min(100, (curSim / maxSim) * 100));
            if (this.playerHpBar) this.playerHpBar.style.width = `${simPct}%`;
            if (this.playerHpText) {
                const shieldSuffix = this.player.totalLifeShield > 0
                    ? ` (🔮 ${this.player.lifeShields.map(s => _fc(s)).join(' + ')} Shield)`
                    : '';
                const deadSuffix = curSim <= 0 && this.combatStats && this.combatStats.firstSimDeathTick !== null
                    ? ` [💀 Sim Dead @ Tick ${this.combatStats.firstSimDeathTick}]`
                    : '';
                this.playerHpText.textContent = `${_fc(curSim)} / ${_fc(this.player.maxHp)} Sim HP${shieldSuffix}${deadSuffix}`;
                this.playerHpText.title = `${_f1(curSim)} / ${_f1(this.player.maxHp)} Sim HP`;
            }
        } else {
            this._updateBar(this.mobHpBar, this.mobHpText, this.mob.currentHp, this.mob.maxHp, 'HP');
            this._updateBar(this.playerHpBar, this.playerHpText, this.player.currentHp, this.player.maxHp, 'HP');
            if (this.playerHpText && this.player.totalLifeShield > 0) {
                const shieldLayers = this.player.lifeShields.map(s => _fc(s)).join(' + ');
                this.playerHpText.textContent = `${_fc(this.player.currentHp)} / ${_fc(this.player.maxHp)} HP (🔮 ${shieldLayers} Shield)`;
                this.playerHpText.title = `${_f1(this.player.currentHp)} / ${_f1(this.player.maxHp)} HP`;
            }
        }
        this.updatePlayerShieldBars();
        this.updateMobStatusIndicators();
        this.updatePlayerStatusIndicators();
        this.updateCombatTelemetryUI();
    }

    updatePlayerShieldBars() {
        if (!this.playerShieldBars || !this.player) return;
        const shields = Array.isArray(this.player.lifeShields) ? this.player.lifeShields : [];
        const n = shields.length;
        const maxHp = Math.max(1, this.player.maxHp || 1);
        // lifeShields[0] is outermost (breaks first), lifeShields[n-1] is innermost (1st = Green, 2nd = Blue, 3rd = Purple)
        for (let layer = 0; layer < 3; layer++) {
            const barEl = this.playerShieldBars[layer];
            if (!barEl) continue;
            const shieldVal = (n >= layer + 1) ? Math.max(0, Number(shields[n - 1 - layer]) || 0) : 0;
            const pct = Math.max(0, Math.min(100, (shieldVal / maxHp) * 100));
            barEl.style.width = `${pct}%`;
        }
    }

    addLog(html, category = 'info') {
        if (!this.combatLog || typeof document === 'undefined') return;
        const div = document.createElement('div');
        div.className = `log-entry log-${category}`;
        div.innerHTML = html;
        this.combatLog.appendChild(div);
        this.combatLog.scrollTop = this.combatLog.scrollHeight;
    }

    closeCombat(killedMob = null) {
        this.clearCombatTimers();
        this.stopCombatAnimation();
        if (this.isDummyCombat && this.player && Array.isArray(this.initialDummyLifeShields)) {
            this.player.lifeShields = [...this.initialDummyLifeShields];
        }
        this.isCombatActive = false;
        this.fleeQueued = false;
        if (this.modal) this.modal.classList.remove('active');
        if (this.callbacks.onCombatEnd) {
            this.callbacks.onCombatEnd(killedMob);
        }
    }
}

if (typeof window !== 'undefined') {
    window.CombatEngine = CombatEngine;
}
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { CombatEngine };
}
