const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Create uploads directory if it doesn't exist
const createUploadDir = (dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
};

// Storage configuration for different file types
const createStorage = (uploadPath) => {
  return multer.diskStorage({
    destination: (req, file, cb) => {
      const fullPath = path.join(__dirname, '..', 'uploads', uploadPath);
      createUploadDir(fullPath);
      cb(null, fullPath);
    },
    filename: (req, file, cb) => {
      // Generate unique filename with timestamp and random string
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
      const fileExtension = path.extname(file.originalname);
      const fileName = file.fieldname + '-' + uniqueSuffix + fileExtension;
      cb(null, fileName);
    }
  });
};

// File filter function
const createFileFilter = (allowedTypes, maxSize = 10 * 1024 * 1024) => {
  return (req, file, cb) => {
    // Check file type
    const fileExtension = path.extname(file.originalname).toLowerCase();
    const mimeType = file.mimetype.toLowerCase();
    
    const isValidExtension = allowedTypes.extensions.includes(fileExtension);
    const isValidMimeType = allowedTypes.mimeTypes.some(mime => 
      mimeType.startsWith(mime) || mimeType === mime
    );

    if (isValidExtension && isValidMimeType) {
      cb(null, true);
    } else {
      cb(new Error(`Invalid file type. Allowed types: ${allowedTypes.extensions.join(', ')}`), false);
    }
  };
};

// Predefined file type configurations
const fileTypes = {
  images: {
    extensions: ['.jpg', '.jpeg', '.png', '.gif', '.webp'],
    mimeTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
  },
  videos: {
    extensions: ['.mp4', '.avi', '.mov', '.wmv', '.webm'],
    mimeTypes: ['video/mp4', 'video/avi', 'video/quicktime', 'video/x-ms-wmv', 'video/webm']
  },
  documents: {
    extensions: ['.pdf', '.doc', '.docx', '.txt', '.rtf'],
    mimeTypes: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
      'application/rtf'
    ]
  },
  audio: {
    extensions: ['.mp3', '.wav', '.ogg', '.m4a'],
    mimeTypes: ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4']
  }
};

// Profile picture upload configuration
const profilePictureUpload = multer({
  storage: createStorage('profiles'),
  fileFilter: createFileFilter(fileTypes.images),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit for profile pictures
    files: 1
  }
});

// Cover photo upload configuration
const coverPhotoUpload = multer({
  storage: createStorage('covers'),
  fileFilter: createFileFilter(fileTypes.images),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit for cover photos
    files: 1
  }
});

// Post media upload configuration
const postMediaUpload = multer({
  storage: createStorage('posts'),
  fileFilter: (req, file, cb) => {
    const isImage = fileTypes.images.extensions.includes(path.extname(file.originalname).toLowerCase());
    const isVideo = fileTypes.videos.extensions.includes(path.extname(file.originalname).toLowerCase());
    
    if (isImage || isVideo) {
      cb(null, true);
    } else {
      cb(new Error('Only images and videos are allowed for posts'), false);
    }
  },
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit for post media
    files: 10 // Maximum 10 files per post
  }
});

// Message attachment upload configuration
const messageAttachmentUpload = multer({
  storage: createStorage('messages'),
  fileFilter: (req, file, cb) => {
    const fileExtension = path.extname(file.originalname).toLowerCase();
    const allowedTypes = [
      ...fileTypes.images.extensions,
      ...fileTypes.videos.extensions,
      ...fileTypes.documents.extensions,
      ...fileTypes.audio.extensions
    ];
    
    if (allowedTypes.includes(fileExtension)) {
      cb(null, true);
    } else {
      cb(new Error('File type not supported for messages'), false);
    }
  },
  limits: {
    fileSize: 25 * 1024 * 1024, // 25MB limit for message attachments
    files: 5 // Maximum 5 files per message
  }
});

// Group avatar upload configuration
const groupAvatarUpload = multer({
  storage: createStorage('groups/avatars'),
  fileFilter: createFileFilter(fileTypes.images),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
    files: 1
  }
});

// Event cover image upload configuration
const eventCoverUpload = multer({
  storage: createStorage('events'),
  fileFilter: createFileFilter(fileTypes.images),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
    files: 1
  }
});

// General file upload configuration
const generalFileUpload = multer({
  storage: createStorage('general'),
  fileFilter: (req, file, cb) => {
    // Allow most common file types
    const allowedTypes = [
      ...fileTypes.images.extensions,
      ...fileTypes.videos.extensions,
      ...fileTypes.documents.extensions,
      ...fileTypes.audio.extensions
    ];
    
    const fileExtension = path.extname(file.originalname).toLowerCase();
    if (allowedTypes.includes(fileExtension)) {
      cb(null, true);
    } else {
      cb(new Error('File type not allowed'), false);
    }
  },
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB limit for general uploads
    files: 20
  }
});

// Middleware to handle upload errors
const handleUploadErrors = (error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    let message;
    
    switch (error.code) {
      case 'LIMIT_FILE_SIZE':
        message = 'File too large. Please check size limits.';
        break;
      case 'LIMIT_FILE_COUNT':
        message = 'Too many files uploaded.';
        break;
      case 'LIMIT_UNEXPECTED_FILE':
        message = 'Unexpected file field.';
        break;
      case 'LIMIT_PART_COUNT':
        message = 'Too many parts in multipart form.';
        break;
      case 'LIMIT_FIELD_KEY':
        message = 'Field name too long.';
        break;
      case 'LIMIT_FIELD_VALUE':
        message = 'Field value too long.';
        break;
      case 'LIMIT_FIELD_COUNT':
        message = 'Too many fields in form.';
        break;
      default:
        message = 'File upload error occurred.';
    }
    
    return res.status(400).json({
      success: false,
      error: {
        message,
        code: error.code
      }
    });
  }
  
  if (error.message.includes('Invalid file type') || 
      error.message.includes('not allowed') || 
      error.message.includes('not supported')) {
    return res.status(400).json({
      success: false,
      error: {
        message: error.message
      }
    });
  }
  
  next(error);
};

// Utility function to delete uploaded file
const deleteFile = (filePath) => {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return true;
    }
  } catch (error) {
    console.error('Error deleting file:', error);
  }
  return false;
};

// Utility function to clean up files after failed request
const cleanupFiles = (files) => {
  if (!files) return;
  
  const filesToDelete = Array.isArray(files) ? files : Object.values(files).flat();
  
  filesToDelete.forEach(file => {
    if (file && file.path) {
      deleteFile(file.path);
    }
  });
};

// Middleware to add file URLs to request
const addFileUrls = (req, res, next) => {
  if (req.files) {
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    
    // Handle array of files
    if (Array.isArray(req.files)) {
      req.fileUrls = req.files.map(file => ({
        ...file,
        url: `${baseUrl}/uploads/${file.filename}`,
        size: file.size,
        mimetype: file.mimetype
      }));
    } 
    // Handle object with field names
    else {
      req.fileUrls = {};
      for (const fieldName in req.files) {
        req.fileUrls[fieldName] = req.files[fieldName].map(file => ({
          ...file,
          url: `${baseUrl}/uploads/${file.filename}`,
          size: file.size,
          mimetype: file.mimetype
        }));
      }
    }
  }
  
  // Handle single file
  if (req.file) {
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    req.fileUrl = {
      ...req.file,
      url: `${baseUrl}/uploads/${req.file.filename}`,
      size: req.file.size,
      mimetype: req.file.mimetype
    };
  }
  
  next();
};

module.exports = {
  profilePictureUpload,
  coverPhotoUpload,
  postMediaUpload,
  messageAttachmentUpload,
  groupAvatarUpload,
  eventCoverUpload,
  generalFileUpload,
  handleUploadErrors,
  deleteFile,
  cleanupFiles,
  addFileUrls,
  fileTypes
};
