public class Graphics
	{
	int width;
	int height;
	byte pixels[];
	int color; // really a color index
	
	public Graphics( int width, int height )
		{
		this.width = width;
		this.height = height;
		pixels = new byte[ width*height ];
		}
	
	public int getHeight() { return height; }
	public int getWidth() { return width; }
	
	public int getSize()	
		{
		return pixels.length;
		}
		
	public int _getPixel( int idx )
		{
		return pixels[idx] & 0xFF;
		}
		
	public void _setPixel( int idx, int i )
		{
		pixels[idx] = (byte)i;
		}
		
	public int getPixel( int x, int y )
		{
		return pixels[ y * width + x ] & 0xFF;
		}
	
	public void setPixel( int p, int x, int y )
		{
		pixels[ y * width + x ] = (byte)p;
		}
	
	public void setPixel( int x, int y )
		{
		setPixel( color, x, y );
		}
	
	/**
		DrawLine.
		
		@param byte p the color
		@param int xP start x
		@param int yP start y
		@param int xQ end x
		@param int yQ end y
	*/	
	public void drawLine( int p, int xP, int yP, int xQ, int yQ )
		{
		int x = xP, y = yP, D = 0, HX = xQ - xP, HY = yQ - yP,
			c, M, xInc = 1, yInc = 1;
		if( HX < 0 ) { xInc = -1; HX = -HX; }
		if( HY < 0 ) { yInc = -1; HY = -HY; }
		if( HY <= HX )
			{
			c = HX << 1; M = HY << 1;
			while(true)
				{
				setPixel( p, x, y );
				if( x == xQ ) break;
				x += xInc;
				D += M;
				if( D > HX)
					{
					y += yInc;
					D -= c;
					}
				}
			}
		else
			{
			c = HY << 1; M = HX << 1;
			while(true)
				{
				setPixel( p, x, y );
				if( y == yQ ) break;
				y += yInc;
				D += M;
				if( D > HY ) 
					{
					x += xInc;
					D -= c;
					}
				}
			}
		}
	
	public void drawLine( int xP, int yP, int xQ, int yQ )
		{
		drawLine( color, xP, yP, xQ, yQ );
		}
	
	public void fillRect( int p, int xP, int yP, int xQ, int yQ )
		{
		for( int x = xP; x <= xQ; x++ )
			for( int y = yP; y <= yQ; y++ )
				setPixel( p, x, y );
		}
		
	public int getColor()
		{
		return color;
		}
		
	public int setColor( int p )
		{
		int old = color;
		color = p;
		return old;
		}
		
	}