const express = require('express');
const { body, validationResult, query } = require('express-validator');
const Group = require('../models/Group');
const User = require('../models/User');
const Post = require('../models/Post');
const Notification = require('../models/Notification');
const { auth } = require('../middleware/auth');
const { groupAvatarUpload, handleUploadErrors, addFileUrls } = require('../middleware/upload');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

/**
 * @route   POST /api/groups
 * @desc    Create a new group
 * @access  Private
 */
router.post('/',
  auth,
  groupAvatarUpload.single('avatar'),
  handleUploadErrors,
  addFileUrls,
  [
    body('name').notEmpty().withMessage('Group name is required')
      .isLength({ min: 3, max: 100 }).withMessage('Group name must be between 3 and 100 characters'),
    body('description').optional().isLength({ max: 1000 }).withMessage('Description cannot exceed 1000 characters'),
    body('type').isIn(['academic', 'club', 'sports', 'social', 'study', 'project', 'other']).withMessage('Invalid group type'),
    body('category').optional().isIn(['public', 'private', 'secret']).withMessage('Invalid group category'),
    body('department').optional().isLength({ max: 100 }),
    body('course').optional().isLength({ max: 100 }),
    body('tags').optional().isArray()
  ],
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const {
      name,
      description,
      type,
      category = 'public',
      department,
      course,
      semester,
      location,
      website,
      contactEmail,
      tags,
      settings
    } = req.body;

    // Create group
    const group = new Group({
      name: name.trim(),
      description: description?.trim() || '',
      type,
      category,
      creator: req.user._id,
      department,
      course,
      semester,
      location,
      website,
      contactEmail,
      tags: tags || [],
      settings: {
        requireApproval: settings?.requireApproval || false,
        allowMemberPosts: settings?.allowMemberPosts !== false,
        allowMemberInvites: settings?.allowMemberInvites !== false,
        postApprovalRequired: settings?.postApprovalRequired || false
      },
      avatar: req.fileUrl?.url || '',
      members: [{
        user: req.user._id,
        role: 'creator',
        joinedAt: new Date()
      }]
    });

    await group.save();

    // Add group to user's groups
    req.user.groups.push(group._id);
    await req.user.save();

    // Populate for response
    await group.populate('creator', 'firstName lastName username profilePicture userType');

    res.status(201).json({
      success: true,
      message: 'Group created successfully',
      data: {
        group
      }
    });
  })
);

/**
 * @route   GET /api/groups
 * @desc    Get groups with filtering
 * @access  Private
 */
router.get('/', auth, [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt(),
  query('type').optional(),
  query('category').optional().isIn(['public', 'private']),
  query('department').optional(),
  query('search').optional()
], asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, type, category, department, search } = req.query;
  const skip = (page - 1) * limit;

  let query = {
    isActive: true,
    category: { $in: ['public', 'private'] } // Exclude secret groups from general listing
  };

  if (type) query.type = type;
  if (category) query.category = category;
  if (department) query.department = new RegExp(department, 'i');
  
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
      { tags: { $regex: search, $options: 'i' } }
    ];
  }

  const groups = await Group.find(query)
    .populate('creator', 'firstName lastName username profilePicture')
    .populate('members.user', 'firstName lastName username profilePicture')
    .sort({ memberCount: -1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  res.status(200).json({
    success: true,
    count: groups.length,
    data: {
      groups
    }
  });
}));

/**
 * @route   GET /api/groups/my-groups
 * @desc    Get user's groups
 * @access  Private
 */
router.get('/my-groups', auth, asyncHandler(async (req, res) => {
  const groups = await Group.getUserGroups(req.user._id);

  res.status(200).json({
    success: true,
    count: groups.length,
    data: {
      groups
    }
  });
}));

/**
 * @route   GET /api/groups/recommendations
 * @desc    Get recommended groups for user
 * @access  Private
 */
router.get('/recommendations', auth, asyncHandler(async (req, res) => {
  const recommendations = await Group.getRecommendedGroups(req.user, 10);

  res.status(200).json({
    success: true,
    count: recommendations.length,
    data: {
      recommendations
    }
  });
}));

/**
 * @route   GET /api/groups/:groupId
 * @desc    Get single group details
 * @access  Private
 */
router.get('/:groupId', auth, asyncHandler(async (req, res) => {
  const group = await Group.findById(req.params.groupId)
    .populate('creator', 'firstName lastName username profilePicture userType')
    .populate('members.user', 'firstName lastName username profilePicture userType')
    .populate('admins.user', 'firstName lastName username profilePicture')
    .populate('moderators.user', 'firstName lastName username profilePicture')
    .populate('joinRequests.user', 'firstName lastName username profilePicture');

  if (!group || !group.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Group not found'
    });
  }

  // Check if user can view this group
  if (group.category === 'secret' && !group.isMember(req.user._id)) {
    return res.status(404).json({
      success: false,
      message: 'Group not found'
    });
  }

  // Add user relationship to group
  const userRelationship = {
    isMember: group.isMember(req.user._id),
    isAdmin: group.isAdmin(req.user._id),
    isModerator: group.isModerator(req.user._id),
    isCreator: group.creator._id.toString() === req.user._id.toString(),
    hasPendingRequest: group.joinRequests.some(
      request => request.user._id.toString() === req.user._id.toString() && request.status === 'pending'
    ),
    canJoin: group.canUserJoin(req.user)
  };

  const groupResponse = group.toObject();
  groupResponse.userRelationship = userRelationship;

  res.status(200).json({
    success: true,
    data: {
      group: groupResponse
    }
  });
}));

/**
 * @route   PUT /api/groups/:groupId
 * @desc    Update group details
 * @access  Private
 */
router.put('/:groupId', auth, [
  body('name').optional().isLength({ min: 3, max: 100 }),
  body('description').optional().isLength({ max: 1000 }),
  body('type').optional().isIn(['academic', 'club', 'sports', 'social', 'study', 'project', 'other']),
  body('category').optional().isIn(['public', 'private', 'secret'])
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const group = await Group.findById(req.params.groupId);
  
  if (!group || !group.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Group not found'
    });
  }

  // Check if user is admin
  if (!group.isAdmin(req.user._id)) {
    return res.status(403).json({
      success: false,
      message: 'You must be an admin to update this group'
    });
  }

  const allowedFields = [
    'name', 'description', 'type', 'category', 'department', 'course',
    'semester', 'location', 'website', 'contactEmail', 'tags', 'settings'
  ];

  allowedFields.forEach(field => {
    if (req.body[field] !== undefined) {
      if (field === 'settings') {
        Object.assign(group.settings, req.body[field]);
      } else {
        group[field] = req.body[field];
      }
    }
  });

  await group.save();
  await group.populate('creator', 'firstName lastName username profilePicture');

  res.status(200).json({
    success: true,
    message: 'Group updated successfully',
    data: {
      group
    }
  });
}));

/**
 * @route   POST /api/groups/:groupId/join
 * @desc    Join or request to join a group
 * @access  Private
 */
router.post('/:groupId/join', auth, [
  body('message').optional().isLength({ max: 500 })
], asyncHandler(async (req, res) => {
  const group = await Group.findById(req.params.groupId);
  
  if (!group || !group.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Group not found'
    });
  }

  if (group.isMember(req.user._id)) {
    return res.status(400).json({
      success: false,
      message: 'You are already a member of this group'
    });
  }

  if (!group.canUserJoin(req.user)) {
    return res.status(403).json({
      success: false,
      message: 'You cannot join this group'
    });
  }

  const { message } = req.body;

  if (group.category === 'private' && group.settings.requireApproval) {
    // Create join request
    const existingRequest = group.joinRequests.find(
      request => request.user.toString() === req.user._id.toString()
    );

    if (existingRequest) {
      return res.status(400).json({
        success: false,
        message: 'You have already requested to join this group'
      });
    }

    group.joinRequests.push({
      user: req.user._id,
      message: message || '',
      requestedAt: new Date(),
      status: 'pending'
    });

    await group.save();

    // Notify group admins
    for (const admin of group.admins) {
      await Notification.createNotification({
        recipient: admin.user,
        sender: req.user._id,
        type: 'group_request',
        title: 'Group Join Request',
        message: `requested to join ${group.name}`,
        icon: 'user-plus',
        relatedGroup: group._id,
        actionUrl: `/groups/${group._id}/requests`,
        priority: 'normal'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Join request sent successfully'
    });
  } else {
    // Join directly
    await group.addMember(req.user._id);
    
    // Add group to user's groups
    req.user.groups.push(group._id);
    await req.user.save();

    res.status(200).json({
      success: true,
      message: 'Joined group successfully'
    });
  }
}));

/**
 * @route   POST /api/groups/:groupId/leave
 * @desc    Leave a group
 * @access  Private
 */
router.post('/:groupId/leave', auth, asyncHandler(async (req, res) => {
  const group = await Group.findById(req.params.groupId);
  
  if (!group || !group.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Group not found'
    });
  }

  if (!group.isMember(req.user._id)) {
    return res.status(400).json({
      success: false,
      message: 'You are not a member of this group'
    });
  }

  // Check if user is the creator
  if (group.creator.toString() === req.user._id.toString()) {
    return res.status(400).json({
      success: false,
      message: 'Creator cannot leave the group. Transfer ownership or delete the group instead.'
    });
  }

  // Remove member
  await group.removeMember(req.user._id);
  
  // Remove group from user's groups
  req.user.groups = req.user.groups.filter(
    groupId => groupId.toString() !== req.params.groupId
  );
  await req.user.save();

  res.status(200).json({
    success: true,
    message: 'Left group successfully'
  });
}));

/**
 * @route   POST /api/groups/:groupId/requests/:userId/approve
 * @desc    Approve join request
 * @access  Private
 */
router.post('/:groupId/requests/:userId/approve', auth, asyncHandler(async (req, res) => {
  const group = await Group.findById(req.params.groupId);
  
  if (!group || !group.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Group not found'
    });
  }

  if (!group.isModerator(req.user._id)) {
    return res.status(403).json({
      success: false,
      message: 'You must be a moderator to approve requests'
    });
  }

  const { userId } = req.params;
  const request = group.joinRequests.find(
    req => req.user.toString() === userId && req.status === 'pending'
  );

  if (!request) {
    return res.status(404).json({
      success: false,
      message: 'Join request not found'
    });
  }

  // Approve request
  request.status = 'approved';
  await group.addMember(userId);
  
  // Add group to user's groups
  const user = await User.findById(userId);
  if (user) {
    user.groups.push(group._id);
    await user.save();
  }

  // Notify user
  await Notification.createNotification({
    recipient: userId,
    sender: req.user._id,
    type: 'group_join',
    title: 'Join Request Approved',
    message: `Your request to join ${group.name} has been approved`,
    icon: 'check-circle',
    relatedGroup: group._id,
    actionUrl: `/groups/${group._id}`,
    priority: 'normal'
  });

  res.status(200).json({
    success: true,
    message: 'Join request approved successfully'
  });
}));

/**
 * @route   POST /api/groups/:groupId/requests/:userId/reject
 * @desc    Reject join request
 * @access  Private
 */
router.post('/:groupId/requests/:userId/reject', auth, asyncHandler(async (req, res) => {
  const group = await Group.findById(req.params.groupId);
  
  if (!group || !group.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Group not found'
    });
  }

  if (!group.isModerator(req.user._id)) {
    return res.status(403).json({
      success: false,
      message: 'You must be a moderator to reject requests'
    });
  }

  const { userId } = req.params;
  const requestIndex = group.joinRequests.findIndex(
    req => req.user.toString() === userId && req.status === 'pending'
  );

  if (requestIndex === -1) {
    return res.status(404).json({
      success: false,
      message: 'Join request not found'
    });
  }

  // Remove request
  group.joinRequests.splice(requestIndex, 1);
  await group.save();

  res.status(200).json({
    success: true,
    message: 'Join request rejected successfully'
  });
}));

/**
 * @route   GET /api/groups/:groupId/posts
 * @desc    Get group posts
 * @access  Private
 */
router.get('/:groupId/posts', auth, [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt()
], asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const skip = (page - 1) * limit;

  const group = await Group.findById(req.params.groupId);
  
  if (!group || !group.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Group not found'
    });
  }

  // Check if user can view group posts
  if (group.category !== 'public' && !group.isMember(req.user._id)) {
    return res.status(403).json({
      success: false,
      message: 'You must be a member to view group posts'
    });
  }

  const posts = await Post.find({
    targetGroup: req.params.groupId,
    isActive: true
  })
  .populate('author', 'firstName lastName username profilePicture userType')
  .populate('comments.user', 'firstName lastName username profilePicture')
  .populate('likes.user', 'firstName lastName username')
  .sort({ isPinned: -1, createdAt: -1 })
  .skip(skip)
  .limit(limit);

  res.status(200).json({
    success: true,
    count: posts.length,
    data: {
      posts
    }
  });
}));

/**
 * @route   POST /api/groups/:groupId/members/:userId/remove
 * @desc    Remove member from group
 * @access  Private
 */
router.post('/:groupId/members/:userId/remove', auth, asyncHandler(async (req, res) => {
  const group = await Group.findById(req.params.groupId);
  
  if (!group || !group.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Group not found'
    });
  }

  if (!group.isModerator(req.user._id)) {
    return res.status(403).json({
      success: false,
      message: 'You must be a moderator to remove members'
    });
  }

  const { userId } = req.params;

  // Can't remove creator
  if (group.creator.toString() === userId) {
    return res.status(400).json({
      success: false,
      message: 'Cannot remove group creator'
    });
  }

  if (!group.isMember(userId)) {
    return res.status(400).json({
      success: false,
      message: 'User is not a member of this group'
    });
  }

  // Remove member
  await group.removeMember(userId);
  
  // Remove group from user's groups
  const user = await User.findById(userId);
  if (user) {
    user.groups = user.groups.filter(
      groupId => groupId.toString() !== req.params.groupId
    );
    await user.save();
  }

  res.status(200).json({
    success: true,
    message: 'Member removed successfully'
  });
}));

module.exports = router;
