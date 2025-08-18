const express = require('express');
const { body, validationResult, query } = require('express-validator');
const Post = require('../models/Post');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { auth } = require('../middleware/auth');
const { postMediaUpload, handleUploadErrors, addFileUrls } = require('../middleware/upload');
const { asyncHandler, AppError } = require('../middleware/errorHandler');

const router = express.Router();

/**
 * @route   POST /api/posts
 * @desc    Create a new post
 * @access  Private
 */
router.post('/',
  auth,
  postMediaUpload.array('media', 10),
  handleUploadErrors,
  addFileUrls,
  [
    body('text').optional().isLength({ max: 2000 }).withMessage('Post text cannot exceed 2000 characters'),
    body('visibility').optional().isIn(['public', 'friends', 'private']).withMessage('Invalid visibility setting'),
    body('location.name').optional().isLength({ max: 200 }),
    body('tags').optional().isArray(),
    body('mentions').optional().isArray()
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

    const { text, visibility = 'friends', location, tags, mentions, type = 'text' } = req.body;

    // Validate that post has content
    if (!text && (!req.fileUrls || req.fileUrls.length === 0)) {
      return res.status(400).json({
        success: false,
        message: 'Post must contain text or media'
      });
    }

    // Process media files
    let media = [];
    if (req.fileUrls && req.fileUrls.length > 0) {
      media = req.fileUrls.map(file => ({
        type: file.mimetype.startsWith('image/') ? 'image' : 'video',
        url: file.url,
        size: file.size,
        alt: `Media uploaded by ${req.user.username}`
      }));
    }

    // Create post
    const post = new Post({
      author: req.user._id,
      content: {
        text: text || '',
        media
      },
      type: media.length > 0 ? 'media' : 'text',
      visibility,
      location: location ? {
        name: location.name,
        coordinates: location.coordinates
      } : undefined,
      tags: tags || [],
      mentions: mentions || []
    });

    await post.save();

    // Populate author information
    await post.populate('author', 'firstName lastName username profilePicture userType');

    // Send notifications for mentions
    if (mentions && mentions.length > 0) {
      for (const mentionedUserId of mentions) {
        if (mentionedUserId !== req.user._id.toString()) {
          await Notification.createNotification({
            recipient: mentionedUserId,
            sender: req.user._id,
            type: 'mention',
            title: 'You were mentioned',
            message: 'mentioned you in a post',
            icon: 'at-sign',
            relatedPost: post._id,
            actionUrl: `/posts/${post._id}`,
            priority: 'normal'
          });
        }
      }
    }

    // Emit real-time notification via Socket.IO
    const io = req.app.get('io');
    if (io) {
      io.emit('new_post', {
        post: post.toObject(),
        author: post.author
      });
    }

    res.status(201).json({
      success: true,
      message: 'Post created successfully',
      data: {
        post
      }
    });
  })
);

/**
 * @route   GET /api/posts/feed
 * @desc    Get user's news feed
 * @access  Private
 */
router.get('/feed', auth, [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt()
], asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const skip = (page - 1) * limit;

  const currentUser = await User.findById(req.user._id);
  const userFriends = currentUser.friends.map(friend => friend.toString());

  const posts = await Post.find({
    $or: [
      { author: req.user._id }, // User's own posts
      { author: { $in: userFriends }, visibility: 'friends' }, // Friends' posts
      { visibility: 'public' } // Public posts
    ],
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
 * @route   GET /api/posts/:id
 * @desc    Get single post
 * @access  Private
 */
router.get('/:id', auth, asyncHandler(async (req, res) => {
  const post = await Post.findById(req.params.id)
    .populate('author', 'firstName lastName username profilePicture userType')
    .populate('comments.user', 'firstName lastName username profilePicture')
    .populate('comments.replies.user', 'firstName lastName username profilePicture')
    .populate('likes.user', 'firstName lastName username');

  if (!post || !post.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Post not found'
    });
  }

  // Check if user can view this post
  const userFriends = req.user.friends.map(friend => friend.toString());
  if (!post.isVisibleTo(req.user, userFriends)) {
    return res.status(403).json({
      success: false,
      message: 'You do not have permission to view this post'
    });
  }

  // Increment view count
  post.views += 1;
  
  // Add to unique views if not already viewed
  const hasViewed = post.uniqueViews.some(view => 
    view.user.toString() === req.user._id.toString()
  );
  
  if (!hasViewed) {
    post.uniqueViews.push({ user: req.user._id });
  }
  
  await post.save();

  res.status(200).json({
    success: true,
    data: {
      post
    }
  });
}));

/**
 * @route   PUT /api/posts/:id
 * @desc    Update post
 * @access  Private
 */
router.put('/:id', auth, [
  body('text').optional().isLength({ max: 2000 }),
  body('tags').optional().isArray()
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const post = await Post.findById(req.params.id);
  
  if (!post || !post.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Post not found'
    });
  }

  // Check ownership
  if (post.author.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'You can only edit your own posts'
    });
  }

  const { text, tags } = req.body;

  // Store previous content for edit history
  if (text !== post.content.text || (tags && JSON.stringify(tags) !== JSON.stringify(post.tags))) {
    post.editHistory.push({
      previousContent: {
        text: post.content.text,
        media: post.content.media
      },
      editedAt: new Date()
    });
    post.isEdited = true;
  }

  // Update post
  if (text !== undefined) post.content.text = text;
  if (tags !== undefined) post.tags = tags;

  await post.save();
  
  // Populate for response
  await post.populate('author', 'firstName lastName username profilePicture userType');

  res.status(200).json({
    success: true,
    message: 'Post updated successfully',
    data: {
      post
    }
  });
}));

/**
 * @route   DELETE /api/posts/:id
 * @desc    Delete post
 * @access  Private
 */
router.delete('/:id', auth, asyncHandler(async (req, res) => {
  const post = await Post.findById(req.params.id);
  
  if (!post) {
    return res.status(404).json({
      success: false,
      message: 'Post not found'
    });
  }

  // Check ownership or admin rights
  if (post.author.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'You can only delete your own posts'
    });
  }

  // Soft delete
  post.isActive = false;
  await post.save();

  res.status(200).json({
    success: true,
    message: 'Post deleted successfully'
  });
}));

/**
 * @route   POST /api/posts/:id/like
 * @desc    Like/unlike a post
 * @access  Private
 */
router.post('/:id/like', auth, asyncHandler(async (req, res) => {
  const post = await Post.findById(req.params.id);
  
  if (!post || !post.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Post not found'
    });
  }

  const hasLiked = post.isLikedBy(req.user._id);
  
  if (hasLiked) {
    // Unlike the post
    await post.removeLike(req.user._id);
  } else {
    // Like the post
    await post.addLike(req.user._id);
    
    // Send notification to post author (if not self)
    if (post.author.toString() !== req.user._id.toString()) {
      await Notification.createPostLikeNotification(
        req.user._id,
        post.author,
        post._id
      );
      
      // Emit real-time notification
      const io = req.app.get('io');
      if (io) {
        io.to(post.author.toString()).emit('receive_notification', {
          type: 'post_like',
          message: `${req.user.firstName} ${req.user.lastName} liked your post`,
          postId: post._id,
          userId: req.user._id
        });
      }
    }
  }

  // Get updated post with populated likes
  const updatedPost = await Post.findById(req.params.id)
    .populate('likes.user', 'firstName lastName username');

  res.status(200).json({
    success: true,
    message: hasLiked ? 'Post unliked' : 'Post liked',
    data: {
      isLiked: !hasLiked,
      likeCount: updatedPost.likeCount,
      likes: updatedPost.likes
    }
  });
}));

/**
 * @route   POST /api/posts/:id/comment
 * @desc    Add comment to post
 * @access  Private
 */
router.post('/:id/comment', auth, [
  body('text').notEmpty().withMessage('Comment text is required')
    .isLength({ max: 1000 }).withMessage('Comment cannot exceed 1000 characters')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const post = await Post.findById(req.params.id);
  
  if (!post || !post.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Post not found'
    });
  }

  const { text } = req.body;

  await post.addComment(req.user._id, text);
  
  // Send notification to post author (if not self)
  if (post.author.toString() !== req.user._id.toString()) {
    await Notification.createCommentNotification(
      req.user._id,
      post.author,
      post._id
    );
    
    // Emit real-time notification
    const io = req.app.get('io');
    if (io) {
      io.to(post.author.toString()).emit('receive_notification', {
        type: 'post_comment',
        message: `${req.user.firstName} ${req.user.lastName} commented on your post`,
        postId: post._id,
        userId: req.user._id
      });
    }
  }

  // Get updated post with populated comments
  const updatedPost = await Post.findById(req.params.id)
    .populate('comments.user', 'firstName lastName username profilePicture');

  const newComment = updatedPost.comments[updatedPost.comments.length - 1];

  res.status(201).json({
    success: true,
    message: 'Comment added successfully',
    data: {
      comment: newComment,
      commentCount: updatedPost.commentCount
    }
  });
}));

/**
 * @route   PUT /api/posts/:postId/comments/:commentId
 * @desc    Update comment
 * @access  Private
 */
router.put('/:postId/comments/:commentId', auth, [
  body('text').notEmpty().withMessage('Comment text is required')
    .isLength({ max: 1000 }).withMessage('Comment cannot exceed 1000 characters')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const post = await Post.findById(req.params.postId);
  
  if (!post || !post.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Post not found'
    });
  }

  const comment = post.comments.id(req.params.commentId);
  
  if (!comment) {
    return res.status(404).json({
      success: false,
      message: 'Comment not found'
    });
  }

  // Check ownership
  if (comment.user.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'You can only edit your own comments'
    });
  }

  comment.text = req.body.text;
  comment.updatedAt = new Date();
  
  await post.save();

  res.status(200).json({
    success: true,
    message: 'Comment updated successfully',
    data: {
      comment
    }
  });
}));

/**
 * @route   DELETE /api/posts/:postId/comments/:commentId
 * @desc    Delete comment
 * @access  Private
 */
router.delete('/:postId/comments/:commentId', auth, asyncHandler(async (req, res) => {
  const post = await Post.findById(req.params.postId);
  
  if (!post || !post.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Post not found'
    });
  }

  const comment = post.comments.id(req.params.commentId);
  
  if (!comment) {
    return res.status(404).json({
      success: false,
      message: 'Comment not found'
    });
  }

  // Check ownership or admin rights
  if (comment.user.toString() !== req.user._id.toString() && 
      post.author.toString() !== req.user._id.toString() && 
      req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'You can only delete your own comments'
    });
  }

  comment.remove();
  await post.save();

  res.status(200).json({
    success: true,
    message: 'Comment deleted successfully'
  });
}));

/**
 * @route   GET /api/posts/search
 * @desc    Search posts
 * @access  Private
 */
router.get('/search', auth, [
  query('q').notEmpty().withMessage('Search query is required'),
  query('page').optional().isInt({ min: 1 }).toInt(),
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

  const { q, page = 1, limit = 20 } = req.query;
  const skip = (page - 1) * limit;

  const currentUser = await User.findById(req.user._id);
  const userFriends = currentUser.friends.map(friend => friend.toString());

  const posts = await Post.searchPosts(q, req.user._id, userFriends, limit);

  res.status(200).json({
    success: true,
    count: posts.length,
    data: {
      posts
    }
  });
}));

module.exports = router;
