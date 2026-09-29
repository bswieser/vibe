package com.octavian.util;

import com.octavian.xml.XMLAttribute;

import java.util.List;


/**
 * @author bwieser
 */
public class StringUtil {

	public static String notNull(XMLAttribute atr) {
		if (atr == null) return "";
		return notNull(atr.getValue());
	}

	public static String notNull(String s) {
		if (s == null) return "";
		return s.trim();
	}

	public static String notEmpty(String s) {
		return notNull(s);
	}

	public static String ifEmpty(String a, String b) {
		a = notEmpty(a);
		return (a.length() == 0) ? b : a;
	}

	public static boolean isEmpty(String s) {
		if (s == null) return true;
		return s.trim().length() == 0;
	}


	/**
	 * Format a string
	 * [pre][no|1|n][what][s][post].
	 * <p/>
	 * example:
	 * There are no results.
	 * There is 1 result.
	 * There are 5 results.
	 *
	 * @param pre  text
	 * @param list list of things I'm about to output
	 * @param what name of thing I'm outputting
	 * @param post text
	 */
	public static String plural(String pre, List list, String what, String post) {
		StringBuffer sb = new StringBuffer();
		sb.append(pre);
		int results = list == null ? 0 : list.size();
		switch (results) {
			case 0:
				sb.append(" no ");
				sb.append(what);
				sb.append('s');
				break;
			case 1:
				sb.append(" 1 ");
				sb.append(what);
				break;
			default:
				sb.append(" ");
				sb.append(Integer.toString(results));
				sb.append(' ');
				sb.append(what);
				sb.append('s');
				break;
		}
		sb.append(post);
		return sb.toString();
	}

	public static boolean toBoolean(String s) {
		if (!isEmpty(s)) {
			s = s.trim();
			char c = Character.toUpperCase(s.charAt(0));
			if (c == 'Y' || c == 'T' || (c == '1' && s.length() == 1)) return true;
		}
		return false;
	}

	public static boolean inList(String a, String[] list) {
		if (isEmpty(a)) return false;
		if (list == null) return false;
		if (list.length == 0) return false;
		for (int i = 0; i < list.length; i++) {
			if (a.equals(list[i])) return true;
		}
		return false;
	}

	public static boolean equalsNotNull(String a, String b) {
		return notNull(a).equals(notNull(b));
	}

	public static int compareNotNull(String a, String b) {
		return notNull(a).compareTo(notNull(b));
	}

	public static int compareNotNullIgnoreCase(String a, String b) {
		return notNull(a).compareToIgnoreCase(notNull(b));
	}

	/**
	 * Return how different two strings are (i.e. how many substitutions
	 * would be required to make s into t.
	 *
	 * @param s
	 * @param t
	 * @return
	 */
	public static int getLevenshteinDistance(String s, String t) {
		s = notNull(s);
		t = notNull(t);

		int n = s.length(); // length of s
		int m = t.length(); // length of t

		if (n == 0) {
			return m;
		} else if (m == 0) {
			return n;
		}

		int p[] = new int[n + 1]; //'previous' cost array, horizontally
		int d[] = new int[n + 1]; // cost array, horizontally
		int _d[]; //placeholder to assist in swapping p and d

		// indexes into strings s and t
		int i; // iterates through s
		int j; // iterates through t

		char t_j; // jth character of t

		int cost; // cost

		for (i = 0; i <= n; i++) {
			p[i] = i;
		}

		for (j = 1; j <= m; j++) {
			t_j = t.charAt(j - 1);
			d[0] = j;

			for (i = 1; i <= n; i++) {
				cost = s.charAt(i - 1) == t_j ? 0 : 1;
				// minimum of cell to the left+1, to the top+1, diagonally left and up +cost
				d[i] = Math.min(Math.min(d[i - 1] + 1, p[i] + 1), p[i - 1] + cost);
			}

			// copy current distance counts to 'previous row' distance counts
			_d = p;
			p = d;
			d = _d;
		}

		// our last action in the above loop was to switch d and p, so p now
		// actually has the most recent cost counts
		return p[n];
	}

}
