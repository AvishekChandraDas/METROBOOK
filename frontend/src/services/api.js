import axios from 'axios';

// Create axios instance with base configuration
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5001/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle common errors
api.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// API endpoints
export const authAPI = {
  login: (credentials) => api.post('/auth/login', credentials),
  register: (userData) => api.post('/auth/register', userData),
  logout: () => api.post('/auth/logout'),
  refreshToken: () => api.post('/auth/refresh'),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (token, password) => api.post('/auth/reset-password', { token, password }),
  verifyEmail: (token) => api.post('/auth/verify-email', { token }),
};

export const userAPI = {
  getProfile: (userId) => api.get(`/users/${userId || 'me'}`),
  updateProfile: (userData) => api.put('/users/me', userData),
  uploadProfilePicture: (file) => {
    const formData = new FormData();
    formData.append('profilePicture', file);
    return api.post('/users/upload-avatar', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  searchUsers: (query, filters = {}) => api.get('/users/search', { params: { query, ...filters } }),
  getUserStats: (userId) => api.get(`/users/${userId}/stats`),
  updatePrivacySettings: (settings) => api.put('/users/privacy', settings),
};

export const postsAPI = {
  getPosts: (params = {}) => api.get('/posts', { params }),
  getPost: (postId) => api.get(`/posts/${postId}`),
  createPost: (postData) => {
    const formData = new FormData();
    Object.keys(postData).forEach(key => {
      if (key === 'media' && postData[key]) {
        Array.from(postData[key]).forEach(file => {
          formData.append('media', file);
        });
      } else if (key === 'tags' && Array.isArray(postData[key])) {
        formData.append(key, JSON.stringify(postData[key]));
      } else {
        formData.append(key, postData[key]);
      }
    });
    return api.post('/posts', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  updatePost: (postId, postData) => api.put(`/posts/${postId}`, postData),
  deletePost: (postId) => api.delete(`/posts/${postId}`),
  likePost: (postId) => api.post(`/posts/${postId}/like`),
  addComment: (postId, comment) => api.post(`/posts/${postId}/comment`, { content: comment }),
  deleteComment: (postId, commentId) => api.delete(`/posts/${postId}/comment/${commentId}`),
  reportPost: (postId, reason) => api.post(`/posts/${postId}/report`, { reason }),
};

export const friendsAPI = {
  getFriends: (userId) => api.get(`/friends/${userId || 'me'}`),
  getFriendRequests: () => api.get('/friends/requests'),
  sendFriendRequest: (userId) => api.post('/friends/request', { userId }),
  acceptFriendRequest: (requestId) => api.put(`/friends/request/${requestId}/accept`),
  rejectFriendRequest: (requestId) => api.put(`/friends/request/${requestId}/reject`),
  removeFriend: (friendId) => api.delete(`/friends/${friendId}`),
  getSuggestions: () => api.get('/friends/suggestions'),
};

export const messagesAPI = {
  getConversations: () => api.get('/messages/conversations'),
  getMessages: (conversationId, page = 1) => 
    api.get(`/messages/conversation/${conversationId}`, { params: { page } }),
  sendMessage: (recipientId, content, attachments) => {
    const formData = new FormData();
    formData.append('content', content);
    formData.append('recipientId', recipientId);
    if (attachments) {
      Array.from(attachments).forEach(file => {
        formData.append('attachments', file);
      });
    }
    return api.post('/messages', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  markAsRead: (conversationId) => api.put(`/messages/conversation/${conversationId}/read`),
  deleteMessage: (messageId) => api.delete(`/messages/${messageId}`),
};

export const groupsAPI = {
  getGroups: (params = {}) => api.get('/groups', { params }),
  getGroup: (groupId) => api.get(`/groups/${groupId}`),
  createGroup: (groupData) => {
    const formData = new FormData();
    Object.keys(groupData).forEach(key => {
      if (key === 'avatar' && groupData[key]) {
        formData.append('avatar', groupData[key]);
      } else {
        formData.append(key, groupData[key]);
      }
    });
    return api.post('/groups', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  updateGroup: (groupId, groupData) => api.put(`/groups/${groupId}`, groupData),
  joinGroup: (groupId) => api.post(`/groups/${groupId}/join`),
  leaveGroup: (groupId) => api.post(`/groups/${groupId}/leave`),
  getMembers: (groupId) => api.get(`/groups/${groupId}/members`),
  updateMember: (groupId, memberId, role) => 
    api.put(`/groups/${groupId}/members/${memberId}`, { role }),
  deleteGroup: (groupId) => api.delete(`/groups/${groupId}`),
};

export const eventsAPI = {
  getEvents: (params = {}) => api.get('/events', { params }),
  getEvent: (eventId) => api.get(`/events/${eventId}`),
  createEvent: (eventData) => {
    const formData = new FormData();
    Object.keys(eventData).forEach(key => {
      if (key === 'coverImage' && eventData[key]) {
        formData.append('coverImage', eventData[key]);
      } else if (typeof eventData[key] === 'object') {
        formData.append(key, JSON.stringify(eventData[key]));
      } else {
        formData.append(key, eventData[key]);
      }
    });
    return api.post('/events', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  updateEvent: (eventId, eventData) => api.put(`/events/${eventId}`, eventData),
  attendEvent: (eventId, status) => api.post(`/events/${eventId}/attend`, { status }),
  addComment: (eventId, comment) => api.post(`/events/${eventId}/comment`, { text: comment }),
  inviteUsers: (eventId, userIds, message) => 
    api.post(`/events/${eventId}/invite`, { userIds, message }),
  deleteEvent: (eventId) => api.delete(`/events/${eventId}`),
  getMyEvents: (type = 'all') => api.get('/events/my-events', { params: { type } }),
};

export const notificationsAPI = {
  getNotifications: (params = {}) => api.get('/notifications', { params }),
  markAsRead: (notificationIds) => api.put('/notifications/read', { notificationIds }),
  markAllAsRead: () => api.put('/notifications/read-all'),
  deleteNotification: (notificationId) => api.delete(`/notifications/${notificationId}`),
  updatePreferences: (preferences) => api.put('/notifications/preferences', preferences),
};

export const adminAPI = {
  getDashboard: () => api.get('/admin/dashboard'),
  getUsers: (params = {}) => api.get('/admin/users', { params }),
  suspendUser: (userId, reason, duration) => 
    api.put(`/admin/users/${userId}/suspend`, { reason, duration }),
  banUser: (userId, reason, permanent = true) => 
    api.put(`/admin/users/${userId}/ban`, { reason, permanent }),
  getPosts: (params = {}) => api.get('/admin/posts', { params }),
  moderatePost: (postId, action, reason) => 
    api.put(`/admin/posts/${postId}/moderate`, { action, reason }),
  getReports: (params = {}) => api.get('/admin/reports', { params }),
  sendAnnouncement: (announcement) => api.post('/admin/announcements', announcement),
  getSystemLogs: (params = {}) => api.get('/admin/system-logs', { params }),
};

export default api;
