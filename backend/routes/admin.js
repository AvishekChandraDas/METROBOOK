const express = require('express');
const { body, validationResult, query } = require('express-validator');
const User = require('../models/User');
const Post = require('../models/Post');
const Group = require('../models/Group');
const Event = require('../models/Event');
const Notification = require('../models/Notification');
const { auth, requireAuth } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

/**
 * Middleware to check admin privileges
 */
const requireAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Access denied. Admin privileges required.'
    });
  }
  next();
};

/**
 * Middleware to check moderator or admin privileges
 */
const requireModerator = (req, res, next) => {
  if (req.user.role !== 'admin' && req.user.role !== 'moderator') {
    return res.status(403).json({
      success: false,
      message: 'Access denied. Moderator privileges required.'
    });
  }
  next();
};

/**
 * @route   GET /api/admin/dashboard
 * @desc    Get admin dashboard statistics
 * @access  Admin
 */
router.get('/dashboard', auth, requireAdmin, asyncHandler(async (req, res) => {
  const [
    totalUsers,
    activeUsers,
    totalPosts,
    totalGroups,
    totalEvents,
    recentUsers,
    recentPosts,
    recentReports
  ] = await Promise.all([
    User.countDocuments({ isActive: true }),
    User.countDocuments({ isActive: true, lastActive: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } }),
    Post.countDocuments({ isActive: true }),
    Group.countDocuments({ isActive: true }),
    Event.countDocuments({ isActive: true }),
    User.find({ isActive: true }).sort({ createdAt: -1 }).limit(10).select('firstName lastName username userType createdAt'),
    Post.find({ isActive: true }).sort({ createdAt: -1 }).limit(10).populate('author', 'firstName lastName username'),
    User.find({ 'moderation.reports.0': { $exists: true } }).sort({ 'moderation.reports.reportedAt': -1 }).limit(10)
  ]);

  // User statistics by type
  const userStats = await User.aggregate([
    { $match: { isActive: true } },
    { $group: { _id: '$userType', count: { $sum: 1 } } }
  ]);

  // Posts statistics (weekly growth)
  const weeklyPosts = await Post.aggregate([
    { 
      $match: { 
        isActive: true,
        createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
      } 
    },
    {
      $group: {
        _id: { 
          week: { $week: '$createdAt' },
          year: { $year: '$createdAt' }
        },
        count: { $sum: 1 }
      }
    },
    { $sort: { '_id.year': 1, '_id.week': 1 } }
  ]);

  res.status(200).json({
    success: true,
    data: {
      statistics: {
        totalUsers,
        activeUsers,
        totalPosts,
        totalGroups,
        totalEvents,
        userStats,
        weeklyPosts
      },
      recent: {
        users: recentUsers,
        posts: recentPosts,
        reports: recentReports
      }
    }
  });
}));

/**
 * @route   GET /api/admin/users
 * @desc    Get all users with filtering and pagination
 * @access  Admin/Moderator
 */
router.get('/users', auth, requireModerator, [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('search').optional(),
  query('userType').optional(),
  query('status').optional().isIn(['all', 'active', 'suspended', 'banned']),
  query('sortBy').optional().isIn(['name', 'email', 'createdAt', 'lastActive'])
], asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, search, userType, status = 'all', sortBy = 'createdAt' } = req.query;
  const skip = (page - 1) * limit;

  let query = {};

  // Status filtering
  switch (status) {
    case 'active':
      query.isActive = true;
      query['moderation.isSuspended'] = false;
      query['moderation.isBanned'] = false;
      break;
    case 'suspended':
      query['moderation.isSuspended'] = true;
      break;
    case 'banned':
      query['moderation.isBanned'] = true;
      break;
    default:
      // All users
      break;
  }

  if (userType) query.userType = userType;

  if (search) {
    query.$or = [
      { firstName: { $regex: search, $options: 'i' } },
      { lastName: { $regex: search, $options: 'i' } },
      { username: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } }
    ];
  }

  // Sorting
  let sort = {};
  switch (sortBy) {
    case 'name':
      sort = { firstName: 1, lastName: 1 };
      break;
    case 'email':
      sort = { email: 1 };
      break;
    case 'lastActive':
      sort = { lastActive: -1 };
      break;
    default:
      sort = { createdAt: -1 };
  }

  const users = await User.find(query)
    .select('-password -refreshTokens')
    .sort(sort)
    .skip(skip)
    .limit(limit);

  const total = await User.countDocuments(query);

  res.status(200).json({
    success: true,
    data: {
      users,
      pagination: {
        page,
        pages: Math.ceil(total / limit),
        total,
        limit
      }
    }
  });
}));

/**
 * @route   PUT /api/admin/users/:userId/suspend
 * @desc    Suspend or unsuspend a user
 * @access  Admin/Moderator
 */
router.put('/users/:userId/suspend', auth, requireModerator, [
  body('reason').optional().isLength({ max: 500 }),
  body('duration').optional().isInt({ min: 1 })
], asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.userId);
  
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  if (user.role === 'admin' && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Cannot suspend admin users'
    });
  }

  const { reason, duration } = req.body;
  const isCurrentlySuspended = user.moderation.isSuspended;

  if (!isCurrentlySuspended) {
    // Suspend user
    user.moderation.isSuspended = true;
    user.moderation.suspensionReason = reason || 'Suspended by moderator';
    user.moderation.suspendedAt = new Date();
    user.moderation.suspendedBy = req.user._id;
    
    if (duration) {
      user.moderation.suspensionExpires = new Date(Date.now() + duration * 24 * 60 * 60 * 1000);
    }

    // Add to moderation history
    user.moderation.history.push({
      action: 'suspended',
      reason: reason || 'Suspended by moderator',
      moderator: req.user._id,
      timestamp: new Date()
    });

    // Send notification
    await Notification.createNotification({
      recipient: user._id,
      type: 'account_warning',
      title: 'Account Suspended',
      message: `Your account has been suspended. Reason: ${reason || 'Policy violation'}`,
      icon: 'alert-triangle',
      priority: 'high'
    });

    await user.save();

    res.status(200).json({
      success: true,
      message: 'User suspended successfully'
    });
  } else {
    // Unsuspend user
    user.moderation.isSuspended = false;
    user.moderation.suspensionReason = '';
    user.moderation.suspendedAt = null;
    user.moderation.suspendedBy = null;
    user.moderation.suspensionExpires = null;

    // Add to moderation history
    user.moderation.history.push({
      action: 'unsuspended',
      reason: 'Suspension lifted by moderator',
      moderator: req.user._id,
      timestamp: new Date()
    });

    // Send notification
    await Notification.createNotification({
      recipient: user._id,
      type: 'account_update',
      title: 'Account Suspension Lifted',
      message: 'Your account suspension has been lifted. Welcome back!',
      icon: 'check-circle',
      priority: 'normal'
    });

    await user.save();

    res.status(200).json({
      success: true,
      message: 'User suspension lifted successfully'
    });
  }
}));

/**
 * @route   PUT /api/admin/users/:userId/ban
 * @desc    Ban or unban a user
 * @access  Admin
 */
router.put('/users/:userId/ban', auth, requireAdmin, [
  body('reason').optional().isLength({ max: 500 }),
  body('permanent').optional().isBoolean()
], asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.userId);
  
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  if (user.role === 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Cannot ban admin users'
    });
  }

  const { reason, permanent = true } = req.body;
  const isCurrentlyBanned = user.moderation.isBanned;

  if (!isCurrentlyBanned) {
    // Ban user
    user.moderation.isBanned = true;
    user.moderation.banReason = reason || 'Banned by admin';
    user.moderation.bannedAt = new Date();
    user.moderation.bannedBy = req.user._id;
    user.moderation.permanentBan = permanent;
    user.isActive = false;

    // Add to moderation history
    user.moderation.history.push({
      action: 'banned',
      reason: reason || 'Banned by admin',
      moderator: req.user._id,
      timestamp: new Date()
    });

    // Send notification
    await Notification.createNotification({
      recipient: user._id,
      type: 'account_warning',
      title: 'Account Banned',
      message: `Your account has been banned. Reason: ${reason || 'Policy violation'}`,
      icon: 'x-circle',
      priority: 'high'
    });

    await user.save();

    res.status(200).json({
      success: true,
      message: 'User banned successfully'
    });
  } else {
    // Unban user
    user.moderation.isBanned = false;
    user.moderation.banReason = '';
    user.moderation.bannedAt = null;
    user.moderation.bannedBy = null;
    user.moderation.permanentBan = false;
    user.isActive = true;

    // Add to moderation history
    user.moderation.history.push({
      action: 'unbanned',
      reason: 'Ban lifted by admin',
      moderator: req.user._id,
      timestamp: new Date()
    });

    // Send notification
    await Notification.createNotification({
      recipient: user._id,
      type: 'account_update',
      title: 'Account Ban Lifted',
      message: 'Your account ban has been lifted. Welcome back!',
      icon: 'check-circle',
      priority: 'normal'
    });

    await user.save();

    res.status(200).json({
      success: true,
      message: 'User ban lifted successfully'
    });
  }
}));

/**
 * @route   GET /api/admin/posts
 * @desc    Get all posts with filtering for moderation
 * @access  Admin/Moderator
 */
router.get('/posts', auth, requireModerator, [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('reported').optional().isBoolean(),
  query('flagged').optional().isBoolean()
], asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, reported, flagged } = req.query;
  const skip = (page - 1) * limit;

  let query = {};

  if (reported !== undefined) {
    query['reports.0'] = reported ? { $exists: true } : { $exists: false };
  }

  if (flagged !== undefined) {
    query['moderation.flagged'] = flagged;
  }

  const posts = await Post.find(query)
    .populate('author', 'firstName lastName username profilePicture')
    .populate('reports.reportedBy', 'firstName lastName username')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const total = await Post.countDocuments(query);

  res.status(200).json({
    success: true,
    data: {
      posts,
      pagination: {
        page,
        pages: Math.ceil(total / limit),
        total,
        limit
      }
    }
  });
}));

/**
 * @route   PUT /api/admin/posts/:postId/moderate
 * @desc    Moderate a post (approve, flag, remove)
 * @access  Admin/Moderator
 */
router.put('/posts/:postId/moderate', auth, requireModerator, [
  body('action').isIn(['approve', 'flag', 'remove']).withMessage('Invalid moderation action'),
  body('reason').optional().isLength({ max: 500 })
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const post = await Post.findById(req.params.postId).populate('author');
  
  if (!post) {
    return res.status(404).json({
      success: false,
      message: 'Post not found'
    });
  }

  const { action, reason } = req.body;

  switch (action) {
    case 'approve':
      post.moderation.flagged = false;
      post.moderation.approved = true;
      post.moderation.moderatedBy = req.user._id;
      post.moderation.moderatedAt = new Date();
      break;

    case 'flag':
      post.moderation.flagged = true;
      post.moderation.flagReason = reason || 'Flagged by moderator';
      post.moderation.moderatedBy = req.user._id;
      post.moderation.moderatedAt = new Date();
      break;

    case 'remove':
      post.isActive = false;
      post.moderation.removed = true;
      post.moderation.removeReason = reason || 'Removed by moderator';
      post.moderation.moderatedBy = req.user._id;
      post.moderation.moderatedAt = new Date();

      // Notify post author
      await Notification.createNotification({
        recipient: post.author._id,
        type: 'content_warning',
        title: 'Post Removed',
        message: `Your post has been removed. Reason: ${reason || 'Policy violation'}`,
        icon: 'trash-2',
        priority: 'normal'
      });
      break;
  }

  await post.save();

  res.status(200).json({
    success: true,
    message: `Post ${action}d successfully`,
    data: {
      post
    }
  });
}));

/**
 * @route   GET /api/admin/reports
 * @desc    Get content reports
 * @access  Admin/Moderator
 */
router.get('/reports', auth, requireModerator, [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('type').optional().isIn(['user', 'post', 'group', 'event']),
  query('status').optional().isIn(['pending', 'resolved', 'dismissed'])
], asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, type, status = 'pending' } = req.query;
  const skip = (page - 1) * limit;

  let reports = [];

  if (!type || type === 'post') {
    const postReports = await Post.find({ 'reports.0': { $exists: true } })
      .populate('author', 'firstName lastName username')
      .populate('reports.reportedBy', 'firstName lastName username')
      .select('content reports createdAt')
      .sort({ 'reports.reportedAt': -1 })
      .skip(!type ? skip : 0)
      .limit(!type ? limit : 100);

    reports = reports.concat(postReports.map(post => ({
      type: 'post',
      contentId: post._id,
      content: post.content.substring(0, 100) + '...',
      author: post.author,
      reports: post.reports,
      createdAt: post.createdAt
    })));
  }

  if (!type || type === 'user') {
    const userReports = await User.find({ 'moderation.reports.0': { $exists: true } })
      .populate('moderation.reports.reportedBy', 'firstName lastName username')
      .select('firstName lastName username moderation.reports')
      .sort({ 'moderation.reports.reportedAt': -1 })
      .skip(!type ? 0 : skip)
      .limit(!type ? 50 : limit);

    reports = reports.concat(userReports.map(user => ({
      type: 'user',
      contentId: user._id,
      content: `${user.firstName} ${user.lastName} (@${user.username})`,
      author: user,
      reports: user.moderation.reports
    })));
  }

  // Sort all reports by date if no specific type
  if (!type) {
    reports.sort((a, b) => new Date(b.reports[0].reportedAt) - new Date(a.reports[0].reportedAt));
    reports = reports.slice(skip, skip + limit);
  }

  res.status(200).json({
    success: true,
    data: {
      reports,
      pagination: {
        page,
        pages: Math.ceil(reports.length / limit),
        total: reports.length,
        limit
      }
    }
  });
}));

/**
 * @route   POST /api/admin/announcements
 * @desc    Create system-wide announcement
 * @access  Admin
 */
router.post('/announcements', auth, requireAdmin, [
  body('title').notEmpty().withMessage('Announcement title is required'),
  body('content').notEmpty().withMessage('Announcement content is required'),
  body('type').isIn(['info', 'warning', 'success', 'error']).withMessage('Invalid announcement type'),
  body('priority').isIn(['low', 'normal', 'high', 'urgent']).withMessage('Invalid priority level')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const { title, content, type = 'info', priority = 'normal', targetAudience } = req.body;

  // Get target users
  let targetUsers = [];
  if (targetAudience && targetAudience !== 'all') {
    targetUsers = await User.find({ 
      userType: targetAudience, 
      isActive: true 
    }).select('_id');
  } else {
    targetUsers = await User.find({ isActive: true }).select('_id');
  }

  // Create notifications for all target users
  const notifications = targetUsers.map(user => ({
    recipient: user._id,
    type: 'system_announcement',
    title,
    message: content,
    icon: type === 'warning' ? 'alert-triangle' : 
           type === 'error' ? 'x-circle' :
           type === 'success' ? 'check-circle' : 'info',
    priority,
    metadata: {
      announcementType: type,
      isSystemAnnouncement: true
    }
  }));

  await Notification.insertMany(notifications);

  res.status(201).json({
    success: true,
    message: 'Announcement sent successfully',
    data: {
      targetUsersCount: targetUsers.length
    }
  });
}));

/**
 * @route   GET /api/admin/system-logs
 * @desc    Get system activity logs
 * @access  Admin
 */
router.get('/system-logs', auth, requireAdmin, [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('level').optional().isIn(['error', 'warn', 'info', 'debug']),
  query('dateFrom').optional().isISO8601(),
  query('dateTo').optional().isISO8601()
], asyncHandler(async (req, res) => {
  const { page = 1, limit = 50, level, dateFrom, dateTo } = req.query;

  // Note: In a real application, you would integrate with your logging system
  // This is a placeholder response structure
  const logs = {
    error: [
      { timestamp: new Date(), level: 'error', message: 'Database connection failed', source: 'database' },
      { timestamp: new Date(), level: 'error', message: 'File upload failed', source: 'upload' }
    ],
    info: [
      { timestamp: new Date(), level: 'info', message: 'User registered', source: 'auth' },
      { timestamp: new Date(), level: 'info', message: 'Event created', source: 'events' }
    ]
  };

  res.status(200).json({
    success: true,
    message: 'System logs retrieved (placeholder implementation)',
    data: {
      logs: logs[level] || [],
      note: 'This is a placeholder. Integrate with your actual logging system.'
    }
  });
}));

module.exports = router;
