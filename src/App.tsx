import { useState, useEffect, useRef, ReactNode } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Settings, 
  RefreshCw, 
  User, 
  TrendingUp, 
  TrendingDown, 
  Activity, 
  HelpCircle,
  Clock,
  Dribbble,
  Calendar,
  Layers,
  Award,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Sliders
} from "lucide-react";
import { 
  Division, 
  DIVISIONS_ORDER, 
  BanzukeRikishi, 
  TorikumiMatch, 
  RikishiProfile 
} from "./types";
import { 
  getCurrentBashoAndDay, 
  formatBashoId, 
  formatDebut, 
  calculateAge,
  getFlagEmoji,
  getCountryCode,
  getRankWeight
} from "./utils";

const renderRikishiFlag = (shusshin?: string) => {
  const code = getCountryCode(shusshin);
  const countryNames: Record<string, string> = {
    jp: "Japan",
    mn: "Mongolia",
    ge: "Georgia",
    ru: "Russia",
    ua: "Ukraine",
    bg: "Bulgaria",
    hu: "Hungary",
    cn: "China",
    kz: "Kazakhstan",
    ee: "Estonia",
    br: "Brazil",
    us: "USA",
    eg: "Egypt"
  };
  const name = countryNames[code] || "Japan";
  
  return (
    <span className="inline-flex items-center select-none" title={shusshin || name}>
      <img
        src={`https://flagcdn.com/w80/${code}.png`}
        srcSet={`https://flagcdn.com/w160/${code}.png 2x`}
        alt={name}
        className="h-6 md:h-7 w-auto rounded border border-white/20 shadow-md object-cover"
        style={{ aspectRatio: "3/2" }}
        referrerPolicy="no-referrer"
      />
    </span>
  );
};

const getRankAbbreviation = (rank: string): string => {
  if (!rank) return "";
  const clean = rank.trim().toUpperCase();
  
  let prefix = "";
  if (clean.includes("YOKOZUNA")) prefix = "Y";
  else if (clean.includes("OZEKI")) prefix = "O";
  else if (clean.includes("SEKIWAKE")) prefix = "S";
  else if (clean.includes("KOMUSUBI")) prefix = "K";
  else if (clean.includes("MAEGASHIRA")) prefix = "M";
  else if (clean.includes("MAKUSHITA")) prefix = "Ms";
  else if (clean.includes("SANDANME")) prefix = "Sd";
  else if (clean.includes("JONIDAN")) prefix = "Jd";
  else if (clean.includes("JONOKUCHI")) prefix = "Jk";
  else if (clean.includes("JURYO")) prefix = "J";
  
  if (!prefix) {
    if (clean.startsWith("Y")) prefix = "Y";
    else if (clean.startsWith("O")) prefix = "O";
    else if (clean.startsWith("S") && !clean.startsWith("SD")) prefix = "S";
    else if (clean.startsWith("K")) prefix = "K";
    else if (clean.startsWith("MS")) prefix = "Ms";
    else if (clean.startsWith("M")) prefix = "M";
    else if (clean.startsWith("SD")) prefix = "Sd";
    else if (clean.startsWith("JD")) prefix = "Jd";
    else if (clean.startsWith("JK")) prefix = "Jk";
    else if (clean.startsWith("J")) prefix = "J";
  }

  const match = rank.match(/\d+/);
  const num = match ? match[0] : "";
  
  let direction = "";
  if (clean.endsWith("EAST") || clean.endsWith("E")) direction = "e";
  else if (clean.endsWith("WEST") || clean.endsWith("W")) direction = "w";

  return `${prefix}${num}${direction}`;
};

export default function App() {
  // Mode selection & core state
  const [mode, setMode] = useState<"auto" | "manual">("auto");
  const [bashoId, setBashoId] = useState<string>(() => {
    const { bashoId } = getCurrentBashoAndDay();
    return bashoId;
  });
  const [day, setDay] = useState<number>(() => {
    const { day } = getCurrentBashoAndDay();
    return day;
  });
  const [division, setDivision] = useState<Division>("Makuuchi");
  
  // Loaded list of matches & active selected match
  const [matches, setMatches] = useState<TorikumiMatch[]>([]);
  const [activeMatch, setActiveMatch] = useState<TorikumiMatch | null>(null);
  
  // Extra statistics & profiles fetched reactively
  const [banzukeMap, setBanzukeMap] = useState<Record<number, BanzukeRikishi>>({});
  const [eastProfile, setEastProfile] = useState<RikishiProfile | null>(null);
  const [westProfile, setWestProfile] = useState<RikishiProfile | null>(null);
  const [h2hMatches, setH2hMatches] = useState<TorikumiMatch[]>([]);
  
  // UI preferences
  const [obsMode, setObsMode] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      return params.get("obs") === "true" || window.location.hash === "#obs";
    }
    return false;
  });
  const [copied, setCopied] = useState<boolean>(false);
  const [compareSideWidth, setCompareSideWidth] = useState<number>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const urlVal = params.get("sideWidth");
      if (urlVal) return parseInt(urlVal, 10);
      const localVal = localStorage.getItem("sumo_compareSideWidth");
      if (localVal) return parseInt(localVal, 10);
    }
    return 190;
  });
  const [fontMultiplier, setFontMultiplier] = useState<number>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const urlVal = params.get("fontMult");
      if (urlVal) return parseFloat(urlVal);
      const localVal = localStorage.getItem("sumo_fontMultiplier");
      if (localVal) return parseFloat(localVal);
    }
    return 1.0;
  });
  const [bgOpacity, setBgOpacity] = useState<number>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const urlVal = params.get("opacity");
      if (urlVal) return parseFloat(urlVal);
      const localVal = localStorage.getItem("sumo_bgOpacity");
      if (localVal) return parseFloat(localVal);
    }
    return 0.85;
  });
  const [isLive, setIsLive] = useState<boolean>(() => {
    const { isLive } = getCurrentBashoAndDay();
    return isLive;
  });
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  
  // Loaders & errors
  const [isLoadingMain, setIsLoadingMain] = useState<boolean>(false);
  const [isLoadingDetails, setIsLoadingDetails] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  // Manual overrides for testing panel
  const [manualYear, setManualYear] = useState<string>("2024");
  const [manualMonth, setManualMonth] = useState<string>("01");
  const [manualDay, setManualDay] = useState<number>(1);
  const [manualDivision, setManualDivision] = useState<Division>("Makuuchi");

  // Keep track of parameters to avoid infinite useEffect scanner re-triggers, starting with empty to trigger first load on mount
  const prevParamsRef = useRef<{ mode: "auto" | "manual" | ""; bashoId: string; day: number; division: Division | "" }>({ 
    mode: "", 
    bashoId: "", 
    day: 0, 
    division: "" 
  });

  // Initialize dates on mount
  useEffect(() => {
    const { bashoId: computedBasho, day: computedDay, isLive: computedLive } = getCurrentBashoAndDay();
    setBashoId(computedBasho);
    setDay(computedDay);
    setIsLive(computedLive);
    
    // Set manual defaults corresponding to current computed
    setManualYear(computedBasho.substring(0, 4));
    setManualMonth(computedBasho.substring(4, 6));
    setManualDay(computedDay);
    setManualDivision("Makuuchi");
  }, []);

  // Sync manual panel dropdowns with selected values
  useEffect(() => {
    if (bashoId && bashoId.length === 6) {
      setManualYear(bashoId.substring(0, 4));
      setManualMonth(bashoId.substring(4, 6));
    }
    setManualDay(day);
    setManualDivision(division);
  }, [bashoId, day, division]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("sumo_compareSideWidth", compareSideWidth.toString());
    }
  }, [compareSideWidth]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("sumo_fontMultiplier", fontMultiplier.toString());
    }
  }, [fontMultiplier]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("sumo_bgOpacity", bgOpacity.toString());
    }
  }, [bgOpacity]);

  // Master function to fetch matches and banzuke
  const loadTorikumiAndScan = async () => {
    if (!bashoId || !day) return;
    setIsLoadingMain(true);
    setErrorMsg(null);
    
    try {
      if (mode === "auto") {
        console.log(`[Auto] Scanning divisions for basho ${bashoId}, day ${day}...`);
        let foundDiv: Division | null = null;
        let foundMatches: TorikumiMatch[] = [];
        let foundActiveMatch: TorikumiMatch | null = null;
        
        // Scan divisions starting from lowest up to highest: Jonokuchi -> Jonidan -> Sandanme -> Makushita -> Juryo -> Makuuchi
        for (const div of DIVISIONS_ORDER) {
          const res = await fetch(`/api/sumo/basho/${bashoId}/torikumi/${div}/${day}`);
          if (!res.ok) continue;
          
          const data = await res.json();
          const matchesList: TorikumiMatch[] = data.torikumi || [];
          
          // Find first unplayed match
          const unplayed = matchesList.find(m => m.winnerId === 0);
          if (unplayed) {
            foundDiv = div;
            foundMatches = matchesList;
            foundActiveMatch = unplayed;
            console.log(`[Auto] Found active match in division ${div}:`, unplayed);
            break;
          }
        }
        
        // If all matches in all divisions are played, fallback to Makuuchi's last match
        if (!foundActiveMatch) {
          console.log("[Auto] All matches are played in all divisions. Falling back to Makuuchi's last match.");
          const res = await fetch(`/api/sumo/basho/${bashoId}/torikumi/Makuuchi/${day}`);
          if (res.ok) {
            const data = await res.json();
            const matchesList: TorikumiMatch[] = data.torikumi || [];
            foundDiv = "Makuuchi";
            foundMatches = matchesList;
            foundActiveMatch = matchesList.length > 0 ? matchesList[matchesList.length - 1] : null;
          }
        }
        
        if (foundActiveMatch && foundDiv) {
          setDivision(foundDiv);
          setMatches(foundMatches);
          setActiveMatch(foundActiveMatch);
          await loadBanzuke(bashoId, foundDiv);
        } else {
          setErrorMsg("Матчи для выбранного дня не найдены в API.");
          setMatches([]);
          setActiveMatch(null);
        }
      } else {
        // Manual mode
        console.log(`[Manual] Loading division ${division}, day ${day} for basho ${bashoId}...`);
        const res = await fetch(`/api/sumo/basho/${bashoId}/torikumi/${division}/${day}`);
        if (!res.ok) {
          setErrorMsg(`Не удалось загрузить расписание матчей для дивизиона ${division} (день ${day}).`);
          setMatches([]);
          setActiveMatch(null);
          return;
        }
        
        const data = await res.json();
        const matchesList: TorikumiMatch[] = data.torikumi || [];
        setMatches(matchesList);
        
        if (matchesList.length > 0) {
          // Auto-select first unplayed, or first item if all are played
          const unplayed = matchesList.find(m => m.winnerId === 0);
          setActiveMatch(unplayed || matchesList[0]);
        } else {
          setActiveMatch(null);
        }
        
        await loadBanzuke(bashoId, division);
      }
      setLastUpdated(new Date());
    } catch (err: any) {
      console.error("Error loading tournament details:", err);
      setErrorMsg(`Ошибка загрузки данных: ${err.message || err}`);
    } finally {
      setIsLoadingMain(false);
    }
  };

  // Fetch wins/losses record for current division's rikishi
  const loadBanzuke = async (bId: string, div: Division) => {
    try {
      const map: Record<number, BanzukeRikishi> = {};
      
      // 1. Fetch current division banzuke
      const res = await fetch(`/api/sumo/basho/${bId}/banzuke/${div}`);
      if (res.ok) {
        const data = await res.json();
        const eastList: BanzukeRikishi[] = data.east || [];
        const westList: BanzukeRikishi[] = data.west || [];
        eastList.forEach(r => { map[r.rikishiID] = r; });
        westList.forEach(r => { map[r.rikishiID] = r; });
      }

      // 2. Fetch 1 division lower banzuke as fallback
      const divisionsOrder: Division[] = ["Makuuchi", "Juryo", "Makushita", "Sandanme", "Jonidan", "Jonokuchi"];
      const currentIndex = divisionsOrder.indexOf(div);
      if (currentIndex !== -1 && currentIndex < divisionsOrder.length - 1) {
        const lowerDiv = divisionsOrder[currentIndex + 1];
        const lowerRes = await fetch(`/api/sumo/basho/${bId}/banzuke/${lowerDiv}`);
        if (lowerRes.ok) {
          const lowerData = await lowerRes.json();
          const lowerEastList: BanzukeRikishi[] = lowerData.east || [];
          const lowerWestList: BanzukeRikishi[] = lowerData.west || [];
          lowerEastList.forEach(r => {
            if (!map[r.rikishiID]) {
              map[r.rikishiID] = r;
            }
          });
          lowerWestList.forEach(r => {
            if (!map[r.rikishiID]) {
              map[r.rikishiID] = r;
            }
          });
        }
      }
      
      setBanzukeMap(map);
    } catch (err) {
      console.error("Error loading banzuke records:", err);
    }
  };

  // Fetch detailed Rikishi profiles (measurements, rank history) & H2H matches
  const fetchMatchDetails = async (eastId: number, westId: number) => {
    setIsLoadingDetails(true);
    try {
      // 1. Load profiles in parallel
      const [eastRes, westRes] = await Promise.all([
        fetch(`/api/sumo/rikishi/${eastId}?measurements=true&ranks=true&shikonas=true`),
        fetch(`/api/sumo/rikishi/${westId}?measurements=true&ranks=true&shikonas=true`)
      ]);
      
      let ep: RikishiProfile | null = null;
      let wp: RikishiProfile | null = null;
      
      if (eastRes.ok) ep = await eastRes.json();
      if (westRes.ok) wp = await westRes.json();
      
      setEastProfile(ep);
      setWestProfile(wp);
      
      // 2. Load Head-to-Head record directly between the two rikishi
      const h2hRes = await fetch(`/api/sumo/rikishi/${eastId}/matches/${westId}`);
      if (h2hRes.ok) {
        const data = await h2hRes.json();
        const matchesList: TorikumiMatch[] = data && Array.isArray(data.matches) ? data.matches : [];
        
        // Sort chronologically (oldest to newest) to display historical timeline correctly
        const sorted = [...matchesList].sort((a, b) => {
          const bCompare = a.bashoId.localeCompare(b.bashoId);
          if (bCompare !== 0) return bCompare;
          if (a.day !== b.day) return a.day - b.day;
          return a.matchNo - b.matchNo;
        });
        
        setH2hMatches(sorted);
      } else {
        setH2hMatches([]);
      }
    } catch (err) {
      console.error("Error loading match profiles or H2H history:", err);
    } finally {
      setIsLoadingDetails(false);
    }
  };

  // Periodic polling check every 10 seconds (as requested by user)
  const pollCurrentDivision = async () => {
    if (!activeMatch || !bashoId || !day || !division) return;
    
    try {
      console.log(`[Polling] Checking division ${division} for updates...`);
      const res = await fetch(`/api/sumo/basho/${bashoId}/torikumi/${division}/${day}`);
      if (!res.ok) return;
      
      const data = await res.json();
      const updatedMatches: TorikumiMatch[] = data.torikumi || [];
      
      // Update the matches list in background
      setMatches(updatedMatches);
      
      // Find current active match counterparts
      const updatedActiveMatch = updatedMatches.find(m => m.id === activeMatch.id);
      
      if (updatedActiveMatch) {
        // If the match was unplayed (winnerId === 0) and has now been played (winnerId !== 0)
        if (activeMatch.winnerId === 0 && updatedActiveMatch.winnerId !== 0) {
          console.log(`[Live UPDATE] Match completed! Winner is rikishiID ${updatedActiveMatch.winnerId}`);
          
          // Find next unplayed match in this same division
          const nextUnplayed = updatedMatches.find(m => m.winnerId === 0);
          if (nextUnplayed) {
            console.log(`[Live UPDATE] Advancing to next unplayed match in ${division}:`, nextUnplayed);
            setActiveMatch(nextUnplayed);
          } else {
            // No more unplayed matches in this division! Trigger division re-scan
            console.log(`[Live UPDATE] All matches played in ${division}. Scanning for next division...`);
            if (mode === "auto") {
              await loadTorikumiAndScan();
            } else {
              // Manual mode fallback: just show the completed match state
              setActiveMatch(updatedActiveMatch);
            }
          }
        } else {
          // Keep current active match reference synchronized (e.g., if winner just updated or we have live changes)
          setActiveMatch(updatedActiveMatch);
        }
      }
      setLastUpdated(new Date());
    } catch (err) {
      console.error("Error during background poll check:", err);
    }
  };

  // Safe parameters change watcher (guard against infinite loops in auto scan setting division)
  useEffect(() => {
    const prev = prevParamsRef.current;
    
    const modeChanged = prev.mode !== mode;
    const dateChanged = prev.bashoId !== bashoId || prev.day !== day;
    const divisionChanged = prev.division !== division;
    
    let shouldLoad = false;
    if (modeChanged || dateChanged) {
      shouldLoad = true;
    } else if (mode === "manual" && divisionChanged) {
      // In auto mode, we don't reload when the scanner sets division, as the scanner already sets everything!
      shouldLoad = true;
    }
    
    prevParamsRef.current = { mode, bashoId, day, division };
    
    if (shouldLoad) {
      loadTorikumiAndScan();
    }
  }, [mode, bashoId, day, division]);

  // Reactive details loader whenever active match players change
  useEffect(() => {
    if (activeMatch) {
      fetchMatchDetails(activeMatch.eastId, activeMatch.westId);
    } else {
      setEastProfile(null);
      setWestProfile(null);
      setH2hMatches([]);
    }
  }, [activeMatch?.eastId, activeMatch?.westId]);

  // 10-second polling interval registration
  useEffect(() => {
    if (!activeMatch || isLoadingMain) return;
    
    const interval = setInterval(() => {
      pollCurrentDivision();
    }, 10000); // 10000ms = 10s
    
    return () => clearInterval(interval);
  }, [activeMatch?.id, bashoId, day, division, mode, isLoadingMain]);

  // Handle manual selection forms apply
  const handleApplyManual = () => {
    setMode("manual");
    setBashoId(`${manualYear}${manualMonth}`);
    setDay(manualDay);
    setDivision(manualDivision);
  };

  // Toggle back to automatic tracking
  const handleEnableAuto = () => {
    setMode("auto");
    const { bashoId: computedBasho, day: computedDay, isLive: computedLive } = getCurrentBashoAndDay();
    setBashoId(computedBasho);
    setDay(computedDay);
    setIsLive(computedLive);
  };

  // Quick helper to display weights & heights changes
  const renderStatWithChange = (currentValue: number | undefined, history: any[] | undefined, unit: string, isWeight: boolean, isEast: boolean) => {
    if (!currentValue) return "-";
    if (!history || history.length < 2) {
      return (
        <div className={isEast ? "text-right" : "text-left"}>
          <span className="font-black" style={{ fontSize: `${fontMultiplier * 1.35}rem` }}>{currentValue}{unit}</span>
        </div>
      );
    }
    
    // Sort descending by bashoId to compare with previous
    const sorted = [...history].sort((a, b) => b.bashoId.localeCompare(a.bashoId));
    
    // The previous tournament measurement
    const prevItem = sorted[1];
    const prevValue = prevItem ? (isWeight ? prevItem.weight : prevItem.height) : null;
    
    if (prevValue === null || prevValue === undefined || prevValue === currentValue) {
      return (
        <div className={isEast ? "text-right" : "text-left"}>
          <span className="font-black" style={{ fontSize: `${fontMultiplier * 1.35}rem` }}>{currentValue}{unit}</span>
        </div>
      );
    }
    
    const rawDiff = currentValue - prevValue;
    const diff = parseFloat(rawDiff.toFixed(1));
    
    if (diff === 0) {
      return (
        <div className={isEast ? "text-right" : "text-left"}>
          <span className="font-black" style={{ fontSize: `${fontMultiplier * 1.35}rem` }}>{currentValue}{unit}</span>
        </div>
      );
    }
    
    const diffSign = diff > 0 ? "+" : "";
    
    return (
      <div className={`flex flex-col ${isEast ? "items-end text-right" : "items-start text-left"}`}>
        <span className="font-black" style={{ fontSize: `${fontMultiplier * 1.35}rem` }}>{currentValue}{unit}</span>
        <span className={`block font-black ${diff > 0 ? "text-emerald-400" : "text-rose-500"}`} style={{ fontSize: `${fontMultiplier * 0.75}rem` }}>
          {diffSign}{diff}{unit}
        </span>
      </div>
    );
  };

  // Compute H2H metrics
  const eastH2hWins = activeMatch ? h2hMatches.filter(m => m.winnerId === activeMatch.eastId).length : 0;
  const westH2hWins = activeMatch ? h2hMatches.filter(m => m.winnerId === activeMatch.westId).length : 0;

  // Retrieve previous tournament ranks
  const eastRanks = getRankHistoryInfo(eastProfile);
  const westRanks = getRankHistoryInfo(westProfile);

  function getRankHistoryInfo(profile: RikishiProfile | null) {
    if (!profile) return { current: "-", highest: "-" };
    const history = profile.rankHistory || [];
    if (history.length === 0) return { current: "-", highest: "-" };
    const sorted = [...history].sort((a, b) => b.bashoId.localeCompare(a.bashoId));
    
    let highestItem = history[0];
    let maxWeight = getRankWeight(highestItem?.rank || "");
    for (let i = 1; i < history.length; i++) {
      const w = getRankWeight(history[i]?.rank || "");
      if (w > maxWeight) {
        maxWeight = w;
        highestItem = history[i];
      }
    }
    
    return {
      current: sorted[0]?.rank || "-",
      highest: highestItem?.rank || "-"
    };
  }

  // Get current banzuke record
  const eastBanzuke = activeMatch ? banzukeMap[activeMatch.eastId] : null;
  const westBanzuke = activeMatch ? banzukeMap[activeMatch.westId] : null;

  return (
    <div className={`min-h-screen ${obsMode ? "bg-transparent" : "bg-neutral-950 text-white font-sans selection:bg-amber-500/30 selection:text-amber-200"}`}>
      
      {/* Dynamic Ambient Background Sparkles (Only in Setup Mode) */}
      {!obsMode && (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(30,30,40,0.4)_0%,rgba(10,10,12,0.95)_100%)] pointer-events-none z-0" />
      )}

      {/* Transparent Overlay floating controls - essential for streamer settings back-and-forth */}
      <div className="fixed top-4 right-4 z-50">
        <button
          id="btn-toggle-obs-mode"
          onClick={() => setObsMode(!obsMode)}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all duration-300 shadow-xl backdrop-blur-md cursor-pointer ${
            obsMode 
              ? "bg-neutral-900/40 border-white/5 text-neutral-400 hover:text-white hover:bg-neutral-900/80" 
              : "bg-amber-500 border-amber-400 text-neutral-950 hover:bg-amber-400 font-semibold"
          }`}
        >
          <Settings size={14} className={obsMode ? "animate-[spin_10s_linear_infinite]" : ""} />
          <span>{obsMode ? "Панель управления" : "В OBS Режим"}</span>
        </button>
      </div>

      {/* DASHBOARD MODE: Renders beautiful telemetry and setups */}
      {!obsMode && (
        <div className="relative max-w-7xl mx-auto px-4 py-8 z-10 flex flex-col min-h-screen gap-6">
          
          {/* Header */}
          <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-amber-600 to-amber-400 flex items-center justify-center shadow-lg shadow-amber-900/20">
                <span className="font-black text-2xl text-neutral-950">力</span>
              </div>
              <div>
                <h1 className="text-2xl font-black tracking-tight text-white flex items-center gap-2">
                  SUMO OBS OVERLAY
                  <span className="text-xs font-normal px-2 py-0.5 rounded-full bg-neutral-800 text-neutral-400 uppercase tracking-widest border border-white/5">
                    v1.2.0
                  </span>
                </h1>
                <p className="text-xs text-neutral-400">
                  Интерактивный оверлей статистики сумо для OBS-трансляций
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 text-xs bg-neutral-900/60 p-2.5 rounded-xl border border-white/5">
              <div className="flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${isLive ? "bg-red-500 animate-pulse" : "bg-emerald-500"}`} />
                <span className="font-semibold text-neutral-300">
                  {isLive ? "Режим LIVE" : "Басё Завершено"}
                </span>
              </div>
              <div className="h-4 w-px bg-white/10" />
              <div className="flex items-center gap-1.5 text-neutral-400">
                <Clock size={12} />
                <span>Обновление:</span>
                <span className="font-mono text-neutral-200">
                  {lastUpdated ? lastUpdated.toLocaleTimeString() : "--:--:--"}
                </span>
              </div>
            </div>
          </header>

          {/* Setup / Configuration Panel Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Column Left: Engine State & Direct Controls */}
            <div className="lg:col-span-4 flex flex-col gap-6">
              
              {/* Tracker Mode Card */}
              <div id="card-tracker-mode" className="bg-neutral-900/60 border border-white/10 rounded-2xl p-5 backdrop-blur-md flex flex-col gap-4">
                <h2 className="text-sm font-bold tracking-wider text-neutral-400 uppercase flex items-center gap-2">
                  <Activity size={16} className="text-amber-400" />
                  Режим работы
                </h2>
                
                <div className="grid grid-cols-2 gap-2 p-1 bg-neutral-950 rounded-xl border border-white/5">
                  <button
                    onClick={handleEnableAuto}
                    className={`py-2 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer ${
                      mode === "auto" 
                        ? "bg-amber-500 text-neutral-950 shadow-md shadow-amber-900/10" 
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    Авто-поиск (LIVE)
                  </button>
                  <button
                    onClick={() => setMode("manual")}
                    className={`py-2 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer ${
                      mode === "manual" 
                        ? "bg-amber-500 text-neutral-950 shadow-md shadow-amber-900/10" 
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    Вручную (Настройка)
                  </button>
                </div>

                <div className="text-xs text-neutral-400 leading-relaxed bg-neutral-950/40 p-3 rounded-xl border border-white/5 flex flex-col gap-2">
                  {mode === "auto" ? (
                    <>
                      <p>
                        <strong className="text-amber-400">Авто-режим:</strong> Сканирует дивизионы в порядке проведения (<span className="italic">Jonokuchi → Makuuchi</span>) на текущий день басё в поисках первого несыгранного матча (<code className="text-white">winnerId: 0</code>).
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        Оверлей обновляется каждые 10 секунд. При завершении поединка он автоматически перейдет на следующий матч.
                      </p>
                    </>
                  ) : (
                    <>
                      <p>
                        <strong className="text-amber-400">Ручной режим:</strong> Позволяет зафиксировать конкретный турнир, день и дивизион для вывода нужных игроков на экран.
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        Используйте панель ниже для переключения между матчами дивизиона.
                      </p>
                    </>
                  )}
                </div>

                <button
                  onClick={loadTorikumiAndScan}
                  disabled={isLoadingMain}
                  className="w-full py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 active:scale-[0.98] transition-all border border-white/10 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={14} className={isLoadingMain ? "animate-spin" : ""} />
                  Обновить данные
                </button>
              </div>

              {/* OBS Integration Link Card */}
              <div id="card-obs-link" className="bg-neutral-900/60 border border-white/10 rounded-2xl p-5 backdrop-blur-md flex flex-col gap-3">
                <h2 className="text-sm font-bold tracking-wider text-neutral-400 uppercase flex items-center gap-2">
                  <Copy size={16} className="text-amber-400" />
                  Прямая ссылка для OBS
                </h2>
                <p className="text-[11px] text-neutral-400 leading-relaxed">
                  Используйте эту ссылку в OBS как источник-браузер (Browser Source), чтобы панель управления была полностью скрыта.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={typeof window !== "undefined" ? `${window.location.origin}${window.location.pathname}?obs=true&sideWidth=${compareSideWidth}&fontMult=${fontMultiplier}&opacity=${bgOpacity}` : "?obs=true"}
                    className="flex-1 bg-neutral-950 border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-neutral-300 font-mono select-all outline-none focus:border-amber-500/50"
                  />
                  <button
                    onClick={() => {
                      if (typeof window !== "undefined") {
                        const url = `${window.location.origin}${window.location.pathname}?obs=true&sideWidth=${compareSideWidth}&fontMult=${fontMultiplier}&opacity=${bgOpacity}`;
                        navigator.clipboard.writeText(url).then(() => {
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2000);
                        });
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all duration-200"
                  >
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                    <span className="whitespace-nowrap">{copied ? "Готово!" : "Копировать"}</span>
                  </button>
                </div>
              </div>

              {/* Overlay Display Configuration Card */}
              <div id="card-overlay-display" className="bg-neutral-900/60 border border-white/10 rounded-2xl p-5 backdrop-blur-md flex flex-col gap-4">
                <h2 className="text-sm font-bold tracking-wider text-neutral-400 uppercase flex items-center gap-2">
                  <Sliders size={16} className="text-amber-400" />
                  Настройки Оверлея
                </h2>
                
                <div className="flex flex-col gap-4 text-xs">
                  {/* Column Width Slider */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="text-neutral-400 font-medium">Ширина колонок (параметры):</span>
                      <span className="font-mono font-bold text-amber-400">{compareSideWidth}px</span>
                    </div>
                    <input
                      type="range"
                      min="140"
                      max="280"
                      step="5"
                      value={compareSideWidth}
                      onChange={(e) => setCompareSideWidth(parseInt(e.target.value, 10))}
                      className="w-full accent-amber-500 h-1 bg-neutral-950 rounded-lg appearance-none cursor-pointer"
                    />
                  </div>

                  {/* Font Size Multiplier Slider */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="text-neutral-400 font-medium">Размер шрифта параметров:</span>
                      <span className="font-mono font-bold text-amber-400">{Math.round(fontMultiplier * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0.7"
                      max="1.6"
                      step="0.05"
                      value={fontMultiplier}
                      onChange={(e) => setFontMultiplier(parseFloat(e.target.value))}
                      className="w-full accent-amber-500 h-1 bg-neutral-950 rounded-lg appearance-none cursor-pointer"
                    />
                  </div>

                  {/* Background Opacity Slider */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="text-neutral-400 font-medium">Прозрачность фона:</span>
                      <span className="font-mono font-bold text-amber-400">{Math.round(bgOpacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0.0"
                      max="1.0"
                      step="0.05"
                      value={bgOpacity}
                      onChange={(e) => setBgOpacity(parseFloat(e.target.value))}
                      className="w-full accent-amber-500 h-1 bg-neutral-950 rounded-lg appearance-none cursor-pointer"
                    />
                  </div>

                  {/* Reset button */}
                  <button
                    onClick={() => {
                      setCompareSideWidth(190);
                      setFontMultiplier(1.0);
                      setBgOpacity(0.85);
                    }}
                    className="w-full py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[10px] font-bold text-neutral-300 border border-white/5 cursor-pointer transition-all"
                  >
                    Сбросить настройки
                  </button>
                </div>
              </div>

              {/* Manual Selector Card */}
              {mode === "manual" && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-neutral-900/60 border border-white/10 rounded-2xl p-5 backdrop-blur-md flex flex-col gap-4"
                >
                  <h2 className="text-sm font-bold tracking-wider text-neutral-400 uppercase flex items-center gap-2">
                    <Settings size={16} className="text-amber-400" />
                    Параметры Турнира
                  </h2>

                  <div className="flex flex-col gap-3 text-xs">
                    
                    {/* Basho Year & Month */}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] uppercase font-bold text-neutral-500">Год</label>
                        <select
                          value={manualYear}
                          onChange={(e) => setManualYear(e.target.value)}
                          className="bg-neutral-950 border border-white/10 rounded-lg p-2 text-white outline-none focus:border-amber-500"
                        >
                          <option value="2026">2026 г.</option>
                          <option value="2025">2025 г.</option>
                          <option value="2024">2024 г.</option>
                        </select>
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] uppercase font-bold text-neutral-500">Месяц (Басё)</label>
                        <select
                          value={manualMonth}
                          onChange={(e) => setManualMonth(e.target.value)}
                          className="bg-neutral-950 border border-white/10 rounded-lg p-2 text-white outline-none focus:border-amber-500"
                        >
                          <option value="01">Январь (01)</option>
                          <option value="03">Март (03)</option>
                          <option value="05">Май (05)</option>
                          <option value="07">Июль (07)</option>
                          <option value="09">Сентябрь (09)</option>
                          <option value="11">Ноябрь (11)</option>
                        </select>
                      </div>
                    </div>

                    {/* Day & Division */}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] uppercase font-bold text-neutral-500">День (1-15)</label>
                        <select
                          value={manualDay}
                          onChange={(e) => setManualDay(parseInt(e.target.value, 10))}
                          className="bg-neutral-950 border border-white/10 rounded-lg p-2 text-white outline-none focus:border-amber-500"
                        >
                          {Array.from({ length: 15 }, (_, idx) => (
                            <option key={idx + 1} value={idx + 1}>День {idx + 1}</option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] uppercase font-bold text-neutral-500">Дивизион</label>
                        <select
                          value={manualDivision}
                          onChange={(e) => setManualDivision(e.target.value as Division)}
                          className="bg-neutral-950 border border-white/10 rounded-lg p-2 text-white outline-none focus:border-amber-500"
                        >
                          <option value="Makuuchi">Makuuchi (Высший)</option>
                          <option value="Juryo">Juryo (Второй)</option>
                          <option value="Makushita">Makushita</option>
                          <option value="Sandanme">Sandanme</option>
                          <option value="Jonidan">Jonidan</option>
                          <option value="Jonokuchi">Jonokuchi</option>
                        </select>
                      </div>
                    </div>

                    <button
                      onClick={handleApplyManual}
                      className="w-full mt-2 py-2 bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold rounded-xl transition-all shadow-lg active:scale-[0.98] cursor-pointer"
                    >
                      Применить
                    </button>
                  </div>
                </motion.div>
              )}

              {/* Tournament Meta Indicators */}
              <div className="bg-neutral-900/60 border border-white/10 rounded-2xl p-5 backdrop-blur-md flex flex-col gap-3 text-xs">
                <h3 className="font-bold tracking-wider text-neutral-400 uppercase flex items-center gap-1.5 text-[11px]">
                  <Calendar size={14} className="text-amber-400" />
                  Текущий турнир
                </h3>
                <div className="flex flex-col gap-2 bg-neutral-950/40 p-3 rounded-xl border border-white/5">
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Басё ID:</span>
                    <span className="font-mono font-bold text-amber-400">{bashoId}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Период:</span>
                    <span className="text-neutral-300 font-medium">{formatBashoId(bashoId)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">День турнира:</span>
                    <span className="font-bold text-neutral-200">{day} / 15</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Дивизион:</span>
                    <span className="font-semibold text-neutral-200">{division}</span>
                  </div>
                </div>
              </div>

            </div>

            {/* Column Right: Matches List in Selected Division */}
            <div className="lg:col-span-8 flex flex-col gap-6">
              
              {/* Main Error Alert */}
              {errorMsg && (
                <div className="bg-rose-950/40 border border-rose-500/20 text-rose-300 p-4 rounded-xl flex flex-col gap-1.5 text-xs">
                  <div className="font-bold flex items-center gap-1.5 text-rose-400">
                    <span>⚠️ Внимание</span>
                  </div>
                  <p>{errorMsg}</p>
                  <p className="text-[11px] text-rose-400/70 mt-1">
                    Попробуйте переключить в режим "Вручную" и выбрать более ранний турнир (например, Январь 2024 - 202401) для тестирования со стабильной базой данных.
                  </p>
                </div>
              )}

              {/* Matches List Grid */}
              <div className="bg-neutral-900/60 border border-white/10 rounded-2xl p-5 backdrop-blur-md flex flex-col gap-4">
                <div className="flex justify-between items-center">
                  <h2 className="text-sm font-bold tracking-wider text-neutral-400 uppercase flex items-center gap-2">
                    <Layers size={16} className="text-amber-400" />
                    Список поединков дивизиона ({matches.length})
                  </h2>
                  <span className="text-[11px] text-neutral-500">
                    Выбран: {activeMatch ? `Матч #${activeMatch.matchNo}` : "нет"}
                  </span>
                </div>

                {isLoadingMain ? (
                  <div className="flex flex-col items-center justify-center py-16 gap-3">
                    <RefreshCw className="animate-spin text-amber-500" size={28} />
                    <span className="text-xs text-neutral-400 font-medium animate-pulse">Загрузка расписания турнира...</span>
                  </div>
                ) : matches.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-neutral-500 border border-dashed border-white/10 rounded-xl">
                    <HelpCircle size={32} />
                    <span className="text-xs mt-2 font-medium">Нет поединков для вывода</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[300px] overflow-y-auto pr-1">
                    {matches.map((m) => {
                      const isActive = activeMatch?.id === m.id;
                      const isUnplayed = m.winnerId === 0;
                      return (
                        <button
                          key={m.id}
                          onClick={() => setActiveMatch(m)}
                          className={`p-3 rounded-xl border text-left flex items-center justify-between gap-4 transition-all duration-200 cursor-pointer ${
                            isActive 
                              ? "bg-amber-500/10 border-amber-500/40 shadow-inner" 
                              : "bg-neutral-950/60 border-white/5 hover:border-white/20"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className={`w-5 h-5 rounded flex items-center justify-center font-mono text-[10px] font-bold ${isActive ? "bg-amber-500 text-neutral-950" : "bg-neutral-800 text-neutral-400"}`}>
                              {m.matchNo}
                            </span>
                            <div className="flex flex-col gap-0.5">
                              <span className="text-xs font-bold text-neutral-100 flex items-center gap-1.5">
                                <span className={m.winnerId === m.eastId ? "text-amber-400" : ""}>{m.eastShikona}</span>
                                <span className="text-[10px] text-neutral-500 font-normal">vs</span>
                                <span className={m.winnerId === m.westId ? "text-amber-400" : ""}>{m.westShikona}</span>
                              </span>
                              <span className="text-[10px] text-neutral-500">
                                {m.eastRank.replace(" East", "")} / {m.westRank.replace(" West", "")}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {isUnplayed ? (
                              <span className="text-[9px] font-black tracking-wider uppercase px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                                LIVE
                              </span>
                            ) : (
                              <span className="text-[10px] text-neutral-400 flex flex-col items-end">
                                <span className="font-semibold text-neutral-300">Победа</span>
                                <span className="text-[9px] text-neutral-500 font-mono italic">{m.kimarite}</span>
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

            </div>

          </div>

          {/* Setup Preview Divider */}
          <div className="border-t border-white/10 pt-6 mt-4">
            <h2 className="text-sm font-bold tracking-wider text-neutral-400 uppercase flex items-center gap-2 mb-4">
              <Dribbble size={16} className="text-amber-400" />
              Предпросмотр оверлея на стриме
            </h2>
          </div>

        </div>
      )}

      {/* RENDER THE SUMO OVERLAY LOWER THIRD CARD */}
      <div className={obsMode ? "fixed bottom-0 left-0 right-0 z-40 bg-transparent mb-0 pb-0" : "relative w-full pb-12"}>
        
        {/* The Broadcast Board Wrap */}
        <div className={`w-full max-w-full ${obsMode ? "px-0" : "px-4 md:px-8"}`}>
          <AnimatePresence mode="wait">
            {!activeMatch ? (
              <div className="w-full h-32 flex items-center justify-center bg-black/60 backdrop-blur-md border border-white/10 rounded-2xl text-neutral-400 text-xs font-medium">
                Подождите... Поиск activeных поединков
              </div>
            ) : (
              <motion.div
                key={activeMatch.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                className={`relative overflow-visible w-full backdrop-blur-md border border-zinc-700/50 pt-1 px-1 md:pt-1.5 md:px-1.5 pb-0 shadow-2xl grid grid-cols-12 gap-x-2.5 gap-y-0 items-end ${
                  obsMode ? "rounded-t-2xl rounded-b-none border-b-0 border-x-0 mb-0 pb-0" : "rounded-2xl pb-0"
                }`}
                style={{ backgroundColor: `rgba(0, 0, 0, ${bgOpacity})` }}
              >
                
                {/* HEADER INFO (DAY / DIVISION) */}
                <div className="absolute -top-5 left-1/2 -translate-x-1/2 z-20">
                  <div className="bg-zinc-800 text-white px-4 py-1 font-bold text-xs uppercase tracking-widest rounded-t-lg border-t border-x border-zinc-700/50 shadow-md whitespace-nowrap leading-none">
                    {formatBashoId(bashoId)} • Day {day} — {division}
                  </div>
                </div>

                {/* Left Area: East Rikihi Stats Panel */}
                <div id="overlay-east-rikishi" className="col-span-4 flex flex-col justify-end text-left leading-none">
                  <div className="mb-0.5">
                    <div className="mb-1 leading-none">
                      {renderRikishiFlag(eastProfile?.shusshin)}
                    </div>
                    <h1 className="text-4xl md:text-5xl lg:text-6xl font-black tracking-tighter uppercase leading-none text-white">
                      {eastProfile ? eastProfile.shikonaEn : activeMatch.eastShikona}
                    </h1>
                    <p className="text-xl font-serif text-amber-400/90 leading-none mt-0">
                      {eastProfile ? eastProfile.shikonaJp : "..."}
                    </p>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-zinc-300 uppercase text-xs md:text-sm font-bold tracking-widest border-b border-zinc-850 pb-0.5 mb-0.5 block leading-none">
                      {activeMatch.eastRank}
                    </span>
                    {eastBanzuke ? (
                      <div className="flex items-baseline gap-1.5 leading-none">
                        <span className="text-3xl md:text-4xl font-mono font-black leading-none">
                          <span className="text-emerald-400">{eastBanzuke.wins}</span>
                          <span className="text-zinc-500 mx-0.5">-</span>
                          <span className="text-rose-400">{eastBanzuke.losses}</span>
                        </span>
                        <span className="text-[10px] md:text-xs text-zinc-500 uppercase font-bold tracking-widest leading-none">
                          Current Record {eastBanzuke.absences > 0 && `(${eastBanzuke.absences} abs)`}
                        </span>
                      </div>
                    ) : (
                      <span className="text-sm text-zinc-500 italic leading-none">загрузка...</span>
                    )}
                  </div>
                </div>

                {/* Center Area: Match head-to-head history & Physical statistics comparison */}
                <div className="col-span-4 flex flex-col justify-between px-4 border-x border-zinc-800 pb-7">
                  
                  {/* Top: H2H Timeline & Arrows */}
                  <div className="flex flex-col items-center mb-1 w-full">
                    <span className="text-xs uppercase tracking-widest text-zinc-400 mb-0.5 font-bold">
                      Head-to-Head History {h2hMatches.length > 0 ? `(${eastH2hWins} - ${westH2hWins})` : ""}
                    </span>
                    <div className="flex items-center gap-1 w-full justify-center">
                      <div className="flex items-center bg-zinc-900/95 px-2.5 py-1 rounded-full border border-zinc-800 max-w-full overflow-x-auto no-scrollbar">
                        {isLoadingDetails ? (
                          <span className="text-[10px] text-zinc-500 animate-pulse px-2 py-0.5">Загрузка встреч...</span>
                        ) : h2hMatches.length === 0 ? (
                          <span className="text-[10px] text-zinc-500 italic px-2 py-0.5">Первая очная встреча</span>
                        ) : (
                          <div className="flex items-center gap-2 py-0.5">
                            {h2hMatches.map((match, idx) => {
                              const isEastWinner = match.winnerId === activeMatch.eastId;
                              return (
                                <div
                                  key={idx}
                                  className={`w-9 h-9 rounded-full bg-zinc-800/40 border border-zinc-700/30 flex items-center justify-center text-xl font-black shadow-sm transition-transform hover:scale-115 cursor-help relative group ${
                                    isEastWinner 
                                      ? "text-emerald-400" 
                                      : "text-rose-400"
                                  }`}
                                >
                                  {isEastWinner ? "←" : "→"}
                                  
                                  {/* Professional Custom Tooltip */}
                                  <span className="absolute bottom-10 left-1/2 -translate-x-1/2 scale-0 group-hover:scale-100 transition-all duration-150 bg-neutral-900 border border-zinc-700 px-2.5 py-1 rounded text-[10px] font-mono whitespace-nowrap text-white z-50 pointer-events-none shadow-lg">
                                    {formatBashoId(match.bashoId)} (День {match.day}) • {match.kimarite}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Middle & Bottom: Rikihi Comparison Grid */}
                  {(() => {
                    const renderCompareRow = (label: string, eastValue: ReactNode, westValue: ReactNode) => (
                      <CompareRow 
                        label={label}
                        eastValue={eastValue}
                        westValue={westValue}
                        sideWidth={compareSideWidth}
                        fontMultiplier={fontMultiplier}
                      />
                    );
                    return (
                      <div className="flex flex-col gap-0">
                        {/* Weight */}
                        {renderCompareRow(
                          "Weight",
                          eastProfile ? renderStatWithChange(eastProfile.weight, eastProfile.measurementHistory, "kg", true, true) : "-",
                          westProfile ? renderStatWithChange(westProfile.weight, westProfile.measurementHistory, "kg", true, false) : "-"
                        )}

                        {/* Height */}
                        {renderCompareRow(
                          "Height",
                          eastProfile ? renderStatWithChange(eastProfile.height, eastProfile.measurementHistory, "cm", false, true) : "-",
                          westProfile ? renderStatWithChange(westProfile.height, westProfile.measurementHistory, "cm", false, false) : "-"
                        )}

                        {/* Age */}
                        {renderCompareRow(
                          "Age",
                          eastProfile ? <span className="font-extrabold leading-none">{calculateAge(eastProfile.birthDate)}</span> : "-",
                          westProfile ? <span className="font-extrabold leading-none">{calculateAge(westProfile.birthDate)}</span> : "-"
                        )}

                        {/* Highest Rank */}
                        {renderCompareRow(
                          "Highest Rank",
                          <span className="font-extrabold leading-none">
                            {eastRanks.highest !== "-" && eastRanks.highest === eastRanks.current ? (
                              <span>
                                {eastRanks.highest} <span className="text-[11px] font-black text-emerald-400 uppercase tracking-tight ml-1 block md:inline">(Current)</span>
                              </span>
                            ) : (
                              eastRanks.highest
                            )}
                          </span>,
                          <span className="font-extrabold leading-none">
                            {westRanks.highest !== "-" && westRanks.highest === westRanks.current ? (
                              <span>
                                {westRanks.highest} <span className="text-[11px] font-black text-emerald-400 uppercase tracking-tight ml-1 block md:inline">(Current)</span>
                              </span>
                            ) : (
                              westRanks.highest
                            )}
                          </span>
                        )}

                        {/* Heya (Stable/Club) where they train */}
                        {renderCompareRow(
                          "Heya",
                          eastProfile ? <span className="font-extrabold leading-none">{eastProfile.heya}</span> : "-",
                          westProfile ? <span className="font-extrabold leading-none">{westProfile.heya}</span> : "-"
                        )}

                        {/* Debut Date */}
                        {renderCompareRow(
                          "Debut",
                          eastProfile ? <span className="font-extrabold leading-none">{formatDebut(eastProfile.debut)}</span> : "-",
                          westProfile ? <span className="font-extrabold leading-none">{formatDebut(westProfile.debut)}</span> : "-"
                        )}
                      </div>
                    );
                  })()}

                </div>

                {/* Right Area: West Rikihi Stats Panel */}
                <div id="overlay-west-rikishi" className="col-span-4 flex flex-col justify-end text-right leading-none">
                  <div className="mb-0.5">
                    <div className="mb-1 leading-none">
                      {renderRikishiFlag(westProfile?.shusshin)}
                    </div>
                    <h1 className="text-4xl md:text-5xl lg:text-6xl font-black tracking-tighter uppercase leading-none text-white">
                      {westProfile ? westProfile.shikonaEn : activeMatch.westShikona}
                    </h1>
                    <p className="text-xl font-serif text-amber-400/90 leading-none mt-0">
                      {westProfile ? westProfile.shikonaJp : "..."}
                    </p>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-zinc-300 uppercase text-xs md:text-sm font-bold tracking-widest border-b border-zinc-850 pb-0.5 mb-0.5 block leading-none">
                      {activeMatch.westRank}
                    </span>
                    {westBanzuke ? (
                      <div className="flex items-baseline justify-end gap-1.5 leading-none">
                        <span className="text-[10px] md:text-xs text-zinc-500 uppercase font-bold tracking-widest leading-none">
                          Current Record {westBanzuke.absences > 0 && `(${westBanzuke.absences} abs)`}
                        </span>
                        <span className="text-3xl md:text-4xl font-mono font-black leading-none">
                          <span className="text-emerald-400">{westBanzuke.wins}</span>
                          <span className="text-zinc-500 mx-0.5">-</span>
                          <span className="text-rose-400">{westBanzuke.losses}</span>
                        </span>
                      </div>
                    ) : (
                      <span className="text-sm text-zinc-500 italic leading-none">загрузка...</span>
                    )}
                  </div>
                </div>

                {/* Bottom 3-match strip (Integrated directly into card background) */}
                {(() => {
                  const activeIndex = matches.findIndex(m => m.id === activeMatch.id);
                  if (activeIndex === -1) return null;
                  
                  const prev = activeIndex > 0 ? matches[activeIndex - 1] : null;
                  const curr = activeMatch;
                  const next = activeIndex < matches.length - 1 ? matches[activeIndex + 1] : null;
                  
                  return (
                    <div className="absolute bottom-0 left-0 right-0 border-t border-zinc-800/80 pt-0.5 pb-0 px-3 z-30 select-none">
                      <div className="grid grid-cols-3 items-center w-full text-[9px] md:text-[11px] font-mono tracking-wide">
                        {/* Previous Match (aligned to right, adjacent to center) */}
                        <div className="text-right pr-4 truncate text-500 hover:text-400 transition-colors text-white">
                          {prev ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="truncate max-w-[120px] md:max-w-none">{prev.eastShikona} {getRankAbbreviation(prev.eastRank)} vs {getRankAbbreviation(prev.westRank)} {prev.westShikona}</span>
                              <span className="text-600 font-bold text-white">&lt;</span>
                            </span>
                          ) : null}
                        </div>

                        {/* Current Match (centered) */}
                        <div className="text-center px-1 flex justify-center">
                          <span className="text-amber-500 font-extrabold bg-amber-500/10 border border-amber-500/20 px-2.5 py-0.5 rounded text-[10px] md:text-xs">
                            {curr.eastShikona} {getRankAbbreviation(curr.eastRank)} vs {getRankAbbreviation(curr.westRank)} {curr.westShikona}
                          </span>
                        </div>

                        {/* Next Match (aligned to left, adjacent to center) */}
                        <div className="text-left pl-4 truncate text-500 hover:text-400 transition-colors text-white">
                          {next ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="text-600 font-bold text-white">&gt;</span>
                              <span className="truncate max-w-[120px] md:max-w-none">{next.eastShikona} {getRankAbbreviation(next.eastRank)} vs {getRankAbbreviation(next.westRank)} {next.westShikona}</span>
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })()}

              </motion.div>
            )}
          </AnimatePresence>
        </div>

      </div>

    </div>
  );
}

// Compact row helper for comparison table
interface CompareRowProps {
  label: string;
  eastValue: ReactNode;
  westValue: ReactNode;
  sideWidth: number;
  fontMultiplier: number;
}

const CompareRow = ({ label, eastValue, westValue, sideWidth, fontMultiplier }: CompareRowProps) => (
  <div className="flex justify-between items-center py-0.5 border-b border-zinc-800/20 last:border-0 leading-none">
    <div className="text-right text-white font-extrabold leading-none flex items-center justify-end h-full"
         style={{ width: `${sideWidth}px`, fontSize: `${fontMultiplier * 1.35}rem` }}>
      <div className="leading-[1.1] text-right w-full">{eastValue}</div>
    </div>
    <div className="uppercase text-zinc-400 font-black tracking-widest text-center px-1 flex-1 leading-[1.1] select-none flex items-center justify-center h-full"
         style={{ fontSize: `${fontMultiplier * 0.75}rem` }}>
      {label}
    </div>
    <div className="text-left text-white font-extrabold leading-none flex items-center justify-start h-full"
         style={{ width: `${sideWidth}px`, fontSize: `${fontMultiplier * 1.35}rem` }}>
      <div className="leading-[1.1] text-left w-full">{westValue}</div>
    </div>
  </div>
);
