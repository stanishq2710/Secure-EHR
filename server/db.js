const mongoose = require('mongoose');

const connectDB = async () => {
    try {
        // Connects to your local Mac MongoDB
        await mongoose.connect('mongodb://localhost:27017/secure-ehr');
        console.log('📦 MongoDB Connected Successfully (Off-Chain DB)');
    } catch (error) {
        console.error('MongoDB Connection Error:', error);
        process.exit(1);
    }
};

module.exports = connectDB;