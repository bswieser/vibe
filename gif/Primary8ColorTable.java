

public final class Primary8ColorTable extends ColorTable
	{
	static final int[] _ct = {
		0x000000, // black
		0xFF0000, // red
		0x00FF00, // green
		0x0000FF, // blue
		0xFFFF00, // yellow
		0xFF00FF, // magenta
		0x00FFFF, // cyan
		0xFFFFFF  // white
		};
	public static final int BLACK = 0;
	public static final int RED = 1;
	public static final int GREEN = 2;
	public static final int BLUE = 3;
	public static final int YELLOW = 4;
	public static final int MAGENTA = 5;
	public static final int CYAN = 6;
	public static final int WHITE = 7;
	
	public Primary8ColorTable()
		{
		super( _ct );
		}
	}