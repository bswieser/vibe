import com.octavian.util.StringUtil;

import java.awt.*;

/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 24-Feb-2015
 * Time: 3:07:58 PM
 * To change this template use File | Settings | File Templates.
 */
public abstract class GameTile {

     String id;
     String name;
     String key;

     Polygon shape;

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getType() {
        return key;
    }

    public void setType(String key) {
        this.key = key;
    }

    public Polygon getShape() {
        return shape;
    }

    public void setShape(Polygon shape) {
        this.shape = shape;
    }

    public void setShape(String shapestr) {
        shape = new Polygon();
        String[] pts = shapestr.split(" ");
        for( String s : pts )
        {
            String[] xy = s.split(",");
            shape.addPoint( Integer.parseInt( xy[0] ), Integer.parseInt( xy[1] ) ); 
        }
    }
}
