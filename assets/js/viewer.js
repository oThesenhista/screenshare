(() => {
  const UI = window.ScreenShareUI;
  let peer;
  let bufferDelayMs = 2000;
  const activeCalls = new Set();

  // Usa o jitter buffer nativo do WebRTC. O navegador trata áudio e vídeo
  // sincronizados com o mesmo alvo; o valor é uma preferência, não garantia.
  function applyBufferToCall(call) {
    const pc = call && (call.peerConnection || call._pc);
    if (!pc || typeof pc.getReceivers !== "function") return { supported: false, applied: 0 };
    const receivers = pc.getReceivers().filter(receiver =>
      receiver && receiver.track && (receiver.track.kind === "audio" || receiver.track.kind === "video")
    );
    let applied = 0;
    for (const receiver of receivers) {
      if (!("jitterBufferTarget" in receiver)) continue;
      try {
        receiver.jitterBufferTarget = bufferDelayMs === 0 ? null : bufferDelayMs;
        applied += 1;
      } catch (error) {
        console.warn("Não foi possível configurar o buffer WebRTC:", error);
      }
    }
    return { supported: applied > 0, applied };
  }

  function updateBufferStatus(result) {
    const status = $("bufferStatus");
    if (!status) return;
    if (!activeCalls.size) {
      status.textContent = "Aguardando";
      status.title = "O buffer será aplicado quando a transmissão conectar";
    } else if (bufferDelayMs === 0) {
      status.textContent = "Padrão";
      status.title = "Buffer nativo do navegador";
    } else if (result && result.supported) {
      status.textContent = `${bufferDelayMs / 1000}s`;
      status.title = "Alvo de buffer solicitado ao WebRTC; o navegador pode ajustar o valor efetivo";
    } else {
      status.textContent = "Não suportado";
      status.title = "Este navegador não expõe o controle de jitter buffer";
    }
  }

  function setBufferDelay(value) {
    const requested = Number(value);
    bufferDelayMs = Number.isFinite(requested) ? Math.max(0, Math.min(4000, requested)) : 2000;
    let anySupported = false;
    for (const call of activeCalls) {
      const result = applyBufferToCall(call);
      anySupported = anySupported || result.supported;
    }
    updateBufferStatus({ supported: anySupported });
    if (bufferDelayMs > 0 && activeCalls.size && !anySupported) {
      UI.toast("Seu navegador não oferece ajuste manual do buffer WebRTC.");
    }
  }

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
      activeCalls.add(call);
      call.answer();
      call.on("stream", remoteStream => {
        // PeerJS já criou os receivers quando o evento stream é emitido.
        // Repetimos a aplicação por alguns instantes para cobrir variações de timing.
        let attempts = 0;
        const applyWhenReady = () => {
          attempts += 1;
          const result = applyBufferToCall(call);
          if (result.supported || attempts >= 8) updateBufferStatus(result);
          else setTimeout(applyWhenReady, 250);
        };
        applyWhenReady();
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
      call.on("close", () => { activeCalls.delete(call); $("video").srcObject = null; UI.setLive(false); UI.setEmpty("Transmissão encerrada", "O apresentador encerrou ou perdeu a conexão."); UI.status("Transmissão encerrada", "error"); });
      call.on("error", err => { activeCalls.delete(call); console.warn(err); UI.status("Falha na transmissão", "error"); });
    });
    peer.on("disconnected", () => UI.status("Sinalização desconectada", "error"));
    peer.on("error", err => { console.error(err); UI.status("Erro de conexão", "error"); UI.setEmpty("Não foi possível conectar", err.message || err.type || "Verifique o link e tente novamente."); });
  }
  function $(id) { return document.getElementById(id); }
  window.ScreenShareViewer = { init, setBufferDelay };
})();
