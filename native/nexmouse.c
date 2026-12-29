// Помощник для простой мыши (Rapoo): своя скорость указателя и свои действия кнопок.
// Работает в отдельном потоке внутри NEXUS HUB. Перехват кнопок стоит, только пока в руке нужная мышь.
#define WIN32_LEAN_AND_MEAN
#define _WIN32_WINNT 0x0601
#include <windows.h>
#include <stdint.h>
#include <wchar.h>
#include <stddef.h>
#define API __declspec(dllexport)
enum { M_ACT = WM_APP + 1, M_SPEED, M_BASE, M_FIRE, M_FREE, M_QUIT };
enum { MAXSTEP = 512, KNOWN = 24, LOGN = 256 };
typedef struct { uint16_t kind, code; uint32_t wait; } Step;            // kind: 0 нажать, 1 отпустить, 2 кнопка мыши (код = флаг)
typedef struct { int idx, on, repeat, n; Step s[1]; } Act;               // on=1 и n=0: кнопка отключена
typedef struct { uint32_t us, kind, code, dev; } Ev;                     // журнал для проверки
static HANDLE th, ready; static DWORD tid; static HWND wnd; static HHOOK hook; static HINSTANCE self; static wchar_t want[64];
static struct { HANDLE h; int mine, st; } dev[KNOWN]; static int devn, moved; static HANDLE other;
static HANDLE act; static int mine, own, ownV = 10, base = 10, applied; static Act *acts[3]; static volatile LONG held[3], playing;
static DWORD seen[3], raw[3], pressT[3]; static int pressM[3]; static volatile LONG cnt[10]; static Ev lg[LOGN]; static volatile LONG lgn; static int logOn; static LARGE_INTEGER fq, t0;
static uint32_t us(void) { LARGE_INTEGER t; QueryPerformanceCounter(&t); return (uint32_t)((t.QuadPart - t0.QuadPart) * 1000000 / fq.QuadPart); }
static void note(uint32_t k, uint32_t c, uint32_t d) { if (!logOn) return; LONG i = InterlockedIncrement(&lgn) - 1; Ev *e = &lg[i % LOGN]; e->us = us(); e->kind = k; e->code = c; e->dev = d; }

static int getSpeed(void) { int v = 10; SystemParametersInfoW(SPI_GETMOUSESPEED, 0, &v, 0); return v; }
static void setSpeed(int v, int save) { SystemParametersInfoW(SPI_SETMOUSESPEED, 0, (PVOID)(INT_PTR)v, save ? SPIF_UPDATEINIFILE | SPIF_SENDCHANGE : 0); }
static void speed(void) {
  int need = mine && own;
  if (need && !applied) { base = getSpeed(); applied = ownV; setSpeed(ownV, 0); }
  else if (need && applied != ownV) { applied = ownV; setSpeed(ownV, 0); }
  else if (!need && applied) { if (getSpeed() == applied && base != applied) setSpeed(base, 0); applied = 0; }   // человек сам поменял скорость: его выбор важнее
}
static int which(WPARAM w, DWORD data) { return w == WM_MBUTTONDOWN || w == WM_MBUTTONUP ? 0 : w == WM_XBUTTONDOWN || w == WM_XBUTTONUP ? (HIWORD(data) == XBUTTON1 ? 1 : 2) : -1; }
static LRESULT CALLBACK onMouse(int code, WPARAM w, LPARAM l) {
  if (code != HC_ACTION || w == WM_MOUSEMOVE || w == WM_MOUSEWHEEL) return CallNextHookEx(NULL, code, w, l);
  const MSLLHOOKSTRUCT *m = (const MSLLHOOKSTRUCT *)l; int i = which(w, m->mouseData);
  if (i < 0 || (m->flags & LLMHF_INJECTED)) return CallNextHookEx(NULL, code, w, l);
  int down = w == WM_MBUTTONDOWN || w == WM_XBUTTONDOWN; note(down ? 10 : 11, i, mine);
  if (down) { seen[i] = GetTickCount(); int m1 = seen[i] - pressT[i] < 100 ? pressM[i] : mine;   // Windows сначала говорит, какая мышь нажата, и только потом спрашивает разрешения
    if (m1 && acts[i]) { InterlockedExchange(&held[i], 1); InterlockedIncrement(&cnt[3]); PostMessageW(wnd, M_FIRE, i, 0); return 1; } }
  else if (InterlockedExchange(&held[i], 0)) { PostMessageW(wnd, M_FREE, 0, 0); return 1; }                    // нажатие забрали, значит и отпускание наше
  return CallNextHookEx(NULL, code, w, l);
}
static void hooks(void) {
  int need = mine && (acts[0] || acts[1] || acts[2]);
  if (need && !hook) { hook = SetWindowsHookExW(WH_MOUSE_LL, onMouse, self, 0); if (hook) InterlockedIncrement(&cnt[4]); }
  else if (!need && hook && !held[0] && !held[1] && !held[2]) { UnhookWindowsHookEx(hook); hook = NULL; }
  cnt[2] = hook != NULL;
}
static void turn(HANDLE h, int m) { act = h; other = NULL; if (m == mine) return; mine = m; cnt[1] = m; InterlockedIncrement(&cnt[5]); note(20, m, 0); speed(); hooks(); }
// Статистика: щелчки, путь и время работы каждой мыши. Считается, только пока её включили. Клавиатуры не касается.
typedef struct { wchar_t name[200]; uint32_t btn[5], wheel, ms, pad; double way; } Stat;
enum { STATS = 16 }; static Stat stat[STATS]; static DWORD statT[STATS]; static int statN; static volatile LONG statOn; static CRITICAL_SECTION cs;
static int statOf(const wchar_t *name) { int i; EnterCriticalSection(&cs); for (i = 0; i < statN; i++) if (!wcsncmp(stat[i].name, name, 199)) break; if (i == statN) { if (statN < STATS) { ZeroMemory(&stat[i], sizeof(Stat)); wcsncpy(stat[i].name, name, 199); statT[i] = 0; statN++; } else i = -1; } LeaveCriticalSection(&cs); return i; }
static void tally(int i, const RAWMOUSE *m) {
  if (i < 0) return; DWORD t = GetTickCount(), gap = t - statT[i]; USHORT f = m->usButtonFlags; Stat *s = &stat[i]; EnterCriticalSection(&cs);
  if (statT[i] && gap < 10000) s->ms += gap; statT[i] = t ? t : 1;                                             // пауза дольше 10 секунд: мышь не в руке
  if (f & RI_MOUSE_LEFT_BUTTON_DOWN) s->btn[0]++; if (f & RI_MOUSE_RIGHT_BUTTON_DOWN) s->btn[1]++; if (f & RI_MOUSE_MIDDLE_BUTTON_DOWN) s->btn[2]++; if (f & RI_MOUSE_BUTTON_4_DOWN) s->btn[3]++; if (f & RI_MOUSE_BUTTON_5_DOWN) s->btn[4]++; if (f & RI_MOUSE_WHEEL) s->wheel++;
  if (!(m->usFlags & MOUSE_MOVE_ABSOLUTE)) { double x = m->lLastX, y = m->lLastY; if (x || y) s->way += __builtin_sqrt(x * x + y * y); }
  LeaveCriticalSection(&cs);
}
static int find(HANDLE h) {
  int i; for (i = 0; i < devn; i++) if (dev[i].h == h) return i;
  wchar_t name[512] = { 0 }; UINT n = 511; int m = 0; if (GetRawInputDeviceInfoW(h, RIDI_DEVICENAME, name, &n) != (UINT)-1) { name[511] = 0; _wcsupr(name); m = wcsstr(name, want) != NULL; }
  if (devn == KNOWN) devn = 0;
  dev[devn].h = h; dev[devn].mine = m; dev[devn].st = statOn && name[0] ? statOf(name) : -1; return devn++;
}
static void input(HRAWINPUT hr) {
  RAWINPUT r; UINT n = sizeof r; if (GetRawInputData(hr, RID_INPUT, &r, &n, sizeof(RAWINPUTHEADER)) == (UINT)-1 || r.header.dwType != RIM_TYPEMOUSE || !r.header.hDevice) return;
  cnt[8]++; int i = find(r.header.hDevice); if (dev[i].mine) cnt[9]++; if (statOn) { if (dev[i].st < 0) { devn = 0; i = find(r.header.hDevice); } tally(dev[i].st, &r.data.mouse); } USHORT f = r.data.mouse.usButtonFlags; LONG x = r.data.mouse.lLastX, y = r.data.mouse.lLastY;
  if (f & (RI_MOUSE_MIDDLE_BUTTON_DOWN | RI_MOUSE_BUTTON_4_DOWN | RI_MOUSE_BUTTON_5_DOWN)) { int k = f & RI_MOUSE_MIDDLE_BUTTON_DOWN ? 0 : f & RI_MOUSE_BUTTON_4_DOWN ? 1 : 2; pressT[k] = GetTickCount(); pressM[k] = dev[i].mine; note(1, k, dev[i].mine); if (dev[i].mine && acts[k] && hook) { raw[k] = GetTickCount() | 1; SetTimer(wnd, 10 + k, 400, NULL); } }
  else if (f) note(2, f, dev[i].mine);
  if (r.header.hDevice == act) { other = NULL; return; }
  // Мышь на столе может чуть дрожать, поэтому переключаемся по заметному движению или нажатию.
  if (r.header.hDevice != other) { other = r.header.hDevice; moved = 0; }
  moved += (x < 0 ? -x : x) + (y < 0 ? -y : y); if (f || !act || moved >= 8) turn(r.header.hDevice, dev[i].mine);
}
static void send(const Step *s) {
  INPUT p; ZeroMemory(&p, sizeof p);
  if (s->kind == 2) { p.type = INPUT_MOUSE; p.mi.dwFlags = s->code; }
  else { WORD v = s->code; p.type = INPUT_KEYBOARD; p.ki.wVk = v; p.ki.wScan = (WORD)MapVirtualKeyW(v, MAPVK_VK_TO_VSC); if (s->kind) p.ki.dwFlags |= KEYEVENTF_KEYUP;
    if ((v >= 0x21 && v <= 0x2e) || (v >= 0x5b && v <= 0x5d) || (v >= 0xa6 && v <= 0xb7) || v == 0x6f || v == 0x90 || v == 0xa3 || v == 0xa5) p.ki.dwFlags |= KEYEVENTF_EXTENDEDKEY; }
  SendInput(1, &p, sizeof p);
}
static DWORD WINAPI play(LPVOID q) { Act *a = q; int i; for (i = 0; i < a->n; i++) { if (a->s[i].wait) Sleep(a->s[i].wait); send(&a->s[i]); } HeapFree(GetProcessHeap(), 0, a); InterlockedExchange(&playing, 0); return 0; }
static void fire(int i) {
  Act *a = acts[i]; int k, slow = 0; if (!a || !a->n) return; for (k = 0; k < a->n; k++) if (a->s[k].wait) slow = 1;
  if (!slow) { for (k = 0; k < a->n; k++) send(&a->s[k]); note(12, i, 0); return; }
  if (InterlockedCompareExchange(&playing, 1, 0)) return;                 // прошлый макрос ещё идёт
  size_t z = sizeof(Act) + sizeof(Step) * a->n; Act *c = HeapAlloc(GetProcessHeap(), 0, z); HANDLE t; if (!c) { playing = 0; return; } CopyMemory(c, a, z - sizeof(Step)); t = CreateThread(NULL, 65536, play, c, 0, NULL); if (t) CloseHandle(t); else { HeapFree(GetProcessHeap(), 0, c); playing = 0; }
}
static LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM l) {
  switch (m) {
    case WM_INPUT: input((HRAWINPUT)l); break;
    case WM_INPUT_DEVICE_CHANGE: { int i; devn = 0; if (w == GIDC_REMOVAL && (HANDLE)l == act) { act = NULL; turn(NULL, 0); } for (i = 0; i < 3; i++) if (w == GIDC_REMOVAL && !act) held[i] = 0; return 0; }
    case M_FIRE: fire((int)w); if (acts[w] && acts[w]->repeat) SetTimer(h, 1 + w, 350, NULL); return 0;
    case WM_TIMER: { int i = (int)w;
      if (i <= 3) { if (held[i - 1] && acts[i - 1]) { fire(i - 1); SetTimer(h, i, 60, NULL); } else KillTimer(h, i); }
      else if (i >= 10 && i < 13) { KillTimer(h, i); i -= 10; if (raw[i] && mine && hook) { DWORD d = raw[i] - seen[i]; if (d > 350 && d < 0x80000000u) { UnhookWindowsHookEx(hook); hook = NULL; InterlockedIncrement(&cnt[6]); hooks(); } } raw[i] = 0; }   // Windows молча снял перехват: ставим заново
      return 0; }
    case M_ACT: { Act *a = (Act *)l; int i = (int)w; if (acts[i]) HeapFree(GetProcessHeap(), 0, acts[i]); acts[i] = a; hooks(); return 0; }
    case M_FREE: hooks(); return 0;
    case M_SPEED: own = (int)w; ownV = (int)l; speed(); return 0;
    case M_BASE: if (applied) { base = (int)w; setSpeed(base, 1); setSpeed(applied, 0); } else setSpeed((int)w, 1); return 0;
    case M_QUIT: DestroyWindow(h); return 0;
    case WM_DESTROY: PostQuitMessage(0); return 0;
  }
  return DefWindowProcW(h, m, w, l);
}
static DWORD WINAPI run(LPVOID q) {
  WNDCLASSW c; RAWINPUTDEVICE r = { 1, 2, RIDEV_INPUTSINK | RIDEV_DEVNOTIFY, NULL }; MSG m; int i; (void)q; ZeroMemory(&c, sizeof c); c.lpfnWndProc = proc; c.hInstance = self; c.lpszClassName = L"NexusHubMouse"; RegisterClassW(&c);
  wnd = CreateWindowExW(0, c.lpszClassName, L"", 0, 0, 0, 0, 0, HWND_MESSAGE, NULL, self, NULL); r.hwndTarget = wnd; cnt[0] = wnd && RegisterRawInputDevices(&r, 1, sizeof r); SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_HIGHEST); SetEvent(ready);
  if (cnt[0]) while (GetMessageW(&m, NULL, 0, 0) > 0) DispatchMessageW(&m);
  if (hook) UnhookWindowsHookEx(hook); hook = NULL; mine = 0; speed(); r.dwFlags = RIDEV_REMOVE; r.hwndTarget = NULL; RegisterRawInputDevices(&r, 1, sizeof r); if (wnd && IsWindow(wnd)) DestroyWindow(wnd); wnd = NULL; UnregisterClassW(L"NexusHubMouse", self);
  for (i = 0; i < 3; i++) { if (acts[i]) HeapFree(GetProcessHeap(), 0, acts[i]); acts[i] = NULL; held[i] = 0; } devn = 0; act = NULL; own = 0; cnt[0] = cnt[1] = cnt[2] = 0; return 0;
}
API int nm_start(const wchar_t *match) { if (th) return cnt[0]; QueryPerformanceFrequency(&fq); QueryPerformanceCounter(&t0); wcsncpy(want, match, 63); _wcsupr(want); ready = CreateEventW(NULL, 0, 0, NULL); th = CreateThread(NULL, 0, run, NULL, 0, &tid); if (!th) return 0; WaitForSingleObject(ready, 3000); CloseHandle(ready); return cnt[0]; }
API void nm_stop(void) { if (!th) return; if (wnd) PostMessageW(wnd, M_QUIT, 0, 0); WaitForSingleObject(th, 2000); CloseHandle(th); th = NULL; }
API int nm_action(int idx, int on, int repeat, const Step *s, int n) {
  if (!wnd || idx < 0 || idx > 2 || n < 0 || n > MAXSTEP) return 0; Act *a = NULL;
  if (on) { a = HeapAlloc(GetProcessHeap(), 0, sizeof(Act) + sizeof(Step) * (n + 1)); if (!a) return 0; a->idx = idx; a->on = 1; a->repeat = repeat; a->n = n; if (n) CopyMemory(a->s, s, sizeof(Step) * n); for (int k = 0; k < n; k++) if (a->s[k].kind < 2) MapVirtualKeyW(a->s[k].code, MAPVK_VK_TO_VSC); }
  if (!PostMessageW(wnd, M_ACT, idx, (LPARAM)a)) { if (a) HeapFree(GetProcessHeap(), 0, a); return 0; } return 1;
}
API int nm_speed(int on, int v) { if (!wnd || v < 1 || v > 20) return 0; return PostMessageW(wnd, M_SPEED, on ? 1 : 0, v); }
API int nm_base(int v) { if (v < 1 || v > 20) return 0; if (wnd) return PostMessageW(wnd, M_BASE, v, 0); setSpeed(v, 1); return 1; }
API void nm_state(int32_t *o) { int i; for (i = 0; i < 10; i++) o[i] = cnt[i]; o[7] = applied ? base : getSpeed(); }  // работает, в руке, перехват, поймано, установок, смен, восстановлений, обычная скорость, событий всего, событий нашей мыши
API void nm_stat(int on) { if (!on) { EnterCriticalSection(&cs); statN = 0; LeaveCriticalSection(&cs); } InterlockedExchange(&statOn, on ? 1 : 0); }
// Отдаёт накопленное и начинает счёт заново.
API int nm_tally(Stat *o, int max) { int i, k = 0; EnterCriticalSection(&cs); for (i = 0; i < statN && k < max; i++) { Stat *s = &stat[i]; o[k++] = *s; ZeroMemory(s->btn, sizeof(Stat) - offsetof(Stat, btn)); } LeaveCriticalSection(&cs); return k; }
API int nm_log(int on, Ev *o, int max) { int n = lgn, i, k = 0; logOn = on; if (!o) { lgn = 0; return 0; } for (i = n > LOGN ? n - LOGN : 0; i < n && k < max; i++) o[k++] = lg[i % LOGN]; return k; }
BOOL WINAPI DllMain(HINSTANCE h, DWORD why, LPVOID q) { (void)q; if (why == DLL_PROCESS_ATTACH) { self = h; InitializeCriticalSection(&cs); DisableThreadLibraryCalls(h); } return TRUE; }
