import com.octavian.xml.XMLReader;
import com.octavian.xml.XMLElement;
import com.octavian.xml.XMLUtil;

import java.io.BufferedReader;
import java.io.FileReader;
import java.util.List;

import junit.framework.TestCase;

/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 17-Feb-2015
 * Time: 4:16:50 PM
 * To change this template use File | Settings | File Templates.
 */
public class TestMapFile extends TestCase {
    public void testMapFile() {
      try {
        XMLReader xReader = new XMLReader( new BufferedReader( new FileReader( "map.xml" ) ) );
        XMLElement xElement = xReader.parse();
        List l = XMLUtil.find( (XMLElement)xElement.getElement(0), "region"); // should getElements("map").get(0)
            System.out.println( "There are " + l.size() + " regions.");
            for( int x = 0; x < l.size(); x++ ){
                XMLElement region = (XMLElement)l.get(x);
                List t = XMLUtil.find( region, "territory" );
                System.out.println( "There are " + l.size() + " territories in " + XMLUtil.resolve( region, "name") );
            }
        }
        catch( Exception e )
        {
            e.printStackTrace();
            fail(e.getMessage());
        }
}

    public void testMapReader() throws Exception {
       Map map =  MapXMLFactory.importMapFromXML();
       for( Territory t : map.getTerritoryMap().values() )
       {
          // get the key
           String key = t.getKey();
           List<Adjacent> adjs = map.getAdjacentList( key );
           for( Adjacent a : adjs )
           {
             if((a instanceof AdjTerritory ) || (a instanceof AdjCastle))
             {
               List<Adjacent> bdjs = map.getAdjacentList( a.getKey() );
                 boolean found = false;
               for( Adjacent b : bdjs ){
                   // log info
                   System.out.println( a.getKey() +" : "+b.getKey() ) ;
                      if( b.getKey().equals(key) )
                      {
                          found =true;
                          break;
                      }
             }
                 assertTrue( "didnt find " + key, found );
             }
           }
       }

    }
}