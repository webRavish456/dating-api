import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import Staff from '../models/staff.js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
};

export const createCustomSuperAdmin = async () => {
  try {
    console.log('Creating custom super admin: Arsh Pal...');

    const existingSuperAdmin = await Staff.findOne({
      $or: [
        { email: 'aeonx.me@gmail.com' },
        { mobile: '6297175943' }
      ]
    });

    if (existingSuperAdmin) {
      console.log('Super admin with this email or mobile already exists');
      console.log('Email:', existingSuperAdmin.email);
      console.log('Mobile:', existingSuperAdmin.mobile);
      return;
    }

    const superAdminData = {
      name: 'Arsh Pal',
      email: 'aeonx.me@gmail.com',
      mobile: '6297175943',
      password: await bcrypt.hash('superadmin123', 12),
      role: 'super_admin',
      status: 'active',
      department: 'Administration',
      createdBy: null
    };

    const superAdmin = new Staff(superAdminData);
    await superAdmin.save();

    console.log('Custom super admin created successfully!');
    console.log('Name: Arsh Pal');
    console.log('Email: aeonx.me@gmail.com');
    console.log('Mobile: 6297175943');
    console.log('Password: superadmin123');
    console.log('Role: super_admin');
    console.log('Created At:', superAdmin.createdAt);

  } catch (error) {
    console.error('Error creating custom super admin:', error);
    throw error;
  }
};

const runCreateCustomSuperAdmin = async () => {
  try {
    await connectDB();
    await createCustomSuperAdmin();
    process.exit(0);
  } catch (error) {
    console.error('Custom super admin creation failed:', error);
    process.exit(1);
  }
};

runCreateCustomSuperAdmin();