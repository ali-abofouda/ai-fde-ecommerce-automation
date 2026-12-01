import { state } from '../services/state.js';
import { navigate } from '../services/nav.js';
import { escapeHtml } from '../utils/escapeHtml.js';
import { getTheme, toggleTheme } from '../services/theme.js';

const CATEGORIES = [
  { label: 'الكل', value: '' },
  { label: 'رجالي', value: 'men' },
  { label: 'حريمي', value: 'women' },
  { label: 'أطفال', value: 'kids' },
];

const ICON_USER =
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>';
const ICON_CART =
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>';
const ICON_MENU =
  '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>';
const ICON_MOON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>';
const ICON_SUN =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>';

export function renderHeader() {
  const { cartItemCount, isAdmin, isLoggedIn, username, currentCategory } = state;
  const isDark = getTheme() === 'dark';

  return `
  <div class="announcement-bar">
    <div class="container announcement-inner">
      <span>شحن مجاني لجميع المحافظات للطلبات فوق 1,500 ج.م</span>
      <span class="announcement-sep" aria-hidden="true">|</span>
      <button type="button" class="announcement-ai-btn" id="announcementAiTrigger">
        جرب منسق طابع الذكي بالمصري أو الإنجليزي
      </button>
    </div>
  </div>
  <header class="header">
    <div class="container header-inner">
      <div class="header-left">
        <button class="menu-btn" id="menuToggle" aria-label="فتح القائمة">${ICON_MENU}</button>
        <button class="header-logo" data-nav="#/" aria-label="طابع Tab3">
          <span class="logo-ar">طابع</span>
          <span class="logo-latin" dir="ltr">TAB3</span>
        </button>
        <nav class="nav" id="mainNav" aria-label="الأقسام">
          ${CATEGORIES.map(c => `
            <button class="nav-link ${currentCategory === c.value ? 'active' : ''}" data-cat="${c.value}">${c.label}</button>
          `).join('')}
        </nav>
      </div>
      <div class="header-right">
        ${isAdmin ? `<button class="btn btn-primary header-admin-btn" data-nav="#/admin">الإدارة</button>` : ''}
        <button
          type="button"
          class="icon-btn"
          id="themeToggleBtn"
          aria-label="${isDark ? 'التبديل للوضع النهاري' : 'التبديل للوضع الليلي'}"
          title="${isDark ? 'الوضع النهاري' : 'الوضع الليلي'}"
        >
          ${isDark ? ICON_SUN : ICON_MOON}
        </button>
        <button class="icon-btn relative" title="${isLoggedIn ? escapeHtml(username) : 'تسجيل الدخول / الحساب'}" data-nav="#/profile" aria-label="حسابي">
          ${ICON_USER}
          ${isLoggedIn ? `<span class="cart-badge account-dot" aria-hidden="true"></span>` : ''}
        </button>
        <button class="icon-btn relative" data-nav="#/cart" aria-label="حقيبة التسوق">
          ${ICON_CART}
          ${cartItemCount > 0 ? `<span class="cart-badge">${cartItemCount}</span>` : ''}
        </button>
      </div>
    </div>
  </header>`;
}

export function mountHeader() {
  const host = document.getElementById('site-header');
  if (!host) return;
  host.innerHTML = renderHeader();

  host.querySelectorAll('[data-nav]').forEach(el => {
    el.addEventListener('click', () => navigate(el.dataset.nav));
  });

  host.querySelectorAll('.nav-link[data-cat]').forEach(el => {
    el.addEventListener('click', () => {
      navigate(el.dataset.cat ? `#/?cat=${el.dataset.cat}` : '#/');
      host.querySelector('.header')?.classList.remove('nav-open');
    });
  });

  host.querySelector('#menuToggle')?.addEventListener('click', () => {
    host.querySelector('.header')?.classList.toggle('nav-open');
  });

  host.querySelector('#themeToggleBtn')?.addEventListener('click', () => {
    toggleTheme();
    mountHeader();
  });

  host.querySelector('#announcementAiTrigger')?.addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('tab3:open-chat'));
  });
}
