import { format, formatDistance, formatRelative, isToday, isYesterday, isThisWeek } from 'date-fns';

/**
 * Format date for display in posts, messages, etc.
 * @param {Date|string} date - The date to format
 * @param {string} type - The type of formatting ('relative', 'short', 'long')
 * @returns {string} - Formatted date string
 */
export const formatDate = (date, type = 'relative') => {
  if (!date) return '';
  
  const dateObj = new Date(date);
  const now = new Date();

  switch (type) {
    case 'relative':
      if (isToday(dateObj)) {
        return format(dateObj, 'HH:mm');
      } else if (isYesterday(dateObj)) {
        return 'Yesterday';
      } else if (isThisWeek(dateObj)) {
        return format(dateObj, 'EEEE');
      } else {
        return format(dateObj, 'MMM dd');
      }
    
    case 'short':
      return format(dateObj, 'MMM dd, yyyy');
    
    case 'long':
      return format(dateObj, 'MMMM dd, yyyy HH:mm');
    
    case 'time':
      return format(dateObj, 'HH:mm');
    
    case 'distance':
      return formatDistance(dateObj, now, { addSuffix: true });
    
    case 'chat':
      if (isToday(dateObj)) {
        return format(dateObj, 'HH:mm');
      } else if (isYesterday(dateObj)) {
        return 'Yesterday';
      } else {
        return format(dateObj, 'MMM dd');
      }
    
    default:
      return formatRelative(dateObj, now);
  }
};

/**
 * Format file size to human readable format
 * @param {number} bytes - File size in bytes
 * @returns {string} - Formatted file size
 */
export const formatFileSize = (bytes) => {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

/**
 * Validate email format
 * @param {string} email - Email to validate
 * @returns {boolean} - Whether email is valid
 */
export const validateEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

/**
 * Validate password strength
 * @param {string} password - Password to validate
 * @returns {object} - Validation result with score and feedback
 */
export const validatePassword = (password) => {
  const minLength = 8;
  const hasUpperCase = /[A-Z]/.test(password);
  const hasLowerCase = /[a-z]/.test(password);
  const hasNumbers = /\d/.test(password);
  const hasNonalphas = /\W/.test(password);

  let score = 0;
  const feedback = [];

  if (password.length >= minLength) {
    score += 1;
  } else {
    feedback.push(`Password must be at least ${minLength} characters`);
  }

  if (hasUpperCase) {
    score += 1;
  } else {
    feedback.push('Password must contain at least one uppercase letter');
  }

  if (hasLowerCase) {
    score += 1;
  } else {
    feedback.push('Password must contain at least one lowercase letter');
  }

  if (hasNumbers) {
    score += 1;
  } else {
    feedback.push('Password must contain at least one number');
  }

  if (hasNonalphas) {
    score += 1;
  } else {
    feedback.push('Password must contain at least one special character');
  }

  const strength = score < 2 ? 'weak' : score < 4 ? 'medium' : 'strong';

  return {
    score,
    strength,
    isValid: score >= 3,
    feedback
  };
};

/**
 * Generate user initials from name
 * @param {string} firstName - First name
 * @param {string} lastName - Last name
 * @returns {string} - User initials
 */
export const getUserInitials = (firstName = '', lastName = '') => {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
};

/**
 * Get user display name
 * @param {object} user - User object
 * @returns {string} - Display name
 */
export const getUserDisplayName = (user) => {
  if (!user) return 'Unknown User';
  return `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username || 'Unknown User';
};

/**
 * Truncate text to specified length
 * @param {string} text - Text to truncate
 * @param {number} maxLength - Maximum length
 * @returns {string} - Truncated text
 */
export const truncateText = (text = '', maxLength = 100) => {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
};

/**
 * Generate random color for user avatars
 * @param {string} seed - Seed for consistent color generation
 * @returns {string} - CSS color value
 */
export const generateAvatarColor = (seed = '') => {
  const colors = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
    '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9'
  ];
  
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  
  return colors[Math.abs(hash) % colors.length];
};

/**
 * Debounce function to limit API calls
 * @param {function} func - Function to debounce
 * @param {number} wait - Wait time in milliseconds
 * @returns {function} - Debounced function
 */
export const debounce = (func, wait) => {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
};

/**
 * Check if file is an image
 * @param {File} file - File to check
 * @returns {boolean} - Whether file is an image
 */
export const isImageFile = (file) => {
  return file.type.startsWith('image/');
};

/**
 * Check if file is a video
 * @param {File} file - File to check
 * @returns {boolean} - Whether file is a video
 */
export const isVideoFile = (file) => {
  return file.type.startsWith('video/');
};

/**
 * Get file extension from filename
 * @param {string} filename - File name
 * @returns {string} - File extension
 */
export const getFileExtension = (filename = '') => {
  return filename.split('.').pop().toLowerCase();
};

/**
 * Copy text to clipboard
 * @param {string} text - Text to copy
 * @returns {Promise<boolean>} - Whether copy was successful
 */
export const copyToClipboard = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    console.error('Failed to copy text: ', err);
    return false;
  }
};

/**
 * Format notification message based on type
 * @param {object} notification - Notification object
 * @returns {string} - Formatted message
 */
export const formatNotificationMessage = (notification) => {
  const { type, sender, metadata } = notification;
  const senderName = getUserDisplayName(sender);

  switch (type) {
    case 'like':
      return `${senderName} liked your post`;
    case 'comment':
      return `${senderName} commented on your post`;
    case 'friend_request':
      return `${senderName} sent you a friend request`;
    case 'friend_accept':
      return `${senderName} accepted your friend request`;
    case 'message':
      return `${senderName} sent you a message`;
    case 'group_invitation':
      return `${senderName} invited you to join ${metadata?.groupName}`;
    case 'event_invitation':
      return `${senderName} invited you to ${metadata?.eventTitle}`;
    case 'mention':
      return `${senderName} mentioned you in a post`;
    default:
      return notification.message || 'You have a new notification';
  }
};

/**
 * Get privacy level display text
 * @param {string} level - Privacy level
 * @returns {string} - Display text
 */
export const getPrivacyLevelText = (level) => {
  switch (level) {
    case 'public':
      return 'Everyone can see';
    case 'friends':
      return 'Friends only';
    case 'private':
      return 'Only me';
    default:
      return 'Unknown';
  }
};

/**
 * Calculate reading time for text
 * @param {string} text - Text content
 * @param {number} wordsPerMinute - Average reading speed
 * @returns {number} - Reading time in minutes
 */
export const calculateReadingTime = (text = '', wordsPerMinute = 200) => {
  const wordCount = text.split(/\s+/).length;
  const readingTime = Math.ceil(wordCount / wordsPerMinute);
  return readingTime < 1 ? 1 : readingTime;
};

/**
 * Generate URL-friendly slug from text
 * @param {string} text - Text to convert
 * @returns {string} - URL slug
 */
export const generateSlug = (text = '') => {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim('-');
};

/**
 * Check if user has permission
 * @param {object} user - User object
 * @param {string} permission - Permission to check
 * @returns {boolean} - Whether user has permission
 */
export const hasPermission = (user, permission) => {
  if (!user) return false;
  
  const adminPermissions = ['all'];
  const moderatorPermissions = ['moderate_posts', 'manage_groups', 'manage_events'];
  
  if (user.role === 'admin') {
    return adminPermissions.includes('all');
  }
  
  if (user.role === 'moderator') {
    return moderatorPermissions.includes(permission);
  }
  
  return false;
};
