package com.toyomatic;

import java.util.ArrayList;
import java.util.Enumeration;

/**
 * This is deprecated in the JDK - optimized version.
 *
 * @author bwieser
 */
public class StringTokenizer implements Enumeration {
    private String[] tokens;
    private int idx;

    public StringTokenizer(String str) {
        this(str, " \t\n\r\f");
    }

    public StringTokenizer(String sStr, String sDelim) {
        idx = 0;
        // construct delim
        boolean[] delim = new boolean[128];
        for (int i = 0; i < sDelim.length(); i++)
            delim[(int) sDelim.charAt(i)] = true; // (int)sDelim.charAt(i))&0x7F
        // construct list
        StringBuffer sb = new StringBuffer();
        ArrayList list = new ArrayList();
        boolean state = false;
        for (int i = 0; i < sStr.length(); i++) {
            char c = sStr.charAt(i);
            int ic = (int) c;
            if (ic >= 128) ic = 0; // cludge for unicode or worse, breaks if \0 is a delim
            if (!state) {
                // in text construction state
                if (delim[ic]) {
                    if (sb.length() > 0) // this is what java version down
                        list.add(sb.toString());
                    state = true;
                } else {
                    sb.append(c);
                }
            } else {
                // in delim consumption state
                if (!delim[ic]) {
                    sb.setLength(0);
                    sb.append(c);
                    state = false;
                }
            }
        }
        if (!state && sb.length() > 0) {
            list.add(sb.toString());
            sb.setLength(0); // help gc
        }
        tokens = (String[]) list.toArray(new String[list.size()]);
        list.clear(); // help gc
    }

    public boolean hasMoreTokens() {
        if (tokens != null)
            if (idx < tokens.length)
                return true;
        tokens = null; // help gc
        return false;
    }

    public String nextToken() {
        return tokens[idx++];
    }

    //public String nextToken(String delim)
    //{
    //	return null;
    //}

    public int countTokens() {
        return tokens == null ? 0 : tokens.length;
    }

    public boolean hasMoreElements() {
        return hasMoreTokens();
    }

    public Object nextElement() {
        return nextToken();
    }
    public String[] getTokens(){
    	return tokens;
    }
    public boolean containsToken(String value){

    	if (value != null && tokens != null && tokens.length > 0){
    		for (int i=0;i<tokens.length;i++)
    			if (tokens[i].equals(value))
    				return true;
    	}
    	return false;
    }
//
//	static long fmin = Long.MAX_VALUE;
//	static long fmax = Long.MIN_VALUE;
//	static int fc = 0;
//	private static void doug()
//	{
//		fc += 1;
//		Runtime rt = Runtime.getRuntime();
//		long free = rt.freeMemory() / 1024L;
//		long maxm = rt.maxMemory() / 1024L;
//		long used = maxm - free;
//		if( used < fmin ) fmin = used;
//		if( used > fmax ) fmax = used;
//		XSystem.out.println( "used " + used + "K of " + maxm + "K [" + fc + "] " + fmin + '/' + fmax );
//	}

//	private java.util.StringTokenizer st;
//
//	public StringTokenizer(String str) {
//		st = new java.util.StringTokenizer(str);
//	}
//
//	public StringTokenizer(String sStr, String sDelim)
//	{
//		st = new java.util.StringTokenizer( sStr, sDelim );
//	}
//
//	public int countTokens() { return st.countTokens(); }
//	public String nextToken() { return st.nextToken(); }
//	public boolean hasMoreTokens() { return st.hasMoreTokens(); }
//	public boolean hasMoreElements() { return st.hasMoreElements(); }
//    public Object nextElement() { return st.nextElement(); }
}
