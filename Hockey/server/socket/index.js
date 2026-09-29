/*

const lobbyHandler = require('./lobbyHandler');
const gameHandler = require('./gameHandler');

module.exports = (io) => {
  io.on('connection', (socket) => {
    console.log(`A user connected with socket ID: ${socket.id}`);

    // Register all the event handlers for this socket
    lobbyHandler(io, socket);
    gameHandler(io, socket);

    socket.on('disconnect', () => {
      console.log(`User with socket ID: ${socket.id} disconnected.`);
      // Handle user disconnection (e.g., remove from room, update player list)
    });
  });
};
*/

const lobbyHandler = require('./lobbyHandler');
const gameHandler = require('./gameHandler');
const gameManager = require('../lib/gameManager');

module.exports = (io) => {
  io.on('connection', (socket) => {
    console.log(`A user connected with socket ID: ${socket.id}`);

    // Register all the event handlers for this socket
    lobbyHandler(io, socket);
    gameHandler(io, socket);

    socket.on('disconnect', () => {
      console.log(`User with socket ID: ${socket.id} disconnected.`);
      // Handle user disconnection to remove them from any room they were in
      const result = gameManager.leaveRoom(socket.id);
      
      // If the user was in a room, inform other players
      if (result && result.room) {
          io.to(result.room.id).emit('room:updated', result.room);
          io.emit('lobby:roomList', gameManager.getRooms());
      }
      // Also remove the user from the list of connected users
      gameManager.removeUser(socket.id);
    });
  });
};
