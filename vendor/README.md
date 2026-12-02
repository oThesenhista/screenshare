# Dependência local: PeerJS

O HTML foi preparado para carregar `vendor/peerjs.min.js` localmente, sem CDN em tempo de execução.

**Arquivo necessário:** PeerJS 1.5.2 (distribuição browser minificada), licença MIT.

Baixe o arquivo `peerjs.min.js` da distribuição oficial PeerJS 1.5.2 e coloque-o nesta pasta com exatamente este nome:

`vendor/peerjs.min.js`

Página da versão: https://cdnjs.com/libraries/peerjs/1.5.2

O ambiente de criação desta entrega não conseguiu baixar o binário JavaScript do CDN (falha de rede/DNS). Por isso, não incluí um arquivo falso ou incompleto. O restante do projeto não carrega bibliotecas de CSS/JS externas. O serviço de sinalização PeerJS continua remoto e está configurado em `assets/js/config.js`; hospedar a biblioteca local não elimina essa dependência de sinalização.
