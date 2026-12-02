(() => {
  const previous = new WeakMap();

  async function applyVideoBitrate(call, kbps) {
    const pc = call && call.peerConnection;
    if (!pc || pc.connectionState === "closed") return false;
    const sender = pc.getSenders().find(s => s.track && s.track.kind === "video");
    if (!sender) return false;

    try {
      const params = sender.getParameters();
      if (!params.encodings || !params.encodings.length) return false;
      params.encodings[0].maxBitrate = Math.max(500, Number(kbps) * 1000);
      params.encodings[0].maxFramerate = Math.min(30, Number(document.getElementById("fps")?.value || 30));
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
    if (!pc || pc.connectionState === "closed") return null;
    const reports = await pc.getStats();
    let bytes = 0, fps = null, width = 0, height = 0, rtt = null;
    let packetsLost = 0, packetsReceived = 0, jitter = null;
    reports.forEach(report => {
      const kind = report.kind || report.mediaType;
      if (report.type === "outbound-rtp" && kind === "video" && !report.isRemote) {
        bytes += report.bytesSent || 0;
        if (report.framesPerSecond != null) fps = Math.max(fps || 0, report.framesPerSecond);
        width = report.frameWidth || width;
        height = report.frameHeight || height;
      }
      if (report.type === "remote-inbound-rtp" && kind === "video") {
        if (report.roundTripTime != null) rtt = report.roundTripTime * 1000;
        if (report.jitter != null) jitter = report.jitter * 1000;
        packetsLost += Math.max(0, report.packetsLost || 0);
        packetsReceived += Math.max(0, report.packetsReceived || 0);
      }
    });

    const now = performance.now();
    const old = previous.get(call);
    previous.set(call, { bytes, now, packetsLost, packetsReceived });
    const countersReset = old && (bytes < old.bytes || packetsLost < old.packetsLost || packetsReceived < old.packetsReceived);
    const bitrate = old && !countersReset && now > old.now
      ? ((bytes - old.bytes) * 8 / (now - old.now)) : null;
    const deltaLost = old && !countersReset ? packetsLost - old.packetsLost : 0;
    const deltaReceived = old && !countersReset ? packetsReceived - old.packetsReceived : 0;
    const deltaTotal = deltaLost + deltaReceived;
    const loss = deltaTotal > 0 ? deltaLost / deltaTotal * 100 : null;

    return { bitrate, fps, resolution: width && height ? `${width}×${height}` : null, rtt, jitter, loss };
  }

  function forget(call) { if (call) previous.delete(call); }
  window.ScreenShareRTC = { applyVideoBitrate, collect, forget };
})();
