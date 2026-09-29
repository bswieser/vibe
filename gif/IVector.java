
import java.util.*;

public class IVector
	{
	static final int GROW_SIZE = 4;
	
	int top = 0;
	int[] iv = new int[GROW_SIZE];
	
	public boolean contains( int i )
		{
		for( int j = 0; j < top; j++ )
			if( iv[j] == i ) return true;
		return false;
		}
	
	public void add( int i )
		{
		if( top == iv.length )
			{
			// grow and copy
			int[] _iv = new int[iv.length+GROW_SIZE];
			for( int j = 0; j < iv.length; j++ )
				_iv[j] = iv[j];
			iv = _iv;
			}
		iv[top++] = i;
		}
	
	public Enumeration elements()
		{
		return new Enumeration()
			{
			Int i = new Int(0);
			int idx = 0;
			public boolean hasMoreElements()
				{
				return idx < top;
				}
			public Object nextElement()
				{
				if( idx < top ) return null;
				i.setValue( iv[idx++] );
				return i;
				}
			};
		}
	}