import React from 'react';
import { getUserInitials, generateAvatarColor } from '../../utils/helpers';

/**
 * Avatar component for displaying user profile pictures or initials
 * @param {object} user - User object with firstName, lastName, profilePicture
 * @param {string} size - Size variant ('xs', 'sm', 'md', 'lg', 'xl', '2xl')
 * @param {boolean} online - Whether to show online indicator
 * @param {string} className - Additional CSS classes
 * @param {function} onClick - Click handler
 */
const Avatar = ({ 
  user, 
  size = 'md', 
  online = false, 
  className = '',
  onClick 
}) => {
  const sizeClasses = {
    xs: 'h-6 w-6 text-xs',
    sm: 'h-8 w-8 text-sm',
    md: 'h-10 w-10 text-base',
    lg: 'h-12 w-12 text-lg',
    xl: 'h-16 w-16 text-xl',
    '2xl': 'h-20 w-20 text-2xl',
  };

  const onlineSizeClasses = {
    xs: 'h-1.5 w-1.5',
    sm: 'h-2 w-2',
    md: 'h-2.5 w-2.5',
    lg: 'h-3 w-3',
    xl: 'h-4 w-4',
    '2xl': 'h-5 w-5',
  };

  const baseClasses = `
    relative inline-flex items-center justify-center
    rounded-full border-2 border-white shadow-sm
    ${sizeClasses[size]} ${className}
  `;

  const clickableClasses = onClick ? 'cursor-pointer hover:opacity-80 transition-opacity' : '';

  // Generate background color for initials
  const backgroundColor = generateAvatarColor(user?.username || user?.email || '');

  const handleClick = (e) => {
    if (onClick) {
      e.stopPropagation();
      onClick(user);
    }
  };

  return (
    <div 
      className={`${baseClasses} ${clickableClasses}`}
      onClick={handleClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
    >
      {user?.profilePicture ? (
        <img
          src={user.profilePicture}
          alt={`${user.firstName || 'User'} ${user.lastName || ''}`}
          className="h-full w-full rounded-full object-cover"
          onError={(e) => {
            // Fallback to initials if image fails to load
            e.target.style.display = 'none';
            e.target.nextSibling.style.display = 'flex';
          }}
        />
      ) : null}
      
      {/* Fallback initials */}
      <div
        className={`
          ${user?.profilePicture ? 'hidden' : 'flex'}
          h-full w-full items-center justify-center
          rounded-full text-white font-medium
        `}
        style={{ backgroundColor }}
      >
        {getUserInitials(user?.firstName, user?.lastName)}
      </div>

      {/* Online indicator */}
      {online && (
        <span
          className={`
            absolute bottom-0 right-0 block rounded-full
            ring-2 ring-white bg-green-400
            ${onlineSizeClasses[size]}
          `}
        />
      )}
    </div>
  );
};

/**
 * Avatar group component for displaying multiple avatars
 * @param {array} users - Array of user objects
 * @param {number} max - Maximum number of avatars to show
 * @param {string} size - Size variant
 * @param {function} onExtraClick - Click handler for "+N more" avatar
 */
export const AvatarGroup = ({ 
  users = [], 
  max = 3, 
  size = 'sm',
  onExtraClick 
}) => {
  const displayUsers = users.slice(0, max);
  const extraCount = users.length - max;

  return (
    <div className="flex -space-x-2">
      {displayUsers.map((user, index) => (
        <Avatar
          key={user._id || index}
          user={user}
          size={size}
          className="ring-2 ring-white"
        />
      ))}
      
      {extraCount > 0 && (
        <div
          className={`
            ${sizeClasses[size]} 
            flex items-center justify-center
            rounded-full bg-gray-500 text-white font-medium
            ring-2 ring-white cursor-pointer hover:bg-gray-600
            transition-colors duration-200
          `}
          onClick={onExtraClick}
        >
          <span className="text-xs">+{extraCount}</span>
        </div>
      )}
    </div>
  );
};

// Size classes for AvatarGroup
const sizeClasses = {
  xs: 'h-6 w-6 text-xs',
  sm: 'h-8 w-8 text-sm',
  md: 'h-10 w-10 text-base',
  lg: 'h-12 w-12 text-lg',
  xl: 'h-16 w-16 text-xl',
  '2xl': 'h-20 w-20 text-2xl',
};

export default Avatar;
