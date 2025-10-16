/**
 * Authentication routes
 * User registration, login, and profile management
 */

const express = require('express');
const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { authenticateToken } = require('../middleware/auth');
const { validateRegistration, validateLogin, validateUserUpdate, validatePasswordChange } = require('../middleware/validation');
const { asyncHandler, createResponse, ConflictError, UnauthorizedError, NotFoundError } = require('../middleware/errorHandler');

const router = express.Router();

// Generate JWT token
const generateToken = (userId) => {
  return jwt.sign(
    { userId },
    process.env.JWT_SECRET || 'your-secret-key-change-in-production',
    { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
  );
};

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
router.post('/register', validateRegistration, asyncHandler(async (req, res) => {
  const { email, username, password } = req.body;

  // Check if user already exists
  const existingUser = await User.findOne({
    where: {
      $or: [{ email }, { username }]
    }
  });

  if (existingUser) {
    const field = existingUser.email === email ? 'email' : 'username';
    throw new ConflictError(`User with this ${field} already exists`);
  }

  // Create user
  const user = await User.create({
    email,
    username,
    password // Will be hashed by the model hook
  });

  // Generate token
  const token = generateToken(user.id);

  // Send response (password is excluded by User.toJSON())
  res.status(201).json(createResponse({
    user,
    token
  }, 'User registered successfully', 201));
}));

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
router.post('/login', validateLogin, asyncHandler(async (req, res) => {
  const { username, password } = req.body;

  // Find user by username or email
  const user = await User.findOne({
    where: {
      $or: [{ username }, { email: username }]
    }
  });

  if (!user) {
    throw new UnauthorizedError('Invalid credentials');
  }

  // Check password
  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw new UnauthorizedError('Invalid credentials');
  }

  if (!user.isActive) {
    throw new UnauthorizedError('Account is deactivated');
  }

  // Generate token
  const token = generateToken(user.id);

  // Update last login
  user.lastStudyDate = new Date();
  await user.save();

  res.json(createResponse({
    user,
    token
  }, 'Login successful'));
}));

// @desc    Get current user profile
// @route   GET /api/auth/me
// @access  Private
router.get('/me', authenticateToken, asyncHandler(async (req, res) => {
  const user = req.user;
  
  // Get user stats
  const stats = await user.getStudyStats();
  
  res.json(createResponse({
    user,
    stats
  }, 'User profile retrieved successfully'));
}));

// @desc    Update user profile
// @route   PUT /api/auth/me
// @access  Private
router.put('/me', authenticateToken, validateUserUpdate, asyncHandler(async (req, res) => {
  const user = req.user;
  const { email, username, timezone, preferences } = req.body;

  // Check if email is being changed and is not already taken
  if (email && email !== user.email) {
    const existingUser = await User.findOne({ where: { email } });
    if (existingUser) {
      throw new ConflictError('Email already in use');
    }
    user.email = email;
  }

  // Check if username is being changed and is not already taken
  if (username && username !== user.username) {
    const existingUser = await User.findOne({ where: { username } });
    if (existingUser) {
      throw new ConflictError('Username already in use');
    }
    user.username = username;
  }

  // Update other fields
  if (timezone) user.timezone = timezone;
  if (preferences) {
    user.preferences = { ...user.preferences, ...preferences };
  }

  await user.save();

  res.json(createResponse(user, 'Profile updated successfully'));
}));

// @desc    Change password
// @route   PUT /api/auth/password
// @access  Private
router.put('/password', authenticateToken, validatePasswordChange, asyncHandler(async (req, res) => {
  const user = req.user;
  const { currentPassword, newPassword } = req.body;

  // Verify current password
  const isCurrentPasswordValid = await user.comparePassword(currentPassword);
  if (!isCurrentPasswordValid) {
    throw new UnauthorizedError('Current password is incorrect');
  }

  // Update password
  user.password = newPassword; // Will be hashed by the model hook
  await user.save();

  res.json(createResponse(null, 'Password changed successfully'));
}));

// @desc    Delete user account
// @route   DELETE /api/auth/me
// @access  Private
router.delete('/me', authenticateToken, asyncHandler(async (req, res) => {
  const user = req.user;

  // Soft delete - just deactivate the account
  user.isActive = false;
  await user.save();

  res.json(createResponse(null, 'Account deactivated successfully'));
}));

// @desc    Reactivate user account
// @route   POST /api/auth/reactivate
// @access  Public
router.post('/reactivate', validateLogin, asyncHandler(async (req, res) => {
  const { username, password } = req.body;

  // Find inactive user
  const user = await User.findOne({
    where: {
      $or: [{ username }, { email: username }],
      isActive: false
    }
  });

  if (!user) {
    throw new NotFoundError('No inactive account found with these credentials');
  }

  // Check password
  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw new UnauthorizedError('Invalid credentials');
  }

  // Reactivate account
  user.isActive = true;
  await user.save();

  // Generate token
  const token = generateToken(user.id);

  res.json(createResponse({
    user,
    token
  }, 'Account reactivated successfully'));
}));

// @desc    Refresh token
// @route   POST /api/auth/refresh
// @access  Private
router.post('/refresh', authenticateToken, asyncHandler(async (req, res) => {
  const user = req.user;

  // Generate new token
  const token = generateToken(user.id);

  res.json(createResponse({
    token
  }, 'Token refreshed successfully'));
}));

// @desc    Get user statistics
// @route   GET /api/auth/stats
// @access  Private
router.get('/stats', authenticateToken, asyncHandler(async (req, res) => {
  const user = req.user;
  const { Flashcard, StudySession, UserProgress } = require('../models');

  // Get comprehensive stats
  const totalFlashcards = await Flashcard.count({ where: { userId: user.id, isArchived: false } });
  const totalSessions = await StudySession.count({ where: { userId: user.id, isCompleted: true } });
  
  // Get recent activity (last 30 days)
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  
  const recentProgress = await UserProgress.findAll({
    where: {
      userId: user.id,
      createdAt: {
        $gte: thirtyDaysAgo
      }
    },
    order: [['date', 'DESC']]
  });

  const totalCardsReviewed = recentProgress.reduce((sum, day) => sum + day.cardsReviewed, 0);
  const totalCorrect = recentProgress.reduce((sum, day) => sum + day.correctAnswers, 0);
  const activeDays = recentProgress.filter(day => day.cardsReviewed > 0).length;
  
  const stats = {
    totalFlashcards,
    totalSessions,
    studyStreak: user.studyStreak,
    totalCardsReviewed: user.totalCardsReviewed,
    last30Days: {
      cardsReviewed: totalCardsReviewed,
      correctAnswers: totalCorrect,
      accuracy: totalCardsReviewed > 0 ? ((totalCorrect / totalCardsReviewed) * 100).toFixed(1) : 0,
      activeDays,
      consistency: ((activeDays / 30) * 100).toFixed(1)
    },
    accountInfo: {
      memberSince: user.createdAt,
      lastActive: user.lastStudyDate,
      timezone: user.timezone,
      preferences: user.preferences
    }
  };

  res.json(createResponse(stats, 'User statistics retrieved successfully'));
}));

module.exports = router;