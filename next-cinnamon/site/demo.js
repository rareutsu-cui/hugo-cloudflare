'use strict';
// This is only a browser preview. It never reads or changes desktop settings.
function togglePreview(name) {
    const content = document.getElementById('demo-' + name);
    const tile = document.querySelector('.tile[data-toggle="' + name + '"]');
    if (!content || !tile) return;
    const expand = content.hidden;
    content.hidden = !expand;
    tile.hidden = expand;
    tile.setAttribute('aria-expanded', String(expand));
}
document.querySelectorAll('[data-toggle]').forEach(button => {
    button.addEventListener('click', () => togglePreview(button.dataset.toggle));
});
document.querySelectorAll('.workspaces button').forEach(button => {
    button.addEventListener('click', () => {
        document.querySelectorAll('.workspaces button').forEach(item => item.classList.remove('selected'));
        button.classList.add('selected');
    });
});
