/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 16-Feb-2015
 * Time: 1:42:20 PM
 * To change this template use File | Settings | File Templates.
 */
public class Territory extends GameTile {

    Region owner;

    public Territory( Region o ) { this.owner = o; }

    public String getKey() { 
        return  owner.getId() + ',' +  this.getId();
    }

    @Override
    public int hashCode() {
        return (  owner.getId() * 10) + Integer.parseInt( id );
    }

    @Override
    public boolean equals(Object obj) {
       return ( obj instanceof Territory ) ?
               ((Territory)obj).id == this.id :
               false;
    }

    @Override
    public String toString() {
        return name+'['+id+']';
    }

}
