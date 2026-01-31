import StaticPage from '../../models/staticPage.js';
import BlogPost from '../../models/blogPost.js';
import UserModel from '../../models/user.js';

export const getStaticPages = async (req, res) => {
  try {
    const pages = await StaticPage.find({})
      .populate('lastModifiedBy', 'name email')
      .sort({ updatedAt: -1 });

    res.status(200).json({
      status: true,
      message: 'Static pages retrieved successfully',
      data: pages
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error fetching static pages',
      error: error.message
    });
  }
};

export const getStaticPage = async (req, res) => {
  try {
    const { pageKey } = req.params;

    const page = await StaticPage.findOne({ pageKey })
      .populate('lastModifiedBy', 'name email');

    if (!page) {
      return res.status(404).json({
        status: false,
        message: 'Static page not found'
      });
    }

    res.status(200).json({
      status: true,
      message: 'Static page retrieved successfully',
      data: page
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error fetching static page',
      error: error.message
    });
  }
};

export const updateStaticPage = async (req, res) => {
  try {
    const { pageKey } = req.params;
    const {
      title,
      content,
      seoTitle,
      seoDescription,
      seoKeywords,
      isPublished = true
    } = req.body;

    const updateData = {
      title,
      content,
      seoTitle,
      seoDescription,
      seoKeywords: Array.isArray(seoKeywords) ? seoKeywords : [],
      isPublished,
      lastModifiedBy: req.user.id
    };

    const page = await StaticPage.findOneAndUpdate(
      { pageKey },
      updateData,
      {
        new: true,
        upsert: true,
        runValidators: true
      }
    ).populate('lastModifiedBy', 'name email');

    res.status(200).json({
      status: true,
      message: pageKey === page.pageKey ? 'Static page updated successfully' : 'Static page created successfully',
      data: page
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error updating static page',
      error: error.message
    });
  }
};

export const getStaticPageContent = async (req, res) => {
  try {
    const { pageKey } = req.params;

    const page = await StaticPage.findOne({
      pageKey,
      isPublished: true
    });

    if (!page) {
      return res.status(404).json({
        status: false,
        message: 'Page not found'
      });
    }

    res.status(200).json({
      status: true,
      message: 'Page content retrieved successfully',
      data: {
        pageKey: page.pageKey,
        title: page.title,
        content: page.content,
        seoTitle: page.seoTitle,
        seoDescription: page.seoDescription,
        seoKeywords: page.seoKeywords,
        lastUpdated: page.updatedAt
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error fetching page content',
      error: error.message
    });
  }
};

export const getBlogPosts = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      category,
      isPublished,
      search
    } = req.query;

    const filter = {};

    if (category) filter.category = category;
    if (isPublished !== undefined) filter.isPublished = isPublished === 'true';
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { content: { $regex: search, $options: 'i' } },
        { tags: { $in: [new RegExp(search, 'i')] } }
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const posts = await BlogPost.find(filter)
      .populate('author', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await BlogPost.countDocuments(filter);

    res.status(200).json({
      status: true,
      message: 'Blog posts retrieved successfully',
      data: posts,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error fetching blog posts',
      error: error.message
    });
  }
};

export const getBlogPost = async (req, res) => {
  try {
    const { postId } = req.params;

    const post = await BlogPost.findById(postId)
      .populate('author', 'name email');

    if (!post) {
      return res.status(404).json({
        status: false,
        message: 'Blog post not found'
      });
    }

    res.status(200).json({
      status: true,
      message: 'Blog post retrieved successfully',
      data: post
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error fetching blog post',
      error: error.message
    });
  }
};

export const createBlogPost = async (req, res) => {
  try {
    const {
      title,
      slug,
      excerpt,
      content,
      featuredImage,
      category,
      tags,
      seoTitle,
      seoDescription,
      seoKeywords,
      isPublished = false
    } = req.body;

    const post = new BlogPost({
      title,
      slug,
      excerpt,
      content,
      featuredImage,
      category,
      tags: Array.isArray(tags) ? tags : [],
      seoTitle,
      seoDescription,
      seoKeywords: Array.isArray(seoKeywords) ? seoKeywords : [],
      isPublished,
      author: req.user.id
    });

    await post.save();
    await post.populate('author', 'name email');

    res.status(201).json({
      status: true,
      message: 'Blog post created successfully',
      data: post
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({
        status: false,
        message: 'Blog post with this slug already exists'
      });
    }

    res.status(500).json({
      status: false,
      message: 'Error creating blog post',
      error: error.message
    });
  }
};

export const updateBlogPost = async (req, res) => {
  try {
    const { postId } = req.params;
    const updateData = req.body;

    delete updateData.createdAt;
    delete updateData.viewCount;
    delete updateData.likeCount;

    const post = await BlogPost.findByIdAndUpdate(
      postId,
      { ...updateData, updatedAt: new Date() },
      { new: true, runValidators: true }
    ).populate('author', 'name email');

    if (!post) {
      return res.status(404).json({
        status: false,
        message: 'Blog post not found'
      });
    }

    res.status(200).json({
      status: true,
      message: 'Blog post updated successfully',
      data: post
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({
        status: false,
        message: 'Blog post with this slug already exists'
      });
    }

    res.status(500).json({
      status: false,
      message: 'Error updating blog post',
      error: error.message
    });
  }
};

export const deleteBlogPost = async (req, res) => {
  try {
    const { postId } = req.params;

    const post = await BlogPost.findByIdAndDelete(postId);

    if (!post) {
      return res.status(404).json({
        status: false,
        message: 'Blog post not found'
      });
    }

    res.status(200).json({
      status: true,
      message: 'Blog post deleted successfully'
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error deleting blog post',
      error: error.message
    });
  }
};

export const getPublishedBlogPosts = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 12,
      category,
      tag,
      search
    } = req.query;

    const filter = { isPublished: true };

    if (category) filter.category = category;
    if (tag) filter.tags = { $in: [tag] };
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { excerpt: { $regex: search, $options: 'i' } },
        { content: { $regex: search, $options: 'i' } }
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const posts = await BlogPost.find(filter)
      .populate('author', 'name')
      .select('title slug excerpt featuredImage category tags publishedAt viewCount readingTime')
      .sort({ publishedAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await BlogPost.countDocuments(filter);

    res.status(200).json({
      status: true,
      message: 'Published blog posts retrieved successfully',
      data: posts,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error fetching blog posts',
      error: error.message
    });
  }
};

export const getPublishedBlogPost = async (req, res) => {
  try {
    const { slug } = req.params;

    const post = await BlogPost.findOne({
      slug,
      isPublished: true
    }).populate('author', 'name');

    if (!post) {
      return res.status(404).json({
        status: false,
        message: 'Blog post not found'
      });
    }

    await BlogPost.findByIdAndUpdate(post._id, { $inc: { viewCount: 1 } });

    res.status(200).json({
      status: true,
      message: 'Blog post retrieved successfully',
      data: {
        ...post.toObject(),
        readingTime: post.readingTime
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error fetching blog post',
      error: error.message
    });
  }
};

export const getBlogMetadata = async (req, res) => {
  try {
    const categories = await BlogPost.distinct('category', { isPublished: true });
    const tags = await BlogPost.distinct('tags', { isPublished: true });

    const categoryCounts = await BlogPost.aggregate([
      { $match: { isPublished: true } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);

    const tagCounts = await BlogPost.aggregate([
      { $match: { isPublished: true } },
      { $unwind: '$tags' },
      { $group: { _id: '$tags', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 20 }
    ]);

    res.status(200).json({
      status: true,
      message: 'Blog metadata retrieved successfully',
      data: {
        categories,
        tags,
        categoryCounts,
        tagCounts
      }
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: 'Error fetching blog metadata',
      error: error.message
    });
  }
};