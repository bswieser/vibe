import com.octavian.xml.XMLReader;
import com.octavian.xml.XMLElement;
import com.octavian.xml.XMLUtil;

import java.io.BufferedReader;
import java.io.FileReader;
import java.util.List;

/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 16-Feb-2015
 * Time: 1:41:54 PM
 * To change this template use File | Settings | File Templates.
 */
public class Game {

    public static void main( String[] args )
    {
        try {
            Map map = MapXMLFactory.importMapFromXML();
        }
        catch(Exception e)
        {
            e.printStackTrace();
        }
    }
}
