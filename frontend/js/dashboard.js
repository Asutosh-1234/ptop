// dashboard.js - JavaScript for the main dashboard page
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

    // Dashboard-specific functionality
    initializeDashboard();
});

async function initializeDashboard() {
    try {
        // Fetch dashboard statistics
        const response = await fetch(`${API_URL}/dashboard/stats`, {
            headers: {
                'Authorization': `Bearer ${window.auth.getToken()}`
            }
        });

        if (response.ok) {
            const stats = await response.json();
            updateDashboardStats(stats);
        } else if (response.status === 401) {
            // Token expired or invalid
            window.auth.logout();
        }
    } catch (error) {
        console.error('Error initializing dashboard:', error);
    }
}

function updateDashboardStats(stats) {
    // Update dashboard cards with real data when API is available
    console.log('Dashboard stats:', stats);
}
