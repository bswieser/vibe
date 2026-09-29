package com.toyomatic;

import com.toyomatic.Commands.CreateGameCommand;

import java.util.logging.Level;
import java.util.logging.Logger;

/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 13-Jun-2009
 * Time: 11:02:43 PM
 * To change this template use File | Settings | File Templates.
 */
public class CommandDispatcher {
    static Logger log = Logger.getLogger(CommandDispatcher.class.getName());

    private static Object lock = new Object();
    private static int cmdId = 1; // todo database

    public static int getNextId() {
        synchronized (lock) {
            int rv = cmdId;
            cmdId += 1;
            return rv;
        }
    }


    private static final Object[][] commands = {
            {"QSC", QueryServerCommand.class},
            {"CREATE_GAME", CreateGameCommand.class},
            {"JOIN_GAME", null}
    };

    public static Command dispatch(final int sessionId, String r) {
        final int sPosn = r.indexOf(' ');
        String sCmd = (sPosn == -1 ? r : r.substring(0, sPosn)).toUpperCase();
        for (int i = 0; i < commands.length; i++) {
            if (sCmd.equals(commands[i][0])) {
                try {
                    Command c = (Command) ((Class) commands[i][1]).newInstance();
                    c.setCommandId(getNextId());
                    c.setSessionId(sessionId);
                    if (sPosn != -1)
                        c.parseArgs(r.substring(sPosn));
                    if( c.getCommandMode() == Command.K_COMMAND_DEFERRED ) switch (c.getCommandType())
                    {
                        case Command.K_COMMAND_SERVER:
                            GameServer.getInstance().submitCommand(c);
                            break;
                    }
                    else if( c.getCommandMode() == Command.K_COMMAND_IMMEDIATE ) switch (c.getCommandType())
                    {
                        case Command.K_COMMAND_SERVER:
                            int ignored = c.execute();
                            break;
                    }
                    else throw new UnsupportedOperationException();
                    return c;
                } catch (InstantiationException ie) {
                    log.log(Level.SEVERE, "", ie);
                } catch (IllegalAccessException iae) {
                    log.log(Level.SEVERE, "", iae);
                }

            }
        }
        return null;
    }
}
