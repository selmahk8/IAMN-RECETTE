mountLayout('recipes');

(async function () {
  const list = $('#list'), filters = $('#filters'), search = $('#search');
  let recipes = [], category = 'Toutes';

  try { recipes = await api('/recipes'); }
  catch { list.append(el('p', { class: 'empty' }, 'Impossible de charger les recettes pour le moment.')); return; }

  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  function render() {
    const q = norm(search.value.trim());
    const items = recipes.filter(r =>
      (category === 'Toutes' || r.category === category) &&
      (!q || norm([r.title, r.intro, r.category, ...r.ingredients].join(' ')).includes(q)));
    list.replaceChildren();
    if (!items.length) list.append(el('p', { class: 'empty' }, 'Aucune recette ne correspond à votre recherche.'));
    items.forEach(r => list.append(recipeCard(r)));
    observeReveal();
  }

  const cats = ['Toutes', ...new Set(recipes.map(r => r.category))];
  cats.forEach(c => {
    const b = el('button', { class: 'chip' + (c === category ? ' active' : ''), type: 'button' }, c);
    b.addEventListener('click', () => {
      category = c;
      $$('.chip', filters).forEach(x => x.classList.toggle('active', x === b));
      render();
    });
    filters.append(b);
  });
  search.addEventListener('input', render);
  render();
})();
