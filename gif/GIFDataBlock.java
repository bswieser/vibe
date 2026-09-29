import java.io.*;

public class GIFDataBlock extends GIFBlock
	{
	public static final int EOF = -1;
	
	Graphics image;
	ColorTable ct;
	
	int idx;
	int max_idx;
	int bits;
	
	public void setData( Graphics image )
		{
		this.image = image;
		max_idx = image.getSize();
		}
		
	public void setColorTable( ColorTable ct )
		{
		this.ct = ct;
		bits = ct.getBits();
		}
	
	public void write( OutputStream os ) throws IOException
		{
		idx = 0;
		os.write( getInitBits() );
		// BSW not re-entrant (yet)
		new GIFCompress().compress( this, os );
		os.write( 0 ); // end data block
		}
	
	/*
		Return how many bits to encode with.
		(Log2 of # in color table, except for
		binary, in which case assume 2.)
	*/
	public int getInitBits()
		{
		return bits < 2 ? 2 : bits;
		}
		
	
	/*
		Return an index into the color table.
	*/
	public int getNextPixel()
		{
		if( idx == max_idx ) return EOF;
		return image.getPixel( idx++ );
		}
	}
	