
import java.io.*;

public class GIFImageDescriptorBlock extends GIFBlock
	{
	static int separator = 0x2C;
	int left;
	int top;
	int width;
	int height;
	int fields;
	
	public void setLeft( int left ) { this.left = left; }
	public void setTop( int top ) { this.top = top; }
	public void setWidth( int width ) { this.width = width; }
	public void setHeight( int height ) { this.height = height; }
	public void setFields( int fields ) { this.fields = fields; }
	
	public int getLeft( ) { return left; }
	public int getTop( ) { return top; }
	public int getWidth( ) { return width; }
	public int getHeight( ) { return height; }
	
	public void setLocalColorTable( boolean b )
		{
		// bit 8
		if( !b )
			fields &= 0x7F;
		else
			fields |= 0x80;
		}
	public boolean getLocalColorTable()
		{
		return 0 != ( fields & 0x80 );
		}
	public void setInterlaced( boolean b )
	 	{
	 	// bit 7
	 	if( !b )
	 		fields &= 0xBF;
	 	else
	 		fields |= 0x40;
	 	}
	public boolean getInterlaced()
		{
		return 0 != ( fields & 0x40 );
		}
	public void setSorted( boolean b )
		{
		// bit 6
		if( !b )
			fields &= 0xDF;
		else
			fields |= 0x20;
		}
	public boolean getSorted()
		{
		return 0 != ( fields & 0x20 );
		}
	public void setLocalColorTableSize( int i )
		{
		// bit 3-1
		fields &= 0xF8;
		fields |= i & 0x07;
		}
	public int getLocalColorTableSize()
		{
		return fields & 0x7;
		}
	public void write( OutputStream os ) throws IOException
		{
		os.write( separator );
		writeInt( os, left );
		writeInt( os, top );
		writeInt( os, width );
		writeInt( os, height );
		os.write( fields );
		}
	}
	