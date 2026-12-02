/* Configurações centrais do projeto. Ajuste TURN aqui quando tiver credenciais próprias. */
window.ScreenShareConfig = Object.freeze({
  peerJsVersion: "1.5.2",
  peer: {
    // PeerJS Cloud é usado para sinalização nesta primeira versão.
    // A biblioteca é local; o serviço de sinalização ainda é remoto.
    host: "0.peerjs.com",
    port: 443,
    path: "/",
    secure: true,
    debug: 1,
    config: {
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" }
        // Exemplo TURN (recomendado para redes restritivas):
        // { urls: "turn:turn.seudominio.com:3478", username: "USUARIO", credential: "SENHA" }
      ],
      sdpSemantics: "unified-plan"
    }
  },
  maxViewers: 10,
  statsIntervalMs: 1500,
  reconnectDelayMs: 2500
});
