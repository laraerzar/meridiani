'use client';

import { ApiError } from '@/api/api';
import { gameText } from '../gameText';
import { GAME_MODES } from '../useGame';
import { useEffect, useState } from 'react';
import { TOKEN_KEY, useAuth } from '../useAuth';
import { getBestGameResults, getCategoryStats, getGameResults, getReviewTopics } from '@/service/resultsService';

import {
  COUNTRY_GUESS_MODE,
  type BestGameResult,
  type CategoryStat,
  type ReviewTopics,
  type SavedGameResult,
} from '@/api/types';

import Link from 'next/link';
import styles from './progress.module.css';

const HISTORY_LIMIT = 20;
const text = gameText.progress;

type LoadState =
  | { status: 'loading' }
  | { status: 'loginRequired' }
  | { status: 'error'; message: string }
  | {
      status: 'loaded';
      history: SavedGameResult[];
      best: BestGameResult[];
      stats: CategoryStat[];
      review: ReviewTopics;
    };

// ime in ikona načina; neznan način (npr. nov način, ki ga še ni v GAME_MODES) pokaže svoj ključ
const modeInfo = (mode: string) => {
  const gameMode = GAME_MODES.find((item) => (item.kind === 'map' ? item.type : COUNTRY_GUESS_MODE) === mode);
  return gameMode ? { name: gameMode.name, icon: gameMode.icon } : { name: mode, icon: '🧭' };
};

// ime in ikona kategorije vprašanj, neznana kategorija pokaže svoj ključ
const categoryInfo = (category: string) => text.categories[category] ?? { name: category, icon: '📚' };

// pri Ugotovi državo štejejo uganjene države, drugod točke
const scoreLabel = (result: SavedGameResult) =>
  result.mode === COUNTRY_GUESS_MODE ? text.countriesFound(result.correctAnswers) : text.points(result.points);

// pravilni, delno pravilni in napačni odgovori; pri Ugotovi državo delnih odgovorov ni
function AnswerBreakdown({ result }: { result: SavedGameResult }) {
  if (result.mode === COUNTRY_GUESS_MODE)
    return <>{text.correct(result.correctAnswers, result.totalQuestions)}</>;

  const wrong = result.totalQuestions - result.correctAnswers - result.partialAnswers;

  return (
    <span className={styles.breakdown}>
      <span className={styles.good}>{text.correctAnswers(result.correctAnswers)}</span>
      <span className={styles.partial}>{text.partialAnswers(result.partialAnswers)}</span>
      <span className={styles.bad}>{text.wrongAnswers(wrong)}</span>
    </span>
  );
}

const formatDate = (isoDate: string) =>
  new Date(isoDate).toLocaleString('sl-SI', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

const formatDuration = (durationMs: number | null) => {
  if (durationMs === null)
    return '—';

  const seconds = Math.round(durationMs / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

// teme za ponovitev: šibke kategorije in vprašanja, ki jih je uporabnik nazadnje zgrešil
function ReviewSection({ review }: { review: ReviewTopics }) {
  const isEmpty = review.categories.length === 0 && review.questions.length === 0;

  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>{text.reviewHeading}</h2>
      {isEmpty ? (
        <p className={styles.message}>{text.reviewEmpty}</p>
      ) : (
        <div className={styles.reviewCard}>
          <p className={styles.muted}>{text.reviewIntro}</p>

          {review.categories.length > 0 && (
            <>
              <h3 className={styles.reviewLabel}>{text.weakCategoriesLabel}</h3>
              <ul className={styles.weakCategories}>
                {review.categories.map((weak) => {
                  const category = categoryInfo(weak.category);
                  return (
                    <li key={weak.category} className={styles.weakCategory}>
                      <span className={styles.weakCategoryName}>
                        {category.icon} {category.name}
                      </span>
                      <span className={styles.muted}>{text.weakCategory(weak.accuracy, weak.answered)}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {review.questions.length > 0 && (
            <>
              <h3 className={styles.reviewLabel}>{text.reviewQuestionsLabel}</h3>
              <ul className={styles.reviewQuestions}>
                {review.questions.map((question) => (
                  <li key={`${question.category}:${question.questionId}`} className={styles.reviewQuestion}>
                    <span className={styles.reviewIcon}>{categoryInfo(question.category).icon}</span>
                    <div>
                      <p className={styles.reviewPrompt}>{question.prompt}</p>
                      {question.fact && <p className={styles.reviewFact}>{question.fact}</p>}
                      <p className={styles.reviewAttempts}>{text.attempts(question.attempts, question.correct)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}

// uspešnost po kategorijah: vrstica za vsako kategorijo s trakom pravilnih, delnih in napačnih odgovorov
function StatsSection({ stats }: { stats: CategoryStat[] }) {
  if (stats.length === 0) return null;

  const percent = (count: number, total: number) => `${(count / total) * 100}%`;

  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>{text.statsHeading}</h2>
      <div className={styles.statsCard}>
        <p className={styles.legend}>
          <span className={styles.legendGood}>{text.statsLegend.correct}</span>
          <span className={styles.legendPartial}>{text.statsLegend.partial}</span>
          <span className={styles.legendWrong}>{text.statsLegend.wrong}</span>
        </p>
        <ul className={styles.statList}>
          {stats.map((stat) => {
            const category = categoryInfo(stat.category);
            const wrong = stat.answered - stat.correct - stat.partial;
            return (
              <li key={stat.category} className={styles.statRow}>
                <div className={styles.statHeader}>
                  <span className={styles.statName}>
                    {category.icon} {category.name}
                  </span>
                  <span className={styles.statAccuracy}>{text.accuracy(stat.accuracy)}</span>
                </div>
                <div className={styles.bar} aria-hidden="true">
                  <span className={styles.barGood} style={{ width: percent(stat.correct, stat.answered) }} />
                  <span className={styles.barPartial} style={{ width: percent(stat.partial, stat.answered) }} />
                  <span className={styles.barWrong} style={{ width: percent(wrong, stat.answered) }} />
                </div>
                <p className={styles.muted}>
                  {text.answered(stat.answered)}
                  {stat.averageDistanceKm !== null && ` · ${text.averageDistance(stat.averageDistanceKm)}`}
                </p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function ProgressPage() {
  const auth = useAuth();

  const [state, setState] = useState<LoadState>(() =>
    localStorage.getItem(TOKEN_KEY) ? { status: 'loading' } : { status: 'loginRequired' },
  );

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY))
      return;

    let ignore = false;

    // useAuth je žeton že dodal v glave zahtev, ker se njegov effect izvede pred tem
    Promise.all([getGameResults(HISTORY_LIMIT), getBestGameResults(), getCategoryStats(), getReviewTopics()])
      .then(([history, best, stats, review]) => {
        if (!ignore)
          setState({ status: 'loaded', history, best, stats, review });
      })
      .catch((error: unknown) => {
        if (ignore)
          return;
        
        setState(
          error instanceof ApiError && error.status === 401
            ? { status: 'loginRequired' }
            : { status: 'error', message: error instanceof Error ? error.message : text.loadError },
        );
      });

    return () => {
      ignore = true;
    };
  }, []);

  const totalGames = state.status === 'loaded' ? state.best.reduce((sum, best) => sum + best.gamesPlayed, 0) : 0;

  return (
    <div className={styles.page}>
      <main className={styles.container}>
        <header className={styles.header}>
          <Link href="/" className={styles.backLink}>
            {text.backLabel}
          </Link>
          <p className={styles.eyebrow}>{text.eyebrow}</p>
          <h1 className={styles.title}>{text.title}</h1>
          {auth.user && state.status === 'loaded' && (
            <p className={styles.subtitle}>
              {text.greeting(auth.user.username)} {totalGames > 0 && text.totalGames(totalGames)}
            </p>
          )}
        </header>

        {state.status === 'loading' && <p className={styles.message}>{text.loading}</p>}

        {state.status === 'loginRequired' && (
          <div className={styles.message}>
            <p>{text.loginRequired}</p>
            <Link href="/" className={styles.action}>
              {text.loginAction}
            </Link>
          </div>
        )}

        {state.status === 'error' && (
          <div className={styles.message}>
            <p>{text.loadError}</p>
            <p className={styles.muted}>{state.message}</p>
          </div>
        )}

        {state.status === 'loaded' && state.history.length === 0 && (
          <div className={styles.message}>
            <p>{text.emptyState}</p>
            <Link href="/" className={styles.action}>
              {text.playAction}
            </Link>
          </div>
        )}

        {state.status === 'loaded' && state.history.length > 0 && (
          <>
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>{text.bestHeading}</h2>
              <div className={styles.bestGrid}>
                {state.best.map((best) => {
                  const mode = modeInfo(best.mode);
                  return (
                    <article key={`${best.mode}:${best.level}`} className={styles.bestCard}>
                      <div className={styles.bestHeader}>
                        <span className={styles.bestIcon}>{mode.icon}</span>
                        <div>
                          <h3 className={styles.bestName}>{mode.name}</h3>
                          <p className={styles.muted}>{text.level(best.level)}</p>
                        </div>
                      </div>
                      <p className={styles.bestScore}>{scoreLabel(best)}</p>
                      <p className={styles.muted}>
                        <AnswerBreakdown result={best} />
                        {best.durationMs !== null && ` · ${formatDuration(best.durationMs)}`}
                      </p>
                      <p className={styles.bestPlayed}>{text.gamesPlayed(best.gamesPlayed)}</p>
                    </article>
                  );
                })}
              </div>
            </section>

            <ReviewSection review={state.review} />

            <StatsSection stats={state.stats} />

            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>{text.historyHeading}</h2>
              <div className={styles.tableWrapper}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>{text.columns.date}</th>
                      <th>{text.columns.mode}</th>
                      <th>{text.columns.score}</th>
                      <th>{text.columns.correct}</th>
                      <th>{text.columns.time}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.history.map((result) => {
                      const mode = modeInfo(result.mode);
                      return (
                        <tr key={result.id}>
                          <td>{formatDate(result.playedAt)}</td>
                          <td>
                            {mode.icon} {mode.name}
                          </td>
                          <td className={styles.score}>{scoreLabel(result)}</td>
                          <td>
                            <AnswerBreakdown result={result} />
                          </td>
                          <td>{formatDuration(result.durationMs)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

export default ProgressPage;