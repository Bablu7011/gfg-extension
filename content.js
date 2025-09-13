(() => {
  let button, countdownBox, timerId, countdownInterval;
  // targetInfo = null or { type: 'element', el } or { type: 'iframe', iframe, relX, relY }
  let targetInfo = null;
  let lastSeconds = 0; // store the last used countdown time

  function log(...args) { console.log('[Autoclicker]', ...args); }

  function createUI() {
    if (button) return;

    // Floating button
    button = document.createElement('button');
    button.textContent = 'Autoclicker';
    Object.assign(button.style, {
      position: 'fixed',
      top: '100px',
      left: '100px',
      zIndex: '2147483647',
      padding: '6px 10px',
      fontSize: '12px',
      background: '#4CAF50',
      color: '#fff',
      border: 'none',
      borderRadius: '6px',
      cursor: 'move',
      opacity: '0.95',
      userSelect: 'none'
    });

    // Countdown box
    countdownBox = document.createElement('div');
    countdownBox.textContent = 'Timer: 0';
    Object.assign(countdownBox.style, {
      position: 'fixed',
      top: '80px',
      left: '100px',
      zIndex: '2147483647',
      background: 'rgba(0,0,0,0.75)',
      color: '#fff',
      fontSize: '12px',
      padding: '2px 6px',
      borderRadius: '4px',
      userSelect: 'none',
      pointerEvents: 'none'
    });

    document.body.appendChild(button);
    document.body.appendChild(countdownBox);

    // small status message area
    const status = document.createElement('div');
    status.id = 'autoclicker-status';
    Object.assign(status.style, {
      position: 'fixed',
      top: '60px',
      left: '100px',
      zIndex: '2147483647',
      fontSize: '12px',
      color: '#fff',
      background: 'rgba(0,0,0,0.6)',
      padding: '2px 6px',
      borderRadius: '4px',
      display: 'none',
      pointerEvents: 'none'
    });
    document.body.appendChild(status);

    // Drag behaviour (drag to place; click alone does not move)
    let isDragging = false;
    let dragStartX = 0, dragStartY = 0, shiftX = 0, shiftY = 0;

    button.addEventListener('mousedown', (e) => {
      isDragging = true;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      const rect = button.getBoundingClientRect();
      shiftX = e.clientX - rect.left;
      shiftY = e.clientY - rect.top;

      function moveAt(pageX, pageY) {
        button.style.left = (pageX - shiftX) + 'px';
        button.style.top = (pageY - shiftY) + 'px';
        countdownBox.style.left = button.style.left;
        countdownBox.style.top = (parseInt(button.style.top, 10) - 20) + 'px';
        status.style.left = button.style.left;
        status.style.top = (parseInt(button.style.top, 10) - 40) + 'px';
      }

      const onMove = (ev) => {
        if (!isDragging) return;
        moveAt(ev.pageX, ev.pageY);
      };

      document.addEventListener('mousemove', onMove);

      document.addEventListener('mouseup', () => {
        if (!isDragging) return;
        isDragging = false;
        document.removeEventListener('mousemove', onMove);

        // After drag stops: detect underlying element WITHOUT our UI in the way
        const rect2 = button.getBoundingClientRect();
        const centerX = rect2.left + rect2.width / 2;
        const centerY = rect2.top + rect2.height / 2;

        // Temporarily make our UI non-interactive so elementsFromPoint returns the page elements
        const oldBtnPE = button.style.pointerEvents;
        const oldCdnPE = countdownBox.style.pointerEvents;
        const oldStatusPE = status.style.pointerEvents;
        button.style.pointerEvents = 'none';
        countdownBox.style.pointerEvents = 'none';
        status.style.pointerEvents = 'none';

        // Use elementsFromPoint to get stack
        let elems = [];
        try {
          elems = document.elementsFromPoint(centerX, centerY);
        } catch (err) {
          elems = [document.elementFromPoint(centerX, centerY)];
        }

        // restore pointerEvents
        button.style.pointerEvents = oldBtnPE || '';
        countdownBox.style.pointerEvents = oldCdnPE || '';
        status.style.pointerEvents = oldStatusPE || '';

        // find first useful element (skip html/body)
        let underlying = null;
        for (const el of elems) {
          if (!el) continue;
          if (el === button || el === countdownBox || el === status) continue;
          const tag = el.tagName && el.tagName.toLowerCase();
          if (tag === 'html' || tag === 'body' || tag === 'script' || tag === 'style') continue;
          underlying = el;
          break;
        }

        if (!underlying) {
          log('No underlying element found under autoclicker.');
          status.textContent = 'No target found';
          status.style.display = 'block';
          setTimeout(() => { status.style.display = 'none'; }, 2000);
          targetInfo = null;
          return;
        }

        // If underlying is an iframe element, store iframe + relative coords
        if (underlying.tagName.toLowerCase() === 'iframe') {
          const iframe = underlying;
          const fRect = iframe.getBoundingClientRect();
          const relX = centerX - fRect.left;
          const relY = centerY - fRect.top;
          targetInfo = { type: 'iframe', iframe, relX, relY };
          log('Target is an iframe (stored coords).', targetInfo);
          status.textContent = 'Target: iframe';
          status.style.display = 'block';
          setTimeout(() => { status.style.display = 'none'; }, 2000);
        } else {
          // If it's a child inside a button/anchor/role=button, find clickable ancestor
          const clickable = underlying.closest('button, a, [role="button"], [onclick], input[type="button"], input[type="submit"]');
          const picked = clickable || underlying;
          targetInfo = { type: 'element', el: picked };
          log('Target element stored:', picked);
          // briefly highlight
          const oldOutline = picked.style.outline;
          picked.style.outline = '3px solid limegreen';
          status.textContent = 'Target locked';
          status.style.display = 'block';
          setTimeout(() => {
            picked.style.outline = oldOutline || '';
            status.style.display = 'none';
          }, 1500);
        }
      }, { once: true });
    });

    button.ondragstart = () => false;
  }

  // attempt different click strategies; returns true if one was executed (cannot know if navigation happened)
  async function attemptClickTarget() {
    if (!targetInfo) {
      log('No targetInfo to click.');
      showTemporaryStatus('No target set', 2000);
      return false;
    }

    if (targetInfo.type === 'element') {
      const el = targetInfo.el;
      if (!document.contains(el)) {
        log('Stored element is no longer in DOM.');
        showTemporaryStatus('Target removed', 2000);
        return false;
      }

      // 1) Try native .click()
      try {
        log('Trying el.click()');
        el.click();
        return true;
      } catch (e) {
        log('el.click() failed', e);
      }

      // 2) Dispatch a full pointer/mouse sequence at element center
      try {
        const rect = el.getBoundingClientRect();
        const x = Math.round(rect.left + rect.width / 2);
        const y = Math.round(rect.top + rect.height / 2);

        log('Dispatching pointer/mouse sequence at', x, y);
        const pointerOpts = { bubbles: true, cancelable: true, pointerType: 'mouse', clientX: x, clientY: y };
        const mouseOpts = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, button: 0, buttons: 1 };

        el.dispatchEvent(new PointerEvent('pointerover', pointerOpts));
        el.dispatchEvent(new PointerEvent('pointerenter', pointerOpts));
        el.dispatchEvent(new MouseEvent('mousemove', mouseOpts));
        el.dispatchEvent(new PointerEvent('pointerdown', pointerOpts));
        el.dispatchEvent(new MouseEvent('mousedown', mouseOpts));
        el.dispatchEvent(new PointerEvent('pointerup', pointerOpts));
        el.dispatchEvent(new MouseEvent('mouseup', mouseOpts));
        el.dispatchEvent(new MouseEvent('click', mouseOpts));

        return true;
      } catch (e) {
        log('Pointer/mouse dispatch failed', e);
      }

      // 3) Fallback: try finding the element by selector path and use native click (if element is replaced)
      try {
        const path = buildCssPath(el);
        if (path) {
          const found = document.querySelector(path);
          if (found) {
            log('Fallback click on selector path', path);
            found.click();
            return true;
          }
        }
      } catch (e) {
        log('Fallback selector click failed', e);
      }

      log('All click attempts done for element target (may still fail if site requires a trusted user gesture).');
      showTemporaryStatus('Auto-click attempted', 2000);
      return false;
    } else if (targetInfo.type === 'iframe') {
      const iframe = targetInfo.iframe;
      const relX = targetInfo.relX;
      const relY = targetInfo.relY;
      // try same-origin access
      try {
        const doc = iframe.contentDocument;
        if (doc) {
          const innerEl = doc.elementFromPoint(relX, relY);
          if (innerEl) {
            log('Found element inside iframe (same-origin). Attempting click.');
            innerEl.click();
            return true;
          } else {
            log('No element from iframe.elementFromPoint');
          }
        }
      } catch (err) {
        log('Cannot access iframe (probably cross-origin):', err);
      }

      // fallback: click the iframe element in parent
      try {
        log('Attempting to click iframe element itself in parent.');
        iframe.click();
        return true;
      } catch (e) {
        log('Clicking iframe element failed', e);
      }

      showTemporaryStatus('Iframe target — click may be blocked', 3000);
      return false;
    }

    return false;
  }

  function buildCssPath(el) {
    if (!el || el.nodeType !== 1) return null;
    const parts = [];
    while (el && el.nodeType === 1 && el.tagName.toLowerCase() !== 'html') {
      let selector = el.tagName.toLowerCase();
      if (el.id) {
        selector += `#${el.id}`;
        parts.unshift(selector);
        break;
      } else {
        let sib = el, nth = 1;
        while ((sib = sib.previousElementSibling) != null) {
          if (sib.tagName === el.tagName) nth++;
        }
        selector += `:nth-of-type(${nth})`;
      }
      parts.unshift(selector);
      el = el.parentElement;
    }
    return parts.length ? parts.join(' > ') : null;
  }

  function startTimer(seconds) {
    createUI();
    clearTimeout(timerId);
    clearInterval(countdownInterval);

    lastSeconds = Number(seconds) || 0;
    let left = lastSeconds;
    countdownBox.textContent = 'Timer: ' + left;

    countdownInterval = setInterval(() => {
      left -= 1;
      countdownBox.textContent = 'Timer: ' + Math.max(0, left);
      if (left <= 0) clearInterval(countdownInterval);
    }, 1000);

    timerId = setTimeout(async () => {
      log('Timer ended. Attempting to click the stored target.');
      const ok = await attemptClickTarget();
      if (!ok) {
        log('Auto-click attempts finished but may have failed.');
        showTemporaryStatus('Auto-click failed — see console', 4000);
      } else {
        showTemporaryStatus('Auto-click triggered', 2000);
        // 🔁 Restart countdown after 5 seconds
        setTimeout(() => {
          log('Restarting countdown automatically...');
          startTimer(lastSeconds);
        }, 5000);
      }
    }, left * 1000);
  }

  function showTemporaryStatus(text, ms = 2000) {
    const s = document.getElementById('autoclicker-status');
    if (!s) return;
    s.textContent = text;
    s.style.display = 'block';
    setTimeout(() => { s.style.display = 'none'; }, ms);
  }

  // message from popup
  window.addEventListener('message', (e) => {
    if (e?.data?.type === 'SET_TIMER') {
      const seconds = Number(e.data.seconds) || 0;
      startTimer(seconds);
    }
  }, false);

  // also listen for runtime messages (optional)
  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg?.type === 'SET_TIMER') {
        startTimer(Number(msg.seconds) || 0);
      }
    });
  }

  // create UI at load
  createUI();

})();
