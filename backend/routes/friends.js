const express = require('express');
const { body, validationResult, query } = require('express-validator');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { auth } = require('../middleware/auth');
const { asyncHandler, AppError } = require('../middleware/errorHandler');

const router = express.Router();

/**
 * @route   GET /api/friends
 * @desc    Get user's friends list
 * @access  Private
 */
router.get('/', auth, [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt()
], asyncHandler(async (req, res) => {
  const { page = 1, limit = 50 } = req.query;
  const skip = (page - 1) * limit;

  const user = await User.findById(req.user._id)
    .populate({
      path: 'friends',
      select: 'firstName lastName username profilePicture userType department lastActive privacy',
      options: { 
        skip, 
        limit,
        sort: { firstName: 1 }
      }
    });

  const friends = user.friends.filter(friend => {
    // Filter based on online status privacy setting
    if (!friend.privacy.showOnlineStatus) {
      friend.lastActive = undefined;
    }
    return true;
  });

  res.status(200).json({
    success: true,
    count: friends.length,
    total: user.friendCount,
    data: {
      friends
    }
  });
}));

/**
 * @route   POST /api/friends/request/:userId
 * @desc    Send friend request
 * @access  Private
 */
router.post('/request/:userId', auth, asyncHandler(async (req, res) => {
  const { userId } = req.params;

  // Validate user ID
  if (!userId || userId === req.user._id.toString()) {
    return res.status(400).json({
      success: false,
      message: 'Invalid user ID'
    });
  }

  // Find target user
  const targetUser = await User.findById(userId);
  if (!targetUser || !targetUser.isActive) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Check if friend requests are allowed
  if (!targetUser.privacy.allowFriendRequests) {
    return res.status(403).json({
      success: false,
      message: 'This user is not accepting friend requests'
    });
  }

  const currentUser = req.user;

  // Check if already friends
  if (currentUser.friends.includes(userId)) {
    return res.status(400).json({
      success: false,
      message: 'You are already friends with this user'
    });
  }

  // Check if request already sent
  if (currentUser.friendRequestsSent.includes(userId)) {
    return res.status(400).json({
      success: false,
      message: 'Friend request already sent'
    });
  }

  // Check if request already received from this user
  if (currentUser.friendRequestsReceived.includes(userId)) {
    return res.status(400).json({
      success: false,
      message: 'This user has already sent you a friend request. Check your pending requests.'
    });
  }

  // Add to both users' arrays
  currentUser.friendRequestsSent.push(userId);
  targetUser.friendRequestsReceived.push(currentUser._id);

  await Promise.all([currentUser.save(), targetUser.save()]);

  // Create notification
  await Notification.createFriendRequestNotification(currentUser._id, userId);

  // Emit real-time notification
  const io = req.app.get('io');
  if (io) {
    io.to(userId).emit('receive_notification', {
      type: 'friend_request',
      message: `${currentUser.firstName} ${currentUser.lastName} sent you a friend request`,
      userId: currentUser._id,
      userInfo: {
        firstName: currentUser.firstName,
        lastName: currentUser.lastName,
        username: currentUser.username,
        profilePicture: currentUser.profilePicture
      }
    });
  }

  res.status(200).json({
    success: true,
    message: 'Friend request sent successfully'
  });
}));

/**
 * @route   POST /api/friends/accept/:userId
 * @desc    Accept friend request
 * @access  Private
 */
router.post('/accept/:userId', auth, asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const currentUser = req.user;

  // Check if request exists
  if (!currentUser.friendRequestsReceived.includes(userId)) {
    return res.status(400).json({
      success: false,
      message: 'No friend request found from this user'
    });
  }

  // Find the requesting user
  const requestingUser = await User.findById(userId);
  if (!requestingUser || !requestingUser.isActive) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Add to friends lists
  currentUser.friends.push(userId);
  requestingUser.friends.push(currentUser._id);

  // Remove from request arrays
  currentUser.friendRequestsReceived = currentUser.friendRequestsReceived.filter(
    id => id.toString() !== userId
  );
  requestingUser.friendRequestsSent = requestingUser.friendRequestsSent.filter(
    id => id.toString() !== currentUser._id.toString()
  );

  await Promise.all([currentUser.save(), requestingUser.save()]);

  // Create notification for the original requester
  await Notification.createNotification({
    recipient: userId,
    sender: currentUser._id,
    type: 'friend_accept',
    title: 'Friend Request Accepted',
    message: 'accepted your friend request',
    icon: 'user-check',
    actionUrl: `/users/${currentUser._id}`,
    priority: 'normal'
  });

  // Emit real-time notification
  const io = req.app.get('io');
  if (io) {
    io.to(userId).emit('receive_notification', {
      type: 'friend_accept',
      message: `${currentUser.firstName} ${currentUser.lastName} accepted your friend request`,
      userId: currentUser._id
    });
  }

  res.status(200).json({
    success: true,
    message: 'Friend request accepted successfully',
    data: {
      friend: {
        _id: requestingUser._id,
        firstName: requestingUser.firstName,
        lastName: requestingUser.lastName,
        username: requestingUser.username,
        profilePicture: requestingUser.profilePicture,
        userType: requestingUser.userType
      }
    }
  });
}));

/**
 * @route   POST /api/friends/reject/:userId
 * @desc    Reject friend request
 * @access  Private
 */
router.post('/reject/:userId', auth, asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const currentUser = req.user;

  // Check if request exists
  if (!currentUser.friendRequestsReceived.includes(userId)) {
    return res.status(400).json({
      success: false,
      message: 'No friend request found from this user'
    });
  }

  // Find the requesting user
  const requestingUser = await User.findById(userId);
  if (requestingUser) {
    // Remove from request arrays
    currentUser.friendRequestsReceived = currentUser.friendRequestsReceived.filter(
      id => id.toString() !== userId
    );
    requestingUser.friendRequestsSent = requestingUser.friendRequestsSent.filter(
      id => id.toString() !== currentUser._id.toString()
    );

    await Promise.all([currentUser.save(), requestingUser.save()]);
  } else {
    // Just remove from current user's received requests if requesting user doesn't exist
    currentUser.friendRequestsReceived = currentUser.friendRequestsReceived.filter(
      id => id.toString() !== userId
    );
    await currentUser.save();
  }

  res.status(200).json({
    success: true,
    message: 'Friend request rejected successfully'
  });
}));

/**
 * @route   DELETE /api/friends/:userId
 * @desc    Remove friend
 * @access  Private
 */
router.delete('/:userId', auth, asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const currentUser = req.user;

  // Check if users are friends
  if (!currentUser.friends.includes(userId)) {
    return res.status(400).json({
      success: false,
      message: 'You are not friends with this user'
    });
  }

  // Find the friend
  const friend = await User.findById(userId);
  if (friend) {
    // Remove from both friends lists
    currentUser.friends = currentUser.friends.filter(id => id.toString() !== userId);
    friend.friends = friend.friends.filter(id => id.toString() !== currentUser._id.toString());

    await Promise.all([currentUser.save(), friend.save()]);
  } else {
    // Just remove from current user's friends list if friend doesn't exist
    currentUser.friends = currentUser.friends.filter(id => id.toString() !== userId);
    await currentUser.save();
  }

  res.status(200).json({
    success: true,
    message: 'Friend removed successfully'
  });
}));

/**
 * @route   GET /api/friends/requests
 * @desc    Get pending friend requests
 * @access  Private
 */
router.get('/requests', auth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id)
    .populate('friendRequestsReceived', 'firstName lastName username profilePicture userType department')
    .populate('friendRequestsSent', 'firstName lastName username profilePicture userType department');

  res.status(200).json({
    success: true,
    data: {
      received: user.friendRequestsReceived,
      sent: user.friendRequestsSent
    }
  });
}));

/**
 * @route   GET /api/friends/suggestions
 * @desc    Get friend suggestions
 * @access  Private
 */
router.get('/suggestions', auth, asyncHandler(async (req, res) => {
  const currentUser = await User.findById(req.user._id);
  
  // Get users with mutual friends
  const mutualFriendsAggregation = await User.aggregate([
    {
      $match: {
        _id: { 
          $nin: [
            currentUser._id,
            ...currentUser.friends,
            ...currentUser.friendRequestsSent,
            ...currentUser.friendRequestsReceived
          ]
        },
        isActive: true,
        isBanned: false
      }
    },
    {
      $addFields: {
        mutualFriends: {
          $size: {
            $setIntersection: ['$friends', currentUser.friends]
          }
        }
      }
    },
    {
      $match: {
        $or: [
          { mutualFriends: { $gt: 0 } },
          { department: currentUser.department },
          { graduationYear: currentUser.graduationYear },
          { userType: currentUser.userType }
        ]
      }
    },
    {
      $project: {
        firstName: 1,
        lastName: 1,
        username: 1,
        profilePicture: 1,
        userType: 1,
        department: 1,
        graduationYear: 1,
        mutualFriends: 1
      }
    },
    {
      $sort: { mutualFriends: -1, firstName: 1 }
    },
    {
      $limit: 10
    }
  ]);

  res.status(200).json({
    success: true,
    count: mutualFriendsAggregation.length,
    data: {
      suggestions: mutualFriendsAggregation
    }
  });
}));

/**
 * @route   GET /api/friends/mutual/:userId
 * @desc    Get mutual friends with another user
 * @access  Private
 */
router.get('/mutual/:userId', auth, asyncHandler(async (req, res) => {
  const { userId } = req.params;
  
  if (userId === req.user._id.toString()) {
    return res.status(400).json({
      success: false,
      message: 'Cannot get mutual friends with yourself'
    });
  }

  const [currentUser, otherUser] = await Promise.all([
    User.findById(req.user._id).populate('friends', 'firstName lastName username profilePicture userType'),
    User.findById(userId).populate('friends', 'firstName lastName username profilePicture userType')
  ]);

  if (!otherUser || !otherUser.isActive) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Find mutual friends
  const mutualFriends = currentUser.friends.filter(friend =>
    otherUser.friends.some(otherFriend => 
      friend._id.toString() === otherFriend._id.toString()
    )
  );

  res.status(200).json({
    success: true,
    count: mutualFriends.length,
    data: {
      mutualFriends
    }
  });
}));

/**
 * @route   GET /api/friends/online
 * @desc    Get online friends
 * @access  Private
 */
router.get('/online', auth, asyncHandler(async (req, res) => {
  const onlineThreshold = new Date(Date.now() - 5 * 60 * 1000); // 5 minutes ago

  const user = await User.findById(req.user._id)
    .populate({
      path: 'friends',
      match: {
        lastActive: { $gte: onlineThreshold },
        'privacy.showOnlineStatus': true
      },
      select: 'firstName lastName username profilePicture userType lastActive'
    });

  res.status(200).json({
    success: true,
    count: user.friends.length,
    data: {
      onlineFriends: user.friends
    }
  });
}));

/**
 * @route   POST /api/friends/cancel-request/:userId
 * @desc    Cancel sent friend request
 * @access  Private
 */
router.post('/cancel-request/:userId', auth, asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const currentUser = req.user;

  // Check if request was sent
  if (!currentUser.friendRequestsSent.includes(userId)) {
    return res.status(400).json({
      success: false,
      message: 'No friend request sent to this user'
    });
  }

  // Find the target user
  const targetUser = await User.findById(userId);
  if (targetUser) {
    // Remove from request arrays
    currentUser.friendRequestsSent = currentUser.friendRequestsSent.filter(
      id => id.toString() !== userId
    );
    targetUser.friendRequestsReceived = targetUser.friendRequestsReceived.filter(
      id => id.toString() !== currentUser._id.toString()
    );

    await Promise.all([currentUser.save(), targetUser.save()]);
  } else {
    // Just remove from current user's sent requests if target user doesn't exist
    currentUser.friendRequestsSent = currentUser.friendRequestsSent.filter(
      id => id.toString() !== userId
    );
    await currentUser.save();
  }

  res.status(200).json({
    success: true,
    message: 'Friend request cancelled successfully'
  });
}));

module.exports = router;
