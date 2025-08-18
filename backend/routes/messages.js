const express = require('express');
const { body, validationResult, query } = require('express-validator');
const Message = require('../models/Message');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { auth, messageRateLimit } = require('../middleware/auth');
const { messageAttachmentUpload, handleUploadErrors, addFileUrls } = require('../middleware/upload');
const { asyncHandler, AppError } = require('../middleware/errorHandler');

const router = express.Router();

/**
 * @route   GET /api/messages/conversations
 * @desc    Get user's conversations
 * @access  Private
 */
router.get('/conversations', auth, [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt()
], asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;

  const conversations = await Message.getUserConversations(req.user._id, limit);

  // Format the response
  const formattedConversations = conversations.map(conv => {
    const otherUser = conv.senderInfo[0]._id.toString() === req.user._id.toString() 
      ? conv.recipientInfo[0] 
      : conv.senderInfo[0];

    return {
      conversationId: conv._id,
      otherUser: {
        _id: otherUser._id,
        firstName: otherUser.firstName,
        lastName: otherUser.lastName,
        username: otherUser.username,
        profilePicture: otherUser.profilePicture,
        userType: otherUser.userType
      },
      lastMessage: {
        _id: conv.lastMessage._id,
        content: conv.lastMessage.content,
        sender: conv.lastMessage.sender,
        createdAt: conv.lastMessage.createdAt,
        status: conv.lastMessage.status
      },
      unreadCount: conv.unreadCount
    };
  });

  res.status(200).json({
    success: true,
    count: formattedConversations.length,
    data: {
      conversations: formattedConversations
    }
  });
}));

/**
 * @route   GET /api/messages/conversation/:userId
 * @desc    Get conversation with specific user
 * @access  Private
 */
router.get('/conversation/:userId', auth, [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt()
], asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { page = 1, limit = 50 } = req.query;

  // Check if the other user exists
  const otherUser = await User.findById(userId).select('firstName lastName username profilePicture userType');
  if (!otherUser || !otherUser.isActive) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Check if user can message this person
  if (!otherUser.canBeMessaged(req.user)) {
    return res.status(403).json({
      success: false,
      message: 'You cannot message this user'
    });
  }

  const messages = await Message.getConversation(req.user._id, userId, page, limit);

  // Mark messages as read
  await Message.markConversationAsRead(req.user._id, userId, req.user._id);

  res.status(200).json({
    success: true,
    count: messages.length,
    data: {
      messages: messages.reverse(), // Reverse to show oldest first
      otherUser
    }
  });
}));

/**
 * @route   POST /api/messages/send
 * @desc    Send a message
 * @access  Private
 */
router.post('/send',
  auth,
  messageRateLimit,
  messageAttachmentUpload.array('attachments', 5),
  handleUploadErrors,
  addFileUrls,
  [
    body('recipientId').notEmpty().withMessage('Recipient ID is required'),
    body('text').optional().isLength({ max: 2000 }).withMessage('Message text cannot exceed 2000 characters'),
    body('replyTo').optional().isMongoId()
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

    const { recipientId, text, replyTo } = req.body;

    // Validate that user can't message themselves
    if (recipientId === req.user._id.toString()) {
      return res.status(400).json({
        success: false,
        message: 'Cannot send message to yourself'
      });
    }

    // Check if recipient exists
    const recipient = await User.findById(recipientId);
    if (!recipient || !recipient.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Recipient not found'
      });
    }

    // Check if user can message this person
    if (!recipient.canBeMessaged(req.user)) {
      return res.status(403).json({
        success: false,
        message: 'You cannot message this user'
      });
    }

    // Validate that message has content
    if (!text && (!req.fileUrls || req.fileUrls.length === 0)) {
      return res.status(400).json({
        success: false,
        message: 'Message must contain text or attachments'
      });
    }

    // Process attachments
    let media = [];
    if (req.fileUrls && req.fileUrls.length > 0) {
      media = req.fileUrls.map(file => {
        let type = 'document';
        if (file.mimetype.startsWith('image/')) type = 'image';
        else if (file.mimetype.startsWith('video/')) type = 'video';
        else if (file.mimetype.startsWith('audio/')) type = 'audio';

        return {
          type,
          url: file.url,
          filename: file.originalname,
          size: file.size
        };
      });
    }

    // Create message
    const message = new Message({
      sender: req.user._id,
      recipient: recipientId,
      content: {
        text: text || '',
        media,
        type: media.length > 0 ? 'media' : 'text'
      },
      replyTo: replyTo || undefined,
      isReply: !!replyTo
    });

    await message.save();

    // Populate message for response
    await message.populate([
      { path: 'sender', select: 'firstName lastName username profilePicture' },
      { path: 'recipient', select: 'firstName lastName username profilePicture' },
      { path: 'replyTo', select: 'content.text sender' }
    ]);

    // Create notification for recipient
    if (recipient.notifications.push.messages) {
      await Notification.createMessageNotification(req.user._id, recipientId, message._id);
    }

    // Emit real-time message via Socket.IO
    const io = req.app.get('io');
    if (io) {
      io.to(recipientId).emit('receive_message', {
        message: message.toObject(),
        sender: {
          _id: req.user._id,
          firstName: req.user.firstName,
          lastName: req.user.lastName,
          username: req.user.username,
          profilePicture: req.user.profilePicture
        }
      });
    }

    res.status(201).json({
      success: true,
      message: 'Message sent successfully',
      data: {
        message
      }
    });
  })
);

/**
 * @route   PUT /api/messages/:messageId
 * @desc    Edit a message
 * @access  Private
 */
router.put('/:messageId', auth, [
  body('text').notEmpty().withMessage('Message text is required')
    .isLength({ max: 2000 }).withMessage('Message text cannot exceed 2000 characters')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const { messageId } = req.params;
  const { text } = req.body;

  const message = await Message.findById(messageId);
  
  if (!message || message.isDeleted) {
    return res.status(404).json({
      success: false,
      message: 'Message not found'
    });
  }

  // Check ownership
  if (message.sender.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'You can only edit your own messages'
    });
  }

  // Check if message is too old to edit (15 minutes)
  const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
  if (message.createdAt < fifteenMinutesAgo) {
    return res.status(400).json({
      success: false,
      message: 'Message is too old to edit'
    });
  }

  // Store previous content in edit history
  message.editHistory.push({
    previousContent: message.content,
    editedAt: new Date()
  });

  // Update message
  message.content.text = text;
  message.isEdited = true;
  message.lastEditedAt = new Date();

  await message.save();

  // Populate for response
  await message.populate([
    { path: 'sender', select: 'firstName lastName username profilePicture' },
    { path: 'recipient', select: 'firstName lastName username profilePicture' }
  ]);

  // Emit real-time update via Socket.IO
  const io = req.app.get('io');
  if (io) {
    io.to(message.recipient._id.toString()).emit('message_updated', {
      messageId: message._id,
      newText: text,
      isEdited: true
    });
  }

  res.status(200).json({
    success: true,
    message: 'Message updated successfully',
    data: {
      message
    }
  });
}));

/**
 * @route   DELETE /api/messages/:messageId
 * @desc    Delete a message
 * @access  Private
 */
router.delete('/:messageId', auth, [
  body('deleteType').optional().isIn(['sender', 'recipient', 'both']).withMessage('Invalid delete type')
], asyncHandler(async (req, res) => {
  const { messageId } = req.params;
  const { deleteType = 'sender' } = req.body;

  const message = await Message.findById(messageId);
  
  if (!message) {
    return res.status(404).json({
      success: false,
      message: 'Message not found'
    });
  }

  const userId = req.user._id.toString();
  const isSender = message.sender.toString() === userId;
  const isRecipient = message.recipient.toString() === userId;

  // Check if user is involved in this message
  if (!isSender && !isRecipient) {
    return res.status(403).json({
      success: false,
      message: 'You can only delete your own messages'
    });
  }

  // Handle different delete types
  if (deleteType === 'both' && isSender) {
    // Delete for everyone (only sender can do this)
    message.isDeleted = true;
    message.deletedAt = new Date();
    message.deletedBy = req.user._id;
    message.deleteType = 'both';
  } else {
    // Delete for self only
    if (message.deleteType === 'both') {
      // Message already deleted for everyone
      return res.status(400).json({
        success: false,
        message: 'Message has already been deleted'
      });
    }
    
    if (isSender && message.deleteType === 'sender') {
      return res.status(400).json({
        success: false,
        message: 'You have already deleted this message'
      });
    }
    
    if (isRecipient && message.deleteType === 'recipient') {
      return res.status(400).json({
        success: false,
        message: 'You have already deleted this message'
      });
    }

    // Set appropriate delete type
    if (message.deleteType === 'sender' && isRecipient) {
      message.deleteType = 'both';
      message.isDeleted = true;
    } else if (message.deleteType === 'recipient' && isSender) {
      message.deleteType = 'both';
      message.isDeleted = true;
    } else {
      message.deleteType = isSender ? 'sender' : 'recipient';
      message.deletedAt = new Date();
      message.deletedBy = req.user._id;
    }
  }

  await message.save();

  // Emit real-time update via Socket.IO
  const io = req.app.get('io');
  if (io && deleteType === 'both') {
    const otherUserId = isSender ? message.recipient.toString() : message.sender.toString();
    io.to(otherUserId).emit('message_deleted', {
      messageId: message._id
    });
  }

  res.status(200).json({
    success: true,
    message: 'Message deleted successfully'
  });
}));

/**
 * @route   POST /api/messages/:messageId/react
 * @desc    Add reaction to message
 * @access  Private
 */
router.post('/:messageId/react', auth, [
  body('emoji').notEmpty().withMessage('Emoji is required')
    .isLength({ min: 1, max: 10 }).withMessage('Invalid emoji format')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const { messageId } = req.params;
  const { emoji } = req.body;

  const message = await Message.findById(messageId);
  
  if (!message || message.isDeleted) {
    return res.status(404).json({
      success: false,
      message: 'Message not found'
    });
  }

  const userId = req.user._id.toString();
  const isSender = message.sender.toString() === userId;
  const isRecipient = message.recipient.toString() === userId;

  // Check if user is involved in this conversation
  if (!isSender && !isRecipient) {
    return res.status(403).json({
      success: false,
      message: 'You can only react to messages in your conversations'
    });
  }

  // Check if user already reacted with this emoji
  const existingReaction = message.reactions.find(
    reaction => reaction.user.toString() === userId && reaction.emoji === emoji
  );

  if (existingReaction) {
    // Remove existing reaction
    message.reactions = message.reactions.filter(
      reaction => !(reaction.user.toString() === userId && reaction.emoji === emoji)
    );
  } else {
    // Add new reaction
    message.reactions.push({
      user: req.user._id,
      emoji
    });
  }

  await message.save();

  // Emit real-time update via Socket.IO
  const io = req.app.get('io');
  if (io) {
    const otherUserId = isSender ? message.recipient.toString() : message.sender.toString();
    io.to(otherUserId).emit('message_reaction', {
      messageId: message._id,
      emoji,
      userId: req.user._id,
      action: existingReaction ? 'remove' : 'add'
    });
  }

  res.status(200).json({
    success: true,
    message: existingReaction ? 'Reaction removed' : 'Reaction added',
    data: {
      reactions: message.reactions
    }
  });
}));

/**
 * @route   POST /api/messages/:messageId/mark-read
 * @desc    Mark message as read
 * @access  Private
 */
router.post('/:messageId/mark-read', auth, asyncHandler(async (req, res) => {
  const { messageId } = req.params;

  const message = await Message.findById(messageId);
  
  if (!message || message.isDeleted) {
    return res.status(404).json({
      success: false,
      message: 'Message not found'
    });
  }

  // Only recipient can mark message as read
  if (message.recipient.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'You can only mark messages sent to you as read'
    });
  }

  await message.markAsRead(req.user._id);

  // Emit read receipt via Socket.IO
  const io = req.app.get('io');
  if (io) {
    io.to(message.sender.toString()).emit('message_read', {
      messageId: message._id,
      readAt: message.readAt,
      readBy: req.user._id
    });
  }

  res.status(200).json({
    success: true,
    message: 'Message marked as read'
  });
}));

/**
 * @route   GET /api/messages/search
 * @desc    Search messages
 * @access  Private
 */
router.get('/search', auth, [
  query('q').notEmpty().withMessage('Search query is required'),
  query('conversationId').optional(),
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

  const { q, conversationId, limit = 20 } = req.query;

  const searchQuery = {
    $or: [
      { sender: req.user._id },
      { recipient: req.user._id }
    ],
    'content.text': { $regex: q, $options: 'i' },
    isDeleted: false
  };

  if (conversationId) {
    searchQuery.conversationId = conversationId;
  }

  const messages = await Message.find(searchQuery)
    .populate('sender', 'firstName lastName username profilePicture')
    .populate('recipient', 'firstName lastName username profilePicture')
    .sort({ createdAt: -1 })
    .limit(limit);

  res.status(200).json({
    success: true,
    count: messages.length,
    data: {
      messages
    }
  });
}));

module.exports = router;
