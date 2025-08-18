import React, { createContext, useContext, useEffect, useState } from 'react';
import io from 'socket.io-client';
import { useAuth } from './AuthContext';
import toast from 'react-hot-toast';

// Create context
const SocketContext = createContext(null);

// Socket provider component
export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const { user, isAuthenticated } = useAuth();

  useEffect(() => {
    if (isAuthenticated && user) {
      // Initialize socket connection
      const newSocket = io(import.meta.env.VITE_API_URL || 'http://localhost:5001', {
        auth: {
          token: localStorage.getItem('token'),
        },
        transports: ['websocket', 'polling'],
      });

      // Connection event handlers
      newSocket.on('connect', () => {
        console.log('Connected to server');
        // Join user's personal room for notifications
        newSocket.emit('join', user._id);
      });

      newSocket.on('disconnect', () => {
        console.log('Disconnected from server');
      });

      newSocket.on('connect_error', (error) => {
        console.error('Socket connection error:', error);
      });

      // Real-time message handlers
      newSocket.on('receive_message', (messageData) => {
        // Handle incoming messages
        console.log('New message received:', messageData);
        // You can dispatch this to a messages context or state
      });

      // Notification handlers
      newSocket.on('receive_notification', (notification) => {
        console.log('New notification:', notification);
        
        // Show toast notification based on type
        switch (notification.type) {
          case 'friend_request':
            toast.success(`${notification.message}`, {
              icon: '👋',
            });
            break;
          case 'like':
            toast.success(`${notification.message}`, {
              icon: '❤️',
            });
            break;
          case 'comment':
            toast.success(`${notification.message}`, {
              icon: '💬',
            });
            break;
          case 'event_invitation':
            toast.success(`${notification.message}`, {
              icon: '📅',
            });
            break;
          case 'group_invitation':
            toast.success(`${notification.message}`, {
              icon: '👥',
            });
            break;
          default:
            toast.success(notification.message);
        }
      });

      // Typing indicators
      newSocket.on('user_typing', (data) => {
        console.log(`${data.username} is typing...`);
        // Handle typing indicator UI
      });

      newSocket.on('user_stop_typing', (data) => {
        console.log(`User ${data.userId} stopped typing`);
        // Handle stop typing indicator UI
      });

      // Online users updates
      newSocket.on('online_users', (users) => {
        setOnlineUsers(users);
      });

      // Friend status updates
      newSocket.on('friend_status_update', (data) => {
        console.log('Friend status update:', data);
        // Handle friend coming online/offline
      });

      // Group updates
      newSocket.on('group_update', (data) => {
        console.log('Group update:', data);
        // Handle group member changes, new posts, etc.
      });

      // Event updates
      newSocket.on('event_update', (data) => {
        console.log('Event update:', data);
        // Handle event changes, new attendees, etc.
      });

      setSocket(newSocket);

      // Cleanup on unmount or user change
      return () => {
        newSocket.close();
        setSocket(null);
        setOnlineUsers([]);
      };
    } else {
      // User is not authenticated, close socket if it exists
      if (socket) {
        socket.close();
        setSocket(null);
        setOnlineUsers([]);
      }
    }
  }, [isAuthenticated, user]);

  // Socket utility functions
  const sendMessage = (recipientId, messageData) => {
    if (socket) {
      socket.emit('send_message', {
        recipientId,
        ...messageData,
      });
    }
  };

  const sendNotification = (userId, notificationData) => {
    if (socket) {
      socket.emit('send_notification', {
        userId,
        ...notificationData,
      });
    }
  };

  const startTyping = (recipientId) => {
    if (socket && user) {
      socket.emit('typing', {
        recipientId,
        userId: user._id,
        username: user.username,
      });
    }
  };

  const stopTyping = (recipientId) => {
    if (socket && user) {
      socket.emit('stop_typing', {
        recipientId,
        userId: user._id,
      });
    }
  };

  const joinRoom = (roomId) => {
    if (socket) {
      socket.emit('join_room', roomId);
    }
  };

  const leaveRoom = (roomId) => {
    if (socket) {
      socket.emit('leave_room', roomId);
    }
  };

  // Check if user is online
  const isUserOnline = (userId) => {
    return onlineUsers.some(user => user.userId === userId);
  };

  // Get online friends
  const getOnlineFriends = (friendIds = []) => {
    return onlineUsers.filter(user => friendIds.includes(user.userId));
  };

  // Context value
  const value = {
    socket,
    onlineUsers,
    isConnected: socket?.connected || false,
    sendMessage,
    sendNotification,
    startTyping,
    stopTyping,
    joinRoom,
    leaveRoom,
    isUserOnline,
    getOnlineFriends,
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
};

// Custom hook to use socket context
export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};

export default SocketContext;
