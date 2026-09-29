const mongoose = require('mongoose');

const GameStatsSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  gameType: {
    type: String,
    required: true,
    enum: ['hockey_2_player', 'hockey_4_player'] // Example game types
  },
  wins: {
    type: Number,
    default: 0
  },
  losses: {
    type: Number,
    default: 0
  }
});

// Create a compound index to ensure a user can only have one stat entry per game type
GameStatsSchema.index({ userId: 1, gameType: 1 }, { unique: true });

module.exports = mongoose.model('GameStats', GameStatsSchema);
