// "Message us" button in the corner. Needs js/leads.js, which decides what "sent" means.
// If messages cannot be delivered it only offers the phone numbers.
(function () {
  const L = window.Leads;
  const full = document.getElementById('contact-form');
  if (!L || (full && !full.hasAttribute('data-with-panel'))) return; // the contact page already has the full form

  const T = document.documentElement.lang === 'es'
    ? { open: 'Escríbanos', title: 'Cuéntenos qué le pasa al carro', close: 'Cerrar', call: 'Lo más rápido es llamar.', area: '¿En qué zona está?',
        name: 'Nombre', phone: 'Teléfono', city: 'Ciudad donde está el carro', issue: '¿Qué le pasa? Incluya año, marca y modelo.', empty: 'Deje esto vacío', send: 'Enviar' }
    : { open: 'Message us', title: 'Tell us about the car', close: 'Close', call: 'Fastest is a call.', area: 'Which area?',
        name: 'Name', phone: 'Phone', city: 'Town where the car is', issue: 'What is it doing? Include year, make and model.', empty: 'Leave empty', send: 'Send' };

  // A city page offers its own number only. Everywhere else, both.
  const own = L.LINES[document.body.dataset.metro];
  const calls = own ? `${own.label}: <a href="tel:${own.tel}">${own.phone}</a>` : L.bothCalls;

  const box = document.createElement('div');
  box.className = 'msg';
  box.innerHTML = `
    <button type="button" class="msg-open" aria-expanded="false" aria-controls="msg-panel">
      <span>${T.open}</span>
    </button>
    <section class="msg-panel" id="msg-panel" aria-label="${T.open}" hidden>
      <header><strong>${T.title}</strong><button type="button" class="msg-close" aria-label="${T.close}">&times;</button></header>
      <p class="msg-call">${T.call}<br>${calls}</p>
      <form hidden>
        <fieldset><legend>${T.area}</legend>
          <label><input type="radio" name="metro" value="tampa" required> Tampa Bay</label>
          <label><input type="radio" name="metro" value="ftl" required> Broward</label>
        </fieldset>
        <label>${T.name}<input name="name" autocomplete="name" required maxlength="120"></label>
        <label>${T.phone}<input name="phone" type="tel" autocomplete="tel" required maxlength="40"></label>
        <label>${T.city}<input name="city" autocomplete="address-level2" required maxlength="120"></label>
        <label>${T.issue}<textarea name="issue" rows="3" required maxlength="3000"></textarea></label>
        <div class="lead-hp" aria-hidden="true"><label>${T.empty}<input name="company_website" tabindex="-1" autocomplete="off"></label></div>
        <button type="submit" class="btn btn-primary btn-sm">${T.send}</button>
        <p data-lead-note role="status" hidden></p>
      </form>
    </section>`;
  document.body.appendChild(box);

  const open = box.querySelector('.msg-open');
  const panel = box.querySelector('.msg-panel');
  const form = box.querySelector('form');
  let wired = false;

  // Start on the city this page is about.
  const cityLink = document.body.dataset.metro;
  if (cityLink) form.querySelector(`[name=metro][value=${cityLink}]`).checked = true;

  function show(on) {
    panel.hidden = !on;
    open.setAttribute('aria-expanded', String(on));
    if (on && !wired) {
      wired = true;
      L.ready().then((ok) => {
        if (!ok) return;
        form.hidden = false;
        L.wire(form, 'chat');
      });
    }
  }
  open.addEventListener('click', () => show(panel.hidden));
  box.querySelector('.msg-close').addEventListener('click', () => { show(false); open.focus(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { show(false); open.focus(); } });
})();
