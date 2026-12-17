(() => {
    "use strict";

    const SAVE_KEY = "tethercore_astrolabe_v1";
    const ARENA_RADIUS = 920;

    const SECTORS = [
        "THE GILDED ASTROLABE",
        "CHRONO-RING NEXUS",
        "CELESTIAL PENDULUM",
        "OBSIDIAN ECLIPTIC"
    ];

    const state = {
        mode: "loading",
        stars: [],
        sectorIndex: 0
    };

    const canvas = document.getElementById("game-canvas");
    const ctx = canvas ? canvas.getContext("2d") : null;

    const dom = {
        screenLoading: document.getElementById("screen-loading"),
        loadingBar: document.getElementById("loading-bar"),
        screenMenu: document.getElementById("screen-menu"),
        screenPause: document.getElementById("screen-pause"),
        screenGameover: document.getElementById("screen-gameover"),
        screenSettings: document.getElementById("screen-settings"),
        hud: document.getElementById("hud")
    };

    function setOverlay(screenEl, visible) {
        if (!screenEl) return;

        if (visible) {
            screenEl.classList.remove("hidden");
            requestAnimationFrame(() => screenEl.classList.add("active"));
        } else {
            screenEl.classList.remove("active");
            screenEl.classList.add("hidden");
        }
    }

    function showScreen(name) {
        state.mode = name;

        setOverlay(dom.screenLoading, name === "loading");
        setOverlay(dom.screenMenu, name === "menu");
        setOverlay(dom.screenPause, name === "paused");
        setOverlay(dom.screenGameover, name === "gameover");
        setOverlay(dom.screenSettings, name === "settings");

        if (dom.hud) {
            dom.hud.classList.toggle("hidden", name !== "playing" && name !== "paused");
        }
    }

    function resizeCanvas() {
        if (!canvas || !ctx) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(window.innerWidth * dpr);
        canvas.height = Math.floor(window.innerHeight * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function initStars() {
        state.stars = [];

        for (let i = 0; i < 160; i++) {
            state.stars.push({
                x: (Math.random() - 0.5) * ARENA_RADIUS * 3.2,
                y: (Math.random() - 0.5) * ARENA_RADIUS * 3.2,
                r: 0.6 + Math.random() * 1.8,
                alpha: 0.2 + Math.random() * 0.65,
                parallax: 0.15 + Math.random() * 0.35
            });
        }
    }

    function update() {
        // Game simulation hooks can be added here.
    }

    function renderAstrolabeArena(width, height) {
        if (!ctx) return;

        ctx.clearRect(0, 0, width, height);

        const centerX = width / 2;
        const centerY = height / 2;

        ctx.save();
        ctx.translate(centerX, centerY);
        for (const star of state.stars) {
            const x = star.x * star.parallax;
            const y = star.y * star.parallax;
            if (x < -centerX || x > centerX || y < -centerY || y > centerY) continue;

            ctx.globalAlpha = star.alpha;
            ctx.fillStyle = "#d8f7ff";
            ctx.beginPath();
            ctx.arc(x, y, star.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
        ctx.globalAlpha = 1;

        ctx.strokeStyle = "rgba(56, 242, 210, 0.18)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(centerX, centerY, Math.min(width, height) * 0.38, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "rgba(232, 190, 107, 0.7)";
        ctx.font = "12px Arial";
        ctx.textAlign = "center";
        ctx.fillText(SECTORS[state.sectorIndex], centerX, centerY - Math.min(width, height) * 0.38 - 16);
    }

    function render() {
        renderAstrolabeArena(window.innerWidth, window.innerHeight);
    }

    let lastTime = performance.now();
    function loop(now) {
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        update(dt);
        render();
        requestAnimationFrame(loop);
    }

    window.addEventListener("resize", resizeCanvas);

    resizeCanvas();
    initStars();
    requestAnimationFrame(loop);

    setTimeout(() => {
        if (dom.loadingBar) dom.loadingBar.style.width = "65%";
    }, 180);
    setTimeout(() => {
        if (dom.loadingBar) dom.loadingBar.style.width = "100%";
    }, 380);
    setTimeout(() => showScreen("menu"), 560);
})();
