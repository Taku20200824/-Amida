import type { Rung } from './amida';

export type Mode = 'winlose' | 'order' | 'team' | 'prize' | 'penalty' | 'custom';
export const MODES: readonly Mode[] = ['winlose', 'order', 'team', 'prize', 'penalty', 'custom'];

/** How a result is celebrated when reached. */
export type ResultKind = 'win' | 'lose' | 'neutral' | 'penalty';
export const RESULT_KINDS: readonly ResultKind[] = ['win', 'neutral', 'lose', 'penalty'];

export interface Participant {
  id: string;
  name: string;
}

export interface ResultItem {
  id: string;
  label: string;
  kind: ResultKind;
}

export type Lang = 'ja' | 'en' | 'mn';
export type Theme = 'light' | 'dark' | 'system';
export type Speed = 'slow' | 'normal' | 'fast' | 'turbo';
export const SPEEDS: readonly Speed[] = ['slow', 'normal', 'fast', 'turbo'];

export interface Settings {
  lang: Lang;
  theme: Theme;
  sound: boolean;
  speed: Speed;
  hideResults: boolean;
}

export interface ModeOptions {
  /** Number of 当たり in win/lose mode, or penalties in penalty mode. */
  hitCount: number;
  teamCount: number;
}

/** Persistable game configuration. */
export interface GameConfig {
  mode: Mode;
  participants: Participant[];
  /** Canonical result list as edited by the user. Length always equals participants.length. */
  results: ResultItem[];
  options: ModeOptions;
  rungs: Rung[];
  rows: number;
}

export interface HistoryPair {
  participant: string;
  result: string;
  kind: ResultKind;
}

export interface HistoryEntry {
  id: string;
  at: number;
  mode: Mode;
  pairs: HistoryPair[];
}
