/**
 * Flashcard routes
 * CRUD operations for flashcards
 */

const express = require('express');
const { authenticateToken, validateResourceOwnership } = require('../middleware/auth');
const { validateFlashcard, validateId, validatePagination, validateFlashcardFilters } = require('../middleware/validation');
const { asyncHandler, createResponse, NotFoundError } = require('../middleware/errorHandler');
const { Flashcard, StudySession, UserProgress } = require('../models');
const { Op } = require('sequelize');

const router = express.Router();

// @desc    Get all flashcards for user
// @route   GET /api/flashcards
// @access  Private
router.get('/', authenticateToken, validatePagination, validateFlashcardFilters, asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const {
    page = 1,
    limit = 20,
    sortBy = 'createdAt',
    sortOrder = 'DESC',
    difficulty,
    category,
    dueForReview,
    search,
    includeArchived = false
  } = req.query;

  // Build where conditions
  const whereConditions = {
    userId,
    isArchived: includeArchived === 'true' ? { [Op.or]: [true, false] } : false
  };

  if (difficulty) {
    whereConditions.difficulty = difficulty;
  }

  if (category) {
    whereConditions.category = category;
  }

  if (search) {
    whereConditions[Op.or] = [
      { question: { [Op.like]: `%${search}%` } },
      { answer: { [Op.like]: `%${search}%` } }
    ];
  }

  if (dueForReview === 'true') {
    whereConditions[Op.or] = [
      { nextReviewDate: null },
      { nextReviewDate: { [Op.lte]: new Date() } }
    ];
  }

  // Calculate offset
  const offset = (parseInt(page) - 1) * parseInt(limit);

  // Get flashcards with pagination
  const { count, rows: flashcards } = await Flashcard.findAndCountAll({
    where: whereConditions,
    order: [[sortBy, sortOrder]],
    limit: parseInt(limit),
    offset,
    attributes: {
      include: [
        // Add computed accuracy rate
        [
          require('sequelize').literal(
            'CASE WHEN times_reviewed > 0 THEN ROUND((correct_count * 100.0) / times_reviewed, 1) ELSE 0 END'
          ),
          'accuracyRate'
        ]
      ]
    }
  });

  // Get categories for filter options
  const categories = await Flashcard.findAll({
    where: { userId, isArchived: false },
    attributes: ['category'],
    group: ['category'],
    having: { category: { [Op.ne]: null } }
  });

  const pagination = {
    currentPage: parseInt(page),
    totalPages: Math.ceil(count / parseInt(limit)),
    totalItems: count,
    itemsPerPage: parseInt(limit),
    hasNextPage: parseInt(page) < Math.ceil(count / parseInt(limit)),
    hasPrevPage: parseInt(page) > 1
  };

  res.json(createResponse({
    flashcards,
    pagination,
    filters: {
      availableCategories: categories.map(c => c.category).filter(Boolean),
      totalByDifficulty: await getFlashcardCountsByDifficulty(userId),
      dueForReviewCount: await getDueForReviewCount(userId)
    }
  }, 'Flashcards retrieved successfully'));
}));

// @desc    Get flashcard by ID
// @route   GET /api/flashcards/:id
// @access  Private
router.get('/:id', authenticateToken, validateId, validateResourceOwnership('flashcard'), asyncHandler(async (req, res) => {
  const flashcard = req.resource;

  // Add review history
  const reviewHistory = await StudySession.findAll({
    where: {
      userId: req.user.id
    },
    order: [['sessionDate', 'DESC']],
    limit: 10,
    attributes: ['sessionDate', 'correctAnswers', 'cardsReviewed', 'accuracyRate']
  });

  const flashcardWithHistory = {
    ...flashcard.toJSON(),
    accuracyRate: flashcard.getAccuracyRate(),
    isDueForReview: flashcard.isDueForReview(),
    reviewHistory
  };

  res.json(createResponse(flashcardWithHistory, 'Flashcard retrieved successfully'));
}));

// @desc    Create new flashcard
// @route   POST /api/flashcards
// @access  Private
router.post('/', authenticateToken, validateFlashcard, asyncHandler(async (req, res) => {
  const { question, answer, difficulty = 'Medium', category, tags } = req.body;
  const userId = req.user.id;

  const flashcard = await Flashcard.create({
    userId,
    question,
    answer,
    difficulty,
    category,
    tags: tags || []
  });

  // Update user's new cards learned today
  const today = new Date().toISOString().split('T')[0];
  const progress = await UserProgress.findOrCreateToday(userId);
  progress.newCardsLearned += 1;
  await progress.save();

  res.status(201).json(createResponse(flashcard, 'Flashcard created successfully', 201));
}));

// @desc    Update flashcard
// @route   PUT /api/flashcards/:id
// @access  Private
router.put('/:id', authenticateToken, validateId, validateFlashcard, validateResourceOwnership('flashcard'), asyncHandler(async (req, res) => {
  const flashcard = req.resource;
  const { question, answer, difficulty, category, tags } = req.body;

  // Update fields
  flashcard.question = question;
  flashcard.answer = answer;
  flashcard.difficulty = difficulty;
  flashcard.category = category;
  flashcard.tags = tags || flashcard.tags;

  await flashcard.save();

  res.json(createResponse(flashcard, 'Flashcard updated successfully'));
}));

// @desc    Delete flashcard
// @route   DELETE /api/flashcards/:id
// @access  Private
router.delete('/:id', authenticateToken, validateId, validateResourceOwnership('flashcard'), asyncHandler(async (req, res) => {
  const flashcard = req.resource;

  await flashcard.destroy();

  res.json(createResponse(null, 'Flashcard deleted successfully'));
}));

// @desc    Archive/Unarchive flashcard
// @route   PATCH /api/flashcards/:id/archive
// @access  Private
router.patch('/:id/archive', authenticateToken, validateId, validateResourceOwnership('flashcard'), asyncHandler(async (req, res) => {
  const flashcard = req.resource;
  const { archived = true } = req.body;

  flashcard.isArchived = archived;
  await flashcard.save();

  const action = archived ? 'archived' : 'unarchived';
  res.json(createResponse(flashcard, `Flashcard ${action} successfully`));
}));

// @desc    Review flashcard (record answer)
// @route   POST /api/flashcards/:id/review
// @access  Private
router.post('/:id/review', authenticateToken, validateId, validateResourceOwnership('flashcard'), asyncHandler(async (req, res) => {
  const flashcard = req.resource;
  const { correct, responseTime, confidence } = req.body;

  // Validate input
  if (typeof correct !== 'boolean') {
    return res.status(400).json(createResponse(null, 'Correct field must be a boolean', 400));
  }

  // Update flashcard review stats
  flashcard.updateReviewStats(correct, responseTime);
  
  if (confidence && confidence >= 1 && confidence <= 5) {
    flashcard.confidenceLevel = confidence;
  }

  await flashcard.save();

  // Update today's progress
  const progress = await UserProgress.findOrCreateToday(req.user.id);
  progress.cardsReviewed += 1;
  if (correct) {
    progress.correctAnswers += 1;
  } else {
    progress.incorrectAnswers += 1;
  }

  // Update difficulty breakdown
  if (!progress.difficultyBreakdown) {
    progress.difficultyBreakdown = {
      Easy: { reviewed: 0, correct: 0 },
      Medium: { reviewed: 0, correct: 0 },
      Hard: { reviewed: 0, correct: 0 }
    };
  }
  
  const difficulty = flashcard.difficulty;
  if (progress.difficultyBreakdown[difficulty]) {
    progress.difficultyBreakdown[difficulty].reviewed += 1;
    if (correct) {
      progress.difficultyBreakdown[difficulty].correct += 1;
    }
  }

  await progress.save();

  // Check and update user's study streak
  const user = req.user;
  user.updateStudyStreak();
  user.totalCardsReviewed += 1;
  await user.save();

  res.json(createResponse({
    flashcard: {
      ...flashcard.toJSON(),
      accuracyRate: flashcard.getAccuracyRate(),
      nextReviewDate: flashcard.nextReviewDate
    },
    progress: {
      cardsReviewedToday: progress.cardsReviewed,
      accuracyToday: progress.accuracyRate,
      studyStreak: user.studyStreak
    }
  }, 'Review recorded successfully'));
}));

// @desc    Get flashcards due for review
// @route   GET /api/flashcards/due/review
// @access  Private
router.get('/due/review', authenticateToken, asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { limit = 20 } = req.query;

  const dueCards = await Flashcard.getDueForReview(userId);
  const limitedCards = dueCards.slice(0, parseInt(limit));

  // Add extra metadata
  const cardsWithMetadata = limitedCards.map(card => ({
    ...card.toJSON(),
    accuracyRate: card.getAccuracyRate(),
    daysPastDue: card.nextReviewDate ? Math.floor((new Date() - new Date(card.nextReviewDate)) / (1000 * 60 * 60 * 24)) : 0,
    priority: card.confidenceLevel <= 2 ? 'high' : card.confidenceLevel <= 3 ? 'medium' : 'low'
  }));

  res.json(createResponse({
    cards: cardsWithMetadata,
    totalDue: dueCards.length,
    summary: {
      byDifficulty: await getCardCountsByDifficulty(dueCards),
      byPriority: {
        high: cardsWithMetadata.filter(c => c.priority === 'high').length,
        medium: cardsWithMetadata.filter(c => c.priority === 'medium').length,
        low: cardsWithMetadata.filter(c => c.priority === 'low').length
      }
    }
  }, 'Due cards retrieved successfully'));
}));

// @desc    Get flashcard statistics
// @route   GET /api/flashcards/stats
// @access  Private
router.get('/stats', authenticateToken, asyncHandler(async (req, res) => {
  const userId = req.user.id;

  // Get comprehensive flashcard stats
  const totalCards = await Flashcard.count({ where: { userId, isArchived: false } });
  const archivedCards = await Flashcard.count({ where: { userId, isArchived: true } });
  
  const difficultyStats = await getFlashcardCountsByDifficulty(userId);
  const categoryStats = await getFlashcardCountsByCategory(userId);
  
  // Get performance stats
  const allCards = await Flashcard.findAll({
    where: { userId, isArchived: false, timesReviewed: { [Op.gt]: 0 } },
    attributes: ['correctCount', 'timesReviewed', 'difficulty', 'confidenceLevel', 'averageResponseTime']
  });

  const overallAccuracy = allCards.length > 0 ? 
    allCards.reduce((sum, card) => sum + card.getAccuracyRate(), 0) / allCards.length : 0;

  const averageResponseTime = allCards.length > 0 ?
    allCards.reduce((sum, card) => sum + (card.averageResponseTime || 0), 0) / allCards.length : 0;

  // Get learning progress stats
  const masteredCards = allCards.filter(card => card.confidenceLevel >= 4).length;
  const strugglingCards = allCards.filter(card => card.confidenceLevel <= 2 && card.timesReviewed >= 3).length;
  const dueForReview = await getDueForReviewCount(userId);

  const stats = {
    totals: {
      total: totalCards,
      archived: archivedCards,
      active: totalCards,
      reviewed: allCards.length,
      notReviewed: totalCards - allCards.length
    },
    distribution: {
      byDifficulty: difficultyStats,
      byCategory: categoryStats
    },
    performance: {
      overallAccuracy: Math.round(overallAccuracy * 10) / 10,
      averageResponseTime: Math.round(averageResponseTime * 10) / 10,
      masteredCards,
      strugglingCards,
      masteryRate: totalCards > 0 ? Math.round((masteredCards / totalCards) * 100) : 0
    },
    review: {
      dueForReview,
      overdueCards: await getOverdueCount(userId),
      nextReviewDates: await getNextReviewDates(userId)
    }
  };

  res.json(createResponse(stats, 'Flashcard statistics retrieved successfully'));
}));

// @desc    Bulk operations on flashcards
// @route   POST /api/flashcards/bulk
// @access  Private
router.post('/bulk', authenticateToken, asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { action, cardIds, data } = req.body;

  if (!action || !Array.isArray(cardIds) || cardIds.length === 0) {
    return res.status(400).json(createResponse(null, 'Action and cardIds are required', 400));
  }

  // Verify all cards belong to user
  const cards = await Flashcard.findAll({
    where: {
      id: { [Op.in]: cardIds },
      userId
    }
  });

  if (cards.length !== cardIds.length) {
    return res.status(400).json(createResponse(null, 'Some cards not found or not owned by user', 400));
  }

  let result;
  switch (action) {
    case 'archive':
      result = await Flashcard.update(
        { isArchived: true },
        { where: { id: { [Op.in]: cardIds }, userId } }
      );
      break;
    
    case 'unarchive':
      result = await Flashcard.update(
        { isArchived: false },
        { where: { id: { [Op.in]: cardIds }, userId } }
      );
      break;
    
    case 'delete':
      result = await Flashcard.destroy({
        where: { id: { [Op.in]: cardIds }, userId }
      });
      break;
    
    case 'updateDifficulty':
      if (!data || !data.difficulty) {
        return res.status(400).json(createResponse(null, 'Difficulty is required for this action', 400));
      }
      result = await Flashcard.update(
        { difficulty: data.difficulty },
        { where: { id: { [Op.in]: cardIds }, userId } }
      );
      break;
    
    case 'updateCategory':
      result = await Flashcard.update(
        { category: data.category || null },
        { where: { id: { [Op.in]: cardIds }, userId } }
      );
      break;
    
    default:
      return res.status(400).json(createResponse(null, 'Invalid action', 400));
  }

  res.json(createResponse({
    action,
    affected: Array.isArray(result) ? result[0] : result,
    cardIds
  }, `Bulk ${action} completed successfully`));
}));

// Helper functions
async function getFlashcardCountsByDifficulty(userId) {
  const counts = await Flashcard.findAll({
    where: { userId, isArchived: false },
    attributes: [
      'difficulty',
      [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'count']
    ],
    group: ['difficulty']
  });

  return counts.reduce((acc, item) => {
    acc[item.difficulty] = parseInt(item.dataValues.count);
    return acc;
  }, { Easy: 0, Medium: 0, Hard: 0 });
}

async function getFlashcardCountsByCategory(userId) {
  const counts = await Flashcard.findAll({
    where: { 
      userId, 
      isArchived: false,
      category: { [Op.ne]: null }
    },
    attributes: [
      'category',
      [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'count']
    ],
    group: ['category'],
    order: [[require('sequelize').fn('COUNT', require('sequelize').col('id')), 'DESC']]
  });

  return counts.reduce((acc, item) => {
    acc[item.category] = parseInt(item.dataValues.count);
    return acc;
  }, {});
}

async function getDueForReviewCount(userId) {
  return await Flashcard.count({
    where: {
      userId,
      isArchived: false,
      [Op.or]: [
        { nextReviewDate: null },
        { nextReviewDate: { [Op.lte]: new Date() } }
      ]
    }
  });
}

async function getOverdueCount(userId) {
  const twoDaysAgo = new Date();
  twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
  
  return await Flashcard.count({
    where: {
      userId,
      isArchived: false,
      nextReviewDate: { [Op.lte]: twoDaysAgo }
    }
  });
}

async function getNextReviewDates(userId) {
  const upcomingReviews = await Flashcard.findAll({
    where: {
      userId,
      isArchived: false,
      nextReviewDate: { [Op.gt]: new Date() }
    },
    attributes: ['nextReviewDate'],
    order: [['nextReviewDate', 'ASC']],
    limit: 10
  });

  return upcomingReviews.map(card => card.nextReviewDate);
}

function getCardCountsByDifficulty(cards) {
  return cards.reduce((acc, card) => {
    acc[card.difficulty] = (acc[card.difficulty] || 0) + 1;
    return acc;
  }, { Easy: 0, Medium: 0, Hard: 0 });
}

module.exports = router;