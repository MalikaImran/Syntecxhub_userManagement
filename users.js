const express = require('express');
const router = express.Router();
const User = require('../models/User');
const basicAuth = require('../middleware/auth');
const { createUserValidation, updateUserValidation, handleValidation } = require('../middleware/validation');

// Apply basic auth to all routes
router.use(basicAuth);

// ==========================================
// GET /api/users - Get all users with filtering, sorting, pagination
// ==========================================
router.get('/', async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 10,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      search = '',
      role,
      status,
    } = req.query;

    const pageNum = Math.max(1, parseInt(page));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit)));
    const skip = (pageNum - 1) * limitNum;

    // Build filter query
    const filter = {};
    if (search) {
      filter.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }
    if (role) filter.role = role;
    if (status) filter.status = status;

    // Build sort query
    const sort = {};
    const allowedSortFields = ['createdAt', 'updatedAt', 'firstName', 'lastName', 'email', 'role', 'status'];
    if (allowedSortFields.includes(sortBy)) {
      sort[sortBy] = sortOrder === 'asc' ? 1 : -1;
    } else {
      sort.createdAt = -1;
    }

    const [users, total] = await Promise.all([
      User.find(filter).sort(sort).skip(skip).limit(limitNum).select('-password'),
      User.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: users,
      pagination: {
        currentPage: pageNum,
        totalPages: Math.ceil(total / limitNum),
        totalUsers: total,
        limit: limitNum,
        hasNextPage: pageNum < Math.ceil(total / limitNum),
        hasPrevPage: pageNum > 1,
      },
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// GET /api/users/stats - Get user statistics
// ==========================================
router.get('/stats', async (req, res, next) => {
  try {
    const [totalUsers, activeUsers, inactiveUsers, suspendedUsers, adminUsers, modUsers, regularUsers] =
      await Promise.all([
        User.countDocuments(),
        User.countDocuments({ status: 'active' }),
        User.countDocuments({ status: 'inactive' }),
        User.countDocuments({ status: 'suspended' }),
        User.countDocuments({ role: 'admin' }),
        User.countDocuments({ role: 'moderator' }),
        User.countDocuments({ role: 'user' }),
      ]);

    // Recent users (last 7 days)
    const lastWeek = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const recentUsers = await User.countDocuments({ createdAt: { $gte: lastWeek } });

    res.json({
      success: true,
      data: {
        total: totalUsers,
        byStatus: { active: activeUsers, inactive: inactiveUsers, suspended: suspendedUsers },
        byRole: { admin: adminUsers, moderator: modUsers, user: regularUsers },
        recentSignups: recentUsers,
      },
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// GET /api/users/:id - Get a single user by ID
// ==========================================
router.get('/:id', async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).select('-password');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: `User with ID ${req.params.id} not found`,
      });
    }
    res.json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// POST /api/users - Create a new user
// ==========================================
router.post('/', createUserValidation, handleValidation, async (req, res, next) => {
  try {
    const { firstName, lastName, email, password, role, status, phone, address, avatar } = req.body;

    // Check for duplicate email
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'A user with this email already exists',
        errors: [{ field: 'email', message: 'Email is already taken' }],
      });
    }

    const user = new User({
      firstName,
      lastName,
      email,
      password,
      role,
      status,
      phone,
      address,
      avatar,
    });

    await user.save();

    const userResponse = user.toObject();
    delete userResponse.password;

    res.status(201).json({
      success: true,
      message: 'User created successfully',
      data: userResponse,
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// PUT /api/users/:id - Update a user (full update)
// ==========================================
router.put('/:id', updateUserValidation, handleValidation, async (req, res, next) => {
  try {
    const allowedUpdates = ['firstName', 'lastName', 'email', 'password', 'role', 'status', 'phone', 'address', 'avatar'];
    const updates = {};

    allowedUpdates.forEach((field) => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid update fields provided',
      });
    }

    // Check email uniqueness if email is being updated
    if (updates.email) {
      const existingUser = await User.findOne({ email: updates.email.toLowerCase(), _id: { $ne: req.params.id } });
      if (existingUser) {
        return res.status(409).json({
          success: false,
          message: 'A user with this email already exists',
          errors: [{ field: 'email', message: 'Email is already taken' }],
        });
      }
    }

    // Find user and update
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: `User with ID ${req.params.id} not found`,
      });
    }

    // Apply updates (triggers pre-save hooks for password hashing)
    Object.assign(user, updates);
    await user.save();

    const userResponse = user.toObject();
    delete userResponse.password;

    res.json({
      success: true,
      message: 'User updated successfully',
      data: userResponse,
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// PATCH /api/users/:id - Partial update
// ==========================================
router.patch('/:id', updateUserValidation, handleValidation, async (req, res, next) => {
  try {
    const allowedUpdates = ['firstName', 'lastName', 'email', 'role', 'status', 'phone', 'address', 'avatar'];
    const updates = {};

    allowedUpdates.forEach((field) => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });

    // Special handling: if password provided, needs user model save
    if (req.body.password) {
      const user = await User.findById(req.params.id);
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }
      user.password = req.body.password;
      Object.assign(user, updates);
      await user.save();
      const userResponse = user.toObject();
      delete userResponse.password;
      return res.json({ success: true, message: 'User updated successfully', data: userResponse });
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, message: 'No valid update fields provided' });
    }

    const user = await User.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true, runValidators: true }).select('-password');
    if (!user) {
      return res.status(404).json({ success: false, message: `User with ID ${req.params.id} not found` });
    }

    res.json({ success: true, message: 'User partially updated', data: user });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// DELETE /api/users/:id - Delete a user
// ==========================================
router.delete('/:id', async (req, res, next) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: `User with ID ${req.params.id} not found`,
      });
    }
    res.json({
      success: true,
      message: 'User deleted successfully',
      data: { id: req.params.id, email: user.email, fullName: user.fullName },
    });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// DELETE /api/users - Bulk delete users
// ==========================================
router.delete('/', async (req, res, next) => {
  try {
    const { ids } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide an array of user IDs to delete' });
    }
    const result = await User.deleteMany({ _id: { $in: ids } });
    res.json({
      success: true,
      message: `${result.deletedCount} user(s) deleted successfully`,
      data: { deletedCount: result.deletedCount },
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
