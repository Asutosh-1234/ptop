/**
 * StudySession Model
 * Sequelize model for individual study sessions
 */

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const StudySession = sequelize.define('StudySession', {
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
    cardsReviewed: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        min: {
          args: [0],
          msg: 'Cards reviewed cannot be negative'
        },
        max: {
          args: [1000],
          msg: 'Cards reviewed cannot exceed 1000 per session'
        }
      }
    },
    correctAnswers: {
      type: DataTypes.INTEGER,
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
      allowNull: true,
      defaultValue: 0,
      validate: {
        min: {
          args: [0],
          msg: 'Incorrect answers cannot be negative'
        }
      }
    },
    sessionDate: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false
    },
    durationMinutes: {
      type: DataTypes.INTEGER,
      allowNull: true,
      validate: {
        min: {
          args: [0],
          msg: 'Duration cannot be negative'
        },
        max: {
          args: [480],
          msg: 'Duration cannot exceed 8 hours (480 minutes)'
        }
      }
    },
    sessionType: {
      type: DataTypes.ENUM('review', 'new_cards', 'mixed', 'timed', 'spaced_repetition'),
      defaultValue: 'mixed',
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
    difficultyDistribution: {
      type: DataTypes.JSON,
      defaultValue: {
        Easy: 0,
        Medium: 0,
        Hard: 0
      },
      allowNull: true
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
      validate: {
        len: {
          args: [0, 1000],
          msg: 'Notes cannot exceed 1000 characters'
        }
      }
    },
    completedAt: {
      type: DataTypes.DATE,
      allowNull: true
    },
    isCompleted: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false
    }
  }, {
    tableName: 'study_sessions',
    indexes: [
      {
        fields: ['userId']
      },
      {
        fields: ['sessionDate']
      },
      {
        fields: ['sessionType']
      },
      {
        fields: ['isCompleted']
      },
      {
        fields: ['userId', 'sessionDate']
      },
      {
        fields: ['userId', 'isCompleted']
      }
    ],
    hooks: {
      beforeValidate: (session) => {
        // Calculate incorrect answers if not provided
        if (session.incorrectAnswers === null || session.incorrectAnswers === undefined) {
          session.incorrectAnswers = Math.max(0, session.cardsReviewed - session.correctAnswers);
        }
      },
      beforeSave: (session) => {
        // Validate that correct + incorrect doesn't exceed total
        if (session.correctAnswers + session.incorrectAnswers > session.cardsReviewed) {
          throw new Error('Correct + incorrect answers cannot exceed total cards reviewed');
        }
        
        // Mark as completed if not already set
        if (!session.isCompleted && session.completedAt) {
          session.isCompleted = true;
        }
      }
    }
  });

  // Instance methods
  StudySession.prototype.getAccuracyRate = function() {
    if (this.cardsReviewed === 0) return 0;
    return Math.round((this.correctAnswers / this.cardsReviewed) * 100);
  };

  StudySession.prototype.getDuration = function() {
    if (this.durationMinutes) {
      return this.durationMinutes;
    }
    
    if (this.completedAt && this.createdAt) {
      const durationMs = new Date(this.completedAt) - new Date(this.createdAt);
      return Math.round(durationMs / (1000 * 60)); // Convert to minutes
    }
    
    return null;
  };

  StudySession.prototype.complete = function(notes = null) {
    this.completedAt = new Date();
    this.isCompleted = true;
    if (notes) {
      this.notes = notes;
    }
    if (!this.durationMinutes) {
      this.durationMinutes = this.getDuration();
    }
    return this.save();
  };

  StudySession.prototype.getEfficiencyScore = function() {
    // Calculate efficiency based on accuracy and time
    const accuracy = this.getAccuracyRate();
    const avgTime = this.averageResponseTime || 10; // Default 10 seconds
    
    // Lower time is better, but we want a reasonable minimum
    const timeScore = Math.max(0, 100 - (avgTime - 5) * 2);
    
    // Combine accuracy (70%) and time efficiency (30%)
    return Math.round(accuracy * 0.7 + timeScore * 0.3);
  };

  // Class methods
  StudySession.getUserStats = async function(userId, days = 30) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    
    const sessions = await this.findAll({
      where: {
        userId,
        sessionDate: {
          [sequelize.Sequelize.Op.gte]: startDate
        },
        isCompleted: true
      },
      order: [['sessionDate', 'DESC']]
    });
    
    const totalSessions = sessions.length;
    const totalCards = sessions.reduce((sum, session) => sum + session.cardsReviewed, 0);
    const totalCorrect = sessions.reduce((sum, session) => sum + session.correctAnswers, 0);
    const totalTime = sessions.reduce((sum, session) => sum + (session.durationMinutes || 0), 0);
    
    return {
      totalSessions,
      totalCards,
      totalCorrect,
      totalTime,
      averageAccuracy: totalCards > 0 ? Math.round((totalCorrect / totalCards) * 100) : 0,
      averageSessionTime: totalSessions > 0 ? Math.round(totalTime / totalSessions) : 0,
      sessions
    };
  };

  StudySession.getTodaySession = function(userId) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    return this.findOne({
      where: {
        userId,
        sessionDate: {
          [sequelize.Sequelize.Op.gte]: today,
          [sequelize.Sequelize.Op.lt]: tomorrow
        }
      },
      order: [['createdAt', 'DESC']]
    });
  };

  StudySession.getWeeklyStats = async function(userId) {
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    weekAgo.setHours(0, 0, 0, 0);
    
    const sessions = await this.findAll({
      where: {
        userId,
        sessionDate: {
          [sequelize.Sequelize.Op.gte]: weekAgo
        },
        isCompleted: true
      },
      order: [['sessionDate', 'ASC']]
    });
    
    // Group by day of week
    const weeklyData = {
      Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0, Sun: 0
    };
    
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    
    sessions.forEach(session => {
      const dayName = dayNames[new Date(session.sessionDate).getDay()];
      weeklyData[dayName] += session.cardsReviewed;
    });
    
    return weeklyData;
  };

  return StudySession;
};