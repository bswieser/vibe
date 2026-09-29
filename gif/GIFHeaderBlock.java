import java.io.*;

public class GIFHeaderBlock extends GIFBlock
	{
	static Rule rule = new Rule( Rule.FIXED );
	
	static byte[] signature = "GIF".getBytes();
	static byte[] version = "89a".getBytes();
	
	public void write( OutputStream os ) throws IOException
		{
		os.write( signature );
		os.write( version );
		}
	
	public byte[] getVersion()
		{
		return version;
		}
	
	public byte[] getSignature()
		{
		return signature;
		}
	
	public static Rule getRule() { return rule; }
	}