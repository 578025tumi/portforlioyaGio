/**
 * ╔══════════════════════════════════════════════════════════════╗
 * ║  LOCAL CONFIG — COPY THIS FILE TO config.local.js           ║
 * ║  config.local.js is gitignored and will NOT be committed.   ║
 * ║  Fill in your real credentials there.                       ║
 * ╚══════════════════════════════════════════════════════════════╝
 *
 * Usage:
 *   1. Copy this file:  cp config.local.example.js config.local.js
 *   2. Fill in your real values in config.local.js
 *   3. The app will auto-detect and merge config.local.js over defaults
 */

window.PAA_CONFIG_OVERRIDE = {

  // ── Paystack (Online Card Payments) ────────────────────
  // Get keys from: https://dashboard.paystack.com/#/settings/developer
  paystackPublicKey: '',         // e.g. 'pk_live_xxxxxxxxxxxxx'
  paystackDemoMode: false,       // false = real Paystack checkout

  // ── Cryptocurrency Wallet Addresses ────────────────────
  crypto: {
    wallets: {
      BTC:  { address: 'bc1q...' },
      ETH:  { address: '0x...' },
      USDT: { address: 'T...' }
    }
  },

  // ── PayPal ─────────────────────────────────────────────
  paypal: {
    clientId: '',                // e.g. 'AeXx...' from PayPal Developer
    sandboxMode: false           // false = production
  }

};
