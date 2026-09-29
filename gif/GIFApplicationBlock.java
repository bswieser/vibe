import java.io.*;

/*
	This block is like the data block - it has
	preceeding block size and block terminators.
*/
public class GIFApplicationBlock extends GIFBlock
	{
	final static int extensionIntroducer = 0x21;
	final static int applicationLabel = 0xFF;
	
	final static int blockSize = 11;
	
	byte[] appId = new byte[8];
	byte[] authCode = new byte[3];
	byte[] data;
	
	public class SizeException extends Exception {
		public SizeException(String s)
			{
			super( s );
			}
		}
		
	public void setApplicationIdentifier( String s ) throws SizeException
		{
		if( s.length() > 8 ) throw new SizeException( "GIF:AppId>8" );
		byte buf[] = s.getBytes();
		int i;
		for( i = 0; i < buf.length; i++ )
			appId[i] = buf[i];
		for( ; i < 8; i++ )
			appId[i] = 0;
		}
	
	public void setAuthenticationCode( byte[] autCode ) throws SizeException
		{
		if( autCode.length > 3 ) throw new SizeException( "GIF:AuthCode>3" );		
		int i;
		for( i = 0; i < autCode.length; i++ )
			authCode[i] = autCode[i];
		for( ; i < 3; i++ )
			authCode[i] = 0;
		}
		
	public void setData( byte[] data )
		{
		this.data = data;
		}
		
	public void write( OutputStream os ) throws IOException
		{
		os.write( extensionIntroducer );
		os.write( applicationLabel );
		
		os.write( blockSize );
		os.write( appId );
		os.write( authCode );
		
		writeData( os, data );
		
		}
	}