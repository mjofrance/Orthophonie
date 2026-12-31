document.addEventListener('DOMContentLoaded', async () => {
  const params = new URLSearchParams(window.location.search);
  const file = params.get('file');
  const title = document.querySelector('#quiz-title');
  const content = document.querySelector('#quiz-content');

  if (!file) {
    title.textContent = 'Quiz introuvable';
    content.innerHTML = '<p>Aucun fichier n’a été indiqué.</p>';
    return;
  }

  try {
    const response = await fetch('./' + file.replace(/^\.\//, ''));
    if (!response.ok) throw new Error(`Chargement impossible (${response.status})`);
    const quiz = await response.json();
    if (quiz.type !== 'quiz' || !Array.isArray(quiz.questions)) throw new Error('Format de quiz invalide');

    title.textContent = quiz.title || 'Quiz';
    document.title = `${quiz.title || 'Quiz'} - OrthoRévisions`;

    let index = 0;
    let score = 0;
    let answered = false;

    function normalizeCorrectAnswers(correctAnswer) {
      if (Array.isArray(correctAnswer)) return correctAnswer.map(answer => String(answer).trim());
      if (typeof correctAnswer !== 'string') return [];
      const answers = correctAnswer.split(/\s*;\s*/).map(answer => answer.trim()).filter(Boolean);
      return answers.length > 1 ? answers : [correctAnswer.trim()];
    }

    function renderQuestion() {
      answered = false;
      const question = quiz.questions[index];
      const correctAnswers = normalizeCorrectAnswers(question.correct_answer);
      const multipleAnswers = correctAnswers.length > 1;
      content.innerHTML = `
        <div class="generic-progress">Question ${index + 1} / ${quiz.questions.length}</div>
        <div class="progress-track" aria-hidden="true"><div class="progress-bar" style="width:${Math.round(index / quiz.questions.length * 100)}%"></div></div>
        <section class="question">
          <h2>${escapeHtml(question.question)}</h2>
          <div class="options" role="${multipleAnswers ? 'group' : 'radiogroup'}">
            ${(question.options || []).map((option, optionIndex) => `
              <button type="button" class="option" role="${multipleAnswers ? 'checkbox' : 'radio'}" aria-checked="false" data-index="${optionIndex}">${escapeHtml(option)}</button>
            `).join('')}
          </div>
          ${question.hint ? '<button type="button" class="secondary-action" id="hint-button">Afficher l’indice</button><div class="explanation" id="hint"></div>' : ''}
          <div id="validation-message" aria-live="polite"></div>
          <button type="button" id="validate-button" disabled>Valider ma réponse</button>
        </section>`;

      const selected = [];
      content.querySelectorAll('.option').forEach(option => {
        option.addEventListener('click', () => {
          if (answered) return;
          if (multipleAnswers) {
            const isSelected = option.classList.toggle('selected');
            option.setAttribute('aria-checked', String(isSelected));
            if (isSelected) selected.push(option);
            else selected.splice(selected.indexOf(option), 1);
          } else {
            content.querySelectorAll('.option').forEach(other => {
              other.classList.remove('selected');
              other.setAttribute('aria-checked', 'false');
            });
            option.classList.add('selected');
            option.setAttribute('aria-checked', 'true');
            selected.splice(0, selected.length, option);
          }
          content.querySelector('#validate-button').disabled = selected.length === 0;
        });
      });

      const hintButton = content.querySelector('#hint-button');
      if (hintButton) {
        hintButton.addEventListener('click', () => {
          const hint = content.querySelector('#hint');
          hint.style.display = 'block';
          hint.textContent = question.hint;
          hintButton.hidden = true;
        });
      }

      content.querySelector('#validate-button').addEventListener('click', () => {
        if (selected.length === 0 || answered) return;
        answered = true;
        const chosenAnswers = selected.map(option => option.textContent);
        const isCorrect = multipleAnswers
          ? chosenAnswers.length === correctAnswers.length && chosenAnswers.every(answer => correctAnswers.includes(answer))
          : chosenAnswers[0] === correctAnswers[0];
        if (isCorrect) score++;

        content.querySelectorAll('.option').forEach(option => {
          option.disabled = true;
          option.classList.remove('selected', 'incorrect');
          option.setAttribute('aria-checked', 'false');
          if (correctAnswers.includes(option.textContent.trim())) option.classList.add('correct');
          else if (selected.includes(option)) option.classList.add('incorrect');
        });

        const message = content.querySelector('#validation-message');
        message.className = isCorrect ? 'result correct-result' : 'result incorrect-result';
        message.textContent = isCorrect
          ? 'Bonne réponse.'
          : `Réponse attendue : ${correctAnswers.join(' • ')}`;

        const validate = content.querySelector('#validate-button');
        validate.textContent = index === quiz.questions.length - 1 ? 'Voir mon score' : 'Question suivante';
        validate.disabled = false;
        validate.addEventListener('click', () => {
          if (index === quiz.questions.length - 1) renderResult();
          else { index++; renderQuestion(); }
        }, { once: true });
      });
    }

    function renderResult() {
      content.innerHTML = `
        <section class="result-card">
          <h2>Résultat final</h2>
          <p class="final-score">${score} / ${quiz.questions.length}</p>
          <a class="home-button" href="./index.html">Retour à l'accueil</a>
          <button type="button" id="retry-button" class="secondary-action">Recommencer</button>
        </section>`;
      content.querySelector('#retry-button').addEventListener('click', () => { index = 0; score = 0; renderQuestion(); });
    }

    renderQuestion();
  } catch (error) {
    title.textContent = 'Impossible de charger le quiz';
    content.innerHTML = `<p>${escapeHtml(error.message)}</p><a class="back-home" href="./index.html">Retour à l'accueil</a>`;
  }
});

function escapeHtml(value) {
  const div = document.createElement('div');
  div.textContent = String(value ?? '');
  return div.innerHTML;
}
