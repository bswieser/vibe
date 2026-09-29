/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 20-Feb-2015
 * Time: 4:49:55 PM
 * To change this template use File | Settings | File Templates.
 */
public class AdjCastle implements Adjacent {
    String key,by;
    public AdjCastle( String key, String by )
    {
             this.key = key;
        this.by = by;
    }
    public String getName() {
        return "castle";  //To change body of implemented methods use File | Settings | File Templates.
    }

    public String getKey() {
        return key;  //To change body of implemented methods use File | Settings | File Templates.
    }

    public String getValue() {
        return null;  //To change body of implemented methods use File | Settings | File Templates.
    }public String getBy() {
        return by;  //To change body of implemented methods use File | Settings | File Templates.
    }
}
