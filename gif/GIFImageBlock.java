import java.io.*;

public class GIFImageBlock extends GIFBlock
	{
	public static final int EOF = -1;
	
	Graphics image;
	ColorTable ct;
	
	int idx;
	int max_idx;
	int bits;
	
	public void setImage( Graphics image )
		{
		this.image = image;
		max_idx = image.getSize();
		}
	
	public void setData( byte[] data ) throws IOException
		{
		idx = 0;
		ByteArrayInputStream bis = new ByteArrayInputStream( data );
		new GIFCompress().decompress( this, bis );
		//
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
		ByteArrayOutputStream bos = new ByteArrayOutputStream();
		new GIFCompress().compress( this, bos );
		writeData( os, bos.toByteArray() );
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
		
		SHOULD BE INTERLACE AWARE
	*/
	public int getNextPixel()
		{
		if( idx == max_idx ) return EOF;
		return image._getPixel( idx++ );
		}
	
	public void putNextPixel( int i )
		{
		System.out.println( ""+idx+'/'+max_idx );
		image._setPixel( idx++, i );
		}
	}
	