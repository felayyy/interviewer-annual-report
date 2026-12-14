(() => {
  'use strict';

  /* =========================================================
     可调配置：等级线、稀有度、维度说明与称号
     ========================================================= */
  const CONFIG = {
    grades: [
      { min: 85, g: 'S', label: '卓越' },
      { min: 70, g: 'A', label: '优秀' },
      { min: 55, g: 'B', label: '良好' },
      { min: 40, g: 'C', label: '待提升' },
      { min: -Infinity, g: 'D', label: '需重点改进' },
    ],
    rarity: [
      { min: 85, code: 'SSR', name: '传说' },
      { min: 70, code: 'SR', name: '史诗' },
      { min: 62, code: 'S', name: '精良' },
      { min: 55, code: 'R', name: '稀有' },
      { min: -Infinity, code: 'N', name: '普通' },
    ],
    dimIcons: ['target', 'eye', 'star'],
    dimNotes: [
      '问题是否具体、有场景，避免封闭式与套路式提问',
      '六层追问（how / why / role / data / details / review）的覆盖与有效性',
      '对候选人经历 STAR 要素的覆盖与缺失信息补齐',
    ],
    dimColors: ['var(--c1)', 'var(--c2)', 'var(--c3)'],
    tierLabel: { core: '核心面试官', active: '活跃面试官', occasional: '偶尔面试官' },
    layerNames: {
      how: 'how · 怎么做',
      why: 'why · 为什么',
      role: 'role · 本人角色',
      data: 'data · 数据结果',
      details: 'details · 关键细节',
      review: 'review · 复盘优化',
    },
    smallSample: 5,
  };

  /* 趋势图几何：上半为均分折线，下半为场次柱 */
  const TREND = { W: 720, H: 348, pl: 46, pr: 20, pt: 24, pb: 250, bt: 274, bb: 314, xl: 336 };

  const DATA = window.__REPORT_DATA__ || null;
  const META = DATA ? DATA.meta : null;
  const people = DATA ? DATA.interviewers : [];
  const team = DATA ? DATA.team : { total: null, dims: [], months: [], counts: [] };
  const MONTHS = META ? META.months : [];
  const DIM_NAMES = ['问题设计质量', '追问能力', 'STAR 法则应用'];
  const LAYERS = META ? META.layerNames : [];
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 小工具 ---------- */

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const n2 = (v) => Math.round(v * 100) / 100;
  const fmt = (v, dec = 0) => (v == null || Number.isNaN(v) ? '—' : Number(v).toFixed(dec).replace(/\.0+$/, ''));
  const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const easeOutCubic = (k) => 1 - Math.pow(1 - k, 3);
  const pickBy = (list, v) => list.find((it) => v != null && v >= it.min) || list[list.length - 1];
  const pad2 = (n) => String(n).padStart(2, '0');
  const md = (d) => (d ? `${+d.slice(5, 7)}月${+d.slice(8, 10)}日` : '—');

  /* ---------- 数据派生 ---------- */

  function slopeOf(arr) {
    const pts = arr.map((v, i) => [i, v]).filter(([, v]) => v != null);
    if (pts.length < 2) return null;
    const mx = mean(pts.map((p) => p[0]));
    const my = mean(pts.map((p) => p[1]));
    let num = 0;
    let den = 0;
    for (const [x, y] of pts) {
      num += (x - mx) * (y - my);
      den += (x - mx) ** 2;
    }
    return den ? num / den : null;
  }

  function statsOf(p) {
    if (p._st) return p._st;
    const valid = p.months.filter((m) => m != null);
    const has = valid.length > 0;
    const max = has ? Math.max(...valid) : null;
    const min = has ? Math.min(...valid) : null;
    const half = Math.floor(p.months.length / 2);
    const first = p.months.slice(0, half).filter((m) => m != null);
    const second = p.months.slice(half).filter((m) => m != null);
    const slope = slopeOf(p.months);
    const on = p.mn.map((n, i) => (n > 0 ? i : -1)).filter((i) => i >= 0);
    const span = on.length ? p.mn.slice(on[0], on[on.length - 1] + 1) : [];
    p._st = {
      validCount: valid.length,
      max,
      min,
      range: has ? max - min : null,
      maxMonth: has ? p.months.indexOf(max) : -1,
      minMonth: has ? p.months.indexOf(min) : -1,
      halfDiff: first.length && second.length ? mean(second) - mean(first) : null,
      trend: slope == null ? null : slope > 0.6 ? 'up' : slope < -0.6 ? 'down' : 'flat',
      continuous: span.length > 1 && span.every((n) => n > 0),
    };
    return p._st;
  }

  const TREND_META = {
    up: { label: '上升', icon: 'trend-up', cls: 'up' },
    down: { label: '回落', icon: 'trend-down', cls: 'down' },
    flat: { label: '平稳', icon: 'trend-flat', cls: 'flat' },
  };

  /* =========================================================
     报告各板块
     ========================================================= */

  let secNo = 0;
  const section = (id, title, body) => `
    <section class="sec" id="${id}">
      <div class="sec-head reveal"><span class="sec-idx">${pad2(++secNo)}</span><h3 class="sec-title">${title}</h3><i class="sec-line"></i></div>
      ${body}
    </section>`;

  function heroHTML(p) {
    const g = pickBy(CONFIG.grades, p.avg);
    const diff = team.total != null && p.avg != null ? p.avg - team.total : null;
    const total = p.avg ?? 0;
    const C = 2 * Math.PI * 92;

    const chips = [
      `<span class="chip"><svg class="ico"><use href="#i-award"/></svg>${esc(p.title)}</span>`,
      `<span class="chip"><svg class="ico"><use href="#i-user"/></svg>${esc(p.ptype)}</span>`,
      `<span class="chip"><svg class="ico"><use href="#i-users"/></svg>${esc(CONFIG.tierLabel[p.tier] || '')}</span>`,
      `<span class="chip grade ${g.g.toLowerCase()}">${g.g} · ${g.label}</span>`,
    ].join('');

    const stats = [
      `<div class="stat"><b>${p.count}<small>场</small></b><span>面试场次${p.scored < p.count ? ` · ${p.scored} 场有评分` : ''}</span></div>`,
      `<div class="stat"><b class="${diff == null ? '' : diff >= 0 ? 'up' : 'down'}">${diff == null ? '—' : (diff >= 0 ? '+' : '') + fmt(diff, 1)}</b><span>对比全局均分 ${fmt(team.total, 1)}</span></div>`,
      `<div class="stat"><b>${p.beat == null ? '—' : p.beat + '%'}</b><span>超越的面试官比例</span></div>`,
      `<div class="stat"><b>${fmt(p.max)}<small>${md(p.best_date)}</small></b><span>单场最高分</span></div>`,
    ].join('');

    return `
      <section class="hero panel reveal">
        <div class="hero-main">
          <p class="eyebrow">INTERVIEWER ANNUAL REPORT · ${META.year}</p>
          <h2 class="hero-name">${esc(p.name)}</h2>
          <div class="chips">${chips}</div>
        </div>
        <div class="hero-ring">
          <div class="ring-wrap">
            <svg class="ring" viewBox="0 0 220 220" aria-hidden="true">
              <defs>
                <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stop-color="#ee6352"/>
                  <stop offset="1" stop-color="#f6a04d"/>
                </linearGradient>
              </defs>
              <circle class="ring-tick" cx="110" cy="110" r="106"/>
              <circle class="ring-track" cx="110" cy="110" r="92"/>
              <circle class="ring-bar" cx="110" cy="110" r="92" stroke="url(#ringGrad)" transform="rotate(-90 110 110)"
                stroke-dasharray="${n2(C)}" stroke-dashoffset="${n2(C)}" data-ring="${n2(C * (1 - total / 100))}"/>
            </svg>
            <div class="ring-center">
              <span class="ring-num" data-count="${p.avg ?? ''}" data-dec="1">0</span>
              <span class="ring-total">/ 100</span>
              <span class="ring-cap">年度均分</span>
            </div>
          </div>
        </div>
        <div class="hero-stats">${stats}</div>
      </section>`;
  }

  function noticeHTML(p) {
    const notes = [];
    if (!p.scored) notes.push('全年记录中暂无评分数据，评分相关板块为空。');
    else if (p.count < CONFIG.smallSample) notes.push(`全年仅 ${p.count} 场记录${p.scored < p.count ? `（其中 ${p.scored} 场有评分）` : ''}，样本较少，统计结果仅供参考。`);
    else if (p.scored < 3) notes.push(`全年 ${p.count} 场记录中仅 ${p.scored} 场有评分，评分相关统计仅供参考。`);
    if (p.joint) notes.push(`含 ${p.joint} 场联合面试（多位面试官同场），该场得分同时计入双方。`);
    if (!notes.length) return '';
    return `<div class="notice reveal">${notes.map((t) => `<p><svg class="ico"><use href="#i-alert"/></svg>${esc(t)}</p>`).join('')}</div>`;
  }

  function storyHTML(p) {
    const ls = p.layers;
    const hasLayers = ls.some((v) => v > 0);
    const best = hasLayers ? LAYERS[ls.indexOf(Math.max(...ls))] : null;
    const weak = hasLayers ? LAYERS[ls.indexOf(Math.min(...ls))] : null;
    const cmp = p.avg == null ? '' : p.avg >= team.total ? '高于' : '低于';
    const parts = [
      `这一年，你在 <b>${p.count}</b> 场面试中留下了提问痕迹，覆盖 <b>${p.active_days}</b> 个工作日（${esc(p.first)} 至 ${esc(p.last)}）${p.peak ? `，最忙碌的是 <b>${esc(p.peak)}</b>` : ''}。`,
      p.avg == null
        ? '这些记录暂无评分，暂不做分数层面的比较。'
        : `你的年度均分 <b>${fmt(p.avg, 1)}</b> 分，${cmp}全局均分 <b>${fmt(team.total, 1)}</b> 分；90 分以上占比 <b>${p.excellent}%</b>，及格率 <b>${p.pass}%</b>。`,
      hasLayers
        ? `在追问的六层里，你最常覆盖 <b>${esc(CONFIG.layerNames[best])}</b>，最容易忽略 <b>${esc(CONFIG.layerNames[weak])}</b>。`
        : '',
    ].filter(Boolean).join('');

    return `<div class="panel story reveal"><span class="story-tag">年度故事</span><p>${parts}</p></div>`;
  }

  function radarSVG(p) {
    const W = 420;
    const H = 340;
    const cx = 210;
    const cy = 176;
    const R = 104;
    const n = DIM_NAMES.length;
    const ang = (i) => -Math.PI / 2 + (i * Math.PI * 2) / n;
    const P = (i, v) => [cx + ((R * v) / 100) * Math.cos(ang(i)), cy + ((R * v) / 100) * Math.sin(ang(i))];
    const poly = (vals) => vals.map((v, i) => P(i, v).map(n2).join(',')).join(' ');

    let grid = '';
    for (let lv = 20; lv <= 100; lv += 20) grid += `<polygon class="rd-grid" points="${poly(new Array(n).fill(lv))}"/>`;
    let axes = '';
    for (let i = 0; i < n; i++) {
      const [x, y] = P(i, 100);
      axes += `<line class="rd-axis" x1="${cx}" y1="${cy}" x2="${n2(x)}" y2="${n2(y)}"/>`;
    }

    const me = p.dims.map((v) => v ?? 0);
    const tm = DIM_NAMES.map((_, i) => team.dims[i] ?? 0);

    let labels = '';
    DIM_NAMES.forEach((name, i) => {
      const a = ang(i);
      const x = cx + (R + 26) * Math.cos(a);
      const y = cy + (R + 26) * Math.sin(a);
      const anchor = Math.abs(Math.cos(a)) < 0.25 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end';
      const dy = Math.sin(a) < -0.5 ? -6 : Math.sin(a) > 0.5 ? 12 : 4;
      labels += `<text class="rd-name" x="${n2(x)}" y="${n2(y + dy)}" text-anchor="${anchor}">${esc(name)}</text>
        <text class="rd-val" x="${n2(x)}" y="${n2(y + dy + 20)}" text-anchor="${anchor}">${fmt(p.dims[i], 1)}</text>`;
    });

    const dots = me.map((v, i) => {
      const [x, y] = P(i, v);
      return `<circle class="rd-dot" cx="${n2(x)}" cy="${n2(y)}" r="4.5"/>`;
    }).join('');

    return `
      <svg class="radar" viewBox="0 0 ${W} ${H}" role="img" aria-label="各维度得分雷达图"
        data-radar='${JSON.stringify(me)}' data-cx="${cx}" data-cy="${cy}" data-r="${R}">
        <defs>
          <linearGradient id="rdFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#ee6352" stop-opacity=".34"/>
            <stop offset="1" stop-color="#f6a04d" stop-opacity=".12"/>
          </linearGradient>
        </defs>
        ${grid}${axes}
        <polygon class="rd-team" points="${poly(tm)}"/>
        <polygon class="rd-me" points="${poly(me.map(() => 0))}" fill="url(#rdFill)"/>
        ${dots}${labels}
      </svg>`;
  }

  function dimsHTML(p) {
    const cards = DIM_NAMES.map((name, i) => {
      const v = p.dims[i];
      const t = team.dims[i];
      const diff = t != null && v != null ? v - t : null;
      const rk = p.ranks[i];
      return `
        <article class="dim panel reveal" style="--c:${CONFIG.dimColors[i]};--d:${i * 90}ms">
          <header class="dim-head">
            <span class="dim-ico"><svg class="ico"><use href="#i-${CONFIG.dimIcons[i]}"/></svg></span>
            <div class="dim-title"><span class="dim-idx">维度 ${i + 1}</span><h4>${esc(name)}</h4></div>
            <div class="dim-score"><b data-count="${v ?? ''}" data-dec="1">0</b><em>/100</em></div>
          </header>
          <div class="dim-bar">
            <div class="dim-track">
              <i style="--w:${v ?? 0}%"></i>
              ${t != null ? `<span class="dim-team" style="left:${clamp(t, 0, 100)}%" title="全局均分 ${fmt(t, 1)}"></span>` : ''}
            </div>
            <div class="dim-meta">
              <span>全局均分 ${fmt(t, 1)}</span>
              <span class="${diff == null ? '' : diff >= 0 ? 'up' : 'down'}">${diff == null ? '' : `${diff >= 0 ? '+' : ''}${fmt(diff, 1)}`}</span>
            </div>
          </div>
          <p class="dim-note">${esc(CONFIG.dimNotes[i])}</p>
          ${rk == null ? '' : `<p class="dim-rank"><svg class="ico"><use href="#i-chart"/></svg>得分超越 <b>${rk}%</b> 的面试官</p>`}
        </article>`;
    }).join('');

    return section('sec-dims', '三维度年度画像', `
      <div class="dims-grid">
        <div class="radar-panel panel reveal">
          ${radarSVG(p)}
          <div class="legend"><span><i></i>个人得分</span><span><i class="tm"></i>全局均分</span></div>
        </div>
        <div class="dims-list">${cards}</div>
      </div>`);
  }

  function layersHTML(p) {
    const has = p.layers.some((v) => v > 0);
    const rows = LAYERS.map((key, i) => {
      const v = p.layers[i];
      const g = META.layers[i];
      return `
        <div class="ly">
          <span class="ly-name">${esc(CONFIG.layerNames[key])}</span>
          <div class="ly-track"><i style="--w:${v}%"></i><span class="ly-team" style="left:${g}%" title="全局 ${g}%"></span></div>
          <span class="ly-val">${v}%</span>
        </div>`;
    }).join('');

    const ls = p.layers;
    const best = LAYERS[ls.indexOf(Math.max(...ls))];
    const weak = LAYERS[ls.indexOf(Math.min(...ls))];
    const fill = p.star_fill;

    const body = has
      ? `<div class="layers-grid">
          <div>
            <div class="ly-rows">${rows}</div>
            <div class="legend"><span><i></i>个人覆盖率</span><span><i class="tm"></i>全局覆盖率</span></div>
          </div>
          <div class="ly-side">
            <div class="tile"><span>STAR 缺失信息补齐</span><b>${fill == null ? '—' : fmt(fill, 1)}<small>/ 50</small></b>
              <div class="mini-track"><i style="--w:${fill == null ? 0 : clamp((fill / 50) * 100, 0, 100)}%"></i></div></div>
            <p class="insight">最常覆盖 <b>${esc(CONFIG.layerNames[best])}</b>，最容易忽略 <b>${esc(CONFIG.layerNames[weak])}</b>。全局最薄弱的是 <b>${esc(CONFIG.layerNames[LAYERS[META.layers.indexOf(Math.min(...META.layers))]])}</b>（${Math.min(...META.layers)}%）。</p>
          </div>
        </div>`
      : '<p class="empty">暂无追问分析记录</p>';

    return section('sec-layers', '六层追问覆盖', `<div class="panel reveal">${body}</div>`);
  }

  function trendSVG(p) {
    const mine = p.months;
    const tms = team.months && team.months.length === mine.length ? team.months : mine.map(() => null);
    const counts = p.mn;
    const all = mine.concat(tms).filter((v) => v != null);
    const { W, H, pl, pr, pt, pb, bt, bb, xl } = TREND;

    let lo = all.length ? Math.max(0, Math.floor((Math.min(...all) - 6) / 10) * 10) : 0;
    let hi = all.length ? Math.min(100, Math.ceil((Math.max(...all) + 6) / 10) * 10) : 100;
    if (hi - lo < 30) {
      if (hi + 30 > 100) lo = Math.max(0, hi - 30);
      else hi = lo + 30;
    }
    const last = mine.length - 1;
    const X = (i) => pl + (i / last) * (W - pl - pr);
    const Y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (pb - pt);

    let grid = '';
    const step = hi - lo <= 40 ? 10 : 20;
    for (let v = lo; v <= hi + 0.001; v += step) {
      grid += `<line class="ln-grid" x1="${pl}" y1="${n2(Y(v))}" x2="${W - pr}" y2="${n2(Y(v))}"/>
        <text class="ln-tick" x="${pl - 10}" y="${n2(Y(v) + 4)}" text-anchor="end">${v}</text>`;
    }

    const segs = [];
    let cur = null;
    mine.forEach((v, i) => {
      if (v == null) {
        cur = null;
        return;
      }
      if (!cur) {
        cur = [];
        segs.push(cur);
      }
      cur.push([i, v]);
    });
    const dLine = (pts) => pts.map(([i, v], j) => `${j ? 'L' : 'M'}${n2(X(i))} ${n2(Y(v))}`).join(' ');
    const dArea = (pts) => `${dLine(pts)} L${n2(X(pts[pts.length - 1][0]))} ${pb} L${n2(X(pts[0][0]))} ${pb} Z`;
    const teamPts = [];
    tms.forEach((v, i) => {
      if (v != null) teamPts.push([i, v]);
    });

    const maxN = Math.max(1, ...counts);
    const bw = Math.min(40, ((W - pl - pr) / last) * 0.46);
    const bars = counts.map((n, i) => {
      if (!n) return '';
      const h = Math.max(3, (n / maxN) * (bb - bt));
      return `<rect class="ln-bar" x="${n2(X(i) - bw / 2)}" y="${n2(bb - h)}" width="${n2(bw)}" height="${n2(h)}" rx="3"/>
        <text class="ln-cnt" x="${n2(X(i))}" y="${n2(bb - h - 5)}" text-anchor="middle">${n}</text>`;
    }).join('');

    const xLabels = MONTHS.map((m, i) => `<text class="ln-x" x="${n2(X(i))}" y="${xl}" text-anchor="middle">${m}</text>`).join('');
    const dots = mine.map((v, i) => (v == null ? '' : `<circle class="ln-dot" data-i="${i}" style="--i:${i}" cx="${n2(X(i))}" cy="${n2(Y(v))}" r="4"/>`)).join('');

    return `
      <svg class="trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="月度均分与场次">
        <defs>
          <linearGradient id="lnFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#ee6352" stop-opacity=".26"/>
            <stop offset="1" stop-color="#ee6352" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${grid}
        ${segs.map(dArea).map((d) => `<path class="ln-area" d="${d}"/>`).join('')}
        ${teamPts.length > 1 ? `<path class="ln-team" d="${dLine(teamPts)}"/>` : ''}
        ${segs.map(dLine).map((d) => `<path class="ln-me" pathLength="1" d="${d}"/>`).join('')}
        <line class="ln-base" x1="${pl}" y1="${bb}" x2="${W - pr}" y2="${bb}"/>
        ${bars}
        <text class="ln-cap" x="${pl - 10}" y="${bt + 12}" text-anchor="end">场次</text>
        <line class="ln-cross" x1="0" x2="0" y1="${pt}" y2="${bb}"/>
        ${dots}${xLabels}
        <rect class="ln-hit" x="${pl}" y="${pt}" width="${W - pl - pr}" height="${bb - pt}" tabindex="0"
          role="slider" aria-label="按月查看均分与场次" aria-valuemin="1" aria-valuemax="${mine.length}" aria-valuenow="1"/>
      </svg>`;
  }

  function trendHTML(p, st) {
    const trend = st.trend ? TREND_META[st.trend] : null;
    const month = (i) => (i >= 0 ? MONTHS[i] : '');
    const tiles = [
      `<div class="tile"><span>年度均分</span><b data-count="${p.avg ?? ''}" data-dec="1">0</b></div>`,
      `<div class="tile"><span>最高月份</span><b>${fmt(st.max, 1)}<small>${month(st.maxMonth)}</small></b></div>`,
      `<div class="tile"><span>最低月份</span><b>${fmt(st.min, 1)}<small>${month(st.minMonth)}</small></b></div>`,
      `<div class="tile"><span>全年趋势</span><b class="${trend ? trend.cls : ''}">${trend ? `<svg class="ico"><use href="#i-${trend.icon}"/></svg>${trend.label}` : '—'}</b></div>`,
    ].join('');

    return section('sec-trend', '月度活跃轨迹', `
      <div class="trend-panel panel reveal">
        <div class="chart-wrap" id="trendWrap">
          ${trendSVG(p)}
          <div class="ln-tip" hidden></div>
        </div>
        <div class="legend" style="margin-top:10px"><span><i></i>个人均分</span><span><i class="tm"></i>全局均分</span><span><i class="bar"></i>场次</span></div>
        <div class="tiles">${tiles}</div>
      </div>`);
  }

  function keywordsHTML(p) {
    const kws = p.keywords.map((k) => `<span class="kw">${esc(k)}</span>`).join('');
    const freq = p.kw.length ? `<div class="kw-sub">改进建议高频词</div><div class="kw-cloud">${p.kw.map((k) => `<span class="kw ghost">${esc(k)}</span>`).join('')}</div>` : '';
    return section('sec-kw', '年度关键词与寄语', `
      <div class="sum-grid">
        <div class="panel reveal">
          <div class="kw-sub">年度关键词</div>
          <div class="kw-cloud">${kws}</div>
          ${freq}
        </div>
        <div class="panel quote reveal" style="--d:90ms">
          <svg class="ico"><use href="#i-message"/></svg>
          <blockquote>${esc(p.quote)}</blockquote>
          <cite>— ${esc(p.name)} · ${META.year} 年度寄语</cite>
        </div>
      </div>`);
  }

  function highlightHTML(p) {
    const quotes = p.best_quotes || [];
    const layers = p.best_layers || [];
    const fills = p.best_fills || [];
    const diag = p.best_diag || '';
    if (!quotes.length && !diag) return section('sec-hl', '高光时刻 · 最佳一场', '<div class="panel"><p class="empty">暂无最佳场次记录</p></div>');

    const full = layers.length === LAYERS.length;
    const chips = [
      p.best_tone ? `<span class="hl-chip">${esc(p.best_tone)}</span>` : '',
      layers.length ? `<span class="hl-chip ${full ? 'full' : ''}">追问覆盖 ${layers.length}/${LAYERS.length}${full ? ' · 六层全满' : ''}</span>` : '',
    ].join('');

    const body = quotes.length
      ? `<div class="hl-quotes">
          <div class="hl-sub"><svg class="ico"><use href="#i-eye"/></svg>六层追问 · 一层一层问到底</div>
          ${quotes.map((q, i) => `
          <div class="hl-q reveal" style="--d:${i * 80}ms">
            <span class="hl-layer">${esc(CONFIG.layerNames[q.layer] || q.layer)}</span>
            <p>${esc(q.q)}</p>
          </div>`).join('')}</div>`
      : '';

    const fillBlock = fills.length
      ? `<div class="hl-fills">
          <div class="hl-sub"><svg class="ico"><use href="#i-star"/></svg>STAR 补齐 · 把缺口问回来</div>
          <div class="fill-list">${fills.map((f, i) => `
            <div class="fill reveal" style="--d:${i * 90}ms">
              <div class="fill-row gap"><span class="fill-tag">候选人缺口</span><p>${esc(f.gap)}</p></div>
              <div class="fill-row ask"><span class="fill-tag">面试官补问</span><p>${esc(f.ask)}</p></div>
            </div>`).join('')}</div>
        </div>`
      : '';

    const note = diag
      ? `<details class="hl-note">
          <summary><svg class="ico"><use href="#i-message"/></svg>质检员评语</summary>
          <p class="hl-text">${esc(diag)}</p>
        </details>`
      : '';

    return section('sec-hl', '高光时刻 · 最佳一场', `
      <div class="panel hl reveal">
        <div class="hl-head">
          <span class="hl-date"><svg class="ico"><use href="#i-calendar"/></svg>${esc(p.best_date)}</span>
          ${chips ? `<div class="hl-chips">${chips}</div>` : ''}
          <span class="hl-score">${p.max == null ? '—' : fmt(p.max)}<small>分</small></span>
        </div>
        ${body}
        ${fillBlock}
        ${note}
      </div>`);
  }

  function tagsHTML(p) {
    if (!p.tags.length) return section('sec-tags', '问题设计画像', '<div class="panel"><p class="empty">记录中未识别到明显的低质量问题标签</p></div>');
    const rows = p.tags.map((t) => {
      const pct = Math.round((t.n / p.count) * 100);
      return `
        <div class="tg">
          <span class="tg-name">${esc(t.tag)}</span>
          <div class="tg-track"><i style="--w:${clamp(pct, 0, 100)}%"></i></div>
          <span class="tg-val">${t.n}<small>场 · ${pct}%</small></span>
        </div>`;
    }).join('');
    return section('sec-tags', '问题设计画像', `
      <div class="panel reveal">
        <p class="hint">按出现该类低质量问题的场次统计，共 ${p.count} 场</p>
        <div class="tg-rows">${rows}</div>
      </div>`);
  }

  function samplesHTML(p) {
    if (!p.samples.length) return section('sec-qa', '典型提问 · 原话与优化', '<div class="panel"><p class="empty">记录中未提取到可展示的问题原话</p></div>');
    const items = p.samples.map((s, i) => `
      <article class="qa panel reveal" style="--d:${i * 90}ms">
        <div class="qa-row q"><span class="qa-tag">原问法</span><p>${esc(s.q)}</p></div>
        <div class="qa-row a"><span class="qa-tag">优化后</span><p>${esc(s.best)}</p></div>
      </article>`).join('');
    return section('sec-qa', '典型提问 · 原话与优化', `<div class="qa-list">${items}</div>`);
  }

  function suggestionsHTML(p) {
    const list = p.suggestions.length ? p.suggestions : [p.advice];
    const items = list.map((s, i) => `
      <li class="sug-item panel reveal" style="--d:${Math.min(i, 5) * 70}ms">
        <span class="sug-no">${pad2(i + 1)}</span>
        <div><span class="sug-tag">${i === 0 ? 'PRIORITY · 优先处理' : 'SUGGESTION'}</span><p>${esc(s)}</p></div>
      </li>`).join('');
    const advice = p.suggestions.length
      ? `<p class="advice reveal"><svg class="ico"><use href="#i-bulb"/></svg><span><b>下一年重点：</b>${esc(p.advice)}</span></p>`
      : '';
    return section('sec-sug', '2027 · 升级建议', `<ul class="sug-list">${items}</ul>${advice}`);
  }

  const BADGES = [
    { icon: 'target', name: '问题建筑师', desc: () => '问题设计质量 ≥ 80', test: (p) => (p.dims[0] ?? -1) >= 80 },
    { icon: 'eye', name: '追问大师', desc: () => '追问能力 ≥ 90', test: (p) => (p.dims[1] ?? -1) >= 90 },
    { icon: 'star', name: 'STAR 侦探', desc: () => 'STAR 法则应用 ≥ 85', test: (p) => (p.dims[2] ?? -1) >= 85 },
    { icon: 'shield', name: '六边形战士', desc: () => '三个维度均不低于全局均分', test: (p) => p.dims.every((v, i) => v != null && v >= (team.dims[i] ?? 0)) },
    { icon: 'trend-up', name: '稳步上升', desc: () => '后半段月度均分比前半段高 5 分以上', test: (p, st) => st.halfDiff != null && st.halfDiff >= 5 },
    { icon: 'activity', name: '稳如磐石', desc: () => '月度均分波动不超过 10 分（至少 3 个月）', test: (p, st) => st.range != null && st.range <= 10 && st.validCount >= 3 },
    { icon: 'zap', name: '高峰时刻', desc: () => '单月均分 ≥ 85', test: (p, st) => st.max != null && st.max >= 85 },
    { icon: 'users', name: '超越平均', desc: () => '年度均分高于全局均分', test: (p) => p.avg != null && team.total != null && p.avg > team.total },
    { icon: 'bulb', name: '复盘意识', desc: () => 'review 层覆盖率 ≥ 50%', test: (p) => p.layers[5] >= 50 },
    { icon: 'trophy', name: '高频面试官', desc: () => '全年面试 ≥ 30 场', test: (p) => p.count >= 30 },
    { icon: 'calendar', name: '连续出勤', desc: () => '首末场之间每个月都有面试记录', test: (p, st) => st.continuous },
  ];

  function funHTML(p, st) {
    const rarity = pickBy(CONFIG.rarity, p.avg);
    const scores = p.dims.map((v) => v ?? 0);
    const best = scores.indexOf(Math.max(...scores));
    const weak = scores.indexOf(Math.min(...scores));
    const total = p.avg ?? 0;
    const allHigh = p.dims.every((v, i) => v != null && v >= (team.dims[i] ?? 0));

    const badges = BADGES.map((b) => ({ ...b, on: b.test(p, st), text: b.desc(p) }));
    const unlocked = badges.filter((b) => b.on).length;
    const power = Math.round(total * 12 + unlocked * 30);

    const bestName = DIM_NAMES[best];
    const weakName = DIM_NAMES[weak];
    let verdict;
    if (total >= 85) verdict = `你不是在面试，你是在给候选人做精密扫描。${scores[weak] < 70 ? `唯一的盲区是「${weakName}」，补上就是满级。` : '几乎找不到盲区。'}`;
    else if (total >= 70) verdict = `稳扎稳打的提问者，「${bestName}」是招牌，再把「${weakName}」拉上来就是降维打击。`;
    else if (total >= 55) verdict = `基本功在线，但「${weakName}」拖了后腿——它是你今年最划算的升级点。`;
    else verdict = `别慌，提问比答案更重要。先把「${weakName}」练到及格线，明年我们重新加载。`;

    const tags = [`#${p.ptype}`];
    if (st.trend === 'up') tags.push('#稳步上升');
    else if (st.trend === 'down') tags.push('#蓄力调整');
    else if (st.trend === 'flat') tags.push(st.range != null && st.range <= 10 ? '#稳如磐石' : '#发挥稳定');
    if (scores[best] >= 90) tags.push('#王牌技能');
    if (p.avg != null && team.total != null) tags.push(p.avg >= team.total ? '#超越平均' : '#追赶者');
    if (unlocked >= 6) tags.push('#徽章收集者');

    const skills = DIM_NAMES.map((name, i) => `
      <li>
        <span>${esc(name)}</span><b>Lv.${Math.max(1, Math.round((p.dims[i] ?? 0) / 10))}</b>
        <div class="ch-bar"><i style="--w:${p.dims[i] ?? 0}%"></i></div>
      </li>`).join('');

    const bd = badges.map((b, i) => `
      <button class="bd${b.on ? ' on' : ''}" type="button" data-bd="${i}" aria-pressed="false">
        <span class="bd-ico"><svg class="ico"><use href="#i-${b.icon}"/></svg></span>
        <span class="bd-name">${esc(b.name)}</span>
      </button>`).join('');

    return section('sec-fun', '年度角色卡', `
      <div class="fun-grid">
        <div class="card-hero rarity-${rarity.code.toLowerCase()} reveal">
          <div class="ch-top">
            <span class="ch-rarity">${rarity.code}</span><span class="ch-rname">${rarity.name}</span>
            <span class="ch-power"><svg class="ico"><use href="#i-zap"/></svg>战力 ${power}</span>
          </div>
          <div class="ch-art${p.avatar ? ' has-avatar' : ''}">
            <svg class="hex" viewBox="0 0 200 200" aria-hidden="true">
              <polygon class="hex-ring hex-poly" points="100,10 178,55 178,145 100,190 22,145 22,55"/>
              <polygon class="hex-in hex-poly" points="100,34 157,67 157,133 100,166 43,133 43,67"/>
              <circle class="hex-orbit hex-poly" cx="100" cy="100" r="84"/>
              <circle class="hex-ring hex-circ" cx="100" cy="100" r="90"/>
              <circle class="hex-orbit hex-circ" cx="100" cy="100" r="98"/>
            </svg>
            <svg class="ico ch-ico"><use href="#i-${allHigh ? 'shield' : CONFIG.dimIcons[best % 3]}"/></svg>
            ${p.avatar ? `<img class="ch-avatar" src="${esc(p.avatar)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
          </div>
          <div class="ch-name">${esc(p.name)}</div>
          <div class="ch-title">「${esc(p.title)}」</div>
          <ul class="ch-skills">${skills}</ul>
          <p class="ch-verdict">${esc(verdict)}</p>
          <div class="ch-tags">${tags.map((t) => `<span>${esc(t)}</span>`).join('')}</div>
        </div>
        <div class="panel reveal" style="--d:90ms">
          <div class="bd-head"><h4>成就徽章</h4><span>已解锁 <b>${unlocked}</b> / ${badges.length}</span></div>
          <div class="bd-grid" id="bdGrid">${bd}</div>
          <div class="bd-detail" id="bdDetail">点击徽章，查看解锁条件</div>
        </div>
      </div>`);
  }

  const footerHTML = () => `
    <footer class="foot">
      <p>数据来源：${esc(META.source)} · 统计区间 ${esc(META.dateMin)} 至 ${esc(META.dateMax)}</p>
      <p>摘要为算法生成的参考性总结，具体表现请以原始质检明细为准</p>
      <p>数据生成于 ${esc(META.generatedAt)}</p>
    </footer>`;

  /* =========================================================
     渲染与动画
     ========================================================= */

  let current = null;
  let io = null;

  function renderReport(p) {
    current = p;
    secNo = 0;
    const st = statsOf(p);
    $('#view-report').innerHTML = [
      heroHTML(p),
      noticeHTML(p),
      storyHTML(p),
      dimsHTML(p),
      layersHTML(p),
      trendHTML(p, st),
      highlightHTML(p),
      tagsHTML(p),
      samplesHTML(p),
      suggestionsHTML(p),
      funHTML(p, st),
      keywordsHTML(p),
      footerHTML(),
    ].join('');

    $('#tbName').textContent = p.name;
    $('#tbDept').textContent = p.title;
    document.title = `${p.name} · 面试官年度报告 ${META.year}`;
    bindReport(p);
  }

  function countUp(el) {
    if (el.dataset.done) return;
    el.dataset.done = '1';
    const target = parseFloat(el.dataset.count);
    const dec = parseInt(el.dataset.dec || '0', 10);
    if (Number.isNaN(target)) {
      el.textContent = '—';
      return;
    }
    if (RM) {
      el.textContent = fmt(target, dec);
      return;
    }
    const t0 = performance.now();
    const tick = (now) => {
      const k = easeOutCubic(clamp((now - t0) / 1200, 0, 1));
      el.textContent = fmt(target * k, dec);
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function animRing(el) {
    if (el.dataset.done) return;
    el.dataset.done = '1';
    const C = parseFloat(el.getAttribute('stroke-dasharray'));
    const target = parseFloat(el.dataset.ring);
    if (RM) {
      el.setAttribute('stroke-dashoffset', target);
      return;
    }
    const t0 = performance.now();
    const tick = (now) => {
      const k = easeOutCubic(clamp((now - t0) / 1400, 0, 1));
      el.setAttribute('stroke-dashoffset', n2(C - (C - target) * k));
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function animRadar(svg) {
    if (svg.dataset.done) return;
    svg.dataset.done = '1';
    const me = JSON.parse(svg.dataset.radar);
    const cx = +svg.dataset.cx;
    const cy = +svg.dataset.cy;
    const R = +svg.dataset.r;
    const n = me.length;
    const polyEl = $('.rd-me', svg);
    const dots = $$('.rd-dot', svg);
    const P = (i, v) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
      return [cx + ((R * v) / 100) * Math.cos(a), cy + ((R * v) / 100) * Math.sin(a)];
    };
    const draw = (k) => {
      polyEl.setAttribute('points', me.map((v, i) => P(i, v * k).map(n2).join(',')).join(' '));
      dots.forEach((d, i) => {
        const [x, y] = P(i, me[i] * k);
        d.setAttribute('cx', n2(x));
        d.setAttribute('cy', n2(y));
        d.style.opacity = k;
      });
    };
    if (RM) {
      draw(1);
      return;
    }
    const t0 = performance.now();
    const tick = (now) => {
      const k = easeOutCubic(clamp((now - t0) / 1000, 0, 1));
      draw(k);
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function activate(el) {
    $$('[data-count]', el).forEach(countUp);
    const ring = $('[data-ring]', el);
    if (ring) animRing(ring);
    const radar = $('[data-radar]', el);
    if (radar) animRadar(radar);
  }

  function observeReveals() {
    if (io) io.disconnect();
    const els = $$('#view-report .reveal');
    if (RM || !('IntersectionObserver' in window)) {
      els.forEach((el) => {
        el.classList.add('in');
        activate(el);
      });
      return;
    }
    io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (!en.isIntersecting) continue;
          en.target.classList.add('in');
          activate(en.target);
          io.unobserve(en.target);
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -30px 0px' },
    );
    els.forEach((el) => io.observe(el));
  }

  function bindReport(p) {
    // 头像加载失败时重试两次，仍失败则回退到六边形图标
    const avatar = $('#view-report .ch-avatar');
    if (avatar) {
      let tries = 0;
      avatar.addEventListener('error', () => {
        if (tries < 2) {
          setTimeout(() => { avatar.src = avatar.src; }, 1500 * ++tries);
        } else {
          avatar.closest('.ch-art').classList.add('fail');
        }
      });
    }

    const grid = $('#bdGrid');
    if (grid) {
      const detail = $('#bdDetail');
      const badges = BADGES.map((b) => ({ name: b.name, text: b.desc(p), on: b.test(p, statsOf(p)) }));
      grid.addEventListener('click', (e) => {
        const btn = e.target.closest('.bd');
        if (!btn) return;
        const was = btn.getAttribute('aria-pressed') === 'true';
        $$('.bd', grid).forEach((b) => b.setAttribute('aria-pressed', 'false'));
        if (was) {
          detail.textContent = '点击徽章，查看解锁条件';
          return;
        }
        btn.setAttribute('aria-pressed', 'true');
        const b = badges[+btn.dataset.bd];
        detail.innerHTML = `<b>${esc(b.name)}</b> · ${esc(b.text)} <span class="st ${b.on ? 'on' : 'off'}">${b.on ? '已解锁' : '未解锁'}</span>`;
      });
    }

    bindTrend(p);
    observeReveals();
  }

  function bindTrend(p) {
    const wrap = $('#trendWrap');
    if (!wrap) return;
    const svg = $('svg', wrap);
    const tip = $('.ln-tip', wrap);
    const cross = $('.ln-cross', svg);
    const hit = $('.ln-hit', svg);
    const dots = $$('.ln-dot', svg);
    const { W, H, pl, pr, pt, pb } = TREND;
    const last = p.months.length - 1;
    const X = (i) => pl + (i / last) * (W - pl - pr);
    let cur = -1;

    const show = (i) => {
      i = clamp(i, 0, last);
      cur = i;
      const v = p.months[i];
      const t = team.months && team.months.length === p.months.length ? team.months[i] : null;
      const diff = v != null && t != null ? v - t : null;
      cross.setAttribute('x1', n2(X(i)));
      cross.setAttribute('x2', n2(X(i)));
      cross.style.opacity = 1;
      dots.forEach((d) => {
        const on = +d.dataset.i === i;
        d.classList.toggle('on', on);
        d.setAttribute('r', on ? 6 : 4);
      });
      tip.innerHTML = `<b>${MONTHS[i]}</b>
        <span><i></i>个人<em>${fmt(v, 1)}</em></span>
        <span class="tm"><i></i>全局<em>${fmt(t, 1)}</em></span>
        <span class="ct"><i></i>场次<em>${p.mn[i]}</em></span>
        ${diff == null ? '' : `<span class="df ${diff >= 0 ? 'up' : 'down'}">${diff >= 0 ? '+' : ''}${fmt(diff, 1)}</span>`}`;

      const rect = svg.getBoundingClientRect();
      const dot = dots.find((d) => +d.dataset.i === i);
      const py = dot ? (+dot.getAttribute('cy') / H) * rect.height : ((pt + pb) / 2 / H) * rect.height;
      const px = (X(i) / W) * rect.width;
      tip.hidden = false;
      tip.style.left = `${px}px`;
      tip.style.top = `${py}px`;
      tip.classList.toggle('left', px < rect.width * 0.22);
      tip.classList.toggle('right', px > rect.width * 0.78);
      hit.setAttribute('aria-valuenow', i + 1);
      hit.setAttribute('aria-valuetext', `${MONTHS[i]}，个人 ${fmt(v, 1)} 分，全局 ${fmt(t, 1)} 分，${p.mn[i]} 场`);
    };

    const hide = () => {
      cross.style.opacity = 0;
      dots.forEach((d) => {
        d.classList.remove('on');
        d.setAttribute('r', 4);
      });
      tip.hidden = true;
      cur = -1;
    };

    const fromEvent = (e) => {
      const rect = svg.getBoundingClientRect();
      const vx = ((e.clientX - rect.left) / rect.width) * W;
      return Math.round(((vx - pl) / (W - pl - pr)) * last);
    };

    hit.addEventListener('pointermove', (e) => show(fromEvent(e)));
    hit.addEventListener('pointerdown', (e) => show(fromEvent(e)));
    hit.addEventListener('pointerleave', hide);
    hit.addEventListener('blur', hide);
    hit.addEventListener('focus', () => show(cur < 0 ? Math.max(0, p.months.findIndex((v) => v != null)) : cur));
    hit.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        show(cur - 1);
        e.preventDefault();
      } else if (e.key === 'ArrowRight') {
        show(cur + 1);
        e.preventDefault();
      }
    });
  }

  /* =========================================================
     视图与查询
     ========================================================= */

  function showView(name) {
    ['gate', 'pick', 'report'].forEach((v) => {
      $('#view-' + v).hidden = v !== name;
    });
    $('#topbar').hidden = name !== 'report';
    window.scrollTo(0, 0);
  }

  function setURL(p) {
    const q = new URLSearchParams({ name: p.name });
    try {
      history.replaceState(null, '', `${location.pathname}?${q.toString()}`);
    } catch (e) { /* 本地 file:// 打开时可能受限，忽略 */ }
  }

  function clearURL() {
    try {
      history.replaceState(null, '', location.pathname);
    } catch (e) { /* 同上 */ }
  }

  function runOverlay(name, done) {
    const ov = $('#overlay');
    const bar = $('#ovBar');
    const status = $('#ovStatus');
    let finished = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      clearTimeout(end);
      ov.classList.remove('show');
      ov.setAttribute('aria-hidden', 'true');
      ov.onclick = null;
      done();
    };

    $('#ovName').textContent = name;
    status.textContent = '正在翻开你的年度报告…';
    bar.style.transition = 'none';
    bar.style.transform = 'scaleX(0)';
    ov.classList.add('show');
    ov.setAttribute('aria-hidden', 'false');
    ov.onclick = finish;

    requestAnimationFrame(() => {
      bar.style.transition = 'transform 1.3s cubic-bezier(.4,0,.2,1)';
      bar.style.transform = 'scaleX(1)';
    });
    const timers = [
      setTimeout(() => { status.textContent = '找到你的面试记录'; }, 450),
      setTimeout(() => { status.textContent = '正在生成年度画像…'; }, 900),
    ];
    const end = setTimeout(finish, 1400);
  }

  function open(p) {
    hideSuggest();
    const done = () => {
      renderReport(p);
      showView('report');
      setURL(p);
    };
    if (RM) done();
    else runOverlay(p.name, done);
  }

  function showGate() {
    current = null;
    showView('gate');
    clearURL();
    document.title = `面试官年度报告 ${DATA ? META.year : ''}`.trim();
    $('#q').focus();
  }

  function showPick(list, q) {
    const exact = list.filter((p) => p.name === q).length;
    const title = exact > 1 ? `「${esc(q)}」有 ${exact} 位面试官` : `找到 ${list.length} 位匹配的面试官`;
    $('#view-pick').innerHTML = `
      <div class="pick-wrap">
        <p class="eyebrow">MULTIPLE MATCHES</p>
        <h2 class="pick-title">${title}</h2>
        <p class="pick-sub">请选择要查看的年度报告</p>
        <div class="pick-list">
          ${list.map((p) => `
            <button class="pick-card panel" type="button" data-i="${people.indexOf(p)}">
              <span class="pc-avatar">${esc(p.name.length > 2 ? p.name.slice(-2) : p.name)}</span>
              <span class="pc-main"><b>${esc(p.name)}</b><span>${esc(p.title)} · ${p.count} 场</span></span>
              <span class="pc-score"><b>${fmt(p.avg, 1)}</b><em>年度均分</em></span>
            </button>`).join('')}
        </div>
        <button class="btn ghost" type="button" id="pickBack">返回重新输入</button>
      </div>`;
    showView('pick');
  }

  const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, '');

  function findMatches(q) {
    const n = norm(q);
    const exact = [];
    const partial = [];
    if (!n) return { all: [], exact, partial };
    for (const p of people) {
      const name = norm(p.name);
      if (name === n) exact.push(p);
      else if (name.includes(n)) partial.push(p);
    }
    return { all: exact.concat(partial), exact, partial };
  }

  const input = $('#q');
  const sug = $('#sug');
  const msg = $('#gateMsg');
  let sugList = [];
  let sugActive = -1;

  function setMsg(text, kind = '') {
    msg.textContent = text;
    msg.className = `msg ${kind}`;
  }

  function hideSuggest() {
    sug.hidden = true;
    sugActive = -1;
  }

  function mark(text, q) {
    const i = text.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return esc(text);
    return `${esc(text.slice(0, i))}<mark>${esc(text.slice(i, i + q.length))}</mark>${esc(text.slice(i + q.length))}`;
  }

  function renderSuggest() {
    const q = input.value.trim();
    sugList = q ? findMatches(q).all.slice(0, 8) : [];
    sugActive = -1;
    if (!sugList.length) {
      hideSuggest();
      return;
    }
    sug.innerHTML = sugList.map((p, i) => `
      <li role="option" data-i="${i}"><b>${mark(p.name, q)}</b><small>${p.count} 场 · 均分 ${fmt(p.avg, 1)}</small></li>`).join('');
    sug.hidden = false;
  }

  function highlightSug() {
    $$('li', sug).forEach((li, i) => li.classList.toggle('on', i === sugActive));
  }

  function submit() {
    const q = input.value.trim();
    if (!q) {
      setMsg('请输入姓名', 'err');
      input.focus();
      return;
    }
    const m = findMatches(q);
    if (!m.all.length) {
      setMsg(`未找到「${q}」的年度报告，请确认姓名是否正确`, 'err');
      const box = $('#searchBox');
      box.classList.remove('shake');
      void box.offsetWidth;
      box.classList.add('shake');
      return;
    }
    if (m.exact.length === 1 || (m.exact.length === 0 && m.partial.length === 1)) {
      open(m.exact[0] || m.partial[0]);
      return;
    }
    hideSuggest();
    showPick(m.all, q);
  }

  function routeFromURL() {
    const q = new URLSearchParams(location.search);
    const name = (q.get('name') || '').trim();
    if (!name) return;
    const m = findMatches(name);
    if (!m.all.length) {
      setMsg(`未找到「${name}」的年度报告`, 'err');
      return;
    }
    if (m.exact.length === 1 || m.all.length === 1) open(m.exact[0] || m.all[0]);
    else showPick(m.all, name);
  }

  let toastTimer = 0;
  function toast(text) {
    const el = $('#toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function share() {
    const url = location.href;
    const fallback = () => window.prompt('复制下面的链接分享：', url);
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(url).then(() => toast('报告链接已复制'), fallback);
    } else {
      fallback();
    }
  }

  /* =========================================================
     启动
     ========================================================= */

  function init() {
    if (!DATA) {
      input.disabled = true;
      setMsg('未找到数据文件 data.js，请先运行 scripts/build_data.py 生成', 'err');
      return;
    }

    $('#gateYear').textContent = `· ${META.year}`;
    $('#factCount').textContent = META.count;
    $('#factRows').textContent = META.namedRows.toLocaleString('en-US');
    $('#factDims').textContent = DIM_NAMES.length;
    $('#factMonths').textContent = MONTHS.length;

    input.addEventListener('input', () => {
      setMsg('');
      renderSuggest();
    });

    input.addEventListener('keydown', (e) => {
      if (sug.hidden || !sugList.length) return;
      if (e.key === 'ArrowDown') {
        sugActive = (sugActive + 1) % sugList.length;
        highlightSug();
        e.preventDefault();
      } else if (e.key === 'ArrowUp') {
        sugActive = (sugActive - 1 + sugList.length) % sugList.length;
        highlightSug();
        e.preventDefault();
      } else if (e.key === 'Enter' && sugActive >= 0) {
        open(sugList[sugActive]);
        e.preventDefault();
      } else if (e.key === 'Escape') {
        hideSuggest();
      }
    });

    $('#searchForm').addEventListener('submit', (e) => {
      e.preventDefault();
      submit();
    });

    sug.addEventListener('click', (e) => {
      const li = e.target.closest('li');
      if (li) open(sugList[+li.dataset.i]);
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search')) hideSuggest();
    });

    $('#view-pick').addEventListener('click', (e) => {
      const card = e.target.closest('.pick-card');
      if (card) {
        open(people[+card.dataset.i]);
        return;
      }
      if (e.target.closest('#pickBack')) {
        showGate();
        input.select();
      }
    });

    $('#btnBack').addEventListener('click', () => {
      showGate();
      input.select();
    });

    $('#btnShare').addEventListener('click', share);

    window.addEventListener('scroll', () => {
      if (!current) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      $('#tbProgress').style.setProperty('--p', max > 0 ? clamp(window.scrollY / max, 0, 1) : 0);
    }, { passive: true });

    routeFromURL();
  }

  init();
})();
