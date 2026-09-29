import java.io.*;

public class GIFTrailerBlock extends GIFBlock
	{
	static Rule rule = new Rule( Rule.FIXED );
	
	public static int eod = 0x3B;
	
	public void write( OutputStream os ) throws IOException
		{
		os.write( eod );
		}
		
	public static Rule getRule()
		{
		return rule;
		}
	}