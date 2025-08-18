import React, { useState } from 'react';
import Layout from '../components/Layout/Layout';
import { 
  UserPlusIcon, 
  UserMinusIcon, 
  ChatBubbleLeftRightIcon,
  MagnifyingGlassIcon 
} from '@heroicons/react/24/outline';

const Friends = ({ user }) => {
  const [activeTab, setActiveTab] = useState('friends');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Mock data - in real app, this would come from API
  const mockFriends = [
    {
      _id: '1',
      firstName: 'Jane',
      lastName: 'Smith',
      username: 'janesmith',
      userType: 'student',
      department: 'Biology',
      profilePicture: '',
      isOnline: true
    },
    {
      _id: '2',
      firstName: 'Mike',
      lastName: 'Johnson',
      username: 'mikej',
      userType: 'faculty',
      department: 'Computer Science',
      profilePicture: '',
      isOnline: false
    }
  ];

  const mockRequests = [
    {
      _id: '3',
      firstName: 'Alex',
      lastName: 'Wilson',
      username: 'alexw',
      userType: 'student',
      department: 'Engineering',
      profilePicture: '',
      mutualFriends: 5
    }
  ];

  const mockSuggestions = [
    {
      _id: '4',
      firstName: 'Sarah',
      lastName: 'Davis',
      username: 'sarahd',
      userType: 'student',
      department: 'Psychology',
      profilePicture: '',
      mutualFriends: 3
    },
    {
      _id: '5',
      firstName: 'Dr. Brown',
      lastName: '',
      username: 'drbrown',
      userType: 'faculty',
      department: 'Chemistry',
      profilePicture: '',
      mutualFriends: 0
    }
  ];

  const FriendCard = ({ friend, type = 'friend' }) => (
    <div className="bg-white rounded-lg shadow p-4">
      <div className="flex items-center space-x-3">
        <div className="relative">
          {friend.profilePicture ? (
            <img
              className="h-12 w-12 rounded-full object-cover"
              src={friend.profilePicture}
              alt={friend.firstName}
            />
          ) : (
            <div className="h-12 w-12 rounded-full bg-gray-300 flex items-center justify-center">
              <span className="text-sm font-medium text-gray-700">
                {friend.firstName.charAt(0)}{friend.lastName?.charAt(0) || ''}
              </span>
            </div>
          )}
          {type === 'friend' && friend.isOnline && (
            <div className="absolute bottom-0 right-0 h-3 w-3 bg-green-500 border-2 border-white rounded-full"></div>
          )}
        </div>
        
        <div className="flex-1">
          <h3 className="font-semibold text-gray-900">
            {friend.firstName} {friend.lastName}
          </h3>
          <p className="text-sm text-gray-600">@{friend.username}</p>
          <p className="text-xs text-gray-500 capitalize">
            {friend.userType} • {friend.department}
          </p>
          {type === 'suggestion' && friend.mutualFriends > 0 && (
            <p className="text-xs text-blue-600">
              {friend.mutualFriends} mutual friends
            </p>
          )}
        </div>
        
        <div className="flex space-x-2">
          {type === 'friend' && (
            <>
              <button className="p-2 text-blue-600 hover:bg-blue-50 rounded-full">
                <ChatBubbleLeftRightIcon className="h-5 w-5" />
              </button>
              <button className="p-2 text-red-600 hover:bg-red-50 rounded-full">
                <UserMinusIcon className="h-5 w-5" />
              </button>
            </>
          )}
          {type === 'request' && (
            <>
              <button className="px-3 py-1 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700">
                Accept
              </button>
              <button className="px-3 py-1 bg-gray-300 text-gray-700 text-sm rounded-lg hover:bg-gray-400">
                Decline
              </button>
            </>
          )}
          {type === 'suggestion' && (
            <button className="px-3 py-1 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 flex items-center space-x-1">
              <UserPlusIcon className="h-4 w-4" />
              <span>Add</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  const tabs = [
    { id: 'friends', label: `Friends (${mockFriends.length})`, count: mockFriends.length },
    { id: 'requests', label: `Requests (${mockRequests.length})`, count: mockRequests.length },
    { id: 'suggestions', label: 'Suggestions', count: mockSuggestions.length }
  ];

  return (
    <Layout user={user}>
      <div className="max-w-4xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Friends</h1>
          
          {/* Search Bar */}
          <div className="relative mb-6">
            <MagnifyingGlassIcon className="h-5 w-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search friends..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
          
          {/* Tabs */}
          <div className="border-b border-gray-200">
            <div className="flex space-x-8">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-2 px-1 border-b-2 font-medium text-sm ${
                    activeTab === tab.id
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="space-y-4">
          {activeTab === 'friends' && (
            <div className="grid gap-4">
              {mockFriends.length > 0 ? (
                mockFriends.map((friend) => (
                  <FriendCard key={friend._id} friend={friend} type="friend" />
                ))
              ) : (
                <div className="text-center py-12">
                  <UserPlusIcon className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No friends yet</h3>
                  <p className="text-gray-600">Start connecting with your classmates!</p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'requests' && (
            <div className="grid gap-4">
              {mockRequests.length > 0 ? (
                mockRequests.map((request) => (
                  <FriendCard key={request._id} friend={request} type="request" />
                ))
              ) : (
                <div className="text-center py-12">
                  <div className="h-12 w-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <UserPlusIcon className="h-6 w-6 text-gray-400" />
                  </div>
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No friend requests</h3>
                  <p className="text-gray-600">You're all caught up!</p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'suggestions' && (
            <div className="grid gap-4">
              {mockSuggestions.length > 0 ? (
                mockSuggestions.map((suggestion) => (
                  <FriendCard key={suggestion._id} friend={suggestion} type="suggestion" />
                ))
              ) : (
                <div className="text-center py-12">
                  <div className="h-12 w-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <UserPlusIcon className="h-6 w-6 text-gray-400" />
                  </div>
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No suggestions</h3>
                  <p className="text-gray-600">Check back later for new suggestions!</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default Friends;
