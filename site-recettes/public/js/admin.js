(function () {
  const loginView = $('#loginView'), dashView = $('#dashView');
  const form = $('#recipeForm'), msg = $('#formMsg');
  let editingSlug = null, newImage = null, currentImage = null;

  /* ---------- Connexion ---------- */
  async function init() {
    const { admin } = await api('/me').catch(() => ({ admin: false }));
    loginView.classList.toggle('hidden', admin);
    dashView.classList.toggle('hidden', !admin);
    if (admin) loadList();
  }

  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('#loginErr'); err.classList.add('hidden');
    try {
      await api('/login', { method: 'POST', body: { password: $('#pw').value } });
      $('#pw').value = '';
      init();
    } catch (ex) { err.textContent = ex.message; err.classList.remove('hidden'); }
  });

  $('#logout').addEventListener('click', async () => { await api('/logout', { method: 'POST' }); init(); });

  /* ---------- Image : redimensionnée côté navigateur ---------- */
  const drop = $('#drop'), fileInput = $('#file');
  drop.addEventListener('click', () => fileInput.click());
  drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('drag'); }));
  drop.addEventListener('drop', e => handleFile(e.dataTransfer.files[0]));
  fileInput.addEventListener('click', e => e.stopPropagation());
  fileInput.addEventListener('change', () => handleFile(fileInput.files[0]));

  function handleFile(file) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return flash('Format non pris en charge (JPEG, PNG ou WebP).', true);
    const img = new Image();
    img.onload = () => {
      const max = 1800, scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      newImage = c.toDataURL('image/jpeg', 0.86);
      showPreview(newImage);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => flash('Impossible de lire cette image.', true);
    img.src = URL.createObjectURL(file);
  }
  function showPreview(src) {
    $('#dropPreview').replaceChildren(src ? el('img', { src, alt: 'Aperçu' }) : '');
    $('#dropText').textContent = src ? 'Cliquez pour changer la photo' : 'Cliquez ou glissez une photo ici (JPEG, PNG, WebP)';
  }

  /* ---------- Formulaire ---------- */
  const lines = v => v.split('\n').map(s => s.trim()).filter(Boolean);
  function flash(text, isErr) {
    msg.textContent = text; msg.className = 'alert ' + (isErr ? 'err' : 'ok');
    msg.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function resetForm() {
    form.reset(); editingSlug = null; newImage = null; currentImage = null; showPreview(null);
    $('#formTitle').textContent = 'Nouvelle recette'; $('#submitBtn').textContent = 'Publier la recette';
    $('#cancelEdit').classList.add('hidden');
  }
  $('#cancelEdit').addEventListener('click', () => { resetForm(); msg.className = 'alert hidden'; });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    msg.className = 'alert hidden';
    const body = {
      title: $('#title').value, intro: $('#intro').value, category: $('#category').value,
      difficulty: $('#difficulty').value, prepTime: $('#prepTime').value, cookTime: $('#cookTime').value,
      servings: $('#servings').value, ingredients: lines($('#ingredients').value), steps: lines($('#steps').value),
      tips: $('#tips').value
    };
    if (newImage) body.image = newImage;
    const btn = $('#submitBtn'); btn.disabled = true;
    try {
      const saved = await api(editingSlug ? '/recipes/' + editingSlug : '/recipes', { method: editingSlug ? 'PUT' : 'POST', body });
      const wasEdit = !!editingSlug;
      resetForm();
      flash(wasEdit ? 'Recette mise à jour.' : 'Recette publiée ! Elle est déjà visible sur le site.', false);
      msg.append(' ', el('a', { href: '/recette?slug=' + saved.slug, target: '_blank', style: 'text-decoration:underline' }, 'Voir la recette'));
      loadList();
    } catch (ex) {
      if (/Connexion requise/.test(ex.message)) return init();
      flash(ex.message, true);
    } finally { btn.disabled = false; }
  });

  /* ---------- Liste ---------- */
  async function loadList() {
    const box = $('#adminList');
    const recipes = await api('/recipes').catch(() => []);
    box.replaceChildren();
    if (!recipes.length) box.append(el('p', { style: 'color:var(--ink-soft)' }, 'Aucune recette pour le moment.'));
    recipes.forEach(r => {
      box.append(el('div', { class: 'admin-item' },
        imgUrl(r) ? el('img', { src: imgUrl(r), alt: '' }) : el('div', { class: 'ph' }),
        el('div', { class: 'info' }, el('b', {}, r.title), el('span', {}, `${r.category} · ${new Date(r.createdAt).toLocaleDateString('fr-FR')}`)),
        el('a', { class: 'btn btn-ghost btn-sm', href: '/recette?slug=' + r.slug, target: '_blank' }, 'Voir'),
        el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => edit(r) }, 'Modifier'),
        el('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: () => remove(r) }, 'Supprimer')));
    });
  }

  function edit(r) {
    editingSlug = r.slug; newImage = null; currentImage = r.image;
    $('#title').value = r.title; $('#intro').value = r.intro; $('#category').value = r.category;
    $('#difficulty').value = r.difficulty; $('#prepTime').value = r.prepTime; $('#cookTime').value = r.cookTime;
    $('#servings').value = r.servings; $('#ingredients').value = r.ingredients.join('\n');
    $('#steps').value = r.steps.join('\n'); $('#tips').value = r.tips || '';
    showPreview(imgUrl(r));
    $('#formTitle').textContent = 'Modifier la recette'; $('#submitBtn').textContent = 'Enregistrer les modifications';
    $('#cancelEdit').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function remove(r) {
    if (!confirm(`Supprimer définitivement « ${r.title} » ?`)) return;
    try { await api('/recipes/' + r.slug, { method: 'DELETE' }); if (editingSlug === r.slug) resetForm(); loadList(); }
    catch (ex) { flash(ex.message, true); }
  }

  init();
})();
