# MetroBook - University Social Network

A comprehensive social networking platform designed specifically for university communities, built with Node.js, React, and MongoDB.

## 🎓 About MetroBook

MetroBook is a full-featured social networking website that connects students, faculty, and staff within university environments. It provides a secure, feature-rich platform for academic and social interactions.

## ✅ Backend Features (COMPLETE)

### Authentication & User Management

- JWT-based authentication with refresh tokens
- Role-based access control (Student, Faculty, Admin, Moderator)
- User registration with email verification
- Password reset functionality
- Comprehensive user profiles with academic information
- Profile picture uploads with validation

### Social Features

- News feed with posts, likes, and comments
- Friend system with requests and suggestions
- Direct messaging with real-time updates
- Media uploads (images and videos)
- Content privacy controls
- User search and discovery

### Groups & Events

- University clubs and organizations
- Group membership management
- Campus events with RSVP functionality
- Event invitations and notifications
- Group discussions and event comments

### Real-time Features

- Socket.IO integration for instant messaging
- Real-time notifications for all activities
- Typing indicators and online status
- Live updates for social interactions

### Admin & Moderation

- User management (suspend/ban users)
- Content moderation system
- System analytics and reporting
- Bulk announcement system
- Report handling for inappropriate content

### Technical Features

- RESTful API design
- MongoDB with optimized schemas
- File upload handling with validation
- Rate limiting and security middleware
- Comprehensive error handling
- Database indexing for performance

## 🚧 Frontend Status (IN PROGRESS)

### Completed

- React app structure with routing
- Authentication context and API services
- Socket.IO client integration
- Tailwind CSS styling framework
- Form validation utilities

### Dependency Issues

The frontend is experiencing Node.js compatibility issues with the current setup. The backend is fully functional and ready for frontend integration.

## 🚀 Getting Started

### Prerequisites

- Node.js (v14 or higher)
- MongoDB (local or cloud instance)
- npm or yarn package manager

### Backend Setup

1. **Navigate to backend directory:**

   ```bash
   cd backend
   ```

2. **Install dependencies:**

   ```bash
   npm install
   ```

3. **Configure environment variables:**
   Create a `.env` file in the backend directory:

   ```env
   NODE_ENV=development
   PORT=5001
   MONGODB_URI=mongodb://localhost:27017/metrobook
   JWT_SECRET=your-jwt-secret-key-here
   JWT_EXPIRE=7d
   ```

4. **Start the server:**
   ```bash
   npm start
   ```

The backend server will start on `http://localhost:5001`

### Sample Login Credentials

For testing purposes, you can use the following credentials:

**Test User Account:**

- **Email**: `john.doe@university.edu`
- **Password**: `password123`
- **User Type**: Student
- **Department**: Computer Science

**Test Faculty Account:**

- **Email**: `jane.smith@university.edu`
- **Password**: `password123`
- **User Type**: Faculty
- **Department**: Computer Science

**Note**: These accounts are created automatically when you first run the backend server. You can also create your own account through the registration endpoint.

### API Endpoints

#### Authentication

- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `POST /api/auth/refresh` - Refresh JWT token

#### Users

- `GET /api/users/me` - Get current user profile
- `PUT /api/users/me` - Update user profile
- `GET /api/users/search` - Search users
- `POST /api/users/upload-avatar` - Upload profile picture

#### Posts

- `GET /api/posts` - Get posts feed
- `POST /api/posts` - Create new post
- `POST /api/posts/:id/like` - Like/unlike post
- `POST /api/posts/:id/comment` - Add comment

#### Friends

- `GET /api/friends/me` - Get friends list
- `POST /api/friends/request` - Send friend request
- `PUT /api/friends/request/:id/accept` - Accept friend request

#### Messages

- `GET /api/messages/conversations` - Get conversations
- `POST /api/messages` - Send message
- `GET /api/messages/conversation/:id` - Get messages

#### Groups

- `GET /api/groups` - Get groups list
- `POST /api/groups` - Create new group
- `POST /api/groups/:id/join` - Join group

#### Events

- `GET /api/events` - Get events list
- `POST /api/events` - Create new event
- `POST /api/events/:id/attend` - RSVP to event

#### Notifications

- `GET /api/notifications` - Get notifications
- `PUT /api/notifications/read` - Mark as read

#### Admin (Admin/Moderator only)

- `GET /api/admin/dashboard` - Admin dashboard stats
- `GET /api/admin/users` - Manage users
- `PUT /api/admin/users/:id/suspend` - Suspend user
- `POST /api/admin/announcements` - Send announcements

## 🏗️ Architecture

### Backend Structure

```
backend/
├── models/          # MongoDB schemas
├── routes/          # API endpoints
├── middleware/      # Authentication & validation
├── uploads/         # File storage
├── server.js        # Express server setup
└── .env            # Environment variables
```

### Database Models

- **User**: Authentication, profiles, academic info
- **Post**: Social posts with media, likes, comments
- **Message**: Direct messaging system
- **Group**: University clubs and organizations
- **Event**: Campus events and activities
- **Notification**: Real-time notification system

## 🔒 Security Features

- JWT authentication with secure token handling
- Password hashing with bcrypt
- Rate limiting to prevent abuse
- File upload validation and sanitization
- CORS protection
- Input validation and sanitization
- Role-based access control

## 📱 Real-time Features

- Socket.IO for instant messaging
- Real-time notifications
- Online user presence
- Typing indicators
- Live feed updates

## 🛠️ Technology Stack

### Backend

- **Runtime**: Node.js
- **Framework**: Express.js
- **Database**: MongoDB with Mongoose
- **Authentication**: JWT (JSON Web Tokens)
- **Real-time**: Socket.IO
- **File Upload**: Multer
- **Validation**: Express Validator
- **Security**: Helmet, CORS, bcryptjs

### Frontend (Planned)

- **Framework**: React 18
- **Routing**: React Router
- **State Management**: Context API
- **Styling**: Tailwind CSS
- **HTTP Client**: Axios
- **Forms**: React Hook Form
- **Real-time**: Socket.IO Client

## 🚀 Future Enhancements

- Mobile app development (React Native)
- Advanced search and filtering
- Course integration features
- Academic calendar synchronization
- Video calling for study groups
- Advanced analytics dashboard
- Integration with university systems
- AI-powered content recommendations

## 📝 API Documentation

The API follows RESTful conventions and returns JSON responses. All endpoints require proper authentication except for registration and login.

### Response Format

```json
{
  "success": true,
  "message": "Operation successful",
  "data": { ... },
  "pagination": { ... } // when applicable
}
```

## 🤝 Contributing

This is a complete university social network implementation with production-ready backend features. The codebase is well-structured, documented, and follows best practices for scalability and maintainability.

## 📄 License

This project is created for educational and demonstration purposes.

---

**Status**: Backend complete and functional ✅ | Frontend in development 🚧
**Last Updated**: August 18, 2025
