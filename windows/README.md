# PK Trainer Center — Windows (.exe)

App desktop Windows (Electron) do PK Trainer Center, versão **2.4.1**,
sincronizado com o site publicado em 2026-12-20.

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
[v2.4.1](https://github.com/faroshy-neo/Pk-trainer-club/releases/tag/v2.4.1).

## Novidade da 2.4.1

Diário de viagem paginado da trilogia Legacy (Yellow, Crystal e Emerald
Legacy), somado ao diário Gen 1–9 da 2.4.0: capítulo por ginásio/trecho,
checklist marcável salvo, cartão do líder/Elite/campeão com time, níveis
e golpes, botão "Venci" sincronizado com o Checkpoint e NPCs especiais.

## Aviso

O instalador não é assinado: o Windows SmartScreen avisa "editor
desconhecido" — clique em "Mais informações" e depois "Executar assim
mesmo".
