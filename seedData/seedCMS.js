import mongoose from 'mongoose';
import StaticPage from '../models/staticPage.js';
import BlogPost from '../models/blogPost.js';
import UserModel from '../models/user.js';

export const seedCMSData = async () => {
  try {
    console.log('Seeding CMS data...');

    const adminUser = await UserModel.findOne({ role: 'admin' });
    if (!adminUser) {
      console.log('No admin user found. Please create an admin user first.');
      return;
    }

    const staticPages = [
      {
        pageKey: 'about',
        title: 'About Us',
        content: `
          <h1>Welcome to Our Dating App</h1>
          <p>We are dedicated to helping people find meaningful connections in today's fast-paced world.</p>

          <h2>Our Mission</h2>
          <p>To create a safe, inclusive, and enjoyable dating experience for everyone.</p>

          <h2>Our Values</h2>
          <ul>
            <li><strong>Safety First:</strong> User safety and privacy are our top priorities</li>
            <li><strong>Inclusivity:</strong> We welcome people from all backgrounds and orientations</li>
            <li><strong>Authenticity:</strong> Be yourself and find genuine connections</li>
            <li><strong>Respect:</strong> Treat others with kindness and respect</li>
          </ul>

          <h2>Our Story</h2>
          <p>Founded in 2024, our platform has helped thousands of people find love and meaningful relationships.</p>
        `,
        seoTitle: 'About Us - Find Your Perfect Match',
        seoDescription: 'Learn about our mission to create meaningful connections through safe and authentic dating experiences.',
        seoKeywords: ['dating app', 'about us', 'mission', 'values', 'story'],
        lastModifiedBy: adminUser._id
      },
      {
        pageKey: 'privacy',
        title: 'Privacy Policy',
        content: `
          <h1>Privacy Policy</h1>
          <p>Last updated: December 2024</p>

          <h2>Information We Collect</h2>
          <p>We collect information you provide directly to us, such as when you create an account, use our services, or contact us for support.</p>

          <h2>How We Use Your Information</h2>
          <ul>
            <li>To provide and maintain our service</li>
            <li>To communicate with you about our services</li>
            <li>To improve our platform and develop new features</li>
            <li>To ensure safety and security</li>
          </ul>

          <h2>Information Sharing</h2>
          <p>We do not sell, trade, or otherwise transfer your personal information to third parties without your consent, except as described in this policy.</p>

          <h2>Data Security</h2>
          <p>We implement appropriate security measures to protect your personal information against unauthorized access, alteration, disclosure, or destruction.</p>

          <h2>Contact Us</h2>
          <p>If you have any questions about this Privacy Policy, please contact us at privacy@datingapp.com</p>
        `,
        seoTitle: 'Privacy Policy - Your Data Security Matters',
        seoDescription: 'Read our privacy policy to understand how we protect and handle your personal information.',
        seoKeywords: ['privacy policy', 'data protection', 'security', 'personal information'],
        lastModifiedBy: adminUser._id
      },
      {
        pageKey: 'terms',
        title: 'Terms of Service',
        content: `
          <h1>Terms of Service</h1>
          <p>Last updated: December 2024</p>

          <h2>Acceptance of Terms</h2>
          <p>By accessing and using our dating platform, you accept and agree to be bound by the terms and provision of this agreement.</p>

          <h2>User Accounts</h2>
          <p>You are responsible for maintaining the confidentiality of your account and password. You agree to accept responsibility for all activities that occur under your account.</p>

          <h2>Acceptable Use</h2>
          <ul>
            <li>Be respectful and kind to other users</li>
            <li>Do not share false or misleading information</li>
            <li>Do not harass, intimidate, or threaten others</li>
            <li>Respect intellectual property rights</li>
            <li>Follow all applicable laws and regulations</li>
          </ul>

          <h2>Content Guidelines</h2>
          <p>You retain ownership of content you post. By posting content, you grant us a license to use, display, and distribute it on our platform.</p>

          <h2>Termination</h2>
          <p>We reserve the right to terminate or suspend your account at our discretion, with or without cause.</p>

          <h2>Disclaimer</h2>
          <p>Our service is provided "as is" without warranties of any kind. We do not guarantee matches or successful relationships.</p>
        `,
        seoTitle: 'Terms of Service - Platform Usage Guidelines',
        seoDescription: 'Read our terms of service to understand the rules and guidelines for using our dating platform.',
        seoKeywords: ['terms of service', 'user agreement', 'platform rules', 'guidelines'],
        lastModifiedBy: adminUser._id
      }
    ];

    for (const pageData of staticPages) {
      await StaticPage.findOneAndUpdate(
        { pageKey: pageData.pageKey },
        pageData,
        { upsert: true, new: true }
      );
    }

    const blogPosts = [
      {
        title: 'Welcome to Our Dating Platform',
        slug: 'welcome-to-our-dating-platform',
        excerpt: 'Discover how our platform helps you find meaningful connections in a safe and enjoyable environment.',
        content: `
          <h1>Welcome to Our Dating Platform</h1>
          <p>We're excited to have you join our community of people looking for genuine connections.</p>

          <h2>What Makes Us Different</h2>
          <p>Unlike other dating apps, we focus on quality over quantity. Our platform is designed to help you find meaningful relationships, not just casual encounters.</p>

          <h2>Safety First</h2>
          <p>Your safety and privacy are our top priorities. We use advanced verification systems and moderation tools to ensure a positive experience for everyone.</p>

          <h2>Getting Started</h2>
          <ol>
            <li>Create your profile with authentic information</li>
            <li>Complete your profile verification</li>
            <li>Set your preferences and start matching</li>
            <li>Engage in meaningful conversations</li>
          </ol>

          <p>Happy dating!</p>
        `,
        category: 'announcements',
        tags: ['welcome', 'getting started', 'platform'],
        seoTitle: 'Welcome to Our Dating Platform',
        seoDescription: 'Join our community and discover how we help you find meaningful connections.',
        seoKeywords: ['dating platform', 'welcome', 'getting started'],
        isPublished: true,
        author: adminUser._id
      },
      {
        title: 'Dating Safety Tips for Online Dating',
        slug: 'dating-safety-tips-online',
        excerpt: 'Essential safety tips to help you stay safe while dating online and meet people in real life.',
        content: `
          <h1>Dating Safety Tips for Online Dating</h1>
          <p>While online dating can be exciting, it's important to prioritize your safety. Here are some essential tips:</p>

          <h2>Before Meeting Someone</h2>
          <ul>
            <li>Take your time getting to know someone before meeting in person</li>
            <li>Verify their identity through video calls or shared connections</li>
            <li>Trust your instincts - if something feels off, move on</li>
            <li>Share your plans with a friend or family member</li>
          </ul>

          <h2>During the First Meeting</h2>
          <ul>
            <li>Choose a public place for your first meeting</li>
            <li>Drive yourself or use your own transportation</li>
            <li>Let someone know your plans and check in with them</li>
            <li>Keep personal information private until you feel comfortable</li>
          </ul>

          <h2>General Safety Guidelines</h2>
          <ul>
            <li>Never share financial information or send money</li>
            <li>Report suspicious behavior to our support team</li>
            <li>Use our in-app reporting features for inappropriate content</li>
            <li>Take screenshots of concerning conversations</li>
          </ul>

          <p>Remember, a genuine connection will respect your boundaries and safety concerns.</p>
        `,
        category: 'tips',
        tags: ['safety', 'tips', 'online dating', 'first meeting'],
        seoTitle: 'Dating Safety Tips for Online Dating',
        seoDescription: 'Learn essential safety tips for staying safe while dating online and meeting people in real life.',
        seoKeywords: ['dating safety', 'online dating tips', 'safety guidelines'],
        isPublished: true,
        author: adminUser._id
      }
    ];

    for (const postData of blogPosts) {
      await BlogPost.findOneAndUpdate(
        { slug: postData.slug },
        postData,
        { upsert: true, new: true }
      );
    }

    console.log('CMS data seeded successfully!');
    console.log(`Created ${staticPages.length} static pages`);
    console.log(`Created ${blogPosts.length} blog posts`);

  } catch (error) {
    console.error('Error seeding CMS data:', error);
  }
};