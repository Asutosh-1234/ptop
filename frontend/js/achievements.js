// achievements.js - JavaScript for the achievements page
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

    // Achievements-specific functionality
    initializeAchievements();
});

async function initializeAchievements() {
    try {
        // Fetch achievements data
        const response = await fetch(`${API_URL}/achievements`, {
            headers: {
                'Authorization': `Bearer ${window.auth.getToken()}`
            }
        });

        if (response.ok) {
            const achievements = await response.json();
            updateAchievementsDisplay(achievements);
        } else if (response.status === 401) {
            // Token expired or invalid
            window.auth.logout();
        }
    } catch (error) {
        console.error('Error initializing achievements:', error);
    }
}

function updateAchievementsDisplay(achievements) {
    // Update achievements display with real data when API is available
    console.log('Achievements data:', achievements);

    // Example of how you might update achievement cards
    // const totalBadgesElement = document.querySelector('.total-badges');
    // if (totalBadgesElement && achievements.stats) {
    //     totalBadgesElement.textContent = achievements.stats.totalBadges;
    // }
}
