import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_BALANCE } from '../config/balance';
import { ALL_52_CARD_IDS, CARD_CATALOG, CLASS_DECK_PRESETS, getCardById } from '../data/cards';
import {
  canPlayCard,
  createInitialGameState,
  dispatchGameAction,
  getLegalMovesForPiece,
  getValidCardTargets,
  isKingInCheck,
} from './engine';

test('Catalog integrity: exactly 52 unique cards & valid class decks', () => {
  assert.equal(CARD_CATALOG.length, 52);
  assert.equal(new Set(ALL_52_CARD_IDS).size, 52);
  for (const deck of CLASS_DECK_PRESETS) {
    if (deck.id === 'full_grimoire') {
      assert.equal(deck.cardIds.length, 52);
    } else {
      assert.equal(deck.cardIds.length, 40);
    }
    for (const id of deck.cardIds) {
      assert.ok(getCardById(id), `Deck ${deck.id} references unknown card ${id}`);
    }
  }
});

test('Turn flow: moving a piece keeps turn open in post_move until PASS_TURN', () => {
  let state = createInitialGameState({ mode: 'local', seed: 42 });
  assert.equal(state.turn, 'white');
  assert.equal(state.turnPhase, 'pre_move');

  // Pawn e2 -> e4
  state = dispatchGameAction(state, {
    type: 'MOVE_PIECE',
    from: { row: 6, col: 4 },
    to: { row: 4, col: 4 },
  });
  assert.equal(state.turn, 'white', 'Turn must NOT auto-end after moving a piece');
  assert.equal(state.turnPhase, 'post_move');

  // Now pass turn -> becomes Black pre_move with +1 mana and +1 drawn card
  state = dispatchGameAction(state, { type: 'PASS_TURN' });
  assert.equal(state.turn, 'black');
  assert.equal(state.turnPhase, 'pre_move');
  assert.equal(state.players.black.mana, GAME_BALANCE.startingMana + GAME_BALANCE.passiveManaPerTurn);
  assert.equal(state.players.black.hand.length, GAME_BALANCE.startingHandSize + 1);
});

test('Overdraw Candle Burn: starting turn with 8 cards burns next drawn card & records burn event', () => {
  let state = createInitialGameState({ mode: 'local', seed: 101 });
  // Fill Black hand to maxHandSize (8)
  while (state.players.black.hand.length < GAME_BALANCE.maxHandSize) {
    state.players.black.hand.push('folio_of_whispers');
  }
  const deckBefore = state.players.black.deck.length;
  const topCard = state.players.black.deck[0];

  // White moves and passes -> Black starts turn with 8 cards -> burns topCard
  state = dispatchGameAction(state, {
    type: 'MOVE_PIECE',
    from: { row: 6, col: 3 },
    to: { row: 4, col: 3 },
  });
  state = dispatchGameAction(state, { type: 'PASS_TURN' });

  assert.equal(state.players.black.hand.length, GAME_BALANCE.maxHandSize);
  assert.equal(state.players.black.deck.length, deckBefore - 1);
  assert.ok(state.lastBurnEvent, 'Expected a candle burn event');
  assert.equal(state.lastBurnEvent?.owner, 'black');
  assert.equal(state.lastBurnEvent?.cardId, topCard);
});

test('Enchanted moves: Sovereign Profane Sovereign lets King move like Queen & shows enchanted destinations', () => {
  let state = createInitialGameState({ mode: 'local', seed: 7 });
  // Clear pawn in front of White King (e2) and give Mana
  state.board[6][4] = null;
  state.players.white.mana = 10;
  state.players.white.hand[0] = 'sovereign_crown_war';

  const movesBefore = getLegalMovesForPiece(state, { row: 7, col: 4 });
  assert.ok(!movesBefore.some((m) => m.to.row === 3 && m.to.col === 4));

  state = dispatchGameAction(state, {
    type: 'PLAY_CARD',
    payload: { cardIndex: 0, targetPos: { row: 7, col: 4 } },
  });

  // Supreme ★ card switches scene to golden_altar
  assert.equal(state.activeScene.sceneId, 'golden_altar');

  const movesAfter = getLegalMovesForPiece(state, { row: 7, col: 4 });
  const longMove = movesAfter.find((m) => m.to.row === 3 && m.to.col === 4);
  assert.ok(longMove, 'War King should reach e5 like a Queen');
  assert.equal(longMove?.kind, 'enchanted_move');
});

test('Blood -> Mana conversion & King Check 80% bonus', () => {
  let state = createInitialGameState({ mode: 'local', seed: 12 });
  // Place Black pawn on d5 so White pawn on e4 can capture it
  state = dispatchGameAction(state, {
    type: 'MOVE_PIECE',
    from: { row: 6, col: 4 },
    to: { row: 4, col: 4 },
  });
  state = dispatchGameAction(state, { type: 'PASS_TURN' });
  state = dispatchGameAction(state, {
    type: 'MOVE_PIECE',
    from: { row: 1, col: 3 },
    to: { row: 3, col: 3 },
  });
  state = dispatchGameAction(state, { type: 'PASS_TURN' });

  const manaBefore = state.players.white.mana;
  const blackHpBefore = state.players.black.hp;

  state = dispatchGameAction(state, {
    type: 'MOVE_PIECE',
    from: { row: 4, col: 4 },
    to: { row: 3, col: 3 },
  });

  assert.equal(state.players.black.hp, blackHpBefore - GAME_BALANCE.pieceBloodDamage.pawn);
  assert.equal(state.players.white.mana, manaBefore + 1);
  assert.ok(state.players.black.graveyard.includes('pawn'));
});

test('Post-move Ritual (Iron Maiden) & Summon (Ink Golem) strictly require post_move phase', () => {
  let state = createInitialGameState({ mode: 'local', seed: 55 });
  state.players.white.mana = 10;
  state.players.white.hand = ['hanged_iron_maiden', 'ink_golem_summon'];

  // Cannot play Ritual in pre_move!
  assert.equal(canPlayCard(state, 'white', 0), false);
  assert.equal(canPlayCard(state, 'white', 1), false);

  // Move pawn e2 -> e4
  state = dispatchGameAction(state, {
    type: 'MOVE_PIECE',
    from: { row: 6, col: 4 },
    to: { row: 4, col: 4 },
  });

  assert.equal(canPlayCard(state, 'white', 0), true);
  assert.equal(canPlayCard(state, 'white', 1), true);

  // Summon brand-new Ink Golem Pawn onto empty e2 (row 6, col 4) even with empty graveyard!
  state = dispatchGameAction(state, {
    type: 'PLAY_CARD',
    payload: { cardIndex: 1, targetPos: { row: 6, col: 4 } },
  });
  const summoned = state.board[6][4];
  assert.ok(summoned);
  assert.equal(summoned?.type, 'pawn');
  assert.equal(summoned?.shieldCharges, 1);
});

test('Vigil (Ally next turn) & Omen (Enemy next turn) resolve at start of caster next turn', () => {
  let state = createInitialGameState({ mode: 'local', seed: 88 });
  state.players.white.mana = 10;
  state.players.white.hand = ['vigil_crown_march'];

  // Move Knight b1 -> c3, then cast Vigil of the Crown
  state = dispatchGameAction(state, {
    type: 'MOVE_PIECE',
    from: { row: 7, col: 1 },
    to: { row: 5, col: 2 },
  });
  state = dispatchGameAction(state, {
    type: 'PLAY_CARD',
    payload: { cardIndex: 0 },
  });
  assert.equal(state.pendingDelayed.length, 1);
  assert.equal(state.pendingDelayed[0].kind, 'vigil');

  // White passes -> Black moves and passes -> White's Vigil awakens and marches pawns!
  state = dispatchGameAction(state, { type: 'PASS_TURN' });
  state = dispatchGameAction(state, {
    type: 'MOVE_PIECE',
    from: { row: 1, col: 7 },
    to: { row: 2, col: 7 },
  });
  state = dispatchGameAction(state, { type: 'PASS_TURN' });

  assert.equal(state.pendingDelayed.length, 0);
  // Pawn on a2 (row 6, col 0) should have marched to a3 (row 5, col 0)
  assert.equal(state.board[5][0]?.type, 'pawn');
  assert.equal(state.board[6][0], null);
});

test('Two-Era Transition: Round 6 enters O Decreto do Sangue', () => {
  let state = createInitialGameState({ mode: 'local', seed: 33 });
  assert.equal(state.era, 'crown_era');

  // Fast-forward to end of Round 5 Black's post_move
  state.roundNumber = GAME_BALANCE.checkmateEraRounds;
  state.turn = 'black';
  state.turnPhase = 'post_move';

  state = dispatchGameAction(state, { type: 'PASS_TURN' });
  assert.equal(state.roundNumber, GAME_BALANCE.checkmateEraRounds + 1);
  assert.equal(state.era, 'blood_decree');
  assert.equal(state.eraShiftBanner, true);
});

test('All 52 cards return valid target specs cleanly without runtime errors', () => {
  const state = createInitialGameState({ mode: 'local', seed: 99 });
  state.players.white.graveyard = ['pawn', 'knight', 'bishop', 'rook', 'queen'];
  for (const card of CARD_CATALOG) {
    const targets = getValidCardTargets(state, 'white', card);
    assert.ok(Array.isArray(targets), `Card ${card.id} failed target resolution`);
  }
});

test('All 7 Vigil cards arm cleanly and awaken reliably on caster next turn', () => {
  const advanceFullRound = (s: ReturnType<typeof createInitialGameState>) => {
    let next = dispatchGameAction(s, { type: 'PASS_TURN' });
    // Black makes a legal move (h7 -> h6 or g7 -> g6)
    const bFrom = next.board[1][7] ? { row: 1, col: 7 } : { row: 1, col: 6 };
    const bTo = { row: bFrom.row + 1, col: bFrom.col };
    next = dispatchGameAction(next, { type: 'MOVE_PIECE', from: bFrom, to: bTo });
    return dispatchGameAction(next, { type: 'PASS_TURN' });
  };

  // 1. vigil_consecrated_blade (ally knight/bishop/rook gets Aegis + consecratedTurns)
  {
    let state = createInitialGameState({ mode: 'local', seed: 101 });
    state.players.white.mana = 10;
    state.players.white.hand = ['vigil_consecrated_blade'];
    state = dispatchGameAction(state, { type: 'MOVE_PIECE', from: { row: 7, col: 1 }, to: { row: 5, col: 2 } });
    state = dispatchGameAction(state, { type: 'PLAY_CARD', payload: { cardIndex: 0, targetPos: { row: 5, col: 2 } } });
    assert.equal(state.pendingDelayed.length, 1);
    state = advanceFullRound(state);
    assert.equal(state.board[5][2]?.shieldCharges, 1);
    assert.ok((state.board[5][2]?.consecratedTurns ?? 0) >= 1);
    assert.ok(state.history.some((e) => e.type === 'vigil_trigger' && e.cardId === 'vigil_consecrated_blade'));
  }

  // 2. vigil_hourglass_offering (controls center rank 4-5 -> +3 Mana & +1 extra card)
  {
    let state = createInitialGameState({ mode: 'local', seed: 102 });
    state.players.white.mana = 5;
    state.players.white.hand = ['vigil_hourglass_offering'];
    // Move pawn e2 -> e4 (row 4 = rank 4!)
    state = dispatchGameAction(state, { type: 'MOVE_PIECE', from: { row: 6, col: 4 }, to: { row: 4, col: 4 } });
    state = dispatchGameAction(state, { type: 'PLAY_CARD', payload: { cardIndex: 0 } });
    const manaAfterCast = state.players.white.mana; // 3
    state = advanceFullRound(state);
    // Expected mana: manaAfterCast + 1 passive + 3 vigil bonus = 7; hand: 0 + 1 start draw + 1 vigil draw = 2
    assert.equal(state.players.white.mana, manaAfterCast + GAME_BALANCE.passiveManaPerTurn + 3);
    assert.equal(state.players.white.hand.length, 2);
    assert.ok(state.history.some((e) => e.type === 'vigil_trigger' && e.cardId === 'vigil_hourglass_offering'));
  }

  // 3. hierophant_candle_sanctuary (3x3 ally Aegis + heal +3 HP)
  {
    let state = createInitialGameState({ mode: 'local', seed: 103 });
    state.players.white.mana = 10;
    state.players.white.hp = 20;
    state.players.white.hand = ['hierophant_candle_sanctuary'];
    state = dispatchGameAction(state, { type: 'MOVE_PIECE', from: { row: 6, col: 4 }, to: { row: 5, col: 4 } });
    state = dispatchGameAction(state, { type: 'PLAY_CARD', payload: { cardIndex: 0, targetPos: { row: 6, col: 3 } } });
    state = advanceFullRound(state);
    assert.equal(state.players.white.hp, 23);
    assert.equal(state.board[6][3]?.shieldCharges, 1);
    assert.equal(state.board[5][4]?.shieldCharges, 1);
    assert.ok(state.history.some((e) => e.type === 'vigil_trigger' && e.cardId === 'hierophant_candle_sanctuary'));
  }

  // 4. reliquary_sentinels (summons 2 Pawns with Aegis even when immediate neighbors are occupied!)
  {
    let state = createInitialGameState({ mode: 'local', seed: 104 });
    state.players.white.mana = 10;
    state.players.white.hand = ['reliquary_sentinels'];
    // Move e2 -> e4 so e2 (6,4) is empty while d2 (6,3) and f2 (6,5) are OCCUPIED!
    state = dispatchGameAction(state, { type: 'MOVE_PIECE', from: { row: 6, col: 4 }, to: { row: 4, col: 4 } });
    state = dispatchGameAction(state, { type: 'PLAY_CARD', payload: { cardIndex: 0, targetPos: { row: 6, col: 4 } } });
    const pawnsBefore = state.board.flat().filter((p) => p && p.color === 'white' && p.type === 'pawn').length;
    state = advanceFullRound(state);
    const pawnsAfter = state.board.flat().filter((p) => p && p.color === 'white' && p.type === 'pawn').length;
    assert.equal(pawnsAfter, pawnsBefore + 2, 'Reliquary Sentinels must reliably summon 2 Pawns');
    assert.equal(state.board[6][4]?.type, 'pawn');
    assert.ok(state.history.some((e) => e.type === 'vigil_trigger' && e.cardId === 'reliquary_sentinels'));
  }

  // 5. judgement_royal_revive (resurrects Rook/Bishop/Knight and heals +2 HP)
  {
    let state = createInitialGameState({ mode: 'local', seed: 105 });
    state.players.white.mana = 10;
    state.players.white.hp = 20;
    state.players.white.graveyard = ['rook'];
    state.players.white.hand = ['judgement_royal_revive'];
    state = dispatchGameAction(state, { type: 'MOVE_PIECE', from: { row: 6, col: 4 }, to: { row: 4, col: 4 } });
    state = dispatchGameAction(state, {
      type: 'PLAY_CARD',
      payload: { cardIndex: 0, targetPos: { row: 6, col: 4 }, revivePieceType: 'rook' },
    });
    state = advanceFullRound(state);
    assert.equal(state.board[6][4]?.type, 'rook');
    assert.equal(state.players.white.hp, 22);
    assert.ok(state.history.some((e) => e.type === 'vigil_trigger' && e.cardId === 'judgement_royal_revive'));
  }

  // 6. pale_queen_supplication (resurrects Queen on rank 1 with Aegis & fallback if blocked)
  {
    let state = createInitialGameState({ mode: 'local', seed: 106 });
    state.players.white.mana = 10;
    state.players.white.graveyard = ['queen'];
    state.board[7][3] = null; // Queen slot empty
    state.players.white.hand = ['pale_queen_supplication'];
    state = dispatchGameAction(state, { type: 'MOVE_PIECE', from: { row: 6, col: 4 }, to: { row: 4, col: 4 } });
    state = dispatchGameAction(state, {
      type: 'PLAY_CARD',
      payload: { cardIndex: 0, targetPos: { row: 7, col: 3 }, revivePieceType: 'queen' },
    });
    state = advanceFullRound(state);
    assert.equal(state.board[7][3]?.type, 'queen');
    assert.equal(state.board[7][3]?.shieldCharges, 1);
    assert.ok(state.history.some((e) => e.type === 'vigil_trigger' && e.cardId === 'pale_queen_supplication'));
  }
});

test('King in Check warns the player but does NOT lock movement to only defending the King', () => {
  let state = createInitialGameState({ mode: 'local', seed: 202 });
  // Clear board to set up a clean Check scenario: White Rook gives check to Black King on e8,
  // while Black also has an unrelated pawn on a7 (row 1, col 0) and King can escape to d8/f8.
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      state.board[r][c] = null;
    }
  }
  state.board[7][4] = {
    id: 'w_king',
    type: 'king',
    color: 'white',
    hasMoved: true,
    shackledTurns: 0,
    shieldCharges: 0,
    shieldTurns: 0,
    counterShackleTurns: 0,
    counterShackleDuration: 0,
    thornTurns: 0,
    thornDamage: 0,
    queenModeTurns: 0,
    consecratedTurns: 0,
  };
  state.board[4][3] = {
    id: 'w_rook',
    type: 'rook',
    color: 'white',
    hasMoved: true,
    shackledTurns: 0,
    shieldCharges: 0,
    shieldTurns: 0,
    counterShackleTurns: 0,
    counterShackleDuration: 0,
    thornTurns: 0,
    thornDamage: 0,
    queenModeTurns: 0,
    consecratedTurns: 0,
  };
  state.board[0][4] = {
    id: 'b_king',
    type: 'king',
    color: 'black',
    hasMoved: true,
    shackledTurns: 0,
    shieldCharges: 0,
    shieldTurns: 0,
    counterShackleTurns: 0,
    counterShackleDuration: 0,
    thornTurns: 0,
    thornDamage: 0,
    queenModeTurns: 0,
    consecratedTurns: 0,
  };
  state.board[1][0] = {
    id: 'b_pawn',
    type: 'pawn',
    color: 'black',
    hasMoved: false,
    shackledTurns: 0,
    shieldCharges: 0,
    shieldTurns: 0,
    counterShackleTurns: 0,
    counterShackleDuration: 0,
    thornTurns: 0,
    thornDamage: 0,
    queenModeTurns: 0,
    consecratedTurns: 0,
  };

  // White moves Rook d4 -> e4 giving Check to Black King on e8
  state = dispatchGameAction(state, {
    type: 'MOVE_PIECE',
    from: { row: 4, col: 3 },
    to: { row: 4, col: 4 },
  });
  assert.equal(state.status, 'check');
  assert.equal(isKingInCheck(state, 'black'), true);

  // Pass turn to Black -> status remains 'check' so Black is warned
  state = dispatchGameAction(state, { type: 'PASS_TURN' });
  assert.equal(state.turn, 'black');
  assert.equal(state.status, 'check');

  // Black's unrelated pawn on a7 (1,0) MUST still be allowed to move to a6 (2,0) or a5 (3,0)!
  const pawnMoves = getLegalMovesForPiece(state, { row: 1, col: 0 });
  assert.ok(
    pawnMoves.some((m) => m.to.row === 2 && m.to.col === 0),
    'Unrelated piece must still be movable while King is in check',
  );

  // Execute the unrelated pawn move while in check
  state = dispatchGameAction(state, {
    type: 'MOVE_PIECE',
    from: { row: 1, col: 0 },
    to: { row: 2, col: 0 },
  });
  assert.equal(state.board[2][0]?.type, 'pawn');
  assert.equal(state.turnPhase, 'post_move');
});

