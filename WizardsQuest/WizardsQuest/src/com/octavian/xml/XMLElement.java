package com.octavian.xml;

import java.io.StringWriter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;

/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 15-Sep-2004
 * Time: 9:38:19 AM
 * To change this template use File | Settings | File Templates.
 */
public class XMLElement {
	private String tag = null;
	private String data = null;
	private HashMap attributes = new HashMap();
	private List elements = new ArrayList();
	private XMLElement parent = null;

	public XMLElement() {
	}

	public XMLElement(String tag) {
		this.tag = tag;
	}

	public XMLElement(String tag, String data) {
		this.tag = tag;
		this.data = data;
	}

	public XMLElement(XMLElement parent) {
		this.parent = parent;
	}

	public String getTag() {
		return tag;
	}

	public void setTag(String tag) {
		this.tag = tag;
	}

	public String getData() {
		return data;
	}

	public void setData(String data) {
		if (!XMLUtil.isEmpty(this.data))
			System.out.println("Warning data overwrite:" + this.data + " with " + data);
		this.data = data;
	}

	public HashMap getAttributes() {
		return attributes;
	}

	public void setAttributes(HashMap attributes) {
		this.attributes = attributes;
	}

	public List getElements() {
		return elements;
	}

	public void setElements(List elements) {
		this.elements = elements;
	}

	public XMLElement getParent() {
		return parent;
	}

	public void setParent(XMLElement parent) {
		this.parent = parent;
	}

	/*
		Some facade methods.
	*/
	public void setAttribute(XMLAttribute attr) {
		// TODO check does it exist
		attributes.put(attr.getName(), attr);
	}

	public XMLAttribute setAttribute(String name, String value) {
		XMLAttribute attr = new XMLAttribute(name, value);
		setAttribute(attr);
		return attr;
	}

	public XMLAttribute getAttribute(String attr) {
		return (XMLAttribute) attributes.get(attr);
	}

	public void addElement(XMLElement elem) {
		elements.add(elem);
		elem.setParent(this);
	}

	public XMLElement addElement(String tag) {
		XMLElement elem = new XMLElement(tag);
		addElement(elem);
		return elem;
	}

	public XMLElement getElement(int i) {
		return (XMLElement) elements.get(i);
	}

	public String toString() {
		StringWriter sw = new StringWriter();
		new XMLWriter(sw).write(this);
		return sw.toString();
	}
}
