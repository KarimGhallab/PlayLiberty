# 19: Record the library item's deliberate actions

**Status:** resolved
**Labels:** `enhancement`, `ready-for-agent`

## Outcome

Done. The library item is recorded as a door rather than a play, and the drawing and both records now agree.

- The library drawing: the seven web row play controls went, and the two rows
  that drew a playing state (a transport with a pause, and the equalizer strip) were returned to the resting
  arrangement the component actually renders, with the section notes that measured them rewritten. The mobile
  cards keep their play and pause; a web row now carries the shuffle and the overflow alone.
- The library design: the "holds a play button" claim is gone; "What the
  item deliberately does not carry" names the play and the now-playing cost; the two playing figures in the
  numbers table and the truncation note are corrected to the resting numbers.
- The playlist-header design: the strip's "every item has a
  play button" claim is scoped to the arrangements that draw a play, and "The actions" states that the library
  takes the play away and its column is the shuffle and the overflow alone.

Verification: a grep of both records finds no
item play claim, and the drawing's web rows carry no `.play`, `.transport` or `.bars`. Not committed.
