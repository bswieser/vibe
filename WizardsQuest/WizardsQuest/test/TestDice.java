
import junit.framework.TestCase;

/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 16-Feb-2015
 * Time: 1:50:54 PM
 * To change this template use File | Settings | File Templates.
 */
public class TestDice extends TestCase {

    public void testRollDice()
    {
        Dice dice = new Dice();
        for( int x = 1; x <= 5; x++ )
        {
            dice.roll();
            int red = dice.getRedFace();
            assertTrue( "red not 1 - 6",  red >= 1 && red <= 6 );
            int white = dice.getWhiteFace();         
            assertTrue(  "white not 1 - 6", white >= 1 && white <= 6 );
            int total = dice.getTotal();
            assertTrue ( "something wierd on total", ( red + white ) == total  );
            System.out.println( "Roll " + x + " red is " + red + " white is " + white );
        }
    }
}
