package com.toyomatic;

import com.toyomatic.XSystem;

/**

 */
public class SystemInPlay extends XSystem {
    int owner;
    int population;
    int asofDate;

    public SystemInPlay() {

    }

    public void init( XSystem s ) {
        this.clazz = s.clazz;
        this.name = s.name;
        this.location = s.location;
        this.id = s.id;

    }

    public int getOwner() {
        return owner;
    }

    public void setOwner(int owner) {
        this.owner = owner;
    }

    public int getPopulation() {
        return population;
    }

    public void setPopulation(int population) {
        this.population = population;
    }

    public int getAsofDate() {
        return asofDate;
    }

    public void setAsofDate(int asofDate) {
        this.asofDate = asofDate;
    }
}
