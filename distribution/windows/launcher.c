#pragma comment(lib, "User32.lib")
// =====================================================
// SECTION: NATIVE UNICODE WINDOWS LAUNCHER
// =====================================================
#ifndef UNICODE
#define UNICODE
#endif
#ifndef _UNICODE
#define _UNICODE
#endif
#include <windows.h>
#include <wchar.h>

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE previous, PWSTR command, int show) {
  wchar_t path[32768], node[32768], script[32768], args[65536];
  DWORD length = GetModuleFileNameW(NULL, path, 32768);
  if (!length || length >= 32768) { MessageBoxW(NULL, L"Cannot find the SFMS folder.", L"SFMS", MB_ICONERROR); return 1; }
  wchar_t *slash = wcsrchr(path, L'\\');
  if (!slash) return 1;
  *slash = 0;
  if (swprintf_s(node, 32768, L"%ls\\runtime\\node.exe", path) < 0 ||
      swprintf_s(script, 32768, L"%ls\\scripts\\portable-launch.js", path) < 0 ||
      swprintf_s(args, 65536, L"\"%ls\" \"%ls\"", node, script) < 0) return 1;
  STARTUPINFOW startup = {0}; PROCESS_INFORMATION process = {0};
  startup.cb = sizeof(startup);
  if (!CreateProcessW(node, args, NULL, NULL, FALSE, CREATE_NEW_CONSOLE, NULL, path, &startup, &process)) {
    MessageBoxW(NULL, L"SFMS could not start. Check that runtime\\node.exe is present.", L"SFMS", MB_ICONERROR);
    return 1;
  }
  CloseHandle(process.hThread); CloseHandle(process.hProcess);
  return 0;
}
