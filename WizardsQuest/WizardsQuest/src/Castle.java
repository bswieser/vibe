/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 20-Feb-2015
 * Time: 9:51:12 PM
 * To change this template use File | Settings | File Templates.
 */
public class Castle extends GameTile {

          @Override
    public int hashCode() {
        return Integer.parseInt(id)*100;    //To change body of overridden methods use File | Settings | File Templates.
    }

    @Override
    public boolean equals(Object obj) {
       return ( obj instanceof Castle ) ?
               ((Castle)obj).id == this.id :
               false;
    }

    @Override
    public String toString() {
        return name+'['+id+']';
    }
}
