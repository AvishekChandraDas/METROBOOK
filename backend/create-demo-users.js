const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const User = require('./models/User');
require('dotenv').config();

const createDemoUsers = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/metrobook');
    console.log('Connected to MongoDB');
    
    // Check if users already exist
    const existingUser = await User.findOne({ email: 'john.doe@university.edu' });
    if (existingUser) {
      console.log('Demo users already exist');
      process.exit(0);
    }

    const hashedPassword = await bcrypt.hash('password123', 10);
    const adminPassword = await bcrypt.hash('admin123', 10);

    const users = [
      {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john.doe@university.edu',
        username: 'johndoe',
        password: hashedPassword,
        userType: 'student',
        studentId: 'ST123456',
        university: 'Metro University',
        department: 'Computer Science',
        yearOfStudy: 3,
        fieldOfStudy: 'Computer Science',
        role: 'user'
      },
      {
        firstName: 'Admin',
        lastName: 'User',
        email: 'admin@university.edu',
        username: 'admin',
        password: adminPassword,
        userType: 'staff',
        studentId: 'AD123456',
        university: 'Metro University',
        department: 'Administration',
        yearOfStudy: 1,
        fieldOfStudy: 'Administration',
        role: 'admin'
      },
      {
        firstName: 'Jane',
        lastName: 'Smith',
        email: 'jane.smith@university.edu',
        username: 'janesmith',
        password: hashedPassword,
        userType: 'student',
        studentId: 'ST789012',
        university: 'Metro University',
        department: 'Biology',
        yearOfStudy: 2,
        fieldOfStudy: 'Biology',
        role: 'user'
      }
    ];

    await User.insertMany(users);
    console.log('Demo users created successfully!');
    console.log('\n=== Demo Login Credentials ===');
    console.log('Student: john.doe@university.edu / password123');
    console.log('Student: jane.smith@university.edu / password123');
    console.log('Admin: admin@university.edu / admin123');
    console.log('\nYou can now test the login functionality!');
    
  } catch (error) {
    console.error('Error creating demo users:', error);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
};

createDemoUsers();
