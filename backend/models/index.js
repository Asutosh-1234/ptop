/**
 * Database Models Index
 * Sequelize models and database connection configuration
 */

const { Sequelize } = require('sequelize');
const path = require('path');

// Database configuration
const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: process.env.DATABASE_PATH || path.join(__dirname, '..', 'data', 'learning_accelerator.sqlite'),
  logging: process.env.NODE_ENV === 'development' ? console.log : false,
  define: {
    timestamps: true,
    underscored: false,
    freezeTableName: true
  },
  pool: {
    max: 5,
    min: 0,
    acquire: 30000,
    idle: 10000
  }
});

// Import models
const User = require('./User')(sequelize);
const Flashcard = require('./Flashcard')(sequelize);
const StudySession = require('./StudySession')(sequelize);
const UserProgress = require('./UserProgress')(sequelize);

// Define associations
User.hasMany(Flashcard, {
  foreignKey: 'userId',
  as: 'flashcards',
  onDelete: 'CASCADE'
});

Flashcard.belongsTo(User, {
  foreignKey: 'userId',
  as: 'user'
});

User.hasMany(StudySession, {
  foreignKey: 'userId',
  as: 'studySessions',
  onDelete: 'CASCADE'
});

StudySession.belongsTo(User, {
  foreignKey: 'userId',
  as: 'user'
});

User.hasMany(UserProgress, {
  foreignKey: 'userId',
  as: 'progress',
  onDelete: 'CASCADE'
});

UserProgress.belongsTo(User, {
  foreignKey: 'userId',
  as: 'user'
});

// Export models and sequelize instance
const db = {
  sequelize,
  Sequelize,
  User,
  Flashcard,
  StudySession,
  UserProgress
};

module.exports = db;