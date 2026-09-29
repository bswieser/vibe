package com.octavian.xml;

import java.io.StringReader;
import java.io.IOException;
import java.io.Reader;
import java.util.Stack;

/**
 * Created by IntelliJ IDEA.
 * User: Bernie Wieser
 * Date: 15-Sep-2004
 * Time: 8:51:42 AM
 * To change this template use File | Settings | File Templates.
 */
public class XMLReader {
    private Reader reader;
    private int last;
    private int state;
    private Stack stack;
    private XMLAttribute attribute;

    public XMLReader(Reader reader) {
        this.reader = reader;
        this.last = -1;
        this.stack = new Stack();
        this.state = 1;
    }

    public XMLElement parse() {
        stack.push(new XMLElement());
        while (state > 0) {
            switch (state) {
                case 1:
                    state = getData();
                    break;
                case 2:
                    state = getOpenTag();
                    break;
                case 3:
                    state = getCloseTag();
                    break;
                case 4:
                    state = getAttribute();
                    break;
                case 5:
                    state = isQuote();
                    break;
                case 6:
                    state = getQuotedValue();
                    break;
                case 7:
                    state = getValue();
                    break;
                case 8:
                    state = getComment();
                    break;
                case 9:
                    state = endTag();
                    break;
                default:
                    state = 0;
                    break;
            }
        }
	    // THE ROOT NODE IS ALWAYS EMPTY
        XMLElement elem = (XMLElement) stack.pop();
	    // TODO dont do the latter because searching requires a dummy root
	    //if( elem.getElements().size()  != 1)
	    //    throw new RuntimeException( "root should have one element" );
	    // decouple
	    //elem = elem.getElement(0);
	    //elem.setParent(null);
	    return elem;
    }

    private XMLElement peek() {
        return (XMLElement) stack.peek();
    }

    private int read() {
        try {
            last = reader.read();
            return last;
        } catch (IOException ioError) {
            ioError.printStackTrace();
        }
        return -1;
    }

    private char getLast() {
        return (char) last;
    }

    private int getData() {
        StringBuffer sb = new StringBuffer();
        while (read() != -1) {
            switch (getLast()) {
                case '<':
		            {
			        String data = sb.toString().trim();
                    if( !XMLUtil.isEmpty(data) )
	                    peek().setData(data);
		            }
                    return 2;
                default:
                    sb.append(getLast());
                    break;
            }
        }
        return -1;
    }

    private int getOpenTag() {
        StringBuffer sb = new StringBuffer();
        while (read() != -1) {
            char c = getLast();
            if (c == '/') {
                if (sb.length() == 0) {
                    return 3; // is end tag
                } else {
                    stack.push(new XMLElement(peek()));
                    peek().setTag(sb.toString());
                    return 9;
                }
            } else if (c == '>') {
                stack.push(new XMLElement(peek()));
                peek().setTag(sb.toString());
                return 1;
            } else if (Character.isWhitespace(c)) {
                stack.push(new XMLElement(peek()));
                peek().setTag(sb.toString());
                return 4;
            } else if(c == '!' ) {
                return 8;
            }  else
                sb.append(getLast());
        }
        return -1;
    }

    private int getCloseTag() {
        StringBuffer sb = new StringBuffer();
        while (read() != -1) {
            if (getLast() == '>') {
                // check to make sure tag matches?
                XMLElement elem = (XMLElement) stack.pop();
                peek().getElements().add(elem);
                return 1;
            }
            sb.append(getLast());
        }
        return -1;
    }

    public int getAttribute() {
        StringBuffer sb = new StringBuffer();
        while (read() != -1) {
            char c = getLast();
            if (Character.isWhitespace(c)) {
                if (sb.length() != 0) {
                    // this is also bad form attr1 attr2...
                    attribute = new XMLAttribute();
                    attribute.setName(sb.toString());
                    peek().getAttributes().put(attribute.getName(), attribute);
                    sb.setLength(0);
                }
                continue;
            } else if (c == '=') {
                attribute = new XMLAttribute();
                attribute.setName(sb.toString());
                peek().getAttributes().put(attribute.getName(), attribute);
                return 5;
            } else if (c == '/') {
                if (sb.length() > 0) {
                    attribute = new XMLAttribute();
                    attribute.setName(sb.toString());
                    peek().getAttributes().put(attribute.getName(), attribute);
                }
                return 9;
            } else if (c == '>') {
                if (sb.length() > 0) {
                    attribute = new XMLAttribute();
                    attribute.setName(sb.toString());
                    peek().getAttributes().put(attribute.getName(), attribute);
                }
                return 1;
            } else
                sb.append(c);
        }
        return -1;
    }

    public int isQuote() {
        while (read() != -1) {
            char c = getLast();
            if (Character.isWhitespace(c))
                continue;
            if (c == '"') {
                return 6;
            } else {
                return 7;
            }
        }
        return -1;
    }

    public int getQuotedValue() {
        StringBuffer sb = new StringBuffer();
        while (read() != -1) {
            char c = getLast();
            if (c == '"') {
                attribute.setValue(sb.toString());
                return 4;
            }
            sb.append(c);
        }
        return -1;
    }

    /**
     * This is bad form XML.
     *
     * @return
     */
    public int getValue() {
        StringBuffer sb = new StringBuffer();
        sb.append(getLast());
        while (read() != -1) {
            char c = getLast();
            if (Character.isWhitespace(c)) {
                attribute.setValue(sb.toString());
                return 4;
            } else if (c == '/') {
                attribute.setValue(sb.toString());
                return 9;

            } else if (c == '>') {
                attribute.setValue(sb.toString());
                return 1;
            } else
                sb.append(c);
        }
        return -1;
    }

    public int endTag() {
        if (read() != -1) {
            if (getLast() == '>') {
                XMLElement elem = (XMLElement) stack.pop();
                peek().getElements().add(elem);
                return 1;
            }
        }
        return -1;
    }

    public int getComment()
    {
        final char[] cmt = { '-', '-', '>' };
        StringBuffer sb = new StringBuffer();
        int idx = 0;
        while(read() != -1)
        {
            // a quick hack eating up to -->
            char c = getLast();
            sb.append( c );
            if( c == cmt[idx] )
            {
                idx += 1;
                if( idx == cmt.length )
                {
                    System.out.println( sb.substring(2,sb.length()-3).trim() );
                    return 1;
                }
            }
            else {
                idx -= 1;
                if( idx < 0 )
                    idx = 0;
            }
        }
        return -1;
    }
}
