package com.octavian.xml;

import java.io.Writer;
import java.io.IOException;
import java.io.File;
import java.util.Iterator;

/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 15-Sep-2004
 * Time: 4:19:03 PM
 * To change this template use File | Settings | File Templates.
 */
public class XMLWriter {

    private Writer writer;

    public XMLWriter(Writer writer) {
        this.writer = writer;
    }

    public void write(XMLElement elem) {
        try {
            writer.write('<');
            writer.write(elem.getTag());
            if (!elem.getAttributes().isEmpty()) {
                Iterator iter = elem.getAttributes().values().iterator();
                while (iter.hasNext()) {
                    XMLAttribute attr = (XMLAttribute) iter.next();
                    writer.write(' ');
                    writer.write(attr.getName());
                    writer.write("=\"");
                    if (!XMLUtil.isEmpty(attr.getValue()))
                        writer.write(attr.getValue());
                    writer.write('"');
                }
            }
            if (XMLUtil.isEmpty(elem.getData())) {
                writer.write("/>");
            } else {
                writer.write('>');
                if (!XMLUtil.isEmpty(elem.getData()))
                    writer.write(elem.getData());
                writer.write("</");
                writer.write(elem.getTag());
                writer.write('>');
            }
        } catch (IOException ioError) {
            ioError.printStackTrace();
        }
    }


    public void writeAll(XMLElement elem) {
        try {
            writer.write('<');
            writer.write(elem.getTag());
            if (!elem.getAttributes().isEmpty()) {
                Iterator iter = elem.getAttributes().values().iterator();
                while (iter.hasNext()) {
                    XMLAttribute attr = (XMLAttribute) iter.next();
                    writer.write(' ');
                    writer.write(attr.getName());
                    writer.write("=\"");
                    if (!XMLUtil.isEmpty(attr.getValue()))
                        writer.write(attr.getValue());
                    writer.write('"');
                }
            }
            if (XMLUtil.isEmpty(elem.getData()) && elem.getElements().isEmpty()) {
                writer.write("/>");
            } else {
                writer.write('>');
                Iterator iter = elem.getElements().iterator();
                while (iter.hasNext()) {
                    writeAll((XMLElement) iter.next());
                }
                if (!XMLUtil.isEmpty(elem.getData()))
                    writer.write(elem.getData());
                writer.write("</");
                writer.write(elem.getTag());
                writer.write('>');
            }
        } catch (IOException ioError) {
            ioError.printStackTrace();
        }
    }
}
