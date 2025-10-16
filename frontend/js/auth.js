// auth.js - Authentication handling for login and signup pages
document.addEventListener('DOMContentLoaded', () => {
    const API_URL = 'http://localhost:3002/api';

    // Check if user is already logged in
    if (isLoggedIn()) {
        redirectToDashboard();
    }

    initializeAuth();
});

function initializeAuth() {
    // Login form handling
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);

        // Password toggle functionality
        const togglePassword = document.getElementById('toggle-password');
        const passwordInput = document.getElementById('password');

        if (togglePassword && passwordInput) {
            togglePassword.addEventListener('click', () => {
                const isPassword = passwordInput.type === 'password';
                passwordInput.type = isPassword ? 'text' : 'password';
                togglePassword.innerHTML = isPassword ? '<i class="ph-eye-slash-bold text-lg"></i>' : '<i class="ph-eye-bold text-lg"></i>';
            });
        }
    }

    // Signup form handling
    const signupForm = document.getElementById('signup-form');
    if (signupForm) {
        signupForm.addEventListener('submit', handleSignup);

        // Password toggle functionality for signup
        const toggleSignupPassword = document.getElementById('toggle-signup-password');
        const signupPasswordInput = document.getElementById('signup-password');

        if (toggleSignupPassword && signupPasswordInput) {
            toggleSignupPassword.addEventListener('click', () => {
                const isPassword = signupPasswordInput.type === 'password';
                signupPasswordInput.type = isPassword ? 'text' : 'password';
                toggleSignupPassword.innerHTML = isPassword ? '<i class="ph-eye-slash-bold text-lg"></i>' : '<i class="ph-eye-bold text-lg"></i>';
            });
        }
    }
}

async function handleLogin(event) {
    event.preventDefault();

    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value.trim();

    if (!username || !password) {
        showLoginError('Please fill in all fields');
        return;
    }

    showLoginLoading(true);

    try {
        const response = await fetch(`${API_URL}/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ username, password }),
        });

        const data = await response.json();

        if (response.ok) {
            // Store token and user data
            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));

            // Redirect to dashboard
            redirectToDashboard();
        } else {
            showLoginError(data.message || 'Login failed');
        }
    } catch (error) {
        console.error('Login error:', error);
        showLoginError('Network error. Please try again.');
    } finally {
        showLoginLoading(false);
    }
}

async function handleSignup(event) {
    event.preventDefault();

    const username = document.getElementById('signup-username').value.trim();
    const email = document.getElementById('signup-email').value.trim();
    const password = document.getElementById('signup-password').value.trim();
    const confirmPassword = document.getElementById('confirm-password').value.trim();

    // Validation
    if (!username || !email || !password || !confirmPassword) {
        showSignupError('Please fill in all fields');
        return;
    }

    if (password !== confirmPassword) {
        showSignupError('Passwords do not match');
        return;
    }

    if (password.length < 6) {
        showSignupError('Password must be at least 6 characters long');
        return;
    }

    showSignupLoading(true);

    try {
        const response = await fetch(`${API_URL}/auth/register`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ username, email, password }),
        });

        const data = await response.json();

        if (response.ok) {
            showSignupSuccess('Account created successfully! Redirecting to login...');
            setTimeout(() => {
                window.location.href = 'login.html';
            }, 2000);
        } else {
            showSignupError(data.message || 'Registration failed');
        }
    } catch (error) {
        console.error('Signup error:', error);
        showSignupError('Network error. Please try again.');
    } finally {
        showSignupLoading(false);
    }
}

function showLoginLoading(loading) {
    const loginBtn = document.getElementById('login-btn');
    const loginText = document.getElementById('login-text');
    const loginSpinner = document.getElementById('login-spinner');

    if (loading) {
        loginBtn.disabled = true;
        loginText.textContent = 'Signing In...';
        loginSpinner.classList.remove('hidden');
    } else {
        loginBtn.disabled = false;
        loginText.textContent = 'Sign In';
        loginSpinner.classList.add('hidden');
    }
}

function showSignupLoading(loading) {
    const signupBtn = document.getElementById('signup-btn');
    const signupText = document.getElementById('signup-text');
    const signupSpinner = document.getElementById('signup-spinner');

    if (loading) {
        signupBtn.disabled = true;
        signupText.textContent = 'Creating Account...';
        signupSpinner.classList.remove('hidden');
    } else {
        signupBtn.disabled = false;
        signupText.textContent = 'Create Account';
        signupSpinner.classList.add('hidden');
    }
}

function showLoginError(message) {
    const errorDiv = document.getElementById('login-error');
    const errorMessage = document.getElementById('error-message');

    errorMessage.textContent = message;
    errorDiv.classList.remove('hidden');

    // Hide error after 5 seconds
    setTimeout(() => {
        errorDiv.classList.add('hidden');
    }, 5000);
}

function showSignupError(message) {
    const errorDiv = document.getElementById('signup-error');
    const errorMessage = document.getElementById('signup-error-message');

    errorMessage.textContent = message;
    errorDiv.classList.remove('hidden');

    // Hide error after 5 seconds
    setTimeout(() => {
        errorDiv.classList.add('hidden');
    }, 5000);
}

function showSignupSuccess(message) {
    const successDiv = document.getElementById('signup-success');
    const successMessage = document.getElementById('success-message');

    successMessage.textContent = message;
    successDiv.classList.remove('hidden');

    // Hide success after 3 seconds
    setTimeout(() => {
        successDiv.classList.add('hidden');
    }, 3000);
}

function isLoggedIn() {
    return localStorage.getItem('token') !== null;
}

function redirectToDashboard() {
    window.location.href = 'index.html';
}

// Utility functions for token management (can be used by other pages)
window.auth = {
    isLoggedIn,
    logout: function() {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = 'login.html';
    },
    getToken: function() {
        return localStorage.getItem('token');
    },
    getUser: function() {
        const user = localStorage.getItem('user');
        return user ? JSON.parse(user) : null;
    }
};
