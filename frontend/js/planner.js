// planner.js - JavaScript for the study planner page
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

    // Planner-specific functionality
    initializePlanner();
});

async function initializePlanner() {
    try {
        // Fetch planner data
        const response = await fetch(`${API_URL}/planner/schedule`, {
            headers: {
                'Authorization': `Bearer ${window.auth.getToken()}`
            }
        });

        if (response.ok) {
            const schedule = await response.json();
            updatePlannerDisplay(schedule);
        } else if (response.status === 401) {
            // Token expired or invalid
            window.auth.logout();
        }
    } catch (error) {
        console.error('Error initializing planner:', error);
    }
}

function updatePlannerDisplay(schedule) {
    // Update planner schedule and goals with real data when API is available
    console.log('Planner schedule:', schedule);

    // Example of how you might update study goals
    // const dailyGoalElement = document.querySelector('.daily-goal');
    // if (dailyGoalElement && schedule.goals) {
    //     dailyGoalElement.textContent = `${schedule.goals.daily}h`;
    // }
}
