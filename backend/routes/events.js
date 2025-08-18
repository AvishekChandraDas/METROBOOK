const express = require('express');
const { body, validationResult, query } = require('express-validator');
const Event = require('../models/Event');
const User = require('../models/User');
const Group = require('../models/Group');
const Notification = require('../models/Notification');
const { auth } = require('../middleware/auth');
const { eventCoverUpload, handleUploadErrors, addFileUrls } = require('../middleware/upload');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

/**
 * @route   POST /api/events
 * @desc    Create a new event
 * @access  Private
 */
router.post('/',
  auth,
  eventCoverUpload.single('coverImage'),
  handleUploadErrors,
  addFileUrls,
  [
    body('title').notEmpty().withMessage('Event title is required')
      .isLength({ min: 3, max: 200 }).withMessage('Title must be between 3 and 200 characters'),
    body('description').optional().isLength({ max: 2000 }),
    body('startDate').isISO8601().withMessage('Invalid start date format'),
    body('endDate').isISO8601().withMessage('Invalid end date format'),
    body('category').isIn([
      'academic', 'sports', 'cultural', 'social', 'career', 
      'workshop', 'seminar', 'conference', 'competition', 
      'club', 'volunteer', 'other'
    ]).withMessage('Invalid event category'),
    body('type').optional().isIn(['public', 'private', 'invite-only']),
    body('location.type').isIn(['physical', 'virtual', 'hybrid']).withMessage('Invalid location type')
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
      title,
      description,
      startDate,
      endDate,
      timezone = 'UTC',
      isAllDay = false,
      location,
      category,
      type = 'public',
      maxAttendees,
      registrationRequired = false,
      registrationDeadline,
      associatedGroup,
      department,
      settings,
      agenda,
      speakers,
      requirements,
      pricing,
      tags
    } = req.body;

    // Validate dates
    const start = new Date(startDate);
    const end = new Date(endDate);
    
    if (end <= start) {
      return res.status(400).json({
        success: false,
        message: 'End date must be after start date'
      });
    }

    if (registrationDeadline && new Date(registrationDeadline) >= start) {
      return res.status(400).json({
        success: false,
        message: 'Registration deadline must be before event start date'
      });
    }

    // Create event
    const event = new Event({
      title: title.trim(),
      description: description?.trim() || '',
      organizer: req.user._id,
      startDate: start,
      endDate: end,
      timezone,
      isAllDay,
      location,
      category,
      type,
      maxAttendees,
      registrationRequired,
      registrationDeadline: registrationDeadline ? new Date(registrationDeadline) : undefined,
      associatedGroup,
      department,
      settings: {
        allowGuestInvites: settings?.allowGuestInvites || false,
        requireApproval: settings?.requireApproval || false,
        showAttendeeList: settings?.showAttendeeList !== false,
        allowComments: settings?.allowComments !== false,
        sendReminders: settings?.sendReminders !== false
      },
      agenda: agenda || [],
      speakers: speakers || [],
      requirements: requirements || {},
      pricing: pricing || { isFree: true },
      tags: tags || [],
      coverImage: req.fileUrl?.url || '',
      attendees: [{
        user: req.user._id,
        status: 'going',
        joinedAt: new Date()
      }]
    });

    await event.save();

    // Add event to user's events
    req.user.events.push(event._id);
    await req.user.save();

    // Populate for response
    await event.populate('organizer', 'firstName lastName username profilePicture userType');
    if (associatedGroup) {
      await event.populate('associatedGroup', 'name avatar');
    }

    res.status(201).json({
      success: true,
      message: 'Event created successfully',
      data: {
        event
      }
    });
  })
);

/**
 * @route   GET /api/events
 * @desc    Get events with filtering
 * @access  Private
 */
router.get('/', auth, [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt(),
  query('category').optional(),
  query('type').optional().isIn(['upcoming', 'past', 'ongoing', 'all']),
  query('location').optional().isIn(['physical', 'virtual', 'hybrid']),
  query('department').optional(),
  query('search').optional()
], asyncHandler(async (req, res) => {
  const { 
    page = 1, 
    limit = 20, 
    category, 
    type = 'upcoming', 
    location, 
    department, 
    search 
  } = req.query;
  const skip = (page - 1) * limit;

  let query = {
    isActive: true,
    status: 'published',
    $or: [
      { type: 'public' },
      { organizer: req.user._id },
      { 'attendees.user': req.user._id },
      { 'invitations.user': req.user._id }
    ]
  };

  // Date filtering
  const now = new Date();
  switch (type) {
    case 'upcoming':
      query.startDate = { $gte: now };
      break;
    case 'past':
      query.endDate = { $lt: now };
      break;
    case 'ongoing':
      query.startDate = { $lte: now };
      query.endDate = { $gte: now };
      break;
    // 'all' doesn't add date filter
  }

  if (category) query.category = category;
  if (location) query['location.type'] = location;
  if (department) query.department = new RegExp(department, 'i');
  
  if (search) {
    query.$and = [
      query.$or ? { $or: query.$or } : {},
      {
        $or: [
          { title: { $regex: search, $options: 'i' } },
          { description: { $regex: search, $options: 'i' } },
          { tags: { $regex: search, $options: 'i' } }
        ]
      }
    ];
    delete query.$or;
  }

  const events = await Event.find(query)
    .populate('organizer', 'firstName lastName username profilePicture')
    .populate('associatedGroup', 'name avatar')
    .sort({ isFeatured: -1, startDate: 1 })
    .skip(skip)
    .limit(limit);

  res.status(200).json({
    success: true,
    count: events.length,
    data: {
      events
    }
  });
}));

/**
 * @route   GET /api/events/my-events
 * @desc    Get user's events
 * @access  Private
 */
router.get('/my-events', auth, [
  query('type').optional().isIn(['all', 'organized', 'attending', 'invited'])
], asyncHandler(async (req, res) => {
  const { type = 'all' } = req.query;
  
  const events = await Event.getUserEvents(req.user._id, type);

  res.status(200).json({
    success: true,
    count: events.length,
    data: {
      events
    }
  });
}));

/**
 * @route   GET /api/events/:eventId
 * @desc    Get single event details
 * @access  Private
 */
router.get('/:eventId', auth, asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.eventId)
    .populate('organizer', 'firstName lastName username profilePicture userType')
    .populate('coOrganizers', 'firstName lastName username profilePicture')
    .populate('associatedGroup', 'name avatar')
    .populate('attendees.user', 'firstName lastName username profilePicture userType')
    .populate('invitations.user', 'firstName lastName username profilePicture')
    .populate('speakers.user', 'firstName lastName username profilePicture')
    .populate('comments.user', 'firstName lastName username profilePicture');

  if (!event || !event.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Event not found'
    });
  }

  // Check if user can view this event
  if (event.type === 'invite-only' && 
      !event.invitations.some(inv => inv.user._id.toString() === req.user._id.toString()) &&
      event.organizer._id.toString() !== req.user._id.toString() &&
      !event.attendees.some(att => att.user._id.toString() === req.user._id.toString())) {
    return res.status(404).json({
      success: false,
      message: 'Event not found'
    });
  }

  // Add user relationship to event
  const userRelationship = {
    isOrganizer: event.organizer._id.toString() === req.user._id.toString(),
    isCoOrganizer: event.coOrganizers.some(co => co._id.toString() === req.user._id.toString()),
    isAttending: event.isUserAttending(req.user._id),
    attendanceStatus: event.getUserAttendanceStatus(req.user._id),
    isInvited: event.invitations.some(inv => inv.user._id.toString() === req.user._id.toString()),
    canJoin: event.canUserJoin(req.user)
  };

  const eventResponse = event.toObject();
  eventResponse.userRelationship = userRelationship;

  // Increment view count
  event.views += 1;
  await event.save();

  res.status(200).json({
    success: true,
    data: {
      event: eventResponse
    }
  });
}));

/**
 * @route   PUT /api/events/:eventId
 * @desc    Update event
 * @access  Private
 */
router.put('/:eventId', auth, [
  body('title').optional().isLength({ min: 3, max: 200 }),
  body('description').optional().isLength({ max: 2000 }),
  body('startDate').optional().isISO8601(),
  body('endDate').optional().isISO8601()
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const event = await Event.findById(req.params.eventId);
  
  if (!event || !event.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Event not found'
    });
  }

  // Check if user can update this event
  const canUpdate = event.organizer.toString() === req.user._id.toString() ||
                   event.coOrganizers.includes(req.user._id);

  if (!canUpdate) {
    return res.status(403).json({
      success: false,
      message: 'You can only update events you organize'
    });
  }

  const allowedFields = [
    'title', 'description', 'startDate', 'endDate', 'timezone', 'isAllDay',
    'location', 'maxAttendees', 'registrationDeadline', 'department',
    'settings', 'agenda', 'speakers', 'requirements', 'pricing', 'tags'
  ];

  allowedFields.forEach(field => {
    if (req.body[field] !== undefined) {
      if (field === 'settings') {
        Object.assign(event.settings, req.body[field]);
      } else if (['startDate', 'endDate', 'registrationDeadline'].includes(field)) {
        event[field] = new Date(req.body[field]);
      } else {
        event[field] = req.body[field];
      }
    }
  });

  await event.save();
  await event.populate('organizer', 'firstName lastName username profilePicture');

  // Notify attendees of event update
  if (event.settings.sendReminders) {
    for (const attendee of event.attendees) {
      if (attendee.user.toString() !== req.user._id.toString()) {
        await Notification.createNotification({
          recipient: attendee.user,
          sender: req.user._id,
          type: 'event_update',
          title: 'Event Updated',
          message: `${event.title} has been updated`,
          icon: 'calendar',
          relatedEvent: event._id,
          actionUrl: `/events/${event._id}`,
          priority: 'normal'
        });
      }
    }
  }

  res.status(200).json({
    success: true,
    message: 'Event updated successfully',
    data: {
      event
    }
  });
}));

/**
 * @route   POST /api/events/:eventId/attend
 * @desc    Attend/unattend event or update attendance status
 * @access  Private
 */
router.post('/:eventId/attend', auth, [
  body('status').isIn(['going', 'maybe', 'not-going']).withMessage('Invalid attendance status')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const event = await Event.findById(req.params.eventId);
  
  if (!event || !event.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Event not found'
    });
  }

  if (!event.canUserJoin(req.user)) {
    return res.status(403).json({
      success: false,
      message: 'You cannot attend this event'
    });
  }

  const { status } = req.body;

  if (event.isUserAttending(req.user._id)) {
    // Update existing attendance
    if (status === 'not-going') {
      await event.removeAttendee(req.user._id);
    } else {
      await event.updateAttendanceStatus(req.user._id, status);
    }
  } else {
    // Add new attendee
    if (status !== 'not-going') {
      await event.addAttendee(req.user._id, status);
      
      // Add event to user's events if not already there
      if (!req.user.events.includes(event._id)) {
        req.user.events.push(event._id);
        await req.user.save();
      }
    }
  }

  res.status(200).json({
    success: true,
    message: `Attendance status updated to: ${status}`,
    data: {
      attendanceStatus: status,
      attendeeCount: event.attendeeCount
    }
  });
}));

/**
 * @route   POST /api/events/:eventId/comment
 * @desc    Add comment to event
 * @access  Private
 */
router.post('/:eventId/comment', auth, [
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

  const event = await Event.findById(req.params.eventId);
  
  if (!event || !event.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Event not found'
    });
  }

  if (!event.settings.allowComments) {
    return res.status(403).json({
      success: false,
      message: 'Comments are not allowed for this event'
    });
  }

  const { text } = req.body;

  event.comments.push({
    user: req.user._id,
    text: text.trim(),
    createdAt: new Date()
  });

  await event.save();
  await event.populate('comments.user', 'firstName lastName username profilePicture');

  const newComment = event.comments[event.comments.length - 1];

  res.status(201).json({
    success: true,
    message: 'Comment added successfully',
    data: {
      comment: newComment
    }
  });
}));

/**
 * @route   POST /api/events/:eventId/invite
 * @desc    Send invitations to users
 * @access  Private
 */
router.post('/:eventId/invite', auth, [
  body('userIds').isArray().withMessage('User IDs must be an array'),
  body('message').optional().isLength({ max: 500 })
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const event = await Event.findById(req.params.eventId);
  
  if (!event || !event.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Event not found'
    });
  }

  // Check if user can send invitations
  const canInvite = event.organizer.toString() === req.user._id.toString() ||
                   event.coOrganizers.includes(req.user._id) ||
                   (event.settings.allowGuestInvites && event.isUserAttending(req.user._id));

  if (!canInvite) {
    return res.status(403).json({
      success: false,
      message: 'You do not have permission to send invitations for this event'
    });
  }

  const { userIds, message } = req.body;

  let invitationsSent = 0;
  
  for (const userId of userIds) {
    // Check if user exists and is not already invited/attending
    const user = await User.findById(userId);
    if (!user || !user.isActive) continue;

    const alreadyInvited = event.invitations.some(inv => inv.user.toString() === userId);
    const alreadyAttending = event.attendees.some(att => att.user._id.toString() === userId);
    
    if (!alreadyInvited && !alreadyAttending) {
      event.invitations.push({
        user: userId,
        invitedBy: req.user._id,
        message: message || '',
        invitedAt: new Date(),
        status: 'pending'
      });

      // Send notification
      await Notification.createNotification({
        recipient: userId,
        sender: req.user._id,
        type: 'event_invitation',
        title: 'Event Invitation',
        message: `invited you to ${event.title}`,
        icon: 'calendar',
        relatedEvent: event._id,
        actionUrl: `/events/${event._id}`,
        priority: 'normal'
      });

      invitationsSent++;
    }
  }

  await event.save();

  res.status(200).json({
    success: true,
    message: `${invitationsSent} invitations sent successfully`,
    data: {
      invitationsSent
    }
  });
}));

/**
 * @route   DELETE /api/events/:eventId
 * @desc    Cancel/delete event
 * @access  Private
 */
router.delete('/:eventId', auth, asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.eventId);
  
  if (!event || !event.isActive) {
    return res.status(404).json({
      success: false,
      message: 'Event not found'
    });
  }

  // Check if user can delete this event
  if (event.organizer.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'You can only delete events you organize'
    });
  }

  // Cancel the event instead of hard delete
  event.status = 'cancelled';
  event.isActive = false;
  await event.save();

  // Notify all attendees
  for (const attendee of event.attendees) {
    if (attendee.user.toString() !== req.user._id.toString()) {
      await Notification.createNotification({
        recipient: attendee.user,
        sender: req.user._id,
        type: 'event_update',
        title: 'Event Cancelled',
        message: `${event.title} has been cancelled`,
        icon: 'x-circle',
        relatedEvent: event._id,
        priority: 'high'
      });
    }
  }

  res.status(200).json({
    success: true,
    message: 'Event cancelled successfully'
  });
}));

module.exports = router;
