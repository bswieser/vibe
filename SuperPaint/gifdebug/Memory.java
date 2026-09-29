

package omdi.util;

/*
	File:	Memory.java
	Author:	B. Wieser
	Date:	xx.xx.xx
	Rev:	1.1
	
	(C) 1998 Octavian Micro Development Inc.
	All rights reserved.
	
	- headers and copyright notice must remain intact
	
	2001.07.24	BSW	added stream methods - though these are redundent
					with DataInput/DataOutput - it means I do not
					need a temp buffer or guaranty of inherritence
*/

/**
	A class for byte manipulation.
	
	The basic memory copy, compare, set, etc.
	plus network-byte-order internment/externment.
	
	(Gee I wish I had an unsigned.)
	
	<BR>	
	<BR>License: <a href=http://www.octavian.com/legacy/license_A.html>class A</a>
	<BR>Source: <a href=http://www.octavian.com/legacy/omdi/util/Memory.java>download</a>
	<BR>Object: none
*/

public class Memory
	{
	/**
		Return equality of two byte arrays.
		
		@param ma array a
		@param mb array b
		@return true if equal, false if not equal
	*/
	public static final boolean memcmp( byte[] ma, byte[] mb )
		{
		if( ma.length != mb.length ) return false;
		for( int i = 0; i < ma.length; i++ )
			{
			if( ma[i] != mb[i] ) return false;
			}
		return true;
		}
	
	/**
		Copy bytes from b to a.
		
		@param ma destination array
		@param mb source array
		@param ai a offset
		@param bi b offset
		@param amnt number of bytes to copy
	*/
	public static final void memset( byte[] ma, byte[] mb, int ai, int bi, int amnt )
		{
		if( ma == null || mb == null )
			throw new IllegalArgumentException();
		
		while( --amnt >= 0 )
			{
			ma[ai++] = mb[bi++];
			}
		}
		
	/**
		Return a substring of src.
		
		@param src source array of bytes
		@param start starting index (offset into source array)
		@param amnt number of bytes to duplicate
		@return the duplicate sub array
	*/
	public static final byte[] memmem( byte[] src, int start, int amnt ) 
		{
		if( src == null ) throw new IllegalArgumentException();
		if( (start+amnt) > src.length ) throw new IllegalArgumentException();
		byte[] result = new byte[ amnt ];
		for( int i = 0; i < amnt; i++ )
			{
			result[i] = src[i+start];
			}
		return result;
		}
	
	static byte shiftab[] =
		{
		0, 8, 16, 24, 32, 40, 48, 56
		};
	
	public static int longToBytes( long i, byte[] ba, int offset )
		{
		if( ba == null ) throw new IllegalArgumentException();
		
		for( int j = 0; j < 8; j++ )
			ba[offset+j] = (byte)(( i >>> shiftab[7-j] )&0xFF);
		
		return 8;
		}
	
	public static long bytesToLong( byte[] ba, int offset )
		{
		if( ba == null ) throw new IllegalArgumentException();
		
		long i = 0;
		for( int j = 0; j < 8; j++ )
			i |= ( (long)ba[offset+7-j] << shiftab[j] ) & ( 0xFFL << shiftab[j] );
		return i;
		}
	
	public static int writeLong( long i, java.io.OutputStream os ) throws java.io.IOException
		{
		for( int j = 0; j < 8; j++ )
			os.write((int)(( i >>> shiftab[7-j] )&0xFF));
		return 8;
		}
	
	public static long readLong( java.io.InputStream is ) throws java.io.IOException
		{
		long i = 0;
		for( int j = 7; j >= 0; j-- )
			{
			int b = is.read();
			if( b == -1 )
				throw new java.io.IOException( "short read" );
			i |= ( (long)b << shiftab[j] ) & ( 0xFFL << shiftab[j] );
			}
		return i;
		}
		
	public static int doubleToBytes( double d, byte[] ba, int offset )
		{
		return longToBytes( Double.doubleToLongBits( d ), ba, offset );	
		}
	
	public static double bytesToDouble( byte[] ba, int offset )
		{
		return Double.longBitsToDouble( bytesToLong( ba, offset ) );
		}
		
	public static int writeDouble( double d, java.io.OutputStream os ) throws java.io.IOException
		{
		return writeLong( Double.doubleToLongBits( d ), os );	
		}
	
	public static double readDouble( java.io.InputStream is ) throws java.io.IOException
		{
		return Double.longBitsToDouble( readLong( is ) );
		}
	
	// int manipulators
	public static int intToBytes( int i, byte[] ba, int offset )
		{
		if( ba == null ) throw new IllegalArgumentException();
		
		for( int j = 0; j < 4; j++ )
			ba[offset+j] = (byte)(( i >>> shiftab[3-j] )&0xFF);
		
		return 4;
		}
	
	public static int bytesToInt( byte[] ba, int offset )
		{
		if( ba == null ) throw new IllegalArgumentException();
		
		int i = 0;
		for( int j = 0; j < 4; j++ )
			i |= ( (int)ba[offset+3-j] << shiftab[j] ) & ( 0xFF << shiftab[j] );
		return i;
		}
	
	public static int writeInt( int i, java.io.OutputStream os ) throws java.io.IOException
		{
		for( int j = 0; j < 4; j++ )
			os.write(( i >>> shiftab[3-j] )&0xFF);
		return 4;
		}
	
	public static int readInt( java.io.InputStream is ) throws java.io.IOException
		{
		int i = 0;
		for( int j = 3; j >= 0; j-- )
			{
			int b = is.read();
			if( b == -1 )
				throw new java.io.IOException( "short read" );
			i |= ( b << shiftab[j] ) & ( 0xFF << shiftab[j] );
			}
		return i;
		}
		
	public static int floatToBytes( float d, byte[] ba, int offset )
		{
		return intToBytes( Float.floatToIntBits( d ), ba, offset );
		}
	
	public static float bytesToFloat( byte[] ba, int offset )
		{
		return Float.intBitsToFloat( bytesToInt( ba, offset ) );
		}
	
	public static int writeFloat( float d, java.io.OutputStream os ) throws java.io.IOException
		{
		return writeInt( Float.floatToIntBits( d ), os );
		}
	
	public static float readFloat( java.io.InputStream is ) throws java.io.IOException
		{
		return Float.intBitsToFloat( readInt( is ) );
		}
	
	public static int shortToBytes( short s, byte[] ba, int offset )
		{
		ba[offset] = (byte)((s >>> 8) & 0xFF);
		ba[offset+1] = (byte)(s & 0xFF);
		return 2;
		}
	
	public static short bytesToShort( byte[] ba, int offset )
		{
		short s;
		s = (short)( ( ba[offset] << 8 ) & 0xFF00 );
		s |= (short)( ba[offset+1] & 0xFF );
		return s;
		}
	
	public static int writeShort( short s, java.io.OutputStream os ) throws java.io.IOException
		{
		os.write((s >>> 8) & 0xFF);
		os.write(s & 0xFF);
		return 2;
		}
	
	public static short readShort( java.io.InputStream is ) throws java.io.IOException
		{
		int b = is.read();
		if( b == -1 )
			throw new java.io.IOException( "short read" );
		short s = (short)( (b << 8 ) & 0xFF00 );
		b = is.read();
		if( b == -1 )
			throw new java.io.IOException( "short read" );
		s |= (short)( b & 0xFF );
		return s;
		}
	}