#!/bin/bash
# Собирает nexmouse.dll. Нужен x86_64-w64-mingw32-gcc.
set -e; cd "$(dirname "$0")"; x86_64-w64-mingw32-gcc -O2 -Wall -Wextra -Wno-misleading-indentation -shared -s -static-libgcc -o "${1:-nexmouse.dll}" nexmouse.c -luser32 -Wl,--dynamicbase,--nxcompat -Wl,--no-insert-timestamp
