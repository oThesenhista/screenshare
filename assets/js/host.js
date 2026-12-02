(() => {
  const UI = window.ScreenShareUI;
  let peer = null, stream = null, statsTimer = null, statsBusy = false;
  const calls = new Map();
  const dataConnections = new Map();
  let adaptiveBitrate = 2800;
  let lastAdaptiveChange = 0;

  function updateCount() { UI.setViewerCount(calls.size); }
  function closeViewer(id) {
    const call = calls.get(id); if (call) { try { call.close(); } catch (_) {} }
    calls.delete(id);
    const conn = dataConnections.get(id); if (conn) { try { conn.close(); } catch (_) {} }
    dataConnections.delete(id); updateCount();
  }
  function stopStats() { if (statsTimer) clearInterval(statsTimer); statsTimer = null; }
  function stopTransmission() {
    stopStats();
    for (const id of [...calls.keys()]) closeViewer(id);
    if (stream) { stream.getTracks().forEach(track => track.stop()); stream = null; }
    $("video").srcObject = null;
    UI.setLive(false); UI.setEmpty("Sua tela aparecerá aqui", "Configure a transmissão e clique em “Iniciar transmissão”.");
    $("startBtn").hidden = false; $("startBtn").disabled = !peer || peer.destroyed;
    $("stopBtn").hidden = true; $("previewState").textContent = "Aguardando início";
    $("switchBtn")?.remove(); // compatibilidade com versões antigas; não há troca de janela.
    UI.notice("Transmissão encerrada.");
    UI.setStats({ note: "As métricas aparecem durante uma transmissão ativa." });
  }
  function makePeer() {
    if (typeof window.Peer !== "function") {
      UI.status("Biblioteca PeerJS ausente", "error");
      UI.notice("Não foi possível carregar vendor/peerjs.min.js. Consulte vendor/README.md.", "error");
      return;
    }
    peer = new Peer(undefined, window.ScreenShareConfig.peer);
    peer.on("open", id => {
      $("shareLink").value = `${location.origin}${location.pathname}?host=${encodeURIComponent(id)}`;
      $("peerIdLabel").textContent = `ID da sala: ${id}`;
      $("copyLink").disabled = false; $("startBtn").disabled = false;
      UI.status("Pronto para transmitir", "connected");
      UI.notice("Conectado ao serviço de sinalização. Você já pode iniciar.", "success");
    });
    peer.on("connection", conn => {
      if (dataConnections.size >= window.ScreenShareConfig.maxViewers) {
        conn.on("open", () => {
          try { conn.send({ type: "busy", message: "A sala atingiu o limite de espectadores." }); } catch (_) {}
          setTimeout(() => conn.close(), 300);
        });
        return;
      }
      dataConnections.set(conn.peer, conn);
      conn.on("open", () => {
        if (stream) sendToViewer(conn.peer);
      });
      conn.on("close", () => closeViewer(conn.peer));
      conn.on("error", err => { console.warn(err); closeViewer(conn.peer); });
    });
    peer.on("disconnected", () => {
      UI.status("Sinalização desconectada", "error");
      UI.notice("A conexão de sinalização caiu. Tentando reconectar…", "error");
      if (!peer.destroyed) setTimeout(() => { if (peer && !peer.destroyed && !peer.open) peer.reconnect(); }, window.ScreenShareConfig.reconnectDelayMs);
    });
    peer.on("error", err => {
      console.error("PeerJS:", err);
      UI.status("Erro de conexão", "error");
      UI.notice(`Falha no serviço de conexão: ${err.type || err.message || "erro desconhecido"}.`, "error");
    });
    peer.on("close", () => UI.status("Desconectado", "error"));
  }
  function sendToViewer(id) {
    if (!stream || !peer || calls.has(id) || calls.size >= window.ScreenShareConfig.maxViewers) return;
    const call = peer.call(id, stream, { metadata: { app: "screenshare", version: "2" } });
    if (!call) return;
    calls.set(id, call); updateCount();
    call.on("close", () => { calls.delete(id); updateCount(); });
    call.on("error", err => { console.warn("Chamada:", err); calls.delete(id); updateCount(); });
    // O peerConnection/sender pode demorar alguns instantes para ficar pronto.
    let attempts = 0;
    const applyWhenReady = async () => {
      attempts += 1;
      const applied = await window.ScreenShareRTC.applyVideoBitrate(call, adaptiveBitrate);
      if (!applied && attempts < 10 && calls.has(id)) setTimeout(applyWhenReady, 300);
    };
    setTimeout(applyWhenReady, 250);
  }
  function startStats() {
    stopStats();
    statsTimer = setInterval(async () => {
      if (statsBusy || !calls.size) return;
      statsBusy = true;
      try {
        const result = await Promise.all([...calls.values()].map(c => window.ScreenShareRTC.collect(c)));
        const valid = result.filter(Boolean);
        if (valid.length) {
          const avg = key => { const values = valid.map(x => x[key]).filter(v => v != null); return values.length ? values.reduce((a,b)=>a+b,0)/values.length : null; };
          const stats = { fps: avg("fps"), bitrate: avg("bitrate"), resolution: valid.find(x=>x.resolution)?.resolution, rtt: avg("rtt"), loss: avg("loss"), note: "Média das conexões ativas; FPS reportado pelo navegador." };
          UI.setStats(stats);
          if ($("autoQuality").checked && stats.loss != null) {
            const configured = Number($("bitrate").value);
            // Escalonamento gradual: pequenas perdas não derrubam a qualidade de imediato.
            const target = stats.loss >= 8 ? Math.min(configured, 1200)
              : stats.loss >= 5 ? Math.min(configured, 1600)
              : stats.loss >= 2.5 ? Math.min(configured, 2100)
              : configured;
            const now = Date.now();
            if (target !== adaptiveBitrate && now - lastAdaptiveChange >= 5000) {
              adaptiveBitrate = target;
              lastAdaptiveChange = now;
              for (const call of calls.values()) window.ScreenShareRTC.applyVideoBitrate(call, adaptiveBitrate);
              UI.notice(`Qualidade adaptada para ${(adaptiveBitrate / 1000).toFixed(1)} Mbps devido às condições da rede.`, "");
            }
          }
        }
      } catch (e) { console.warn("Stats:", e); }
      finally { statsBusy = false; }
    }, window.ScreenShareConfig.statsIntervalMs);
  }
  async function startTransmission() {
    adaptiveBitrate = Number($("bitrate").value);
    if (!peer || !peer.open) { UI.toast("Aguarde a conexão ser estabelecida."); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      UI.notice("Este navegador não oferece captura de tela. Use uma versão atual do Chrome ou Edge em HTTPS.", "error"); return;
    }
    const [requestedWidth, requestedHeight] = $("resolution").value.split("x").map(Number);
    const width = Math.min(1280, requestedWidth);
    const height = Math.min(720, requestedHeight);
    const fps = Math.min(30, Number($("fps").value));
    try {
      UI.notice("Aguardando você selecionar a tela ou janela…");
      const includeAudio = $("includeAudio").checked;
      const captureOptions = {
        video: { width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: fps, max: fps } },
        // Solicita áudio, mas orienta navegadores compatíveis a capturar somente
        // o áudio originado na janela escolhida, nunca o áudio geral do desktop.
        audio: includeAudio ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : false,
        selfBrowserSurface: "exclude",
        systemAudio: "exclude",
        windowAudio: includeAudio ? "window" : "exclude"
      };
      const captured = await navigator.mediaDevices.getDisplayMedia(captureOptions);
      const videoTrack = captured.getVideoTracks()[0];
      if (!videoTrack) throw new Error("O navegador não retornou uma faixa de vídeo.");
      // Compartilhamento de tela prioriza detalhe/legibilidade de texto, não movimento.
      try { videoTrack.contentHint = "detail"; } catch (_) {}
      try {
        await videoTrack.applyConstraints({ width: { max: 1280 }, height: { max: 720 }, frameRate: { max: 30 } });
      } catch (constraintError) {
        console.warn("O navegador não aplicou todos os limites de captura:", constraintError);
      }
      videoTrack.addEventListener("ended", stopTransmission, { once: true });
      stream = captured;
      $("video").srcObject = stream; $("video").muted = true; $("video").controls = false;
      await $("video").play().catch(() => {});
      UI.hideEmpty(); UI.setLive(true);
      $("previewState").textContent = "Transmitindo sua tela";
      $("startBtn").hidden = true; $("stopBtn").hidden = false;
      $("stageResolution").textContent = `${videoTrack.getSettings().width || width}×${videoTrack.getSettings().height || height}`;
      $("stageFps").textContent = `${videoTrack.getSettings().frameRate || fps} FPS`;
      const audioTracks = captured.getAudioTracks();
      if (audioTracks.length) {
        const videoSettings = videoTrack.getSettings();
        const surface = videoSettings.displaySurface || "origem selecionada";
        UI.notice(`Captura iniciada (${surface}) com faixa de áudio. O navegador foi orientado a priorizar o áudio da janela e excluir o áudio geral do sistema; confirme o resultado no teste.`, "success");
        console.info("Screen Share — fonte capturada:", { displaySurface: surface, audioTracks: audioTracks.length, audioSettings: audioTracks[0].getSettings?.() || {} });
      } else {
        UI.notice("Tela capturada sem áudio. Este navegador/sistema não disponibilizou áudio para a janela escolhida. Tente compartilhar uma aba do Chrome se precisar de áudio.", "");
      }
      for (const id of dataConnections.keys()) sendToViewer(id);
      UI.notice(`Transmissão ativa. Até ${window.ScreenShareConfig.maxViewers} espectadores; o limite real depende do upload e da rede.`, "success");
      startStats();
    } catch (error) {
      console.error(error);
      if (error.name !== "NotAllowedError") UI.notice(`Não foi possível iniciar: ${error.message || error}`, "error");
      else UI.notice("Captura cancelada pelo usuário.");
    }
  }
  function $(id) { return document.getElementById(id); }
  function setBitrate(value) {
    adaptiveBitrate = Number(value);
    lastAdaptiveChange = Date.now();
    for (const call of calls.values()) window.ScreenShareRTC.applyVideoBitrate(call, adaptiveBitrate);
  }
  window.ScreenShareHost = { init: makePeer, start: startTransmission, stop: stopTransmission, setBitrate, get peer() { return peer; } };
})();
