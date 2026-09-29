package com.toyomatic;

import java.util.logging.*;

import java.util.LinkedList;
import java.util.ArrayList;
import java.util.logging.Level;

import com.toyomatic.Command;
import com.toyomatic.Commands.CreateGameCommand;

/**
 * When a game is started, a thread is spawned to handle the game for all session clients.
 */
public class GameInstance extends Thread {
    static Logger log = Logger.getLogger(GameInstance.class.getName());

    private LinkedList commands = new LinkedList();
    private ArrayList history = new ArrayList(); // proxy?

    public GameInstance( CreateGameCommand cmd )
    {
        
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
                }
                }
            }
        }
                catch (InterruptedException ie) {
                    log.log(Level.SEVERE, "", ie);
                }
    }

    public int submitCommand( Command c )
    {
        synchronized(commands)  {
            commands.add(c);
            commands.notifyAll();
            return Command.K_COMMAND_ACCEPTED;
        }
        // return Command.K_COMMAND_FAILED;
    }


}

