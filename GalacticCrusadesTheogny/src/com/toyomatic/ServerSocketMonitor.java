package com.toyomatic;

import java.io.IOException;
import java.net.ServerSocket;
import java.net.InetAddress;
import java.net.Socket;
import java.lang.*;
import java.util.HashMap;
import java.util.logging.*;


/**
 * This thread monitors the port for connections.
 * It will spin of a session thread to monitor the socket.
 */
public class ServerSocketMonitor extends Thread {
    static Logger log = Logger.getLogger(ServerSocketMonitor.class.getName());


    HashMap sessions = new HashMap();
    int curSessionId = 1;
    Object lock = new Object();

    private static ServerSocketMonitor instance = null;

    public static ServerSocketMonitor getInstance() {
        if (instance == null) {
            try {
                instance = new ServerSocketMonitor(2000);
                instance.start();
            }
            catch (Exception e) {
                log.log(Level.SEVERE, "", e);
            }
        }
        return instance;
    }

    ServerSocket server;

    public ServerSocketMonitor(int port) throws IOException {
        server = new ServerSocket(port);
        log.info("server started on " + InetAddress.getLocalHost() + " at port " + port);

    }

    public void run() {
        try {
            while (true) {
                Socket client = server.accept();
                log.info("connected: " + client.getInetAddress());
                SocketSession st = new SocketSession(curSessionId, client);
                sessions.put(new Integer(curSessionId++), st);
                st.start();
            }
        } catch (IOException e) {
            log.log(Level.SEVERE, "", e);
        }
//        catch( InterruptedException ie )
//        {
//            log.error("",ie);
//        }
    }
}
