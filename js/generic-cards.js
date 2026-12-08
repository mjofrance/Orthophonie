document.addEventListener('DOMContentLoaded', async () => {
  const file = new URLSearchParams(window.location.search).get('file');
  const title = document.querySelector('#cards-title');
  const content = document.querySelector('#cards-content');

  if (!file) {
    title.textContent = 'Cartes introuvables';
    content.innerHTML = '<p>Aucun fichier n’a été indiqué.</p>';
    return;
  }

  try {
    const response = await fetch('./' + file.replace(/^\.\//, ''));
    if (!response.ok) throw new Error(`Chargement impossible (${response.status})`);
    const deck = await response.json();
    if (deck.type !== 'flashcards' || !Array.isArray(deck.cards)) throw new Error('Format de cartes invalide');

    title.textContent = deck.title || 'Cartes';
    document.title = `${deck.title || 'Cartes'} - OrthoRévisions`;
    let cards = deck.cards.slice();
    let index = 0;
    let reversed = false;

    function render() {
      const card = cards[index];
      content.innerHTML = `
        <div class="cards-toolbar">
          <button type="button" id="shuffle-button">Mélanger</button>
          <div class="generic-progress"><span id="card-count">${index + 1} / ${cards.length}</span></div>
        </div>
        <button type="button" class="flashcard" id="flashcard" aria-label="Retourner la carte">
          <span class="card-face">${escapeHtml(reversed ? card.back : card.front)}</span>
        </button>
        <div class="card-navigation">
          <button type="button" id="previous-button">← Précédent</button>
          <button type="button" id="next-button">Suivant →</button>
        </div>`;

      const flashcard = content.querySelector('#flashcard');
      flashcard.addEventListener('click', () => { reversed = !reversed; render(); });
      content.querySelector('#previous-button').addEventListener('click', () => {
        index = (index - 1 + cards.length) % cards.length;
        reversed = false;
        render();
      });
      content.querySelector('#next-button').addEventListener('click', () => {
        index = (index + 1) % cards.length;
        reversed = false;
        render();
      });
      content.querySelector('#shuffle-button').addEventListener('click', () => {
        for (let i = cards.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [cards[i], cards[j]] = [cards[j], cards[i]];
        }
        index = 0;
        reversed = false;
        render();
      });
    }

    document.addEventListener('keydown', event => {
      if (event.code === 'Space' && !event.repeat) {
        event.preventDefault();
        reversed = !reversed;
        render();
      }
    });

    render();
  } catch (error) {
    title.textContent = 'Impossible de charger les cartes';
    content.innerHTML = `<p>${escapeHtml(error.message)}</p><a class="back-home" href="./index.html">Retour à l'accueil</a>`;
  }
});

function escapeHtml(value) {
  const div = document.createElement('div');
  div.textContent = String(value ?? '');
  return div.innerHTML;
}
