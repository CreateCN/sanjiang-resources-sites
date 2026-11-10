/* 首页交互：筛选、URL 同步和行内展开。CSS 处理控件反馈，WAAPI 处理结果和面板。 */
import { catalogDensity } from '../lib/catalog-density';

const EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const root = document.documentElement;
const form = document.querySelector<HTMLFormElement>('#resource-search');
const input = document.querySelector<HTMLInputElement>('#search');
const typeSelect = document.querySelector<HTMLSelectElement>('#portal-kind');
const platformSelect = document.querySelector<HTMLSelectElement>('#portal-platform');
const rows = [...document.querySelectorAll<HTMLDetailsElement>('[data-resource]')].filter((row) => row.tagName === 'DETAILS');
const strip = document.querySelector<HTMLElement>('[data-featured-strip]');
const featuredRow = document.querySelector<HTMLDetailsElement>('[data-featured-row]');
const shelfButtons = [...document.querySelectorAll<HTMLButtonElement>('.filter-button[data-category]')];
const empty = document.querySelector<HTMLElement>('#empty-state');
const count = document.querySelector<HTMLElement>('#result-count');
const nav = document.querySelector<HTMLElement>('#ledger-nav');
const categoryJump = document.querySelector<HTMLButtonElement>('#jump-to-category');
const categoryLabel = categoryJump?.querySelector<HTMLElement>('[data-current-category]');
const pill = document.querySelector<HTMLElement>('.ledger-nav__pill');
const indicator = document.querySelector<HTMLElement>('.ledger-nav__indicator');
const toolbar = document.querySelector<HTMLElement>('.ledger-toolbar');
const catalog = document.querySelector<HTMLElement>('#catalog');
const directoryTitle = document.querySelector<HTMLElement>('#directory-title');
const shell = catalog?.closest<HTMLElement>('.ledger-shell');
const rail = nav?.closest<HTMLElement>('.ledger-rail');
const fewReset = document.querySelector<HTMLButtonElement>('#few-reset');

let category = 'all';
let lastCount: number | null = null;
let countAnimation: Animation | undefined;
let catalogScroll: AbortController | undefined;
let catalogMotion: Animation | undefined;
const resultAnimations: Animation[] = [];
const disclosureAnimations = new Set<Animation>();

const canAnimate = () => !reducedMotion.matches && typeof document.body.animate === 'function';

/* ---------------- 计数 ---------------- */

function setCount(value: number, animate: boolean) {
  if (!count) return;
  const text = `共 ${value} 项`;
  if (count.textContent === text) return;
  count.textContent = text;
  if (!animate || !canAnimate()) return;
  countAnimation = count.animate([{ opacity: 0.85 }, { opacity: 1 }], { duration: 160, easing: EASE_OUT });
}

function cancelResultAnimations() {
  countAnimation?.cancel();
  countAnimation = undefined;
  for (const animation of resultAnimations) animation.cancel();
  resultAnimations.length = 0;
}

/* ---------------- 侧栏指示条 ---------------- */

function moveIndicator(animate: boolean) {
  if (!nav) return;
  const active = nav.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
  const targets = [pill, indicator];
  if (!active || active.offsetHeight === 0 || window.matchMedia('(max-width: 1080px)').matches) {
    for (const target of targets) if (target) target.style.opacity = '0';
    return;
  }
  const x = active.offsetLeft;
  const y = active.offsetTop;
  const motion = animate && canAnimate();
  if (pill) {
    pill.style.opacity = '1';
    pill.style.width = `${active.offsetWidth}px`;
    pill.style.height = `${active.offsetHeight}px`;
    pill.style.transform = `translate(${x}px, ${y}px)`;
    pill.style.transition = motion ? '' : 'none';
  }
  if (indicator) {
    indicator.style.opacity = '1';
    indicator.style.height = `${Math.max(12, active.offsetHeight - 12)}px`;
    indicator.style.transform = `translate(${x}px, ${y + 6}px)`;
    indicator.style.transition = motion ? '' : 'none';
  }
}

/* ---------------- 就地展开（details 面板） ---------------- */

const OPEN_MS = 220;
const CLOSE_MS = 180;

/** 每一行的"立即关闭"入口：collapse() 用它打断动画，避免旧动画的 onfinish 把行又打开 */
const rowClosers = new WeakMap<HTMLDetailsElement, () => void>();

function initExpandable(row: HTMLDetailsElement) {
  const summary = row.querySelector('summary');
  const wrap = row.querySelector<HTMLElement>('.ledger-row__panelwrap');
  if (!summary || !wrap) return;
  let animation: Animation | null = null;

  const stopAnimation = () => {
    if (!animation) return;
    disclosureAnimations.delete(animation);
    animation.onfinish = null;
    animation.oncancel = null;
    animation.cancel();
    animation = null;
  };

  const returnFocus = () => {
    if (wrap.contains(document.activeElement)) summary.focus({ preventScroll: true });
  };
  const settle = (open: boolean) => {
    if (!open) returnFocus();
    row.open = open;
    row.classList.remove('is-closing');
    wrap.inert = false;
    // 移除 fill 保留的像素高度，窗口变窄时内容才能自然重排。
    stopAnimation();
  };

  rowClosers.set(row, () => settle(false));
  // 键盘进入面板时，直接露出完整内容和焦点环。
  wrap.addEventListener('focusin', () => settle(true));

  summary.addEventListener('click', (event) => {
    // 标题链接是行内唯一的"去详情"入口：点它走导航，不拦。
    if ((event.target as Element | null)?.closest('a[href]')) return;
    event.preventDefault();
    const willOpen = !row.open || row.classList.contains('is-closing');
    if (!canAnimate()) {
      settle(willOpen);
      return;
    }

    // 快速反向操作从当前帧继续。行内面板在流内展开，高度只在这一个面板上过渡。
    const height = row.open ? wrap.getBoundingClientRect().height : 0;
    const opacity = row.open ? Number(getComputedStyle(wrap).opacity) : 0.8;
    stopAnimation();
    row.open = true;
    row.classList.toggle('is-closing', !willOpen);
    if (!willOpen) returnFocus();
    wrap.inert = !willOpen;
    const target = willOpen ? wrap.scrollHeight : 0;
    animation = wrap.animate(
      [{ height: `${height}px`, opacity }, { height: `${target}px`, opacity: willOpen ? 1 : 0 }],
      { duration: willOpen ? OPEN_MS : CLOSE_MS, easing: EASE_OUT, fill: 'both' },
    );
    disclosureAnimations.add(animation);
    animation.onfinish = () => settle(willOpen);
    animation.oncancel = () => settle(willOpen);
  });
}

function collapse(row: HTMLDetailsElement) {
  const closeNow = rowClosers.get(row);
  if (closeNow) {
    closeNow();
    return;
  }
  row.open = false;
}

/* 明确的筛选动作（点分类、改下拉）一律收起已展开的行：
   避免"换了条件、面板还开在一条已经不在结果里的行上"这种残留状态。
   搜索输入不触发——打字时不打断正在读的面板。 */
function collapseAll() {
  for (const row of rows) collapse(row);
}

/* ---------------- 筛选 ---------------- */

function syncCategoryButtons() {
  for (const button of shelfButtons) {
    const active = button.dataset.category === category;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
    if (active && categoryLabel) categoryLabel.textContent = button.querySelector('span')?.textContent ?? '';
  }
}

function applyFilter(historyMode?: 'push' | 'replace', landing?: 'scroll' | 'focus') {
  catalogScroll?.abort();
  const previousTop = landing === 'scroll' && canAnimate() ? catalog?.getBoundingClientRect().top : undefined;
  catalogMotion?.cancel();
  // 先保住当前滚动位置，再缩短结果列表，避免吸顶侧栏被网格底部推走。
  if (landing || shell?.style.minBlockSize) reserveCatalogSpace(scrollY);

  const query = (input?.value ?? '').trim();
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const kind = typeSelect?.value ?? 'all';
  const platform = platformSelect?.value ?? 'all';
  const filtering = words.length > 0 || category !== 'all' || kind !== 'all' || platform !== 'all';

  // 逐键输入立即更新，显式切换筛选时只提示最先出现的少量新结果。
  cancelResultAnimations();
  const animateResults = historyMode === 'push' && canAnimate();
  const entering: HTMLDetailsElement[] = [];

  // 精选条与目录行互换：搜索/筛选生效时精选条收起，该资源回到表格（否则搜索找不到它）。
  if (strip) strip.hidden = filtering;

  let visible = 0;
  for (const row of rows) {
    const text = (row.dataset.search ?? '').toLocaleLowerCase();
    const platforms = (row.dataset.platforms ?? '').split(' ').filter(Boolean);
    const matched =
      (category === 'all' || row.dataset.category === category)
      && (kind === 'all' || row.dataset.kind === kind)
      && (platform === 'all' || platforms.includes(platform))
      && words.every((word) => text.includes(word));
    // 精选行只在"筛选生效"时参与命中；默认视图由精选条代表它（02 §6）。
    const hide = row === featuredRow && !filtering ? true : !matched;
    if (hide && row.open) collapse(row);
    if (animateResults && previousTop === undefined && !hide && row.hidden && entering.length < 3) entering.push(row);
    row.hidden = hide;
    if (!hide) visible += 1;
  }
  if (strip && !strip.hidden) visible += 1;

  syncCategoryButtons();
  moveIndicator(Boolean(historyMode));
  if (empty) empty.hidden = visible > 0;
  if (catalog) catalog.dataset.density = catalogDensity(visible);
  if (fewReset) fewReset.hidden = !filtering;
  if (visible !== lastCount) {
    setCount(visible, animateResults);
    lastCount = visible;
  }
  if (visible === 0 && query.length >= 2) scheduleMiss(query);

  entering.forEach((row, index) => {
    resultAnimations.push(row.animate(
      [{ opacity: 0.85, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }],
      { duration: 160, delay: index * 40, easing: EASE_OUT, fill: 'backwards' },
    ));
  });

  if (historyMode) {
    const url = new URL(window.location.href);
    if (query) url.searchParams.set('q', query); else url.searchParams.delete('q');
    if (category !== 'all') url.searchParams.set('category', category); else url.searchParams.delete('category');
    if (kind !== 'all') url.searchParams.set('type', kind); else url.searchParams.delete('type');
    if (platform !== 'all') url.searchParams.set('platform', platform); else url.searchParams.delete('platform');
    if (url.href !== window.location.href) {
      if (historyMode === 'push') window.history.pushState(null, '', url);
      else window.history.replaceState(null, '', url);
    }
  }
  if (landing) scrollToCatalog(landing === 'focus', previousTop);
}

function restore() {
  const params = new URLSearchParams(window.location.search);
  const requested = params.get('category') ?? 'all';
  const valid = new Set(['all', ...shelfButtons.map((button) => button.dataset.category ?? 'all')]);
  category = valid.has(requested) ? requested : 'all';
  if (input) input.value = params.get('q') ?? '';
  if (typeSelect) typeSelect.value = [...typeSelect.options].some((option) => option.value === params.get('type')) ? (params.get('type') as string) : 'all';
  if (platformSelect) platformSelect.value = [...platformSelect.options].some((option) => option.value === params.get('platform')) ? (params.get('platform') as string) : 'all';
}

function reserveCatalogSpace(top: number) {
  if (!shell) return;
  const bounds = shell.getBoundingClientRect();
  const afterShell = document.body.getBoundingClientRect().bottom - bounds.bottom;
  const railHeight = rail && getComputedStyle(rail).position === 'sticky'
    ? rail.offsetHeight
    : 0;
  const extent = Math.max(root.clientHeight - afterShell, railHeight);
  const minimum = Math.ceil(top + extent - bounds.top - scrollY);
  shell.style.minBlockSize = minimum > 0 ? `${minimum}px` : '';
}

function scrollToCatalog(focus: boolean, previousTop?: number) {
  if (!catalog || !toolbar) return;
  const catalogTop = catalog.getBoundingClientRect().top;
  const top = Math.max(0, Math.floor(catalogTop + scrollY - toolbar.offsetHeight - 16));
  if (previousTop !== undefined) {
    // 精选条出现或收起时，先补偿滚动量，使目录留在原来的屏幕位置。
    const start = Math.max(0, Math.round(scrollY + catalogTop - previousTop));
    reserveCatalogSpace(Math.max(start, top));
    if (start !== scrollY) window.scrollTo({ top: start, behavior: 'instant' });
    const remaining = previousTop - catalog.getBoundingClientRect().top;
    catalogMotion = catalog.animate(
      [{ opacity: 0.9, transform: `translateY(${remaining}px)` }, { opacity: 1, transform: 'none' }],
      { duration: 180, easing: EASE_OUT },
    );
  }
  const currentTop = scrollY;
  const smooth = !focus && !reducedMotion.matches && Math.abs(top - currentTop) > 1;
  reserveCatalogSpace(smooth ? Math.max(currentTop, top) : top);
  if (smooth) {
    catalogScroll = new AbortController();
    document.addEventListener('scrollend', () => reserveCatalogSpace(scrollY), { once: true, signal: catalogScroll.signal });
  }
  window.scrollTo({ top, behavior: smooth ? 'smooth' : 'instant' });
  if (focus) directoryTitle?.focus({ preventScroll: true });
}

/* ---------------- 漏搜上报（保持旧行为：1.2s 去抖、同词只报一次） ---------------- */

const reportedMisses = new Set<string>();
let missTimer: number | undefined;
function scheduleMiss(query: string) {
  const key = query.toLocaleLowerCase().replace(/\s+/g, ' ').slice(0, 60);
  if (key.length < 2 || reportedMisses.has(key)) return;
  if (missTimer) window.clearTimeout(missTimer);
  missTimer = window.setTimeout(() => {
    if (reportedMisses.has(key)) return;
    reportedMisses.add(key);
    void fetch('/api/event/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'search_miss', target: key }),
    }).catch(() => {});
  }, 1200);
}

/* ---------------- 启动 ---------------- */

function init() {
  for (const row of rows) initExpandable(row);
  nav?.classList.add('is-js');

  shelfButtons.forEach((button) => button.addEventListener('click', (event) => {
    category = button.dataset.category ?? 'all';
    collapseAll();
    applyFilter('push', event.detail === 0 ? 'focus' : 'scroll');
  }));
  categoryJump?.addEventListener('click', () => {
    nav?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    nav?.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'center' });
  });
  input?.addEventListener('input', () => applyFilter('replace'));
  typeSelect?.addEventListener('change', () => { collapseAll(); applyFilter('push'); });
  platformSelect?.addEventListener('change', () => { collapseAll(); applyFilter('push'); });
  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    applyFilter('replace', 'focus');
  });

  const clearFilter = (focus: boolean) => {
    category = 'all';
    collapseAll();
    if (input) input.value = '';
    if (typeSelect) typeSelect.value = 'all';
    if (platformSelect) platformSelect.value = 'all';
    applyFilter('push');
    if (focus) input?.focus({ preventScroll: true });
  };
  document.querySelector('#reset-search')?.addEventListener('click', () => clearFilter(true));
  document.querySelector('#empty-reset')?.addEventListener('click', () => clearFilter(true));
  fewReset?.addEventListener('click', () => clearFilter(true));
  document.querySelectorAll<HTMLButtonElement>('[data-search-term]').forEach((button) => button.addEventListener('click', (event) => {
    if (input) input.value = button.dataset.searchTerm ?? '';
    category = 'all';
    if (typeSelect) typeSelect.value = 'all';
    if (platformSelect) platformSelect.value = 'all';
    applyFilter('push', event.detail === 0 ? 'focus' : 'scroll');
  }));

  window.addEventListener('popstate', () => { restore(); applyFilter(); });
  reducedMotion.addEventListener('change', (event) => {
    if (!event.matches) return;
    cancelResultAnimations();
    catalogMotion?.cancel();
    for (const animation of disclosureAnimations) animation.finish();
  });

  // `/` 聚焦搜索、Esc 清空但保留焦点（02 §1.11）
  document.addEventListener('keydown', (event) => {
    const active = document.activeElement;
    const typing = active instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName);
    if (event.key === '/' && !typing) {
      event.preventDefault();
      input?.focus();
      return;
    }
    if (event.key === 'Escape' && active === input && (input?.value ?? '') !== '') {
      clearFilter(true);
    }
  });

  // 吸顶工具条：滚动超过 8px 才加投影（passive + rAF 节流，一帧最多写一次）
  let queued = false;
  const onScroll = () => {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(() => {
      queued = false;
      toolbar?.classList.toggle('is-scrolled', window.scrollY > 8);
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  window.addEventListener('resize', () => {
    catalogScroll?.abort();
    shell?.style.removeProperty('min-block-size');
    moveIndicator(false);
  });

  restore();
  applyFilter();
  // 先设好 hidden，再从首帧 CSS 交接给筛选脚本。
  root.classList.add('js-ready');
}

try {
  init();
} catch (error) {
  // 增强初始化失败时仍可从完整目录进入详情。
  document.querySelector('[data-initial-featured]')?.removeAttribute('data-initial-featured');
  for (const row of rows) row.hidden = false;
  root.classList.remove('js-ready');
  console.error(error);
}

export {};
