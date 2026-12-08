document.addEventListener('DOMContentLoaded', () => {
    const container = document.querySelector('.container');

    // Un lien d'évitement pour les utilisateurs au clavier.
    const skip = document.createElement('a');
    skip.className = 'skip-link';
    skip.href = '#main-content';
    skip.textContent = 'Aller au contenu';
    document.body.prepend(skip);

    document.querySelectorAll('script:not([src])').forEach(script => script.remove());

    if (container) {
        container.id = 'main-content';
        container.setAttribute('role', 'main');

        document.querySelectorAll('img').forEach((image, index) => {
            if (!image.hasAttribute('alt')) {
                image.alt = `Illustration du questionnaire ${index + 1}`;
            }
            if (!image.hasAttribute('loading')) image.loading = 'lazy';
            if (!image.hasAttribute('decoding')) image.decoding = 'async';
        });

        const homeLinks = document.querySelectorAll('.home-link');
        homeLinks.forEach(link => {
            link.href = window.location.protocol === 'file:'
                ? '../../index.html'
                : 'https://mjofrance.github.io/Orthophonie/';
            link.setAttribute('aria-label', "Retour à l'accueil");
        });

        container.querySelectorAll('[onclick]').forEach(element => {
            const onclick = element.getAttribute('onclick') || '';

            const validateMatch = onclick.match(/validateMultipleAnswer\s*\((.*)\)$/);
            if (validateMatch) {
                const argumentsText = validateMatch[1];
                const arrayMatch = argumentsText.match(/\[([^\]]*)\]/);
                const answers = arrayMatch
                    ? arrayMatch[1].split(',').map(answer => answer.replace(/[\'\"\s]/g, '')).filter(Boolean)
                    : [];
                element.dataset.correctAnswers = JSON.stringify(answers);

                const explanationMatch = argumentsText.match(/[\'\"]([^\'\"]*explanation[^\'\"]*)[\'\"]/i);
                if (explanationMatch) element.dataset.explanationId = explanationMatch[1];
            }

            const directExplanationMatch = onclick.match(/getElementById\([\'\"]([^\'\"]+)[\'\"]\)/);
            if (directExplanationMatch) element.dataset.explanationId = directExplanationMatch[1];

            const checkMatch = onclick.match(/(?:checkAnswer|checkTrueFalse)\([^,]+,[\s]*[\'\"]([^\'\"]+)[\'\"]/);
            if (checkMatch) element.dataset.checkAnswer = checkMatch[1].toLowerCase();

            const checkExplanationMatch = onclick.match(/(?:checkAnswer|checkTrueFalse)\([^,]+,[^,]+,[\s]*[\'\"]([^\'\"]+)[\'\"]\)/);
            if (checkExplanationMatch) element.dataset.explanationId = checkExplanationMatch[1];

            const checkNumberMatch = onclick.match(/checkTrueFalse\([^,]+,[^,]+,[\s]*(\d+)\)/);
            if (checkNumberMatch) element.dataset.explanationId = `explanation${checkNumberMatch[1]}`;

            element.removeAttribute('onclick');
        });

        const toolbar = document.createElement('div');
        toolbar.className = 'quiz-toolbar';
        toolbar.innerHTML = `
            <div class="quiz-progress" aria-live="polite">
                <strong>Progression</strong>
                <span class="progress-count">0 / 0</span>
            </div>
            <div class="progress-track" aria-hidden="true"><div class="progress-bar"></div></div>
            <div class="quiz-score">Score : <strong>0</strong></div>
            <button type="button" class="reset-quiz">Recommencer</button>
        `;
        container.prepend(toolbar);

        const questionElements = [...container.querySelectorAll('.question')];
        questionElements.forEach((question, index) => {
            question.dataset.questionIndex = String(index + 1);
            question.setAttribute('aria-labelledby', `question-title-${index + 1}`);

            const title = question.querySelector('h3');
            if (title) title.id = `question-title-${index + 1}`;

            const textareas = [...question.querySelectorAll('textarea')];
            textareas.forEach((textarea, textareaIndex) => {
                if (!textarea.id) textarea.id = `answer-${index + 1}-${textareaIndex + 1}`;
                const label = document.createElement('label');
                label.htmlFor = textarea.id;
                label.textContent = 'Votre réponse';
                textarea.before(label);
            });

            const explanation = question.querySelector('.explanation');
            if (explanation) {
                explanation.setAttribute('aria-live', 'polite');
                explanation.setAttribute('role', 'status');
            }
        });

        // Transforme les options historiques en véritables boutons accessibles.
        container.querySelectorAll('.option').forEach((option, index) => {
            if (option.tagName !== 'BUTTON') {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = option.className;
                button.innerHTML = option.innerHTML;
                button.dataset.originalText = (option.textContent || '').trim();
                button.setAttribute('aria-pressed', 'false');
                for (const attr of [...option.attributes]) {
                    if (attr.name.startsWith('data-')) button.setAttribute(attr.name, attr.value);
                }
                option.replaceWith(button);
            } else {
                option.dataset.originalText = (option.textContent || '').trim();
                option.setAttribute('aria-pressed', 'false');
            }
        });

        let answered = 0;
        let score = 0;

        const updateProgress = () => {
            const total = questionElements.length;
            const percent = total ? Math.round((answered / total) * 100) : 0;
            toolbar.querySelector('.progress-count').textContent = `${answered} / ${total}`;
            toolbar.querySelector('.progress-bar').style.width = `${percent}%`;
            toolbar.querySelector('.quiz-score strong').textContent = String(score);
        };

        const markAnswered = question => {
            if (!question.classList.contains('answered')) {
                question.classList.add('answered');
                answered += 1;
            }
            updateProgress();
        };

        questionElements.forEach(question => {
            const textarea = question.querySelector('textarea');
            const hasOptions = question.querySelector('.option');
            if (!textarea || hasOptions) return;

            const validateButtons = [...question.querySelectorAll('button')].filter(button => !button.classList.contains('reset-quiz'));
            validateButtons.forEach(button => {
                button.addEventListener('click', () => {
                    const explanation = question.querySelector('.explanation');
                    if (explanation) {
                        explanation.style.display = 'block';
                        explanation.removeAttribute('hidden');
                        markAnswered(question);
                    }
                });
            });
        });

        container.addEventListener('click', event => {
            const option = event.target.closest('.option');
            if (option) {
                option.setAttribute('aria-pressed', option.classList.toggle('selected') ? 'true' : 'false');
                if (option.dataset.checkAnswer) {
                    window.checkAnswer(option, option.dataset.checkAnswer, option.dataset.explanationId);
                }
                return;
            }

            const validateButton = event.target.closest('button');
            if (!validateButton) return;

            if (validateButton.classList.contains('reset-quiz')) return;

            const question = validateButton.closest('.question');
            if (!question) return;

            // Réponses ouvertes / QROC : affiche toujours la correction la plus proche.
            const textarea = question.querySelector('textarea');
            const hasOptions = question.querySelector('.option');
            if (textarea && !hasOptions) {
                const explanation = question.querySelector('.explanation');
                if (explanation) {
                    explanation.style.display = 'block';
                    explanation.removeAttribute('hidden');
                    markAnswered(question);
                }
                return;
            }

            if (validateButton.dataset.correctAnswers) {
                const answers = JSON.parse(validateButton.dataset.correctAnswers);
                const explanationId = validateButton.dataset.explanationId;
                window.validateMultipleAnswer(validateButton, explanationId, answers);
                return;
            }

            if (validateButton.dataset.explanationId) {
                window.showExplanation(validateButton.dataset.explanationId, validateButton);
                return;
            }

            // Fallback universel pour les anciens boutons QROC.
            if (textarea) {
                const explanation = question.querySelector('.explanation');
                if (explanation) {
                    explanation.style.display = 'block';
                    explanation.removeAttribute('hidden');
                    markAnswered(question);
                }
            }
        });

        toolbar.querySelector('.reset-quiz').addEventListener('click', () => {
            answered = 0;
            score = 0;
            questionElements.forEach(question => {
                question.classList.remove('answered');
                question.removeAttribute('data-result');
                question.querySelectorAll('textarea').forEach(textarea => { textarea.value = ''; });
                question.querySelectorAll('.option').forEach(option => {
                    option.classList.remove('selected', 'correct', 'incorrect');
                    option.setAttribute('aria-pressed', 'false');
                    if ('disabled' in option) option.disabled = false;
                });
                const explanation = question.querySelector('.explanation');
                if (explanation) explanation.style.display = 'none';
            });
            updateProgress();
        });

        updateProgress();

        // Fonctions compatibles avec les anciens attributs onclick des cinq pilotes.
        window.toggleSelection = element => {
            if (!element || !element.classList) return;
            const selected = element.classList.toggle('selected');
            element.setAttribute('aria-pressed', selected ? 'true' : 'false');
        };

        window.validateMultipleAnswer = (questionNumberOrButton, secondArg, thirdArg) => {
            let button;
            let correctAnswers;
            let explanationId;

            if (typeof questionNumberOrButton === 'object') {
                button = questionNumberOrButton;
                explanationId = typeof secondArg === 'string' ? secondArg : null;
                correctAnswers = Array.isArray(thirdArg) ? thirdArg : (Array.isArray(secondArg) ? secondArg : []);
            } else {
                correctAnswers = Array.isArray(secondArg) ? secondArg : [];
                button = document.querySelector(`.question button[onclick*="validateMultipleAnswer(${questionNumberOrButton}"]`);
            }

            const question = button?.closest('.question') || document.querySelectorAll('.question')[Number(questionNumberOrButton) - 1];
            if (!question) return;

            const normalized = correctAnswers.map(answer => String(answer).trim().toUpperCase());
            let correctSelections = 0;
            let selectedCount = 0;

            question.querySelectorAll('.option').forEach(option => {
                const text = (option.dataset.originalText || option.textContent).trim();
                const letter = text.charAt(0).toUpperCase();
                const selected = option.classList.contains('selected');
                if (selected) selectedCount += 1;
                if (normalized.includes(letter)) {
                    option.classList.add('correct');
                    if (selected) correctSelections += 1;
                } else if (selected) {
                    option.classList.add('incorrect');
                }
                option.classList.remove('selected');
                option.setAttribute('aria-pressed', 'false');
            });

            const isCorrect = correctSelections === normalized.length && selectedCount === normalized.length;
            if (isCorrect) {
                if (!question.classList.contains('answered')) score += 1;
                question.dataset.result = 'correct';
            } else {
                question.dataset.result = 'incorrect';
            }

            const explanation = explanationId
                ? document.getElementById(explanationId)
                : question.querySelector('.explanation');
            if (explanation) explanation.style.display = 'block';
            markAnswered(question);
        };

        window.checkAnswer = (element, correctAnswer, explanationId) => {
            const question = element.closest('.question');
            const options = element.parentElement.querySelectorAll('.option');
            const wanted = String(correctAnswer).trim().toLowerCase();
            const chosenText = (element.dataset.originalText || element.textContent).trim();
            const chosenLetter = chosenText.charAt(0).toUpperCase();
            const wantedLetter = wanted.length === 1 ? wanted.toUpperCase() : '';
            const isLetterAnswer = wantedLetter !== '' && /^[A-Z]$/.test(wantedLetter);

            options.forEach(option => {
                option.classList.remove('correct', 'incorrect');
                const text = (option.dataset.originalText || option.textContent).trim();
                const letter = text.charAt(0).toUpperCase();
                const textLower = text.toLowerCase();
                const isCorrectOption = isLetterAnswer
                    ? letter === wantedLetter
                    : textLower === wanted;

                if (isCorrectOption) {
                    option.classList.add('correct');
                } else if (option === element) {
                    option.classList.add('incorrect');
                }
                option.setAttribute('aria-pressed', option === element ? 'true' : 'false');
            });

            const chosenIsCorrect = isLetterAnswer
                ? chosenLetter === wantedLetter
                : chosenText.toLowerCase() === wanted;

            if (chosenIsCorrect) {
                if (!question.classList.contains('answered')) score += 1;
                question.dataset.result = 'correct';
            } else {
                question.dataset.result = 'incorrect';
            }

            let resolvedExplanation = null;
            if (typeof explanationId === 'number') {
                resolvedExplanation = document.getElementById(`explanation${explanationId}`);
            } else if (typeof explanationId === 'string') {
                resolvedExplanation = document.getElementById(explanationId);
            }
            const explanation = resolvedExplanation || question?.querySelector('.explanation');
            if (explanation) explanation.style.display = 'block';
            if (question) markAnswered(question);
        };

        window.checkTrueFalse = (element, correctAnswer, questionNumber) => {
            window.checkAnswer(element, correctAnswer, questionNumber ? `explanation${questionNumber}` : null);
        };
    }

    // Chargement automatique du catalogue JSON sur la page d'accueil.
    const catalogueHost = document.querySelector('#json-catalogue');
    if (catalogueHost) {
        const normaliseCategory = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

        fetch('./data/catalogue.json')
            .then(response => {
                if (!response.ok) throw new Error(`Catalogue indisponible (${response.status})`);
                return response.json();
            })
            .then(catalogue => {
                (catalogue.categories || []).forEach(category => {
                    const key = normaliseCategory(category.name);
                    let section = [...document.querySelectorAll('.category')].find(existing => {
                        const heading = existing.querySelector('h2');
                        return heading && normaliseCategory(heading.textContent) === key;
                    });

                    if (!section) {
                        section = document.createElement('section');
                        section.className = 'category';
                        const heading = document.createElement('h2');
                        heading.textContent = category.name;
                        const list = document.createElement('ul');
                        list.className = 'qcm-list';
                        section.append(heading, list);
                        catalogueHost.appendChild(section);
                    }

                    const list = section.querySelector('.qcm-list');
                    (category.items || []).forEach(item => {
                        if (!item.href) return;
                        if ([...list.querySelectorAll('a')].some(link => link.getAttribute('href') === item.href)) return;

                        const li = document.createElement('li');
                        const link = document.createElement('a');
                        if (item.type === 'quiz' || item.type === 'flashcards') {
                            const page = item.type === 'quiz' ? 'quiz.html' : 'cartes.html';
                            link.href = `./${page}?file=${encodeURIComponent(item.href.replace(/^\.\//, ''))}`;
                        } else {
                            link.href = item.href;
                        }
                        link.textContent = item.title;
                        li.appendChild(link);

                        if (item.type === 'quiz' || item.type === 'flashcards') {
                            const badge = document.createElement('span');
                            badge.className = 'type-badge';
                            badge.textContent = item.type === 'quiz' ? '[Quiz]' : '[Cartes]';
                            li.append(' ', badge);
                        }
                        list.appendChild(li);
                    });
                });
            })
            .catch(error => {
                console.warn(error);
            });
    }
});
