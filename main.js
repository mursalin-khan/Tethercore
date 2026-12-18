(() => {
    "use strict";

    const SAVE_KEY = "tethercore_astrolabe_v1";
    const canvas = document.getElementById("game-canvas");
    const ctx = canvas.getContext("2d");
    const $ = (id) => document.getElementById(id);

    const CHASSIS = [
        { id: "vanguardian", name: "ATLAS", desc: "Steady, dependable, and ready for close calls.", perk: "+15% throw speed", cost: 0, hp: 5, shield: 3, speed: 360, range: 420, dash: 1.5 },
        { id: "viper", name: "NEEDLE", desc: "Quick movement and a long tether.", perk: "+25% range", cost: 120, hp: 4, shield: 3, speed: 430, range: 520, dash: 1.1 },
        { id: "titan", name: "BULWARK", desc: "Heavy armor that takes a beating.", perk: "+2 hull", cost: 260, hp: 7, shield: 4, speed: 315, range: 385, dash: 1.7 },
        { id: "chrono", name: "ECHO", desc: "Built around hard hits and fast recoveries.", perk: "+30% crash damage", cost: 450, hp: 5, shield: 4, speed: 385, range: 440, dash: 1.3 }
    ];
    const UPGRADES = [
        { id: "hull", name: "Extra Hull", desc: "+1 maximum hull", max: 4, cost: 45, scale: 1.65 },
        { id: "aegis", name: "Stronger Aegis", desc: "+1 maximum shield", max: 3, cost: 55, scale: 1.75 },
        { id: "tension", name: "Stronger Tether", desc: "+12% throw power", max: 5, cost: 40, scale: 1.6 },
        { id: "phase", name: "Faster Engines", desc: "+8% movement", max: 4, cost: 50, scale: 1.6 }
    ];
    const QUESTS = [
        { id: "enemy_hunter", name: "Clean Sweep", desc: "Defeat 10 enemies", target: 10, reward: 30, stat: "defeats" },
        { id: "tether_master", name: "Tether Work", desc: "Throw 5 enemies", target: 5, reward: 25, stat: "throws" },
        { id: "astrolabe_scout", name: "Third Round", desc: "Reach Wave 3", target: 3, reward: 50, stat: "wave" }
    ];

    function defaults() {
        return {
            starlight: 0, bestScore: 0, bestWave: 1, equipped: "vanguardian", unlocked: ["vanguardian"],
            upgrades: { hull: 0, aegis: 0, tension: 0, phase: 0 },
            quests: QUESTS.map(q => ({ id: q.id, progress: 0, claimed: false })),
            settings: { audio: true, shake: true, particles: true }
        };
    }
    function loadSave() {
        try {
            const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
            const base = defaults();
            if (!saved) return base;
            return {
                ...base, ...saved, unlocked: Array.isArray(saved.unlocked) ? saved.unlocked : base.unlocked,
                upgrades: { ...base.upgrades, ...saved.upgrades },
                quests: QUESTS.map(q => {
                    const savedQuest = Array.isArray(saved.quests) ? saved.quests.find(item => item.id === q.id) : null;
                    return { ...base.quests.find(item => item.id === q.id), ...(savedQuest || {}) };
                }),
                settings: { ...base.settings, ...saved.settings }
            };
        } catch { return defaults(); }
    }
    let save = loadSave();
    const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { } };

    const dom = Object.fromEntries([
        "screen-loading", "screen-menu", "screen-pause", "screen-settings", "screen-gameover", "hud",
        "loading-bar", "menu-starlight", "menu-core-name", "menu-core-desc", "menu-core-perk", "menu-hero-stats",
        "menu-best-score", "menu-best-wave", "chassis-list", "upgrades-list", "quests-list", "panel-chassis",
        "panel-upgrades", "panel-quests", "tab-chassis", "tab-upgrades", "tab-quests", "hud-hp-pips", "hud-shield-pips",
        "hud-dash-fill", "hud-wave", "hud-score", "hud-starlight", "hud-sector", "hud-banner", "hud-combo",
        "btn-hud-pause", "btn-resume", "btn-pause-menu", "btn-gameover-menu", "btn-restart", "btn-play",
        "btn-menu-settings", "btn-settings-back", "btn-mobile-snap", "gameover-score", "gameover-wave", "setting-audio", "setting-shake", "setting-particles"
    ].map(id => [id.replaceAll("-", "_"), $(id)]));

    let mode = "loading";
    let keys = {};
    let pointer = { down: false, x: 0, y: 0 };
    let last = performance.now();
    let stars = [];
    let run = null;

    function activeChassis() { return CHASSIS.find(c => c.id === save.equipped) || CHASSIS[0]; }
    function setOverlay(el, visible) {
        if (!el) return;
        el.classList.toggle("hidden", !visible);
        el.classList.toggle("active", visible);
    }
    function showScreen(next) {
        mode = next;
        setOverlay(dom.screen_loading, next === "loading");
        setOverlay(dom.screen_menu, next === "menu");
        setOverlay(dom.screen_pause, next === "paused");
        setOverlay(dom.screen_settings, next === "settings");
        setOverlay(dom.screen_gameover, next === "gameover");
        dom.hud.classList.toggle("hidden", next !== "playing" && next !== "paused");
    }

    function resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(innerWidth * dpr);
        canvas.height = Math.floor(innerHeight * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function initStars() {
        stars = Array.from({ length: 160 }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: Math.random() * 1.5 + 0.4, a: Math.random() * 0.7 + 0.2 }));
    }

    function stats() {
        const c = activeChassis(), u = save.upgrades;
        return {
            hp: c.hp + u.hull, shield: c.shield + u.aegis, speed: c.speed * (1 + u.phase * .08),
            dashCooldown: c.dash * (.9 ** u.phase), range: c.range * (c.id === "viper" ? 1.25 : 1), throwPower: 1 + u.tension * .12
        };
    }

    function upgradeCost(upg, level) { return Math.round(upg.cost * upg.scale ** level); }

    function renderMenu() {
        const c = activeChassis(), s = stats();
        dom.menu_starlight.textContent = save.starlight;
        dom.menu_core_name.textContent = c.name;
        dom.menu_core_desc.textContent = c.desc;
        dom.menu_core_perk.textContent = c.perk;
        dom.menu_best_score.textContent = save.bestScore.toLocaleString();
        dom.menu_best_wave.textContent = `WAVE ${save.bestWave}`;
        dom.menu_hero_stats.innerHTML = `<div class="stat-chip"><span>HULL</span><strong>${s.hp}</strong></div><div class="stat-chip"><span>AEGIS</span><strong>${s.shield}</strong></div><div class="stat-chip"><span>THRUST</span><strong>${Math.round(s.speed)}</strong></div><div class="stat-chip"><span>TETHER</span><strong>${Math.round(s.range)}m</strong></div>`;

        dom.chassis_list.innerHTML = "";
        CHASSIS.forEach(c => {
            const unlocked = save.unlocked.includes(c.id), equipped = save.equipped === c.id;
            const card = document.createElement("div");
            card.className = `armory-card${equipped ? " equipped" : ""}`;
            card.innerHTML = `<div class="armory-card-info"><h3>${c.name}</h3><p>${c.perk}</p></div><button class="btn ${equipped ? "secondary" : "primary"}">${equipped ? "EQUIPPED" : unlocked ? "EQUIP" : `UNLOCK · ${c.cost} ✦`}</button>`;
            const button = card.querySelector("button");
            button.disabled = !unlocked && save.starlight < c.cost;
            button.addEventListener("click", () => {
                if (!unlocked) { if (save.starlight < c.cost) return; save.starlight -= c.cost; save.unlocked.push(c.id); }
                save.equipped = c.id; persist(); renderMenu();
            });
            dom.chassis_list.appendChild(card);
        });

        dom.upgrades_list.innerHTML = "";
        UPGRADES.forEach(u => {
            const level = save.upgrades[u.id], maxed = level >= u.max, cost = upgradeCost(u, level);
            const card = document.createElement("div");
            card.className = "armory-card";
            card.innerHTML = `<div class="armory-card-info"><h3>${u.name} <span class="mono">(${level}/${u.max})</span></h3><p>${u.desc}</p></div><button class="btn ${maxed ? "secondary" : "primary"}">${maxed ? "MAXED" : `BUY · ${cost} ✦`}</button>`;
            const button = card.querySelector("button");
            button.disabled = maxed || save.starlight < cost;
            button.addEventListener("click", () => { if (save.starlight >= cost && !maxed) { save.starlight -= cost; save.upgrades[u.id]++; persist(); renderMenu(); } });
            dom.upgrades_list.appendChild(card);
        });

        dom.quests_list.innerHTML = "";
        QUESTS.forEach(quest => {
            const savedQuest = save.quests.find(item => item.id === quest.id) || { progress: 0, claimed: false };
            const progress = Math.min(savedQuest.progress, quest.target);
            const complete = progress >= quest.target;
            const card = document.createElement("div");
            card.className = `armory-card quest-card${complete ? " complete" : ""}`;
            card.innerHTML = `<div class="armory-card-info">
                <h3>${quest.name}</h3>
                <p>${quest.desc}</p>
                <div class="quest-progress"><div class="quest-progress-fill" style="width:${progress / quest.target * 100}%"></div></div>
                <p class="quest-count mono">${progress}/${quest.target} · ${quest.reward} ✦</p>
            </div>
            <button class="btn ${complete ? "primary" : "secondary"}" ${complete && !savedQuest.claimed ? "" : "disabled"}>
                ${savedQuest.claimed ? "CLAIMED" : complete ? "CLAIM" : "IN PROGRESS"}
            </button>`;
            const button = card.querySelector("button");
            button.addEventListener("click", () => {
                if (!complete || savedQuest.claimed) return;
                save.starlight += quest.reward;
                savedQuest.claimed = true;
                persist();
                renderMenu();
            });
            dom.quests_list.appendChild(card);
        });
    }

    function questProgress(id) {
        return save.quests.find(item => item.id === id) || (save.quests.push({ id, progress: 0, claimed: false }), save.quests[save.quests.length - 1]);
    }

    function updateQuestProgress(stat, amount) {
        let changed = false;
        QUESTS.forEach(quest => {
            if (quest.stat !== stat) return;
            const progress = questProgress(quest.id);
            const next = quest.stat === "wave"
                ? Math.max(progress.progress, amount)
                : Math.min(quest.target, progress.progress + amount);
            if (next !== progress.progress) {
                progress.progress = next;
                changed = true;
            }
        });
        if (changed) persist();
    }

    function selectTab(name) {
        dom.tab_chassis.classList.toggle("active", name === "chassis");
        dom.tab_upgrades.classList.toggle("active", name === "upgrades");
        dom.tab_quests.classList.toggle("active", name === "quests");
        dom.panel_chassis.classList.toggle("hidden", name !== "chassis");
        dom.panel_upgrades.classList.toggle("hidden", name !== "upgrades");
        dom.panel_quests.classList.toggle("hidden", name !== "quests");
    }

    function newRun() {
        const s = stats();
        run = {
            player: { x: innerWidth / 2, y: innerHeight / 2, vx: 0, vy: 0, fx: 1, fy: 0, r: 18, hp: s.hp, shield: s.shield, maxHp: s.hp, maxShield: s.shield },
            enemies: [], particles: [], wave: 1, score: 0, starlight: 0, spawned: 0, dashCooldown: 0, dashTime: 0, shieldDelay: 0, grab: null, combo: 0
        };
        spawnWave();
    }
    function spawnWave() {
        const count = 3 + run.wave * 2;
        for (let i = 0; i < count; i++) {
            const angle = i / count * Math.PI * 2;
            const d = Math.min(innerWidth, innerHeight) * .38;
            const roll = Math.random();
            const type = run.wave >= 4 && roll > .78 ? "brute" : run.wave >= 2 && roll > .58 ? "dart" : "drifter";
            const hp = type === "brute" ? 3 + Math.floor(run.wave / 5) : type === "dart" ? 1 : 1 + Math.floor(run.wave / 6);
            const r = type === "brute" ? 21 : type === "dart" ? 10 : 14 + Math.random() * 6;
            run.enemies.push({ x: innerWidth / 2 + Math.cos(angle) * d, y: innerHeight / 2 + Math.sin(angle) * d, vx: 0, vy: 0, r, hp, maxHp: hp, hitCooldown: 0, type });
        }
        run.spawned = count;
        dom.hud_wave.textContent = `WAVE ${run.wave}`;
        dom.hud_sector.textContent = ["FIRST RING", "WEST CROSSTRAFFIC", "LONG ORBIT", "FINAL APPROACH"][(run.wave - 1) % 4];
        dom.hud_banner.textContent = `WAVE ${run.wave}`;
        dom.hud_banner.classList.remove("hidden");
        clearTimeout(run.bannerTimer);
        run.bannerTimer = setTimeout(() => dom.hud_banner.classList.add("hidden"), 900);
    }

    function dash() {
        if (!run || run.dashCooldown > 0) return;
        const s = stats();
        let dx = (keys.d ? 1 : 0) - (keys.a ? 1 : 0), dy = (keys.s ? 1 : 0) - (keys.w ? 1 : 0);
        if (!dx && !dy) { dx = run.player.fx; dy = run.player.fy; }
        const l = Math.hypot(dx, dy) || 1;
        run.player.fx = dx / l; run.player.fy = dy / l;
        run.player.vx += dx / l * 520; run.player.vy += dy / l * 520;
        run.dashTime = .18;
        run.dashCooldown = s.dashCooldown;
    }

    function burst(x, y, color, count = 10) {
        if (!save.settings.particles || !run) return;
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 60 + Math.random() * 220;
            run.particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: .35 + Math.random() * .45, maxLife: .8, color, r: 1 + Math.random() * 2 });
        }
    }

    function nearestEnemy() {
        if (!run) return null;
        let nearest = null, best = stats().range;
        run.enemies.forEach(e => { const d = Math.hypot(e.x - run.player.x, e.y - run.player.y); if (d < best) { best = d; nearest = e; } });
        return nearest;
    }
    function pointerDown(e) {
        if (mode !== "playing") return;
        pointer.down = true; pointer.x = e.clientX; pointer.y = e.clientY;
        run.grab = nearestEnemy();
    }
    function pointerUp(e) {
        if (!pointer.down || !run) return;
        pointer.down = false;
        if (run.grab) {
            const dx = e.clientX - run.player.x, dy = e.clientY - run.player.y, l = Math.hypot(dx, dy) || 1;
            run.grab.vx = dx / l * (520 * stats().throwPower); run.grab.vy = dy / l * (520 * stats().throwPower);
            run.grab = null;
            updateQuestProgress("throws", 1);
        }
    }

    function damagePlayer(amount) {
        if (run.player.shield > 0) { run.player.shield = Math.max(0, run.player.shield - amount); run.shieldDelay = 4; return; }
        run.player.hp -= amount;
        if (run.player.hp <= 0) endRun();
    }
    function endRun() {
        if (mode === "gameover") return;
        save.starlight += run.starlight;
        save.bestScore = Math.max(save.bestScore, run.score);
        save.bestWave = Math.max(save.bestWave, run.wave);
        persist(); renderMenu();
        dom.gameover_score.textContent = run.score.toLocaleString();
        dom.gameover_wave.textContent = run.wave;
        showScreen("gameover");
    }

    function update(dt) {
        if (mode !== "playing" || !run) return;
        const p = run.player, s = stats();
        let dx = (keys.d ? 1 : 0) - (keys.a ? 1 : 0), dy = (keys.s ? 1 : 0) - (keys.w ? 1 : 0);
        const l = Math.hypot(dx, dy) || 1;
        if (dx || dy) { p.fx = dx / l; p.fy = dy / l; p.vx += dx / l * s.speed * dt * 8; p.vy += dy / l * s.speed * dt * 8; }
        p.vx *= .88; p.vy *= .88; p.x += p.vx * dt; p.y += p.vy * dt;
        p.x = Math.max(p.r, Math.min(innerWidth - p.r, p.x)); p.y = Math.max(p.r, Math.min(innerHeight - p.r, p.y));
        run.dashCooldown = Math.max(0, run.dashCooldown - dt);
        run.dashTime = Math.max(0, run.dashTime - dt);
        run.shieldDelay = Math.max(0, run.shieldDelay - dt);
        if (run.shieldDelay === 0 && p.shield < p.maxShield) p.shield = Math.min(p.maxShield, p.shield + dt * .22);

        if (run.grab) {
            const g = run.grab, gdx = p.x - g.x, gdy = p.y - g.y, len = Math.hypot(gdx, gdy) || 1;
            g.vx += gdx / len * 900 * dt; g.vy += gdy / len * 900 * dt;
        }
        run.enemies.forEach(e => {
            if (e !== run.grab) {
                const edx = p.x - e.x, edy = p.y - e.y, l = Math.hypot(edx, edy) || 1;
                const pace = e.type === "brute" ? 24 + run.wave * 2 : e.type === "dart" ? 58 + run.wave * 4 : 35 + run.wave * 3;
                e.vx += edx / l * pace * dt; e.vy += edy / l * pace * dt;
            }
            e.vx *= .985; e.vy *= .985; e.x += e.vx * dt; e.y += e.vy * dt;
            if (Math.hypot(e.x - p.x, e.y - p.y) < e.r + p.r) { damagePlayer(.5); e.vx *= -.8; e.vy *= -.8; }
            if (run.dashTime > 0 && Math.hypot(e.x - p.x, e.y - p.y) < e.r + p.r && e.hitCooldown <= 0) {
                e.hp = 0;
                e.hitCooldown = .35;
                e.vx += (e.x - p.x) * 12;
                e.vy += (e.y - p.y) * 12;
                run.score += 25;
                burst(e.x, e.y, "#d8ff4f", 14);
            }
        });

        for (let i = 0; i < run.enemies.length; i++) {
            const e = run.enemies[i];
            e.hitCooldown = Math.max(0, (e.hitCooldown || 0) - dt);
            for (let j = i + 1; j < run.enemies.length; j++) {
                const o = run.enemies[j];
                const dx = o.x - e.x, dy = o.y - e.y, d = Math.hypot(dx, dy) || 1;
                if (d < e.r + o.r) {
                    const nx = dx / d, ny = dy / d;
                    const overlap = e.r + o.r - d;
                    e.x -= nx * overlap * .5; e.y -= ny * overlap * .5; o.x += nx * overlap * .5; o.y += ny * overlap * .5;
                    const relativeSpeed = Math.abs((o.vx - e.vx) * nx + (o.vy - e.vy) * ny);
                    if (relativeSpeed > 180 && (e.hitCooldown || 0) <= 0 && (o.hitCooldown || 0) <= 0) {
                        e.hp = 0; o.hp = 0;
                        e.hitCooldown = .35; o.hitCooldown = .35;
                        run.score += 25;
                    }
                }
            }
        }

        for (let i = run.enemies.length - 1; i >= 0; i--) {
            const e = run.enemies[i];
            const hitWall = e.x < e.r || e.x > innerWidth - e.r || e.y < e.r || e.y > innerHeight - e.r;
            const wallSpeed = Math.hypot(e.vx, e.vy);
            if (hitWall) {
                e.x = Math.max(e.r, Math.min(innerWidth - e.r, e.x));
                e.y = Math.max(e.r, Math.min(innerHeight - e.r, e.y));
                if (wallSpeed > 180 && (e.hitCooldown || 0) <= 0) {
                    e.hp = 0;
                    e.hitCooldown = .35;
                    run.score += 25;
                }
                e.vx *= -.8; e.vy *= -.8;
            }
            if (Math.hypot(e.vx, e.vy) > 620) {
                for (let j = i - 1; j >= 0; j--) { const o = run.enemies[j]; if (o !== e && Math.hypot(e.x - o.x, e.y - o.y) < e.r + o.r) { e.hp--; o.hp--; run.score += 25; run.combo++; break; } }
            }
            if (e.hp <= 0) {
                burst(e.x, e.y, e.type === "brute" ? "#ff7a45" : "#ff4967", e.type === "brute" ? 22 : 12);
                run.enemies.splice(i, 1); run.score += e.type === "brute" ? 180 : 100; run.starlight += e.type === "brute" ? 4 : 2; run.combo++;
                updateQuestProgress("defeats", 1); dom.hud_combo.textContent = `x${run.combo} COMBO`; dom.hud_combo.classList.toggle("hidden", run.combo < 2);
            }
        }
        run.particles.forEach(particle => { particle.x += particle.vx * dt; particle.y += particle.vy * dt; particle.vx *= .96; particle.vy *= .96; particle.life -= dt; });
        run.particles = run.particles.filter(particle => particle.life > 0);
        if (run.combo > 0 && run.enemies.length === 0) { run.wave++; run.combo = 0; updateQuestProgress("wave", run.wave); spawnWave(); }
        dom.hud_wave.textContent = `WAVE ${run.wave}`;
        dom.hud_score.textContent = run.score;
        dom.hud_starlight.textContent = save.starlight + run.starlight;
        updateHud();
    }

    function updateHud() {
        if (!run) return;
        const p = run.player;
        dom.hud_hp_pips.innerHTML = ""; dom.hud_shield_pips.innerHTML = "";
        for (let i = 0; i < p.maxHp; i++) { const pip = document.createElement("i"); pip.className = i < p.hp ? "pip active" : "pip"; dom.hud_hp_pips.appendChild(pip); }
        for (let i = 0; i < p.maxShield; i++) { const pip = document.createElement("i"); pip.className = i < p.shield ? "pip shield active" : "pip shield"; dom.hud_shield_pips.appendChild(pip); }
        const d = 1 - Math.min(1, run.dashCooldown / stats().dashCooldown); dom.hud_dash_fill.style.width = `${d * 100}%`;
    }

    function render() {
        ctx.clearRect(0, 0, innerWidth, innerHeight);
        ctx.fillStyle = "#060911"; ctx.fillRect(0, 0, innerWidth, innerHeight);
        stars.forEach(s => { ctx.globalAlpha = s.a; ctx.fillStyle = "#dff"; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill(); });
        ctx.globalAlpha = 1;
        if (!run || mode === "menu" || mode === "loading") return;
        run.particles.forEach(particle => {
            ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
            ctx.fillStyle = particle.color;
            ctx.fillRect(particle.x, particle.y, particle.r, particle.r);
        });
        ctx.globalAlpha = 1;
        ctx.strokeStyle = "rgba(56,242,210,.16)";
        ctx.beginPath(); ctx.arc(innerWidth / 2, innerHeight / 2, Math.min(innerWidth, innerHeight) * .38, 0, Math.PI * 2); ctx.stroke();
        if (run.grab) { ctx.strokeStyle = "#38f2d2"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(run.player.x, run.player.y); ctx.lineTo(run.grab.x, run.grab.y); ctx.stroke(); }
        if (run.dashTime > 0) { ctx.strokeStyle = "rgba(56,242,210,.65)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(run.player.x, run.player.y, run.player.r + 8, 0, Math.PI * 2); ctx.stroke(); }
        run.enemies.forEach(e => {
            ctx.fillStyle = e.hitCooldown > 0 ? "#ecebe5" : e.type === "brute" ? "#ff7a45" : e.type === "dart" ? "#54d9d1" : "#ff4967";
            ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill();
            if (e === run.grab) { ctx.strokeStyle = "#38f2d2"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 6, 0, Math.PI * 2); ctx.stroke(); }
            ctx.fillStyle = "rgba(255,255,255,.18)";
            ctx.fillRect(e.x - e.r, e.y - e.r - 8, e.r * 2, 3);
            ctx.fillStyle = e.type === "brute" ? "#ffb36e" : "#ecebe5";
            ctx.fillRect(e.x - e.r, e.y - e.r - 8, e.r * 2 * Math.max(0, e.hp / e.maxHp), 3);
        });
        const p = run.player; ctx.fillStyle = "#38f2d2"; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = "#e8be6b"; ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill();
    }
    function loop(now) {
        const dt = Math.min(.05, (now - last) / 1000); last = now; update(dt); render(); requestAnimationFrame(loop);
    }

    dom.tab_chassis.addEventListener("click", () => selectTab("chassis"));
    dom.tab_upgrades.addEventListener("click", () => selectTab("upgrades"));
    dom.tab_quests.addEventListener("click", () => selectTab("quests"));
    dom.btn_play.addEventListener("click", () => { newRun(); showScreen("playing"); });
    dom.btn_hud_pause.addEventListener("click", () => showScreen("paused"));
    dom.btn_resume.addEventListener("click", () => showScreen("playing"));
    dom.btn_pause_menu.addEventListener("click", () => showScreen("menu"));
    dom.btn_gameover_menu.addEventListener("click", () => showScreen("menu"));
    dom.btn_restart.addEventListener("click", () => { newRun(); showScreen("playing"); });
    dom.btn_menu_settings.addEventListener("click", () => showScreen("settings"));
    dom.btn_settings_back.addEventListener("click", () => showScreen("menu"));
    dom.btn_mobile_snap.addEventListener("click", () => {
        if (mode !== "playing" || !run) return;
        dash();
        const target = nearestEnemy();
        if (target) {
            const dx = target.x - run.player.x, dy = target.y - run.player.y;
            const length = Math.hypot(dx, dy) || 1;
            target.vx = dx / length * -520;
            target.vy = dy / length * -520;
            burst(target.x, target.y, "#54d9d1", 8);
        }
    });
    ["audio", "shake", "particles"].forEach(key => {
        dom[`setting_${key}`].checked = save.settings[key];
        dom[`setting_${key}`].addEventListener("change", e => { save.settings[key] = e.target.checked; persist(); });
    });
    window.addEventListener("resize", () => { resize(); initStars(); });
    window.addEventListener("keydown", e => { keys[e.key.toLowerCase()] = true; if (e.code === "Space") { e.preventDefault(); dash(); } });
    window.addEventListener("keyup", e => { keys[e.key.toLowerCase()] = false; });
    canvas.addEventListener("pointerdown", pointerDown);
    canvas.addEventListener("pointerup", pointerUp);
    canvas.addEventListener("pointercancel", () => {
        pointer.down = false;
        if (run) run.grab = null;
    });

    resize(); initStars(); renderMenu();
    requestAnimationFrame(loop);
    setTimeout(() => { dom.loading_bar.style.width = "65%"; }, 180);
    setTimeout(() => { dom.loading_bar.style.width = "100%"; }, 380);
    setTimeout(() => showScreen("menu"), 560);
})();