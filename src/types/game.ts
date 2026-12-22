export type RouteId = 'shimanami' | 'hakone' | 'kyoto';

export interface RouteSegment {
  /** Distance from route start in meters where this segment begins */
  startMeters: number;
  /** Distance from route start in meters where this segment ends */
  endMeters: number;
  /** Road gradient in percent (e.g. 5.5 for +5.5%, -3.0 for -3.0%) */
  gradePercent: number;
  /** Landmark or scenery tag for this segment */
  landmark?: string;
  /** Scenery type for the canvas renderer */
  scenery: 'bridge' | 'coast' | 'mountain' | 'forest' | 'bamboo' | 'town' | 'shrine';
}

export interface JapanRoute {
  id: RouteId;
  nameEn: string;
  nameJp: string;
  region: string;
  description: string;
  totalDistanceMeters: number;
  quizIntervalMeters: number;
  skyTop: string;
  skyBottom: string;
  accentColor: string;
  segments: RouteSegment[];
}

export type QuestionCategory = 'Vocabulary' | 'Kanji' | 'Grammar' | 'Reading';

export interface JlptQuestion {
  id: string;
  category: QuestionCategory;
  prompt: string;
  /** Optional Japanese sentence with a blank or highlighted word */
  sentenceJp?: string;
  /** Furigana reading shown after answering */
  readingHint?: string;
  /** English translation shown after answering */
  englishMeaning: string;
  /** Exactly 4 choices: A (1x Up), B (2x Up), C (1x Down), D (2x Down) */
  choices: [string, string, string, string];
  /** 0-3 index into choices */
  correctIndex: 0 | 1 | 2 | 3;
  /** Brief explanation shown after answering */
  explanation: string;
}

export interface TrainerTelemetry {
  powerWatts: number;
  cadenceRpm: number;
  speedKmh: number;
  heartRateBpm?: number;
  timestamp: number;
}

export type ClickButton = 'up' | 'down';

export interface DetourState {
  active: boolean;
  labelJp: string;
  labelEn: string;
  remainingMeters: number;
  totalMeters: number;
  extraGradePercent: number;
  extraCrr: number;
}

export interface PendingQuizGesture {
  direction: ClickButton;
  count: 1 | 2;
  expiresAt: number;
  durationMs: number;
}

export type GamePhase = 'menu' | 'riding' | 'quiz' | 'finished';

export interface RideStats {
  distanceMeters: number;
  elapsedSeconds: number;
  elevationGainMeters: number;
  questionsAnswered: number;
  questionsCorrect: number;
  currentStreak: number;
  bestStreak: number;
  detoursTriggered: number;
  xp: number;
}
