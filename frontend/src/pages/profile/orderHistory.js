import { escapeHtml } from '../../utils/escapeHtml.js';

export function renderOrderHistory(orders) {
  return `
    <div class="card">
      <h2 class="card-heading">سجل الطلبات</h2>
      ${orders.length === 0
        ? `<p class="muted">لا توجد طلبات سابقة حتى الآن.</p>`
        : `<div class="list-stack">
             ${orders.map(o => `
               <div class="list-row">
                 <div>
                   <p class="row-title" dir="auto">${escapeHtml(o.product_name)}</p>
                   <p class="muted">الكمية: ${escapeHtml(o.quantity)}${o.created_at ? ` &middot; ${new Date(o.created_at).toLocaleDateString('ar-EG')}` : ''}</p>
                 </div>
                 <p class="price-lg">${o.price * o.quantity} ج.م</p>
               </div>`).join('')}
           </div>`}
    </div>
  `;
}
