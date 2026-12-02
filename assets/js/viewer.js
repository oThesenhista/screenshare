(() => {
  const UI = window.ScreenShareUI;
  let peer;
  function init(hostId) {
    document.body.classList.add("viewer-mode");
    $("hostSettings").hidden = true;
    $("pageTitle").textContent = "Assistir transmissão";
    $("previewTitle").textContent = "Transmissão ao vivo";
    $("modeTag").textContent = "ESPECTADOR";
    $("emptyTitle").textContent = "Aguardando o apresentador";
    $("emptyDescription").textContent = "A transmissão aparecerá aqui assim que o apresentador iniciar.";
    $("previewState").textContent = "Conectando à sala…";
    $("shareLink").value = `${location.origin}${location.pathname}?host=${encodeURIComponent(hostId)}`;
    $("copyLink").disabled = false;
    $("peerIdLabel").textContent = `Sala: ${hostId}`;
    const shareLabel = $("connectionPanel").querySelector(".share-inline-label span:last-child");
    if (shareLabel) shareLabel.textContent = "Link desta transmissão";
    $("viewerCount").textContent = "Modo espectador";
    if (typeof window.Peer !== "function") { UI.status("Biblioteca PeerJS ausente", "error"); UI.setEmpty("Biblioteca não carregada", "O arquivo vendor/peerjs.min.js está ausente."); return; }
    peer = new Peer(undefined, window.ScreenShareConfig.peer);
    peer.on("open", () => { UI.status("Conectando ao apresentador", "connecting"); peer.connect(hostId); });
    peer.on("call", call => {
      call.answer();
      call.on("stream", remoteStream => {
        $("video").srcObject = remoteStream;
        $("video").muted = false;
        $("video").volume = 0.8;
        $("video").play().then(() => UI.hideEmpty()).catch(() => {
          $("emptyTitle").textContent = "Clique para reproduzir";
          $("emptyDescription").textContent = "O navegador bloqueou a reprodução automática.";
          $("emptyState").hidden = false;
          $("emptyState").onclick = () => $("video").play().then(() => UI.hideEmpty());
        });
        $("video").controls = false;
        $("pipBtn").hidden = !document.pictureInPictureEnabled;
        $("previewState").textContent = "Recebendo transmissão";
        UI.status("Recebendo vídeo", "connected"); UI.setLive(true);
        $("stageResolution").textContent = `${remoteStream.getVideoTracks()[0]?.getSettings().width || "—"}×${remoteStream.getVideoTracks()[0]?.getSettings().height || "—"}`;
      });
      call.on("close", () => { $("video").srcObject = null; UI.setLive(false); UI.setEmpty("Transmissão encerrada", "O apresentador encerrou ou perdeu a conexão."); UI.status("Transmissão encerrada", "error"); });
      call.on("error", err => { console.warn(err); UI.status("Falha na transmissão", "error"); });
    });
    peer.on("disconnected", () => UI.status("Sinalização desconectada", "error"));
    peer.on("error", err => { console.error(err); UI.status("Erro de conexão", "error"); UI.setEmpty("Não foi possível conectar", err.message || err.type || "Verifique o link e tente novamente."); });
  }
  function $(id) { return document.getElementById(id); }
  window.ScreenShareViewer = { init };
})();
