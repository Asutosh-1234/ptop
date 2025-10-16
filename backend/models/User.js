/**
 * User Model
 * Sequelize model for user accounts and authentication
 */

const { DataTypes } = require('sequelize');
const bcrypt = require('bcryptjs');

module.exports = (sequelize) => {
  const User = sequelize.define('User', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    email: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
      validate: {
        isEmail: {
          msg: 'Please provide a valid email address'
        },
        len: {
          args: [1, 255],
          msg: 'Email must be between 1 and 255 characters'
        }
      }
    },
    username: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
      validate: {
        len: {
          args: [3, 50],
          msg: 'Username must be between 3 and 50 characters'
        },
        isAlphanumeric: {
          msg: 'Username can only contain letters and numbers'
        }
      }
    },
    password: {
      type: DataTypes.STRING,
      allowNull: false,
      validate: {
        len: {
          args: [6, 100],
          msg: 'Password must be at least 6 characters long'
        }
      }
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false
    },
    studyStreak: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
      validate: {
        min: {
          args: [0],
          msg: 'Study streak cannot be negative'
        }
      }
    },
    totalCardsReviewed: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
      validate: {
        min: {
          args: [0],
          msg: 'Total cards reviewed cannot be negative'
        }
      }
    },
    lastStudyDate: {
      type: DataTypes.DATE,
      allowNull: true
    },
    profilePicture: {
      type: DataTypes.STRING,
      allowNull: true,
      validate: {
        isUrl: {
          msg: 'Profile picture must be a valid URL'
        }
      }
    },
    timezone: {
      type: DataTypes.STRING,
      defaultValue: 'UTC',
      allowNull: false
    },
    preferences: {
      type: DataTypes.JSON,
      defaultValue: {
        dailyGoal: 20,
        notifications: true,
        theme: 'light',
        difficulty: 'medium'
      }
    }
  }, {
    tableName: 'users',
    indexes: [
      {
        unique: true,
        fields: ['email']
      },
      {
        unique: true,
        fields: ['username']
      },
      {
        fields: ['isActive']
      },
      {
        fields: ['lastStudyDate']
      }
    ],
    hooks: {
      beforeCreate: async (user) => {
        if (user.password) {
          user.password = await bcrypt.hash(user.password, 12);
        }
      },
      beforeUpdate: async (user) => {
        if (user.changed('password')) {
          user.password = await bcrypt.hash(user.password, 12);
        }
      }
    }
  });

  // Instance methods
  User.prototype.comparePassword = async function(candidatePassword) {
    return bcrypt.compare(candidatePassword, this.password);
  };

  User.prototype.toJSON = function() {
    const values = { ...this.get() };
    delete values.password;
    return values;
  };

  User.prototype.updateStudyStreak = function() {
    const today = new Date();
    const lastStudy = this.lastStudyDate ? new Date(this.lastStudyDate) : null;
    
    if (!lastStudy) {
      this.studyStreak = 1;
    } else {
      const daysDiff = Math.floor((today - lastStudy) / (1000 * 60 * 60 * 24));
      
      if (daysDiff === 0) {
        // Same day, no change to streak
        return this.studyStreak;
      } else if (daysDiff === 1) {
        // Consecutive day, increment streak
        this.studyStreak += 1;
      } else {
        // Gap in days, reset streak
        this.studyStreak = 1;
      }
    }
    
    this.lastStudyDate = today;
    return this.studyStreak;
  };

  User.prototype.getStudyStats = async function() {
    const { StudySession, UserProgress } = sequelize.models;
    
    // Get today's progress
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const todayProgress = await UserProgress.findOne({
      where: {
        userId: this.id,
        createdAt: {
          [sequelize.Sequelize.Op.gte]: today,
          [sequelize.Sequelize.Op.lt]: tomorrow
        }
      }
    });
    
    // Get weekly stats
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    
    const weeklyStats = await UserProgress.findAll({
      where: {
        userId: this.id,
        createdAt: {
          [sequelize.Sequelize.Op.gte]: weekAgo
        }
      },
      order: [['createdAt', 'DESC']]
    });
    
    const totalReviewed = weeklyStats.reduce((sum, stat) => sum + stat.cardsReviewed, 0);
    const totalCorrect = weeklyStats.reduce((sum, stat) => sum + stat.correctAnswers, 0);
    const accuracyRate = totalReviewed > 0 ? (totalCorrect / totalReviewed * 100) : 0;
    
    return {
      cardsReviewedToday: todayProgress ? todayProgress.cardsReviewed : 0,
      accuracyRate: Math.round(accuracyRate * 10) / 10,
      weeklyStats
    };
  };

  return User;
};