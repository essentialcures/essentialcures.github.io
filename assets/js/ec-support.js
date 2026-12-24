/* =============================================================================
   ec-support.js  v1.2.2  (2026-12-24)
   v1.2.2: every Essential Cures website link the script adds (header logo, company name, footer website names) opens
           in a new tab, without passing the opener (EC rule: links to EC websites always open in a separate tab).
   v1.2.1: no link is added to page footers (headers and footers are locked). The Privacy Policy is linked inside the
           Technical Support panel on every page, and stays beside the submit button on every form.
   v1.2.0: Privacy Policy link (essentialcures.com/policies/privacy-policy) in the footer of every page, and on every
           form a line beside the submit button: "How we handle your information: Privacy Policy".
   v1.1.1: both side tabs share one fixed length (176px) with centred text, Technical Support above Visit Essential Cures on every page.
   v1.1.0: step 2 page standard on every hub, form and response page: a leaf green "Visit Essential Cures" side tab
           under the Technical Support tab; the header logo and company name link to essentialcures.com; the footer
           website names become links in the footer text colour.
   v1.0.3: shorter, professional confirmation wording; no repeated support address in error messages.
   v1.0.2: clearer wording when a ticket is already open.
   v1.0.1: when the person already has an open ticket, the report is added to it and the panel says so.
   Shared Technical Support panel for every Essential Cures hub, form and response page.
   Standard: claude/ec-platform-architecture.md, section 6.
   - Hides any page-level ".it-tab" / ".it-panel" (the old email-only popup).
   - Records recent page problems automatically: script errors, unhandled promise failures, console errors and
     failed requests (address path only, never link tokens or query strings).
   - The user adds a short description and may attach a screenshot. A human check (Cloudflare Turnstile) runs in
     the panel. The report goes to ec-services (services.essentialcures.com), which creates a Zoho CRM Case and
     returns the ticket number; the user also receives an acknowledgement email from itsupport@.
   Page context (optional): set window.EC_SUPPORT = { page, reference, dealRef, supplier, name, email,
   organization } before this script, or call window.ecSupportContext({...}) later (for example after a hub loads).
   ============================================================================= */
(function () {
  'use strict';
  if (window.__ecSupportLoaded) return;
  window.__ecSupportLoaded = true;

  var ENDPOINT = 'https://services.essentialcures.com/api/v1/support/ticket';
  var SITE_KEY = '0x4AAAAAAEFjJFkYOcO5d-uj';
  var IT_EMAIL = 'itsupport@essentialcures.com';
  var SITE_URL = 'https://essentialcures.com';
  var PRIVACY_URL = 'https://essentialcures.com/policies/privacy-policy';   // v1.2.0
  var MAX_ERRORS = 20;
  var MAX_SHOT = 5 * 1024 * 1024;
  var CATEGORIES = ['Something does not work', 'I cannot complete an action', 'A question about this page', 'Other'];

  var ctx = Object.assign({}, window.EC_SUPPORT || {});
  var errors = [];
  var tsWidget = null, tsToken = '';

  window.ecSupportContext = function (more) { if (more && typeof more === 'object') Object.assign(ctx, more); };

  // ---------------------------------------------------------------------------
  // Problem capture
  // ---------------------------------------------------------------------------
  function stamp() { return new Date().toISOString().slice(11, 19); }
  function note(kind, text) {
    var t = String(text == null ? '' : text).replace(/[?#][^\s]*/g, '').slice(0, 300);
    errors.push(stamp() + ' ' + kind + ': ' + t);
    if (errors.length > MAX_ERRORS) errors.shift();
  }
  function pathOnly(u) {
    try { var x = new URL(String(u), location.href); return x.host + x.pathname; } catch (e) { return String(u).split('?')[0].slice(0, 120); }
  }
  window.addEventListener('error', function (e) {
    if (e && e.message) note('Script error', e.message + (e.filename ? ' (' + pathOnly(e.filename) + ':' + (e.lineno || 0) + ')' : ''));
  });
  window.addEventListener('unhandledrejection', function (e) {
    var r = e && e.reason;
    note('Unfinished action', r && r.message ? r.message : String(r));
  });
  var origErr = console.error;
  console.error = function () {
    try { note('Console', Array.prototype.map.call(arguments, function (a) { return a && a.message ? a.message : (typeof a === 'string' ? a : JSON.stringify(a)); }).join(' ')); } catch (e) {}
    return origErr.apply(console, arguments);
  };
  if (window.fetch) {
    var origFetch = window.fetch;
    window.fetch = function (input, init) {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      var isOwn = url.indexOf(ENDPOINT) === 0;
      return origFetch.apply(this, arguments).then(function (resp) {
        if (!isOwn && resp && !resp.ok) note('Request ' + resp.status, pathOnly(url));
        return resp;
      }, function (err) {
        if (!isOwn) note('Request failed', pathOnly(url) + ' ' + (err && err.message ? err.message : ''));
        throw err;
      });
    };
  }

  // ---------------------------------------------------------------------------
  // Styles and markup
  // ---------------------------------------------------------------------------
  var CSS = [
    '.ecs-tabs{position:fixed;left:0;top:50%;transform:translateY(-50%);z-index:9998;display:flex;flex-direction:column;gap:8px;}',
    '.ecs-tab,.ecs-site{writing-mode:vertical-rl;rotate:180deg;color:#fff;font:600 12px Inter,Segoe UI,Arial,sans-serif;padding:0 8px;height:176px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;text-align:center;border:0;border-radius:0 4px 4px 0;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.15);text-decoration:none;white-space:nowrap;margin:0;line-height:1;}',
    '.ecs-tab{background:#003060;}',
    '.ecs-site{background:#4A8B2C;}',
    '.ecs-site:hover,.ecs-tab:hover{filter:brightness(1.08);}',
    '.ecs-site:focus-visible{outline:3px solid #8FC23C;outline-offset:2px;}',
    '.it-tab,.it-panel{display:none!important;}',
    '.ecs-home{color:inherit;text-decoration:none;}',
    '.ecs-home:hover{text-decoration:underline;}',
    '.ecs-tab:focus-visible{outline:3px solid #8FC23C;outline-offset:2px;}',
    '.ecs-back{position:fixed;inset:0;background:rgba(31,45,58,.35);z-index:9998;display:none;}',
    '.ecs-back.open{display:block;}',
    '.ecs-panel{position:fixed;left:16px;bottom:16px;z-index:9999;width:min(420px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;background:#fff;border:1px solid #DDE3E9;border-top:4px solid #005090;border-radius:8px;box-shadow:0 12px 32px rgba(0,0,0,.2);font:14px/1.5 Inter,Segoe UI,Arial,sans-serif;color:#1F2D3A;display:none;}',
    '.ecs-panel.open{display:block;}',
    '.ecs-head{display:flex;justify-content:space-between;align-items:center;padding:16px 18px 8px;}',
    '.ecs-head h4{margin:0;font-size:16px;font-weight:600;color:#003060;}',
    '.ecs-x{background:none;border:0;font-size:22px;line-height:1;color:#5F6F7E;cursor:pointer;}',
    '.ecs-body{padding:0 18px 18px;}',
    '.ecs-body p{margin:0 0 12px;color:#5F6F7E;font-size:13px;}',
    '.ecs-f{margin:0 0 10px;}',
    '.ecs-f label{display:block;font-size:12px;font-weight:600;color:#2C3E50;margin:0 0 4px;}',
    '.ecs-f input,.ecs-f select,.ecs-f textarea{width:100%;box-sizing:border-box;border:1px solid #DDE3E9;border-radius:4px;padding:8px 10px;font:inherit;color:#1F2D3A;background:#fff;}',
    '.ecs-f textarea{min-height:90px;resize:vertical;}',
    '.ecs-f input:focus,.ecs-f select:focus,.ecs-f textarea:focus{outline:2px solid #005090;outline-offset:0;border-color:#005090;}',
    '.ecs-row{display:grid;grid-template-columns:1fr 1fr;gap:10px;}',
    '.ecs-cap{background:#F4F6F8;border-radius:4px;padding:8px 10px;font-size:12px;color:#5F6F7E;margin:0 0 10px;}',
    '.ecs-ts{min-height:65px;margin:4px 0 10px;}',
    '.ecs-btn{display:inline-block;background:#005090;color:#fff;border:0;border-radius:4px;padding:10px 18px;font:600 14px Inter,Segoe UI,Arial,sans-serif;cursor:pointer;}',
    '.ecs-btn[disabled]{opacity:.6;cursor:wait;}',
    '.ecs-msg{display:none;border-radius:4px;padding:10px 12px;font-size:13px;margin:0 0 10px;}',
    '.ecs-msg.err{display:block;background:#FDECEC;color:#8A1F1F;}',
    '.ecs-msg.ok{display:block;background:#EEF7EA;color:#2F5F1A;}',
    '.ecs-alt{font-size:12px;color:#5F6F7E;margin-top:10px;}',
    '.ecs-alt a{color:#005090;}',
    '@media print{.ecs-tabs,.ecs-panel,.ecs-back{display:none!important;}}'
  ].join('\n');

  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function pageName() {
    if (ctx.page) return ctx.page;
    var t = document.getElementById('docTitle') || document.getElementById('pageTitle');
    return (t && t.textContent.trim()) || document.title.replace(/\s*\|\s*Essential Cures\s*$/i, '');
  }
  function reference() {
    if (ctx.reference) return ctx.reference;
    var r = document.getElementById('pageRef');
    var v = r ? r.textContent.trim() : '';
    return /manage the emails/i.test(v) ? '' : v.slice(0, 80);
  }
  function dealRef() {
    if (ctx.dealRef) return ctx.dealRef;
    var m = (reference() + ' ' + document.title).match(/EC-DEAL-\d{3,8}/);
    return m ? m[0] : '';
  }

  // Header logo and company name link to the website; footer website names become links in the footer text colour
  function linkSite() {
    function wrap(node) {
      if (!node || node.closest('a')) return;
      var a = el('a', { href: SITE_URL, class: 'ecs-home', target: '_blank', rel: 'noopener', 'aria-label': 'Essential Cures home page (opens in a new tab)' });
      node.parentNode.insertBefore(a, node);
      a.appendChild(node);
    }
    document.querySelectorAll('.head-logo img, .head-logo svg, .logo img, .brand-logo img').forEach(wrap);
    document.querySelectorAll('.head-id .org, .brand-name, .org-name').forEach(wrap);
    document.querySelectorAll('footer .urls, footer .footer-urls, .site-foot .urls').forEach(function (box) {
      if (box.querySelector('a')) return;
      box.innerHTML = box.innerHTML
        .replace(/essentialcures\.com/g, '<a class="ecs-home" href="https://essentialcures.com" target="_blank" rel="noopener">essentialcures.com</a>')
        .replace(/essentialcures\.ca/g, '<a class="ecs-home" href="https://essentialcures.ca" target="_blank" rel="noopener">essentialcures.ca</a>');
    });
    // v1.2.0: on forms, a line beside the final submit button
    if (/^\/forms\//.test(location.pathname)) {
      var acts = document.querySelectorAll('.actions');
      var last = acts.length ? acts[acts.length - 1] : null;
      if (last && !document.querySelector('.ecs-privacy-note')) {
        var note = last.querySelector('.note');
        var html = '<span class="ecs-privacy-note">How we handle your information: <a href="' + PRIVACY_URL + '" target="_blank" rel="noopener">Privacy Policy</a>.</span>';
        if (note) note.insertAdjacentHTML('beforeend', ' ' + html); else last.insertAdjacentHTML('afterbegin', '<span class="note">' + html + '</span>');
      }
    }
  }

  var panel, back, tab;
  function build() {
    // The old email-only popup stays in the page (its own scripts refer to it) but is hidden
    document.head.appendChild(el('style', { id: 'ecs-style' }, CSS));
    var tabs = el('div', { class: 'ecs-tabs' });
    tab = el('button', { type: 'button', class: 'ecs-tab', 'aria-expanded': 'false', 'aria-controls': 'ecsPanel' }, 'Technical Support');
    var site = el('a', { class: 'ecs-site', href: SITE_URL, target: '_blank', rel: 'noopener', 'aria-label': 'Visit the Essential Cures website (opens in a new tab)' }, 'Visit Essential Cures');
    tabs.appendChild(tab);
    tabs.appendChild(site);
    back = el('div', { class: 'ecs-back' });
    panel = el('div', { class: 'ecs-panel', id: 'ecsPanel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ecsTitle' });
    var cats = CATEGORIES.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
    panel.innerHTML =
      '<div class="ecs-head"><h4 id="ecsTitle">Technical Support</h4><button type="button" class="ecs-x" aria-label="Close">&times;</button></div>' +
      '<div class="ecs-body" id="ecsBody">' +
      '<p>Tell us what went wrong. We attach the technical details of this page automatically, so there is no need to copy error messages.</p>' +
      '<div class="ecs-msg" id="ecsMsg" role="alert"></div>' +
      '<div class="ecs-row"><div class="ecs-f"><label for="ecsName">Your Name</label><input id="ecsName" autocomplete="name" maxlength="120"></div>' +
      '<div class="ecs-f"><label for="ecsEmail">Email For Our Reply</label><input id="ecsEmail" type="email" autocomplete="email" maxlength="160" placeholder="you@organization.ca"></div></div>' +
      '<div class="ecs-row"><div class="ecs-f"><label for="ecsPhone">Phone (Optional)</label><input id="ecsPhone" type="tel" autocomplete="tel" maxlength="40" placeholder="(204) 555-0100"></div>' +
      '<div class="ecs-f"><label for="ecsCat">Type Of Problem</label><select id="ecsCat">' + cats + '</select></div></div>' +
      '<div class="ecs-f"><label for="ecsDesc">What Happened</label><textarea id="ecsDesc" maxlength="4000" placeholder="For example: I pressed Submit and the page showed an error."></textarea></div>' +
      '<div class="ecs-f"><label for="ecsShot">Screenshot (Optional, PNG, JPG or PDF, Up To 5 MB)</label><input id="ecsShot" type="file" accept="image/png,image/jpeg,image/webp,application/pdf"></div>' +
      '<div class="ecs-cap" id="ecsCap"></div>' +
      '<div class="ecs-ts" id="ecsTs"></div>' +
      '<button type="button" class="ecs-btn" id="ecsSend">Send To IT Support</button>' +
      '<div class="ecs-alt">You can also email <a href="mailto:' + IT_EMAIL + '">' + IT_EMAIL + '</a>.</div>' +
      '<div class="ecs-alt">How we handle your information: <a href="' + PRIVACY_URL + '" target="_blank" rel="noopener">Privacy Policy</a>.</div>' +   // v1.2.1
      '</div>';
    document.body.appendChild(back);
    document.body.appendChild(panel);
    document.body.appendChild(tabs);
    linkSite();
    tab.addEventListener('click', toggle);
    back.addEventListener('click', close);
    panel.querySelector('.ecs-x').addEventListener('click', close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panel.classList.contains('open')) close(); });
    document.getElementById('ecsSend').addEventListener('click', send);
  }

  function capSummary() {
    var bits = ['Page: ' + (pageName() || 'This page')];
    var ref = reference();
    if (ref) bits.push('Reference: ' + ref);
    bits.push(errors.length ? errors.length + ' recent page problem' + (errors.length === 1 ? '' : 's') + ' recorded' : 'No page problems recorded');
    document.getElementById('ecsCap').textContent = 'Included automatically: ' + bits.join(' | ') + ', browser and time.';
  }
  function open() {
    capSummary();
    if (ctx.name && !document.getElementById('ecsName').value) document.getElementById('ecsName').value = ctx.name;
    if (ctx.email && !document.getElementById('ecsEmail').value) document.getElementById('ecsEmail').value = ctx.email;
    panel.classList.add('open'); back.classList.add('open'); tab.setAttribute('aria-expanded', 'true');
    renderTurnstile();
    setTimeout(function () { document.getElementById('ecsName').focus(); }, 50);
  }
  function close() { panel.classList.remove('open'); back.classList.remove('open'); tab.setAttribute('aria-expanded', 'false'); tab.focus(); }
  function toggle() { if (panel.classList.contains('open')) close(); else open(); }
  function msg(kind, html) { var m = document.getElementById('ecsMsg'); m.className = 'ecs-msg ' + kind; m.innerHTML = html; }

  // ---------------------------------------------------------------------------
  // Human check
  // ---------------------------------------------------------------------------
  function withTurnstile(cb) {
    if (window.turnstile && window.turnstile.render) { cb(); return; }
    if (!document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]')) {
      var s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true; s.defer = true;
      document.head.appendChild(s);
    }
    var tries = 0;
    var t = setInterval(function () {
      tries++;
      if (window.turnstile && window.turnstile.render) { clearInterval(t); cb(); }
      else if (tries > 100) { clearInterval(t); msg('err', 'The security check could not load. Please email <a href="mailto:' + IT_EMAIL + '">' + IT_EMAIL + '</a>.'); }
    }, 100);
  }
  function renderTurnstile() {
    if (tsWidget !== null) return;
    withTurnstile(function () {
      if (tsWidget !== null) return;
      tsWidget = window.turnstile.render('#ecsTs', {
        sitekey: SITE_KEY,
        callback: function (t) { tsToken = t; },
        'expired-callback': function () { tsToken = ''; },
        'error-callback': function () { tsToken = ''; }
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Send
  // ---------------------------------------------------------------------------
  function send() {
    var name = document.getElementById('ecsName').value.trim();
    var email = document.getElementById('ecsEmail').value.trim();
    var desc = document.getElementById('ecsDesc').value.trim();
    var shot = document.getElementById('ecsShot').files[0];
    if (!name) { msg('err', 'Please enter your name.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg('err', 'Please enter a valid email address so we can reply.'); return; }
    if (desc.length < 10) { msg('err', 'Please describe the problem in a few words.'); return; }
    if (shot && shot.size > MAX_SHOT) { msg('err', 'The screenshot is larger than 5 MB. Please choose a smaller file.'); return; }
    if (!tsToken) { msg('err', 'Please complete the security check.'); return; }
    var report = {
      name: name, email: email, phone: document.getElementById('ecsPhone').value.trim(),
      organization: ctx.organization || '', category: document.getElementById('ecsCat').value, description: desc,
      context: {
        page: pageName(), url: location.origin + location.pathname, reference: reference(), dealRef: dealRef(),
        supplier: ctx.supplier || '', browser: navigator.userAgent, screen: window.innerWidth + 'x' + window.innerHeight,
        language: navigator.language || '', timeZone: (Intl.DateTimeFormat().resolvedOptions().timeZone || ''),
        time: new Date().toISOString(), errors: errors.slice()
      }
    };
    var fd = new FormData();
    fd.append('turnstileToken', tsToken);
    fd.append('report', JSON.stringify(report));
    if (shot) fd.append('screenshot', shot, shot.name);
    var btn = document.getElementById('ecsSend');
    btn.disabled = true; btn.textContent = 'Sending, please wait';
    window.fetch(ENDPOINT, { method: 'POST', body: fd }).then(function (r) { return r.json().catch(function () { return { status: 'error', reason: 'Unexpected response (HTTP ' + r.status + ').' }; }); })
      .then(function (d) {
        if (d.status !== 'success') throw new Error(d.reason || 'Your report could not be sent.');
        var t = '<strong>Ticket ' + esc(d.caseNumber || '') + '</strong>';
        var extra = d.attachment === 'failed' || d.attachment === 'too_large' || d.attachment === 'wrong_type' ? '<br>Screenshot not attached. Please reply to our email with it.' : '';
        var text = d.merged
          ? t + ' is already open. We have added this report and escalated it.'
          : t + ' created. We will respond within one business day.';
        document.getElementById('ecsBody').innerHTML = '<div class="ecs-msg ok">' + text + extra + '</div><button type="button" class="ecs-btn" id="ecsDone">Close</button>';
        document.getElementById('ecsDone').addEventListener('click', close);
      })
      .catch(function (e) {
        var em = String(e.message || '');
        msg('err', esc(em) + (em.indexOf('@') > -1 ? '' : ' You can also email <a href="mailto:' + IT_EMAIL + '">' + IT_EMAIL + '</a>.'));
        btn.disabled = false; btn.textContent = 'Send To IT Support';
        tsToken = '';
        try { if (tsWidget !== null) window.turnstile.reset(tsWidget); } catch (x) {}
      });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
