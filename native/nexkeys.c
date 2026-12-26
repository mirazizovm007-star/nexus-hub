// Помощник для простой клавиатуры (Remax BT-08): свои действия редких клавиш. Нажатия не записываются и никуда не передаются.
// Отдельный поток внутри NEXUS HUB. Перехват стоит, только пока назначена хотя бы одна клавиша.
#define WIN32_LEAN_AND_MEAN
#define _WIN32_WINNT 0x0601
#include <windows.h>
#include <shellapi.h>
#include <objbase.h>
#include <stdint.h>
#include <wchar.h>
#define API __declspec(dllexport)
#define MARK 0x4E58
enum { M_ACT = WM_APP + 1, M_FIRE, M_CLEAR, M_QUIT, M_FREE };
enum { MAXSTEP = 512, KNOWN = 32, KEYS = 512 };
typedef struct { uint16_t kind, code; uint32_t wait; } Step;            // kind: 0 нажать, 1 отпустить
typedef struct { int repeat, n; wchar_t path[300]; Step s[1]; } Act;     // n=0 и пустой path: клавиша отключена
static HANDLE th, ready; static DWORD tid; static HWND wnd; static HHOOK hook; static HINSTANCE self; static int test;
static struct { HANDLE h; int mine; } dev[KNOWN]; static int devn, mine;
static Act *acts[KEYS]; static int count; static volatile LONG held[KEYS], playing, cnt[8]; static DWORD pressT[KEYS], seen[KEYS]; static int pressM[KEYS], lost;

static int ours(HANDLE h) {
  int i; for (i = 0; i < devn; i++) if (dev[i].h == h) return dev[i].mine;
  wchar_t n[512]; UINT z = 511; int m = 0; if (GetRawInputDeviceInfoW(h, RIDI_DEVICENAME, n, &z) != (UINT)-1) { n[511] = 0; _wcsupr(n); m = wcsstr(n, L"VID_1EA7&PID_0066") || (wcsstr(n, L"32A2") && wcsstr(n, L"6621")); }
  if (devn == KNOWN) devn = 0;
  dev[devn].h = h; dev[devn].mine = m; devn++; return m;
}
static void raw(const RAWINPUT *r) {
  if (r->header.dwType != RIM_TYPEKEYBOARD || !r->header.hDevice) return; const RAWKEYBOARD *k = &r->data.keyboard; if (k->VKey == 255) return;
  int m = ours(r->header.hDevice), c = (k->MakeCode & 255) | (k->Flags & RI_KEY_E0 ? 256 : 0); if (k->Flags & RI_KEY_E1) c = 0x45; else if (c == 0x45) c = 0x145;     // Pause и Num Lock: в сыром виде наоборот, чем в перехвате
  mine = m; cnt[1] = m; if (k->Flags & RI_KEY_BREAK) return; if (m) cnt[5]++; pressT[c] = GetTickCount(); pressM[c] = m;
  if (m && acts[c] && hook && pressT[c] - seen[c] > 500 && !held[c]) { lost = c; SetTimer(wnd, 90, 400, NULL); }
}
// Сначала забираем уже пришедшие сообщения о том, на какой клавиатуре нажато.
static void drain(void) {
  static union { RAWINPUT r; BYTE b[4096]; } u; UINT z, n, i; int turn;
  for (turn = 0; turn < 4; turn++) { z = sizeof u; n = GetRawInputBuffer(&u.r, &z, sizeof(RAWINPUTHEADER)); if (!n || n == (UINT)-1) return; RAWINPUT *p = &u.r; for (i = 0; i < n; i++) { raw(p); p = (RAWINPUT *)(((ULONG_PTR)p + p->header.dwSize + sizeof(ULONG_PTR) - 1) & ~(ULONG_PTR)(sizeof(ULONG_PTR) - 1)); } }
}
static LRESULT CALLBACK onKey(int code, WPARAM w, LPARAM l) {
  const KBDLLHOOKSTRUCT *k = (const KBDLLHOOKSTRUCT *)l; if (code != HC_ACTION) return CallNextHookEx(NULL, code, w, l);
  int c = (k->scanCode & 255) | (k->flags & LLKHF_EXTENDED ? 256 : 0), up = k->flags & LLKHF_UP; if (c == 0x154 || c == 0x54) c = 0x137;                                 // Alt+PrtSc
  if ((!acts[c] && !held[c]) || k->dwExtraInfo == MARK || ((k->flags & LLKHF_INJECTED) && !test)) return CallNextHookEx(NULL, code, w, l);
  if (up) { if (InterlockedExchange(&held[c], 0)) { PostMessageW(wnd, M_FREE, 0, 0); return 1; } return CallNextHookEx(NULL, code, w, l); }                          // нажатие забрали, значит и отпускание наше
  seen[c] = GetTickCount();
  if (held[c]) { if (acts[c] && acts[c]->repeat) PostMessageW(wnd, M_FIRE, c, 0); return 1; }
  drain(); int m = test ? 1 : seen[c] - pressT[c] < 100 ? pressM[c] : mine; if (!m || !acts[c]) return CallNextHookEx(NULL, code, w, l);
  InterlockedExchange(&held[c], 1); InterlockedIncrement(&cnt[3]); PostMessageW(wnd, M_FIRE, c, 0); return 1;
}
static void hooks(void) {
  int i, busy = 0; for (i = 0; i < KEYS; i++) if (held[i]) busy = 1;
  if (count && !hook) { hook = SetWindowsHookExW(WH_KEYBOARD_LL, onKey, self, 0); if (hook) InterlockedIncrement(&cnt[4]); }
  else if (!count && hook && !busy) { UnhookWindowsHookEx(hook); hook = NULL; }
  cnt[2] = hook != NULL;
}
static void send(const Step *s) {
  INPUT p; WORD v = s->code; ZeroMemory(&p, sizeof p); p.type = INPUT_KEYBOARD; p.ki.wVk = v; p.ki.wScan = (WORD)MapVirtualKeyW(v, MAPVK_VK_TO_VSC); p.ki.dwExtraInfo = MARK; if (s->kind) p.ki.dwFlags |= KEYEVENTF_KEYUP;
  if ((v >= 0x21 && v <= 0x2e) || (v >= 0x5b && v <= 0x5d) || (v >= 0xa6 && v <= 0xb7) || v == 0x6f || v == 0x90 || v == 0xa3 || v == 0xa5) p.ki.dwFlags |= KEYEVENTF_EXTENDEDKEY;
  SendInput(1, &p, sizeof p);
}
static DWORD WINAPI play(LPVOID q) {
  Act *a = q; int i; if (a->path[0]) { CoInitializeEx(NULL, 2); ShellExecuteW(NULL, L"open", a->path, NULL, NULL, SW_SHOWNORMAL); InterlockedIncrement(&cnt[7]); CoUninitialize(); }
  for (i = 0; i < a->n; i++) { if (a->s[i].wait) Sleep(a->s[i].wait); send(&a->s[i]); }
  HeapFree(GetProcessHeap(), 0, a); InterlockedExchange(&playing, 0); return 0;
}
static void fire(int c) {
  Act *a = acts[c]; int k, slow; if (!a) return; slow = a->path[0] != 0; for (k = 0; k < a->n; k++) if (a->s[k].wait) slow = 1;
  if (!slow) { for (k = 0; k < a->n; k++) send(&a->s[k]); return; }
  if (InterlockedCompareExchange(&playing, 1, 0)) return;                 // прошлый макрос ещё идёт
  size_t z = sizeof(Act) + sizeof(Step) * a->n; Act *d = HeapAlloc(GetProcessHeap(), 0, z); HANDLE t; if (!d) { playing = 0; return; } CopyMemory(d, a, z); t = CreateThread(NULL, 262144, play, d, 0, NULL); if (t) CloseHandle(t); else { HeapFree(GetProcessHeap(), 0, d); playing = 0; }
}
static LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM l) {
  switch (m) {
    case WM_INPUT: { RAWINPUT r; UINT n = sizeof r; if (GetRawInputData((HRAWINPUT)l, RID_INPUT, &r, &n, sizeof(RAWINPUTHEADER)) != (UINT)-1) raw(&r); break; }
    case WM_INPUT_DEVICE_CHANGE: devn = 0; if (w == GIDC_REMOVAL) mine = 0; return 0;
    case WM_TIMER: KillTimer(h, w); if (w == 90 && hook && GetTickCount() - seen[lost] > 600) { UnhookWindowsHookEx(hook); hook = NULL; InterlockedIncrement(&cnt[6]); hooks(); } return 0;   // Windows молча снял перехват: ставим заново
    case M_FIRE: fire((int)w); return 0;
    case M_FREE: hooks(); return 0;
    case M_ACT: { Act *a = (Act *)l; if (acts[w]) { HeapFree(GetProcessHeap(), 0, acts[w]); count--; } acts[w] = a; if (a) count++; hooks(); return 0; }
    case M_QUIT: DestroyWindow(h); return 0;
    case WM_DESTROY: PostQuitMessage(0); return 0;
  }
  return DefWindowProcW(h, m, w, l);
}
static DWORD WINAPI run(LPVOID q) {
  WNDCLASSW c; RAWINPUTDEVICE r = { 1, 6, RIDEV_INPUTSINK | RIDEV_DEVNOTIFY, NULL }; MSG m; int i; (void)q; ZeroMemory(&c, sizeof c); c.lpfnWndProc = proc; c.hInstance = self; c.lpszClassName = L"NexusHubKeys"; RegisterClassW(&c);
  wnd = CreateWindowExW(0, c.lpszClassName, L"", 0, 0, 0, 0, 0, HWND_MESSAGE, NULL, self, NULL); r.hwndTarget = wnd; cnt[0] = wnd && RegisterRawInputDevices(&r, 1, sizeof r); SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_HIGHEST); SetEvent(ready);
  if (cnt[0]) while (GetMessageW(&m, NULL, 0, 0) > 0) DispatchMessageW(&m);
  if (hook) UnhookWindowsHookEx(hook); hook = NULL; r.dwFlags = RIDEV_REMOVE; r.hwndTarget = NULL; RegisterRawInputDevices(&r, 1, sizeof r); if (wnd && IsWindow(wnd)) DestroyWindow(wnd); wnd = NULL; UnregisterClassW(L"NexusHubKeys", self);
  for (i = 0; i < KEYS; i++) { if (acts[i]) HeapFree(GetProcessHeap(), 0, acts[i]); acts[i] = NULL; held[i] = 0; } count = devn = mine = 0; cnt[0] = cnt[1] = cnt[2] = 0; return 0;
}
API int nk_start(int t) { if (th) return cnt[0]; test = t; ready = CreateEventW(NULL, 0, 0, NULL); th = CreateThread(NULL, 0, run, NULL, 0, &tid); if (!th) return 0; WaitForSingleObject(ready, 3000); CloseHandle(ready); return cnt[0]; }
API void nk_stop(void) { if (!th) return; if (wnd) PostMessageW(wnd, M_QUIT, 0, 0); WaitForSingleObject(th, 2000); CloseHandle(th); th = NULL; }
API int nk_action(int key, int on, int repeat, const Step *s, int n, const wchar_t *path) {
  if (!wnd || key < 1 || key >= KEYS || n < 0 || n > MAXSTEP) return 0; Act *a = NULL;
  if (on) { a = HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, sizeof(Act) + sizeof(Step) * (n + 1)); if (!a) return 0; a->repeat = repeat; a->n = n; if (path) wcsncpy(a->path, path, 299); if (n) CopyMemory(a->s, s, sizeof(Step) * n); }
  if (!PostMessageW(wnd, M_ACT, key, (LPARAM)a)) { if (a) HeapFree(GetProcessHeap(), 0, a); return 0; } return 1;
}
API void nk_state(int32_t *o) { int i; for (i = 0; i < 8; i++) o[i] = cnt[i]; }  // работает, в руке, перехват, поймано, установок, нажатий нашей, восстановлений, запусков
BOOL WINAPI DllMain(HINSTANCE h, DWORD why, LPVOID q) { (void)q; if (why == DLL_PROCESS_ATTACH) { self = h; DisableThreadLibraryCalls(h); } return TRUE; }
