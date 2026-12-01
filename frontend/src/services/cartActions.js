import { state } from './state.js';
import { addToCart } from './api/cart.js';
import { refreshCartCount } from './cartCount.js';
import { navigate } from './nav.js';

export async function handleAddToCartClick(buttonEl, productName, { onSuccess, delay = 1000 } = {}) {
  if (!state.isLoggedIn) {
    alert('يرجى تسجيل الدخول أولاً لإضافة منتجات إلى حقيبتك.');
    navigate('#/profile');
    return;
  }
  const originalText = buttonEl.textContent;
  buttonEl.disabled = true;
  buttonEl.textContent = 'جاري الإضافة...';
  try {
    await addToCart(state.sessionId, productName, 1);
    await refreshCartCount();
    buttonEl.textContent = 'تمت الإضافة';
    if (onSuccess) setTimeout(onSuccess, delay);
  } catch (err) {
    console.error('Failed to add to cart:', err);
    alert(`تعذرت الإضافة للحقيبة: ${err.message}`);
    buttonEl.disabled = false;
    buttonEl.textContent = originalText;
  }
}
