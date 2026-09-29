/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 16-Feb-2015
 * Time: 1:42:11 PM
 * To change this template use File | Settings | File Templates.
 */
public class Region {
    String name;
    int id;
    String terrain;
    
    public void setName(String name) {
        this.name = name;
    }

    public void setId(int id) {
        this.id = id;
    }

    public void setTerrain(String data) {
        this.terrain = data;
    }

    public String getName() {
        return name;
    }

    public String getTerrain() {
        return terrain;
    }

    public int getId() {
        return id;
    }

       @Override
    public int hashCode() {
        return id;    //To change body of overridden methods use File | Settings | File Templates.
    }

    @Override
    public boolean equals(Object obj) {
       return ( obj instanceof Region ) ?
               ((Region)obj).id == this.id :
               false;
    }

    @Override
    public String toString() {
        return name+'['+Integer.toString(id)+']';
    }
}
