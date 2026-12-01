import { state, login } from '../../services/state.js';
import { uploadAvatar, updateProfile } from '../../services/api_v2.js';
import { escapeHtml } from '../../utils/escapeHtml.js';

function avatarMarkup(avatarUrl) {
  if (avatarUrl) {
    return `<img class="avatar" src="${escapeHtml(avatarUrl)}" alt="" />`;
  }
  const initial = (state.username || 'ط').charAt(0).toUpperCase();
  return `<div class="avatar avatar-fallback">${escapeHtml(initial)}</div>`;
}

export function renderProfileCard(profile, showEditForm) {
  return `
    <div class="card">
      <div class="profile-summary-row">
        ${avatarMarkup(profile.avatar)}
        <div class="profile-summary-meta">
          <p class="profile-username">${escapeHtml(state.username)}</p>
          <p class="muted" dir="auto">${escapeHtml(state.sessionId)}</p>
          <label class="btn btn-outline profile-photo-btn">
            تغيير الصورة
            <input type="file" id="avatarInput" accept="image/png, image/jpeg, image/jpg" hidden />
          </label>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="profile-edit-toggle" id="toggleEditForm">
        <h2 class="card-heading">تعديل بيانات الحساب</h2>
        <span>${showEditForm ? '&#9650;' : '&#9660;'}</span>
      </div>
      ${showEditForm ? `
        <div class="profile-edit-fields">
          <input placeholder="اسم المستخدم" class="form-input field" id="editUsername" value="${escapeHtml(state.username)}" />
          <input type="email" placeholder="البريد الإلكتروني" class="form-input field" id="editEmail" value="${escapeHtml(state.sessionId)}" />
          <input type="password" placeholder="كلمة مرور جديدة (اتركه فارغاً للإبقاء على الحالية)" class="form-input field" id="editPassword" />
          <input type="password" placeholder="كلمة المرور الحالية (مطلوبة للحفظ)" class="form-input field" id="editCurrentPassword" />
          <button id="saveProfileBtn" class="btn btn-primary full-width">حفظ التعديلات</button>
        </div>
      ` : ''}
    </div>
  `;
}

export function setupProfileCardEvents(rerender, onSaved) {
  document.getElementById('avatarInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await uploadAvatar(state.sessionId, file);
      rerender();
    } catch (err) {
      alert(err.message);
    }
  });

  document.getElementById('saveProfileBtn')?.addEventListener('click', async () => {
    const newUsername = document.getElementById('editUsername').value.trim();
    const newEmail = document.getElementById('editEmail').value.trim();
    const newPassword = document.getElementById('editPassword').value;
    const currentPassword = document.getElementById('editCurrentPassword').value;

    if (!currentPassword) {
      alert('يرجى إدخال كلمة المرور الحالية لحفظ التعديلات.');
      return;
    }

    const btn = document.getElementById('saveProfileBtn');
    btn.textContent = 'جاري الحفظ...';
    btn.disabled = true;
    try {
      const result = await updateProfile({
        currentEmail: state.sessionId,
        currentPassword,
        newUsername: newUsername !== state.username ? newUsername : null,
        newEmail: newEmail !== state.sessionId ? newEmail : null,
        newPassword: newPassword || null,
      });
      login(result.email, result.username);
      alert('تم تحديث بيانات الحساب.');
      onSaved();
    } catch (err) {
      alert(err.message);
      btn.textContent = 'حفظ التعديلات';
      btn.disabled = false;
    }
  });
}
