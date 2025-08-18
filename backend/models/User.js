const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  // Basic Information
  firstName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 50
  },
  lastName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 50
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },
  password: {
    type: String,
    required: true,
    minlength: 6
  },
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    minlength: 3,
    maxlength: 30,
    match: [/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores']
  },

  // Profile Information
  profilePicture: {
    type: String,
    default: ''
  },
  coverPhoto: {
    type: String,
    default: ''
  },
  bio: {
    type: String,
    maxlength: 500,
    default: ''
  },
  location: {
    type: String,
    maxlength: 100,
    default: ''
  },
  website: {
    type: String,
    maxlength: 200,
    default: ''
  },

  // University Information
  userType: {
    type: String,
    enum: ['student', 'faculty', 'staff', 'alumni'],
    required: true
  },
  studentId: {
    type: String,
    sparse: true, // Allows null values but ensures uniqueness when present
    maxlength: 20
  },
  department: {
    type: String,
    maxlength: 100
  },
  graduationYear: {
    type: Number,
    min: 1900,
    max: 2050
  },
  major: {
    type: String,
    maxlength: 100
  },
  minor: {
    type: String,
    maxlength: 100
  },

  // Privacy Settings
  privacy: {
    profileVisibility: {
      type: String,
      enum: ['public', 'friends', 'private'],
      default: 'friends'
    },
    allowFriendRequests: {
      type: Boolean,
      default: true
    },
    showOnlineStatus: {
      type: Boolean,
      default: true
    }
  },

  // Social Information
  friends: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  friendRequestsSent: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  friendRequestsReceived: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  followers: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  following: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],

  // Groups and Events
  groups: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Group'
  }],
  events: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event'
  }],

  // Account Status
  isActive: {
    type: Boolean,
    default: true
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  verificationToken: String,
  resetPasswordToken: String,
  resetPasswordExpire: Date,

  // Admin/Moderation
  role: {
    type: String,
    enum: ['user', 'moderator', 'admin'],
    default: 'user'
  },
  isBanned: {
    type: Boolean,
    default: false
  },
  banReason: String,
  banExpiresAt: Date,

  // Activity Tracking
  lastActive: {
    type: Date,
    default: Date.now
  },
  loginCount: {
    type: Number,
    default: 0
  },
  lastLogin: Date,

  // Notification Preferences
  notifications: {
    email: {
      friendRequests: { type: Boolean, default: true },
      messages: { type: Boolean, default: true },
      posts: { type: Boolean, default: true },
      events: { type: Boolean, default: true }
    },
    push: {
      friendRequests: { type: Boolean, default: true },
      messages: { type: Boolean, default: true },
      posts: { type: Boolean, default: false },
      events: { type: Boolean, default: true }
    }
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for full name
userSchema.virtual('fullName').get(function() {
  return `${this.firstName} ${this.lastName}`;
});

// Virtual for friend count
userSchema.virtual('friendCount').get(function() {
  return this.friends.length;
});

// Pre-save middleware to hash password
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) {
    return next();
  }
  
  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Pre-save middleware to update lastActive
userSchema.pre('save', function(next) {
  if (this.isNew || this.isModified()) {
    this.lastActive = new Date();
  }
  next();
});

// Instance method to compare password
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Instance method to check if user can be messaged
userSchema.methods.canBeMessaged = function(requestingUser) {
  if (this._id.equals(requestingUser._id)) return false;
  if (this.privacy.profileVisibility === 'public') return true;
  if (this.privacy.profileVisibility === 'friends') {
    return this.friends.includes(requestingUser._id);
  }
  return false;
};

// Instance method to check if profiles are visible
userSchema.methods.isProfileVisible = function(requestingUser) {
  if (this._id.equals(requestingUser._id)) return true;
  if (this.privacy.profileVisibility === 'public') return true;
  if (this.privacy.profileVisibility === 'friends') {
    return this.friends.includes(requestingUser._id);
  }
  return false;
};

// Static method to find users by department
userSchema.statics.findByDepartment = function(department) {
  return this.find({ department: new RegExp(department, 'i'), isActive: true });
};

// Static method to search users
userSchema.statics.searchUsers = function(query, limit = 20) {
  const searchRegex = new RegExp(query, 'i');
  return this.find({
    $or: [
      { firstName: searchRegex },
      { lastName: searchRegex },
      { username: searchRegex },
      { email: searchRegex },
      { department: searchRegex }
    ],
    isActive: true,
    isBanned: false
  })
  .select('-password -resetPasswordToken -verificationToken')
  .limit(limit);
};

// Indexes for better performance
userSchema.index({ email: 1 });
userSchema.index({ username: 1 });
userSchema.index({ studentId: 1 });
userSchema.index({ department: 1 });
userSchema.index({ userType: 1 });
userSchema.index({ lastActive: -1 });
userSchema.index({ 'privacy.profileVisibility': 1 });

module.exports = mongoose.model('User', userSchema);
