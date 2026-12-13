// React context carrying "this message is still streaming" down to fenced-block
// custom renderers. Needed because Streamdown's remend auto-closes an open
// fence for parsing, so a CustomRenderer's `isIncomplete` prop is false even
// while the block is mid-stream; the only trustworthy completeness signal is
// the run state, which the panel owns. MessageParts also provides this flag
// to tool cards so a restored partial run cannot show a running tool.
import { createContext } from 'react';

export const PartStreamingContext = createContext(false);
