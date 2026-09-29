import java.util.*;
import java.io.*;

public class Plotter
	{
	int width;
	int height;
	Primary8ColorTable ct;
	
	public Plotter( int width, int height )
		{
		this.width = width;
		this.height = height;
		Primary8ColorTable ct = new Primary8ColorTable();
		}
	
	public Graphics doPlot( PlotSet ps )
		{
		Graphics g = new Graphics( width, height );
		g.fillRect( ct.WHITE, 0, 0, width-1, height-1 );
		
		double xRange = ps.getXRange();
		double yRange = ps.getYRange();
		double xMin = ps.getXMin();
		double xMax = ps.getXMax();
		double yMin = ps.getYMin();
		double yMax = ps.getYMax();
		
		for( Enumeration keys = ps.getPlotIds(); keys.hasMoreElements(); )
			{
			int last_x=0;
			int last_y=0;
			int id = ((Int)keys.nextElement()).getValue();
			Enumeration e = ps.getPlotPoints(id);
			if( e.hasMoreElements() )
				{
				PlotPoint p = (PlotPoint)e.nextElement();
				double x = (double)width * ( p.getX() - xMin ) / xRange;
				double y = (double)height * ( p.getY() - yMin ) / yRange;
				 last_x = (int)Math.floor( x );
				 last_y = height - (int)Math.floor(y);
				}
			while( e.hasMoreElements() )
				{
				PlotPoint p = (PlotPoint)e.nextElement();
				double x = (double)width * ( p.getX() - xMin ) / xRange;
				double y = (double)height * ( p.getY() - yMin ) / yRange;
				int _x = (int)Math.floor( x );
				int _y = height - (int)Math.floor(y);
				g.drawLine( id, last_x, last_y, _x, _y ); // BSW id, color...
				last_x = _x;
				last_y = _y;
				}
			}
		
		return g;
		}
	
	public void test( PlotSet ps )
		{
		Graphics g = doPlot( ps );
		
		GIFHeaderBlock hb = new GIFHeaderBlock();
		GIFLogicalScreenDescriptorBlock lsd = new GIFLogicalScreenDescriptorBlock();
		GIFColorTableBlock ctb = new GIFColorTableBlock();
		GIFImageDescriptorBlock idb = new GIFImageDescriptorBlock();
		GIFImageBlock db = new GIFImageBlock();
		GIFTrailerBlock tbe = new GIFTrailerBlock();
		
		lsd.setHeight( g.getHeight() );
		lsd.setWidth( g.getWidth() );
		ctb.setColorTable( ct );
		lsd.setGlobalColorTable( true );
		lsd.setGlobalColorTableSize( ctb.getColorTableSize() );
		idb.setHeight( g.getHeight() );
		idb.setWidth( g.getWidth() );
		db.setImage( g );
		db.setColorTable( ct );
		
		ByteArrayOutputStream os = new ByteArrayOutputStream();
		
		try {
			hb.write( os );
			lsd.write( os );
			ctb.write( os );
			idb.write( os );
			db.write( os );
			tbe.write( os );
			
			File f = new File( "test.gif" );
			FileOutputStream fos = new FileOutputStream( f );
			fos.write( os.toByteArray() );
			fos.close();
			
			System.out.println( ""+os.size()+" "+(g.getSize()+(ct.getSize()*3)) );
			} catch( IOException ignored ) { }
		}
	}