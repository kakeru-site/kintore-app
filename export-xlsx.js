// 集計結果(stats.js)から、Excelのブックを作る。ExcelJS は呼び出し側から渡す
import { AI_PROMPT } from './stats.js';

const FMT = { date: 'yyyy-mm-dd', int: '#,##0', dec1: '#,##0.0', dec2: '#,##0.00', text: '@' };
const isDateStr = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const toDate = (v) => { const [y, m, d] = v.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };

// 表の定義: [key, 見出し, 幅, 書式]
const T = {
  weekly: [['weekStart', '週(月曜)', 12, 'date'], ['weekEnd', '週末', 12, 'date'], ['phase', '期間', 8], ['trainingDays', 'トレーニング日数', 12, 'int'], ['workouts', '記録数', 8, 'int'], ['sets', 'セット数', 9, 'int'], ['reps', '総回数', 9, 'int'], ['volume', 'ボリューム(kg)', 14, 'int'], ['trainingMin', 'トレーニング時間(分)', 16, 'int'], ['avgSessionMin', '1回あたり(分)', 13, 'int'], ['cardioKm', '有酸素(km)', 11, 'dec2'], ['cardioMin', '有酸素(分)', 11, 'int'], ['bwAvg', '体重平均(kg)', 12, 'dec2']],
  monthly: [['month', '月', 10], ['trainingDays', 'トレーニング日数', 12, 'int'], ['weeklyAvgDays', '週あたり日数', 12, 'dec2'], ['workouts', '記録数', 8, 'int'], ['sets', 'セット数', 9, 'int'], ['volume', 'ボリューム(kg)', 14, 'int'], ['trainingMin', 'トレーニング時間(分)', 16, 'int'], ['avgSessionMin', '1回あたり(分)', 13, 'int'], ['cardioKm', '有酸素(km)', 11, 'dec2'], ['bwStart', '月初の体重', 11, 'dec1'], ['bwEnd', '月末の体重', 11, 'dec1'], ['bwAvg', '体重平均', 10, 'dec2'], ['bwChange', '体重の増減', 10, 'dec2']],
  partSummary: [['bodyPart', '部位', 8], ['trainingDays', 'トレーニング日数', 12, 'int'], ['sets', '総セット', 9, 'int'], ['volume', 'ボリューム(kg)', 14, 'int'], ['volumeShare', 'ボリューム比(%)', 13, 'dec1'], ['setsPerWeekAll', '週あたりセット(全期間)', 18, 'dec1'], ['setsPerWeek4w', '週あたりセット(直近4週)', 20, 'dec1'], ['daysPerWeek', '週あたり日数', 12, 'dec2'], ['avgIntervalDays', '平均間隔(日)', 12, 'dec1'], ['daysSinceLast', '最終から(日)', 12, 'int'], ['evaluation', '評価(目安:週10〜20セット)', 34], ['frequencyNote', '頻度', 34]],
  tagSummary: [['tag', '筋肉タグ', 14], ['sets', '総セット', 9, 'int'], ['setsPerWeekAll', '週あたりセット(全期間)', 18, 'dec1'], ['setsPerWeek4w', '週あたりセット(直近4週)', 20, 'dec1']],
  exerciseSummary: [['exercise', '種目', 22], ['bodyPart', '部位', 8], ['workouts', '記録数', 8, 'int'], ['sets', 'セット数', 9, 'int'], ['reps', '総回数', 9, 'int'], ['volume', 'ボリューム(kg)', 14, 'int'], ['firstDate', '初回', 12, 'date'], ['lastDate', '最終', 12, 'date'], ['bestWeight', '最大重量(kg)', 12, 'dec1'], ['best1rm', '推定1RM最高(kg)', 15, 'dec1'], ['bestDate', '最高更新日', 12, 'date'], ['e1rmFirst', '推定1RM(初回)', 14, 'dec1'], ['e1rmLast', '推定1RM(最新)', 14, 'dec1'], ['e1rmChange', '推定1RMの変化', 14, 'dec1'], ['volume4w', '直近4週ボリューム', 16, 'int'], ['volumePrev4w', 'その前の4週', 12, 'int'], ['volumeChangePct', '増減(%)', 9, 'dec1'], ['trend', '傾向(推定1RM)', 14], ['daysSincePr', '最高更新から(日)', 15, 'int'], ['stagnation', '停滞', 40]],
  exerciseMonthly: [['month', '月', 10], ['exercise', '種目', 22], ['bodyPart', '部位', 8], ['workouts', '記録数', 8, 'int'], ['sets', 'セット数', 9, 'int'], ['volume', 'ボリューム(kg)', 14, 'int'], ['topWeight', '最大重量(kg)', 12, 'dec1'], ['e1rm', '推定1RM(kg)', 12, 'dec1']],
  exerciseTrend: [['date', '日付', 12, 'date'], ['exercise', '種目', 22], ['bodyPart', '部位', 8], ['category', '強度', 9], ['phase', '期間', 8], ['sets', 'セット数', 9, 'int'], ['reps', '総回数', 9, 'int'], ['topWeight', '最大重量(kg)', 12, 'dec1'], ['topReps', 'その回数', 9, 'int'], ['volume', 'ボリューム(kg)', 14, 'int'], ['volumeNoDrop', 'ドロップ除く', 12, 'int'], ['e1rm', '推定1RM(kg)', 12, 'dec1']],
  prHistory: [['date', '日付', 12, 'date'], ['exercise', '種目', 22], ['bodyPart', '部位', 8], ['weight', '重量(kg)', 10, 'dec1'], ['reps', '回数', 7, 'int'], ['e1rm', '推定1RM(kg)', 12, 'dec1'], ['previous', '更新前(kg)', 11, 'dec1']],
  bodyWeight: [['date', '日付', 12, 'date'], ['phase', '期間', 8], ['weight', '体重(kg)', 10, 'dec1'], ['ma7', '7日平均', 10, 'dec2'], ['diffPrev', '前回との差', 11, 'dec1'], ['fatigue', '疲労度', 9], ['warmupFatigue', 'ウォームアップ疲労度', 18], ['note', 'メモ', 30]],
  weightVsTraining: [['weekStart', '週(月曜)', 12, 'date'], ['phase', '期間', 8], ['bwAvg', '体重平均(kg)', 12, 'dec2'], ['bwChange', '前週との差', 11, 'dec2'], ['trainingDays', 'トレーニング日数', 12, 'int'], ['sets', 'セット数', 9, 'int'], ['volume', 'ボリューム(kg)', 14, 'int'], ['trainingMin', 'トレーニング時間(分)', 16, 'int'], ['squat1rm', 'スクワット推定1RM', 16, 'dec1'], ['bench1rm', 'ベンチ推定1RM', 14, 'dec1'], ['deadlift1rm', 'デッドリフト推定1RM', 17, 'dec1']],
  big3: [['date', '日付', 12, 'date'], ['lift', '種目', 14], ['weight', '重量(kg)', 10, 'dec1'], ['bodyweight', '体重(kg)', 10, 'dec1'], ['ratio', '体重比', 9, 'dec2']],
  cardio: [['date', '日付', 12, 'date'], ['exercise', '種目', 18], ['km', '距離(km)', 10, 'dec2'], ['min', '時間(分)', 10, 'int'], ['avgSpeed', '平均時速', 10, 'dec1'], ['maxSpeed', '最高時速', 10, 'dec1'], ['pace', 'ペース(分/km)', 13]],
  grip: [['date', '日付', 12, 'date'], ['exercise', '種目', 18], ['right', '右(kg)', 9, 'dec1'], ['left', '左(kg)', 9, 'dec1']],
  weekdayStats: [['weekday', '曜日', 8], ['trainingDays', 'トレーニング日数', 14, 'int'], ['avgVolume', '1日の平均ボリューム(kg)', 22, 'int'], ['avgMin', '1日の平均時間(分)', 18, 'int']],
  hourStats: [['hour', '開始時刻', 10], ['count', '回数', 8, 'int']],
  sessions: [['date', '日付', 12, 'date'], ['weekday', '曜日', 7], ['start', '開始', 8], ['end', '終了', 8], ['min', '時間(分)', 10, 'int']],
  logs: [['date', '日付', 12, 'date'], ['weekday', '曜日', 7], ['phase', '期間', 8], ['exercise', '種目', 22], ['bodyPart', '部位', 8], ['category', '強度', 9], ['setNo', 'セット', 7, 'int'], ['weight', '重量(kg)', 10, 'dec1'], ['reps', '回数', 7, 'int'], ['drop', 'ドロップ', 9], ['volume', 'ボリューム(kg)', 14, 'int'], ['e1rm', '推定1RM(kg)', 12, 'dec1'], ['memo', 'メモ', 40]],
};

function styleHeader(ws, n) {
  const row = ws.getRow(1);
  row.height = 22;
  for (let c = 1; c <= n; c++) {
    const cell = row.getCell(c);
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2B2D31' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  }
}

function addTable(wb, name, def, rows, extraCols) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  const cols = def.concat(extraCols || []);
  ws.columns = cols.map(([key, header, width, fmt]) => ({ header, key, width: width || 12, style: fmt && FMT[fmt] ? { numFmt: FMT[fmt] } : undefined }));
  rows.forEach((r) => {
    const o = {};
    cols.forEach(([key, , , fmt]) => { const v = r[key]; o[key] = fmt === 'date' && isDateStr(v) ? toDate(v) : (v === undefined ? null : v); });
    ws.addRow(o);
  });
  styleHeader(ws, cols.length);
  if (cols.length && rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  return ws;
}

const EVAL_FILL = { '少': 'FFFFE0B2', 'や': 'FFFFF3C4', '目': 'FFC8E6C9', '多': 'FFFFCDD2', '直': 'FFE0E0E0' };

export function buildWorkbook(ExcelJS, s, { charts = [], generatedAt = new Date() } = {}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'MUSCLE LOG';
  wb.created = generatedAt;

  /* --- 概要(AIに渡すとき最初に読まれるシート) --- */
  const sum = wb.addWorksheet('概要', { views: [{ showGridLines: false }] });
  sum.columns = [{ width: 4 }, { width: 120 }];
  const put = (text, style = {}) => { const r = sum.addRow([null, text]); const c = r.getCell(2); c.alignment = { wrapText: true, vertical: 'top' }; if (style.bold) c.font = { bold: true, size: style.size || 11 }; if (style.dim) c.font = { color: { argb: 'FF777777' }, size: 10 }; return r; };
  put('MUSCLE LOG 統計レポート', { bold: true, size: 18 }).height = 30;
  put(`作成日: ${generatedAt.toISOString().slice(0, 10)} / 対象期間: ${s.meta.from} 〜 ${s.meta.to}`, { dim: true });
  put('');
  put('■ 要点(自動で集計)', { bold: true, size: 13 });
  s.highlights.forEach((h) => put('・' + h));
  put('');
  put('■ AIに分析を頼むときの依頼文(コピーして、このファイルと一緒に渡してください)', { bold: true, size: 13 });
  const pr = put(AI_PROMPT); pr.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F3F3' } };
  put('');
  put('■ シートの説明', { bold: true, size: 13 });
  [
    'グラフ … 週・月ごとのトレーニング時間、ボリューム、体重、体重とボリューム、種目別の推定1RM、部位別セット数',
    '週別 / 月別 … 日数・セット数・ボリューム・トレーニング時間・体重の推移',
    '部位別サマリー … 部位ごとの週あたりセット数(直近4週)と、頻度・休養間隔の目安評価。部位別_週セット数/週ボリュームは週ごとの内訳',
    '種目別サマリー … 種目ごとの最大重量・推定1RM・直近4週の傾向・停滞の判定。種目別_月別 / 種目別_全記録は推移',
    'PR履歴 … 推定1RMが自己ベストを更新した日の一覧',
    '体重 / 体重×トレ … 体重の推移(7日平均つき)と、週ごとの体重・ボリューム・BIG3の推定1RM',
    'BIG3 / 有酸素 / 握力 … 手入力のBIG3記録、有酸素、握力',
    '曜日・時間帯 … よくトレーニングする曜日と開始時刻',
    '全セット … すべてのセットを1行ずつ並べた元データ(AIや集計に使いやすい形)',
  ].forEach((t) => put('・' + t));
  put('');
  put('■ 用語', { bold: true, size: 13 });
  [
    'ボリューム = 重量(kg) × 回数 の合計(ドロップセット含む。「ドロップ除く」の列もあります)',
    '推定1RM = Epley式: 重量 × (1 + 回数 / 30)。1回の最大挙上重量の目安。強度や回数が違う記録を同じ物差しで比べるために使います',
    '週は月曜はじまり。「期間」は設定したトレーニング期(増量期・減量期・維持期)です',
    '評価の目安(週10〜20セット/部位、週2回以上)は一般的な目安であり、個人差があります',
  ].forEach((t) => put('・' + t));

  /* --- グラフ(画像) --- */
  if (charts.length) {
    const ws = wb.addWorksheet('グラフ', { views: [{ showGridLines: false }] });
    ws.getColumn(1).width = 2;
    charts.forEach((c, i) => {
      const id = wb.addImage({ base64: c.dataUrl, extension: 'png' });
      const col = i % 2, row = Math.floor(i / 2);
      ws.addImage(id, { tl: { col: 1 + col * 9.6, row: 1 + row * 17 }, ext: { width: 640, height: 300 } });
    });
  }

  addTable(wb, '週別', T.weekly, s.weekly);
  addTable(wb, '月別', T.monthly, s.monthly);
  const ps = addTable(wb, '部位別サマリー', T.partSummary, s.partSummary);
  ps.eachRow((row, n) => { if (n > 1) { const v = String(row.getCell(11).value || ''); const f = EVAL_FILL[v[0]]; if (f) row.getCell(11).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: f } }; } });
  const partCols = (label) => s.partOrder.map((p) => [p, p, 9, label]);
  addTable(wb, '部位別_週セット数', [['weekStart', '週(月曜)', 12, 'date']], s.partWeeklySets, partCols('int'));
  addTable(wb, '部位別_週ボリューム', [['weekStart', '週(月曜)', 12, 'date']], s.partWeeklyVol, partCols('int'));
  if (s.tagSummary.length) addTable(wb, '筋肉タグ別', T.tagSummary, s.tagSummary);
  addTable(wb, '種目別サマリー', T.exerciseSummary, s.exerciseSummary);
  addTable(wb, '種目別_月別', T.exerciseMonthly, s.exerciseMonthly);
  addTable(wb, '種目別_全記録', T.exerciseTrend, s.exerciseTrend);
  addTable(wb, 'PR履歴', T.prHistory, s.prHistory);
  addTable(wb, '体重', T.bodyWeight, s.bodyWeight);
  addTable(wb, '体重×トレ', T.weightVsTraining, s.weightVsTraining);
  if (s.corrWeightVolume !== null) {
    const ws = wb.getWorksheet('体重×トレ');
    ws.getCell('M1').value = '週平均体重と週ボリュームの相関係数';
    ws.getCell('M2').value = s.corrWeightVolume;
    ws.getCell('M3').value = `(${s.corrN}週で計算)`;
    ws.getColumn(13).width = 34;
  }
  addTable(wb, 'BIG3', T.big3, s.big3);
  addTable(wb, '有酸素', T.cardio, s.cardio);
  addTable(wb, '握力', T.grip, s.grip);
  const wd = addTable(wb, '曜日・時間帯', T.weekdayStats, s.weekdayStats);
  s.hourStats.forEach((h, i) => { wd.getCell(2 + i, 6).value = h.hour; wd.getCell(2 + i, 7).value = h.count; });
  wd.getCell(1, 6).value = '開始時刻'; wd.getCell(1, 7).value = '回数';
  [6, 7].forEach((c) => { const cell = wd.getCell(1, c); cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2B2D31' } }; });
  wd.getColumn(6).width = 10;
  addTable(wb, 'トレーニング時間', T.sessions, s.sessions);
  addTable(wb, '全セット', T.logs, s.logs);
  return wb;
}
