const express = require('express');
const { query, body, validationResult } = require('express-validator');
const Notification = require('../models/Notification');
const { auth } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

/**
 * @route   GET /api/notifications
 * @desc    Get user's notifications
 * @access  Private
 */
router.get('/', auth, [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('status').optional().isIn(['all', 'unread', 'read', 'archived'])
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const { page = 1, limit = 20, status = 'all' } = req.query;

  const notifications = await Notification.getUserNotifications(
    req.user._id, 
    page, 
    limit, 
    status
  );

  // Get unread count
  const unreadCount = await Notification.getUnreadCount(req.user._id);

  res.status(200).json({
    success: true,
    count: notifications.length,
    unreadCount,
    data: {
      notifications
    }
  });
}));

/**
 * @route   GET /api/notifications/unread-count
 * @desc    Get unread notification count
 * @access  Private
 */
router.get('/unread-count', auth, asyncHandler(async (req, res) => {
  const unreadCount = await Notification.getUnreadCount(req.user._id);

  res.status(200).json({
    success: true,
    data: {
      unreadCount
    }
  });
}));

/**
 * @route   POST /api/notifications/:notificationId/mark-read
 * @desc    Mark single notification as read
 * @access  Private
 */
router.post('/:notificationId/mark-read', auth, asyncHandler(async (req, res) => {
  const notification = await Notification.findById(req.params.notificationId);

  if (!notification) {
    return res.status(404).json({
      success: false,
      message: 'Notification not found'
    });
  }

  // Check ownership
  if (notification.recipient.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'You can only mark your own notifications as read'
    });
  }

  if (notification.status === 'unread') {
    await notification.markAsRead();
  }

  res.status(200).json({
    success: true,
    message: 'Notification marked as read',
    data: {
      notification
    }
  });
}));

/**
 * @route   POST /api/notifications/mark-all-read
 * @desc    Mark all notifications as read
 * @access  Private
 */
router.post('/mark-all-read', auth, asyncHandler(async (req, res) => {
  const result = await Notification.markAllAsRead(req.user._id);

  res.status(200).json({
    success: true,
    message: `${result.modifiedCount} notifications marked as read`,
    data: {
      modifiedCount: result.modifiedCount
    }
  });
}));

/**
 * @route   POST /api/notifications/:notificationId/archive
 * @desc    Archive a notification
 * @access  Private
 */
router.post('/:notificationId/archive', auth, asyncHandler(async (req, res) => {
  const notification = await Notification.findById(req.params.notificationId);

  if (!notification) {
    return res.status(404).json({
      success: false,
      message: 'Notification not found'
    });
  }

  // Check ownership
  if (notification.recipient.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'You can only archive your own notifications'
    });
  }

  await notification.archive();

  res.status(200).json({
    success: true,
    message: 'Notification archived',
    data: {
      notification
    }
  });
}));

/**
 * @route   DELETE /api/notifications/:notificationId
 * @desc    Delete a notification
 * @access  Private
 */
router.delete('/:notificationId', auth, asyncHandler(async (req, res) => {
  const notification = await Notification.findById(req.params.notificationId);

  if (!notification) {
    return res.status(404).json({
      success: false,
      message: 'Notification not found'
    });
  }

  // Check ownership
  if (notification.recipient.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'You can only delete your own notifications'
    });
  }

  await Notification.findByIdAndDelete(req.params.notificationId);

  res.status(200).json({
    success: true,
    message: 'Notification deleted'
  });
}));

/**
 * @route   GET /api/notifications/types/:type
 * @desc    Get notifications by type
 * @access  Private
 */
router.get('/types/:type', auth, [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt()
], asyncHandler(async (req, res) => {
  const { type } = req.params;
  const { page = 1, limit = 20 } = req.query;
  const skip = (page - 1) * limit;

  const validTypes = [
    'friend_request', 'friend_accept', 'post_like', 'post_comment', 
    'comment_reply', 'post_share', 'message', 'group_invitation',
    'group_request', 'group_join', 'event_invitation', 'event_reminder',
    'event_update', 'mention', 'system', 'admin'
  ];

  if (!validTypes.includes(type)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid notification type'
    });
  }

  const notifications = await Notification.find({
    recipient: req.user._id,
    type,
    $or: [
      { expiresAt: { $exists: false } },
      { expiresAt: { $gt: new Date() } }
    ]
  })
  .populate('sender', 'firstName lastName username profilePicture')
  .populate('relatedPost', 'content.text')
  .populate('relatedGroup', 'name avatar')
  .populate('relatedEvent', 'title startDate')
  .sort({ createdAt: -1 })
  .skip(skip)
  .limit(limit);

  res.status(200).json({
    success: true,
    count: notifications.length,
    data: {
      notifications
    }
  });
}));

/**
 * @route   POST /api/notifications/batch-action
 * @desc    Perform batch actions on notifications
 * @access  Private
 */
router.post('/batch-action', auth, [
  body('notificationIds').isArray().withMessage('Notification IDs must be an array'),
  body('action').isIn(['read', 'archive', 'delete']).withMessage('Invalid action')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const { notificationIds, action } = req.body;

  if (!notificationIds.length) {
    return res.status(400).json({
      success: false,
      message: 'No notification IDs provided'
    });
  }

  // Verify all notifications belong to the user
  const notifications = await Notification.find({
    _id: { $in: notificationIds },
    recipient: req.user._id
  });

  if (notifications.length !== notificationIds.length) {
    return res.status(400).json({
      success: false,
      message: 'Some notifications not found or do not belong to you'
    });
  }

  let result;
  
  switch (action) {
    case 'read':
      result = await Notification.updateMany(
        { _id: { $in: notificationIds }, recipient: req.user._id },
        { status: 'read', readAt: new Date() }
      );
      break;
      
    case 'archive':
      result = await Notification.updateMany(
        { _id: { $in: notificationIds }, recipient: req.user._id },
        { status: 'archived', archivedAt: new Date() }
      );
      break;
      
    case 'delete':
      result = await Notification.deleteMany(
        { _id: { $in: notificationIds }, recipient: req.user._id }
      );
      break;
      
    default:
      return res.status(400).json({
        success: false,
        message: 'Invalid action'
      });
  }

  res.status(200).json({
    success: true,
    message: `${result.modifiedCount || result.deletedCount} notifications ${action === 'delete' ? 'deleted' : 'updated'}`,
    data: {
      modifiedCount: result.modifiedCount || result.deletedCount
    }
  });
}));

/**
 * @route   GET /api/notifications/summary
 * @desc    Get notification summary by type
 * @access  Private
 */
router.get('/summary', auth, asyncHandler(async (req, res) => {
  const summary = await Notification.aggregate([
    {
      $match: {
        recipient: req.user._id,
        status: 'unread',
        $or: [
          { expiresAt: { $exists: false } },
          { expiresAt: { $gt: new Date() } }
        ]
      }
    },
    {
      $group: {
        _id: '$type',
        count: { $sum: 1 },
        latestNotification: { $max: '$createdAt' }
      }
    },
    {
      $sort: { latestNotification: -1 }
    }
  ]);

  const totalUnread = summary.reduce((total, item) => total + item.count, 0);

  res.status(200).json({
    success: true,
    data: {
      summary,
      totalUnread
    }
  });
}));

/**
 * @route   POST /api/notifications/test
 * @desc    Create test notification (development only)
 * @access  Private
 */
if (process.env.NODE_ENV === 'development') {
  router.post('/test', auth, asyncHandler(async (req, res) => {
    const { type = 'system', title = 'Test Notification', message = 'This is a test notification' } = req.body;

    const notification = await Notification.createNotification({
      recipient: req.user._id,
      type,
      title,
      message,
      icon: 'bell',
      priority: 'normal'
    });

    res.status(201).json({
      success: true,
      message: 'Test notification created',
      data: {
        notification
      }
    });
  }));
}

module.exports = router;
