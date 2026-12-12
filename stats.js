// 統計の集計(画面・Excelには依存しない)。入力のデータから、シート単位の表(columns + rows)を作る
// 日付はすべて 'YYYY-MM-DD'(日本時間のその日)。週は月曜はじまり

export const CARDIO = '有酸素';
export const GRIP = '握力';
export const STRENGTH_PARTS_DEFAULT = ['胸', '背中', '肩', '腕', '脚'];
export const PHASE_LABELS = { bulk: '増量期', cut: '減量期', maintain: '維持期' };
export const CAT_LABELS = { max: 'MAX挑戦', heavy: '高重量', medium: '中重量' };
export const WEEKDAYS = ['月', '火', '水', '木', '金', '土', '日'];
export const BIG3_NAMES = ['スクワット', 'ベンチプレス', 'デッドリフト'];
const DAY = 86400000;

/* ---------- 日付 ---------- */
export const toMsUtc = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const fromMsUtc = (ms) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (s, n) => fromMsUtc(toMsUtc(s) + n * DAY);
export const diffDays = (a, b) => Math.round((toMsUtc(a) - toMsUtc(b)) / DAY);
export const weekStart = (s) => { const ms = toMsUtc(s); const dow = (new Date(ms).getUTCDay() + 6) % 7; return fromMsUtc(ms - dow * DAY); };
export const weekdayIdx = (s) => (new Date(toMsUtc(s)).getUTCDay() + 6) % 7;
export const monthOf = (s) => s.slice(0, 7);
export function todayJst(now = Date.now()) { return new Date(now + 9 * 3600000).toISOString().slice(0, 10); }

/* ---------- 小さな計算 ---------- */
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
export const e1rm = (w, r) => { w = num(w); r = num(r); if (!w || r <= 0) return 0; return r === 1 ? w : w * (1 + r / 30); };
const round = (v, d = 1) => (v === null || v === undefined || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d);
const sum = (a) => a.reduce((x, y) => x + y, 0);
const mean = (a) => (a.length ? sum(a) / a.length : null);
export function pearson(xs, ys) {
  const n = xs.length;
  if (n < 3) return null;
  const mx = mean(xs), my = mean(ys);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
}
const isCardioLog = (l) => l.bodyPart === CARDIO && ((Array.isArray(l.cardioSegments) && l.cardioSegments.length > 0) || num(l.cardioMinutes) > 0 || num(l.cardioTotalKm) > 0);
const isGripLog = (l) => l.bodyPart === GRIP && (Number.isFinite(l.gripRight) || Number.isFinite(l.gripLeft));
const logCat = (l) => (l && l.category) || (l && l.sets && l.sets[0] && l.sets[0].category) || 'medium';
function cardioOf(l) {
  const seg = l.cardioSegments || [];
  const segKm = sum(seg.map((c) => num(c.distanceM))) / 1000;
  const segMin = sum(seg.map((c) => (num(c.speedKmh) > 0 ? num(c.distanceM) / 1000 / num(c.speedKmh) * 60 : 0)));
  const km = num(l.cardioTotalKm) > 0 ? num(l.cardioTotalKm) : segKm;
  const min = num(l.cardioMinutes) > 0 ? num(l.cardioMinutes) : segMin;
  const maxSpeed = Math.max(0, ...seg.map((c) => num(c.speedKmh)), km > 0 && min > 0 ? km / (min / 60) : 0);
  return { km, min, maxSpeed };
}
const paceOf = (kmh) => { if (!kmh || kmh <= 0) return ''; const mpk = 60 / kmh; const m = Math.floor(mpk); const s = Math.round((mpk - m) * 60); return `${m}:${String(s).padStart(2, '0')}`; };

/* ---------- メイン ---------- */
// input: { workoutLogs, weightEntries, trainingDurations{date:sec}, trainingSessions[{date,start,end,seconds}], big3Entries, exercises, phasePeriods }
// opts: { from, to (YYYY-MM-DD|null), today }
export function buildStats(input, opts = {}) {
  const today = opts.today || todayJst();
  const phaseOf = (d) => { const p = (input.phasePeriods || []).find((x) => x.startDate <= d && (!x.endDate || x.endDate >= d)); return p ? (PHASE_LABELS[p.phase] || p.phase) : ''; };
  const inRange = (d) => !!d && (!opts.from || d >= opts.from) && (!opts.to || d <= opts.to);

  const allLogs = (input.workoutLogs || []).filter((l) => l && l.date && inRange(l.date));
  const weights = (input.weightEntries || []).filter((w) => w && w.date && Number.isFinite(Number(w.weight)) && inRange(w.date)).sort((a, b) => a.date.localeCompare(b.date));
  const durations = Object.entries(input.trainingDurations || {}).filter(([d]) => inRange(d)).map(([d, s]) => [d, num(s)]);
  const sessions = (input.trainingSessions || []).filter((s) => s && s.date && inRange(s.date));
  const big3 = (input.big3Entries || []).filter((e) => e && e.date && inRange(e.date)).sort((a, b) => a.date.localeCompare(b.date));
  const exMap = new Map((input.exercises || []).map((e) => [e.name, e]));

  // 期間(実際にデータがある範囲)
  const dates = [...allLogs.map((l) => l.date), ...weights.map((w) => w.date), ...durations.map(([d]) => d)];
  const first = opts.from && dates.length ? (opts.from > dates.reduce((a, b) => (a < b ? a : b)) ? opts.from : dates.reduce((a, b) => (a < b ? a : b))) : (dates.length ? dates.reduce((a, b) => (a < b ? a : b)) : (opts.from || today));
  const last = opts.to && opts.to < today ? opts.to : today;
  const nWeeks = Math.max(1, Math.round(diffDays(weekStart(last), weekStart(first)) / 7) + 1);

  /* --- 記録を、1件ごとに計算 --- */
  const strength = [], cardio = [], grip = [];
  allLogs.forEach((l) => {
    if (isCardioLog(l)) { const c = cardioOf(l); cardio.push({ date: l.date, exercise: l.exerciseName || '', km: c.km, min: c.min, maxSpeed: c.maxSpeed }); return; }
    if (isGripLog(l)) { grip.push({ date: l.date, exercise: l.exerciseName || '', right: Number.isFinite(l.gripRight) ? l.gripRight : null, left: Number.isFinite(l.gripLeft) ? l.gripLeft : null }); return; }
    const sets = (l.sets || []).map((s) => ({ w: num(s.weight), r: num(s.reps), drop: !!s.drop })).filter((s) => s.r > 0);
    if (!sets.length) return;
    const top = sets.reduce((a, b) => (b.w > a.w || (b.w === a.w && b.r > a.r) ? b : a));
    strength.push({
      date: l.date, exercise: l.exerciseName || '', bodyPart: l.bodyPart || '', category: logCat(l), memo: l.memo || '',
      sets, setCount: sets.length, reps: sum(sets.map((s) => s.r)),
      volume: sum(sets.map((s) => s.w * s.r)), volumeNoDrop: sum(sets.filter((s) => !s.drop).map((s) => s.w * s.r)),
      topWeight: top.w, topReps: top.r, e1rm: Math.max(...sets.map((s) => e1rm(s.w, s.r))),
    });
  });
  strength.sort((a, b) => a.date.localeCompare(b.date));

  /* --- 週・月 --- */
  const durByDate = Object.fromEntries(durations);
  const weekly = [];
  for (let i = 0; i < nWeeks; i++) {
    const ws = addDays(weekStart(first), i * 7), we = addDays(ws, 6);
    const inW = (d) => d >= ws && d <= we;
    const ls = strength.filter((l) => inW(l.date)), cs = cardio.filter((c) => inW(c.date));
    const days = new Set([...ls.map((l) => l.date), ...cs.map((c) => c.date), ...durations.filter(([d, s]) => inW(d) && s > 0).map(([d]) => d)]);
    const sec = sum(durations.filter(([d]) => inW(d)).map(([, s]) => s));
    const timedDays = durations.filter(([d, s]) => inW(d) && s > 0).length;
    const bw = weights.filter((w) => inW(w.date)).map((w) => Number(w.weight));
    weekly.push({
      weekStart: ws, weekEnd: we, phase: phaseOf(ws), trainingDays: days.size, workouts: ls.length, sets: sum(ls.map((l) => l.setCount)), reps: sum(ls.map((l) => l.reps)),
      volume: sum(ls.map((l) => l.volume)), trainingMin: round(sec / 60, 0), avgSessionMin: timedDays ? round(sec / 60 / timedDays, 0) : null,
      cardioKm: round(sum(cs.map((c) => c.km)), 2), cardioMin: round(sum(cs.map((c) => c.min)), 0), bwAvg: round(mean(bw), 2),
    });
  }
  const months = [...new Set([...weekly.map((w) => monthOf(w.weekStart)), monthOf(first), monthOf(last)])].sort();
  const monthly = months.map((m) => {
    const ls = strength.filter((l) => monthOf(l.date) === m), cs = cardio.filter((c) => monthOf(c.date) === m);
    const dset = new Set([...ls.map((l) => l.date), ...cs.map((c) => c.date), ...durations.filter(([d, s]) => monthOf(d) === m && s > 0).map(([d]) => d)]);
    const sec = sum(durations.filter(([d]) => monthOf(d) === m).map(([, s]) => s));
    const timedDays = durations.filter(([d, s]) => monthOf(d) === m && s > 0).length;
    const bw = weights.filter((w) => monthOf(w.date) === m);
    // その月に含まれる日数(最初・最後の月は途中まで)
    const mStart = m + '-01' > first ? m + '-01' : first;
    const endOfM = fromMsUtc(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0));
    const mEnd = endOfM < last ? endOfM : last;
    const spanWeeks = Math.max(1, (diffDays(mEnd, mStart) + 1) / 7);
    return {
      month: m, trainingDays: dset.size, weeklyAvgDays: round(dset.size / spanWeeks, 2), workouts: ls.length, sets: sum(ls.map((l) => l.setCount)), volume: sum(ls.map((l) => l.volume)),
      trainingMin: round(sec / 60, 0), avgSessionMin: timedDays ? round(sec / 60 / timedDays, 0) : null, cardioKm: round(sum(cs.map((c) => c.km)), 2),
      bwStart: bw.length ? Number(bw[0].weight) : null, bwEnd: bw.length ? Number(bw[bw.length - 1].weight) : null, bwAvg: round(mean(bw.map((w) => Number(w.weight))), 2),
      bwChange: bw.length > 1 ? round(Number(bw[bw.length - 1].weight) - Number(bw[0].weight), 2) : null,
    };
  });

  /* --- 部位別 --- */
  const parts = [...new Set(strength.map((l) => l.bodyPart).filter(Boolean))];
  const partOrder = [...STRENGTH_PARTS_DEFAULT.filter((p) => parts.includes(p)), ...parts.filter((p) => !STRENGTH_PARTS_DEFAULT.includes(p))];
  const partWeeklySets = weekly.map((w) => { const row = { weekStart: w.weekStart }; partOrder.forEach((p) => { row[p] = sum(strength.filter((l) => l.bodyPart === p && l.date >= w.weekStart && l.date <= w.weekEnd).map((l) => l.setCount)); }); return row; });
  const partWeeklyVol = weekly.map((w) => { const row = { weekStart: w.weekStart }; partOrder.forEach((p) => { row[p] = sum(strength.filter((l) => l.bodyPart === p && l.date >= w.weekStart && l.date <= w.weekEnd).map((l) => l.volume)); }); return row; });
  const totalVol = sum(strength.map((l) => l.volume)) || 1;
  const d28 = addDays(last, -27);
  const partSummary = partOrder.map((p) => {
    const ls = strength.filter((l) => l.bodyPart === p);
    const ds = [...new Set(ls.map((l) => l.date))].sort();
    const gaps = ds.slice(1).map((d, i) => diffDays(d, ds[i]));
    const l4 = sum(ls.filter((l) => l.date >= d28).map((l) => l.setCount));
    const l4avg = l4 / 4;
    let eval1 = '';
    if (l4 === 0) eval1 = '直近4週は記録なし';
    else if (l4avg < 6) eval1 = '少なめ(筋肥大には不足の可能性)';
    else if (l4avg < 10) eval1 = 'やや少なめ';
    else if (l4avg <= 20) eval1 = '目安の範囲内(週10〜20セット)';
    else eval1 = '多め(回復に注意)';
    const freq = ds.length / nWeeks;
    return {
      bodyPart: p, trainingDays: ds.length, sets: sum(ls.map((l) => l.setCount)), volume: sum(ls.map((l) => l.volume)), volumeShare: round(sum(ls.map((l) => l.volume)) / totalVol * 100, 1),
      setsPerWeekAll: round(sum(ls.map((l) => l.setCount)) / nWeeks, 1), setsPerWeek4w: round(l4avg, 1), daysPerWeek: round(freq, 2),
      avgIntervalDays: gaps.length ? round(mean(gaps), 1) : null, daysSinceLast: ds.length ? diffDays(today, ds[ds.length - 1]) : null,
      evaluation: eval1, frequencyNote: freq < 1 ? '週1回未満' : freq < 2 ? '週1回程度(週2回以上が効率的とされる)' : '週2回以上',
    };
  });
  // 筋肉タグ別の週間セット数(種目にタグが登録されている場合)
  const tagSets = new Map();
  strength.forEach((l) => { const ex = exMap.get(l.exercise); (ex && ex.muscleTags || []).forEach((t) => { tagSets.set(t, (tagSets.get(t) || 0) + l.setCount); }); });
  const tagSummary = [...tagSets.entries()].sort((a, b) => b[1] - a[1]).map(([tag, sets]) => ({
    tag, sets, setsPerWeekAll: round(sets / nWeeks, 1),
    setsPerWeek4w: round(sum(strength.filter((l) => l.date >= d28 && ((exMap.get(l.exercise) || {}).muscleTags || []).includes(tag)).map((l) => l.setCount)) / 4, 1),
  }));

  /* --- 種目別 --- */
  const exNames = [...new Set(strength.map((l) => l.exercise))];
  const prHistory = [];
  const exerciseSummary = exNames.map((name) => {
    const ls = strength.filter((l) => l.exercise === name);
    const bestW = Math.max(...ls.map((l) => l.topWeight)), best1 = Math.max(...ls.map((l) => l.e1rm));
    let run = 0, lastPrDate = null;
    ls.forEach((l) => { if (l.e1rm > run + 0.001) { prHistory.push({ date: l.date, exercise: name, bodyPart: l.bodyPart, e1rm: round(l.e1rm, 1), weight: l.topWeight, reps: l.topReps, previous: run ? round(run, 1) : null }); run = l.e1rm; lastPrDate = l.date; } });
    const r28 = ls.filter((l) => l.date >= d28), p28 = ls.filter((l) => l.date < d28 && l.date >= addDays(d28, -28));
    const e28 = r28.length ? Math.max(...r28.map((l) => l.e1rm)) : null, ep28 = p28.length ? Math.max(...p28.map((l) => l.e1rm)) : null;
    const v28 = sum(r28.map((l) => l.volume)), vp28 = sum(p28.map((l) => l.volume));
    let trend = '比較データなし';
    if (e28 !== null && ep28 !== null) { const ch = (e28 - ep28) / ep28 * 100; trend = ch >= 2 ? '伸びている' : ch <= -2 ? '低下' : '横ばい'; }
    const sincePr = lastPrDate ? diffDays(today, lastPrDate) : null;
    return {
      exercise: name, bodyPart: ls[0].bodyPart, workouts: ls.length, sets: sum(ls.map((l) => l.setCount)), reps: sum(ls.map((l) => l.reps)), volume: sum(ls.map((l) => l.volume)),
      firstDate: ls[0].date, lastDate: ls[ls.length - 1].date, bestWeight: bestW, best1rm: round(best1, 1), bestDate: lastPrDate,
      e1rmFirst: round(ls[0].e1rm, 1), e1rmLast: round(ls[ls.length - 1].e1rm, 1), e1rmChange: round(ls[ls.length - 1].e1rm - ls[0].e1rm, 1),
      volume4w: v28, volumePrev4w: vp28, volumeChangePct: vp28 ? round((v28 - vp28) / vp28 * 100, 1) : null, trend,
      daysSincePr: sincePr, stagnation: sincePr !== null && sincePr >= 42 && ls.length >= 4 ? '停滞の可能性(6週間以上、自己ベスト更新なし)' : '',
    };
  }).sort((a, b) => b.volume - a.volume);
  prHistory.sort((a, b) => a.date.localeCompare(b.date));

  const exerciseTrend = strength.map((l) => ({
    date: l.date, exercise: l.exercise, bodyPart: l.bodyPart, category: CAT_LABELS[l.category] || l.category, phase: phaseOf(l.date),
    sets: l.setCount, reps: l.reps, topWeight: l.topWeight, topReps: l.topReps, volume: l.volume, volumeNoDrop: l.volumeNoDrop, e1rm: round(l.e1rm, 1),
  }));
  const exerciseMonthly = [];
  exNames.forEach((name) => {
    [...new Set(strength.filter((l) => l.exercise === name).map((l) => monthOf(l.date)))].sort().forEach((m) => {
      const ls = strength.filter((l) => l.exercise === name && monthOf(l.date) === m);
      exerciseMonthly.push({ month: m, exercise: name, bodyPart: ls[0].bodyPart, workouts: ls.length, sets: sum(ls.map((l) => l.setCount)), volume: sum(ls.map((l) => l.volume)), topWeight: Math.max(...ls.map((l) => l.topWeight)), e1rm: round(Math.max(...ls.map((l) => l.e1rm)), 1) });
    });
  });

  /* --- 全セット(AIに渡しやすい縦持ち) --- */
  const logs = [];
  strength.forEach((l) => l.sets.forEach((s, i) => logs.push({
    date: l.date, weekday: WEEKDAYS[weekdayIdx(l.date)], phase: phaseOf(l.date), exercise: l.exercise, bodyPart: l.bodyPart, category: CAT_LABELS[l.category] || l.category,
    setNo: i + 1, weight: s.w, reps: s.r, drop: s.drop ? 'ドロップ' : '', volume: s.w * s.r, e1rm: round(e1rm(s.w, s.r), 1), memo: i === 0 ? l.memo : '',
  })));

  /* --- 体重 --- */
  const bodyWeight = weights.map((w, i) => {
    const win = weights.filter((x) => x.date <= w.date && x.date >= addDays(w.date, -6)).map((x) => Number(x.weight));
    return { date: w.date, phase: phaseOf(w.date), weight: Number(w.weight), ma7: round(mean(win), 2), diffPrev: i ? round(Number(w.weight) - Number(weights[i - 1].weight), 2) : null, fatigue: w.fatigue ?? null, warmupFatigue: w.warmupFatigue ?? null, note: w.note || '' };
  });
  const big3Weekly = (name, ws, we) => { const ls = strength.filter((l) => l.exercise === name && l.date >= ws && l.date <= we); return ls.length ? round(Math.max(...ls.map((l) => l.e1rm)), 1) : null; };
  const weightVsTraining = weekly.map((w, i) => ({
    weekStart: w.weekStart, phase: w.phase, bwAvg: w.bwAvg, bwChange: i && w.bwAvg !== null && weekly[i - 1].bwAvg !== null ? round(w.bwAvg - weekly[i - 1].bwAvg, 2) : null,
    trainingDays: w.trainingDays, sets: w.sets, volume: w.volume, trainingMin: w.trainingMin,
    squat1rm: big3Weekly(BIG3_NAMES[0], w.weekStart, w.weekEnd), bench1rm: big3Weekly(BIG3_NAMES[1], w.weekStart, w.weekEnd), deadlift1rm: big3Weekly(BIG3_NAMES[2], w.weekStart, w.weekEnd),
  }));
  const pairs = weightVsTraining.filter((w) => w.bwAvg !== null && w.volume > 0);
  const corrVol = pearson(pairs.map((p) => p.bwAvg), pairs.map((p) => p.volume));
  const bwAt = (d) => { const f = [...weights].reverse().find((w) => w.date <= d); return f ? Number(f.weight) : null; };
  const big3Rows = big3.map((e) => { const bw = e.bodyweight !== null && e.bodyweight !== undefined && e.bodyweight !== '' ? Number(e.bodyweight) : bwAt(e.date); const label = { squat: 'スクワット', bench: 'ベンチプレス', deadlift: 'デッドリフト' }[e.liftKey] || e.liftKey; return { date: e.date, lift: label, weight: num(e.weight), bodyweight: bw, ratio: bw ? round(num(e.weight) / bw, 2) : null }; });

  /* --- 時間帯・曜日 --- */
  const hourCounts = new Array(24).fill(0);
  sessions.forEach((s) => { const h = Number(String(s.start || '').split(':')[0]); if (h >= 0 && h <= 23) hourCounts[h]++; });
  const trainDates = [...new Set([...strength.map((l) => l.date), ...cardio.map((c) => c.date), ...durations.filter(([, s]) => s > 0).map(([d]) => d)])];
  const weekdayStats = WEEKDAYS.map((name, i) => {
    const ds = trainDates.filter((d) => weekdayIdx(d) === i);
    const vols = ds.map((d) => sum(strength.filter((l) => l.date === d).map((l) => l.volume)));
    const mins = ds.map((d) => (durByDate[d] || 0) / 60).filter((m) => m > 0);
    return { weekday: name, trainingDays: ds.length, avgVolume: ds.length ? round(mean(vols), 0) : null, avgMin: mins.length ? round(mean(mins), 0) : null };
  });
  const hourStats = hourCounts.map((c, h) => ({ hour: `${h}時台`, count: c }));
  const sessionRows = sessions.map((s) => ({ date: s.date, weekday: WEEKDAYS[weekdayIdx(s.date)], start: s.start || '', end: s.end || '', min: round(num(s.seconds) / 60, 0) })).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));

  const cardioRows = cardio.sort((a, b) => a.date.localeCompare(b.date)).map((c) => ({ date: c.date, exercise: c.exercise, km: round(c.km, 2), min: round(c.min, 0), avgSpeed: c.min > 0 ? round(c.km / (c.min / 60), 1) : null, maxSpeed: round(c.maxSpeed, 1), pace: paceOf(c.min > 0 ? c.km / (c.min / 60) : 0) }));
  const gripRows = grip.sort((a, b) => a.date.localeCompare(b.date));

  const stats = {
    meta: { from: first, to: last, today, weeks: nWeeks, trainingDays: trainDates.length, strengthWorkouts: strength.length, sets: sum(strength.map((l) => l.setCount)), volume: sum(strength.map((l) => l.volume)), exercises: exNames.length, weightRecords: weights.length },
    weekly, monthly, partSummary, partWeeklySets, partWeeklyVol, partOrder, tagSummary, exerciseSummary, exerciseTrend, exerciseMonthly, prHistory, logs,
    bodyWeight, weightVsTraining, corrWeightVolume: corrVol === null ? null : round(corrVol, 2), corrN: pairs.length, big3: big3Rows, hourStats, weekdayStats, sessions: sessionRows, cardio: cardioRows, grip: gripRows,
  };
  stats.highlights = buildHighlights(stats);
  return stats;
}

/* ---------- 要点(日本語)。AIに渡す要約にも使う ---------- */
export function buildHighlights(s) {
  const out = [];
  const m = s.meta, w = s.weekly;
  out.push(`期間: ${m.from} 〜 ${m.to}(${m.weeks}週間)。トレーニング日 ${m.trainingDays}日、筋トレ記録 ${m.strengthWorkouts}件、総セット ${m.sets}、総ボリューム ${Math.round(m.volume).toLocaleString('en-US')}kg。`);
  if (m.weeks) out.push(`週あたり平均: トレーニング ${(m.trainingDays / m.weeks).toFixed(1)}日、${Math.round(m.sets / m.weeks)}セット、ボリューム ${Math.round(m.volume / m.weeks).toLocaleString('en-US')}kg。`);
  const last4 = w.slice(-4), prev4 = w.slice(-8, -4);
  if (last4.length && prev4.length) {
    const a = mean(last4.map((x) => x.volume)), b = mean(prev4.map((x) => x.volume));
    if (b > 0) out.push(`直近4週の週平均ボリュームは ${Math.round(a).toLocaleString('en-US')}kg(その前の4週比 ${((a - b) / b * 100 >= 0 ? '+' : '')}${((a - b) / b * 100).toFixed(1)}%)。`);
    const da = mean(last4.map((x) => x.trainingDays)), db = mean(prev4.map((x) => x.trainingDays));
    out.push(`直近4週の週平均トレーニング日数は ${da.toFixed(1)}日(その前の4週: ${db.toFixed(1)}日)。`);
  }
  const mins = s.weekly.map((x) => x.trainingMin).filter((x) => x > 0);
  if (mins.length) out.push(`トレーニング時間: 週平均 ${Math.round(mean(mins))}分。1回あたりの平均は ${Math.round(mean(s.weekly.map((x) => x.avgSessionMin).filter((x) => x)) || 0)}分。`);
  const lack = s.partSummary.filter((p) => p.evaluation.startsWith('少なめ') || p.evaluation.startsWith('やや少なめ') || p.evaluation.startsWith('直近4週は記録なし'));
  if (lack.length) out.push(`直近4週で週あたりのセット数が少ない部位: ${lack.map((p) => `${p.bodyPart}(${p.setsPerWeek4w}セット/週)`).join('、')}。`);
  const many = s.partSummary.filter((p) => p.evaluation.startsWith('多め'));
  if (many.length) out.push(`直近4週で多めの部位(回復に注意): ${many.map((p) => `${p.bodyPart}(${p.setsPerWeek4w}セット/週)`).join('、')}。`);
  const low = s.partSummary.filter((p) => p.daysPerWeek < 1 && p.trainingDays > 0);
  if (low.length) out.push(`頻度が週1回未満の部位: ${low.map((p) => p.bodyPart).join('、')}。`);
  const up = s.exerciseSummary.filter((e) => e.trend === '伸びている').slice(0, 5).map((e) => e.exercise);
  const down = s.exerciseSummary.filter((e) => e.trend === '低下').slice(0, 5).map((e) => e.exercise);
  const stag = s.exerciseSummary.filter((e) => e.stagnation).slice(0, 5).map((e) => e.exercise);
  if (up.length) out.push(`推定1RMが伸びている種目(直近4週 vs その前4週): ${up.join('、')}。`);
  if (down.length) out.push(`推定1RMが下がっている種目: ${down.join('、')}。`);
  if (stag.length) out.push(`停滞の可能性がある種目(6週間以上自己ベスト更新なし): ${stag.join('、')}。`);
  if (s.bodyWeight.length) {
    const f = s.bodyWeight[0], l = s.bodyWeight[s.bodyWeight.length - 1];
    out.push(`体重: ${f.date} ${f.weight.toFixed(1)}kg → ${l.date} ${l.weight.toFixed(1)}kg(${(l.weight - f.weight >= 0 ? '+' : '')}${(l.weight - f.weight).toFixed(1)}kg)。`);
  }
  if (s.corrWeightVolume !== null) out.push(`週平均体重と週ボリュームの相関係数: ${s.corrWeightVolume}(${s.corrN}週。1に近いほど体重が重い週にボリュームも多い)。`);
  const top = [...s.hourStats].sort((a, b) => b.count - a.count)[0];
  if (top && top.count > 0) out.push(`開始時刻はよく ${top.hour}(${top.count}回)。`);
  const wd = [...s.weekdayStats].sort((a, b) => b.trainingDays - a.trainingDays)[0];
  if (wd && wd.trainingDays > 0) out.push(`よくトレーニングする曜日: ${wd.weekday}曜(${wd.trainingDays}日)。`);
  return out;
}

export const AI_PROMPT = `あなたは筋力トレーニングと筋肥大に詳しいコーチです。添付(または下記)のトレーニング統計を分析し、次の順で答えてください。
1. 現状のトレーニングの傾向(頻度・ボリューム・時間・部位バランス)の評価
2. 伸びている点と、停滞・不足している点(根拠となる数値を添えて)
3. 筋肥大の効率を上げるための具体的な改善点(部位ごとの週あたりセット数、頻度、強度の配分、休養)
4. 次の4週間のトレーニングプラン(曜日・部位・種目・セット数・回数・目安重量)
5. 体重の推移とトレーニングの関係から見た、食事・回復面の注意点
前提: 重量はkg、ボリュームは重量×回数の合計、推定1RMはEpley式です。「期間(増量期/減量期/維持期)」の列がある場合は、その時期を考慮してください。`;

export function summaryText(s) {
  return `【MUSCLE LOG 統計の要約】\n${s.highlights.map((h) => '・' + h).join('\n')}\n\n【部位別(直近4週の週あたりセット数)】\n${s.partSummary.map((p) => `・${p.bodyPart}: ${p.setsPerWeek4w}セット/週、週${p.daysPerWeek}日、${p.evaluation}`).join('\n')}\n\n【種目別(ボリューム上位)】\n${s.exerciseSummary.slice(0, 10).map((e) => `・${e.exercise}(${e.bodyPart}): 最大重量${e.bestWeight}kg、推定1RM ${e.best1rm}kg、${e.trend}`).join('\n')}\n\n${AI_PROMPT}`;
}
