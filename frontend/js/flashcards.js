// flashcards.js - JavaScript for the flashcards page
document.addEventListener('DOMContentLoaded', () => {
    const API_URL = 'http://localhost:3002/api';

    // Check authentication
    if (!window.auth.isLoggedIn()) {
        window.location.href = 'login.html';
        return;
    }

    // Mobile Navigation Functions
    window.toggleMobileMenu = () => {
        const nav = document.querySelector('nav');
        const overlay = document.querySelector('.mobile-nav-overlay');

        nav.classList.toggle('mobile-open');
        overlay.classList.toggle('active');
    };

    window.closeMobileMenu = () => {
        const nav = document.querySelector('nav');
        const overlay = document.querySelector('.mobile-nav-overlay');

        nav.classList.remove('mobile-open');
        overlay.classList.remove('active');
    };

    // Close mobile menu when clicking on navigation links
    document.querySelectorAll('nav a').forEach(link => {
        link.addEventListener('click', closeMobileMenu);
    });

    // Close mobile menu on window resize if open
    window.addEventListener('resize', () => {
        if (window.innerWidth > 768) {
            closeMobileMenu();
        }
    });

    // Logout functionality
    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            window.auth.logout();
        });
    }

    // Flashcard-specific functionality
    initializeFlashcards();
});

function initializeFlashcards() {
    // DOM Elements for Flashcards
    const deckSelector = document.getElementById('flashcard-deck-selector');
    const flashcard = document.getElementById('flashcard');
    const cardQuestion = document.getElementById('card-question');
    const cardAnswer = document.getElementById('card-answer');
    const showAnswerBtn = document.getElementById('show-answer-btn');
    const answerButtons = document.getElementById('answer-buttons');
    const correctBtn = document.getElementById('correct-btn');
    const incorrectBtn = document.getElementById('incorrect-btn');
    const currentCardNum = document.getElementById('current-card-num');
    const totalCards = document.getElementById('total-cards');
    const masteredCount = document.getElementById('mastered-count');
    const remainingCount = document.getElementById('remaining-count');

    // Modal Elements
    const addCardButton = document.getElementById('add-card-button');
    const addCardModal = document.getElementById('add-card-modal');
    const closeModalBtn = document.getElementById('close-modal-btn');
    const addCardForm = document.getElementById('add-card-form');
    const newQuestionInput = document.getElementById('new-question');
    const newAnswerInput = document.getElementById('new-answer');

    // Flashcard State
    let currentDecks = [];
    let currentCard = null;
    let selectedDeckId = null;
    let sessionStats = {
        mastered: 0,
        remaining: 3,
        currentCard: 1,
        totalCards: 3
    };

    // Initialize flashcard functionality
    fetchDecks();

    // --- Functions ---

    // Fetch all available decks
    async function fetchDecks() {
        try {
            const response = await fetch(`${API_URL}/decks`, {
                headers: {
                    'Authorization': `Bearer ${window.auth.getToken()}`
                }
            });
            currentDecks = await response.json();
            populateDeckSelector();
            if (currentDecks.length > 0) {
                selectedDeckId = currentDecks[0].id;
                deckSelector.value = selectedDeckId;
                loadFlashcardSession();
            }
        } catch (error) {
            console.error("Error fetching decks:", error);
            cardQuestion.textContent = "Could not load decks. Is the server running?";
        }
    }

    // Populate the deck dropdown
    function populateDeckSelector() {
        deckSelector.innerHTML = '';
        currentDecks.forEach(deck => {
            const option = document.createElement('option');
            option.value = deck.id;
            option.textContent = deck.name;
            deckSelector.appendChild(option);
        });
    }

    // Load flashcard session data
    async function loadFlashcardSession() {
        if (!selectedDeckId) return;

        resetCard();
        cardQuestion.textContent = "Finding the next card...";

        try {
            const response = await fetch(`${API_URL}/cards/${selectedDeckId}/review`, {
                headers: {
                    'Authorization': `Bearer ${window.auth.getToken()}`
                }
            });
            const data = await response.json();

            if (data.message) {
                cardQuestion.textContent = data.message;
                currentCard = null;
                answerButtons.classList.add('hidden');
            } else {
                currentCard = data;
                cardQuestion.textContent = currentCard.question;
                cardAnswer.textContent = currentCard.answer;
                updateSessionStats();
            }
        } catch (error) {
            console.error("Error fetching card:", error);
            cardQuestion.textContent = "Failed to fetch card.";
        }
    }

    // Update session statistics display
    function updateSessionStats() {
        currentCardNum.textContent = sessionStats.currentCard;
        totalCards.textContent = sessionStats.totalCards;
        masteredCount.textContent = sessionStats.mastered;
        remainingCount.textContent = sessionStats.remaining;

        // Update progress bar
        const progressPercentage = (sessionStats.currentCard / sessionStats.totalCards) * 100;
        const progressBar = document.querySelector('.progress-fill');
        if (progressBar) {
            progressBar.style.width = `${progressPercentage}%`;
        }
    }

    // Handle user's answer (correct/incorrect)
    async function handleAnswer(isCorrect) {
        if (!currentCard) return;

        try {
            await fetch(`${API_URL}/cards/${selectedDeckId}/${currentCard.id}/answer`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${window.auth.getToken()}`
                },
                body: JSON.stringify({ isCorrect }),
            });

            // Update session stats based on answer
            if (isCorrect) {
                sessionStats.mastered++;
            }
            sessionStats.remaining = Math.max(0, sessionStats.remaining - 1);

            if (sessionStats.currentCard < sessionStats.totalCards) {
                sessionStats.currentCard++;
                loadFlashcardSession();
            } else {
                // Session complete
                cardQuestion.textContent = "🎉 Session Complete!";
                cardAnswer.textContent = "Great job! You've finished reviewing all cards.";
                answerButtons.classList.add('hidden');
            }

            updateSessionStats();
        } catch (error) {
            console.error("Error submitting answer:", error);
        }
    }

    // Add a new card
    async function handleAddCard(event) {
        event.preventDefault();
        const question = newQuestionInput.value.trim();
        const answer = newAnswerInput.value.trim();

        if (!question || !answer || !selectedDeckId) {
            alert("Please fill in both question and answer.");
            return;
        }

        try {
            const response = await fetch(`${API_URL}/cards/${selectedDeckId}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${window.auth.getToken()}`
                },
                body: JSON.stringify({ question, answer }),
            });

            if (response.ok) {
                closeModal();
                // Optionally, refresh the current card if the deck was empty
                if (!currentCard) {
                    loadFlashcardSession();
                }
            } else {
                 const errorData = await response.json();
                 alert(`Error: ${errorData.message}`);
            }

        } catch (error) {
            console.error("Error adding card:", error);
            alert("Failed to add card. See console for details.");
        }
    }

    // Reset card to its initial state
    function resetCard() {
        flashcard.classList.remove('is-flipped');
        setTimeout(() => {
             answerButtons.classList.add('hidden');
        }, 300); // Match animation duration
    }

    function openModal() {
        addCardModal.classList.remove('hidden');
        addCardModal.classList.add('visible');
    }

    function closeModal() {
        addCardModal.classList.add('hidden');
        addCardModal.classList.remove('visible');
        addCardForm.reset();
    }

    // --- Event Listeners ---

    // Deck selector change
    deckSelector.addEventListener('change', (e) => {
        selectedDeckId = e.target.value;
        loadFlashcardSession();
    });

    // Flashcard interaction
    showAnswerBtn.addEventListener('click', () => {
        if (currentCard) {
            flashcard.classList.add('is-flipped');
            answerButtons.classList.remove('hidden');
        }
    });

    flashcard.addEventListener('click', () => {
        if(currentCard && !flashcard.classList.contains('is-flipped')) {
            flashcard.classList.add('is-flipped');
            answerButtons.classList.remove('hidden');
        }
    });

    // Answer buttons
    correctBtn.addEventListener('click', () => handleAnswer(true));
    incorrectBtn.addEventListener('click', () => handleAnswer(false));

    // Modal Listeners
    addCardButton.addEventListener('click', openModal);
    closeModalBtn.addEventListener('click', closeModal);
    addCardForm.addEventListener('submit', handleAddCard);
    // Close modal on outside click
    addCardModal.addEventListener('click', (e) => {
        if (e.target === addCardModal) {
            closeModal();
        }
    });
}
