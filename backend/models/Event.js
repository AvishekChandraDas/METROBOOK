const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema({
  // Basic Event Information
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },
  description: {
    type: String,
    maxlength: 2000,
    default: ''
  },
  organizer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  coOrganizers: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],

  // Event Details
  startDate: {
    type: Date,
    required: true
  },
  endDate: {
    type: Date,
    required: true
  },
  timezone: {
    type: String,
    default: 'UTC'
  },
  isAllDay: {
    type: Boolean,
    default: false
  },

  // Location
  location: {
    type: {
      type: String,
      enum: ['physical', 'virtual', 'hybrid'],
      default: 'physical'
    },
    venue: {
      name: String,
      address: String,
      city: String,
      state: String,
      zipCode: String,
      country: String,
      coordinates: {
        latitude: Number,
        longitude: Number
      }
    },
    virtualLink: String,
    virtualPlatform: {
      type: String,
      enum: ['zoom', 'teams', 'meet', 'webex', 'other']
    },
    instructions: String
  },

  // Event Media
  coverImage: {
    type: String,
    default: ''
  },
  gallery: [{
    type: String
  }],

  // Event Category and Type
  category: {
    type: String,
    enum: [
      'academic', 'sports', 'cultural', 'social', 'career', 
      'workshop', 'seminar', 'conference', 'competition', 
      'club', 'volunteer', 'other'
    ],
    required: true
  },
  type: {
    type: String,
    enum: ['public', 'private', 'invite-only'],
    default: 'public'
  },

  // Attendance
  attendees: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    status: {
      type: String,
      enum: ['going', 'maybe', 'not-going'],
      default: 'going'
    },
    joinedAt: {
      type: Date,
      default: Date.now
    },
    checkInTime: Date
  }],
  maxAttendees: {
    type: Number,
    min: 1
  },
  registrationRequired: {
    type: Boolean,
    default: false
  },
  registrationDeadline: Date,

  // Invitations
  invitations: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    invitedAt: {
      type: Date,
      default: Date.now
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'declined'],
      default: 'pending'
    },
    message: String
  }],

  // Event Groups/Clubs
  associatedGroup: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Group'
  },
  department: {
    type: String,
    maxlength: 100
  },

  // Event Settings
  settings: {
    allowGuestInvites: {
      type: Boolean,
      default: false
    },
    requireApproval: {
      type: Boolean,
      default: false
    },
    showAttendeeList: {
      type: Boolean,
      default: true
    },
    allowComments: {
      type: Boolean,
      default: true
    },
    sendReminders: {
      type: Boolean,
      default: true
    }
  },

  // Event Content
  agenda: [{
    time: String,
    title: String,
    description: String,
    speaker: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  }],
  speakers: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    role: String,
    bio: String
  }],
  sponsors: [{
    name: String,
    logo: String,
    website: String,
    tier: {
      type: String,
      enum: ['platinum', 'gold', 'silver', 'bronze']
    }
  }],

  // Requirements and Restrictions
  requirements: {
    ageRestriction: {
      type: Number,
      min: 0
    },
    studentOnly: {
      type: Boolean,
      default: false
    },
    departmentRestriction: [String],
    yearRestriction: [Number],
    prerequisites: [String]
  },

  // Event Status
  status: {
    type: String,
    enum: ['draft', 'published', 'ongoing', 'completed', 'cancelled', 'postponed'],
    default: 'draft'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  isFeatured: {
    type: Boolean,
    default: false
  },

  // Pricing
  pricing: {
    isFree: {
      type: Boolean,
      default: true
    },
    price: {
      type: Number,
      min: 0
    },
    currency: {
      type: String,
      default: 'USD'
    },
    earlyBirdPrice: Number,
    earlyBirdDeadline: Date,
    studentDiscount: {
      percentage: Number,
      requiresVerification: Boolean
    }
  },

  // Analytics
  views: {
    type: Number,
    default: 0
  },
  shares: {
    type: Number,
    default: 0
  },

  // Comments and Discussions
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
    createdAt: {
      type: Date,
      default: Date.now
    },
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
    }]
  }],

  // Tags for better searchability
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],

  // Recurrence (for recurring events)
  recurrence: {
    isRecurring: {
      type: Boolean,
      default: false
    },
    pattern: {
      type: String,
      enum: ['daily', 'weekly', 'monthly', 'yearly']
    },
    interval: Number, // Every X days/weeks/months
    daysOfWeek: [Number], // 0-6 for Sunday-Saturday
    endDate: Date,
    occurrences: Number
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for attendee count by status
eventSchema.virtual('attendeeCount').get(function() {
  return {
    going: this.attendees.filter(a => a.status === 'going').length,
    maybe: this.attendees.filter(a => a.status === 'maybe').length,
    notGoing: this.attendees.filter(a => a.status === 'not-going').length,
    total: this.attendees.length
  };
});

// Virtual for event status based on dates
eventSchema.virtual('eventStatus').get(function() {
  const now = new Date();
  if (this.status === 'cancelled' || this.status === 'postponed') {
    return this.status;
  }
  if (now < this.startDate) return 'upcoming';
  if (now >= this.startDate && now <= this.endDate) return 'ongoing';
  if (now > this.endDate) return 'completed';
  return 'unknown';
});

// Virtual for days until event
eventSchema.virtual('daysUntilEvent').get(function() {
  const now = new Date();
  const diffTime = this.startDate - now;
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

// Instance method to check if user is attending
eventSchema.methods.isUserAttending = function(userId) {
  return this.attendees.some(
    attendee => attendee.user.toString() === userId.toString()
  );
};

// Instance method to get user's attendance status
eventSchema.methods.getUserAttendanceStatus = function(userId) {
  const attendee = this.attendees.find(
    attendee => attendee.user.toString() === userId.toString()
  );
  return attendee ? attendee.status : null;
};

// Instance method to add attendee
eventSchema.methods.addAttendee = function(userId, status = 'going') {
  if (!this.isUserAttending(userId)) {
    this.attendees.push({
      user: userId,
      status: status
    });
    
    // Remove from invitations if exists
    this.invitations = this.invitations.filter(
      invite => invite.user.toString() !== userId.toString()
    );
    
    return this.save();
  }
};

// Instance method to update attendance status
eventSchema.methods.updateAttendanceStatus = function(userId, status) {
  const attendee = this.attendees.find(
    attendee => attendee.user.toString() === userId.toString()
  );
  
  if (attendee) {
    attendee.status = status;
    return this.save();
  }
};

// Instance method to remove attendee
eventSchema.methods.removeAttendee = function(userId) {
  this.attendees = this.attendees.filter(
    attendee => attendee.user.toString() !== userId.toString()
  );
  return this.save();
};

// Instance method to check if user can join event
eventSchema.methods.canUserJoin = function(user) {
  if (this.isUserAttending(user._id)) return false;
  if (!this.isActive || this.status === 'cancelled') return false;
  if (this.maxAttendees && this.attendeeCount.going >= this.maxAttendees) return false;
  if (this.registrationDeadline && new Date() > this.registrationDeadline) return false;
  
  // Check restrictions
  if (this.requirements.studentOnly && !['student', 'alumni'].includes(user.userType)) {
    return false;
  }
  
  if (this.requirements.departmentRestriction.length > 0 && 
      !this.requirements.departmentRestriction.includes(user.department)) {
    return false;
  }
  
  switch (this.type) {
    case 'public':
      return true;
    case 'private':
      return this.settings.requireApproval;
    case 'invite-only':
      return this.invitations.some(
        invite => invite.user.toString() === user._id.toString()
      );
    default:
      return false;
  }
};

// Static method to get upcoming events
eventSchema.statics.getUpcomingEvents = function(limit = 20, userId = null) {
  const query = {
    startDate: { $gte: new Date() },
    isActive: true,
    status: 'published'
  };
  
  // If userId provided, also include user's private events
  if (userId) {
    query.$or = [
      { type: 'public' },
      { organizer: userId },
      { 'attendees.user': userId },
      { 'invitations.user': userId }
    ];
  } else {
    query.type = 'public';
  }
  
  return this.find(query)
    .populate('organizer', 'firstName lastName username profilePicture')
    .populate('associatedGroup', 'name avatar')
    .sort({ isFeatured: -1, startDate: 1 })
    .limit(limit);
};

// Static method to search events
eventSchema.statics.searchEvents = function(query, filters = {}, limit = 20) {
  const searchRegex = new RegExp(query, 'i');
  const searchQuery = {
    $or: [
      { title: searchRegex },
      { description: searchRegex },
      { tags: searchRegex },
      { department: searchRegex }
    ],
    isActive: true,
    status: 'published',
    type: { $ne: 'invite-only' }
  };
  
  // Apply filters
  if (filters.category) {
    searchQuery.category = filters.category;
  }
  
  if (filters.startDate && filters.endDate) {
    searchQuery.startDate = {
      $gte: new Date(filters.startDate),
      $lte: new Date(filters.endDate)
    };
  }
  
  if (filters.location) {
    searchQuery['location.type'] = filters.location;
  }
  
  return this.find(searchQuery)
    .populate('organizer', 'firstName lastName username profilePicture')
    .populate('associatedGroup', 'name avatar')
    .sort({ startDate: 1 })
    .limit(limit);
};

// Static method to get user's events
eventSchema.statics.getUserEvents = function(userId, type = 'all') {
  let query;
  
  switch (type) {
    case 'organized':
      query = { organizer: userId };
      break;
    case 'attending':
      query = { 'attendees.user': userId };
      break;
    case 'invited':
      query = { 'invitations.user': userId, 'invitations.status': 'pending' };
      break;
    default:
      query = {
        $or: [
          { organizer: userId },
          { 'attendees.user': userId },
          { 'invitations.user': userId }
        ]
      };
  }
  
  return this.find(query)
    .populate('organizer', 'firstName lastName username profilePicture')
    .populate('associatedGroup', 'name avatar')
    .sort({ startDate: 1 });
};

// Pre-save validation
eventSchema.pre('save', function(next) {
  // Ensure end date is after start date
  if (this.endDate <= this.startDate) {
    next(new Error('End date must be after start date'));
  }
  
  // Ensure registration deadline is before start date
  if (this.registrationDeadline && this.registrationDeadline >= this.startDate) {
    next(new Error('Registration deadline must be before event start date'));
  }
  
  next();
});

// Indexes for better performance
eventSchema.index({ startDate: 1, status: 1 });
eventSchema.index({ organizer: 1, startDate: 1 });
eventSchema.index({ category: 1, startDate: 1 });
eventSchema.index({ 'attendees.user': 1 });
eventSchema.index({ associatedGroup: 1 });
eventSchema.index({ tags: 1 });
eventSchema.index({ isActive: 1, status: 1, type: 1 });
eventSchema.index({ 'location.type': 1 });

module.exports = mongoose.model('Event', eventSchema);
