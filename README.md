# ScreenShare P2P — versão modular

## Estrutura
- `index.html`: estrutura da aplicação.
- `assets/css/styles.css`: layout, painel lateral minimizável e responsividade.
- `assets/js/config.js`: configuração PeerJS, ICE, limite de espectadores e intervalos.
- `assets/js/ui.js`: funções da interface.
- `assets/js/rtc.js`: bitrate e coleta de estatísticas WebRTC.
- `assets/js/host.js`: lógica do apresentador/captura.
- `assets/js/viewer.js`: lógica do espectador.
- `assets/js/app.js`: inicialização e eventos.
- `vendor/`: dependências locais.

## Instalação
1. Coloque `peerjs.min.js` em `vendor/` conforme `vendor/README.md`.
2. Publique a pasta inteira no GitHub Pages.
3. Acesse o site por HTTPS.
4. Abra o site sem parâmetros para transmitir. O link gerado com `?host=ID` é o link dos espectadores.

## Observações importantes
- A captura de tela exige contexto seguro (HTTPS ou localhost) e permissão explícita do usuário.
- O navegador decide se disponibiliza áudio na captura. Marcar “Solicitar áudio” não garante que o áudio será retornado.
- A biblioteca PeerJS é local, mas a sinalização está configurada para o serviço público PeerJS Cloud. Para eliminar também essa dependência será necessário hospedar um servidor PeerServer próprio.
- O projeto usa P2P mesh: cada espectador recebe um fluxo direto do apresentador. O limite configurado é 10, mas isso não garante dez espectadores com boa qualidade. O upload do apresentador cresce aproximadamente de forma linear com o número de espectadores. O perfil equilibrado usa 2,8 Mbps por conexão (aproximadamente 28 Mbps para dez espectadores, mais overhead); o perfil de 3,5 Mbps pode exigir aproximadamente 35 Mbps para dez espectadores.
- STUN sozinho não garante conectividade em todas as redes. Para redes com CGNAT/NAT restritivo, configure um servidor TURN próprio no mesmo arquivo.
- Métricas WebRTC variam por navegador. Algumas estatísticas podem aparecer como indisponíveis.
- A opção de troca de janela foi removida intencionalmente; para trocar a origem, encerre e inicie uma nova captura.


## Limites de captura desta versão
- A interface limita a captura a 1280×720 e no máximo 30 FPS.
- O áudio é solicitado junto com `getDisplayMedia`. O navegador apresenta as fontes disponíveis; o usuário deve marcar a opção de compartilhar áudio no seletor. Captura de áudio de janela específica não é garantida em todos os navegadores/sistemas. O site não consegue forçar uma fonte de áudio que o navegador não disponibilize.
- Para compartilhar o áudio de uma janela, use a opção de janela no seletor e verifique se o navegador oferece a caixa de áudio. Em muitos cenários, o áudio de aba é mais amplamente suportado que áudio de janela/desktop.

## Perfil de qualidade equilibrada
- Bitrate padrão: 2,8 Mbps por espectador; opções de 3,5, 2,0 e 1,2 Mbps.
- A captura limita a imagem a 1280×720 e 30 FPS, quando o navegador respeita as constraints.
- A faixa de vídeo usa `contentHint = "detail"` para priorizar legibilidade de texto e interfaces.
- O encoder recebe preferência `maintain-resolution`, quando suportada, para tentar preservar resolução e reduzir FPS antes de reduzir a imagem.
- A adaptação automática avalia perda de pacotes e RTT de cada espectador separadamente; reduz o bitrate em degraus após sinais repetidos de degradação e recupera gradualmente quando a conexão melhora. Uma conexão ruim não reduz diretamente a qualidade dos demais espectadores.
- O host tenta restabelecer uma chamada de mídia interrompida até três vezes quando o canal de controle com o espectador continua ativo. Estados ICE/WebRTC com falha são monitorados; estados desconectados recebem uma pequena janela de tolerância antes da recuperação.
- O espectador recebe uma mensagem explícita quando a sala está cheia. As estatísticas descartam amostras quando os contadores WebRTC reiniciam e exibem jitter médio quando disponível.
- A qualidade efetiva depende do navegador, codec, upload do apresentador, rede de cada espectador e suporte do navegador às preferências WebRTC.


## Buffer de reprodução do espectador
- O espectador pode escolher buffer nativo desligado, 1, 2, 3 ou 4 segundos no próprio player. O padrão é 2 segundos.
- O recurso configura `RTCRtpReceiver.jitterBufferTarget` no receiver de áudio e vídeo para influenciar a margem de reprodução e reduzir interrupções causadas por jitter. O navegador mantém a sincronização A/V.
- O valor é uma preferência para o jitter buffer, não um atraso fixo garantido e não recupera pacotes perdidos por falta de banda. A aplicação efetiva depende do navegador.
- O padrão WebRTC limita esse alvo a 4000 ms; por isso, a opção máxima é 4 segundos, não 5. Navegadores sem suporte mantêm o buffer automático padrão.
- A configuração é local e independente para cada espectador; não altera a transmissão do apresentador nem os demais espectadores.


## Preview de compartilhamento no Discord
- O `index.html` inclui metadados Open Graph e Twitter Card renderizados diretamente no HTML, para que o Discordbot consiga lê-los sem executar JavaScript.
- A imagem social está em `assets/images/screenshare-discord-preview.png` (1200×630) e é servida publicamente pelo GitHub Pages.
- Também foi incluído um payload `discord:component-embed` estático, conforme a documentação de Component Embeds do Discord. Se o cliente/crawler não suportar esse formato, os metadados Open Graph continuam como fallback.
- O preview é genérico: o GitHub Pages entrega o mesmo HTML para todos os links e não consegue inserir dinamicamente o ID da sala, status ao vivo ou quantidade de espectadores no cartão. O URL original com `?host=ID` continua sendo o link clicável da mensagem e abre a sala correta.
- Após publicar, teste o endereço no [Discord Embed Debugger](https://discord.com/developers/embeds). O Discord pode manter previews em cache; para testar imediatamente, envie temporariamente o link com um parâmetro extra, por exemplo `?host=ID&preview=2` (o app ignora o parâmetro extra).
