package com.octavian.xml;
 
/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 15-Sep-2004
 * Time: 9:41:46 AM
 * To change this template use File | Settings | File Templates.
 */
public class XMLAttribute {
    private String name;
    private String value;

    public XMLAttribute()
    {

    }

    public XMLAttribute( String name, String value )
    {
        this.name = name;
        this.value = value;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getValue() {
        return value;
    }

    public void setValue(String value) {
        this.value = value;
    }

//    public String toString()
//    {
//        if( !XMLUtil.isEmpty(name) ) return "";
//        StringBuffer sb = new StringBuffer();
//        sb.append( name );
//        sb.append( "=\"" );
//        if( !XMLUtil.isEmpty(value) ) sb.append( value );
//        sb.append( '"' );
//        return sb.toString();
//    }
}
