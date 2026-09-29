package com.toyomatic;

import java.util.HashMap;

/**
 *
 */
public abstract class Command {


    public static final int K_COMMAND_PENDING = 0;
    public static final int K_COMMAND_OK = 1;
    public static final int K_COMMAND_ACCEPTED = 2;
    public static final int K_COMMAND_REJECTED = 3;
    public static final int K_COMMAND_FAILED = 4;

    public static final String[] saCommandStatus =
            {
                    "PENDING",
                    "OK",
                    "ACCEPTED",
                    "REJECTED",
                    "FAILED"
            };

//
    public static final int K_COMMAND_IMMEDIATE = 1;
    public static final int K_COMMAND_DEFERRED = 2;
    public static final String[] saCommandMode =
            {
                    "",
                    "IMMEDIATE",
                    "DEFERRED"
            };
    public abstract int getCommandMode();

    public static final int K_COMMAND_GAME = 1;
    public static final int K_COMMAND_SESSION = 2;
    public static final int K_COMMAND_SERVER = 3;
    public abstract int getCommandType();

    public abstract int execute();

    protected HashMap args = new HashMap();

    /**
     * An arg list is PROPERTY_NAME=VALUE;
     * The value isn't quoted...
     * @param s
     * @return
     */
    public int parseArgs(String s) {
      StringTokenizer st = new StringTokenizer(s,";");
        while(st.hasMoreTokens())
        {
            String token = st.nextToken();
            final int eqposn = token.indexOf('=');
            if( eqposn != -1 )
            {
                args.put( token.substring(0,eqposn).trim().toUpperCase(), token.substring(eqposn+1).trim() );
            }
            else
            {
                args.put( token.trim().toUpperCase(), "" ); // is this an error?
            }
        }
        return 0; // always successful
    }

    private String errText;
    public void setErrorText( String s) { this.errText = s; }
    public String getErrorText()
    {
        return errText;
    }

    //
    // command codes
    //
    public static final int K_QUERY_SERVER_COMMAND = 0;
    public static final int K_CREATE_GAME = 1;
    public static final int K_JOIN_GAME = 2;

    /**
     * Return the numeric code of the command.
     *
     * @return
     */
    public abstract int getCommandCode();

    //public abstract int getCommandId();
    protected int status;
    public void setCommandStatus(final int i) { this.status = i; }
    public int getCommandStatus()
    {
        return status;
    }
    public String getCommandStatusStr()
    {
        return saCommandStatus[status];
    }
    private String response;
    public String getCommandResponse() { return response; }
    public void setCommandResponse( String r ) { this.response = r; }

    private int cmdId;
    public void setCommandId( final int i ) { this.cmdId = i; }
    public int getCommandId() { return this.cmdId; }
    private int sessionId;
    public void setSessionId( final int i ) { this.sessionId = i; }
    public int getSessionId() { return this.sessionId; }
}
