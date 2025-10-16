# Learning Accelerator Backend - Node.js/Express

A complete Node.js Express backend for the Learning Accelerator dashboard with flashcard functionality, user authentication, progress tracking, and analytics.

## 🚀 Features

- ✅ **User Authentication** - JWT-based registration and login system
- ✅ **Dashboard Statistics** - Real-time study streak, cards reviewed, accuracy tracking
- ✅ **Flashcard Management** - Complete CRUD operations with spaced repetition
- ✅ **Progress Tracking** - Session recording and weekly progress analytics
- ✅ **Advanced Analytics** - Performance insights and learning recommendations
- ✅ **Sequelize ORM** - SQLite database with automatic table creation
- ✅ **Input Validation** - Comprehensive validation with express-validator
- ✅ **Error Handling** - Centralized error handling with detailed responses
- ✅ **Security** - Rate limiting, CORS, helmet security headers
- ✅ **API Documentation** - Built-in API documentation endpoint

## 📁 Project Structure

```
learning_accelerator_backend/
├── server.js                 # Main application entry point
├── package.json              # Dependencies and scripts
├── env-template.txt          # Environment variables template
├── data/                     # SQLite database storage
├── models/                   # Sequelize database models
│   ├── index.js             # Database connection and model setup
│   ├── User.js              # User model with authentication
│   ├── Flashcard.js         # Flashcard model with spaced repetition
│   ├── StudySession.js      # Study session tracking
│   └── UserProgress.js      # Daily progress tracking
├── routes/                   # API route handlers
│   ├── auth.js              # Authentication endpoints
│   ├── dashboard.js         # Dashboard statistics
│   ├── flashcards.js        # Flashcard CRUD operations
│   └── progress.js          # Progress tracking endpoints
└── middleware/               # Express middleware
    ├── auth.js              # JWT authentication middleware
    ├── errorHandler.js      # Global error handling
    └── validation.js        # Input validation rules
```

## 🛠 Quick Start

### 1. Installation

```bash
# Clone or download the backend files
mkdir learning-accelerator-backend
cd learning-accelerator-backend

# Install dependencies
npm install
```

### 2. Environment Setup

```bash
# Create environment file from template
cp env-template.txt .env

# Edit .env file with your settings
nano .env
```

**Required Environment Variables:**
```env
NODE_ENV=development
PORT=8000
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
DATABASE_PATH=./data/learning_accelerator.sqlite
```

### 3. Create Data Directory

```bash
# Create directory for SQLite database
mkdir data
```

### 4. Run the Server

```bash
# Development with auto-reload
npm run dev

# Production
npm start
```

### 5. Access the API

- **Server**: http://localhost:8000
- **API Documentation**: http://localhost:8000/api/docs
- **Health Check**: http://localhost:8000/

## 📚 API Endpoints

### Authentication
```http
POST /api/auth/register        # Register new user
POST /api/auth/login           # Login and get JWT token
GET  /api/auth/me              # Get current user profile
PUT  /api/auth/me              # Update user profile
PUT  /api/auth/password        # Change password
DELETE /api/auth/me            # Deactivate account
POST /api/auth/reactivate      # Reactivate account
POST /api/auth/refresh         # Refresh JWT token
GET  /api/auth/stats           # Get user statistics
```

### Dashboard
```http
GET /api/dashboard/stats       # Get dashboard statistics
GET /api/dashboard/analytics   # Get detailed analytics
GET /api/dashboard/insights    # Get learning insights
GET /api/dashboard/compare     # Compare progress periods
```

### Flashcards
```http
GET    /api/flashcards         # List flashcards with filters
POST   /api/flashcards         # Create new flashcard
GET    /api/flashcards/:id     # Get specific flashcard
PUT    /api/flashcards/:id     # Update flashcard
DELETE /api/flashcards/:id     # Delete flashcard
PATCH  /api/flashcards/:id/archive  # Archive/unarchive flashcard
POST   /api/flashcards/:id/review   # Record flashcard review
GET    /api/flashcards/due/review   # Get cards due for review
GET    /api/flashcards/stats        # Get flashcard statistics
POST   /api/flashcards/bulk         # Bulk operations
```

### Progress
```http
POST /api/progress/session           # Record study session
GET  /api/progress/sessions          # Get study sessions
GET  /api/progress/session/active    # Get active session
POST /api/progress/session/start     # Start new session
PUT  /api/progress/session/complete  # Complete active session
GET  /api/progress/history          # Get progress history
GET  /api/progress/today            # Get today's progress
GET  /api/progress/stats            # Get progress statistics
PUT  /api/progress/goal             # Set daily goal
```

## 🔐 Authentication

The API uses JWT (JSON Web Tokens) for authentication. After successful login, include the token in the Authorization header:

```http
Authorization: Bearer <your-jwt-token>
```

### Example Usage

```javascript
// Register a new user
const response = await fetch('/api/auth/register', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    email: 'user@example.com',
    username: 'testuser',
    password: 'securepassword123'
  })
});

// Login
const loginResponse = await fetch('/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    username: 'testuser',
    password: 'securepassword123'
  })
});

const { token } = await loginResponse.json();

// Make authenticated requests
const dashboardResponse = await fetch('/api/dashboard/stats', {
  headers: { 'Authorization': `Bearer ${token}` }
});
```

## 💾 Database Schema

### Users Table
- `id` - Primary key
- `email` - Unique email address
- `username` - Unique username
- `password` - Bcrypt hashed password  
- `studyStreak` - Current consecutive study days
- `totalCardsReviewed` - Lifetime card review count
- `preferences` - JSON object with user settings
- `isActive` - Account status

### Flashcards Table
- `id` - Primary key
- `userId` - Foreign key to users
- `question` - Flashcard front text
- `answer` - Flashcard back text
- `difficulty` - Easy/Medium/Hard
- `confidenceLevel` - 1-5 spaced repetition confidence
- `timesReviewed` - Total review count
- `correctCount` - Correct answer count
- `nextReviewDate` - Calculated next review date

### StudySessions Table
- `id` - Primary key
- `userId` - Foreign key to users
- `cardsReviewed` - Number of cards in session
- `correctAnswers` - Correct answers in session
- `sessionType` - Type of study session
- `durationMinutes` - Session length
- `sessionDate` - Date/time of session

### UserProgress Table
- `id` - Primary key
- `userId` - Foreign key to users
- `date` - Progress date (YYYY-MM-DD)
- `cardsReviewed` - Cards reviewed on date
- `correctAnswers` - Correct answers on date
- `accuracyRate` - Daily accuracy percentage
- `studyTimeMinutes` - Study time in minutes
- `dailyGoalMet` - Whether daily goal was achieved

## 🎯 Frontend Integration

### Updated JavaScript (app.js)

Replace your existing `app.js` with this code to connect to the Node.js backend:

```javascript
const API_BASE_URL = 'http://localhost:8000/api';
let authToken = localStorage.getItem('auth_token');

// API request helper
async function apiRequest(endpoint, options = {}) {
  const config = {
    headers: {
      'Content-Type': 'application/json',
      ...(authToken && { 'Authorization': `Bearer ${authToken}` }),
      ...options.headers,
    },
    ...options,
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, config);
  
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
  
  const data = await response.json();
  return data.data || data;
}

// Authentication functions
async function login(username, password) {
  const data = await apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password })
  });
  
  authToken = data.token;
  localStorage.setItem('auth_token', authToken);
  return data;
}

async function register(email, username, password) {
  const data = await apiRequest('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, username, password })
  });
  
  authToken = data.token;
  localStorage.setItem('auth_token', authToken);
  return data;
}

// Dashboard functions
async function loadDashboardStats() {
  const stats = await apiRequest('/dashboard/stats');
  updateDashboardUI(stats);
  return stats;
}

// Flashcard functions
async function createFlashcard(question, answer, difficulty = 'Medium') {
  return await apiRequest('/flashcards', {
    method: 'POST',
    body: JSON.stringify({ question, answer, difficulty })
  });
}

// Progress functions
async function recordStudySession(cardsReviewed, correctAnswers, durationMinutes) {
  return await apiRequest('/progress/session', {
    method: 'POST',
    body: JSON.stringify({
      cardsReviewed,
      correctAnswers,
      durationMinutes
    })
  });
}
```

### HTML Updates

Add data attributes to your dashboard elements for dynamic updates:

```html
<!-- Study Streak -->
<p class="text-3xl font-bold text-orange-600" data-stat="streak">0 days</p>

<!-- Cards Reviewed Today -->
<p class="text-3xl font-bold text-green-600" data-stat="today">0</p>

<!-- Total Cards -->  
<p class="text-3xl font-bold text-blue-600" data-stat="total">0</p>

<!-- Accuracy Rate -->
<p class="text-3xl font-bold text-purple-600" data-stat="accuracy">0%</p>
```

## 🔧 Advanced Features

### Spaced Repetition Algorithm

The flashcard system implements spaced repetition based on confidence levels:

- **Level 1**: Review in 1 day
- **Level 2**: Review in 3 days  
- **Level 3**: Review in 1 week
- **Level 4**: Review in 2 weeks
- **Level 5**: Review in 1 month

### Input Validation

All endpoints include comprehensive validation:

```javascript
// Example validation for flashcard creation
{
  question: "Required, 1-2000 characters",
  answer: "Required, 1-2000 characters", 
  difficulty: "Optional, must be 'Easy', 'Medium', or 'Hard'",
  category: "Optional, max 100 characters",
  tags: "Optional array, max 10 tags"
}
```

### Error Handling

The API returns consistent error responses:

```json
{
  "status": "error",
  "error": "Validation Error",
  "message": "Input validation failed",
  "details": [
    {
      "field": "email",
      "message": "Please provide a valid email address",
      "value": "invalid-email"
    }
  ],
  "timestamp": "2025-10-16T00:39:00.000Z"
}
```

## 🚀 Production Deployment

### Environment Variables for Production

```env
NODE_ENV=production
JWT_SECRET=your-production-secret-key-min-32-characters
DATABASE_PATH=/path/to/production/database.sqlite
ALLOWED_ORIGINS=https://yourdomain.com
```

### Using PostgreSQL (Recommended for Production)

1. Install PostgreSQL driver:
```bash
npm install pg pg-hstore
```

2. Update models/index.js:
```javascript
const sequelize = new Sequelize(process.env.DATABASE_URL, {
  dialect: 'postgres',
  logging: false,
  pool: {
    max: 5,
    min: 0,
    acquire: 30000,
    idle: 10000
  }
});
```

### Security Checklist

- [ ] Change JWT_SECRET to a strong, unique value  
- [ ] Set NODE_ENV=production
- [ ] Configure CORS for your domain only
- [ ] Use HTTPS in production
- [ ] Set up proper database backups
- [ ] Monitor rate limiting and adjust as needed
- [ ] Set up logging and monitoring

## 🧪 Testing

### Manual API Testing

```bash
# Register a user
curl -X POST http://localhost:8000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","username":"testuser","password":"password123"}'

# Login
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"testuser","password":"password123"}'

# Get dashboard stats (replace TOKEN)
curl -X GET http://localhost:8000/api/dashboard/stats \
  -H "Authorization: Bearer TOKEN"
```

### Using the Interactive Documentation

1. Start the server: `npm run dev`
2. Visit: http://localhost:8000/api/docs
3. Test all endpoints with sample data

## 🔍 Troubleshooting

### Common Issues

**Database Connection Error**
```bash
# Ensure data directory exists
mkdir data
# Check file permissions
chmod 755 data
```

**JWT Token Errors**
```bash
# Verify JWT_SECRET is set and at least 32 characters
echo $JWT_SECRET
```

**CORS Errors**
```bash
# Check ALLOWED_ORIGINS includes your frontend URL
# Update .env file: ALLOWED_ORIGINS=http://localhost:3000
```

**Port Already in Use**
```bash
# Kill process using port 8000
lsof -ti:8000 | xargs kill -9
# Or change PORT in .env
```

### Debug Mode

Enable detailed logging:
```env
NODE_ENV=development
ENABLE_QUERY_LOGGING=true
LOG_LEVEL=debug
```

## 🎉 Success!

Your Node.js backend is now ready! The system provides:

- **Complete Authentication System** with JWT tokens
- **Real-time Dashboard** with progress tracking
- **Advanced Flashcard Management** with spaced repetition  
- **Progress Analytics** with insights and trends
- **Production-ready Architecture** with security and validation

Start the server and your frontend will automatically load real data from the backend instead of static numbers!

## 📖 API Reference

For complete API documentation with request/response examples, visit:
http://localhost:8000/api/docs

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## 📄 License

MIT License - see LICENSE file for details.