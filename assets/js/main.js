// Batala Geneva — petits comportements du site (menu, galerie, formulaires)

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// --- Menu mobile ---------------------------------------------------------
const toggle = $('[data-nav-toggle]');
const nav = $('[data-nav]');
if (toggle && nav) {
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!open));
    document.body.classList.toggle('nav-open', !open);
  });
  $$('a', nav).forEach(a => a.addEventListener('click', () => {
    toggle.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('nav-open');
  }));
}

// --- En-tête qui se densifie au scroll -----------------------------------
const header = $('[data-header]');
const onScroll = () => header && header.classList.toggle('scrolled', window.scrollY > 40);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

// --- Visionneuse photos --------------------------------------------------
const dlg = $('[data-lightbox-dialog]');
if (dlg && dlg.showModal) {
  const img = $('img', dlg);
  $$('[data-lightbox]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    img.src = a.href;
    dlg.showModal();
  }));
  dlg.addEventListener('click', () => dlg.close());
}

// --- Formulaires ---------------------------------------------------------
const NOT_CONFIGURED = k => !k || k.startsWith('A-REMPLACER');

function collect(form) {
  // Regroupe les cases cochées d'un même nom : "Statique, Défilé"
  const data = {};
  for (const [k, v] of new FormData(form)) {
    if (v === '' || k === 'botcheck') continue;
    data[k] = data[k] ? `${data[k]}, ${v}` : v;
  }
  return data;
}

function asText(data) {
  return Object.entries(data)
    .filter(([k]) => !['access_key', 'subject', 'from_name', 'redirect'].includes(k))
    .map(([k, v]) => `${k} : ${v}`).join('\n');
}

$$('form[data-form]').forEach(form => {
  const status = $('[data-status]', form);
  const btn = $('button[type=submit]', form);
  const say = (msg, kind = '') => { status.textContent = msg; status.className = `form-status ${kind}`; };

  // Afficher le champ "parcours" seulement si Défilé est coché, et "détails logement" si Logement = Oui
  const showIf = () => {
    const defile = $('input[name="Format"][value="Défilé"]', form);
    $$('[data-show-if="Défilé"]', form).forEach(el => el.hidden = defile && !defile.checked);
    const loge = $('input[name="Logement"][value="Oui"]', form);
    $$('[data-show-if-logement]', form).forEach(el => el.hidden = loge && !loge.checked);
  };
  form.addEventListener('change', showIf);
  showIf();

  // Fiche prestation : pré-remplissage via l'adresse (?evenement=…&date=…&lieu=…&nom=…&email=…)
  const qs = new URLSearchParams(location.search);
  $$('[data-prefill]', form).forEach(el => { const v = qs.get(el.dataset.prefill); if (v && !el.value) el.value = v; });

  // Contact : présélection du sujet via ?sujet=rejoindre
  const sel = $('[data-subject-select]', form);
  if (sel && new URLSearchParams(location.search).get('sujet') === 'rejoindre') sel.value = 'Rejoindre le groupe';

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if ($('.hp', form).checked) return;

    // Validation
    let ok = form.checkValidity();
    $$('[data-group-required]', form).forEach(g => {
      const any = $$('input', g).some(i => i.checked);
      g.classList.toggle('invalid', !any);
      if (!any) ok = false;
    });
    form.classList.add('was-validated');
    if (!ok) {
      say('Il manque quelques informations (champs en rouge).', 'error');
      const first = $(':invalid, .invalid', form);
      first && first.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const data = collect(form);
    if (form.dataset.form === 'devis') {
      data.subject = `Demande de devis · ${data['Événement'] || data['Thème'] || ''} · ${data['Date'] || ''}`.replace(/ · $/, '');
    } else if (form.dataset.form === 'fiche') {
      data.subject = `Fiche prestation · ${data['Événement'] || data['Nom'] || data['Organisation'] || 'sans nom'}${data['Date'] ? ' · ' + data['Date'] : ''}`;
    } else {
      data.subject = `[Site] ${data['Sujet'] || 'Message'} · ${data['Nom'] || ''}`;
    }

    // Clé Web3Forms pas encore configurée → on ouvre l'email pré-rempli
    if (NOT_CONFIGURED(data.access_key)) {
      const to = form.closest('main').querySelector('a[href^="mailto:"]').href.split('?')[0];
      location.href = `${to}?subject=${encodeURIComponent(data.subject)}&body=${encodeURIComponent(asText(data))}`;
      return;
    }

    btn.disabled = true;
    say('Envoi en cours…');
    try {
      const res = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || res.status);
      location.href = data.redirect;
    } catch (err) {
      btn.disabled = false;
      say("Oups, l'envoi n'a pas fonctionné. Réessayez ou écrivez-nous directement par email.", 'error');
    }
  });
});
