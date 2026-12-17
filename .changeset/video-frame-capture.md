---
"@supademo/rrweb-snapshot": patch
---

Add a `recordVideoFrames` option that saves the visible frame of each video, or the bounds and skip reason when it's cross-origin or masked

Positions (`rr_x`, `rr_y`, `rr_iframe_x`, `rr_iframe_y`) and `rr_inViewport` are now measured from the top frame, for canvases too. Consumers that add the iframe's position themselves should now only do it for cross-origin iframes, which have `rr_src`.
