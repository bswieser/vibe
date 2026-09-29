package com.octavian.xml;

import java.util.*;

/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 15-Sep-2004
 * Time: 12:55:31 PM
 * To change this template use File | Settings | File Templates.
 */
public class XMLUtil {
	/**
	 * Test for empty string.  Null is considered empty.
	 *
	 * @param s
	 * @return
	 */
	public static final boolean isEmpty(String s) {
		if (s == null) return true;
		return s.trim().length() == 0;
	}

	/**
	 * Null safe string compare.
	 *
	 * @param a
	 * @param b
	 * @return
	 */
	public static final boolean isEqual(String a, String b) {
		a = a == null ? "" : a.trim();
		b = b == null ? "" : b.trim();
		return a.equals(b);
	}

	/**
	 * Resolve an entity using the following naming...
	 * ELEMENT.ELEMENT
	 * ELEMENT[0]
	 * ELEMENT#ATTRIBUTE
	 *
	 * @param elem
	 * @param path
	 * @return and XMLElement or XMLAttribute depending on what was asked for
	 */
	public static Object resolve(XMLElement elem, String path) {
		boolean getAttribute = false;
		StringTokenizer st = new StringTokenizer(path, ".#", true);
		while (st.hasMoreTokens() && elem != null) {
			String s = st.nextToken();
			//
			if (s.equals(".")) {
				getAttribute = false;
			} else if (s.equals("#")) {
				getAttribute = true;
			} else {
				if (getAttribute)
					return getAttribute(elem, s);
				else
					elem = getElement(elem, s);
			}
		}
		return elem;
	}

	/**
	 * Facade to getAttributes().get(name)
	 *
	 * @param elem
	 * @param s
	 * @return
	 */
	public static XMLAttribute getAttribute(XMLElement elem, String s) {
		return (XMLAttribute) elem.getAttributes().get(s);
	}

	/**
	 * Parse element[idx] and get the element.
	 *
	 * @param elem
	 * @param s
	 * @return
	 */
	public static XMLElement getElement(XMLElement elem, String s) {
		int index = 0;
		int start = s.indexOf('[');
		if (start != -1) {
			int end = s.indexOf(']', start);
			if (end == -1) return null; // error
			index = Integer.parseInt(s.substring(start + 1, end));
			s = s.substring(0, start);
		}
		Iterator iter = elem.getElements().iterator();
		int i = 0;
		while (iter.hasNext()) {
			XMLElement node = (XMLElement) iter.next();
			if (XMLUtil.isEqual(s, node.getTag())) {
				if (index == i)
					return node;
				else
					i += 1;
			}
		}
		return null;
	}

	/**
	 * Find all the elements with elem.tag=tag and elem.data=data.
	 *
	 * @param elem
	 * @param tag
	 * @param data
	 * @return
	 */
	public static List find(XMLElement elem, String tag, String data) {
		Stack stack = new Stack();
		ArrayList results = new ArrayList();
		stack.push(elem);
		while (!stack.isEmpty()) {
			elem = (XMLElement) stack.pop();
			if (XMLUtil.isEqual(elem.getTag(), tag))
				if (XMLUtil.isEqual(elem.getData(), data))
					results.add(elem);
			List list = elem.getElements();
			if (!list.isEmpty())
				for (int i = 0; i < list.size(); i++)
					stack.push(list.get(i));
		}
		return results;
	}

	/**
	 * Find all elements with elem#attribute = attribute and elem#attribute.value = value
	 *
	 * @param elem
	 * @param attribute
	 * @param value
	 * @return
	 */
	public static List findByAttribute(XMLElement elem, String attribute, String value) {
		Stack stack = new Stack();
		ArrayList results = new ArrayList();
		stack.push(elem);
		while (!stack.isEmpty()) {
			elem = (XMLElement) stack.pop();
			XMLAttribute attr = (XMLAttribute) elem.getAttributes().get(attribute);
			if (attr != null)
				if (XMLUtil.isEqual(attr.getValue(), value))
					results.add(elem);
			List list = elem.getElements();
			if (!list.isEmpty())
				for (int i = 0; i < list.size(); i++)
					stack.push(list.get(i));
		}
		return results;
	}

	/**
	 * Find all elements with this tag.
	 *
	 * @param elem
	 * @param tag
	 * @return
	 */
	public static List find(XMLElement elem, String tag) {
		Stack stack = new Stack();
		ArrayList results = new ArrayList();
		stack.push(elem);
		while (!stack.isEmpty()) {
			elem = (XMLElement) stack.pop();
			if (XMLUtil.isEqual(elem.getTag(), tag))
				results.add(elem);
			List list = elem.getElements();
			if (!list.isEmpty())
				for (int i = 0; i < list.size(); i++)
					stack.push(list.get(i));
		}
		return results;
	}

	/**
	 * Find all elements with this attribute.
	 *
	 * @param elem
	 * @param attribute
	 * @return
	 */
	public static List findByAttribute(XMLElement elem, String attribute) {
		Stack stack = new Stack();
		ArrayList results = new ArrayList();
		stack.push(elem);
		while (!stack.isEmpty()) {
			elem = (XMLElement) stack.pop();
			if (elem.getAttributes().get(attribute) != null)
				results.add(elem);
			List list = elem.getElements();
			if (!list.isEmpty())
				for (int i = 0; i < list.size(); i++)
					stack.push(list.get(i));
		}
		return results;
	}

	/**
	 * Find all elements with this tag and matching attributes.
	 *
	 * @param elem
	 * @param tag
	 * @param attributes
	 * @return
	 */
	public static List findByTagAndAttributes(XMLElement elem,
	                                          String tag,
	                                          XMLAttribute[] attributes) {
		if (XMLUtil.isEmpty(tag) || attributes == null) return null;
		ArrayList results = new ArrayList();
		if (attributes.length == 0) return results;
		Stack stack = new Stack();
		stack.push(elem);
		while (!stack.isEmpty()) {
			elem = (XMLElement) stack.pop();
			if (XMLUtil.isEqual(elem.getTag(), tag)) {
				int found = attributes.length;
				HashMap attribs = elem.getAttributes();
				for (int i = 0; i < attributes.length; i++) {
					XMLAttribute attr = (XMLAttribute) attribs.get(attributes[i].getName());
					if (attr == null)
						break;
					if (XMLUtil.isEqual(attr.getValue(), attributes[i].getValue()))
						found -= 1;
					else
						break;
				}
				if (found == 0)
					results.add(elem);
			}
			List list = elem.getElements();
			if (!list.isEmpty())
				for (int i = 0; i < list.size(); i++)
					stack.push(list.get(i));
		}
		return results;
	}
}
