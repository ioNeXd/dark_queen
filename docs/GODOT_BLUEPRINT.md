# DARK QUEEN — Blueprint de Conceito e Arquitetura para Godot 4

Este documento traduz todo o **Game Design, regras determinísticas, sistema de 54 cartas, direção de arte Dark Art, áudio adaptativo e arquitetura técnica** do **DARK QUEEN** em um plano direto e acionável para recriar ou evoluir o jogo dentro do **Godot Engine 4.x (GDScript ou C#)**.

---

## 1. Visão Geral do Conceito (Pitch)

**DARK QUEEN** é um jogo de **Xadrez Tático + Deckbuilder de Tarô Gótico** em estética de xilogravura medieval (*woodcut / dark art*).
O jogo combina a leitura limpa do xadrez clássico com um sistema de **Duas Eras**, economia **Sangue → Mana**, **54 cartas rituais orientadas a dados** e **7 arenas vivas** que mudam visual e trilha sonora (*Gothic Rock*) quando uma **Carta Suprema ★** é conjurada.

### Pilares de Design
1. **Clareza de Tabuleiro Acima de Tudo:** visão limpa de topo (90°) ou inclinada (45° opcional), leitura imediata de casas legais, movimentos encantados, armadilhas e estados de peça.
2. **Ritmo em Duas Eras:** abertura clássica tensa (*Era da Coroa*, Rodadas 1–3) que explode em guerra mágica de recursos (*O Decreto do Sangue*, Rodada 4+).
3. **Economia de Risco e Sacrifício:** perder peças sangra seus PV, mas capturar peças gera Mana; você pode sangrar a si mesmo no Altar para comprar cartas ou reviver peças caídas.
4. **Informação Assimétrica:** cartas de **Ritual** ficam ocultas ao oponente; **Presságios** avisam a zona ameaçada; **Vigílias** armam respostas para o próximo turno.
5. **Engine 100% Determinística:** toda partida é reproduzível a partir de `(seed + lista de GameAction)`, facilitando replays, testes automatizados, IA e multiplayer sem dessincronização.

---

## 2. Regras Fundamentais e Balanceamento (Single Source of Truth)

No Godot, concentre todos os números em um `Resource` único (`res://data/balance_config.tres`, classe `BalanceConfig`):

| Parâmetro | Valor Oficial | Observação |
| --- | :---: | --- |
| PV de Sangue Inicial / Máximo | `45 / 45` | Vitória em *O Decreto do Sangue* ao zerar o PV rival |
| Transição de Era | Rodada `4` | Rodadas 1–3 = *Era da Coroa*; Rodada 4+ = *Decreto do Sangue* |
| Mana Inicial (R1–3) | `0` | Cartas acumulam na mão (1 → 2 → 3) seladas |
| Mana de Abertura (R4) | `6` | + 4ª carta desbloqueada para ambos |
| Reserva de Mana (Hearthstone-style) | `2` (R4–5), `+1` a cada 2 rodadas | Teto em `10` de Mana |
| Mão Inicial / Limite de Mão | `1` / `8` | Acima de 8 cartas ativa **Queima de Vela (Overdraw)** |
| Compra por Turno | `1` | Embaralhamento determinístico (Fisher-Yates com `RandomNumberGenerator.seed`) |
| Relógio de Turno | `200 s` (`03:20`) | Passa turno automaticamente ao expirar |
| Duração de Arena Suprema ★ | `4 turnos` | Retorna ao *Salão das Velas* após expirar |
| Baralho Personalizado | `30–54` cartas | Máx. `2` cópias comuns, `1` cópia de cada Suprema ★ |

### Tabela Sangue → Mana e Sacrifício de Sangue

| Peça | Dano de Sangue ao Morrer | Mana ao Atacante (`floor(50%)`) | Custo de Reviver no Altar (`2×`) |
| --- | :---: | :---: | :---: |
| Peão (`pawn`) | `-2 PV` | `+1 Mana` | `4 PV` |
| Cavalo (`knight`) | `-4 PV` | `+2 Mana` | `8 PV` |
| Bispo (`bishop`) | `-4 PV` | `+2 Mana` | `8 PV` |
| Torre (`rook`) | `-6 PV` | `+3 Mana` | `12 PV` |
| Dama (`queen`) | `-8 PV` | `+4 Mana` | `16 PV` |
| Rei (`king`) | `-15 PV` | `+7 Mana` | *Proibido reviver* |

### Regras Especiais que Devem Existir na Engine
- **Roque (Pequeno e Grande):** permitido em **qualquer Era**, desde que Rei e Torre não tenham se movido (`has_moved == false`) e o caminho esteja livre.
- **Rei em Xeque:**
  - Na *Era da Coroa* (R1–3): Xeque-Mate vence imediatamente.
  - Em *O Decreto do Sangue* (R4+): Xeque drena `-2 PV` do defensor e dá `+1 Mana` ao atacante por rodada; **o jogador NÃO fica travado** apenas a lances que defendem o Rei. Capturar o Rei exposto causa `-15 PV` e remove o Rei sem encerrar o jogo se restar Sangue.
- **Fluxo de Turno (`pre_move` → `post_move`):** mover uma peça **não** encerra o turno automaticamente — o turno abre a janela `post_move` para conjurar Rituais, Vigílias ou Presságios até o jogador acionar `PASS_TURN`.
- **Sacrifício de Sangue (1x por turno, bloqueado se fatal):** `-2 PV` para comprar 1 carta, ou `2× dano da peça` para reviver do cemitério em qualquer casa livre.
- **Promoção de Peão (5 escolhas):** Dama, Torre, Bispo, Cavalo ou **Sacrifício** (+4 cartas aleatórias fora do baralho).
- **Espinhos de Ferro (*Thorns*):** ao capturar uma peça com espinhos, o atacante sofre **exatamente o mesmo dano de Sangue** da peça capturada (ex.: Peão `-2`, Torre `-6`, Dama `-8`).
- **Histórico Unificado por Rodada:** todos os eventos do mesmo `turn_index` (cartas, movimento, captura, espinhos, xeque, xeque-mate) são exibidos em **um único cartão de log por turno**.

---

## 3. Arquitetura de Pastas Recomendada no Godot 4 (`res://`)

```text
res://
├── addons/                       # Opcional: GUT ou gdUnit4 para testes automatizados
├── assets/
│   ├── art/
│   │   ├── scenes/               # Key art e fundos das 7 arenas (WebP / PNG)
│   │   ├── opponents/            # 4 retratos (Malakor, Vespera, Corvus, Solaris)
│   │   ├── cards/                # Molduras de Tarô e 54 motivos em xilogravura
│   │   └── pieces/               # Peças de xadrez estilo woodcut (SVG ou atlas 2x)
│   ├── audio/
│   │   ├── music/                # Faixas adaptativas: ambient, tension, gothic_rock
│   │   └── sfx/                  # 27 efeitos (sinos, espada, marcha, vela, ampulheta)
│   ├── fonts/                    # Cinzel (display), Plus Jakarta Sans (UI), JetBrains Mono
│   └── shaders/                  # woodcut_hatch.gdshader, card_burn.gdshader, check_pulse.gdshader
├── autoloads/
│   ├── EventBus.gd               # Signals globais desacoplados
│   ├── AudioManager.gd           # 4 buses + crossfade musical por Arena/Humor
│   ├── SaveManager.gd            # Preferências, baralhos customizados, idioma (PT-BR/EN)
│   └── NetworkManager.gd         # Host/Guest P2P + fallback WebSocket/Relay
├── core/                         # ENGINE PURA (sem herdar Node — 100% testável!)
│   ├── GameTypes.gd              # Enums, structs/classes de estado (GameState, Piece, LegalMove)
│   ├── GameEngine.gd             # dispatch_action(state, action), validação e resolução
│   ├── ChessRules.gd             # Movimentos legais, Roque, En Passant, Promoção, Xeque
│   ├── CardResolver.gd           # Interpretador das 23 primitivas de efeito
│   ├── DeckValidator.gd          # Regras de baralho (30–54, 2x comum, 1x Suprema)
│   ├── TacticalAI.gd             # Avaliação de lances/cartas (executável em WorkerThreadPool)
│   └── HistoryBuilder.gd         # Agrupamento de eventos por turn_index
├── data/
│   ├── balance_config.tres       # Instância de BalanceConfig
│   ├── cards/                    # 54 arquivos .tres (CardData) ou cards_catalog.json
│   ├── decks/                    # Baralhos de classe pré-montados (.tres)
│   └── scenes/                   # 7 ArenaData .tres (cores, partículas, humor musical)
├── scenes/
│   ├── Main.tscn                 # Gerenciador de telas (Menu -> Lobby -> Arena)
│   ├── menu/
│   │   ├── MainMenu.tscn
│   │   ├── CatalogModal.tscn     # Catálogo filtrável + Deckbuilder
│   │   ├── WaitingRoom.tscn      # Sala de espera online (Host autoritativo)
│   │   └── SettingsModal.tscn
│   ├── battle/
│   │   ├── BattleArena.tscn      # Raiz da partida
│   │   ├── SceneBackdrop.tscn    # 7 arenas + GPUParticles2D temáticos
│   │   ├── Board.tscn            # Grid 8x8 + destaque de lances + coordenadas
│   │   ├── Piece.tscn            # Sprite + ícones de buff (Égide, Correntes, Espinhos)
│   │   ├── OpponentStage.tscn    # Retrato animado + barra de Sangue/Mana + mão oculta
│   │   ├── PlayerHand.tscn       # Leque retrátil de cartas + hover inspector
│   │   ├── TarotCard.tscn        # Carta individual + shader de queima + preview
│   │   ├── TurnBanner.tscn       # Banner central de entrada do turno (0.8s)
│   │   ├── HistoryRail.tscn      # Histórico unificado por rodada
│   │   └── SandboxDrawer.tscn    # Painel God-Mode para testes rápidos
│   └── vfx/                      # Cenas reutilizáveis para os 22 VfxId
└── tests/                        # Espelho dos 42 testes unitários em GUT/gdUnit4
```

---

## 4. Modelagem das 54 Cartas Orientada a Dados (`Resource`)

Em vez de programar 54 scripts isolados, siga o padrão **Data-Driven** da versão atual: todas as 54 cartas são montadas a partir de **5 famílias**, **4 timings**, **13 escopos de alvo** e **23 primitivas de efeito**.

### Distribuição Oficial do Catálogo (54 Cartas)
- **Por Família:** `movement` (11), `resurrection` (10), `defense` (10), `attack` (12), `control` (11).
- **Por Timing:**
  - `instant` (**Súbito** — 25 cartas): jogado em `pre_move`, resolve imediatamente.
  - `ritual` (**Ritual** — 19 cartas): jogado em `post_move`, **oculto ao oponente** (o rival só sabe que um Ritual foi conjurado).
  - `vigil` (**Vigília** — 7 cartas): jogado em `post_move`, desperta no início do próximo turno do conjurador.
  - `omen` (**Presságio** — 3 cartas): jogado em `post_move`, marca a área no tabuleiro avisando o rival antes de detonar.
- **8 Cartas Supremas ★** (transformam a Arena + lançam trilha *Gothic Rock* por 4 turnos):
  1. `sovereign_crown_war` → `golden_altar` (*Altar da Coroa Dourada*)
  2. `judgement_royal_revive` → `ossuary_limbo` (*Limbo do Ossuário*)
  3. `pale_queen_supplication` → `ossuary_limbo` (*Limbo do Ossuário*)
  4. `sun_golden_eclipse` → `golden_altar` (*Altar da Coroa Dourada*)
  5. `tower_belfry_collapse` → `belfry_ruins` (*Ruínas do Campanário*)
  6. `crimson_harvest_cathedral` → `blood_cathedral` (*Catedral de Sangue*)
  7. `moon_midnight_shroud` → `lunar_shrine` (*Santuário do Eclipse Lunar*)
  8. `world_astrolabe_stasis` → `astrolabe_chamber` (*Câmara do Astrolábio*)

### Exemplo de `CardData.gd` (GDScript)

```gdscript
class_name CardData
extends Resource

enum Family { MOVEMENT, RESURRECTION, DEFENSE, ATTACK, CONTROL }
enum Timing { INSTANT, RITUAL, VIGIL, OMEN }
enum TargetScope {
	NONE,
	ALLY_PIECE,
	TWO_ALLY_PIECES,
	ALLY_AND_KING_ADJACENT,
	ENEMY_PIECE,
	EMPTY_SQUARE,
	TWO_EMPTY_SQUARES,
	ENEMY_HALF_SQUARE,
	ALLY_AREA_SQUARE,
	GRAVEYARD_AND_SQUARE,
	GRAVEYARD_AND_TWO_SQUARES,
	RANGED_PAIR,
	HAND_CARD_AND_CHOICE
}

@export var id: StringName
@export var number: int = 1
@export var roman_numeral: String = ""
@export var title_key: String
@export var description_key: String
@export var family: Family = Family.MOVEMENT
@export var timing: Timing = Timing.INSTANT
@export var mana_cost: int = 1
@export var target_scope: TargetScope = TargetScope.NONE
@export var is_supreme: bool = false
@export var scene_id: StringName = &""
@export var vfx_id: StringName = &""
@export var sfx_id: StringName = &""
@export var artwork: Texture2D
@export var effects: Array[CardEffectResource] = []
```

### As 23 Primitivas de Efeito (`CardEffectResource`)
Cada carta possui um `Array[CardEffectResource]` que combina blocos simples no `CardResolver.gd`:
- **Movimento:** `phase_through`, `grant_pattern` (`orthogonal`, `diagonal`, `knight`, `king_step`, `backward_pawn`, `forward_2`, `queen`), `swap_allies`, `teleport_near_king`, `push_enemy`.
- **Ressurreição & Invocação:** `revive_piece`, `summon_piece`.
- **Defesa & Cura:** `apply_shield` (Égide), `apply_counter_shackle`, `apply_thorns` (Espinhos de Ferro), `cleanse_shackles`, `heal_hp`.
- **Ataque & Dano:** `direct_blood_damage`, `cleave_adjacent`, `ranged_snipe`, `capture_modifiers`.
- **Controle, Economia & Agendamento:** `economy_shift`, `shackle_target` (Dama de Ferro), `seal_square`, `plant_ritual_trap`, `schedule_vigil`, `schedule_omen`, `discard_and_choose` (*Pacto das Cinzas*), `reveal_opponent_card` (*Olho da Clarividente*).

---

## 5. Máquina de Estados e Engine Desacoplada no Godot

Mantenha a regra de ouro: **`core/` nunca acessa a Scene Tree**. A UI apenas despacha intenções (`GameAction`) e reage ao novo `GameState` + lista de eventos emitidos.

```gdscript
# Exemplo de fluxo no BattleArena.gd
func _on_square_clicked(pos: Vector2i) -> void:
	if targeting_controller.is_active():
		targeting_controller.handle_click(pos)
		return
	var action := { "type": "MOVE_PIECE", "from": selected_pos, "to": pos }
	_dispatch(action)

func _dispatch(action: Dictionary) -> void:
	var result := GameEngine.dispatch_action(state, action)
	if not result.ok:
		return
	state = result.state
	EventBus.state_updated.emit(state, result.new_events)
	if state.mode == GameTypes.Mode.ONLINE:
		NetworkManager.send_action(action)
```

### Benefícios Diretos no Godot
- Permite rodar testes unitários em **headless** (`godot --headless -s addons/gut/gut_cmdln.gd`) iguais aos 42 testes atuais.
- Facilita **Sandbox Mode**, **Undo/Replay**, **IA em thread separada** e **Multiplayer determinístico** sem reescrever regras.

---

## 6. Direção de Arte, Shaders e "Juice" no Godot 4

### Paleta Oficial (Tema & Constantes)
| Token | Hex | Uso |
| --- | --- | --- |
| Fundo Obsidiana | `#08080A` | Canvas / fundo principal |
| Superfície Elevada | `#111015` / `#191720` | Painéis, cartas e modais |
| Marfim (Tinta) | `#F4EFE6` | Texto principal e linhas de gravura |
| Cinza Pergaminho | `#9E978E` | Texto secundário / legendas |
| Ouro Envelhecido | `#D4AF37` / `#E8C96B` | Molduras, Mana, destaques encantados |
| Sangue Carmesim | `#C23B3B` / `#E05252` | PV de Sangue, capturas, Xeque |
| Tabuleiro Escuro / Claro | `#15141A` / `#282530` | Casas gravadas em pedra |

### Shaders e Animações Recomendados no Godot
1. **Xilogravura (`woodcut_hatch.gdshader`):** hachura diagonal dupla sutil sobre superfícies e casas do tabuleiro sem depender de texturas enormes.
2. **Queima de Carta (`card_burn.gdshader`):** ruído Simplex (`FastNoiseLite`) + borda incandescente dourada/carmesim (`smoothstep`) para Overdraw e consumo de carta.
3. **7 Arenas Dinâmicas (`SceneBackdrop.tscn`):** cada arena troca gradiente de fundo + cor de iluminação + um preset de `GPUParticles2D`:
   - `candle_hall`: faíscas de vela (`ambient`)
   - `ossuary_limbo`: cinzas ascendentes (`gothic_rock`)
   - `belfry_ruins`: poeira e estilhaços de pedra (`gothic_rock`)
   - `lunar_shrine`: motes prateados sob lua de marfim (`gothic_rock`)
   - `golden_altar`: feixes de vitral dourado (`gothic_rock`)
   - `blood_cathedral`: pétalas/gotas carmesim (`gothic_rock`)
   - `astrolabe_chamber`: anéis/engrenagens giratórias lentas (`gothic_rock`)
4. **Micro-animações com `Tween` (timings validados na web):**
   - **Pouso de peça:** `0.21 s` (`TRANS_CUBIC`, `EASE_OUT`) com leve bounce vertical.
   - **Banner central "Seu Turno":** `0.80 s` no centro do tabuleiro com fade/scale + sino sonoro claro (`turn_notify`).
   - **Shake de captura/impacto:** `0.36 s` no `Camera2D` ou container do tabuleiro.
   - **Estados do Oponente (`OpponentStage`):** respiração ociosa (`4.2 s` loop), conjuração (`0.75 s` brilho dourado) e dano (`0.55 s` recuo carmesim).
5. **Responsividade Multi-Plataforma (PC, Tablet, Celular):**
   - Configure `Project Settings → Display → Window → Stretch Mode: canvas_items` e `Aspect: expand`.
   - Use `Control` + `MarginContainer` / `AspectRatioContainer` (mantendo o tabuleiro quadrado sempre visível sem sobrepor o nome da arena ou ícone do baralho) e alterne layout horizontal (desktop) vs empilhado compacto (mobile) reagindo a `get_viewport().size_changed`.

---

## 7. Áudio Adaptativo no Godot 4

Configure um `AudioBusLayout` com 4 buses independentes (salvos pelo `SaveManager`):
1. `Master`
2. `Music` — use `AudioStreamInteractive` (nativo do Godot 4.3+) ou crossfade duplo entre `ambient` (*Salão das Velas*), `tension` (*Decreto do Sangue* / Xeque) e `gothic_rock` (*Cartas Supremas ★*).
3. `CardSFX` — conjuração, compra, queima de vela, vigília, selo ritual.
4. `BoardSFX` — movimento de peça, captura, marcha do roque, sino de xeque, aviso de turno (`turn_notify`).

---

## 8. IA Tática e Multiplayer no Godot 4

### IA Tática em Thread Secundária
- Avalie movimentos legais + cartas jogáveis por heurística (valor de material, conversão Sangue→Mana, proteção do Rei, alvos de Snipe/Cleave, timing de Sacrifício).
- No Godot 4, execute `TacticalAI.choose_action(state.duplicate_deep())` dentro de `WorkerThreadPool.add_task(...)` e retorne o resultado via `call_deferred`, garantindo **0 ms de travamento na main thread** mesmo se evoluir para Minimax multi-ply no futuro.

### Multiplayer Online (Lições Reais Aplicadas ao Godot)
- **Regra de Autoridade:** o Host é a única fonte de verdade do Lobby (regras, modo de baralho, validação de deck e `seed` do `match_init`). O Convidado entra apenas com código da sala + nome.
- **Transporte no Godot 4:**
  - Para **Desktop/Mobile nativo com servidor leve:** `ENetMultiplayerPeer` ou `WebSocketMultiplayerPeer` (WSS na porta 443 atravessa CGNAT e 4G/5G sem dor de cabeça).
  - Para **Export Web (HTML5) sem servidor dedicado:** `WebRTCMultiplayerPeer` com **fallback obrigatório sobre WebSocket TLS (`wss://`)** — nunca confie apenas em TURN público gratuito em redes CGNAT/NAT simétrico.
- **Resiliência:** reenvie `hello` até receber `lobby_state`, use trava de transporte único, deduplicação por `seq` e revanche com aceite mútuo (`2/2`).

---

## 9. Roadmap Sugerido de Desenvolvimento no Godot

| Fase | Objetivo | Entregável Concreto |
| --- | --- | --- |
| **Fase 1 — Core Xadrez** | Engine pura (`GameEngine.gd` + `ChessRules.gd`) | Tabuleiro 8×8, Roque, En Passant, Promoção, Xeque e primeiros testes GUT |
| **Fase 2 — Duas Eras & Sangue** | Economia Sangue→Mana + `BalanceConfig` | Transição R3→R4, reserva de Mana, Sacrifício de Sangue, relógio `03:20` e Histórico Unificado |
| **Fase 3 — Sistema de Cartas** | `CardData.tres` + `CardResolver.gd` (23 primitivas) | Mão retrátil, targeting multi-etapa, 12 cartas piloto (2–3 por família) + Queima de Vela |
| **Fase 4 — Catálogo Completo** | Todas as **54 cartas** + Deckbuilder | 5 famílias completas, 8 Supremas ★, Espinhos de Ferro, Vigílias, Presságios, Sandbox Mode |
| **Fase 5 — Atmosfera & Juice** | Direção de arte Dark Art + Áudio | 7 arenas com partículas, shaders de gravura/queima, 4 oponentes animados, `AudioStreamInteractive` |
| **Fase 6 — IA & Multiplayer** | Bot em `WorkerThreadPool` + Salas Online | 3 dificuldades de Bot (`apprentice`, `occultist`, `grandmaster`), Lobby autoritativo e Revanche 2/2 |

---

## 10. Referência Rápida de Mapeamento (Web Atual → Godot 4)

| Módulo no Repositório Atual | Equivalente Direto no Godot 4 |
| --- | --- |
| `src/config/balance.ts` | `res://data/balance_config.tres` (`BalanceConfig`) |
| `src/game/types.ts` | `res://core/GameTypes.gd` |
| `src/game/engine.ts` | `res://core/GameEngine.gd` + `ChessRules.gd` + `CardResolver.gd` |
| `src/data/cards.ts` | `res://data/cards/*.tres` (`CardData`) |
| `src/data/scenes.ts` | `res://data/scenes/*.tres` (`ArenaData`) |
| `src/game/ai.ts` | `res://core/TacticalAI.gd` + `WorkerThreadPool` |
| `src/audio/soundEngine.ts` | `res://autoloads/AudioManager.gd` + `AudioStreamInteractive` |
| `src/net/p2p.ts` + `mqttRelay.ts` | `res://autoloads/NetworkManager.gd` (`WebSocketMultiplayerPeer` / `WebRTCMultiplayerPeer`) |
| `src/components/ChessBoard45.tsx` | `res://scenes/battle/Board.tscn` + `Piece.tscn` |
| `src/components/PlayerHand.tsx` | `res://scenes/battle/PlayerHand.tscn` + `TarotCard.tscn` |
| `src/game/*.test.ts` (42 testes) | `res://tests/*.gd` (GUT ou gdUnit4) |
