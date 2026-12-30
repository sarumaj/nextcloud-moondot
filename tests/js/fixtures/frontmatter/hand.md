---
# written by hand, with comments
title: 'Quoted title'   # a comment after
tags: [garden, "plans"]
tag: one two
nested:
  a: 1
  b: [x, y]
anchored: &base hello
again: *base
multi: |
  line one
  line two

# a comment between
number: 0x1F
---
Body
