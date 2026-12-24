// The contact form and the message panel. A visitor sees "sent" only when /api/intake says the lead was
// accepted by whoever receives it. In every other case they are told it was not sent, with the number to call.
(function () {
  const LINES = {
    tampa: { label: 'Tampa Bay', phone: '(813) 308-0288', tel: '8133080288' },
    ftl: { label: 'Fort Lauderdale / Broward', phone: '(954) 204-0658', tel: '9542040658' },
  };

  // Pages with <html lang="es"> get Spanish. The fields and what is sent stay the same.
  const TEXT = {
    en: {
      sending: 'Sending...', sent: 'Sent', call: 'call', callUs: 'call us.',
      ok: (ref, calls) => `<strong>Your request was sent.</strong> Reference ${ref}. If your car is stuck somewhere right now, please also ${calls}.`,
      missing: (list) => `<strong>Not sent yet.</strong> Please check these: ${list}.`,
      failed: (calls) => `<strong>Your request did not go through.</strong> Do not wait for a reply. Please ${calls}.`,
      fields: { metro: 'which area', name: 'your name', phone: 'a 10-digit phone number', city: 'the town', issue: 'what is wrong' },
    },
    es: {
      sending: 'Enviando...', sent: 'Enviado', call: 'llame al', callUs: 'llámenos.',
      ok: (ref, calls) => `<strong>Recibimos su mensaje.</strong> Referencia ${ref}. Si el carro está varado ahora mismo, también ${calls}.`,
      missing: (list) => `<strong>Todavía no se envió.</strong> Revise lo siguiente: ${list}.`,
      failed: (calls) => `<strong>Su mensaje no se envió.</strong> No espere una respuesta. Por favor, ${calls}.`,
      fields: { metro: 'la zona', name: 'su nombre', phone: 'un teléfono de 10 dígitos', city: 'la ciudad', issue: 'qué le pasa al carro' },
    },
  };
  const T = TEXT[document.documentElement.lang] || TEXT.en;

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
      button.textContent = T.sending;
      note.hidden = true;
      const out = await send(form, source);
      const calls = LINES[out.metro] ? `${T.call} ${callLink(out.metro)}` : `${T.callUs}<br>${bothCalls}`;
      note.hidden = false;
      if (out.ok) {
        note.className = 'lead-note lead-note-ok';
        note.innerHTML = T.ok(out.reference, calls);
        form.reset();
        button.textContent = T.sent;
      } else {
        note.className = 'lead-note lead-note-bad';
        note.innerHTML = out.missing
          ? T.missing(out.missing.map((m) => T.fields[m] || m).join(', '))
          : T.failed(calls);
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
      const panel = form.closest('.contact-panel');
      if (panel) panel.classList.remove('checking');
      if (!ok) return;
      form.hidden = false;
      const off = document.getElementById('contact-form-off');
      if (off) off.hidden = true;
      wire(form, 'form');
    });
  }
})();
