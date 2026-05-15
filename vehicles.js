/**
 * Vehicles module - Reserved vehicles management, 40% payment, removal
 */

const Vehicles = (() => {
  function formatCurrency(amount) {
    return 'R' + amount.toLocaleString('en-ZA');
  }

  function renderVehiclesPage() {
    const user = Auth.getUser();
    if (!user) return '<p class="text-red-400">Please log in</p>';

    const reservations = Storage.getReservations(user.id);
    const vehicles = Storage.getSeedVehicles();

    let html = `
      <div class="mb-8">
        <h2 class="text-2xl font-bold text-white mb-2">${I18n.t('vehicles.title')}</h2>
        <p class="text-slate-400 text-sm">Manage your won and reserved vehicles</p>
      </div>
    `;

    if (reservations.length === 0) {
      html += `
        <div class="text-center py-16">
          <div class="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-white/5 mb-4">
            <svg class="w-10 h-10 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"/></svg>
          </div>
          <h3 class="text-lg font-semibold text-slate-300 mb-2">${I18n.t('vehicles.noVehicles')}</h3>
          <p class="text-sm text-slate-500 mb-6">Win an auction to reserve a vehicle</p>
          <button onclick="App.navigate('auctions')" class="px-6 py-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-600 text-slate-900 font-bold text-sm hover:from-amber-300 hover:to-amber-500 transition-all">
            ${I18n.t('vehicles.browse')}
          </button>
        </div>
      `;
      return html;
    }

    html += '<div class="space-y-4">';
    for (const res of reservations) {
      const vehicle = vehicles.find(v => v.id === res.vehicleId);
      if (!vehicle) continue;

      const paid40 = res.paid40;
      const amountPaid = res.amountPaid;
      const totalAmount = res.totalAmount;
      const remaining = totalAmount - amountPaid;
      const progress = Math.round((amountPaid / totalAmount) * 100);

      html += `
        <div class="rounded-2xl border ${paid40 ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-white/10 bg-white/5'} p-5">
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
                </div>
                <span class="px-3 py-1 rounded-full text-xs font-semibold border ${paid40 ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'bg-amber-500/20 text-amber-400 border-amber-500/30'}">
                  ${paid40 ? I18n.t('vehicles.secured') : 'Pending 40%'}
                </span>
              </div>

              <!-- Payment Progress -->
              <div class="mt-4">
                <div class="flex justify-between text-xs mb-1.5">
                  <span class="text-slate-400">${formatCurrency(amountPaid)} ${I18n.t('vehicles.paid')}</span>
                  <span class="text-slate-400">${formatCurrency(remaining)} ${I18n.t('vehicles.remaining')}</span>
                </div>
                <div class="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div class="h-full rounded-full transition-all duration-500 ${paid40 ? 'bg-emerald-500' : 'bg-amber-500'}" style="width: ${progress}%"></div>
                </div>
                <p class="text-xs text-slate-500 mt-1">${progress}% of ${formatCurrency(totalAmount)}</p>
              </div>

              <!-- Actions -->
              <div class="mt-4 flex flex-wrap gap-2">
                ${!paid40 ? `
                  <button onclick="Vehicles.pay40Percent('${res.id}', '${vehicle.id}', ${totalAmount})" class="px-4 py-2 rounded-lg bg-gradient-to-r from-amber-400 to-amber-600 text-slate-900 font-bold text-sm hover:from-amber-300 hover:to-amber-500 transition-all shadow-lg shadow-amber-500/25">
                    ${I18n.t('vehicles.pay40')} (${formatCurrency(Math.round(totalAmount * 0.4))})
                  </button>
                ` : ''}
                <button onclick="Vehicles.removeReservation('${res.id}')" class="px-4 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm font-medium hover:bg-red-500/20 transition">
                  Remove
                </button>
              </div>
            </div>
          </div>
        </div>
      `;
    }
    html += '</div>';

    return html;
  }

  function reserveFromUpcomingAuction(vehicleId, roomId) {
    const user = Auth.getUser();
    if (!user) return;

    const hasDeposit = Auth.hasDepositPaid();
    if (!hasDeposit) {
      Auction.showToast('Please pay the auction deposit first', 'error');
      App.navigate('deposit');
      return;
    }

    const existing = Storage.getReservations(user.id);
    if (existing.find(r => r.vehicleId === vehicleId)) {
      Auction.showToast('Vehicle already reserved', 'error');
      return;
    }

    const vehicles = Storage.getSeedVehicles();
    const vehicle = vehicles.find(v => v.id === vehicleId);
    if (!vehicle) {
      Auction.showToast('Vehicle not found', 'error');
      return;
    }

    const reservePrice = Math.round(vehicle.price * 0.6);

    const confirmed = confirm(
      `Reserve ${vehicle.name} (${vehicle.year}) for ${formatCurrency(reservePrice)}?\n\n` +
      `This will remove it from the upcoming auction and place it in your reserved vehicles.`
    );
    if (!confirmed) return;

    Storage.reserveVehicle(user.id, vehicleId, reservePrice);
    Storage.removeVehicleFromRoom(roomId, vehicleId);
    Invoices.generatePaymentInvoice(user.id, vehicle, reservePrice, 'Vehicle Pre-Reservation');

    Auction.showToast(`${vehicle.name} reserved successfully!`, 'success');
    App.navigate('vehicles');
  }

  function reserveFromAuction(vehicleId, winningBid) {
    const user = Auth.getUser();
    if (!user) return;

    const existing = Storage.getReservations(user.id);
    if (existing.find(r => r.vehicleId === vehicleId)) {
      Auction.showToast('Vehicle already reserved', 'error');
      return;
    }

    Storage.reserveVehicle(user.id, vehicleId, winningBid);
    Auction.showToast('Vehicle reserved successfully!', 'success');
    App.navigate('vehicles');
  }

  function pay40Percent(reservationId, vehicleId, totalAmount) {
    Payments.pay40Percent(reservationId, vehicleId, totalAmount);
  }

  function removeReservation(reservationId) {
    const user = Auth.getUser();
    if (!user) return;

    const confirmed = confirm('Remove this vehicle from your reservations? This action cannot be undone.');
    if (!confirmed) return;

    Storage.removeReservation(user.id, reservationId);
    Auction.showToast(I18n.t('vehicles.removed'), 'success');
    App.navigate('vehicles');
  }

  return {
    renderVehiclesPage, reserveFromUpcomingAuction, reserveFromAuction, pay40Percent, removeReservation
  };
})();
