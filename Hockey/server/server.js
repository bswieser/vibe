// Load environment variables from a .env file
require('dotenv').config();

// Import necessary packages
const express = require('express');
const http = require('http');
const { Server } = require("socket.io");
const cors = require('cors');
const mongoose = require('mongoose');

// --- Initialization ---
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*", // Allow all origins for simplicity. In production, restrict this to your frontend's URL.
    methods: ["GET", "POST"]
  }
});

// --- Middleware ---
// Enable Cross-Origin Resource Sharing
app.use(cors());
// Enable express to parse JSON bodies in requests
app.use(express.json());

// --- Database Connection ---
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/hockeyGame';

mongoose.connect(MONGO_URI)
  .then(() => console.log('Successfully connected to MongoDB.'))
  .catch(err => console.error('MongoDB connection error:', err));


// --- API Routes ---
// Route for handling user authentication (login/register)
app.use('/api/auth', require('./routes/auth'));
// **ADDED**: Route for fetching leaderboard statistics
app.use('/api/leaderboard', require('./routes/leaderboard'));

// A simple root route to confirm the server is running
app.get('/', (req, res) => {
    res.send('<h1>Hockey Card Game Server</h1><p>Server is running. Connect via a Socket.IO client.</p>');
});


// --- Socket.IO Connection Handling ---
// We delegate all socket event handling to our main handler file in the /socket directory
require('./socket')(io);


// --- Server Startup ---
const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
