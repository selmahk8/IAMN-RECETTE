mountLayout('home');
$('#ctaInsta').href = SITE.instagram;

(async function () {
  const box = $('#latest');
  try {
    const recipes = await api('/recipes');
    $('#statRecipes').textContent = recipes.length;
    $('#heroCount').textContent = recipes.length;

    const withImg = recipes.find(r => r.image);
    if (withImg) {
      const frame = $('#heroFrame');
      frame.replaceChildren(el('img', { src: imgUrl(withImg), alt: withImg.title }));
    }

    if (!recipes.length) {
      box.append(el('p', { class: 'empty' }, 'Les premières recettes arrivent très bientôt.'));
    } else {
      recipes.slice(0, 6).forEach(r => box.append(recipeCard(r)));
    }
  } catch (e) {
    box.append(el('p', { class: 'empty' }, 'Impossible de charger les recettes pour le moment.'));
  }
  observeReveal();
})();
