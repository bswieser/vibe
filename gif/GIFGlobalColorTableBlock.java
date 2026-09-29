
public class GIFGlobalColorTableBlock extends GIFColorTableBlock
	{
	static Rule rule = new Rule( Rule.AFTER, GIFLogicalScreenDescriptorBlock.class );
	
	public GIFGlobalColorTableBlock( GIFColorTableBlock ctb )
		{
		super( ctb.ct );
		}
	
	public static Rule getRule()
		{
		return rule;
		}
	
	}