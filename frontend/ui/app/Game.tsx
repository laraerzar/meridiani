'use client';

import { useEffect, useRef, useState } from 'react';
import type {
  AnswerShape,
  EuropeMapClickEvent,
  EuropeMapDisplay,
  EuropeMapRefHandle,
  QuestionFeedback,
} from '@meridiani/components';
import {
  Card,
  CardsModal,
  CountryGuessPanel,
  EuropeMap,
  FloatingPanel,
  GameButton,
  GameplayInstructions,
  Leaderboards,
  LoadingSpinner,
  Overlay,
  PlayerScore,
  QuestionPanel,
  ResultSummary,
} from '@meridiani/components';
import type {
  LeaderboardContent,
  LeaderboardEntry as ComponentLeaderboardEntry,
  ResultSummaryContent,
} from '@meridiani/components';
import { getBundledMapGeoData } from '@/api/apiGeoService';
import {
  checkCountryGuess,
  createCountryGuessGame,
  finishCountryGuessGame,
  pauseCountryGuessGame,
  resumeCountryGuessGame,
  skipCountry,
} from '@/service/countryGuessService';
import { getMapGeoData } from '@/service/geoService';
import { QuestionType } from '@/api/types';
import { answerMapQuestion, createMapGame, getLeaderboard } from '@/api/apiQuestionsService';
import { BONUS_WINDOW_MS, MIN_LEVEL, maxPointsForLevel } from './levels';
import { GameData } from './useGame';
import { saveGameResult } from '@/service/resultsService';
import { ApiError } from '@/api/api';
import { COUNTRY_GUESS_MODE, type LoginData, type RegistrationData, type SaveGameResult } from '@/api/types';
import { formatCoordinates, formatPlaceName, formatTime, gameText } from './gameText';
import { GAME_MODES, type GameMode, type GamePhase, type QuestionResult, useGame } from './useGame';
import { useAuth } from './useAuth';
import AccountControls from './AccountControls';
import AppLoadingSpinner from './AppLoadingSpinner';
import AuthDialog from './AuthDialog';
import PointsAward from './PointsAward';
import styles from './page.module.css';

import { LngLat as MapLngLat, Marker, setWorkerUrl } from 'maplibre-gl';
setWorkerUrl('maplibre-gl-worker.mjs');

const LEADERBOARD_CONTENT: LeaderboardContent = {
  ...gameText.leaderboard,
};

const RESULT_SUMMARY_CONTENT: ResultSummaryContent = {
  ...gameText.results,
  correctAnswerLabel: (answer) => gameText.results.correctAnswerLabel(String(answer)),
};
const COUNTRY_GUESS_SUMMARY_CONTENT: ResultSummaryContent = {
  ...RESULT_SUMMARY_CONTENT,
  ...gameText.countryGuess.results,
};

const MAP_MODES = GAME_MODES.filter((mode) => mode.kind === 'map');
const LEADERBOARD_TABS = MAP_MODES.map(({ type, name }) => ({ id: type, label: name }));
const LEVEL_TABS = gameText.levels.names.map((name, index) => ({ id: String(index + 1), label: name }));

const maxPointsPerQuestion = 1000;
const pointsPerCountryHit = 1;
const STOPWATCH_INTERVAL_MS = 100;
const DEFAULT_DISPLAY: EuropeMapDisplay = { country: true };

type SaveStatus = 'idle' | 'saving' | 'saved' | 'loginRequired' | 'error';

// Barva obrisa pravilnega odgovora glede na način igre
const DEFAULT_SHAPE_COLOR = '#1f6fd1';
const SHAPE_COLORS: Partial<Record<QuestionType, string>> = {
  [QuestionType.LAKES]: '#1f6fd1',
  [QuestionType.RIVERS]: '#1f6fd1',
  [QuestionType.ISLANDS]: '#2f9e5b',
  [QuestionType.LANDFORMS]: '#a5622c',
};

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : gameText.errors.unknown);

const timeNote = (result: QuestionResult | undefined, level: number) => {
  if (!result || result.withinTimeLimit === undefined) return null;
  if (result.withinTimeLimit)
    return (result.bonusPoints ?? 0) > 0 ? gameText.levels.bonus(result.bonusPoints ?? 0) : null;
  return level >= 3 ? gameText.levels.tooSlow : gameText.levels.noBonus;
};

function Game() {
  const [game, dispatch] = useGame();
  const auth = useAuth();
  const currentPlayer = auth.user?.username ?? gameText.playerName;
  const mapRef = useRef<EuropeMapRefHandle>(null);
  const gameStateRef = useRef(game.phase);
  const selectedMarker = useRef<Marker | null>(null);
  const checkingAnswer = useRef(false);
  const hintUsedRef = useRef(false);
  const modeRequestId = useRef(0);
  const answerRequestId = useRef(0);
  const [geojson, setGeojson] = useState(getBundledMapGeoData);
  const [mapDataVersion, setMapDataVersion] = useState(0);
  const [isMapLoaded, setIsMapLoaded] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [leaderboardMode, setLeaderboardMode] = useState<QuestionType>(MAP_MODES[0].type);
  const [leaderboardLevel, setLeaderboardLevel] = useState(1);
  const leaderboardKey = `${leaderboardMode}:${leaderboardLevel}`;
  const [leaderboardData, setLeaderboardData] = useState<{ key: string; entries: ComponentLeaderboardEntry[] } | null>(
    null,
  );
  const [loadingLeaderboardKey, setLoadingLeaderboardKey] = useState<string | null>(leaderboardKey);

  const leaderboardRequestId = useRef(0);
  const [mapError, setMapError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');

  // rezultat, ki čaka na prijavo ali ponovni poskus
  const pendingSave = useRef<SaveGameResult | null>(null);
  const saveRequestId = useRef(0);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const gameState = game.phase;
  const display = game.activeMode?.display ?? DEFAULT_DISPLAY;
  const leaderboards = leaderboardData?.key === leaderboardKey ? leaderboardData.entries : [];
  const isLoadingLeaderboards = loadingLeaderboardKey === leaderboardKey;
  const activeLeaderboardError = loadingLeaderboardKey === null ? leaderboardError : null;
  const currentQuestion = game.questions[game.questionIndex];
  const isAnswerSubmitted = game.questionResults[game.questionIndex] !== undefined;
  const feedback = game.answerFeedbacks[game.questionIndex];
  const isQuizComplete = game.phase === 'completed';
  const isPaused = game.phase === 'paused';
  const isModalOpen = game.phase === 'selecting' || isPaused;
  const isCountryGuess = game.activeMode?.kind === 'countryGuess';
  const isCountryGuessRunning = isCountryGuess && game.phase === 'started';
  const highlightedCountries =
    (isCountryGuessRunning || (isCountryGuess && isPaused)) && currentQuestion && 'mapCountries' in currentQuestion
      ? currentQuestion.mapCountries
      : null;
  const lastResult = game.questionResults[game.questionResults.length - 1];
  const notices = [mapError, activeLeaderboardError, game.error].filter((notice): notice is string => notice !== null);

  const [selectedLevel, setSelectedLevel] = useState(MIN_LEVEL);
  const [remainingMs, setRemainingMs] = useState(BONUS_WINDOW_MS);

  const isMapGame = game.activeMode?.kind === 'map';
  const isMapGameRunning = isMapGame && game.phase === 'started';
  const isTimerActive = isMapGameRunning && !isAnswerSubmitted;

  useEffect(() => {
    if (!isTimerActive) return;
    const startedAt = Date.now();
    setRemainingMs(BONUS_WINDOW_MS);
    const interval = setInterval(() => {
      setRemainingMs(Math.max(0, BONUS_WINDOW_MS - (Date.now() - startedAt)));
    }, STOPWATCH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [isTimerActive, game.questionIndex]);

  useEffect(() => {
    gameStateRef.current = game.phase;
  }, [game.phase]);

  const clearMap = () => {
    selectedMarker.current = null;
    mapRef.current?.clear();
  };

  const resetGame = (phase: GamePhase) => {
    modeRequestId.current += 1;
    answerRequestId.current += 1;
    checkingAnswer.current = false;
    saveRequestId.current += 1;
    pendingSave.current = null;
    setSaveStatus('idle');
    clearMap();
    dispatch({ type: 'reset', phase });
  };

  // shrani rezultat končane igre, neprijavljen igralec dobi poziv k prijavi
  const saveResult = async (request: SaveGameResult, isLoggedIn = auth.user !== null) => {
    pendingSave.current = request;

    if (!isLoggedIn) {
      setSaveStatus('loginRequired');
      return;
    }
    const requestId = ++saveRequestId.current;
    setSaveStatus('saving');

    try {
      const saved = await saveGameResult(request);

      if (requestId !== saveRequestId.current) return;

      pendingSave.current = null;
      setSaveStatus(saved ? 'saved' : 'idle');
    } catch (error) {
      if (requestId !== saveRequestId.current) return;

      if (error instanceof ApiError && error.status === 409) {
        // strežnik ima ta rezultat že shranjen
        pendingSave.current = null;
        setSaveStatus('saved');
        return;
      }
      setSaveStatus(error instanceof ApiError && error.status === 401 ? 'loginRequired' : 'error');
    }
  };

  // po prijavi na koncu igre se rezultat, ki je čakal, takoj shrani
  const login = async (data: LoginData) => {
    await auth.login(data);

    if (pendingSave.current) void saveResult(pendingSave.current, true);
  };

  const register = async (data: RegistrationData) => {
    await auth.register(data);

    if (pendingSave.current) void saveResult(pendingSave.current, true);
  };

  // prikaže se ob gumbu Igraj znova na zaslonu z rezultatom
  const saveAction =
    saveStatus === 'loginRequired' ? (
      <button type="button" className={styles.saveAction} onClick={() => setIsAuthOpen(true)}>
        {gameText.saveResult.loginRequired}
      </button>
    ) : saveStatus === 'error' ? (
      <button
        type="button"
        className={styles.saveAction}
        onClick={() => pendingSave.current && void saveResult(pendingSave.current)}
      >
        {gameText.saveResult.error}
      </button>
    ) : saveStatus === 'saving' || saveStatus === 'saved' ? (
      <span className={styles.saveAction} role="status">
        {gameText.saveResult[saveStatus]}
      </span>
    ) : null;

  const start = () => {
    dispatch({ type: 'error', message: null });
    dispatch({ type: 'phase', phase: 'selecting' });
  };

  const back = () => resetGame('ready');
  const stop = () => {
    if (isCountryGuess) {
      void finishCountryGuess();
      return;
    }
    resetGame('ready');
  };
  const newGame = () => resetGame('selecting');
  const pause = async () => {
    dispatch({ type: 'phase', phase: 'paused' });
    if (!game.countryGuessGameId) return;
    try {
      await pauseCountryGuessGame(game.countryGuessGameId);
    } catch (error) {
      dispatch({ type: 'error', message: gameText.errors.updateGame(errorMessage(error)) });
    }
  };
  const resume = async () => {
    try {
      if (game.countryGuessGameId) {
        await resumeCountryGuessGame(game.countryGuessGameId);
      }
      dispatch({ type: 'error', message: null });
      dispatch({ type: 'phase', phase: 'started' });
    } catch (error) {
      dispatch({ type: 'error', message: gameText.errors.updateGame(errorMessage(error)) });
    }
  };

  const selectMode = async (mode: GameMode) => {
    resetGame('selecting');
    const requestId = ++modeRequestId.current;
    dispatch({ type: 'loading', modeId: mode.id });
    try {
      let questions: GameData['questions'];
      let countryGuessGameId: string | undefined;
      let mapGameId: string | undefined;
      let level = MIN_LEVEL;

      if (mode.kind === 'countryGuess') {
        const created = await createCountryGuessGame();
        questions = created?.questions ?? [];
        countryGuessGameId = created?.id;
      } else {
        level = selectedLevel;
        const created = await createMapGame(mode.type, level);
        questions = created.questions;
        mapGameId = created.id;
      }
      if (requestId !== modeRequestId.current) return;
      if (questions.length === 0) {
        dispatch({ type: 'error', message: gameText.errors.noQuestions });
        return;
      }
      dispatch({ type: 'modeLoaded', mode, questions, level, countryGuessGameId, mapGameId });
    } catch (error) {
      if (requestId === modeRequestId.current) {
        dispatch({ type: 'error', message: gameText.errors.loadQuestions(errorMessage(error)) });
      }
    } finally {
      if (requestId === modeRequestId.current) dispatch({ type: 'loading', modeId: null });
    }
  };

  const selectMapLocation = (data: EuropeMapClickEvent) => {
    if (game.phase !== 'started' || isCountryGuess || isAnswerSubmitted || checkingAnswer.current) {
      return;
    }
    const coordinates = { lng: data.lngLat.lng, lat: data.lngLat.lat };
    const answer = formatPlaceName(data.city, data.country, coordinates);
    if (selectedMarker.current) {
      mapRef.current?.remove(selectedMarker.current);
    }
    selectedMarker.current = mapRef.current?.addMarker(data.lngLat) ?? null;
    dispatch({ type: 'selectAnswer', coordinates, answer });
  };

  const submitAnswer = async (answer: string) => {
    if (
      game.phase !== 'started' ||
      !currentQuestion ||
      !game.mapGameId ||
      !game.selectedCoordinates ||
      !answer ||
      isAnswerSubmitted ||
      checkingAnswer.current
    ) {
      return;
    }

    checkingAnswer.current = true;
    const requestId = ++answerRequestId.current;
    dispatch({ type: 'error', message: null });
    try {
      const result = await answerMapQuestion(game.mapGameId, {
        questionId: currentQuestion.id,
        answer: game.selectedCoordinates,
        hintUsed: hintUsedRef.current,
      });
      if (requestId !== answerRequestId.current) return;

      const correctLocation = new MapLngLat(result.correctAnswer.lng, result.correctAnswer.lat);

      const guessedLocation = selectedMarker.current?.getLngLat();

      if (result.correctShape) {
        // Jezera, otoki, reke, gorovja: pokažemo cel obris. Črtkana črta do središča bi bila
        // zavajajoča, ker se razdalja meri do roba obrisa oziroma do struge reke.
        const shapeColor =
          game.activeMode?.kind === 'map'
            ? (SHAPE_COLORS[game.activeMode.type] ?? DEFAULT_SHAPE_COLOR)
            : DEFAULT_SHAPE_COLOR;
        mapRef.current?.showAnswerShape(result.correctShape as AnswerShape, shapeColor);
      } else {
        if (guessedLocation) {
          mapRef.current?.addDottedLine(guessedLocation, correctLocation);
        }
        mapRef.current?.showAnswerLocation(correctLocation);
      }
      mapRef.current?.addAnswerMarker(correctLocation);

      const distance = result.distanceKm;

      const distanceLabel = distance < 1 ? `${Math.round(distance * 1000)} m` : `${Math.round(distance)} km`;

      const locationName = currentQuestion.locationName ?? currentQuestion.prompt.replace(/^Poišči\s+/i, '').trim();

      mapRef.current?.addAnswerPopup(
        correctLocation,
        locationName,
        currentQuestion.fact,
        distanceLabel,
        result.correctness === 'yes' ? 'good' : result.correctness === 'partially' ? 'medium' : 'far',
      );

      const answerFeedback: QuestionFeedback =
        result.correctness === 'yes' ? 'correct' : result.correctness === 'partially' ? 'close' : 'incorrect';
      const feedbackMessage =
        result.correctness === 'yes'
          ? gameText.feedback.correct
          : result.correctness === 'partially'
            ? gameText.feedback.partiallyCorrect
            : gameText.feedback.correctLocation(formatCoordinates(result.correctAnswer));

      const questionResult: QuestionResult = {
        questionId: currentQuestion.id,
        answerCoordinates: game.selectedCoordinates,
        prompt: currentQuestion.prompt,
        submittedAnswer: answer,
        correctAnswer: formatCoordinates(result.correctAnswer),
        isCorrect: result.correctness === 'yes',
        pointsEarned: result.points,
        quality: result.correctness === 'yes' ? 'good' : result.correctness === 'partially' ? 'medium' : 'bad',
        distanceKm: result.distanceKm,
        bonusPoints: result.bonusPoints,
        withinTimeLimit: result.withinTimeLimit,
      };
      dispatch({
        type: 'submitAnswer',
        feedback: answerFeedback,
        result: questionResult,
      });
    } catch (error) {
      if (requestId === answerRequestId.current) {
        dispatch({
          type: 'error',
          message: gameText.errors.checkAnswer(errorMessage(error)),
        });
      }
    } finally {
      if (requestId === answerRequestId.current) {
        checkingAnswer.current = false;
      }
    }
  };

  const nextQuestion = () => {
    if (!isAnswerSubmitted || checkingAnswer.current) return;
    if (game.questionIndex === game.questions.length - 1) {
      dispatch({ type: 'phase', phase: 'completed' });

      if (game.activeMode?.kind === 'map' && game.mapGameId) {
        void saveResult({ mode: game.activeMode.type, gameId: game.mapGameId });
      }
      return;
    }
    clearMap();
    hintUsedRef.current = false;
    dispatch({ type: 'nextQuestion' });
  };

  const showCountryGuessResult = async (gameId: string, requestId: number) => {
    const result = await finishCountryGuessGame(gameId);
    if (requestId !== answerRequestId.current) return;
    dispatch({
      type: 'countryGuessFinished',
      hits: result.hits,
      elapsedMs: result.elapsedMs,
      questionResults: result.rounds.map((round) => ({
        prompt: gameText.countryGuess.prompt,
        submittedAnswer: round.submittedAnswer
          ? gameText.countryGuess.submittedAnswer(round.submittedAnswer)
          : gameText.countryGuess.skippedAnswer,
        correctAnswer: round.correctAnswer,
        isCorrect: round.isCorrect,
        pointsEarned: round.isCorrect ? pointsPerCountryHit : 0,
        quality: round.isCorrect ? 'good' : 'bad',
      })),
    });

    // igre, končane brez enega samega odgovora, ne shranimo
    if (result.rounds.length > 0) void saveResult({ mode: COUNTRY_GUESS_MODE, gameId });
  };

  // Brez odgovora je to preskok države
  const answerCountryGuess = async (answer?: string) => {
    const gameId = game.countryGuessGameId;
    if (!isCountryGuessRunning || !gameId || !currentQuestion || checkingAnswer.current) return;

    checkingAnswer.current = true;
    const requestId = ++answerRequestId.current;
    dispatch({ type: 'error', message: null });
    try {
      const round = { gameId, questionId: currentQuestion.id };
      const result = answer ? await checkCountryGuess({ ...round, answer }) : await skipCountry(round);
      if (requestId !== answerRequestId.current) return;

      // Napačen poskus ne konča vprašanja; igralec lahko poskuša znova ali gre naprej
      if (answer && !result.isCorrect) {
        dispatch({ type: 'wrongGuess', answer });
        return;
      }

      dispatch({
        type: 'submitAnswer',
        feedback: result.isCorrect ? 'correct' : 'incorrect',
        result: {
          prompt: currentQuestion.prompt,
          submittedAnswer: answer ?? '',
          correctAnswer: result.correctAnswer ?? '',
          isCorrect: result.isCorrect,
          pointsEarned: result.isCorrect ? pointsPerCountryHit : 0,
          quality: result.isCorrect ? 'good' : 'bad',
        },
      });
      if (result.finished) {
        await showCountryGuessResult(gameId, requestId);
      } else {
        dispatch({ type: 'nextQuestion' });
      }
    } catch (error) {
      if (requestId === answerRequestId.current) {
        dispatch({
          type: 'error',
          message: gameText.errors.checkAnswer(errorMessage(error)),
        });
      }
    } finally {
      if (requestId === answerRequestId.current) {
        checkingAnswer.current = false;
      }
    }
  };

  const finishCountryGuess = async () => {
    const gameId = game.countryGuessGameId;
    if (!gameId || checkingAnswer.current) return;

    checkingAnswer.current = true;
    const requestId = ++answerRequestId.current;
    dispatch({ type: 'error', message: null });
    try {
      await showCountryGuessResult(gameId, requestId);
    } catch (error) {
      if (requestId === answerRequestId.current) {
        dispatch({
          type: 'error',
          message: gameText.errors.updateGame(errorMessage(error)),
        });
      }
    } finally {
      if (requestId === answerRequestId.current) {
        checkingAnswer.current = false;
      }
    }
  };

  useEffect(() => {
    if (!isCountryGuessRunning) return;
    let lastTick = Date.now();
    const interval = setInterval(() => {
      const now = Date.now();
      dispatch({ type: 'tick', milliseconds: now - lastTick });
      lastTick = now;
    }, STOPWATCH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [isCountryGuessRunning, dispatch]);

  useEffect(() => {
    mapRef.current?.highlightCountries(highlightedCountries);
  }, [highlightedCountries]);

  useEffect(() => {
    const controller = new AbortController();
    void getMapGeoData(controller.signal)
      .then((mapData) => {
        if (gameStateRef.current !== 'ready') {
          return;
        }
        setIsMapLoaded(false);
        setGeojson(mapData);
        setMapDataVersion((version) => version + 1);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setMapError(gameText.errors.mapApiFallback(errorMessage(error)));
        }
      });

    return () => controller.abort();
  }, []);

  const isSaved = saveStatus === 'saved';

  useEffect(() => {
    const requestId = ++leaderboardRequestId.current;
    setLoadingLeaderboardKey(leaderboardKey);
    setLeaderboardError(null);

    void getLeaderboard(leaderboardMode, leaderboardLevel)
      .then((entries) => {
        if (requestId === leaderboardRequestId.current) setLeaderboardData({ key: leaderboardKey, entries });
      })
      .catch((error: unknown) => {
        if (requestId === leaderboardRequestId.current)
          setLeaderboardError(gameText.errors.leaderboardUnavailable(errorMessage(error)));
      })
      .finally(() => {
        if (requestId === leaderboardRequestId.current) setLoadingLeaderboardKey(null);
      });
  }, [leaderboardMode, leaderboardLevel, leaderboardKey, isSaved]);

  const selectLeaderboardMode = (tabId: string) => setLeaderboardMode(tabId as QuestionType);

  return (
    <main className={styles.shell}>
      <div className={styles.map}>
        <EuropeMap
          key={mapDataVersion}
          ref={mapRef}
          geojson={geojson}
          display={display}
          style={{ width: '100vw', height: '100vh' }}
          onClick={selectMapLocation}
          onLoaded={() => setIsMapLoaded(true)}
        />
      </div>
      {gameState !== 'started' && (
        <Overlay blur className={styles.mapBlurOverlay}>
          {gameState === 'ready' && !isHelpOpen && (
            <div className={styles.startButton}>
              <GameButton
                type="start"
                disabled={!isMapLoaded}
                onClick={() => {
                  setIsHelpOpen(false);
                  start();
                }}
              />
              {!isMapLoaded && (
                <LoadingSpinner className={styles.startSpinner} role="status" aria-label={gameText.map.loadingState} />
              )}
            </div>
          )}
          {isQuizComplete && (
            <ResultSummary
              points={game.points}
              correctAnswers={game.correctAnswers}
              totalQuestions={game.questions.length}
              maxPointsPerQuestion={isCountryGuess ? pointsPerCountryHit : maxPointsForLevel(game.level)}
              questionResults={game.questionResults}
              onReplay={newGame}
              content={isCountryGuess ? COUNTRY_GUESS_SUMMARY_CONTENT : RESULT_SUMMARY_CONTENT}
              extraActions={saveAction}
              stat={
                isCountryGuess
                  ? { label: gameText.countryGuess.timeLabel, value: formatTime(game.elapsedMs) }
                  : undefined
              }
            />
          )}
        </Overlay>
      )}
      <GameplayInstructions
        isOpen={gameState === 'ready' && isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        backLabel={gameText.instructions.backLabel}
        eyebrow={gameText.instructions.eyebrow}
        title={gameText.instructions.title}
        description={gameText.instructions.description}
        steps={[...gameText.instructions.steps]}
      />
      {notices.length > 0 && (
        <div className={styles.notices}>
          {notices.map((notice) => (
            <p key={notice}>{notice}</p>
          ))}
        </div>
      )}
      {gameState === 'ready' && !isHelpOpen && (
        <FloatingPanel position="top-left" priority="high" className={styles.readyControls}>
          <GameButton type="help" label={gameText.instructions.eyebrow} hover onClick={() => setIsHelpOpen(true)} />
          <AccountControls user={auth.user} onLogin={() => setIsAuthOpen(true)} onLogout={auth.logout} />
        </FloatingPanel>
      )}
      {gameState === 'started' && (
        <FloatingPanel position="top-left" priority="high" className={styles.gameControls}>
          <span className={styles.activeMode}>
            {game.activeMode?.name}
            {isMapGame && ` · ${gameText.levels.names[game.level - 1]}`}
          </span>
          {isMapGame && !isAnswerSubmitted && game.level > 1 && (
            <span className={styles.countdown} role="timer" aria-label={gameText.levels.countdownLabel}>
              {remainingMs > 0 ? `${Math.ceil(remainingMs / 1000)} s` : gameText.levels.timeUp[game.level - 1]}
            </span>
          )}
          {isCountryGuess && (
            <span className={styles.stopwatch} role="timer" aria-label={gameText.countryGuess.timeLabel}>
              {formatTime(game.elapsedMs)}
            </span>
          )}
          {isCountryGuess && (
            <GameButton type="pause" label={gameText.controls.pause} hover onClick={() => void pause()} />
          )}
          <GameButton type="stop" label={gameText.controls.stop} hover onClick={stop} />
        </FloatingPanel>
      )}
      {game.activeMode && (
        <>
          {!isQuizComplete && (
            <PlayerScore
              name={currentPlayer}
              points={game.points}
              pointsLabel={isCountryGuess ? gameText.countryGuess.hitsLabel : gameText.playerPointsLabel}
            />
          )}
          {isAnswerSubmitted && !isCountryGuess && (
            <>
              <PointsAward points={game.questionResults[game.questionIndex].pointsEarned} />
              {timeNote(game.questionResults[game.questionIndex], game.level) && (
                <p className={styles.timeNote} role="status">
                  {timeNote(game.questionResults[game.questionIndex], game.level)}
                </p>
              )}
            </>
          )}
          {isCountryGuessRunning && currentQuestion && (
            <FloatingPanel position="left-center" mobilePosition="bottom-center">
              <CountryGuessPanel
                key={currentQuestion.id}
                prompt={currentQuestion.prompt}
                questionLabel={gameText.countryGuess.label(game.questionIndex + 1, game.questions.length)}
                inputLabel={gameText.countryGuess.inputLabel}
                placeholder={gameText.countryGuess.placeholder}
                skipLabel={gameText.countryGuess.skipLabel}
                wrongAnswer={game.selectedAnswer}
                wrongAnswerMessage={gameText.countryGuess.wrongAnswer}
                previousResult={
                  lastResult && {
                    isCorrect: lastResult.isCorrect,
                    message: lastResult.isCorrect
                      ? gameText.countryGuess.previousCorrect(String(lastResult.correctAnswer))
                      : gameText.countryGuess.previousSkipped(String(lastResult.correctAnswer)),
                  }
                }
                onSubmit={(answer) => void answerCountryGuess(answer)}
                onSkip={() => void answerCountryGuess()}
              />
            </FloatingPanel>
          )}
          {gameState === 'started' && !isCountryGuess && (
            <FloatingPanel position="left-center" mobilePosition="bottom-center">
              <QuestionPanel
                question={currentQuestion}
                selectedAnswer={game.selectedAnswer ?? undefined}
                onSubmit={submitAnswer}
                feedback={feedback}
                onNext={nextQuestion}
                hintLabel={gameText.question.hintLabel}
                onHintUsed={() => {
                  hintUsedRef.current = true;
                }}
                questionLabel={gameText.question.label(game.questionIndex + 1, game.questions.length)}
              />
            </FloatingPanel>
          )}
        </>
      )}
      {(!game.activeMode || (isQuizComplete && !isCountryGuess)) && (
        <Leaderboards
          entries={leaderboards}
          currentPlayerName={currentPlayer}
          content={LEADERBOARD_CONTENT}
          tabs={LEADERBOARD_TABS}
          activeTabId={leaderboardMode}
          onTabChange={selectLeaderboardMode}
          subTabs={LEVEL_TABS}
          activeSubTabId={String(leaderboardLevel)}
          onSubTabChange={(id) => setLeaderboardLevel(Number(id))}
          subTabsLabel={gameText.levels.label}
          isLoading={isLoadingLeaderboards}
          loadingLabel={<AppLoadingSpinner label={gameText.leaderboard.loadingState} />}
        />
      )}
      <CardsModal
        isOpen={isModalOpen}
        backButton={
          gameState === 'selecting'
            ? {
                onClick: back,
                label: gameText.controls.back,
              }
            : undefined
        }
        eyebrow={isPaused ? gameText.controls.pausedEyebrow : gameText.controls.readyEyebrow}
        title={isPaused ? gameText.controls.pausedTitle : gameText.controls.chooseModeTitle}
        description={isPaused ? gameText.controls.pausedDescription : gameText.controls.chooseModeDescription}
        footer={
          game.activeMode && (
            <div className={styles.pauseActions}>
              <GameButton type="resume" label={gameText.controls.resume} onClick={() => void resume()} />
              <GameButton type="new-game" label={gameText.controls.newGame} onClick={newGame} />
            </div>
          )
        }
      >
        {!game.activeMode && (
          <div className={styles.levelPicker} role="radiogroup" aria-label={gameText.levels.label}>
            <span className={styles.levelLabel}>{gameText.levels.label}</span>
            {gameText.levels.names.map((name, index) => {
              const value = index + 1;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={selectedLevel === value}
                  className={`${styles.levelOption} ${selectedLevel === value ? styles.levelOptionActive : ''}`}
                  onClick={() => setSelectedLevel(value)}
                >
                  {name}
                </button>
              );
            })}
            <p className={styles.levelDescription}>{gameText.levels.descriptions[selectedLevel - 1]}</p>
          </div>
        )}

        {!game.activeMode &&
          GAME_MODES.map((mode) => (
            <Card key={mode.name} onClick={() => void selectMode(mode)}>
              <span className={styles.cardIcon}>{mode.icon}</span>
              <span className={styles.cardTitle}>{mode.name}</span>
              <span className={styles.cardDescription}>{mode.description}</span>
              <span className={styles.cardAction}>
                {game.loadingModeId === mode.id ? gameText.modes.loadingAction : gameText.modes.startAction}
                {game.loadingModeId !== mode.id && <span> {gameText.modes.actionArrow}</span>}
              </span>
            </Card>
          ))}
      </CardsModal>
      {isAuthOpen && <AuthDialog onClose={() => setIsAuthOpen(false)} onLogin={login} onRegister={register} />}
      <footer className={styles.projectFooter}>
        <strong>{gameText.footer.name}</strong>
        <span>{gameText.footer.description}</span>
      </footer>
    </main>
  );
}

export default Game;
