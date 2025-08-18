import React, { useState } from 'react';
import { 
  HeartIcon, 
  ChatBubbleOvalLeftIcon, 
  ShareIcon,
  EllipsisHorizontalIcon,
  PhotoIcon,
  FaceSmileIcon
} from '@heroicons/react/24/outline';
import { HeartIcon as HeartIconSolid } from '@heroicons/react/24/solid';
import { formatDistanceToNow } from 'date-fns';

const NewsFeed = ({ user }) => {
  const [postContent, setPostContent] = useState('');
  const [posts, setPosts] = useState([
    {
      _id: '1',
      author: {
        _id: '2',
        firstName: 'Jane',
        lastName: 'Smith',
        username: 'janesmith',
        profilePicture: '',
        userType: 'student'
      },
      content: 'Just finished my Computer Science project! Really excited about the results 🎉',
      createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
      likes: 12,
      comments: 3,
      isLiked: false
    },
    {
      _id: '2',
      author: {
        _id: '3',
        firstName: 'Mike',
        lastName: 'Johnson',
        username: 'mikej',
        profilePicture: '',
        userType: 'faculty'
      },
      content: 'Reminder: Assignment due tomorrow! Make sure to submit on time. Good luck everyone! 📚',
      createdAt: new Date(Date.now() - 4 * 60 * 60 * 1000), // 4 hours ago
      likes: 8,
      comments: 1,
      isLiked: true
    }
  ]);

  const handleCreatePost = async (e) => {
    e.preventDefault();
    if (!postContent.trim()) return;

    // In a real app, this would make an API call
    const newPost = {
      _id: Date.now().toString(),
      author: {
        _id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        username: user.username,
        profilePicture: user.profilePicture,
        userType: user.userType
      },
      content: postContent,
      createdAt: new Date(),
      likes: 0,
      comments: 0,
      isLiked: false
    };

    setPosts([newPost, ...posts]);
    setPostContent('');
  };

  const handleLike = (postId) => {
    setPosts(posts.map(post => 
      post._id === postId 
        ? { 
            ...post, 
            isLiked: !post.isLiked,
            likes: post.isLiked ? post.likes - 1 : post.likes + 1
          }
        : post
    ));
  };

  const getUserTypeColor = (userType) => {
    switch (userType) {
      case 'faculty': return 'text-purple-600 bg-purple-100';
      case 'staff': return 'text-green-600 bg-green-100';
      case 'alumni': return 'text-yellow-600 bg-yellow-100';
      default: return 'text-blue-600 bg-blue-100';
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      {/* Create Post */}
      <div className="bg-white rounded-lg shadow mb-6">
        <div className="p-4">
          <div className="flex space-x-3">
            <div className="flex-shrink-0">
              {user?.profilePicture ? (
                <img
                  className="h-10 w-10 rounded-full object-cover"
                  src={user.profilePicture}
                  alt={user.firstName}
                />
              ) : (
                <div className="h-10 w-10 rounded-full bg-gray-300 flex items-center justify-center">
                  <span className="text-sm font-medium text-gray-700">
                    {user?.firstName?.charAt(0)}{user?.lastName?.charAt(0)}
                  </span>
                </div>
              )}
            </div>
            <div className="flex-1">
              <form onSubmit={handleCreatePost}>
                <textarea
                  value={postContent}
                  onChange={(e) => setPostContent(e.target.value)}
                  placeholder={`What's on your mind, ${user?.firstName}?`}
                  className="w-full p-3 border border-gray-300 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  rows="3"
                />
                <div className="flex justify-between items-center mt-3">
                  <div className="flex space-x-2">
                    <button
                      type="button"
                      className="flex items-center space-x-1 px-3 py-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-colors"
                    >
                      <PhotoIcon className="h-5 w-5" />
                      <span className="text-sm">Photo</span>
                    </button>
                    <button
                      type="button"
                      className="flex items-center space-x-1 px-3 py-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-colors"
                    >
                      <FaceSmileIcon className="h-5 w-5" />
                      <span className="text-sm">Feeling</span>
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={!postContent.trim()}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Post
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* Posts Feed */}
      <div className="space-y-6">
        {posts.map((post) => (
          <div key={post._id} className="bg-white rounded-lg shadow">
            {/* Post Header */}
            <div className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="flex-shrink-0">
                    {post.author.profilePicture ? (
                      <img
                        className="h-10 w-10 rounded-full object-cover"
                        src={post.author.profilePicture}
                        alt={post.author.firstName}
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-full bg-gray-300 flex items-center justify-center">
                        <span className="text-sm font-medium text-gray-700">
                          {post.author.firstName.charAt(0)}{post.author.lastName.charAt(0)}
                        </span>
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="flex items-center space-x-2">
                      <p className="font-semibold text-gray-900">
                        {post.author.firstName} {post.author.lastName}
                      </p>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getUserTypeColor(post.author.userType)}`}>
                        {post.author.userType}
                      </span>
                    </div>
                    <p className="text-sm text-gray-500">
                      @{post.author.username} • {formatDistanceToNow(post.createdAt, { addSuffix: true })}
                    </p>
                  </div>
                </div>
                <button className="p-2 hover:bg-gray-100 rounded-full">
                  <EllipsisHorizontalIcon className="h-5 w-5 text-gray-400" />
                </button>
              </div>

              {/* Post Content */}
              <div className="mt-4">
                <p className="text-gray-800 whitespace-pre-wrap">{post.content}</p>
              </div>

              {/* Post Actions */}
              <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-100">
                <div className="flex items-center space-x-6">
                  <button
                    onClick={() => handleLike(post._id)}
                    className={`flex items-center space-x-2 px-3 py-2 rounded-lg transition-colors ${
                      post.isLiked 
                        ? 'text-red-600 bg-red-50 hover:bg-red-100' 
                        : 'text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    {post.isLiked ? (
                      <HeartIconSolid className="h-5 w-5" />
                    ) : (
                      <HeartIcon className="h-5 w-5" />
                    )}
                    <span className="text-sm font-medium">{post.likes}</span>
                  </button>
                  <button className="flex items-center space-x-2 px-3 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">
                    <ChatBubbleOvalLeftIcon className="h-5 w-5" />
                    <span className="text-sm font-medium">{post.comments}</span>
                  </button>
                  <button className="flex items-center space-x-2 px-3 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">
                    <ShareIcon className="h-5 w-5" />
                    <span className="text-sm font-medium">Share</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Loading state for infinite scroll (future feature) */}
      <div className="text-center py-8">
        <p className="text-gray-500">That's all for now! Check back later for more updates.</p>
      </div>
    </div>
  );
};

export default NewsFeed;
