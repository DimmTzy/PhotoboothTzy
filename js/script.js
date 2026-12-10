/**
 * PhotoBoothTzy - Script utama
 * Semua pemrosesan foto berjalan di sisi klien (browser).
 */
(() => {
  'use strict';

  // =========================
  // KONSTANTA & STATE
  // =========================
  const PAGES = {
    lobby: document.getElementById('page-lobby'),
    studio: document.getElementById('page-studio'),
    result: document.getElementById('page-result'),
  };

  const video = document.getElementById('video');
  const cameraViewport = document.getElementById('camera-viewport');
  const countdownOverlay = document.getElementById('countdown-overlay');
  const countdownNumber = document.getElementById('countdown-number');
  const flashOverlay = document.getElementById('flash-overlay');
  const cameraError = document.getElementById('camera-error');
  const cameraErrorTitle = document.getElementById('camera-error-title');
  const cameraErrorMessage = document.getElementById('camera-error-message');
  const progressText = document.getElementById('progress-text');
  const controlsHint = document.getElementById('controls-hint');
  const thumbStrip = document.getElementById('thumb-strip');
  const stripPreview = document.getElementById('strip-preview');
  const workCanvas = document.getElementById('work-canvas');

  const btnStart = document.getElementById('btn-start');
  const btnBackLobby = document.getElementById('btn-back-lobby');
  const btnCapture = document.getElementById('btn-capture');
  const btnRetryCamera = document.getElementById('btn-retry-camera');
  const btnDownload = document.getElementById('btn-download');
  const btnRetake = document.getElementById('btn-retake');
  const btnNewSession = document.getElementById('btn-new-session');

  const countOptions = document.getElementById('count-options');
  const frameOptions = document.getElementById('frame-options');
  const filterOptions = document.getElementById('filter-options');

  const metaCount = document.getElementById('meta-count');
  const metaFrame = document.getElementById('meta-frame');
  const metaFilter = document.getElementById('meta-filter');

  const FRAME_NAMES = {
    minimalis: 'Minimalis Putih',
    pastel: 'Pastel',
    retro: 'Retro Film',
    elegan: 'Hitam Elegan',
    neon: 'Neon Glow',
    sakura: 'Sakura',
    ocean: 'Ocean',
    sunset: 'Sunset',
    doodle: 'Doodle Fun',
  };

  const FILTER_NAMES = {
    normal: 'Normal',
    vintage: 'Vintage',
    bw: 'Hitam-Putih',
    sepia: 'Sepia',
    beauty: 'Bright/Soft Beauty',
  };

  // CSS filter untuk preview video dan ctx.filter untuk canvas (syntax sama)
  const FILTERS = {
    normal: 'none',
    vintage: 'sepia(0.35) contrast(1.1) saturate(0.8) brightness(0.95) hue-rotate(-8deg)',
    bw: 'grayscale(1) contrast(1.12)',
    sepia: 'sepia(1) saturate(0.88) contrast(1.05)',
    beauty: 'brightness(1.08) contrast(0.95) saturate(1.15)',
  };

  const state = {
    photoCount: 3,
    frame: 'minimalis',
    filter: 'normal',
    photos: [],        // dataURL hasil jepretan
    stream: null,
    isCapturing: false,
    isCountingDown: false,
  };

  // =========================
  // UTILITAS
  // =========================
  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function formatDateID(date) {
    const bulan = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    return `${date.getDate()} ${bulan[date.getMonth()]} ${date.getFullYear()}`;
  }

  function getFilterCSS(key) {
    return FILTERS[key] || 'none';
  }

  function setActiveOption(container, selector, dataAttr, value) {
    const items = container.querySelectorAll(selector);
    items.forEach((item) => {
      const isActive = item.dataset[dataAttr] === String(value);
      item.classList.toggle('is-selected', isActive);
      item.setAttribute('aria-checked', String(isActive));
    });
  }

  // =========================
  // NAVIGASI HALAMAN (SPA)
  // =========================
  function showPage(name) {
    Object.keys(PAGES).forEach((key) => {
      const page = PAGES[key];
      const active = key === name;
      page.classList.toggle('page-active', active);
      page.hidden = !active;
    });

    // Scroll ke atas agar nyaman di HP
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // =========================
  // PILIHAN LOBBY
  // =========================
  function bindLobbyOptions() {
    countOptions.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-count]');
      if (!btn) return;
      state.photoCount = parseInt(btn.dataset.count, 10);
      setActiveOption(countOptions, '[data-count]', 'count', state.photoCount);
    });

    frameOptions.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-frame]');
      if (!btn) return;
      state.frame = btn.dataset.frame;
      setActiveOption(frameOptions, '[data-frame]', 'frame', state.frame);
    });
  }

  // =========================
  // FILTER
  // =========================
  function bindFilterOptions() {
    filterOptions.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter]');
      if (!btn) return;
      state.filter = btn.dataset.filter;
      setActiveOption(filterOptions, '[data-filter]', 'filter', state.filter);
      applyFilterToPreview();
    });
  }

  function applyFilterToPreview() {
    const css = getFilterCSS(state.filter);
    video.style.filter = css === 'none' ? 'none' : css;
  }
  // =========================
  // KAMERA
  // =========================
  async function startCamera() {
    hideCameraError();

    // Cek dukungan browser
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showCameraError({ name: 'NotSupportedError' });
      return false;
    }

    // Jika sudah ada stream aktif, pakai lagi
    if (state.stream && state.stream.getTracks().some((t) => t.readyState === 'live')) {
      video.srcObject = state.stream;
      applyFilterToPreview();
      await video.play().catch(() => {});
      return true;
    }

    stopCamera();

    const constraints = {
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: 'user',
      },
      audio: false,
    };

    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      state.stream = stream;
      video.srcObject = stream;
      applyFilterToPreview();
      await video.play();
      return true;
    } catch (err) {
      // Coba lagi dengan constraint lebih longgar
      if (err && (err.name === 'OverconstrainedError' || err.name === 'ConstraintNotSatisfiedError')) {
        try {
          const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          state.stream = fallbackStream;
          video.srcObject = fallbackStream;
          applyFilterToPreview();
          await video.play();
          return true;
        } catch (fallbackErr) {
          showCameraError(fallbackErr);
          return false;
        }
      }
      showCameraError(err);
      return false;
    }
  }

  function stopCamera() {
    if (state.stream) {
      state.stream.getTracks().forEach((track) => track.stop());
      state.stream = null;
    }
    video.srcObject = null;
  }

  function showCameraError(err) {
    const name = err && err.name ? err.name : '';
    let title = 'Kamera tidak bisa diakses';
    let message = 'Terjadi kendala saat mengakses kamera. Coba periksa izin browser kamu.';

    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      title = 'Izin kamera ditolak';
      message = 'Kamu menolak akses kamera. Izinkan akses kamera di pengaturan browser, lalu tekan "Coba lagi".';
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      title = 'Kamera tidak ditemukan';
      message = 'Perangkat kamera tidak terdeteksi. Pastikan kamera terpasang dan tidak dipakai aplikasi lain.';
    } else if (name === 'NotReadableError' || name === 'TrackStartError') {
      title = 'Kamera sedang dipakai';
      message = 'Kamera tidak bisa dibuka karena sedang digunakan aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.';
    } else if (name === 'SecurityError') {
      title = 'Akses kamera diblokir';
      message = 'Browser memblokir akses kamera. Pastikan kamu membuka halaman ini melalui HTTPS atau localhost.';
    } else if (name === 'NotSupportedError') {
      title = 'Kamera tidak didukung';
      message = 'Browser kamu belum mendukung akses kamera. Coba gunakan browser terbaru seperti Chrome, Edge, atau Safari.';
    } else if (!window.isSecureContext) {
      title = 'Koneksi tidak aman';
      message = 'Akses kamera butuh koneksi aman (HTTPS) atau localhost. Buka halaman ini lewat HTTPS/localhost lalu coba lagi.';
    }

    cameraErrorTitle.textContent = title;
    cameraErrorMessage.textContent = message;
    cameraError.hidden = false;
    cameraViewport.classList.add('has-error');
  }

  function hideCameraError() {
    cameraError.hidden = true;
    cameraViewport.classList.remove('has-error');
  }
  // =========================
  // THUMBNAIL & PROGRESS
  // =========================
  function renderThumbSlots() {
    thumbStrip.innerHTML = '';
    for (let i = 0; i < state.photoCount; i++) {
      const slot = document.createElement('div');
      slot.className = 'thumb-slot';
      slot.dataset.index = String(i);

      const placeholder = document.createElement('div');
      placeholder.className = 'thumb-placeholder';
      placeholder.innerHTML = `
        <span class="thumb-num">${i + 1}</span>
        <span>Belum ada</span>
      `;
      slot.appendChild(placeholder);
      thumbStrip.appendChild(slot);
    }
  }

  function updateThumb(index, dataUrl) {
    const slot = thumbStrip.querySelector(`[data-index="${index}"]`);
    if (!slot) return;

    let img = slot.querySelector('img');
    if (!img) {
      img = document.createElement('img');
      img.alt = `Foto ${index + 1}`;
      slot.appendChild(img);
    }
    img.src = dataUrl;
    slot.classList.add('filled');
  }

  function highlightThumb(index) {
    const slots = thumbStrip.querySelectorAll('.thumb-slot');
    slots.forEach((slot, i) => {
      slot.classList.toggle('active', i === index);
    });
  }

  function updateProgress(current, total) {
    const safeCurrent = Math.min(current, total);
    progressText.textContent = `Foto ${safeCurrent} dari ${total}`;
  }

  function resetSessionPhotos() {
    state.photos = [];
    renderThumbSlots();
    highlightThumb(0);
    updateProgress(1, state.photoCount);
    controlsHint.textContent = 'Pilih filter, lalu tekan tombol kamera';
  }

  // =========================
  // CAPTURE FOTO
  // =========================
  function getCropRect(videoW, videoH, targetAspect) {
    // Hitung crop center agar rasio sesuai target (4:3)
    let sw = videoW;
    let sh = Math.round(videoW / targetAspect);

    if (sh > videoH) {
      sh = videoH;
      sw = Math.round(videoH * targetAspect);
    }

    const sx = Math.round((videoW - sw) / 2);
    const sy = Math.round((videoH - sh) / 2);
    return { sx, sy, sw, sh };
  }

  function captureFrame() {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) {
      throw new Error('Video belum siap.');
    }

    const targetAspect = 4 / 3;
    const { sx, sy, sw, sh } = getCropRect(vw, vh, targetAspect);

    // Resolusi output: pakai lebar crop asli (dibatasi agar tetap tajam & ringan)
    const maxW = 1600;
    const outW = Math.min(sw, maxW);
    const outH = Math.round(outW / targetAspect);

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');

    // Terapkan filter yang sama dengan preview
    const filter = getFilterCSS(state.filter);
    ctx.filter = filter === 'none' ? 'none' : filter;

    // Mirror horizontal agar hasil sama dengan preview
    ctx.save();
    ctx.translate(outW, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
    ctx.restore();

    return canvas.toDataURL('image/png');
  }

  async function runCountdown(seconds) {
    countdownOverlay.classList.add('show');
    countdownOverlay.setAttribute('aria-hidden', 'false');

    for (let i = seconds; i >= 1; i--) {
      countdownNumber.textContent = String(i);
      // Restart animasi angka
      countdownNumber.style.animation = 'none';
      // paksa reflow
      void countdownNumber.offsetHeight;
      countdownNumber.style.animation = '';
      await sleep(1000);
      if (!state.isCapturing) break; // dibatalkan
    }

    countdownOverlay.classList.remove('show');
    countdownOverlay.setAttribute('aria-hidden', 'true');
  }

  function triggerFlash() {
    flashOverlay.classList.remove('fire');
    // paksa reflow agar animasi bisa diputar ulang
    void flashOverlay.offsetHeight;
    flashOverlay.classList.add('fire');
  }

  async function startCaptureSequence() {
    if (state.isCapturing) return;
    if (!state.stream || !state.stream.getTracks().some((t) => t.readyState === 'live')) {
      showCameraError({ name: 'NotFoundError' });
      return;
    }
    if (video.readyState < 2) {
      controlsHint.textContent = 'Tunggu sebentar, kamera sedang menyiapkan...';
      try {
        await video.play();
      } catch (e) {
        // ignore, will be checked below
      }
      if (video.readyState < 2) {
        controlsHint.textContent = 'Kamera belum siap. Coba lagi ya.';
        return;
      }
    }

    state.isCapturing = true;
    state.photos = [];
    renderThumbSlots();
    btnCapture.disabled = true;
    btnBackLobby.disabled = true;
    disableOptionButtons(true);

    const total = state.photoCount;

    for (let i = 0; i < total; i++) {
      if (!state.isCapturing) break; // user membatalkan

      highlightThumb(i);
      updateProgress(i + 1, total);
      controlsHint.textContent = i === 0
        ? 'Siap... lihat ke kamera!'
        : `Siap untuk foto ${i + 1}...`;

      // Hitung mundur 3 detik
      state.isCountingDown = true;
      await runCountdown(3);
      state.isCountingDown = false;

      if (!state.isCapturing) break;

      // Ambil foto
      try {
        triggerFlash();
        // jeda sangat kecil agar flash terasa natural
        await sleep(120);
        const dataUrl = captureFrame();
        state.photos.push(dataUrl);
        updateThumb(i, dataUrl);
      } catch (err) {
        console.error('Gagal mengambil foto:', err);
        controlsHint.textContent = 'Gagal mengambil foto. Coba lagi.';
        state.isCapturing = false;
        btnCapture.disabled = false;
        btnBackLobby.disabled = false;
        disableOptionButtons(false);
        return;
      }

      // Jeda antar foto agar user bisa ganti pose
      if (i < total - 1) {
        controlsHint.textContent = 'Bagus! Siapkan pose berikutnya...';
        await sleep(1100);
      }
    }

    btnCapture.disabled = false;
    btnBackLobby.disabled = false;
    disableOptionButtons(false);

    if (!state.isCapturing) {
      // dibatalkan
      return;
    }

    state.isCapturing = false;

    if (state.photos.length === total) {
      controlsHint.textContent = 'Semua foto sudah diambil!';
      await sleep(600);
      await composeAndShowResult();
    }
  }

  function cancelCapture() {
    state.isCapturing = false;
    state.isCountingDown = false;
    countdownOverlay.classList.remove('show');
    btnCapture.disabled = false;
    btnBackLobby.disabled = false;
    disableOptionButtons(false);
  }

  function disableOptionButtons(disabled) {
    // Kunci pilihan filter saat memotret agar hasil konsisten per sesi
    filterOptions.querySelectorAll('button').forEach((btn) => {
      btn.disabled = disabled;
      btn.style.opacity = disabled ? '0.7' : '';
      btn.style.pointerEvents = disabled ? 'none' : '';
    });
  }
  // =========================
  // KOMPOSISI STRIP (CANVAS)
  // =========================
  function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Gagal memuat gambar.'));
      img.src = src;
    });
  }

  function getFrameConfig(key) {
    const configs = {
      minimalis: {
        name: 'Minimalis Putih',
        bg: '#FFFFFF',
        bg2: '#FFFFFF',
        panel: '#FFFFFF',
        photoBorder: '#E8E8EC',
        photoRadius: 4,
        outerRadius: 10,
        text: '#2E2E34',
        subtext: '#7C7C86',
        accent: '#DCDCE2',
        shadow: 'rgba(0,0,0,0.08)',
        showFilmHoles: false,
        footerLine: '#E6E6EA',
      },
      pastel: {
        name: 'Pastel',
        bg: '#FFDCEB',
        bg2: '#E7DCFF',
        bg3: '#DCEEFF',
        panel: 'rgba(255,255,255,0.35)',
        photoBorder: '#FFFFFF',
        photoRadius: 14,
        outerRadius: 22,
        text: '#6A4D86',
        subtext: '#8A74A0',
        accent: '#F2AFCF',
        shadow: 'rgba(138, 100, 170, 0.18)',
        showFilmHoles: false,
        footerLine: 'rgba(255,255,255,0.8)',
      },
      retro: {
        name: 'Retro Film',
        bg: '#3A2E28',
        bg2: '#4A3A31',
        panel: '#3A2E28',
        photoBorder: '#E6D8B8',
        photoRadius: 2,
        outerRadius: 8,
        text: '#F3E7C9',
        subtext: '#D8C8A0',
        accent: '#C9A86A',
        shadow: 'rgba(0,0,0,0.28)',
        showFilmHoles: true,
        footerLine: '#7A6A55',
      },
      elegan: {
        name: 'Hitam Elegan',
        bg: '#16161A',
        bg2: '#1E1E24',
        panel: '#16161A',
        photoBorder: '#C9A86A',
        photoRadius: 4,
        outerRadius: 10,
        text: '#F2E6CF',
        subtext: '#D2B97E',
        accent: '#C9A86A',
        shadow: 'rgba(0,0,0,0.35)',
        showFilmHoles: false,
        footerLine: '#8E7445',
      },
      neon: {
        name: 'Neon Glow',
        bg: '#0B0B18', bg2: '#151530', panel: '#0B0B18',
        photoBorder: '#22D3EE', photoRadius: 12, outerRadius: 18,
        text: '#A5F3FC', subtext: '#F0ABFC', accent: '#E879F9',
        shadow: 'rgba(34,211,238,0.45)', showFilmHoles: false, footerLine: '#334155',
      },
      sakura: {
        name: 'Sakura',
        bg: '#FFE4EC', bg2: '#FFD1DC', panel: '#FFE4EC',
        photoBorder: '#FFFFFF', photoRadius: 16, outerRadius: 22,
        text: '#9D3B5C', subtext: '#C06A86', accent: '#F472A0',
        shadow: 'rgba(214,110,150,0.22)', showFilmHoles: false, footerLine: 'rgba(255,255,255,0.85)',
      },
      ocean: {
        name: 'Ocean',
        bg: '#0284C7', bg2: '#2563EB', panel: '#0284C7',
        photoBorder: '#E0F2FE', photoRadius: 14, outerRadius: 20,
        text: '#FFFFFF', subtext: '#BAE6FD', accent: '#7DD3FC',
        shadow: 'rgba(2,80,140,0.35)', showFilmHoles: false, footerLine: 'rgba(186,230,253,0.6)',
      },
      sunset: {
        name: 'Sunset',
        bg: '#FB923C', bg2: '#EC4899', panel: '#FB923C',
        photoBorder: '#FFF7ED', photoRadius: 14, outerRadius: 20,
        text: '#FFFFFF', subtext: '#FFE4E6', accent: '#FDE68A',
        shadow: 'rgba(190,80,60,0.32)', showFilmHoles: false, footerLine: 'rgba(255,231,200,0.65)',
      },
      doodle: {
        name: 'Doodle Fun',
        bg: '#FFFEF5', bg2: '#FFFEF5', panel: '#FFFEF5',
        photoBorder: '#F59E0B', photoRadius: 16, outerRadius: 18,
        text: '#92400E', subtext: '#B45309', accent: '#F59E0B',
        shadow: 'rgba(180,120,20,0.18)', showFilmHoles: false, footerLine: '#FDE68A',
      },
    };
    return configs[key] || configs.minimalis;
  }

  async function composeStrip(photos, frameKey) {
    const cfg = getFrameConfig(frameKey);
    const count = photos.length;

    // Ukuran dasar strip
    const stripW = 900;
    const outerPadX = frameKey === 'retro' ? 90 : 60;
    const outerPadTop = frameKey === 'retro' ? 60 : 56;
    const photoGap = frameKey === 'retro' ? 34 : 28;
    const photoW = stripW - outerPadX * 2;
    const photoH = Math.round(photoW * 3 / 4); // 4:3
    const footerH = 170;
    const stripH = outerPadTop + (count * photoH) + ((count - 1) * photoGap) + footerH;

    const canvas = workCanvas;
    canvas.width = stripW;
    canvas.height = stripH;
    const ctx = canvas.getContext('2d');

    // Latar belakang
    if (frameKey === 'pastel') {
      const grad = ctx.createLinearGradient(0, 0, 0, stripH);
      grad.addColorStop(0, '#FFDCEB');
      grad.addColorStop(0.5, '#EBDFFF');
      grad.addColorStop(1, '#DCEEFF');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, stripW, stripH);

      // dekorasi lembut
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(stripW - 80, 90, 120, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(90, stripH - 180, 140, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (frameKey === 'retro') {
      const grad = ctx.createLinearGradient(0, 0, 0, stripH);
      grad.addColorStop(0, '#4A3A31');
      grad.addColorStop(0.5, '#3A2E28');
      grad.addColorStop(1, '#2F2521');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, stripW, stripH);

      // tekstur noise halus
      ctx.save();
      ctx.globalAlpha = 0.05;
      for (let i = 0; i < 1800; i++) {
        const x = Math.random() * stripW;
        const y = Math.random() * stripH;
        const s = Math.random() * 2 + 0.5;
        ctx.fillStyle = Math.random() > 0.5 ? '#FFFFFF' : '#000000';
        ctx.fillRect(x, y, s, s);
      }
      ctx.restore();
    } else if (frameKey === 'elegan') {
      const grad = ctx.createLinearGradient(0, 0, stripW, stripH);
      grad.addColorStop(0, '#1A1A1F');
      grad.addColorStop(1, '#111114');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, stripW, stripH);

      // garis aksen emas tipis
      ctx.save();
      ctx.strokeStyle = 'rgba(201, 168, 106, 0.35)';
      ctx.lineWidth = 2;
      roundRect(ctx, 22, 22, stripW - 44, stripH - 44, 14);
      ctx.stroke();
      ctx.restore();
    } else if (['neon', 'sakura', 'ocean', 'sunset'].includes(frameKey)) {
      const grad = ctx.createLinearGradient(0, 0, frameKey === 'neon' ? stripW : 0, stripH);
      grad.addColorStop(0, cfg.bg);
      grad.addColorStop(1, cfg.bg2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, stripW, stripH);
      if (frameKey === 'neon') {
        ctx.save();
        ctx.strokeStyle = 'rgba(232,121,249,0.5)';
        ctx.lineWidth = 3;
        roundRect(ctx, 18, 18, stripW - 36, stripH - 36, 18);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(34,211,238,0.35)';
        ctx.lineWidth = 10;
        roundRect(ctx, 18, 18, stripW - 36, stripH - 36, 18);
        ctx.stroke();
        ctx.restore();
      } else if (frameKey === 'sakura') {
        ctx.save();
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = '#FFFFFF';
        [[70,120],[800,240],[120,stripH-260],[760,stripH-140],[420,70]].forEach(([x,y]) => {
          ctx.beginPath(); ctx.arc(x, y, 16, 0, Math.PI * 2); ctx.fill();
        });
        ctx.restore();
      } else if (frameKey === 'ocean') {
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = '#FFFFFF';
        for (let x = 0; x < stripW; x += 46) {
          ctx.beginPath(); ctx.arc(x, stripH - 34, 26, Math.PI, 0); ctx.fill();
        }
        ctx.restore();
      }
    } else if (frameKey === 'doodle') {
      ctx.fillStyle = '#FFFEF5';
      ctx.fillRect(0, 0, stripW, stripH);
      ctx.save();
      const colors = ['#F59E0B', '#EC4899', '#22C55E', '#3B82F6', '#A855F7'];
      for (let i = 0; i < 70; i++) {
        ctx.fillStyle = colors[i % colors.length];
        ctx.globalAlpha = 0.5;
        const x = Math.random() * stripW, y = Math.random() * stripH;
        ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    } else {
      // minimalis
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, stripW, stripH);
    }

    // Lubang film untuk frame retro
    if (cfg.showFilmHoles) {
      ctx.save();
      ctx.fillStyle = '#1E1815';
      const holeW = 26;
      const holeH = 40;
      const holeR = 6;
      const leftX = 28;
      const rightX = stripW - 28 - holeW;
      const step = 70;
      for (let y = 36; y < stripH - 40; y += step) {
        roundRect(ctx, leftX, y, holeW, holeH, holeR);
        ctx.fill();
        roundRect(ctx, rightX, y, holeW, holeH, holeR);
        ctx.fill();
      }
      ctx.restore();
    }

    // Gambar foto-foto
    const images = await Promise.all(photos.map(loadImage));

    images.forEach((img, index) => {
      const x = outerPadX;
      const y = outerPadTop + index * (photoH + photoGap);

      // Bayangan foto
      ctx.save();
      ctx.shadowColor = cfg.shadow;
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = '#000000';
      roundRect(ctx, x, y, photoW, photoH, cfg.photoRadius);
      ctx.fill();
      ctx.restore();

      // Clip & draw image (foto sudah 4:3, tapi kita amankan dengan cover crop)
      ctx.save();
      roundRect(ctx, x, y, photoW, photoH, cfg.photoRadius);
      ctx.clip();
      drawImageCover(ctx, img, x, y, photoW, photoH);
      ctx.restore();

      // Border foto
      ctx.save();
      roundRect(ctx, x, y, photoW, photoH, cfg.photoRadius);
      ctx.strokeStyle = cfg.photoBorder;
      ctx.lineWidth = frameKey === 'elegan' ? 5 : 4;
      ctx.stroke();
      ctx.restore();

      // Aksen kecil untuk retro (garis dalam)
      if (frameKey === 'retro') {
        ctx.save();
        roundRect(ctx, x + 8, y + 8, photoW - 16, photoH - 16, 1);
        ctx.strokeStyle = 'rgba(58, 46, 40, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }
    });

    // Footer strip
    const footerTop = outerPadTop + count * photoH + (count - 1) * photoGap;
    const footerCenterY = footerTop + footerH / 2;

    // garis pemisah halus
    ctx.save();
    ctx.strokeStyle = cfg.footerLine;
    ctx.lineWidth = 2;
    ctx.beginPath();
    const linePad = frameKey === 'retro' ? 110 : 90;
    ctx.moveTo(linePad, footerTop + 28);
    ctx.lineTo(stripW - linePad, footerTop + 28);
    ctx.stroke();
    ctx.restore();

    // Teks brand
    ctx.save();
    ctx.fillStyle = cfg.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 54px Fredoka, Nunito, sans-serif';
    ctx.fillText('PhotoBoothTzy', stripW / 2, footerCenterY + 6);

    // Tanggal
    ctx.fillStyle = cfg.subtext;
    ctx.font = '600 26px Nunito, sans-serif';
    ctx.fillText(formatDateID(new Date()), stripW / 2, footerCenterY + 52);
    ctx.restore();

    // Aksen dekoratif kecil di footer
    drawFooterAccent(ctx, cfg, frameKey, stripW, footerTop, footerH);

    return canvas.toDataURL('image/png');
  }

  function drawImageCover(ctx, img, x, y, w, h) {
    const imgRatio = img.width / img.height;
    const targetRatio = w / h;
    let sx = 0, sy = 0, sw = img.width, sh = img.height;

    if (imgRatio > targetRatio) {
      // gambar lebih lebar
      sh = img.height;
      sw = Math.round(sh * targetRatio);
      sx = Math.round((img.width - sw) / 2);
    } else {
      // gambar lebih tinggi
      sw = img.width;
      sh = Math.round(sw / targetRatio);
      sy = Math.round((img.height - sh) / 2);
    }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }

  function drawFooterAccent(ctx, cfg, frameKey, stripW, footerTop, footerH) {
    ctx.save();
    if (frameKey === 'pastel') {
      ctx.fillStyle = '#F3AFCF';
      drawStar(ctx, stripW / 2 - 180, footerTop + footerH / 2 + 4, 5, 10, 5);
      ctx.fill();
      ctx.fillStyle = '#AFCBFF';
      drawStar(ctx, stripW / 2 + 180, footerTop + footerH / 2 + 4, 5, 10, 5);
      ctx.fill();
    } else if (frameKey === 'retro') {
      ctx.strokeStyle = '#C9A86A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(stripW / 2 - 190, footerTop + footerH / 2 + 6);
      ctx.lineTo(stripW / 2 - 150, footerTop + footerH / 2 + 6);
      ctx.moveTo(stripW / 2 + 150, footerTop + footerH / 2 + 6);
      ctx.lineTo(stripW / 2 + 190, footerTop + footerH / 2 + 6);
      ctx.stroke();
    } else if (frameKey === 'elegan') {
      ctx.strokeStyle = '#C9A86A';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(stripW / 2 - 200, footerTop + footerH / 2 + 8);
      ctx.lineTo(stripW / 2 - 150, footerTop + footerH / 2 + 8);
      ctx.moveTo(stripW / 2 + 150, footerTop + footerH / 2 + 8);
      ctx.lineTo(stripW / 2 + 200, footerTop + footerH / 2 + 8);
      ctx.stroke();
      // diamond kecil
      ctx.fillStyle = '#C9A86A';
      drawDiamond(ctx, stripW / 2 - 210, footerTop + footerH / 2 + 8, 5);
      drawDiamond(ctx, stripW / 2 + 210, footerTop + footerH / 2 + 8, 5);
    } else if (frameKey === 'neon') {
      ctx.fillStyle = '#22D3EE';
      drawStar(ctx, stripW / 2 - 180, footerTop + footerH / 2 + 4, 5, 11, 5); ctx.fill();
      ctx.fillStyle = '#E879F9';
      drawStar(ctx, stripW / 2 + 180, footerTop + footerH / 2 + 4, 5, 11, 5); ctx.fill();
    } else if (frameKey === 'sakura') {
      ctx.fillStyle = '#F472A0';
      drawStar(ctx, stripW / 2 - 180, footerTop + footerH / 2 + 4, 5, 11, 5); ctx.fill();
      ctx.fillStyle = '#F9A8C0';
      drawStar(ctx, stripW / 2 + 180, footerTop + footerH / 2 + 4, 5, 11, 5); ctx.fill();
    } else if (frameKey === 'ocean') {
      ctx.strokeStyle = '#BAE6FD'; ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(stripW / 2 - 200, footerTop + footerH / 2 + 8);
      ctx.lineTo(stripW / 2 - 150, footerTop + footerH / 2 + 8);
      ctx.moveTo(stripW / 2 + 150, footerTop + footerH / 2 + 8);
      ctx.lineTo(stripW / 2 + 200, footerTop + footerH / 2 + 8);
      ctx.stroke();
    } else if (frameKey === 'sunset') {
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath(); ctx.arc(stripW / 2 - 185, footerTop + footerH / 2 + 6, 9, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(stripW / 2 + 185, footerTop + footerH / 2 + 6, 9, 0, Math.PI * 2); ctx.fill();
    } else if (frameKey === 'doodle') {
      ctx.fillStyle = '#EC4899';
      drawStar(ctx, stripW / 2 - 180, footerTop + footerH / 2 + 4, 5, 11, 5); ctx.fill();
      ctx.fillStyle = '#22C55E';
      drawStar(ctx, stripW / 2 + 180, footerTop + footerH / 2 + 4, 5, 11, 5); ctx.fill();
    } else {
      // minimalis: titik kecil
      ctx.fillStyle = '#CFCFD6';
      ctx.beginPath();
      ctx.arc(stripW / 2 - 170, footerTop + footerH / 2 + 6, 4, 0, Math.PI * 2);
      ctx.arc(stripW / 2 + 170, footerTop + footerH / 2 + 6, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawStar(ctx, cx, cy, spikes, outerRadius, innerRadius) {
    let rot = (Math.PI / 2) * 3;
    let x = cx;
    let y = cy;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerRadius);
    for (let i = 0; i < spikes; i++) {
      x = cx + Math.cos(rot) * outerRadius;
      y = cy + Math.sin(rot) * outerRadius;
      ctx.lineTo(x, y);
      rot += step;
      x = cx + Math.cos(rot) * innerRadius;
      y = cy + Math.sin(rot) * innerRadius;
      ctx.lineTo(x, y);
      rot += step;
    }
    ctx.lineTo(cx, cy - outerRadius);
    ctx.closePath();
  }

  function drawDiamond(ctx, cx, cy, r) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fill();
  }
  async function composeAndShowResult() {
    try {
      controlsHint.textContent = 'Menyusun strip foto...';
      const dataUrl = await composeStrip(state.photos, state.frame);
      stripPreview.src = dataUrl;
      stripPreview.alt = `Strip foto PhotoBoothTzy dengan ${state.photos.length} foto`;

      // Isi meta
      metaCount.textContent = `${state.photos.length} foto`;
      metaFrame.textContent = FRAME_NAMES[state.frame] || state.frame;
      metaFilter.textContent = FILTER_NAMES[state.filter] || state.filter;

      showPage('result');
      stopCamera();
    } catch (err) {
      console.error('Gagal menyusun strip:', err);
      controlsHint.textContent = 'Maaf, gagal menyusun strip foto. Coba lagi.';
      alert('Gagal menyusun strip foto. Silakan coba lagi.');
    }
  }

  function downloadStrip() {
    const src = stripPreview.src;
    if (!src || src === window.location.href) {
      alert('Strip foto belum tersedia.');
      return;
    }

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const filename = `photoboothtzy-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.png`;

    const link = document.createElement('a');
    link.href = src;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  // =========================
  // AKSI NAVIGASI
  // =========================
  async function goToStudio() {
    showPage('studio');
    resetSessionPhotos();
    applyFilterToPreview();
    const ok = await startCamera();
    if (!ok) {
      controlsHint.textContent = 'Kamera belum siap. Periksa izin kamera ya.';
    } else {
      controlsHint.textContent = 'Pilih filter, lalu tekan tombol kamera';
    }
  }

  function goToLobby() {
    cancelCapture();
    stopCamera();
    showPage('lobby');
  }

  async function retakePhotos() {
    // Kembali ke studio dengan pengaturan yang sama
    showPage('studio');
    resetSessionPhotos();
    const ok = await startCamera();
    if (!ok) {
      controlsHint.textContent = 'Kamera belum siap. Periksa izin kamera ya.';
    } else {
      controlsHint.textContent = 'Pilih filter, lalu tekan tombol kamera';
    }
  }

  function newSession() {
    cancelCapture();
    stopCamera();
    state.photos = [];
    stripPreview.removeAttribute('src');
    showPage('lobby');
  }

  // =========================
  // EVENT BINDING
  // =========================
  function bindEvents() {
    bindLobbyOptions();
    bindFilterOptions();

    btnStart.addEventListener('click', goToStudio);
    btnBackLobby.addEventListener('click', goToLobby);
    btnCapture.addEventListener('click', startCaptureSequence);
    btnRetryCamera.addEventListener('click', async () => {
      hideCameraError();
      await startCamera();
    });
    btnDownload.addEventListener('click', downloadStrip);
    btnRetake.addEventListener('click', retakePhotos);
    btnNewSession.addEventListener('click', newSession);

    // Bersihkan kamera saat tab ditutup
    window.addEventListener('beforeunload', () => {
      stopCamera();
    });

    // Jika user berpindah tab, jangan biarkan stream menggantung aneh (opsional aman)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && state.isCapturing) {
        // Biarkan tetap aman; tidak memaksa stop agar tidak merusak sesi tiba-tiba
      }
    });
  }

  // =========================
  // INIT
  // =========================
  function init() {
    bindEvents();
    applyFilterToPreview();
    renderThumbSlots();
    highlightThumb(0);
    updateProgress(1, state.photoCount);

    // Sinkronkan UI awal dengan state default
    setActiveOption(countOptions, '[data-count]', 'count', state.photoCount);
    setActiveOption(frameOptions, '[data-frame]', 'frame', state.frame);
    setActiveOption(filterOptions, '[data-filter]', 'filter', state.filter);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
