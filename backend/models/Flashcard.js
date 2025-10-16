/**
 * Flashcard Model
 * Sequelize model for flashcard question/answer pairs
 */

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Flashcard = sequelize.define('Flashcard', {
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
    question: {
      type: DataTypes.TEXT,
      allowNull: false,
      validate: {
        len: {
          args: [1, 2000],
          msg: 'Question must be between 1 and 2000 characters'
        }
      }
    },
    answer: {
      type: DataTypes.TEXT,
      allowNull: false,
      validate: {
        len: {
          args: [1, 2000],
          msg: 'Answer must be between 1 and 2000 characters'
        }
      }
    },
    difficulty: {
      type: DataTypes.ENUM('Easy', 'Medium', 'Hard'),
      defaultValue: 'Medium',
      allowNull: false,
      validate: {
        isIn: {
          args: [['Easy', 'Medium', 'Hard']],
          msg: 'Difficulty must be Easy, Medium, or Hard'
        }
      }
    },
    category: {
      type: DataTypes.STRING,
      allowNull: true,
      validate: {
        len: {
          args: [0, 100],
          msg: 'Category must be less than 100 characters'
        }
      }
    },
    tags: {
      type: DataTypes.JSON,
      defaultValue: [],
      allowNull: true
    },
    lastReviewed: {
      type: DataTypes.DATE,
      allowNull: true
    },
    timesReviewed: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
      validate: {
        min: {
          args: [0],
          msg: 'Times reviewed cannot be negative'
        }
      }
    },
    correctCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
      validate: {
        min: {
          args: [0],
          msg: 'Correct count cannot be negative'
        }
      }
    },
    incorrectCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
      validate: {
        min: {
          args: [0],
          msg: 'Incorrect count cannot be negative'
        }
      }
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
    confidenceLevel: {
      type: DataTypes.INTEGER,
      defaultValue: 1,
      allowNull: false,
      validate: {
        min: {
          args: [1],
          msg: 'Confidence level must be at least 1'
        },
        max: {
          args: [5],
          msg: 'Confidence level cannot be more than 5'
        }
      }
    },
    nextReviewDate: {
      type: DataTypes.DATE,
      allowNull: true
    },
    isArchived: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false
    }
  }, {
    tableName: 'flashcards',
    indexes: [
      {
        fields: ['userId']
      },
      {
        fields: ['difficulty']
      },
      {
        fields: ['category']
      },
      {
        fields: ['lastReviewed']
      },
      {
        fields: ['nextReviewDate']
      },
      {
        fields: ['isArchived']
      },
      {
        fields: ['userId', 'isArchived']
      }
    ]
  });

  // Instance methods
  Flashcard.prototype.updateReviewStats = function(isCorrect, responseTime) {
    this.timesReviewed += 1;
    this.lastReviewed = new Date();
    
    if (isCorrect) {
      this.correctCount += 1;
      // Increase confidence level (max 5)
      if (this.confidenceLevel < 5) {
        this.confidenceLevel += 1;
      }
    } else {
      this.incorrectCount += 1;
      // Decrease confidence level (min 1)
      if (this.confidenceLevel > 1) {
        this.confidenceLevel -= 1;
      }
    }
    
    // Update average response time
    if (responseTime && responseTime > 0) {
      if (this.averageResponseTime) {
        this.averageResponseTime = (this.averageResponseTime * (this.timesReviewed - 1) + responseTime) / this.timesReviewed;
      } else {
        this.averageResponseTime = responseTime;
      }
    }
    
    // Calculate next review date based on spaced repetition
    this.calculateNextReviewDate();
    
    return this;
  };

  Flashcard.prototype.calculateNextReviewDate = function() {
    const baseIntervals = {
      1: 1,    // 1 day for confidence level 1
      2: 3,    // 3 days for confidence level 2
      3: 7,    // 1 week for confidence level 3
      4: 14,   // 2 weeks for confidence level 4
      5: 30    // 1 month for confidence level 5
    };
    
    const interval = baseIntervals[this.confidenceLevel] || 1;
    const nextDate = new Date();
    nextDate.setDate(nextDate.getDate() + interval);
    
    this.nextReviewDate = nextDate;
    return this.nextReviewDate;
  };

  Flashcard.prototype.getAccuracyRate = function() {
    if (this.timesReviewed === 0) return 0;
    return Math.round((this.correctCount / this.timesReviewed) * 100);
  };

  Flashcard.prototype.isDueForReview = function() {
    if (!this.nextReviewDate) return true;
    return new Date() >= this.nextReviewDate;
  };

  // Class methods
  Flashcard.getDueForReview = function(userId) {
    return this.findAll({
      where: {
        userId,
        isArchived: false,
        [sequelize.Sequelize.Op.or]: [
          { nextReviewDate: null },
          { nextReviewDate: { [sequelize.Sequelize.Op.lte]: new Date() } }
        ]
      },
      order: [
        ['confidenceLevel', 'ASC'],
        ['lastReviewed', 'ASC']
      ]
    });
  };

  Flashcard.getByDifficulty = function(userId, difficulty) {
    return this.findAll({
      where: {
        userId,
        difficulty,
        isArchived: false
      },
      order: [['createdAt', 'DESC']]
    });
  };

  Flashcard.getRecentlyAdded = function(userId, limit = 10) {
    return this.findAll({
      where: {
        userId,
        isArchived: false
      },
      order: [['createdAt', 'DESC']],
      limit
    });
  };

  return Flashcard;
};