package com.toyomatic;

import java.util.logging.*;
import java.io.*;
import java.net.Socket;
import java.lang.*;
import java.lang.System;

import com.toyomatic.Command;

public class SocketSession extends Thread {
    static Logger log = Logger.getLogger(SocketSession.class.getName());

    BufferedReader i;
    BufferedWriter o;
    Socket s;
    int sessionId;

    public SocketSession(final int sessionId, Socket pSocket) throws IOException {
        this.sessionId = sessionId;
        s = pSocket;
        i = new BufferedReader(new InputStreamReader(s.getInputStream(), "US-ASCII"));
        o = new BufferedWriter(new OutputStreamWriter(s.getOutputStream(), "US-ASCII"));

    }

    public void run() {
        try {
            o.write("TOYOMATIC GAMESERVER\r\nPROTOCOL V1.0\r\n"); // todo get server config
            o.write("SESSION ");
            o.write(Integer.toString(sessionId));
            o.write("\r\n");
            o.flush();

            while (true) {
                // first process the input queue
                String r = i.readLine().trim();
                System.out.println(Integer.toString(sessionId) + "> " + r); // log this somewhere
                Command c = CommandDispatcher.dispatch(sessionId, r);
                if (c == null)
                    o.write("UNKNOWN");
                else {
                    o.write(c.getCommandStatusStr());
                    o.write(" CMD_ID=");
                    o.write(Integer.toString(c.getCommandId()));
                    if( c.getCommandResponse() != null )
                    {
                        o.write(",");
                        o.write(c.getCommandResponse() );
                    }
                }
                o.write("\r\n");
                o.flush();
                sleep(25);
            }
        }
        catch (IOException e) {
            log.log( Level.SEVERE, "", e);
        }
        catch (InterruptedException e) { // this means sleep was interrupt?
            log.log( Level.SEVERE, "", e);
        }
        finally {

        }
    }

}