import { state, login } from '../../services/state.js';
import { loginUser, registerUser, checkIsAdmin } from '../../services/api_v2.js';
import { refreshCartCount } from '../../services/cartCount.js';
import { renderGoogleSignIn, setupGoogleSignIn } from './googleSignIn.js';

export function renderAuthForms() {
  const isLogin = state.ui.authMode === 'login';
  return `
    <div class="container page page-sm">
      <div class="page-header-block">
        <span class="section-kicker">حساب طابع</span>
        <h1 class="page-title">${isLogin ? 'تسجيل الدخول' : 'إنشاء حساب جديد'}</h1>
      </div>
      <div class="card">
        ${isLogin ? `
          <h2 class="card-heading">أهلاً بعودتك</h2>
          ${renderGoogleSignIn()}
          <div class="divider">أو</div>
          <input placeholder="البريد الإلكتروني أو اسم المستخدم" class="form-input field" id="loginIdentifier" />
          <input type="password" placeholder="كلمة المرور" class="form-input field" id="loginPassword" />
          <button id="loginBtn" class="btn btn-primary full-width">دخول</button>
          <p class="auth-switch">
            ليس لديك حساب؟ <a href="#" id="showRegister" class="text-link">سجل الآن</a>
          </p>
        ` : `
          <h2 class="card-heading">انضم إلى طابع</h2>
          <input placeholder="اسم المستخدم" class="form-input field" id="regUsername" />
          <input type="email" placeholder="البريد الإلكتروني" class="form-input field" id="regEmail" />
          <input type="password" placeholder="كلمة المرور (6 أحرف على الأقل)" class="form-input field" id="regPassword" />
          <button id="registerBtn" class="btn btn-success full-width">إنشاء الحساب</button>
          <p class="auth-switch">
            لديك حساب بالفعل؟ <a href="#" id="showLogin" class="text-link">تسجيل الدخول</a>
          </p>
        `}
      </div>
    </div>
  `;
}

export function setupAuthFormsEvents(rerender) {
  if (state.ui.authMode === 'login') {
    setupGoogleSignIn(rerender);
  }

  document.getElementById('showRegister')?.addEventListener('click', (e) => {
    e.preventDefault();
    state.ui.authMode = 'register';
    rerender();
  });

  document.getElementById('showLogin')?.addEventListener('click', (e) => {
    e.preventDefault();
    state.ui.authMode = 'login';
    rerender();
  });

  document.getElementById('loginBtn')?.addEventListener('click', async () => {
    const identifier = document.getElementById('loginIdentifier').value.trim();
    const password = document.getElementById('loginPassword').value;
    if (!identifier || !password) {
      alert('يرجى إدخال البريد الإلكتروني أو اسم المستخدم وكلمة المرور.');
      return;
    }
    const btn = document.getElementById('loginBtn');
    btn.textContent = 'جاري الدخول...';
    btn.disabled = true;
    try {
      const result = await loginUser(identifier, password);
      login(result.email, result.username);
      state.isAdmin = await checkIsAdmin(state.sessionId);
      await refreshCartCount();
      rerender();
    } catch (e) {
      alert(e.message);
      btn.textContent = 'دخول';
      btn.disabled = false;
    }
  });

  document.getElementById('registerBtn')?.addEventListener('click', async () => {
    const username = document.getElementById('regUsername').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    const password = document.getElementById('regPassword').value;
    if (!username || !email || !password) {
      alert('يرجى ملء جميع الحقول المطلوبة.');
      return;
    }
    const btn = document.getElementById('registerBtn');
    btn.textContent = 'جاري إنشاء الحساب...';
    btn.disabled = true;
    try {
      const result = await registerUser(username, email, password);
      login(result.email, result.username);
      state.isAdmin = await checkIsAdmin(state.sessionId);
      await refreshCartCount();
      alert('تم إنشاء حسابك بنجاح!');
      rerender();
    } catch (e) {
      alert(e.message);
      btn.textContent = 'إنشاء الحساب';
      btn.disabled = false;
    }
  });
}
