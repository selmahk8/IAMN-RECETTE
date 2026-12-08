mountLayout('recipes');

/* Met à l'échelle la quantité en début de ligne ("200 g de farine", "1/2 citron", "1,5 L d'eau") */
function scaleLine(line, factor) {
  if (factor === 1) return line;
  const m = /^(\d+\s+\d\/\d|\d+\/\d+|\d+(?:[.,]\d+)?)(.*)$/.exec(line.trim());
  if (!m) return line;
  const raw = m[1].trim();
  let n;
  if (raw.includes(' ')) { const [w, f] = raw.split(/\s+/); const [a, b] = f.split('/'); n = +w + a / b; }
  else if (raw.includes('/')) { const [a, b] = raw.split('/'); n = a / b; }
  else n = parseFloat(raw.replace(',', '.'));
  const v = Math.round(n * factor * 100) / 100;
  return String(v).replace('.', ',') + m[2];
}

(async function () {
  const root = $('#recipe');
  const slug = new URLSearchParams(location.search).get('slug');
  let r;
  try { r = await api('/recipes/' + encodeURIComponent(slug || '')); }
  catch {
    root.append(el('div', { class: 'page-hero' },
      el('h1', {}, 'Recette introuvable'),
      el('p', { class: 'lead' }, 'Cette recette n’existe plus ou le lien est incorrect.'),
      el('a', { class: 'btn btn-primary', href: '/recettes' }, 'Retour aux recettes')));
    return;
  }

  document.title = `${r.title} — ${SITE.name}`;
  $('meta[name=description]').content = r.intro || `Recette : ${r.title}`;

  // Données structurées pour Google (rich snippets recettes)
  const ld = {
    '@context': 'https://schema.org', '@type': 'Recipe', name: r.title, description: r.intro,
    author: { '@type': 'Person', name: SITE.name }, datePublished: r.createdAt,
    prepTime: `PT${r.prepTime}M`, cookTime: `PT${r.cookTime}M`, totalTime: `PT${r.prepTime + r.cookTime}M`,
    recipeYield: `${r.servings} personnes`, recipeCategory: r.category,
    recipeIngredient: r.ingredients,
    recipeInstructions: r.steps.map(t => ({ '@type': 'HowToStep', text: t }))
  };
  if (r.image) ld.image = location.origin + imgUrl(r);
  const s = el('script', { type: 'application/ld+json' }); s.textContent = JSON.stringify(ld); document.head.append(s);

  let servings = r.servings;

  const ingList = el('ul');
  function renderIngredients() {
    ingList.replaceChildren();
    r.ingredients.forEach((ing, i) => {
      const id = 'ing' + i;
      const cb = el('input', { type: 'checkbox', id });
      const li = el('li', {}, cb, el('label', { for: id }, scaleLine(ing, servings / r.servings)));
      cb.addEventListener('change', () => li.classList.toggle('done', cb.checked));
      ingList.append(li);
    });
  }
  const count = el('strong', {}, String(servings));
  const factsServ = el('b', {}, String(servings));
  function setServings(n) {
    servings = Math.min(40, Math.max(1, n));
    count.textContent = servings; factsServ.textContent = servings;
    renderIngredients();
  }
  renderIngredients();

  const fact = (value, label) => el('div', { class: 'fact' }, value, el('span', {}, label));

  root.append(
    el('section', { class: 'recipe-hero' },
      el('nav', { class: 'crumbs', 'aria-label': 'Fil d’Ariane' },
        el('a', { href: '/' }, 'Accueil'), ' / ', el('a', { href: '/recettes' }, 'Recettes'), ' / ', r.category),
      el('span', { class: 'eyebrow' }, r.category),
      el('h1', {}, r.title),
      r.intro ? el('p', { class: 'lead' }, r.intro) : null,
      el('div', { class: 'recipe-actions' },
        el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => window.print() }, 'Imprimer la fiche'),
        el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async (e) => {
          const url = location.href;
          if (navigator.share) { try { await navigator.share({ title: r.title, url }); } catch {} }
          else { await navigator.clipboard.writeText(url); e.target.textContent = 'Lien copié ✓'; }
        } }, 'Partager'))),
    el('div', { class: 'recipe-cover' }, imgUrl(r) ? el('img', { src: imgUrl(r), alt: r.title }) : el('div', { class: 'placeholder-art' }, r.title)),
    el('div', { class: 'facts' },
      fact(el('b', {}, fmtTime(r.prepTime)), 'Préparation'),
      fact(el('b', {}, fmtTime(r.cookTime)), 'Cuisson'),
      fact(factsServ, 'Personnes'),
      fact(el('b', {}, r.difficulty), 'Niveau')),
    el('div', { class: 'recipe-layout' },
      el('aside', { class: 'ingredients' },
        el('h2', {}, 'Ingrédients'),
        el('div', { class: 'servings' }, 'Pour',
          el('button', { type: 'button', 'aria-label': 'Moins de personnes', onclick: () => setServings(servings - 1) }, '−'),
          count,
          el('button', { type: 'button', 'aria-label': 'Plus de personnes', onclick: () => setServings(servings + 1) }, '+'),
          'personnes'),
        ingList),
      el('div', { class: 'method' },
        el('h2', {}, 'Préparation'),
        el('ol', { class: 'steps' }, r.steps.map(t => el('li', {}, t))),
        r.tips ? el('div', { class: 'tips' }, el('h3', {}, 'Le conseil de ' + SITE.name.split(' ')[0]), el('p', { style: 'margin:0' }, r.tips)) : null)),
    el('div', { style: 'text-align:center;padding-bottom:2rem' },
      el('a', { class: 'btn btn-primary', href: '/recettes' }, '← Toutes les recettes'))
  );
})();
