(() => {
  'use strict';
  window.initGuestbook = ({ form, list, notify }) => {
    const config = window.WEDDING_GUESTBOOK || {};
    const name = form.querySelector('input');
    const message = form.querySelector('textarea');
    const submit = form.querySelector('button[type="submit"]');
    name.maxLength = 80;
    message.maxLength = 2000;
    const controls = document.createElement('div');
    controls.className = 'guestbook-controls';
    const status = document.createElement('p');
    status.className = 'guestbook-status';
    status.setAttribute('role', 'status');
    const trap = document.createElement('input');
    trap.name = 'website';
    trap.tabIndex = -1;
    trap.autocomplete = 'off';
    trap.setAttribute('aria-hidden', 'true');
    trap.className = 'guestbook-honeypot';
    controls.append(status);
    form.append(trap);
    form.after(controls);
    submit.disabled = true;
    let busy = false;
    let startedAt = Date.now();
    let requestId = crypto.randomUUID();
    const configured = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(config.endpoint || '');
    function update() { submit.disabled = busy || !configured; }
    async function request(parameters, method = 'GET') {
      const url = new URL(config.endpoint);
      const options = { method, mode: 'cors', credentials: 'omit', redirect: 'follow', signal: AbortSignal.timeout(20000) };
      if (method === 'POST') options.body = new URLSearchParams(parameters);
      else url.search = new URLSearchParams(parameters).toString();
      const response = await fetch(url, options);
      if (!response.ok) throw new Error('NETWORK');
      const data = await response.json();
      if (!data || data.ok !== true) throw new Error(data?.code || 'NETWORK');
      return data;
    }
    function render(wishes) {
      list.replaceChildren();
      const fragment = document.createDocumentFragment();
      for (const wish of wishes.slice(0, 100)) {
        if (!wish || typeof wish.name !== 'string' || typeof wish.message !== 'string') continue;
        const card = document.createElement('article');
        card.className = 'guestbook-wish';
        const row = document.createElement('div');
        row.className = 'guestbook-wish-heading';
        const author = document.createElement('strong');
        author.textContent = wish.name.slice(0, 80);
        const time = document.createElement('time');
        const date = new Date(wish.createdAt);
        if (Number.isFinite(date.getTime())) {
          time.dateTime = date.toISOString();
          time.textContent = date.toLocaleDateString('vi-VN');
        }
        const text = document.createElement('p');
        text.textContent = wish.message.slice(0, 2000);
        row.append(author, time);
        card.append(row, text);
        fragment.append(card);
      }
      if (!fragment.childNodes.length) {
        const empty = document.createElement('p');
        empty.className = 'guestbook-empty';
        empty.textContent = 'Hãy gửi lời chúc đầu tiên cho chúng mình nhé!';
        fragment.append(empty);
      }
      list.append(fragment);
    }
    async function loadWishes() {
      try {
        const data = await request({ action: 'list' });
        if (!Array.isArray(data.wishes)) throw new Error('NETWORK');
        render(data.wishes);
      } catch {
        list.textContent = 'Chưa tải được lời chúc. Bạn có thể thử tải lại trang.';
      }
    }
    const errors = {
      VALIDATION: 'Vui lòng nhập tên tối đa 80 ký tự và lời chúc tối đa 2.000 ký tự.',
      RATE_LIMIT: 'Hiện có nhiều lời chúc được gửi. Bạn vui lòng thử lại sau ít phút.',
      TOO_FAST: 'Bạn vui lòng chờ một chút rồi gửi lời chúc.',
      CLOSED: 'Sổ lưu bút hiện đã đóng nhận lời chúc.'
    };
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!configured || busy) return;
      if (!name.value.trim() || !message.value.trim()) {
        (!name.value.trim() ? name : message).focus();
        return;
      }
      busy = true;
      name.readOnly = true;
      message.readOnly = true;
      const suggestion = form.querySelector('button[title]');
      if (suggestion) suggestion.disabled = true;
      update();
      status.textContent = 'Đang gửi lời chúc…';
      try {
        await request({ action: 'submit', name: name.value.trim(), message: message.value.trim(), requestId, website: trap.value, elapsedMs: String(Date.now() - startedAt) }, 'POST');
        form.reset();
        requestId = crypto.randomUUID();
        startedAt = Date.now();
        status.textContent = 'Đã nhận lời chúc! Lời chúc sẽ hiển thị sau khi được duyệt.';
        notify('Cảm ơn bạn! Lời chúc đã được gửi và đang chờ duyệt.');
      } catch (error) {
        // A timed-out POST may already have been saved. Reuse the ID on retry.
        status.textContent = errors[error.message] || 'Chưa xác nhận được kết quả gửi. Nội dung vẫn được giữ; bạn có thể thử lại.';
      } finally {
        busy = false;
        name.readOnly = false;
        message.readOnly = false;
        if (suggestion) suggestion.disabled = false;
        update();
      }
    });
    // Changing a draft starts a new submission, while retrying an unchanged one keeps its ID.
    form.addEventListener('input', event => {
      if (!busy && (event.target === name || event.target === message)) requestId = crypto.randomUUID();
    });
    if (!configured) {
      status.textContent = 'Sổ lưu bút chưa mở nhận lời chúc. Danh sách bên dưới là lời chúc mẫu.';
      return;
    }
    list.textContent = 'Đang tải lời chúc…';
    status.textContent = 'Lời chúc sẽ được duyệt trước khi hiển thị công khai.';
    void loadWishes();
    update();
  };
})();
