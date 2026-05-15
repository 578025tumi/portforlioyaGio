/**
 * Invoices module - Invoice generation, display, PDF download
 */

const Invoices = (() => {
  function formatCurrency(amount) {
    return 'R' + amount.toLocaleString('en-ZA');
  }

  function generateAuctionInvoice(userId, vehicle, winningBid) {
    return Storage.createInvoice(userId, {
      type: 'auction_win',
      title: `${I18n.t('invoices.auctionWin')} — ${vehicle.name}`,
      items: [{
        description: `${vehicle.name} (${vehicle.year}) — Auction Win`,
        amount: winningBid
      }],
      subtotal: winningBid,
      vehicleId: vehicle.id,
      vehicleName: vehicle.name
    });
  }

  function generatePaymentInvoice(userId, vehicle, amount, description) {
    return Storage.createInvoice(userId, {
      type: 'payment',
      title: `${description} — ${vehicle.name}`,
      items: [{
        description: `${vehicle.name} — ${description}`,
        amount: amount
      }],
      subtotal: amount,
      vehicleId: vehicle.id,
      vehicleName: vehicle.name
    });
  }

  function renderInvoicesPage() {
    const user = Auth.getUser();
    if (!user) return '<p class="text-red-400">Please log in</p>';

    const invoices = Storage.getInvoices(user.id);

    let html = `
      <div class="mb-8">
        <h2 class="text-2xl font-bold text-white mb-2">${I18n.t('invoices.title')}</h2>
        <p class="text-slate-400 text-sm">Your payment history and outstanding invoices</p>
      </div>
    `;

    if (invoices.length === 0) {
      html += `
        <div class="text-center py-16">
          <div class="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-white/5 mb-4">
            <svg class="w-10 h-10 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
          </div>
          <h3 class="text-lg font-semibold text-slate-300 mb-2">${I18n.t('invoices.noInvoices')}</h3>
          <p class="text-sm text-slate-500">Invoices will appear here after auction wins and payments</p>
        </div>
      `;
      return html;
    }

    html += '<div class="space-y-4">';
    for (const invoice of invoices) {
      const tax = Math.round(invoice.subtotal * invoice.taxRate);
      const total = invoice.subtotal + tax;
      const isPaid = invoice.status === 'paid';
      const date = new Date(invoice.createdAt).toLocaleDateString('en-ZA', { year: 'numeric', month: 'short', day: 'numeric' });
      const dueDate = new Date(invoice.dueDate).toLocaleDateString('en-ZA', { year: 'numeric', month: 'short', day: 'numeric' });

      html += `
        <div class="rounded-2xl border ${isPaid ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-white/10 bg-white/5'} overflow-hidden">
          <!-- Header -->
          <div class="p-5 flex items-start justify-between">
            <div>
              <div class="flex items-center gap-2">
                <span class="text-xs font-mono text-slate-500">${invoice.id}</span>
                <span class="px-2 py-0.5 rounded-full text-xs font-semibold border ${isPaid ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'bg-amber-500/20 text-amber-400 border-amber-500/30'}">
                  ${isPaid ? I18n.t('invoices.paid') : I18n.t('invoices.pending')}
                </span>
              </div>
              <h3 class="text-base font-bold text-white mt-1">${invoice.title}</h3>
              <div class="flex gap-4 mt-2 text-xs text-slate-400">
                <span>${I18n.t('invoices.date')}: ${date}</span>
                <span>${I18n.t('invoices.dueDate')}: ${dueDate}</span>
              </div>
            </div>
            <div class="text-right">
              <p class="text-2xl font-bold ${isPaid ? 'text-emerald-400' : 'text-amber-400'}">${formatCurrency(total)}</p>
              <p class="text-xs text-slate-500">${I18n.t('invoices.total')}</p>
            </div>
          </div>

          <!-- Items -->
          <div class="border-t border-white/5 px-5 py-3">
            ${invoice.items.map(item => `
              <div class="flex justify-between text-sm py-1">
                <span class="text-slate-300">${item.description}</span>
                <span class="text-white font-medium">${formatCurrency(item.amount)}</span>
              </div>
            `).join('')}
          </div>

          <!-- Totals -->
          <div class="border-t border-white/5 px-5 py-3 space-y-1">
            <div class="flex justify-between text-sm">
              <span class="text-slate-400">${I18n.t('invoices.subtotal')}</span>
              <span class="text-slate-300">${formatCurrency(invoice.subtotal)}</span>
            </div>
            <div class="flex justify-between text-sm">
              <span class="text-slate-400">${I18n.t('invoices.tax')}</span>
              <span class="text-slate-300">${formatCurrency(tax)}</span>
            </div>
            <div class="flex justify-between text-sm font-bold border-t border-white/5 pt-2 mt-2">
              <span class="text-white">${I18n.t('invoices.total')}</span>
              <span class="${isPaid ? 'text-emerald-400' : 'text-amber-400'}">${formatCurrency(total)}</span>
            </div>
          </div>

          <!-- Actions -->
          <div class="border-t border-white/5 px-5 py-4 flex gap-2">
            ${!isPaid ? `
              <button onclick="Payments.payInvoice('${invoice.id}', ${total})" class="px-4 py-2 rounded-lg bg-emerald-500 text-white font-bold text-sm hover:bg-emerald-400 transition flex items-center gap-2">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"/></svg>
                ${I18n.t('invoices.payNow')}
              </button>
            ` : ''}
            <button onclick="Invoices.downloadInvoice('${invoice.id}')" class="px-4 py-2 rounded-lg bg-white/5 border border-white/10 text-slate-300 text-sm font-medium hover:bg-white/10 transition flex items-center gap-2">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
              ${I18n.t('invoices.download')}
            </button>
          </div>
        </div>
      `;
    }
    html += '</div>';

    return html;
  }

  function markInvoicePaid(invoiceId) {
    const user = Auth.getUser();
    if (!user) return;
    Storage.updateInvoice(user.id, invoiceId, {
      status: 'paid',
      paidAt: new Date().toISOString()
    });
    // Update user stats
    const invoices = Storage.getInvoices(user.id);
    const invoice = invoices.find(i => i.id === invoiceId);
    if (invoice) {
      const totalSpent = invoices.filter(i => i.status === 'paid').reduce((sum, i) => sum + Math.round(i.subtotal * (1 + i.taxRate)), 0);
      Storage.updateUser(user.id, { totalSpent });
    }
  }

  function downloadInvoice(invoiceId) {
    const user = Auth.getUser();
    if (!user) return;
    const invoices = Storage.getInvoices(user.id);
    const invoice = invoices.find(i => i.id === invoiceId);
    if (!invoice) return;

    const tax = Math.round(invoice.subtotal * invoice.taxRate);
    const total = invoice.subtotal + tax;
    const date = new Date(invoice.createdAt).toLocaleDateString('en-ZA');
    const dueDate = new Date(invoice.dueDate).toLocaleDateString('en-ZA');

    const content = `
LUXURY VEHICLE AUCTION
================================

Invoice: ${invoice.id}
Date: ${date}
Due: ${dueDate}
Status: ${invoice.status.toUpperCase()}

Bill To:
${user.name}
${user.email}
${user.phone}

Items:
${invoice.items.map(i => `  ${i.description}: ${formatCurrency(i.amount)}`).join('\n')}

--------------------------------
Subtotal: ${formatCurrency(invoice.subtotal)}
Tax (15%): ${formatCurrency(tax)}
TOTAL: ${formatCurrency(total)}
================================

Payment via Paystack
    `.trim();

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${invoice.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return {
    generateAuctionInvoice, generatePaymentInvoice,
    renderInvoicesPage, markInvoicePaid, downloadInvoice
  };
})();
