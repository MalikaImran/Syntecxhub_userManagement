require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const connectDB = require('./config/db');
const userRoutes = require('./routes/users');
const { errorHandler, notFound } = require('./middleware/errorHandler');

// Connect to MongoDB
connectDB();

const app = express();

// ==========================================
// MIDDLEWARE
// ==========================================
app.use(cors({
  origin: function(origin, callback) {
    // Allow all origins including file:// (null origin) and localhost
    callback(null, true);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
}));

// Handle preflight requests
app.options('*', cors());

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

// ==========================================
// HEALTH CHECK & API INFO
// ==========================================
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: '🚀 User Management API is running!',
    version: '1.0.0',
    documentation: {
      baseURL: '/api',
      endpoints: {
        users: {
          'GET    /api/users':          'Get all users (with pagination, filtering, sorting)',
          'GET    /api/users/stats':     'Get user statistics',
          'GET    /api/users/:id':       'Get user by ID',
          'POST   /api/users':           'Create new user',
          'PUT    /api/users/:id':       'Update user (full)',
          'PATCH  /api/users/:id':       'Update user (partial)',
          'DELETE /api/users/:id':       'Delete user',
          'DELETE /api/users':           'Bulk delete users',
        },
      },
      authentication: 'Basic Auth — username: admin, password: admin123',
      queryParams: {
        page:       'Page number (default: 1)',
        limit:      'Items per page (default: 10, max: 100)',
        sortBy:     'Sort field (createdAt, firstName, lastName, email, role, status)',
        sortOrder:  'asc or desc (default: desc)',
        search:     'Search in firstName, lastName, email',
        role:       'Filter by role (user, admin, moderator)',
        status:     'Filter by status (active, inactive, suspended)',
      },
    },
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
  });
});

// ==========================================
// API ROUTES
// ==========================================
app.use('/api/users', userRoutes);

// ==========================================
// ERROR HANDLING
// ==========================================
app.use(notFound);
app.use(errorHandler);

// ==========================================
// START SERVER
// ==========================================
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`
  ╔═══════════════════════════════════════════╗
  ║     🚀 User Management API Started        ║
  ║───────────────────────────────────────────║
  ║  Server:    http://localhost:${PORT}         ║
  ║  API Base:  http://localhost:${PORT}/api     ║
  ║  Auth:      Basic (admin / admin123)      ║
  ║  Env:       ${process.env.NODE_ENV}                   ║
  ╚═══════════════════════════════════════════╝
  `);
});

module.exports = app;