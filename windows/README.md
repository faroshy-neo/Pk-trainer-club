# PK Trainer Center — Windows (.exe)

App desktop Windows (Electron) do PK Trainer Center, versão **2.5.0**,
sincronizado com o site publicado em 2026-12-22.

## O que tem aqui

- `main.js` — janela Electron; serve o `app.html` embutido num servidor
  local em `127.0.0.1` (portas 48721–48725), então o app roda offline e o
  `localStorage` tem origem estável.
- `package.json` — configuração do electron-builder (alvo Windows x64).
- `installer.nsi` — instalador NSIS em português (atalhos no Menu Iniciar
  e na Área de Trabalho, desinstalador).
- `icon.png` / `icon.ico` — ícone do app.

O `app.html` (o site exportado num arquivo único, ~38 MB) **não** fica no
repositório; ele vai embutido no instalador publicado na release
[v2.5.0](https://github.com/faroshy-neo/Pk-trainer-club/releases/tag/v2.5.0).

## Novidade da 2.5.0

Curiosidades (24 cartões), 20 frases famosas de NPCs, Linha do Tempo
da franquia (40 marcos), Calendário de eventos (27 eventos) e guia de
Eventos antigos (12 eventos) na aba Guias.

## Aviso

O instalador não é assinado: o Windows SmartScreen avisa "editor
desconhecido" — clique em "Mais informações" e depois "Executar assim
mesmo".
