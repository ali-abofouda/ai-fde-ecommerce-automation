import { navigate } from '../services/nav.js';

export function mountFooter() {
  const host = document.getElementById('site-footer');
  if (!host) return;

  host.innerHTML = `
  <div class="site-footer">
    <div class="container footer-grid">
      <div class="footer-brand">
        <div class="footer-logo">
          <span>طابع</span>
          <span class="logo-latin" dir="ltr">TAB3</span>
        </div>
        <p class="footer-tagline">
          براند أزياء مصري يجمع بين بساطة التصميم وجودة الخامة، مدعوم بمنسق تسوق ذكي يفهم ذوقك وميزانيتك بالعربية والإنجليزية.
        </p>
      </div>

      <div class="footer-col">
        <h3 class="footer-heading">الأقسام</h3>
        <ul class="footer-links">
          <li><button type="button" data-footer-nav="#/">كل التشكيلة</button></li>
          <li><button type="button" data-footer-nav="#/?cat=men">ملابس رجالي</button></li>
          <li><button type="button" data-footer-nav="#/?cat=women">ملابس حريمي</button></li>
          <li><button type="button" data-footer-nav="#/?cat=kids">ملابس أطفال</button></li>
        </ul>
      </div>

      <div class="footer-col">
        <h3 class="footer-heading">الحساب والطلبات</h3>
        <ul class="footer-links">
          <li><button type="button" data-footer-nav="#/profile">حسابي وسجل الطلبات</button></li>
          <li><button type="button" data-footer-nav="#/cart">حقيبة التسوق</button></li>
        </ul>
      </div>

      <div class="footer-col">
        <h3 class="footer-heading">منسق طابع الذكي</h3>
        <ul class="footer-links">
          <li><button type="button" data-footer-chat="عايز تيشيرت رجالي تحت 700 جنيه">تيشيرت رجالي تحت 700 ج.م</button></li>
          <li><button type="button" data-footer-chat="عايز بنطلون جينز أزرق رجالي تحت 2000 جنيه">جينز أزرق تحت 2,000 ج.م</button></li>
          <li><button type="button" data-footer-chat="Kurti for women under 1000">تشكيلة حريمي تحت 1,000 ج.م</button></li>
        </ul>
      </div>
    </div>

    <div class="container footer-bottom">
      <span>طابع | Tab3 — براند أزياء مصري</span>
      <span>جميع الأسعار بالجنيه المصري (ج.م / EGP)</span>
    </div>
  </div>`;

  host.querySelectorAll('[data-footer-nav]').forEach(btn => {
    btn.addEventListener('click', () => {
      navigate(btn.dataset.footerNav);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  host.querySelectorAll('[data-footer-chat]').forEach(btn => {
    btn.addEventListener('click', () => {
      window.dispatchEvent(
        new CustomEvent('tab3:open-chat', { detail: { prompt: btn.dataset.footerChat } }),
      );
    });
  });
}
