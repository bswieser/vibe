package com.toyomatic;

import com.toyomatic.Location;

public class XSystem {
    int id;
    String name;
    //int maxPopulation;
    //int maxMetal;
    Location location;
    int clazz;

    public int getSystemClass() { return clazz; }

    public void setSystemClass( int c ) { clazz = c; }

    public int getId() {
        return id;
    }

    public void setId(int id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public Location getLocation() {
        return location;
    }

    public void setLocation(Location location) {
        this.location = location;
    }

    public int getMaxProduction()
    {
        return clazzPops[clazz]/clazzCurd[clazz];
    }

    public int getMaxPopulation() {
        return clazzPops[clazz];
    }

    public int getMaxMetal() {
        return clazzMetals[clazz];
    }

    public String getSystemClassName() {
        return clazzNames[clazz];
    }

    public static String [] clazzNames = {
            "Class B"   ,
            "Class C"  ,
            "Class M" ,
            "Class P",
            "Class Z"
    }           ;

    protected static int [] clazzCurd = {
               5000,
               7500,
              10000,
              25000,
              40000
    }       ;

    protected static int [] clazzPops = {
             200000,
             500000,
            1000000,
            2000000,
            3500000
    }       ;

    protected static int [] clazzMetals = {
             600000,
             400000,
             100000,
              20000,
              10000
    }       ;

    /**
     * -6 to 6 logistic function -
     * 1 / (1 + exp(-t))
     * 13 pts
     */
    protected static int [] sigmoid = {
            2,
            6,
            17,
            47,
            119,
            268,
            500,
            731,
            880,
            952,
            982,
            993,
            997
    };

}
