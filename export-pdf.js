// 統計のPDF作成: 集計(stats.js)をA4ページ画像に描いて、PDFにまとめる
// 日本語フォントを埋め込まず、端末のフォントで描くため、外部ライブラリは不要
import { AI_PROMPT } from './stats.js';

const PW = 1240, PH = 1754;            // A4 を150dpiで描く
const M = 80;                          // 余白
const FONT = '"Hiragino Sans","Noto Sans JP","Yu Gothic","Meiryo",sans-serif';
const C = { text: '#1c1c1e', dim: '#6b6b70', line: '#d9d9de', head: '#f0f0f3', accent: '#e5484d', zebra: '#fafafb' };

const f1 = (v) => (v === null || v === undefined || v === '' ? '' : Number(v).toFixed(1));
const f0 = (v) => (v === null || v === undefined || v === '' ? '' : Math.round(Number(v)).toLocaleString('en-US'));
const f2 = (v) => (v === null || v === undefined || v === '' ? '' : Number(v).toFixed(2));
const md = (d) => (d ? String(d).slice(2) : '');

// 表の定義: [キー, 見出し, 幅の比率, 整形, 右寄せ]
const TABLES = {
  part: [['bodyPart', '部位', 1.2], ['trainingDays', '日数', 0.9, f0, 1], ['sets', '総セット', 1.1, f0, 1], ['setsPerWeek4w', '週セット(直近4週)', 1.8, f1, 1], ['daysPerWeek', '週頻度', 1, f1, 1], ['evaluation', '評価', 4]],
  weekly: [['weekStart', '週(月曜)', 1.4, md], ['trainingDays', '日数', 0.8, f0, 1], ['sets', 'セット', 1, f0, 1], ['volume', 'ボリューム(kg)', 1.6, f0, 1], ['trainingMin', '時間(分)', 1.1, f0, 1], ['bwAvg', '体重平均', 1.2, f1, 1]],
  monthly: [['month', '月', 1.2], ['trainingDays', '日数', 0.9, f0, 1], ['sets', 'セット', 1, f0, 1], ['volume', 'ボリューム(kg)', 1.6, f0, 1], ['trainingMin', '時間(分)', 1.1, f0, 1]],
  exercise: [['exercise', '種目', 3.2], ['bodyPart', '部位', 1], ['sets', 'セット', 0.9, f0, 1], ['volume', 'ボリューム(kg)', 1.5, f0, 1], ['bestWeight', '最大重量', 1.1, f1, 1], ['best1rm', '推定1RM', 1.1, f1, 1], ['trend', '傾向', 1.3]],
  pr: [['date', '日付', 1.3, md], ['exercise', '種目', 3.2], ['weight', '重量', 0.9, f1, 1], ['reps', '回数', 0.8, f0, 1], ['e1rm', '推定1RM', 1.2, f1, 1], ['previous', '更新前', 1.1, f1, 1]],
  wvt: [['weekStart', '週(月曜)', 1.4, md], ['bwAvg', '体重平均', 1.2, f2, 1], ['bwChange', '前週差', 1, f2, 1], ['trainingDays', '日数', 0.8, f0, 1], ['sets', 'セット', 1, f0, 1], ['volume', 'ボリューム(kg)', 1.6, f0, 1]],
};

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error('グラフ画像を読み込めませんでした'));
    im.src = src;
  });
}

function wrapLines(ctx, text, maxW) {
  const out = [];
  String(text).split('\n').forEach((para) => {
    let line = '';
    for (const ch of para) {
      if (ctx.measureText(line + ch).width > maxW && line) { out.push(line); line = ch; } else line += ch;
    }
    out.push(line);
  });
  return out;
}

class Doc {
  constructor(makeCanvas, title) { this.make = makeCanvas; this.title = title; this.pages = []; this.newPage(); }
  newPage() {
    if (this.cv) this.pages.push(this.cv);
    this.cv = this.make(PW, PH);
    const ctx = this.ctx = this.cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, PW, PH);
    ctx.textBaseline = 'alphabetic';
    this.y = M;
  }
  finish() { this.pages.push(this.cv); this.cv = null; return this.pages; }
  room(h) { return this.y + h <= PH - M - 30; }
  ensure(h) { if (!this.room(h)) this.newPage(); }
  text(s, { size = 26, color = C.text, bold = false, x = M, maxW = PW - M * 2, gap = 1.55 } = {}) {
    const ctx = this.ctx;
    ctx.font = `${bold ? '700 ' : ''}${size}px ${FONT}`; ctx.fillStyle = color;
    const lines = wrapLines(ctx, s, maxW), lh = size * gap;
    lines.forEach((ln) => { this.ensure(lh); this.ctx.font = `${bold ? '700 ' : ''}${size}px ${FONT}`; this.ctx.fillStyle = color; this.ctx.fillText(ln, x, this.y + size); this.y += lh; });
  }
  heading(s) {
    this.ensure(110);
    this.y += 18;
    this.ctx.fillStyle = C.accent; this.ctx.fillRect(M, this.y + 4, 8, 38);
    this.text(s, { size: 34, bold: true, x: M + 24 });
    this.y += 8;
  }
  space(h) { this.y += h; }
  table(def, rows, { rowH = 44, size = 22 } = {}) {
    if (!rows.length) { this.text('(この期間のデータはありません)', { color: C.dim, size: 22 }); return; }
    const W = PW - M * 2, sum = def.reduce((a, d) => a + d[2], 0);
    const xs = []; let acc = M;
    def.forEach((d) => { xs.push(acc); acc += W * d[2] / sum; });
    const widths = def.map((d) => W * d[2] / sum);
    const drawHead = () => {
      const ctx = this.ctx;
      ctx.fillStyle = C.head; ctx.fillRect(M, this.y, W, rowH);
      ctx.font = `700 ${size - 1}px ${FONT}`; ctx.fillStyle = C.text;
      def.forEach((d, i) => { ctx.textAlign = d[4] ? 'right' : 'left'; ctx.fillText(d[1], d[4] ? xs[i] + widths[i] - 10 : xs[i] + 10, this.y + rowH * 0.68, widths[i] - 16); });
      ctx.textAlign = 'left';
      this.y += rowH;
    };
    this.ensure(rowH * 3); drawHead();
    rows.forEach((r, ri) => {
      if (!this.room(rowH)) { this.newPage(); drawHead(); }
      const ctx = this.ctx;
      if (ri % 2) { ctx.fillStyle = C.zebra; ctx.fillRect(M, this.y, W, rowH); }
      ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(M, this.y + rowH); ctx.lineTo(M + W, this.y + rowH); ctx.stroke();
      ctx.font = `${size}px ${FONT}`; ctx.fillStyle = C.text;
      def.forEach((d, i) => {
        const v = d[3] ? d[3](r[d[0]]) : (r[d[0]] ?? '');
        ctx.textAlign = d[4] ? 'right' : 'left';
        ctx.fillText(String(v), d[4] ? xs[i] + widths[i] - 10 : xs[i] + 10, this.y + rowH * 0.68, widths[i] - 16);
      });
      ctx.textAlign = 'left';
      this.y += rowH;
    });
    this.y += 16;
  }
  async image(dataUrl) {
    const im = await loadImage(dataUrl);
    const w = PW - M * 2, h = Math.round(w * im.height / im.width);
    this.ensure(h + 30);
    this.ctx.drawImage(im, M, this.y, w, h);
    this.ctx.strokeStyle = C.line; this.ctx.strokeRect(M, this.y, w, h);
    this.y += h + 26;
  }
}

// ---- PDFファイルの組み立て(各ページをJPEG画像として並べる) ----
function dataUrlToBytes(u) {
  const b = atob(u.slice(u.indexOf(',') + 1));
  const a = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
  return a;
}

export function assemblePdf(jpegs, w, h, info = {}) {
  const enc = new TextEncoder();
  const chunks = []; let len = 0; const offs = [];
  const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; chunks.push(b); len += b.length; };
  const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); push(body); push('\nendobj\n'); };
  const n = jpegs.length;
  // 0: 予約 / 1: Catalog / 2: Pages / 3: Info / 以降: ページごとに3つ(Page, Contents, Image)
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  const kids = jpegs.map((_, i) => `${4 + i * 3} 0 R`).join(' ');
  obj(2, `<< /Type /Pages /Count ${n} /Kids [${kids}] >>`);
  obj(3, `<< /Title <${info.titleHex || ''}> /Producer (MUSCLE LOG) >>`);
  const pw = 595.28, ph = +(595.28 * h / w).toFixed(2);
  jpegs.forEach((jp, i) => {
    const p = 4 + i * 3, c = p + 1, im = p + 2;
    obj(p, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${c} 0 R >>`);
    const cs = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    obj(c, `<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
    offs[im] = len;
    push(`${im} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jp.length} >>\nstream\n`);
    push(jp); push('\nendstream\nendobj\n');
  });
  const total = 4 + n * 3;
  const xref = len;
  let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let i = 1; i < total; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
  push(x);
  push(`trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len); let p = 0;
  chunks.forEach((c) => { out.set(c, p); p += c.length; });
  return out;
}

const hex16 = (s) => 'FEFF' + [...s].map((ch) => ch.charCodeAt(0).toString(16).padStart(4, '0')).join('').toUpperCase();

/**
 * buildPdf(stats, { charts:[{title,dataUrl}], generatedAt, makeCanvas }) -> Promise<Uint8Array>
 * makeCanvas(w,h): canvasを返す(省略時は document.createElement('canvas'))
 */
export async function buildPdf(s, opts = {}) {
  const make = opts.makeCanvas || ((w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; });
  const gen = opts.generatedAt || new Date();
  const doc = new Doc(make, 'MUSCLE LOG 統計');
  const m = s.meta;

  // 表紙
  doc.space(30);
  doc.text('MUSCLE LOG', { size: 60, bold: true, color: C.accent, gap: 1.3 });
  doc.text('トレーニング統計レポート', { size: 40, bold: true });
  doc.text(`期間: ${m.from} 〜 ${m.to}(${m.weeks}週間)`, { size: 26, color: C.dim });
  doc.text(`作成日: ${gen.getFullYear()}-${String(gen.getMonth() + 1).padStart(2, '0')}-${String(gen.getDate()).padStart(2, '0')}`, { size: 22, color: C.dim });
  doc.space(10);
  doc.heading('ハイライト');
  s.highlights.forEach((h) => doc.text('・' + h, { size: 24, gap: 1.6 }));
  doc.heading('部位別(筋肥大の目安: 週10〜20セット、週2回以上)');
  doc.table(TABLES.part, s.partSummary);

  if ((opts.charts || []).length) {
    doc.newPage();
    doc.heading('グラフ');
    for (const ch of opts.charts) await doc.image(ch.dataUrl);
  }

  doc.heading('週別(直近12週)');
  doc.table(TABLES.weekly, s.weekly.slice(-12).reverse());
  doc.heading('月別');
  doc.table(TABLES.monthly, s.monthly.slice().reverse());
  doc.heading('種目別(ボリューム上位30)');
  doc.table(TABLES.exercise, s.exerciseSummary.slice(0, 30));
  doc.heading('自己ベスト(推定1RM)更新履歴(直近30件)');
  doc.table(TABLES.pr, s.prHistory.slice(-30).reverse());
  doc.heading('体重とトレーニングの関係(直近12週)');
  doc.table(TABLES.wvt, s.weightVsTraining.slice(-12).reverse());
  if (s.corrWeightVolume !== null) doc.text(`週平均体重と週ボリュームの相関係数: ${s.corrWeightVolume}(${s.corrN}週)`, { size: 22, color: C.dim });

  doc.heading('AIに相談するときの依頼文');
  doc.text(AI_PROMPT, { size: 22, gap: 1.6 });
  doc.space(10);
  doc.text('※ 全セットの詳しい記録は、Excel版の「全セット」シートにあります。このPDFは見る・読む用の要約です。', { size: 20, color: C.dim });

  const pages = doc.finish();
  // 下部にページ番号
  pages.forEach((cv, i) => {
    const ctx = cv.getContext('2d');
    ctx.font = `20px ${FONT}`; ctx.fillStyle = C.dim; ctx.textAlign = 'center';
    ctx.fillText(`MUSCLE LOG 統計  ${i + 1} / ${pages.length}`, PW / 2, PH - 40);
  });
  const jpegs = pages.map((cv) => dataUrlToBytes(cv.toDataURL('image/jpeg', 0.88)));
  return assemblePdf(jpegs, PW, PH, { titleHex: hex16('MUSCLE LOG 統計') });
}
