/* Configuration du site — modifiez simplement ces valeurs */
const SITE = {
  name: 'IAMN RECETTE',
  brandHtml: 'IAMN <span>RECETTE</span>',
  tagline: 'Cuisine de saison, gourmande et accessible',
  instagram: 'https://instagram.com/',
  tiktok: 'https://tiktok.com/',
  youtube: 'https://youtube.com/',
  contactEmail: 'contact@exemple.fr'
};

/* ---------- Utilitaires ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null) n.append(c.nodeType ? c : document.createTextNode(c));
  return n;
}

async function api(path, options = {}) {
  const res = await fetch('/api' + path, {
    credentials: 'same-origin',
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Une erreur est survenue.');
  return data;
}

const fmtTime = m => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m} min`;
const imgUrl = r => r.image ? `/uploads/${r.image}` : null;
const isNew = r => Date.now() - new Date(r.createdAt).getTime() < 1000 * 60 * 60 * 24 * 14;

const ICON_CLOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const ICON_USER = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></svg>';

function icon(svg) { const s = el('span'); s.innerHTML = svg; return s.firstChild; }

/* ---------- Header / Footer ---------- */
function mountLayout(active) {
  const links = [['/', 'Accueil', 'home'], ['/recettes', 'Recettes', 'recipes'], ['/a-propos', 'À propos', 'about']];
  const header = el('header', { class: 'site-header' },
    el('div', { class: 'container nav' },
      Object.assign(el('a', { class: 'brand', href: '/', 'aria-label': SITE.name + ' — accueil' }), { innerHTML: SITE.brandHtml }),
      el('button', { class: 'menu-btn', 'aria-label': 'Ouvrir le menu', 'aria-expanded': 'false' }, el('span'), el('span'), el('span')),
      el('ul', {}, links.map(([href, label, key]) =>
        el('li', {}, el('a', { class: 'link', href, 'aria-current': key === active ? 'page' : false }, label))))
    ));
  const btn = $('.menu-btn', header), ul = $('ul', header);
  btn.addEventListener('click', () => {
    const open = ul.classList.toggle('open');
    btn.setAttribute('aria-expanded', open);
  });

  const footer = el('footer', { class: 'site-footer' },
    el('div', { class: 'container foot' },
      el('div', {}, el('strong', {}, SITE.name), ` — ${SITE.tagline}`, el('br'), `© ${new Date().getFullYear()} Tous droits réservés.`),
      el('ul', {},
        el('li', {}, el('a', { href: SITE.instagram, target: '_blank', rel: 'noopener' }, 'Instagram')),
        el('li', {}, el('a', { href: SITE.tiktok, target: '_blank', rel: 'noopener' }, 'TikTok')),
        el('li', {}, el('a', { href: SITE.youtube, target: '_blank', rel: 'noopener' }, 'YouTube')),
        el('li', {}, el('a', { href: 'mailto:' + SITE.contactEmail }, 'Contact')))
    ));
  document.body.prepend(header);
  document.body.append(footer);
  document.body.prepend(el('a', { class: 'skip', href: '#main' }, 'Aller au contenu'));
}

/* ---------- Carte recette ---------- */
function recipeCard(r) {
  const thumb = el('div', { class: 'thumb' },
    imgUrl(r)
      ? el('img', { src: imgUrl(r), alt: r.title, loading: 'lazy' })
      : el('div', { class: 'placeholder-art' }, r.title),
    isNew(r) ? el('span', { class: 'new-flag' }, 'Nouveau') : null);
  const meta = el('div', { class: 'meta' },
    el('span', {}, icon(ICON_CLOCK), fmtTime(r.prepTime + r.cookTime)),
    el('span', {}, icon(ICON_USER), `${r.servings} pers.`),
    el('span', {}, r.difficulty));
  return el('a', { class: 'card reveal', href: '/recette?slug=' + encodeURIComponent(r.slug) },
    thumb,
    el('div', { class: 'body' },
      el('div', { class: 'tag' }, r.category),
      el('h3', {}, r.title),
      el('p', { class: 'excerpt' }, r.intro || ''),
      meta));
}

/* ---------- Animation d'apparition ---------- */
function observeReveal() {
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: .12 });
  $$('.reveal:not(.in)').forEach(n => io.observe(n));
}
