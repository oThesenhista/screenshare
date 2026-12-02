(() => {
  const $ = (id) => document.getElementById(id);
  let toastTimer;
  window.ScreenShareUI = {
    $,
    toast(message) {
      const el = $("toast"); el.textContent = message; el.classList.add("show");
      clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 2300);
    },
    status(message, state = "connecting") {
      const el = $("connectionStatus"); el.querySelector("span").textContent = message;
      el.classList.toggle("connected", state === "connected");
      el.classList.toggle("error", state === "error");
    },
    notice(message, kind = "") {
      const el = $("hostNotice"); el.textContent = message; el.className = `notice ${kind}`;
    },
    setLive(live) {
      $("liveIndicator").classList.toggle("visible", live);
      $("stageOverlay").classList.toggle("visible", live);
    },
    setEmpty(title, description) {
      $("emptyTitle").textContent = title; $("emptyDescription").textContent = description;
      $("emptyState").hidden = false;
    },
    hideEmpty() { $("emptyState").hidden = true; },
    setViewerCount(count) {
      $("viewerCount").textContent = `${count} ${count === 1 ? "espectador" : "espectadores"}`;
      $("statConnections").textContent = String(count);
    },
    setStats(stats) {
      $("statFps").textContent = stats.fps == null ? "—" : `${stats.fps.toFixed(1)}`;
      $("statBitrate").textContent = stats.bitrate == null ? "—" : `${stats.bitrate.toFixed(0)} kbps`;
      $("statResolution").textContent = stats.resolution || "—";
      $("statRtt").textContent = stats.rtt == null ? "—" : `${stats.rtt.toFixed(0)} ms`;
      $("statLoss").textContent = stats.loss == null ? "—" : `${stats.loss.toFixed(2)}%`;
      $("statsFoot").textContent = stats.note || "Métricas coletadas pelo navegador.";
      if (stats.resolution) $("stageResolution").textContent = stats.resolution;
      if (stats.fps != null) $("stageFps").textContent = `${stats.fps.toFixed(0)} FPS`;
    }
  };
})();
