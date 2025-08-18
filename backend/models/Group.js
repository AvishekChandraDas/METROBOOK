const mongoose = require('mongoose');

const groupSchema = new mongoose.Schema({
  // Basic Group Information
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  description: {
    type: String,
    maxlength: 1000,
    default: ''
  },
  avatar: {
    type: String,
    default: ''
  },
  coverImage: {
    type: String,
    default: ''
  },

  // Group Type and Category
  type: {
    type: String,
    enum: ['academic', 'club', 'sports', 'social', 'study', 'project', 'other'],
    required: true
  },
  category: {
    type: String,
    enum: ['public', 'private', 'secret'],
    default: 'public'
  },

  // Group Management
  creator: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  admins: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    assignedAt: {
      type: Date,
      default: Date.now
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  }],
  moderators: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    assignedAt: {
      type: Date,
      default: Date.now
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  }],

  // Members
  members: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    joinedAt: {
      type: Date,
      default: Date.now
    },
    role: {
      type: String,
      enum: ['member', 'moderator', 'admin', 'creator'],
      default: 'member'
    },
    isActive: {
      type: Boolean,
      default: true
    }
  }],

  // Join Requests (for private groups)
  joinRequests: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    message: {
      type: String,
      maxlength: 500
    },
    requestedAt: {
      type: Date,
      default: Date.now
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending'
    }
  }],

  // Group Settings
  settings: {
    requireApproval: {
      type: Boolean,
      default: false
    },
    allowMemberPosts: {
      type: Boolean,
      default: true
    },
    allowMemberInvites: {
      type: Boolean,
      default: true
    },
    postApprovalRequired: {
      type: Boolean,
      default: false
    }
  },

  // Group Information
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  location: {
    type: String,
    maxlength: 200
  },
  website: {
    type: String,
    maxlength: 200
  },
  contactEmail: {
    type: String,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },

  // Academic Information (for academic groups)
  department: {
    type: String,
    maxlength: 100
  },
  course: {
    type: String,
    maxlength: 100
  },
  semester: {
    type: String,
    maxlength: 50
  },
  professor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },

  // Group Activity
  lastActivityAt: {
    type: Date,
    default: Date.now
  },
  postCount: {
    type: Number,
    default: 0
  },

  // Group Status
  isActive: {
    type: Boolean,
    default: true
  },
  isArchived: {
    type: Boolean,
    default: false
  },
  archivedAt: Date,
  archivedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },

  // Verification (for official university groups)
  isVerified: {
    type: Boolean,
    default: false
  },
  verificationBadge: {
    type: String,
    enum: ['official', 'club', 'academic']
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for member count
groupSchema.virtual('memberCount').get(function() {
  return this.members.filter(member => member.isActive).length;
});

// Virtual for admin count
groupSchema.virtual('adminCount').get(function() {
  return this.admins.length;
});

// Virtual for pending join requests count
groupSchema.virtual('pendingRequestsCount').get(function() {
  return this.joinRequests.filter(request => request.status === 'pending').length;
});

// Instance method to check if user is member
groupSchema.methods.isMember = function(userId) {
  return this.members.some(
    member => member.user.toString() === userId.toString() && member.isActive
  );
};

// Instance method to check if user is admin
groupSchema.methods.isAdmin = function(userId) {
  return this.admins.some(admin => admin.user.toString() === userId.toString()) ||
         this.creator.toString() === userId.toString();
};

// Instance method to check if user is moderator
groupSchema.methods.isModerator = function(userId) {
  return this.moderators.some(mod => mod.user.toString() === userId.toString()) ||
         this.isAdmin(userId);
};

// Instance method to add member
groupSchema.methods.addMember = function(userId, addedBy) {
  if (!this.isMember(userId)) {
    this.members.push({
      user: userId,
      joinedAt: new Date()
    });
    
    // Remove from join requests if exists
    this.joinRequests = this.joinRequests.filter(
      request => request.user.toString() !== userId.toString()
    );
    
    return this.save();
  }
};

// Instance method to remove member
groupSchema.methods.removeMember = function(userId) {
  this.members = this.members.filter(
    member => member.user.toString() !== userId.toString()
  );
  
  // Also remove from admins and moderators if present
  this.admins = this.admins.filter(
    admin => admin.user.toString() !== userId.toString()
  );
  this.moderators = this.moderators.filter(
    mod => mod.user.toString() !== userId.toString()
  );
  
  return this.save();
};

// Instance method to make user admin
groupSchema.methods.makeAdmin = function(userId, assignedBy) {
  if (this.isMember(userId) && !this.isAdmin(userId)) {
    this.admins.push({
      user: userId,
      assignedBy: assignedBy,
      assignedAt: new Date()
    });
    
    // Update member role
    const member = this.members.find(
      member => member.user.toString() === userId.toString()
    );
    if (member) {
      member.role = 'admin';
    }
    
    return this.save();
  }
};

// Instance method to check if user can join
groupSchema.methods.canUserJoin = function(user) {
  if (this.isMember(user._id)) return false;
  if (!this.isActive) return false;
  
  switch (this.category) {
    case 'public':
      return true;
    case 'private':
      return !this.settings.requireApproval || this.joinRequests.some(
        request => request.user.toString() === user._id.toString() && request.status === 'approved'
      );
    case 'secret':
      return false; // Secret groups require invitation
    default:
      return false;
  }
};

// Static method to search groups
groupSchema.statics.searchGroups = function(query, userId, limit = 20) {
  const searchRegex = new RegExp(query, 'i');
  
  return this.find({
    $or: [
      { name: searchRegex },
      { description: searchRegex },
      { tags: searchRegex },
      { department: searchRegex }
    ],
    isActive: true,
    category: { $in: ['public', 'private'] } // Exclude secret groups from search
  })
  .populate('creator', 'firstName lastName username profilePicture')
  .populate('members.user', 'firstName lastName username profilePicture')
  .sort({ memberCount: -1, createdAt: -1 })
  .limit(limit);
};

// Static method to get user's groups
groupSchema.statics.getUserGroups = function(userId) {
  return this.find({
    'members.user': userId,
    'members.isActive': true,
    isActive: true
  })
  .populate('creator', 'firstName lastName username profilePicture')
  .sort({ lastActivityAt: -1 });
};

// Static method to get recommended groups for user
groupSchema.statics.getRecommendedGroups = function(user, limit = 10) {
  const matchCriteria = {
    isActive: true,
    category: { $in: ['public', 'private'] },
    'members.user': { $ne: user._id }
  };

  // Add department-based recommendations if user has department
  if (user.department) {
    matchCriteria.department = new RegExp(user.department, 'i');
  }

  return this.find(matchCriteria)
    .populate('creator', 'firstName lastName username profilePicture')
    .sort({ memberCount: -1, createdAt: -1 })
    .limit(limit);
};

// Pre-save middleware to update lastActivityAt
groupSchema.pre('save', function(next) {
  if (this.isModified() && !this.isNew) {
    this.lastActivityAt = new Date();
  }
  next();
});

// Indexes for better performance
groupSchema.index({ name: 1 });
groupSchema.index({ type: 1, category: 1 });
groupSchema.index({ department: 1 });
groupSchema.index({ 'members.user': 1 });
groupSchema.index({ creator: 1 });
groupSchema.index({ tags: 1 });
groupSchema.index({ isActive: 1, category: 1 });
groupSchema.index({ lastActivityAt: -1 });

module.exports = mongoose.model('Group', groupSchema);
