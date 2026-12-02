(() => {
  const previous = new Map();

  async function applyVideoBitrate(call, kbps) {
    const pc = call && call.peerConnection;
    if (!pc) return false;
    const sender = pc.getSenders().find(s => s.track && s.track.kind === "video");
    if (!sender) return false;

    try {
      const params = sender.getParameters();
      if (!params.encodings || !params.encodings.length) return false;
      params.encodings[0].maxBitrate = Math.max(500, Number(kbps) * 1000);
      params.encodings[0].maxFramerate = Math.min(30, Number(document.getElementById("fps")?.value || 30));
      // Para compartilhamento de tela, prioriza manter a resolução legível em vez de
      // reduzir agressivamente a imagem quando a rede oscila.
      if ("degradationPreference" in params) params.degradationPreference = "maintain-resolution";
      await sender.setParameters(params);
      return true;
    } catch (error) {
      console.warn("Não foi possível aplicar os parâmetros de vídeo:", error);
      return false;
    }
  }

  async function collect(call) {
    const pc = call && call.peerConnection;
    if (!pc) return null;
    const reports = await pc.getStats();
    let bytes = 0, frames = 0, width = 0, height = 0, rtt = null;
    let packetsLost = 0, packetsReceived = 0;
    reports.forEach(report => {
      if (report.type === "outbound-rtp" && report.kind === "video" && !report.isRemote) {
        bytes += report.bytesSent || 0;
        frames += report.framesPerSecond || 0;
        width = report.frameWidth || width;
        height = report.frameHeight || height;
      }
      if (report.type === "remote-inbound-rtp" && report.kind === "video") {
        if (report.roundTripTime != null) rtt = report.roundTripTime * 1000;
        packetsLost += report.packetsLost || 0;
        packetsReceived += report.packetsReceived || 0;
      }
    });

    const key = call.peer;
    const now = performance.now();
    const old = previous.get(key);
    previous.set(key, { bytes, now, packetsLost, packetsReceived });
    const bitrate = old && now > old.now ? ((bytes - old.bytes) * 8 / (now - old.now)) : null;

    // Calcula perda no intervalo entre leituras, em vez de usar o acumulado da sessão.
    const deltaLost = old ? Math.max(0, packetsLost - old.packetsLost) : 0;
    const deltaReceived = old ? Math.max(0, packetsReceived - old.packetsReceived) : 0;
    const deltaTotal = deltaLost + deltaReceived;
    const loss = deltaTotal > 0 ? deltaLost / deltaTotal * 100 : null;

    return {
      bitrate: bitrate == null ? null : bitrate,
      fps: frames || null,
      resolution: width && height ? `${width}×${height}` : null,
      rtt,
      loss
    };
  }

  window.ScreenShareRTC = { applyVideoBitrate, collect };
})();
