/** Readable competition date range for list cards (Mexico City calendar dates). */
export function formatCompetitionDateLabel(startDate: string, endDate: string) {
  const format = new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "America/Mexico_City",
  });
  const start = format.format(new Date(`${startDate}T12:00:00`));
  if (startDate === endDate) return start;
  const end = format.format(new Date(`${endDate}T12:00:00`));
  return `${start} – ${end}`;
}
