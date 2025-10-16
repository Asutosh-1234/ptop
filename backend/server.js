const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

// Import database connection
const { sequelize } = require('./models');

// Import routes
const authRoutes = require('./routes/auth');
const dashboardRoutes = require('./routes/dashboard');
const flashcardRoutes = require('./routes/flashcards');
const progressRoutes = require('./routes/progress');

// Import middleware
const { errorHandler } = require('./middleware/errorHandler');

// Create Express application
const app = express();
const PORT = process.env.PORT || 8000;

// ========================
// SECURITY MIDDLEWARE
// ========================

// Helmet for security headers
app.use(helmet());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});
app.use(limiter);

// More strict rate limiting for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5 // limit each IP to 5 auth requests per windowMs
});

// ========================
// GENERAL MIDDLEWARE
// ========================

// Enable compression
app.use(compression());

// CORS configuration
const corsOptions = {
  origin: process.env.ALLOWED_ORIGINS ? 
    process.env.ALLOWED_ORIGINS.split(',') : 
    ['http://localhost:3000', 'http://127.0.0.1:5500', 'http://localhost:8080'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept']
};
app.use(cors(corsOptions));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Logging middleware
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('combined'));
}

// ========================
// ROUTES
// ========================

// Health check endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'Learning Accelerator API',
    version: '1.0.0',
    status: 'healthy',
    timestamp: new Date().toISOString(),
    endpoints: {
      auth: '/api/auth/register, /api/auth/login, /api/auth/me',
      dashboard: '/api/dashboard/stats',
      flashcards: '/api/flashcards',
      progress: '/api/progress/session'
    },
    docs: 'Visit /api/docs for API documentation'
  });
});

// API routes with rate limiting for auth
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/flashcards', flashcardRoutes);
app.use('/api/progress', progressRoutes);

// API documentation endpoint
app.get('/api/docs', (req, res) => {
  res.json({
    title: 'Learning Accelerator API Documentation',
    version: '1.0.0',
    description: 'Backend API for flashcard learning dashboard',
    baseURL: `${req.protocol}://${req.get('host')}/api`,
    authentication: {
      type: 'Bearer Token (JWT)',
      header: 'Authorization: Bearer <token>',
      loginEndpoint: '/api/auth/login'
    },
    endpoints: {
      auth: {
        'POST /api/auth/register': {
          description: 'Register a new user',
          body: {
            email: 'string (required)',
            username: 'string (required)',
            password: 'string (required, min 6 chars)'
          }
        },
        'POST /api/auth/login': {
          description: 'Login user and get JWT token',
          body: {
            username: 'string (required)',
            password: 'string (required)'
          }
        },
        'GET /api/auth/me': {
          description: 'Get current user profile',
          headers: {
            Authorization: 'Bearer <token>'
          }
        }
      },
      dashboard: {
        'GET /api/dashboard/stats': {
          description: 'Get dashboard statistics',
          headers: {
            Authorization: 'Bearer <token>'
          },
          response: {
            study_streak: 'number',
            cards_reviewed_today: 'number',
            total_cards: 'number',
            accuracy_rate: 'number',
            weekly_progress: 'object'
          }
        }
      },
      flashcards: {
        'GET /api/flashcards': 'List all user flashcards',
        'POST /api/flashcards': 'Create new flashcard',
        'GET /api/flashcards/:id': 'Get specific flashcard',
        'PUT /api/flashcards/:id': 'Update flashcard',
        'DELETE /api/flashcards/:id': 'Delete flashcard'
      },
      progress: {
        'POST /api/progress/session': 'Record study session'
      }
    }
  });
});

// Handle 404 for API routes
app.use('/api/*', (req, res) => {
  res.status(404).json({
    error: 'API endpoint not found',
    message: `Cannot ${req.method} ${req.originalUrl}`,
    availableEndpoints: '/api/docs'
  });
});

// Global error handling middleware
app.use(errorHandler);

// ========================
// DATABASE CONNECTION & SERVER START
// ========================

async function startServer() {
  try {
    // Test database connection
    await sequelize.authenticate();
    console.log('✓ Database connection has been established successfully');

    // Sync database models
    if (process.env.NODE_ENV === 'development') {
      await sequelize.sync({ alter: true });
      console.log('✓ Database models synchronized');
    } else {
      await sequelize.sync();
      console.log('✓ Database models verified');
    }

    // Start server
    const server = app.listen(PORT, () => {
      console.log(`
🚀 Learning Accelerator Backend Server Started!
┌─────────────────────────────────────────┐
│  Server:      http://localhost:${PORT}     │
│  Environment: ${process.env.NODE_ENV || 'development'}                │
│  API Docs:    http://localhost:${PORT}/api/docs │
│  Health:      http://localhost:${PORT}/          │
└─────────────────────────────────────────┘
      `);
    });

    // Graceful shutdown
    process.on('SIGTERM', async () => {
      console.log('SIGTERM received. Shutting down gracefully...');
      server.close(async () => {
        await sequelize.close();
        console.log('Database connection closed');
        process.exit(0);
      });
    });

    process.on('SIGINT', async () => {
      console.log('SIGINT received. Shutting down gracefully...');
      server.close(async () => {
        await sequelize.close();
        console.log('Database connection closed');
        process.exit(0);
      });
    });

  } catch (error) {
    console.error('❌ Unable to start server:', error);
    process.exit(1);
  }
}

// Start the server only if this file is run directly
if (require.main === module) {
  startServer();
}

module.exports = app;