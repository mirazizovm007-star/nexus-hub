#!/bin/bash
# Собирает nexmouse.dll и nexkeys.dll. Нужен x86_64-w64-mingw32-gcc.
set -e; cd "$(dirname "$0")"; F="-O2 -Wall -Wextra -Wno-misleading-indentation -shared -s -static-libgcc"; L="-Wl,--dynamicbase,--nxcompat -Wl,--no-insert-timestamp"
x86_64-w64-mingw32-gcc $F -o "${1:-.}/nexmouse.dll" nexmouse.c -luser32 $L
x86_64-w64-mingw32-gcc $F -o "${1:-.}/nexkeys.dll" nexkeys.c -luser32 -lshell32 -lole32 $L
