(() => {
  "use strict";

  /* Fixed-date holiday: January 1 */
  const FUN_FACTS = [
    "In Japan, watching Hatsuhinode — the very first sunrise of January 1 — is a cherished tradition for renewal.",
    "January is named after Janus, the ancient Roman guardian of doorways, beginnings, and looking forward.",
    "Ancient Babylonians were the earliest recorded people to make New Year's promises over 4,000 years ago.",
    "The Gregorian calendar established January 1 as the universal New Year's Day in 1582.",
    "On January 1, Earth is near perihelion — almost as close to the Sun as it gets all year.",
    "In Greece, families slice a golden Vasilopita cake on New Year's Day with a lucky coin baked inside.",
    "Tap anywhere across the morning sky to release shimmering motes of sunrise gold."
  ];

  const canvas = document.getElementById("bg-canvas");
  const ctx = canvas.getContext("2d");
  const targetDateLabel = document.getElementById("target-date-label");
  const milestoneBadge = document.getElementById("milestone-badge");
  const finalPulseEl = document.getElementById("final-pulse");
  const progressFill = document.getElementById("progress-fill");
  const progressPercent = document.getElementById("progress-percent");
  const progressLabel = document.getElementById("progress-label");
  const factEl = document.getElementById("fact-text");
  const celebrationEl = document.getElementById("celebration");
  const celebrationTitle = document.getElementById("celebration-title");
  const stageEl = document.getElementById("stage");
  const soundBtn = document.getElementById("sound-btn");
  const shareBtn = document.getElementById("share-btn");
  const fullscreenBtn = document.getElementById("fullscreen-btn");
  const toastEl = document.getElementById("toast");

  const digitContainers = {
    days: document.getElementById("days-digits"),
    hours: document.getElementById("hours-digits"),
    minutes: document.getElementById("minutes-digits"),
    seconds: document.getElementById("seconds-digits")
  };

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const params = new URLSearchParams(window.location.search);
  const testSeconds = parseInt(params.get("test"), 10);
  const isTestMode = Number.isFinite(testSeconds) && testSeconds > 0;
  const testTargetMs = isTestMode ? Date.now() + testSeconds * 1000 : null;
  const testStartMs = isTestMode ? Date.now() : null;
  let celebrationTriggered = false;

  function getTargetInfo(now) {
    if (isTestMode) {
      return {
        isCelebration: testTargetMs - now.getTime() <= 0,
        target: new Date(testTargetMs),
        prev: new Date(testStartMs),
        year: now.getFullYear() + 1
      };
    }
    const year = now.getFullYear();
    const start = new Date(year, 0, 1, 0, 0, 0, 0);
    const end = new Date(year, 0, 2, 0, 0, 0, 0);
    if (now >= start && now < end) {
      return { isCelebration: true, target: start, prev: new Date(year - 1, 0, 1), year };
    }
    return {
      isCelebration: false,
      target: new Date(year + 1, 0, 1, 0, 0, 0, 0),
      prev: start,
      year: year + 1
    };
  }

  const prevStrings = { days: "", hours: "", minutes: "", seconds: "" };
  function renderDigits(unit, valueStr) {
    const container = digitContainers[unit];
    const prev = prevStrings[unit];
    if (prev === valueStr) return;

    if (container.children.length !== valueStr.length) {
      container.innerHTML = "";
      for (let i = 0; i < valueStr.length; i++) {
        const slot = document.createElement("span");
        slot.className = "digit-slot";
        const ch = document.createElement("span");
        ch.className = "digit-char active";
        ch.textContent = valueStr[i];
        slot.appendChild(ch);
        container.appendChild(slot);
      }
      prevStrings[unit] = valueStr;
      return;
    }

    for (let i = 0; i < valueStr.length; i++) {
      if (prev[i] === valueStr[i]) continue;
      const slot = container.children[i];
      if (prefersReducedMotion) { slot.firstChild.textContent = valueStr[i]; continue; }
      slot.querySelectorAll(".digit-char").forEach((el) => {
        el.classList.remove("active", "enter");
        el.classList.add("exit");
        setTimeout(() => el.remove(), 380);
      });
      const nextEl = document.createElement("span");
      nextEl.className = "digit-char enter";
      nextEl.textContent = valueStr[i];
      slot.appendChild(nextEl);
      void nextEl.offsetHeight;
      nextEl.classList.remove("enter");
      nextEl.classList.add("active");
    }
    prevStrings[unit] = valueStr;
  }

  /* Web Audio: Bright Morning Chord */
  let audioCtx = null;
  let soundEnabled = false;
  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  }

  function playSunriseNote(freq, delay = 0, vol = 0.05) {
    if (!soundEnabled || !audioCtx) return;
    const t = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 1.15);
  }

  function playDawnChime() {
    playSunriseNote(587.33, 0, 0.045);
    playSunriseNote(880, 0.09, 0.035);
  }

  /* Floating Sun Motes & Golden Light Bursts */
  let w = 0, h = 0, dpr = 1;
  const mouse = { x: -9999, y: -9999, active: false };
  const motes = [];
  const bursts = [];

  function resize() {
    w = window.innerWidth;
    h = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initMotes() {
    motes.length = 0;
    const count = prefersReducedMotion ? 20 : Math.min(72, Math.max(32, Math.floor((w * h) / 20000)));
    for (let i = 0; i < count; i++) {
      motes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1.5 + Math.random() * 4.5,
        vy: 0.25 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.22 + Math.random() * 0.42
      });
    }
  }

  function spawnSunBurst(x, y, count = 26) {
    const colors = ["#e0a534", "#f4c96b", "#ffeaad", "#ffffff"];
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
      const spd = 1.5 + Math.random() * 4.5;
      bursts.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2 + Math.random() * 4.5,
        life: 1,
        decay: 0.015 + Math.random() * 0.014,
        color: colors[Math.floor(Math.random() * colors.length)]
      });
    }
  }

  let frame = 0;
  function animate() {
    frame++;
    ctx.clearRect(0, 0, w, h);

    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      if (!prefersReducedMotion) {
        m.y -= m.vy;
        m.x += Math.sin(frame * 0.014 + m.phase) * 0.45;
        if (mouse.active) {
          const dx = m.x - mouse.x;
          const dy = m.y - mouse.y;
          const d = Math.hypot(dx, dy);
          if (d < 140 && d > 1) {
            m.x += (dx / d) * (1 - d / 140) * 2;
            m.y += (dy / d) * (1 - d / 140) * 2;
          }
        }
        if (m.y < -15) { m.y = h + 15; m.x = Math.random() * w; }
      }
      const grad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 2.2);
      grad.addColorStop(0, `rgba(229, 174, 62, ${m.alpha})`);
      grad.addColorStop(1, "rgba(255, 240, 200, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = bursts.length - 1; i >= 0; i--) {
      const p = bursts[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.97;
      p.vy *= 0.97;
      p.life -= p.decay;
      if (p.life <= 0) { bursts.splice(i, 1); continue; }
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    if (celebrationTriggered && !prefersReducedMotion && frame % 40 === 0) {
      spawnSunBurst(w * (0.2 + Math.random() * 0.6), h * (0.2 + Math.random() * 0.45), 28);
    }

    requestAnimationFrame(animate);
  }

  let factIdx = 0;
  factEl.textContent = FUN_FACTS[0];
  setInterval(() => {
    factIdx = (factIdx + 1) % FUN_FACTS.length;
    factEl.classList.add("fading");
    setTimeout(() => {
      factEl.textContent = FUN_FACTS[factIdx];
      factEl.classList.remove("fading");
    }, prefersReducedMotion ? 0 : 300);
  }, 6000);

  let lastFinalSec = null;
  function tick() {
    const now = new Date();
    const info = getTargetInfo(now);

    if (info.isCelebration) {
      if (!celebrationTriggered) {
        celebrationTriggered = true;
        document.body.classList.remove("final-ten");
        celebrationTitle.textContent = `Happy New Year's Day ${info.year}!`;
        celebrationEl.hidden = false;
        stageEl.style.opacity = "0.14";
        progressFill.style.width = "100%";
        progressPercent.textContent = "100%";
        [440, 554.37, 659.25, 880, 1108.73].forEach((f, i) => playSunriseNote(f, i * 0.14, 0.06));
        if (!prefersReducedMotion) spawnSunBurst(w * 0.5, h * 0.45, 50);
      }
      return;
    }

    if (celebrationTriggered) {
      celebrationTriggered = false;
      celebrationEl.hidden = true;
      stageEl.style.opacity = "1";
    }

    targetDateLabel.textContent = isTestMode
      ? `Test Mode (${testSeconds}s Preview)`
      : `January 1, ${info.year}`;

    const diffMs = Math.max(0, info.target.getTime() - now.getTime());
    const totalSec = Math.ceil(diffMs / 1000);
    const days = Math.floor(diffMs / 86400000);
    const hours = Math.floor((diffMs / 3600000) % 24);
    const minutes = Math.floor((diffMs / 60000) % 60);
    const seconds = Math.floor((diffMs / 1000) % 60);

    const p2 = (n) => String(n).padStart(2, "0");
    renderDigits("days", days >= 100 ? String(days) : p2(days));
    renderDigits("hours", p2(hours));
    renderDigits("minutes", p2(minutes));
    renderDigits("seconds", p2(seconds));

    const span = Math.max(1, info.target.getTime() - info.prev.getTime());
    const pct = Math.min(100, Math.max(0, ((now.getTime() - info.prev.getTime()) / span) * 100));
    progressFill.style.width = `${pct.toFixed(2)}%`;
    progressPercent.textContent = `${pct.toFixed(1)}%`;
    progressLabel.textContent = isTestMode ? "Dawn preview progress" : `Toward January 1, ${info.year}`;

    if (totalSec <= 10 && totalSec > 0) {
      milestoneBadge.textContent = "Dawn Arriving — Final 10 Seconds";
      milestoneBadge.hidden = false;
      document.body.classList.add("final-ten");
      if (lastFinalSec !== totalSec) {
        lastFinalSec = totalSec;
        finalPulseEl.textContent = String(totalSec);
        finalPulseEl.classList.remove("pop");
        void finalPulseEl.offsetWidth;
        finalPulseEl.classList.add("pop");
        playSunriseNote(440 + (10 - totalSec) * 35, 0, 0.055);
      }
    } else {
      document.body.classList.remove("final-ten");
      lastFinalSec = null;
      if ([100, 50, 10, 1].includes(days)) {
        milestoneBadge.textContent = days === 1 ? "Tomorrow Brings a Fresh Year" : `${days} Days Until January 1`;
        milestoneBadge.hidden = false;
      } else {
        milestoneBadge.hidden = true;
      }
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
  }

  soundBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    soundEnabled = !soundEnabled;
    soundBtn.setAttribute("aria-pressed", String(soundEnabled));
    soundBtn.title = soundEnabled ? "Sound: On" : "Sound: Off";
    if (soundEnabled) { ensureAudio(); playDawnChime(); showToast("Sunrise chimes enabled"); }
    else showToast("Sound muted");
  });

  shareBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    try { await navigator.clipboard.writeText(window.location.href); showToast("Link copied!"); }
    catch { showToast("Copy URL from address bar"); }
  });

  fullscreenBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  });
  document.addEventListener("fullscreenchange", () => document.body.classList.toggle("is-fullscreen", Boolean(document.fullscreenElement)));

  window.addEventListener("pointermove", (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true; });
  window.addEventListener("pointerleave", () => { mouse.active = false; });
  window.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".controls")) return;
    spawnSunBurst(e.clientX, e.clientY, 24);
    if (soundEnabled) { ensureAudio(); playDawnChime(); }
  });
  window.addEventListener("resize", () => { resize(); initMotes(); });

  resize();
  initMotes();
  animate();
  tick();
  setInterval(tick, 200);
})();
