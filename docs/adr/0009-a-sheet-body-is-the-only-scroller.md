# A sheet body is the only scroller

The shared `Sheet` owns the body scroll, so a sheet body cannot hold a virtualized list. The add-track picker and the share account picker map their rows inside the body scroll.

React Native warns when a `FlatList` sits inside a plain `ScrollView` with the same orientation. The development overlay then covers the sheet and intercepts touches, so the rows cannot be pressed and the journeys fail.

A sheet that must virtualize needs the `Sheet` body to stop scrolling and one list to become the body, with its own bounded height.
