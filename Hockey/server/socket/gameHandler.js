const gameManager = require('../lib/gameManager');

function triggerAITurn(io, roomId, game) {
    const currentPlayer = game.players[game.currentPlayerIndex];
    if (currentPlayer && !currentPlayer.isHuman) {
        setTimeout(() => {
            try {
                const cardToPlay = game.getAIMove();
                if (cardToPlay) {
                    const result = game.processMove(currentPlayer.socketId, cardToPlay.id);
                    const room = gameManager.getRoomById(roomId);
                    if (room) {
                        room.players.forEach(p => {
                            if (p.isHuman) {
                                io.to(p.socketId).emit('game:state', game.getStateForPlayer(p.socketId));
                            }
                        });
                        if (result.event === 'game-over') {
                            io.to(roomId).emit('game:over', { winnerTeam: result.winnerTeam });
                            gameManager.recordGameStats(game);
                            return;
                        }
                        triggerAITurn(io, roomId, game);
                    }
                }
            } catch (error) {
                console.error(`!!! CRITICAL ERROR in triggerAITurn for room ${roomId} !!!`, error);
            }
        }, 1500);
    }
}

module.exports = (io, socket) => {
  socket.on('game:start', ({ roomId, fillWithAI }) => {
    try {
        const room = gameManager.getRoomById(roomId);
        if (!room) {
            return socket.emit('error', { message: 'Room not found.' });
        }
        if (room.hostId !== socket.id) {
            return socket.emit('error', { message: 'Only the host can start the game.' });
        }

        if (fillWithAI) {
            const neededPlayers = room.maxPlayers - room.players.length;
            for(let i = 0; i < neededPlayers; i++) {
                const teamACount = room.players.filter(p => p.team === 'A').length;
                const teamBCount = room.players.filter(p => p.team === 'B').length;
                const aiTeam = teamACount <= teamBCount ? 'A' : 'B';
                room.players.push({
                    socketId: `ai_${i}_${roomId}`,
                    username: `AI Bot ${i + 1}`,
                    isHuman: false,
                    difficulty: 'medium',
                    team: aiTeam,
                });
            }
        }

        if (room.players.length !== room.maxPlayers) {
            return socket.emit('error', { message: `Not enough players. Need ${room.maxPlayers}, have ${room.players.length}.` });
        }

        console.log(`Starting game in room: ${roomId}`);
        const game = gameManager.createGameInstance(roomId);

        if (game) {
            game.startPeriod();
            game.players.forEach(player => {
                if (player.isHuman) {
                    const playerState = game.getStateForPlayer(player.socketId);
                    io.to(player.socketId).emit('game:state', playerState);
                }
            });
            
            io.emit('lobby:roomList', gameManager.getRooms());
            triggerAITurn(io, roomId, game);
        } else {
            socket.emit('error', { message: 'Failed to create game on server.' });
        }
    } catch (error) {
        console.error(`!!! CRITICAL ERROR in game:start handler for room ${roomId} !!!`, error);
        socket.emit('error', { message: 'A critical server error occurred while starting the game.' });
    }
  });

  socket.on('game:playCard', ({ roomId, cardId }) => {
    try {
        const game = gameManager.getGame(roomId);
        if (game) {
          const result = game.processMove(socket.id, cardId);

          if (result.error) {
            return socket.emit('game:error', { message: result.error });
          }
          
          const room = gameManager.getRoomById(roomId);
          if(!room) return;
          
          room.players.forEach(player => {
               if(player.isHuman){
                  const playerState = game.getStateForPlayer(player.socketId);
                  io.to(player.socketId).emit('game:state', playerState);
               }
          });

          if (result.event === 'game-over') {
              io.to(roomId).emit('game:over', { winnerTeam: result.winnerTeam });
              gameManager.recordGameStats(game);
              return;
          }
          triggerAITurn(io, roomId, game);
        }
    } catch (error) {
        console.error(`!!! CRITICAL ERROR in game:playCard handler for room ${roomId} !!!`, error);
        socket.emit('error', { message: 'A critical server error occurred during your turn.' });
    }
  });
};
