public class PlotPoint implements Plottable
	{
	public int id;
	public double x;
	public double y;
	
	public PlotPoint( int id, double x, double y )
		{
		this.id = id;
		this.x = x;
		this.y = y;
		}
	
	public int getID() { return id; }
	public double getX() { return x; }
	public double getY() { return y; }
	
	public String toString()
		{
		return "ID="+id+",X="+x+",Y="+y ;
		}
	}