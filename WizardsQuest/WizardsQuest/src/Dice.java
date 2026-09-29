import java.util.Random;

/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 16-Feb-2015
 * Time: 1:44:01 PM
 * To change this template use File | Settings | File Templates.
 */
public class Dice {
    int redDie;
    int whiteDie;

    Random rng = new Random( System.currentTimeMillis() );

    private int getPositiveInt()
    {
      int i = rng.nextInt();
      return i < 0 ? -i : i;  
    }

    public void roll()
    {
      redDie = ( getPositiveInt()  % 6 ) + 1;
      whiteDie = ( getPositiveInt() % 6 ) + 1;
    }

    public int getRedFace() {
        return redDie;
    }

    public int getWhiteFace() {
        return whiteDie;
    }

    public int getTotal() {
        return redDie + whiteDie;
    }

}
