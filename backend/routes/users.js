const express = require('express');
const { body, validationResult, query } = require('express-validator');
const User = require('../models/User');
const Post = require('../models/Post');
const { auth, optionalAuth } = require('../middleware/auth');
const { profilePictureUpload, coverPhotoUpload, handleUploadErrors, addFileUrls } = require('../middleware/upload');
const { asyncHandler, AppError } = require('../middleware/errorHandler');

const router = express.Router();

/**
 * @route   GET /api/users/search
 * @desc    Search users
 * @access  Private
 */
router.get('/search', auth, [
  query('q').notEmpty().withMessage('Search query is required'),
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt()
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const { q, limit = 20, type, department } = req.query;

  let searchQuery = {
    $or: [
      { firstName: { $regex: q, $options: 'i' } },
      { lastName: { $regex: q, $options: 'i' } },
      { username: { $regex: q, $options: 'i' } },
      { email: { $regex: q, $options: 'i' } }
    ],
    isActive: true,
    isBanned: false,
    _id: { $ne: req.user._id } // Exclude current user
  };

  // Add filters
  if (type) {
    searchQuery.userType = type;
  }
  
  if (department) {
    searchQuery.department = { $regex: department, $options: 'i' };
  }

  const users = await User.find(searchQuery)
    .select('firstName lastName username profilePicture userType department graduationYear privacy')
    .limit(limit)
    .sort({ firstName: 1 });

  // Filter results based on privacy settings
  const filteredUsers = users.filter(user => {
    if (user.privacy.profileVisibility === 'public') return true;
    if (user.privacy.profileVisibility === 'friends') {
      return user.friends.includes(req.user._id);
    }
    return false;
  });

  res.status(200).json({
    success: true,
    count: filteredUsers.length,
    data: {
      users: filteredUsers
    }
  });
}));

/**
 * @route   GET /api/users/:id
 * @desc    Get user profile by ID
 * @access  Private
 */
router.get('/:id', auth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id)
    .select('-password -resetPasswordToken -verificationToken')
    .populate('friends', 'firstName lastName username profilePicture userType')
    .populate('groups', 'name avatar type category memberCount')
    .populate('events', 'title startDate location.venue.name');

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Check privacy settings
  if (!user.isProfileVisible(req.user)) {
    return res.status(403).json({
      success: false,
      message: 'Profile is private'
    });
  }

  // Add relationship status
  const isOwner = user._id.toString() === req.user._id.toString();
  const isFriend = user.friends.some(friend => friend._id.toString() === req.user._id.toString());
  const hasSentFriendRequest = user.friendRequestsReceived.includes(req.user._id);
  const hasReceivedFriendRequest = user.friendRequestsSent.includes(req.user._id);

  const userResponse = user.toObject();
  userResponse.relationshipStatus = {
    isOwner,
    isFriend,
    hasSentFriendRequest,
    hasReceivedFriendRequest,
    canMessage: user.canBeMessaged(req.user)
  };

  res.status(200).json({
    success: true,
    data: {
      user: userResponse
    }
  });
}));

/**
 * @route   PUT /api/users/profile
 * @desc    Update user profile
 * @access  Private
 */
router.put('/profile', auth, [
  body('firstName').optional().trim().isLength({ min: 1, max: 50 }),
  body('lastName').optional().trim().isLength({ min: 1, max: 50 }),
  body('bio').optional().isLength({ max: 500 }),
  body('location').optional().isLength({ max: 100 }),
  body('website').optional().isURL(),
  body('department').optional().isLength({ max: 100 }),
  body('major').optional().isLength({ max: 100 }),
  body('minor').optional().isLength({ max: 100 }),
  body('graduationYear').optional().isInt({ min: 1900, max: 2050 })
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const allowedFields = [
    'firstName', 'lastName', 'bio', 'location', 'website',
    'department', 'major', 'minor', 'graduationYear'
  ];

  const updates = {};
  allowedFields.forEach(field => {
    if (req.body[field] !== undefined) {
      updates[field] = req.body[field];
    }
  });

  const user = await User.findByIdAndUpdate(
    req.user._id,
    updates,
    { new: true, runValidators: true }
  ).select('-password');

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    data: {
      user
    }
  });
}));

/**
 * @route   POST /api/users/upload-profile-picture
 * @desc    Upload profile picture
 * @access  Private
 */
router.post('/upload-profile-picture', 
  auth,
  profilePictureUpload.single('profilePicture'),
  handleUploadErrors,
  addFileUrls,
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded'
      });
    }

    // Update user profile picture
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { profilePicture: req.fileUrl.url },
      { new: true }
    ).select('-password');

    res.status(200).json({
      success: true,
      message: 'Profile picture updated successfully',
      data: {
        profilePicture: req.fileUrl.url,
        user
      }
    });
  })
);

/**
 * @route   POST /api/users/upload-cover-photo
 * @desc    Upload cover photo
 * @access  Private
 */
router.post('/upload-cover-photo',
  auth,
  coverPhotoUpload.single('coverPhoto'),
  handleUploadErrors,
  addFileUrls,
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded'
      });
    }

    // Update user cover photo
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { coverPhoto: req.fileUrl.url },
      { new: true }
    ).select('-password');

    res.status(200).json({
      success: true,
      message: 'Cover photo updated successfully',
      data: {
        coverPhoto: req.fileUrl.url,
        user
      }
    });
  })
);

/**
 * @route   PUT /api/users/privacy-settings
 * @desc    Update privacy settings
 * @access  Private
 */
router.put('/privacy-settings', auth, [
  body('profileVisibility').optional().isIn(['public', 'friends', 'private']),
  body('allowFriendRequests').optional().isBoolean(),
  body('showOnlineStatus').optional().isBoolean()
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const { profileVisibility, allowFriendRequests, showOnlineStatus } = req.body;
  
  const updates = {};
  if (profileVisibility !== undefined) {
    updates['privacy.profileVisibility'] = profileVisibility;
  }
  if (allowFriendRequests !== undefined) {
    updates['privacy.allowFriendRequests'] = allowFriendRequests;
  }
  if (showOnlineStatus !== undefined) {
    updates['privacy.showOnlineStatus'] = showOnlineStatus;
  }

  const user = await User.findByIdAndUpdate(
    req.user._id,
    updates,
    { new: true }
  ).select('-password');

  res.status(200).json({
    success: true,
    message: 'Privacy settings updated successfully',
    data: {
      privacy: user.privacy
    }
  });
}));

/**
 * @route   PUT /api/users/notification-preferences
 * @desc    Update notification preferences
 * @access  Private
 */
router.put('/notification-preferences', auth, asyncHandler(async (req, res) => {
  const { email, push } = req.body;

  const updates = {};
  if (email) {
    if (email.friendRequests !== undefined) {
      updates['notifications.email.friendRequests'] = email.friendRequests;
    }
    if (email.messages !== undefined) {
      updates['notifications.email.messages'] = email.messages;
    }
    if (email.posts !== undefined) {
      updates['notifications.email.posts'] = email.posts;
    }
    if (email.events !== undefined) {
      updates['notifications.email.events'] = email.events;
    }
  }

  if (push) {
    if (push.friendRequests !== undefined) {
      updates['notifications.push.friendRequests'] = push.friendRequests;
    }
    if (push.messages !== undefined) {
      updates['notifications.push.messages'] = push.messages;
    }
    if (push.posts !== undefined) {
      updates['notifications.push.posts'] = push.posts;
    }
    if (push.events !== undefined) {
      updates['notifications.push.events'] = push.events;
    }
  }

  const user = await User.findByIdAndUpdate(
    req.user._id,
    updates,
    { new: true }
  ).select('-password');

  res.status(200).json({
    success: true,
    message: 'Notification preferences updated successfully',
    data: {
      notifications: user.notifications
    }
  });
}));

/**
 * @route   GET /api/users/:id/posts
 * @desc    Get user's posts
 * @access  Private
 */
router.get('/:id/posts', auth, [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt()
], asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const skip = (page - 1) * limit;

  // Check if user exists and profile is visible
  const user = await User.findById(req.params.id);
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  if (!user.isProfileVisible(req.user)) {
    return res.status(403).json({
      success: false,
      message: 'Profile is private'
    });
  }

  const posts = await Post.find({
    author: req.params.id,
    isActive: true
  })
  .populate('author', 'firstName lastName username profilePicture userType')
  .populate('comments.user', 'firstName lastName username profilePicture')
  .populate('likes.user', 'firstName lastName username')
  .sort({ isPinned: -1, createdAt: -1 })
  .skip(skip)
  .limit(limit);

  // Filter posts based on visibility
  const visiblePosts = posts.filter(post => 
    post.isVisibleTo(req.user, req.user.friends.map(f => f.toString()))
  );

  res.status(200).json({
    success: true,
    count: visiblePosts.length,
    data: {
      posts: visiblePosts
    }
  });
}));

/**
 * @route   GET /api/users/suggestions
 * @desc    Get friend suggestions
 * @access  Private
 */
router.get('/suggestions', auth, asyncHandler(async (req, res) => {
  const currentUser = req.user;
  
  // Find users with similar interests (same department, graduation year, etc.)
  const suggestions = await User.find({
    _id: { 
      $nin: [
        currentUser._id,
        ...currentUser.friends,
        ...currentUser.friendRequestsSent,
        ...currentUser.friendRequestsReceived
      ]
    },
    isActive: true,
    isBanned: false,
    $or: [
      { department: currentUser.department },
      { graduationYear: currentUser.graduationYear },
      { userType: currentUser.userType }
    ]
  })
  .select('firstName lastName username profilePicture userType department graduationYear')
  .limit(10);

  res.status(200).json({
    success: true,
    count: suggestions.length,
    data: {
      suggestions
    }
  });
}));

/**
 * @route   DELETE /api/users/account
 * @desc    Deactivate user account
 * @access  Private
 */
router.delete('/account', auth, [
  body('password').notEmpty().withMessage('Password is required for account deactivation')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const { password } = req.body;

  // Verify password
  const user = await User.findById(req.user._id);
  const isMatch = await user.comparePassword(password);
  
  if (!isMatch) {
    return res.status(400).json({
      success: false,
      message: 'Incorrect password'
    });
  }

  // Deactivate account instead of deleting
  user.isActive = false;
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Account deactivated successfully'
  });
}));

module.exports = router;
