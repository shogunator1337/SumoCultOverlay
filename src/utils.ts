export function getSecondSunday(year: number, month: number): Date {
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

export function getCurrentBashoAndDay(now: Date = new Date()): { bashoId: string; day: number; isLive: boolean } {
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
  // Default fallback (e.g. July 2026 Basho)
  return { bashoId: "202607", day: 3, isLive: false };
}

export function formatBashoId(bashoId: string): string {
  if (!bashoId || bashoId.length !== 6) return bashoId || "";
  const year = bashoId.substring(0, 4);
  const monthNum = parseInt(bashoId.substring(4, 6), 10);
  const monthsRu = [
    "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
    "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"
  ];
  return `${monthsRu[monthNum - 1] || ""} ${year}`;
}

export function formatDebut(debut: string): string {
  if (!debut || debut.length !== 6) return debut || "-";
  const year = debut.substring(0, 4);
  const monthNum = parseInt(debut.substring(4, 6), 10);
  const monthsEn = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  return `${monthsEn[monthNum - 1] || ""} ${year}`;
}

export function calculateAge(birthDateStr: string, refDate: Date = new Date()): number {
  if (!birthDateStr) return 0;
  const birthDate = new Date(birthDateStr);
  let age = refDate.getFullYear() - birthDate.getFullYear();
  const m = refDate.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && refDate.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
}

export function getCountryCode(shusshin?: string): string {
  if (!shusshin) return "jp";
  const lower = shusshin.toLowerCase();
  
  if (lower.includes("inner mongolia")) {
    return "cn";
  }
  
  const countryMappings = [
    { keys: ["mongolia"], code: "mn" },
    { keys: ["georgia"], code: "ge" },
    { keys: ["russia", "tuva"], code: "ru" },
    { keys: ["ukraine"], code: "ua" },
    { keys: ["bulgaria"], code: "bg" },
    { keys: ["hungary"], code: "hu" },
    { keys: ["china"], code: "cn" },
    { keys: ["kazakhstan"], code: "kz" },
    { keys: ["estonia"], code: "ee" },
    { keys: ["brazil"], code: "br" },
    { keys: ["usa", "united states", "hawaii"], code: "us" },
    { keys: ["egypt"], code: "eg" }
  ];

  let lastIndex = -1;
  let selectedCode = "jp";

  for (const mapping of countryMappings) {
    for (const key of mapping.keys) {
      const idx = lower.lastIndexOf(key);
      if (idx !== -1 && idx > lastIndex) {
        lastIndex = idx;
        selectedCode = mapping.code;
      }
    }
  }

  return selectedCode;
}

export function getFlagEmoji(shusshin?: string): string {
  if (!shusshin) return "🇯🇵";
  const lower = shusshin.toLowerCase();
  
  if (lower.includes("inner mongolia")) {
    return "🇨🇳";
  }
  
  const countryMappings = [
    { keys: ["mongolia"], flag: "🇲🇳" },
    { keys: ["georgia"], flag: "🇬🇪" },
    { keys: ["russia", "tuva"], flag: "🇷🇺" },
    { keys: ["ukraine"], flag: "🇺🇦" },
    { keys: ["bulgaria"], flag: "🇧🇬" },
    { keys: ["hungary"], flag: "🇭🇺" },
    { keys: ["china"], flag: "🇨🇳" },
    { keys: ["kazakhstan"], flag: "🇰🇿" },
    { keys: ["estonia"], flag: "🇪🇪" },
    { keys: ["brazil"], flag: "🇧🇷" },
    { keys: ["usa", "united states", "hawaii"], flag: "🇺🇸" },
    { keys: ["egypt"], flag: "🇪🇬" }
  ];

  let lastIndex = -1;
  let selectedFlag = "🇯🇵";

  for (const mapping of countryMappings) {
    for (const key of mapping.keys) {
      const idx = lower.lastIndexOf(key);
      if (idx !== -1 && idx > lastIndex) {
        lastIndex = idx;
        selectedFlag = mapping.flag;
      }
    }
  }

  return selectedFlag;
}

export function getRankWeight(rank: string): number {
  if (!rank) return 0;
  const clean = rank.trim().toUpperCase();
  
  let base = 0;
  let remaining = clean;
  
  if (clean.startsWith("YOKOZUNA") || (clean.startsWith("Y") && !clean.startsWith("YOKOZUNA") && !/^[A-Z]{2,}/.test(clean))) {
    base = 100000;
    remaining = clean.startsWith("YOKOZUNA") ? clean.slice(8) : clean.slice(1);
  } else if (clean.startsWith("OZEKI") || clean.startsWith("O")) {
    base = 90000;
    remaining = clean.startsWith("OZEKI") ? clean.slice(5) : clean.slice(1);
  } else if (clean.startsWith("SEKIWAKE") || (clean.startsWith("S") && !clean.startsWith("SD") && !clean.startsWith("SAN"))) {
    base = 80000;
    remaining = clean.startsWith("SEKIWAKE") ? clean.slice(8) : clean.slice(1);
  } else if (clean.startsWith("KOMUSUBI") || clean.startsWith("K")) {
    base = 70000;
    remaining = clean.startsWith("KOMUSUBI") ? clean.slice(8) : clean.slice(1);
  } else if (clean.startsWith("MAEGASHIRA") || (clean.startsWith("M") && !clean.startsWith("MS") && !clean.startsWith("MAK") && !clean.startsWith("MAE"))) {
    base = 60000;
    remaining = clean.startsWith("MAEGASHIRA") ? clean.slice(10) : clean.slice(1);
  } else if (clean.startsWith("JURYO") || (clean.startsWith("J") && !clean.startsWith("JD") && !clean.startsWith("JK") && !clean.startsWith("JON"))) {
    base = 50000;
    remaining = clean.startsWith("JURYO") ? clean.slice(5) : clean.slice(1);
  } else if (clean.startsWith("MAKUSHITA") || clean.startsWith("MS")) {
    base = 40000;
    remaining = clean.startsWith("MAKUSHITA") ? clean.slice(9) : clean.slice(2);
  } else if (clean.startsWith("SANDANME") || clean.startsWith("SD")) {
    base = 30000;
    remaining = clean.startsWith("SANDANME") ? clean.slice(8) : clean.slice(2);
  } else if (clean.startsWith("JONIDAN") || clean.startsWith("JD")) {
    base = 20000;
    remaining = clean.startsWith("JONIDAN") ? clean.slice(7) : clean.slice(2);
  } else if (clean.startsWith("JONOKUCHI") || clean.startsWith("JK") || (clean.startsWith("JO") && !clean.startsWith("JONIDAN"))) {
    base = 10000;
    remaining = clean.startsWith("JONOKUCHI") ? clean.slice(9) : (clean.startsWith("JK") ? clean.slice(2) : clean.slice(2));
  } else if (clean.startsWith("MAE-ZUMO")) {
    base = 200;
    remaining = clean.slice(8);
  } else if (clean.startsWith("BANZUKE-GAI")) {
    base = 100;
    remaining = clean.slice(11);
  } else {
    base = 0;
  }
  
  const match = remaining.trim().match(/^(\d+)?\s*([EW])?/i);
  let rankNumber = 1;
  let isEast = true;
  
  if (match) {
    if (match[1]) {
      rankNumber = parseInt(match[1], 10);
    }
    if (match[2]) {
      isEast = match[2].toUpperCase() === "E";
    }
  }
  
  return base - (rankNumber * 10) + (isEast ? 1 : 0);
}

