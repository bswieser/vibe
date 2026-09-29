
public class GIFLocalColorTableBlock extends GIFColorTableBlock
	{
	static Rule rule = new Rule( Rule.AFTER, GIFImageDescriptorBlock.class );
		
	public GIFLocalColorTableBlock( GIFColorTableBlock ctb )
		{
		super( ctb.ct );
		}
	
	public static Rule getRule()
		{
		return rule;
		}
	}