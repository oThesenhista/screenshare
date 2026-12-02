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

  // Volume is local to this viewer; it does not change the host's outgoing audio.
  const volumeBtn = $("volumeBtn");
  const volumeSlider = $("volumeSlider");
  video.volume = 0.8;
  function updateVolumeControls() {
    const muted = video.muted || video.volume === 0;
    volumeBtn.textContent = muted ? "🔇" : video.volume < 0.5 ? "🔉" : "🔊";
    volumeBtn.title = muted ? "Ativar áudio" : "Silenciar";
    volumeBtn.setAttribute("aria-label", volumeBtn.title);
    volumeSlider.value = muted ? "0" : String(video.volume);
  }
  volumeBtn.addEventListener("click", () => {
    video.muted = !video.muted;
    if (!video.muted && video.volume === 0) video.volume = 0.8;
    updateVolumeControls();
  });
  volumeSlider.addEventListener("input", () => {
    video.volume = Number(volumeSlider.value);
    video.muted = video.volume === 0;
    updateVolumeControls();
  });
  video.addEventListener("volumechange", updateVolumeControls);
  updateVolumeControls();

  const bufferSelect = $("bufferSelect");
  const bufferStatus = document.createElement("span");
  bufferStatus.id = "bufferStatus";
  bufferStatus.className = "buffer-status";
  bufferStatus.textContent = "2s";
  bufferSelect.closest(".buffer-controls").appendChild(bufferStatus);
  bufferSelect.addEventListener("change", () => {
    if (window.ScreenShareViewer) window.ScreenShareViewer.setBufferDelay(bufferSelect.value);
  });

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
