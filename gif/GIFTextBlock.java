import java.io.*;

public class GIFTextBlock extends GIFBlock
	{
	static final int extensionIntroducer = 0x21;
	static final int textLabel = 0x01;
	static final int blockSize = 12;
	
	int left;
	int top;
	int width;
	int height;
	
	int cellWidth;
	int cellHeight;
	int foreColor;
	int backColor;
	
	byte[] text;
	
	public void setLeft( int i ) { left = i; }
	public void setTop( int i ) { top = i; }
	public void setWidth( int i ) { width = i; }
	public void setHeight( int i ) { height = i; }
	public void setCellWidth( int i ) { cellWidth = i; }
	public void setCellHeight( int i ) { cellHeight = i; }
	public void setForeColorIndex( int i ) { foreColor = i; }
	public void setBackColorIndex( int i ) { backColor = i; }
	public void setText( String s ) { setText( s.getBytes() ); }
	public void setText( byte[] text ) { this.text = text; }
	
	public int getLeft() { return left ; }
	public int getTop() { return top ; }
	public int getWidth() { return width ; }
	public int getHeight() { return height ; }
	public int getCellWidth() { return cellWidth ; }
	public int getCellHeight() { return cellHeight ; }
	public int getForeColorIndex() { return foreColor ; }
	public int getBackColorIndex() { return backColor ; }
	public byte[] getText() { return text; }
	
	public void write( OutputStream os ) throws IOException
		{
		os.write( extensionIntroducer );
		os.write( textLabel );
		
		//
		os.write( blockSize );
		writeInt( os, left );
		writeInt( os, top );
		writeInt( os, width );
		writeInt( os, height );
		os.write( cellWidth );
		os.write( cellHeight );
		os.write( foreColor );
		os.write( backColor );
		
		writeData( os, text );
		
		//os.write( 0 );
		}
	}