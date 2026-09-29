import java.io.*;
import java.util.*;

public class GIFController extends GIFBlock
	{
	byte[] buf = new byte[256];
	
	public Vector readGIF( InputStream is ) throws IOException, GIFException
		{
		GIFLogicalScreenDescriptorBlock lsd = null;
		GIFGlobalColorTableBlock gct = null;
		Vector v = new Vector();
		v.addElement( readHeader( is ) );
		v.addElement( lsd = readLogicalScreenDescriptor( is ) );
		if( lsd.getGlobalColorTable() )
			{
			gct = readGlobalColorTable( 1<<(lsd.getGlobalColorTableSize()+1), is );
			v.addElement( gct );
			}
		// now the fun
		int i;
		A: while( true )
			{
			switch( i = read( is ) )
				{
				case 0x21: // Extension
					switch( i = read( is ) )
						{
						case 0x01: // GIFTextBlock
							v.addElement( readTextBlock( is ) );
							break;
						case 0xF9: // GIFGraphicControlBlock
							v.addElement( readGraphicControl( is ) ); // preceeds images
							break;
						case 0xFE: // GIFCommentBlock
							v.addElement( readComment( is ) );
							break;
						default:
							throw new GIFException( "Unknown extension " + GIFUtils.toHexString( i, 2 ) );
						}
					break;
				case 0x2C: // GIFImageDescriptorBlock, separator:
					{
					// always followed by a LocalColorTable and then ImageData
					GIFImageBlock ib = new GIFImageBlock();
					GIFImageDescriptorBlock id = null;
					v.addElement( id = readImageDescriptor( is ) );
					if( id.getLocalColorTable() )
						{
						GIFLocalColorTableBlock ctb = readLocalColorTable( 1<<(id.getLocalColorTableSize()+1), is );
						v.addElement( ctb );
						ib.setColorTable( ctb.getColorTable() );
						}
					else
						{
						ib.setColorTable( gct.getColorTable() );
						}
					ib.setImage( new Graphics( id.getWidth(), id.getHeight() ) );
					v.addElement( readImage( ib, is ) );
					}
					break;
				case 0x3B: // GIFTrailerBlock
					GIFUtils.out.println( "GIFTrailerBlock" );
					break A;
				default:
					throw new GIFException( "Unknown TAG " + GIFUtils.toHexString( i, 2 ) );
				}
			}
		
		return v;
		}
		
	public GIFHeaderBlock readHeader( InputStream is ) throws IOException, GIFException
		{
		GIFHeaderBlock hb = new GIFHeaderBlock();
		GIFUtils.out.println( "GIFHeaderBlock" );
		int n;
		n = is.read( buf, 0, 3 );
		if( n != 3 || !GIFUtils.byteArrayEquals( hb.getSignature(), buf, 3 ) )
			throw new GIFException( "Signature not 'GIF'" );
		GIFUtils.out.println( "signature="+new String(hb.getSignature()) );
		n = is.read( buf, 0, 3 );
		if( n != 3 )
			throw new GIFException( "short byte[3] read" );
		GIFUtils.out.println( "version=" +new String(hb.getVersion()) + " # was '" + new String(buf,0,3) + '\'' );
		return hb;
		}
	
	public GIFLogicalScreenDescriptorBlock readLogicalScreenDescriptor( InputStream is ) throws IOException, GIFException
		{
		GIFLogicalScreenDescriptorBlock lsd = new GIFLogicalScreenDescriptorBlock();
		GIFUtils.out.println( "GIFLogicalScreenDescriptorBlock" );
		
		int width = readInt( is ); 
		GIFUtils.out.println( "width=" + width );
		int height = readInt( is ); 
		GIFUtils.out.println( "height=" + height );
		int fields = read( is ); 
		GIFUtils.out.println( "fields=" + GIFUtils.toHexString(fields,2) );
		int backgroundColorIndex = read( is ); 
		GIFUtils.out.println( "bgColorIdx=" + backgroundColorIndex + " # " + GIFUtils.toHexString(backgroundColorIndex,2) );
		int aspectRatio = read( is ); 
		GIFUtils.out.println( "aspectRatio=" + aspectRatio );
		
		// validate
		
		lsd.setWidth( width );
		lsd.setHeight( height );
		lsd.setFields( fields );
		lsd.setBackgroundColorIndex( backgroundColorIndex );
		lsd.setAspectRatio( aspectRatio );
		
		return lsd;
		}
	
	public GIFColorTableBlock readColorTable( int size, InputStream is )throws IOException, GIFException
		{
		ColorTable ct = new ColorTable( size );
		for( int i = 0; i < size; i++ )
			{
			int red = read( is ); ct.setRed( i, red );
			int green = read( is ); ct.setGreen( i, green );
			int blue = read( is ); ct.setBlue( i, blue );
			GIFUtils.out.println( "["+i+"] "+GIFUtils.toHexString( ct.getColor(i),6 )+" # ["+GIFUtils.toHexString(i,2)+']' );
			}
		return new GIFColorTableBlock( ct );
		}
	
	public GIFGlobalColorTableBlock readGlobalColorTable( int size, InputStream is ) throws IOException, GIFException
		{
		GIFUtils.out.println( "GIFGlobalColorTableBlock" );
		return new GIFGlobalColorTableBlock( readColorTable( size, is ) );			
		}
	
	public GIFLocalColorTableBlock readLocalColorTable( int size, InputStream is ) throws IOException, GIFException
		{
		GIFUtils.out.println( "GIFLocalColorTableBlock" );
		return new GIFLocalColorTableBlock( readColorTable( size, is ) );			
		}
		
	public GIFImageDescriptorBlock readImageDescriptor( InputStream is ) throws IOException, GIFException
		{
		GIFImageDescriptorBlock id = new GIFImageDescriptorBlock();
		GIFUtils.out.println( "GIFImageDescriptorBlock" );
		
		int left = readInt( is ); GIFUtils.out.println( "left="+left );
		int top = readInt( is ); GIFUtils.out.println( "top="+top );
		int width = readInt( is ); GIFUtils.out.println( "width="+width );
		int height = readInt( is ); GIFUtils.out.println( "height="+height );
		int fields = read( is ); GIFUtils.out.println( "fields="+GIFUtils.toHexString( fields, 2 ) );
		
		// validate
		
		id.setLeft( left );
		id.setTop( top );
		id.setWidth( width );
		id.setHeight( height );
		id.setFields( fields );
		
		
		return id;
		}
	
	public GIFCommentBlock readComment( InputStream is ) throws IOException, GIFException
		{
		GIFCommentBlock cb = new GIFCommentBlock();
		GIFUtils.out.println( "GIFCommentBlock" );
		cb.setComment( readData( is ) ); 
		GIFUtils.out.println( "commentLength=" + cb.getCommentLength() );
		GIFUtils.out.println( "comment=" + java.net.URLEncoder.encode( new String( cb.getComment() ) ) + " # URLEncoded" );
		return cb;
		}
	
	public GIFGraphicControlBlock readGraphicControl( InputStream is ) throws IOException, GIFException
		{
		GIFGraphicControlBlock gc = new GIFGraphicControlBlock();
		GIFUtils.out.println( "GIFGraphicControlBlock" );
		
		int i;
		if( 4 != ( i = read( is ) ) )
			throw new GIFException( "GCB size is " + i + " not 4" );
		int fields = read( is ); GIFUtils.out.println( "fields="+GIFUtils.toHexString(fields,2) );
		int delayTime = readInt( is ); GIFUtils.out.println( "delay="+delayTime );
		int transparentColorIndex = read( is ); GIFUtils.out.println( "acColorIdx="+GIFUtils.toHexString(fields,2) );
		
		// always read the end
		if( 0 != ( i = read( is ) ) )
			throw new GIFException( "GCB not terminated " + i );
			
		// validate
		
		gc.setFields( fields );
		gc.setDelayTime( delayTime );
		gc.setTransparentColorIndex( transparentColorIndex );
		
		return gc;
		}
		
		
		
	public GIFTextBlock readTextBlock( InputStream is ) throws IOException, GIFException
		{
		GIFTextBlock tb = new GIFTextBlock();
		GIFUtils.out.println( "GIFTextBlock" );
		
		int i;
		if( 12 != ( i = read( is ) ) )
			throw new GIFException( "TB size is " + i + " not 12" );
			
		int left = readInt( is ); GIFUtils.out.println( "left="+left );
		int top = readInt( is ); GIFUtils.out.println( "top="+top );
		int width = readInt( is ); GIFUtils.out.println( "width="+width );
		int height = readInt( is ); GIFUtils.out.println( "height="+height );
		
		int cellWidth = read( is ); GIFUtils.out.println( "cellWidth="+cellWidth );
		int cellHeight = read( is ); GIFUtils.out.println( "cellHeight="+cellHeight );
		int foreColor = read( is ); GIFUtils.out.println( "foreColor="+foreColor+" # "+GIFUtils.toHexString(foreColor,2) );
		int backColor = read( is ); GIFUtils.out.println( "backColor="+backColor+" # "+GIFUtils.toHexString(backColor,2) );
		
		byte[] text = readData( is );  GIFUtils.out.println( "textLength="+text.length );
		GIFUtils.out.println( "text=" + java.net.URLEncoder.encode( new String( text ) ) );
		
		// validate
		
		tb.setLeft( left );
		tb.setTop( top );
		tb.setWidth( width );
		tb.setHeight( height );
		tb.setCellWidth( cellWidth );
		tb.setCellHeight( cellHeight );
		tb.setForeColorIndex( foreColor  );
		tb.setBackColorIndex( backColor );
		tb.setText( text );
		
		return tb;
		}
	
	public GIFImageBlock readImage( GIFImageBlock ib, InputStream is ) throws IOException, GIFException
		{
		GIFUtils.out.println( "GIFImageBlock" );
		
		int initBits = read( is ); GIFUtils.out.println( "initBits="+initBits );
		byte[] data = readData( is ); GIFUtils.out.println( "imageLength="+data.length );
		GIFUtils.out.println( "image="+GIFUtils.toHexString(data) );
		
		ib.setData( data );
		
		return ib;
		}
		
	}