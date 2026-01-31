import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { seedCMSData } from './seedCMS.js';
import { createAdmin } from './createAdmin.js';
import { seedPlans, seedCoupons, seedFlaggedChats, seedSupportTickets } from './seedPlans.js';

dotenv.config();

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
};

const runSeeds = async () => {
  try {
    console.log('Starting database seeding...');

    await connectDB();

    await createAdmin();
    await seedCMSData();
    await seedPlans();
    await seedCoupons();
    await seedFlaggedChats();
    await seedSupportTickets();

    console.log('All seeding completed successfully!');
    process.exit(0);

  } catch (error) {
    console.error('Seeding failed:', error);
    process.exit(1);
  }
};

if (import.meta.url === `file://${process.argv[1]}`) {
  runSeeds();
}

export { runSeeds };