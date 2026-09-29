import java.io.*;
/*
	MUST be a frame to get GraphicContext, and must be Visible!
*/
public class GIFSource 
	{
	
	Graphics image;
	
	ColorTable ct;
	static int[] colors = {
		0xFFFFFF,	// white = 0
		0xFF0000, // red = 1
		0x00FF00, // green = 2
		0x0000FF	// blue = 3
		};
	static final int WHITE = 0;
	static final int RED = 1;
	static final int GREEN = 2;
	static final int BLUE = 3;
	
	static final int WIDTH=107;
	static final int HEIGHT=63;
	
	public GIFSource()
		{
		}
		
	/*
	
	*/
	
	public void doPlot()
		{
		
		image = new Graphics( WIDTH, HEIGHT );
		ct = new ColorTable( "default" );//  colors );
		// erase with base
		int w = WIDTH-1;
		int h = HEIGHT-1;
		image.fillRect( WHITE, 0, 0, w, h );
		int i = 0;
		for( int x = 0; x < w; x+=2 )
			image.drawLine( (i+=2)%ct.getSize(), x, 0, w-x, h );
		for( int y = 0; y < h; y+=2 )
			image.drawLine( (i+=2)%ct.getSize(), 0, y, w, h-y );
		}
	/*
		Init the process.
	*/
	public void doEncode()
		{
		try {
		ByteArrayOutputStream os = new ByteArrayOutputStream();
		
		GIFHeaderBlock hb = new GIFHeaderBlock();
		GIFLogicalScreenDescriptorBlock lsd = new GIFLogicalScreenDescriptorBlock();
		GIFColorTableBlock ctb = new GIFColorTableBlock();
		GIFGraphicControlBlock gcb = new GIFGraphicControlBlock();
		GIFImageDescriptorBlock idb = new GIFImageDescriptorBlock();
		GIFImageBlock db = new GIFImageBlock();
		GIFCommentBlock cb = new GIFCommentBlock();
		GIFTextBlock tb = new GIFTextBlock();
		GIFTrailerBlock tbe = new GIFTrailerBlock();
		
		lsd.setHeight( HEIGHT );
		lsd.setWidth( WIDTH );
		ctb.setColorTable( ct );
		lsd.setGlobalColorTable( true );
		lsd.setGlobalColorTableSize( ctb.getColorTableSize() );
		idb.setHeight( HEIGHT );
		idb.setWidth( WIDTH );
		db.setImage( image );
		db.setColorTable( ct );
		cb.setComment( "This is a test to see if it does the right thing." );
		gcb.setTransparentColorFlag( true );
		gcb.setTransparentColorIndex( 0 );
		tb.setWidth( 8*2 );
		tb.setHeight( 8*2 );
		tb.setCellWidth( 8 );
		tb.setCellHeight( 8 );
		tb.setForeColorIndex( 1 );
		tb.setBackColorIndex( 0 );
		tb.setText( "1234" );
		
		hb.write( os );
		lsd.write( os );
		ctb.write( os );
		cb.write( os );
		tb.write( os );
		gcb.write( os );
		idb.write( os );
		db.write( os );
		tbe.write( os );
		
		File f = new File( "test.gif" );
		FileOutputStream fos = new FileOutputStream( f );
		fos.write( os.toByteArray() );
		fos.close();
		
		System.out.println( ""+os.size()+" "+(image.getSize()+(ct.getSize()*3)) );
		} catch( IOException ignored ) { }
		}
		

	}