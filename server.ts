import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";

// --- Sumo Caching & DB System ---

interface RikishiCacheEntry {
  sumodbId?: number;
  height: number;
  weight: number;
  scrapedKinboshi: number;
  lastUpdated: string;
  measurements?: Record<string, { weight: number; height: number }>;
}

interface DBData {
  rikishi_cache?: Record<string, RikishiCacheEntry>;
  extra_kinboshi: Record<string, number>;
  matches_cache: Record<string, Record<string, any[]>>; // rikishiId -> bashoId -> matches
  processed_matches: string[];
  sumodb_to_sumostats_id?: Record<string, number>;
}

const DB_FILE = path.join(process.cwd(), "sumo_db.json");
const RIKISHI_DATA_DIR = path.join(process.cwd(), "rikishi_data");

function getRikishiCachePath(rikishiId: string, sumodbId?: number | null): string {
  if (!fs.existsSync(RIKISHI_DATA_DIR)) {
    fs.mkdirSync(RIKISHI_DATA_DIR, { recursive: true });
  }
  const idToUse = sumodbId ? sumodbId.toString() : `rikishi_${rikishiId}`;
  return path.join(RIKISHI_DATA_DIR, `${idToUse}.json`);
}

function loadRikishiCache(rikishiId: string, sumodbId?: number | null): RikishiCacheEntry | null {
  // 1. Try sumodbId first if available
  if (sumodbId) {
    const sumodbPath = getRikishiCachePath(rikishiId, sumodbId);
    if (fs.existsSync(sumodbPath)) {
      try {
        const content = fs.readFileSync(sumodbPath, "utf-8");
        return JSON.parse(content);
      } catch (err) {
        console.error(`Error loading cache by sumodbId ${sumodbId}:`, err);
      }
    }
  }
  
  // 2. Fallback to rikishiId
  const fallbackPath = getRikishiCachePath(rikishiId, null);
  if (fs.existsSync(fallbackPath)) {
    try {
      const content = fs.readFileSync(fallbackPath, "utf-8");
      return JSON.parse(content);
    } catch (err) {
      console.error(`Error loading fallback cache by rikishiId ${rikishiId}:`, err);
    }
  }
  return null;
}

function saveRikishiCache(rikishiId: string, sumodbId: number | null | undefined, data: RikishiCacheEntry) {
  const filePath = getRikishiCachePath(rikishiId, sumodbId);
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
    
    // Clean up fallback if we now saved by sumodbId
    if (sumodbId) {
      const fallbackPath = getRikishiCachePath(rikishiId, null);
      if (fs.existsSync(fallbackPath)) {
        fs.unlinkSync(fallbackPath);
      }
    }
  } catch (err) {
    console.error(`Error saving cache for rikishi ${rikishiId} / sumodbId ${sumodbId}:`, err);
  }
}

function loadDB(): DBData {
  let db: DBData = {
    extra_kinboshi: {},
    matches_cache: {},
    processed_matches: []
  };
  try {
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, "utf-8");
      db = JSON.parse(content);
    }
  } catch (err) {
    console.error("Error loading sumo_db.json, using default:", err);
  }

  if (!db.sumodb_to_sumostats_id) {
    db.sumodb_to_sumostats_id = {};
  }

  // Migrate existing rikishi_cache if it exists in sumo_db.json
  if (db.rikishi_cache && Object.keys(db.rikishi_cache).length > 0) {
    console.log(`Migrating ${Object.keys(db.rikishi_cache).length} rikishi cache entries to separate files...`);
    for (const [rikishiId, entry] of Object.entries(db.rikishi_cache)) {
      saveRikishiCache(rikishiId, entry.sumodbId, entry);
    }
    delete db.rikishi_cache;
    saveDB(db);
  }

  return db;
}

function saveDB(data: DBData) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {
    console.error("Error saving sumo_db.json:", err);
  }
}

function getSecondSunday(year: number, month: number): Date {
  let firstSunday: Date | null = null;
  for (let d = 1; d <= 14; d++) {
    const date = new Date(year, month - 1, d);
    if (date.getDay() === 0) { // 0 is Sunday
      if (firstSunday === null) {
        firstSunday = date;
      } else {
        return date;
      }
    }
  }
  return new Date(year, month - 1, 8);
}

function getCurrentBashoAndDay(now: Date = new Date()): { bashoId: string; day: number; isLive: boolean } {
  let date = new Date(now.getTime());
  
  // Try up to 12 months backwards to find the most recent tournament
  for (let i = 0; i < 12; i++) {
    const year = date.getFullYear();
    const month = date.getMonth() + 1; // 1-12
    
    // Sumo tournaments are held in odd months
    if (month % 2 !== 0) {
      const startDate = getSecondSunday(year, month);
      startDate.setHours(0, 0, 0, 0);
      
      const endDate = new Date(startDate.getTime());
      endDate.setDate(startDate.getDate() + 14); // 15-day tournament
      endDate.setHours(23, 59, 59, 999);
      
      const todayZero = new Date(now.getTime());
      todayZero.setHours(0, 0, 0, 0);
      
      if (todayZero.getTime() >= startDate.getTime()) {
        const bashoId = `${year}${month.toString().padStart(2, "0")}`;
        if (todayZero.getTime() <= endDate.getTime()) {
          const diffTime = todayZero.getTime() - startDate.getTime();
          const day = Math.floor(diffTime / (1000 * 60 * 60 * 24)) + 1;
          return { bashoId, day: Math.min(Math.max(day, 1), 15), isLive: true };
        } else {
          return { bashoId, day: 15, isLive: false };
        }
      }
    }
    // Step backwards one month
    date.setMonth(date.getMonth() - 1);
  }
  // Default fallback
  return { bashoId: "202607", day: 3, isLive: false };
}

async function scrapeSumoStats(sumodbId: number): Promise<{ height: number; weight: number; kinboshi: number } | null> {
  try {
    const url = `https://sumostats.com/rikishi/${sumodbId}`;
    console.log(`Scraping sumostats: ${url}`);
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
      }
    });
    if (!response.ok) {
      console.error(`Failed to fetch sumostats for sumodbId ${sumodbId}: ${response.statusText}`);
      return null;
    }
    const html = await response.text();
    
    // Extract height from JSON-LD or schema
    const hMatch = html.match(/\"height\"\s*:\s*\"([^\"]+)\"/i) || html.match(/\\\"height\\\"\:\\\"([^\\\"]+)\\\"/i);
    let height = 0;
    if (hMatch) {
      const val = hMatch[1].replace(/cm/i, "").trim();
      height = parseInt(val, 10) || 0;
    }
    
    // Extract weight from JSON-LD or schema
    const wMatch = html.match(/\"weight\"\s*:\s*\"([^\"]+)\"/i) || html.match(/\\\"weight\\\"\:\\\"([^\\\"]+)\\\"/i);
    let weight = 0;
    if (wMatch) {
      const val = wMatch[1].replace(/kg/i, "").trim();
      weight = parseInt(val, 10) || 0;
    }
    
    // Extract kinboshi from HTML span
    const kMatch = html.match(/(\d+)\s*<\/span>\s*<span[^>]*>Kinboshi<\/span>/i);
    let kinboshi = 0;
    if (kMatch) {
      kinboshi = parseInt(kMatch[1], 10) || 0;
    }
    
    console.log(`Scraped values for sumodbId ${sumodbId} -> Height: ${height}cm, Weight: ${weight}kg, Kinboshi: ${kinboshi}`);
    return { height, weight, kinboshi };
  } catch (err) {
    console.error(`Error scraping sumostats for ${sumodbId}:`, err);
    return null;
  }
}

async function fetchAllBashoMatches(bashoId: string, division: string): Promise<any[]> {
  const allMatches: any[] = [];
  try {
    console.log(`Fetching all matches for basho ${bashoId} division ${division} across 15 days...`);
    const promises = [];
    for (let day = 1; day <= 15; day++) {
      const url = `https://sumo-api.com/api/basho/${bashoId}/torikumi/${division}/${day}`;
      promises.push(
        fetch(url)
          .then(async res => {
            if (res.ok) {
              const data = await res.json();
              return data.torikumi || [];
            }
            return [];
          })
          .catch(() => [])
      );
    }
    const daysResults = await Promise.all(promises);
    for (const matches of daysResults) {
      allMatches.push(...matches);
    }
  } catch (err) {
    console.error(`Error fetching all basho matches for ${bashoId} ${division}:`, err);
  }
  return allMatches;
}

async function ensureRikishiMatchesCached(rikishiIdStr: string, bashoId: string, division: string, currentDay: number) {
  const db = loadDB();
  if (!db.matches_cache[rikishiIdStr]) {
    db.matches_cache[rikishiIdStr] = {};
  }
  
  const rikishiMatches = db.matches_cache[rikishiIdStr][bashoId] || [];
  const maxDayInCache = rikishiMatches.reduce((max, m) => Math.max(max, m.day), 0);
  
  if (maxDayInCache < currentDay) {
    console.log(`Matches cache for rikishi ${rikishiIdStr} is stale (max day: ${maxDayInCache}, current day: ${currentDay}). Downloading all matches...`);
    const allBashoMatches = await fetchAllBashoMatches(bashoId, division);
    
    let dbChanged = false;
    for (const m of allBashoMatches) {
      if (m.winnerId && m.winnerId !== 0) {
        const eastId = m.eastId.toString();
        const westId = m.westId.toString();
        
        if (!db.matches_cache[eastId]) db.matches_cache[eastId] = {};
        if (!db.matches_cache[westId]) db.matches_cache[westId] = {};
        
        if (!db.matches_cache[eastId][bashoId]) db.matches_cache[eastId][bashoId] = [];
        if (!db.matches_cache[westId][bashoId]) db.matches_cache[westId][bashoId] = [];
        
        const storeMatch = {
          day: m.day,
          opponentId: m.westId,
          opponentShikona: m.westShikona,
          opponentRank: m.westRank,
          rikishiRank: m.eastRank,
          winnerId: m.winnerId,
          isWinner: m.winnerId === m.eastId,
          kimarite: m.kimarite
        };
        
        const storeMatchWest = {
          day: m.day,
          opponentId: m.eastId,
          opponentShikona: m.eastShikona,
          opponentRank: m.eastRank,
          rikishiRank: m.westRank,
          winnerId: m.winnerId,
          isWinner: m.winnerId === m.westId,
          kimarite: m.kimarite
        };
        
        const eastIdx = db.matches_cache[eastId][bashoId].findIndex((x: any) => x.day === m.day);
        if (eastIdx !== -1) {
          db.matches_cache[eastId][bashoId][eastIdx] = storeMatch;
        } else {
          db.matches_cache[eastId][bashoId].push(storeMatch);
        }
        
        const westIdx = db.matches_cache[westId][bashoId].findIndex((x: any) => x.day === m.day);
        if (westIdx !== -1) {
          db.matches_cache[westId][bashoId][westIdx] = storeMatchWest;
        } else {
          db.matches_cache[westId][bashoId].push(storeMatchWest);
        }
        
        dbChanged = true;
        
        // Kinboshi Detection
        const matchIdStr = m.id || `${bashoId}-${m.day}-${m.matchNo}-${m.eastId}-${m.westId}`;
        if (!db.processed_matches.includes(matchIdStr)) {
          const eastIsWinner = m.winnerId === m.eastId;
          const wId = m.winnerId;
          const wRank = eastIsWinner ? m.eastRank : m.westRank;
          const lRank = eastIsWinner ? m.westRank : m.eastRank;
          
          if (wRank && lRank) {
            const isWinnerMaegashira = wRank.toUpperCase().includes("MAEGASHIRA") || (wRank.trim().toUpperCase().startsWith("M") && !wRank.trim().toUpperCase().startsWith("MS"));
            const isLoserYokozuna = lRank.toUpperCase().includes("YOKOZUNA") || lRank.trim().toUpperCase().startsWith("Y");
            
            if (isWinnerMaegashira && isLoserYokozuna) {
              console.log(`[Kinboshi Detected during full download] ${wId} (${wRank}) def ${eastIsWinner ? m.westId : m.eastId} (${lRank})`);
              db.extra_kinboshi[wId.toString()] = (db.extra_kinboshi[wId.toString()] || 0) + 1;
              db.processed_matches.push(matchIdStr);
            }
          }
        }
      }
    }
    if (dbChanged) {
      saveDB(db);
    }
  }
}

function calculateStreak(rikishiMatches: any[]): string {
  const played = rikishiMatches
    .filter(m => m.winnerId && m.winnerId !== 0)
    .sort((a, b) => b.day - a.day);
  
  if (played.length === 0) return "-";
  
  const latestMatch = played[0];
  const isLatestWin = latestMatch.isWinner;
  const targetType = isLatestWin ? "W" : "L";
  
  let count = 0;
  for (const m of played) {
    const isWin = m.isWinner;
    if (isWin === isLatestWin) {
      count++;
    } else {
      break;
    }
  }
  
  return `${count}${targetType}`;
}

function mapRawMatchToStoreMatch(m: any, rikishiId: number): any {
  const isEast = m.eastId === rikishiId;
  return {
    day: m.day,
    opponentId: isEast ? m.westId : m.eastId,
    opponentShikona: isEast ? m.westShikona : m.eastShikona,
    opponentRank: isEast ? m.westRank : m.eastRank,
    rikishiRank: isEast ? m.eastRank : m.westRank,
    winnerId: m.winnerId,
    isWinner: m.winnerId === rikishiId,
    kimarite: m.kimarite
  };
}

async function fetchRikishiMatchesForBasho(rikishiIdStr: string, bashoId: string, currentBashoId: string): Promise<any[]> {
  const db = loadDB();
  const rikishiId = parseInt(rikishiIdStr, 10);
  
  // 1. If it's a past basho, and we already have matches in cache, return them!
  if (bashoId !== currentBashoId && db.matches_cache[rikishiIdStr] && db.matches_cache[rikishiIdStr][bashoId]) {
    return db.matches_cache[rikishiIdStr][bashoId];
  }
  
  // 2. Otherwise, fetch raw matches from the API
  try {
    const url = `https://sumo-api.com/api/rikishi/${rikishiIdStr}/matches?bashoid=${bashoId}`;
    console.log(`Fetching matches for rikishi ${rikishiIdStr} in basho ${bashoId} from API...`);
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      const records = data.records || [];
      
      // Map raw matches to store standard matches
      const mappedMatches = records.map((m: any) => mapRawMatchToStoreMatch(m, rikishiId));
      
      // Cache the mapped matches
      if (!db.matches_cache[rikishiIdStr]) {
        db.matches_cache[rikishiIdStr] = {};
      }
      db.matches_cache[rikishiIdStr][bashoId] = mappedMatches;
      saveDB(db);
      
      return mappedMatches;
    }
  } catch (err) {
    console.error(`Error fetching/mapping matches for rikishi ${rikishiIdStr} basho ${bashoId}:`, err);
  }
  
  // Fallback to cache if network fails
  if (db.matches_cache[rikishiIdStr] && db.matches_cache[rikishiIdStr][bashoId]) {
    return db.matches_cache[rikishiIdStr][bashoId];
  }
  return [];
}

function getLast4Bashos(currentBashoId: string): string[] {
  let year = parseInt(currentBashoId.slice(0, 4), 10);
  let month = parseInt(currentBashoId.slice(4, 6), 10);
  const bashos: string[] = [];
  for (let i = 0; i < 4; i++) {
    bashos.push(`${year}${month.toString().padStart(2, "0")}`);
    month -= 2;
    if (month < 1) {
      month = 11;
      year -= 1;
    }
  }
  return bashos.reverse();
}

async function getRikishiStreak(rikishiIdStr: string, currentBashoId: string): Promise<string> {
  const bashoList = getLast4Bashos(currentBashoId);
  const allMatchesWithBasho: { match: any; bashoId: string }[] = [];
  
  for (const bId of bashoList) {
    const matches = await fetchRikishiMatchesForBasho(rikishiIdStr, bId, currentBashoId);
    for (const m of matches) {
      if (m.winnerId && m.winnerId !== 0) {
        allMatchesWithBasho.push({ match: m, bashoId: bId });
      }
    }
  }
  
  allMatchesWithBasho.sort((a, b) => {
    if (a.bashoId !== b.bashoId) {
      return a.bashoId.localeCompare(b.bashoId);
    }
    return a.match.day - b.match.day;
  });
  
  if (allMatchesWithBasho.length === 0) {
    return "-";
  }
  
  const db = loadDB();
  let dbChanged = false;
  
  for (let i = 0; i < allMatchesWithBasho.length; i++) {
    const current = allMatchesWithBasho[i];
    const m = current.match;
    const isWin = m.isWinner;
    
    let newStreak = "";
    if (i === 0) {
      newStreak = isWin ? "1W" : "1L";
    } else {
      const prev = allMatchesWithBasho[i - 1].match;
      const prevStreak = prev.streak || (prev.isWinner ? "1W" : "1L");
      const lastChar = prevStreak.slice(-1);
      const count = parseInt(prevStreak.slice(0, -1), 10) || 1;
      
      if ((isWin && lastChar === "W") || (!isWin && lastChar === "L")) {
        newStreak = `${count + 1}${lastChar}`;
      } else {
        newStreak = isWin ? "1W" : "1L";
      }
    }
    
    if (m.streak !== newStreak) {
      m.streak = newStreak;
      const bId = current.bashoId;
      if (db.matches_cache[rikishiIdStr] && db.matches_cache[rikishiIdStr][bId]) {
        const cachedMatch = db.matches_cache[rikishiIdStr][bId].find((x: any) => x.day === m.day);
        if (cachedMatch) {
          cachedMatch.streak = newStreak;
          dbChanged = true;
        }
      }
    }
  }
  
  if (dbChanged) {
    saveDB(db);
  }
  
  const latestMatch = allMatchesWithBasho[allMatchesWithBasho.length - 1].match;
  return latestMatch.streak || "-";
}

function normalizeRank(rankStr: string): string {
  if (!rankStr) return "";
  const clean = rankStr.trim().toLowerCase();
  
  // Find division
  let base = "";
  let remaining = clean;
  
  if (clean.startsWith("yokozuna") || (clean.startsWith("y") && !clean.startsWith("yo") && !/^[a-z]{2,}/.test(clean))) {
    base = "Y";
    remaining = clean.startsWith("yokozuna") ? clean.slice(8) : clean.slice(1);
  } else if (clean.startsWith("ozeki") || clean.startsWith("o")) {
    base = "O";
    remaining = clean.startsWith("ozeki") ? clean.slice(5) : clean.slice(1);
  } else if (clean.startsWith("sekiwake") || (clean.startsWith("s") && !clean.startsWith("sd") && !clean.startsWith("san"))) {
    base = "S";
    remaining = clean.startsWith("sekiwake") ? clean.slice(8) : clean.slice(1);
  } else if (clean.startsWith("komusubi") || clean.startsWith("k")) {
    base = "K";
    remaining = clean.startsWith("komusubi") ? clean.slice(8) : clean.slice(1);
  } else if (clean.startsWith("maegashira") || (clean.startsWith("m") && !clean.startsWith("ms") && !clean.startsWith("mak"))) {
    base = "M";
    remaining = clean.startsWith("maegashira") ? clean.slice(10) : clean.slice(1);
  } else if (clean.startsWith("juryo") || (clean.startsWith("j") && !clean.startsWith("jd") && !clean.startsWith("jk") && !clean.startsWith("jon"))) {
    base = "J";
    remaining = clean.startsWith("juryo") ? clean.slice(5) : clean.slice(1);
  } else if (clean.startsWith("makushita") || clean.startsWith("ms")) {
    base = "Ms";
    remaining = clean.startsWith("makushita") ? clean.slice(9) : clean.slice(2);
  } else if (clean.startsWith("sandanme") || clean.startsWith("sd")) {
    base = "Sd";
    remaining = clean.startsWith("sandanme") ? clean.slice(8) : clean.slice(2);
  } else if (clean.startsWith("jonidan") || clean.startsWith("jd")) {
    base = "Jd";
    remaining = clean.startsWith("jonidan") ? clean.slice(7) : clean.slice(2);
  } else if (clean.startsWith("jonokuchi") || clean.startsWith("jk") || clean.startsWith("jo")) {
    base = "Jk";
    remaining = clean.startsWith("jonokuchi") ? clean.slice(9) : (clean.startsWith("jk") ? clean.slice(2) : clean.slice(2));
  } else {
    return clean.replace(/\s+/g, "");
  }

  const match = remaining.trim().match(/^(\d+)?\s*([ew]ast|[ew])?/i);
  let rankNumber = "";
  let side = "";
  if (match) {
    if (match[1]) {
      rankNumber = match[1];
    }
    if (match[2]) {
      side = match[2].charAt(0).toLowerCase();
    }
  }
  
  return `${base}${rankNumber}${side}`;
}

async function resolveSumostatsId(sumodbId: number, profileData: any): Promise<number> {
  const db = loadDB();
  const sumodbIdStr = sumodbId.toString();
  
  // 1. Check if we already have it mapped in DBData
  if (db.sumodb_to_sumostats_id && db.sumodb_to_sumostats_id[sumodbIdStr]) {
    return db.sumodb_to_sumostats_id[sumodbIdStr];
  }
  
  let resolvedId = sumodbId;
  try {
    // 2. Fetch the rikishi profile by sumodbId from Sumostats
    console.log(`Resolving correct Sumostats ID for sumodbId: ${sumodbId}...`);
    const res = await fetch(`https://sumostats.com/api/rikishi/${sumodbId}`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 SumoStreamOverlay"
      }
    });
    
    if (res.ok) {
      const sumostatsData = await res.json();
      const sumostatsShikona = (sumostatsData.shikona || "").trim().toLowerCase();
      const sumoApiShikona = (profileData.shikonaEn || "").trim().toLowerCase();
      
      if (sumostatsShikona && sumostatsShikona !== sumoApiShikona) {
        console.log(`Shikona mismatch detected! Sumostats: "${sumostatsData.shikona}" vs Sumo-API: "${profileData.shikonaEn}". Querying search API...`);
        
        // 3. Shikona mismatch! Call command-search with corrected shikona from sumo-api
        const searchRes = await fetch(`https://sumostats.com/api/command-search?q=${encodeURIComponent(profileData.shikonaEn || "")}`, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 SumoStreamOverlay"
          }
        });
        
        if (searchRes.ok) {
          const searchData = await searchRes.json();
          const list = searchData.rikishi || [];
          const targetNormalizedRank = normalizeRank(profileData.currentRank);
          console.log(`Searching search results for rank: "${targetNormalizedRank}" (originally: "${profileData.currentRank}")...`);
          
          // 4. Find the matching rikishi by normalized rank
          const match = list.find((r: any) => normalizeRank(r.rank) === targetNormalizedRank);
          if (match) {
            resolvedId = match.id;
            console.log(`Match found! Resolved ID: ${resolvedId} (${match.shikona}, ${match.rank})`);
            
            // Save to DB
            const updatedDB = loadDB();
            updatedDB.sumodb_to_sumostats_id = updatedDB.sumodb_to_sumostats_id || {};
            updatedDB.sumodb_to_sumostats_id[sumodbIdStr] = resolvedId;
            saveDB(updatedDB);
          } else {
            console.log(`No rikishi with matching rank "${targetNormalizedRank}" found in search results.`);
          }
        }
      } else {
        // Shikona matches or empty. Map it to itself to avoid future checks.
        console.log(`Shikona matched successfully for ${profileData.shikonaEn} (Sumostats ID: ${sumodbId})`);
        const updatedDB = loadDB();
        updatedDB.sumodb_to_sumostats_id = updatedDB.sumodb_to_sumostats_id || {};
        updatedDB.sumodb_to_sumostats_id[sumodbIdStr] = sumodbId;
        saveDB(updatedDB);
      }
    } else {
      console.error(`Failed to fetch from sumostats.com/api/rikishi/${sumodbId}: status ${res.status}`);
    }
  } catch (err) {
    console.error(`Error resolving Sumostats ID:`, err);
  }
  
  return resolvedId;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Add JSON parsing middleware
  app.use(express.json());

  // API Health Check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Intercepted route for Rikishi profile
  app.get("/api/sumo/rikishi/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const queryString = new URL(req.url, `http://${req.headers.host || "localhost"}`).search;
      const targetUrl = `https://sumo-api.com/api/rikishi/${id}${queryString}`;
      
      console.log(`Intercepted rikishi profile fetch: ${targetUrl}`);
      const response = await fetch(targetUrl, {
        headers: {
          "Accept": "application/json",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 SumoStreamOverlay"
        }
      });
      
      if (!response.ok) {
        return res.status(response.status).json({ error: response.statusText });
      }
      
      const profileData = await response.json();
      const sumodbId = profileData.sumodbId;
      const rikishiIdStr = id.toString();
      const { bashoId, day } = getCurrentBashoAndDay();
      
      let resolvedId = sumodbId;
      if (sumodbId) {
        resolvedId = await resolveSumostatsId(sumodbId, profileData);
      }
      
      let cached = loadRikishiCache(rikishiIdStr, resolvedId);
      const db = loadDB();
      
      if (sumodbId) {
        const isStale = !cached || 
          (Date.now() - new Date(cached.lastUpdated).getTime()) > 30 * 24 * 60 * 60 * 1000; // 30 days
          
        if (isStale) {
          console.log(`Cache stale or missing for rikishi ${rikishiIdStr} (sumodbId: ${sumodbId}, resolvedId: ${resolvedId}). Scraping sumostats...`);
          const scraped = await scrapeSumoStats(resolvedId);
          if (scraped) {
            const oldCached = cached || { height: 0, weight: 0, scrapedKinboshi: 0, lastUpdated: "" };
            cached = {
              ...oldCached,
              sumodbId: resolvedId,
              height: scraped.height || profileData.height,
              weight: scraped.weight || profileData.weight,
              scrapedKinboshi: scraped.kinboshi,
              lastUpdated: new Date().toISOString()
            };
            saveRikishiCache(rikishiIdStr, resolvedId, cached);
          }
        }
        
        if (cached) {
          // Override weight and height from scraped sumostats
          profileData.height = cached.height;
          profileData.weight = cached.weight;
          
          // Calculate total kinboshi (scraped + extra dynamically tracked)
          const extra = db.extra_kinboshi[rikishiIdStr] || 0;
          profileData.kinboshi = cached.scrapedKinboshi + extra;
        } else {
          profileData.kinboshi = 0;
        }
      } else {
        profileData.kinboshi = 0;
      }
      
      // Ensure cached entry exists for storing measurements history
      if (!cached) {
        cached = {
          height: profileData.height || 0,
          weight: profileData.weight || 0,
          scrapedKinboshi: 0,
          lastUpdated: new Date().toISOString()
        };
      }
      
      if (!cached.measurements) {
        cached.measurements = {};
      }
      
      // Save weight and height with basho binding
      const currentWeight = profileData.weight || cached.weight;
      const currentHeight = profileData.height || cached.height;
      if (currentWeight || currentHeight) {
        cached.measurements[bashoId] = {
          weight: currentWeight || 0,
          height: currentHeight || 0
        };
        saveRikishiCache(rikishiIdStr, resolvedId, cached);
      }
      
      // Populate measurementHistory array on profileData for future use/reference
      profileData.measurementHistory = Object.entries(cached.measurements || {}).map(([bId, val]) => ({
        bashoId: bId,
        weight: val.weight,
        height: val.height
      }));
      
      const rankStr = profileData.currentRank || "";
      
      const isTopDivision = rankStr.toUpperCase().includes("MAEGASHIRA") ||
        rankStr.toUpperCase().includes("YOKOZUNA") ||
        rankStr.toUpperCase().includes("OZEKI") ||
        rankStr.toUpperCase().includes("SEKIWAKE") ||
        rankStr.toUpperCase().includes("KOMUSUBI") ||
        rankStr.toUpperCase().includes("JURYO") ||
        rankStr.trim().toUpperCase().startsWith("Y") ||
        rankStr.trim().toUpperCase().startsWith("O") ||
        rankStr.trim().toUpperCase().startsWith("S") ||
        rankStr.trim().toUpperCase().startsWith("K") ||
        (rankStr.trim().toUpperCase().startsWith("M") && !rankStr.trim().toUpperCase().startsWith("MS") && !rankStr.trim().toUpperCase().startsWith("MY"));
        
      if (isTopDivision) {
        let division = "Makuuchi";
        if (rankStr.toUpperCase().includes("JURYO")) {
          division = "Juryo";
        }
        await ensureRikishiMatchesCached(rikishiIdStr, bashoId, division, day);
      }
      
      // Calculate the streak using the robust multi-basho lookback logic
      profileData.streak = await getRikishiStreak(rikishiIdStr, bashoId);
      
      res.json(profileData);
    } catch (error: any) {
      console.error("Error in rikishi profile interceptor:", error);
      res.status(500).json({ error: error.message || "Internal server error" });
    }
  });

  // Intercepted route for Torikumi to capture matches and kinboshi
  app.get("/api/sumo/basho/:bashoId/torikumi/:division/:day", async (req, res) => {
    try {
      const { bashoId, division, day } = req.params;
      const targetUrl = `https://sumo-api.com/api/basho/${bashoId}/torikumi/${division}/${day}`;
      
      console.log(`Intercepting and proxying torikumi: ${targetUrl}`);
      const response = await fetch(targetUrl, {
        headers: {
          "Accept": "application/json",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 SumoStreamOverlay"
        }
      });
      
      if (!response.ok) {
        return res.status(response.status).json({ error: response.statusText });
      }
      
      const data = await response.json();
      const torikumi = data.torikumi || [];
      
      if (torikumi.length > 0) {
        const db = loadDB();
        let dbChanged = false;
        
        for (const m of torikumi) {
          if (m.winnerId && m.winnerId !== 0) {
            const eastId = m.eastId.toString();
            const westId = m.westId.toString();
            
            if (!db.matches_cache[eastId]) db.matches_cache[eastId] = {};
            if (!db.matches_cache[westId]) db.matches_cache[westId] = {};
            
            if (!db.matches_cache[eastId][bashoId]) db.matches_cache[eastId][bashoId] = [];
            if (!db.matches_cache[westId][bashoId]) db.matches_cache[westId][bashoId] = [];
            
            const storeMatch = {
              day: m.day,
              opponentId: m.westId,
              opponentShikona: m.westShikona,
              opponentRank: m.westRank,
              rikishiRank: m.eastRank,
              winnerId: m.winnerId,
              isWinner: m.winnerId === m.eastId,
              kimarite: m.kimarite
            };
            
            const storeMatchWest = {
              day: m.day,
              opponentId: m.eastId,
              opponentShikona: m.eastShikona,
              opponentRank: m.eastRank,
              rikishiRank: m.westRank,
              winnerId: m.winnerId,
              isWinner: m.winnerId === m.westId,
              kimarite: m.kimarite
            };
            
            const eastIdx = db.matches_cache[eastId][bashoId].findIndex((x: any) => x.day === m.day);
            if (eastIdx !== -1) {
              db.matches_cache[eastId][bashoId][eastIdx] = storeMatch;
            } else {
              db.matches_cache[eastId][bashoId].push(storeMatch);
            }
            
            const westIdx = db.matches_cache[westId][bashoId].findIndex((x: any) => x.day === m.day);
            if (westIdx !== -1) {
              db.matches_cache[westId][bashoId][westIdx] = storeMatchWest;
            } else {
              db.matches_cache[westId][bashoId].push(storeMatchWest);
            }
            
            dbChanged = true;
            
            // Kinboshi Detection
            const matchIdStr = m.id || `${bashoId}-${m.day}-${m.matchNo}-${m.eastId}-${m.westId}`;
            if (!db.processed_matches.includes(matchIdStr)) {
              const eastIsWinner = m.winnerId === m.eastId;
              const wId = m.winnerId;
              const wRank = eastIsWinner ? m.eastRank : m.westRank;
              const lRank = eastIsWinner ? m.westRank : m.eastRank;
              
              if (wRank && lRank) {
                const isWinnerMaegashira = wRank.toUpperCase().includes("MAEGASHIRA") || (wRank.trim().toUpperCase().startsWith("M") && !wRank.trim().toUpperCase().startsWith("MS"));
                const isLoserYokozuna = lRank.toUpperCase().includes("YOKOZUNA") || lRank.trim().toUpperCase().startsWith("Y");
                
                if (isWinnerMaegashira && isLoserYokozuna) {
                  console.log(`[Kinboshi Detected!] Winner ${wId} (${wRank}) defeated ${eastIsWinner ? m.westId : m.eastId} (${lRank}) on Day ${m.day}`);
                  db.extra_kinboshi[wId.toString()] = (db.extra_kinboshi[wId.toString()] || 0) + 1;
                  db.processed_matches.push(matchIdStr);
                }
              }
            }
          }
        }
        
        if (dbChanged) {
          saveDB(db);
        }
      }
      
      res.json(data);
    } catch (error: any) {
      console.error("Error in torikumi interceptor:", error);
      res.status(500).json({ error: error.message || "Internal server error" });
    }
  });

  // Proxy route for Sumo API to avoid CORS issues
  app.get("/api/sumo/*", async (req, res) => {
    try {
      const subpath = req.path.replace(/^\/api\/sumo\//, "");
      const queryString = new URL(req.url, `http://${req.headers.host || "localhost"}`).search;
      const targetUrl = `https://sumo-api.com/api/${subpath}${queryString}`;
      
      console.log(`Proxying request to Sumo API: ${targetUrl}`);
      
      const response = await fetch(targetUrl, {
        headers: {
          "Accept": "application/json",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 SumoStreamOverlay"
        }
      });
      
      if (!response.ok) {
        console.error(`Sumo API responded with status ${response.status} for ${targetUrl}`);
        return res.status(response.status).json({ 
          error: `Sumo API error: ${response.statusText}`,
          status: response.status 
        });
      }
      
      const data = await response.json();
      res.json(data);
    } catch (error: any) {
      console.error("Proxy error for Sumo API request:", error);
      res.status(500).json({ error: error.message || "Internal server error in Sumo API proxy" });
    }
  });

  // Vite middleware for development or serving built files in production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT} in ${process.env.NODE_ENV || "development"} mode`);
  });
}

startServer();
