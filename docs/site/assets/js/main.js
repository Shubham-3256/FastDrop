(() => {
  const root = document.documentElement;
  const saved = localStorage.getItem("fastdrop-site-theme");
  if (saved === "light" || saved === "dark") {
    root.setAttribute("data-theme", saved);
  }

  const themeBtn = document.getElementById("theme-toggle");
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
      root.setAttribute("data-theme", next);
      localStorage.setItem("fastdrop-site-theme", next);
    });
  }

  // Illustrative hero transfer demo
  const segBar = document.getElementById("demo-seg-bar");
  const pctEl = document.getElementById("demo-pct");
  const speedEl = document.getElementById("demo-speed");
  const statusEl = document.getElementById("demo-status");
  const toggleBtn = document.getElementById("demo-toggle");
  const replayBtn = document.getElementById("demo-replay");
  const demoCard = document.getElementById("demo-card");

  if (segBar && pctEl && speedEl && statusEl) {
    for (let i = 0; i < 32; i++) {
      const seg = document.createElement("span");
      seg.className = "seg";
      segBar.appendChild(seg);
    }

    let pct = 64;
    let paused = false;

    const render = () => {
      pctEl.textContent = `${pct}%`;
      const filled = Math.round((pct / 100) * 32);
      Array.from(segBar.children).forEach((el, idx) => {
        el.classList.toggle("filled", idx < filled);
      });
      if (pct >= 100) {
        statusEl.textContent = "COMPLETED · SHA-256 VERIFIED";
        speedEl.textContent = "Complete";
      } else {
        statusEl.textContent = paused ? "PAUSED · ILLUSTRATIVE DEMO" : "TRANSFERRING · ILLUSTRATIVE DEMO";
        speedEl.textContent = paused ? "0.0 MB/s" : "41.3 MB/s";
      }
    };

    render();

    setInterval(() => {
      if (paused || document.hidden || pct >= 100) return;
      pct = Math.min(100, pct + 2);
      render();
    }, 350);

    if (toggleBtn && demoCard) {
      toggleBtn.addEventListener("click", () => {
        paused = !paused;
        demoCard.classList.toggle("paused", paused);
        toggleBtn.querySelector(".fd-btn-content").textContent = paused ? "Resume demo" : "Pause demo";
        render();
      });
    }

    if (replayBtn && demoCard) {
      replayBtn.addEventListener("click", () => {
        paused = false;
        pct = 0;
        demoCard.classList.remove("paused");
        if (toggleBtn) toggleBtn.querySelector(".fd-btn-content").textContent = "Pause demo";
        render();
      });
    }
  }
})();
