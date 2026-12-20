# Contribuindo com o DARK QUEEN

Obrigado pelo interesse em contribuir com **DARK QUEEN**! Este guia resume como configurar o ambiente, manter a integridade determinística da engine e abrir Pull Requests limpos.

---

## 1. Ambiente Local

```bash
git clone <url-do-repositorio>
cd dark-queen
npm install
npm run dev
```

O servidor local sobe em `http://localhost:3000`.

---

## 2. Verificações Obrigatórias Antes de Abrir um PR

Todo PR precisa passar sem erros ou avisos nos 3 checks executados pelo CI (`.github/workflows/deploy.yml`):

```bash
# 1. Checagem estrita de TypeScript
npm run lint

# 2. Suíte completa de 42 testes (engine, cartas, lobby e P2P)
npm test

# 3. Build de produção
npm run build
```

---

## 3. Convenções do Projeto

- **Engine pura e determinística (`src/game/engine.ts`):** nunca use `Math.random()` ou `Date.now()` diretamente na lógica de turno/resolução sem passar pelo estado/semente da partida, pois o modo Online P2P sincroniza ações de forma determinística entre Host e Convidado.
- **Balanceamento centralizado (`src/config/balance.ts`):** ajuste PV inicial, dano de captura, reserva de Mana, limite de baralho e custos de Sacrifício exclusivamente em `GAME_BALANCE` para que engine, IA, UI e testes permaneçam sincronizados.
- **Novas cartas (`src/data/cards.ts`):**
  - Toda carta precisa de descrição bilíngue (`pt` e `en`), família, custo de Mana, momento (`pre_move`, `post_move` ou `any`) e especificação de alvo válida.
  - Adicione ou atualize cobertura em `src/game/comprehensive.test.ts` garantindo que todas as cartas executem ponta a ponta via `dispatchGameAction`.
- **Rede P2P (`src/net/p2p.ts` e `src/net/mqttRelay.ts`):**
  - Nunca remova o fallback **MQTT sobre WSS** (`?p2p=relay` permite testar o modo relay forçado diretamente).
  - Sempre teste P2P entre **origens diferentes** (ex.: `http://localhost:3000` vs `http://127.0.0.1:3000`), pois testar na mesma origem ativa o `BroadcastChannel` local e não exercita WebRTC/Relay.
- **Assets e Performance:**
  - Novas imagens em `src/assets/images/` devem ser salvas em **WebP** com dimensões explícitas (`width`/`height`) e `loading="lazy"` fora do viewport inicial.
  - Evite importar bibliotecas pesadas ou componentes exclusivos da partida diretamente no topo de `src/App.tsx`; prefira `React.lazy()` ou `import()` dinâmico.

---

## 4. Fluxo de Pull Request

1. Crie uma branch descritiva (`feat/nova-carta`, `fix/p2p-reconnect`, `perf/otimizacao-board`).
2. Faça commits objetivos e focados em uma mudança por vez.
3. Rode `npm run lint && npm test && npm run build`.
4. Abra o PR descrevendo **o que mudou**, **como testar** e capturas de tela caso haja alteração visual.
