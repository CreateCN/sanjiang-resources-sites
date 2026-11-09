/* ==========================================================================
   SJRS 前台改造原型 · 渲染与交互
   --------------------------------------------------------------------------
   三套方案共用同一份数据与同一套过滤器；差异只在信息架构与呈现。
   正式实现时这些模板会分别落到 Astro 页面里，过滤器逻辑复用现有首页脚本。
   ========================================================================== */

const DATA = window.SJRS_DATA;
const params = new URLSearchParams(location.search);
// 单文件示例页用 window.__SJRS_SCHEME / __SJRS_COUNT 固定方案与数据规模；原型页用查询参数切换。
const scheme = window.__SJRS_SCHEME ?? (['a', 'b', 'c'].includes(params.get('scheme')) ? params.get('scheme') : 'a');
const count = window.__SJRS_COUNT ?? (params.get('n') ?? 'full');

const ACCESS = {
  open: '无需申请',
  'student-verification': '需学生认证',
  'campus-network': '需校园网',
  application: '需申请审核',
  conditional: '有条件使用',
  unknown: '门槛待确认',
};

const SCOPE = {
  unknown: '范围待确认',
  global: '通用范围',
};

/* 只有真正能渲染的图片才进入版式；缺图不是"留白"，而是不占位。 */
const RENDERABLE = {
  '/images/gimp.png': { src: './img/gimp.webp', alt: 'GIMP 官方界面截图' },
  '/images/libreoffice-interface.png': { src: './img/libreoffice.webp', alt: 'LibreOffice 官方界面截图' },
};

const TODAY = new Date('2026-10-31T00:00:00Z');
const REVIEW_DAYS = { 开源工具: 180, 免费课程: 180, 公共资源: 180, 学生权益: 90 };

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

const categories = DATA.categories;
const allResources = DATA.resources;
const resources = count === 'empty' ? [] : count === 'few' ? allResources.slice(0, 4) : allResources;

const categoryName = (id) => categories.find((category) => category.id === id)?.name ?? '未分类';
const inCategory = (id) => resources.filter((resource) => resource.category === id);
const liveCategories = categories.filter((category) => inCategory(category.id).length > 0);
const featured = resources.find((resource) => resource.id === DATA.featuredId) ?? resources[0];

const escape = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

const media = (resource) => RENDERABLE[resource.image] ?? null;
const arrow = '<span class="arrow" aria-hidden="true">↗</span>';
const searchIcon =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" stroke-width="1.7"/><path d="m16 16 4.5 4.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';

const brands = DATA.brand;

const nav = [
  { href: '#catalog', label: '资源目录', current: true },
  { href: '#', label: '使用指南' },
  { href: '#', label: '收录说明' },
  { href: '#', label: '反馈与推荐' },
];

/* ---------------- 空状态 ---------------- */
function emptyHouse(kind) {
  if (kind === 'zero') {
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
  return `<div class="empty" data-empty hidden>
    <h2>没有找到匹配的资源</h2>
    <p>换一个用途关键词，或清除分类、类型与平台限制再试试。</p>
    <div class="empty__actions">
      <button class="btn btn--primary" type="button" data-reset>查看全部资源</button>
      <a class="btn" href="#">推荐一个资源</a>
    </div>
  </div>`;
}

/* ---------------- A · 索引 ---------------- */
function renderA() {
  const zero = resources.length === 0;
  const tabs = liveCategories
    .map(
      (category) =>
        `<button class="A-tab" type="button" data-cat-btn data-cat="${category.id}" aria-pressed="false">${escape(categoryName(category.id))}<b>${inCategory(category.id).length}</b></button>`,
    )
    .join('');
  const kinds = [...new Set(resources.map((resource) => resource.kind))];
  const platforms = [...new Set(resources.flatMap((resource) => resource.platforms))];

  const compact = resources.length <= 5;
  const rows = resources
    .map((resource) => {
      const state = stateOf(resource);
      const isFeatured = featured && resource.id === featured.id && (compact || resources.length > 5);
      return `<article class="A-row${isFeatured ? ' A-row--featured' : ''}" data-row${isFeatured ? ' data-featured-row' : ''} data-cat="${resource.category}" data-kind="${escape(resource.kind)}" data-platforms="${escape(resource.platforms.join(' '))}" data-search="${escape(
        [resource.title, resource.summary, resource.tags.join(' '), categoryName(resource.category), resource.kind, resource.platforms.join(' ')].join(' '),
      )}">
        <div class="A-row__main">
          <div class="A-row__heading"><a class="A-row__title" href="#">${escape(resource.title)}${arrow}</a>${featured && resource.id === featured.id && resources.length > 1 ? '<span class="badge">本期精选</span>' : ''}</div>
          <p class="A-row__summary">${escape(resource.summary)}</p>
          <div class="A-row__tags"><span>${escape(categoryName(resource.category))}</span><span>${escape(ACCESS[resource.access] ?? '门槛待确认')}</span>${resource.tags
            .slice(0, 2)
            .map((tag) => `<span>${escape(tag)}</span>`)
            .join('')}</div>
        </div>
        <div class="A-row__cost">
          <span>${escape(resource.cost)}</span>
          <span class="platforms">${escape(resource.platforms.join(' · '))}</span>
        </div>
        <div class="A-row__state">
          <span class="line ${state.tone === 'warn' ? 'is-warn' : ''}"><i class="dot ${state.tone === 'warn' ? 'dot--warn' : 'dot--ok'}"></i>${state.text}</span>
          <span class="date">${escape(state.note)}</span>
        </div>
      </article>`;
    })
    .join('');

  // A 的“精选”是目录里的加权首行：不单开模块，避免同一资源出现两次、也避免首屏被切走。
  const featuredBlock = '';

  return `<div class="sA">
    <a class="skip" href="#main">跳到主要内容</a>
    <header class="A-top">
      <div class="wrap A-top-inner">
        <a class="brand" href="#" aria-label="${escape(brands.name)}首页">
          <span class="brand__mark" aria-hidden="true">${escape([...brands.name][0])}</span>
          <strong>${escape(brands.name)}</strong>
          <span>${escape(brands.subtitle)}</span>
        </a>
        <nav class="A-nav" aria-label="主要导航">
          ${nav.map((item) => `<a href="${item.href}" ${item.current ? 'aria-current="page"' : ''}>${item.label}</a>`).join('')}
          <a class="A-admin" href="#">管理 ↗</a>
        </nav>
      </div>
    </header>
    <main id="main">
      <div class="wrap">
        <section class="A-hero">
          <h1>为学习，找到好工具。</h1>
          <p class="lead">${escape(brands.subtitle)}。整理工具、课程与公共资源，并写清费用、平台与使用条件——你在打开外站之前就知道会遇到什么。</p>
          <form class="A-search" role="search" data-search-form>
            ${searchIcon}
            <input type="search" placeholder="搜索用途、工具名或关键词，例如：论文、录屏、Python" aria-label="搜索资源" data-search-input />
            <span class="kbd" aria-hidden="true">/</span>
            <button class="btn btn--primary" type="submit">搜索</button>
          </form>
          <div class="A-hints">
            <span>试试</span>
            <button type="button" data-term="论文">论文</button>
            <button type="button" data-term="编程">编程</button>
            <button type="button" data-term="录屏">录屏</button>
            <span class="scope">${resources.length === 0 ? '暂无公开资源' : `${resources.length} 项公开资源`} · 无需本站账户</span>
          </div>
          ${
            zero
              ? ''
              : `<div class="A-tabs" role="group" aria-label="按分类筛选">
                  <button class="A-tab" type="button" data-cat-btn data-cat="all" aria-pressed="true">全部<b>${resources.length}</b></button>
                  ${tabs}
                </div>`
          }
        </section>

        ${featuredBlock}
        ${
          zero
            ? `<section class="A-catalog">${emptyHouse('zero')}</section>`
            : `<section class="A-catalog" id="catalog">
                <div class="A-bar">
                  <h2>目录</h2>
                  <span class="count" data-count aria-live="polite">${resources.length} 项</span>
                  <div class="filters">
                    <label class="sr-only" for="A-kind">资源类型</label>
                    <select id="A-kind" data-kind>${['all', ...kinds].map((kind) => `<option value="${escape(kind)}">${kind === 'all' ? '所有类型' : escape(kind)}</option>`).join('')}</select>
                    <label class="sr-only" for="A-platform">支持平台</label>
                    <select id="A-platform" data-platform>${['all', ...platforms].map((platform) => `<option value="${escape(platform)}">${platform === 'all' ? '所有平台' : escape(platform)}</option>`).join('')}</select>
                    <button class="btn btn--ghost" type="button" data-reset>重置</button>
                  </div>
                </div>
                <div class="A-cols" aria-hidden="true"><span>资源与用途</span><span>费用与平台</span><span>核验状态</span></div>
                <div class="A-rows" id="catalog-rows">${rows}</div>
                ${emptyHouse('filter')}
                <div class="A-note">
                  <span>资料核对不等于软件实测、校园资格验证或永久免费承诺。</span>
                  <a href="#">如何理解核验状态</a>
                  <a href="#">最近更新</a>
                </div>
              </section>`
        }
      </div>
    </main>
    <footer class="A-foot">
      <div class="wrap">
        <div class="A-foot__grid">
          <div><strong>${escape(brands.name)}</strong><span>${escape(brands.subtitle)}。资源条件以提供方最新说明为准。</span></div>
          <div><strong>浏览</strong><a href="#">资源目录</a><br /><a href="#">使用指南</a><br /><a href="#">处理记录</a></div>
          <div><strong>参与</strong><a href="#">收录说明</a><br /><a href="#">反馈与推荐</a><br /><a href="#">管理入口</a></div>
        </div>
        <p class="A-foot__legal"><span>© 2026 本实例维护者</span><span>程序代码以 MIT 协议开源</span><span>资源说明与截图版权归原提供方</span></p>
      </div>
    </footer>
  </div>`;
}

function featuredA(resource) {
  const image = media(resource);
  const state = stateOf(resource);
  const aside = `
    <aside class="A-featured__aside">
      <strong>${escape(resource.cost)}</strong>
      <div class="stack">
        <span class="row"><i class="dot dot--ok"></i>${escape(ACCESS[resource.access] ?? '门槛待确认')}</span>
        <span class="row"><i class="dot"></i>${escape(SCOPE[resource.scope?.type ?? 'unknown'] ?? '范围待确认')} · ${escape(resource.platforms.slice(0, 2).join('、'))}</span>
        <span class="row"><i class="dot ${state.tone === 'warn' ? 'dot--warn' : 'dot--ok'}"></i>${state.text}${resource.checkedAt ? ` · ${escape(resource.checkedAt)}` : ''}</span>
      </div>
      <a class="btn" href="#">查看完整介绍 ${arrow}</a>
    </aside>`;
  return `<section class="A-featured ${image ? '' : 'no-media'}" id="featured" data-featured-block aria-labelledby="featured-title">
    <div>
      <p class="A-featured__eyebrow">精选 · ${escape(categoryName(resource.category))}</p>
      <h2 id="featured-title">${escape(resource.title)}</h2>
      <p>${escape(resource.summary)}</p>
      <dl>
        <div><dt>适合做什么</dt><dd>${escape(resource.tags.join(' · '))}</dd></div>
        <div><dt>使用前先看</dt><dd>${escape(resource.caveat)}</dd></div>
      </dl>
      <a class="btn btn--primary" href="#" style="margin-top:18px">了解如何开始 ${arrow}</a>
    </div>
    ${
      image
        ? `<figure class="A-featured__media"><div class="thumb"><img src="${image.src}" alt="${escape(image.alt)}" width="960" height="600" loading="lazy" /></div><figcaption>官方界面截图，仅作识别与介绍，不代表对方背书。</figcaption></figure>`
        : aside
    }
  </section>`;
}

/* ---------------- B · 期刊 ---------------- */
function renderB() {
  const zero = resources.length === 0;
  const featuredBlock = featured && resources.length > 5
    ? (() => {
        const image = media(featured);
        return `<section class="B-featured ${image ? 'has-media' : ''}" data-featured-block aria-labelledby="B-featured-title">
          <div class="B-featured__body">
            <span class="B-featured__label">精选 · ${escape(categoryName(featured.category))}</span>
            <h2 id="B-featured-title">${escape(featured.title)}</h2>
            <p>${escape(featured.summary)}</p>
            <div class="B-featured__facts">
              <span><b>${escape(featured.cost)}</b></span>
              <span>${escape(ACCESS[featured.access] ?? '门槛待确认')}</span>
              <span>${escape(SCOPE[featured.scope?.type ?? 'unknown'] ?? '范围待确认')}</span>
              <span>${escape(featured.platforms.slice(0, 3).join(' / '))}</span>
            </div>
            <a class="B-featured__more" href="#">了解如何开始 ${arrow}</a>
          </div>
          ${
            image
              ? `<figure class="B-featured__media"><div class="thumb"><img src="${image.src}" alt="${escape(image.alt)}" width="960" height="600" loading="lazy" /></div><figcaption>官方界面截图 · 仅作识别</figcaption></figure>`
              : ''
          }
        </section>`;
      })()
    : '';

  const chapters = liveCategories
    .map((category, index) => {
      const compact = resources.length <= 5;
      const items = inCategory(category.id)
        .map((resource) => {
          const state = stateOf(resource);
          const isFeatured = !compact && featured && resource.id === featured.id;
          return `<li class="B-item" data-row${isFeatured ? ' data-featured-row hidden' : ''} data-cat="${resource.category}" data-kind="${escape(resource.kind)}" data-platforms="${escape(resource.platforms.join(' '))}" data-search="${escape(
            [resource.title, resource.summary, resource.tags.join(' '), categoryName(resource.category), resource.kind, resource.platforms.join(' ')].join(' '),
          )}">
            <a href="#">
              <div>
                <h3>${escape(resource.title)}${arrow}${featured && resource.id === featured.id && resources.length > 1 ? '<span class="badge">本期精选</span>' : ''}</h3>
                <p class="B-item__summary">${escape(resource.summary)}</p>
              </div>
              <div class="B-item__side">
                <span class="cost">${escape(resource.cost)}</span>
                <span>${escape(ACCESS[resource.access] ?? '门槛待确认')} · ${escape(resource.platforms[0] ?? '')}</span>
                <span class="state ${state.tone === 'warn' ? 'is-warn' : ''}"><i class="dot ${state.tone === 'warn' ? 'dot--warn' : 'dot--ok'}"></i>${state.text}</span>
              </div>
            </a>
          </li>`;
        })
        .join('');
      const copy = DATA.scenarios[category.id] ?? { task: category.name, detail: '', glyph: '' };
      return `<section class="B-chapter" data-chapter data-cat="${category.id}" aria-labelledby="B-${category.id}">
        <div class="B-chapter__head">
          <span class="B-chapter__num">${String(index + 1).padStart(2, '0')}</span>
          <h2 id="B-${category.id}">${escape(categoryName(category.id))}</h2>
          <span class="B-chapter__task">${escape(copy.task)}</span>
          <span class="B-chapter__count" data-chapter-count>${inCategory(category.id).length} 项</span>
        </div>
        <ul class="B-list">${items}</ul>
      </section>`;
    })
    .join('');

  return `<div class="sB">
    <a class="skip" href="#main">跳到主要内容</a>
    <header class="B-top wrap">
      <div class="B-top__rule"></div>
      <div class="B-top__inner">
        <a class="brand" href="#"><strong>${escape(brands.name)}</strong><em>${escape(brands.subtitle)}</em></a>
        <nav class="B-nav" aria-label="主要导航">
          ${nav.map((item) => `<a href="${item.href}" ${item.current ? 'aria-current="page"' : ''}>${item.label}</a>`).join('')}
          <a href="#">管理</a>
        </nav>
      </div>
    </header>
    <main id="main" class="wrap">
      <section class="B-hero">
        <p class="B-eyebrow">${resources.length === 0 ? '暂无公开资源 · 无需账户' : `${resources.length} 项公开资源 · 无需账户`}</p>
        <h1>为学习，<br />找到好工具。</h1>
        <p class="lead">${escape(brands.subtitle)}。每一条都写清费用、平台、资格与核验时间，让你在打开外站之前就能判断值不值得用。</p>
        <form class="B-search" role="search" data-search-form>
          ${searchIcon}
          <input type="search" placeholder="搜索用途或工具名" aria-label="搜索资源" data-search-input />
          <span class="hint">按 / 聚焦</span>
        </form>
      </section>
      ${featuredBlock}
      ${zero ? emptyHouse('zero') : chapters + emptyHouse('filter')}
      <div class="B-note">
        <span>资料核对不等于软件实测或资格验证。</span>
        <a href="#">如何理解核验状态</a>
        <a href="#">收录标准</a>
      </div>
    </main>
    <footer class="B-foot wrap">
      <div class="B-foot__grid">
        <div><strong>${escape(brands.name)}</strong><span>${escape(brands.subtitle)}</span></div>
        <div><strong>浏览</strong><a href="#">资源目录</a> · <a href="#">使用指南</a> · <a href="#">处理记录</a></div>
        <div><strong>参与</strong><a href="#">收录说明</a> · <a href="#">反馈与推荐</a> · <a href="#">管理</a></div>
      </div>
      <p class="B-foot__legal"><span>© 2026 本实例维护者</span><span>MIT</span><span>资源说明与截图版权归原提供方</span></p>
    </footer>
  </div>`;
}

/* ---------------- C · 档案 ---------------- */
function renderC() {
  const zero = resources.length === 0;
  const kinds = [...new Set(resources.map((resource) => resource.kind))];
  const platforms = [...new Set(resources.flatMap((resource) => resource.platforms))];

  const compact = resources.length <= 5;
  const rows = resources
    .map((resource) => {
      const state = stateOf(resource);
      const isFeatured = !compact && featured && resource.id === featured.id;
      return `<details class="C-row" data-row${isFeatured ? ' data-featured-row hidden' : ''} data-cat="${resource.category}" data-kind="${escape(resource.kind)}" data-platforms="${escape(resource.platforms.join(' '))}" data-search="${escape(
        [resource.title, resource.summary, resource.tags.join(' '), categoryName(resource.category), resource.kind, resource.platforms.join(' ')].join(' '),
      )}">
        <summary>
          <span class="C-row__name"><strong>${escape(resource.title)}${compact && featured && resource.id === featured.id ? '<span class="badge">精选</span>' : ''}</strong><span>${escape(resource.summary)}</span></span>
          <span class="C-row__cell">${escape(resource.cost)}</span>
          <span class="C-row__cell C-row__cell--muted">${escape(
            resource.platforms.length > 2
              ? `${resource.platforms.slice(0, 2).join(' · ')} +${resource.platforms.length - 2}`
              : resource.platforms.join(' · ') || '—',
          )}</span>
          <span class="C-row__state ${state.tone === 'warn' ? 'is-warn' : ''}"><i class="dot ${state.tone === 'warn' ? 'dot--warn' : 'dot--ok'}"></i>${state.text}</span>
          <span class="C-row__chev" aria-hidden="true">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M2 4.5 6 8.5l4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg>
          </span>
        </summary>
        <div class="C-panel">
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
        </div>
      </details>`;
    })
    .join('');

  const rail = liveCategories
    .map(
      (category) =>
        `<button type="button" data-cat-btn data-cat="${category.id}" aria-pressed="false">${escape(categoryName(category.id))}<b>${inCategory(category.id).length}</b></button>`,
    )
    .join('');

  if (zero) {
    return `<div class="sC">
      <a class="skip" href="#main">跳到主要内容</a>
      <div class="C-shell">
        <aside class="C-rail" aria-label="资源导航">
          <a class="brand" href="#"><span class="brand__mark" aria-hidden="true">${escape([...brands.name][0])}</span><div><strong>${escape(brands.name)}</strong><span>${escape(brands.subtitle)}</span></div></a>
          <div class="C-rail__foot"><a href="#">收录说明</a><a href="#">反馈与推荐</a><a href="#">管理入口</a></div>
        </aside>
        <div class="C-main">
          <div class="C-toolbar"><span class="C-toolbar__count">0 项</span></div>
          <div class="C-body"><div class="C-intro"><h1>资源目录</h1><p>这个实例还没有公开资源。维护者发布后，分类与目录会出现在这里。</p></div>${emptyHouse('zero')}</div>
        </div>
      </div>
    </div>`;
  }

  return `<div class="sC">
    <a class="skip" href="#main">跳到主要内容</a>
    <div class="C-shell">
      <aside class="C-rail" aria-label="资源导航">
        <a class="brand" href="#"><span class="brand__mark" aria-hidden="true">${escape([...brands.name][0])}</span><div><strong>${escape(brands.name)}</strong><span>${escape(brands.subtitle)}</span></div></a>
        <div>
          <p class="C-rail__label">分类</p>
          <nav class="C-nav" aria-label="按分类筛选">
            <button type="button" data-cat-btn data-cat="all" aria-pressed="true">全部资源<b>${resources.length}</b></button>
            ${rail}
          </nav>
        </div>
        <div class="C-rail__note">
          <strong>核验不等于实测</strong>
          <span>费用与资格以提供方最新说明为准；核验状态只代表我们核对过公开页面。</span>
          <a href="#">了解收录标准</a>
        </div>
        <div class="C-rail__foot"><a href="#">使用指南</a><a href="#">收录说明</a><a href="#">反馈与推荐</a><a href="#">管理入口</a></div>
      </aside>
      <div class="C-main">
        <div class="C-toolbar">
          <form class="C-toolbar__search" role="search" data-search-form>
            ${searchIcon}
            <input type="search" placeholder="搜索资源、用途或标签" aria-label="搜索资源" data-search-input />
          </form>
          <label class="sr-only" for="C-kind">资源类型</label>
          <select id="C-kind" data-kind>${['all', ...kinds].map((kind) => `<option value="${escape(kind)}">${kind === 'all' ? '所有类型' : escape(kind)}</option>`).join('')}</select>
          <label class="sr-only" for="C-platform">支持平台</label>
          <select id="C-platform" data-platform>${['all', ...platforms].map((platform) => `<option value="${escape(platform)}">${platform === 'all' ? '所有平台' : escape(platform)}</option>`).join('')}</select>
          <button class="btn btn--ghost" type="button" data-reset>重置</button>
          <span class="C-toolbar__count" data-count aria-live="polite">${resources.length} 项</span>
        </div>
        <div class="C-body" id="main">
          <div class="C-intro">
            <h1>资源目录</h1>
            <p>${escape(brands.subtitle)}。展开任意一行即可就地看到使用门槛、适用范围与核验时间，不必跳转。</p>
          </div>
          ${resources.length > 5 ? featuredC(featured) : ''}
          <div class="C-table">
            <div class="C-thead" aria-hidden="true"><span>资源</span><span>费用</span><span>平台</span><span>核验</span><span></span></div>
            <div id="catalog-rows">${rows}</div>
          </div>
          ${emptyHouse('filter')}
        </div>
      </div>
    </div>
  </div>`;
}

function featuredC(resource) {
  if (!resource) return '';
  const state = stateOf(resource);
  const image = media(resource);
  return `<a class="C-featured" href="#" data-featured-block aria-labelledby="C-featured-title">
    <span class="C-featured__label">精选</span>
    <span class="C-featured__body">
      <strong id="C-featured-title">${escape(resource.title)}</strong>
      <span class="C-featured__summary">${escape(resource.summary)}</span>
    </span>
    <span class="C-featured__meta">
      <span>${escape(resource.cost)}</span>
      <span class="C-row__state ${state.tone === 'warn' ? 'is-warn' : ''}"><i class="dot ${state.tone === 'warn' ? 'dot--warn' : 'dot--ok'}"></i>${state.text}</span>
    </span>
    ${image ? `<span class="C-featured__thumb thumb"><img src="${image.src}" alt="" width="160" height="100" loading="lazy" /></span>` : ''}
    ${arrow}
  </a>`;
}

/* ---------------- 挂载与交互 ---------------- */
const app = document.getElementById('app');
app.innerHTML = scheme === 'b' ? renderB() : scheme === 'c' ? renderC() : renderA();
document.documentElement.dataset.scheme = scheme;

document.querySelectorAll('[data-switch]').forEach((link) => {
  link.setAttribute('aria-current', String(link.dataset.switch === scheme));
  link.href = `?scheme=${link.dataset.switch}&n=${count}`;
});
document.querySelectorAll('[data-count]').forEach((link) => {
  link.setAttribute('aria-current', String(link.dataset.count === count));
  link.href = `?scheme=${scheme}&n=${link.dataset.count}`;
});

const rows = [...document.querySelectorAll('[data-row]')];
const chapters = [...document.querySelectorAll('[data-chapter]')];
const catButtons = [...document.querySelectorAll('[data-cat-btn]')];
const searchForm = document.querySelector('[data-search-form]');
const searchInput = document.querySelector('[data-search-input]');
const kindSelect = document.querySelector('select[data-kind]');
const platformSelect = document.querySelector('select[data-platform]');
const countLabel = document.querySelector('[data-count]');
const emptyFilter = document.querySelector('[data-empty][hidden]') ?? null;
const filterEmptyBlock = document.querySelector('.empty:not([data-empty="zero"])');
const featuredBlockEl = document.querySelector('[data-featured-block]');
const featuredRow = document.querySelector('[data-featured-row]');

let category = 'all';

function applyFilter() {
  const words = (searchInput?.value ?? '').toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const kind = kindSelect?.value ?? 'all';
  const platform = platformSelect?.value ?? 'all';
  let visible = 0;
  // 有筛选时精选区块让位给目录行：同一条资源在页面上只出现一次。
  const filtering = words.length > 0 || category !== 'all' || kind !== 'all' || platform !== 'all';
  if (featuredBlockEl) featuredBlockEl.hidden = filtering;
  // 筛选变化时收起展开行：避免"展开的面板对应一条已不在结果里的资源"
  if (filtering) document.querySelectorAll('.C-row[open]').forEach((row) => { row.open = false; });
  for (const row of rows) {
    const text = (row.dataset.search ?? '').toLocaleLowerCase();
    const platforms = (row.dataset.platforms ?? '').split(' ').filter(Boolean);
    // 只有存在独立精选模块时才需要隐藏同名目录行；A 的精选本身就是目录行。
    const suppressed = Boolean(featuredBlockEl) && row === featuredRow && !filtering;
    row.hidden = suppressed ||
      (category !== 'all' && row.dataset.cat !== category) ||
      (kind !== 'all' && row.dataset.kind !== kind) ||
      (platform !== 'all' && !platforms.includes(platform)) ||
      !words.every((word) => text.includes(word));
    if (!row.hidden) visible++;
  }
  // 计数口径 = 页面上能点到的资源条目（精选区块算一条）
  if (featuredBlockEl && !filtering) visible += 1;
  for (const chapter of chapters) {
    const items = [...chapter.querySelectorAll('[data-row]')];
    const shown = items.filter((row) => !row.hidden).length;
    chapter.hidden = shown === 0;
    const label = chapter.querySelector('[data-chapter-count]');
    if (label) label.textContent = `${shown} 项`;
  }
  for (const button of catButtons) {
    const active = button.dataset.cat === category;
    button.setAttribute('aria-pressed', String(active));
  }
  if (countLabel) countLabel.textContent = `${visible} 项`;
  if (filterEmptyBlock) filterEmptyBlock.hidden = visible > 0;
  if (typeof scheduleMiss === 'function') scheduleMiss(visible);
}

function scheduleMiss(visible) {
  if (!rows.length) return;
  const query = (searchInput?.value ?? '').trim();
  if (visible === 0 && query.length >= 2) document.documentElement.dataset.miss = query;
  else delete document.documentElement.dataset.miss;
}

function resetAll(focus) {
  category = 'all';
  if (searchInput) searchInput.value = '';
  if (kindSelect) kindSelect.value = 'all';
  if (platformSelect) platformSelect.value = 'all';
  applyFilter();
  if (focus) searchInput?.focus({ preventScroll: true });
}

catButtons.forEach((button) =>
  button.addEventListener('click', () => {
    category = button.dataset.cat ?? 'all';
    applyFilter();
    document.getElementById('catalog-rows')?.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'nearest',
    });
  }),
);

searchInput?.addEventListener('input', applyFilter);
kindSelect?.addEventListener('change', applyFilter);
platformSelect?.addEventListener('change', applyFilter);
searchForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  applyFilter();
});
document.querySelectorAll('[data-reset]').forEach((button) => button.addEventListener('click', () => resetAll(true)));
document.querySelectorAll('[data-term]').forEach((button) =>
  button.addEventListener('click', () => {
    if (searchInput) searchInput.value = button.dataset.term ?? '';
    category = 'all';
    applyFilter();
  }),
);

window.addEventListener('keydown', (event) => {
  const typing = /^(input|textarea|select)$/i.test(document.activeElement?.tagName ?? '');
  if (event.key === '/' && !typing) {
    event.preventDefault();
    searchInput?.focus();
  }
  if (event.key === 'Escape' && document.activeElement === searchInput) {
    resetAll(true);
  }
});

/* 初始渲染后同步一次：精选与目录去重、分类计数、空状态都要在一开始就正确 */
applyFilter();

/* ---------- 移动端顶部兜底（C 方案） ---------- */
/* 桌面侧栏是 sticky 100vh，移动端必须只占内容高度。这里做一次运行时校正，
   防止旧样式或外部覆盖在分类下面留出空白。 */
function repairMobileRail() {
  if (!matchMedia('(max-width: 1080px)').matches) return;
  const rail = document.querySelector('.C-rail');
  if (!rail) return;
  rail.style.position = 'static';
  rail.style.height = 'auto';
  rail.style.minHeight = '0';
  for (const child of [...rail.children]) {
    if (!child.classList.contains('brand') && !child.querySelector?.('.C-nav')) child.style.display = 'none';
  }
}
requestAnimationFrame(() => requestAnimationFrame(repairMobileRail));
