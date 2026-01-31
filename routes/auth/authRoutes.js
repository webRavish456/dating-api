import express from 'express';

import { staffLogin, staffLogout, createStaff } from '../../controllers/auth/admin/adminAuthController.js';
import { UserLogout } from '../../controllers/auth/user/userAuthController.js';
import { unifiedAuth } from '../../controllers/auth/unifiedAuthController.js';
import { emailAuth } from '../../controllers/auth/emailAuthController.js';
import { adminOnly } from '../../middleware/roleAuth.js';
import authMiddleware from '../../middleware/auth.js';

const authRouter = express.Router();

authRouter.post('/admin/login', staffLogin);
authRouter.post('/admin/register', createStaff);
authRouter.post('/admin/logout', staffLogout);
authRouter.post('/admin/staff/create', adminOnly, createStaff);
authRouter.post('/admin/create', adminOnly, createStaff);

authRouter.post('/user', unifiedAuth);
authRouter.post('/user/email', emailAuth);

authRouter.post('/user/logout', authMiddleware, UserLogout);

export default authRouter;
