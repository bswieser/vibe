import junit.framework.TestCase;
import com.toyomatic.SystemInPlay;

/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 26-Dec-2008
 * Time: 10:30:37 PM
 * To change this template use File | Settings | File Templates.
 */
public class SystemTest extends TestCase {
    static String[] names = {
            "Sol",
            "Alpha Centauri",
            "Proxima Centauri",
            "Wolf-359",
            "Vega",
            "Beetlegeusse",
            "Deneb",
            "Sirius",
            "Polaris",
            "Tantalus-5"
    };
    static int clazzes[] = {
            3,
            2,
            1,
            4,
            0,
            3,
            1,
            4,
            1,
            3
    };
    SystemInPlay[] systems = new SystemInPlay[10];

    public void setUp() {
        for (int i = 0; i < 10; i++) {
            SystemInPlay s = systems[i] = new SystemInPlay();
            s.setId(i + 1);
            s.setName(names[i]);
            s.setSystemClass(clazzes[i]);
            //
            s.setOwner(i);
            s.setPopulation(1000);
        }
    }

    public void testLoop()
    {
        for( int i = 0; i < 1000; i++ ) {

        }
    }
}
