import java.util.*;

public class PlotSet
	{
	protected Vector plottables;
	protected IVector plotids;
	protected double minX;
	protected double maxX;
	protected double minY;
	protected double maxY;
	
	public PlotSet()
		{
		plottables = new Vector();
		}
	
	public void addPlottable( Plottable p )
		{
		if( p instanceof PlotPoint )
			addPlotPoint( (PlotPoint)p );
		else if( p instanceof PlotMarker )
			addPlotMarker( (PlotMarker)p );
		}
	
	public void addPlotId( int id )
		{
		if( !plotids.contains( id ) )
			plotids.add( id );
		}
		
	public void addPlotPoint( PlotPoint p )
		{
		plottables.addElement( p );
		addPlotId( p.getID() );
		double x = p.getX();
		double y = p.getY();
		if( x < minX ) minX = x;
		if( x > maxX ) maxX = x;
		if( y < minY ) minY = y;
		if( y > maxY ) maxY = y;
		}
	
	public void addPlotMarker( PlotMarker p )
		{
		plottables.addElement( p );
		double v = p.getValue();
		if( p.getOrientation() == p.ALONG_X )
			{
			if( v < minY ) minY = v;
			if( v > maxY ) maxY = v;
			}
		else // along y
			{
			if( v < minX ) minX = v;
			if( v > maxX ) maxX = v;
			}
		}
	
	public double getXRange()
		{
		return maxX-minX;
		}
	
	public double getYRange()
		{
		return maxY-minY;
		}
	
	public double getXMin() { return minX; }
	public double getYMin() { return minY; }
	public double getXMax() { return maxX; }
	public double getYMax() { return maxY; }
	/**
		Return only the markers in the set.
	*/
	public Enumeration getMarkers()
		{
		return new Enumeration()
			{
			int idx = 0;
			int x = plottables.size();
			public boolean hasMoreElements()
				{
				while( idx < x && !( plottables.get( idx ) instanceof PlotMarker ) )
					{
					idx++;
					}
				return idx < x;
				}
			public Object nextElement()
				{
				Object p=null;
				while( idx < x && !( (p=plottables.get( idx )) instanceof PlotMarker ) )
					{
					idx++;
					}
				return ( idx < x ) ? plottables.get( idx++ ) : null;
				}
			};
		}
	
	/**
		Return only the plot points of given id.
	*/
	public Enumeration getPlotPoints( int id )
		{
		final int fId = id;
		return new Enumeration()
			{
			int id = fId;
			int idx = 0;
			int x = plottables.size();
			public boolean hasMoreElements()
				{
				while( idx < x && !( plottables.get( idx ) instanceof PlotPoint && ((PlotPoint)plottables.get( idx )).getID()==id ) )
					{
					idx++;
					}
				return idx < x;
				}
			public Object nextElement()
				{
				Object p=null;
				while( idx < x && !( plottables.get( idx ) instanceof PlotPoint && ((PlotPoint)plottables.get( idx )).getID()==id )  )
					{
					idx++;
					}
				return ( idx < x ) ? plottables.get( idx++ ) : null;
				}
			};
		}
	
	public Enumeration getPlotIds()
		{
		return plotids.elements();
		}
		
	}