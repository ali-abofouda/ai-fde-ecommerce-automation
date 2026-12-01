import { state } from '../services/state.js';
import { fetchProducts } from '../services/api_v2.js';
import { handleAddToCartClick } from '../services/cartActions.js';
import { renderHero, wireHeroEvents } from '../components/Hero.js';
import { navigate, currentRoute } from '../services/nav.js';
import { escapeHtml } from '../utils/escapeHtml.js';

const PRICE_RANGES = [
  { label: 'كل الأسعار', min: null, max: null },
  { label: 'أقل من 500 ج.م', min: null, max: 500 },
  { label: '500 - 1,000 ج.م', min: 500, max: 1000 },
  { label: '1,000 - 2,000 ج.م', min: 1000, max: 2000 },
  { label: '2,000 - 5,000 ج.م', min: 2000, max: 5000 },
  { label: 'أكثر من 5,000 ج.م', min: 5000, max: null },
];

const CATEGORY_LABELS = {
  men: 'رجالي',
  women: 'حريمي',
  kids: 'أطفال',
};

const DEPARTMENTS = [
  {
    key: 'men',
    title: 'رجالي',
    subtitle: 'تيشيرتات قطنية، دينيم، وجواكت عملية',
  },
  {
    key: 'women',
    title: 'حريمي',
    subtitle: 'قصّات انسيابية وإطلالات تناسب كل الأوقات',
  },
  {
    key: 'kids',
    title: 'أطفال',
    subtitle: 'أقمشة قطنية مريحة للحركة واللعب طوال اليوم',
  },
];

const COLOR_MAP = {
  black: '#18181b',
  white: '#f8fafc',
  ivory: '#f5f0e6',
  cream: '#efe6d5',
  beige: '#d6c3a5',
  brown: '#6b4423',
  tan: '#c29b6c',
  grey: '#71717a',
  gray: '#71717a',
  charcoal: '#3f3f46',
  blue: '#2563eb',
  navy: '#1e3a5f',
  denim: '#3b5998',
  red: '#b91c1c',
  maroon: '#7f1d1d',
  burgundy: '#6d1c2f',
  pink: '#ec4899',
  rose: '#be185d',
  green: '#2e6b4e',
  olive: '#556b2f',
  khaki: '#b8a878',
  yellow: '#d97706',
  gold: '#c89d66',
  orange: '#c2410c',
  purple: '#6b21a8',
};

let searchTerm = '';
let sortMode = 'featured';

function categoryLabel(cat) {
  const key = String(cat || '').trim().toLowerCase();
  return CATEGORY_LABELS[key] || cat || 'أزياء';
}

function resolveSwatchHex(colorName) {
  const key = String(colorName || '').trim().toLowerCase();
  for (const [token, hex] of Object.entries(COLOR_MAP)) {
    if (key.includes(token)) return hex;
  }
  return '#a89f97';
}

function renderSkeletonGrid(count = 8) {
  return Array.from({ length: count })
    .map(
      () => `
      <div class="product-card skeleton-card" aria-hidden="true">
        <div class="product-image skeleton-box"></div>
        <div class="product-info">
          <div class="skeleton-line skeleton-line-lg"></div>
          <div class="skeleton-line skeleton-line-sm"></div>
          <div class="skeleton-line skeleton-line-md"></div>
        </div>
      </div>`,
    )
    .join('');
}

function getFilteredAndSortedProducts() {
  const q = searchTerm.trim().toLowerCase();
  const base = Array.isArray(state.products) ? state.products : [];
  const filtered = q
    ? base.filter((p) => {
        const hay = `${p.name || ''} ${p.description || ''} ${p.category || ''} ${(p.color || []).join(' ')}`.toLowerCase();
        return hay.includes(q);
      })
    : [...base];

  if (sortMode === 'price-asc') {
    filtered.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
  } else if (sortMode === 'price-desc') {
    filtered.sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
  } else if (sortMode === 'name-asc') {
    filtered.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  }
  return filtered;
}

function renderDepartmentStrip() {
  if (state.currentCategory) return '';
  return `
    <section class="departments-strip" aria-label="تصفح حسب القسم">
      <div class="container">
        <div class="departments-header">
          <span class="section-kicker">الأقسام</span>
          <h2 class="section-title-serif">اختَر ما يناسب طابعك</h2>
        </div>
        <div class="departments-grid">
          ${DEPARTMENTS.map(
            (d) => `
            <button type="button" class="department-card" data-dept="${d.key}">
              <div class="department-card-body">
                <span class="department-tag">مجموعة</span>
                <h3 class="department-title">${d.title}</h3>
                <p class="department-sub">${d.subtitle}</p>
              </div>
              <span class="department-arrow" aria-hidden="true">&larr;</span>
            </button>`,
          ).join('')}
        </div>
      </div>
    </section>`;
}

function renderProductCard(p) {
  const id = escapeHtml(p.id);
  const colors = Array.isArray(p.color) ? p.color.slice(0, 4) : [];
  return `
    <article class="product-card" data-id="${id}">
      <div class="product-image">
        ${
          p.image
            ? `<img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" loading="lazy" />`
            : `<span class="product-placeholder">صورة المنتج</span>`
        }
        <span class="product-badge">${escapeHtml(categoryLabel(p.category))}</span>
        <span class="product-quick-view">معاينة القطعة</span>
      </div>
      <div class="product-info">
        <div class="product-meta-row">
          <h3 class="product-name" dir="auto">${escapeHtml(p.name)}</h3>
          <span class="product-price">${escapeHtml(p.price)} ج.م</span>
        </div>
        <p class="product-desc" dir="auto">${escapeHtml(p.description)}</p>
        ${
          colors.length
            ? `<div class="product-swatches" aria-label="الألوان المتاحة">
                ${colors
                  .map(
                    (c) =>
                      `<span class="swatch-dot" title="${escapeHtml(c)}" style="background-color: ${resolveSwatchHex(c)}"></span>`,
                  )
                  .join('')}
              </div>`
            : '<div class="product-swatches-spacer"></div>'
        }
        <button type="button" class="add-to-cart-btn" data-id="${id}">أضف للحقيبة</button>
      </div>
    </article>`;
}

function renderCatalogGridSection(items) {
  const hasFilters = Boolean(
    state.currentCategory ||
      state.priceFilter.min != null ||
      state.priceFilter.max != null ||
      searchTerm.trim(),
  );
  const headingLabel = state.currentCategory
    ? `تشكيلة ${categoryLabel(state.currentCategory)}`
    : 'التشكيلة المختارة';

  return `
    <div class="catalog-header-row">
      <div>
        <span class="section-kicker">متجر طابع</span>
        <h2 class="section-title-serif">${escapeHtml(headingLabel)}</h2>
      </div>
      <div class="catalog-summary">
        <span id="catalogCountLabel">عرض ${items.length} قطعة</span>
        ${hasFilters ? `<button type="button" class="catalog-reset-link" id="resetCatalogFilters">مسح الفلاتر</button>` : ''}
      </div>
    </div>

    <div class="catalog-controls">
      <div class="catalog-search-wrap">
        <svg class="catalog-search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="11" cy="11" r="8"></circle>
          <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
        </svg>
        <input
          type="search"
          id="catalogSearchInput"
          class="catalog-search-input"
          placeholder="ابحث بالاسم أو اللون أو الوصف..."
          value="${escapeHtml(searchTerm)}"
          aria-label="ابحث في الكتالوج"
        />
      </div>

      <div class="catalog-sort-wrap">
        <label for="catalogSortSelect" class="catalog-sort-label">ترتيب</label>
        <select id="catalogSortSelect" class="catalog-sort-select">
          <option value="featured" ${sortMode === 'featured' ? 'selected' : ''}>المميزة أولاً</option>
          <option value="price-asc" ${sortMode === 'price-asc' ? 'selected' : ''}>السعر: من الأقل للأعلى</option>
          <option value="price-desc" ${sortMode === 'price-desc' ? 'selected' : ''}>السعر: من الأعلى للأقل</option>
          <option value="name-asc" ${sortMode === 'name-asc' ? 'selected' : ''}>الاسم: أ - ي</option>
        </select>
      </div>
    </div>

    <div class="price-filter-bar" id="price-filter-container">
      ${PRICE_RANGES.map((range) => {
        const active = state.priceFilter.min === range.min && state.priceFilter.max === range.max;
        return `<button type="button" class="price-filter-btn ${active ? 'active' : ''}"
                  data-min="${range.min ?? ''}" data-max="${range.max ?? ''}">${range.label}</button>`;
      }).join('')}
    </div>

    <div class="products-grid" id="catalogProductsGrid">
      ${
        items.length === 0
          ? `<div class="products-empty">
               <p>لا توجد قطع مطابقة للبحث أو الفلتر الحالي.</p>
               <button type="button" class="btn btn-outline" id="emptyResetBtn">عرض كل القطع</button>
             </div>`
          : items.map(renderProductCard).join('')
      }
    </div>`;
}

export async function renderHome() {
  const { params } = currentRoute();
  state.currentCategory = params.get('cat') || '';
  state.priceFilter = {
    min: params.has('min') ? Number(params.get('min')) : null,
    max: params.has('max') ? Number(params.get('max')) : null,
  };

  const app = document.getElementById('app');
  app.innerHTML = `
    ${renderHero()}
    ${renderDepartmentStrip()}
    <section class="products-section container" id="catalogSection">
      <div class="catalog-header-row">
        <div>
          <span class="section-kicker">متجر طابع</span>
          <h2 class="section-title-serif">التشكيلة المختارة</h2>
        </div>
      </div>
      <div class="products-grid">${renderSkeletonGrid(8)}</div>
    </section>
  `;
  wireHeroEvents();
  wireDepartmentEvents();

  try {
    state.products = await fetchProducts(state.currentCategory, state.priceFilter.min, state.priceFilter.max);
  } catch (err) {
    console.error('Failed to load products:', err);
    state.products = [];
  }

  const catalogHost = document.getElementById('catalogSection');
  if (!catalogHost) return;
  catalogHost.innerHTML = renderCatalogGridSection(getFilteredAndSortedProducts());
  wireHomeEvents();
}

function updateGridOnly() {
  const items = getFilteredAndSortedProducts();
  const grid = document.getElementById('catalogProductsGrid');
  const countLabel = document.getElementById('catalogCountLabel');
  if (countLabel) {
    countLabel.textContent = `عرض ${items.length} قطعة`;
  }
  if (!grid) return;
  grid.innerHTML =
    items.length === 0
      ? `<div class="products-empty">
           <p>لا توجد قطع مطابقة للبحث أو الفلتر الحالي.</p>
           <button type="button" class="btn btn-outline" id="emptyResetBtn">عرض كل القطع</button>
         </div>`
      : items.map(renderProductCard).join('');
  wireProductCards();
  document.getElementById('emptyResetBtn')?.addEventListener('click', resetAllFilters);
}

function resetAllFilters() {
  searchTerm = '';
  sortMode = 'featured';
  navigate('#/');
}

function filterHash(overrides = {}) {
  const cat = 'cat' in overrides ? overrides.cat : state.currentCategory;
  const min = 'min' in overrides ? overrides.min : state.priceFilter.min;
  const max = 'max' in overrides ? overrides.max : state.priceFilter.max;
  const params = new URLSearchParams();
  if (cat) params.set('cat', cat);
  if (min != null) params.set('min', min);
  if (max != null) params.set('max', max);
  const query = params.toString();
  return query ? `#/?${query}` : '#/';
}

function wireDepartmentEvents() {
  document.querySelectorAll('.department-card[data-dept]').forEach((card) => {
    card.addEventListener('click', () => {
      navigate(filterHash({ cat: card.dataset.dept }));
    });
  });
}

function wireProductCards() {
  document.querySelectorAll('.product-card[data-id]').forEach((card) => {
    card.addEventListener('click', async (e) => {
      if (e.target.classList.contains('add-to-cart-btn')) {
        e.stopPropagation();
        const product = state.products.find((p) => String(p.id) === card.dataset.id) || { name: 'المنتج' };
        await handleAddToCartClick(e.target, product.name, { onSuccess: () => renderHome() });
      } else {
        navigate(`#/product/${card.dataset.id}`);
      }
    });
  });
}

function wireHomeEvents() {
  document.querySelectorAll('#price-filter-container .price-filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const min = btn.dataset.min !== '' ? Number(btn.dataset.min) : null;
      const max = btn.dataset.max !== '' ? Number(btn.dataset.max) : null;
      navigate(filterHash({ min, max }));
    });
  });

  document.getElementById('catalogSearchInput')?.addEventListener('input', (e) => {
    searchTerm = e.target.value;
    updateGridOnly();
  });

  document.getElementById('catalogSortSelect')?.addEventListener('change', (e) => {
    sortMode = e.target.value;
    updateGridOnly();
  });

  document.getElementById('resetCatalogFilters')?.addEventListener('click', resetAllFilters);
  document.getElementById('emptyResetBtn')?.addEventListener('click', resetAllFilters);

  wireProductCards();
}
