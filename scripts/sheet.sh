#!/bin/sh
# Several moments on one sheet: scripts/sheet.sh evening wreck wave   (needs `pnpm dev` on port 5210)
PORT=${PORT:-5210} node scripts/look.ts "$@" && node scripts/sheet.ts "$@"
