package com.toyomatic;

/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 26-Dec-2008
 * Time: 10:26:19 AM
 * To change this template use File | Settings | File Templates.
 */
public class Location {
    int x, y;

   public Location()
   {
       x = y = 0;
   }
    public Location( int x, int y )
    {
        this.x = x; this.y = y;
    }

    public int getX() {
        return x;
    }

    public void setX(int x) {
        this.x = x;
    }

    public int getY() {
        return y;
    }

    public void setY(int y) {
        this.y = y;
    }

    public void setXY( int x, int y )
    {
        this.x = x;
        this.y = y;
    }

    public int distance( Location p ) {
        return distance( this, p );
    }

    public static int distance( Location a, Location b )
    {
        final int x2 =  b.getX()-a.getX();
        final int y2 = b.getY()-a.getY();
        return (int)( 0.5 + Math.sqrt( (double)( (x2*x2) + (y2*y2) ) ) );
    }
}
