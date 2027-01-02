export function normalizeSchedule(input: string) {
  const text = input.trim().toLowerCase();
  if (/^(\S+\s+){4}\S+$/.test(input.trim()) || input.trim().toUpperCase().startsWith("FREQ=") || input.trim().toUpperCase().startsWith("ONCE:")) return input.trim();
  const time = text.match(/(\d{1,2})(?::(\d{2}))?/);
  const hour = time ? Math.min(23, Number(time[1])) : 8;
  const minute = time && time[2] ? Math.min(59, Number(time[2])) : 0;
  if (text.includes("будн") || text.includes("weekday")) return `${minute} ${hour} * * 1-5`;
  if (text.includes("час") || text.includes("hour")) {
    const every = text.match(/(\d+)/);
    return `0 */${Math.max(1, Number(every?.[1] ?? 1))} * * *`;
  }
  if (text.includes("недел") || text.includes("weekly")) return `${minute} ${hour} * * 1`;
  return `${minute} ${hour} * * *`;
}
