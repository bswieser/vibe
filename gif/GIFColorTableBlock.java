/*
	This can be used for either Global or Local color tables.

*/
import java.io.*;

public class GIFColorTableBlock extends GIFBlock
	{
	protected ColorTable ct;
	
	public GIFColorTableBlock()
		{
		this.ct = null;
		}
		
	public GIFColorTableBlock( ColorTable ct )
		{
		this.ct = ct;
		}
		
	public void setColorTable( ColorTable ct )
		{
		this.ct = ct;
		//
		}
	
	public ColorTable getColorTable()
		{
		return ct;
		}
		
	public int getColorTableSize()
		{
		return ct.getBits()-1;
		}
	
	public void write( OutputStream os ) throws IOException
		{
		for( int i = 0; i < (1<<ct.getBits()); i++ )
			{
			os.write( ct.getRed(i) );
			os.write( ct.getGreen(i) );
			os.write( ct.getBlue(i) );
			}
		}
	}