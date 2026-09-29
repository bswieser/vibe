import sun.misc.JavaSecurityProtectionDomainAccess;

import java.util.List;
import java.util.ArrayList;
import java.util.HashMap;

/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 16-Feb-2015
 * Time: 1:42:02 PM
 * To change this template use File | Settings | File Templates.
 */
public class Map {
    String name;

    private HashMap<String, List<Adjacent>> adjacentMap = new HashMap<String, List<Adjacent>>();
    private HashMap<String, Territory> territoryMap = new HashMap<String, Territory>();
    private HashMap<String, Castle> castleMap = new HashMap<String, Castle>();
    private HashMap<String, GameAttribute> attributeMap = new HashMap<String, GameAttribute>();

    private ArrayList<Region> regions = new ArrayList<Region>();

    public ArrayList<Region> getRegions() {
        return regions;
    }

    public void setName(String name) {
        this.name = name;
    }

    public HashMap<String, Territory> getTerritoryMap(){
        return territoryMap;
    }

    public void addAdjacent(String key, Adjacent node) {
        List<Adjacent> al = adjacentMap.get(key);
        if (al == null) {
            al = new ArrayList<Adjacent>();
            adjacentMap.put(key, al);
        }
        if (!al.contains(node))
            al.add(node);
    }


      public void addCastle( String k, Castle c ) { castleMap.put( k,c ) ; }
    public void addTerritory(String myKey, Territory t) {
     territoryMap.put( myKey, t );
    }
    public void addGameAttribute( String k, GameAttribute ga ) { attributeMap.put( k, ga ); }

    public List<Adjacent> getAdjacentList(String k) {
        return adjacentMap.get(k);
    }

    /*
    Helper functions.
     */
    public boolean isAdjacent(String key1, String key2) {
        List<Adjacent> al = adjacentMap.get(key1);
        if (al != null)
            for (Adjacent a : al) {
                if (a.getKey().equals(key2)) return true;
            }
        return false;
    }
}
