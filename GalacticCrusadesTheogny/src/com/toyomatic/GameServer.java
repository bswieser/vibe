package com.toyomatic;


import java.util.LinkedList;
import java.util.HashMap;
import java.util.logging.*;

import com.toyomatic.Commands.CreateGameCommand;

/**
 *
 */
public class GameServer extends Thread {

    static Logger log = Logger.getLogger(GameServer.class.getName()) ;

    private LinkedList commands = new LinkedList();

    private static GameServer instance = null;

    public static GameServer getInstance() {
        if (instance == null) {
            try {
                instance = new GameServer();
                instance.start();
            } catch (Exception e) {
                log.log(Level.SEVERE ,"", e);
            }
        }
        return instance;
    }

    public void run() {
                try {
        while (true) {
            synchronized (commands) {
                    // if (commands.size() == 0)
                        commands.wait();
                while (commands.size() > 0) {
                    Command c = (Command) commands.removeFirst();
                    c.execute();
                    history.put(Integer.toString( c.getCommandId() ),c);
                }
                }
            }
        }
                catch (InterruptedException ie) {
                    log.log(Level.SEVERE, "", ie);
                }
    }

    public int submitCommand(Command c) {
        synchronized (commands) {
            commands.add(c);
            c.setCommandStatus(Command.K_COMMAND_ACCEPTED);
            commands.notifyAll();
            return Command.K_COMMAND_ACCEPTED;
        }

    }

    private HashMap history = new HashMap();
    public Command getCommand( String id )
    {
        return (Command)history.get(id);
    }

    private int curGameId = 1;
    private HashMap activeGames = new HashMap();

    public int createGame(CreateGameCommand cmd) {
        log.info("create game...");
        synchronized (activeGames) {
            Integer gameId = new Integer(curGameId++);
            GameInstance game = new GameInstance(cmd);
            activeGames.put(gameId, game);
            game.start();
            cmd.setCommandStatus(Command.K_COMMAND_OK);
            cmd.setCommandResponse("GAME_ID="+gameId);
        }
        return Command.K_COMMAND_OK;
    }
}
