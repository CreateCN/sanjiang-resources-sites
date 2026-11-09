/* ==========================================================================
   C · 档案 —— 三档动效示范（1 克制 / 2 手感 / 3 编排）
   --------------------------------------------------------------------------
   结构、数据、筛选语义与示例页 scheme-c 完全一致；本文件只负责"运动"：
   入场编排、计数、侧栏指示条、行内展开、筛选 FLIP、滚动状态。
   所有动效都走 transform / opacity / grid-template-rows，并在
   prefers-reduced-motion 下整体关闭（状态变化仍然保留）。
   ========================================================================== */

const DATA = window.SJRS_DATA;
const params = new URLSearchParams(location.search);
const LEVEL = Number(window.__SJRS_MOTION ?? params.get('m') ?? 1);
const COUNT = window.__SJRS_COUNT ?? (params.get('n') ?? 'full');
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const LONG = matchMedia('(min-width: 1080px)');

const ACCESS = {
  open: '无需申请',
  'student-verification': '需学生认证',
  'campus-network': '需校园网',
  application: '需申请审核',
  conditional: '有条件使用',
  unknown: '门槛待确认',
};
const SCOPE = { unknown: '范围待确认', global: '通用范围' };
const RENDERABLE = {
  '/images/gimp.png': { src: '../prototype/img/gimp.webp', alt: 'GIMP 官方界面截图' },
  '/images/libreoffice-interface.png': { src: '../prototype/img/libreoffice.webp', alt: 'LibreOffice 官方界面截图' },
};
const TODAY = new Date('2026-10-31T00:00:00Z');
const REVIEW_DAYS = { 开源工具: 180, 免费课程: 180, 公共资源: 180, 学生权益: 90 };

const brands = DATA.brand;
const categories = DATA.categories;
const allResources = DATA.resources;
const resources = COUNT === 'empty' ? [] : COUNT === 'few' ? allResources.slice(0, 4) : allResources;
const featured = resources.find((resource) => resource.id === DATA.featuredId) ?? resources[0];
const compact = resources.length <= 5;

const categoryName = (id) => categories.find((category) => category.id === id)?.name ?? '未分类';
const inCategory = (id) => resources.filter((resource) => resource.category === id);
const liveCategories = categories.filter((category) => inCategory(category.id).length > 0);
const escape = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const media = (resource) => RENDERABLE[resource.image] ?? null;
const arrow = '<span class="arrow" aria-hidden="true">↗</span>';
const searchIcon =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" stroke-width="1.7"/><path d="m16 16 4.5 4.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';

function freshness(resource) {
  if (resource.status !== 'verified' || !resource.checkedAt) return { overdue: true, days: null };
  const days = Math.round((TODAY - new Date(`${resource.checkedAt}T00:00:00Z`)) / 86400000);
  return { overdue: days > REVIEW_DAYS[resource.kind], days };
}

function stateOf(resource) {
  if (resource.status !== 'verified') return { text: '资料待核对', tone: 'warn', note: '使用前请复核' };
  const state = freshness(resource);
  if (state.overdue) return { text: '核对已过期', tone: 'warn', note: '建议使用前复核' };
  return { text: '官方信息已核对', tone: 'ok', note: resource.checkedAt };
}

/* ---------------- 筛选菜单 ---------------- */
/* 原生 <select> 的弹出层由系统绘制，无法做动画；这里换成按钮 + listbox 的菜单。
   正式实现里仍保留原生 <select> 作为无 JS 回退，脚本再把菜单挂上去。 */
let filters = { kind: 'all', platform: 'all' };

function menuMarkup(name, label, options, current) {
  const currentLabel = options.find((option) => option.value === current)?.label ?? options[0].label;
  return `<div class="C-menu" data-menu="${name}">
    <button class="C-menu__button" type="button" aria-haspopup="listbox" aria-expanded="false" aria-controls="menu-${name}" data-menu-button>
      <span data-menu-value>${escape(currentLabel)}</span>
      <svg class="C-menu__chev" width="10" height="6" viewBox="0 0 10 6" fill="none" aria-hidden="true"><path d="M1 1l4 4 4-4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>
    </button>
    <div class="C-menu__panel" id="menu-${name}" role="listbox" aria-label="${escape(label)}" tabindex="-1" data-menu-panel>
      ${options
        .map(
          (option, index) => `<div class="C-menu__option" role="option" id="menu-${name}-${index}" data-value="${escape(option.value)}" aria-selected="${
            option.value === current
          }" style="--i:${index}">
        <span>${escape(option.label)}</span>
        <svg class="C-menu__check" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2 6.4 4.6 9 10 3.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </div>`,
        )
        .join('')}
    </div>
  </div>`;
}

/* ---------------- 标记 ---------------- */
function rowMarkup(resource) {
  const state = stateOf(resource);
  const isFeatured = !compact && featured && resource.id === featured.id;
  const delay = 0;
  return `<details class="C-row m-rise" style="--m-delay:${delay}ms" data-row${isFeatured ? ' data-featured-row hidden' : ''} data-cat="${
    resource.category
  }" data-kind="${escape(resource.kind)}" data-platforms="${escape(resource.platforms.join(' '))}" data-search="${escape(
    [resource.title, resource.summary, resource.tags.join(' '), categoryName(resource.category), resource.kind, resource.platforms.join(' ')].join(' '),
  )}">
    <summary>
      <span class="C-row__name"><strong>${escape(resource.title)}${
        compact && featured && resource.id === featured.id ? '<span class="badge">精选</span>' : ''
      }</strong><span>${escape(resource.summary)}</span></span>
      <span class="C-row__cell">${escape(resource.cost)}</span>
      <span class="C-row__cell C-row__cell--muted">${escape(
        resource.platforms.length > 2
          ? `${resource.platforms.slice(0, 2).join(' · ')} +${resource.platforms.length - 2}`
          : resource.platforms.join(' · ') || '—',
      )}</span>
      <span class="C-row__state ${state.tone === 'warn' ? 'is-warn' : ''}"><i class="dot ${
        state.tone === 'warn' ? 'dot--warn' : 'dot--ok'
      }"></i>${state.text}</span>
      <span class="C-row__chev" aria-hidden="true">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M2 4.5 6 8.5l4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg>
      </span>
    </summary>
    <div class="C-row__panelWrap"><div class="C-panel">
      <dl class="C-panel__facts">
        <div><dt>使用门槛</dt><dd>${escape(ACCESS[resource.access] ?? '门槛待确认')}</dd></div>
        <div><dt>适用范围</dt><dd>${escape(SCOPE[resource.scope?.type ?? 'unknown'] ?? '范围待确认')}</dd></div>
        <div><dt>费用与许可</dt><dd>${escape(resource.cost)}</dd></div>
        <div><dt>核验</dt><dd>${state.text}${resource.checkedAt ? ` · ${escape(resource.checkedAt)}` : ''}</dd></div>
        <div style="grid-column:1/-1"><dt>需要注意</dt><dd>${escape(resource.caveat)}</dd></div>
      </dl>
      <div class="C-panel__actions">
        <a class="btn btn--primary" href="#">前往官方资源 ${arrow}</a>
        <a class="btn" href="#">完整页面</a>
        <a class="btn btn--ghost" href="#">报告问题</a>
        <span class="meta">${escape(categoryName(resource.category))} · ${escape(resource.kind)}</span>
      </div>
    </div></div>
  </details>`;
}

function featuredMarkup(resource) {
  if (!resource) return '';
  const state = stateOf(resource);
  const image = media(resource);
  return `<a class="C-featured m-rise" href="#" style="--m-delay:60ms" data-featured-block aria-labelledby="C-featured-title">
    <span class="C-featured__label">精选</span>
    <span class="C-featured__body">
      <strong id="C-featured-title">${escape(resource.title)}</strong>
      <span class="C-featured__summary">${escape(resource.summary)}</span>
    </span>
    <span class="C-featured__meta">
      <span>${escape(resource.cost)}</span>
      <span class="C-row__state ${state.tone === 'warn' ? 'is-warn' : ''}"><i class="dot ${
        state.tone === 'warn' ? 'dot--warn' : 'dot--ok'
      }"></i>${state.text}</span>
    </span>
    ${image ? `<span class="C-featured__thumb thumb"><img src="${image.src}" alt="" width="160" height="100" loading="lazy" /></span>` : ''}
    ${arrow}
  </a>`;
}

function emptyFilterMarkup() {
  return `<div class="empty" data-empty hidden>
    <h2>没有找到匹配的资源</h2>
    <p>换一个用途关键词，或清除分类、类型与平台限制再试试。</p>
    <div class="empty__actions">
      <button class="btn btn--primary" type="button" data-reset>查看全部资源</button>
      <a class="btn" href="#">推荐一个资源</a>
    </div>
  </div>`;
}

function zeroMarkup() {
  return `<div class="empty" data-empty>
    <h2>这个实例还没有公开资源</h2>
    <p>维护者发布内容后会出现在这里。现在可以先了解收录标准，或推荐一条值得整理的工具。</p>
    <ol class="empty__steps">
      <li><b>01</b>阅读收录说明，确认费用与使用条件怎么写。</li>
      <li><b>02</b>提交想看的资源，维护者评估后入库。</li>
      <li><b>03</b>资源发布后，这里会出现分类、目录与搜索。</li>
    </ol>
    <div class="empty__actions">
      <a class="btn btn--primary" href="#">了解收录标准</a>
      <a class="btn" href="#">推荐一个资源</a>
    </div>
  </div>`;
}

function railMarkup() {
  const items = liveCategories
    .map(
      (category, index) =>
        `<button type="button" data-cat-btn data-cat="${category.id}" aria-pressed="false" style="--i:${index + 1}">${escape(
          categoryName(category.id),
        )}<b>${inCategory(category.id).length}</b></button>`,
    )
    .join('');
  return `<nav class="C-nav" aria-label="按分类筛选">
    <span class="C-nav__pill" aria-hidden="true"></span>
    <span class="C-rail__indicator" aria-hidden="true"></span>
    <button type="button" data-cat-btn data-cat="all" aria-pressed="true" style="--i:0">全部资源<b>${resources.length}</b></button>
    ${items}
  </nav>`;
}

function render() {
  const zero = resources.length === 0;
  const kinds = [...new Set(resources.map((resource) => resource.kind))];
  const platforms = [...new Set(resources.flatMap((resource) => resource.platforms))];

  const rail = `<aside class="C-rail" aria-label="资源导航">
      <a class="brand" href="#"><span class="brand__mark" aria-hidden="true">${escape(
        [...brands.name][0],
      )}</span><div><strong>${escape(brands.name)}</strong><span>${escape(brands.subtitle)}</span></div></a>
      ${
        zero
          ? ''
          : `<div class="m-fade" style="--m-delay:120ms"><p class="C-rail__label">分类</p>${railMarkup()}</div>
             <div class="C-rail__note m-fade" style="--m-delay:200ms">
               <strong>核验不等于实测</strong>
               <span>费用与资格以提供方最新说明为准；核验状态只代表我们核对过公开页面。</span>
               <a href="#">了解收录标准</a>
             </div>`
      }
      <div class="C-rail__foot"><a href="#">使用指南</a><a href="#">收录说明</a><a href="#">反馈与推荐</a><a href="#">管理入口</a></div>
    </aside>`;

  const kindOptions = [{ value: 'all', label: '所有类型' }, ...kinds.map((kind) => ({ value: kind, label: kind }))];
  const platformOptions = [{ value: 'all', label: '所有平台' }, ...platforms.map((platform) => ({ value: platform, label: platform }))];

  const toolbar = `<div class="C-toolbar">
      <form class="C-toolbar__search" role="search" data-search-form>
        ${searchIcon}
        <input type="search" placeholder="搜索资源、用途或标签" aria-label="搜索资源" data-search-input />
      </form>
      ${menuMarkup('kind', '资源类型', kindOptions, filters.kind)}
      ${menuMarkup('platform', '支持平台', platformOptions, filters.platform)}
      <button class="btn btn--ghost" type="button" data-reset>重置</button>
      <span class="C-toolbar__count" data-count aria-live="polite"><span class="num">${zero ? 0 : resources.length}</span> 项</span>
    </div>`;

  const body = zero
    ? `<div class="C-intro"><h1>资源目录</h1><p>这个实例还没有公开资源。维护者发布后，分类与目录会出现在这里。</p></div>${zeroMarkup()}`
    : `<div class="C-intro">
         <h1 class="m-fade">资源目录</h1>
         <p class="m-rise">${escape(brands.subtitle)}。展开任意一行即可就地看到使用门槛、适用范围与核验时间，不必跳转。</p>
       </div>
       ${resources.length > 5 ? featuredMarkup(featured) : ''}
       <div class="C-table">
         <div class="C-thead" aria-hidden="true"><span>资源</span><span>费用</span><span>平台</span><span>核验</span><span></span></div>
         <div id="catalog-rows">${resources.map((resource) => rowMarkup(resource)).join('')}</div>
       </div>
       ${emptyFilterMarkup()}`;

  return `<div class="sC">
    <a class="skip" href="#main">跳到主要内容</a>
    <div class="C-shell">
      ${rail}
      <div class="C-main">
        ${toolbar}
        <div class="C-body" id="main">${body}</div>
      </div>
    </div>
    ${LEVEL === 3 ? '<div class="m-progress" aria-hidden="true"><span></span></div>' : ''}
  </div>`;
}

document.documentElement.dataset.motion = String(LEVEL);
document.documentElement.dataset.scheme = 'c';
document.getElementById('app').innerHTML = render();
// 先挂上"入场前"状态（opacity/位移），下一帧再放行：
// 只在同一帧里加两个 class，浏览器会把两次样式合并，看不到过渡。
document.documentElement.classList.add('m-ready');

/* ==========================================================================
   运动控制
   ========================================================================== */

const rows = [...document.querySelectorAll('[data-row]')];
const catButtons = [...document.querySelectorAll('[data-cat-btn]')];
const searchInput = document.querySelector('[data-search-input]');
const searchForm = document.querySelector('[data-search-form]');
const countLabel = document.querySelector('[data-count]');
const emptyFilter = document.querySelector('.empty[data-empty]:not([data-empty="zero"])');
const featuredBlockEl = document.querySelector('[data-featured-block]');
const featuredRow = document.querySelector('[data-featured-row]');
const toolbar = document.querySelector('.C-toolbar');
const indicator = document.querySelector('.C-rail__indicator');
const nav = document.querySelector('.C-nav');
const progressBar = document.querySelector('.m-progress span');

let category = 'all';
// 切换有 120ms 过渡窗口：用 pendingCategory 记住「将要去哪」，
// 否则窗口内点回当前分类会被当成 no-op，最终停在上一次的选择上。
let pendingCategory = 'all';
let lastCount = null;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function animate(el, frames, options) {
  if (REDUCED || !el?.animate) return null;
  return el.animate(frames, { duration: 320, easing: EASE, fill: 'both', ...options });
}

/* ---------- 入场编排 ---------- */
/* 分组给延迟，而不是把整页元素拉成一条长队：否则侧栏、行、精选会互相拖慢，
   首屏会出现一段"什么都没有"的空白。 */
async function entrance() {
  const rail = document.querySelector('.C-rail');
  const h1 = document.querySelector('.sC h1');
  const introP = document.querySelector('.C-intro p');
  const featuredEl = document.querySelector('.C-featured');
  const thead = document.querySelector('.C-thead');
  const table = document.querySelector('.C-table');
  const railBits = [...document.querySelectorAll('.C-rail .m-fade')];
  const bodyRows = [...document.querySelectorAll('#catalog-rows .C-row')].slice(0, 14);
  const stagger = LEVEL === 1 ? 20 : LEVEL === 2 ? 26 : 34;
  const base = LEVEL === 1 ? 0 : LEVEL === 2 ? 20 : 60;

  const reveal = (el, delay) => {
    if (!el) return;
    el.style.setProperty('--m-delay', `${delay}ms`);
    el.classList.add('is-in');
  };

  if (REDUCED) {
    document.querySelectorAll('.m-rise, .m-fade').forEach((el) => el.classList.add('is-in'));
    rail?.classList.add('is-in');
    h1?.classList.add('is-in');
    table?.classList.add('is-in');
    return;
  }

  // 侧栏先到位，撑住整页结构
  rail?.classList.add('is-in');

  if (LEVEL === 3) {
    // 标题拆字，逐字落下
    if (h1) {
      const text = h1.textContent ?? '';
      h1.textContent = '';
      [...text].forEach((char, index) => {
        const span = document.createElement('span');
        span.className = 'char';
        span.style.setProperty('--m-delay', `${base + index * 55}ms`);
        span.textContent = char;
        h1.appendChild(span);
      });
      h1.classList.add('is-in');
    }
  } else {
    reveal(h1, base);
  }

  reveal(introP, base + 40);
  reveal(featuredEl, base + 70);
  reveal(thead, base + 100);
  railBits.forEach((el, index) => reveal(el, base + 120 + index * 50));
  bodyRows.forEach((el, index) => reveal(el, base + 110 + index * stagger));

  if (LEVEL === 3) setTimeout(() => table?.classList.add('is-in'), base + 160);
  else table?.classList.add('is-in');

  // 分类按钮逐个滑入：比整块淡入更有"列表就位"的感觉
  if (LEVEL >= 2) {
    nav?.querySelectorAll('button').forEach((button, index) => {
      button.animate(
        [
          { opacity: 0, transform: 'translateX(-6px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 260, delay: base + 140 + index * 24, easing: EASE, fill: 'both' },
      );
    });
  }

  // 未进入 bodyRows 的其余 .m-rise（例如空站提示）直接到位，避免遗留隐形元素
  document.querySelectorAll('.m-rise:not(.is-in), .m-fade:not(.is-in)').forEach((el) => {
    el.style.setProperty('--m-delay', `${base + 140}ms`);
    el.classList.add('is-in');
  });
}

/* ---------- 数字 ---------- */
function digitsMarkup(value) {
  return [...String(value)].map((char) => `<span class="digit"><span>${char}</span></span>`).join('');
}

async function setCount(value, animateIt) {
  if (!countLabel) return;
  const num = countLabel.querySelector('.num');
  if (!num) {
    countLabel.innerHTML = `<span class="num">${value}</span> 项`;
    return;
  }
  if (!animateIt || REDUCED) {
    num.textContent = String(value);
    return;
  }
  if (LEVEL >= 2) {
    num.innerHTML = digitsMarkup(value);
    // 每一位数字从上方滚入，错峰 40ms，总时长不超过 320ms
    num.querySelectorAll('.digit > span').forEach((digit, index) => {
      digit.animate([{ transform: 'translateY(-110%)' }, { transform: 'none' }], {
        duration: 320,
        delay: index * 40,
        easing: EASE,
        fill: 'both',
      });
    });
    countLabel.classList.add('is-bump');
    await wait(340);
    countLabel.classList.remove('is-bump');
    return;
  }
  // 1 级：纯数字递进
  const from = Number(num.textContent ?? 0) || 0;
  const start = performance.now();
  const duration = 420;
  const step = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - (1 - t) ** 3;
    num.textContent = String(Math.round(from + (value - from) * eased));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ---------- 侧栏指示条 ---------- */
function moveIndicator(animateIt = true) {
  if (!nav) return;
  const active = nav.querySelector('button[aria-pressed="true"]');
  const pill = nav.querySelector('.C-nav__pill');
  if (!active) {
    if (indicator) indicator.style.opacity = '0';
    if (pill) pill.style.opacity = '0';
    return;
  }
  const navRect = nav.getBoundingClientRect();
  const rect = active.getBoundingClientRect();
  if (rect.height === 0) {
    if (indicator) indicator.style.opacity = '0';
    if (pill) pill.style.opacity = '0';
    return;
  }
  const x = rect.left - navRect.left;
  const y = rect.top - navRect.top;

  // 药丸底：整块跟着当前项移动，宽高一起变
  if (pill) {
    pill.style.opacity = '1';
    pill.style.width = `${rect.width}px`;
    pill.style.height = `${rect.height}px`;
    pill.style.transform = `translate(${x}px, ${y}px)`;
    pill.style.transition = !animateIt || REDUCED ? 'none' : '';
  }

  if (indicator) {
    indicator.style.opacity = '1';
    indicator.style.height = `${Math.max(12, rect.height - 12)}px`;
    indicator.style.transform = `translate(${x}px, ${y + 6}px)`;
    indicator.style.transition = !animateIt || REDUCED ? 'none' : '';
  }
}

/* ---------- 展开面板 ---------- */
/* 高度用 WAAPI 直接动画（0 → 内容高度），收起时 200ms 归零并立刻关闭原生 details。
   不用 grid-template-rows / transitionend：
   - 前者每帧触发布局，收起最后一下会明显掉帧；
   - 后者会被子元素的 opacity 过渡触发，导致"还没收完就关"或"关晚了"。
   没有 JS 时 details 原生展开，面板高度为 auto，不影响阅读。 */
document.querySelectorAll('.C-row').forEach((row) => {
  const summary = row.querySelector('summary');
  const wrap = row.querySelector('.C-row__panelWrap');
  if (!summary || !wrap) return;
  const openDuration = LEVEL === 1 ? 240 : LEVEL === 2 ? 320 : 380;
  const closeDuration = LEVEL === 1 ? 180 : LEVEL === 2 ? 220 : 240;
  let busy = false;

  const setChildDelays = (base, step) => {
    row.querySelectorAll('.C-panel > *').forEach((el, index) => {
      el.style.setProperty('--m-delay', `${base + index * step}ms`);
    });
  };

  summary.addEventListener('click', (event) => {
    event.preventDefault();
    if (busy) return;
    const willOpen = !row.hasAttribute('data-open');

    if (willOpen) {
      busy = true;
      row.classList.remove('is-closing');
      row.open = true;
      const kids = [...row.querySelectorAll('.C-panel > *')];
      // 先把子项钉在"未入场"状态并强制一帧，随后再放行，
      // 否则同一个任务里加 data-open 会直接到达终态，错峰淡入根本看不到。
      kids.forEach((el) => {
        el.style.transition = 'none';
        el.style.opacity = '0';
        el.style.transform = 'translateY(6px)';
      });
      setChildDelays(LEVEL === 3 ? 90 : 20, LEVEL === 3 ? 60 : 24);
      void wrap.offsetHeight;
      kids.forEach((el) => {
        el.style.transition = '';
        el.style.opacity = '';
        el.style.transform = '';
      });
      row.setAttribute('data-open', '');
      if (REDUCED || typeof wrap.animate !== 'function') {
        wrap.style.height = '';
        busy = false;
        return;
      }
      // 先量出内容高度，再把高度钉到 0，从 0 长到目标高度
      const target = wrap.scrollHeight;
      wrap.style.height = '0px';
      const animation = wrap.animate(
        [{ height: '0px' }, { height: `${target}px` }],
        { duration: openDuration, easing: EASE, fill: 'both' },
      );
      const done = () => {
        wrap.style.height = '';
        busy = false;
      };
      animation.onfinish = done;
      animation.oncancel = done;
      return;
    }

    // 收起：立刻撤掉 data-open（箭头回转），内容用 is-closing 快速淡出，高度随后收完
    busy = true;
    const from = wrap.getBoundingClientRect().height;
    row.classList.add('is-closing');
    row.removeAttribute('data-open');
    setChildDelays(0, 0);
    if (REDUCED || typeof wrap.animate !== 'function') {
      row.open = false;
      row.classList.remove('is-closing');
      wrap.style.height = '';
      busy = false;
      return;
    }
    wrap.style.height = `${from}px`;
    const animation = wrap.animate(
      [{ height: `${from}px` }, { height: '0px' }],
      // 标准缓动：起步不猛、收尾不砸；内容在 110ms 内已淡出，后面只剩空壳在收
      { duration: closeDuration, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'both' },
    );
    const done = () => {
      row.open = false;
      wrap.style.height = '';
      row.classList.remove('is-closing');
      busy = false;
    };
    animation.onfinish = done;
    animation.oncancel = done;
  });
});

/* ---------- 精选条显隐（高度动画） ---------- */
/* 筛选开始时精选条要收起：直接 hidden 会让下面的表格瞬间上跳 80px，
   所以先把它高度收到 0，再置 hidden；回到"全部"时反向展开。 */
let featuredShown = true;
let featuredToken = 0;

function syncFeatured(visible, animate) {
  if (!featuredBlockEl) return;
  if (visible === featuredShown) return;
  featuredShown = visible;
  const token = ++featuredToken;

  // 先清掉上一次的动画与内联尺寸：否则快速切换时，旧的 onfinish 会把新动画关掉
  featuredBlockEl.getAnimations().forEach((animation) => animation.cancel());
  featuredBlockEl.style.height = '';
  featuredBlockEl.style.overflow = '';

  if (!animate || REDUCED || typeof featuredBlockEl.animate !== 'function') {
    featuredBlockEl.hidden = !visible;
    return;
  }

  featuredBlockEl.hidden = false;
  const natural = Math.round(featuredBlockEl.getBoundingClientRect().height);
  const margin = parseFloat(getComputedStyle(featuredBlockEl).marginBottom) || 0;
  featuredBlockEl.style.overflow = 'hidden';

  const from = visible ? { height: '0px', marginBottom: '0px', opacity: 0 } : { height: `${natural}px`, marginBottom: `${margin}px`, opacity: 1 };
  const to = visible ? { height: `${natural}px`, marginBottom: `${margin}px`, opacity: 1 } : { height: '0px', marginBottom: '0px', opacity: 0 };
  const animation = featuredBlockEl.animate([from, to], {
    duration: visible ? 220 : 120,
    easing: visible ? EASE : 'cubic-bezier(0.4, 0, 0.7, 1)',
    fill: 'both',
  });
  animation.onfinish = animation.oncancel = () => {
    if (token !== featuredToken) return;
    featuredBlockEl.hidden = !visible;
    featuredBlockEl.style.height = '';
    featuredBlockEl.style.overflow = '';
    animation.cancel();
  };
}

/* ---------- 列表整体切换（分类 / 类型 / 平台） ---------- */
/* 先在 120ms 里把表格淡出并轻微上移，换完数据再 200ms 淡入。
   只用于"明确切换筛选条件"，搜索输入仍保持即时过滤，不打乱打字节奏。 */
let swapToken = 0;

async function runSwap(update) {
  const table = document.querySelector('.C-table');
  if (REDUCED || LEVEL < 2 || !table) {
    update();
    applyFilter(true);
    return;
  }
  const token = ++swapToken;
  // 精选条在表格淡出阶段就收起：等表格透明时再收，会在淡入过程中把列表顶上去
  if (featuredBlockEl && !featuredBlockEl.hidden) syncFeatured(false, true);
  table.getAnimations().forEach((animation) => animation.cancel());
  table.animate(
    [
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: 'translateY(-3px)' },
    ],
    { duration: 120, easing: 'cubic-bezier(0.4, 0, 0.7, 1)', fill: 'both' },
  );
  await wait(120);
  if (token !== swapToken) return;

  update();
  applyFilter(true);

  requestAnimationFrame(() => {
    if (token !== swapToken) return;
    table.getAnimations().forEach((animation) => animation.cancel());
    const inAnimation = table.animate(
      [
        { opacity: 0, transform: 'translateY(3px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 200, easing: EASE, fill: 'both' },
    );
    // 只清理这一次的动画：统一 cancel 会误杀下一次切换刚起步的淡出
    inAnimation.onfinish = inAnimation.oncancel = () => {
      inAnimation.cancel();
    };
  });
}

/* ---------- 筛选 + FLIP ---------- */
async function applyFilter(animateIt = false) {
  const words = (searchInput?.value ?? '').toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const kind = filters.kind;
  const platform = filters.platform;
  const filtering = words.length > 0 || category !== 'all' || kind !== 'all' || platform !== 'all';

  const before = new Map();
  const wasHidden = new Map();
  for (const row of rows) wasHidden.set(row, row.hidden);
  if (animateIt && !REDUCED && LEVEL >= 2) {
    for (const row of rows) if (!row.hidden) before.set(row, row.getBoundingClientRect());
  }

  // 不 await：精选条的收起与表格淡入并行，避免把整段切换拖长
  syncFeatured(!filtering, animateIt);
  let visible = 0;
  for (const row of rows) {
    const text = (row.dataset.search ?? '').toLocaleLowerCase();
    const platforms = (row.dataset.platforms ?? '').split(' ').filter(Boolean);
    const suppressed = Boolean(featuredBlockEl) && row === featuredRow && !filtering;
    const hide =
      suppressed ||
      (category !== 'all' && row.dataset.cat !== category) ||
      (kind !== 'all' && row.dataset.kind !== kind) ||
      (platform !== 'all' && !platforms.includes(platform)) ||
      !words.every((word) => text.includes(word));
    if (hide && row.open) {
      row.removeAttribute('data-open');
      row.open = false;
      const wrap = row.querySelector('.C-row__panelWrap');
      if (wrap) wrap.style.height = '';
    }
    row.hidden = hide;
    if (!hide) visible++;
  }
  if (featuredBlockEl && !filtering) visible += 1;

  for (const button of catButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.cat === category));
  }
  moveIndicator(animateIt);
  if (emptyFilter) emptyFilter.hidden = visible > 0;
  if (lastCount !== visible) {
    await setCount(visible, animateIt);
    lastCount = visible;
  }

  // 新进入的行：从下方 6px 淡入，按顺序错峰（不做 FLIP，避免两套位移打架）
  if (animateIt && !REDUCED && LEVEL >= 2) {
    let entered = 0;
    for (const row of rows) {
      if (row.hidden || !wasHidden.get(row)) continue;
      row.animate(
        [
          { opacity: 0, transform: 'translateY(6px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 240, delay: Math.min(entered, 10) * 18, easing: EASE, fill: 'both' },
      );
      entered += 1;
    }
  }

  // FLIP：剩下的行从旧位置滑到新位置
  if (animateIt && !REDUCED && LEVEL >= 2) {
    for (const [row, rect] of before) {
      if (row.hidden) continue;
      const now = row.getBoundingClientRect();
      const dy = rect.top - now.top;
      if (Math.abs(dy) < 1) continue;
      row.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], {
        duration: 260,
        easing: EASE,
      });
    }
  }
}

/* ---------- 交互绑定 ---------- */
catButtons.forEach((button) =>
  button.addEventListener('click', () => {
    const next = button.dataset.cat ?? 'all';
    if (next === pendingCategory) return;
    pendingCategory = next;
    runSwap(() => {
      category = next;
    });
  }),
);
searchInput?.addEventListener('input', () => applyFilter(true));
searchForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  applyFilter(true);
});
document.querySelectorAll('[data-reset]').forEach((button) =>
  button.addEventListener('click', () => {
    category = 'all';
    pendingCategory = 'all';
    if (searchInput) searchInput.value = '';
    resetMenus();
    applyFilter(true);
    searchInput?.focus({ preventScroll: true });
  }),
);
window.addEventListener('keydown', (event) => {
  const typing = /^(input|textarea|select)$/i.test(document.activeElement?.tagName ?? '');
  const menuOpen = Boolean(document.querySelector('.C-menu.is-open'));
  if (event.key === '/' && !typing && !menuOpen) {
    event.preventDefault();
    searchInput?.focus();
  }
  if (event.key === 'Escape' && document.activeElement === searchInput) {
    if (searchInput) searchInput.value = '';
    category = 'all';
    resetMenus();
    applyFilter(true);
  }
});

/* ---------- 滚动状态 ---------- */
let scrollQueued = false;
function onScroll() {
  if (scrollQueued) return;
  scrollQueued = true;
  requestAnimationFrame(() => {
    scrollQueued = false;
    const y = window.scrollY;
    toolbar?.classList.toggle('is-scrolled', y > 8);
    if (progressBar) {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, y / max) : 0;
      progressBar.style.transform = `scaleY(${ratio})`;
    }
    if (LEVEL >= 2 && LONG.matches && !REDUCED) {
      const note = document.querySelector('.C-rail__note');
      if (note) note.style.transform = `translateY(${Math.min(10, y * 0.02)}px)`;
    }
  });
}
window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', () => {
  moveIndicator(false);
  onScroll();
});

/* ---------- 筛选菜单行为 ---------- */
const menus = [...document.querySelectorAll('[data-menu]')];

function closeOtherMenus(except) {
  for (const root of menus) {
    if (root === except || !root.classList.contains('is-open')) continue;
    root.classList.remove('is-open');
    root.querySelector('[data-menu-button]')?.setAttribute('aria-expanded', 'false');
  }
}

function setupMenu(root) {
  const name = root.dataset.menu;
  const button = root.querySelector('[data-menu-button]');
  const panel = root.querySelector('[data-menu-panel]');
  const label = root.querySelector('[data-menu-value]');
  const options = [...panel.querySelectorAll('[role="option"]')];
  let activeIndex = Math.max(0, options.findIndex((option) => option.dataset.value === filters[name]));

  const setActive = (index) => {
    activeIndex = (index + options.length) % options.length;
    options.forEach((option, i) => option.classList.toggle('is-active', i === activeIndex));
    panel.setAttribute('aria-activedescendant', options[activeIndex].id);
    options[activeIndex].scrollIntoView({ block: 'nearest' });
  };

  const open = () => {
    if (root.classList.contains('is-open')) return;
    closeOtherMenus(root);
    root.classList.add('is-open');
    button.setAttribute('aria-expanded', 'true');
    setActive(Math.max(0, options.findIndex((option) => option.getAttribute('aria-selected') === 'true')));
    panel.focus({ preventScroll: true });
  };

  const close = (refocus = true) => {
    if (!root.classList.contains('is-open')) return;
    root.classList.remove('is-open');
    button.setAttribute('aria-expanded', 'false');
    panel.removeAttribute('aria-activedescendant');
    if (refocus) button.focus({ preventScroll: true });
  };

  const commit = (option) => {
    if (!option || option.dataset.value === filters[name]) {
      close();
      return;
    }
    close();
    runSwap(() => {
      filters[name] = option.dataset.value;
      options.forEach((item) => item.setAttribute('aria-selected', String(item === option)));
      label.textContent = option.querySelector('span')?.textContent ?? '';
    });
  };

  button.addEventListener('click', () => (root.classList.contains('is-open') ? close() : open()));
  button.addEventListener('keydown', (event) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
      event.preventDefault();
      open();
      if (event.key === 'ArrowUp') setActive(activeIndex - 1);
    }
  });
  panel.addEventListener('keydown', (event) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setActive(activeIndex + 1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        setActive(activeIndex - 1);
        break;
      case 'Home':
        event.preventDefault();
        setActive(0);
        break;
      case 'End':
        event.preventDefault();
        setActive(options.length - 1);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        commit(options[activeIndex]);
        break;
      case 'Escape':
        event.preventDefault();
        close();
        break;
      case 'Tab':
        close(false);
        break;
      default:
        break;
    }
  });
  options.forEach((option, index) => {
    option.addEventListener('pointerenter', () => setActive(index));
    option.addEventListener('click', () => commit(option));
  });
}

menus.forEach(setupMenu);

/* 分类横向滚动：到末尾时取消右缘渐隐，避免最后一个 chip 一直发虚 */
const navScroller = document.querySelector('.C-nav');
function syncNavFade() {
  if (!navScroller) return;
  const max = navScroller.scrollWidth - navScroller.clientWidth;
  navScroller.classList.toggle('is-end', max > 0 && navScroller.scrollLeft >= max - 2);
}
navScroller?.addEventListener('scroll', syncNavFade, { passive: true });
window.addEventListener('resize', syncNavFade);
syncNavFade();

function resetMenus() {
  filters = { kind: 'all', platform: 'all' };
  for (const root of menus) {
    const options = [...root.querySelectorAll('[role="option"]')];
    const first = options[0];
    options.forEach((option) => option.setAttribute('aria-selected', String(option === first)));
    const label = root.querySelector('[data-menu-value]');
    if (label && first) label.textContent = first.querySelector('span')?.textContent ?? '';
  }
}

document.addEventListener('pointerdown', (event) => {
  for (const root of menus) {
    if (root.classList.contains('is-open') && !root.contains(event.target)) {
      root.classList.remove('is-open');
      root.querySelector('[data-menu-button]')?.setAttribute('aria-expanded', 'false');
    }
  }
});


/* ---------- 移动端：分类并入工具栏 ---------- */
/* ≤600px 时侧栏整体隐藏，把分类导航搬进吸顶工具栏的第一行。
   这样"分类 → 搜索 → 筛选"在同一个容器里，结构上不存在可以留白的夹层。 */
const mobileQuery = matchMedia('(max-width: 600px)');

function syncMobileChips() {
  const railEl = document.querySelector('.C-rail');
  const toolbarEl = document.querySelector('.C-toolbar');
  if (!railEl || !toolbarEl) return;
  const chips = railEl.querySelector(':scope > div');
  if (!chips) return;

  if (mobileQuery.matches) {
    if (chips.parentElement !== toolbarEl) {
      chips.classList.add('C-toolbar__chips');
      toolbarEl.insertBefore(chips, toolbarEl.firstChild);
    }
    railEl.setAttribute('aria-hidden', 'true');
  } else {
    if (chips.parentElement !== railEl) {
      chips.classList.remove('C-toolbar__chips');
      const note = railEl.querySelector('.C-rail__note');
      railEl.insertBefore(chips, note ?? null);
    }
    railEl.removeAttribute('aria-hidden');
  }
  moveIndicator(false);
}

mobileQuery.addEventListener?.('change', syncMobileChips);
syncMobileChips();

/* ---------- 移动端顶部兜底 ---------- */
/* 桌面端侧栏是 sticky 100vh；移动端必须只占内容高度。
   这里再做一次运行时校正：即使样式表被旧版本覆盖、或有额外块被塞进侧栏，
   也不会在分类下面留出一整块空白。 */
function repairMobileHeader() {
  if (!matchMedia('(max-width: 1080px)').matches) return;
  const rail = document.querySelector('.C-rail');
  const toolbar = document.querySelector('.C-toolbar');
  if (!rail || !toolbar) return;

  // 1) 侧栏只占内容高度，非导航块一律不参与布局
  rail.style.position = 'static';
  rail.style.height = 'auto';
  rail.style.minHeight = '0';
  for (const child of [...rail.children]) {
    const isBrand = child.classList.contains('brand');
    const holdsNav = Boolean(child.querySelector?.('.C-nav'));
    if (!isBrand && !holdsNav) child.style.display = 'none';
  }

  // 2) 菜单面板必须是绝对定位：一旦变成 in-flow，会把工具栏撑高、在分类下面留白
  for (const menu of document.querySelectorAll('.C-menu')) {
    if (getComputedStyle(menu).position === 'static') menu.style.position = 'relative';
  }
  for (const panel of document.querySelectorAll('.C-menu__panel')) {
    if (getComputedStyle(panel).position !== 'absolute') {
      panel.style.position = 'absolute';
      panel.style.top = 'calc(100% + 6px)';
      panel.style.left = '0';
    }
  }

  const main = document.querySelector('.C-main');
  if (main) {
    main.style.marginTop = '0';
    main.style.paddingTop = '0';
  }

  // 3) 仍有多余空白：找到占据这段空白的空元素并折叠，最多三轮
  for (let round = 0; round < 3; round += 1) {
    const railRect = rail.getBoundingClientRect();
    const toolbarRect = toolbar.getBoundingClientRect();
    const gap = Math.round(toolbarRect.top - railRect.bottom);
    if (gap <= 8) return;

    const x = Math.round(window.innerWidth / 2);
    const y = Math.round(railRect.bottom + gap / 2);
    const culprit = document.elementFromPoint(x, y);
    const empty = culprit && culprit !== document.body && !(culprit.textContent ?? '').trim();
    if (empty) {
      culprit.style.display = 'none';
      continue;
    }

    // 工具栏自己很高但又没有打开菜单：把可能的 in-flow 面板再压一次
    if (toolbarRect.height > 140 && !document.querySelector('.C-menu.is-open')) {
      toolbar.style.position = 'static';
      toolbar.style.marginTop = '0';
      toolbar.style.alignContent = 'flex-start';
      for (const panel of document.querySelectorAll('.C-menu__panel')) {
        panel.style.cssText += ';position:absolute !important;visibility:hidden;';
      }
      continue;
    }

    console.warn('[sjrs] 移动端顶部仍有 ' + gap + 'px 间隙', {
      railBottom: Math.round(railRect.bottom),
      toolbarTop: Math.round(toolbarRect.top),
      occupyingElement: culprit ? `${culprit.tagName}.${(culprit.className || '').toString().trim().replace(/\s+/g, '.')}` : null,
    });
    return;
  }
}

/* ---------- 启动 ---------- */
lastCount = resources.length;
setCount(resources.length, false);
applyFilter(false);
moveIndicator(false);
// 双 rAF：保证第一帧已经以"入场前"状态绘制过，过渡才有起点
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    repairMobileHeader();
    entrance();
    setTimeout(() => moveIndicator(false), 60);
  });
});

// 空站：没有行可展示时也要有入场
if (resources.length === 0) {
  document.querySelectorAll('.C-intro, .empty').forEach((el) => el.classList.add('is-in'));
}
