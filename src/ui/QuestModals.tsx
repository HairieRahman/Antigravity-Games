import { useState } from 'react';
import { QUEST_DATA, type TriviaTierDef } from '../mysteries';
import type { LoreBadge, PersistedQuestProgress } from '../economy';

/* ============================================================================
 * 1. SOLO MYSTERY: "The Broken Astrolabe" Ring Alignment Logic Puzzle Modal
 * ========================================================================== */

export interface AstrolabePuzzleModalProps {
  questProgress: PersistedQuestProgress;
  onSolveAstrolabe: () => void;
  onClose: () => void;
}

export function AstrolabePuzzleModal({
  questProgress,
  onSolveAstrolabe,
  onClose,
}: AstrolabePuzzleModalProps) {
  const astrolabe = QUEST_DATA.quests.brokenAstrolabe;
  const [selections, setSelections] = useState<Record<string, string>>({
    outer: astrolabe.puzzle.rings[0].options[0].value,
    middle: astrolabe.puzzle.rings[1].options[1].value,
    inner: astrolabe.puzzle.rings[2].options[0].value,
  });
  const [feedback, setFeedback] = useState<string | null>(null);

  const cluesFound = astrolabe.clues.filter((c) => questProgress.astrolabeClueIds.includes(c.id));

  const handleAlign = () => {
    const allCorrect = astrolabe.puzzle.rings.every((ring) => selections[ring.id] === ring.correct);
    if (allCorrect) {
      setFeedback('Perfect celestial resonance! The brass rings lock and unseal the Hidden Chest nearby.');
      onSolveAstrolabe();
    } else {
      setFeedback(
        'The gimbal rings slip out of harmony. Review the 3 glowing Observatory clues for the Sun, Moon, and Polaris symbols!',
      );
    }
  };

  return (
    <div className="modal-backdrop hud-interactive" onClick={onClose}>
      <div className="glass-card modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="modal-kicker">Solo Mystery · Crystal Observatory</span>
            <h2>{astrolabe.title}</h2>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <p className="modal-intro">{astrolabe.puzzle.prompt}</p>

        {/* Clue Notebook Summary */}
        <div className="clue-summary-box">
          <div className="clue-summary-head">
            <strong>Observatory Clues Collected</strong>
            <span className="mystery-chip">
              {cluesFound.length} / {astrolabe.clues.length}
            </span>
          </div>
          {cluesFound.length === 0 ? (
            <p className="clue-empty">
              Tip: Inspect the 3 glowing stone clues around the Observatory cliffs (or test your astronomy knowledge right now!).
            </p>
          ) : (
            <ul className="clue-mini-list">
              {cluesFound.map((c) => (
                <li key={c.id}>{c.text}</li>
              ))}
            </ul>
          )}
        </div>

        {questProgress.astrolabeActivated ? (
          <div className="solved-banner">
            <strong>✦ Astrolabe Aligned!</strong>
            <p>
              {questProgress.astrolabeChestOpened
                ? 'You unsealed and claimed the Star-Reader’s Hidden Chest!'
                : 'Look beside the Observatory dais — the Hidden Chest has unsealed!'}
            </p>
          </div>
        ) : (
          <>
            <div className="ring-puzzle-list">
              {astrolabe.puzzle.rings.map((ring) => (
                <div key={ring.id} className="ring-puzzle-row">
                  <label>{ring.label}</label>
                  <div className="chip-row">
                    {ring.options.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`chip-btn ${selections[ring.id] === opt.value ? 'selected' : ''}`}
                        onClick={() => {
                          setFeedback(null);
                          setSelections((prev) => ({ ...prev, [ring.id]: opt.value }));
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {feedback && <p className="puzzle-feedback">{feedback}</p>}

            <div className="modal-footer-row">
              <button type="button" className="primary-cta-btn" onClick={handleAlign}>
                Align Celestial Rings
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. LEARNING CHALLENGE: "Keeper's Trivia & Logic Trial" Modal
 * ========================================================================== */

export interface KeepersTrialModalProps {
  npcId: string;
  completedTiers: string[];
  onCompleteTier: (tier: TriviaTierDef) => void;
  onClose: () => void;
}

export function KeepersTrialModal({
  npcId,
  completedTiers,
  onCompleteTier,
  onClose,
}: KeepersTrialModalProps) {
  const trial = QUEST_DATA.quests.keepersTrial;
  const npc = trial.npcs.find((n) => n.id === npcId) ?? trial.npcs[0];

  const [activeTierId, setActiveTierId] = useState<string | null>(null);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [wasCorrect, setWasCorrect] = useState<boolean | null>(null);

  const activeTier = trial.tiers.find((t) => t.id === activeTierId) ?? null;
  const currentQuestion = activeTier ? activeTier.questions[questionIdx] : null;

  const startTier = (tierId: string) => {
    setActiveTierId(tierId);
    setQuestionIdx(0);
    setSelectedChoice(null);
    setWasCorrect(null);
  };

  const handleSelectChoice = (idx: number) => {
    if (!currentQuestion || selectedChoice !== null) return;
    setSelectedChoice(idx);
    setWasCorrect(idx === currentQuestion.correctIndex);
  };

  const handleNext = () => {
    if (!activeTier || !currentQuestion) return;
    if (!wasCorrect) {
      // Allow immediate retry after learning explanation
      setSelectedChoice(null);
      setWasCorrect(null);
      return;
    }
    if (questionIdx + 1 < activeTier.questions.length) {
      setQuestionIdx((i) => i + 1);
      setSelectedChoice(null);
      setWasCorrect(null);
    } else {
      onCompleteTier(activeTier);
      setActiveTierId(null);
      setQuestionIdx(0);
      setSelectedChoice(null);
      setWasCorrect(null);
    }
  };

  return (
    <div className="modal-backdrop hud-interactive" onClick={onClose}>
      <div className="glass-card modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="modal-kicker">
              {npc.name} · {npc.role}
            </span>
            <h2>{trial.title}</h2>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        {!activeTier ? (
          <>
            <blockquote className="npc-quote">“{npc.greeting}”</blockquote>
            <div className="tier-list">
              {trial.tiers.map((tier) => {
                const done = completedTiers.includes(tier.id);
                return (
                  <div key={tier.id} className={`tier-card ${done ? 'solved' : ''}`}>
                    <div className="tier-head">
                      <div>
                        <strong>{tier.title}</strong>
                        <span className="tier-reward-line">
                          ◆ {tier.rewards.diamonds} · ● {tier.rewards.coins} · +{tier.rewards.xp} XP
                        </span>
                      </div>
                      <button
                        type="button"
                        className={done ? 'glass-btn' : 'primary-cta-btn small'}
                        onClick={() => startTier(tier.id)}
                      >
                        {done ? 'Replay' : 'Begin'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          currentQuestion && (
            <div className="trivia-stage">
              <div className="trivia-progress-row">
                <span className="mystery-chip">{activeTier.subject}</span>
                <span className="trivia-step">
                  Question {questionIdx + 1} of {activeTier.questions.length}
                </span>
              </div>

              <p className="trivia-question">{currentQuestion.prompt}</p>

              <div className="trivia-choices">
                {currentQuestion.choices.map((choice, idx) => {
                  const isSelected = selectedChoice === idx;
                  const stateClass =
                    selectedChoice === null
                      ? ''
                      : idx === currentQuestion.correctIndex && wasCorrect
                        ? 'correct'
                        : isSelected && !wasCorrect
                          ? 'wrong'
                          : '';
                  return (
                    <button
                      key={idx}
                      type="button"
                      className={`trivia-choice-btn ${stateClass}`}
                      onClick={() => handleSelectChoice(idx)}
                    >
                      <span className="choice-letter">{String.fromCharCode(65 + idx)}</span>
                      <span>{choice}</span>
                    </button>
                  );
                })}
              </div>

              {selectedChoice !== null && (
                <div className={`trivia-explain ${wasCorrect ? 'ok' : 'retry'}`}>
                  <strong>{wasCorrect ? '✦ Correct!' : 'Not quite — try again!'}</strong>
                  <p>{currentQuestion.explanation}</p>
                </div>
              )}

              <div className="modal-footer-row between">
                <button type="button" className="glass-btn" onClick={() => setActiveTierId(null)}>
                  ← Tiers
                </button>
                {selectedChoice !== null && (
                  <button type="button" className="primary-cta-btn" onClick={handleNext}>
                    {!wasCorrect
                      ? 'Retry Question'
                      : questionIdx + 1 < activeTier.questions.length
                        ? 'Next Question →'
                        : 'Claim Tier Rewards ✦'}
                  </button>
                )}
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. TOWN NOTICE BOARD / QUEST JOURNAL & LORE BADGES MODAL
 * ========================================================================== */

export interface QuestJournalModalProps {
  questProgress: PersistedQuestProgress;
  badges: LoreBadge[];
  aiCompanionActive: boolean;
  onToggleAiCompanion: () => void;
  onOpenTrivia: () => void;
  onClose: () => void;
}

export function QuestJournalModal({
  questProgress,
  badges,
  aiCompanionActive,
  onToggleAiCompanion,
  onOpenTrivia,
  onClose,
}: QuestJournalModalProps) {
  const { brokenAstrolabe, keepersTrial, twinPlates } = QUEST_DATA.quests;
  const astrolabeClues = questProgress.astrolabeClueIds.length;
  const triviaTiers = questProgress.completedTriviaTiers.length;

  return (
    <div className="modal-backdrop hud-interactive" onClick={onClose}>
      <div className="glass-card modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="modal-kicker">Nexus Square · Notice Board</span>
            <h2>Quests, Mysteries & Lore Badges</h2>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <ul className="mystery-list">
          {/* Quest 1: Solo Mystery */}
          <li className={`mystery-item ${questProgress.astrolabeChestOpened ? 'solved' : ''}`}>
            <div className="mystery-item-head">
              <strong>1. {brokenAstrolabe.title} (Solo Mystery)</strong>
              <span className="mystery-status">
                {questProgress.astrolabeChestOpened
                  ? 'Completed ✦'
                  : `${astrolabeClues}/3 Clues · ${questProgress.astrolabeActivated ? 'Chest Unsealed' : 'Rings Unaligned'}`}
              </span>
            </div>
            <p>{brokenAstrolabe.summary}</p>
          </li>

          {/* Quest 2: Learning Challenge */}
          <li className={`mystery-item ${triviaTiers >= keepersTrial.tiers.length ? 'solved' : ''}`}>
            <div className="mystery-item-head">
              <strong>2. {keepersTrial.title} (Learning)</strong>
              <span className="mystery-status">
                {triviaTiers}/{keepersTrial.tiers.length} Tiers
              </span>
            </div>
            <p>{keepersTrial.summary}</p>
            <div className="inline-quest-actions">
              <button type="button" className="glass-btn" onClick={onOpenTrivia}>
                Practice with Keeper Lyra →
              </button>
            </div>
          </li>

          {/* Quest 3: Co-op Mystery */}
          <li className={`mystery-item ${questProgress.twinPlatesSolved ? 'solved' : ''}`}>
            <div className="mystery-item-head">
              <strong>3. {twinPlates.title} (Co-op)</strong>
              <span className="mystery-status">
                {questProgress.twinPlatesSolved ? 'Synchronized ✦' : 'Needs 2 Players / Pip AI'}
              </span>
            </div>
            <p>{twinPlates.summary}</p>
            <div className="inline-quest-actions">
              <button type="button" className="glass-btn" onClick={onToggleAiCompanion}>
                {aiCompanionActive ? 'Dismiss Pip (AI Helper)' : 'Summon Pip (Solo Co-op Helper)'}
              </button>
            </div>
          </li>
        </ul>

        {/* Earned Lore Badges */}
        <div className="custom-group">
          <label>Earned Lore Badges ({badges.length})</label>
          {badges.length === 0 ? (
            <p className="clue-empty">Solve mysteries and complete learning tiers to collect permanent Lore Badges.</p>
          ) : (
            <div className="badge-row">
              {badges.map((b) => (
                <span key={b.id} className="lore-badge-pill" title={b.description}>
                  <span>{b.icon}</span> {b.title}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
