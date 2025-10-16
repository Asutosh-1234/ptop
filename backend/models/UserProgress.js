/**
 * UserProgress Model
 * Sequelize model for daily progress tracking
 */

const { DataTypes, Op } = require('sequelize');

module.exports = (sequelize) => {
  const UserProgress = sequelize.define('UserProgress', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id'
      },
      onDelete: 'CASCADE'
    },
    date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      defaultValue: DataTypes.NOW
    },
    cardsReviewed: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
      validate: {
        min: {
          args: [0],
          msg: 'Cards reviewed cannot be negative'
        }
      }
    },
    correctAnswers: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
      validate: {
        min: {
          args: [0],
          msg: 'Correct answers cannot be negative'
        }
      }
    },
    incorrectAnswers: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
      validate: {
        min: {
          args: [0],
          msg: 'Incorrect answers cannot be negative'
        }
      }
    },
    accuracyRate: {
      type: DataTypes.FLOAT,
      defaultValue: 0.0,
      allowNull: false,
      validate: {
        min: {
          args: [0],
          msg: 'Accuracy rate cannot be negative'
        },
        max: {
          args: [100],
          msg: 'Accuracy rate cannot exceed 100%'
        }
      }
    },
    studyTimeMinutes: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
      validate: {
        min: {
          args: [0],
          msg: 'Study time cannot be negative'
        }
      }
    },
    newCardsLearned: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
      validate: {
        min: {
          args: [0],
          msg: 'New cards learned cannot be negative'
        }
      }
    },
    sessionsCompleted: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
      validate: {
        min: {
          args: [0],
          msg: 'Sessions completed cannot be negative'
        }
      }
    },
    dailyGoalMet: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false
    },
    streakDay: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false
    },
    averageResponseTime: {
      type: DataTypes.FLOAT,
      allowNull: true,
      validate: {
        min: {
          args: [0],
          msg: 'Average response time cannot be negative'
        }
      }
    },
    difficultyBreakdown: {
      type: DataTypes.JSON,
      defaultValue: {
        Easy: { reviewed: 0, correct: 0 },
        Medium: { reviewed: 0, correct: 0 },
        Hard: { reviewed: 0, correct: 0 }
      },
      allowNull: true
    }
  }, {
    tableName: 'user_progress',
    indexes: [
      {
        unique: true,
        fields: ['userId', 'date']
      },
      {
        fields: ['date']
      },
      {
        fields: ['userId']
      },
      {
        fields: ['dailyGoalMet']
      },
      {
        fields: ['streakDay']
      }
    ],
    hooks: {
      beforeSave: (progress) => {
        // Calculate accuracy rate
        if (progress.cardsReviewed > 0) {
          progress.accuracyRate = (progress.correctAnswers / progress.cardsReviewed) * 100;
        } else {
          progress.accuracyRate = 0;
        }
        
        // Ensure correct + incorrect = total reviewed
        if (progress.correctAnswers + progress.incorrectAnswers !== progress.cardsReviewed) {
          progress.incorrectAnswers = progress.cardsReviewed - progress.correctAnswers;
        }
      }
    }
  });

  // Instance methods
  UserProgress.prototype.updateProgress = function(sessionData) {
    this.cardsReviewed += sessionData.cardsReviewed || 0;
    this.correctAnswers += sessionData.correctAnswers || 0;
    this.incorrectAnswers += sessionData.incorrectAnswers || 0;
    this.studyTimeMinutes += sessionData.durationMinutes || 0;
    this.newCardsLearned += sessionData.newCardsLearned || 0;
    this.sessionsCompleted += 1;
    
    // Update average response time
    if (sessionData.averageResponseTime) {
      if (this.averageResponseTime) {
        const totalTime = this.averageResponseTime * (this.sessionsCompleted - 1) + sessionData.averageResponseTime;
        this.averageResponseTime = totalTime / this.sessionsCompleted;
      } else {
        this.averageResponseTime = sessionData.averageResponseTime;
      }
    }
    
    // Update difficulty breakdown
    if (sessionData.difficultyDistribution) {
      const breakdown = this.difficultyBreakdown || {
        Easy: { reviewed: 0, correct: 0 },
        Medium: { reviewed: 0, correct: 0 },
        Hard: { reviewed: 0, correct: 0 }
      };
      
      Object.keys(sessionData.difficultyDistribution).forEach(difficulty => {
        if (breakdown[difficulty]) {
          breakdown[difficulty].reviewed += sessionData.difficultyDistribution[difficulty];
          // Assume proportional correctness based on overall session accuracy
          const sessionAccuracy = sessionData.correctAnswers / sessionData.cardsReviewed;
          breakdown[difficulty].correct += Math.round(sessionData.difficultyDistribution[difficulty] * sessionAccuracy);
        }
      });
      
      this.difficultyBreakdown = breakdown;
    }
    
    return this;
  };

  UserProgress.prototype.checkDailyGoal = async function() {
    const user = await sequelize.models.User.findByPk(this.userId);
    if (!user) return false;
    
    const dailyGoal = user.preferences?.dailyGoal || 20;
    this.dailyGoalMet = this.cardsReviewed >= dailyGoal;
    return this.dailyGoalMet;
  };

  UserProgress.prototype.getEfficiencyMetrics = function() {
    return {
      cardsPerMinute: this.studyTimeMinutes > 0 ? (this.cardsReviewed / this.studyTimeMinutes).toFixed(2) : 0,
      accuracyRate: this.accuracyRate.toFixed(1),
      averageResponseTime: this.averageResponseTime ? this.averageResponseTime.toFixed(1) : null,
      sessionsCompleted: this.sessionsCompleted,
      goalProgress: {
        completed: this.cardsReviewed,
        goalMet: this.dailyGoalMet
      }
    };
  };

  // Class methods
  UserProgress.findOrCreateToday = async function(userId) {
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD format
    
    const [progress, created] = await this.findOrCreate({
      where: {
        userId,
        date: today
      },
      defaults: {
        userId,
        date: today
      }
    });
    
    return progress;
  };

  UserProgress.getWeeklyProgress = async function(userId) {
    const today = new Date();
    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 6); // Include today, so 7 days total
    
    const progress = await this.findAll({
      where: {
        userId,
        date: {
          [Op.gte]: weekAgo.toISOString().split('T')[0],
          [Op.lte]: today.toISOString().split('T')[0]
        }
      },
      order: [['date', 'ASC']]
    });
    
    // Fill in missing days with zeros
    const weeklyData = { Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0, Sun: 0 };
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    
    progress.forEach(day => {
      const date = new Date(day.date);
      const dayName = dayNames[date.getDay()];
      weeklyData[dayName] = day.cardsReviewed;
    });
    
    return weeklyData;
  };

  UserProgress.getMonthlyStats = async function(userId, monthsBack = 1) {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - monthsBack);
    
    const progress = await this.findAll({
      where: {
        userId,
        date: {
          [Op.gte]: startDate.toISOString().split('T')[0],
          [Op.lte]: endDate.toISOString().split('T')[0]
        }
      },
      order: [['date', 'ASC']]
    });
    
    const totalCards = progress.reduce((sum, day) => sum + day.cardsReviewed, 0);
    const totalCorrect = progress.reduce((sum, day) => sum + day.correctAnswers, 0);
    const totalTime = progress.reduce((sum, day) => sum + day.studyTimeMinutes, 0);
    const daysStudied = progress.filter(day => day.cardsReviewed > 0).length;
    const goalsMetCount = progress.filter(day => day.dailyGoalMet).length;
    
    return {
      totalCards,
      totalCorrect,
      totalTime,
      daysStudied,
      goalsMetCount,
      averageAccuracy: totalCards > 0 ? (totalCorrect / totalCards * 100).toFixed(1) : 0,
      averageCardsPerDay: daysStudied > 0 ? Math.round(totalCards / daysStudied) : 0,
      averageStudyTime: daysStudied > 0 ? Math.round(totalTime / daysStudied) : 0,
      consistency: progress.length > 0 ? ((daysStudied / progress.length) * 100).toFixed(1) : 0,
      progress
    };
  };

  UserProgress.getCurrentStreak = async function(userId) {
    const progress = await this.findAll({
      where: {
        userId,
        streakDay: true
      },
      order: [['date', 'DESC']],
      limit: 365 // Maximum reasonable streak
    });
    
    if (progress.length === 0) return 0;
    
    let streak = 0;
    const today = new Date().toISOString().split('T')[0];
    let currentDate = new Date(today);
    
    for (const day of progress) {
      const dayDate = new Date(day.date);
      const expectedDate = new Date(currentDate);
      
      if (dayDate.toISOString().split('T')[0] === expectedDate.toISOString().split('T')[0]) {
        streak++;
        currentDate.setDate(currentDate.getDate() - 1);
      } else {
        break;
      }
    }
    
    return streak;
  };

  return UserProgress;
};