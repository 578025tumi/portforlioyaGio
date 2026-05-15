/**
 * i18n module - Uses platform's built-in miniappI18n when available,
 * falls back to embedded catalog for draft/local previews
 */

const I18n = (() => {
  const locale = 'en';

  // Embedded fallback catalog (ensures translations always render)
  const fallback = {
    "app": {
      "eyebrow": "Premium Auto Auctions",
      "title": "Luxury Vehicle Auction",
      "subtitle": "Exclusive access to the world's finest automobiles",
      "instructions": "Register to browse auctions, deposit R7,000 to participate in live bidding.",
      "cta": "Get Started",
      "message": "Your gateway to luxury.",
      "greeting": "Welcome, {name}"
    },
    "nav": {
      "dashboard": "Dashboard",
      "auctions": "Auction Rooms",
      "vehicles": "My Vehicles",
      "invoices": "Invoices",
      "transactions": "Activity",
      "profile": "Profile",
      "logout": "Logout"
    },
    "auth": {
      "login": "Sign In",
      "register": "Create Account",
      "email": "Email",
      "password": "Password",
      "name": "Full Name",
      "phone": "Phone Number",
      "loginBtn": "Sign In",
      "registerBtn": "Create Account",
      "switchToRegister": "Don't have an account?",
      "switchToLogin": "Already have an account?",
      "loginSuccess": "Welcome back!",
      "registerSuccess": "Account created successfully!",
      "loginError": "Invalid email or password",
      "registerError": "Email already registered"
    },
    "deposit": {
      "title": "Auction Deposit Required",
      "description": "To participate in live auctions, a refundable deposit of R7,000 is required.",
      "amount": "R7,000",
      "payBtn": "Pay Deposit",
      "paid": "Deposit Paid ✓",
      "pending": "Pending",
      "refunded": "Refunded"
    },
    "auction": {
      "rooms": "Auction Rooms",
      "live": "LIVE",
      "upcoming": "Upcoming",
      "ended": "Ended",
      "placeBid": "Place Bid",
      "currentBid": "Current Bid",
      "startingBid": "Starting Bid",
      "timeLeft": "Time Left",
      "bidders": "Active Bidders",
      "noBids": "No reserve",
      "bidPlaced": "Bid placed successfully!",
      "bidError": "Failed to place bid",
      "reserve": "Reserve Vehicle",
      "reserved": "Reserved",
      "won": "You Won!",
      "enterRoom": "Enter Auction",
      "viewDetails": "View Details",
      "reserveVehicles": "Reserve Vehicles",
      "reserveNow": "Reserve Now",
      "reserveConfirm": "Reserve {vehicle} ({year}) for {price}?\n\nThis will remove it from the upcoming auction and place it in your reserved vehicles.",
      "reserveSuccess": "{vehicle} reserved successfully!",
      "depositRequired": "Please pay the auction deposit first",
      "alreadyReserved": "Vehicle already reserved"
    },
    "vehicles": {
      "title": "My Reserved Vehicles",
      "noVehicles": "No vehicles reserved yet",
      "browse": "Browse Auctions",
      "pay40": "Pay 40% to Secure",
      "secured": "Secured ✓",
      "removed": "Removed from auction",
      "price": "Price",
      "reservePrice": "Reserve Price",
      "paid": "Paid",
      "remaining": "Remaining",
      "mileage": "Mileage",
      "year": "Year",
      "color": "Color"
    },
    "invoices": {
      "title": "Invoices",
      "noInvoices": "No invoices yet",
      "invoice": "Invoice",
      "date": "Date",
      "dueDate": "Due Date",
      "items": "Items",
      "subtotal": "Subtotal",
      "tax": "Tax (15%)",
      "total": "Total",
      "payNow": "Pay Now",
      "paid": "Paid",
      "pending": "Pending",
      "download": "Download",
      "auctionWin": "Auction Win"
    },
    "profile": {
      "title": "Profile",
      "name": "Name",
      "email": "Email",
      "phone": "Phone",
      "memberSince": "Member Since",
      "totalSpent": "Total Spent",
      "vehiclesWon": "Vehicles Won",
      "depositStatus": "Deposit Status"
    },
    "admin": {
      "badge": "Admin",
      "settingsLocked": "Only the administrator can configure payment settings.",
      "readOnly": "Read Only"
    },
    "payments": {
      "provider": "Payment Processor",
      "payNow": "Pay Now",
      "setupTitle": "Payment Setup",
      "connectedTitle": "Payments Live",
      "setupDesc": "Configure your payment methods",
      "connectedDesc": "Real payments active",
      "settings": "Settings",
      "setup": "Setup",
      "goLive": "Go Live",
      "processing": "Processing payment...",
      "successTitle": "Payment Successful",
      "failedTitle": "Payment Failed",
      "demoMode": "Demo Mode",
      "demoNotice": "Demo mode — no real charge",
      "securePayment": "Secure Payment",
      "livePayments": "💳 Live Payments Active",
      "keySetDemo": "🔑 Key Set (Demo Mode)",
      "setupRequired": "💳 Payment Setup Required",
      "demoActive": "Demo mode is on — toggle off for real transactions",
      "configurePaystack": "Configure your payment methods to accept real payments",
      "realPaymentsVia": "Real payments via {env}",
      "production": "production",
      "test": "test environment",
      "saveApply": "Save & Apply",
      "selectMethod": "Select Payment Method",
      "amountDue": "Amount Due",
      "onlineCard": "Online Card Payment",
      "onlineCardDesc": "Pay with credit/debit card via Paystack",
      "eftTransfer": "EFT / Bank Transfer",
      "eftTransferDesc": "Pay via bank transfer",
      "crypto": "Cryptocurrency",
      "cryptoDesc": "BTC, ETH, or USDT",
      "paypal": "PayPal",
      "paypalDesc": "Pay with your PayPal account",
      "bankDetails": "Bank Details",
      "bankName": "Bank",
      "accountHolder": "Account Holder",
      "accountNumber": "Account Number",
      "branchCode": "Branch Code",
      "accountType": "Account Type",
      "reference": "Reference",
      "eftInstructions": "How to pay via EFT",
      "ivePaid": "I've Made the Transfer",
      "cryptoSent": "I've Sent the Crypto",
      "copyAddress": "Copy address",
      "addressCopied": "Address copied to clipboard!",
      "activity": "Payment Activity",
      "noTransactions": "No transactions yet",
      "totalPaid": "Total Paid",
      "transactions": "Transactions",
      "methodsUsed": "Methods Used",
      "lastPayment": "Last Payment",
      "method": "Method",
      "type": "Type",
      "amount": "Amount"
    },
    "common": {
      "loading": "Loading...",
      "error": "Something went wrong",
      "back": "Back",
      "save": "Save",
      "cancel": "Cancel",
      "confirm": "Confirm",
      "currency": "ZAR",
      "rand": "R",
      "admin": "Admin"
    }
  };

  // Also try loading from file (takes precedence over fallback if available)
  let catalog = fallback;

  async function init() {
    // Prefer platform i18n if available
    if (window.miniappI18n) {
      console.log('Using platform i18n');
      return;
    }

    // Try loading from locales/en.json to get latest translations
    try {
      const response = await fetch(`locales/${locale}.json`);
      if (response.ok) {
        catalog = await response.json();
      }
    } catch (e) {
      console.warn('Could not load locale file, using embedded catalog');
    }
  }

  function t(key, values = {}) {
    // Use platform i18n if available
    if (window.miniappI18n) {
      return window.miniappI18n.t(key, values);
    }

    // Navigate nested keys like "auth.login"
    const parts = key.split('.');
    let result = catalog;
    for (const part of parts) {
      if (result && typeof result === 'object' && part in result) {
        result = result[part];
      } else {
        return key;
      }
    }

    if (typeof result !== 'string') return key;

    // Replace placeholders like {name}
    return result.replace(/\{(\w+)\}/g, (match, name) => {
      return values[name] !== undefined ? values[name] : match;
    });
  }

  function getContext() {
    if (window.miniappI18n) {
      return window.miniappI18n.getContext();
    }
    return {
      resolvedLocale: locale,
      dir: 'ltr',
      availableLocales: ['en'],
      canChangeLocale: false
    };
  }

  return { init, t, getContext };
})();
