/**
 * Global error handling middleware for MetroBook API
 */

const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  // Log error to console in development
  if (process.env.NODE_ENV === 'development') {
    console.error('Error Stack:', err.stack);
  }

  // Log error for production monitoring
  console.error('API Error:', {
    message: err.message,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    url: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    user: req.user ? req.user._id : 'anonymous',
    timestamp: new Date().toISOString()
  });

  // Mongoose bad ObjectId
  if (err.name === 'CastError') {
    const message = 'Invalid resource ID format';
    error = {
      message,
      statusCode: 400
    };
  }

  // Mongoose duplicate key error
  if (err.code === 11000) {
    let message = 'Duplicate field value entered';
    const field = Object.keys(err.keyValue)[0];
    
    // Custom messages for common duplicate fields
    switch (field) {
      case 'email':
        message = 'Email address is already registered';
        break;
      case 'username':
        message = 'Username is already taken';
        break;
      case 'studentId':
        message = 'Student ID is already registered';
        break;
      default:
        message = `${field} already exists`;
    }
    
    error = {
      message,
      statusCode: 400,
      field
    };
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const message = Object.values(err.errors).map(val => val.message).join(', ');
    const fields = Object.keys(err.errors);
    
    error = {
      message: 'Validation Error',
      details: message,
      statusCode: 400,
      fields
    };
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    const message = 'Invalid token. Please login again.';
    error = {
      message,
      statusCode: 401
    };
  }

  if (err.name === 'TokenExpiredError') {
    const message = 'Token has expired. Please login again.';
    error = {
      message,
      statusCode: 401
    };
  }

  // Multer errors (file upload)
  if (err.code === 'LIMIT_FILE_SIZE') {
    const message = 'File too large. Maximum size allowed is 10MB.';
    error = {
      message,
      statusCode: 400
    };
  }

  if (err.code === 'LIMIT_FILE_COUNT') {
    const message = 'Too many files. Maximum 10 files allowed.';
    error = {
      message,
      statusCode: 400
    };
  }

  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    const message = 'Unexpected file field. Please check your form data.';
    error = {
      message,
      statusCode: 400
    };
  }

  // Database connection errors
  if (err.name === 'MongoError' || err.name === 'MongooseError') {
    const message = 'Database connection error';
    error = {
      message,
      statusCode: 500
    };
  }

  // Rate limiting errors
  if (err.status === 429) {
    const message = 'Too many requests. Please try again later.';
    error = {
      message,
      statusCode: 429,
      retryAfter: err.retryAfter
    };
  }

  // File type errors
  if (err.message && err.message.includes('Invalid file type')) {
    error = {
      message: err.message,
      statusCode: 400
    };
  }

  // Password strength errors
  if (err.message && err.message.includes('Password')) {
    error = {
      message: err.message,
      statusCode: 400
    };
  }

  // Permission errors
  if (err.message && err.message.includes('permission')) {
    error = {
      message: err.message,
      statusCode: 403
    };
  }

  // Default server error
  const statusCode = error.statusCode || 500;
  const message = error.message || 'Internal Server Error';

  // Prepare error response
  const errorResponse = {
    success: false,
    error: {
      message,
      ...(error.details && { details: error.details }),
      ...(error.field && { field: error.field }),
      ...(error.fields && { fields: error.fields }),
      ...(error.retryAfter && { retryAfter: error.retryAfter })
    }
  };

  // Add error code in development
  if (process.env.NODE_ENV === 'development') {
    errorResponse.error.code = err.code;
    errorResponse.error.name = err.name;
  }

  // Add request ID for tracking
  if (req.requestId) {
    errorResponse.error.requestId = req.requestId;
  }

  res.status(statusCode).json(errorResponse);
};

/**
 * Handle 404 errors for unknown routes
 */
const notFound = (req, res, next) => {
  const message = `Route not found: ${req.method} ${req.originalUrl}`;
  const error = new Error(message);
  error.statusCode = 404;
  next(error);
};

/**
 * Async error handler wrapper
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

/**
 * Validation error formatter
 */
const formatValidationErrors = (errors) => {
  const formatted = {};
  
  for (const field in errors) {
    if (errors[field].kind === 'required') {
      formatted[field] = `${field} is required`;
    } else if (errors[field].kind === 'minlength') {
      formatted[field] = `${field} must be at least ${errors[field].properties.minlength} characters`;
    } else if (errors[field].kind === 'maxlength') {
      formatted[field] = `${field} cannot exceed ${errors[field].properties.maxlength} characters`;
    } else if (errors[field].kind === 'regexp') {
      formatted[field] = `${field} format is invalid`;
    } else {
      formatted[field] = errors[field].message;
    }
  }
  
  return formatted;
};

/**
 * Create a custom error with status code
 */
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Send error response
 */
const sendErrorResponse = (res, statusCode, message, details = null) => {
  const response = {
    success: false,
    error: {
      message
    }
  };

  if (details) {
    response.error.details = details;
  }

  res.status(statusCode).json(response);
};

module.exports = {
  errorHandler,
  notFound,
  asyncHandler,
  formatValidationErrors,
  AppError,
  sendErrorResponse
};
