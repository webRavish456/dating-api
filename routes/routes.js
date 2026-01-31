import express from 'express';

export const router = express.Router();

router.get('/health', (req, res) => {
  res.status(200).json({
    status: true,
    message: 'API is running',
    timestamp: new Date().toISOString()
  });
});

router.get('/info', (req, res) => {
  res.status(200).json({
    status: true,
    message: 'Dating App API',
    version: '1.0.0',
    endpoints: {
      auth: '/api/auth',
      admin: '/api/admin',
      user: '/api/user',
      chat: '/api/chat',
      plans: '/api/plan'
    },
    documentation: 'See ALL_ROUTES.md for complete API documentation'
  });
});

import {
  getStaticPageContent,
  getPublishedBlogPosts,
  getPublishedBlogPost,
  getBlogMetadata
} from '../controllers/adminController/cmsController.js';

router.get('/pages/:pageKey', getStaticPageContent);
router.get('/blog', getPublishedBlogPosts);
router.get('/blog/:slug', getPublishedBlogPost);
router.get('/blog-meta', getBlogMetadata);
