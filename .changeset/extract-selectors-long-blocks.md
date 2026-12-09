---
'@supademo/rrweb-snapshot': patch
---

Stop the CSSOM smart merge from freezing the page on inline styles with very long declaration blocks. Finding the selectors in an 880 KB `<style>` tag took over a minute and now takes a few milliseconds.
