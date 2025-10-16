/**
 * Dashboard routes
 * Statistics and progress data for the learning dashboard
 */

const express = require('express');
const { authenticateToken } = require('../middleware/auth');
const { validateDateRange } = require('../middleware/validation');
const { asyncHandler, createResponse } = require('../middleware/errorHandler');
const { User, Flashcard, StudySession, UserProgress } = require('../models');
const { Op } = require('sequelize');

const router = express.Router();

// @desc    Get dashboard statistics
// @route   GET /api/dashboard/stats
// @access  Private
router.get('/stats', authenticateToken, asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  // Get today's progress
  const todayProgress = await UserProgress.findOne({
    where: {
      userId,
      date: today.toISOString().split('T')[0]
    }
  });

  // Get total flashcards count
  const totalCards = await Flashcard.count({
    where: {
      userId,
      isArchived: false
    }
  });

  // Calculate accuracy rate (last 7 days)
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  
  const weeklyProgress = await UserProgress.findAll({
    where: {
      userId,
      date: {
        [Op.gte]: weekAgo.toISOString().split('T')[0]
      }
    }
  });

  const totalReviewed = weeklyProgress.reduce((sum, day) => sum + day.cardsReviewed, 0);
  const totalCorrect = weeklyProgress.reduce((sum, day) => sum + day.correctAnswers, 0);
  const accuracyRate = totalReviewed > 0 ? (totalCorrect / totalReviewed * 100) : 0;

  // Get weekly progress for the chart
  const weeklyData = await UserProgress.getWeeklyProgress(userId);

  // Calculate study streak
  const currentStreak = await UserProgress.getCurrentStreak(userId);

  const stats = {
    study_streak: currentStreak,
    cards_reviewed_today: todayProgress ? todayProgress.cardsReviewed : 0,
    total_cards: totalCards,
    accuracy_rate: Math.round(accuracyRate * 10) / 10,
    weekly_progress: weeklyData
  };

  res.json(createResponse(stats, 'Dashboard statistics retrieved successfully'));
}));

// @desc    Get detailed progress analytics
// @route   GET /api/dashboard/analytics
// @access  Private
router.get('/analytics', authenticateToken, validateDateRange, asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { startDate, endDate, period = 'week' } = req.query;

  let dateRange = {};
  const now = new Date();

  // Set date range based on period or custom dates
  if (startDate && endDate) {
    dateRange = {
      [Op.gte]: startDate,
      [Op.lte]: endDate
    };
  } else {
    const daysBack = period === 'month' ? 30 : period === 'year' ? 365 : 7;
    const start = new Date();
    start.setDate(start.getDate() - daysBack);
    dateRange = {
      [Op.gte]: start.toISOString().split('T')[0]
    };
  }

  // Get progress data
  const progressData = await UserProgress.findAll({
    where: {
      userId,
      date: dateRange
    },
    order: [['date', 'ASC']]
  });

  // Get session data
  const sessionData = await StudySession.findAll({
    where: {
      userId,
      sessionDate: dateRange,
      isCompleted: true
    },
    order: [['sessionDate', 'ASC']]
  });

  // Calculate analytics
  const totalDays = progressData.length;
  const activeDays = progressData.filter(day => day.cardsReviewed > 0).length;
  const totalCards = progressData.reduce((sum, day) => sum + day.cardsReviewed, 0);
  const totalCorrect = progressData.reduce((sum, day) => sum + day.correctAnswers, 0);
  const totalTime = progressData.reduce((sum, day) => sum + day.studyTimeMinutes, 0);
  const goalDays = progressData.filter(day => day.dailyGoalMet).length;

  // Performance trends
  const dailyAverages = progressData.map(day => ({
    date: day.date,
    cardsReviewed: day.cardsReviewed,
    accuracy: day.accuracyRate,
    studyTime: day.studyTimeMinutes,
    goalMet: day.dailyGoalMet
  }));

  // Session analytics
  const sessionAnalytics = {
    totalSessions: sessionData.length,
    averageSessionLength: sessionData.length > 0 ? 
      Math.round(sessionData.reduce((sum, session) => sum + (session.durationMinutes || 0), 0) / sessionData.length) : 0,
    sessionTypes: sessionData.reduce((acc, session) => {
      acc[session.sessionType] = (acc[session.sessionType] || 0) + 1;
      return acc;
    }, {}),
    averageResponseTime: sessionData.length > 0 ?
      sessionData.reduce((sum, session) => sum + (session.averageResponseTime || 0), 0) / sessionData.length : 0
  };

  // Difficulty breakdown
  const difficultyStats = progressData.reduce((acc, day) => {
    if (day.difficultyBreakdown) {
      Object.keys(day.difficultyBreakdown).forEach(difficulty => {
        if (!acc[difficulty]) {
          acc[difficulty] = { reviewed: 0, correct: 0 };
        }
        acc[difficulty].reviewed += day.difficultyBreakdown[difficulty].reviewed || 0;
        acc[difficulty].correct += day.difficultyBreakdown[difficulty].correct || 0;
      });
    }
    return acc;
  }, {});

  // Calculate difficulty accuracy rates
  Object.keys(difficultyStats).forEach(difficulty => {
    const stats = difficultyStats[difficulty];
    stats.accuracy = stats.reviewed > 0 ? (stats.correct / stats.reviewed * 100) : 0;
  });

  const analytics = {
    summary: {
      totalDays,
      activeDays,
      consistency: totalDays > 0 ? (activeDays / totalDays * 100) : 0,
      totalCards,
      totalCorrect,
      overallAccuracy: totalCards > 0 ? (totalCorrect / totalCards * 100) : 0,
      totalStudyTime: totalTime,
      averageStudyTime: activeDays > 0 ? Math.round(totalTime / activeDays) : 0,
      goalAchievement: totalDays > 0 ? (goalDays / totalDays * 100) : 0
    },
    trends: {
      dailyProgress: dailyAverages,
      weeklyTotals: await getWeeklyTotals(progressData),
      improvements: calculateImprovements(dailyAverages)
    },
    sessions: sessionAnalytics,
    difficulty: difficultyStats,
    achievements: await calculateAchievements(userId, progressData, sessionData)
  };

  res.json(createResponse(analytics, 'Analytics retrieved successfully'));
}));

// @desc    Get learning insights
// @route   GET /api/dashboard/insights
// @access  Private
router.get('/insights', authenticateToken, asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const user = req.user;

  // Get flashcards due for review
  const dueCards = await Flashcard.getDueForReview(userId);
  
  // Get recent performance
  const recentSessions = await StudySession.findAll({
    where: {
      userId,
      isCompleted: true
    },
    order: [['sessionDate', 'DESC']],
    limit: 10
  });

  // Get struggling cards (low accuracy)
  const strugglingCards = await Flashcard.findAll({
    where: {
      userId,
      isArchived: false,
      timesReviewed: { [Op.gte]: 3 },
      correctCount: {
        [Op.lt]: require('sequelize').literal('timesReviewed * 0.6') // Less than 60% accuracy
      }
    },
    order: [['correctCount', 'ASC']],
    limit: 10
  });

  // Get mastered cards (high confidence)
  const masteredCards = await Flashcard.findAll({
    where: {
      userId,
      isArchived: false,
      confidenceLevel: 5,
      timesReviewed: { [Op.gte]: 5 }
    },
    order: [['lastReviewed', 'DESC']],
    limit: 10
  });

  // Generate personalized insights
  const insights = {
    dueForReview: {
      count: dueCards.length,
      urgent: dueCards.filter(card => {
        if (!card.nextReviewDate) return true;
        const daysPast = Math.floor((new Date() - new Date(card.nextReviewDate)) / (1000 * 60 * 60 * 24));
        return daysPast > 2;
      }).length
    },
    performance: {
      recentSessions: recentSessions.length,
      averageAccuracy: recentSessions.length > 0 ? 
        Math.round(recentSessions.reduce((sum, session) => sum + session.getAccuracyRate(), 0) / recentSessions.length) : 0,
      improving: isPerformanceImproving(recentSessions),
      consistentStudying: user.studyStreak >= 3
    },
    learning: {
      strugglingCards: strugglingCards.length,
      masteredCards: masteredCards.length,
      totalActive: await Flashcard.count({ where: { userId, isArchived: false } }),
      needsAttention: strugglingCards.slice(0, 5).map(card => ({
        id: card.id,
        question: card.question.substring(0, 100) + (card.question.length > 100 ? '...' : ''),
        accuracy: card.getAccuracyRate(),
        lastReviewed: card.lastReviewed
      }))
    },
    recommendations: await generateRecommendations(userId, user, dueCards, strugglingCards, recentSessions)
  };

  res.json(createResponse(insights, 'Learning insights retrieved successfully'));
}));

// @desc    Get progress comparison
// @route   GET /api/dashboard/compare
// @access  Private
router.get('/compare', authenticateToken, asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { period1 = 'last_week', period2 = 'previous_week' } = req.query;

  const periods = {
    last_week: { days: 7, offset: 0 },
    previous_week: { days: 7, offset: 7 },
    last_month: { days: 30, offset: 0 },
    previous_month: { days: 30, offset: 30 }
  };

  const period1Config = periods[period1];
  const period2Config = periods[period2];

  if (!period1Config || !period2Config) {
    return res.status(400).json(createResponse(null, 'Invalid period specified', 400));
  }

  // Get data for both periods
  const getPeriodData = async (config) => {
    const endDate = new Date();
    endDate.setDate(endDate.getDate() - config.offset);
    const startDate = new Date(endDate);
    startDate.setDate(startDate.getDate() - config.days);

    const progress = await UserProgress.findAll({
      where: {
        userId,
        date: {
          [Op.gte]: startDate.toISOString().split('T')[0],
          [Op.lte]: endDate.toISOString().split('T')[0]
        }
      }
    });

    const totalCards = progress.reduce((sum, day) => sum + day.cardsReviewed, 0);
    const totalCorrect = progress.reduce((sum, day) => sum + day.correctAnswers, 0);
    const totalTime = progress.reduce((sum, day) => sum + day.studyTimeMinutes, 0);
    const activeDays = progress.filter(day => day.cardsReviewed > 0).length;

    return {
      totalCards,
      totalCorrect,
      totalTime,
      activeDays,
      accuracy: totalCards > 0 ? (totalCorrect / totalCards * 100) : 0,
      averagePerDay: activeDays > 0 ? totalCards / activeDays : 0,
      consistency: (activeDays / config.days * 100)
    };
  };

  const [data1, data2] = await Promise.all([
    getPeriodData(period1Config),
    getPeriodData(period2Config)
  ]);

  // Calculate improvements/changes
  const comparison = {
    period1: { label: period1.replace('_', ' '), ...data1 },
    period2: { label: period2.replace('_', ' '), ...data2 },
    changes: {
      cardsReviewed: data1.totalCards - data2.totalCards,
      accuracy: data1.accuracy - data2.accuracy,
      studyTime: data1.totalTime - data2.totalTime,
      consistency: data1.consistency - data2.consistency,
      averagePerDay: data1.averagePerDay - data2.averagePerDay
    },
    improvements: {
      cardsReviewed: data1.totalCards > data2.totalCards,
      accuracy: data1.accuracy > data2.accuracy,
      studyTime: data1.totalTime > data2.totalTime,
      consistency: data1.consistency > data2.consistency
    }
  };

  res.json(createResponse(comparison, 'Progress comparison retrieved successfully'));
}));

// Helper functions
async function getWeeklyTotals(progressData) {
  const weeks = {};
  
  progressData.forEach(day => {
    const date = new Date(day.date);
    const weekStart = new Date(date);
    weekStart.setDate(date.getDate() - date.getDay()); // Start of week (Sunday)
    const weekKey = weekStart.toISOString().split('T')[0];
    
    if (!weeks[weekKey]) {
      weeks[weekKey] = { cards: 0, correct: 0, time: 0 };
    }
    
    weeks[weekKey].cards += day.cardsReviewed;
    weeks[weekKey].correct += day.correctAnswers;
    weeks[weekKey].time += day.studyTimeMinutes;
  });
  
  return Object.keys(weeks).map(week => ({
    week,
    ...weeks[week],
    accuracy: weeks[week].cards > 0 ? (weeks[week].correct / weeks[week].cards * 100) : 0
  }));
}

function calculateImprovements(dailyAverages) {
  if (dailyAverages.length < 2) return {};
  
  const firstHalf = dailyAverages.slice(0, Math.floor(dailyAverages.length / 2));
  const secondHalf = dailyAverages.slice(Math.floor(dailyAverages.length / 2));
  
  const firstAvgAccuracy = firstHalf.reduce((sum, day) => sum + day.accuracy, 0) / firstHalf.length;
  const secondAvgAccuracy = secondHalf.reduce((sum, day) => sum + day.accuracy, 0) / secondHalf.length;
  
  const firstAvgCards = firstHalf.reduce((sum, day) => sum + day.cardsReviewed, 0) / firstHalf.length;
  const secondAvgCards = secondHalf.reduce((sum, day) => sum + day.cardsReviewed, 0) / secondHalf.length;
  
  return {
    accuracyImprovement: secondAvgAccuracy - firstAvgAccuracy,
    volumeImprovement: secondAvgCards - firstAvgCards,
    trending: secondAvgAccuracy > firstAvgAccuracy ? 'up' : 'down'
  };
}

function isPerformanceImproving(recentSessions) {
  if (recentSessions.length < 3) return null;
  
  const recent = recentSessions.slice(0, 3);
  const older = recentSessions.slice(3, 6);
  
  const recentAvg = recent.reduce((sum, session) => sum + session.getAccuracyRate(), 0) / recent.length;
  const olderAvg = older.reduce((sum, session) => sum + session.getAccuracyRate(), 0) / older.length;
  
  return recentAvg > olderAvg;
}

async function generateRecommendations(userId, user, dueCards, strugglingCards, recentSessions) {
  const recommendations = [];
  
  // Study schedule recommendations
  if (dueCards.length > 20) {
    recommendations.push({
      type: 'schedule',
      priority: 'high',
      message: `You have ${dueCards.length} cards due for review. Consider doing shorter, more frequent sessions.`
    });
  }
  
  // Performance recommendations
  if (strugglingCards.length > 5) {
    recommendations.push({
      type: 'performance',
      priority: 'medium',
      message: `Focus on ${strugglingCards.length} cards you're struggling with. Try different study techniques.`
    });
  }
  
  // Consistency recommendations
  if (user.studyStreak < 3) {
    recommendations.push({
      type: 'consistency',
      priority: 'medium',
      message: 'Try to study a little bit every day to build a strong habit and improve retention.'
    });
  }
  
  // Goal recommendations
  const dailyGoal = user.preferences?.dailyGoal || 20;
  const recentAverage = recentSessions.length > 0 ? 
    recentSessions.reduce((sum, session) => sum + session.cardsReviewed, 0) / recentSessions.length : 0;
  
  if (recentAverage < dailyGoal * 0.8) {
    recommendations.push({
      type: 'goal',
      priority: 'low',
      message: `Consider adjusting your daily goal from ${dailyGoal} to ${Math.floor(recentAverage * 1.2)} cards.`
    });
  }
  
  return recommendations;
}

async function calculateAchievements(userId, progressData, sessionData) {
  const achievements = [];
  
  // Streak achievements
  const currentStreak = await UserProgress.getCurrentStreak(userId);
  if (currentStreak >= 7) achievements.push({ type: 'streak', value: currentStreak, label: 'Week Warrior' });
  if (currentStreak >= 30) achievements.push({ type: 'streak', value: currentStreak, label: 'Monthly Master' });
  
  // Volume achievements
  const totalCards = progressData.reduce((sum, day) => sum + day.cardsReviewed, 0);
  if (totalCards >= 100) achievements.push({ type: 'volume', value: totalCards, label: 'Century Club' });
  if (totalCards >= 500) achievements.push({ type: 'volume', value: totalCards, label: 'Knowledge Ninja' });
  
  // Accuracy achievements
  const totalCorrect = progressData.reduce((sum, day) => sum + day.correctAnswers, 0);
  const accuracy = totalCards > 0 ? (totalCorrect / totalCards * 100) : 0;
  if (accuracy >= 85) achievements.push({ type: 'accuracy', value: accuracy, label: 'Precision Pro' });
  if (accuracy >= 95) achievements.push({ type: 'accuracy', value: accuracy, label: 'Perfect Practice' });
  
  return achievements;
}

module.exports = router;
