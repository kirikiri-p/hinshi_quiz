(() => {
'use strict';

const {WORDS, SENTS, BLANKS} = window.HINSHI_DATA;

// ---------- 品詞の定義（記号は英和辞典の略号） ----------
const POS = {
  n:    {k:'名', ja:'名詞',   en:'noun',         role:'人・物・事の名前。文の主語・目的語・補語になる。', egs:'book, Tokyo, water, happiness', tip:'a / the や形容詞のあとに来る。-ness, -ment, -tion, -ity, -er（人）などが目印。'},
  pron: {k:'代', ja:'代名詞', en:'pronoun',      role:'名詞の代わりに使う語。主語や目的語になる。', egs:'I, it, they, mine, myself, someone, who', tip:'所有格 my, your は名詞の前に置き、mine, yours は1語で使う。'},
  v:    {k:'動', ja:'動詞',   en:'verb',         role:'動作や状態を表す。主語のあとに来て、時制で形が変わる。', egs:'run, be, have, decide, realize', tip:'-ize, -ify, -en は動詞の目印。to や助動詞のあとは原形。'},
  adj:  {k:'形', ja:'形容詞', en:'adjective',    role:'名詞を説明する。名詞の前、または be 動詞などのあと（補語）に置く。', egs:'big, beautiful, careful, friendly', tip:'-ful, -ous, -able, -ive, -al, -less が目印。friendly など -ly でも形容詞の語がある。'},
  adv:  {k:'副', ja:'副詞',   en:'adverb',       role:'名詞以外（動詞・形容詞・ほかの副詞・文全体）を説明する。', egs:'quickly, very, often, here, yesterday', tip:'多くは形容詞＋-ly。fast, hard のように形容詞と同じ形の語もある。'},
  prep: {k:'前', ja:'前置詞', en:'preposition',  role:'名詞・代名詞の前に置いて、場所・時・手段などを表す。', egs:'in, on, at, with, during, despite', tip:'あとに来るのは名詞（句）だけ。主語＋動詞は続かない。'},
  conj: {k:'接', ja:'接続詞', en:'conjunction',  role:'語と語、文と文をつなぐ。', egs:'and, but, or, because, although, if', tip:'because, although などは、あとに主語＋動詞（節）が続く。'},
  int:  {k:'間', ja:'間投詞', en:'interjection', role:'気持ちや呼びかけを表し、ほかの語とは文法的につながらない。', egs:'oh, wow, ouch, hey, oops', tip:'単独で使い、後ろに ! や , がつくことが多い。'}
};
const ORD = ['n','pron','v','adj','adv','prep','conj','int'];
const CIRC = ['①','②','③','④'];

// ---------- データ ----------
const words = WORDS.map(([w,p,m,note,ex,exj]) => {
  const ps = p.split('/');
  return {w, p:ps, m, note, ex, exj, multi:ps.length > 1, trap:ps.length > 1 || note.includes('で終わるが')};
});
const byWord = new Map(words.map(x => [x.w.toLowerCase(), x]));
const sents = SENTS.map(([s,pos,why,jp]) => ({s, pos, why, jp, target:(s.match(/\*(.+?)\*/) || [,''])[1]}));
const blanks = BLANKS.map(([s,opts,why,jp,pos]) => ({s, opts, why, jp, pos}));
const SRC = {word:words, sent:sents, blank:blanks};
const keyOf = (mode, i) => mode === 'word' ? words[i].w : SRC[mode][i].s;

// ---------- 小道具 ----------
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const md = s => esc(s).replace(/\*(.+?)\*/g, '<b>$1</b>');
const shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const mk = p => `<span class="mk" title="${POS[p].ja}" aria-label="${POS[p].ja}">${POS[p].k}</span>`;
const mks = ps => ps.map(mk).join('');
const ROUND = 10;

// 赤ペン（○と✕）
const PEN_O = '<svg class="pen" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path pathLength="100" style="--len:100" d="M24 26 C40 6 86 8 93 44 C99 80 54 98 24 84 C4 72 4 40 32 18"/></svg>';
const PEN_X = '<svg class="pen" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path pathLength="100" style="--len:100" d="M22 20 L80 82"/><path class="p2" pathLength="100" style="--len:100" d="M80 18 L20 80"/></svg>';

// ---------- 保存 ----------
const KEY = 'hinshi-sorter-v1';
let store = {weak:{word:{}, sent:{}, blank:{}}, best:{word:0, sent:0, blank:0}, more:true};
try {
  const s = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (s && typeof s === 'object') {
    store.weak = Object.assign(store.weak, s.weak || {});
    store.best = Object.assign(store.best, s.best || {});
    if (typeof s.more === 'boolean') store.more = s.more;
  }
} catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };

// ---------- 状態 ----------
let VIEW = 'word';
let S = null;
const rounds = {};
let LF = {q:'', f:'all', hide:false, open:''};
let clrArmed = false;
$('more').checked = store.more;

// ---------- ラウンド ----------
function build(mode, onlyWeak) {
  const pool = SRC[mode].map((_, i) => i);
  const w = store.weak[mode];
  const weak = shuf(pool.filter(i => w[keyOf(mode, i)]));
  let pick;
  if (onlyWeak && weak.length) {
    pick = weak.slice(0, ROUND);
  } else {
    pick = store.more ? weak.slice(0, 4) : [];
    const rest = shuf(pool.filter(i => !pick.includes(i)));
    pick = shuf(pick.concat(rest.slice(0, ROUND - pick.length)));
  }
  S = rounds[mode] = {mode, q:pick, i:0, res:[], score:0, combo:0, ans:false, pick:null, ord:pick.map(() => shuf([0,1,2,3]))};
  render();
}

function render() {
  for (const t of document.querySelectorAll('.tab')) t.setAttribute('aria-selected', String(t.dataset.m === VIEW));
  $('game').hidden = VIEW === 'guide';
  $('guide').hidden = VIEW !== 'guide';
  if (VIEW === 'guide') { renderGuide(); return; }
  $('sheet').innerHTML = S.q.map((_, k) => {
    const done = k < S.res.length;
    return `<li class="${!done && k === S.i ? 'now' : ''}" aria-label="${k + 1}問目${done ? (S.res[k] ? ' 正解' : ' 不正解') : ''}">${done ? (S.res[k] ? '○' : '✕') : ''}</li>`;
  }).join('');
  $('sc').textContent = S.score;
  $('cb').textContent = S.combo >= 2 ? S.combo + '問連続' : '';
  $('keyhint').textContent = S.mode === 'blank' ? 'キーボード：1〜4 で答える／Enter で次へ' : 'キーボード：1〜8 で答える／Enter で次へ';
  $('below').hidden = S.i >= S.q.length;
  if (S.i >= S.q.length) { renderResult(); return; }
  if (S.mode === 'word') renderWord();
  else if (S.mode === 'sent') renderSent();
  else renderBlank();
}

// 品詞記号のボタン8つ
function marks(isRight) {
  return `<div class="marks" role="group" aria-label="品詞を選ぶ">${ORD.map((p, k) => {
    let c = '', pen = '';
    if (S.ans) {
      if (isRight(p)) { c = 'hit'; if (p === S.pick) pen = PEN_O; }
      else if (p === S.pick) pen = PEN_X;
      else c = 'dim';
    }
    return `<button class="m ${c}" data-p="${p}" ${S.ans ? 'aria-disabled="true"' : ''} aria-label="${POS[p].ja}"><span class="no">${k + 1}</span><span class="k">${POS[p].k}</span><span class="nm">${POS[p].ja}</span>${pen}</button>`;
  }).join('')}</div>`;
}
const nav = () => `<div class="nav"><button class="btn" id="nx">${S.i + 1 < S.q.length ? '次の問題' : '結果を見る'}</button></div>`;
const verdict = (ok, extra = '') => `<p class="verdict">${ok ? '○ 正解' : '✕ ざんねん'}${extra}</p>`;

// 単語
function wordHTML(x) {
  const suf = (x.note.match(/^-([a-z]+)/) || [])[1];
  if (!S.ans || !suf || !x.w.endsWith(suf)) return esc(x.w);
  return esc(x.w.slice(0, -suf.length)) + `<u>${esc(suf)}</u>`;
}
function renderWord() {
  const x = words[S.q[S.i]];
  $('stage').innerHTML = `<div class="q"><p class="ask">この単語の品詞は？</p><p class="head-word" lang="en">${wordHTML(x)}</p></div>${marks(p => x.p.includes(p))}`;
  if (!S.ans) { $('fbx').innerHTML = ''; return; }
  const ok = x.p.includes(S.pick);
  $('fbx').innerHTML = `<div class="fb">${verdict(ok, x.multi ? '<small>品詞が複数ある単語です。どれを選んでも正解</small>' : '')}
  <p class="entry"><span class="hw" lang="en">${esc(x.w)}</span>${mks(x.p)}<span>${esc(x.m)}</span></p>
  <dl class="dl"><dt>見分け方</dt><dd>${esc(x.note)}</dd><dt>例文</dt><dd><span class="ex" lang="en">${md(x.ex)}</span><br><span class="exj">${esc(x.exj)}</span></dd></dl>${nav()}</div>`;
}

// 文の中
function renderSent() {
  const x = sents[S.q[S.i]];
  const rep = S.ans ? `<span class="tg done"><span class="anno">${mk(x.pos)}</span>$1</span>` : '<span class="tg">$1</span>';
  const html = esc(x.s).replace(/\*(.+?)\*/, rep);
  $('stage').innerHTML = `<div class="q"><p class="ask">下線の語（<span class="en">${esc(x.target)}</span>）は、この文では何詞？</p><p class="sent" lang="en">${html}</p></div>${marks(p => p === x.pos)}`;
  if (!S.ans) { $('fbx').innerHTML = ''; return; }
  const ok = S.pick === x.pos;
  const wx = byWord.get(x.target.toLowerCase());
  const other = wx && wx.multi ? `<dt>ほかの品詞</dt><dd><span class="en">${esc(wx.w)}</span> ${mks(wx.p)}　${esc(wx.m)}</dd>` : '';
  $('fbx').innerHTML = `<div class="fb">${verdict(ok, ` ${mk(x.pos)} ${POS[x.pos].ja}`)}
  <dl class="dl"><dt>決め手</dt><dd>${esc(x.why)}</dd>${other}<dt>訳</dt><dd class="exj">${esc(x.jp)}</dd></dl>${nav()}</div>`;
}

// 空欄
function renderBlank() {
  const b = blanks[S.q[S.i]], ord = S.ord[S.i];
  const sen = esc(b.s).replace('___', `<span class="paren">（${S.ans ? `<span class="fill">${esc(b.opts[0])}</span>` : '<span class="gap" aria-label="空欄"></span>'}）</span>`);
  $('stage').innerHTML = `<div class="q"><p class="ask">（　）に入る語は？</p><p class="sent" lang="en">${sen}</p></div>
  <ol class="opts">${ord.map((oi, k) => {
    let c = '', pen = '';
    if (S.ans) {
      if (oi === 0) { c = 'hit'; pen = PEN_O; }
      else if (oi === S.pick) pen = PEN_X;
      else c = 'dim';
    }
    return `<li><button class="opt ${c}" data-o="${oi}" ${S.ans ? 'aria-disabled="true"' : ''}><span class="no">${CIRC[k]}</span><span lang="en">${esc(b.opts[oi])}</span>${pen}</button></li>`;
  }).join('')}</ol>`;
  if (!S.ans) { $('fbx').innerHTML = ''; return; }
  const ok = S.pick === 0;
  const wx = byWord.get(b.opts[0].toLowerCase());
  $('fbx').innerHTML = `<div class="fb">${verdict(ok)}
  <p class="entry"><span class="hw" lang="en">${esc(b.opts[0])}</span>${mk(b.pos)}${wx ? `<span>${esc(wx.m)}</span>` : ''}</p>
  <dl class="dl"><dt>決め手</dt><dd>${esc(b.why)}</dd><dt>訳</dt><dd class="exj">${esc(b.jp)}</dd></dl>${nav()}</div>`;
}

function finish(ok, key) {
  const w = store.weak[S.mode];
  S.res.push(ok);
  if (ok) {
    S.combo++;
    S.score += 100 + Math.min(S.combo - 1, 5) * 20;
    if (w[key]) { w[key]--; if (w[key] <= 0) delete w[key]; }
  } else {
    S.combo = 0;
    w[key] = 2;
  }
  save();
}
function answer(v) {
  if (!S || S.ans || S.i >= S.q.length) return;
  S.pick = v;
  const i = S.q[S.i];
  if (S.mode === 'word') finish(words[i].p.includes(v), keyOf('word', i));
  else if (S.mode === 'sent') finish(sents[i].pos === v, keyOf('sent', i));
  else finish(v === 0, keyOf('blank', i));
  S.ans = true;
  render();
  const nx = $('nx'); if (nx) nx.focus({preventScroll:true});
}
function next() {
  if (!S.ans) return;
  S.i++; S.ans = false; S.pick = null;
  render();
  const f = document.querySelector('.m,.opt'); if (f && S.i < S.q.length) f.focus({preventScroll:true});
}

function renderResult() {
  const c = S.res.filter(Boolean).length;
  const newBest = S.score > (store.best[S.mode] || 0);
  if (newBest) { store.best[S.mode] = S.score; save(); }
  const miss = S.q.filter((_, k) => !S.res[k]);
  const wn = Object.keys(store.weak[S.mode]).length;
  const items = miss.map(i => {
    if (S.mode === 'word') { const x = words[i]; return `<li><span class="hw" lang="en">${esc(x.w)}</span>${mks(x.p)}<span>${esc(x.m)}</span></li>`; }
    if (S.mode === 'sent') { const x = sents[i]; return `<li><span class="s" lang="en">${md(x.s)}</span>${mk(x.pos)}<span class="exj">${esc(x.jp)}</span></li>`; }
    const b = blanks[i]; return `<li><span class="s" lang="en">${esc(b.s).replace('___', '<b>' + esc(b.opts[0]) + '</b>')}</span><span class="exj">${esc(b.jp)}</span></li>`;
  }).join('');
  $('stage').innerHTML = `<div class="res">
  <div class="total"><div class="num">${c}<small> / ${S.q.length}</small>${c === S.q.length ? PEN_O : ''}</div>
  <p>得点 <b>${S.score}</b>${newBest ? '（この端末での最高点）' : `（最高点 ${store.best[S.mode] || 0}）`}</p></div>
  ${miss.length ? `<h3>まちがえた問題</h3><ul class="mlist">${items}</ul>` : '<p>全問正解です。</p>'}
  <div class="btns"><button class="btn" id="again">もう一度</button>${wn ? `<button class="btn ghost" id="wonly">苦手な問題だけ（${wn}問）</button>` : ''}<button class="btn ghost" id="toguide">品詞の一覧を見る</button></div></div>`;
  $('fbx').innerHTML = '';
}

// ---------- 品詞の一覧と単語帳 ----------
const FILTERS = [['all','すべて'], ...ORD.map(p => [p, POS[p].ja]), ['multi','品詞が複数ある'], ['trap','語尾にだまされやすい'], ['weak','苦手（★）']];

function renderGuide() {
  $('legend').innerHTML = ORD.map(p => {
    const d = POS[p], n = words.filter(x => x.p.includes(p)).length;
    return `<button class="lg" data-g="${p}" aria-pressed="${LF.f === p}"><span class="mk">${d.k}</span>
      <span class="t">${d.ja}<span lang="en">${d.en}</span></span><span class="r">${esc(d.role)}</span><span class="e" lang="en">${esc(d.egs)}</span>
      <span class="tip">${esc(d.tip)}（単語帳に${n}語）</span></button>`;
  }).join('');
  $('fls').innerHTML = FILTERS.map(([f, l]) => `<button class="fl" data-f="${f}" aria-pressed="${LF.f === f}">${l}</button>`).join('');
  renderList();
}

function renderList() {
  const w = store.weak.word, q = LF.q.trim().toLowerCase();
  const pass = x => LF.f === 'all' ? true : LF.f === 'multi' ? x.multi : LF.f === 'trap' ? x.trap : LF.f === 'weak' ? !!w[x.w] : x.p.includes(LF.f);
  const xs = words.filter(pass).filter(x => !q || x.w.includes(q) || x.m.includes(LF.q.trim()));
  $('lcount').textContent = `${xs.length}語（★ ${Object.keys(w).length}語）`;
  $('rows').className = 'entries' + (LF.hide ? ' hidem' : '');
  $('rows').innerHTML = xs.length ? xs.map(x => `<li class="row ${LF.open === x.w ? 'open' : ''}" data-w="${esc(x.w)}">
    <div class="top"><span class="hw" lang="en">${esc(x.w)}</span>${mks(x.p)}<span class="m2">${esc(x.m)}</span></div>
    <button class="star" data-s="${esc(x.w)}" aria-pressed="${!!w[x.w]}" aria-label="${esc(x.w)} を苦手にする">★</button>
    <dl class="dl x"><dt>見分け方</dt><dd>${esc(x.note)}</dd><dt>例文</dt><dd><span class="ex" lang="en">${md(x.ex)}</span><br><span class="exj">${esc(x.exj)}</span></dd></dl></li>`).join('')
    : '<li class="row" style="cursor:default">当てはまる単語がありません。検索語か絞り込みを変えてください。</li>';
  $('clr').textContent = clrArmed ? 'もう一度押すと★を全部外します' : '★をすべて外す';
}
function setFilter(f) {
  LF.f = f; LF.open = '';
  for (const b of document.querySelectorAll('.fl[data-f]')) b.setAttribute('aria-pressed', String(b.dataset.f === f));
  for (const b of document.querySelectorAll('.lg')) b.setAttribute('aria-pressed', String(b.dataset.g === f));
  renderList();
}

function show(view) {
  VIEW = view;
  if (view !== 'guide') { S = rounds[view]; if (!S) { build(view); return; } }
  render();
  window.scrollTo({top:0});
}

// ---------- 操作 ----------
document.addEventListener('click', e => {
  const t = e.target.closest('button,.row'); if (!t) return;
  if (t.classList.contains('tab')) return show(t.dataset.m);
  if (t.classList.contains('m')) return answer(t.dataset.p);
  if (t.classList.contains('opt')) return answer(+t.dataset.o);
  if (t.id === 'nx') return next();
  if (t.id === 'again') return build(S.mode);
  if (t.id === 'wonly') return build(S.mode, true);
  if (t.id === 'toguide') return show('guide');
  if (t.dataset.g) { setFilter(LF.f === t.dataset.g ? 'all' : t.dataset.g); $('wl').scrollIntoView({behavior:'smooth', block:'start'}); return; }
  if (t.dataset.f) return setFilter(t.dataset.f);
  if (t.id === 'clr') {
    if (clrArmed) { store.weak.word = {}; save(); clrArmed = false; }
    else { clrArmed = true; setTimeout(() => { clrArmed = false; if (VIEW === 'guide') renderList(); }, 4000); }
    return renderList();
  }
  if (t.classList.contains('star')) {
    const k = t.dataset.s;
    if (store.weak.word[k]) delete store.weak.word[k]; else store.weak.word[k] = 2;
    save(); return renderList();
  }
  if (t.classList.contains('row') && t.dataset.w) { LF.open = LF.open === t.dataset.w ? '' : t.dataset.w; renderList(); }
});
document.addEventListener('keydown', e => {
  if (VIEW === 'guide' || e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey || !S) return;
  const max = S.mode === 'blank' ? 4 : 8;
  if (/^[1-8]$/.test(e.key) && +e.key <= max && !S.ans && S.i < S.q.length) {
    e.preventDefault();
    const k = +e.key - 1;
    if (S.mode === 'blank') answer(S.ord[S.i][k]); else answer(ORD[k]);
  } else if ((e.key === 'Enter' || e.key === ' ') && S.ans && e.target.tagName !== 'BUTTON') {
    e.preventDefault(); next();
  }
});
$('more').addEventListener('change', e => { store.more = e.target.checked; save(); });
$('q').addEventListener('input', e => { LF.q = e.target.value; renderList(); });
$('hidem').addEventListener('change', e => { LF.hide = e.target.checked; renderList(); });

build('word');
})();
