---
"@bake-native/core": patch
---

On iOS, a text bitmap costs less to set up, and its pixels are unchanged. The ink of each character is asked from Core Text once per font and kept (at most 32 fonts and 8,192 non-ASCII characters, under 1 MB). The text is looked up once for a bitmap where it was looked up twice. A paragraph with no underlined run no longer searches its lines for one, and a bitmap drawn without the image renderer no longer builds a renderer format.
