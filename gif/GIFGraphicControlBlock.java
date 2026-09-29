import java.io.*;

/*
	This block is like the data block - it has
	preceeding block size and block terminators.
	
	This block MUST go before the image descriptor.
	
*/
public class GIFGraphicControlBlock extends GIFBlock
	{
	static Rule rule = new Rule( Rule.BEFORE, GIFImageDescriptorBlock.class );
	
	public static final int NO_DISPOSAL = 0;
	public static final int IN_PLACE = 1;
	public static final int RESTORE_TO_BACKGROUND = 2;
	public static final int RESTORE_TO_PREVIOUS = 3;
	
	final int extensionIntroducer = 0x21;
	final int graphicControlLabel = 0xF9;
	
	final int blockSize = 4;
	int fields;
	int delayTime;
	int transparentColorIndex;
	
	public static Rule getRule()
		{
		return rule;
		}
		
	public void setFields( int fields )
		{
		this.fields = fields;
		}
		
	public void setDisposalMethod( int i )
		{
		// bits 543 00011100 m 11100011
		fields &= 0xE3;
		fields |= ( i & 0x7 ) << 2;
		}
	
	public int getDisposalMethod()
		{
		return (fields >> 2) & 0x7;
		}
		
	public void setUserInputFlag( boolean b )
		{
		// bit 2
		if(!b)
			{
			fields &= 0xFD;
			}
		else
			{
			fields |= 0x02;
			}
		}
	public boolean getUserInputFlag()
		{
		return 0 != (fields & 0x2);
		}
	
	public void setTransparentColorFlag( boolean b )
		{
		// bit 1
		if(!b)
			{
			fields &= 0xFE;
			}
		else
			{
			fields |= 0x01;
			}
		}
	public boolean getTransparentColorFlag()
		{
		return 0 != (fields & 0x1);
		}
	
	public void setDelayTime( int i )
		{
		delayTime = i;
		}
	public int getDelayTime() {
		return delayTime;
		}
	
	public void setTransparentColorIndex( int i )
		{
		transparentColorIndex = i;
		}
	public int getTransparentColorIndex()
		{
		return transparentColorIndex;
		}
	
	public void write( OutputStream os ) throws IOException
		{
		os.write( extensionIntroducer );
		os.write( graphicControlLabel );
		os.write( blockSize );
		os.write( fields );
		writeInt( os, delayTime );
		os.write( transparentColorIndex );
		os.write( 0 );
		}
	}