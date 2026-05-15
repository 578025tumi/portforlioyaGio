/**
 * Auction module - Auction rooms, live bidding, countdown timers
 */

const Auction = (() => {
  let timerIntervals = [];

  function clearTimers() {
    timerIntervals.forEach(id => clearInterval(id));
    timerIntervals = [];
  }

  function formatCurrency(amount) {
    return 'R' + amount.toLocaleString('en-ZA');
  }

  function getTimeRemaining(endTime) {
    const total = new Date(endTime) - Date.now();
    if (total <= 0) return { expired: true, text: 'Ended' };
    const hours = Math.floor(total / 3600000);
    const minutes = Math.floor((total % 3600000) / 60000);
    const seconds = Math.floor((total % 60000) / 1000);
    return {
      expired: false,
      text: `${hours}h ${minutes}m ${seconds}s`,
      total
    };
  }

  function renderAuctionsPage() {
    const rooms = Storage.getAuctionRooms();
    const user = Auth.getUser();
    const hasDeposit = Auth.hasDepositPaid();
    const vehicles = Storage.getSeedVehicles();
    
    // Filter out vehicles already secured (paid 40%)
    const reservations = Storage.getReservations(user.id);
    const securedVehicleIds = reservations.filter(r => r.paid40).map(r => r.vehicleId);

    const liveRooms = rooms.filter(r => r.status === 'live');
    const upcomingRooms = rooms.filter(r => r.status === 'upcoming');
    const endedRooms = rooms.filter(r => r.status === 'ended');

    let html = `
      <div class="mb-8">
        <h2 class="text-2xl font-bold text-white mb-2">${I18n.t('auction.rooms')}</h2>
        <p class="text-slate-400 text-sm">Browse live and upcoming luxury vehicle auctions</p>
      </div>
    `;

    // Deposit warning
    if (!hasDeposit) {
      html += `
        <div class="mb-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 flex items-start gap-4">
          <div class="flex-shrink-0 w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center">
            <svg class="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.5c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>
          </div>
          <div class="flex-1">
            <h3 class="text-amber-300 font-semibold text-sm">${I18n.t('deposit.title')}</h3>
            <p class="text-amber-200/70 text-sm mt-1">${I18n.t('deposit.description')}</p>
            <button onclick="App.navigate('deposit')" class="mt-3 px-4 py-2 rounded-lg bg-amber-500 text-slate-900 text-sm font-bold hover:bg-amber-400 transition">${I18n.t('deposit.payBtn')} — ${I18n.t('deposit.amount')}</button>
          </div>
        </div>
      `;
    }

    // Live Rooms
    if (liveRooms.length > 0) {
      html += `<h3 class="text-lg font-semibold text-white mb-4 flex items-center gap-2"><span class="inline-block w-2 h-2 rounded-full bg-red-500 animate-pulse"></span> ${I18n.t('auction.live')}</h3>`;
      html += '<div class="grid gap-4 mb-8">';
      for (const room of liveRooms) {
        html += renderRoomCard(room, vehicles, hasDeposit, securedVehicleIds);
      }
      html += '</div>';
    }

    // Upcoming Rooms
    if (upcomingRooms.length > 0) {
      html += `<h3 class="text-lg font-semibold text-white mb-4 flex items-center gap-2"><svg class="w-4 h-4 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg> ${I18n.t('auction.upcoming')}</h3>`;
      html += '<div class="grid gap-4 mb-8">';
      for (const room of upcomingRooms) {
        html += renderRoomCard(room, vehicles, hasDeposit, securedVehicleIds);
      }
      html += '</div>';
    }

    // Ended Rooms
    if (endedRooms.length > 0) {
      html += `<h3 class="text-lg font-semibold text-slate-500 mb-4">${I18n.t('auction.ended')}</h3>`;
      html += '<div class="grid gap-4">';
      for (const room of endedRooms) {
        html += renderRoomCard(room, vehicles, hasDeposit, securedVehicleIds);
      }
      html += '</div>';
    }

    return html;
  }

  function renderRoomCard(room, vehicles, hasDeposit, securedVehicleIds) {
    const roomVehicles = vehicles.filter(v => room.vehicleIds.includes(v.id) && !securedVehicleIds.includes(v.id));
    if (roomVehicles.length === 0) return '';

    const isLive = room.status === 'live';
    const isEnded = room.status === 'ended';
    const statusColor = isLive ? 'bg-red-500/20 text-red-400 border-red-500/30' :
                        isEnded ? 'bg-slate-500/20 text-slate-400 border-slate-500/30' :
                        'bg-blue-500/20 text-blue-400 border-blue-500/30';
    const statusText = isLive ? '● LIVE' : isEnded ? 'Ended' : 'Upcoming';

    let vehicleThumbs = '';
    for (const v of roomVehicles.slice(0, 4)) {
      vehicleThumbs += `<div class="w-14 h-14 rounded-lg overflow-hidden border border-white/10 flex-shrink-0"><img src="${v.image}" alt="${v.name}" class="w-full h-full object-cover"></div>`;
    }

    const time = getTimeRemaining(room.endTime);
    const timeDisplay = isLive ? time.text : isEnded ? 'Ended' : `Starts ${new Date(room.startTime).toLocaleDateString('en-ZA', { month: 'short', day: 'numeric' })}`;

    const enterBtnLabel = isLive
      ? (hasDeposit ? I18n.t('auction.enterRoom') : I18n.t('deposit.payBtn'))
      : room.status === 'upcoming'
        ? I18n.t('auction.reserveVehicles')
        : I18n.t('auction.viewDetails');

    const depositOnClick = !hasDeposit && isLive
      ? `onclick="event.stopPropagation(); App.navigate('deposit')"`
      : '';

    return `
      <div class="rounded-2xl border border-white/10 bg-white/5 p-5 hover:border-amber-500/30 transition-all cursor-pointer group" onclick="Auction.enterRoom('${room.id}')">
        <div class="flex items-start justify-between mb-4">
          <div>
            <div class="flex items-center gap-2 mb-1">
              <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${statusColor}">${statusText}</span>
              <span class="text-xs text-slate-500">${roomVehicles.length} vehicles</span>
            </div>
            <h4 class="text-lg font-bold text-white group-hover:text-amber-400 transition">${room.name}</h4>
            <p class="text-sm text-slate-400 mt-0.5">${room.description}</p>
          </div>
          <svg class="w-5 h-5 text-slate-500 group-hover:text-amber-400 transition" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
        </div>
        <div class="flex items-center gap-2 mb-4">${vehicleThumbs}</div>
        <div class="flex items-center justify-between text-sm">
          <span class="text-slate-400">${timeDisplay}</span>
          <button class="px-3 py-1.5 rounded-lg ${isLive && hasDeposit ? 'bg-amber-500 text-slate-900 font-semibold hover:bg-amber-400' : 'bg-white/10 text-slate-300'} text-xs transition" ${depositOnClick}>
            ${enterBtnLabel}
          </button>
        </div>
      </div>
    `;
  }

  function enterRoom(roomId) {
    const rooms = Storage.getAuctionRooms();
    const room = rooms.find(r => r.id === roomId);
    
    if (room && room.status === 'upcoming') {
      App.navigate('auction-room', { roomId });
      return;
    }

    const hasDeposit = Auth.hasDepositPaid();
    if (!hasDeposit) {
      App.navigate('deposit');
      return;
    }
    App.navigate('auction-room', { roomId });
  }

  function renderAuctionRoom(roomId) {
    clearTimers();
    const rooms = Storage.getAuctionRooms();
    const room = rooms.find(r => r.id === roomId);
    if (!room) return '<p class="text-red-400">Auction room not found</p>';

    const user = Auth.getUser();
    const vehicles = Storage.getSeedVehicles();
    
    const reservations = Storage.getReservations(user.id);
    const securedVehicleIds = reservations.filter(r => r.paid40).map(r => r.vehicleId);
    const roomVehicles = vehicles.filter(v => room.vehicleIds.includes(v.id) && !securedVehicleIds.includes(v.id));
    
    const isLive = room.status === 'live';

    let html = `
      <div class="mb-6 flex items-center gap-3">
        <button onclick="App.navigate('auctions')" class="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition">
          <svg class="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"/></svg>
        </button>
        <div>
          <div class="flex items-center gap-2">
            ${isLive ? '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-500/20 text-red-400 border border-red-500/30">● LIVE</span>' : ''}
            <h2 class="text-xl font-bold text-white">${room.name}</h2>
          </div>
          <p class="text-sm text-slate-400">${room.description}</p>
        </div>
      </div>

      <div id="roomTimer-${roomId}" class="mb-6 rounded-xl border border-white/10 bg-white/5 p-4 flex items-center justify-between">
        <span class="text-sm text-slate-400">${isLive ? 'Auction ends in' : 'Starts in'}</span>
        <span class="text-lg font-bold text-amber-400 font-mono" id="timer-${roomId}">${getTimeRemaining(isLive ? room.endTime : room.startTime).text}</span>
      </div>

      <div class="space-y-4" id="vehicleList-${roomId}">
    `;

    if (roomVehicles.length === 0) {
      html += `
        <div class="text-center py-20 bg-white/5 rounded-3xl border border-white/10">
          <p class="text-slate-400">All vehicles in this room have been secured or the auction is empty.</p>
          <button onclick="App.navigate('auctions')" class="mt-4 text-amber-500 font-bold">Back to Rooms</button>
        </div>
      `;
    }

    for (const vehicle of roomVehicles) {
      const highestBid = Storage.getHighestBid(roomId, vehicle.id);
      const currentBid = highestBid ? highestBid.amount : Math.round(vehicle.price * 0.6);
      const minIncrement = Math.round(vehicle.price * 0.02);
      const isWinner = highestBid && highestBid.userId === user.id;

      html += `
        <div class="rounded-2xl border ${isWinner ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-white/10 bg-white/5'} p-5 vehicle-card" data-vehicle-id="${vehicle.id}">
          <div class="flex flex-col sm:flex-row gap-4">
            <div class="w-full sm:w-48 h-32 rounded-xl overflow-hidden flex-shrink-0">
              <img src="${vehicle.image}" alt="${vehicle.name}" class="w-full h-full object-cover">
            </div>
            <div class="flex-1 min-w-0">
              <div class="flex items-start justify-between">
                <div>
                  <span class="text-xs font-medium text-amber-400 uppercase tracking-wider">${vehicle.category}</span>
                  <h3 class="text-lg font-bold text-white mt-0.5">${vehicle.name}</h3>
                  <p class="text-sm text-slate-400">${vehicle.year} • ${vehicle.color} • ${vehicle.mileage}</p>
                  <p class="text-xs text-slate-500 mt-1">${vehicle.engine} • ${vehicle.horsepower} HP</p>
                </div>
                ${isWinner ? '<span class="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-semibold border border-emerald-500/30">Highest Bidder</span>' : ''}
              </div>

              <div class="mt-4 grid grid-cols-2 gap-4">
                <div>
                  <p class="text-xs text-slate-500">${I18n.t('auction.currentBid')}</p>
                  <p class="text-xl font-bold text-amber-400" id="currentBid-${roomId}-${vehicle.id}">${formatCurrency(currentBid)}</p>
                  <p class="text-xs text-slate-500 mt-0.5">${highestBid ? highestBid.userName : I18n.t('auction.noBids')}</p>
                </div>
                <div>
                  <p class="text-xs text-slate-500">${I18n.t('vehicles.price')}</p>
                  <p class="text-lg font-semibold text-slate-300">${formatCurrency(vehicle.price)}</p>
                </div>
              </div>

              ${isLive ? `
              <div class="mt-4 flex items-end gap-3">
                <div class="flex-1">
                  <label class="text-xs text-slate-500 mb-1 block">Your Bid (min ${formatCurrency(currentBid + minIncrement)})</label>
                  <input type="number" id="bidAmount-${roomId}-${vehicle.id}" value="${currentBid + minIncrement}" min="${currentBid + minIncrement}" step="${minIncrement}"
                    class="w-full px-3 py-2 rounded-lg bg-slate-800/50 border border-white/10 text-white text-sm focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none">
                </div>
                <button onclick="Auction.placeBid('${roomId}', '${vehicle.id}')" class="px-4 py-2 rounded-lg bg-gradient-to-r from-amber-400 to-amber-600 text-slate-900 font-bold text-sm hover:from-amber-300 hover:to-amber-500 transition-all shadow-lg shadow-amber-500/25 whitespace-nowrap">
                  ${I18n.t('auction.placeBid')}
                </button>
              </div>
              ` : ''}

              ${!isLive && room.status === 'upcoming' ? `
              <div class="mt-4 flex gap-2">
                <button onclick="Vehicles.reserveFromUpcomingAuction('${vehicle.id}', '${room.id}')" class="px-4 py-2 rounded-lg bg-gradient-to-r from-emerald-400 to-emerald-600 text-white font-bold text-sm hover:from-emerald-300 hover:to-emerald-500 transition-all shadow-lg shadow-emerald-500/25">
                  Reserve Now — ${formatCurrency(Math.round(vehicle.price * 0.6))}
                </button>
              </div>
              ` : ''}

              ${!isLive && isWinner ? `
              <div class="mt-4 flex gap-2">
                <button onclick="Vehicles.reserveFromAuction('${vehicle.id}', ${currentBid})" class="px-4 py-2 rounded-lg bg-emerald-500 text-white font-bold text-sm hover:bg-emerald-400 transition">
                  ${I18n.t('auction.reserve')}
                </button>
              </div>
              ` : ''}
            </div>
          </div>
        </div>
      `;
    }

    html += '</div>';

    // Start countdown timer
    const timerEl = document.getElementById(`timer-${roomId}`);
    if (timerEl && isLive) {
      const interval = setInterval(() => {
        const remaining = getTimeRemaining(room.endTime);
        const el = document.getElementById(`timer-${roomId}`);
        if (el) el.textContent = remaining.text;
        if (remaining.expired) {
          clearInterval(interval);
          handleAuctionEnd(roomId);
        }
      }, 1000);
      timerIntervals.push(interval);
    }

    return html;
  }

  function placeBid(roomId, vehicleId) {
    const user = Auth.getUser();
    if (!user) return;

    const inputEl = document.getElementById(`bidAmount-${roomId}-${vehicleId}`);
    const amount = parseInt(inputEl.value);

    if (isNaN(amount) || amount <= 0) {
      showToast('Please enter a valid bid amount', 'error');
      return;
    }

    const highestBid = Storage.getHighestBid(roomId, vehicleId);
    const vehicles = Storage.getSeedVehicles();
    const vehicle = vehicles.find(v => v.id === vehicleId);
    const currentBid = highestBid ? highestBid.amount : Math.round(vehicle.price * 0.6);
    const minIncrement = Math.round(vehicle.price * 0.02);

    if (amount < currentBid + minIncrement) {
      showToast(`Minimum bid is ${formatCurrency(currentBid + minIncrement)}`, 'error');
      return;
    }

    Storage.placeBid(roomId, vehicleId, user.id, amount, user.name);

    // Update display
    const bidDisplay = document.getElementById(`currentBid-${roomId}-${vehicleId}`);
    if (bidDisplay) bidDisplay.textContent = formatCurrency(amount);

    // Update min bid
    inputEl.value = amount + minIncrement;
    inputEl.min = amount + minIncrement;

    // Flash effect
    const card = document.querySelector(`[data-vehicle-id="${vehicleId}"]`);
    if (card) {
      card.classList.add('ring-2', 'ring-amber-500/50');
      setTimeout(() => card.classList.remove('ring-2', 'ring-amber-500/50'), 1500);
    }

    showToast(I18n.t('auction.bidPlaced'), 'success');
  }

  function handleAuctionEnd(roomId) {
    const rooms = Storage.getAuctionRooms();
    const room = rooms.find(r => r.id === roomId);
    if (!room) return;

    Storage.updateAuctionRoom(roomId, { status: 'ended' });

    const user = Auth.getUser();
    const vehicles = Storage.getSeedVehicles();

    for (const vehicleId of room.vehicleIds) {
      const highestBid = Storage.getHighestBid(roomId, vehicleId);
      if (highestBid && highestBid.userId === user.id) {
        const vehicle = vehicles.find(v => v.id === vehicleId);
        Storage.reserveVehicle(user.id, vehicleId, highestBid.amount);
        Invoices.generateAuctionInvoice(user.id, vehicle, highestBid.amount);
        showToast(`Congratulations! You won ${vehicle.name}!`, 'success');
      }
    }

    App.navigate('auctions');
  }

  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `fixed top-4 right-4 z-50 px-4 py-3 rounded-xl text-sm font-medium shadow-2xl transform transition-all duration-300 translate-x-full ${
      type === 'success' ? 'bg-emerald-500/90 text-white' :
      type === 'error' ? 'bg-red-500/90 text-white' :
      'bg-slate-700/90 text-white'
    }`;
    toast.textContent = message;
    document.body.appendChild(toast);
    requestAnimationFrame(() => toast.classList.remove('translate-x-full'));
    setTimeout(() => {
      toast.classList.add('translate-x-full');
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  return {
    renderAuctionsPage, renderAuctionRoom, enterRoom, placeBid,
    handleAuctionEnd, clearTimers, formatCurrency, showToast
  };
})();
