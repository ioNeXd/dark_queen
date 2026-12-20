# DARK QUEEN — Xadrez Tático de Tarô Sombrio

> **Xadrez tático + Baralho de Tarô gótico** em estética *Dark Art* e xilogravura, com **54 cartas rituais**, transição em **Duas Eras**, economia **Sangue → Mana**, trilha sonora **Gothic Rock procedural em 4 canais** e **salas online P2P sem backend próprio** (WebRTC + fallback automático MQTT sobre WebSocket TLS).

---

## Principais Recursos

- **Duas Eras de Combate**
  - **Era da Coroa (Rodadas 1–3):** xadrez clássico com Xeque-Mate imediato; as cartas vão sendo acumuladas na mão (1 → 2 → 3) ainda seladas enquanto o tabuleiro se posiciona.
  - **O Decreto do Sangue (Rodada 4+):** o selo se rompe com **6 de Mana inicial** + reserva progressiva (+1 a cada 2 rodadas, até 10); o Xeque-Mate dá lugar à guerra de **Sangue (45 PV)**, onde cada captura causa dano de Sangue e converte metade em Mana para o atacante.
- **54 Cartas de Tarô Data-Driven** distribuídas em 5 famílias táticas (*Movimento*, *Ressurreição*, *Defesa*, *Ataque* e *Controle*), incluindo **8 Cartas Supremas ★** que transformam a arena e a trilha sonora por 4 turnos.
- **Regras Completas de Xadrez + Magia Tática:** Roque (pequeno e grande, em qualquer Era), promoção de Peão com 5ª opção de sacrifício por +4 cartas aleatórias, **Sacrifício de Sangue** (1x por turno), **Espinhos de Ferro** (reflexo exato do dano de Sangue), **Vigílias** e **Presságios**, além de **Histórico Unificado por Rodada**.
- **4 Modos de Jogo:**
  1. **Solo vs Bot** — IA tática com escolha de oponentes do universo Dark Queen.
  2. **Online P2P** — Salas por código/link com autoridade do Host, Sala de Espera, revanches mútuas (2/2) e reconexão resiliente em CGNAT/4G/5G.
  3. **Passar e Jogar (Local 2P)** — Duelo no mesmo dispositivo.
  4. **Sandbox (Modo Livre)** — Editor tático para testar cartas, peças, Mana e Sangue livremente.
- **Áudio Procedural em Web Audio API:** 4 canais independentes (Música *Gothic Rock*, Efeitos, Ambiente e Voz/Sinais de Turno) sem arquivos MP3 pesados.
- **Interface Responsiva e Acessível:** adaptada para PC, notebook, tablet e celular, com modo Alto Contraste, Redução de Movimento e suporte a **PT-BR / EN**.

---

## Início Rápido

### Pré-requisitos
- **Node.js 20+** (recomendado Node 22, igual ao workflow de CI/CD)
- **npm** ou **bun**

### Instalação e Execução Local

```bash
# 1. Instalar dependências
npm install

# 2. Subir o servidor de desenvolvimento (porta 3000)
npm run dev
```

Acesse `http://localhost:3000` no navegador.

---

## Scripts Disponíveis

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia o servidor Vite em `http://0.0.0.0:3000` |
| `npm run build` | Gera o build otimizado de produção em `dist/` |
| `npm run preview` | Serve localmente o build de produção para inspeção |
| `npm run lint` | Executa verificação estrita de tipos (`tsc --noEmit`) |
| `npm test` | Roda a suíte completa de **42 testes unitários e de simulação** |
| `npm run clean` | Remove artefatos gerados (`dist/`) |

---

## Estrutura do Projeto

```text
├── .github/workflows/deploy.yml   # CI/CD: lint -> 42 testes -> build -> GitHub Pages
├── docs/
│   ├── GAME_RULES.md              # Manual completo de regras, Eras, Sangue->Mana e cartas
│   ├── ARCHITECTURE.md            # Arquitetura da engine, P2P (WebRTC+MQTT-WSS) e áudio
│   ├── PERFORMANCE.md             # Auditoria Lighthouse/CWV e otimizações aplicadas
│   └── GODOT_BLUEPRINT.md         # Direcionamento completo para portar/criar no Godot 4
├── public/
│   ├── manifest.webmanifest       # Metadados de aplicativo web instalável
│   └── robots.txt                 # Diretivas de indexação SEO
├── src/
│   ├── assets/images/             # 12 artes Dark Art / xilogravura otimizadas em WebP
│   ├── audio/soundEngine.ts       # Sintetizador Web Audio (Gothic Rock + SFX + Ambiente)
│   ├── components/                # Tabuleiro, mão retrátil, catálogo, modais e HUD
│   ├── config/balance.ts          # Fonte única de verdade de balanceamento e fórmulas
│   ├── data/                      # Catálogo das 54 cartas, artes, cenas e efeitos
│   ├── game/                      # Engine determinística pura, IA tática e testes
│   ├── i18n/                      # Internacionalização PT-BR e EN
│   ├── net/                       # PeerJS WebRTC + MqttWsRelay + protocolo de lobby
│   └── App.tsx                    # Shell principal com code splitting sob demanda
├── CONTRIBUTING.md                # Guia de contribuição e fluxo de PRs
├── index.html                     # SEO, OpenGraph, JSON-LD e carregamento assíncrono de fontes
└── vite.config.ts                 # Bundling ES2022, manualChunks e cópia de assets
```

---

## Deploy Automático no GitHub Pages

O repositório já inclui [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). A cada push em `main` ou `master`, o GitHub Actions:

1. Instala as dependências em Node 22;
2. Executa `npm run lint` (`tsc --noEmit`);
3. Executa todos os **42 testes** (`npm test`);
4. Compila o bundle estático (`npm run build`) com `.nojekyll`;
5. Publica automaticamente `dist/` no **GitHub Pages**.

Para ativar no seu repositório: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

---

## Documentação Detalhada

- [Manual de Regras do Jogo (`docs/GAME_RULES.md`)](docs/GAME_RULES.md)
- [Arquitetura Técnica e Rede P2P (`docs/ARCHITECTURE.md`)](docs/ARCHITECTURE.md)
- [Performance, Lighthouse e Core Web Vitals (`docs/PERFORMANCE.md`)](docs/PERFORMANCE.md)
- [Blueprint para Godot 4 (`docs/GODOT_BLUEPRINT.md`)](docs/GODOT_BLUEPRINT.md)
- [Guia de Contribuição (`CONTRIBUTING.md`)](CONTRIBUTING.md)
