# Arquitetura Técnica — DARK QUEEN

**DARK QUEEN** é uma Single-Page Application (SPA) 100% estática construída com **React 19**, **TypeScript**, **Vite 8** e **Tailwind CSS v4**, projetada para rodar sem backend proprietário (inclusive em hospedagem estática como GitHub Pages).

---

## 1. Visão Geral das Camadas

```text
┌───────────────────────────────────────────────────────────────────┐
│ UI Layer (src/App.tsx + src/components/*)                         │
│ React 19, Tailwind v4, lazy-loaded tabletop + modais + i18n       │
├─────────────────────────────┬─────────────────────────────────────┤
│ Pure Game Engine (src/game) │ 3-Tier Static P2P Net (src/net)     │
│ - engine.ts (determinística)│ - BroadcastChannel (mesma origem)   │
│ - ai.ts (bot tático lazy)   │ - WebRTC DataChannel (PeerJS)       │
│ - deckValidation.ts         │ - MqttWsRelay (WSS EMQX -> HiveMQ)  │
│ - history.ts (log unificado)│ - lobbyProtocol.ts (Host authority) │
├─────────────────────────────┴─────────────────────────────────────┤
│ Data & Config (src/data, src/config) │ Procedural Audio (src/audio)│
│ - balance.ts (fonte única)           │ - soundEngine.ts (4 canais) │
│ - cards.ts (54 cartas data-driven)   │ - Gothic Rock + SFX + Amb.  │
└──────────────────────────────────────┴────────────────────────────┘
```

---

## 2. Engine Determinística (`src/game/`)

- **Estado Imutável + Ações Puras:** todas as mutações passam por `dispatchGameAction(state, action)`. Nenhuma regra de jogo depende de DOM, temporizadores externos ou `Math.random()` não semeado.
- **Sincronização P2P sem Servidor Autoritativo:** como o estado inicial (incluindo semente de embaralhamento e baralhos) é enviado no `match_init` pelo Host e todas as jogadas são replicadas como `GameAction` sequenciadas (`seq`), Host e Convidado calculam exatamente o mesmo estado final.
- **IA Tática (`src/game/ai.ts`):** carregada via `import()` dinâmico apenas quando necessária (Solo vs Bot ou takeover de Bot), executada após `yieldToMain()` (`scheduler.yield()` / fallback `setTimeout(0)`) para manter o INP da interface livre de travamentos.

---

## 3. Rede Online P2P Resiliente (`src/net/`)

Aplicações React estáticas não podem depender exclusivamente de WebRTC + servidores TURN públicos gratuitos, pois redes residenciais e 4G/5G frequentemente operam sob **CGNAT / NAT simétrico**, bloqueando túneis diretos (`host` e `srflx`).

Para garantir conexão confiável no mundo real, `P2PRoomManager` (`src/net/p2p.ts`) implementa uma arquitetura em **3 camadas com trava de transporte único** (`activeTransport: 'none' | 'local' | 'webrtc' | 'relay'`):

1. **Camada 1 — `BroadcastChannel` (Local):** conexão instantânea (<5 ms) entre abas na mesma origem.
2. **Camada 2 — WebRTC DataChannel (`PeerJS` sob demanda):**
   - `peerjs` é carregado dinamicamente (`import('peerjs')`) apenas ao criar ou entrar em sala online — zero impacto no carregamento inicial para quem joga offline.
   - Monitoramento de `signalingstatechange`, `icecandidateerror` e listener de `visibilitychange` para chamar `peer.reconnect()` automaticamente quando o Host minimiza ou troca de aba para compartilhar o código no WhatsApp/Discord.
3. **Camada 3 — Fallback Automático Cloud WSS (`src/net/mqttRelay.ts`):**
   - Implementação leve de cliente **MQTT 3.1.1 sobre WebSocket TLS (`wss://`)** com failover automático entre brokers públicos (`broker.emqx.io` → `broker.hivemq.com`).
   - O Host já abre o canal relay em *standby*; o Convidado ativa o relay automaticamente após **~4,5 s** caso o WebRTC não conclua (ou imediatamente em falhas ICE/`peer-unavailable`), ou de forma imediata com `?p2p=relay` na URL para testes.
   - Deduplicação por `msgId` e `seq` garante que nenhuma jogada ou mensagem de lobby seja duplicada durante transições de transporte.

### Autoridade de Sala (`src/net/lobbyProtocol.ts`)
- O **Host** é a única autoridade de regras da sala (modo de baralho, código, validação de baralhos personalizados e início do duelo).
- O **Convidado** entra informando apenas o código da sala e seu nome, recebendo o snapshot autoritativo `lobby_state`.
- A **Revanche** exige aceite mútuo (`2/2`) antes de gerar nova partida sincronizada.

---

## 4. Motor de Áudio Procedural (`src/audio/soundEngine.ts`)

- Construído diretamente sobre **Web Audio API** sem pacotes de áudio externos.
- **4 canais independentes:** Música (trilha *Gothic Rock* adaptativa ao clima da arena/Cartas Supremas), Efeitos Sonoros (captura, conjuração, roque, xeque, queima de carta), Ambiente e Sinalização de Turno.
- Controles individuais de volume/mute persistidos em `localStorage` e respeito ao desbloqueio de áudio por gesto do usuário exigido por navegadores modernos.

---

## 5. Suíte de Testes (`npm test`)

Executada com Node Test Runner (`tsx --test`), cobrindo **42 cenários**:
- `src/game/engine.test.ts` — regras centrais de xadrez, Roque, promoções, Era da Coroa → Decreto do Sangue, Sangue→Mana e Xeque.
- `src/game/comprehensive.test.ts` — execução ponta a ponta de todas as **54 cartas**, Espinhos de Ferro, Sacrifício de Sangue, Histórico Unificado por Rodada, Overdraw, Vigílias, Presságios, Sandbox e IA.
- `src/net/lobbyProtocol.test.ts` — normalização de códigos/links de convite, autoridade de regras do Host, desconexão e revanche mútua (2/2).
- `src/net/p2pSimulation.test.ts` — simulação completa Host/Convidado, diagnóstico de falhas reais e codec MQTT-over-WSS com payloads grandes e pacotes concatenados.
