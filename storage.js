/**
 * Storage module — Hybrid data persistence
 * 
 * Uses miniappsAI.storage when running inside the Miniapps platform,
 * falls back to localStorage for standalone/deployed websites.
 * All data is namespaced under 'paa_' prefix.
 */

const Storage = (() => {
  const PREFIX = 'paa_';
  const KEYS = {
    USERS: PREFIX + 'users',
    CURRENT_USER: PREFIX + 'current_user',
    DEPOSITS: PREFIX + 'deposits',
    VEHICLES: PREFIX + 'vehicles',
    VEHICLES_DATA: PREFIX + 'vehicles_data',
    AUCTIONS: PREFIX + 'auctions',
    BIDS: PREFIX + 'bids',
    RESERVATIONS: PREFIX + 'reservations',
    INVOICES: PREFIX + 'invoices',
    PAYMENTS: PREFIX + 'payments'
  };

  // ── Admin Credentials (pre-seeded, hardcoded) ─────────
  const ADMIN_EMAIL = 'admin@premiumautoauctions.com';
  const ADMIN_PASSWORD = 'PAA-Admin@2024!';
  const ADMIN_NAME = 'Giovanni Admin';

  // ── Platform Detection ──────────────────────────────────

  function isPlatformStorageAvailable() {
    return !!(typeof window !== 'undefined' &&
              window.miniappsAI &&
              window.miniappsAI.storage &&
              typeof window.miniappsAI.storage.getItem === 'function');
  }

  // ── Core Getters/Setters (Hybrid) ───────────────────────

  async function get(key) {
    if (isPlatformStorageAvailable()) {
      try {
        const raw = await window.miniappsAI.storage.getItem(key);
        if (raw !== null && raw !== undefined) return JSON.parse(raw);
      } catch (e) {
        console.warn('Platform storage get error, falling back to localStorage:', e);
      }
    }
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      console.error('Storage get error:', e);
      return null;
    }
  }

  function getSync(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  async function set(key, value) {
    const json = JSON.stringify(value);
    try { localStorage.setItem(key, json); } catch (e) { console.error('localStorage set error:', e); }
    if (isPlatformStorageAvailable()) {
      try {
        await window.miniappsAI.storage.setItem(key, json);
      } catch (e) {
        console.warn('Platform storage set error (localStorage saved):', e);
      }
    }
  }

  function setSync(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.error('Storage set error:', e);
    }
  }

  async function remove(key) {
    try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
    if (isPlatformStorageAvailable()) {
      try { await window.miniappsAI.storage.removeItem(key); } catch (e) { /* ignore */ }
    }
  }

  // ── Initialization ──────────────────────────────────────

  async function init() {
    // Migrate data from platform storage to localStorage if needed
    if (isPlatformStorageAvailable()) {
      try {
        for (const key of Object.values(KEYS)) {
          const platformData = await window.miniappsAI.storage.getItem(key);
          if (platformData !== null && platformData !== undefined) {
            const localData = localStorage.getItem(key);
            if (!localData) {
              localStorage.setItem(key, platformData);
            }
          }
        }
      } catch (e) { /* ignore */ }
    }

    // Seed the admin account
    seedAdminAccount();

    // Seed vehicles into mutable storage if first load
    seedVehiclesData();
  }

  // ── Admin Seeding ───────────────────────────────────────

  function seedAdminAccount() {
    const users = getUsers();
    const existing = users.find(u => u.email.toLowerCase() === ADMIN_EMAIL);
    if (!existing) {
      const adminUser = {
        id: 'admin_root',
        name: ADMIN_NAME,
        email: ADMIN_EMAIL,
        phone: '+27 82 000 0000',
        password: ADMIN_PASSWORD,
        role: 'admin',
        createdAt: new Date().toISOString(),
        depositPaid: true,
        depositDate: new Date().toISOString(),
        totalSpent: 0,
        vehiclesWon: 0
      };
      users.push(adminUser);
      saveUsers(users);
      return adminUser;
    }
    return existing;
  }

  function isAdminEmail(email) {
    return email.toLowerCase() === ADMIN_EMAIL;
  }

  // ── Users ───────────────────────────────────────────────

  function getUsers() {
    return getSync(KEYS.USERS) || [];
  }

  async function getUsersAsync() {
    const data = await get(KEYS.USERS);
    return data || [];
  }

  function saveUsers(users) {
    setSync(KEYS.USERS, users);
    set(KEYS.USERS, users);
  }

  function findUserByEmail(email) {
    const users = getUsers();
    return users.find(u => u.email.toLowerCase() === email.toLowerCase());
  }

  async function findUserByEmailAsync(email) {
    const users = await getUsersAsync();
    return users.find(u => u.email.toLowerCase() === email.toLowerCase());
  }

  function createUser(userData) {
    const users = getUsers();
    const newUser = {
      id: 'user_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
      name: userData.name,
      email: userData.email.toLowerCase(),
      phone: userData.phone,
      password: userData.password,
      role: 'user',
      createdAt: new Date().toISOString(),
      depositPaid: false,
      depositDate: null,
      totalSpent: 0,
      vehiclesWon: 0
    };
    users.push(newUser);
    saveUsers(users);
    return newUser;
  }

  function updateUser(userId, updates) {
    const users = getUsers();
    const index = users.findIndex(u => u.id === userId);
    if (index !== -1) {
      users[index] = { ...users[index], ...updates };
      saveUsers(users);
      return users[index];
    }
    return null;
  }

  function getAllUsers() {
    return getUsers();
  }

  function deleteUser(userId) {
    const users = getUsers();
    const target = users.find(u => u.id === userId);
    // Never delete the admin account
    if (target && target.email.toLowerCase() === ADMIN_EMAIL) return false;
    const filtered = users.filter(u => u.id !== userId);
    saveUsers(filtered);
    return true;
  }

  function getUserCount() {
    return getUsers().length;
  }

  // ── Current User Session ────────────────────────────────

  function getCurrentUser() {
    return getSync(KEYS.CURRENT_USER);
  }

  function setCurrentUser(user) {
    setSync(KEYS.CURRENT_USER, user);
    set(KEYS.CURRENT_USER, user);
  }

  function clearCurrentUser() {
    localStorage.removeItem(KEYS.CURRENT_USER);
    remove(KEYS.CURRENT_USER);
  }

  // ── Deposits ────────────────────────────────────────────

  function getDeposit(userId) {
    const deposits = getSync(KEYS.DEPOSITS) || {};
    return deposits[userId] || null;
  }

  function setDeposit(userId, status) {
    const deposits = getSync(KEYS.DEPOSITS) || {};
    deposits[userId] = {
      status,
      amount: 7000,
      date: new Date().toISOString()
    };
    setSync(KEYS.DEPOSITS, deposits);
    set(KEYS.DEPOSITS, deposits);
  }

  // ── Vehicles (seed data) ────────────────────────────────

  function getSeedVehicles() {
    return [
      {
        id: 'v1', name: 'Lamborghini Huracán EVO', year: 2024, color: 'Verde Mantis',
        mileage: '1,200 km', price: 5800000, image: 'https://images.unsplash.com/photo-1544636331-e26879cd4d9b?w=400',
        category: 'Supercar', engine: '5.2L V10', horsepower: 640
      },
      {
        id: 'v2', name: 'Rolls-Royce Ghost', year: 2024, color: 'Arctic White',
        mileage: '3,500 km', price: 8200000, image: 'https://images.unsplash.com/photo-1631295868223-63265b40d9e4?w=400',
        category: 'Ultra Luxury', engine: '6.75L V12', horsepower: 563
      },
      {
        id: 'v3', name: 'Ferrari SF90 Stradale', year: 2024, color: 'Rosso Corsa',
        mileage: '800 km', price: 9500000, image: 'https://images.unsplash.com/photo-1592198084033-aade902d1aae?w=400',
        category: 'Hybrid Supercar', engine: '4.0L V8 Hybrid', horsepower: 986
      },
      {
        id: 'v4', name: 'Bentley Continental GT', year: 2024, color: 'Beluga Black',
        mileage: '5,100 km', price: 4200000, image: 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=400',
        category: 'Grand Tourer', engine: '6.0L W12', horsepower: 626
      },
      {
        id: 'v5', name: 'Porsche 911 GT3 RS', year: 2024, color: 'Guards Red',
        mileage: '2,300 km', price: 5100000, image: 'https://images.unsplash.com/photo-1614162692292-7ac56d7f7f1e?w=400',
        category: 'Track Weapon', engine: '4.0L Flat-6', horsepower: 518
      },
      {
        id: 'v6', name: 'Mercedes-AMG GT 63 S', year: 2024, color: 'Obsidian Black',
        mileage: '4,200 km', price: 3800000, image: 'https://images.unsplash.com/photo-1618843479313-40f8afb4b4d8?w=400',
        category: 'Super Saloon', engine: '4.0L V8 Biturbo', horsepower: 630
      },
      {
        id: 'v7', name: 'McLaren 720S', year: 2023, color: 'Glacier White',
        mileage: '1,800 km', price: 6400000, image: 'https://images.unsplash.com/photo-1621135802920-133df287f89c?w=400',
        category: 'Supercar', engine: '4.0L V8 Twin-Turbo', horsepower: 710
      },
      {
        id: 'v8', name: 'Aston Martin DBS Superleggera', year: 2024, color: 'Magnetic Silver',
        mileage: '2,900 km', price: 5600000, image: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=400',
        category: 'Grand Tourer', engine: '5.2L V12 Twin-Turbo', horsepower: 715
      }
    ];
  }

  // ── Mutable Vehicle Catalog ─────────────────────────────

  function seedVehiclesData() {
    const existing = getSync(KEYS.VEHICLES_DATA);
    if (!existing || !Array.isArray(existing) || existing.length === 0) {
      const seed = getSeedVehicles();
      setSync(KEYS.VEHICLES_DATA, seed);
    }
  }

  function getVehicles() {
    let vehicles = getSync(KEYS.VEHICLES_DATA);
    if (!vehicles || !Array.isArray(vehicles) || vehicles.length === 0) {
      vehicles = getSeedVehicles();
      setSync(KEYS.VEHICLES_DATA, vehicles);
    }
    return vehicles;
  }

  function addVehicle(vehicleData) {
    const vehicles = getVehicles();
    const newVehicle = {
      id: 'v_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
      ...vehicleData,
      createdAt: new Date().toISOString()
    };
    vehicles.push(newVehicle);
    setSync(KEYS.VEHICLES_DATA, vehicles);
    set(KEYS.VEHICLES_DATA, vehicles);
    return newVehicle;
  }

  function updateVehicle(vehicleId, updates) {
    const vehicles = getVehicles();
    const index = vehicles.findIndex(v => v.id === vehicleId);
    if (index !== -1) {
      vehicles[index] = { ...vehicles[index], ...updates };
      setSync(KEYS.VEHICLES_DATA, vehicles);
      set(KEYS.VEHICLES_DATA, vehicles);
      return vehicles[index];
    }
    return null;
  }

  function deleteVehicle(vehicleId) {
    const vehicles = getVehicles();
    const filtered = vehicles.filter(v => v.id !== vehicleId);
    setSync(KEYS.VEHICLES_DATA, filtered);
    set(KEYS.VEHICLES_DATA, filtered);
  }

  // ── Auction Rooms ───────────────────────────────────────

  function getAuctionRooms() {
    let rooms = getSync(KEYS.AUCTIONS);
    if (!rooms || !Array.isArray(rooms) || rooms.length === 0) {
      rooms = [
        {
          id: 'room_1', name: 'Supercar Showdown', status: 'live',
          startTime: new Date(Date.now() - 3600000).toISOString(),
          endTime: new Date(Date.now() + 7200000).toISOString(),
          vehicleIds: ['v1', 'v3', 'v5', 'v7'],
          description: "The world's most exotic supercars battle it out"
        },
        {
          id: 'room_2', name: 'Ultra Luxury Collection', status: 'upcoming',
          startTime: new Date(Date.now() + 86400000).toISOString(),
          endTime: new Date(Date.now() + 93600000).toISOString(),
          vehicleIds: ['v2', 'v4', 'v8'],
          description: 'Exclusive luxury vehicles for the discerning collector'
        },
        {
          id: 'room_3', name: 'Performance Elite', status: 'upcoming',
          startTime: new Date(Date.now() + 172800000).toISOString(),
          endTime: new Date(Date.now() + 180000000).toISOString(),
          vehicleIds: ['v6', 'v5'],
          description: 'High-performance machines that push boundaries'
        }
      ];
      setSync(KEYS.AUCTIONS, rooms);
    }
    return rooms;
  }

  function removeVehicleFromRoom(roomId, vehicleId) {
    const rooms = getAuctionRooms();
    const index = rooms.findIndex(r => r.id === roomId);
    if (index !== -1) {
      rooms[index].vehicleIds = rooms[index].vehicleIds.filter(id => id !== vehicleId);
      setSync(KEYS.AUCTIONS, rooms);
      set(KEYS.AUCTIONS, rooms);
      return rooms[index];
    }
    return null;
  }

  function updateAuctionRoom(roomId, updates) {
    const rooms = getAuctionRooms();
    const index = rooms.findIndex(r => r.id === roomId);
    if (index !== -1) {
      rooms[index] = { ...rooms[index], ...updates };
      setSync(KEYS.AUCTIONS, rooms);
      set(KEYS.AUCTIONS, rooms);
      return rooms[index];
    }
    return null;
  }

  function addAuctionRoom(roomData) {
    const rooms = getAuctionRooms();
    const newRoom = {
      id: 'room_' + Date.now(),
      ...roomData,
      createdAt: new Date().toISOString()
    };
    rooms.push(newRoom);
    setSync(KEYS.AUCTIONS, rooms);
    set(KEYS.AUCTIONS, rooms);
    return newRoom;
  }

  function deleteAuctionRoom(roomId) {
    const rooms = getAuctionRooms();
    const filtered = rooms.filter(r => r.id !== roomId);
    setSync(KEYS.AUCTIONS, filtered);
    set(KEYS.AUCTIONS, filtered);
  }

  // ── Bids ────────────────────────────────────────────────

  function getBids(auctionId) {
    const allBids = getSync(KEYS.BIDS) || {};
    return allBids[auctionId] || [];
  }

  function placeBid(auctionId, vehicleId, userId, amount, userName) {
    const allBids = getSync(KEYS.BIDS) || {};
    if (!allBids[auctionId]) allBids[auctionId] = [];

    const bid = {
      id: 'bid_' + Date.now(),
      auctionId,
      vehicleId,
      userId,
      userName,
      amount,
      timestamp: new Date().toISOString()
    };

    allBids[auctionId].push(bid);
    setSync(KEYS.BIDS, allBids);
    set(KEYS.BIDS, allBids);
    return bid;
  }

  function getHighestBid(auctionId, vehicleId) {
    const bids = getBids(auctionId);
    const vehicleBids = bids.filter(b => b.vehicleId === vehicleId);
    if (vehicleBids.length === 0) return null;
    return vehicleBids.reduce((max, bid) => bid.amount > max.amount ? bid : max, vehicleBids[0]);
  }

  // ── Reservations ────────────────────────────────────────

  function getReservations(userId) {
    const allReservations = getSync(KEYS.RESERVATIONS) || {};
    return allReservations[userId] || [];
  }

  function reserveVehicle(userId, vehicleId, amount) {
    const allReservations = getSync(KEYS.RESERVATIONS) || {};
    if (!allReservations[userId]) allReservations[userId] = [];

    const reservation = {
      id: 'res_' + Date.now(),
      userId,
      vehicleId,
      reservedAt: new Date().toISOString(),
      paid40: false,
      paid40Date: null,
      amountPaid: 0,
      totalAmount: amount
    };

    allReservations[userId].push(reservation);
    setSync(KEYS.RESERVATIONS, allReservations);
    set(KEYS.RESERVATIONS, allReservations);
    return reservation;
  }

  function updateReservation(userId, reservationId, updates) {
    const allReservations = getSync(KEYS.RESERVATIONS) || {};
    const reservations = allReservations[userId] || [];
    const index = reservations.findIndex(r => r.id === reservationId);
    if (index !== -1) {
      reservations[index] = { ...reservations[index], ...updates };
      allReservations[userId] = reservations;
      setSync(KEYS.RESERVATIONS, allReservations);
      set(KEYS.RESERVATIONS, allReservations);
      return reservations[index];
    }
    return null;
  }

  function removeReservation(userId, reservationId) {
    const allReservations = getSync(KEYS.RESERVATIONS) || {};
    const reservations = allReservations[userId] || [];
    allReservations[userId] = reservations.filter(r => r.id !== reservationId);
    setSync(KEYS.RESERVATIONS, allReservations);
    set(KEYS.RESERVATIONS, allReservations);
  }

  // ── Invoices ────────────────────────────────────────────

  function getInvoices(userId) {
    const allInvoices = getSync(KEYS.INVOICES) || {};
    return allInvoices[userId] || [];
  }

  function createInvoice(userId, invoiceData) {
    const allInvoices = getSync(KEYS.INVOICES) || {};
    if (!allInvoices[userId]) allInvoices[userId] = [];

    const invoice = {
      id: 'INV-' + Date.now().toString(36).toUpperCase(),
      userId,
      ...invoiceData,
      createdAt: new Date().toISOString(),
      dueDate: new Date(Date.now() + 7 * 86400000).toISOString(),
      status: 'pending',
      taxRate: 0.15
    };

    allInvoices[userId].push(invoice);
    setSync(KEYS.INVOICES, allInvoices);
    set(KEYS.INVOICES, allInvoices);
    return invoice;
  }

  function updateInvoice(userId, invoiceId, updates) {
    const allInvoices = getSync(KEYS.INVOICES) || {};
    const invoices = allInvoices[userId] || [];
    const index = invoices.findIndex(i => i.id === invoiceId);
    if (index !== -1) {
      invoices[index] = { ...invoices[index], ...updates };
      allInvoices[userId] = invoices;
      setSync(KEYS.INVOICES, allInvoices);
      set(KEYS.INVOICES, allInvoices);
      return invoices[index];
    }
    return null;
  }

  // ── Public API ──────────────────────────────────────────

  return {
    init,
    KEYS,
    get, set, remove, getSync, setSync,
    getUsers, getUsersAsync, saveUsers, findUserByEmail, findUserByEmailAsync, createUser, updateUser,
    getAllUsers, deleteUser, getUserCount,
    isAdminEmail,
    getCurrentUser, setCurrentUser, clearCurrentUser,
    getDeposit, setDeposit,
    getSeedVehicles, getVehicles, addVehicle, updateVehicle, deleteVehicle,
    getAuctionRooms, updateAuctionRoom, removeVehicleFromRoom, addAuctionRoom, deleteAuctionRoom,
    getBids, placeBid, getHighestBid,
    getReservations, reserveVehicle, updateReservation, removeReservation,
    getInvoices, createInvoice, updateInvoice
  };
})();
