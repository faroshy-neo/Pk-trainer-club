# PK Trainer Center — Windows (.exe)

App desktop Windows (Electron) do PK Trainer Center, versão **2.5.5**,
sincronizado com o site em 2026-12-30.

## O que tem aqui

- `main.js` — janela Electron; serve o `app.html` embutido num servidor
  local em `127.0.0.1` (portas 48721–48725), então o app roda offline e o
  `localStorage` tem origem estável.
- `package.json` — configuração do electron-builder (alvo Windows x64).
- `installer.nsi` — instalador NSIS em português (atalhos no Menu Iniciar
  e na Área de Trabalho, desinstalador).
- `app-icon.png` / `app-icon.ico` — ícone do aplicativo (quadradinho com
  borda azul, fundo transparente fora da borda).
- `installer-icon.png` / `installer-icon.ico` — ícone do instalador.

O `app.html` (o site exportado num arquivo único) **não** fica no
repositório; ele vai embutido no instalador publicado na release
[v2.5.5](https://github.com/faroshy-neo/Pk-trainer-club/releases/tag/v2.5.5).

## Novidade da 2.5.5

Rotom vivo: olha para os lados de vez em quando, pisca alternando ao
clicar e mostra a carinha feliz ao entrar/sair. Ícone do aplicativo
quadradinho de borda azul com fundo transparente fora da borda;
instalador continua com a Pokébola.

## Aviso

O instalador não é assinado: o Windows SmartScreen avisa "editor
desconhecido" — clique em "Mais informações" e depois "Executar assim
mesmo".
