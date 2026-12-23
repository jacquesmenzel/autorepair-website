// "Message us" button in the corner. Needs js/leads.js, which decides what "sent" means.
// If messages cannot be delivered it only offers the phone numbers.
(function () {
  const L = window.Leads;
  if (!L || document.getElementById('contact-form')) return; // the contact page already has the full form

  const box = document.createElement('div');
  box.className = 'msg';
  box.innerHTML = `
    <button type="button" class="msg-open" aria-expanded="false" aria-controls="msg-panel">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z"/></svg>
      <span>Message us</span>
    </button>
    <section class="msg-panel" id="msg-panel" aria-label="Message us" hidden>
      <header><strong>Tell us about the car</strong><button type="button" class="msg-close" aria-label="Close">&times;</button></header>
      <p class="msg-call">Fastest is a call.<br>${L.bothCalls}</p>
      <form hidden>
        <fieldset><legend>Which area?</legend>
          <label><input type="radio" name="metro" value="tampa" required> Tampa Bay</label>
          <label><input type="radio" name="metro" value="ftl" required> Broward</label>
        </fieldset>
        <label>Name<input name="name" autocomplete="name" required maxlength="120"></label>
        <label>Phone<input name="phone" type="tel" autocomplete="tel" required maxlength="40"></label>
        <label>Town where the car is<input name="city" autocomplete="address-level2" required maxlength="120"></label>
        <label>What is it doing? Include year, make and model.<textarea name="issue" rows="3" required maxlength="3000"></textarea></label>
        <div class="lead-hp" aria-hidden="true"><label>Leave empty<input name="company_website" tabindex="-1" autocomplete="off"></label></div>
        <button type="submit" class="btn btn-primary btn-sm">Send</button>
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
