import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import Layout from '../components/Layout/Layout';
import NewsFeed from '../components/Feed/NewsFeed';

const Dashboard = () => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchUserData = async () => {
      const token = localStorage.getItem('token');
      if (!token) {
        navigate('/login');
        return;
      }

      try {
        const response = await fetch('/api/auth/me', {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });

        const result = await response.json();
        console.log('API Response:', result); // Debug log

        if (result.success) {
          setUser(result.data.user);
        } else {
          console.log('API Error:', result); // Debug log
          localStorage.removeItem('token');
          navigate('/login');
        }
      } catch (error) {
        console.error('Error fetching user data:', error);
        localStorage.removeItem('token');
        navigate('/login');
      } finally {
        setLoading(false);
      }
    };

    fetchUserData();
  }, [navigate]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    toast.success('Logged out successfully');
    navigate('/login');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <Layout user={user}>
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Left Sidebar - User Info */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-lg shadow p-6 mb-6">
            <div className="text-center">
              {user?.profilePicture ? (
                <img
                  className="h-20 w-20 rounded-full object-cover mx-auto mb-4"
                  src={user.profilePicture}
                  alt={user.firstName}
                />
              ) : (
                <div className="h-20 w-20 rounded-full bg-gray-300 flex items-center justify-center mx-auto mb-4">
                  <span className="text-xl font-medium text-gray-700">
                    {user?.firstName?.charAt(0)}{user?.lastName?.charAt(0)}
                  </span>
                </div>
              )}
              <h2 className="text-lg font-semibold text-gray-900">
                {user?.firstName} {user?.lastName}
              </h2>
              <p className="text-sm text-gray-600 capitalize">{user?.userType}</p>
              <p className="text-xs text-gray-500 mt-1">{user?.department}</p>
            </div>
            
            <div className="mt-6 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Friends</span>
                <span className="font-medium">{user?.friendCount || 0}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Groups</span>
                <span className="font-medium">{user?.groups?.length || 0}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Events</span>
                <span className="font-medium">{user?.events?.length || 0}</span>
              </div>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="font-medium text-gray-900 mb-4">Quick Stats</h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Profile Views</span>
                <span className="text-sm font-medium text-gray-900">127</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Posts This Week</span>
                <span className="text-sm font-medium text-gray-900">3</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Study Groups</span>
                <span className="text-sm font-medium text-gray-900">2</span>
              </div>
            </div>
          </div>
        </div>

        {/* Main Content - News Feed */}
        <div className="lg:col-span-2">
          <NewsFeed user={user} />
        </div>

        {/* Right Sidebar - Suggestions & Activities */}
        <div className="lg:col-span-1">
          {/* Friend Suggestions */}
          <div className="bg-white rounded-lg shadow p-6 mb-6">
            <h3 className="font-medium text-gray-900 mb-4">People You May Know</h3>
            <div className="space-y-3">
              {[
                { name: 'Alex Wilson', type: 'student', mutualFriends: 5 },
                { name: 'Sarah Davis', type: 'student', mutualFriends: 3 },
                { name: 'Dr. Brown', type: 'faculty', mutualFriends: 0 }
              ].map((person, index) => (
                <div key={index} className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <div className="h-8 w-8 rounded-full bg-gray-300 flex items-center justify-center">
                      <span className="text-xs font-medium text-gray-700">
                        {person.name.split(' ').map(n => n[0]).join('')}
                      </span>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900">{person.name}</p>
                      <p className="text-xs text-gray-500">
                        {person.mutualFriends > 0 ? `${person.mutualFriends} mutual friends` : person.type}
                      </p>
                    </div>
                  </div>
                  <button className="text-xs px-3 py-1 bg-blue-600 text-white rounded-full hover:bg-blue-700">
                    Add
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Upcoming Events */}
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="font-medium text-gray-900 mb-4">Upcoming Events</h3>
            <div className="space-y-3">
              <div className="border-l-4 border-blue-500 pl-3">
                <p className="text-sm font-medium text-gray-900">Study Group Meeting</p>
                <p className="text-xs text-gray-500">Today at 3:00 PM</p>
              </div>
              <div className="border-l-4 border-green-500 pl-3">
                <p className="text-sm font-medium text-gray-900">Career Fair</p>
                <p className="text-xs text-gray-500">Tomorrow at 10:00 AM</p>
              </div>
              <div className="border-l-4 border-purple-500 pl-3">
                <p className="text-sm font-medium text-gray-900">Campus Concert</p>
                <p className="text-xs text-gray-500">Friday at 7:00 PM</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default Dashboard;
