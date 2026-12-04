/* ============================================================
   ParkPoint – script.js
   SPA navigation, Leaflet maps, Geolocation API,
   live tracking with Haversine distance & compass bearing
   ============================================================ */

(() => {
  'use strict';

  // ── Configuration & Constants ──────────────────────────────
  const STORAGE_KEY = 'parkpoint_v1';
  const RING_CIRCUMFERENCE = 2 * Math.PI * 90; // SVG circle r = 90
  const MAX_RING_DISTANCE = 500; // meters

  const LPU_CENTER = { lat: 31.2546, lng: 75.7033 };

  const LOT_COORDS = {
    'Lot A': { lat: 31.2560, lng: 75.7005, label: 'Lot A — Main Gate Parking' },
    'Lot B': { lat: 31.2540, lng: 75.7055, label: 'Lot B — Block 34 Parking' },
    'Lot C': { lat: 31.2525, lng: 75.7020, label: 'Lot C — Uni Mall Parking' },
  };

  // ── Application State ──────────────────────────────────────
  let selectedLot = '';
  let watchId = null;
  let toastTimer = null;

  // Map instances
  let mapPreview = null;
  let mapLots = null;
  let mapZone = null;
  let mapTrack = null;

  // Dynamic map layers
  let zoneMarker = null;
  let zonePinnedMarker = null;
  let userMarker = null;
  let userAccuracyCircle = null;
  let vehicleMarker = null;
  let routeLine = null;

  // ── Safe Storage Helpers ───────────────────────────────────
  function getSavedSpot() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveSpot(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch {
      showToast('Unable to save location in browser storage.');
      return false;
    }
  }

  function clearSavedSpot() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors on clear
    }
  }

  // ── Custom Leaflet Icons ───────────────────────────────────
  function createIcon(emoji, bgColor) {
    return L.divIcon({
      className: '',
      html: `<div style="
        background:${bgColor};
        width:36px;height:36px;
        border-radius:50%;
        display:flex;align-items:center;justify-content:center;
        font-size:18px;
        border:3px solid #fff;
        box-shadow:0 2px 8px rgba(0,0,0,.45);
      ">${emoji}</div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
      popupAnchor: [0, -20],
    });
  }

  const iconVehicle = createIcon('🏍️', '#FF6B2C');
  const iconUser    = createIcon('🧑', '#3b82f6');
  const iconLotA    = createIcon('🅰️', '#FF6B2C');
  const iconLotB    = createIcon('🅱️', '#FF6B2C');
  const iconLotC    = createIcon('©️',  '#FF6B2C');
  const iconPin     = createIcon('📌', '#22c55e');

  const lotIcons = { 'Lot A': iconLotA, 'Lot B': iconLotB, 'Lot C': iconLotC };

  // ── DOM Cache ──────────────────────────────────────────────
  const $ = (sel) => document.querySelector(sel);
  const screens = document.querySelectorAll('.screen');

  // Screen 1
  const activeBanner = $('#active-spot-banner');
  const activeSpotText = $('#active-spot-text');
  const btnSave = $('#btn-save-location');
  const btnFind = $('#btn-find-vehicle');

  // Screen 2
  const lotCards = document.querySelectorAll('.lot-card');

  // Screen 3
  const lotTitle = $('#selected-lot-title');
  const zoneSelect = $('#zone-input');
  const zoneCustom = $('#zone-custom');
  const btnPin = $('#btn-pin-location');
  const saveSuccess = $('#save-success');

  // Screen 4
  const headingZone = $('#heading-zone-name');
  const savedLotInfo = $('#saved-lot-info');
  const distanceValue = $('#distance-value');
  const bearingValue = $('#bearing-value');
  const ringProgress = $('#ring-progress');
  const liveCoords = $('#live-coords');
  const savedCoords = $('#saved-coords');
  const btnFound = $('#btn-found');

  // Screen 5
  const btnYes = $('#btn-yes');
  const btnNo = $('#btn-no');
  const feedbackThanks = $('#feedback-thanks');
  const btnClear = $('#btn-clear');

  // Toast
  const toast = $('#toast');
  const toastMsg = $('#toast-msg');

  // ── Landing Status Sync ────────────────────────────────────
  function syncLandingStatus() {
    const saved = getSavedSpot();
    if (saved) {
      activeBanner.classList.remove('hidden');
      activeSpotText.textContent = `Pinned: ${saved.lot} (${saved.zone})`;
      btnFind.classList.remove('btn-secondary');
      btnFind.classList.add('btn-accent');
    } else {
      activeBanner.classList.add('hidden');
      btnFind.classList.remove('btn-accent');
      btnFind.classList.add('btn-secondary');
    }
  }

  // ── Leaflet Map Factory ────────────────────────────────────
  function initMap(elementId, center, zoom, opts = {}) {
    const map = L.map(elementId, {
      center: [center.lat, center.lng],
      zoom,
      zoomControl: false,
      attributionControl: true,
      ...opts,
    });

    map.attributionControl.setPrefix(false);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    if (opts.dragging !== false) {
      L.control.zoom({ position: 'bottomright' }).addTo(map);
    }

    return map;
  }

  function refreshMap(map) {
    if (map) {
      setTimeout(() => map.invalidateSize(), 150);
    }
  }

  // ── SPA Navigation ─────────────────────────────────────────
  function stopTracking() {
    if (watchId !== null) {
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
    }
  }

  function navigateTo(id) {
    if (id !== 'screen-find') {
      stopTracking();
    }

    if (id === 'screen-landing') {
      syncLandingStatus();
    }

    screens.forEach((s) => {
      s.classList.remove('active');
      const inner = s.querySelector('.screen-inner');
      if (inner) inner.style.animation = 'none';
    });

    const target = document.getElementById(id);
    if (!target) return;

    requestAnimationFrame(() => {
      const inner = target.querySelector('.screen-inner');
      if (inner) inner.style.animation = '';
      target.classList.add('active');

      if (id === 'screen-landing')     refreshMap(mapPreview);
      if (id === 'screen-select-area') refreshMap(mapLots);
      if (id === 'screen-save-zone')   refreshMap(mapZone);
      if (id === 'screen-find')        refreshMap(mapTrack);
    });
  }

  // ── Toast Notification ─────────────────────────────────────
  function showToast(msg, duration = 3200) {
    clearTimeout(toastTimer);
    toastMsg.textContent = msg;
    toast.classList.remove('hidden');

    requestAnimationFrame(() => toast.classList.add('show'));

    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.classList.add('hidden'), 300);
    }, duration);
  }

  // ── Global Back Button Listener ────────────────────────────
  document.addEventListener('click', (e) => {
    const back = e.target.closest('.back-btn');
    if (back) navigateTo(back.dataset.target);
  });

  // ── Map Initializers ───────────────────────────────────────
  function initPreviewMap() {
    if (typeof L === 'undefined') return;
    mapPreview = initMap('map-preview', LPU_CENTER, 15, {
      dragging: false,
      scrollWheelZoom: false,
      touchZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
    });

    Object.entries(LOT_COORDS).forEach(([name, coord]) => {
      L.marker([coord.lat, coord.lng], { icon: lotIcons[name] })
        .addTo(mapPreview)
        .bindPopup(coord.label);
    });
  }

  function initLotsMap() {
    if (typeof L === 'undefined') return;
    mapLots = initMap('map-lots', LPU_CENTER, 16);

    Object.entries(LOT_COORDS).forEach(([name, coord]) => {
      const marker = L.marker([coord.lat, coord.lng], { icon: lotIcons[name] })
        .addTo(mapLots)
        .bindPopup(`<b>${coord.label}</b><br/>Tap to select`);

      marker.on('click', () => {
        selectedLot = name;
        lotTitle.textContent = name;
        openZoneScreen();
      });
    });
  }

  function initOrUpdateZoneMap() {
    if (typeof L === 'undefined') return;
    const coord = LOT_COORDS[selectedLot] || LPU_CENTER;

    if (!mapZone) {
      mapZone = initMap('map-zone', coord, 18);
    } else {
      mapZone.setView([coord.lat, coord.lng], 18);
    }

    if (zoneMarker) mapZone.removeLayer(zoneMarker);
    if (zonePinnedMarker) {
      mapZone.removeLayer(zonePinnedMarker);
      zonePinnedMarker = null;
    }

    zoneMarker = L.marker([coord.lat, coord.lng], { icon: lotIcons[selectedLot] || iconPin })
      .addTo(mapZone)
      .bindPopup(`<b>${selectedLot}</b>`)
      .openPopup();

    refreshMap(mapZone);
  }

  function openZoneScreen() {
    navigateTo('screen-save-zone');
    initOrUpdateZoneMap();
  }

  function initOrUpdateTrackMap(savedLat, savedLng) {
    if (typeof L === 'undefined') return;

    if (!mapTrack) {
      mapTrack = initMap('map-track', { lat: savedLat, lng: savedLng }, 17);
    } else {
      mapTrack.setView([savedLat, savedLng], 17);
    }

    // Clear previous layers
    [vehicleMarker, userMarker, userAccuracyCircle, routeLine].forEach((layer) => {
      if (layer) mapTrack.removeLayer(layer);
    });
    vehicleMarker = userMarker = userAccuracyCircle = routeLine = null;

    vehicleMarker = L.marker([savedLat, savedLng], { icon: iconVehicle })
      .addTo(mapTrack)
      .bindPopup('<b>Your Vehicle 🏍️</b>')
      .openPopup();

    routeLine = L.polyline([], {
      color: '#FF6B2C',
      weight: 4,
      opacity: 0.85,
      dashArray: '10, 8',
    }).addTo(mapTrack);

    refreshMap(mapTrack);
  }

  function updateUserOnMap(lat, lng, accuracy, savedLat, savedLng) {
    if (!mapTrack) return;

    if (!userMarker) {
      userMarker = L.marker([lat, lng], { icon: iconUser })
        .addTo(mapTrack)
        .bindPopup('<b>You 🧑</b>');
    } else {
      userMarker.setLatLng([lat, lng]);
    }

    if (!userAccuracyCircle) {
      userAccuracyCircle = L.circle([lat, lng], {
        radius: accuracy,
        color: '#3b82f6',
        fillColor: '#3b82f6',
        fillOpacity: 0.12,
        weight: 1,
      }).addTo(mapTrack);
    } else {
      userAccuracyCircle.setLatLng([lat, lng]).setRadius(accuracy);
    }

    routeLine.setLatLngs([
      [lat, lng],
      [savedLat, savedLng],
    ]);

    const bounds = L.latLngBounds([lat, lng], [savedLat, savedLng]);
    mapTrack.fitBounds(bounds.pad(0.3));
  }

  // ── Screen 1 Handlers ──────────────────────────────────────
  btnSave.addEventListener('click', () => navigateTo('screen-select-area'));

  btnFind.addEventListener('click', () => {
    const saved = getSavedSpot();
    if (!saved) {
      showToast('No vehicle location saved yet. Pin your spot first!');
      return;
    }
    openFindScreen();
  });

  // ── Screen 2 Handlers ──────────────────────────────────────
  lotCards.forEach((card) => {
    card.addEventListener('click', () => {
      selectedLot = card.dataset.lot;
      lotTitle.textContent = selectedLot;
      openZoneScreen();
    });
  });

  // ── Screen 3 Handlers ──────────────────────────────────────
  btnPin.addEventListener('click', () => {
    const zone = zoneCustom.value.trim() || zoneSelect.value;
    if (!zone) {
      showToast('Please select a zone or enter a custom landmark.');
      return;
    }

    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by your browser.');
      return;
    }

    btnPin.disabled = true;
    btnPin.textContent = 'Acquiring GPS…';

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const data = {
          lot: selectedLot,
          zone,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
          ts: Date.now(),
        };

        if (!saveSpot(data)) {
          resetPinButton();
          return;
        }

        if (mapZone) {
          zonePinnedMarker = L.marker([data.lat, data.lng], { icon: iconPin })
            .addTo(mapZone)
            .bindPopup(`<b>📌 Pinned!</b><br/>±${data.accuracy}m accuracy`)
            .openPopup();
        }

        saveSuccess.classList.remove('hidden');
        setTimeout(() => {
          saveSuccess.classList.add('hidden');
          resetPinButton();
          zoneSelect.selectedIndex = 0;
          zoneCustom.value = '';
          navigateTo('screen-landing');
        }, 1800);
      },
      (err) => {
        resetPinButton();
        if (err.code === 1) {
          showToast('Location permission denied. Enable GPS in browser settings.', 4500);
        } else if (err.code === 3) {
          showToast('GPS request timed out. Move to an open area and retry.');
        } else {
          showToast('Unable to determine GPS position. Please try again.');
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });

  function resetPinButton() {
    btnPin.disabled = false;
    btnPin.innerHTML = '<span class="btn-icon" aria-hidden="true">📌</span> Pin My Location';
  }

  // ── Screen 4 Handlers & Live Tracking ──────────────────────
  function openFindScreen() {
    const data = getSavedSpot();
    if (!data) return;

    headingZone.textContent = `Heading to ${data.zone}`;
    savedLotInfo.textContent = `${data.lot} · Saved ${timeAgo(data.ts)}`;
    savedCoords.textContent = `Saved: ${data.lat.toFixed(6)}, ${data.lng.toFixed(6)}`;
    liveCoords.textContent = 'Live: Acquiring GPS…';
    distanceValue.textContent = '-- m';
    bearingValue.textContent = 'Locating…';
    distanceValue.style.color = '';
    setRing(1, '#ef4444');

    navigateTo('screen-find');
    initOrUpdateTrackMap(data.lat, data.lng);
    startTracking(data.lat, data.lng);
  }

  function startTracking(savedLat, savedLng) {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by your browser.');
      return;
    }

    stopTracking();

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude: lat, longitude: lng, accuracy } = pos.coords;
        liveCoords.textContent = `Live: ${lat.toFixed(6)}, ${lng.toFixed(6)} (±${Math.round(accuracy)}m)`;

        const dist = haversine(lat, lng, savedLat, savedLng);
        const bearing = getCompassDirection(lat, lng, savedLat, savedLng);

        updateDistance(dist, bearing);
        updateUserOnMap(lat, lng, accuracy, savedLat, savedLng);
      },
      (err) => {
        if (err.code === 1) {
          showToast('Location permission denied. Enable GPS to track distance.', 4500);
        }
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 }
    );
  }

  function updateDistance(meters, compassDir) {
    const formatted = meters < 10 ? meters.toFixed(1) : Math.round(meters);
    distanceValue.textContent = `${formatted} m`;
    bearingValue.textContent = meters <= 5 ? 'You are here!' : `Head ${compassDir}`;

    let color = '#ef4444'; // > 50m
    if (meters <= 10) color = '#22c55e';
    else if (meters <= 50) color = '#facc15';

    const ratio = Math.min(meters / MAX_RING_DISTANCE, 1);
    setRing(ratio, color);
    distanceValue.style.color = color;
  }

  function setRing(ratio, color) {
    ringProgress.style.strokeDashoffset = RING_CIRCUMFERENCE * ratio;
    ringProgress.style.stroke = color;
  }

  // ── Geodesic Math (Haversine & Initial Bearing) ────────────
  function haversine(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = (deg) => (deg * Math.PI) / 180;

    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;

    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function getCompassDirection(lat1, lon1, lat2, lon2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const toDeg = (rad) => (rad * 180) / Math.PI;

    const dLon = toRad(lon2 - lon1);
    const y = Math.sin(dLon) * Math.cos(toRad(lat2));
    const x =
      Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
      Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);

    const bearing = (toDeg(Math.atan2(y, x)) + 360) % 360;
    const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return directions[Math.round(bearing / 45) % 8];
  }

  // ── Screen 5 Handlers ──────────────────────────────────────
  btnFound.addEventListener('click', () => navigateTo('screen-feedback'));

  function handleFeedback(isPositive) {
    btnYes.disabled = true;
    btnNo.disabled = true;
    feedbackThanks.classList.remove('hidden');
    if (!isPositive) {
      feedbackThanks.textContent = 'Thanks! We will work on improving GPS accuracy.';
    } else {
      feedbackThanks.textContent = 'Thanks for your feedback!';
    }
  }

  btnYes.addEventListener('click', () => handleFeedback(true));
  btnNo.addEventListener('click', () => handleFeedback(false));

  btnClear.addEventListener('click', () => {
    clearSavedSpot();
    feedbackThanks.classList.add('hidden');
    btnYes.disabled = false;
    btnNo.disabled = false;
    navigateTo('screen-landing');
  });

  // ── Formatting Helpers ─────────────────────────────────────
  function timeAgo(ts) {
    const mins = Math.floor((Date.now() - ts) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  }

  // ── Bootstrap ──────────────────────────────────────────────
  syncLandingStatus();
  initPreviewMap();
  initLotsMap();
})();