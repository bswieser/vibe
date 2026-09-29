import java.io.*;

public class GIFBlock
	{
	final static int dataSize = 255;
	
	protected static void writeInt( OutputStream os, int i ) throws IOException
		{
		os.write( i );
		os.write( i >> 8 );
		}
	
	public static int readInt( InputStream is ) throws IOException, GIFException
		{
		int i = is.read();
		if( i == -1 ) throw new GIFException( "short int read" );
		int j = is.read();
		if( j == -1 ) throw new GIFException( "short int read" );
		return ( ( j << 8 ) & 0xFF00 ) | ( i & 0xFF );
		}
	
	public static int read( InputStream is ) throws IOException, GIFException
		{
		int i = is.read();
		if( i == -1 ) throw new GIFException( "short byte read" );
		return i;
		}
		
	protected static void writeData( OutputStream os, byte[] buf ) throws IOException
		{
		int i = buf == null ? 0 : buf.length;
		int j = 0;
		//int numBlocks = (i+254) / 255;
		while( i > 0 )
			{
			int amnt = i > dataSize ? dataSize : i;
			os.write( amnt );
			i -= amnt;
			os.write( buf, j, amnt );
			j += amnt;
			}
		os.write( 0 );
		}
	
	protected static byte[] readData( InputStream is ) throws IOException, GIFException
		{
		ByteArrayOutputStream os = new ByteArrayOutputStream();
		
		while( true )
			{
			int amnt = read( is );
			if( amnt == 0 ) break;
			byte[] buf = new byte[ amnt ]; // leaky!
			int amntRed = is.read( buf );
			if( amntRed != amnt )
				throw new GIFException( "short byte[] read " + amntRed + '/' + amnt );
			os.write( buf );
			}
		
		return os.toByteArray();
		}
	}