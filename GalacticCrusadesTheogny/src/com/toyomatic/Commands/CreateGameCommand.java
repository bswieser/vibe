package com.toyomatic.Commands;

import com.toyomatic.Command;
import com.toyomatic.GameServer;
import com.toyomatic.GameConfig;

/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 7-Jun-2009
 * Time: 11:09:00 PM
 * To change this template use File | Settings | File Templates.
 */
public class CreateGameCommand extends Command {
    //static Logger log = Logger.getLogger(CreateGameCommand.class);
    
    public int getCommandMode() {
        return K_COMMAND_DEFERRED;
    }

    public int getCommandCode() {
        return K_CREATE_GAME;
    }

    public int getCommandType() {
        return K_COMMAND_SERVER;
    }

    /**
     * Creating a game requires a few checks.
     * - is the player already playing?  if so, attempt to deduct a credit...
     * - has the server reached is max number of games?
     *
     * @return
     */
    public int execute() {
        this.status = GameServer.getInstance().createGame( this ); // todo        
        return this.status;
    }

    /**
     * CREATE_GAME PLAYER_ID=X123,GAME_ID=1[,whatever other parameters]
     *
     * @param s
     * @return  0 if all the args expected are there, -1 if not
     */
    public int parseArgs(String s) {
        int rv = super.parseArgs(s);
        // if( args.containsKey("PLAYER_ID") )
        return 0;
    }
}
