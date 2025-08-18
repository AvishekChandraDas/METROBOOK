const mongoose = require('mongoose');

const postSchema = new mongoose.Schema({
  // Basic Post Information
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  content: {
    text: {
      type: String,
      maxlength: 2000
    },
    media: [{
      type: {
        type: String,
        enum: ['image', 'video'],
        required: true
      },
      url: {
        type: String,
        required: true
      },
      thumbnail: String, // For videos
      alt: String, // Alt text for accessibility
      size: Number, // File size in bytes
      dimensions: {
        width: Number,
        height: Number
      }
    }]
  },

  // Post Type and Targeting
  type: {
    type: String,
    enum: ['text', 'media', 'event', 'poll', 'announcement'],
    default: 'text'
  },
  visibility: {
    type: String,
    enum: ['public', 'friends', 'group', 'private'],
    default: 'friends'
  },
  targetGroup: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Group'
  },

  // Engagement
  likes: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  comments: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    text: {
      type: String,
      required: true,
      maxlength: 1000
    },
    likes: [{
      user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      createdAt: {
        type: Date,
        default: Date.now
      }
    }],
    replies: [{
      user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      text: {
        type: String,
        required: true,
        maxlength: 500
      },
      createdAt: {
        type: Date,
        default: Date.now
      }
    }],
    createdAt: {
      type: Date,
      default: Date.now
    },
    updatedAt: {
      type: Date,
      default: Date.now
    }
  }],
  shares: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],

  // Poll specific fields
  poll: {
    question: String,
    options: [{
      text: String,
      votes: [{
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User'
        },
        createdAt: {
          type: Date,
          default: Date.now
        }
      }]
    }],
    multipleChoice: {
      type: Boolean,
      default: false
    },
    expiresAt: Date
  },

  // Event specific fields (for event posts)
  eventDetails: {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event'
    }
  },

  // Location and Tags
  location: {
    name: String,
    coordinates: {
      latitude: Number,
      longitude: Number
    }
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  mentions: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],

  // Post Status and Moderation
  isActive: {
    type: Boolean,
    default: true
  },
  isReported: {
    type: Boolean,
    default: false
  },
  reportCount: {
    type: Number,
    default: 0
  },
  reports: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    reason: {
      type: String,
      enum: ['spam', 'harassment', 'inappropriate', 'misinformation', 'other']
    },
    description: String,
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  isPinned: {
    type: Boolean,
    default: false
  },

  // Analytics
  views: {
    type: Number,
    default: 0
  },
  uniqueViews: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    viewedAt: {
      type: Date,
      default: Date.now
    }
  }],

  // Edit History
  editHistory: [{
    previousContent: {
      text: String,
      media: [mongoose.Schema.Types.Mixed]
    },
    editedAt: {
      type: Date,
      default: Date.now
    },
    editReason: String
  }],
  isEdited: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for like count
postSchema.virtual('likeCount').get(function() {
  return this.likes.length;
});

// Virtual for comment count
postSchema.virtual('commentCount').get(function() {
  return this.comments.length;
});

// Virtual for share count
postSchema.virtual('shareCount').get(function() {
  return this.shares.length;
});

// Virtual for total engagement
postSchema.virtual('engagementCount').get(function() {
  return this.likes.length + this.comments.length + this.shares.length;
});

// Instance method to check if user has liked the post
postSchema.methods.isLikedBy = function(userId) {
  return this.likes.some(like => like.user.toString() === userId.toString());
};

// Instance method to check if user has shared the post
postSchema.methods.isSharedBy = function(userId) {
  return this.shares.some(share => share.user.toString() === userId.toString());
};

// Instance method to add a like
postSchema.methods.addLike = function(userId) {
  if (!this.isLikedBy(userId)) {
    this.likes.push({ user: userId });
  }
  return this.save();
};

// Instance method to remove a like
postSchema.methods.removeLike = function(userId) {
  this.likes = this.likes.filter(like => like.user.toString() !== userId.toString());
  return this.save();
};

// Instance method to add a comment
postSchema.methods.addComment = function(userId, text) {
  this.comments.push({
    user: userId,
    text: text.trim()
  });
  return this.save();
};

// Instance method to check visibility for a user
postSchema.methods.isVisibleTo = function(user, userFriends = []) {
  // Author can always see their own posts
  if (this.author.toString() === user._id.toString()) {
    return true;
  }

  switch (this.visibility) {
    case 'public':
      return true;
    case 'friends':
      return userFriends.includes(this.author.toString());
    case 'private':
      return false;
    case 'group':
      return user.groups.includes(this.targetGroup);
    default:
      return false;
  }
};

// Static method to get feed posts for a user
postSchema.statics.getFeedPosts = function(userId, userFriends, page = 1, limit = 20) {
  const skip = (page - 1) * limit;
  
  return this.find({
    $or: [
      { author: userId }, // User's own posts
      { author: { $in: userFriends }, visibility: 'friends' }, // Friends' posts
      { visibility: 'public' }, // Public posts
      { targetGroup: { $in: [] } } // Group posts (will be enhanced with user's groups)
    ],
    isActive: true
  })
  .populate('author', 'firstName lastName username profilePicture userType')
  .populate('comments.user', 'firstName lastName username profilePicture')
  .populate('likes.user', 'firstName lastName username')
  .sort({ isPinned: -1, createdAt: -1 })
  .skip(skip)
  .limit(limit);
};

// Static method to search posts
postSchema.statics.searchPosts = function(query, userId, userFriends, limit = 20) {
  const searchRegex = new RegExp(query, 'i');
  
  return this.find({
    $and: [
      {
        $or: [
          { 'content.text': searchRegex },
          { tags: searchRegex }
        ]
      },
      {
        $or: [
          { author: userId },
          { author: { $in: userFriends }, visibility: 'friends' },
          { visibility: 'public' }
        ]
      }
    ],
    isActive: true
  })
  .populate('author', 'firstName lastName username profilePicture')
  .sort({ createdAt: -1 })
  .limit(limit);
};

// Pre-save middleware to process tags and mentions
postSchema.pre('save', function(next) {
  // Extract hashtags from text content
  if (this.content.text) {
    const hashtags = this.content.text.match(/#\w+/g);
    if (hashtags) {
      this.tags = [...new Set([...this.tags, ...hashtags.map(tag => tag.substring(1))])];
    }
  }
  
  next();
});

// Indexes for better performance
postSchema.index({ author: 1, createdAt: -1 });
postSchema.index({ visibility: 1, createdAt: -1 });
postSchema.index({ targetGroup: 1, createdAt: -1 });
postSchema.index({ tags: 1 });
postSchema.index({ 'content.text': 'text' }); // Text search index
postSchema.index({ isPinned: -1, createdAt: -1 });
postSchema.index({ isActive: 1, createdAt: -1 });

module.exports = mongoose.model('Post', postSchema);
