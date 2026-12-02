(() => {
  const UI = window.ScreenShareUI;
  let peer = null, stream = null, statsTimer = null, statsBusy = false;
  let reconnectTimer = null;
  const calls = new Map();
  const dataConnections = new Map();
  const qualityByViewer = new Map();
  const retryAttempts = new Map();
  let configuredBitrate = 2800;

  function updateCount() { UI.setViewerCount(calls.size); }
  function clearReconnectTimer() { if (reconnectTimer) clearTimeout(reconnectTimer); reconnectTimer = null; }
  function closeViewer(id) {
    const call = calls.get(id);
    calls.delete(id);
    if (call) { window.ScreenShareRTC.forget(call); try { call.close(); } catch (_) {} }
    const conn = dataConnections.get(id);
    dataConnections.delete(id);
    if (conn && conn.open) { try { conn.close(); } catch (_) {} }
    qualityByViewer.delete(id);
    retryAttempts.delete(id);
    updateCount();
  }
  function stopStats() { if (statsTimer) clearInterval(statsTimer); statsTimer = null; }
  function stopTransmission() {
    stopStats();
    for (const id of [...new Set([...calls.keys(), ...dataConnections.keys()])]) closeViewer(id);
    if (stream) { stream.getTracks().forEach(track => track.stop()); stream = null; }
    $("video").srcObject = null;
    UI.setLive(false); UI.setEmpty("Sua tela aparecerá aqui", "Configure a transmissão e clique em “Iniciar transmissão”.");
    $("startBtn").hidden = false; $("startBtn").disabled = !peer || peer.destroyed;
    $("stopBtn").hidden = true; $("previewState").textContent = "Aguardando início";
    $("switchBtn")?.remove();
    UI.notice("Transmissão encerrada.");
    UI.setStats({ note: "As métricas aparecem durante uma transmissão ativa." });
  }
  function scheduleReconnect() {
    clearReconnectTimer();
    reconnectTimer = setTimeout(() => {
      if (peer && !peer.destroyed && !peer.open) {
        try { peer.reconnect(); } catch (error) { console.warn("Reconexão PeerJS:", error); }
      }
    }, window.ScreenShareConfig.reconnectDelayMs);
  }
  function makePeer() {
    if (typeof window.Peer !== "function") {
      UI.status("Biblioteca PeerJS ausente", "error");
      UI.notice("Não foi possível carregar vendor/peerjs.min.js. Consulte vendor/README.md.", "error");
      return;
    }
    peer = new Peer(undefined, window.ScreenShareConfig.peer);
    peer.on("open", id => {
      clearReconnectTimer();
      $("shareLink").value = `${location.origin}${location.pathname}?host=${encodeURIComponent(id)}`;
      $("peerIdLabel").textContent = `ID da sala: ${id}`;
      $("copyLink").disabled = false; $("startBtn").disabled = false;
      UI.status("Pronto para transmitir", "connected");
      UI.notice("Conectado ao serviço de sinalização. Você já pode iniciar.", "success");
    });
    peer.on("connection", conn => {
      const id = conn.peer;
      if (dataConnections.size >= window.ScreenShareConfig.maxViewers || dataConnections.has(id)) {
        conn.on("open", () => {
          try { conn.send({ type: dataConnections.has(id) ? "duplicate" : "busy", message: dataConnections.has(id) ? "Já existe uma conexão para este espectador." : "A sala atingiu o limite de espectadores." }); } catch (_) {}
          setTimeout(() => { try { conn.close(); } catch (_) {} }, 500);
        });
        return;
      }
      dataConnections.set(id, conn);
      conn.on("open", () => { if (stream) sendToViewer(id); });
      conn.on("close", () => closeViewer(id));
      conn.on("error", err => { console.warn("Canal de controle:", err); closeViewer(id); });
    });
    peer.on("disconnected", () => {
      UI.status("Sinalização desconectada", "error");
      UI.notice("A conexão de sinalização caiu. Tentando reconectar…", "error");
      if (!peer.destroyed) scheduleReconnect();
    });
    peer.on("error", err => {
      console.error("PeerJS:", err);
      UI.status("Erro de conexão", "error");
      UI.notice(`Falha no serviço de conexão: ${err.type || err.message || "erro desconhecido"}.`, "error");
    });
    peer.on("close", () => { clearReconnectTimer(); UI.status("Desconectado", "error"); });
  }
  function sendToViewer(id) {
    const conn = dataConnections.get(id);
    if (!stream || !peer || !conn || !conn.open || calls.has(id) || calls.size >= window.ScreenShareConfig.maxViewers) return;
    const call = peer.call(id, stream, { metadata: { app: "screenshare", version: "2" } });
    if (!call) return;
    calls.set(id, call);
    if (!retryAttempts.has(id)) retryAttempts.set(id, 0);
    qualityByViewer.set(id, { bitrate: configuredBitrate, lastChange: 0, goodSamples: 0, badSamples: 0 });
    updateCount();
    let retryScheduled = false;
    const removeCall = () => {
      if (calls.get(id) !== call) return;
      calls.delete(id); window.ScreenShareRTC.forget(call); qualityByViewer.delete(id); updateCount();
      const control = dataConnections.get(id);
      const attemptsSoFar = retryAttempts.get(id) || 0;
      if (!retryScheduled && stream && control && control.open && attemptsSoFar < 3) {
        retryScheduled = true;
        retryAttempts.set(id, attemptsSoFar + 1);
        setTimeout(() => {
          if (stream && dataConnections.get(id) === control && control.open && !calls.has(id)) sendToViewer(id);
        }, Math.min(8000, 1500 * (attemptsSoFar + 1)));
      }
    };
    call.on("close", removeCall);
    call.on("error", err => { console.warn(`Chamada com ${id}:`, err); removeCall(); });
    let attempts = 0;
    let monitoredPC = null;
    let disconnectedTimer = null;
    const monitorConnection = () => {
      const pc = call.peerConnection;
      if (!pc || pc === monitoredPC || typeof pc.addEventListener !== "function") return;
      monitoredPC = pc;
      const checkState = () => {
        if (pc.connectionState === "failed" || pc.iceConnectionState === "failed") {
          try { call.close(); } catch (_) {}
          return;
        }
        if (pc.connectionState === "connected" || pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed") {
          if (disconnectedTimer) clearTimeout(disconnectedTimer);
          disconnectedTimer = null;
        } else if (pc.connectionState === "disconnected" || pc.iceConnectionState === "disconnected") {
          if (!disconnectedTimer) disconnectedTimer = setTimeout(() => {
            disconnectedTimer = null;
            if (pc.connectionState === "disconnected" || pc.iceConnectionState === "disconnected") {
              try { call.close(); } catch (_) {}
            }
          }, 5000);
        }
      };
      pc.addEventListener("connectionstatechange", checkState);
      pc.addEventListener("iceconnectionstatechange", checkState);
      checkState();
    };
    const applyWhenReady = async () => {
      if (calls.get(id) !== call) return;
      attempts += 1;
      monitorConnection();
      const state = qualityByViewer.get(id);
      const applied = await window.ScreenShareRTC.applyVideoBitrate(call, state ? state.bitrate : configuredBitrate);
      if (!applied && attempts < 12 && calls.get(id) === call) setTimeout(applyWhenReady, 300);
    };
    setTimeout(applyWhenReady, 250);
  }
  async function adaptViewerQuality(id, stats) {
    const state = qualityByViewer.get(id);
    const call = calls.get(id);
    if (!state || !call) return;
    if (!$("autoQuality").checked) {
      if (state.bitrate !== configuredBitrate) {
        state.bitrate = configuredBitrate;
        await window.ScreenShareRTC.applyVideoBitrate(call, configuredBitrate);
      }
      state.goodSamples = 0; state.badSamples = 0;
      return;
    }
    const now = Date.now();
    const hasNetworkMetric = stats.loss != null || stats.rtt != null;
    const poor = (stats.loss != null && stats.loss >= 3) || (stats.rtt != null && stats.rtt >= 450);
    const good = hasNetworkMetric && (stats.loss == null || stats.loss < 1.2) && (stats.rtt == null || stats.rtt < 250);
    state.badSamples = poor ? state.badSamples + 1 : 0;
    state.goodSamples = good ? state.goodSamples + 1 : 0;
    if (now - state.lastChange < 7000) return;
    let next = state.bitrate;
    if (state.badSamples >= 2) {
      next = Math.max(800, Math.min(configuredBitrate, Math.round(state.bitrate * 0.8 / 100) * 100));
      state.badSamples = 0; state.goodSamples = 0;
    } else if (state.goodSamples >= 5 && state.bitrate < configuredBitrate) {
      next = Math.min(configuredBitrate, state.bitrate + 200);
      state.goodSamples = 0;
    }
    if (next !== state.bitrate) {
      state.bitrate = next; state.lastChange = now;
      await window.ScreenShareRTC.applyVideoBitrate(call, next);
      UI.notice(`Qualidade ajustada individualmente para um espectador: ${(next / 1000).toFixed(1)} Mbps.`, "");
    }
  }
  function startStats() {
    stopStats();
    statsTimer = setInterval(async () => {
      if (statsBusy || !calls.size) return;
      statsBusy = true;
      try {
        const entries = [...calls.entries()];
        const result = await Promise.all(entries.map(async ([id, call]) => ({ id, stats: await window.ScreenShareRTC.collect(call) })));
        const valid = result.filter(item => item.stats);
        for (const item of valid) await adaptViewerQuality(item.id, item.stats);
        if (valid.length) {
          const avg = key => { const values = valid.map(x => x.stats[key]).filter(v => v != null); return values.length ? values.reduce((a,b)=>a+b,0)/values.length : null; };
          const stats = {
            fps: avg("fps"), bitrate: avg("bitrate"),
            resolution: valid.find(x => x.stats.resolution)?.stats.resolution,
            rtt: avg("rtt"), loss: avg("loss"),
            note: `Médias das conexões ativas. Jitter médio: ${avg("jitter") == null ? "indisponível" : `${avg("jitter").toFixed(1)} ms`}. Bitrate adaptado individualmente.`
          };
          UI.setStats(stats);
        }
      } catch (e) { console.warn("Stats:", e); }
      finally { statsBusy = false; }
    }, window.ScreenShareConfig.statsIntervalMs);
  }
  async function startTransmission() {
    configuredBitrate = Number($("bitrate").value);
    if (!peer || !peer.open) { UI.toast("Aguarde a conexão ser estabelecida."); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      UI.notice("Este navegador não oferece captura de tela. Use uma versão atual do Chrome ou Edge em HTTPS.", "error"); return;
    }
    const [requestedWidth, requestedHeight] = $("resolution").value.split("x").map(Number);
    const width = Math.min(1280, requestedWidth), height = Math.min(720, requestedHeight);
    const fps = Math.min(30, Number($("fps").value));
    try {
      UI.notice("Aguardando você selecionar a tela ou janela…");
      const includeAudio = $("includeAudio").checked;
      const captureOptions = {
        video: { width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: fps, max: fps } },
        audio: includeAudio ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : false,
        selfBrowserSurface: "exclude", systemAudio: "exclude", windowAudio: includeAudio ? "window" : "exclude"
      };
      const captured = await navigator.mediaDevices.getDisplayMedia(captureOptions);
      const videoTrack = captured.getVideoTracks()[0];
      if (!videoTrack) throw new Error("O navegador não retornou uma faixa de vídeo.");
      try { videoTrack.contentHint = "detail"; } catch (_) {}
      try { await videoTrack.applyConstraints({ width: { max: 1280 }, height: { max: 720 }, frameRate: { max: 30 } }); }
      catch (constraintError) { console.warn("O navegador não aplicou todos os limites de captura:", constraintError); }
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
        const surface = videoTrack.getSettings().displaySurface || "origem selecionada";
        UI.notice(`Captura iniciada (${surface}) com faixa de áudio. O navegador foi orientado a priorizar o áudio da janela; confirme a origem no teste.`, "success");
        console.info("Screen Share — fonte capturada:", { displaySurface: surface, audioTracks: audioTracks.length, audioSettings: audioTracks[0].getSettings?.() || {} });
      } else UI.notice("Tela capturada sem áudio. Este navegador/sistema não disponibilizou áudio para a origem escolhida.", "");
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
    configuredBitrate = Number(value);
    for (const [id, call] of calls) {
      const state = qualityByViewer.get(id);
      if (state) { state.bitrate = configuredBitrate; state.lastChange = Date.now(); state.goodSamples = 0; state.badSamples = 0; }
      window.ScreenShareRTC.applyVideoBitrate(call, configuredBitrate);
    }
  }
  window.ScreenShareHost = { init: makePeer, start: startTransmission, stop: stopTransmission, setBitrate, get peer() { return peer; } };
})();
