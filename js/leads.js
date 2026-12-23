// The contact form and the message panel. A visitor sees "sent" only when /api/intake says the lead was
// accepted by whoever receives it. In every other case they are told it was not sent, with the number to call.
(function () {
  const LINES = {
    tampa: { label: 'Tampa Bay', phone: '(813) 308-0288', tel: '8133080288' },
    ftl: { label: 'Fort Lauderdale / Broward', phone: '(954) 204-0658', tel: '9542040658' },
  };

  const callLink = (metro) => `<a href="tel:${LINES[metro].tel}">${LINES[metro].phone}</a>`;
  const bothCalls = `${LINES.tampa.label}: ${callLink('tampa')}<br>${LINES.ftl.label}: ${callLink('ftl')}`;

  let readyPromise;
  function ready() {
    readyPromise = readyPromise || fetch('/api/intake', { headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : { ready: false }))
      .then((d) => d.ready === true)
      .catch(() => false);
    return readyPromise;
  }

  async function send(form, source) {
    const data = Object.fromEntries(new FormData(form));
    data.source = source;
    data.page = location.pathname;
    data.referrer = document.referrer;
    try {
      const res = await fetch('/api/intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const out = await res.json().catch(() => ({}));
      return { ok: res.ok && out.ok === true, reference: out.reference, missing: out.missing, metro: data.metro };
    } catch (_) {
      return { ok: false, metro: data.metro };
    }
  }

  // Wires one form: button state, result message, and never a "sent" that is not true.
  function wire(form, source) {
    const note = form.querySelector('[data-lead-note]');
    const button = form.querySelector('[type=submit]');
    const label = button.textContent;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      button.textContent = 'Sending...';
      note.hidden = true;
      const out = await send(form, source);
      const calls = LINES[out.metro] ? `call ${callLink(out.metro)}` : `call us.<br>${bothCalls}`;
      note.hidden = false;
      if (out.ok) {
        note.className = 'lead-note lead-note-ok';
        note.innerHTML = `<strong>Your request was sent.</strong> Reference ${out.reference}. If your car is stuck somewhere right now, please also ${calls}.`;
        form.reset();
        button.textContent = 'Sent';
      } else {
        note.className = 'lead-note lead-note-bad';
        note.innerHTML = out.missing
          ? `<strong>Not sent yet.</strong> Please check these: ${out.missing.map((m) => ({ metro: 'which area', name: 'your name', phone: 'a 10-digit phone number', city: 'the town', issue: 'what is wrong' }[m] || m)).join(', ')}.`
          : `<strong>Your request did not go through.</strong> Do not wait for a reply. Please ${calls}.`;
        button.disabled = false;
        button.textContent = label;
      }
      note.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  window.Leads = { LINES, ready, wire, bothCalls };

  // Contact page: the phone panel is there from the start, and the form appears only if it works.
  const form = document.getElementById('contact-form');
  if (form) {
    ready().then((ok) => {
      if (!ok) return;
      form.hidden = false;
      const off = document.getElementById('contact-form-off');
      if (off) off.hidden = true;
      wire(form, 'form');
    });
  }
})();
