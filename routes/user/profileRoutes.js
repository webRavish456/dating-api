import express from "express";
import multer from 'multer';
import {
  getProfile,
  getPublicProfile,
  getMe,
  updateProfile,
  addProfileImages,
  removeProfileImage,
  addPictures,
  removePicture,
} from "../../controllers/user/profileController.js";
import authMiddleware from "../../middleware/auth.js";

const router = express.Router();

const uploadProfileImage = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  }
});

const uploadPictures = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 10,
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  }
});

const parseFormDataFields = (req, res, next) => {
  if (!req.body || typeof req.body !== "object") {
    return next();
  }

  const parseValue = (value) => {
    if (Array.isArray(value)) {
      return value.map((item) => parseValue(item));
    }

    if (typeof value !== "string") {
      return value;
    }

    const trimmed = value.trim();

    if (trimmed === "") {
      return "";
    }

    if (trimmed === "null") {
      return null;
    }

    if (trimmed === "true") {
      return true;
    }

    if (trimmed === "false") {
      return false;
    }

    const firstChar = trimmed.charAt(0);
    const lastChar = trimmed.charAt(trimmed.length - 1);
    const looksLikeJSON =
      (firstChar === "{" && lastChar === "}") ||
      (firstChar === "[" && lastChar === "]");

    if (looksLikeJSON) {
      try {
        return JSON.parse(trimmed);
      } catch (error) {
      }
    }

    return trimmed;
  };

  const parsedBody = {};
  for (const [key, value] of Object.entries(req.body)) {
    parsedBody[key] = parseValue(value);
  }

  req.body = parsedBody;
  next();
};

const extractAuthToken = (req, res, next) => {
  const authHeader = req.headers['authorization'] || req.headers['Authorization'];
  if (authHeader?.startsWith('Bearer ')) {
    req.extractedToken = authHeader.replace('Bearer ', '');
  }
  next();
};

router.get("/me", authMiddleware, getMe);
router.get("/profile/:id", authMiddleware, getPublicProfile);
router.get("/profile", authMiddleware, getProfile);
router.post(
  "/profile",
  extractAuthToken,
  uploadProfileImage.single('image'),
  parseFormDataFields,
  authMiddleware,
  updateProfile
);

router.post("/profile/image",
  extractAuthToken,
  uploadProfileImage.single('image'),
  authMiddleware,
  addProfileImages
);

router.post("/profile/image/remove", authMiddleware, removeProfileImage);

router.post("/pictures",
  extractAuthToken,
  uploadPictures.array('image', 10),
  authMiddleware,
  addPictures
);

router.post("/pictures/remove", authMiddleware, removePicture);

export default router;
