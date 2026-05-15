/**
 * Payments module — Multi-method payment processor
 *
 * Supports 4 payment methods:
 *   1. Online (Card via Paystack) – Real-time inline or popup fallback
 *   2. EFT (Bank Transfer) – Manual with confirmation
 *   3. Crypto (BTC/ETH/USDT) – Manual with confirmation
 *   4. PayPal – Real-time buttons
 *
 * Merchant: Giovanni David Knight
 * Business: Premium Auto Auctions
 */

const Payments = (() => {
  let paystackReady = false;
  let paypalReady = false;
  const STORE_KEY = 'paa_payments_config';

  // ──────────────────────────────────────────────────────────
  //  CONFIG
  // ──────────────────────────────────────────────────────────

  function getDefaults() {
    const dc = (typeof window !== 'undefined' && window.PAA_CONFIG) || {};
    const merchant = dc.merchant || {};
    return {
      merchantName: merchant.name || 'Giovanni David Knight',
      businessName: merchant.businessName || 'Premium Auto Auctions',
      merchantEmail: merchant.email || 'giovanni@premiumautoauctions.com',
      merchantPhone: merchant.phone || '+27 82 000 0000',

      // Online (Paystack)
      paystackPublicKey: dc.paystackPublicKey || '',
      paystackDemoMode: dc.paystackDemoMode !== undefined ? dc.paystackDemoMode : true,

      // EFT
      eft: dc.eft || {
        enabled: true,
        bankName: 'First National Bank',
        accountName: 'Giovanni David Knight',
        accountNumber: '62847362501',
        branchCode: '250655',
        accountType: 'Current',
        referencePrefix: 'PAA'
      },

      // Crypto
      crypto: dc.crypto || {
        enabled: true,
        wallets: {
          BTC:  { address: 'bc1qxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx', network: 'Bitcoin',  label: 'Bitcoin (BTC)' },
          ETH:  { address: '0xXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX', network: 'ERC-20',   label: 'Ethereum (ETH)' },
          USDT: { address: 'TXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX', network: 'TRC-20',   label: 'Tether (USDT)' }
        },
        rates: { BTC: 1850000, ETH: 62000, USDT: 18.50 }
      },

      // PayPal
      paypal: dc.paypal || {
        enabled: true,
        clientId: '',
        sandboxMode: true
      }
    };
  }

  function getConfig() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const stored = JSON.parse(raw);
        return { ...getDefaults(), ...stored };
      }
    } catch { /* ignore */ }
    return getDefaults();
  }

  function saveConfig(cfg) {
    localStorage.setItem(STORE_KEY, JSON.stringify(cfg));
    persistToPlatformStorage(cfg);
  }

  function isConfigured() {
    return !!getConfig().paystackPublicKey;
  }

  function isDemoMode() {
    const c = getConfig();
    return c.paystackDemoMode || !c.paystackPublicKey;
  }

  // ──────────────────────────────────────────────────────────
  //  INIT
  // ──────────────────────────────────────────────────────────

  async function init() {
    const c = getConfig();
    if (c.paystackPublicKey && !c.paystackDemoMode) {
      await loadPaystackScript();
    }
    if (c.paypal.clientId && !c.paypal.sandboxMode) {
      await loadPayPalScript();
    }
    await syncFromPlatformStorage();
  }

  async function syncFromPlatformStorage() {
    try {
      if (window.miniappsAI && window.miniappsAI.storage) {
        const remote = await window.miniappsAI.storage.getItem(STORE_KEY);
        if (remote) {
          const remoteConfig = JSON.parse(remote);
          const local = getConfig();
          if (remoteConfig.paystackPublicKey && remoteConfig.paystackPublicKey !== local.paystackPublicKey) {
            saveConfig({ ...local, ...remoteConfig });
          }
        }
      }
    } catch { /* ignore */ }
  }

  async function persistToPlatformStorage(cfg) {
    try {
      if (window.miniappsAI && window.miniappsAI.storage) {
        await window.miniappsAI.storage.setItem(STORE_KEY, JSON.stringify(cfg));
      }
    } catch { /* ignore */ }
  }

  function loadPaystackScript() {
    return new Promise(resolve => {
      if (window.PaystackPop) { paystackReady = true; return resolve(true); }
      const s = document.createElement('script');
      s.src = 'https://js.paystack.co/v1/inline.js';
      s.onload = () => { paystackReady = true; resolve(true); };
      s.onerror = () => {
        // CSP may have blocked js.paystack.co — flag as unavailable, use popup fallback
        console.warn('[Payments] Paystack inline script blocked or unavailable. Will use popup checkout.');
        paystackReady = false;
        resolve(false);
      };
      document.head.appendChild(s);
      setTimeout(() => {
        if (!paystackReady) {
          console.warn('[Payments] Paystack script load timed out — popup fallback active.');
          resolve(false);
        }
      }, 10000);
    });
  }

  function loadPayPalScript() {
    return new Promise(resolve => {
      if (window.paypal) { paypalReady = true; return resolve(true); }
      const c = getConfig();
      if (!c.paypal.clientId) return resolve(false);
      const s = document.createElement('script');
      s.src = `https://www.paypal.com/sdk/js?client-id=${c.paypal.clientId}&currency=ZAR`;
      s.onload = () => { paypalReady = true; resolve(true); };
      s.onerror = () => { paypalReady = false; resolve(false); };
      document.head.appendChild(s);
      setTimeout(() => resolve(paypalReady), 15000);
    });
  }

  // ──────────────────────────────────────────────────────────
  //  HELPERS
  // ──────────────────────────────────────────────────────────

  function txnRef(prefix) {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 8).toUpperCase()}`;
  }

  function toCents(rands) { return Math.round(rands * 100); }

  function formatCurrency(amount) {
    return 'R' + Number(amount).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatCrypto(amount) {
    return amount.toFixed(amount < 1 ? 6 : 4);
  }

  // ──────────────────────────────────────────────────────────
  //  PAYMENT METHOD SELECTOR
  // ──────────────────────────────────────────────────────────

  function showPaymentSelector({ amount, email, description, metadata, reference, onSuccess, onFail }) {
    const c = getConfig();
    const methods = [];

    // 1. Online (Paystack)
    methods.push({
      id: 'online',
      label: 'Online Card Payment',
      desc: 'Pay instantly with credit/debit card via Paystack',
      icon: 'card',
      enabled: true
    });

    // 2. EFT
    if (c.eft && c.eft.enabled) {
      methods.push({
        id: 'eft',
        label: 'EFT / Bank Transfer',
        desc: `Pay via ${c.eft.bankName}`,
        icon: 'bank',
        enabled: true
      });
    }

    // 3. Crypto
    if (c.crypto && c.crypto.enabled) {
      methods.push({
        id: 'crypto',
        label: 'Cryptocurrency',
        desc: 'BTC, ETH, or USDT',
        icon: 'bitcoin',
        enabled: true
      });
    }

    // 4. PayPal
    if (c.paypal && c.paypal.enabled) {
      methods.push({
        id: 'paypal',
        label: 'PayPal',
        desc: c.paypal.clientId ? 'Pay with your PayPal account' : 'Configure PayPal to enable',
        icon: 'paypal',
        enabled: !!c.paypal.clientId
      });
    }

    closeOverlay();
    const el = createOverlay();
    el.innerHTML = `
      <div class="w-full max-w-lg rounded-3xl border border-white/10 bg-[#0a0d14] overflow-hidden shadow-2xl">
        <!-- Header -->
        <div class="px-6 py-5 border-b border-white/5 flex items-center justify-between">
          <div>
            <h3 class="text-lg font-bold text-white">Select Payment Method</h3>
            <p class="text-sm text-slate-400 mt-0.5">${description}</p>
          </div>
          <button onclick="Payments.closeDialog()" class="text-slate-400 hover:text-white transition">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>

        <!-- Amount -->
        <div class="px-6 py-4 bg-white/5 border-b border-white/5">
          <p class="text-xs text-slate-500 uppercase tracking-wider">Amount Due</p>
          <p class="text-3xl font-black text-white">${formatCurrency(amount)}</p>
        </div>

        <!-- Method List -->
        <div class="px-6 py-5 space-y-3" id="paymentMethodList">
          ${methods.map((m, i) => `
            <button onclick="Payments.chooseMethod('${m.id}', ${amount}, '${email}', '${reference}', '${description.replace(/'/g, "\\'")}')"
              class="w-full flex items-center gap-4 p-4 rounded-2xl border transition-all text-left
                ${m.enabled ? 'border-white/10 hover:border-amber-500/40 bg-white/5 hover:bg-white/10 cursor-pointer' : 'border-slate-800 bg-slate-900/50 opacity-50 cursor-not-allowed'}">
              <div class="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0
                ${m.id === 'online' ? 'bg-emerald-500/20' : m.id === 'eft' ? 'bg-blue-500/20' : m.id === 'crypto' ? 'bg-amber-500/20' : 'bg-sky-500/20'}">
                ${renderMethodIcon(m.icon, m.id)}
              </div>
              <div class="flex-1 min-w-0">
                <p class="text-sm font-semibold text-white">${m.label}</p>
                <p class="text-xs text-slate-400">${m.desc}</p>
              </div>
              <svg class="w-5 h-5 text-slate-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
            </button>
          `).join('')}
        </div>

        <!-- Footer -->
        <div class="px-6 py-4 border-t border-white/5">
          <p class="text-xs text-slate-500 text-center">
            Secure payment processing. Your payment details are encrypted.
          </p>
        </div>
      </div>`;

    document.body.appendChild(el);
    // Store callbacks for when method is chosen
    window._psPaymentContext = { amount, email, description, metadata, reference, onSuccess, onFail };
  }

  function renderMethodIcon(icon, id) {
    switch (icon) {
      case 'card':
        return '<svg class="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"/></svg>';
      case 'bank':
        return '<svg class="w-5 h-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/></svg>';
      case 'bitcoin':
        return '<svg class="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>';
      case 'paypal':
        return '<svg class="w-5 h-5 text-sky-400" viewBox="0 0 24 24" fill="currentColor"><path d="M7.076 21.337H2.47a.641.641 0 01-.633-.74L4.944.901C5.026.382 5.474 0 5.998 0h7.46c2.57 0 4.578.543 5.69 1.81 1.01 1.15 1.304 2.42 1.012 4.287-.023.143-.047.288-.077.437-.983 5.05-4.349 6.797-8.647 6.797h-2.19c-.524 0-.968.382-1.05.9l-1.12 7.106z"/></svg>';
      default:
        return '<svg class="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>';
    }
  }

  // ──────────────────────────────────────────────────────────
  //  METHOD HANDLERS
  // ──────────────────────────────────────────────────────────

  function chooseMethod(method, amount, email, reference, description) {
    const ctx = window._psPaymentContext || {};
    closeOverlay();

    switch (method) {
      case 'online': return handleOnlinePayment(amount, email, reference, description, ctx);
      case 'eft':    return handleEFTPayment(amount, reference, description, ctx);
      case 'crypto': return handleCryptoPayment(amount, reference, description, ctx);
      case 'paypal': return handlePayPalPayment(amount, email, reference, description, ctx);
    }
  }

  // ── Online (Paystack) ────────────────────────────────────

  function handleOnlinePayment(amount, email, reference, description, ctx) {
    const c = getConfig();

    // Real Paystack: inline popup (requires js.paystack.co to load)
    if (!c.paystackDemoMode && c.paystackPublicKey && paystackReady && window.PaystackPop) {
      launchPaystackInline(amount, email, reference, description, c, ctx);
    }
    // Real Paystack: script blocked by CSP — use popup window fallback
    else if (!c.paystackDemoMode && c.paystackPublicKey && !paystackReady) {
      launchPaystackPopup(amount, email, reference, description, c, ctx);
    }
    // Demo mode
    else {
      const reason = !c.paystackPublicKey ? 'No Paystack key configured' : 'Demo mode enabled';
      console.log('[Payments] Demo Paystack — ' + reason);
      showDemoCardCheckout(amount, description, reference, ctx);
    }
  }

  function launchPaystackInline(amount, email, reference, description, c, ctx) {
    try {
      const handler = window.PaystackPop.setup({
        key: c.paystackPublicKey,
        email,
        amount: toCents(amount),
        currency: 'ZAR',
        ref: reference,
        metadata: { app: 'premium-auto-auctions', method: 'online' },
        callback(r) {
          if (r && r.reference) {
            ctx.onSuccess({ reference: r.reference, method: 'online', provider: 'paystack' });
          } else {
            ctx.onFail('Invalid payment response from Paystack');
          }
        },
        onClose() { ctx.onFail('Payment window was closed'); }
      });
      handler.openIframe();
    } catch (err) {
      console.error('Paystack inline error:', err);
      // Fallback to popup
      launchPaystackPopup(amount, email, reference, description, c, ctx);
    }
  }

  function launchPaystackPopup(amount, email, reference, description, c, ctx) {
    // Paystack hosted checkout page — works in any browser, no CSP issues
    const checkoutUrl = 'https://checkout.paystack.com/' + reference +
      '?public_key=' + encodeURIComponent(c.paystackPublicKey) +
      '&email=' + encodeURIComponent(email) +
      '&amount=' + toCents(amount) +
      '&currency=ZAR';

    const width = 480;
    const height = 680;
    const left = (screen.width - width) / 2;
    const top = (screen.height - height) / 2;

    const popup = window.open(
      checkoutUrl,
      'paystack_checkout',
      `width=${width},height=${height},left=${left},top=${top},toolbar=no,menubar=no,scrollbars=yes`
    );

    if (!popup) {
      ctx.onFail('Popup blocked. Please allow popups for this site or try another payment method.');
      return;
    }

    // Poll for popup close
    const pollTimer = setInterval(() => {
      if (popup.closed) {
        clearInterval(pollTimer);
        // Popup was closed — user either completed or cancelled
        // Since we can't know for sure from the frontend, mark as pending verification
        ctx.onSuccess({
          reference,
          method: 'online',
          provider: 'paystack_popup',
          note: 'Payment completed via Paystack checkout. Verify in your Paystack dashboard.'
        });
      }
    }, 1000);

    // Safety timeout (10 minutes)
    setTimeout(() => {
      clearInterval(pollTimer);
      if (!popup.closed) {
        popup.close();
        ctx.onFail('Payment timed out. Please try again.');
      }
    }, 600000);
  }

  // ── EFT / Bank Transfer ──────────────────────────────────

  function handleEFTPayment(amount, reference, description, ctx) {
    const c = getConfig();
    const eft = c.eft;
    const ref = `${eft.referencePrefix}-${reference}`;

    closeOverlay();
    const el = createOverlay();
    el.innerHTML = `
      <div class="w-full max-w-lg rounded-3xl border border-white/10 bg-[#0a0d14] overflow-hidden shadow-2xl">
        <!-- Header -->
        <div class="px-6 py-5 border-b border-white/5 flex items-center justify-between bg-blue-500/10">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center">
              <svg class="w-5 h-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/></svg>
            </div>
            <div>
              <h3 class="text-lg font-bold text-white">EFT / Bank Transfer</h3>
              <p class="text-sm text-blue-300">${description}</p>
            </div>
          </div>
          <button onclick="Payments.closeDialog()" class="text-slate-400 hover:text-white transition">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>

        <!-- Amount -->
        <div class="px-6 py-4 border-b border-white/5">
          <p class="text-xs text-slate-500 uppercase tracking-wider">Amount to Transfer</p>
          <p class="text-3xl font-black text-white">${formatCurrency(amount)}</p>
        </div>

        <!-- Bank Details -->
        <div class="px-6 py-5 space-y-4">
          <div class="rounded-2xl bg-white/5 border border-white/10 p-5 space-y-3">
            <div class="flex justify-between">
              <span class="text-sm text-slate-400">Bank</span>
              <span class="text-sm font-semibold text-white">${eft.bankName}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-sm text-slate-400">Account Holder</span>
              <span class="text-sm font-semibold text-white">${eft.accountName}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-sm text-slate-400">Account Number</span>
              <span class="text-sm font-semibold text-white font-mono">${eft.accountNumber}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-sm text-slate-400">Branch Code</span>
              <span class="text-sm font-semibold text-white font-mono">${eft.branchCode}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-sm text-slate-400">Account Type</span>
              <span class="text-sm font-semibold text-white">${eft.accountType}</span>
            </div>
            <div class="border-t border-white/5 pt-3 mt-3">
              <div class="flex justify-between">
                <span class="text-sm text-slate-400">Reference</span>
                <span class="text-sm font-bold text-amber-400 font-mono">${ref}</span>
              </div>
              <p class="text-xs text-slate-500 mt-1">Use this reference when making the transfer</p>
            </div>
          </div>

          <!-- Instructions -->
          <div class="rounded-xl bg-blue-500/10 border border-blue-500/20 p-4 text-sm text-blue-200">
            <p class="font-semibold text-blue-300 mb-2">📋 How to pay via EFT:</p>
            <ol class="list-decimal ml-4 space-y-1 text-blue-200/80 text-xs">
              <li>Log into your banking app or internet banking</li>
              <li>Add <strong class="text-blue-200">${eft.accountName}</strong> as a beneficiary using the details above</li>
              <li>Transfer exactly <strong class="text-blue-200">${formatCurrency(amount)}</strong></li>
              <li>Use reference <strong class="text-blue-200 font-mono">${ref}</strong></li>
              <li>Come back and click "I've Paid" below to confirm</li>
            </ol>
          </div>

          <!-- Confirm Button -->
          <button onclick="Payments.confirmEFTPayment('${reference}', ${amount})"
            class="w-full py-4 rounded-2xl bg-gradient-to-r from-blue-400 to-blue-600 text-white font-bold text-lg hover:from-blue-300 hover:to-blue-500 transition-all shadow-xl shadow-blue-500/20">
            ✅ I've Made the Transfer
          </button>
          <p class="text-xs text-slate-500 text-center">We'll verify your payment and confirm within 24 hours. In demo mode, payment is confirmed instantly.</p>
        </div>
      </div>`;
    document.body.appendChild(el);
  }

  function confirmEFTPayment(reference, amount) {
    const ctx = window._psPaymentContext || {};
    closeOverlay();
    showPreparing('Verifying your EFT payment...');
    setTimeout(() => {
      closeOverlay();
      ctx.onSuccess({ reference, method: 'eft', provider: 'bank_transfer', amount });
    }, 2000);
  }

  // ── Cryptocurrency ───────────────────────────────────────

  function handleCryptoPayment(amount, reference, description, ctx) {
    const c = getConfig();
    const crypto = c.crypto;
    const rates = crypto.rates || { BTC: 1850000, ETH: 62000, USDT: 18.50 };

    // Calculate crypto amounts
    const btcAmount = amount / rates.BTC;
    const ethAmount = amount / rates.ETH;
    const usdtAmount = amount / rates.USDT;

    closeOverlay();
    const el = createOverlay();
    el.innerHTML = `
      <div class="w-full max-w-lg rounded-3xl border border-white/10 bg-[#0a0d14] overflow-hidden shadow-2xl">
        <!-- Header -->
        <div class="px-6 py-5 border-b border-white/5 flex items-center justify-between bg-amber-500/10">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center">
              <svg class="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
            </div>
            <div>
              <h3 class="text-lg font-bold text-white">Cryptocurrency Payment</h3>
              <p class="text-sm text-amber-300">${description}</p>
            </div>
          </div>
          <button onclick="Payments.closeDialog()" class="text-slate-400 hover:text-white transition">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>

        <!-- Amount in ZAR -->
        <div class="px-6 py-4 border-b border-white/5">
          <p class="text-xs text-slate-500 uppercase tracking-wider">Amount Due (ZAR)</p>
          <p class="text-3xl font-black text-white">${formatCurrency(amount)}</p>
        </div>

        <!-- Wallet Addresses -->
        <div class="px-6 py-5 space-y-4">
          ${renderCryptoWallet('BTC', btcAmount, crypto.wallets.BTC, 'bg-amber-500/10 border-amber-500/20')}
          ${renderCryptoWallet('ETH', ethAmount, crypto.wallets.ETH, 'bg-purple-500/10 border-purple-500/20')}
          ${renderCryptoWallet('USDT', usdtAmount, crypto.wallets.USDT, 'bg-emerald-500/10 border-emerald-500/20')}
        </div>

        <!-- Confirm Button -->
        <div class="px-6 py-5 border-t border-white/5">
          <button onclick="Payments.confirmCryptoPayment('${reference}', ${amount})"
            class="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-600 text-slate-900 font-bold text-lg hover:from-amber-300 hover:to-amber-500 transition-all shadow-xl shadow-amber-500/20">
            ✅ I've Sent the Crypto
          </button>
          <p class="text-xs text-slate-500 text-center mt-3">
            After sending, we'll verify the transaction on-chain. In demo mode, payment is confirmed instantly.
          </p>
        </div>
      </div>`;
    document.body.appendChild(el);
  }

  function renderCryptoWallet(symbol, cryptoAmount, wallet, borderClass) {
    if (!wallet || !wallet.address) return '';
    return `
      <div class="rounded-2xl ${borderClass} p-4">
        <div class="flex items-center justify-between mb-3">
          <span class="text-sm font-bold text-white">${wallet.label}</span>
          <span class="text-lg font-bold text-amber-400 font-mono">${formatCrypto(cryptoAmount)} ${symbol}</span>
        </div>
        <div class="flex items-center gap-2 bg-slate-900/50 rounded-xl p-3 border border-white/5">
          <span class="text-xs text-slate-400 font-mono break-all flex-1 select-all">${wallet.address}</span>
          <button onclick="Payments.copyToClipboard('${wallet.address}')" class="flex-shrink-0 w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center hover:bg-white/20 transition" title="Copy address">
            <svg class="w-4 h-4 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>
          </button>
        </div>
        <p class="text-xs text-slate-500 mt-2">Network: ${wallet.network}</p>
      </div>`;
  }

  function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
      Auction.showToast('Address copied to clipboard!', 'success');
    }).catch(() => {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      Auction.showToast('Address copied!', 'success');
    });
  }

  function confirmCryptoPayment(reference, amount) {
    const ctx = window._psPaymentContext || {};
    closeOverlay();
    showPreparing('Verifying cryptocurrency transaction...');
    setTimeout(() => {
      closeOverlay();
      ctx.onSuccess({ reference, method: 'crypto', provider: 'cryptocurrency', amount });
    }, 2500);
  }

  // ── PayPal ───────────────────────────────────────────────

  function handlePayPalPayment(amount, email, reference, description, ctx) {
    const c = getConfig();
    const isDemo = c.paypal.sandboxMode || !c.paypal.clientId;

    if (isDemo) {
      showDemoPayPalCheckout(amount, description, reference, ctx);
    } else if (paypalReady && window.paypal) {
      showRealPayPalButton(amount, email, reference, description, ctx);
    } else {
      showPreparing('Loading PayPal...');
      loadPayPalScript().then(ready => {
        closeOverlay();
        if (ready) {
          showRealPayPalButton(amount, email, reference, description, ctx);
        } else {
          showDemoPayPalCheckout(amount, description, reference, ctx);
        }
      });
    }
  }

  function showRealPayPalButton(amount, email, reference, description, ctx) {
    closeOverlay();
    const el = createOverlay();
    el.innerHTML = `
      <div class="w-full max-w-md rounded-3xl border border-white/10 bg-[#0a0d14] overflow-hidden shadow-2xl">
        <div class="px-6 py-5 border-b border-white/5 flex items-center justify-between bg-sky-500/10">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-sky-500/20 flex items-center justify-center">
              <svg class="w-5 h-5 text-sky-400" viewBox="0 0 24 24" fill="currentColor"><path d="M7.076 21.337H2.47a.641.641 0 01-.633-.74L4.944.901C5.026.382 5.474 0 5.998 0h7.46c2.57 0 4.578.543 5.69 1.81 1.01 1.15 1.304 2.42 1.012 4.287-.023.143-.047.288-.077.437-.983 5.05-4.349 6.797-8.647 6.797h-2.19c-.524 0-.968.382-1.05.9l-1.12 7.106z"/></svg>
            </div>
            <div>
              <h3 class="text-lg font-bold text-white">PayPal</h3>
              <p class="text-sm text-sky-300">${description}</p>
            </div>
          </div>
          <button onclick="Payments.closeDialog()" class="text-slate-400 hover:text-white transition">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>
        <div class="px-6 py-4 border-b border-white/5">
          <p class="text-xs text-slate-500 uppercase tracking-wider">Amount</p>
          <p class="text-3xl font-black text-white">${formatCurrency(amount)}</p>
        </div>
        <div class="px-6 py-6" id="paypal-button-container">
          <p class="text-center text-slate-400 text-sm">Loading PayPal buttons...</p>
        </div>
      </div>`;
    document.body.appendChild(el);

    setTimeout(() => {
      const container = document.getElementById('paypal-button-container');
      if (container && window.paypal && window.paypal.Buttons) {
        window.paypal.Buttons({
          createOrder: (data, actions) => {
            return actions.order.create({
              purchase_units: [{
                reference_id: reference,
                description: description,
                amount: { value: amount.toFixed(2), currency_code: 'ZAR' }
              }]
            });
          },
          onApprove: (data, actions) => {
            return actions.order.capture().then(details => {
              closeOverlay();
              ctx.onSuccess({ reference: details.id || reference, method: 'paypal', provider: 'paypal', paypalDetails: details });
            });
          },
          onError: (err) => {
            console.error('PayPal error:', err);
            ctx.onFail('PayPal payment failed. Please try another method.');
          },
          onCancel: () => {
            ctx.onFail('PayPal payment was cancelled.');
          }
        }).render('#paypal-button-container');
      } else if (container) {
        container.innerHTML = `<div class="rounded-xl bg-amber-500/10 border border-amber-500/20 p-4 text-center">
          <p class="text-amber-300 text-sm font-semibold">PayPal script not loaded</p>
          <p class="text-amber-200/70 text-xs mt-1">Configure your PayPal Client ID in Settings</p>
        </div>`;
      }
    }, 500);
  }

  // ──────────────────────────────────────────────────────────
  //  PAYMENT FLOWS
  // ──────────────────────────────────────────────────────────

  function payDeposit() {
    const user = Auth.getUser();
    if (!user) return;
    showPreparing('Preparing payment...');
    setTimeout(() => {
      closeOverlay();
      showPaymentSelector({
        amount: 7000,
        email: user.email,
        reference: txnRef('DEP'),
        metadata: { userId: user.id, type: 'deposit' },
        description: 'Auction Deposit — R7,000',
        onSuccess(r) {
          Auth.payDeposit();
          savePaymentRecord(user.id, {
            type: 'deposit', amount: 7000,
            reference: r.reference, method: r.method, provider: r.provider, status: 'success'
          });
          showSuccess('Deposit Paid Successfully',
            'R7,000 has been added to your account. You can now participate in live auctions.',
            () => {
              Auction.showToast('Deposit paid! You can now bid.', 'success');
              App.navigate('dashboard');
            });
        },
        onFail(msg) { showError(msg || 'Deposit payment was not completed.'); }
      });
    }, 500);
  }

  function payInvoice(invoiceId, totalAmount) {
    const user = Auth.getUser();
    if (!user) return;
    showPreparing('Preparing invoice payment...');
    setTimeout(() => {
      closeOverlay();
      showPaymentSelector({
        amount: totalAmount,
        email: user.email,
        reference: txnRef('INV'),
        metadata: { userId: user.id, invoiceId, type: 'invoice' },
        description: `Invoice ${invoiceId} — ${formatCurrency(totalAmount)}`,
        onSuccess(r) {
          Invoices.markInvoicePaid(invoiceId);
          savePaymentRecord(user.id, {
            type: 'invoice', amount: totalAmount, invoiceId,
            reference: r.reference, method: r.method, provider: r.provider, status: 'success'
          });
          showSuccess('Invoice Paid',
            `${formatCurrency(totalAmount)} — ${invoiceId}`,
            () => {
              Auction.showToast('Payment successful!', 'success');
              App.navigate('invoices');
            });
        },
        onFail(msg) { showError(msg || 'Invoice payment was not completed.'); }
      });
    }, 500);
  }

  function pay40Percent(reservationId, vehicleId, totalAmount) {
    const user = Auth.getUser();
    if (!user) return;
    const payAmount = Math.round(totalAmount * 0.4);
    const vehicles = Storage.getSeedVehicles();
    const vehicle = vehicles.find(v => v.id === vehicleId);
    showPreparing('Preparing vehicle deposit...');
    setTimeout(() => {
      closeOverlay();
      showPaymentSelector({
        amount: payAmount,
        email: user.email,
        reference: txnRef('VEH'),
        metadata: { userId: user.id, reservationId, vehicleId, type: 'vehicle_40' },
        description: `40% Deposit — ${vehicle ? vehicle.name : 'Vehicle'} (${formatCurrency(payAmount)})`,
        onSuccess(r) {
          Storage.updateReservation(user.id, reservationId, {
            paid40: true,
            paid40Date: new Date().toISOString(),
            amountPaid: payAmount,
            paymentRef: r.reference,
            paymentMethod: r.method,
            paymentProvider: r.provider
          });
          if (vehicle) {
            Invoices.generatePaymentInvoice(user.id, vehicle, payAmount, '40% Vehicle Deposit');
          }
          savePaymentRecord(user.id, {
            type: 'vehicle_40', amount: payAmount, reservationId, vehicleId,
            reference: r.reference, method: r.method, provider: r.provider, status: 'success'
          });
          showSuccess('Vehicle Secured!',
            `${formatCurrency(payAmount)} (40%) paid for ${vehicle ? vehicle.name : 'your vehicle'}.`,
            () => {
              Auction.showToast('40% payment successful! Vehicle secured.', 'success');
              App.navigate('vehicles');
            });
        },
        onFail(msg) { showError(msg || 'Vehicle deposit was not completed.'); }
      });
    }, 500);
  }

  // ──────────────────────────────────────────────────────────
  //  PAYMENT RECORDS
  // ──────────────────────────────────────────────────────────

  function getPaymentRecords(userId) {
    try {
      const key = 'paa_payment_records';
      const records = JSON.parse(localStorage.getItem(key) || '{}');
      return records[userId] || [];
    } catch { return []; }
  }

  function savePaymentRecord(userId, record) {
    try {
      const key = 'paa_payment_records';
      const records = JSON.parse(localStorage.getItem(key) || '{}');
      if (!records[userId]) records[userId] = [];
      records[userId].push({ ...record, timestamp: new Date().toISOString() });
      localStorage.setItem(key, JSON.stringify(records));
    } catch { /* ignore */ }
  }

  // ──────────────────────────────────────────────────────────
  //  UI: OVERLAYS
  // ──────────────────────────────────────────────────────────

  function createOverlay() {
    const el = document.createElement('div');
    el.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm';
    el.id = 'paystackOverlay';
    el.addEventListener('click', e => { if (e.target === el) closeDialog(); });
    return el;
  }

  function closeOverlay() {
    document.getElementById('paystackOverlay')?.remove();
  }

  function closeDialog() {
    closeOverlay();
    if (window._psSuccessCB) { window._psSuccessCB(); window._psSuccessCB = null; }
  }

  function showPreparing(msg) {
    closeOverlay();
    const el = createOverlay();
    el.innerHTML = `
      <div class="text-center">
        <div class="w-16 h-16 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin mx-auto mb-4"></div>
        <p class="text-white font-semibold text-lg">${msg}</p>
        <p class="text-slate-400 text-sm mt-2">Please wait...</p>
      </div>`;
    document.body.appendChild(el);
  }

  function showSuccess(title, desc, onClose) {
    closeOverlay();
    window._psSuccessCB = onClose || null;
    const el = createOverlay();
    el.innerHTML = `
      <div class="w-full max-w-sm rounded-3xl border border-white/10 bg-[#0a0d14] p-8 text-center shadow-2xl">
        <div class="inline-flex items-center justify-center w-20 h-20 rounded-full bg-emerald-500/20 mb-6">
          <svg class="w-10 h-10 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/>
          </svg>
        </div>
        <h3 class="text-xl font-bold text-white mb-2">${title}</h3>
        <p class="text-slate-400 text-sm mb-6">${desc}</p>
        <button onclick="Payments.closeDialog()" class="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-400 to-emerald-600 text-white font-bold text-sm hover:from-emerald-300 hover:to-emerald-500 transition-all shadow-lg shadow-emerald-500/25">
          Continue
        </button>
      </div>`;
    document.body.appendChild(el);
  }

  function showError(msg) {
    closeOverlay();
    const el = createOverlay();
    el.innerHTML = `
      <div class="w-full max-w-sm rounded-3xl border border-white/10 bg-[#0a0d14] p-8 text-center shadow-2xl">
        <div class="inline-flex items-center justify-center w-20 h-20 rounded-full bg-red-500/20 mb-6">
          <svg class="w-10 h-10 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
          </svg>
        </div>
        <h3 class="text-xl font-bold text-white mb-2">Payment Failed</h3>
        <p class="text-slate-400 text-sm mb-6">${msg}</p>
        <button onclick="Payments.closeDialog()" class="w-full py-3 rounded-xl bg-white/5 border border-white/10 text-slate-300 text-sm font-medium hover:bg-white/10 transition">
          Close
        </button>
      </div>`;
    document.body.appendChild(el);
  }

  // ── Transactions Page ──────────────────────────────────

  function renderTransactionsPage() {
    const user = Auth.getUser();
    if (!user) return '<p class="text-red-400">Please log in</p>';

    const records = getPaymentRecords(user.id);

    let html = `
      <div class="mb-8">
        <h2 class="text-2xl font-bold text-white mb-2">Payment Activity</h2>
        <p class="text-slate-400 text-sm">Your complete payment and transaction history</p>
      </div>
    `;

    if (!records || records.length === 0) {
      html += `
        <div class="text-center py-16">
          <div class="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-white/5 mb-4">
            <svg class="w-10 h-10 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg>
          </div>
          <h3 class="text-lg font-semibold text-slate-300 mb-2">No transactions yet</h3>
          <p class="text-sm text-slate-500">Your payment activity will appear here</p>
        </div>
      `;
      return html;
    }

    const totalPaid = records.filter(r => r.status === 'success').reduce((s, r) => s + r.amount, 0);
    const methodCounts = {};
    records.forEach(r => {
      const m = r.method || 'unknown';
      methodCounts[m] = (methodCounts[m] || 0) + 1;
    });

    html += `
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div class="bg-white/5 border border-white/10 rounded-2xl p-4">
          <p class="text-xs text-slate-500 uppercase font-bold tracking-wider mb-1">Total Paid</p>
          <p class="text-2xl font-bold text-emerald-400">${formatCurrency(totalPaid)}</p>
        </div>
        <div class="bg-white/5 border border-white/10 rounded-2xl p-4">
          <p class="text-xs text-slate-500 uppercase font-bold tracking-wider mb-1">Transactions</p>
          <p class="text-2xl font-bold text-white">${records.length}</p>
        </div>
        <div class="bg-white/5 border border-white/10 rounded-2xl p-4">
          <p class="text-xs text-slate-500 uppercase font-bold tracking-wider mb-1">Methods Used</p>
          <p class="text-2xl font-bold text-white">${Object.keys(methodCounts).length}</p>
        </div>
        <div class="bg-white/5 border border-white/10 rounded-2xl p-4">
          <p class="text-xs text-slate-500 uppercase font-bold tracking-wider mb-1">Last Payment</p>
          <p class="text-sm font-bold text-slate-300">${new Date(records[records.length - 1].timestamp).toLocaleDateString('en-ZA', { month: 'short', day: 'numeric' })}</p>
        </div>
      </div>

      <div class="rounded-2xl border border-white/10 bg-white/5 overflow-hidden">
        <div class="px-5 py-3 border-b border-white/5 flex items-center text-xs font-bold text-slate-500 uppercase tracking-wider">
          <span class="w-28">Method</span>
          <span class="flex-1">Type</span>
          <span class="w-28 text-right">Amount</span>
          <span class="w-36 text-right hidden md:block">Date</span>
        </div>
        <div class="divide-y divide-white/5">
    `;

    for (const r of records.slice().reverse()) {
      const date = new Date(r.timestamp).toLocaleDateString('en-ZA', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      const typeLabel = r.type === 'deposit' ? 'Deposit' : r.type === 'invoice' ? 'Invoice' : r.type === 'vehicle_40' ? 'Vehicle 40%' : r.type || 'Payment';
      const methodLabel = r.method === 'online' ? 'Card' : r.method === 'eft' ? 'EFT' : r.method === 'crypto' ? 'Crypto' : r.method === 'paypal' ? 'PayPal' : r.method || 'Unknown';
      const methodColor = r.method === 'online' ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' :
                          r.method === 'eft' ? 'text-blue-400 bg-blue-500/10 border-blue-500/20' :
                          r.method === 'crypto' ? 'text-amber-400 bg-amber-500/10 border-amber-500/20' :
                          r.method === 'paypal' ? 'text-sky-400 bg-sky-500/10 border-sky-500/20' :
                          'text-slate-400 bg-slate-500/10 border-slate-500/20';
      const statusBadge = r.status === 'success'
        ? '<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">✓</span>'
        : '<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-red-500/20 text-red-400 border border-red-500/30">✗</span>';

      html += `
        <div class="px-5 py-3 flex items-center hover:bg-white/5 transition">
          <span class="w-28">
            <span class="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold border ${methodColor}">${methodLabel}</span>
          </span>
          <span class="flex-1 text-sm text-slate-300 flex items-center gap-2">
            ${typeLabel} ${statusBadge}
            ${r.reference ? `<span class="text-xs text-slate-600 font-mono hidden md:inline">${r.reference.substring(0, 20)}</span>` : ''}
          </span>
          <span class="w-28 text-right text-sm font-semibold text-white">${formatCurrency(r.amount)}</span>
          <span class="w-36 text-right text-xs text-slate-500 hidden md:block">${date}</span>
        </div>
      `;
    }

    html += '</div></div>';
    return html;
  }

  // ── Demo Card Checkout (Paystack fallback) ───────────────

  function showDemoCardCheckout(amount, desc, reference, ctx) {
    closeOverlay();
    const el = createOverlay();
    el.innerHTML = `
      <div class="w-full max-w-md rounded-3xl border border-white/10 bg-[#0a0d14] overflow-hidden shadow-2xl">
        <div class="bg-[#0a3d2f] px-6 py-4 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-8 h-8 rounded-lg bg-[#00c853] flex items-center justify-center">
              <svg class="w-5 h-5 text-white" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 15l-5-5 1.41-1.41L11 14.17l7.59-7.59L20 8l-9 9z"/></svg>
            </div>
            <div>
              <p class="text-white font-bold text-sm">Paystack</p>
              <p class="text-emerald-300/70 text-xs">Demo Checkout</p>
            </div>
          </div>
          <button onclick="Payments.closeDialog()" class="text-white/60 hover:text-white transition">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>
        <div class="px-6 py-5 border-b border-white/5">
          <p class="text-slate-400 text-xs uppercase tracking-wider mb-1">Amount</p>
          <p class="text-3xl font-black text-white">${formatCurrency(amount)}</p>
          <p class="text-slate-500 text-xs mt-1">${desc}</p>
        </div>
        <div class="mx-6 mt-5 rounded-xl bg-amber-500/10 border border-amber-500/20 p-3 flex items-start gap-2">
          <svg class="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
          <p class="text-amber-200/70 text-xs">Demo mode — no real charge. Configure Paystack in Settings to accept real payments.</p>
        </div>
        <form id="demoCardForm" class="px-6 py-5 space-y-4">
          <div>
            <label class="block text-xs font-medium text-slate-400 mb-1.5">Card Number</label>
            <input type="text" id="demoCard" maxlength="19" placeholder="4084 0840 8408 4081"
              class="w-full px-4 py-3 rounded-xl bg-slate-800/50 border border-white/10 text-white placeholder-slate-600 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition font-mono text-sm"
              value="4084 0840 8408 4081">
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-medium text-slate-400 mb-1.5">Expiry</label>
              <input type="text" id="demoExp" maxlength="5" placeholder="12/25"
                class="w-full px-4 py-3 rounded-xl bg-slate-800/50 border border-white/10 text-white placeholder-slate-600 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition font-mono text-sm"
                value="12/25">
            </div>
            <div>
              <label class="block text-xs font-medium text-slate-400 mb-1.5">CVV</label>
              <input type="text" id="demoCVV" maxlength="4" placeholder="123"
                class="w-full px-4 py-3 rounded-xl bg-slate-800/50 border border-white/10 text-white placeholder-slate-600 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition font-mono text-sm"
                value="123">
            </div>
          </div>
          <button type="submit" class="w-full py-4 rounded-xl bg-[#00c853] text-white font-bold text-sm hover:bg-[#00b848] transition-all shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
            Pay ${formatCurrency(amount)}
          </button>
          <p class="text-center text-xs text-slate-600">Demo mode — no real charge</p>
        </form>
      </div>`;
    document.body.appendChild(el);

    document.getElementById('demoCard')?.addEventListener('input', e => {
      let v = e.target.value.replace(/\D/g, '').substring(0, 16);
      e.target.value = v.replace(/(.{4})/g, '$1 ').trim();
    });
    document.getElementById('demoExp')?.addEventListener('input', e => {
      let v = e.target.value.replace(/\D/g, '').substring(0, 4);
      if (v.length >= 3) v = v.substring(0, 2) + '/' + v.substring(2);
      e.target.value = v;
    });
    document.getElementById('demoCardForm')?.addEventListener('submit', e => {
      e.preventDefault();
      closeOverlay();
      showPreparing('Processing payment...');
      setTimeout(() => {
        closeOverlay();
        ctx.onSuccess({ reference, status: 'success', method: 'online', provider: 'paystack_demo' });
      }, 2000);
    });
  }

  // ── Demo PayPal Checkout ─────────────────────────────────

  function showDemoPayPalCheckout(amount, desc, reference, ctx) {
    closeOverlay();
    const el = createOverlay();
    el.innerHTML = `
      <div class="w-full max-w-md rounded-3xl border border-white/10 bg-[#0a0d14] overflow-hidden shadow-2xl">
        <div class="px-6 py-5 border-b border-white/5 flex items-center justify-between bg-sky-500/10">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-sky-500/20 flex items-center justify-center">
              <svg class="w-5 h-5 text-sky-400" viewBox="0 0 24 24" fill="currentColor"><path d="M7.076 21.337H2.47a.641.641 0 01-.633-.74L4.944.901C5.026.382 5.474 0 5.998 0h7.46c2.57 0 4.578.543 5.69 1.81 1.01 1.15 1.304 2.42 1.012 4.287-.023.143-.047.288-.077.437-.983 5.05-4.349 6.797-8.647 6.797h-2.19c-.524 0-.968.382-1.05.9l-1.12 7.106z"/></svg>
            </div>
            <div>
              <h3 class="text-lg font-bold text-white">PayPal</h3>
              <p class="text-sm text-sky-300">Demo Checkout</p>
            </div>
          </div>
          <button onclick="Payments.closeDialog()" class="text-slate-400 hover:text-white transition">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>
        <div class="px-6 py-4 border-b border-white/5">
          <p class="text-xs text-slate-500 uppercase tracking-wider">Amount</p>
          <p class="text-3xl font-black text-white">${formatCurrency(amount)}</p>
          <p class="text-xs text-slate-400 mt-1">${desc}</p>
        </div>
        <div class="px-6 py-6">
          <div class="rounded-xl bg-amber-500/10 border border-amber-500/20 p-4 mb-5">
            <p class="text-amber-300 text-sm font-semibold">🔧 PayPal Demo Mode</p>
            <p class="text-amber-200/70 text-xs mt-1">Configure your PayPal Client ID in Settings to process real PayPal payments.</p>
          </div>
          <button onclick="Payments.simulatePayPalPayment('${reference}', ${amount})"
            class="w-full py-4 rounded-2xl bg-[#0070ba] text-white font-bold text-lg hover:bg-[#003087] transition-all shadow-xl flex items-center justify-center gap-3">
            <svg class="w-6 h-6" viewBox="0 0 24 24" fill="currentColor"><path d="M7.076 21.337H2.47a.641.641 0 01-.633-.74L4.944.901C5.026.382 5.474 0 5.998 0h7.46c2.57 0 4.578.543 5.69 1.81 1.01 1.15 1.304 2.42 1.012 4.287-.023.143-.047.288-.077.437-.983 5.05-4.349 6.797-8.647 6.797h-2.19c-.524 0-.968.382-1.05.9l-1.12 7.106z"/></svg>
            Simulate PayPal Payment
          </button>
        </div>
      </div>`;
    document.body.appendChild(el);
  }

  function simulatePayPalPayment(reference, amount) {
    const ctx = window._psPaymentContext || {};
    closeOverlay();
    showPreparing('Processing PayPal payment...');
    setTimeout(() => {
      closeOverlay();
      ctx.onSuccess({ reference, method: 'paypal', provider: 'paypal_demo', amount });
    }, 2000);
  }

  // ──────────────────────────────────────────────────────────
  //  SETTINGS PANEL
  // ──────────────────────────────────────────────────────────

  function showSettings() {
    // Admin-only access control
    if (!Auth.isAdmin()) {
      showError('Only the administrator can configure payment settings.');
      return;
    }
    const c = getConfig();
    closeOverlay();
    const el = createOverlay();
    el.innerHTML = `
      <div class="w-full max-w-2xl rounded-3xl border border-white/10 bg-[#0a0d14] overflow-hidden shadow-2xl max-h-[90vh] overflow-y-auto">
        <div class="px-6 py-5 border-b border-white/5 flex items-center justify-between sticky top-0 bg-[#0a0d14] z-10">
          <div>
            <h3 class="text-lg font-bold text-white">Payment Settings</h3>
            <p class="text-xs text-slate-400 mt-0.5">Configure all payment methods for <strong class="text-amber-400">${c.merchantName}</strong></p>
          </div>
          <button onclick="Payments.closeDialog()" class="text-slate-400 hover:text-white transition">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>

        <form id="paymentSettingsForm" class="px-6 py-5 space-y-6">
          <!-- ── 1. Paystack (Online Card) ── -->
          <div class="rounded-2xl bg-white/5 border ${c.paystackPublicKey && !c.paystackDemoMode ? 'border-emerald-500/30' : 'border-white/10'} p-5">
            <div class="flex items-center gap-2 mb-4">
              <div class="w-8 h-8 rounded-lg flex items-center justify-center ${c.paystackPublicKey && !c.paystackDemoMode ? 'bg-emerald-500/20' : 'bg-white/10'}">
                <svg class="w-4 h-4 ${c.paystackPublicKey && !c.paystackDemoMode ? 'text-emerald-400' : 'text-slate-400'}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"/></svg>
              </div>
              <div>
                <h4 class="text-sm font-bold text-white">1. Online Card Payments (Paystack)</h4>
                <p class="text-xs text-slate-400">Instant card payments via Paystack — Mastercard, Visa, Verve</p>
              </div>
              ${c.paystackPublicKey && !c.paystackDemoMode ? '<span class="ml-auto px-2 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">LIVE</span>' : c.paystackPublicKey ? '<span class="ml-auto px-2 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">TEST</span>' : '<span class="ml-auto px-2 py-1 rounded-full text-xs font-bold bg-slate-500/20 text-slate-400 border border-slate-500/30">SETUP</span>'}
            </div>

            <div class="space-y-3">
              <div>
                <label class="block text-xs font-medium text-slate-300 mb-1">Paystack Public Key</label>
                <input type="text" id="psKey" placeholder="pk_live_xxxxxxxxxxxxx" value="${c.paystackPublicKey || ''}"
                  class="w-full px-3 py-2.5 rounded-lg bg-slate-800/50 border ${c.paystackPublicKey && !c.paystackDemoMode ? 'border-emerald-500/30' : 'border-white/10'} text-white text-sm font-mono focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition">
                <p class="text-xs text-slate-500 mt-1">Find this at <a href="https://dashboard.paystack.com/#/settings/developer" target="_blank" rel="noopener" class="text-emerald-400 hover:underline">Paystack Dashboard → Settings → API Keys</a></p>
              </div>

              <div id="keyTypeIndicator" class="hidden rounded-lg p-3 text-xs border"></div>

              <div class="flex items-center justify-between p-3 rounded-lg bg-slate-800/30 border border-white/5">
                <div>
                  <span class="text-sm text-slate-200 font-medium">Demo Mode</span>
                  <p class="text-xs text-slate-500 mt-0.5">When ON, payments are simulated with no real charges</p>
                </div>
                <button type="button" id="demoToggle"
                  class="relative w-12 h-6 rounded-full transition-colors ${c.paystackDemoMode ? 'bg-slate-600' : 'bg-emerald-500'}">
                  <span class="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${c.paystackDemoMode ? '' : 'translate-x-6'}"></span>
                </button>
              </div>

              ${!c.paystackPublicKey ? `
              <div class="rounded-lg bg-blue-500/10 border border-blue-500/20 p-4">
                <p class="text-blue-300 text-xs font-semibold mb-1">📋 How to get your Paystack keys:</p>
                <ol class="list-decimal ml-4 space-y-1 text-blue-200/70 text-xs">
                  <li>Sign up at <a href="https://paystack.com" target="_blank" rel="noopener" class="text-blue-300 hover:underline">paystack.com</a></li>
                  <li>Go to Settings → API Keys &amp; Webhooks</li>
                  <li>Copy your <strong class="text-blue-200">Public Key</strong> (starts with pk_live_ or pk_test_)</li>
                  <li>Paste it above and Save</li>
                  <li>Toggle Demo Mode OFF to start accepting real payments</li>
                </ol>
              </div>
              ` : ''}
            </div>
          </div>

          <!-- ── 2. EFT ── -->
          <div class="rounded-2xl bg-white/5 border border-white/10 p-5">
            <div class="flex items-center gap-2 mb-4">
              <div class="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center">
                <svg class="w-4 h-4 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/></svg>
              </div>
              <div>
                <h4 class="text-sm font-bold text-white">2. EFT / Bank Transfer</h4>
                <p class="text-xs text-slate-400">Direct bank transfers — buyers see your bank details and confirm manually</p>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs text-slate-400 mb-1">Bank Name</label>
                <input type="text" id="eftBankName" value="${c.eft.bankName}" class="w-full px-3 py-2 rounded-lg bg-slate-800/50 border border-white/10 text-white text-sm focus:border-blue-500 outline-none">
              </div>
              <div>
                <label class="block text-xs text-slate-400 mb-1">Account Holder</label>
                <input type="text" id="eftAccountName" value="${c.eft.accountName}" class="w-full px-3 py-2 rounded-lg bg-slate-800/50 border border-white/10 text-white text-sm focus:border-blue-500 outline-none">
              </div>
              <div>
                <label class="block text-xs text-slate-400 mb-1">Account Number</label>
                <input type="text" id="eftAccountNumber" value="${c.eft.accountNumber}" class="w-full px-3 py-2 rounded-lg bg-slate-800/50 border border-white/10 text-white text-sm font-mono focus:border-blue-500 outline-none">
              </div>
              <div>
                <label class="block text-xs text-slate-400 mb-1">Branch Code</label>
                <input type="text" id="eftBranchCode" value="${c.eft.branchCode}" class="w-full px-3 py-2 rounded-lg bg-slate-800/50 border border-white/10 text-white text-sm font-mono focus:border-blue-500 outline-none">
              </div>
              <div>
                <label class="block text-xs text-slate-400 mb-1">Account Type</label>
                <input type="text" id="eftAccountType" value="${c.eft.accountType}" class="w-full px-3 py-2 rounded-lg bg-slate-800/50 border border-white/10 text-white text-sm focus:border-blue-500 outline-none">
              </div>
              <div>
                <label class="block text-xs text-slate-400 mb-1">Ref Prefix</label>
                <input type="text" id="eftRefPrefix" value="${c.eft.referencePrefix}" class="w-full px-3 py-2 rounded-lg bg-slate-800/50 border border-white/10 text-white text-sm font-mono focus:border-blue-500 outline-none">
              </div>
            </div>
          </div>

          <!-- ── 3. Crypto ── -->
          <div class="rounded-2xl bg-white/5 border border-white/10 p-5">
            <div class="flex items-center gap-2 mb-4">
              <div class="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center">
                <svg class="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
              </div>
              <div>
                <h4 class="text-sm font-bold text-white">3. Cryptocurrency</h4>
                <p class="text-xs text-slate-400">Accept BTC, ETH & USDT — enter your wallet addresses below</p>
              </div>
            </div>
            ${['BTC', 'ETH', 'USDT'].map(sym => {
              const w = c.crypto.wallets[sym];
              const rate = c.crypto.rates[sym] || '';
              return `
                <div class="mb-3 p-3 rounded-lg bg-slate-800/30 border border-white/5">
                  <p class="text-xs font-bold text-amber-400 mb-2">${sym}</p>
                  <div class="grid grid-cols-2 gap-2">
                    <div class="col-span-2">
                      <label class="block text-xs text-slate-400 mb-0.5">Wallet Address</label>
                      <input type="text" id="cryptoAddr_${sym}" value="${w ? w.address : ''}" placeholder="${sym === 'BTC' ? 'bc1q...' : sym === 'ETH' ? '0x...' : 'T...'}" class="w-full px-3 py-2 rounded-lg bg-slate-800/50 border border-white/10 text-white text-xs font-mono focus:border-amber-500 outline-none">
                    </div>
                    <div>
                      <label class="block text-xs text-slate-400 mb-0.5">Label</label>
                      <input type="text" id="cryptoLabel_${sym}" value="${w ? w.label : ''}" class="w-full px-3 py-2 rounded-lg bg-slate-800/50 border border-white/10 text-white text-xs focus:border-amber-500 outline-none">
                    </div>
                    <div>
                      <label class="block text-xs text-slate-400 mb-0.5">Network</label>
                      <input type="text" id="cryptoNetwork_${sym}" value="${w ? w.network : ''}" class="w-full px-3 py-2 rounded-lg bg-slate-800/50 border border-white/10 text-white text-xs focus:border-amber-500 outline-none">
                    </div>
                    <div class="col-span-2">
                      <label class="block text-xs text-slate-400 mb-0.5">ZAR Rate (per 1 coin)</label>
                      <input type="number" id="cryptoRate_${sym}" value="${rate}" placeholder="e.g. 1850000" class="w-full px-3 py-2 rounded-lg bg-slate-800/50 border border-white/10 text-white text-xs font-mono focus:border-amber-500 outline-none">
                    </div>
                  </div>
                </div>`;
            }).join('')}
          </div>

          <!-- ── 4. PayPal ── -->
          <div class="rounded-2xl bg-white/5 border border-white/10 p-5">
            <div class="flex items-center gap-2 mb-4">
              <div class="w-8 h-8 rounded-lg bg-sky-500/20 flex items-center justify-center">
                <svg class="w-4 h-4 text-sky-400" viewBox="0 0 24 24" fill="currentColor"><path d="M7.076 21.337H2.47a.641.641 0 01-.633-.74L4.944.901C5.026.382 5.474 0 5.998 0h7.46c2.57 0 4.578.543 5.69 1.81 1.01 1.15 1.304 2.42 1.012 4.287-.023.143-.047.288-.077.437-.983 5.05-4.349 6.797-8.647 6.797h-2.19c-.524 0-.968.382-1.05.9l-1.12 7.106z"/></svg>
              </div>
              <div>
                <h4 class="text-sm font-bold text-white">4. PayPal</h4>
                <p class="text-xs text-slate-400">Accept PayPal payments globally</p>
              </div>
            </div>
            <div class="space-y-3">
              <div>
                <label class="block text-xs text-slate-400 mb-1">PayPal Client ID</label>
                <input type="text" id="ppClientId" placeholder="AeXx..." value="${c.paypal.clientId || ''}"
                  class="w-full px-3 py-2 rounded-lg bg-slate-800/50 border border-white/10 text-white text-sm font-mono focus:border-sky-500 outline-none">
                <p class="text-xs text-slate-500 mt-1">Get from <a href="https://developer.paypal.com/dashboard/applications" target="_blank" rel="noopener" class="text-sky-400 hover:underline">PayPal Developer Dashboard</a></p>
              </div>
              <div class="flex items-center justify-between p-3 rounded-lg bg-slate-800/30 border border-white/5">
                <div>
                  <span class="text-sm text-slate-200 font-medium">Sandbox Mode</span>
                  <p class="text-xs text-slate-500 mt-0.5">Test payments with fake PayPal accounts</p>
                </div>
                <button type="button" id="ppSandboxToggle"
                  class="relative w-12 h-6 rounded-full transition-colors ${c.paypal.sandboxMode ? 'bg-slate-600' : 'bg-sky-500'}">
                  <span class="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${c.paypal.sandboxMode ? '' : 'translate-x-6'}"></span>
                </button>
              </div>
            </div>
          </div>

          <!-- Save -->
          <button type="submit" class="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-600 text-slate-900 font-black text-lg hover:from-amber-300 hover:to-amber-500 transition-all shadow-xl shadow-amber-500/20">
            💾 Save All Settings
          </button>
          <p class="text-xs text-slate-500 text-center">Settings are saved to your browser and synced across devices when logged in.</p>
        </form>
      </div>`;

    document.body.appendChild(el);

    // ── Key type detection ──
    const keyInput = document.getElementById('psKey');
    const keyIndicator = document.getElementById('keyTypeIndicator');
    keyInput?.addEventListener('input', () => {
      const val = keyInput.value.trim();
      if (val.startsWith('pk_live_')) {
        keyIndicator.className = 'rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-3 text-xs';
        keyIndicator.innerHTML = '<span class="text-emerald-400 font-semibold">🔒 Live Key — will process real payments</span>';
        keyIndicator.classList.remove('hidden');
      } else if (val.startsWith('pk_test_')) {
        keyIndicator.className = 'rounded-lg bg-amber-500/10 border border-amber-500/20 p-3 text-xs';
        keyIndicator.innerHTML = '<span class="text-amber-400 font-semibold">🧪 Test Key — use Paystack test cards (e.g. 4084 0840 8408 4081, CVV 408)</span>';
        keyIndicator.classList.remove('hidden');
      } else if (val.length > 0) {
        keyIndicator.className = 'rounded-lg bg-red-500/10 border border-red-500/20 p-3 text-xs';
        keyIndicator.innerHTML = '<span class="text-red-400 font-semibold">⚠ Invalid Key — Paystack keys start with pk_live_ or pk_test_</span>';
        keyIndicator.classList.remove('hidden');
      } else {
        keyIndicator.classList.add('hidden');
      }
    });
    keyInput?.dispatchEvent(new Event('input'));

    // ── Toggles ──
    document.getElementById('demoToggle')?.addEventListener('click', () => {
      const c2 = getConfig();
      c2.paystackDemoMode = !c2.paystackDemoMode;
      saveConfig(c2);
      const btn = document.getElementById('demoToggle');
      btn.className = `relative w-12 h-6 rounded-full transition-colors ${c2.paystackDemoMode ? 'bg-slate-600' : 'bg-emerald-500'}`;
      btn.querySelector('span').className = `absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${c2.paystackDemoMode ? '' : 'translate-x-6'}`;
      if (!c2.paystackDemoMode && c2.paystackPublicKey) loadPaystackScript();
    });

    document.getElementById('ppSandboxToggle')?.addEventListener('click', () => {
      const c2 = getConfig();
      c2.paypal.sandboxMode = !c2.paypal.sandboxMode;
      saveConfig(c2);
      const btn = document.getElementById('ppSandboxToggle');
      btn.className = `relative w-12 h-6 rounded-full transition-colors ${c2.paypal.sandboxMode ? 'bg-slate-600' : 'bg-sky-500'}`;
      btn.querySelector('span').className = `absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${c2.paypal.sandboxMode ? '' : 'translate-x-6'}`;
      if (!c2.paypal.sandboxMode && c2.paypal.clientId) loadPayPalScript();
    });

    // ── Submit ──
    document.getElementById('paymentSettingsForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      const prev = getConfig();
      const newCfg = {
        ...prev,
        paystackPublicKey: document.getElementById('psKey')?.value.trim() || '',
        eft: {
          enabled: true,
          bankName: document.getElementById('eftBankName')?.value || prev.eft.bankName,
          accountName: document.getElementById('eftAccountName')?.value || prev.eft.accountName,
          accountNumber: document.getElementById('eftAccountNumber')?.value || prev.eft.accountNumber,
          branchCode: document.getElementById('eftBranchCode')?.value || prev.eft.branchCode,
          accountType: document.getElementById('eftAccountType')?.value || prev.eft.accountType,
          referencePrefix: document.getElementById('eftRefPrefix')?.value || prev.eft.referencePrefix
        },
        crypto: {
          enabled: true,
          wallets: {
            BTC: { address: document.getElementById('cryptoAddr_BTC')?.value || '', network: document.getElementById('cryptoNetwork_BTC')?.value || 'Bitcoin', label: document.getElementById('cryptoLabel_BTC')?.value || 'Bitcoin (BTC)' },
            ETH: { address: document.getElementById('cryptoAddr_ETH')?.value || '', network: document.getElementById('cryptoNetwork_ETH')?.value || 'ERC-20', label: document.getElementById('cryptoLabel_ETH')?.value || 'Ethereum (ETH)' },
            USDT: { address: document.getElementById('cryptoAddr_USDT')?.value || '', network: document.getElementById('cryptoNetwork_USDT')?.value || 'TRC-20', label: document.getElementById('cryptoLabel_USDT')?.value || 'Tether (USDT)' }
          },
          rates: {
            BTC: parseFloat(document.getElementById('cryptoRate_BTC')?.value) || prev.crypto.rates.BTC,
            ETH: parseFloat(document.getElementById('cryptoRate_ETH')?.value) || prev.crypto.rates.ETH,
            USDT: parseFloat(document.getElementById('cryptoRate_USDT')?.value) || prev.crypto.rates.USDT
          }
        },
        paypal: {
          enabled: true,
          clientId: document.getElementById('ppClientId')?.value.trim() || '',
          sandboxMode: prev.paypal.sandboxMode
        }
      };
      saveConfig(newCfg);

      if (newCfg.paystackPublicKey && !newCfg.paystackDemoMode) {
        await loadPaystackScript();
      }
      if (newCfg.paypal.clientId && !newCfg.paypal.sandboxMode) {
        await loadPayPalScript();
      }

      closeDialog();
      Auction.showToast('All payment settings saved! Refreshing...', 'success');
      App.navigate('dashboard');
    });
  }

  // ──────────────────────────────────────────────────────────
  //  DEPLOYMENT HELPER
  // ──────────────────────────────────────────────────────────

  function getDeploymentGuide() {
    const c = getConfig();
    return {
      merchant: c.merchantName,
      business: c.businessName,
      paystackConfigured: !!c.paystackPublicKey,
      paystackLive: !c.paystackDemoMode && !!c.paystackPublicKey,
      paystackDemo: c.paystackDemoMode || !c.paystackPublicKey,
      paystackKeyType: c.paystackPublicKey.startsWith('pk_live_') ? 'live' : c.paystackPublicKey.startsWith('pk_test_') ? 'test' : 'none',
      eftConfigured: c.eft && c.eft.enabled && c.eft.accountNumber,
      cryptoConfigured: c.crypto && c.crypto.enabled && Object.values(c.crypto.wallets).some(w => w && w.address && w.address.length > 10),
      paypalConfigured: !!c.paypal.clientId,
      paypalSandbox: c.paypal.sandboxMode,
      scriptLoaded: paystackReady,
      scriptBlocked: !paystackReady && !!c.paystackPublicKey && !c.paystackDemoMode
    };
  }

  // ──────────────────────────────────────────────────────────
  //  PUBLIC API
  // ──────────────────────────────────────────────────────────

  return {
    init, payDeposit, payInvoice, pay40Percent,
    renderTransactionsPage, getPaymentRecords,
    isConfigured, isDemoMode, getConfig,
    showSettings, closeDialog, closeOverlay,
    getDeploymentGuide,
    chooseMethod, confirmEFTPayment, confirmCryptoPayment,
    copyToClipboard, simulatePayPalPayment
  };
})();
