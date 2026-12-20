# Manual de Regras — DARK QUEEN

Este documento detalha todas as mecânicas oficiais implementadas na engine determinística (`src/game/engine.ts` e `src/config/balance.ts`).

---

## 1. Estrutura das Duas Eras

Toda partida começa com **45 PV de Sangue** para cada jogador e evolui em duas fases distintas:

### Era da Coroa (Rodadas 1 a 3)
- **Objetivo:** Xeque-Mate imediato (como no xadrez clássico).
- **Economia:** **0 de Mana**. As cartas são compradas no início de cada rodada (Rodada 1 = 1 carta, Rodada 2 = 2 cartas, Rodada 3 = 3 cartas) e permanecem seladas na mão para planejamento estratégico.
- **Roque:** permitido normalmente (pequeno e grande) caso o Rei e a Torre ainda não tenham se movido e não haja peças no caminho.

### O Decreto do Sangue (Rodada 4 em diante)
- **Abertura:** o selo das cartas é rompido; ambos os jogadores recebem a **4ª carta** e **6 de Mana inicial**.
- **Reserva de Mana Progressiva:** começa em **2** na Rodada 4 e cresce **+1 a cada 2 rodadas** (R4–5 = 2, R6–7 = 3, R8–9 = 4 ... até o teto de **10 de Mana**).
- **Condição de Vitória:** o Xeque-Mate tradicional deixa de encerrar a partida imediatamente. A vitória ocorre quando o **Sangue do oponente chega a 0 PV**.
- **Rei em Xeque:** colocar ou manter o Rei inimigo em Xeque aplica dreno contínuo de **-2 PV de Sangue** ao defensor e **+1 de Mana** ao atacante por rodada. O jogador em Xeque recebe o aviso visual, mas **não fica travado** apenas a movimentos de defesa do Rei — podendo inclusive arriscar contra-ataques.
- **Roque:** continua totalmente permitido em **qualquer Era**, respeitando as condições clássicas de Rei e Torre não movidos e caminho livre.

---

## 2. Economia Sangue → Mana

Sempre que uma peça é capturada ou destruída, o dono da peça perde **Sangue (PV)** e o atacante converte **50%** desse dano em **Mana** (arredondado para baixo):

| Peça | Dano de Sangue | Mana para o Atacante | Custo de Reviver (Sacrifício) |
| --- | :---: | :---: | :---: |
| Peão | `-2 PV` | `+1 Mana` | `4 PV` |
| Cavalo | `-4 PV` | `+2 Mana` | `8 PV` |
| Bispo | `-4 PV` | `+2 Mana` | `8 PV` |
| Torre | `-6 PV` | `+3 Mana` | `12 PV` |
| Dama | `-8 PV` | `+4 Mana` | `16 PV` |
| Rei | `-15 PV` | `+7 Mana` | *Proibido reviver* |

---

## 3. Fluxo do Turno

1. **Início do Turno:**
   - Banner central de entrada do turno (0,8 s) com sinal sonoro perceptível.
   - Resolução automática de **Vigílias** (efeitos aliados agendados) e **Presságios** (efeitos inimigos agendados).
   - Compra de **1 carta** do baralho embaralhado.
   - **Queima de Vela (Overdraw):** o limite máximo da mão é **8 cartas**. Comprar uma carta com a mão cheia queima a carta excedente e registra o evento no histórico.
2. **Fase `pre_move` (Antes de mover):**
   - Você pode conjurar cartas de momento `pre_move` ou `any`, usar o **Sacrifício de Sangue** (1x por turno) e realizar seu movimento de peça (ou Roque).
3. **Fase `post_move` (Após mover):**
   - Mover uma peça **não encerra o turno automaticamente**. Você ainda pode jogar rituais ou invocações `post_move` / `any`, ou clicar em **Encerrar Turno**.
4. **Relógio de Turno:** limite de **200 segundos (03:20)** por turno; ao expirar, o turno passa automaticamente.
5. **Histórico Unificado da Rodada:** todas as ações executadas no turno (cartas conjuradas, movimento, capturas, reflexo de Espinhos de Ferro, Xeque e Xeque-Mate) são agrupadas em **um único bloco cronológico por rodada**.

---

## 4. Ações Especiais de Tabuleiro

### Sacrifício de Sangue (1x por turno)
Ação de altar disponível independentemente de cartas (bloqueada se o custo for fatal):
- **Comprar Carta:** paga **2 PV de Sangue** para comprar 1 carta extra.
- **Reviver Peça do Cemitério:** paga **2× o valor de Sangue da peça** para trazê-la de volta em qualquer casa livre (Rei é proibido).

### Promoção de Peão (5 Opções)
Ao alcançar a última fileira, o Peão pode ser promovido a **Dama**, **Torre**, **Bispo**, **Cavalo** ou ser **Sacrificado** para adicionar **+4 cartas aleatórias fora do seu baralho** à mão.

### Espinhos de Ferro (*Iron Thorns*)
Quando uma peça protegida por **Espinhos de Ferro** é capturada, o atacante sofre o **reflexo exato do dano de Sangue** daquela peça (ex.: capturar um Peão causa `-2 PV` ao defensor e `-2 PV` refletidos ao atacante; Torre `-6 PV`; Dama `-8 PV`).

---

## 5. Catálogo de 54 Cartas e Baralhos

- **Total de Cartas:** **54 cartas únicas**, organizadas em 5 famílias (*Movimento*, *Ressurreição*, *Defesa*, *Ataque* e *Controle*) e 4 categorias de momento (*Súbito*, *Ritual*, *Vigília* e *Presságio*).
- **8 Cartas Supremas ★:** efeitos de alto impacto que também transformam a arena (entre 7 cenários vivos) e a música da partida por **4 turnos**.
- **Aleatoriedade do Baralho:** seja no modo **Baralho Geral (54 cartas)**, **Baralhos de Classe** ou **Baralho Personalizado**, a pilha de compras passa por embaralhamento determinístico (Fisher-Yates com semente da partida) garantindo sorteio justo e sincronizável no modo Online P2P.
- **Regras de Baralho Personalizado:**
  - Mínimo de **30 cartas** e máximo de **54 cartas**;
  - Até **2 cópias** de cada carta comum;
  - Máximo de **1 cópia** de cada Carta Suprema ★.
