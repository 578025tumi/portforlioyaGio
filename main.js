/**
 * Main App Controller - Navigation, routing, and lifecycle
 */

const App = (() => {
  let currentPath = 'auth';

  async function init() {
    // Initialize storage (sync platform data to localStorage)
    await Storage.init();

    // Initialize i18n
    await I18n.init();

    // Initialize Payments (load Paystack/PayPal scripts if configured)
    await Payments.init();

    // Initialize Auth
    const user = Auth.init();
    if (user) {
      navigate('dashboard');
    } else {
      navigate('auth');
    }

    // Global popstate listener for back/forward
    window.addEventListener('popstate', (event) => {
      if (event.state && event.state.path) {
        render(event.state.path, event.state.params);
      }
    });
  }

  function navigate(path, params = {}) {
    currentPath = path;
    window.history.pushState({ path, params }, '', `#${path}`);
    render(path, params);
  }

  function render(path, params = {}) {
    const appContent = document.getElementById('appContent');
    const mainNav = document.getElementById('mainNav');

    if (path === 'auth') {
      mainNav.classList.add('hidden');
    } else {
      mainNav.classList.remove('hidden');
      updateNavActiveState(path);
    }

    let html = '';

    // Auth Check
    if (path !== 'auth' && !Auth.isLoggedIn()) {
      return navigate('auth');
    }

    switch (path) {
      case 'auth':
        html = Auth.renderAuthPage();
        appContent.innerHTML = html;
        Auth.bindAuthEvents();
        break;

      case 'dashboard':
        html = renderDashboard();
        appContent.innerHTML = html;
        break;

      case 'auctions':
        html = Auction.renderAuctionsPage();
        appContent.innerHTML = html;
        break;

      case 'auction-room':
        html = Auction.renderAuctionRoom(params.roomId);
        appContent.innerHTML = html;
        break;

      case 'deposit':
        html = renderDepositPage();
        appContent.innerHTML = html;
        break;

      case 'vehicles':
        html = Vehicles.renderVehiclesPage();
        appContent.innerHTML = html;
        break;

      case 'invoices':
        html = Invoices.renderInvoicesPage();
        appContent.innerHTML = html;
        break;

      case 'transactions':
        html = Payments.renderTransactionsPage();
        appContent.innerHTML = html;
        break;

      case 'admin':
        if (!Auth.isAdmin()) return navigate('dashboard');
        html = renderAdminPage();
        appContent.innerHTML = html;
        break;

      default:
        html = '<p class="text-white">Page not found</p>';
        appContent.innerHTML = html;
    }
  }

  function updateNavActiveState(path) {
    const adminBtn = document.getElementById('adminNavBtn');
    if (adminBtn) adminBtn.style.display = Auth.isAdmin() ? 'flex' : 'none';

    document.querySelectorAll('.nav-link').forEach(link => {
      const linkPath = link.getAttribute('data-path');
      if (linkPath === path || (path === 'auction-room' && linkPath === 'auctions')) {
        link.classList.add('text-amber-500');
        link.classList.remove('text-slate-400');
      } else {
        link.classList.remove('text-amber-500');
        link.classList.add('text-slate-400');
      }
    });
  }

  function renderDashboard() {
    const user = Auth.getUser();
    const hasDeposit = Auth.hasDepositPaid();
    const rooms = Storage.getAuctionRooms();
    const liveRooms = rooms.filter(r => r.status === 'live');
    const reservations = Storage.getReservations(user.id);
    const invoices = Storage.getInvoices(user.id);
    const pendingInvoices = invoices.filter(i => i.status === 'pending');

    // Payment status for all 4 methods
    const psConfig = Payments.getConfig();
    const guide = Payments.getDeploymentGuide();

    function paymentCard(label, status, statusClass, icon) {
      const icons = {
        card: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"/></svg>',
        bank: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/></svg>',
        bitcoin: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>',
        paypal: '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M7.076 21.337H2.47a.641.641 0 01-.633-.74L4.944.901C5.026.382 5.474 0 5.998 0h7.46c2.57 0 4.578.543 5.69 1.81 1.01 1.15 1.304 2.42 1.012 4.287-.023.143-.047.288-.077.437-.983 5.05-4.349 6.797-8.647 6.797h-2.19c-.524 0-.968.382-1.05.9l-1.12 7.106z"/></svg>'
      };
      return `
        <div class="rounded-xl bg-white/5 border border-white/10 p-3 text-center">
          <div class="inline-flex items-center justify-center w-8 h-8 rounded-lg ${statusClass} mb-2">${icons[icon] || ''}</div>
          <p class="text-xs font-medium text-slate-300">${label}</p>
          <p class="text-xs ${statusClass} font-semibold mt-0.5">${status}</p>
        </div>`;
    }

    // Determine status for each payment method
    const cardStatus = guide.paystackConfigured
      ? (guide.paystackLive ? 'Live' : (guide.paystackKeyType === 'test' ? 'Test Mode' : 'Demo'))
      : 'Setup';
    const cardClass = guide.paystackLive
      ? 'bg-emerald-500/20 text-emerald-400'
      : guide.paystackConfigured
        ? 'bg-amber-500/20 text-amber-400'
        : 'bg-slate-500/20 text-slate-400';

    const eftStatus = guide.eftConfigured ? 'Ready' : 'Setup';
    const eftClass = guide.eftConfigured ? 'bg-blue-500/20 text-blue-400' : 'bg-slate-500/20 text-slate-400';

    const cryptoStatus = guide.cryptoConfigured ? 'Ready' : 'Setup';
    const cryptoClass = guide.cryptoConfigured ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-500/20 text-slate-400';

    const ppStatus = guide.paypalConfigured
      ? (guide.paypalSandbox ? 'Sandbox' : 'Live')
      : 'Setup';
    const ppClass = guide.paypalConfigured
      ? (guide.paypalSandbox ? 'bg-amber-500/20 text-amber-400' : 'bg-sky-500/20 text-sky-400')
      : 'bg-slate-500/20 text-slate-400';

    return `
      <div class="space-y-8">
        <!-- Header -->
        <div>
          <h1 class="text-3xl font-extrabold text-white tracking-tight">
            ${I18n.t('app.greeting', { name: user.name.split(' ')[0] })}${Auth.isAdmin() ? ' <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30 ml-2 align-middle"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>Admin</span>' : ''}
          </h1>
          <p class="text-slate-400 mt-1">Status: ${hasDeposit ? '<span class="text-emerald-400 font-semibold">Verified Member</span>' : '<span class="text-amber-400 font-semibold">Verification Required</span>'}</p>
        </div>

        <!-- Stats Grid -->
        <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div class="bg-white/5 border border-white/10 rounded-2xl p-4">
            <p class="text-xs text-slate-500 uppercase font-bold tracking-wider mb-1">Live Auctions</p>
            <p class="text-2xl font-bold text-white">${liveRooms.length}</p>
          </div>
          <div class="bg-white/5 border border-white/10 rounded-2xl p-4">
            <p class="text-xs text-slate-500 uppercase font-bold tracking-wider mb-1">My Cars</p>
            <p class="text-2xl font-bold text-white">${reservations.length}</p>
          </div>
          <div class="bg-white/5 border border-white/10 rounded-2xl p-4">
            <p class="text-xs text-slate-500 uppercase font-bold tracking-wider mb-1">Total Spent</p>
            <p class="text-2xl font-bold text-white">R${(user.totalSpent || 0).toLocaleString()}</p>
          </div>
          <div class="bg-white/5 border border-white/10 rounded-2xl p-4">
            <p class="text-xs text-slate-500 uppercase font-bold tracking-wider mb-1">Unpaid</p>
            <p class="text-2xl font-bold text-red-400">${pendingInvoices.length}</p>
          </div>
        </div>

        <!-- Quick Actions -->
        <div class="grid md:grid-cols-2 gap-4">
          <div onclick="App.navigate('auctions')" class="bg-gradient-to-br from-amber-500 to-amber-700 rounded-2xl p-6 cursor-pointer hover:scale-[1.02] transition-transform shadow-xl shadow-amber-500/10">
            <h3 class="text-xl font-bold text-slate-900 mb-2">Browse Auctions</h3>
            <p class="text-slate-900/70 text-sm mb-4">View live and upcoming vehicle rooms. Start bidding today.</p>
            <span class="inline-flex items-center gap-2 text-slate-900 font-bold text-sm">
              Enter Rooms
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 8l4 4m0 0l-4 4m4 4H3"/></svg>
            </span>
          </div>

          ${!hasDeposit ? `
          <div onclick="App.navigate('deposit')" class="bg-white/5 border border-amber-500/30 border-dashed rounded-2xl p-6 cursor-pointer hover:bg-white/10 transition">
            <h3 class="text-xl font-bold text-amber-500 mb-2">Refundable Deposit</h3>
            <p class="text-slate-400 text-sm mb-4">A R7,000 deposit is required to participate in live auctions.</p>
            <button class="px-4 py-2 bg-amber-500 text-slate-900 rounded-lg text-sm font-bold">Pay Deposit Now</button>
          </div>
          ` : `
          <div onclick="App.navigate('vehicles')" class="bg-white/5 border border-white/10 rounded-2xl p-6 cursor-pointer hover:bg-white/10 transition">
            <h3 class="text-xl font-bold text-white mb-2">My Reservations</h3>
            <p class="text-slate-400 text-sm mb-4">Manage your won vehicles and complete your 40% payments.</p>
            <span class="text-amber-500 font-semibold text-sm">View Garage →</span>
          </div>
          `}
        </div>

        <!-- Recent Activity -->
        <div class="rounded-2xl border border-white/10 bg-white/5 p-5">
          <div class="flex items-center justify-between mb-4">
            <h3 class="font-semibold text-white">Recent Activity</h3>
            <button onclick="App.navigate('transactions')" class="text-amber-400 text-sm font-medium hover:text-amber-300 transition">
              View All →
            </button>
          </div>
          ${renderRecentActivity(user.id)}
        </div>
      </div>
    `;
  }

  function renderRecentActivity(userId) {
    const records = Payments.getPaymentRecords(userId);
    if (!records || records.length === 0) {
      return '<p class="text-sm text-slate-500 text-center py-4">No payment activity yet.</p>';
    }

    const recent = records.slice(-5).reverse();
    return '<div class="space-y-2">' + recent.map(r => {
      const date = new Date(r.timestamp).toLocaleDateString('en-ZA', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      const typeLabel = r.type === 'deposit' ? 'Deposit' : r.type === 'invoice' ? 'Invoice' : r.type === 'vehicle_40' ? 'Vehicle 40%' : r.type;
      const methodLabel = r.method === 'online' ? 'Card' : r.method === 'eft' ? 'EFT' : r.method === 'crypto' ? 'Crypto' : r.method === 'paypal' ? 'PayPal' : r.method;
      const methodColor = r.method === 'online' ? 'text-emerald-400' : r.method === 'eft' ? 'text-blue-400' : r.method === 'crypto' ? 'text-amber-400' : r.method === 'paypal' ? 'text-sky-400' : 'text-slate-400';
      return `
        <div class="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-white/5 transition">
          <div class="flex items-center gap-3">
            <span class="text-xs font-semibold ${methodColor} w-14">${methodLabel}</span>
            <span class="text-sm text-slate-300">${typeLabel}</span>
          </div>
          <div class="text-right">
            <span class="text-sm font-semibold text-white">R${r.amount.toLocaleString()}</span>
            <span class="text-xs text-slate-500 ml-2">${date}</span>
          </div>
        </div>
      `;
    }).join('') + '</div>';
  }

  function renderDepositPage() {
    const psLive = !Payments.isDemoMode();
    return `
      <div class="max-w-xl mx-auto">
        <div class="mb-8 text-center">
          <div class="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-amber-500/20 mb-4">
            <svg class="w-8 h-8 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>
          </div>
          <h2 class="text-3xl font-bold text-white">${I18n.t('deposit.title')}</h2>
          <p class="text-slate-400 mt-2">${I18n.t('deposit.description')}</p>
        </div>

        <div class="bg-white/5 border border-white/10 rounded-3xl p-8 mb-6">
          <div class="flex justify-between items-center mb-6">
            <span class="text-slate-400">Required Amount</span>
            <span class="text-4xl font-black text-white">${I18n.t('deposit.amount')}</span>
          </div>
          <ul class="space-y-4 mb-8">
            <li class="flex items-center gap-3 text-sm text-slate-300">
              <svg class="w-5 h-5 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
              Fully refundable if no auctions are won
            </li>
            <li class="flex items-center gap-3 text-sm text-slate-300">
              <svg class="w-5 h-5 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
              Enables live bidding on all vehicles
            </li>
            <li class="flex items-center gap-3 text-sm text-slate-300">
              <svg class="w-5 h-5 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
              Multiple payment methods: Card, EFT, Crypto & PayPal
            </li>
          </ul>
          <button onclick="Payments.payDeposit()" class="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-600 text-slate-900 font-black text-lg hover:from-amber-300 hover:to-amber-500 transition-all shadow-xl shadow-amber-500/20">
            ${I18n.t('deposit.payBtn')}
          </button>
        </div>
        <p class="text-center text-xs text-slate-500">By paying the deposit, you agree to the auction terms and conditions.</p>
      </div>
    `;
  }

  function logout() {
    Auth.logout();
    navigate('auth');
  }

  function renderAdminPage() {
    const users = Storage.getAllUsers ? Storage.getAllUsers() : [];
    const allRecords = [];
    users.forEach(u => {
      const recs = Payments.getPaymentRecords(u.id);
      recs.forEach(r => allRecords.push({ ...r, userName: u.name, userEmail: u.email }));
    });

    const totalRevenue = allRecords.reduce((sum, r) => sum + (r.amount || 0), 0);
    const totalTransactions = allRecords.length;

    return `
      <div class="space-y-8">
        <div>
          <h1 class="text-3xl font-extrabold text-white">Admin Dashboard</h1>
          <p class="text-slate-400 mt-1">Manage payments, users, and monitor platform activity</p>
        </div>

        <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div class="bg-white/5 border border-white/10 rounded-2xl p-4">
            <p class="text-xs text-slate-500 uppercase font-bold tracking-wider mb-1">Total Revenue</p>
            <p class="text-2xl font-bold text-emerald-400">R${totalRevenue.toLocaleString()}</p>
          </div>
          <div class="bg-white/5 border border-white/10 rounded-2xl p-4">
            <p class="text-xs text-slate-500 uppercase font-bold tracking-wider mb-1">Transactions</p>
            <p class="text-2xl font-bold text-white">${totalTransactions}</p>
          </div>
          <div class="bg-white/5 border border-white/10 rounded-2xl p-4">
            <p class="text-xs text-slate-500 uppercase font-bold tracking-wider mb-1">Registered Users</p>
            <p class="text-2xl font-bold text-white">${users.length}</p>
          </div>
          <div class="bg-white/5 border border-white/10 rounded-2xl p-4">
            <p class="text-xs text-slate-500 uppercase font-bold tracking-wider mb-1">Active Admins</p>
            <p class="text-2xl font-bold text-white">${users.filter(u => u.role === 'admin').length}</p>
          </div>
        </div>

        <div class="grid md:grid-cols-2 gap-4">
          <div onclick="Payments.showSettings()" class="bg-white/5 border border-white/10 rounded-2xl p-6 cursor-pointer hover:bg-white/10 transition">
            <h3 class="text-xl font-bold text-amber-400 mb-2">Payment Configuration</h3>
            <p class="text-slate-400 text-sm mb-4">Update receiving bank accounts (EFT), Crypto wallets, PayPal, and Paystack keys.</p>
            <span class="text-amber-500 font-semibold text-sm">Open Settings →</span>
          </div>
          <div class="bg-white/5 border border-white/10 rounded-2xl p-6">
            <h3 class="text-xl font-bold text-white mb-2">User & Usage Monitoring</h3>
            <p class="text-slate-400 text-sm mb-4">View all users and platform payment activity.</p>
            <div class="text-xs text-slate-500">Full user management coming soon</div>
          </div>
        </div>

        <div class="rounded-2xl border border-white/10 bg-white/5 p-5">
          <h3 class="font-semibold text-white mb-4">Recent Platform Activity</h3>
          ${allRecords.length === 0 ? `<p class="text-sm text-slate-500 text-center py-4">No transactions yet.</p>` : `
            <div class="space-y-2 max-h-80 overflow-auto">
              ${allRecords.slice(-12).reverse().map(r => `
                <div class="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-white/5 text-sm">
                  <div>
                    <span class="font-medium text-white">${r.userName}</span>
                    <span class="text-slate-400 ml-2">(${r.userEmail})</span>
                  </div>
                  <div class="text-right">
                    <span class="font-semibold">R${r.amount}</span>
                    <span class="text-xs text-slate-500 ml-2">${new Date(r.timestamp).toLocaleDateString()}</span>
                  </div>
                </div>`).join('')}
            </div>`}
        </div>
      </div>
    `;
  }

  return { init, navigate, logout };
})();

document.addEventListener('DOMContentLoaded', () => App.init());
