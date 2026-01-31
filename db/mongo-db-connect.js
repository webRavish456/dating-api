import mongoose from 'mongoose';

const connectDB = async () => {
    
    try {
        const conn = await mongoose.connect(process.env.MONGODB_URI);
        console.log(`\nMongoDB Connected: ${conn.connection.host}\n`);

    } catch (error) {
        console.error('Database connection error:', error.message);
        process.exit(1);
    }
}

export default connectDB;