/**
 * Progress routes
 * Study session recording and progress tracking
 */

const express = require('express');
const { authenticateToken } = require('../middleware/auth');
const { validateStudySession, validateDateRange } = require('../middleware/validation');
const { asyncHandler, createResponse } = require('../middleware/errorHandler');
const { StudySession, UserProgress, User, Flashcard } = require('../models');
const { Op } = require('sequelize');

const router = express.Router();

// @desc    Record a study session
// @route   POST /api/progress/session
// @access  Private
router.post('/session', authenticateToken, validateStudySession, asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const {
    cardsReviewed,
    correctAnswers,
    incorrectAnswers,
    durationMinutes,
    sessionType = 'mixed',
    averageResponseTime,
    difficultyDistribution,
    notes
  } = req.body;

  // Create study session
  const session = await StudySession.create({
    userId,
    cardsReviewed,
    correctAnswers,
    incorrectAnswers: incorrectAnswers || (cardsReviewed - correctAnswers),
    durationMinutes,
    sessionType,
    averageResponseTime,
    difficultyDistribution: difficultyDistribution || { Easy: 0, Medium: 0, Hard: 0 },
    notes,
    isCompleted: true,
    completedAt: new Date()
  });

  // Update or create today's progress
  const progress = await UserProgress.findOrCreateToday(userId);
  
  progress.updateProgress({
    cardsReviewed,
    correctAnswers,
    incorrectAnswers: incorrectAnswers || (cardsReviewed - correctAnswers),
    durationMinutes,
    averageResponseTime,
    difficultyDistribution
  });

  // Check if daily goal is met
  await progress.checkDailyGoal();
  progress.sessionsCompleted += 1;
  progress.streakDay = true; // Mark as a streak day
  
  await progress.save();

  // Update user statistics
  const user = req.user;
  user.updateStudyStreak();
  user.totalCardsReviewed += cardsReviewed;
  await user.save();

  // Get updated stats for response
  const updatedStats = {
    studyStreak: user.studyStreak,
    totalCardsReviewed: user.totalCardsReviewed,
    todayProgress: {
      cardsReviewed: progress.cardsReviewed,
      accuracy: progress.accuracyRate,
      studyTime: progress.studyTimeMinutes,
      goalMet: progress.dailyGoalMet,
      sessionsCompleted: progress.sessionsCompleted
    },
    sessionStats: {
      accuracy: session.getAccuracyRate(),
      efficiency: session.getEfficiencyScore(),
      duration: session.getDuration()
    }
  };

  res.status(201).json(createResponse({
    session,
    progress: updatedStats
  }, 'Study session recorded successfully', 201));
}));

// @desc    Get study sessions
// @route   GET /api/progress/sessions
// @access  Private
router.get('/sessions', authenticateToken, validateDateRange, asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const {
    startDate,
    endDate,
    sessionType,
    limit = 20,
    offset = 0,
    includeIncomplete = false
  } = req.query;

  // Build where conditions
  const whereConditions = {
    userId,
    isCompleted: includeIncomplete === 'true' ? { [Op.or]: [true, false] } : true
  };

  // Date range filter
  if (startDate && endDate) {
    whereConditions.sessionDate = {
      [Op.between]: [startDate, endDate]
    };
  } else if (startDate) {
    whereConditions.sessionDate = { [Op.gte]: startDate };
  } else if (endDate) {
    whereConditions.sessionDate = { [Op.lte]: endDate };
  }

  // Session type filter
  if (sessionType) {
    whereConditions.sessionType = sessionType;
  }

  const sessions = await StudySession.findAll({
    where: whereConditions,
    order: [['sessionDate', 'DESC']],
    limit: parseInt(limit),
    offset: parseInt(offset),
    attributes: {
      include: [
        // Add computed accuracy rate
        [
          require('sequelize').literal(
            'CASE WHEN cards_reviewed > 0 THEN ROUND((correct_answers * 100.0) / cards_reviewed, 1) ELSE 0 END'
          ),
          'accuracyRate'
        ]
      ]
    }
  });

  // Add session statistics
  const sessionsWithStats = sessions.map(session => ({
    ...session.toJSON(),
    efficiency: session.getEfficiencyScore(),
    duration: session.getDuration()
  }));

  // Get summary statistics
  const totalSessions = sessions.length;
  const totalCards = sessions.reduce((sum, session) => sum + session.cardsReviewed, 0);
  const totalCorrect = sessions.reduce((sum, session) => sum + session.correctAnswers, 0);
  const totalTime = sessions.reduce((sum, session) => sum + (session.durationMinutes || 0), 0);

  const summary = {
    totalSessions,
    totalCards,
    totalCorrect,
    totalTime,
    averageAccuracy: totalCards > 0 ? Math.round((totalCorrect / totalCards) * 100) : 0,
    averageSessionTime: totalSessions > 0 ? Math.round(totalTime / totalSessions) : 0,
    averageCardsPerSession: totalSessions > 0 ? Math.round(totalCards / totalSessions) : 0
  };

  res.json(createResponse({
    sessions: sessionsWithStats,
    summary
  }, 'Study sessions retrieved successfully'));
}));

// @desc    Get current active session
// @route   GET /api/progress/session/active
// @access  Private
router.get('/session/active', authenticateToken, asyncHandler(async (req, res) => {
  const userId = req.user.id;

  const activeSession = await StudySession.findOne({
    where: {
      userId,
      isCompleted: false
    },
    order: [['createdAt', 'DESC']]
  });

  if (!activeSession) {
    return res.json(createResponse(null, 'No active session found'));
  }

  res.json(createResponse(activeSession, 'Active session retrieved successfully'));
}));

// @desc    Start a new study session
// @route   POST /api/progress/session/start
// @access  Private
router.post('/session/start', authenticateToken, asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { sessionType = 'mixed', notes } = req.body;

  // Check if there's already an active session
  const existingSession = await StudySession.findOne({
    where: {
      userId,
      isCompleted: false
    }
  });

  if (existingSession) {
    return res.status(400).json(createResponse(null, 'You already have an active session. Please complete it first.', 400));
  }

  // Create new session
  const session = await StudySession.create({
    userId,
    cardsReviewed: 0,
    correctAnswers: 0,
    sessionType,
    notes,
    isCompleted: false
  });

  res.status(201).json(createResponse(session, 'Study session started successfully', 201));
}));

// @desc    Complete active study session
// @route   PUT /api/progress/session/complete
// @access  Private
router.put('/session/complete', authenticateToken, asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { notes } = req.body;

  const activeSession = await StudySession.findOne({
    where: {
      userId,
      isCompleted: false
    },
    order: [['createdAt', 'DESC']]
  });

  if (!activeSession) {
    return res.status(404).json(createResponse(null, 'No active session found', 404));
  }

  // Complete the session
  await activeSession.complete(notes);

  res.json(createResponse(activeSession, 'Study session completed successfully'));
}));

// @desc    Get user progress history
// @route   GET /api/progress/history
// @access  Private
router.get('/history', authenticateToken, validateDateRange, asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { startDate, endDate, period = 'month' } = req.query;

  let dateRange = {};
  if (startDate && endDate) {
    dateRange = {
      [Op.between]: [startDate, endDate]
    };
  } else {
    const daysBack = period === 'week' ? 7 : period === 'year' ? 365 : 30;
    const start = new Date();
    start.setDate(start.getDate() - daysBack);
    dateRange = {
      [Op.gte]: start.toISOString().split('T')[0]
    };
  }

  const progressHistory = await UserProgress.findAll({
    where: {
      userId,
      date: dateRange
    },
    order: [['date', 'ASC']]
  });

  // Fill in missing dates with zero values
  const filledHistory = fillMissingDates(progressHistory, dateRange);

  // Calculate trends
  const trends = calculateTrends(filledHistory);

  res.json(createResponse({
    history: filledHistory,
    trends,
    summary: {
      totalDays: filledHistory.length,
      activeDays: filledHistory.filter(day => day.cardsReviewed > 0).length,
      totalCards: filledHistory.reduce((sum, day) => sum + day.cardsReviewed, 0),
      averageAccuracy: calculateAverageAccuracy(filledHistory)
    }
  }, 'Progress history retrieved successfully'));
}));

// @desc    Get daily progress for today
// @route   GET /api/progress/today
// @access  Private
router.get('/today', authenticateToken, asyncHandler(async (req, res) => {
  const userId = req.user.id;
  
  const todayProgress = await UserProgress.findOrCreateToday(userId);
  await todayProgress.checkDailyGoal();

  // Get today's sessions
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const todaySessions = await StudySession.findAll({
    where: {
      userId,
      sessionDate: {
        [Op.gte]: today,
        [Op.lt]: tomorrow
      },
      isCompleted: true
    },
    order: [['sessionDate', 'ASC']]
  });

  // Get efficiency metrics
  const efficiency = todayProgress.getEfficiencyMetrics();

  // Get user's daily goal
  const user = await User.findByPk(userId);
  const dailyGoal = user.preferences?.dailyGoal || 20;

  const progressData = {
    ...todayProgress.toJSON(),
    efficiency,
    dailyGoal,
    goalProgress: (todayProgress.cardsReviewed / dailyGoal) * 100,
    sessions: todaySessions,
    streak: user.studyStreak
  };

  res.json(createResponse(progressData, 'Today\'s progress retrieved successfully'));
}));

// @desc    Get progress statistics
// @route   GET /api/progress/stats
// @access  Private
router.get('/stats', authenticateToken, asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { period = 'all' } = req.query;

  let dateFilter = {};
  if (period !== 'all') {
    const daysBack = period === 'week' ? 7 : period === 'month' ? 30 : period === 'year' ? 365 : null;
    if (daysBack) {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - daysBack);
      dateFilter = {
        date: { [Op.gte]: startDate.toISOString().split('T')[0] }
      };
    }
  }

  // Get progress data
  const progressData = await UserProgress.findAll({
    where: { userId, ...dateFilter },
    order: [['date', 'ASC']]
  });

  // Get session data
  const sessionData = await StudySession.findAll({
    where: { 
      userId, 
      isCompleted: true,
      ...(dateFilter.date && { sessionDate: { [Op.gte]: dateFilter.date[Op.gte] } })
    }
  });

  // Calculate comprehensive stats
  const stats = await calculateComprehensiveStats(progressData, sessionData, userId);

  res.json(createResponse(stats, 'Progress statistics retrieved successfully'));
}));

// @desc    Set daily goal
// @route   PUT /api/progress/goal
// @access  Private
router.put('/goal', authenticateToken, asyncHandler(async (req, res) => {
  const { dailyGoal } = req.body;

  if (!dailyGoal || dailyGoal < 1 || dailyGoal > 200) {
    return res.status(400).json(createResponse(null, 'Daily goal must be between 1 and 200', 400));
  }

  const user = req.user;
  user.preferences = {
    ...user.preferences,
    dailyGoal: parseInt(dailyGoal)
  };
  
  await user.save();

  // Update today's progress goal status
  const todayProgress = await UserProgress.findOrCreateToday(user.id);
  await todayProgress.checkDailyGoal();
  await todayProgress.save();

  res.json(createResponse({
    dailyGoal: parseInt(dailyGoal),
    currentProgress: todayProgress.cardsReviewed,
    goalMet: todayProgress.dailyGoalMet
  }, 'Daily goal updated successfully'));
}));

// Helper functions
function fillMissingDates(progressData, dateRange) {
  if (progressData.length === 0) return [];

  const startDate = new Date(dateRange[Op.gte] || dateRange[Op.between][0]);
  const endDate = new Date(dateRange[Op.lte] || dateRange[Op.between][1] || new Date());
  
  const filledData = [];
  const dataMap = new Map(progressData.map(p => [p.date, p]));
  
  for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
    const dateStr = d.toISOString().split('T')[0];
    const existing = dataMap.get(dateStr);
    
    if (existing) {
      filledData.push(existing);
    } else {
      filledData.push({
        date: dateStr,
        cardsReviewed: 0,
        correctAnswers: 0,
        accuracyRate: 0,
        studyTimeMinutes: 0,
        dailyGoalMet: false,
        streakDay: false
      });
    }
  }
  
  return filledData;
}

function calculateTrends(history) {
  if (history.length < 2) return {};

  const midpoint = Math.floor(history.length / 2);
  const firstHalf = history.slice(0, midpoint);
  const secondHalf = history.slice(midpoint);

  const firstAvgCards = firstHalf.reduce((sum, day) => sum + day.cardsReviewed, 0) / firstHalf.length;
  const secondAvgCards = secondHalf.reduce((sum, day) => sum + day.cardsReviewed, 0) / secondHalf.length;

  const firstAvgAccuracy = calculateAverageAccuracy(firstHalf);
  const secondAvgAccuracy = calculateAverageAccuracy(secondHalf);

  return {
    volumeTrend: secondAvgCards > firstAvgCards ? 'increasing' : secondAvgCards < firstAvgCards ? 'decreasing' : 'stable',
    accuracyTrend: secondAvgAccuracy > firstAvgAccuracy ? 'improving' : secondAvgAccuracy < firstAvgAccuracy ? 'declining' : 'stable',
    volumeChange: secondAvgCards - firstAvgCards,
    accuracyChange: secondAvgAccuracy - firstAvgAccuracy
  };
}

function calculateAverageAccuracy(progressData) {
  const validDays = progressData.filter(day => day.cardsReviewed > 0);
  if (validDays.length === 0) return 0;
  
  const totalCards = validDays.reduce((sum, day) => sum + day.cardsReviewed, 0);
  const totalCorrect = validDays.reduce((sum, day) => sum + day.correctAnswers, 0);
  
  return totalCards > 0 ? (totalCorrect / totalCards * 100) : 0;
}

async function calculateComprehensiveStats(progressData, sessionData, userId) {
  const totalDays = progressData.length;
  const activeDays = progressData.filter(day => day.cardsReviewed > 0).length;
  const totalCards = progressData.reduce((sum, day) => sum + day.cardsReviewed, 0);
  const totalCorrect = progressData.reduce((sum, day) => sum + day.correctAnswers, 0); 
  const totalTime = progressData.reduce((sum, day) => sum + day.studyTimeMinutes, 0);
  const goalDays = progressData.filter(day => day.dailyGoalMet).length;

  // Get current streak
  const currentStreak = await UserProgress.getCurrentStreak(userId);

  // Session stats
  const totalSessions = sessionData.length;
  const avgSessionTime = totalSessions > 0 ? 
    sessionData.reduce((sum, session) => sum + (session.durationMinutes || 0), 0) / totalSessions : 0;

  // Performance metrics
  const consistency = totalDays > 0 ? (activeDays / totalDays * 100) : 0;
  const overallAccuracy = totalCards > 0 ? (totalCorrect / totalCards * 100) : 0;
  const goalAchievement = totalDays > 0 ? (goalDays / totalDays * 100) : 0;

  return {
    overview: {
      totalDays,
      activeDays,
      consistency: Math.round(consistency),
      currentStreak,
      totalCards,
      overallAccuracy: Math.round(overallAccuracy * 10) / 10
    },
    volume: {
      totalCards,
      averagePerDay: activeDays > 0 ? Math.round(totalCards / activeDays) : 0,
      totalSessions,
      averageCardsPerSession: totalSessions > 0 ? Math.round(totalCards / totalSessions) : 0
    },
    time: {
      totalTime,
      averagePerDay: activeDays > 0 ? Math.round(totalTime / activeDays) : 0,
      averageSessionTime: Math.round(avgSessionTime),
      efficiency: totalTime > 0 ? Math.round(totalCards / (totalTime / 60)) : 0 // cards per hour
    },
    goals: {
      goalAchievement: Math.round(goalAchievement),
      goalDays,
      missedGoalDays: totalDays - goalDays
    },
    performance: {
      overallAccuracy: Math.round(overallAccuracy * 10) / 10,
      totalCorrect,
      totalIncorrect: totalCards - totalCorrect,
      bestStreak: currentStreak // Could be enhanced to track all-time best
    }
  };
}

module.exports = router;
