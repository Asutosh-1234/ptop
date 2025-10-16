/**
 * Error handling middleware
 * Global error handler for the Express application
 */

const { ValidationError, DatabaseError, ConnectionError } = require('sequelize');

// Custom error classes
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

class BadRequestError extends AppError {
  constructor(message = 'Bad Request') {
    super(message, 400);
  }
}

class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(message, 401);
  }
}

class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(message, 403);
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Not Found') {
    super(message, 404);
  }
}

class ConflictError extends AppError {
  constructor(message = 'Conflict') {
    super(message, 409);
  }
}

class InternalServerError extends AppError {
  constructor(message = 'Internal Server Error') {
    super(message, 500);
  }
}

// Handle Sequelize validation errors
const handleSequelizeValidationError = (error) => {
  const errors = error.errors.map(err => ({
    field: err.path,
    message: err.message,
    value: err.value
  }));

  return {
    statusCode: 400,
    error: 'Validation Error',
    message: 'Input validation failed',
    details: errors
  };
};

// Handle Sequelize unique constraint errors
const handleSequelizeUniqueConstraintError = (error) => {
  const field = error.errors[0]?.path || 'field';
  const value = error.errors[0]?.value || 'value';
  
  return {
    statusCode: 409,
    error: 'Conflict',
    message: `${field} '${value}' already exists`,
    field: field
  };
};

// Handle Sequelize foreign key constraint errors
const handleSequelizeForeignKeyConstraintError = (error) => {
  return {
    statusCode: 400,
    error: 'Foreign Key Constraint',
    message: 'Referenced resource does not exist',
    constraint: error.constraint
  };
};

// Handle Sequelize database connection errors
const handleSequelizeConnectionError = (error) => {
  return {
    statusCode: 503,
    error: 'Database Connection Error',
    message: 'Unable to connect to database. Please try again later.'
  };
};

// Handle JWT errors
const handleJWTError = (error) => {
  if (error.name === 'JsonWebTokenError') {
    return {
      statusCode: 401,
      error: 'Invalid Token',
      message: 'The provided token is invalid'
    };
  } else if (error.name === 'TokenExpiredError') {
    return {
      statusCode: 401,
      error: 'Token Expired',
      message: 'Your session has expired. Please log in again'
    };
  }
  
  return {
    statusCode: 401,
    error: 'Authentication Error',
    message: 'Authentication failed'
  };
};

// Send error response in development
const sendErrorDev = (err, req, res) => {
  res.status(err.statusCode || 500).json({
    status: 'error',
    error: err.error || 'Internal Server Error',
    message: err.message,
    details: err.details || null,
    stack: err.stack,
    timestamp: new Date().toISOString(),
    path: req.originalUrl,
    method: req.method
  });
};

// Send error response in production
const sendErrorProd = (err, req, res) => {
  // Operational, trusted error: send message to client
  if (err.isOperational) {
    res.status(err.statusCode).json({
      status: 'error',
      error: err.error || 'Error',
      message: err.message,
      details: err.details || null,
      timestamp: new Date().toISOString()
    });
  } else {
    // Programming or other unknown error: don't leak error details
    console.error('ERROR 💥', err);
    
    res.status(500).json({
      status: 'error',
      error: 'Internal Server Error',
      message: 'Something went wrong on our end. Please try again later.',
      timestamp: new Date().toISOString()
    });
  }
};

// Main error handling middleware
const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;
  error.isOperational = err.isOperational || false;

  // Log error
  if (process.env.NODE_ENV === 'development') {
    console.error('Error details:', err);
  } else {
    console.error('Error:', err.message);
  }

  // Handle specific error types
  if (err instanceof ValidationError) {
    error = handleSequelizeValidationError(err);
    error.isOperational = true;
  } else if (err.name === 'SequelizeUniqueConstraintError') {
    error = handleSequelizeUniqueConstraintError(err);
    error.isOperational = true;
  } else if (err.name === 'SequelizeForeignKeyConstraintError') {
    error = handleSequelizeForeignKeyConstraintError(err);
    error.isOperational = true;
  } else if (err instanceof DatabaseError || err instanceof ConnectionError) {
    error = handleSequelizeConnectionError(err);
    error.isOperational = true;
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    error = handleJWTError(err);
    error.isOperational = true;
  } else if (err.name === 'CastError') {
    error = {
      statusCode: 400,
      error: 'Bad Request',
      message: 'Invalid ID format',
      isOperational: true
    };
  } else if (err.code === 'LIMIT_FILE_SIZE') {
    error = {
      statusCode: 413,
      error: 'File Too Large',
      message: 'File size exceeds the maximum limit',
      isOperational: true
    };
  }

  // Send error response
  if (process.env.NODE_ENV === 'development') {
    sendErrorDev(error, req, res);
  } else {
    sendErrorProd(error, req, res);
  }
};

// Handle 404 errors for unmatched routes
const notFound = (req, res, next) => {
  const error = new NotFoundError(`Route ${req.originalUrl} not found`);
  next(error);
};

// Async error handler wrapper
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// Create standardized API response
const createResponse = (data = null, message = 'Success', statusCode = 200) => {
  return {
    status: statusCode >= 200 && statusCode < 300 ? 'success' : 'error',
    message,
    data,
    timestamp: new Date().toISOString()
  };
};

module.exports = {
  errorHandler,
  notFound,
  asyncHandler,
  createResponse,
  AppError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  InternalServerError
};``