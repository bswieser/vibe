import java.io.*;

/*
	This block is like the data block - it has
	preceeding block size and block terminators.
*/
public class GIFCommentBlock extends GIFBlock
	{
	public static final int NO_DISPOSAL = 0;
	public static final int IN_PLACE = 1;
	public static final int RESTORE_TO_BACKGROUND = 2;
	public static final int RESTORE_TO_PREVIOUS = 3;
	
	final static int extensionIntroducer = 0x21;
	final static int commentLabel = 0xFE;
	
	byte[] comment;
	
	public void setComment( String s )
		{
		setComment( s.getBytes() );
		}
	
	public void setComment( byte[] buf )
		{
		comment = buf;
		}
		
	public byte[] getComment()
		{
		return comment;
		}
	
	public int getCommentLength()
		{
		return comment.length;
		}
		
	public void write( OutputStream os ) throws IOException
		{
		os.write( extensionIntroducer );
		os.write( commentLabel );
		
		writeData( os, comment );
		
		}
	}