import com.octavian.xml.XMLReader;
import com.octavian.xml.XMLElement;
import com.octavian.xml.XMLUtil;
import com.octavian.xml.XMLAttribute;

import java.io.BufferedReader;
import java.io.FileReader;
import java.io.PrintWriter;
import java.io.FileWriter;
import java.util.List;
import java.util.ArrayList;

/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 17-Feb-2015
 * Time: 4:26:09 PM
 * To change this template use File | Settings | File Templates.
 */
public class
        MapXMLFactory {


    public static Map importMapFromXML() throws Exception {
        Map map = new Map();
        BufferedReader br = null;
        //PrintWriter pw = null;

        try {
            //pw = new PrintWriter(new FileWriter("c:\\map.svg"));

//            pw.println("<svg height=\"70\" width=\"80\" " +
//                    "version=\"1.1\" " +
//                    "baseProfile=\"full\" " +
//                    "xmlns=\"http://www.w3.org/2000/svg\">");

            br = new BufferedReader(new FileReader("map.xml"));
            XMLReader reader = new XMLReader(br);
            XMLElement head = (XMLElement) XMLUtil.find(reader.parse(), "map").get(0);

            // get the name
            String name = XMLUtil.getElement(head, "name").getData();
            map.setName(name);

            // get the regions
            ArrayList<Region> regions = map.getRegions();
            List xregions = XMLUtil.find(head, "region");
            //assert( regions != null ) : "regions shouldn't be empty";
            for (XMLElement elem : (List<XMLElement>) xregions) {
                Region r = new Region();
                r.setId(Integer.parseInt(XMLUtil.getAttribute(elem, "id").getValue()));
                r.setName(XMLUtil.getElement(elem, "name").getData());
                r.setTerrain(XMLUtil.getAttribute(elem, "type").getValue());
                regions.add(r);
                // get the territories
                List xterritories = XMLUtil.find(elem, "territory");
                for (XMLElement telem : (List<XMLElement>) xterritories) {
                    Territory t = new Territory(r);
                    t.setId( XMLUtil.getAttribute(telem, "id").getValue());
                    t.setName(XMLUtil.getElement(telem, "name").getData());
                 //
                 // SVG hack
                 //
                 XMLElement te = XMLUtil.getElement(telem, "polygon");
                 t.setShape( te.getData() );   
//                pw.print("<polygon points=\"");
//                pw.print( te.getData() );
//                pw.print("\" style=\"fill:");
//                    if( "plain".equals( r.getTerrain() )   )
//                    {
//                        pw.print("greenyellow");
//                    }
//                    else if( "forest".equals( r.getTerrain() ) )
//                    {
//                        pw.print("forestgreen");
//                    }
//                    else // if( "mountain".equals( r.getTerrain() ) )
//                    {
//                        pw.print("dimgrey");
//                    }
//                    pw.println(";stroke:purple;stroke-width:1\" ><title>" + t.getName() + "</title></polygon>");

                    List xadj = XMLUtil.find(telem, "adjacent");
                    // build the adjacency list;
                    String myKey =  r.getId() + "," + t.getId();
                    map.addTerritory(myKey, t);
                    for (XMLElement aelem : (List<XMLElement>) xadj) {
                        String type = aelem.getAttribute("type").getValue();
                        XMLAttribute a = aelem.getAttribute("by");
                        String by = a == null ? "" : a.getValue();
                        String adj = aelem.getData();
                        Adjacent o = null;
                        if ("territory".equals(type)) {
                            o = new AdjTerritory(adj, by);
                        } else if ("water".equals(type)) {
                            o = new AdjWater(adj);
                        } else if ("castle".equals(type)) {
                            o = new AdjCastle(adj, by);
                        } else throw new Exception("unknown type " + type);
                        map.addAdjacent(myKey, o);
                    }
                }
            }

            // do the castles
            List xcastles = XMLUtil.find(head, "castle");
            for (XMLElement celem : (List<XMLElement>) xcastles) {
                Castle c = new Castle();
                String myKey = XMLUtil.getAttribute(celem, "id").getValue();
                c.setId( myKey );
                XMLElement t = XMLUtil.getElement(celem, "name");
                c.setName(t == null ? "" : t.getData());
                map.addCastle( c.getId(), c);

                // quick svg hack
                 c.setShape( XMLUtil.getElement(celem, "polygon").getData() );

//                pw.print("<polygon points=\"");
//                pw.print( XMLUtil.getElement(celem, "polygon").getData() );
//                pw.println("\" style=\"fill:brown;stroke:purple;stroke-width:1\" />");

                // now its adjs
                List xadj = XMLUtil.find(celem, "adjacent");
                    // build the adjacency list;
                    for (XMLElement aelem : (List<XMLElement>) xadj) {
                        String type = aelem.getAttribute("type").getValue();
                        XMLAttribute a = aelem.getAttribute("by");
                        String by = a == null ? "" : a.getValue();
                        String adj = aelem.getData();
                        // System.out.println( myKey + " to " + type +  " " + adj  + ( ( a == null ) ? "" : (" by " + by)) );
                        Adjacent o = null;
                        if ("territory".equals(type)) {
                            o = new AdjTerritory(adj, by);
                        } else if ("water".equals(type)) {
                            o = new AdjWater(adj);
                        } else if ("castle".equals(type)) {
                            o = new AdjCastle(adj, by);
                        } else throw new Exception("unknown type " + type);
                        map.addAdjacent(myKey, o);
                    }
            }

            // do things with modifers

            List xattr = XMLUtil.find(head, "gameAttribute");
            for (XMLElement xe : (List<XMLElement>) xattr) {
                GameAttribute ga = new GameAttribute();
                ga.setId(XMLUtil.getAttribute(xe, "id").getValue());
                ga.setType(XMLUtil.getAttribute(xe, "type").getValue());
                 XMLElement t = XMLUtil.getElement(xe, "name");
                ga.setName(t == null ? "" : t.getData());
                t = XMLUtil.getElement(xe,"modifier");
                ga.setModifier( t == null ? 0 : Integer.parseInt(t.getData()));
                map.addGameAttribute(ga.getId(), ga);

                // quick svg hack
//                  t = XMLUtil.getElement(xe, "polygon");   if( t != null ){
//                pw.print("<polygon points=\"");
//                pw.print( t.getData() );
//                pw.println("\" style=\"fill:blue;stroke:purple;stroke-width:1\" ><title>" + ga.getName() + "</title></polygon>");
//                }
            }
        //        pw.println("</svg>");
        }
        finally {
            if (br != null) br.close();
        //    if( pw != null )   pw.close();
        }
        return map;
    }

}
