import junit.framework.TestCase;
import com.toyomatic.Location;

/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 2-Jan-2009
 * Time: 3:12:29 PM
 * To change this template use File | Settings | File Templates.
 */
public class TestLocation extends TestCase {
    public void testDistance()
    {
        assertEquals( "3,3 4,4", 1, Location.distance( new Location(3,3), new Location(4,4)));
        assertEquals( "-1,-1 -1,2", 3, new Location(-1,-1).distance( new Location(-1,2)) );
    }
}
