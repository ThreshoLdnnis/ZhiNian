/* =========================================================
   纸念 · Dearbit — 交互原型
   结构：state → render(*) → 事件委托(data-act)
   ========================================================= */
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

/* ---------------- Icons (SF Symbols 风格线性图标) ---------------- */
const P = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
const I = {
  stop: `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>`,
  mic: P('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6"/>'),
  bookmark: P('<path d="M6 4h12v17l-6-4-6 4Z"/>'),
  pin: P('<path d="m8 4 9 0-1 2v5l3 3H6l3-3V6zM12.5 14v6"/>'),
  search: P('<circle cx="10" cy="10" r="6.5"/><path d="m15 15 5.5 5.5"/>'),
  widget: P('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 10h18m-7 0v10"/>'),
  paw: P('<circle cx="6.6" cy="9.3" r="1.9"/><circle cx="10.2" cy="5.6" r="1.9"/><circle cx="13.8" cy="5.6" r="1.9"/><circle cx="17.4" cy="9.3" r="1.9"/><path d="M12 11.6c-3 0-5.6 3.2-5.6 5.6 0 1.6 1.2 2.5 2.6 2.5 1.1 0 1.9-.6 3-.6s1.9.6 3 .6c1.4 0 2.6-.9 2.6-2.5 0-2.4-2.6-5.6-5.6-5.6Z"/>'),
  pawFill: `<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="6.6" cy="9.3" r="2.1"/><circle cx="10.2" cy="5.6" r="2.1"/><circle cx="13.8" cy="5.6" r="2.1"/><circle cx="17.4" cy="9.3" r="2.1"/><path d="M12 11.4c-3.1 0-5.8 3.3-5.8 5.8 0 1.7 1.3 2.6 2.7 2.6 1.2 0 2-.6 3.1-.6s1.9.6 3.1.6c1.4 0 2.7-.9 2.7-2.6 0-2.5-2.7-5.8-5.8-5.8Z"/></svg>`,
  tray: P('<path d="M3 13h5l1.5 2.5h5L16 13h5"/><path d="M5.6 5h12.8L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Z"/>'),
  trayFill: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M5.6 5h12.8L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Z"/><path d="M3 13h5l1.5 2.5h5L16 13h5" fill="none" stroke="var(--bg)" stroke-width="1.7" stroke-linejoin="round"/></svg>`,
  gear: P('<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'),
  envelope: P('<rect x="3" y="5.5" width="18" height="13" rx="2.2"/><path d="m3.6 7.2 8.4 6 8.4-6"/>'),
  envelopeOpen: P('<path d="M3 10.5 12 4l9 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19Z"/><path d="m3.4 10.8 8.6 6 8.6-6"/><path d="M7 8.5V7h10v1.5"/>'),
  arrowUp: P('<path d="M12 19V5M6 11l6-6 6 6"/>', 'stroke-width="2.4"'),
  printer: P('<path d="M7 9V3.5h10V9"/><rect x="3.5" y="9" width="17" height="8" rx="2"/><path d="M7 14h10v6.5H7z"/>'),
  chevR: P('<path d="m9 6 6 6-6 6"/>', 'stroke-width="2.2"'),
  chevL: P('<path d="m15 5-7 7 7 7"/>', 'stroke-width="2.4"'),
  chevD: P('<path d="m6 9 6 6 6-6"/>', 'stroke-width="2.4"'),
  check: P('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 'stroke-width="2.4"'),
  checkCircle: P('<circle cx="12" cy="12" r="9.2"/><path d="m8 12.4 2.8 2.8L16.2 9.6"/>', 'stroke-width="2"'),
  x: P('<path d="M6 6l12 12M18 6 6 18"/>', 'stroke-width="2.4"'),
  plus: P('<path d="M12 5v14M5 12h14"/>', 'stroke-width="2.2"'),
  minus: P('<path d="M5 12h14"/>', 'stroke-width="2.2"'),
  moon: P('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/>'),
  clock: P('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  book: P('<path d="M5 4.5h10.5A3.5 3.5 0 0 1 19 8v12.5H8.5A3.5 3.5 0 0 1 5 17Z"/><path d="M5 17a3.5 3.5 0 0 1 3.5-3.5H19"/><path d="M9 8h6"/>'),
  laptop: P('<rect x="4" y="5" width="16" height="11" rx="1.6"/><path d="M2 19.5h20"/>'),
  bt: P('<path d="m7 7 10 10-5 5V2l5 5L7 17"/>'),
  sparkle: P('<path d="M12 3.5l1.7 5 5 1.7-5 1.7-1.7 5-1.7-5-5-1.7 5-1.7Z"/><path d="M19 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z"/>'),
  bell: P('<path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15Z"/><path d="M10 21h4"/>'),
  trash: P('<path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13"/>'),
  share: P('<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M6 12H5v8h14v-8h-1"/>'),
  more: `<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5.5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="18.5" cy="12" r="1.9"/></svg>`,
  refresh: P('<path d="M20 11.5a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/>'),
  heart: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.5s-7.5-4.6-7.5-10.4A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.7c0 5.8-7.5 10.4-7.5 10.4Z"/></svg>`,
  note: P('<path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21Z"/><path d="M9 8h6M9 12h6M9 16h3"/>'),
  motion: P('<path d="M3 12h4l3-7 4 14 3-7h4"/>'),
  wave: P('<path d="M5 9.5v5M9 6.5v11M13 9v6M17 7v10M21 10.5v3"/>'),
  theme: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" fill="currentColor"/></svg>`,
  person: P('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>'),
  flask: P('<path d="M9 3h6M10 3v6.2L5 19a1.4 1.4 0 0 0 1.3 2h11.4A1.4 1.4 0 0 0 19 19l-5-9.8V3"/><path d="M7.5 15h9"/>'),
  sun: P('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>'),
  pause: P('<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>'),
  stack: P('<path d="M12 3 3 7.5l9 4.5 9-4.5Z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/>'),
  stretch: P('<path d="M4 18c3-1 4-6 8-6s5 5 8 6"/><path d="M4 21h16"/>'),
  zz: P('<path d="M5 8h5l-5 6h5M13 4h6l-6 7h6"/>'),
  warn: P('<path d="M12 4 2.8 19.5h18.4Z"/><path d="M12 10v4M12 17v.2"/>', 'stroke-width="2"'),
  quote: P('<path d="M7 7h4v4c0 3-1.5 5-4 6M14 7h4v4c0 3-1.5 5-4 6"/>'),
  palette: P('<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.1-1-1.4-1-2.5 0-.9.7-1.6 1.7-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3Z"/><circle cx="7.5" cy="11" r="1.1"/><circle cx="10" cy="7" r="1.1"/><circle cx="15" cy="7.2" r="1.1"/>'),
};

/* ---------------- Constants ---------------- */
const COLORS = [
  { id: 'cow', name: '奶牛猫' }, { id: 'orange', name: '橘猫' }, { id: 'silver', name: '银渐层' },
  { id: 'calico', name: '三花猫' }, { id: 'blue', name: '蓝猫' },
];
const POSES = { sit: '静静坐着，看着你', paw: '抬起爪子跟你打招呼', stretch: '伸了个长长的懒腰', nap: '蜷起来打了个盹' };
const TONES = [
  { id: 'quiet', name: '安静的观察者', desc: '话少，但都听进去了', line: '好，今天这句就够了。' },
  { id: 'witty', name: '机灵的同桌', desc: '会接梗，也知道什么时候闭嘴', line: '收到。这句我先替你折好，放兜里。' },
  { id: 'steady', name: '可靠的搭档', desc: '先把事情理清楚，再陪你做', line: '明白。先记下，要动手时叫我。' },
];
const STATUS = {
  draft:       { label: '电子原件', tone: 'neutral', title: '电子原件', desc: '还在手机里。确认内容后，再交给打印机。' },
  queued:      { label: '等待发送', tone: 'progress', title: '等待发送', desc: '已排进工位的打印队列。' },
  sending:     { label: '正在发送', tone: 'progress', title: '正在发送', desc: '正经由蓝牙把位图送给 X18，电子原件随时可看。' },
  received:    { label: '已送出', tone: 'ok', title: '已送出', desc: '打印驱动已接收这张小票。' },
  interrupted: { label: '请检查实物', tone: 'warn', title: '发送中断 · 请检查实物', desc: '途中断开了。先看看纸是否已经出来，避免重复出纸。' },
  confirmed:   { label: '已出纸', tone: 'ok', title: '已确认出纸', desc: '这张纸在你手边了。电子版会一直留在信匣。' },
  failed:      { label: '发送失败', tone: 'bad', title: '发送失败', desc: '打印机没有响应。电子版完好，可以稍后再发。' },
  expired:     { label: '已过发送时段', tone: 'neutral', title: '已过发送时段', desc: '错过了预定的递纸时刻，没有自动出纸。' },
};
const VOICE_SAMPLES = [
  {
    id: 'v1', title: '口语改口 + 清单', tag: '14″ · 含时间修正', sec: 14,
    text: '呃那个，今天下午三点半，哦不对改四点吧，得把外壳图纸发给打样厂，顺便问一下卡扣能不能加厚零点二，对了今晚回家别忘了买猫粮啊'
  },
  {
    id: 'v2', title: '吐槽夹带进度汇报', tag: '11″ · 过滤情绪', sec: 11,
    text: '今天真累啊不想说话了，不过汇报一下进度吧，那个外壳差不多干到百分之四十了，哦刚改完一版算四十五吧，程序已经八十了，剩下的明天再弄'
  },
  {
    id: 'v3', title: '两栏取舍 + 顺嘴成笺', tag: '12″ · 自动出草稿', sec: 12,
    text: '这周事太多了，先把要做和可以放下的分一下吧，要做的就是交图纸和约打样，可以放下的呢，重写首页和换配色先别管了，帮我整理成一张纸'
  }
];

const catSrc = (c, p = 'sit') => `assets/cats/${c}-${p}.png`;
const colorName = (id) => (COLORS.find((c) => c.id === id) || COLORS[0]).name;
const toneOf = (id) => TONES.find((t) => t.id === id) || TONES[1];

/* ---------------- State ---------------- */
const nativeEditor=!!window.webkit?.messageHandlers?.paperDraft;
const now = () => Date.now();
const H = 3600e3, D = 24 * H;
const KEY = 'dearbit.ui.v031.' + Desk.mode;
let preferences = {};
try { preferences = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
const state = {
  cat: {name:'鱼鱼', color:'cow', tone:'quiet', callMe:'你'}, letters:[], chat:[], memories:[], reminders:[],
  proposal:null, proactive:[], delivery:[], quiet:{from:'22:00',to:'08:00'}, paperLimit:2, pauseToday:false,
  prefs:{theme:'system',reduce:false,haptics:true,...preferences.prefs,simOffline:true}, paired:true,
  printer:{paired:false,name:'未配置'}, gatewayUrl:Desk.title, unread:0
};
const save = () => {try {localStorage.setItem(KEY, JSON.stringify({welcomed:preferences.welcomed,prefs:{theme:state.prefs.theme,reduce:state.prefs.reduce,haptics:state.prefs.haptics}}));} catch {}};

/* runtime (not persisted) */
const rt = { chatSelect:false, selectedMsgs:new Set(), detailShowTl:false, tab: 'home', mode: 'chat', pose: 'sit', poseTimer: 0, tapCount: 0, tapTimer: 0, idleTimer: 0, typing: false, writing: false, filter: 'all', query: '', visibleLetters: 40, detail: null, printing: null, sheet: null };

/* ---------------- Utilities ---------------- */
function haptic(kind = 'light') {
  if (!state.prefs.haptics || !navigator.vibrate) return;
  try { navigator.vibrate(kind === 'heavy' ? 22 : kind === 'success' ? [10, 60, 14] : kind === 'warn' ? [16, 80, 16] : 8); } catch {}
}
const pad2 = (n) => String(n).padStart(2, '0');
const hm = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
function fmtWhen(ts) {
  const d = new Date(ts), n = new Date();
  const day0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  if (ts >= day0) return `今天 ${hm(d)}`;
  if (ts >= day0 - D) return `昨天 ${hm(d)}`;
  if (ts >= day0 - 6 * D) return `周${'日一二三四五六'[d.getDay()]} ${hm(d)}`;
  return `${d.getMonth() + 1}月${d.getDate()}日 ${hm(d)}`;
}
const fmtStamp = (ts) => { const d = new Date(ts); return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())} ${hm(d)}`; };
const isPrinterReady = () => state.paired && state.printer.paired && !state.prefs.simOffline;
const reduceMotion = () => state.prefs.reduce || matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------------- Paper renderer (384px 单色位图的 DOM 版本) ---------------- */
function paperHTML(L) {
  if (L.image) return `<img class="paper agent-receipt" alt="${esc(L.title)} 小票原图" src="${esc(L.image)}">`;
  const b = (L.blocks || []).map((k) => {
    switch (k.type) {
      case 'title': return `<div class="p-title">${esc(k.text)}</div>`;
      case 'text': return `<p class="p-text">${esc(k.text)}</p>`;
      case 'progress': return `<div class="p-prog"><div class="l"><span>${esc(k.label)}</span><span>${k.value}%</span></div><div class="p-bar"><b style="width:${k.value}%"></b></div></div>`;
      case 'check': return `<ul class="p-check">${k.items.map((i) => `<li class="${i.done ? 'done' : ''}"><i></i><span>${esc(i.t)}</span></li>`).join('')}</ul>`;
      case 'cols': return `<div class="p-cols"><div><b>${esc(k.left.h)}</b>${esc(k.left.t).replace(/\n/g, '<br>')}</div><div><b>${esc(k.right.h)}</b>${esc(k.right.t).replace(/\n/g, '<br>')}</div></div>`;
      case 'stamp': return `<div class="p-stamp">${esc(k.text)}</div>`;
      case 'rule': return `<hr class="p-rule">`;
      default: return '';
    }
  }).join('');
  return `<div class="paper"><div class="p-head"><span>Dearbit. / 纸念</span><span>No.${String(L.no).padStart(4, '0')}</span></div>${b}<div class="p-foot"><span>— ${esc(state.cat.name)}</span><span>${fmtStamp(L.t)}</span></div></div>`;
}
const paperThumb = (L, w, maxh) => `<div class="paper-wrap" data-w="${w}" ${maxh ? `data-maxh="${maxh}"` : ''}>${paperHTML(L)}</div>`;
function fitPapers(root = document) {
  $$('.paper-wrap[data-w]', root).forEach((wrap) => {
    const p = wrap.firstElementChild; const w = +wrap.dataset.w; const s = w / 384;
    if (p.tagName === 'IMG' && !p.complete) p.onload = () => fitPapers(wrap.parentElement || document);
    p.style.transform = `scale(${s})`; wrap.style.width = w + 'px';
    let h = p.offsetHeight * s; if (wrap.dataset.maxh) h = Math.min(h, +wrap.dataset.maxh);
    wrap.style.height = h + 'px';
  });
}
const excerpt = (L) => {
  const parts = [];
  if(L.body) return L.body.replace(/\n/g,' · ');
  if(L.image) return L.source==='auto_paper'?'定时来信 · 电子原件':'384 像素 · 小票原图';
  L.blocks.forEach((k) => {
    if (k.type === 'text') parts.push(k.text.replace(/\n/g, ' '));
    if (k.type === 'progress') parts.push(`${k.label} ${k.value}%`);
    if (k.type === 'check') parts.push(k.items.map((i) => i.t).join(' · '));
    if (k.type === 'cols') parts.push(`${k.left.h}：${k.left.t.replace(/\n/g, '、')}`);
  });
  return parts.join(' · ') || '一张纸条';
};
const chip = (status) => { const s = STATUS[status]; return `<span class="chip ${s.tone}"><i></i>${s.label}</span>`; };

/* ---------------- Theme & scale ---------------- */
function applyTheme() {
  const t = state.prefs.theme;
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.classList.toggle('reduce', reduceMotion());
  $('meta[name=theme-color]').content = dark ? '#121210' : '#F4F1EA';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
function fitDevice() {
  const s = Math.min(1, (innerHeight - 32) / 876, (innerWidth - 32) / 417);
  document.documentElement.style.setProperty('--device-scale', s.toFixed(3));
}
addEventListener('resize', fitDevice);
function tickClock() { const el = $('#sbTime'); if (el) { const d = new Date(); el.textContent = `${d.getHours()}:${pad2(d.getMinutes())}`; } }

/* =========================================================
   Dynamic Island
   ========================================================= */
const island = {
  el: null, inner: null, timer: 0,
  set(mode, html = '') {
    clearTimeout(this.timer);
    this.el.className = 'island ' + (mode === 'idle' ? '' : mode);
    const sb = $('#statusbar');
    if (sb) {
      sb.classList.toggle('compact-island', mode === 'compact');
      sb.classList.toggle('hide-sb', mode === 'expanded');
    }
    if (mode === 'idle') { setTimeout(() => { if (!this.el.classList.contains('compact') && !this.el.classList.contains('expanded')) this.inner.innerHTML = ''; }, 300); }
    else this.inner.innerHTML = html;
  },
  flash(html, ms = 2600, after = 'idle', afterHtml = '') {
    this.set('expanded', html);
    this.timer = setTimeout(() => this.set(after, afterHtml), ms);
  },
};

/* =========================================================
   HUD toast
   ========================================================= */
let hudTimer = 0;
function hud(text, icon = I.checkCircle, action) {
  const el = $('#hud');
  el.innerHTML = `${icon || ''}<span>${esc(text)}</span>${action ? `<button style="color:var(--accent);font-weight:600;margin-left:6px;pointer-events:auto" id="hudAct">${esc(action.label)}</button>` : ''}`;
  el.style.pointerEvents = action ? 'auto' : 'none';
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  if (action) $('#hudAct').onclick = () => { action.fn(); el.classList.remove('show'); };
  clearTimeout(hudTimer); hudTimer = setTimeout(() => el.classList.remove('show'), action ? 4200 : 2200);
}

/* =========================================================
   Tab bar
   ========================================================= */
function renderTabbar() {
  const tabs = [
    { id: 'home', label: '陪伴', icon: I.paw, on: I.pawFill },
    { id: 'letters', label: '信匣', icon: I.tray, on: I.trayFill },
    { id: 'settings', label: '设置', icon: I.gear, on: I.gear },
  ];
  $('#tabbar').innerHTML = tabs.map((t) => `<button class="tab ${rt.tab === t.id ? 'active' : ''}" data-act="tab" data-tab="${t.id}">${rt.tab === t.id ? t.on : t.icon}<span>${t.label}</span>${t.id === 'letters' ? `<span class="badge ${state.unread ? 'show' : ''}" id="lettersBadge">${state.unread || ''}</span>` : ''}</button>`).join('');
}
function switchTab(id) {
  if (rt.tab === id) { // 再次点击：回到顶部（iOS 习惯）
    const sc = $(`#page-${id} .scroll`); sc && sc.scrollTo({ top: 0, behavior: 'smooth' }); return;
  }
  rt.tab = id; haptic();
  $$('.page').forEach((p) => p.classList.toggle('active', p.dataset.page === id));
  if (id === 'letters' && state.unread) { state.unread = 0; save(); }
  renderTabbar();
  if (id === 'letters') renderLetters();
  if (id === 'settings') renderSettings();
}

/* =========================================================
   HOME · 陪伴
   ========================================================= */
function renderHome() {
  $('#page-home').innerHTML = `
    <div class="scroll home-scroll" id="homeScroll">
      <div class="home-top">
        <div class="wordmark">纸念<small>Dearbit.</small></div>
        <div id="statusSlot"></div>
      </div>
      <div id="bannerSlot"></div>
      <div class="cat-stage" id="catStage">
        <div class="floor"></div>
        <div class="cat-wrap breathe" id="catWrap" role="button" aria-label="摸摸小猫"></div>
        <div class="hearts" id="hearts"></div>
        <div class="zzz" id="zzz" hidden><span>z</span><span>z</span><span>z</span></div>
      </div>
      <div class="cat-id"><div class="name" id="catName"></div><div class="pose" id="catPose"></div></div>
      <div id="replySlot"></div>
      <div id="proposalSlot"></div>
    </div>
    <div class="composer" id="composer"></div>`;
  buildCat();
  updateStatus(); updateBanner(); updateReply(); updateProposal();  updateComposer(true);
  bindCat();
}
function buildCat() {
  const w = $('#catWrap'); if (!w) return;
  w.innerHTML = ['sit', 'paw', 'stretch', 'nap'].map((p) => `<img src="${catSrc(state.cat.color, p)}" data-pose="${p}" class="${p === rt.pose ? 'cur' : 'hide'}" alt="">`).join('');
  $('#catName').textContent = state.cat.name;
  setPoseText();
}
function setPoseText() {
  const el = $('#catPose'); if (!el) return;
  const txt = rt.writing ? '正低头写着什么…' : rt.typing ? '歪着头想了想…' : POSES[rt.pose];
  if (el.dataset.t === txt) return; el.dataset.t = txt;
  el.innerHTML = `<span>${esc(txt)}</span>`;
}
function setPose(p, { hold = 1800, silent = false } = {}) {
  const w = $('#catWrap'); if (!w) { rt.pose = p; return; }
  clearTimeout(rt.poseTimer);
  const changed = rt.pose !== p; rt.pose = p;
  $$('img', w).forEach((im) => { const on = im.dataset.pose === p; im.classList.toggle('cur', on); im.classList.toggle('hide', !on); });
  w.className = `cat-wrap breathe pose-${p}`;
  $('#catStage').className = `cat-stage pose-${p}`;
  if (changed && !reduceMotion()) { w.classList.add('pop'); setTimeout(() => w.classList.remove('pop'), 560); }
  $('#zzz').hidden = p !== 'nap';
  setPoseText();
  if (!silent && changed) haptic();
  if (p !== 'sit' && hold) rt.poseTimer = setTimeout(() => setPose('sit', { silent: true }), hold);
  armIdle();
}
function armIdle() { // 很久不理它，就自己打个盹 —— 有分寸的陪伴
  clearTimeout(rt.idleTimer);
  rt.idleTimer = setTimeout(() => { if (rt.pose === 'sit' && rt.tab === 'home' && !rt.typing && !rt.writing) setPose('nap', { hold: 0, silent: true }); }, 45000);
}
function hearts(x, y, n = 3) {
  if (reduceMotion()) return;
  const box = $('#hearts');
  for (let i = 0; i < n; i++) {
    const h = document.createElement('div'); h.className = 'heart'; h.innerHTML = I.heart;
    h.style.left = x - 11 + (Math.random() * 30 - 15) + 'px'; h.style.top = y - 11 + 'px';
    h.style.setProperty('--dx1', (Math.random() * 20 - 10) + 'px');
    h.style.setProperty('--dx', (Math.random() * 80 - 40) + 'px');
    h.style.setProperty('--rot', (Math.random() * 40 - 20) + 'deg');
    h.style.animationDelay = i * 90 + 'ms';
    if (Math.random() > .5) h.style.color = 'var(--accent)';
    box.appendChild(h); setTimeout(() => h.remove(), 1400);
  }
}
function bindCat() {
  const w = $('#catWrap'); let lp = 0, start = null, longFired = false;
  const down = (e) => {
    longFired = false; start = { x: e.clientX, y: e.clientY };
    w.classList.add('squish');
    lp = setTimeout(() => { longFired = true; w.classList.remove('squish'); haptic('heavy'); openCatMenu(); }, 480);
  };
  const up = (e) => {
    clearTimeout(lp); w.classList.remove('squish');
    if (longFired || !start) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) return;
    start = null;
    const r = $('#catStage').getBoundingClientRect(); const s = r.width / $('#catStage').offsetWidth;
    petCat((e.clientX - r.left) / s, (e.clientY - r.top) / s);
  };
  w.addEventListener('pointerdown', down);
  w.addEventListener('pointerup', up);
  w.addEventListener('pointerleave', () => { clearTimeout(lp); w.classList.remove('squish'); });
  w.addEventListener('contextmenu', (e) => e.preventDefault());
}
function petCat(x, y) {
  if (rt.pose === 'nap') { setPose('sit'); hearts(x, y, 1); return; } // 轻轻叫醒
  rt.tapCount++; clearTimeout(rt.tapTimer);
  rt.tapTimer = setTimeout(() => (rt.tapCount = 0), 1800);
  if (rt.tapCount >= 3) { rt.tapCount = 0; setPose('stretch'); hearts(x, y, 5); }
  else { setPose('paw'); hearts(x, y, 2); }
}
function openCatMenu() {
  const wrap = $('#catWrap'); const scr = $('#screen'); const sr = scr.getBoundingClientRect(); const k = sr.width / scr.offsetWidth;
  const r = wrap.getBoundingClientRect();
  const w = r.width / k;
  const x = (r.left - sr.left) / k;
  const rawY = (r.top - sr.top) / k;
  const y = Math.max(66, Math.min(rawY, scr.offsetHeight - w - 210));
  const menuTop = Math.min(y + w - 4, scr.offsetHeight - 215);
  const layer = $('#overlayLayer');
  layer.innerHTML = `<div class="ctx-scrim" data-act="ctx-close"></div>
    <img class="ctx-lift" src="${catSrc(state.cat.color, rt.pose)}" style="left:${x}px;top:${y}px;width:${w}px;height:${w}px">
    <div class="ctx-menu" style="left:${(scr.offsetWidth - 250) / 2}px;top:${menuTop}px">
      <button data-act="cat-pose" data-pose="stretch">伸个懒腰 ${I.stretch}</button>
      <button data-act="cat-pose" data-pose="nap">打个盹 ${I.zz}</button>
      <button data-act="cat-pose" data-pose="paw">招招手 ${I.paw}</button>
      <button data-act="open-appearance">换个样子 ${I.palette}</button>
    </div>`;
  requestAnimationFrame(() => { $('.ctx-scrim', layer).classList.add('in'); $('.ctx-menu', layer).classList.add('in'); $('.ctx-lift', layer).style.transform = 'scale(1.06)'; });
}
function closeOverlay() {
  const layer = $('#overlayLayer'); const s = $('.ctx-scrim', layer); if (!s) return;
  s.classList.remove('in'); $('.ctx-menu', layer)?.classList.remove('in'); const l = $('.ctx-lift', layer); if (l) { l.style.transition = 'transform .3s, opacity .3s'; l.style.transform = 'scale(1)'; l.style.opacity = '0'; }
  setTimeout(() => (layer.innerHTML = ''), 300);
}

function updateStatus() {
  const el = $('#statusSlot'); if (!el) return;
  el.innerHTML = `<button class="status-pill pressable" data-act="open-status"><span class="sp"><i class="${state.prefs.simOffline ? 'warn' : 'on'}"></i>${esc(Desk.label)}</span></button>`;
}
function updateBanner() {
  $('#bannerSlot').innerHTML = state.prefs.simOffline ? '<div class="banner">正在连接 Agent，写好的草稿可以继续保留。</div>' : '';
}

function lastOf(from) { for (let i = state.chat.length - 1; i >= 0; i--) if (state.chat[i].from === from) return state.chat[i]; }
function updateReply() {
  const el = $('#replySlot'); if (!el) return;
  const last = lastOf('cat'); const me = lastOf('me');
  if(!last && !rt.typing){el.replaceChildren();return;}
  const av = `background-image:url(${catSrc(state.cat.color)})`;
  const showYou = me && (rt.typing || (last && !last.proactive && me.t <= last.t));
  const label = last?.proactive ? '主动来找你' : '最近一次回复';
  const vBadge = showYou && me.voiceSec ? `<span class="v-badge">${I.mic}${me.voiceSec}″</span>` : '';
  const content = rt.typing ? `<div class="typing"><i></i><i></i><i></i></div>`
    : `<p>${esc(last ? last.text : '在这儿。')}</p><div class="meta"><span>${last ? fmtWhen(last.t) : ''} · ${label}</span><span>完整对话${I.chevR}</span></div>`;
  const canDistill = state.paired && showYou && !rt.typing && me.text && !me.text.startsWith('✉︎');
  el.innerHTML = `<div class="reply"><div class="av" style="${av}"></div>
    <div class="bubble-wrap">
      <button class="bubble pressable" data-act="open-chat">${showYou ? `<div class="you">${vBadge}${esc(state.cat.callMe)}：${esc(me.text)}</div>` : ''}<div class="fade-swap">${content}</div></button>
      ${canDistill ? `<div class="reply-foot"><button class="pill-mini" data-act="distill-msg" data-id="${me.id}">${I.note}把刚才那句整理成便笺</button></div>` : ''}
    </div></div>`;
}
function updateProposal() {
  const el = $('#proposalSlot'); if (!el) return;
  const p = state.proposal;
  el.innerHTML = p ? `<div class="proposal"><div class="ph">${I.book}${p.kind==='remind'?'要设置这个提醒吗？':esc(state.cat.name)+'想记住一件事'}</div><p>「${esc(p.text)}」</p>
    <div class="pa"><button class="btn btn-tinted" data-act="proposal-skip">略过</button><button class="btn btn-accent" data-act="proposal-ok">${p.kind==='remind'?'设置提醒':'记住'}</button></div></div>` : '';
}
function updateComposer(force) {
  const el = $('#composer'); if (!el) return;
  const key = `${state.paired}|${state.prefs.simOffline}|${state.chat.length>0}`;
  if (!force && el.dataset.key === key) return; el.dataset.key = key;
  if (!state.paired) {
    el.innerHTML = `<button class="pair-cta pressable" data-act="open-pair">${I.laptop}配对工位，开始和${esc(state.cat.name)}说话</button>`; return;
  }
  const dis = state.prefs.simOffline;
  const hint = !state.chat.length && !dis
    ? `<div class="first-hint"><span>点右侧 <b>麦克风</b> 随口说，聊完再一键整理成纸条</span><button data-act="open-voice">试一段语音</button></div>`
    : '';
  el.innerHTML = `${hint}<div id="modeHint"></div>
    <div class="composer-inner">
      <button class="cmp-mode ${rt.mode === 'note' ? 'on' : ''}" data-act="toggle-mode" aria-label="写便笺">${I.envelope}</button>
      <div class="cmp-field ${rt.mode === 'note' ? 'note' : ''} ${dis ? 'disabled' : ''}" id="cmpField">
        <textarea id="cmpInput" rows="1" placeholder=""></textarea>
        <div class="cmp-action">
          <button class="cmp-mic" id="cmpMic" data-act="open-voice" aria-label="语音输入">${I.mic}</button>
          <button class="cmp-send" id="cmpSend" data-act="send" aria-label="发送">${I.arrowUp}</button>
        </div>
      </div>
    </div>`;
  const ta = $('#cmpInput');
  ta.addEventListener('input', () => { autoGrow(ta); syncSend(); });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendFromComposer(); } });
  applyMode();
}
function autoGrow(ta) { ta.style.height = '44px'; ta.style.height = Math.min(110, ta.scrollHeight) + 'px'; }
function syncSend() {
  const ta = $('#cmpInput'); if (!ta) return;
  const has = ta.value.trim().length > 0;
  $('#cmpSend').classList.toggle('show', has);
  $('#cmpMic').classList.toggle('hide', has);
  $('#cmpSend').disabled=state.prefs.simOffline||Desk.busy;
}
function applyMode() {
  const f = $('#cmpField'), ta = $('#cmpInput'); if (!f) return;
  const note = rt.mode === 'note';
  f.classList.toggle('note', note);
  $('.cmp-mode').classList.toggle('on', note);
  $('.cmp-mode').innerHTML = note ? I.envelopeOpen : I.envelope;
  const mh = $('#modeHint');
  if (mh) mh.innerHTML = note ? `<div class="mode-hint">${I.note}<span>写一张便笺 · 发送后可直接在纸面上微调</span></div>` : '';
  ta.placeholder = state.prefs.simOffline ? '正在重连…' : note ? '写下或说出要留在纸上的事…' : `和${state.cat.name}说点什么`;
  syncSend();
}
function sendFromComposer() {
  const input=$('#cmpInput'); if(!input?.value.trim() || state.prefs.simOffline)return;
  if(rt.mode==='note'){openDistillSheet(input.value.trim(),{source:'note',input});return;}
  submitComposer(input,'chat');
}
async function submitComposer(input, event, seconds=0) {
  const draft=input?.value || ''; const text=draft.trim();
  if (!text || Desk.busy || state.prefs.simOffline) return;
  if (text.length>2000) { hud('请把消息缩短到 2000 字以内', I.warn); return; }
  rt.writing=event==='letter'; rt.typing=!rt.writing;
  if (rt.writing) setPose('paw', {hold:0, silent:true});
   updateReply(); renderChatMessages(); setPoseText();
  try {
    const result=await Desk.turn(text,event,seconds);
    if (input.value===draft) { input.value=''; autoGrow(input); syncSend(); $('#chatSend')?.classList.toggle('show', !!$('#chatInput')?.value.trim()); }
    await refreshDesk();
    if (result.letter) {
      const letter=state.letters.find(l=>l.id===result.letter);
      if (letter) { haptic('success'); hud('写好了 · '+letter.title,I.envelope,{label:'拆信',fn:()=>{closeSheet();openLetter(letter.id);}}); }
    }
    return true;
  } catch(e) { hud(e.message, I.warn);return false; }
  finally { rt.writing=false; rt.typing=false; setPose('sit',{silent:true}); updateReply(); renderChatMessages(); setPoseText(); syncSend(); }
}

let voiceRec = null;
let voiceTimer = 0;
let voiceStreamTimer = 0;
function stopVoiceCapture() {
  clearInterval(voiceTimer); clearInterval(voiceStreamTimer);
  if(nativeEditor)nativeRequest('record-stop').catch(()=>{});
  if (voiceRec) { const prev=voiceRec;voiceRec=null;prev.onend=prev.onerror=prev.onresult=null;try { prev.stop(); } catch {} }
}
function openVoiceSheet(fromChat = false) {
  if (!state.paired) { openPair(); return; }
  if (state.prefs.simOffline) { hud('工位离线，暂不能发送', I.warn); return; }
  let sec = 0, recording = false;
  const bars = Array.from({ length: 18 }, (_, i) => `<i style="--h:${12 + ((i * 11) % 24)}px;animation-delay:${(i % 6) * 110}ms"></i>`).join('');
  openSheet({
    title: '语音说话', id: 'voice', large: true,
    left: `<button class="cancel" data-act="sheet-close">取消</button>`, right: '<span></span>',
    onClose: stopVoiceCapture,
    html: `<div class="voice-box">
      <div class="v-stage">
        <div class="v-status" id="vStatus"><i></i><span>点麦克风开口，或试下方的示例文本</span></div>
        <div class="v-time" id="vTime">0:00</div>
        <div class="wave" id="vWave">${bars}</div>
        <textarea class="v-transcript" id="vText" placeholder="你说的原话会实时转写在这里，口癖和改口都不用管…"></textarea>
        <div class="v-ctrl">
          <button class="v-rec-btn" id="vRecBtn" data-act="voice-toggle" aria-label="开始录音">${I.mic}</button>
        </div>
        <div class="v-actions" id="vActions" style="display:none">
          <button class="btn btn-tinted" data-act="voice-send-chat" data-fromchat="${fromChat ? '1' : ''}">发给${esc(state.cat.name)}</button>
          <button class="btn btn-primary" data-act="voice-distill">${I.note}整理成便笺</button>
        </div>
      </div>
      <div class="v-samples">
        <div class="v-samples-h"><span>试试自然口语（含口癖 / 改口 / 吐槽）</span><span>示例转写回放</span></div>
        ${VOICE_SAMPLES.map((s) => `<button class="v-sample" data-act="voice-sample" data-sid="${s.id}"><b>${esc(s.title)}<span>${esc(s.tag)}</span></b><p>“${esc(s.text)}”</p></button>`).join('')}
      </div>
    </div>`,
    onMount: (sheet) => {
      sheet._voice = { sec: 0, recording: false };
      const syncBtns = () => {
        const has = ($('#vText')?.value || '').trim().length > 0;
        const a = $('#vActions'); if (a) a.style.display = has && !recording ? 'grid' : 'none';
      };
      $('#vText').addEventListener('input', syncBtns);
      sheet._setRec = (on, label) => {
        recording = on; sheet._voice.recording = on;
        $('#vRecBtn')?.classList.toggle('rec', on);
        if ($('#vRecBtn')) $('#vRecBtn').innerHTML = on ? I.stop : I.mic;
        $('#vWave')?.classList.toggle('rec', on);
        const st = $('#vStatus');
        $('#vRecBtn')?.setAttribute('aria-label',on?'结束录音':'开始录音');
        if (st) { st.classList.toggle('rec', on); $('span', st).textContent = label || (on ? '正在听你说… 再点一下结束' : '已转写，可以聊聊或直接整理成便笺'); }
        syncBtns();
      };
      sheet._toggleReal = () => {
        if (recording) {
          if(voiceRec){try{voiceRec.stop();}catch{stopVoiceCapture();sheet._setRec(false);}}
          else {stopVoiceCapture();sheet._setRec(false);}
          haptic();return;
        }
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if(nativeEditor){
          sec=0;sheet._voice.sec=0;sheet._setRec(true,'正在请求听写…');
          window.receiveDictation=(text,ended)=>{if(!document.body.contains(sheet))return;
            if(text){$('#vText').value=text;syncBtns();}if(ended){clearInterval(voiceTimer);sheet._setRec(false);}
          };
          nativeRequest('record-start').then(()=>{if(!document.body.contains(sheet)||!recording)return;
            sheet._setRec(true);voiceTimer=setInterval(()=>{sheet._voice.sec=++sec;$('#vTime').textContent=Math.floor(sec/60)+':'+pad2(sec%60);},1000);
          }).catch(e=>{if(document.body.contains(sheet))sheet._setRec(false,e.message);});
          return;
        }
        if (!SR) {
          hud('可用系统键盘听写、输入原话或选择下方示例', I.mic);
          return;
        }
        sec = 0; $('#vTime').textContent = '0:00';
        sheet._setRec(true, '正在实时聆听…'); haptic('heavy');
        voiceTimer = setInterval(() => { sec++; sheet._voice.sec = sec; $('#vTime').textContent = `0:${pad2(sec)}`; }, 1000);
        try {
          voiceRec = new SR(); voiceRec.lang = 'zh-CN'; voiceRec.continuous = true; voiceRec.interimResults = true;
          voiceRec.onresult = (ev) => {
            let txt = ''; for (let i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript;
            if ($('#vText')) { $('#vText').value = txt; syncBtns(); }
          };
          voiceRec.onerror = () => { stopVoiceCapture(); sheet._setRec(false, '未获取到麦克风，可点下方示例体验'); };
          voiceRec.onend = () => { stopVoiceCapture(); if(document.body.contains(sheet))sheet._setRec(false); };
          voiceRec.start();
        } catch { stopVoiceCapture(); sheet._setRec(false, '可点下方示例体验'); }
      };
      sheet._playSample = (sid) => {
        stopVoiceCapture();
        const sp = VOICE_SAMPLES.find((x) => x.id === sid); if (!sp) return;
        const ta = $('#vText'); ta.value = '';
        sec = 0; sheet._voice.sec = sp.sec; $('#vTime').textContent = '0:00';
        sheet._setRec(true, '正在回放示例转写…'); haptic();
        let idx = 0;
        const totalSteps = Math.max(12, Math.ceil(sp.text.length / 3));
        const stepMs = Math.max(28, Math.floor(1100 / totalSteps));
        voiceStreamTimer = setInterval(() => {
          idx += 3;
          if (!document.body.contains(ta)) { stopVoiceCapture(); return; }
          ta.value = sp.text.slice(0, idx);
          ta.scrollTop = ta.scrollHeight;
          const progSec = Math.min(sp.sec, Math.max(1, Math.round((idx / sp.text.length) * sp.sec)));
          $('#vTime').textContent = `0:${pad2(progSec)}`;
          if (idx >= sp.text.length) {
            stopVoiceCapture();
            sheet._setRec(false, `已转写 ${sp.sec}″ 语音 · 可直接发给${state.cat.name}或整理成便笺`);
            haptic('success');
          }
        }, stepMs);
      };
    }
  });
}

/* =========================================================
   Distill & Editable 384px Paper Sheet (AI 整理 + 可微调纸面)
   ========================================================= */
async function openDistillSheet(rawText, { source = 'voice', voiceSec = 0, input = null } = {}) {
  if(!rawText.trim()||rawText.length>4000){hud('单次整理限 1–4000 字，请减少选中的消息。',I.warn);return;}
  let verbosity = 'concise';
  let submitID=uid()+uid(), priorPayload='', saving=false;
  const versions=new Map();
  let editedText=null;
  let showOrig = false;
  let result = distillVoiceToNote(rawText, { layout: 'auto', verbosity });
  let curLayout = result.layout;
  let draft = cloneDraft(result);

  function cloneDraft(r) {
    return { title: r.title, layout: r.layout, blocks: JSON.parse(JSON.stringify(r.blocks)), cleanups: [...r.cleanups], hasProgress: r.hasProgress };
  }

  openSheet({
    title: '整理成便笺', id: 'distill', large: true,
    left: `<button class="cancel" data-act="sheet-close">取消</button>`, right: '<span></span>',
    html: `<div class="distill-loading"><div class="pen"><i></i><i></i><i></i><i></i></div><b>正在去口癖、整理版式…</b><p>只做减法，保留你的原词和数字</p></div>`,
    onMount: async (sheet) => {
      await wait(reduceMotion()?0:260);
      if (!document.body.contains(sheet)) return;
      renderEditor();
      sheet.insertAdjacentHTML('beforeend', `<div class="distill-foot">
        <button class="btn btn-tinted" data-act="distill-save">先存信匣</button>
        <button class="btn btn-primary" data-act="distill-print" ${isPrinterReady()?'':'disabled title="打印机未连接，可先存信匣"'}>${I.printer}交给打印机</button>
      </div>`);
    }
  });

  function readEditorToDraft() {
    const body = $('#sheetBody'); if (!body) return;
    const tIn = $('.pe-title', body);
    if (tIn) { draft.title = tIn.value.trim(); draft.blocks[0] = { type: 'title', text: draft.title }; }
    const checkBlk = draft.blocks.find((b) => b.type === 'check');
    if (checkBlk) {
      const vals = $$('.pe-item input', body).map((i) => i.value.trim());
      checkBlk.items = vals.map((t) => ({ t, done: false }));
    }
    $$('.pe-text',body).forEach(ta=>{draft.blocks[Number(ta.dataset.block)].text=ta.value.trim();});
    $$('.pe-cols',body).forEach(row=>{
      const column=draft.blocks[Number(row.dataset.block)];
      const heads=$$('input',row), texts=$$('textarea',row);
      column.left={h:heads[0].value.trim(),t:texts[0].value.trim()};
      column.right={h:heads[1].value.trim(),t:texts[1].value.trim()};
    });
    const progBlks = draft.blocks.filter((b) => b.type === 'progress');
    $$('.pe-prog', body).forEach((el, idx) => {
      if (progBlks[idx]) progBlks[idx].label = $('input.lbl', el).value.trim() || '进度';
    });
  }

  function rememberBody(){
    const lines=[];
    for(const block of draft.blocks){
      if(block.originalExcerpt || block.type==='title')continue;
      if(block.type==='check')lines.push(...block.items.map(i=>i.t));
      if(block.type==='progress')lines.push(block.label+' '+block.value+'%');
      if(block.type==='text'||block.type==='stamp')lines.push(block.text);
      if(block.type==='cols')lines.push(block.left.h+'：'+block.left.t,block.right.h+'：'+block.right.t);
    }
    editedText=lines.join('\n');
    versions.clear();
  }

  function renderEditor() {
    const body = $('#sheetBody'); if (!body) return;
    const blocksHTML = draft.blocks.slice(1).map((k, idx) => {
      const bIdx = idx + 1;
      if (k.type === 'check') {
        return `<div class="pe-items">${k.items.map((it, i) => `<div class="pe-item"><span class="box"></span><input value="${esc(it.t)}" data-pe-check="${i}" /><button class="pe-del" data-pe-del-check="${i}" aria-label="删除">${I.x}</button></div>`).join('')}</div>
          ${k.items.length < 7 ? `<button class="pe-add" data-pe-add-check="1">${I.plus}加一项</button>` : ''}`;
      }
      if (k.type === 'progress') {
        return `<div class="pe-prog" data-pe-prog="${bIdx}"><div class="pe-prog-top"><input class="lbl" aria-label="进度项目" value="${esc(k.label)}" /><button class="mini-step" data-pe-pstep="${bIdx}" data-d="-5">−</button><span class="pct">${k.value}%</span><button class="mini-step" data-pe-pstep="${bIdx}" data-d="5">+</button></div><div class="p-bar"><b style="width:${k.value}%"></b></div></div>`;
      }
      if (k.type === 'cols') {
        return `<div class="pe-cols" data-block="${bIdx}"><div><input value="${esc(k.left.h)}" /><textarea rows="3">${esc(k.left.t)}</textarea></div><div><input value="${esc(k.right.h)}" /><textarea rows="3">${esc(k.right.t)}</textarea></div></div>`;
      }
      if (k.type === 'stamp') return `<div class="pe-stamp">${esc(k.text)}</div>`;
      if (k.type === 'text') return `<textarea class="pe-text" rows="3" data-block="${bIdx}">${esc(k.text)}</textarea>`;
      return '';
    }).join('');

    const layoutOpts = draft.hasProgress
      ? [['progress', '进度'], ['check', '清单'], ['text', '短笺'], ['cols', '两栏']]
      : [['check', '清单'], ['text', '短笺'], ['cols', '两栏']];

    body.innerHTML = `
      <div class="cleanup-bar">
        <div class="cleanup-top">
          <div class="cleanup-tags">${draft.cleanups.map((c) => `<span class="cleanup-tag">${I.check}${esc(c)}</span>`).join('')}</div>
          <button class="cleanup-toggle" id="origToggle">${showOrig ? '收起原话' : '查看原话'}</button>
        </div>
        ${showOrig ? `<div class="orig-box">${voiceSec ? `🎙 ${voiceSec}″ 原话：` : '原话：'}“${esc(rawText)}”</div>` : ''}
      </div>
      <div class="paper-editor-wrap">
        <div class="paper-editor">
          <div class="pe-head"><span>Dearbit. / 纸念</span><span>No.${String(state.letters.length + 1).padStart(4, '0')}</span></div>
          <input class="pe-title" aria-label="便笺标题" value="${esc(draft.title)}" maxlength="32" />
          ${blocksHTML}
          <div class="pe-foot"><span>— ${esc(state.cat.name)}</span><span>${fmtStamp(now())}</span></div>
        </div>
      </div>
      <div class="pe-tip">点纸面任意文字可直接微调，保存后可看 384 像素原图</div>
      <div class="distill-tools">
        ${Desk.model?.mode==='deepseek'?'<button class="btn btn-tinted" id="modelDraft">用工位模型重新整理原话</button>':''}
        <div class="distill-row"><label>版式</label><div style="flex:1;max-width:240px">${segHTML('distillLayout', layoutOpts, curLayout)}</div></div>
        <div class="distill-row"><label>文字</label><div style="flex:1;max-width:240px">${segHTML('distillVerb', [['concise', '精简短笺'], ['original', '保留原话']], verbosity)}</div></div>
      </div>`;

    body.oninput=e=>{if(e.target.closest('.paper-editor')&&!e.target.matches('.pe-title')){readEditorToDraft();rememberBody();}};
    const modelBtn=$('#modelDraft');
    if(modelBtn)modelBtn.onclick=async()=>{
      modelBtn.disabled=true;
      try{
        const note=nativeEditor?await nativeRequest('distill',{payload:{raw:rawText}}):await Desk.write('letters/distill','POST',{raw:rawText});
        if(!document.body.contains(modelBtn))return;
        const blocks=[{type:'title',text:note.title}], checks=[];
        for(const b of note.blocks){
          if(b.kind==='check'){checks.push({t:b.text,done:false});if(checks.length===1)blocks.push({type:'check',items:checks});}
          else if(b.kind==='bar')blocks.push({type:'progress',label:b.text,value:b.value});
          else if(b.kind==='pair'){
            const col=text=>{const lines=text.split('\n');return {h:lines.length>1?lines.shift():'',t:lines.join('\n')};};
            blocks.push({type:'cols',left:col(b.text),right:col(b.right)});
          }else blocks.push({type:b.kind==='stamp'?'stamp':'text',text:b.text});
        }
        const hasProgress=blocks.some(b=>b.type==='progress');
        curLayout=hasProgress?'progress':checks.length?'check':blocks.some(b=>b.type==='cols')?'cols':'text';
        versions.clear();draft={title:note.title,layout:curLayout,blocks,cleanups:['工位模型草稿，请核对数字'],hasProgress};
        rememberBody();renderEditor();
      }catch(err){hud(err.message,I.warn);modelBtn.disabled=false;}
    };
    $('#origToggle').onclick = () => { readEditorToDraft(); showOrig = !showOrig; renderEditor(); haptic(); };
    $$('[data-pe-del-check]', body).forEach((b) => (b.onclick = () => {
      readEditorToDraft();
      const cb = draft.blocks.find((x) => x.type === 'check');
      if (cb && cb.items.length > 1) { cb.items.splice(+b.dataset.peDelCheck, 1); rememberBody(); renderEditor(); haptic(); }
      else hud('至少保留一行');
    }));
    const addBtn = $('[data-pe-add-check]', body);
    if (addBtn) addBtn.onclick = () => {
      readEditorToDraft();
      const cb = draft.blocks.find((x) => x.type === 'check');
      if (cb) { cb.items.push({ t: '新事项', done: false }); rememberBody(); renderEditor(); haptic(); $$('.pe-item input', body).pop()?.focus(); }
    };
    $$('[data-pe-pstep]', body).forEach((b) => (b.onclick = () => {
      readEditorToDraft();
      const blk = draft.blocks[+b.dataset.pePstep];
      if (blk) { blk.value = Math.max(0, Math.min(100, blk.value + +b.dataset.d)); rememberBody(); renderEditor(); haptic(); }
    }));

    const sh = $('#sheet');
    sh._onSeg = (name,val) => {
      readEditorToDraft();versions.set(curLayout+'|'+verbosity,cloneDraft(draft));
      const title=draft.title;
      if(name==='distillLayout')curLayout=val;
      if(name==='distillVerb')verbosity=val;
      draft=versions.get(curLayout+'|'+verbosity)||cloneDraft(distillVoiceToNote(editedText??rawText,{layout:curLayout,verbosity,originalText:rawText}));
      draft.title=title;draft.blocks[0].text=title;renderEditor();
    };
    sh._commit = async andPrint => {
      if(saving)return;
      readEditorToDraft();
      try {
        const note=driverNote(draft);
        const content=JSON.stringify(note);
        if(priorPayload && priorPayload!==content)submitID=uid()+uid();
        priorPayload=content;
        const payload={request_id:submitID,source,raw:rawText,seconds:voiceSec,note};
        if(nativeEditor){
          saving=true;await nativeRequest('save',{payload,andPrint});return;
        }
        saving=true;
        const res=await Desk.write('letters/compose','POST',payload);
        if(input && input.value.trim()===rawText){input.value='';autoGrow(input);syncSend();}
        closeSheet(true);
        await refreshDesk();
        if(andPrint){
          openLetter(res.letter);
          await printLetter(res.letter);
        }else hud('已存为电子原件',I.note,{label:'拆信',fn:()=>openLetter(res.letter)});
      }catch(err){hud(err.message,I.warn);}finally{saving=false;}
    };
  }
}

function bumpUnread(count=1) {
  if (rt.tab === 'letters') { renderLetters(); return; }
  state.unread = (state.unread || 0) + count; save();
  const b = $('#lettersBadge'); if (!b) return;
  b.textContent = state.unread; b.classList.add('show'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  haptic();
}

/* =========================================================
   Printing and user-requested retries
   ========================================================= */
const wasSent = status => status === 'received' || status === 'confirmed';
async function printLetter(id) {
  const letter=state.letters.find(l=>l.id===id);
  if (!letter || !isPrinterReady() || Desk.busy) return;
  if (letter.job) {
    if (!wasSent(letter.status) && !['failed','expired','interrupted'].includes(letter.status)) return;
    await updateDesk('jobs/'+letter.job+'/retry', 'POST', {attempt:letter.attempt});
  } else if (letter.status==='draft') {
    await updateDesk('letters/'+id+'/print');
  }
}
function confirmPrinted(id) {
  const l=state.letters.find(x=>x.id===id);
  if(l?.job && l.status==='interrupted') updateDesk('jobs/'+l.job+'/confirm','POST',{attempt:l.attempt});
}

function segHTML(name, opts, val) {
  const i = Math.max(0, opts.findIndex((o) => o[0] === val)); const n = opts.length;
  return `<div class="seg" data-seg="${name}"><span class="thumb" style="width:calc((100% - 4px)/${n});transform:translateX(${i * 100}%)"></span>${opts.map((o) => `<button class="${o[0] === val ? 'on' : ''}" data-act="seg" data-name="${name}" data-val="${o[0]}">${o[1]}</button>`).join('')}</div>`;
}
function moveSeg(btn) {
  const seg = btn.closest('.seg'); const btns = $$('button', seg); const i = btns.indexOf(btn);
  btns.forEach((b) => b.classList.toggle('on', b === btn));
  $('.thumb', seg).style.transform = `translateX(${i * 100}%)`;
  haptic();
}
function renderLettersShell() {
  $('#page-letters').innerHTML = `
    <div class="navbar" id="lettersNav"><div class="nb-title">信匣</div></div>
    <div class="ptr" id="ptr">${I.refresh}<span>下拉，从工位取新信</span></div>
    <div class="scroll letters-scroll" id="lettersScroll">
      <div class="large-title"><h1>信匣</h1><div class="sub" id="lettersSub"></div></div>
      <div class="archive-tools"><label class="archive-search">${I.search}<input id="letterSearch" type="search" aria-label="搜索标题或正文" placeholder="搜索标题或正文" autocomplete="off" enterkeyhint="search"></label><button class="widget-entry" data-act="widget-view" aria-label="小组件预览" title="小组件预览">${I.widget}</button></div>
      <div class="filter">${segHTML('filter', [['all', '全部'], ['favorite','收藏'], ['pending', '未送出'], ['done', '已送出']], rt.filter)}</div>
      <div id="lettersList"></div>
    </div>`;
  const search=$('#letterSearch');
  search.value=rt.query;
  search.addEventListener('input',()=>{rt.query=search.value;rt.visibleLetters=40;renderLetters();});
  bindLargeTitle($('#lettersScroll'), $('#lettersNav'));
  bindPTR($('#lettersScroll'), $('#ptr'));
}
function renderLetters() {
  if (!$('#lettersList')) renderLettersShell();
  const all = [...state.letters].sort((a, b) => b.t - a.t);
  const folded=v=>v.normalize('NFKC').toLocaleLowerCase();
  const terms=folded(rt.query.trim()).split(/\s+/).filter(Boolean);
  const matches = all.filter(l=>{
    if(rt.filter==='favorite' && !l.favorite || rt.filter==='pending' && wasSent(l.status) || rt.filter==='done' && !wasSent(l.status))return false;
    const content=folded(l.title+' '+l.body);
    return terms.every(t=>content.includes(t));
  });
  $('#lettersSub').textContent = terms.length ? `找到 ${matches.length} 封` : `${all.length} 封信`;
  if (!matches.length) {
    const title=terms.length?'没有找到这封信':rt.filter==='favorite'?'还没有收藏的信':all.length?'这里暂时没有信':'信匣还空着';
    const hint=terms.length?'试试纸条上的另一句话。':rt.filter==='favorite'?'拆开一封信，点右上角的书签即可收藏。':all.length?'可以切回「全部」查看其他信件。':'点陪伴页的信封，写下第一张便笺。';
    $('#lettersList').innerHTML = `<div class="empty"><div class="ill">${I.tray}</div><b>${title}</b><p>${hint}</p></div>`;
    return;
  }
  const n = new Date(); const day0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  const pinned=matches.filter(l=>l.pinned);
  const list=matches.filter(l=>!l.pinned).slice(0,rt.visibleLetters-pinned.length);
  const groups = [['置顶',pinned],['今天',list.filter(l=>l.t>=day0)],['这周',list.filter(l=>l.t<day0 && l.t>=day0-6*D)],['更早',list.filter(l=>l.t<day0-6*D)]];
  let idx = 0;
  $('#lettersList').innerHTML = groups.filter((g) => g[1].length).map(([h, ls]) => `<div class="month-h">${h}</div>` + ls.map((L) => `
    <div class="lrow" data-id="${L.id}" style="animation-delay:${Math.min(idx++, 8) * 35}ms">
      <div class="acts">${L.status==='draft' ? `<button class="a-print" data-act="row-print" data-id="${L.id}">${I.printer}打印</button>` : ''}<button class="a-del" data-act="row-open" data-id="${L.id}">${I.note}查看</button></div>
      <div class="front" role="button" tabindex="0" data-act="open-letter" data-id="${L.id}">
        <div class="thumbbox">${paperThumb(L, 66)}</div>
        <div class="info"><b>${L.favorite?'<span class="saved-mark" aria-label="已收藏">'+I.bookmark+'</span>':''}${esc(L.title)}</b><div class="ex">${esc(excerpt(L))}</div><div class="bt">${chip(L.status)}<span>${fmtWhen(L.t)}</span></div></div>
      </div>
    </div>`).join('')).join('');
  if(matches.length>rt.visibleLetters)$('#lettersList').insertAdjacentHTML('beforeend','<button class="resend-link archive-next" data-act="archive-next">显示更多信件</button>');
  fitPapers($('#lettersList'));
  $$('.lrow .front').forEach(bindSwipe);
}
function bindSwipe(front) {
  const reveal = front.parentElement.querySelectorAll('.acts button').length * 76;
  const threshold = reveal * .45;
  let sx = 0, sy = 0, dx = 0, base = 0, active = false, horiz = null;
  front.addEventListener('pointerdown', (e) => {
    $$('.lrow .front').forEach((f) => { if (f !== front && f.dataset.open) { f.style.transform = ''; delete f.dataset.open; } });
    sx = e.clientX; sy = e.clientY; base = front.dataset.open ? -reveal : 0; active = true; horiz = null; dx = 0;
  });
  front.addEventListener('pointermove', (e) => {
    if (!active) return;
    const mx = e.clientX - sx, my = e.clientY - sy;
    if (horiz === null && Math.hypot(mx, my) > 6) { horiz = Math.abs(mx) > Math.abs(my); if (horiz) { front.setPointerCapture(e.pointerId); front.classList.add('dragging'); } }
    if (!horiz) return;
    dx = mx; let x = base + dx; if (x > 0) x = x / 4; if (x < -reveal) x = -reveal + (x + reveal) / 3;
    front.style.transform = `translateX(${x}px)`;
  });
  const end = () => {
    if (!active) return; active = false; front.classList.remove('dragging');
    if (!horiz) return;
    front.dataset.swiped = '1'; setTimeout(() => delete front.dataset.swiped, 50);
    const x = base + dx;
    if (x < -threshold) { front.style.transform = `translateX(-${reveal}px)`; front.dataset.open = '1'; if (!base) haptic(); }
    else { front.style.transform = ''; delete front.dataset.open; }
  };
  front.addEventListener('pointerup', end); front.addEventListener('pointercancel', end);
}

function bindLargeTitle(sc, nav) {
  const h1 = $('.large-title h1', sc);
  sc.addEventListener('scroll', () => {
    const y = sc.scrollTop;
    nav.classList.toggle('scrolled', y > 44);
    if (h1) { const s = y < 0 ? 1 + Math.min(.12, -y / 600) : 1; h1.style.transform = `scale(${s})`; }
  }, { passive: true });
}
function bindPTR(sc, ptr) {
  let sy = 0, pulling = false, d = 0;
  sc.addEventListener('pointerdown', (e) => { if (sc.scrollTop <= 0 && !e.target.closest('.front,.seg')) { sy = e.clientY; pulling = true; d = 0; } });
  sc.addEventListener('pointermove', (e) => {
    if (!pulling) return; d = Math.max(0, e.clientY - sy);
    const h = Math.min(70, d * .5); ptr.style.height = h + 'px'; sc.style.transform = `translateY(${h}px)`;
    $('span', ptr).textContent = h >= 56 ? '松手取信' : '下拉，从工位取新信';
    $('svg', ptr).style.transform = `rotate(${d * 2}deg)`;
  });
  const end = async () => {
    if (!pulling) return; pulling = false;
    if (d * .5 >= 56) {
      haptic(); ptr.classList.add('loading'); $('span', ptr).textContent = state.paired ? '正在从工位取信…' : '样本模式 · 没有新信';
      sc.style.transition = 'transform .3s var(--ease-out)'; sc.style.transform = 'translateY(48px)'; ptr.style.height = '48px';
      await refreshDesk();
      ptr.classList.remove('loading');
      if (!state.prefs.simOffline) hud('已是最新');
    }
    sc.style.transition = 'transform .45s var(--ease-spring)'; sc.style.transform = ''; ptr.style.transition = 'height .45s var(--ease-spring)'; ptr.style.height = '0px';
    setTimeout(() => { sc.style.transition = ''; ptr.style.transition = ''; }, 460);
  };
  sc.addEventListener('pointerup', end); sc.addEventListener('pointercancel', end); sc.addEventListener('pointerleave', end);
}

/* =========================================================
   Letter detail (zoom transition + 交互式下拉关闭)
   ========================================================= */
function screenRect(el) {
  const scr = $('#screen'); const sr = scr.getBoundingClientRect(); const k = sr.width / scr.offsetWidth; const r = el.getBoundingClientRect();
  return { x: (r.left - sr.left) / k, y: (r.top - sr.top) / k, w: r.width / k, h: r.height / k };
}
function openLetter(id, fromEl) {
  const L = state.letters.find((x) => x.id === id); if (!L) return;
  rt.detail = id; rt.detailShowTl=false;haptic();
  const W = $('#screen').offsetWidth, Hh = $('#screen').offsetHeight;
  const d = document.createElement('div'); d.className = 'detail'; d.id = 'detail';
  d.innerHTML = `
    <div class="d-top"><button class="circle-btn" data-act="close-letter" aria-label="关闭">${I.chevD}</button><span class="detail-tools"><button class="circle-btn" id="favoriteMark" data-act="mark-favorite" aria-label="收藏">${I.bookmark}</button><button class="circle-btn" data-act="letter-more" aria-label="更多">${I.more}</button></span></div>
    <div class="scroll" id="detailScroll">
      <div class="paper-stage ${['sending', 'received', 'interrupted', 'confirmed'].includes(L.status) ? 'has-slot' : ''}">
        <div class="slot"></div><div class="clip">${paperThumb(L, 306)}</div>
        ${L.status === 'confirmed' ? `<div class="stamp-done">已出纸</div>` : ''}
      </div>
      <div class="d-meta"><h2>${esc(L.title)}</h2><div class="sub" id="dSub"></div></div>
      <div class="card timeline" id="dTimeline"></div>
      ${L.sourceSeconds!=null?`<details class="d-source" data-source-id="${esc(L.id)}"><summary>查看整理前的原话${L.sourceSeconds?' · '+L.sourceSeconds+'″':''}</summary><p></p></details>`:''}
      <div class="group-f" style="margin:14px 18px 0;text-align:center">${Desk.printExample?'打印流程演示 · 模拟回执，不会连接实体打印机。':Desk.pocket?'随身体验生成 384 像素电子小票，可在右上角保存原图。':'这张电子原件与送进打印机的是同一份 384 像素位图。'}</div>
    </div>
    <div class="d-actions" id="dActions"></div>`;
  $('#pushLayer').appendChild(d);
  fitPapers(d); updateDetail(L);
  const origin=d.querySelector('details[data-source-id]');
  if(origin)origin.addEventListener('toggle',async()=>{
    if(!origin.open||origin.dataset.loaded)return;
    try{const result=await Desk.origin(L.id);origin.querySelector('p').textContent=result.raw;origin.dataset.loaded='yes';}
    catch(err){origin.querySelector('p').textContent=err.message;}
  });
  $('#statusbar').classList.remove('light');
  // zoom in from source rect
  if (fromEl && !reduceMotion()) {
    const r = screenRect(fromEl); const s = r.w / W;
    d.style.transform = `translate(${r.x}px, ${r.y}px) scale(${s})`;
    d.style.clipPath = `inset(0 0 ${Math.max(0, Hh - r.h / s)}px 0 round ${18 / s}px)`;
    d.style.opacity = '.4';
    void d.offsetWidth;
    d.classList.add('zoom'); d.style.transition = 'transform .55s var(--ease-sheet), clip-path .55s var(--ease-sheet), opacity .25s';
    d.style.transform = ''; d.style.clipPath = `inset(0 0 0 0 round ${getComputedStyle($('#screen')).borderRadius})`; d.style.opacity = '1';
    d._from = fromEl;
  } else { d.style.opacity = '0'; d.style.transition = 'opacity .25s'; requestAnimationFrame(() => (d.style.opacity = '1')); }
  bindDetailDrag(d);
}
function updateDetail(L) {
  const d = $('#detail'); if (!d) return;
  const favorite=$('#favoriteMark');favorite.setAttribute('aria-pressed',String(L.favorite));favorite.setAttribute('aria-label',L.favorite?'取消收藏':'收藏');
  $('#dSub').innerHTML = `<button class="d-status-btn" data-act="toggle-tl" aria-label="打印状态详情">${chip(L.status)}</button><span>No.${String(L.no).padStart(4, '0')} · ${fmtWhen(L.t)}</span>`;
  const s = L.status, ready=isPrinterReady();
  const timeline=$('#dTimeline'), actions=$('#dActions');
  // A receipt is terminal. Only an uncertain transfer asks the reader to check the printer.
  const rows=[['电子原件已保存',fmtWhen(L.t),'done']];
  if (s !== 'draft') {
    const info=STATUS[s];
    rows.push([info.title, info.desc, wasSent(s)?'done':s==='interrupted'?'warn':s==='failed'?'bad':'cur']);
  }
  timeline.hidden=!rt.detailShowTl && !['interrupted','failed','expired','sending','queued'].includes(s);
  timeline.innerHTML=rows.map(([title,detail,style])=>
    `<div class="tl ${style}"><div class="n"><i></i><s></s></div><div class="c"><b>${esc(title)}</b><small>${esc(detail)}</small></div></div>`
  ).join('');
  const reason=state.prefs.simOffline?'工位暂时离线':!state.printer.paired?'当前没有可用的打印机':'';
  const disabled=ready?'':'disabled';
  const unavailable=reason?`<div class="hint">${reason}</div>`:'';
  if (wasSent(s)) {
    actions.innerHTML=`<button class="resend-link" data-act="print" data-id="${L.id}" ${disabled}>没出纸？重新发送</button>${unavailable}`;
  } else if (s==='interrupted') {
    actions.innerHTML=`<p class="paper-warning" role="status">请检查实物，避免重印。</p>
      <button class="btn btn-accent" data-act="confirm-print" data-id="${L.id}" ${state.prefs.simOffline?'disabled':''}>纸已经出来了</button>
      <button class="btn btn-plain" data-act="print" data-id="${L.id}" ${disabled}>确认没出纸，重新发送</button>${unavailable}`;
  } else if (s==='queued' || s==='sending') {
    actions.innerHTML=`<div class="hint" role="status">${STATUS[s].label}…</div>`;
  } else {
    actions.innerHTML=`<button class="btn btn-primary" data-act="print" data-id="${L.id}" ${disabled}>${I.printer}${s==='draft'?'交给打印机':'重新发送'}</button>${unavailable}`;
  }
}
function closeLetter() {
  const d = $('#detail'); if (!d) return;
  rt.detail = null;
  const from = d._from && document.body.contains(d._from) && d._from.offsetParent ? d._from : null;
  if (from && !reduceMotion()) {
    const W = $('#screen').offsetWidth, Hh = $('#screen').offsetHeight; const r = screenRect(from); const s = r.w / W;
    d.style.transition = 'transform .5s var(--ease-sheet), clip-path .5s var(--ease-sheet), opacity .35s .15s';
    d.style.transform = `translate(${r.x}px, ${r.y}px) scale(${s})`;
    d.style.clipPath = `inset(0 0 ${Math.max(0, Hh - r.h / s)}px 0 round ${18 / s}px)`; d.style.opacity = '0';
  } else { d.style.transition = 'transform .4s var(--ease-sheet), opacity .3s'; d.style.transform = 'translateY(40px) scale(.96)'; d.style.opacity = '0'; }
  setTimeout(() => d.remove(), 520);
}
function bindDetailDrag(d) {
  const sc = $('#detailScroll', d); let sy = 0, dy = 0, on = false;
  sc.addEventListener('pointerdown', (e) => { if (sc.scrollTop <= 0 && e.pointerType !== 'mouse' || (e.pointerType === 'mouse' && sc.scrollTop <= 0 && e.target.closest('.paper-stage'))) { sy = e.clientY; on = true; dy = 0; } });
  sc.addEventListener('pointermove', (e) => {
    if (!on) return; dy = e.clientY - sy; if (dy <= 0) return;
    d.style.transition = 'none'; const s = Math.max(.82, 1 - dy / 1400);
    d.style.transform = `translateY(${dy * .45}px) scale(${s})`; d.style.clipPath = `inset(0 round ${Math.min(44, 20 + dy / 6)}px)`;
  });
  const end = () => { if (!on) return; on = false; if (dy > 110) { d._from = null; closeLetter(); } else if (dy > 0) { d.style.transition = 'transform .45s var(--ease-spring), clip-path .45s'; d.style.transform = ''; d.style.clipPath = ''; } };
  sc.addEventListener('pointerup', end); sc.addEventListener('pointercancel', end);
}
function openWidgetPreview(){
  const l=state.letters.find(x=>x.pinned) || state.letters[0];
  const caption=l?.pinned?'置顶纸条':'最新纸条';
  const lockBody=l?.body || (l?'打开信匣看原件':'写下第一张便笺，它就会出现在这里。');
  openSheet({title:'小组件预览',id:'widget',large:true,html:`<div class="widget-gallery">
    <h4>主屏幕</h4><div class="home-slip"><small>纸念 · ${caption}</small>${l?`<img src="${esc(l.image)}" alt="${esc(l.title)}">`:'<b>等一封来信</b>'}</div>
    <h4>锁定屏幕</h4><div class="lock-slip"><small>纸念 · ${caption}</small><b>${esc(l?.title||'等一封来信')}</b><span>${esc(lockBody)}</span></div>
    <p>置顶的信会留在小组件里。取消置顶后，它会跟随最新来信。</p>
    ${l?`<button class="btn btn-plain" data-act="widget-letter" data-id="${esc(l.id)}">打开这封信</button>`:''}</div>`});
}
document.addEventListener('keydown',e=>{
  if((e.key==='Enter'||e.key===' ') && e.target.matches('.front[role=button]')){e.preventDefault();e.target.click();}
});
async function editSavedPaper(l){
  try{const raw=l.sourceSeconds!=null?(await Desk.origin(l.id)).raw:l.body||l.title;
    closeLetter();openDistillSheet(raw,{source:['voice','chat'].includes(l.source)?l.source:'note',voiceSec:l.sourceSeconds||0});
  }catch(err){hud(err.message,I.warn);}
}
function letterMore(btn) {
  const L = state.letters.find((x) => x.id === rt.detail); if (!L) return;
  const r = screenRect(btn); const layer = $('#overlayLayer');
  layer.innerHTML = `<div class="ctx-scrim" data-act="ctx-close" style="background:transparent;backdrop-filter:none;-webkit-backdrop-filter:none"></div>
    <div class="ctx-menu" style="left:${r.x + r.w - 250}px;top:${r.y + r.h + 8}px;transform-origin:top right">
      <button data-act="mark-pin">${L.pinned?'取消置顶':'置顶这封信'} ${I.pin}</button>
      <button data-act="edit-letter">再整理一份 ${I.note}</button><button data-act="share-letter">分享图片 ${I.share}</button>


    </div>`;
  requestAnimationFrame(() => { $('.ctx-scrim', layer).classList.add('in'); $('.ctx-menu', layer).classList.add('in'); });
  haptic();
}

/* =========================================================
   Sheets (卡片堆叠 + 拖拽关闭)
   ========================================================= */
function openSheet({ title = '', html = '', large = true, left = '', right = '', onMount, onClose, id = '' }) {
  closeSheet(true);
  const layer = $('#sheetLayer');
  layer.innerHTML = `<div class="scrim" data-act="sheet-close"></div>
    <div class="sheet ${large ? 'large' : ''}" id="sheet" data-id="${id}">
      <div class="grab"></div>
      <div class="sheet-h">${left || '<span></span>'}<h3>${esc(title)}</h3>${right || `<button class="done" data-act="sheet-close">完成</button>`}</div>
      <div class="sheet-b" id="sheetBody">${html}</div>
    </div>`;
  const sheet = $('#sheet'); rt.sheet = { onClose, id };
  requestAnimationFrame(() => { $('.scrim', layer).classList.add('in'); sheet.classList.add('in'); if (large) { $('#app').classList.add('behind'); $('#statusbar').classList.add('light'); } });
  bindSheetDrag(sheet);
  onMount && onMount(sheet);
  haptic();
  return sheet;
}
function closeSheet(instant) {
  const layer = $('#sheetLayer'); const sheet = $('#sheet'); if (!sheet) return;
  const cb = rt.sheet?.onClose; rt.sheet = null;
  $('#app').classList.remove('behind');
  $('#statusbar').classList.remove('light');
  if (instant) { layer.innerHTML = ''; cb && cb(); return; }
  sheet.classList.remove('in'); sheet.style.transform = ''; $('.scrim', layer)?.classList.remove('in');
  setTimeout(() => { if (!rt.sheet) layer.innerHTML = ''; }, 460);
  cb && cb();
}
function bindSheetDrag(sheet) {
  const handles = [$('.grab', sheet), $('.sheet-h', sheet)];
  let sy = 0, dy = 0, on = false, t0 = 0;
  handles.forEach((h) => h.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; on = true; sy = e.clientY; dy = 0; t0 = performance.now(); h.setPointerCapture(e.pointerId); sheet.classList.add('dragging'); }));
  const move = (e) => { if (!on) return; dy = e.clientY - sy; const y = dy > 0 ? dy : dy / 6; sheet.style.transform = `translateY(${y}px)`; $('.scrim').style.opacity = String(Math.max(0, 1 - dy / 500)); };
  const end = () => {
    if (!on) return; on = false; sheet.classList.remove('dragging'); $('.scrim').style.opacity = '';
    const v = dy / (performance.now() - t0);
    if (dy > 140 || v > .6) {if(nativeEditor)nativeRequest('close');else closeSheet();} else sheet.style.transform = '';
  };
  handles.forEach((h) => { h.addEventListener('pointermove', move); h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end); });
}

/* chat sheet */
function openChat() {
  rt.chatSelect = false; rt.selectedMsgs.clear();
  openSheet({
    title: '和' + state.cat.name, id: 'chat',
    left: `<button class="cancel" data-act="chat-toggle-sel" id="chatSelBtn">多选</button>`,
    html: `<div class="chat" id="chatList"></div>`,
    onMount: (sheet) => {
      renderChatFoot(sheet);
      renderChatMessages(true);
    }
  });
}
function renderChatFoot(sheet) {
  $('.chat-input', sheet)?.remove(); $('.sel-bar', sheet)?.remove();
  if (rt.chatSelect) {
    const n = rt.selectedMsgs.size;
    sheet.insertAdjacentHTML('beforeend', `<div class="sel-bar"><span>已选 ${n} 条对话</span><button class="btn btn-primary" data-act="distill-selected" ${n ? '' : 'disabled'}>${I.note}合并整理成便笺</button></div>`);
    return;
  }
  sheet.insertAdjacentHTML('beforeend', `<div class="chat-input"><div class="cmp-field ${state.paired && !state.prefs.simOffline ? '' : 'disabled'}" style="flex:1">
    <textarea id="chatInput" rows="1" placeholder="${state.paired ? '说点什么，或点右侧语音' : '配对工位后可以对话'}"></textarea>
    <div class="cmp-action">
      <button class="cmp-mic" id="chatMic" data-act="open-voice-chat" aria-label="语音">${I.mic}</button>
      <button class="cmp-send" id="chatSend" data-act="chat-send">${I.arrowUp}</button>
    </div></div></div>`);
  const ta = $('#chatInput');
  ta.addEventListener('input', () => { autoGrow(ta); const has = !!ta.value.trim(); $('#chatSend').classList.toggle('show', has); $('#chatMic').classList.toggle('hide', has); });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); chatSend(); } });
}
function chatSend() {
  const ta = $('#chatInput'); const t = ta.value.trim(); if (!t) return;
  submitComposer(ta,'chat').then(ok=>{if(ok){$('#chatSend')?.classList.remove('show');$('#chatMic')?.classList.remove('hide');}});
}
function renderChatMessages(first) {
  const list = $('#chatList'); if (!list) return;
  let lastDay = '';
  list.innerHTML = state.chat.map((m) => {
    const day = fmtWhen(m.t).split(' ')[0]; let sep = '';
    if (day !== lastDay) { sep = `<div class="msg sys">${day}</div>`; lastDay = day; }
    if (m.from === 'sys') return sep;
    if (m.from === 'letter') {
      const L = state.letters.find((x) => x.id === (m.idRef || m.id)); if (!L) return sep;
      return sep + `<div class="msg letter" data-act="open-letter-from-chat" data-id="${L.id}">${paperThumb(L, 40, 52)}<div><b>${esc(L.title)}</b><small>${STATUS[L.status].label} · 点开查看原图</small></div></div>`;
    }
    if (m.from === 'draft') {
      return sep + `<button class="msg draft pressable" data-act="open-draft" data-mid="${m.id}"><span class="di">${I.note}</span><div><b>已整理好一张便笺草稿</b><small>已去口癖 · 点开直接微调并出纸</small></div>${I.chevR.replace('<svg', '<svg class="chev" style="width:14px;height:14px;color:var(--ink-3)"')}</button>`;
    }
    const selOn = rt.selectedMsgs.has(m.id);
    const showAct = state.paired && !rt.chatSelect && ['me','cat'].includes(m.from) && !m.text.startsWith('✉︎');
    const draftCard=m.from==='me' && noteIntent(m.text) && !rt.chatSelect
      ? `<button class="msg draft" data-act="distill-msg" data-id="${esc(m.id)}">${I.note}打开便笺草稿</button>`:'';
    return sep + `<div class="msg-group ${m.from}" ${rt.chatSelect ? `data-act="chat-pick" data-mid="${m.id}"` : ''}>
      <div class="msg-row">
        ${rt.chatSelect ? `<span class="msg-chk ${selOn ? 'on' : ''}">${selOn ? I.check : ''}</span>` : ''}
        <div class="msg ${m.from}" style="${first ? 'animation:none' : ''}">
          ${m.voiceSec ? `<div class="msg-vhead">${I.mic}${m.voiceSec}″ 语音转写</div>` : ''}
          <div>${esc(m.text)}</div>
        </div>
      </div>
      ${showAct ? `<div class="msg-act"><button data-act="distill-msg" data-id="${m.id}">${I.note}整理成便笺</button></div>` : ''}
      ${draftCard}</div>`;
  }).join('') + (rt.typing ? `<div class="msg cat"><div class="typing"><i></i><i></i><i></i></div></div>` : '');
  fitPapers(list);
  const b = $('#sheetBody'); if (b) b.scrollTop = b.scrollHeight;
}

/* appearance sheet */
function openAppearance() {
  closeOverlay();
  const draft = { ...state.cat };
  const render = () => `
    <div class="ap-preview" id="apPrev"><img src="${catSrc(draft.color, 'sit')}" id="apImg" alt=""></div>
    <div class="ap-name" id="apName">${esc(draft.name)}</div>
    <div class="swatches">${COLORS.map((c) => `<button class="sw ${c.id === draft.color ? 'on' : ''}" data-act="ap-color" data-c="${c.id}"><span class="c" style="background-image:url(${catSrc(c.id)})"></span>${c.name}</button>`).join('')}</div>
    <div class="group"><div class="group-h">名字与称呼</div><div class="list">
      <div class="field-row"><label>它的名字</label><input id="apNameIn" value="${esc(draft.name)}" maxlength="8"></div>
      <div class="field-row"><label>它叫你</label><input id="apCall" value="${esc(draft.callMe)}" maxlength="8" placeholder="你"></div>
    </div><div class="group-f">换毛色不会影响它记得的事，也不会打断之前的对话。</div></div>
    <div class="group"><div class="group-h">相处方式</div><div class="tones">${TONES.map((t) => `<button class="tone ${t.id === draft.tone ? 'on' : ''}" data-act="ap-tone" data-t="${t.id}"><b>${t.name}${I.checkCircle}</b><small>${t.desc}</small><q>${esc(personaLines[Desk.voices[t.id]].quiet)}</q></button>`).join('')}</div>
    <div class="group-f">不同性格会用不同的语气回应。</div></div>`;
  openSheet({ title: '名字与相处方式', id: 'appearance', html: render(),
    left: `<button class="cancel" data-act="sheet-close">取消</button>`, right: `<button class="done" data-act="ap-save">完成</button>`,
    onMount: (sheet) => {
      sheet._draft = draft;
      $('#apNameIn').addEventListener('input', (e) => { draft.name = e.target.value.trim() || '鱼鱼'; $('#apName').textContent = draft.name; });
      $('#apCall').addEventListener('input', (e) => { draft.callMe = e.target.value.trim() || '你'; });
      $('#apImg').addEventListener('click', () => { const im = $('#apImg'); im.src = catSrc(draft.color, 'paw'); haptic(); setTimeout(() => (im.src = catSrc(draft.color, 'sit')), 1200); });
    } });
}

/* status sheet */
function openStatus() {
  openSheet({title:'当前工位',large:false,id:'status',html:`<div class="group"><div class="list"><div class="row"><span class="ri">${I.sparkle}</span><span class="rt">${esc(Desk.label)}<small>${esc(Desk.statusText())}</small></span></div><div class="row"><span class="ri">${I.printer}</span><span class="rt">打印机<small>${esc(state.printer.paired ? state.printer.name : (Desk.pocket ? '体验页只生成电子原件' : '请在电脑上配置 X18'))}</small></span></div></div></div>`});
}
function openPair() {openStatus();}
function openPrinter() {openStatus();}

function renderSettings() {
  if (!$('#settingsBody')) {
    $('#page-settings').innerHTML = `<div class="navbar" id="settingsNav"><div class="nb-title">设置</div></div>
      <div class="scroll" id="settingsScroll" style="padding-bottom:110px"><div class="large-title"><h1>设置</h1></div><div id="settingsBody"></div></div>`;
    bindLargeTitle($('#settingsScroll'), $('#settingsNav'));
  }
  const c = state.cat;
  const sw = (key, on, extra = '') => `<label class="switch"><input type="checkbox" data-sw="${key}" ${on ? 'checked' : ''} ${extra}><span></span></label>`;
  const times = (key, arr) => `<div class="times" data-times="${key}">${arr.length ? '' : '<span class="tempty">未设置 · 已关闭</span>'}${arr.map((t, i) => `<span class="tchip"><input type="time" value="${t}" data-time="${key}" data-i="${i}"><button class="x" data-act="time-del" data-key="${key}" data-i="${i}">${I.x}</button></span>`).join('')}${arr.length < 3 ? `<button class="tadd" data-act="time-add" data-key="${key}">${I.plus}添加时刻</button>` : ''}</div>`;
  $('#settingsBody').innerHTML = `
    <div class="group" style="margin-top:10px"><button class="list row pressable" data-act="open-appearance" style="padding:14px 16px;gap:14px">
      <span style="width:62px;height:62px;border-radius:50%;background:var(--bg-2) url(${catSrc(c.color)}) center 20%/170% no-repeat;flex-shrink:0"></span>
      <span class="rt"><span style="font-family:var(--serif);font-size:21px;font-weight:600">${esc(c.name)}</span><small>${colorName(c.color)} · ${toneOf(c.tone).name} · 叫你“${esc(c.callMe)}”</small></span>${I.chevR.replace('<svg', '<svg class="chev"')}</button></div>

    <div class="group"><div class="list">
      <button class="row" data-act="open-appearance"><span class="ri">${I.palette}</span><span class="rt">名字与相处方式</span>${I.chevR.replace('<svg', '<svg class="chev"')}</button>
      <button class="row" data-act="open-memory"><span class="ri">${I.book}</span><span class="rt">记忆本</span><span class="rv">${state.memories.length} 条</span>${I.chevR.replace('<svg', '<svg class="chev"')}</button>
    </div><div class="group-f">${esc(c.name)}只会提起你明确告诉过它的事。每条记忆都能追溯到你的原话。</div></div>

    <div class="group"><div class="group-h">主动来找我</div><div class="list">${times('proactive', state.proactive)}</div>
    <div class="group-f">每天最多三个时刻，留空即关闭。消息只出现在屏幕里，不会出纸。</div></div>

    <div class="group"><div class="group-h">自动递纸</div><div class="list">${times('delivery', state.delivery)}
      <div class="row no-icon" style="border-top:.5px solid var(--sep)"><span class="rt">每日用纸上限</span>
        <span class="rv" style="margin-right:10px;font-variant-numeric:tabular-nums;color:var(--ink);font-weight:600" id="limitVal">${state.paperLimit} 张</span>
        <span class="stepper"><button data-act="limit" data-d="-1" ${state.paperLimit <= 0 ? 'disabled' : ''}>${I.minus}</button><button data-act="limit" data-d="1" ${state.paperLimit >= 10 ? 'disabled' : ''}>${I.plus}</button></span></div>
    </div><div class="group-f">“想让它来聊天”和“想让它现在出纸”是两件事，所以分开设置。到点前还会再检查一次安静时段、限额和暂停状态。</div></div>

    <div class="group"><div class="group-h">安静</div><div class="list">
      <div class="row"><span class="ri">${I.moon}</span><span class="rt">安静时段</span><span class="rv"><span class="tchip" style="animation:none;padding:0 10px"><input type="time" value="${state.quiet.from}" data-quiet="from" style="width:56px"></span>–<span class="tchip" style="animation:none;padding:0 10px"><input type="time" value="${state.quiet.to}" data-quiet="to" style="width:56px"></span></span></div>
      <div class="row"><span class="ri" style="background:var(--warn-soft);color:var(--warn)">${I.pause}</span><span class="rt">今天别打扰我<small>暂停今天的主动聊天和递纸</small></span>${sw('pauseToday', state.pauseToday)}</div>
    </div><div class="group-f">也可以直接对${esc(c.name)}说“今天别打扰我”。你此前设好的提醒会保留。</div></div>

    <div class="group"><div class="group-h">设备</div><div class="list">
      <button class="row" data-act="${state.paired ? 'open-status' : 'open-pair'}"><span class="ri">${I.laptop}</span><span class="rt">${Desk.pocket?'体验位置':'工位'}<small>${state.paired ? esc(state.gatewayUrl) : '样本模式 · 尚未配对'}</small></span><span class="rv"><span class="dot ${state.paired ? (state.prefs.simOffline ? 'warn' : 'on') : ''}"></span>${state.paired ? (state.prefs.simOffline ? '重连中' : '在线') : '去配对'}</span>${I.chevR.replace('<svg', '<svg class="chev"')}</button>
      <button class="row" data-act="open-printer"><span class="ri">${I.printer}</span><span class="rt">打印机<small>${state.printer.paired ? esc(state.printer.name) + ' · 经工位蓝牙' : '尚未连接'}</small></span><span class="rv"><span class="dot ${state.printer.paired ? 'on' : ''}"></span>${state.printer.paired ? '已配置' : '未配置'}</span>${I.chevR.replace('<svg', '<svg class="chev"')}</button>
      
    </div></div>

    <div class="group"><div class="list">
      <button class="row" data-act="alarms"><span class="ri">${I.bell}</span><span class="rt">待提醒</span><span class="rv">${state.reminders.length} 项</span></button>
      <button class="row" data-act="open-lab"><span class="ri">${I.flask}</span><span class="rt">实验室与演示</span>${I.chevR}</button>
    </div></div>
    <div class="agent-footer">纸念 0.4 · MeowBot</div>`;
}
function openLab() {
  const v = document.createElement('div'); v.className = 'nav-view'; v.id = 'labView';
  v.innerHTML = `<div class="edge"></div><div class="navbar" id="labNav"><div class="nb-left"><button class="btn-nav" data-act="pop">${I.chevL}设置</button></div><div class="nb-title">实验室与演示</div></div>
    <div class="scroll" id="labScroll" style="padding-bottom:60px"><div class="large-title"><h1>实验室与演示</h1><div class="sub">外观、模型和独立的模拟工位</div></div><div id="labBody"></div></div>`;
  $('#pushLayer').appendChild(v);
  renderLab();
  bindLargeTitle($('#labScroll', v), $('#labNav', v));
  requestAnimationFrame(() => { v.classList.add('in'); $('#app').classList.add('pushed'); });
  bindEdgeBack(v); haptic();
}
function renderLab(){
  const el=$('#labBody');if(!el)return;
  el.innerHTML=`    <div class="group"><div class="group-h">显示与触感</div><div class="list">
      <div class="row" style="flex-wrap:wrap"><span class="ri">${I.theme}</span><span class="rt">外观</span><div style="width:180px">${segHTML('theme', [['system', '自动'], ['light', '浅色'], ['dark', '深色']], state.prefs.theme)}</div></div>
      <div class="row"><span class="ri">${I.motion}</span><span class="rt">减弱动态效果<small>停用缩放动画，姿态文字仍会更新</small></span>${sw('reduce', state.prefs.reduce)}</div>
      <div class="row"><span class="ri">${I.wave}</span><span class="rt">触感反馈</span>${sw('haptics', state.prefs.haptics)}</div>
    </div></div>

    <div class="group"><div class="group-h">我的 Agent</div><div class="list">
<div class="row"><span class="ri">${I.sparkle}</span><span class="rt">当前 Agent<small>${esc(Desk.statusText())}</small></span><span class="rv">${esc(Desk.label)}</span></div>
      ${Desk.pocket ? '' : '<button class="row" data-act="model"><span class="ri">'+I.sparkle+'</span><span class="rt">连接 DeepSeek</span></button>'}
    </div><div class="group-f">${esc(Desk.statusText())}</div></div>
<div class="group"><div class="group-h">独立场景</div><div class="list">
  ${[['voice=demo','语音与纸面编辑'],['inbox=demo','示例信匣和模拟打印机'],['print=interrupted','发送中断'],['print=sent','正常送出'],['lab=offline','工位断线'],['lab=proactive','主动来信'],['lab=paper','定时递纸'],['lab=quiet','安静时段']].map(([q,label])=>Desk.pocket?`<button class="row" data-act="lab-scenario" data-scenario="${q}"><span class="rt">${label}</span>${I.chevR}</button>`:'').join('')}
  ${Desk.pocket?'<button class="row" data-act="lab-scenario" data-scenario=""><span class="rt">返回个人体验</span></button>':'<div class="row">场景演示可在随包的免登录预览中体验。</div>'}</div></div>`;
}
function onSwitch(key,val) {
  if(key==='pauseToday') return sendPause(val);
  state.prefs[key]=val;save();applyTheme();
}

function openMemory() {
  const v = document.createElement('div'); v.className = 'nav-view';
  v.innerHTML = `<div class="edge"></div><div class="navbar" id="memNav"><div class="nb-left"><button class="btn-nav" data-act="pop">${I.chevL}设置</button></div><div class="nb-title">记忆本</div></div>
    <div class="scroll" id="memScroll"><div class="large-title"><h1>记忆本</h1><div class="sub">它记得的每一件事，都来自你说过的话</div></div><div id="memList"></div></div>`;
  $('#pushLayer').appendChild(v);
  renderMemory();
  bindLargeTitle($('#memScroll', v), $('#memNav', v));
  requestAnimationFrame(() => { v.classList.add('in'); $('#app').classList.add('pushed'); });
  bindEdgeBack(v); haptic();
}
function renderMemory() {
  const el = $('#memList'); if (!el) return;
  el.innerHTML = state.memories.length ? `<div class="group" style="margin-top:14px"><div class="list">${state.memories.map((m) => `
    <div class="row" style="align-items:flex-start;padding:12px 16px"><span class="ri" style="margin-top:2px">${I.quote}</span><span class="rt">${esc(m.text)}<small>${esc(m.src)} · ${fmtWhen(m.t)}</small></span><button class="circle-btn" style="width:30px;height:30px;box-shadow:none;background:var(--bg-2);color:var(--ink-2)" data-act="mem-del" data-id="${m.id}">${I.x}</button></div>`).join('')}</div>
    <div class="group-f">可以逐条删除，也能对它说“忘掉：……”并附上原文。</div></div>`
    : `<div class="empty"><div class="ill">${I.book}</div><b>还什么都没记</b><p>试试说“记住：我喜欢短笺”。</p></div>`;
}
function popView() {
  const v = $$('.nav-view').pop(); if (!v) return;
  v.classList.remove('in'); v.style.transform = ''; $('#app').classList.remove('pushed');
  setTimeout(() => v.remove(), 480);
}
function bindEdgeBack(v) {
  const edge = $('.edge', v); let sx = 0, dx = 0, on = false;
  edge.addEventListener('pointerdown', (e) => { on = true; sx = e.clientX; edge.setPointerCapture(e.pointerId); v.classList.add('dragging'); $('#app').style.transition = 'none'; });
  edge.addEventListener('pointermove', (e) => { if (!on) return; dx = Math.max(0, e.clientX - sx); v.style.transform = `translateX(${dx}px)`; $('#app').style.transform = `translateX(${-28 + (dx / 393) * 28}%)`; });
  const end = () => { if (!on) return; on = false; v.classList.remove('dragging'); $('#app').style.transition = ''; $('#app').style.transform = ''; if (dx > 110) popView(); else v.style.transform = ''; dx = 0; };
  edge.addEventListener('pointerup', end); edge.addEventListener('pointercancel', end);
}


/* =========================================================
   Event delegation
   ========================================================= */
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act;
  switch (a) {
    case 'tab': switchTab(el.dataset.tab); break;
    case 'toggle-mode': rt.mode = rt.mode === 'chat' ? 'note' : 'chat'; haptic(); applyMode(); $('#cmpInput')?.focus(); break;
    case 'send': sendFromComposer(); break;
    case 'open-voice': openVoiceSheet(false); break;
    case 'open-voice-chat': openVoiceSheet(true); break;
    case 'voice-toggle': $('#sheet')?._toggleReal?.(); break;
    case 'voice-sample': $('#sheet')?._playSample?.(el.dataset.sid); break;
    case 'voice-send-chat': {
      const sh = $('#sheet'); const txt = ($('#vText')?.value || '').trim(); const sec = sh?._voice?.sec || 0;
      if (!txt) return;
      if(nativeEditor){el.disabled=true;nativeRequest('chat',{text:txt,seconds:sec}).catch(e=>{el.disabled=false;hud(e.message,I.warn);});break;}
      const input=$('#vText');
      submitComposer(input,'chat',sec).then(ok=>{if(ok)openChat();});
      break;
    }
    case 'voice-distill': {
      const sh = $('#sheet'); const txt = ($('#vText')?.value || '').trim(); const sec = sh?._voice?.sec || 0;
      if (!txt) return;
      openDistillSheet(txt, { source: sec?'voice':'note', voiceSec: sec });
      break;
    }
    case 'distill-msg': {
      const m = state.chat.find((x) => x.id === el.dataset.id); if (!m) return;
      openDistillSheet(m.text, { source: m.voiceSec ? 'voice' : 'chat', voiceSec: m.voiceSec || 0 });
      break;
    }
    case 'chat-toggle-sel': {
      rt.chatSelect = !rt.chatSelect; rt.selectedMsgs.clear();
      const btn = $('#chatSelBtn'); if (btn) btn.textContent = rt.chatSelect ? '取消' : '多选';
      renderChatFoot($('#sheet')); renderChatMessages(true); haptic();
      break;
    }
    case 'chat-pick': {
      const id = el.dataset.mid;
      if (rt.selectedMsgs.has(id)) rt.selectedMsgs.delete(id); else rt.selectedMsgs.add(id);
      renderChatFoot($('#sheet')); renderChatMessages(true); haptic();
      break;
    }
    case 'distill-selected': {
      const msgs = state.chat.filter((m) => rt.selectedMsgs.has(m.id)); if (!msgs.length) return;
      const combined = msgs.map((m) => m.text).join('\n');
      const totalSec = msgs.reduce((s, m) => s + (m.voiceSec || 0), 0);
      openDistillSheet(combined, { source: totalSec ? 'voice' : 'chat', voiceSec: totalSec });
      break;
    }
    case 'distill-save': $('#sheet')?._commit?.(false); break;
    case 'distill-print': $('#sheet')?._commit?.(true); break;
    case 'open-chat': openChat(); break;
    case 'chat-send': chatSend(); break;
    case 'open-letter': if (el.dataset.swiped || el.closest('.front')?.dataset.open) { const f = el.closest('.front'); if (f?.dataset.open) { f.style.transform = ''; delete f.dataset.open; } break; } openLetter(el.dataset.id, el.classList.contains('front') ? el.closest('.lrow') : el); break;
    case 'open-letter-from-chat': closeSheet(); setTimeout(() => openLetter(el.dataset.id), 250); break;
    case 'close-letter': closeLetter(); break;
    case 'toggle-tl': {rt.detailShowTl=!rt.detailShowTl;const l=state.letters.find(x=>x.id===rt.detail);if(l)updateDetail(l);break;}
    case 'edit-letter': {const l=state.letters.find(x=>x.id===rt.detail);closeOverlay();if(l)editSavedPaper(l);break;}
    case 'open-lab': openLab();break;
    case 'lab-scenario': {
      const params=new URLSearchParams(el.dataset.scenario);
      if(new URLSearchParams(location.search).get('mode')==='pocket')params.set('mode','pocket');
      location.search=params.toString();break;
    }
    case 'letter-more': letterMore(el); break;
    case 'mark-favorite': case 'mark-pin': {
      const l=state.letters.find(x=>x.id===rt.detail); if(!l)break;
      const field=a==='mark-pin'?'pinned':'favorite';
      if(field==='pinned')closeOverlay();
      updateDesk('letters/'+l.id+'/archive','PUT',{[field]:!l[field]}).then(ok=>{if(ok)hud(field==='pinned'?(l.pinned?'已取消置顶':'已置顶这封信'):(l.favorite?'已取消收藏':'已收藏'));});
      break;
    }
    case 'archive-next': rt.visibleLetters+=40;renderLetters();break;
    case 'widget-view': openWidgetPreview();break;
    case 'widget-letter': closeSheet(true);openLetter(el.dataset.id);break;
    case 'share-letter': closeOverlay(); shareReceipt(); break;
    case 'copy-letter': { closeOverlay(); const L = state.letters.find((x) => x.id === rt.detail); try { navigator.clipboard.writeText(`${L.title}\n${excerpt(L)}`); } catch {} hud('已复制文字'); break; }
    
    case 'print': if (!state.paired) openPair(); else printLetter(el.dataset.id); break;
    case 'confirm-print': confirmPrinted(el.dataset.id); break;
    case 'row-print': { const f = el.closest('.lrow').querySelector('.front'); f.style.transform = ''; delete f.dataset.open; if (!state.paired) { openPair(); break; } openLetter(el.dataset.id, el.closest('.lrow')); setTimeout(() => printLetter(el.dataset.id), 600); break; }
    case 'row-open': openLetter(el.dataset.id); break;
    case 'seg': moveSeg(el);
      if(['distillLayout','distillVerb'].includes(el.dataset.name))$('#sheet')?._onSeg?.(el.dataset.name,el.dataset.val);
      if (el.dataset.name === 'filter') { rt.filter = el.dataset.val; rt.visibleLetters=40;renderLetters(); }
      if (el.dataset.name === 'theme') { state.prefs.theme = el.dataset.val; save(); applyTheme(); }
      break;
    case 'ctx-close': closeOverlay(); break;
    case 'cat-pose': closeOverlay(); setTimeout(() => setPose(el.dataset.pose, { hold: el.dataset.pose === 'nap' ? 0 : 1800 }), 200); break;
    case 'open-appearance': openAppearance(); break;
    case 'ap-color': { const sh = $('#sheet'); sh._draft.color = el.dataset.c; $$('.sw', sh).forEach((s) => s.classList.toggle('on', s === el)); const im = $('#apImg'); im.classList.add('out'); setTimeout(() => { im.src = catSrc(el.dataset.c); im.classList.remove('out'); }, 180); haptic(); break; }
    case 'ap-tone': { const sh = $('#sheet'); sh._draft.tone = el.dataset.t; $$('.tone', sh).forEach((s) => s.classList.toggle('on', s === el)); haptic(); break; }
    case 'ap-save': {
      const d=$('#sheet')._draft;
      profileChange({name:d.name,address:d.callMe==='你'?'':d.callMe,breed:Desk.breeds[d.color],voice:Desk.voices[d.tone]}).then(ok=>{if(ok){closeSheet();buildCat();hud('已保存');}});
      break;
    }
    case 'sheet-close': if(nativeEditor)nativeRequest('close');else closeSheet();break;
    case 'open-status': openStatus(); break;
    case 'open-pair': openPair(); break;
    case 'open-printer': openPrinter(); break;
    case 'onb-next': onbGo($('#onb')._step + 1); break;
    case 'onb-color': { const d = $('#onb')._draft; d.color = el.dataset.c; $$('#onbSw .sw').forEach((s) => s.classList.toggle('on', s === el)); const im = $('#onbCat'); im.style.opacity = 0; im.style.transform = 'scale(.94)'; setTimeout(() => { im.src = catSrc(d.color); im.style.opacity = 1; im.style.transform = ''; }, 160); haptic(); break; }
    case 'onb-tone': { $('#onb')._draft.tone = el.dataset.t; $$('#onb .tone').forEach((s) => s.classList.toggle('on', s === el)); haptic(); break; }
    case 'onb-skip': case 'onb-done': {
      const o=$('#onb');const d=o._draft;
      const finish=()=>{preferences.welcomed=true;save();o.remove();setPose('paw');};
      if(a==='onb-skip')finish();
      else profileChange({name:d.name,voice:Desk.voices[d.tone],breed:Desk.breeds[d.color]}).then(ok=>{if(ok)finish();});
      break;
    }
    case 'alarms': openAlarms(); break;
    case 'model': openModel(); break;
    case 'set-model': saveModel(el.dataset.local==='yes'); break;
    case 'alarm-del': updateDesk('reminders/'+el.dataset.id,'DELETE').then(ok=>{if(ok)openAlarms();}); break;
    case 'proposal-ok': case 'proposal-skip':
      if(state.proposal) updateDesk('suggestions/'+state.proposal.id+'/'+(a==='proposal-ok'?'accept':'dismiss')); break;

    case 'open-memory': openMemory(); break;
    case 'mem-del': updateDesk('memories/'+el.dataset.id,'DELETE'); break;
    case 'pop': popView(); break;
    case 'time-add': case 'time-del': {
      const k=el.dataset.key, times=state[k].slice();
      if(a==='time-del') times.splice(Number(el.dataset.i),1);
      else {const next=['09:00','12:15','17:45','19:00'].find(t=>!times.includes(t)); if(times.length>=3) break; times.push(next);}
      profileChange({[k==='proactive'?'chat_times':'paper_times']:times.sort()});break;
    }
    case 'limit': profileChange({paper_limit:Math.max(0,Math.min(10,state.paperLimit+Number(el.dataset.d)))});break;

  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.sw) onSwitch(t.dataset.sw, t.checked);
  if (t.dataset.time) { const k=t.dataset.time, ts=state[k].slice();ts[Number(t.dataset.i)]=t.value;profileChange({[k==='proactive'?'chat_times':'paper_times']:ts.sort()}); }
  if (t.dataset.quiet) profileChange({[t.dataset.quiet==='from'?'quiet_start':'quiet_end']:t.value});

});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if ($('.ctx-scrim')) closeOverlay(); else if ($('#sheet')) closeSheet(); else if ($('#detail')) closeLetter(); else if ($('.nav-view')) popView();
});

/* =========================================================
   Boot
   ========================================================= */
function showOnboarding() {
  const draft = { ...state.cat };
  const o = document.createElement('div'); o.className = 'onb'; o.id = 'onb';
  const sample = { no: 1, t: now(), blocks: [{ type: 'title', text: '你好' }, { type: 'text', text: '我会陪着你，\n把值得留下的事写成一张纸。' }] };
  o.innerHTML = `
    <div class="onb-step" data-s="0">
      <button class="onb-skip" data-act="onb-skip">直接体验</button><h1>纸念</h1><p class="l">一只住在手机里的猫，<br>和一台把它的信递到你手边的打印机。</p>
      <div class="grow"><div class="onb-hero">${paperThumb(sample, 230)}<img src="${catSrc(draft.color, 'paw')}" alt=""></div></div>
      <div class="dots"><i class="on"></i><i></i><i></i></div>
      <button class="btn btn-primary" data-act="onb-next">认识你的猫</button>
    </div>
    <div class="onb-step next" data-s="1">
      <h1>先认出它</h1><p class="l">五种毛色，动作都一样完整。以后随时能换。</p>
      <div class="grow" style="flex-direction:column"><div class="ap-preview" style="height:250px;width:100%"><img id="onbCat" src="${catSrc(draft.color)}" style="width:250px;height:250px" alt=""></div></div>
      <div class="swatches" id="onbSw" style="padding-bottom:14px">${COLORS.map((c) => `<button class="sw ${c.id === draft.color ? 'on' : ''}" data-act="onb-color" data-c="${c.id}"><span class="c" style="background-image:url(${catSrc(c.id)})"></span>${c.name}</button>`).join('')}</div>
      <div class="namefield"><label>名字</label><input id="onbName" value="${esc(draft.name)}" maxlength="8"></div>
      <div style="height:18px"></div><div class="dots"><i></i><i class="on"></i><i></i></div>
      <button class="btn btn-primary" data-act="onb-next">就叫这个名字</button>
    </div>
    <div class="onb-step next" data-s="2">
      <h1>它怎么跟你说话</h1><p class="l">如果你说“今天不想解释”——</p>
      <div class="grow" style="align-items:stretch;padding:20px 0"><div class="tones" style="width:100%;align-content:center">${TONES.map((t) => `<button class="tone ${t.id === draft.tone ? 'on' : ''}" data-act="onb-tone" data-t="${t.id}"><b>${t.name}${I.checkCircle}</b><small>${t.desc}</small><q>${esc(personaLines[Desk.voices[t.id]].quiet)}</q></button>`).join('')}</div></div>
      <div class="dots"><i></i><i></i><i class="on"></i></div>
      <button class="btn btn-primary" data-act="onb-done">就这样</button>
    </div>`;
  $('#screen').appendChild(o); fitPapers(o);
  o._draft = draft; o._step = 0;
  $('#onbName').addEventListener('input', (e) => (draft.name = e.target.value.trim() || '鱼鱼'));
  $('#onbCat').addEventListener('click', () => { const im = $('#onbCat'); im.src = catSrc(draft.color, 'paw'); haptic(); setTimeout(() => (im.src = catSrc(draft.color)), 1200); });
}
function onbGo(n) {
  const o = $('#onb'); $$('.onb-step', o).forEach((s) => { const i = +s.dataset.s; s.classList.toggle('prev', i < n); s.classList.toggle('next', i > n); });
  o._step = n; haptic();
}


let hasWelcomed=false;
let lastSnapshot='', refreshing=0, applied=0;
const breedKeys=Object.fromEntries(Object.entries(Desk.breeds).map(([k,v])=>[v,k]));
const voiceKeys=Object.fromEntries(Object.entries(Desk.voices).map(([k,v])=>[v,k]));
async function refreshDesk() {
  const ver=++refreshing;
  try {
    const data=await Desk.read();
    if(ver<applied) return true;
    applied=ver;
    const snapshot=JSON.stringify(data);
    if(snapshot===lastSnapshot && !state.prefs.simOffline) return true;
    const previousIDs = lastSnapshot ? new Set(state.letters.map(l=>l.id)) : null;
    lastSnapshot=snapshot;
    const p=data.profile;
    Desk.profile=p; Desk.model=data.model;
    state.prefs.simOffline=Desk.scenario==='offline'; state.cat={name:p.name,callMe:p.address||'你',color:breedKeys[p.breed]||'cow',tone:voiceKeys[p.voice]||'quiet'};
    state.printer={paired:data.device.ready,name:data.device.target||'未配置'};
    state.proactive=p.chat_times;state.delivery=p.paper_times;state.paperLimit=p.paper_limit;
    state.quiet={from:p.quiet_start,to:p.quiet_end};state.pauseToday=data.pause_until>Date.now()/1000;
    state.memories=data.memories.map(m=>({id:m.id,text:m.text,t:m.updated*1000,src:'已保存的记忆'}));
    state.reminders=data.reminders; state.proposal=data.suggestions[0]||null;
    state.chat=data.messages.map((m,i)=>({id:String(m.id??(m.created+'-'+m.role+'-'+i)),voiceSec:m.voice_seconds||0,from:m.role==='user'?'me':'cat',text:m.text,t:m.created*1000,proactive:['auto_chat','reminder'].includes(m.source)}));
    state.letters=data.letters.map((l,i)=>({id:l.id,no:data.letters.length-i,title:l.title,t:l.created*1000,source:l.source==='letter'?'note':l.source,job:l.job,attempt:l.attempt??1,
      sourceSeconds:l.source_seconds,body:l.body||'',favorite:!!l.favorite,pinned:!!l.pinned,status:({submitted:'received',unknown:'interrupted'})[l.state]||l.state||'draft',blocks:[], image:Desk.receipt(l)}));
    if(previousIDs && rt.tab!=='letters'){
      const incoming=state.letters.filter(l=>!previousIDs.has(l.id)).length;
      if(incoming)bumpUnread(incoming);
    }
    const draft=$('#cmpInput')?.value;
    updateStatus();updateBanner();updateComposer();
    if(draft && $('#cmpInput') && !$('#cmpInput').value){$('#cmpInput').value=draft;autoGrow($('#cmpInput'));syncSend();}
    buildCat();updateReply();updateProposal();renderMemory();renderChatMessages();
    if(rt.tab==='letters')renderLetters();
    if(!document.activeElement?.matches('input[type=time]'))renderSettings();
    if(rt.detail){const l=state.letters.find(x=>x.id===rt.detail);if(l)updateDetail(l);}
    if($('#sheet')?.dataset.id==='alarms')paintAlarms();
    if(!hasWelcomed){
      hasWelcomed=true;
      if(Desk.printExample) {
        switchTab(['proactive','quiet','offline','voice'].includes(Desk.scenario)?'home':'letters');
        if(Desk.scenario==='voice')openVoiceSheet();
        if(['sent','interrupted'].includes(Desk.scenario) && state.letters.length)openLetter(state.letters[0].id);
      } else if(!preferences.welcomed && !data.messages.length && !$('#onb')) showOnboarding();
    }
    return true;
  } catch(e) {
    if(ver>=applied){applied=ver;state.prefs.simOffline=true;updateBanner();updateStatus();applyMode();}
    return false;
  }
}
async function updateDesk(path,method='POST',body) {
  if(Desk.busy){hud('上一件事还在处理中',I.clock);return false;}
  try {await Desk.write(path,method,body);return await refreshDesk();}
  catch(e){hud(e.message,I.warn);await refreshDesk();return false;}
}
async function profileChange(changes) {
  if(!Desk.profile) return false;
  const ok=await updateDesk('profile','PUT',{...Desk.profile,...changes});
  if(!ok && rt.tab==='settings')renderSettings();
  return ok;
}
async function sendPause(on) {
  try {await Desk.turn(on?'今天别打扰我':'恢复主动互动','chat');await refreshDesk();}
  catch(e){hud(e.message,I.warn);renderSettings();}
}
function paintAlarms(){
  const target=$('#agentAlarms');if(!target)return;
  target.innerHTML=state.reminders.length?state.reminders.map(r=>`<div class="row"><span class="ri">${I.bell}</span><span class="rt">${esc(r.text)}<small>${esc(new Date(r.due*1000).toLocaleString('zh-CN'))}</small></span><button class="circle-btn" aria-label="取消提醒" data-act="alarm-del" data-id="${r.id}">${I.x}</button></div>`).join(''):'<div class="row">还没有待提醒。试着说「十分钟后提醒我喝水」。</div>';
}
function openAlarms(){openSheet({title:'待提醒',large:false,id:'alarms',html:'<div class="group"><div id="agentAlarms" class="list"></div></div>',onMount:paintAlarms});}
function openModel(){
  if(Desk.pocket)return;
  openSheet({title:'连接 DeepSeek',large:false,id:'model',html:`<div class="group"><div class="list"><div class="field-row"><label for="modelID">模型</label><input id="modelID" value="${esc(Desk.model?.model||'deepseek-flash')}" autocomplete="off"></div><div class="field-row"><label for="secretKey">API Key</label><input id="secretKey" type="password" autocomplete="off" placeholder="仅本次工位运行"></div></div><div class="group-f">启用后，聊天内容和相关记忆会发往 DeepSeek。钥匙仅保存在这次工位进程的内存中。</div><button class="btn btn-primary" data-act="set-model">启用模型</button><button class="btn btn-plain" data-act="set-model" data-local="yes">切换回本地模式</button></div>`});
}
async function saveModel(local=false){
  const key=$('#secretKey')?.value.trim(), model=$('#modelID')?.value.trim();
  if(!local && !key){hud('请输入 API Key',I.warn);return;}
  if(!model){hud('请填写模型名称',I.warn);return;}
  if(await updateDesk('model','PUT',{key:local?'':key,model})){closeSheet();hud(local?'已切换到基础模式':'密钥已配置，发一句话测试');}
}
async function shareReceipt(){
  const l=state.letters.find(x=>x.id===rt.detail);if(!l)return;
  try{
    const response=await fetch(l.image); if(!response.ok)throw Error('小票读取失败');
    const blob=await response.blob();const filename=l.title.replace(/[\\/:*?"<>|]/g,'_')+'.png';
    const file=new File([blob],filename,{type:'image/png'});
    if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:l.title});return;}
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch(e){if(e.name!=='AbortError')hud('暂时无法分享这张小票',I.warn);}
}

function boot() {
  island.el = $('#island'); island.inner = $('#islandInner');
  applyTheme(); fitDevice(); tickClock(); setInterval(tickClock, 15000);
  renderTabbar(); renderHome(); renderLettersShell(); renderLetters(); renderSettings();
  refreshDesk(); setInterval(()=>{if(!document.hidden && !Desk.busy)refreshDesk();},4000);
  armIdle();
  // 回到前台刷新（与原生版一致：前台约每 4 秒同步工位状态）
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refreshDesk(); tickClock(); } });
}
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitPapers());
function nativeRequest(action, data={}){
  return window.webkit.messageHandlers.paperDraft.postMessage({action,...data});
}
window.openNativePaper=setup=>{
  state.prefs.simOffline=false;state.cat.name=setup.name;state.printer.paired=setup.printReady;Desk.model={mode:setup.model};
  applyTheme();
  if(setup.text)openDistillSheet(setup.text,{source:setup.source,voiceSec:setup.seconds});else openVoiceSheet();
};
if(!nativeEditor)boot();
