# PK Trainer Center — Windows (.exe)

App desktop Windows (Electron) do PK Trainer Center, versão **2.4.0**,
sincronizado com o site publicado em 2026-12-20.

## O que tem aqui

- `main.js` — janela Electron; serve o `app.html` embutido num servidor
  local em `127.0.0.1` (portas 48721–48725), então o app roda offline e o
  `localStorage` tem origem estável.
- `package.json` — configuração do electron-builder (alvo Windows x64).
- `installer.nsi` — instalador NSIS em português (atalhos no Menu Iniciar
  e na Área de Trabalho, desinstalador).
- `icon.png` / `icon.ico` — ícone do app.

O `app.html` (o site exportado num arquivo único, ~37 MB) **não** fica no
repositório; ele vai embutido no instalador publicado na release
[v2.4.0](https://github.com/faroshy-neo/Pk-trainer-club/releases/tag/v2.4.0).

## Novidade da 2.4.0

Diário de viagem paginado nos detonados de todas as gerações (Gen 1–9):
um capítulo por ginásio/trecho, checklist de itens salvo na página, cartão
do líder/Elite/campeão com time, níveis e golpes, NPCs especiais e
sincronização com o Checkpoint.

## Como gerar o instalador

1. Coloque o `app.html` exportado do site nesta pasta.
2. `npm install`
3. `npm run dist:win` (gera `dist/win-unpacked/`)
4. `makensis installer.nsi` (gera `PK-Trainer-Center-Setup-2.4.0.exe`)

O instalador não é assinado: o Windows SmartScreen pode avisar sobre
editor desconhecido ("Mais informações" → "Executar assim mesmo").
