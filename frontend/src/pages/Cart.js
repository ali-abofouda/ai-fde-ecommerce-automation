import { state } from '../services/state.js';
import { getCart, placeOrder, clearCart, fetchProducts } from '../services/api_v2.js';
import { setCartCount } from '../services/cartCount.js';
import { escapeHtml } from '../utils/escapeHtml.js';
import { PLACEHOLDER_IMAGE } from '../utils/placeholder.js';

const ICON_EMPTY_BAG = `
  <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path>
    <line x1="3" y1="6" x2="21" y2="6"></line>
    <path d="M16 10a4 4 0 0 1-8 0"></path>
  </svg>`;

export async function renderCart() {
  document.getElementById('app').innerHTML = `
    <div class="container page page-xl">
      <div class="page-header-block">
        <span class="section-kicker">إتمام الشراء</span>
        <h1 class="page-title">حقيبة التسوق</h1>
      </div>
      <div id="cartContent"><div class="loading">جاري تحميل حقيبة التسوق...</div></div>
    </div>
  `;
  const contentDiv = document.getElementById('cartContent');

  let cartItems;
  try {
    const [rawCartItems, productsDB] = await Promise.all([
      getCart(state.sessionId),
      fetchProducts(),
    ]);
    cartItems = rawCartItems.map((item) => {
      const match = productsDB.find((p) => p.name === item.product_name) || {};
      return {
        ...item,
        price: match.price || 0,
        image: match.image || PLACEHOLDER_IMAGE,
      };
    });
  } catch (err) {
    console.error('Failed to load cart:', err);
    contentDiv.innerHTML = `<div class="empty-state card"><p>تعذر تحميل حقيبة التسوق. حاول مرة أخرى.</p></div>`;
    return;
  }

  if (!cartItems.length) {
    contentDiv.innerHTML = `
      <div class="cart-empty card">
        <div class="cart-empty-icon">${ICON_EMPTY_BAG}</div>
        <h2 class="cart-empty-title">حقيبة التسوق فارغة حالياً</h2>
        <p class="muted">استكشف تشكيلة طابع أو استعن بمنسقنا الذكي لاختيار قطع تناسب ذوقك وميزانيتك.</p>
        <div class="cart-empty-actions">
          <a href="#/" class="btn btn-primary btn-lg">تصفح التشكيلة</a>
        </div>
      </div>
    `;
    setCartCount(0);
    return;
  }

  const total = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const totalCount = cartItems.reduce((sum, item) => sum + (item.quantity || 0), 0);
  const qualifiesFreeShipping = total >= 1500;
  setCartCount(totalCount);

  contentDiv.innerHTML = `
    <div class="cart-layout">
      <div class="card cart-items-card">
        <div class="list-stack">
          ${cartItems.map(renderCartItem).join('')}
        </div>
      </div>

      <aside class="card cart-summary-card">
        <h2 class="card-heading">ملخص الطلب</h2>
        <div class="cart-summary-rows">
          <div class="cart-summary-row">
            <span class="muted">عدد القطع (${totalCount})</span>
            <span>${total} ج.م</span>
          </div>
          <div class="cart-summary-row">
            <span class="muted">الشحن</span>
            <span>${qualifiesFreeShipping ? 'شحن مجاني' : 'يُحدد عند التسليم'}</span>
          </div>
        </div>
        <div class="cart-total-row">
          <span>الإجمالي المستحق</span>
          <span class="cart-total-amount">${total} ج.م</span>
        </div>
        <div class="cart-summary-actions">
          <button id="buyAllBtn" class="btn btn-primary btn-lg full-width">إتمام الطلب</button>
          <a href="#/" class="btn btn-outline full-width">مواصلة التسوق</a>
          <button id="clearCartBtn" class="btn btn-outline btn-danger-outline full-width">إفراغ الحقيبة</button>
        </div>
      </aside>
    </div>
  `;

  wireClearCart();
  wireBuyAll(cartItems);
}

function renderCartItem(item) {
  return `
    <div class="cart-item">
      <img class="cart-item-img" src="${escapeHtml(item.image)}" alt="${escapeHtml(item.product_name)}" loading="lazy" />
      <div class="cart-item-info">
        <h3 class="cart-item-name" dir="auto">${escapeHtml(item.product_name)}</h3>
        <p class="muted">الكمية: ${escapeHtml(item.quantity)} &middot; سعر القطعة: ${escapeHtml(item.price)} ج.م</p>
      </div>
      <div class="price-lg">${escapeHtml(item.price * item.quantity)} ج.م</div>
    </div>`;
}

function wireClearCart() {
  document.getElementById('clearCartBtn')?.addEventListener('click', async (e) => {
    if (!confirm('هل أنت متأكد من إفراغ حقيبة التسوق؟')) return;
    const btn = e.target.closest('button');
    btn.disabled = true;
    btn.textContent = 'جاري الإفراغ...';
    try {
      await clearCart(state.sessionId);
      setCartCount(0);
      renderCart();
    } catch (err) {
      alert(`تعذر إفراغ الحقيبة: ${err.message}`);
      btn.disabled = false;
      btn.textContent = 'إفراغ الحقيبة';
    }
  });
}

function wireBuyAll(cartItems) {
  document.getElementById('buyAllBtn')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    btn.disabled = true;
    btn.textContent = 'جاري تنفيذ الطلب...';
    try {
      await Promise.all(
        cartItems.map((item) => placeOrder(state.sessionId, item.product_name, item.quantity, item.price)),
      );
      await clearCart(state.sessionId);
      setCartCount(0);
      btn.textContent = 'تم تأكيد الطلب';
      btn.classList.add('btn-success');
      setTimeout(() => {
        window.location.hash = '#/profile';
      }, 1600);
    } catch (err) {
      alert(`تعذر تنفيذ الطلب: ${err.message}`);
      btn.disabled = false;
      btn.textContent = 'إتمام الطلب';
    }
  });
}
