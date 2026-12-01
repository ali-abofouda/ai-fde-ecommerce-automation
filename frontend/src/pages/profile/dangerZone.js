import { state, logout } from '../../services/state.js';
import { deleteAccount } from '../../services/api_v2.js';

export function renderDangerZone(showConfirm) {
  return `
    <div class="card card--danger">
      <h2 class="card-heading danger-text">إغلاق الحساب</h2>
      ${showConfirm ? `
        <p class="muted danger-note">أدخل كلمة المرور لحذف حسابك نهائياً. لا يمكن التراجع عن هذا الإجراء.</p>
        <input type="password" placeholder="كلمة المرور" class="form-input field" id="deletePassword" />
        <div class="danger-actions">
          <button id="confirmDeleteBtn" class="btn btn-danger flex-1">تأكيد الحذف النهائي</button>
          <button id="cancelDeleteBtn" class="btn btn-outline flex-1">إلغاء</button>
        </div>
      ` : `
        <button id="deleteAccountBtn" class="btn btn-outline btn-danger-outline">حذف الحساب</button>
      `}
    </div>
  `;
}

export function setupDangerZoneEvents(onDeleted) {
  document.getElementById('confirmDeleteBtn')?.addEventListener('click', async () => {
    const password = document.getElementById('deletePassword').value;
    if (!password) {
      alert('يرجى إدخال كلمة المرور.');
      return;
    }
    const btn = document.getElementById('confirmDeleteBtn');
    btn.textContent = 'جاري الحذف...';
    btn.disabled = true;
    try {
      await deleteAccount(state.sessionId, password);
      logout();
      state.isAdmin = false;
      onDeleted();
      alert('تم حذف الحساب.');
      window.location.hash = '#/';
    } catch (err) {
      alert(err.message);
      btn.textContent = 'تأكيد الحذف النهائي';
      btn.disabled = false;
    }
  });
}
