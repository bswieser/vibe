/* 
	Application1.java

	Author:			Bernhard Wieser
	Description:	
*/

//package gif;
import java.util.*;
import java.io.*;

public class Application1 
{
	public Application1() 
	{
	}

	// Main entry point
	static public void main(String[] args) 
	{
		/*
		//java.awt.Frame f = new java.awt.Frame();
		//f.show();
		//f.hide();
		//GIFSource gs = new GIFSource();
		//f.add( gs );
		//gs.doPlot();
		//gs.doEncode();
		//Glyphs glyphs = new Glyphs();
		//Glyphs.test();
		PlotSet ps = new PlotSet();
		ps.addPlottable( new PlotPoint( 1, 1, 8 ) );
		ps.addPlottable( new PlotPoint( 2, 2, 5 ) );
		ps.addPlottable( new PlotPoint( 1, 3, 4 ) );
		ps.addPlottable( new PlotMarker( 5.5 ) );
		ps.addPlottable( new PlotPoint( 2, 4, 3 ) );
		ps.addPlottable( new PlotPoint( 1, 5, 5 ) );
		ps.addPlottable( new PlotMarker( 6.5 ) );
		
		Plotter p = new Plotter( 100, 100 );
		Graphics g = p.doPlot( ps );
		*/
		try	{
			BufferedInputStream is = new BufferedInputStream ( new FileInputStream( "test.gif" ) );
			Vector v = new GIFController().readGIF( is );
			}
		catch( Throwable t )
			{
			System.err.println( t.toString() );
			}
		}
	
}
