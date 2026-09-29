const gameManager = require('../lib/gameManager');

module.exports = (io, socket) => {
  socket.on('lobby:join', (user) => {
    gameManager.addUser(socket.id, user.id, user.username);
    socket.emit('lobby:roomList', gameManager.getRooms());
  });

  socket.on('room:create', ({ roomName, gameType }) => {
    const hostUser = { ...gameManager.users.get(socket.id), socketId: socket.id };
    if (hostUser.username) {
      const newRoom = gameManager.createRoom(hostUser, roomName, gameType);
      socket.join(newRoom.id);
      io.emit('lobby:roomList', gameManager.getRooms());
      socket.emit('room:joined', newRoom);
    }
  });

  socket.on('room:join', (roomId) => {
    const user = { ...gameManager.users.get(socket.id), socketId: socket.id };
    if (user.username) {
      const result = gameManager.joinRoom(roomId, user);
      if (result.error) {
          return socket.emit('error', { message: result.error });
      }
      const room = result.room;
      socket.join(roomId);
      io.emit('lobby:roomList', gameManager.getRooms());
      socket.emit('room:joined', room);
      socket.to(roomId).emit('room:updated', room);
    }
  });

  socket.on('room:leave', (roomId) => {
    socket.leave(roomId);
    const result = gameManager.leaveRoom(socket.id);
    if (result && result.room) {
        io.to(roomId).emit('room:updated', result.room);
    }
    io.emit('lobby:roomList', gameManager.getRooms());
  });
};