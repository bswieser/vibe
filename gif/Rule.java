public class Rule
	{
	public static final int AFTER = 1;
	public static final int FIXED = 2;
	public static final int BEFORE = 3;
	
	protected int type;
	protected Object data;
	
	public Rule( int type, Object data )
		{
		this.type = type;
		this.data = data;
		}
		
	public Rule( int type )
		{
		this.type = type;
		this.data = null;
		}
	
	public int getType() { return type; }
	public Object getData() { return data; }
	}