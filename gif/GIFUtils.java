import java.io.*;

public class GIFUtils
	{
	public static PrintStream out;
	
	static {
		out = System.out;
		}
		
	/**
		Compare two byte arrays for equality
	*/
	public static boolean byteArrayEquals( byte[] a, byte[] b )
		{
		if( a.length == b.length )
			{
			for( int i = 0; i < a.length; i++ )
				{
				if( a[i] != b[i] )
					return false;
				}
			return true;
			}
		return false;
		}
	
	public static boolean byteArrayEquals( byte[] a, byte[] b, int len )
		{
		if( a.length >= len && b.length >= len )
			{
			for( int i = 0; i < len; i++ )
				{
				if( a[i] != b[i] )
					return false;
				}
			return true;
			}
		return false;
		}
	
	public static String toHexString( int i, int j )
		{
		String s = Integer.toHexString( i ).toUpperCase();
		j -= s.length();
		while( j-- > 0 )
			{
			s = "0" + s;
			}
		return "0x"+s;
		}
	
	protected static char getNib( int i )
		{
		i &= 0xF;
		if( i >= 0xA ) return (char)( (int)'A'-0xA+i );
		return (char)( (int)'0'+i );
		}
		
	public static String toHexString( byte[] buf )
		{
		StringBuffer b = new StringBuffer( 1024 );
		for( int i = 0; i < buf.length; i++ )
			{
			int j = buf[i];
			b.append( getNib( j >> 4 ) );
			b.append( getNib( j ) );
			}
		return b.toString();
		}
	}