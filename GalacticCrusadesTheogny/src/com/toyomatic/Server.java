package com.toyomatic;

/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 13-Jun-2009
 * Time: 10:03:11 PM
 * To change this template use File | Settings | File Templates.
 */
public class Server {
    public static void main(String args[])

    {
        GameServer.getInstance();
        ServerSocketMonitor.getInstance();
    }
}
