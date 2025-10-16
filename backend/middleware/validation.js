/**
 * Validation middleware
 * Input validation using express-validator
 */

const { body, param, query, validationResult } = require('express-validator');
const { BadRequestError } = require('./errorHandler');

// Handle validation results
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  
  if (!errors.isEmpty()) {
    const formattedErrors = errors.array().map(error => ({
      field: error.path || error.param,
      message: error.msg,
      value: error.value
    }));
    
    return res.status(400).json({
      status: 'error',
      error: 'Validation Error',
      message: 'Input validation failed',
      details: formattedErrors,
      timestamp: new Date().toISOString()
    });
  }
  
  next();
};

// User registration validation
const validateRegistration = [
  body('email')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail()
    .isLength({ max: 255 })
    .withMessage('Email must be less than 255 characters'),
  
  body('username')
    .isLength({ min: 3, max: 50 })
    .withMessage('Username must be between 3 and 50 characters')
    .isAlphanumeric()
    .withMessage('Username can only contain letters and numbers')
    .trim(),
  
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain at least one lowercase letter, one uppercase letter, and one number'),
  
  handleValidationErrors
];

// User login validation
const validateLogin = [
  body('username')
    .notEmpty()
    .withMessage('Username is required')
    .trim(),
  
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  
  handleValidationErrors
];

// Flashcard creation validation
const validateFlashcard = [
  body('question')
    .notEmpty()
    .withMessage('Question is required')
    .isLength({ min: 1, max: 2000 })
    .withMessage('Question must be between 1 and 2000 characters')
    .trim(),
  
  body('answer')
    .notEmpty()
    .withMessage('Answer is required')
    .isLength({ min: 1, max: 2000 })
    .withMessage('Answer must be between 1 and 2000 characters')
    .trim(),
  
  body('difficulty')
    .optional()
    .isIn(['Easy', 'Medium', 'Hard'])
    .withMessage('Difficulty must be Easy, Medium, or Hard'),
  
  body('category')
    .optional()
    .isLength({ max: 100 })
    .withMessage('Category must be less than 100 characters')
    .trim(),
  
  body('tags')
    .optional()
    .isArray()
    .withMessage('Tags must be an array')
    .custom((tags) => {
      if (tags.length > 10) {
        throw new Error('Maximum 10 tags allowed');
      }
      tags.forEach(tag => {
        if (typeof tag !== 'string' || tag.length > 50) {
          throw new Error('Each tag must be a string with maximum 50 characters');
        }
      });
      return true;
    }),
  
  handleValidationErrors
];

// Study session validation
const validateStudySession = [
  body('cardsReviewed')
    .isInt({ min: 0, max: 1000 })
    .withMessage('Cards reviewed must be between 0 and 1000'),
  
  body('correctAnswers')
    .isInt({ min: 0 })
    .withMessage('Correct answers must be a non-negative integer')
    .custom((value, { req }) => {
      if (value > req.body.cardsReviewed) {
        throw new Error('Correct answers cannot exceed total cards reviewed');
      }
      return true;
    }),
  
  body('incorrectAnswers')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Incorrect answers must be a non-negative integer'),
  
  body('durationMinutes')
    .optional()
    .isInt({ min: 0, max: 480 })
    .withMessage('Duration must be between 0 and 480 minutes (8 hours)'),
  
  body('sessionType')
    .optional()
    .isIn(['review', 'new_cards', 'mixed', 'timed', 'spaced_repetition'])
    .withMessage('Invalid session type'),
  
  body('averageResponseTime')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Average response time must be a positive number'),
  
  body('difficultyDistribution')
    .optional()
    .isObject()
    .withMessage('Difficulty distribution must be an object')
    .custom((value) => {
      const validDifficulties = ['Easy', 'Medium', 'Hard'];
      Object.keys(value).forEach(key => {
        if (!validDifficulties.includes(key)) {
          throw new Error(`Invalid difficulty level: ${key}`);
        }
        if (!Number.isInteger(value[key]) || value[key] < 0) {
          throw new Error(`${key} count must be a non-negative integer`);
        }
      });
      return true;
    }),
  
  handleValidationErrors
];

// ID parameter validation
const validateId = [
  param('id')
    .isInt({ min: 1 })
    .withMessage('ID must be a positive integer'),
  
  handleValidationErrors
];

// Pagination validation
const validatePagination = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  
  query('sortBy')
    .optional()
    .isIn(['createdAt', 'updatedAt', 'question', 'difficulty', 'lastReviewed', 'timesReviewed'])
    .withMessage('Invalid sort field'),
  
  query('sortOrder')
    .optional()
    .isIn(['ASC', 'DESC'])
    .withMessage('Sort order must be ASC or DESC'),
  
  handleValidationErrors
];

// Flashcard filtering validation
const validateFlashcardFilters = [
  query('difficulty')
    .optional()
    .isIn(['Easy', 'Medium', 'Hard'])
    .withMessage('Difficulty must be Easy, Medium, or Hard'),
  
  query('category')
    .optional()
    .isLength({ max: 100 })
    .withMessage('Category must be less than 100 characters')
    .trim(),
  
  query('dueForReview')
    .optional()
    .isBoolean()
    .withMessage('dueForReview must be a boolean'),
  
  query('search')
    .optional()
    .isLength({ max: 200 })
    .withMessage('Search query must be less than 200 characters')
    .trim(),
  
  handleValidationErrors
];

// User update validation
const validateUserUpdate = [
  body('email')
    .optional()
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail()
    .isLength({ max: 255 })
    .withMessage('Email must be less than 255 characters'),
  
  body('username')
    .optional()
    .isLength({ min: 3, max: 50 })
    .withMessage('Username must be between 3 and 50 characters')
    .isAlphanumeric()
    .withMessage('Username can only contain letters and numbers')
    .trim(),
  
  body('timezone')
    .optional()
    .isString()
    .withMessage('Timezone must be a string'),
  
  body('preferences')
    .optional()
    .isObject()
    .withMessage('Preferences must be an object')
    .custom((preferences) => {
      if (preferences.dailyGoal && (!Number.isInteger(preferences.dailyGoal) || preferences.dailyGoal < 1 || preferences.dailyGoal > 200)) {
        throw new Error('Daily goal must be between 1 and 200');
      }
      if (preferences.theme && !['light', 'dark'].includes(preferences.theme)) {
        throw new Error('Theme must be light or dark');
      }
      if (preferences.difficulty && !['easy', 'medium', 'hard'].includes(preferences.difficulty)) {
        throw new Error('Difficulty preference must be easy, medium, or hard');
      }
      return true;
    }),
  
  handleValidationErrors
];

// Password change validation
const validatePasswordChange = [
  body('currentPassword')
    .notEmpty()
    .withMessage('Current password is required'),
  
  body('newPassword')
    .isLength({ min: 6 })
    .withMessage('New password must be at least 6 characters long')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('New password must contain at least one lowercase letter, one uppercase letter, and one number'),
  
  body('confirmPassword')
    .custom((value, { req }) => {
      if (value !== req.body.newPassword) {
        throw new Error('Password confirmation does not match new password');
      }
      return true;
    }),
  
  handleValidationErrors
];

// Date range validation
const validateDateRange = [
  query('startDate')
    .optional()
    .isISO8601()
    .withMessage('Start date must be a valid ISO 8601 date'),
  
  query('endDate')
    .optional()
    .isISO8601()
    .withMessage('End date must be a valid ISO 8601 date')
    .custom((endDate, { req }) => {
      if (req.query.startDate && new Date(endDate) <= new Date(req.query.startDate)) {
        throw new Error('End date must be after start date');
      }
      return true;
    }),
  
  handleValidationErrors
];

module.exports = {
  handleValidationErrors,
  validateRegistration,
  validateLogin,
  validateFlashcard,
  validateStudySession,
  validateId,
  validatePagination,
  validateFlashcardFilters,
  validateUserUpdate,
  validatePasswordChange,
  validateDateRange
};