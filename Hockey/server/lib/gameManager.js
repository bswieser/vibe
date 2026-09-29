const { v4: uuidv4 } = require('uuid');
const HockeyGame = require('../game-engine/hockey');
const GameStats = require('../models/GameStats');
const User = require('../models/User');

const users = new Map(); 
const rooms = new Map(); 
const activeGames = new Map();

function addUser(socketId, userId, username) {
  users.set(socketId, { userId, username });
}

function removeUser(socketId) {
  users.delete(socketId);
}

function createRoom(hostUser, roomName, gameType) {
  const roomId = uuidv4();
  hostUser.team = 'A'; 
  const room = {
    id: roomId,
    name: roomName,
    gameType: gameType,
    maxPlayers: gameType.includes('2_player') ? 2 : 4,
    players: [hostUser],
    hostId: hostUser.socketId,
    status: 'waiting'
  };
  rooms.set(roomId, room);
  return room;
}

function joinRoom(roomId, user) {
    if (Array.from(rooms.values()).some(r => r.players.some(p => p.socketId === user.socketId))) {
        return { error: 'You are already in a room.' };
    }
    const room = rooms.get(roomId);
    if (room && room.players.length < room.maxPlayers && room.status === 'waiting') {
        const teamACount = room.players.filter(p => p.team === 'A').length;
        const teamBCount = room.players.filter(p => p.team === 'B').length;
        user.team = teamACount <= teamBCount ? 'A' : 'B';
        room.players.push(user);
        return { room };
    }
    return { error: 'Room is full, does not exist, or has already started.' };
}

function createGameInstance(roomId) {
    const room = rooms.get(roomId);
    if (!room) return null;
    const game = new HockeyGame(room.players, room.gameType);
    activeGames.set(roomId, game);
    room.status = 'in-progress';
    return game;
}

function leaveRoom(socketId) {
    for (const [roomId, room] of rooms.entries()) {
        const playerIndex = room.players.findIndex(p => p.socketId === socketId);
        if (playerIndex !== -1) {
            room.players.splice(playerIndex, 1)[0];
            if (room.players.length === 0 || room.status === 'in-progress') {
                rooms.delete(roomId);
                activeGames.delete(roomId);
                console.log(`Room ${roomId} deleted.`);
                return { roomDeleted: true, roomId };
            }
            if (room.hostId === socketId) {
                room.hostId = room.players[0].socketId;
            }
            return { room };
        }
    }
    return null; // Return null if not in a room
}

async function recordGameStats(game) {
    if (!game || !game.players) return;
    const winnerTeam = game.scores.A > game.scores.B ? 'A' : 'B';
    for (const player of game.players) {
        if (!player.isHuman || !player.userId) continue;
        try {
            const isWinner = player.team === winnerTeam;
            await GameStats.findOneAndUpdate(
                { userId: player.userId, gameType: game.gameType },
                { $inc: { [isWinner ? 'wins' : 'losses']: 1 } },
                { upsert: true, new: true, setDefaultsOnInsert: true }
            );
        } catch (error) {
            console.error(`Could not update stats for ${player.username}:`, error);
        }
    }
}

function getRooms() {
  return Array.from(rooms.values()).filter(r => r.status === 'waiting');
}

function getRoomById(roomId) {
    return rooms.get(roomId);
}

function getGame(roomId) {
    return activeGames.get(roomId);
}

module.exports = {
  users, // **FIXED**: Export the users map
  addUser,
  removeUser,
  createRoom,
  createGameInstance,
  getGame,
  getRoomById,
  joinRoom,
  leaveRoom,
  getRooms,
  recordGameStats
};
