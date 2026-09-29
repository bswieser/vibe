package com.toyomatic;

/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 17-Jun-2009
 * Time: 11:17:19 PM
 * To change this template use File | Settings | File Templates.
 */
public class QueryServerCommand extends Command {

    public int getCommandMode() {
        return K_COMMAND_IMMEDIATE;
    }

    public int getCommandType() {
        return Command.K_COMMAND_SERVER;
    }

    public int getCommandCode() {
        return Command.K_QUERY_SERVER_COMMAND;
    }

    public int execute() {
        Command c = GameServer.getInstance().getCommand( (String)args.get("CMD_ID") );
        if( c == null ) return -1;
        this.setCommandResponse( c.getCommandResponse() );
        return Command.K_COMMAND_OK;
    }

    public int parseArgs(String args) {
        return super.parseArgs(args);
    }
}
