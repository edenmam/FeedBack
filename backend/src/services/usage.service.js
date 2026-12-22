// Counts the AI requests of each day (UTC), per parent and in total, so one account or a bug cannot run up the bill.
// shortcut: kept in memory, so a restart (or Render's free plan going to sleep) starts from 0. For a hard limit on
// money, set a budget on the OpenAI side, or keep the counts in Supabase.
function createUsage({ perParent, total }, today = () => new Date().toISOString().slice(0, 10)) {
  let day = null;
  let all = 0;
  let byParent = new Map();

  return {
    // Counts one request -> true, or false (not counted) when this parent or everyone together reached the limit
    take(parentId) {
      if (day !== today()) {
        day = today();
        all = 0;
        byParent = new Map();
      }
      const used = byParent.get(parentId) ?? 0;
      if (used >= perParent || all >= total) return false;
      byParent.set(parentId, used + 1);
      all += 1;
      return true;
    },
  };
}

module.exports = { createUsage };
