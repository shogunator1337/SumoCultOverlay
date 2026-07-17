export type Division = "Makuuchi" | "Juryo" | "Makushita" | "Sandanme" | "Jonidan" | "Jonokuchi";

export const DIVISIONS_ORDER: Division[] = [
  "Jonokuchi",
  "Jonidan",
  "Sandanme",
  "Makushita",
  "Juryo",
  "Makuuchi"
];

export interface BanzukeRikishi {
  side: "East" | "West";
  rikishiID: number;
  shikonaEn: string;
  rankValue: number;
  rank: string;
  wins: number;
  losses: number;
  absences: number;
}

export interface BanzukeResponse {
  bashoId: string;
  division: string;
  east: BanzukeRikishi[];
  west: BanzukeRikishi[];
}

export interface TorikumiMatch {
  id: string;
  bashoId: string;
  division: string;
  day: number;
  matchNo: number;
  eastId: number;
  eastShikona: string;
  eastRank: string;
  westId: number;
  westShikona: string;
  westRank: string;
  kimarite: string;
  winnerId: number; // 0 if unplayed
  winnerEn: string;
  winnerJp: string;
}

export interface TorikumiResponse {
  date: string; // YYYYMM format
  location: string;
  startDate: string;
  endDate: string;
  torikumi: TorikumiMatch[];
}

export interface RankHistoryItem {
  id: string;
  bashoId: string;
  rikishiId: number;
  rankValue: number;
  rank: string;
}

export interface MeasurementHistoryItem {
  id: string;
  bashoId: string;
  rikishiId: number;
  height: number;
  weight: number;
}

export interface RikishiProfile {
  id: number;
  shikonaEn: string;
  shikonaJp: string;
  heya: string;
  birthDate: string; // ISO format
  shusshin: string;
  height: number;
  weight: number;
  debut: string; // YYYYMM format
  intai: string | null;
  rankHistory?: RankHistoryItem[];
  measurementHistory?: MeasurementHistoryItem[];
  kinboshi?: number;
  streak?: string;
}

export interface RikishiMatchHistoryItem {
  bashoId: string;
  division: string;
  day: number;
  matchNo: number;
  eastId: number;
  eastShikona: string;
  eastRank: string;
  westId: number;
  westShikona: string;
  westRank: string;
  kimarite: string;
  winnerId: number;
  winnerEn: string;
  winnerJp: string;
}
