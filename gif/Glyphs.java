import java.io.*;
import java.util.Enumeration;

public class Glyphs
{
public class Glyph
	{
	public Glyph( char g, int w, int h, int a, byte[] d )
		{
		glyph = g;
		height = h;
		width = w;
		ascent = a;
		dataBlock = d;
		}
	public char glyph;
	public int width;
	public int height;
	public int ascent;
	public byte[] dataBlock;
	}

static Glyphs instance = null;

public static Glyphs getInstance()
	{
	if( instance == null )
		instance = new Glyphs();
	return instance;
	}
	
Glyph[] cache;
ColorTable ct;
int count;

public int getCount() { return count; }

public Glyphs()
	{
	count = 0;
//
// keep this right aligned
//
char[] chars = { '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '.', ':', '$', 'B', 'S', 'V', 'W' };
byte[] glyphs[] = {

// width, height, data...

{
2, 6, 6,
0x01, // 01
0x03, // 11
0x01, // 01
0x01, // 01
0x01, // 01
0x01  // 01
},

{
4, 6, 6,
0x06, // 0110
0x09, // 1001
0x01, // 0001
0x06, // 0110
0x08, // 1000
0x0F  // 1111
},

{
4, 6, 6,
0x06, // 0110
0x09, // 1001
0x02, // 0010
0x01, // 0001
0x09, // 1001
0x06  // 0110
},

{
4, 6,  6,
0x0A, // 1010
0x0A, // 1010
0x0F, // 1111
0x02, // 0010
0x02, // 0010
0x02  // 0010
},

{
4, 6,  6,
0x0F, // 1111
0x08, // 1000
0x0E, // 1110
0x01, // 0001
0x01, // 0001
0x0E  // 1110
},

{
4, 6,  6,
0x06, // 0110
0x08, // 1000
0x0E, // 1110
0x09, // 1001
0x09, // 1001
0x06  // 0110
},

{
4, 6,  6,
0x0F, // 1111
0x01, // 0001
0x02, // 0010
0x02, // 0010
0x04, // 0100
0x04  // 0100
},

{
4, 6,  6,
0x06, // 0110
0x09, // 1001
0x06, // 0110
0x09, // 1001
0x09, // 1001
0x06  // 0110
},

{
4, 6,  6,
0x06, // 0110
0x09, // 1001
0x07, // 0111
0x01, // 0001
0x01, // 0001
0x06  // 0110
},

{
4, 6,  6,
0x06, // 0110
0x09, // 1001
0x09, // 1001
0x09, // 1001
0x09, // 1001
0x06  // 0110
},

{
2, 6,  6,
0x00, // 00
0x00, // 00
0x00, // 00
0x00, // 00
0x03, // 11
0x03  // 11
},

{
2, 6,  6,
0x00, // 00
0x03, // 11
0x03, // 11
0x00, // 00
0x03, // 11
0x03  // 11
},

{
5, 7, 6,
0x04, // 00100
0x0F, // 01111
0x14, // 10100
0x0E, // 01110
0x05, // 00101
0x1E, // 11110
0x04  // 00100
},

{
5,6,6,
0x1E, // 11110
0x11, // 10001
0x1E, // 11110
0x11, // 10001
0x11, // 10001
0x1E  // 11110
},

{
4,6,6,
0x6, // 0110
0x9, // 1001
0x4, // 0100
0x2, // 0010
0x9, // 1001
0x6  // 0110
},

{
5,6,6,
0x11, // 10001
0x11, // 10001
0x11, // 10001
0x0A, // 01010
0x0A, // 01010
0x04, // 00100
},

{
5,6,6,
0x11, // 10001
0x11, // 10001
0x11, // 10001
0x15, // 10101
0x0A, // 01010
0x0A  // 01010
}

};
//
//
//
		int[] _ct = { -1, 0 }; // WHITE=0, BLACK=1
		ct = new ColorTable( _ct );
		cache = new Glyph [ 128 ]; // cache by 7bit char
		for( int i = 0; i < glyphs.length; i++ )
			{
			Graphics g = drawGlyph( glyphs[i] );
			GIFImageBlock db = new GIFImageBlock();
			db.setColorTable(ct);
			db.setImage( g );
			ByteArrayOutputStream os = new ByteArrayOutputStream();
			try	{
				db.write( os );
				} catch( IOException ignored ) { }
			cache[chars[i]&0x7F] = new Glyph( chars[i], glyphs[i][0], glyphs[i][1], glyphs[i][2], os.toByteArray() );
			count++;
			// System.out.println( "Glyphs:generating: "+chars[i]+'[' + i + "] length=" + cache[i].dataBlock.length );
			}
		}
		
	protected Graphics drawGlyph( byte[] glyph )
		{
		int j = 0;
		int width = glyph[j++];
		int height = glyph[j++];
		int ascent = glyph[j++];
		Graphics g = new Graphics( width, height );
		g.fillRect( 0, 0, 0, width-1, height-1 );
		for( int y = 0; y < height; y++ )
			{
			byte b = glyph[j++];
			for( int x = 0; x < width; x++ )
				{
				if( 0 != ( b & 1 ) )
					{
					g.setPixel( 1, width-x-1, y );
					}
				b >>= 1;
				}
			}
		return g;
		}
	
	public Glyph getGlyph( char i )
		{
		return cache[ i&0x7F ];
		}
	
	public Enumeration getGlyphs()
		{
		return new Enumeration()
			{
			int idx=0;
			public boolean hasMoreElements()
				{
				while( getGlyph( (char)idx ) == null && idx < 128 )
					{
					idx++;
					}
				return idx < 128;
				}
			public Object nextElement()
				{
				return getGlyph( (char)idx++ ) ;
				}
			};
		}
	
	public static void test()
		{ 
		Glyphs g = getInstance();
		
		try {
		ByteArrayOutputStream os = new ByteArrayOutputStream();
		
		GIFHeaderBlock hb = new GIFHeaderBlock();
		GIFLogicalScreenDescriptorBlock lsd = new GIFLogicalScreenDescriptorBlock();
		GIFColorTableBlock ctb = new GIFColorTableBlock();
		GIFImageDescriptorBlock idb = new GIFImageDescriptorBlock();
		GIFGraphicControlBlock gcb = new GIFGraphicControlBlock();
		GIFTrailerBlock tb = new GIFTrailerBlock();
		
		int width = g.getCount() * 6;
		int height = 10;
		
		lsd.setHeight( height );
		lsd.setWidth( width );
		ctb.setColorTable( g.ct );
		lsd.setGlobalColorTable( true );
		lsd.setGlobalColorTableSize( ctb.getColorTableSize() );
		gcb.setDisposalMethod( gcb.IN_PLACE );
		gcb.setTransparentColorFlag( true );
		
		hb.write( os );
		lsd.write( os );
		ctb.write( os );
		int j=0;
		for( Enumeration e = g.getGlyphs(); e.hasMoreElements(); )
			{
			Glyph glyph = (Glyph)e.nextElement();
			idb.setTop( 7-glyph.ascent );
			idb.setLeft( j ); j += 1+glyph.width;
			idb.setHeight( glyph.height );
			idb.setWidth( glyph.width );
			gcb.write( os );
			idb.write( os );
			os.write( glyph.dataBlock );
			}
		tb.write( os );
			
		File f = new File( "glyphs.gif" );
		FileOutputStream fos = new FileOutputStream( f );
		fos.write( os.toByteArray() );
		fos.close();
		} catch (IOException ignored) { } }
	}