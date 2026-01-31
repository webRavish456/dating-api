import mongoose from 'mongoose';
import Plans from '../models/Plans/plansDetails.js';
import Coupon from '../models/coupon.js';
import FlaggedChat from '../models/flaggedChat.js';
import Conversation from '../models/conversation.js';
import User from '../models/user.js';
import SupportTicket from '../models/supportTicket.js';
import TicketReply from '../models/ticketReply.js';

const seedPlans = async () => {
  try {
    console.log('Seeding subscription plans...');

    await Plans.deleteMany({});
    console.log('Cleared existing plans');

    const plans = [
      {
        name: 'Free',
        description: 'Basic plan with limited features',
        price: 0,
        duration: 30,
        features: [
          'Create profile',
          'Browse profiles',
          'Send 5 likes per day',
          'Basic matching'
        ],
        isActive: true,
        maxLikes: 5,
        maxMatches: 10,
        priority: 1
      },
      {
        name: 'Premium',
        description: 'Enhanced plan with more features',
        price: 9.99,
        duration: 30,
        features: [
          'All Free features',
          'Unlimited likes',
          'See who liked you',
          'Advanced filters',
          'Priority matching',
          'Read receipts'
        ],
        isActive: true,
        maxLikes: -1,
        maxMatches: -1,
        priority: 2
      },
      {
        name: 'Gold',
        description: 'Premium plan with all features',
        price: 19.99,
        duration: 30,
        features: [
          'All Premium features',
          'Boost profile visibility',
          'Super likes',
          'Rewind last action',
          'Hide ads',
          'Premium support'
        ],
        isActive: true,
        maxLikes: -1,
        maxMatches: -1,
        priority: 3
      }
    ];

    await Plans.insertMany(plans);
    console.log(`Created ${plans.length} subscription plans`);

  } catch (error) {
    console.error('Error seeding plans:', error);
    throw error;
  }
};

const seedCoupons = async () => {
  try {
    console.log('Seeding coupons...');

    await Coupon.deleteMany({});
    console.log('Cleared existing coupons');

    const coupons = [
      {
        code: 'WELCOME10',
        description: '10% off for new users',
        discountType: 'percentage',
        discountValue: 10,
        maxDiscount: 5,
        minPurchase: 0,
        usageLimit: 1000,
        usedCount: 0,
        isActive: true,
        expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        applicablePlans: ['Premium', 'Gold']
      },
      {
        code: 'SAVE20',
        description: '$20 off on Gold plan',
        discountType: 'fixed',
        discountValue: 20,
        maxDiscount: 20,
        minPurchase: 50,
        usageLimit: 500,
        usedCount: 0,
        isActive: true,
        expiryDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
        applicablePlans: ['Gold']
      },
      {
        code: 'FLASH50',
        description: '50% off limited time offer',
        discountType: 'percentage',
        discountValue: 50,
        maxDiscount: 10,
        minPurchase: 0,
        usageLimit: 100,
        usedCount: 0,
        isActive: true,
        expiryDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        applicablePlans: ['Premium', 'Gold']
      }
    ];

    await Coupon.insertMany(coupons);
    console.log(`Created ${coupons.length} coupons`);

  } catch (error) {
    console.error('Error seeding coupons:', error);
    throw error;
  }
};

const seedFlaggedChats = async () => {
  try {
    console.log('Seeding flagged chat reports...');

    await FlaggedChat.deleteMany({});
    console.log('Cleared existing flagged chats');

    const users = await User.find({}).limit(5);
    const conversations = await Conversation.find({}).limit(3);

    if (users.length < 2 || conversations.length < 1) {
      console.log('Not enough users or conversations to seed flagged chats');
      return;
    }

    const flaggedChats = [
      {
        conversation: conversations[0]?._id,
        reportedBy: users[0]?._id,
        reportedUser: users[1]?._id,
        reason: 'harassment',
        description: 'User sent inappropriate messages and made unwanted advances',
        status: 'pending',
        severity: 'high'
      },
      {
        conversation: conversations[0]?._id,
        reportedBy: users[1]?._id,
        reportedUser: users[0]?._id,
        reason: 'spam',
        description: 'User is sending repetitive messages and promotional content',
        status: 'investigating',
        severity: 'medium',
        adminNotes: 'Under investigation - checking message patterns'
      },
      {
        conversation: conversations[1]?._id,
        reportedBy: users[2]?._id,
        reportedUser: users[3]?._id,
        reason: 'inappropriate_content',
        description: 'Shared inappropriate images and content',
        status: 'resolved',
        severity: 'high',
        adminNotes: 'Conversation reviewed and deleted. User warned.',
        resolvedBy: users[0]?._id,
        resolvedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        actionTaken: 'conversation_deleted'
      }
    ];

    await FlaggedChat.insertMany(flaggedChats);
    console.log(`Created ${flaggedChats.length} flagged chat reports`);

  } catch (error) {
    console.error('Error seeding flagged chats:', error);
    throw error;
  }
};

const seedSupportTickets = async () => {
  try {
    console.log('Seeding support tickets...');

    await SupportTicket.deleteMany({});
    await TicketReply.deleteMany({});
    console.log('Cleared existing support tickets and replies');

    const users = await User.find({ role: 'user' }).limit(3);
    const admin = await User.findOne({ role: 'admin' });

    if (users.length < 2 || !admin) {
      console.log('Not enough users to seed support tickets');
      return;
    }

    const tickets = [
      {
        title: 'App crashes when opening chat',
        description: 'The app keeps crashing whenever I try to open a chat conversation. This happens on both iOS and Android devices.',
        category: 'technical',
        priority: 'high',
        status: 'in_progress',
        submittedBy: users[0]._id,
        assignedTo: admin._id,
        tags: ['crash', 'chat', 'mobile']
      },
      {
        title: 'Billing issue with premium subscription',
        description: 'I was charged twice for my premium subscription this month. Please refund the duplicate charge.',
        category: 'billing',
        priority: 'medium',
        status: 'waiting_for_user',
        submittedBy: users[1]._id,
        assignedTo: admin._id,
        tags: ['billing', 'refund', 'subscription']
      },
      {
        title: 'Feature request: Dark mode',
        description: 'It would be great to have a dark mode option in the app. Many users prefer it for better battery life and eye comfort.',
        category: 'feature_request',
        priority: 'low',
        status: 'open',
        submittedBy: users[2]._id,
        tags: ['feature', 'ui', 'dark-mode']
      },
      {
        title: 'Account verification taking too long',
        description: 'I submitted my ID for verification 5 days ago but still haven\'t received approval. Can you check the status?',
        category: 'account',
        priority: 'medium',
        status: 'resolved',
        submittedBy: users[0]._id,
        assignedTo: admin._id,
        resolution: 'Account verified successfully. User can now access premium features.',
        resolvedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        resolvedBy: admin._id,
        satisfactionRating: 5,
        feedback: 'Thank you for the quick resolution!',
        tags: ['verification', 'account', 'id-check']
      }
    ];

    const createdTickets = await SupportTicket.insertMany(tickets);
    console.log(`Created ${createdTickets.length} support tickets`);

    const replies = [
      {
        ticket: createdTickets[0]._id,
        author: admin._id,
        authorType: 'admin',
        message: 'Thank you for reporting this issue. We\'re investigating the chat crash problem. Could you please provide more details about your device and app version?',
        isInternal: false
      },
      {
        ticket: createdTickets[0]._id,
        author: users[0]._id,
        authorType: 'user',
        message: 'I\'m using iPhone 12 with iOS 15.2. App version is 2.1.3. The crash happens immediately when I tap on any chat.',
        isInternal: false
      },
      {
        ticket: createdTickets[1]._id,
        author: admin._id,
        authorType: 'admin',
        message: 'I can see the duplicate charge in your account. I\'ve initiated a refund for the extra amount. It should appear in your account within 3-5 business days.',
        isInternal: false
      },
      {
        ticket: createdTickets[1]._id,
        author: users[1]._id,
        authorType: 'user',
        message: 'Thank you for the quick response. I appreciate your help with this billing issue.',
        isInternal: false
      },
      {
        ticket: createdTickets[2]._id,
        author: admin._id,
        authorType: 'admin',
        message: 'Thank you for the feature request! Dark mode is something we\'re considering for our next major update. We\'ve added this to our feature backlog.',
        isInternal: false
      },
      {
        ticket: createdTickets[3]._id,
        author: admin._id,
        authorType: 'admin',
        message: 'I\'ve reviewed your verification submission and approved your account. You should now have access to all premium features.',
        isInternal: false
      }
    ];

    await TicketReply.insertMany(replies);
    console.log(`Created ${replies.length} ticket replies`);

  } catch (error) {
    console.error('Error seeding support tickets:', error);
    throw error;
  }
};

export { seedPlans, seedCoupons, seedFlaggedChats, seedSupportTickets };