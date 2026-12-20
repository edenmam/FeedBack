// "2026-12-03", "2026-12-09" -> 7 (both days count)
function daysBetween(from, to) {
  return Math.round((new Date(to + "T00:00:00Z") - new Date(from + "T00:00:00Z")) / 86400000) + 1;
}

module.exports = { daysBetween };
