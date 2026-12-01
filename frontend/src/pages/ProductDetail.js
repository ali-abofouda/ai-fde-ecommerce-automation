import { state } from '../services/state.js';
import { fetchProduct, placeOrder, addToCart } from '../services/api_v2.js';
import { refreshCartCount } from '../services/cartCount.js';
import { navigate } from '../services/nav.js';
import { escapeHtml } from '../utils/escapeHtml.js';
import { PLACEHOLDER_IMAGE } from '../utils/placeholder.js';

const CATEGORY_LABELS = {
  men: 'رجالي',
  women: 'حريمي',
  kids: 'أطفال',
};

function categoryLabel(cat) {
  return CATEGORY_LABELS[String(cat || '').trim().toLowerCase()] || cat || 'أزياء';
}

export async function renderProductDetail(id) {
  const app = document.getElementById('app');
  app.innerHTML = `<div class="loading container">جاري تحميل تفاصيل القطعة...</div>`;

  let product;
  try {
    product = await fetchProduct(id);
  } catch (err) {
    console.error('Failed to load product:', err);
    app.innerHTML = `
      <div class="product-detail container">
        <button type="button" class="back-btn" id="backBtn">&rarr; العودة للتشكيلة</button>
        <div class="empty-state card">
          <p>عذراً، لم نتمكن من العثور على هذه القطعة.</p>
          <a href="#/" class="btn btn-primary">تصفح كل المنتجات</a>
        </div>
      </div>`;
    document.getElementById('backBtn')?.addEventListener('click', () => navigate('#/'));
    return;
  }

  const sizes = Array.isArray(product.size) ? product.size : [];
  const colors = Array.isArray(product.color) ? product.color : [];
  const catText = categoryLabel(product.category);
  let selectedSize = sizes[0] || null;
  let selectedColor = colors[0] || null;
  let quantity = 1;

  app.innerHTML = `
    <div class="product-detail container">
      <nav class="breadcrumbs" aria-label="مسار التصفح">
        <button type="button" class="breadcrumb-link" id="crumbHome">المتجر</button>
        <span aria-hidden="true">/</span>
        <button type="button" class="breadcrumb-link" id="crumbCat">${escapeHtml(catText)}</button>
        <span aria-hidden="true">/</span>
        <span class="breadcrumb-current" dir="auto">${escapeHtml(product.name)}</span>
      </nav>

      <div class="product-detail-grid">
        <div class="product-detail-image">
          <img src="${escapeHtml(product.image || PLACEHOLDER_IMAGE)}" alt="${escapeHtml(product.name)}" loading="lazy" />
        </div>

        <div class="product-detail-info">
          <span class="product-detail-category">${escapeHtml(catText)}</span>
          <h1 class="product-detail-title" dir="auto">${escapeHtml(product.name)}</h1>
          <p class="product-detail-price">${escapeHtml(product.price)} ج.م</p>
          <p class="product-detail-desc" dir="auto">${escapeHtml(product.description)}</p>

          ${
            sizes.length
              ? `
            <div class="option-group">
              <div class="option-header">
                <h3 class="option-label">المقاس</h3>
                <span class="option-selected" id="selectedSizeText" dir="auto">${escapeHtml(selectedSize)}</span>
              </div>
              <div class="option-values" id="sizeOptions">
                ${sizes
                  .map(
                    (s, i) =>
                      `<button type="button" class="option-value ${i === 0 ? 'active' : ''}" data-size="${escapeHtml(s)}" dir="auto">${escapeHtml(s)}</button>`,
                  )
                  .join('')}
              </div>
            </div>`
              : ''
          }

          ${
            colors.length
              ? `
            <div class="option-group">
              <div class="option-header">
                <h3 class="option-label">اللون</h3>
                <span class="option-selected" id="selectedColorText" dir="auto">${escapeHtml(selectedColor)}</span>
              </div>
              <div class="option-values" id="colorOptions">
                ${colors
                  .map(
                    (c, i) =>
                      `<button type="button" class="option-value ${i === 0 ? 'active' : ''}" data-color="${escapeHtml(c)}" dir="auto">${escapeHtml(c)}</button>`,
                  )
                  .join('')}
              </div>
            </div>`
              : ''
          }

          <div class="option-group">
            <h3 class="option-label">الكمية</h3>
            <div class="qty-stepper">
              <button type="button" class="qty-btn" id="qtyMinus" aria-label="إنقاص الكمية">-</button>
              <span class="qty-val" id="qtyValue">1</span>
              <button type="button" class="qty-btn" id="qtyPlus" aria-label="زيادة الكمية">+</button>
            </div>
          </div>

          <div class="detail-actions">
            <button type="button" class="detail-btn detail-btn-primary" id="btnAddToCart">أضف للحقيبة</button>
            <button type="button" class="detail-btn detail-btn-secondary" id="btnBuyNow">اشترِ الآن</button>
          </div>

          <div class="detail-assurances">
            <div class="assurance-row">
              <strong>شحن سريع لجميع المحافظات</strong>
              <span>مجاني تماماً للطلبات التي تتجاوز 1,500 ج.م في مصر.</span>
            </div>
            <div class="assurance-row">
              <strong>استبدال واسترجاع مرن خلال 14 يوماً</strong>
              <span>متابعة طلباتك متاحة مباشرة من صفحة حسابك.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('crumbHome')?.addEventListener('click', () => navigate('#/'));
  document.getElementById('crumbCat')?.addEventListener('click', () =>
    navigate(product.category ? `#/?cat=${encodeURIComponent(product.category)}` : '#/'),
  );

  document.querySelectorAll('#sizeOptions .option-value').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#sizeOptions .option-value').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      selectedSize = btn.dataset.size;
      const label = document.getElementById('selectedSizeText');
      if (label) label.textContent = selectedSize;
    });
  });

  document.querySelectorAll('#colorOptions .option-value').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#colorOptions .option-value').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      selectedColor = btn.dataset.color;
      const label = document.getElementById('selectedColorText');
      if (label) label.textContent = selectedColor;
    });
  });

  const qtyValueEl = document.getElementById('qtyValue');
  document.getElementById('qtyMinus')?.addEventListener('click', () => {
    if (quantity > 1) {
      quantity -= 1;
      if (qtyValueEl) qtyValueEl.textContent = String(quantity);
    }
  });
  document.getElementById('qtyPlus')?.addEventListener('click', () => {
    if (quantity < 10) {
      quantity += 1;
      if (qtyValueEl) qtyValueEl.textContent = String(quantity);
    }
  });

  document.getElementById('btnAddToCart')?.addEventListener('click', async (e) => {
    if (!state.isLoggedIn) {
      alert('يرجى تسجيل الدخول أولاً لإضافة منتجات إلى حقيبتك.');
      navigate('#/profile');
      return;
    }
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'جاري الإضافة...';
    try {
      await addToCart(state.sessionId, product.name, quantity);
      await refreshCartCount();
      btn.textContent = 'تمت الإضافة للحقيبة';
      setTimeout(() => {
        btn.disabled = false;
        btn.textContent = 'أضف للحقيبة';
      }, 1500);
    } catch (err) {
      console.error('Failed to add to cart:', err);
      alert(`تعذرت الإضافة للحقيبة: ${err.message}`);
      btn.disabled = false;
      btn.textContent = 'أضف للحقيبة';
    }
  });

  document.getElementById('btnBuyNow')?.addEventListener('click', async (e) => {
    if (!state.isLoggedIn) {
      alert('يرجى تسجيل الدخول أولاً لإتمام الطلب.');
      navigate('#/profile');
      return;
    }
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'جاري تأكيد الطلب...';
    try {
      await placeOrder(state.sessionId, product.name, quantity, product.price);
      btn.textContent = 'تم تأكيد الطلب';
      setTimeout(() => navigate('#/profile'), 1600);
    } catch (err) {
      console.error(err);
      alert(`تعذر إتمام الطلب: ${err.message}`);
      btn.disabled = false;
      btn.textContent = 'اشترِ الآن';
    }
  });
}
