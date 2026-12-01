export function renderHero() {
  return `
  <section class="hero">
    <div class="container hero-grid">
      <div class="hero-content">
        <div class="hero-eyebrow">
          <span>تشكيلة 2026</span>
          <span class="hero-eyebrow-dot" aria-hidden="true"></span>
          <span>هوية مصرية معاصرة</span>
        </div>
        <h1 class="hero-title">أزياء مصرية معاصرة تُعبّر عن طابعك الخاص.</h1>
        <p class="hero-desc">
          قطع منتقاة بعناية للرجال والنساء والأطفال بخامات مريحة وأسعار واضحة بالجنيه المصري — أو اسأل منسق طابع الذكي ليرشح لك الأنسب لميزانيتك وذوقك في ثوانٍ.
        </p>
        <div class="hero-actions">
          <button type="button" class="btn btn-primary btn-lg" id="heroShopNow">تصفح التشكيلة</button>
          <button type="button" class="btn btn-accent-outline btn-lg" id="heroAskAi">اسأل منسق طابع الذكي</button>
        </div>
        <div class="hero-pillars">
          <div class="hero-pillar">
            <span class="hero-pillar-title">طابع مصري أصيل</span>
            <span class="hero-pillar-sub">قصّات عصرية وخامات يومية متقنة</span>
          </div>
          <div class="hero-pillar">
            <span class="hero-pillar-title">أسعار واضحة بالجنيه</span>
            <span class="hero-pillar-sub">تسوق مباشر وتكلفة واضحة بدون مفاجآت</span>
          </div>
          <div class="hero-pillar">
            <span class="hero-pillar-title">مساعد تسوق ذكي</span>
            <span class="hero-pillar-sub">يفهم طلبك بالمصري والإنجليزي فوراً</span>
          </div>
        </div>
      </div>

      <div class="hero-visual">
        <div class="hero-frame-backdrop" aria-hidden="true"></div>
        <div class="hero-image-container">
          <img
            src="/assets/hero-tab3.jpg"
            alt="تشكيلة طابع Tab3 للأزياء المصرية"
            class="hero-image"
          />
          <div class="hero-image-caption">
            <span class="hero-caption-label">إصدار القاهرة</span>
            <span class="hero-caption-title">أناقة يومية بطابع خاص</span>
          </div>
        </div>
      </div>
    </div>
  </section>`;
}

export function wireHeroEvents() {
  document.getElementById('heroShopNow')?.addEventListener('click', () => {
    document.querySelector('.products-section')?.scrollIntoView({ behavior: 'smooth' });
  });

  document.getElementById('heroAskAi')?.addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('tab3:open-chat'));
  });
}
