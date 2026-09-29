import java.io.*;

public class GIFLogicalScreenDescriptorBlock extends GIFBlock
	{
	static Rule rule = new Rule( Rule.FIXED );
	
	protected int width;
	protected int height;
	protected int fields;
	protected int backgroundColorIndex;
	protected int aspectRatio;
		
	public static Rule getRule() { return rule; }	
	
	public void setWidth( int width ) { this.width = width; }
	public int getWidth() { return width; }
	public void setHeight( int height ) { this.height = height; }
	public int getHeight() { return height; }
	
	public void setGlobalColorTable( boolean b )
		{
		// bit 8
		if( !b )
			fields &= 0x7F;
		else
			fields |= 0x80;
		}
	public boolean getGlobalColorTable()
		{
		return 0 != ( fields & 0x80 );
		}
	
	public void setColorResolution( int i )
		{
		// bits 7-5
		fields &= 0x8F;
		fields |= (i << 4) & 0x70;
		}
	public int getColorResolution()
		{
		return (fields >> 4)&0x07;
		}
	
	public void setSorted( boolean b )
		{
		// bit 4
		if( !b )
			fields &= 0xF7;
		else
			fields |= 0x08;
		}
	public boolean getSorted()
		{
		return 0 != ( fields & 0x08 );
		}
		
	public void setGlobalColorTableSize( int i )
		{
		fields &= 0xF8;
		fields |= i & 0x07;
		}
	public int getGlobalColorTableSize()
		{
		return fields & 0x07;
		}
	
	public void setBackgroundColorIndex( int i )
		{
		backgroundColorIndex = i;
		}
	
	public int getBackgroundColorIndex()
		{
		return backgroundColorIndex;
		}
	
	public void setAspectRatio( int i )
		{
		aspectRatio = i;
		}
	
	public int getAspectRatio()
		{
		return aspectRatio;
		}
	
	public void setFields( int i )
		{
		fields = i;
		}
			
	public void write( OutputStream os ) throws IOException
		{
		writeInt( os, width );
		writeInt( os, height );
		os.write( fields );
		os.write( backgroundColorIndex );
		os.write( aspectRatio );
		}
	
	}