(() => {
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const hostId = params.get("host");
  const isViewer = Boolean(hostId);
  $("startBtn").addEventListener("click", () => window.ScreenShareHost.start());
  $("stopBtn").addEventListener("click", () => window.ScreenShareHost.stop());
  $("copyLink").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("shareLink").value); window.ScreenShareUI.toast("Link copiado!"); }
    catch (_) { $("shareLink").select(); document.execCommand("copy"); window.ScreenShareUI.toast("Link copiado!"); }
  });
  const video = $("video");
  const stage = $("videoStage");
  const playPauseBtn = $("playPauseBtn");
  function updatePlayButton() {
    const paused = video.paused;
    playPauseBtn.textContent = paused ? "▶" : "Ⅱ";
    playPauseBtn.title = paused ? "Reproduzir" : "Pausar";
    playPauseBtn.setAttribute("aria-label", paused ? "Reproduzir" : "Pausar reprodução");
  }
  playPauseBtn.addEventListener("click", async () => {
    try {
      if (video.paused) { await video.play(); }
      else { video.pause(); }
    } catch (_) { window.ScreenShareUI.toast("Não foi possível reproduzir o vídeo."); }
    updatePlayButton();
  });
  video.addEventListener("play", updatePlayButton);
  video.addEventListener("pause", updatePlayButton);
  $("fullscreenBtn").addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (stage.requestFullscreen) await stage.requestFullscreen();
      else window.ScreenShareUI.toast("Tela cheia não disponível neste navegador.");
    } catch (_) { window.ScreenShareUI.toast("Tela cheia não disponível neste navegador."); }
  });
  const windowedBtn = $("windowedFullscreenBtn");
  function setWindowedFullscreen(enabled) {
    stage.classList.toggle("windowed-fullscreen", enabled);
    windowedBtn.textContent = enabled ? "▢" : "▣";
    windowedBtn.title = enabled ? "Sair do fullscreen dentro do site" : "Expandir player na página";
    windowedBtn.setAttribute("aria-label", windowedBtn.title);
    document.body.classList.toggle("player-windowed-open", enabled);
  }
  windowedBtn.addEventListener("click", () => setWindowedFullscreen(!stage.classList.contains("windowed-fullscreen")));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && stage.classList.contains("windowed-fullscreen")) setWindowedFullscreen(false);
  });
  document.addEventListener("fullscreenchange", () => {
    if (document.fullscreenElement === stage) stage.classList.remove("windowed-fullscreen");
  });
  $("pipBtn").addEventListener("click", async () => {
    try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else await $("video").requestPictureInPicture(); }
    catch (_) { window.ScreenShareUI.toast("Picture-in-Picture não disponível."); }
  });
  updatePlayButton();
  $("bitrate").addEventListener("change", () => {
    if (window.ScreenShareHost) window.ScreenShareHost.setBitrate($("bitrate").value);
    window.ScreenShareUI.toast("Limite de bitrate atualizado.");
  });
  if (isViewer) window.ScreenShareViewer.init(hostId);
  else window.ScreenShareHost.init();
})();
