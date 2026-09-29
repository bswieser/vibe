const express = require('express');
const router = express.Router();
const GameStats = require('../models/GameStats');

// @route   GET api/leaderboard/:gametype
// @desc    Get leaderboard for a specific game type
// @access  Public
router.get('/:gametype', async (req, res) => {
    try {
        const stats = await GameStats.find({ gameType: req.params.gametype })
            .sort({ wins: -1 }) // Sort by wins, descending
            .limit(20) // Limit to top 20 players
            .populate('userId', ['username']); // Get username from the User model

        res.json(stats);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

module.exports = router;
