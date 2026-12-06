const beijingOffsetMs = 8 * 60 * 60 * 1000;

export function beijingYearRange(firstYear, lastYear = firstYear) {
  return {
    startTime: (Date.UTC(firstYear, 0, 1) - beijingOffsetMs) / 1000,
    endTime: (Date.UTC(lastYear + 1, 0, 1) - beijingOffsetMs) / 1000 - 1,
  };
}

export function beijingDate(timestamp) {
  return new Date(timestamp * 1000 + beijingOffsetMs).toISOString().slice(0, 10);
}

export function oneYearAgoInBeijing(now = Date.now()) {
  const date = new Date(now + beijingOffsetMs);
  const month = date.getUTCMonth();
  date.setUTCFullYear(date.getUTCFullYear() - 1);
  if (date.getUTCMonth() !== month) date.setUTCDate(0);
  return Math.floor((date.getTime() - beijingOffsetMs) / 1000);
}
