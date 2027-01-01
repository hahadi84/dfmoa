/** @param {string} departure Scheduled departure, on the local airport clock. */
export function gimhaeTimes(departure) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(departure)) return null;
  const [hours, minutes] = departure.split(":").map(Number);
  const total = hours * 60 + minutes;
  /** @param {number} lead */
  function before(lead) {
    const minute = total - lead;
    const normalized = (minute + 1440) % 1440;
    const clock = [Math.floor(normalized / 60), normalized % 60].map(n => String(n).padStart(2, "0")).join(":");
    return { clock, previous: minute < 0 };
  }
  const start = before(120), end = before(60);
  // Lotte's indicative opening hours don't establish Shilla's availability.
  const checkLotte = end.previous || total - 60 <= 360 || total - 60 >= 1320;
  return { start, end, checkLotte, early: total < 480 };
}
