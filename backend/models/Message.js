const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  // Message Participants
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  recipient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  // Message Content
  content: {
    text: {
      type: String,
      maxlength: 2000
    },
    media: [{
      type: {
        type: String,
        enum: ['image', 'video', 'audio', 'document'],
        required: true
      },
      url: {
        type: String,
        required: true
      },
      filename: String,
      size: Number,
      thumbnail: String // For videos and documents
    }],
    type: {
      type: String,
      enum: ['text', 'media', 'system'],
      default: 'text'
    }
  },

  // Message Status
  status: {
    type: String,
    enum: ['sent', 'delivered', 'read'],
    default: 'sent'
  },
  readAt: Date,
  deliveredAt: {
    type: Date,
    default: Date.now
  },

  // Message Threading (for replies)
  replyTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message'
  },
  isReply: {
    type: Boolean,
    default: false
  },

  // Message Actions
  reactions: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    emoji: {
      type: String,
      required: true
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],

  // Forward Information
  forwardedFrom: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message'
  },
  isForwarded: {
    type: Boolean,
    default: false
  },

  // Message Moderation
  isDeleted: {
    type: Boolean,
    default: false
  },
  deletedAt: Date,
  deletedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  deleteType: {
    type: String,
    enum: ['sender', 'recipient', 'both']
  },

  // Edit History
  editHistory: [{
    previousContent: mongoose.Schema.Types.Mixed,
    editedAt: {
      type: Date,
      default: Date.now
    }
  }],
  isEdited: {
    type: Boolean,
    default: false
  },
  lastEditedAt: Date,

  // Conversation Grouping
  conversationId: {
    type: String,
    required: true
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for reaction count
messageSchema.virtual('reactionCount').get(function() {
  return this.reactions.length;
});

// Instance method to mark as read
messageSchema.methods.markAsRead = function(userId) {
  if (this.recipient.toString() === userId.toString() && this.status !== 'read') {
    this.status = 'read';
    this.readAt = new Date();
    return this.save();
  }
};

// Instance method to add reaction
messageSchema.methods.addReaction = function(userId, emoji) {
  // Check if user already reacted with this emoji
  const existingReaction = this.reactions.find(
    reaction => reaction.user.toString() === userId.toString() && reaction.emoji === emoji
  );

  if (!existingReaction) {
    this.reactions.push({ user: userId, emoji });
    return this.save();
  }
};

// Instance method to remove reaction
messageSchema.methods.removeReaction = function(userId, emoji) {
  this.reactions = this.reactions.filter(
    reaction => !(reaction.user.toString() === userId.toString() && reaction.emoji === emoji)
  );
  return this.save();
};

// Static method to create conversation ID
messageSchema.statics.createConversationId = function(userId1, userId2) {
  return [userId1, userId2].sort().join('_');
};

// Static method to get conversation history
messageSchema.statics.getConversation = function(userId1, userId2, page = 1, limit = 50) {
  const conversationId = this.createConversationId(userId1, userId2);
  const skip = (page - 1) * limit;

  return this.find({
    conversationId,
    isDeleted: false
  })
  .populate('sender', 'firstName lastName username profilePicture')
  .populate('recipient', 'firstName lastName username profilePicture')
  .populate('replyTo', 'content.text sender')
  .sort({ createdAt: -1 })
  .skip(skip)
  .limit(limit);
};

// Static method to get user's conversations
messageSchema.statics.getUserConversations = function(userId, limit = 20) {
  return this.aggregate([
    {
      $match: {
        $or: [{ sender: mongoose.Types.ObjectId(userId) }, { recipient: mongoose.Types.ObjectId(userId) }],
        isDeleted: false
      }
    },
    {
      $sort: { createdAt: -1 }
    },
    {
      $group: {
        _id: '$conversationId',
        lastMessage: { $first: '$$ROOT' },
        unreadCount: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ['$recipient', mongoose.Types.ObjectId(userId)] },
                  { $ne: ['$status', 'read'] }
                ]
              },
              1,
              0
            ]
          }
        }
      }
    },
    {
      $lookup: {
        from: 'users',
        localField: 'lastMessage.sender',
        foreignField: '_id',
        as: 'senderInfo'
      }
    },
    {
      $lookup: {
        from: 'users',
        localField: 'lastMessage.recipient',
        foreignField: '_id',
        as: 'recipientInfo'
      }
    },
    {
      $sort: { 'lastMessage.createdAt': -1 }
    },
    {
      $limit: limit
    }
  ]);
};

// Static method to mark conversation as read
messageSchema.statics.markConversationAsRead = function(userId1, userId2, readerId) {
  const conversationId = this.createConversationId(userId1, userId2);
  
  return this.updateMany(
    {
      conversationId,
      recipient: readerId,
      status: { $ne: 'read' }
    },
    {
      $set: {
        status: 'read',
        readAt: new Date()
      }
    }
  );
};

// Pre-save middleware to generate conversation ID
messageSchema.pre('save', function(next) {
  if (!this.conversationId) {
    this.conversationId = this.constructor.createConversationId(
      this.sender.toString(),
      this.recipient.toString()
    );
  }
  next();
});

// Indexes for better performance
messageSchema.index({ conversationId: 1, createdAt: -1 });
messageSchema.index({ sender: 1, createdAt: -1 });
messageSchema.index({ recipient: 1, createdAt: -1 });
messageSchema.index({ status: 1, recipient: 1 });
messageSchema.index({ isDeleted: 1, createdAt: -1 });

module.exports = mongoose.model('Message', messageSchema);
