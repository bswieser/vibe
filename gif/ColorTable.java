
public class ColorTable
	{
	// the color table
	protected byte[] reds;
	protected byte[] greens;
	protected byte[] blues;
	protected int ctSize;
	
	// for default
	protected static final int _space = 51; // 256 / 5
	protected static final int _time = 6*6*6;
	
	/** 
	*/
		{
		reds = new byte[ 256 ];
		greens = new byte[ 256 ];
		blues = new byte[ 256 ];
		}
		
	/**
		Create a color table
	*/
	public ColorTable( String name )
		{
		if( name == null || name.equalsIgnoreCase("default") )
			{
			ctSize = _time;
			int i = 0;
			// mixed colors
			for( int r = 0; r < 6; r++ )
				{
				for( int g = 0; g < 6; g++ )
					{
					for( int b = 0; b < 6; b++ )
						{
						reds[i] = (byte)(r * _space);
						greens[i] = (byte)(g * _space);
						blues[i] = (byte)(b * _space);
						i += 1;
						}
					}
				}
			// 40 left over entries
			}
		else
			{
			ctSize = 0;
			}
		}
	
	/**
		Create empty color table.
	*/
	public ColorTable()
		{
		ctSize = 0;
		}
	
	public ColorTable( int ctSize )
		{
		this.ctSize = ctSize;
		}
	
	/**
		Creates color table given RGB tuples.
	*/
	public ColorTable( int[] rgbs )
		{
		ctSize = rgbs.length;
		for( int i = 0; i < ctSize; i++ )
			{
			setColor( i, rgbs[i] );
			}
		}
	
	public void setColor( int i, int rgb )
		{
		reds[i] = (byte) ((rgb >> 16)&0xFF);
		greens[i] = (byte) ((rgb >> 8)&0xFF);
		blues[i] = (byte) (rgb &0xFF);
		}
		
	public int addColor( int rgb )
		{
		int i = ctSize; ctSize += 1;
		setColor( i, rgb );
		return i;
		}
	
	public int getColor( int i )
		{
		return  ( reds[i] & 0xFF << 16 ) |
			( greens[i] & 0xFF << 8 ) |
			( blues[i] & 0xFF );
		}
	
	public int getRed( int i ) { return reds[i]; }
	public int getGreen( int i ) { return greens[i]; }
	public int getBlue( int i ) { return blues[i]; }
	public void setRed( int i, int r ) { reds[i] = (byte)r; }
	public void setGreen( int i, int g ) { greens[i] = (byte)g; }
	public void setBlue( int i, int b ) { blues[i] = (byte)b; }
	
	public int getSize()
		{
		return ctSize;
		}
		
	public int getBits()
		{
		return (int)( Math.ceil( Math.log( ctSize ) / Math.log( 2 ) ) );
		}
	}