(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const envelope = $('#envelope');
  const invitation = $('#invitation');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let noticeTimer;
  function notify(message) {
    const notice = $('#notice');
    notice.textContent = message;
    notice.classList.add('visible');
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => notice.classList.remove('visible'), 4500);
  }
  function readSaved(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  }
  function save(key, data) {
    try { localStorage.setItem(key, JSON.stringify(data)); return true; }
    catch { return false; }
  }

  const music = $('#wedding-music');
  const musicToggle = $('#music-toggle');
  music.volume = .45;
  function updateMusicButton() {
    const playing = !music.paused && !music.ended;
    musicToggle.classList.toggle('is-playing', playing);
    musicToggle.setAttribute('aria-pressed', String(playing));
    musicToggle.setAttribute('aria-label', playing ? 'Tắt nhạc' : 'Phát nhạc');
    musicToggle.title = playing ? 'Tắt nhạc' : 'Phát nhạc';
  }
  async function playMusic(showError = false) {
    try { await music.play(); }
    catch (error) {
      // Browsers can require a separate tap when the content is opened by URL.
      if (showError && error.name !== 'AbortError') {
        notify(error.name === 'NotAllowedError' ? 'Nhấn nút nhạc để bật âm thanh.' : 'Chưa phát được nhạc. Bạn thử lại nhé!');
      }
    }
    updateMusicButton();
  }
  music.addEventListener('playing', updateMusicButton);
  music.addEventListener('pause', updateMusicButton);
  music.addEventListener('error', updateMusicButton);
  musicToggle.addEventListener('click', () => {
    if (music.paused) void playMusic(true);
    else music.pause();
  });

  async function playOpeningChime() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    let context;
    try {
      context = new AudioContext();
      await context.resume();
      const start = context.currentTime;
      // A single soft bell strike with inharmonic overtones.
      const partials = [[880, .09, 1.25], [2381, .025, .7], [4197, .008, .35]];
      partials.forEach(([frequency, volume, duration], index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(volume, start + .008);
        gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
        oscillator.connect(gain);
        gain.connect(context.destination);
        if (index === 0) oscillator.onended = () => { void context.close().catch(() => {}); };
        oscillator.start(start);
        oscillator.stop(start + duration + .02);
      });
    } catch {
      // Audio support must never prevent opening the invitation.
      if (context && context.state !== 'closed') void context.close().catch(() => {});
    }
  }

  function scheduleAutoScroll(delay = 2600) {
    if (reduceMotion) return;
    const controller = new AbortController();
    const options = { passive: true, signal: controller.signal };
    let frame = 0;
    let timer = 0;
    let previousTime = 0;
    let position = 0;
    let startedAt = 0;
    const speed = 32; // Pixels per second; keep the invitation comfortable to read.
    function stop() {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      document.documentElement.classList.remove('auto-scrolling');
      controller.abort();
    }
    // Give control back immediately, including interactions during the opening delay.
    for (const event of ['wheel', 'touchstart', 'pointerdown']) {
      window.addEventListener(event, stop, options);
    }
    window.addEventListener('keydown', event => {
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Tab', 'Escape'].includes(event.key)) stop();
    }, { signal: controller.signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); }, { signal: controller.signal });
    window.addEventListener('pagehide', stop, { signal: controller.signal });
    function tick(time) {
      if (document.querySelector('dialog[open]')) { stop(); return; }
      if (!startedAt) startedAt = time;
      const elapsed = previousTime ? Math.min(time - previousTime, 64) / 1000 : 0;
      previousTime = time;
      const ramp = Math.min((time - startedAt) / 1000, 1);
      const bottom = Math.max(0, document.documentElement.scrollHeight - innerHeight);
      position = Math.min(bottom, position + speed * elapsed * ramp);
      window.scrollTo({ top: position, behavior: 'instant' });
      if (position >= bottom) { stop(); return; }
      frame = requestAnimationFrame(tick);
    }
    timer = setTimeout(() => {
      position = window.scrollY;
      document.documentElement.classList.add('auto-scrolling');
      frame = requestAnimationFrame(tick);
    }, delay);
  }

  function burstHearts() {
    const particles = document.createElement('div');
    particles.className = 'opening-particles';
    particles.setAttribute('aria-hidden', 'true');
    const colors = ['#ece4d8', '#7a1f26', '#c9a24a', '#a8323b'];
    const heart = $('svg', $('#envelope-seal'));
    for (let index = 0; index < 36; index++) {
      const angle = index / 36 * Math.PI * 2;
      const distance = 150 + Math.random() * 200;
      const particle = document.createElement('span');
      particle.className = 'opening-heart';
      particle.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
      particle.style.setProperty('--dy', `${Math.sin(angle) * distance}px`);
      particle.style.setProperty('--rot-start', `${Math.random() * 30 - 15}deg`);
      particle.style.setProperty('--rot-end', `${Math.random() * 360 - 180}deg`);
      particle.style.setProperty('--burst-delay', `${Math.random() * .15}s`);
      particle.style.color = colors[index % colors.length];
      particle.style.fontSize = `${10 + Math.random() * 16}px`;
      const icon = heart.cloneNode(true);
      icon.removeAttribute('style');
      icon.setAttribute('fill', 'currentColor');
      particle.append(icon);
      particles.append(particle);
    }
    envelope.append(particles);
  }

  function openInvitation(animate = true) {
    if (envelope.hidden || envelope.classList.contains('opening')) return;
    const shouldAnimate = animate && !reduceMotion;
    envelope.classList.add('opening');
    openLink.setAttribute('aria-busy', 'true');
    openLink.setAttribute('aria-disabled', 'true');
    // Start audio within the click gesture while the opening animation plays.
    if (animate) void playOpeningChime();
    void playMusic();
    const finish = () => {
      envelope.hidden = true;
      envelope.setAttribute('aria-hidden', 'true');
      invitation.inert = false;
      musicToggle.hidden = false;
      document.body.classList.remove('envelope-visible');
      if (shouldAnimate) invitation.classList.add('just-opened');
      const heading = $('header', invitation);
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      const url = new URL(location.href);
      url.searchParams.set('open', '1');
      history.replaceState(null, '', url);
      window.scrollTo({ top: 0, behavior: 'instant' });
      envelope.querySelector('.opening-particles')?.remove();
      // Preserve time to read the first section after the cover has left.
      scheduleAutoScroll(shouldAnimate ? 2000 : 2600);
    };
    if (shouldAnimate) {
      setTimeout(() => {
        burstHearts();
        envelope.classList.add('flying-away');
      }, 400);
      setTimeout(finish, 1400);
    } else finish();
  }
  document.body.classList.add('envelope-visible');
  const openLink = $('a[href="?open=1"]', envelope);
  openLink.addEventListener('click', event => { event.preventDefault(); openInvitation(); });
  if (new URLSearchParams(location.search).get('open') === '1') openInvitation(false);
  else openLink.focus({ preventScroll: true });

  // The wedding time is stored with its UTC offset so every visitor sees the same countdown.
  const countdownHost = $$('p', invitation).find(p => p.textContent.trim() === 'Đang tính toán...');
  if (countdownHost) {
    countdownHost.className = 'wedding-countdown';
    countdownHost.setAttribute('aria-label', 'Thời gian còn lại đến tiệc cưới');
    const labels = ['Ngày', 'Giờ', 'Phút', 'Giây'];
    for (const label of labels) {
      const item = document.createElement('span');
      const value = document.createElement('strong');
      const text = document.createElement('small');
      text.textContent = label;
      item.append(value, text);
      countdownHost.append(item);
    }
    countdownHost.firstChild.remove();
    const values = $$('strong', countdownHost);
    const update = () => {
      const remaining = Math.max(0, Math.floor((new Date('2027-01-17T09:30:00+07:00') - Date.now()) / 1000));
      const parts = [Math.floor(remaining / 86400), Math.floor(remaining / 3600) % 24, Math.floor(remaining / 60) % 60, remaining % 60];
      values.forEach((node, index) => { node.textContent = String(parts[index]).padStart(2, '0'); });
    };
    update();
    setInterval(update, 1000);
  }

  const photos = $$('img[alt^="Wedding photo"]');
  const cards = photos.map(photo => photo.parentElement);
  const photoDots = $$('button[aria-label^="Go to photo"]');
  const lightbox = $('button[aria-label="Close lightbox"]').closest('dialog');
  const lightboxImage = $('img[alt^="Ảnh cưới"]', lightbox);
  const thumbs = $$('button[aria-label^="View image"]', lightbox);
  const lightboxCounter = $('div.absolute.top-2', lightbox);
  lightbox.setAttribute('aria-label', 'Album ảnh cưới');
  let activePhoto = 0;
  const wrap = index => (index + photos.length) % photos.length;
  function updateLightbox() {
    lightboxImage.src = photos[activePhoto].src;
    lightboxImage.alt = `Ảnh cưới ${activePhoto + 1}`;
    lightboxImage.classList.toggle('album-portrait-crop', photos[activePhoto].dataset.portraitCrop === 'true');
    lightboxImage.style.objectPosition = photos[activePhoto].style.objectPosition || '50% 50%';
    lightboxCounter.textContent = `${activePhoto + 1} / ${photos.length}`;
    thumbs.forEach((thumb, index) => {
      thumb.setAttribute('aria-current', String(index === activePhoto));
      thumb.style.opacity = index === activePhoto ? '1' : '.6';
      thumb.style.outline = index === activePhoto ? '2px solid #c9a24a' : 'none';
    });
  }
  function showPhoto(index) {
    activePhoto = wrap(index);
    cards.forEach((card, i) => {
      let distance = wrap(i - activePhoto);
      if (distance > photos.length / 2) distance -= photos.length;
      const magnitude = Math.abs(distance);
      card.style.transform = `translateX(${distance * 60}%) translateZ(${-magnitude * 150}px) rotateY(${distance * 45}deg) scale(${Math.max(.7, 1 - magnitude * .15)})`;
      card.style.opacity = magnitude === 0 ? '1' : magnitude === 1 ? '.75' : magnitude === 2 ? '.5' : '.3';
      card.style.zIndex = String(100 - magnitude);
      card.setAttribute('aria-label', `Xem ảnh cưới ${i + 1}`);
      card.setAttribute('aria-current', String(i === activePhoto));
      card.tabIndex = i === activePhoto ? 0 : -1;
      card.setAttribute('role', 'button');
    });
    photoDots.forEach((dot, i) => {
      dot.style.width = i === activePhoto ? '24px' : '8px';
      dot.style.opacity = i === activePhoto ? '.7' : '.25';
      dot.setAttribute('aria-current', String(i === activePhoto));
    });
    updateLightbox();
  }
  function openLightbox(index) { showPhoto(index); lightbox.showModal(); }
  cards.forEach((card, index) => {
    card.addEventListener('click', () => index === activePhoto ? openLightbox(index) : showPhoto(index));
    card.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openLightbox(index); }
    });
  });
  photoDots.forEach((dot, i) => dot.addEventListener('click', () => showPhoto(i)));
  $('button[aria-label="Previous photo"]').addEventListener('click', () => showPhoto(activePhoto - 1));
  $('button[aria-label="Next photo"]').addEventListener('click', () => showPhoto(activePhoto + 1));
  $('button[aria-label="Previous image"]').addEventListener('click', () => showPhoto(activePhoto - 1));
  $('button[aria-label="Next image"]').addEventListener('click', () => showPhoto(activePhoto + 1));
  thumbs.forEach((thumb, i) => thumb.addEventListener('click', () => showPhoto(i)));
  lightbox.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); showPhoto(activePhoto - 1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); showPhoto(activePhoto + 1); }
  });
  function addSwipe(element) {
    let startX = 0;
    let startY = 0;
    element.addEventListener('touchstart', event => { startX = event.touches[0].clientX; startY = event.touches[0].clientY; }, { passive: true });
    element.addEventListener('touchend', event => {
      const dx = event.changedTouches[0].clientX - startX;
      const dy = event.changedTouches[0].clientY - startY;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) showPhoto(activePhoto + (dx < 0 ? 1 : -1));
    }, { passive: true });
  }
  addSwipe(cards[0].parentElement);
  addSwipe(lightboxImage);
  showPhoto(0);

  const giftButton = $('button[aria-label="Mở hộp mừng cưới"]');
  const giftDialog = giftButton.parentElement.querySelector('dialog');
  giftButton.classList.add('gift-envelope');
  giftDialog.id = 'gift-dialog';
  giftButton.setAttribute('aria-haspopup', 'dialog');
  giftButton.setAttribute('aria-controls', giftDialog.id);
  giftButton.setAttribute('aria-expanded', 'false');
  giftDialog.setAttribute('aria-label', 'Hộp quà mừng cưới');
  giftButton.addEventListener('click', () => {
    if (giftDialog.open) return;
    giftDialog.showModal();
    giftButton.setAttribute('aria-expanded', 'true');
  });
  giftDialog.addEventListener('close', () => giftButton.setAttribute('aria-expanded', 'false'));
  const giftClose = $('button', giftDialog);
  giftClose.setAttribute('aria-label', 'Đóng hộp quà');
  giftClose.addEventListener('click', () => giftDialog.close());
  $$('button', giftDialog).filter(button => button.textContent.trim() === 'Lưu QR').forEach((button, index) => {
    button.addEventListener('click', () => {
      const image = $$('img', giftDialog)[index];
      const link = document.createElement('a');
      link.href = image.src;
      link.download = `qr-mung-cuoi-${index === 0 ? 'chu-re' : 'co-dau'}.png`;
      link.click();
    });
  });

  const rsvpDialog = $('#rsvp');
  const rsvpForm = $('#rsvp-form');
  const rsvpButton = $$('button', invitation).find(button => button.textContent.trim() === 'XÁC NHẬN THAM DỰ');
  rsvpButton.addEventListener('click', () => {
    const previous = readSaved('wedding-rsvp', null);
    if (previous && typeof previous === 'object') {
      for (const key of ['guest', 'attendance', 'party']) if (previous[key]) rsvpForm.elements[key].value = previous[key];
    }
    $('#party-label').hidden = rsvpForm.elements.attendance.value === 'no';
    rsvpDialog.showModal();
  });
  $('.dialog-close', rsvpDialog).addEventListener('click', () => rsvpDialog.close());
  rsvpDialog.addEventListener('click', event => { if (event.target === rsvpDialog) rsvpDialog.close(); });
  rsvpForm.elements.attendance.addEventListener('change', () => { $('#party-label').hidden = rsvpForm.elements.attendance.value === 'no'; });
  rsvpForm.addEventListener('submit', event => {
    event.preventDefault();
    const guest = rsvpForm.elements.guest.value.trim();
    if (!guest) { rsvpForm.elements.guest.focus(); return; }
    const data = Object.fromEntries(new FormData(rsvpForm));
    data.guest = guest;
    if (data.attendance === 'no') data.party = '0';
    const stored = save('wedding-rsvp', data);
    rsvpDialog.close();
    notify(stored ? 'Đã lưu xác nhận trên thiết bị này. Cảm ơn bạn!' : 'Trình duyệt chưa cho phép lưu xác nhận. Vui lòng thử lại.');
  });

  const guestbookForm = $('textarea[placeholder="Nhập lời chúc*"]').closest('form');
  guestbookForm.noValidate = false;
  const guestName = $('input', guestbookForm);
  const guestMessage = $('textarea', guestbookForm);
  guestName.setAttribute('aria-label', 'Tên của bạn');
  guestMessage.setAttribute('aria-label', 'Lời chúc gửi cô dâu chú rể');
  guestName.autocomplete = 'name';
  const guestbookList = guestbookForm.nextElementSibling;
  guestbookList.id = 'guestbook-list';
  window.initGuestbook({ form: guestbookForm, list: guestbookList, notify });

  // Match the original template's automatic name fitting after the local fonts load.
  const coupleNames = $$('h3', invitation).filter(heading => heading.style.fontFamily.includes('Viaoda Libre'));
  const originalSizes = coupleNames.map(heading => parseFloat(heading.style.fontSize));
  function fitNames() {
    coupleNames.forEach((heading, index) => {
      heading.style.fontSize = `${originalSizes[index]}px`;
      if (heading.scrollWidth > heading.clientWidth) {
        heading.style.fontSize = `${Math.floor(originalSizes[index] * heading.clientWidth / heading.scrollWidth)}px`;
      }
    });
  }
  document.fonts.ready.then(fitNames);
  window.addEventListener('resize', fitNames);
})();
