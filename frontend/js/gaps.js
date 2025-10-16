// gaps.js - JavaScript for the knowledge gaps page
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

    // Knowledge gaps-specific functionality
    initializeKnowledgeGaps();
});

async function initializeKnowledgeGaps() {
    try {
        // Fetch knowledge gaps data
        const response = await fetch(`${API_URL}/gaps/analysis`, {
            headers: {
                'Authorization': `Bearer ${window.auth.getToken()}`
            }
        });

        if (response.ok) {
            const gaps = await response.json();
            updateGapsDisplay(gaps);
        } else if (response.status === 401) {
            // Token expired or invalid
            window.auth.logout();
        }
    } catch (error) {
        console.error('Error initializing knowledge gaps:', error);
    }
}

function updateGapsDisplay(gaps) {
    // Update knowledge gaps display with real data when API is available
    console.log('Knowledge gaps data:', gaps);

    // Example of how you might update gap areas
    // const weakAreasElement = document.querySelector('.weak-areas-count');
    // if (weakAreasElement && gaps.summary) {
    //     weakAreasElement.textContent = gaps.summary.weakAreas;
    // }
}
