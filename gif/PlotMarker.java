public class PlotMarker implements Plottable
	{
	public static final int ALONG_X=+1;
	public static final int ALONG_Y=-1;
	
	protected int orientation;
	protected double value;
	
	public PlotMarker()
		{
		orientation = ALONG_X;
		value = 0;
		}
	
	public PlotMarker( int orientation )
		{
		this.orientation = orientation;
		value = 0;
		}
	
	public PlotMarker( double value )
		{
		orientation = ALONG_X;
		this.value = value;
		}
		
	public PlotMarker( double value, int orientation )
		{
		this.orientation = orientation;
		this.value = value;
		}
	
	public int getOrientation() { return orientation; }
	public double getValue() { return value; }
	
	public String toString()
		{
		return ( orientation == ALONG_X ? "Y=" : "X=" ) + value;
		}
	}