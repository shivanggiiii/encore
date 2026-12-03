// Date helpers. "Today" is calculated in the app's own timezone (default India),
// not UTC, so an event happening today is not treated as "past" in the early morning.
// Change the timezone with APP_TIMEZONE in server/.env (any IANA name, e.g. Asia/Kolkata).

function todayStr(offsetDays = 0) {
  const tz = process.env.APP_TIMEZONE || 'Asia/Kolkata';
  const d = new Date(Date.now() + offsetDays * 86400000);
  // the "en-CA" locale formats dates as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

module.exports = { todayStr };
