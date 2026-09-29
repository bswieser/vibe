/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 20-Feb-2015
 * Time: 4:51:19 PM
 * To change this template use File | Settings | File Templates.
 */
public class AdjWater implements Adjacent {
    String key;
    public AdjWater(String key) {this.key = key;}

    public String getName() {
        return "water";  //To change body of implemented methods use File | Settings | File Templates.
    }

    public String getKey() {
        return key;  //To change body of implemented methods use File | Settings | File Templates.
    }

    public String getValue() {
        return null;  //To change body of implemented methods use File | Settings | File Templates.
    }

    public String getBy() {
        return null;  //To change body of implemented methods use File | Settings | File Templates.
    }
}
