import type { LngLat } from '@/api/types';

// dvojina in množina
const slovenianPlural = (count: number, one: string, two: string, few: string, many: string) => {
  const lastTwo = Math.abs(count) % 100;

  if (lastTwo === 1) return one;

  if (lastTwo === 2) return two;

  if (lastTwo === 3 || lastTwo === 4) return few;

  return many;
};

export const gameText = {
  metadata: {
    title: 'Meridiani | Razišči Evropo',
    description: 'Razišči Evropo z interaktivnimi kvizi na zemljevidu.',
  },
  levels: {
    label: 'Težavnost',
    names: ['Lahka', 'Srednja', 'Težka'],
    descriptions: [
      '',
      'Odgovor v prvih 8 sekundah prinese +50 % točk.',
      'Točke dobiš le, če odgovoriš v prvih 8 sekundah.',
    ],
    countdownLabel: 'Čas za polne točke',
    timeUp: ['Brez bonusa', 'Brez bonusa', 'Brez točk'],
    bonus: (points: number) => `+${points} bonus točk za hiter odgovor`,
    noBonus: 'Prepočasen odgovor: brez bonusa',
    tooSlow: 'Prepočasen odgovor: 0 točk',
  },
  modes: {
    capitalCities: {
      name: 'Glavna mesta',
      description: 'Razišči glavna mesta Evrope.',
      icon: '🏙️',
    },
    countriesAndRegions: {
      name: 'Države in regije',
      description: 'Odkrij države in njihove regije.',
      icon: '🗺️',
    },
    lakes: {
      name: 'Jezera',
      description: 'Klikni kamorkoli na iskano jezero.',
      icon: '💧',
    },
    islands: {
      name: 'Otoki',
      description: 'Klikni kamorkoli na iskani otok.',
      icon: '🏝️',
    },
    rivers: {
      name: 'Reke',
      description: 'Klikni čim bližje strugi iskane reke.',
      icon: '🌊',
    },
    landforms: {
      name: 'Gorovja in nižine',
      description: 'Poišči gorovja, nižine in polotoke Evrope.',
      icon: '⛰️',
    },
    guessCountry: {
      name: 'Ugotovi državo',
      description: 'Na zemljevidu je označena država. Čim hitreje vpiši njeno ime.',
      icon: '⏱️',
    },
    startAction: 'Začni igrati',
    loadingAction: 'Nalaganje vprašanj…',
    actionArrow: '→',
  },
  leaderboard: {
    tabsLabel: 'Lestvice po načinu igre',
    loadingState: 'Nalaganje lestvice…',
    eyebrow: 'RAZREDNI IZZIV',
    title: 'Najboljši raziskovalci',
    subtitle: 'Vsak kviz te približa vrhu.',
    periodLabel: 'TEDENSKO',
    scoreNote: 'Z raziskovanjem zemljevida zbiraš točke',
    youLabel: 'TI',
    pointsLabel: 'točk',
    emptyState: 'Na lestvici še ni rezultatov. Bodi prvi, ki bo igral!',
    currentPlayerSummary: (rank: number) => `Trenutno si na ${rank}. mestu.`,
  },
  map: {
    loadingState: 'Nalaganje zemljevida…',
  },
  results: {
    heading: 'Konec igre',
    pointsLabel: (maximumPoints: number) => `od ${maximumPoints} točk`,
    resultMessage: (correctAnswers: number, totalQuestions: number, percentage: number) =>
      percentage === 100
        ? 'Odlično — pravilno si odgovoril na vsa vprašanja.'
        : `Pravilno si odgovoril na ${correctAnswers} od ${totalQuestions} vprašanj.`,
    correctLabel: 'Pravilno',
    partiallyCorrectLabel: 'Deloma',
    incorrectLabel: 'Napačno',
    reviewLabel: 'Pregled',
    answersHeading: 'Tvoji odgovori',
    questionLabel: (questionNumber: number) => `Vprašanje ${questionNumber}`,
    correctAnswerLabel: (answer: string) => `Odgovor: ${answer}`,
    pointsUnit: 'točk',
    replayLabel: 'Igraj znova',
  },
  playerName: 'Raziskovalec',
  playerPointsLabel: 'Točke',
  question: {
    label: (questionNumber: number, totalQuestions: number) => `Vprašanje ${questionNumber} od ${totalQuestions}`,
    selectedAnswerLabel: 'Izbrano:',
    checkingAnswerLabel: 'Preverjanje odgovora…',
    submitLabel: 'Oddaj odgovor',
    nextLabel: 'Naslednje vprašanje',
    hintLabel: 'Namig (−20 % točk)',
  },
  countryGuess: {
    label: (questionNumber: number, totalQuestions: number) => `Država ${questionNumber} od ${totalQuestions}`,
    prompt: 'Katera država je označena?',
    inputLabel: 'Ime označene države',
    placeholder: 'Vpiši ime države',
    skipLabel: 'Naprej',
    wrongAnswer: 'To ni prava država. Poskusi znova ali pojdi naprej.',
    previousCorrect: (country: string) => `Pravilno: ${country}`,
    previousSkipped: (country: string) => `Prejšnji odgovor: ${country}`,
    skippedAnswer: 'Brez odgovora',
    submittedAnswer: (answer: string) => `Tvoj odgovor: ${answer}`,
    hitsLabel: 'Zadetki',
    timeLabel: 'Čas',
    results: {
      pointsLabel: (totalQuestions: number) => `od ${totalQuestions} zadetkov`,
      resultMessage: (correctAnswers: number, totalQuestions: number, percentage: number) =>
        percentage === 100
          ? 'Odlično — prepoznal si vse države.'
          : `Prepoznal si ${correctAnswers} od ${totalQuestions} držav.`,
      pointsUnit: 'od 1',
    },
  },
  saveResult: {
    saving: 'Shranjujem rezultat…',
    saved: '✓ Rezultat je shranjen',
    loginRequired: 'Prijavi se in shrani rezultat',
    error: 'Shranjevanje ni uspelo, poskusi znova',
  },
  errors: {
    unknown: 'Prišlo je do napake. Poskusi znova.',
    mapApiFallback: (error: string) =>
      `Podatkov zemljevida ni bilo mogoče naložiti iz API-ja. Uporabljen bo priloženi zemljevid. ${error}`,
    leaderboardUnavailable: (error: string) => `Lestvica trenutno ni na voljo. ${error}`,
    noQuestions: 'Za ta način igre še ni na voljo vprašanj.',
    loadQuestions: (error: string) => `Vprašanj ni bilo mogoče naložiti. ${error}`,
    checkAnswer: (error: string) => `Odgovora ni bilo mogoče preveriti. ${error}`,
    updateGame: (error: string) => `Igre ni bilo mogoče posodobiti. ${error}`,
  },
  feedback: {
    correct: 'Pravilno!',
    partiallyCorrect: 'Skoraj — odgovor je delno pravilen.',
    correctLocation: (coordinates: string) => `Pravilna lokacija je ${coordinates}.`,
  },
  instructions: {
    backLabel: 'Nazaj',
    eyebrow: 'KAKO IGRATI',
    title: 'Razišči Evropo, vprašanje za vprašanjem.',
    description: 'Izberi izziv, poišči odgovor na zemljevidu in ga oddaj za točke.',
    steps: [
      {
        title: 'Izberi izziv.',
        description: 'Za začetek izberi način igre.',
      },
      {
        title: 'Poišči odgovor.',
        description: 'Preberi vprašanje in namig, nato na zemljevidu izberi kraj.',
      },
      {
        title: 'Oddaj odgovor in zbiraj točke.',
        description: 'Za pravilne odgovore na vprašanja v izbranem načinu igre osvoji točke.',
      },
    ],
  },
  controls: {
    pause: 'Začasno ustavi igro',
    stop: 'Končaj igro',
    back: 'Nazaj',
    pausedEyebrow: 'IGRA JE ZAČASNO USTAVLJENA',
    readyEyebrow: 'SI PRIPRAVLJEN NA RAZISKOVANJE?',
    pausedTitle: 'Igra je začasno ustavljena',
    chooseModeTitle: 'Izberi način igre',
    pausedDescription: 'Nadaljuj trenutno igro ali začni novo.',
    chooseModeDescription: 'Izberi izziv in začni raziskovati Evropo.',
    resume: 'Nadaljuj igro',
    newGame: 'Začni novo igro',
  },
  progress: {
    navLabel: 'Moj napredek',
    backLabel: '← Nazaj na igro',
    eyebrow: 'TVOJA POT PO EVROPI',
    title: 'Moj napredek',
    greeting: (username: string) => `Živjo, ${username}!`,
    totalGames: (games: number) => `Skupaj odigranih iger: ${games}`,
    loading: 'Nalaganje napredka...',
    loginRequired: 'Za ogled napredka se prijavi na začetnem zaslonu igre!',
    loginAction: 'Na začetni zaslon',
    loadError: 'Napredka ni bilo mogoče naložiti.',
    emptyState: 'Odigraj prvo igro in tu se bo pokazal tvoj napredek.',
    playAction: 'Začni igrati',
    bestHeading: 'Najboljši rezultati',
    historyHeading: 'Zadnje igre',
    reviewHeading: 'Teme za ponovitev',
    reviewIntro: 'Tukaj ti gre še slabše. Vprašanje izgine s seznama, ko nanj odgovoriš pravilno.',
    reviewEmpty: 'Trenutno nimaš tem za ponovitev. Kar tako naprej! 🎉',
    weakCategoriesLabel: 'Kategorije za vajo',
    weakCategory: (accuracy: number, answered: number) => `${accuracy} % pravilnih od ${answered} odgovorov`,
    reviewQuestionsLabel: 'Vprašanja za ponovitev',
    attempts: (attempts: number, correct: number) =>
      `${attempts} ${slovenianPlural(attempts, 'poskus', 'poskusa', 'poskusi', 'poskusov')} · pravilno ${correct}×`,
    statsHeading: 'Uspešnost po kategorijah',
    statsLegend: { correct: 'pravilni', partial: 'delno pravilni', wrong: 'napačni' },
    answered: (answered: number) =>
      `${answered} ${slovenianPlural(answered, 'odgovor', 'odgovora', 'odgovori', 'odgovorov')}`,
    accuracy: (accuracy: number) => `${accuracy} % pravilnih`,
    averageDistance: (distanceKm: number) => `povprečno ${Math.round(distanceKm)} km od cilja`,

    // imena kategorij iz baze (question_category)
    categories: {
      capitals: { name: 'Glavna mesta', icon: '🏙️' },
      countries: { name: 'Države in regije', icon: '🗺️' },
      cities: { name: 'Mesta', icon: '🏘️' },
      landforms: { name: 'Površje', icon: '⛰️' },
      seas: { name: 'Morja', icon: '🌊' },
      islands: { name: 'Otoki', icon: '🏝️' },
      lakes: { name: 'Jezera', icon: '💧' },
      rivers: { name: 'Reke', icon: '🏞️' },
      basins: { name: 'Kotline in nižine', icon: '🌄' },
      guess_country: { name: 'Ugotovi državo', icon: '⏱️' },
    } as Record<string, { name: string; icon: string }>,
    level: (level: number) => `Raven ${level}`,
    points: (points: number) => `${points} ${slovenianPlural(points, 'točka', 'točki', 'točke', 'točk')}`,
    countriesFound: (countries: number) =>
      `${countries} ${slovenianPlural(countries, 'država', 'državi', 'države', 'držav')}`,
    correct: (correct: number, total: number) => `${correct}/${total} pravilnih`,
    correctAnswers: (count: number) =>
      `${count} ${slovenianPlural(count, 'pravilen', 'pravilna', 'pravilni', 'pravilnih')}`,
    partialAnswers: (count: number) => `${count} delno`,
    wrongAnswers: (count: number) => `${count} ${slovenianPlural(count, 'napačen', 'napačna', 'napačni', 'napačnih')}`,
    gamesPlayed: (games: number) => `Odigrano ${games}×`,
    columns: {
      date: 'Datum',
      mode: 'Način',
      score: 'Rezultat',
      correct: 'Odgovori',
      time: 'Čas',
    },
  },
  auth: {
    eyebrow: 'MERIDIANI',
    openLabel: 'Prijava',
    logoutLabel: 'Odjava',
    closeLabel: 'Zapri',
    emailLabel: 'E-pošta',
    usernameLabel: 'Uporabniško ime',
    passwordLabel: 'Geslo',
    passwordHint: 'Vsaj 8 znakov',
    showPassword: 'Pokaži geslo',
    hidePassword: 'Skrij geslo',
    login: {
      title: 'Prijava',
      description: 'Vpiši e-pošto in geslo.',
      submit: 'Prijavi se',
      switchQuestion: 'Še nimaš računa?',
      switchAction: 'Ustvari ga',
    },
    register: {
      title: 'Nov račun',
      description: 'Igraj pod svojim uporabniškim imenom.',
      submit: 'Ustvari račun',
      switchQuestion: 'Že imaš račun?',
      switchAction: 'Prijavi se',
    },
    errors: {
      email: 'Vpiši veljaven e-poštni naslov.',
      username: 'Uporabniško ime ima od 3 do 50 znakov: črke, številke, pike, vezaje in podčrtaje.',
      passwordRequired: 'Vpiši geslo.',
      passwordLength: 'Geslo mora imeti od 8 do 128 znakov.',
      unavailable: 'Strežnik trenutno ni dosegljiv. Poskusi znova.',
    },
  },
  footer: {
    name: 'Meridiani',
    description: 'Šolski projekt',
  },
} as const;

export const formatTime = (milliseconds: number) => {
  const totalSeconds = Math.floor(milliseconds / 1000);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${Math.floor(totalSeconds / 60)}:${seconds}`;
};

export const formatCoordinates = ({ lng, lat }: LngLat) => `${lat.toFixed(2)}, ${lng.toFixed(2)}`;

export const formatPlaceName = (city: string | undefined, country: string | undefined, coordinates: LngLat) =>
  city && country ? `${city}, ${country}` : (country ?? formatCoordinates(coordinates));
