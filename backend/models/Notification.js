const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  // Notification Target
  recipient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },

  // Notification Content
  type: {
    type: String,
    enum: [
      'friend_request',
      'friend_accept',
      'post_like',
      'post_comment',
      'comment_reply',
      'post_share',
      'message',
      'group_invitation',
      'group_request',
      'group_join',
      'event_invitation',
      'event_reminder',
      'event_update',
      'mention',
      'system',
      'admin'
    ],
    required: true
  },
  title: {
    type: String,
    required: true,
    maxlength: 200
  },
  message: {
    type: String,
    required: true,
    maxlength: 500
  },
  icon: {
    type: String,
    default: 'bell'
  },

  // Related Entities
  relatedPost: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Post'
  },
  relatedComment: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Post'
  },
  relatedGroup: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Group'
  },
  relatedEvent: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event'
  },
  relatedMessage: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message'
  },
  relatedUser: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },

  // Action Data (for clickable notifications)
  actionUrl: {
    type: String,
    maxlength: 500
  },
  actionData: {
    type: mongoose.Schema.Types.Mixed
  },

  // Notification Status
  status: {
    type: String,
    enum: ['unread', 'read', 'archived'],
    default: 'unread'
  },
  readAt: Date,
  archivedAt: Date,

  // Delivery Status
  deliveryStatus: {
    push: {
      sent: { type: Boolean, default: false },
      sentAt: Date,
      error: String
    },
    email: {
      sent: { type: Boolean, default: false },
      sentAt: Date,
      error: String
    },
    inApp: {
      sent: { type: Boolean, default: true },
      sentAt: { type: Date, default: Date.now }
    }
  },

  // Priority and Category
  priority: {
    type: String,
    enum: ['low', 'normal', 'high', 'urgent'],
    default: 'normal'
  },
  category: {
    type: String,
    enum: ['social', 'academic', 'system', 'promotional'],
    default: 'social'
  },

  // Expiration
  expiresAt: Date,

  // Batch Information (for grouping similar notifications)
  batchId: String,
  isBatched: {
    type: Boolean,
    default: false
  },
  batchCount: {
    type: Number,
    default: 1
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for time ago
notificationSchema.virtual('timeAgo').get(function() {
  const now = new Date();
  const diff = now - this.createdAt;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return this.createdAt.toLocaleDateString();
});

// Instance method to mark as read
notificationSchema.methods.markAsRead = function() {
  if (this.status === 'unread') {
    this.status = 'read';
    this.readAt = new Date();
    return this.save();
  }
};

// Instance method to archive
notificationSchema.methods.archive = function() {
  this.status = 'archived';
  this.archivedAt = new Date();
  return this.save();
};

// Static method to create notification
notificationSchema.statics.createNotification = async function(notificationData) {
  try {
    // Check if recipient exists and is active
    const User = mongoose.model('User');
    const recipient = await User.findById(notificationData.recipient);
    if (!recipient || !recipient.isActive) {
      throw new Error('Invalid recipient');
    }

    // Check for duplicate notifications (to prevent spam)
    if (notificationData.type !== 'message') {
      const existingNotification = await this.findOne({
        recipient: notificationData.recipient,
        sender: notificationData.sender,
        type: notificationData.type,
        relatedPost: notificationData.relatedPost,
        relatedGroup: notificationData.relatedGroup,
        relatedEvent: notificationData.relatedEvent,
        createdAt: { $gte: new Date(Date.now() - 5 * 60 * 1000) } // Within last 5 minutes
      });

      if (existingNotification) {
        return existingNotification;
      }
    }

    const notification = new this(notificationData);
    await notification.save();

    // Populate references for real-time sending
    await notification.populate([
      { path: 'sender', select: 'firstName lastName username profilePicture' },
      { path: 'relatedPost', select: 'content.text' },
      { path: 'relatedGroup', select: 'name avatar' },
      { path: 'relatedEvent', select: 'title startDate' }
    ]);

    return notification;
  } catch (error) {
    console.error('Error creating notification:', error);
    throw error;
  }
};

// Static method to create friend request notification
notificationSchema.statics.createFriendRequestNotification = function(senderId, recipientId) {
  return this.createNotification({
    recipient: recipientId,
    sender: senderId,
    type: 'friend_request',
    title: 'New Friend Request',
    message: 'sent you a friend request',
    icon: 'user-plus',
    actionUrl: `/friends/requests`,
    priority: 'normal'
  });
};

// Static method to create post like notification
notificationSchema.statics.createPostLikeNotification = function(likerId, postAuthorId, postId) {
  if (likerId.toString() === postAuthorId.toString()) return; // Don't notify self

  return this.createNotification({
    recipient: postAuthorId,
    sender: likerId,
    type: 'post_like',
    title: 'Post Liked',
    message: 'liked your post',
    icon: 'heart',
    relatedPost: postId,
    actionUrl: `/posts/${postId}`,
    priority: 'low'
  });
};

// Static method to create comment notification
notificationSchema.statics.createCommentNotification = function(commenterId, postAuthorId, postId) {
  if (commenterId.toString() === postAuthorId.toString()) return; // Don't notify self

  return this.createNotification({
    recipient: postAuthorId,
    sender: commenterId,
    type: 'post_comment',
    title: 'New Comment',
    message: 'commented on your post',
    icon: 'message-circle',
    relatedPost: postId,
    actionUrl: `/posts/${postId}`,
    priority: 'normal'
  });
};

// Static method to create message notification
notificationSchema.statics.createMessageNotification = function(senderId, recipientId, messageId) {
  return this.createNotification({
    recipient: recipientId,
    sender: senderId,
    type: 'message',
    title: 'New Message',
    message: 'sent you a message',
    icon: 'mail',
    relatedMessage: messageId,
    actionUrl: `/messages`,
    priority: 'normal'
  });
};

// Static method to create event reminder
notificationSchema.statics.createEventReminderNotification = function(recipientId, eventId, reminderTime) {
  return this.createNotification({
    recipient: recipientId,
    type: 'event_reminder',
    title: 'Event Reminder',
    message: `Event starting in ${reminderTime}`,
    icon: 'calendar',
    relatedEvent: eventId,
    actionUrl: `/events/${eventId}`,
    priority: 'high'
  });
};

// Static method to get user notifications
notificationSchema.statics.getUserNotifications = function(userId, page = 1, limit = 20, status = 'all') {
  const skip = (page - 1) * limit;
  const query = { recipient: userId };
  
  if (status !== 'all') {
    query.status = status;
  }
  
  // Don't show expired notifications
  query.$or = [
    { expiresAt: { $exists: false } },
    { expiresAt: { $gt: new Date() } }
  ];
  
  return this.find(query)
    .populate('sender', 'firstName lastName username profilePicture')
    .populate('relatedPost', 'content.text')
    .populate('relatedGroup', 'name avatar')
    .populate('relatedEvent', 'title startDate')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);
};

// Static method to get notification count
notificationSchema.statics.getUnreadCount = function(userId) {
  return this.countDocuments({
    recipient: userId,
    status: 'unread',
    $or: [
      { expiresAt: { $exists: false } },
      { expiresAt: { $gt: new Date() } }
    ]
  });
};

// Static method to mark all as read
notificationSchema.statics.markAllAsRead = function(userId) {
  return this.updateMany(
    { recipient: userId, status: 'unread' },
    { status: 'read', readAt: new Date() }
  );
};

// Static method to clean up old notifications
notificationSchema.statics.cleanupOldNotifications = function(daysOld = 30) {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysOld);
  
  return this.deleteMany({
    $or: [
      { createdAt: { $lt: cutoffDate }, status: 'read' },
      { expiresAt: { $lt: new Date() } }
    ]
  });
};

// Pre-save middleware to set expiration for certain notification types
notificationSchema.pre('save', function(next) {
  if (this.isNew) {
    // Set expiration for time-sensitive notifications
    if (['event_reminder'].includes(this.type)) {
      // Event reminders expire after the event
      if (this.relatedEvent) {
        // Will be set based on event date in the application logic
      }
    }
    
    // Set default expiration for low priority notifications
    if (this.priority === 'low' && !this.expiresAt) {
      const expiryDate = new Date();
      expiryDate.setDate(expiryDate.getDate() + 7); // Expire in 1 week
      this.expiresAt = expiryDate;
    }
  }
  
  next();
});

// Indexes for better performance
notificationSchema.index({ recipient: 1, status: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, type: 1 });
notificationSchema.index({ sender: 1, createdAt: -1 });
notificationSchema.index({ expiresAt: 1 });
notificationSchema.index({ createdAt: 1 }); // For cleanup operations
notificationSchema.index({ batchId: 1 });

module.exports = mongoose.model('Notification', notificationSchema);
