"""What drive.py and terminal.py ask of Windows: a job that ends all it holds, a desktop nobody sees, the picture of a window."""
import ctypes, os, re, struct, subprocess, zlib
from ctypes import wintypes as w

kernel = ctypes.WinDLL('kernel32', use_last_error=True)
user = ctypes.WinDLL('user32', use_last_error=True)
gdi = ctypes.WinDLL('gdi32', use_last_error=True)
for library, names in {kernel: ['CreateJobObjectW', 'OpenProcess'], user: ['CreateDesktopW', 'GetForegroundWindow', 'GetWindowDC'], gdi: ['CreateCompatibleDC', 'CreateCompatibleBitmap', 'SelectObject']}.items():
    for name in names:
        getattr(library, name).restype = w.HANDLE


class StartupInfo(ctypes.Structure):
    _fields_ = [('size', w.DWORD), ('reserved', w.LPWSTR), ('desktop', w.LPWSTR), ('title', w.LPWSTR), ('numbers', w.DWORD * 7), ('flags', w.DWORD),
                ('show', w.WORD), ('more', w.WORD), ('bytes', ctypes.c_void_p), ('stdin', w.HANDLE), ('stdout', w.HANDLE), ('stderr', w.HANDLE)]


class ProcessInfo(ctypes.Structure):
    _fields_ = [('process', w.HANDLE), ('thread', w.HANDLE), ('pid', w.DWORD), ('tid', w.DWORD)]


class JobLimits(ctypes.Structure):
    _fields_ = [('times', ctypes.c_int64 * 2), ('flags', w.DWORD), ('sizes', ctypes.c_size_t * 2), ('active', w.DWORD), ('affinity', ctypes.c_size_t),
                ('classes', w.DWORD * 2), ('io', ctypes.c_uint64 * 6), ('memory', ctypes.c_size_t * 4)]


class JobList(ctypes.Structure):
    _fields_ = [('assigned', w.DWORD), ('listed', w.DWORD), ('pids', ctypes.c_size_t * 1024)]


def must(result):
    if not result:
        raise ctypes.WinError(ctypes.get_last_error())
    return result


class Job:
    """Holds a program and every one that it starts. Windows ends them all when the job is closed, also when whoever holds it dies."""

    def __init__(self):
        self.handle = w.HANDLE(must(kernel.CreateJobObjectW(None, None)))
        limits = JobLimits(flags=0x2000)  # KILL_ON_JOB_CLOSE, and no way out of the job
        must(kernel.SetInformationJobObject(self.handle, 9, ctypes.byref(limits), ctypes.sizeof(limits)))

    def start(self, command, cwd, desktop=None):
        """Starts the program with no window of ours, on `desktop` when it has one: a window there is seen by nobody and takes no focus."""
        info = StartupInfo(desktop=desktop, flags=1, show=4)  # shown, not activated
        info.size = ctypes.sizeof(info)
        made = ProcessInfo()
        flags = 0x4 | 0x08000000  # suspended until it is in the job; no console window
        must(kernel.CreateProcessW(None, ctypes.create_unicode_buffer(subprocess.list2cmdline(command)), None, None, False, flags, None, str(cwd), ctypes.byref(info), ctypes.byref(made)))
        if not kernel.AssignProcessToJobObject(self.handle, made.process):
            kernel.TerminateProcess(made.process, 1)
            must(0)
        kernel.ResumeThread(made.thread)
        kernel.CloseHandle(made.thread)
        kernel.CloseHandle(made.process)

    def pids(self):
        found = JobList()
        must(kernel.QueryInformationJobObject(self.handle, 3, ctypes.byref(found), ctypes.sizeof(found), None))
        return list(found.pids[:found.listed])

    def end(self):
        kernel.TerminateJobObject(self.handle, 1)


class Desktop:
    """A desktop of our own beside the one on the screen. It is gone with the last program on it."""

    def __init__(self, name):
        self.name = 'winsta0\\' + name
        self.handle = w.HANDLE(must(user.CreateDesktopW(name, None, None, 0, 0x10000000, None)))

    def close(self):
        user.CloseDesktop(self.handle)


def name_of(pid):
    handle = w.HANDLE(kernel.OpenProcess(0x1000, False, pid))
    if not handle.value:
        return None
    text, size = ctypes.create_unicode_buffer(1024), w.DWORD(1024)
    is_named = kernel.QueryFullProcessImageNameW(handle, 0, text, ctypes.byref(size))
    kernel.CloseHandle(handle)
    return text.value.rsplit('\\', 1)[-1] if is_named else None


def naming(folder):
    """The programs whose command line has the folder, written in any way: what got out of the job would still name it. Not this one and those that started it."""
    drive, *parts = folder.parts
    form = drive[0] + r':?[\\/]+' + r'[\\/]+'.join(map(re.escape, parts)) + r'(?![\w-])'
    ask = """$all = Get-CimInstance Win32_Process; $parents = @{}; $all | ForEach-Object { $parents[[int]$_.ProcessId] = [int]$_.ParentProcessId }
$own = @(); $one = $PID; while ($one -and $own -notcontains $one) { $own += $one; $one = $parents[$one] }
$all | Where-Object { $_.CommandLine -match $env:DRIVE_FOLDER -and $own -notcontains $_.ProcessId } | ForEach-Object { "$($_.ProcessId) $($_.Name)" }"""
    done = subprocess.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', ask], env={**os.environ, 'DRIVE_FOLDER': form}, capture_output=True, text=True, timeout=60, creationflags=0x08000000)
    if done.returncode != 0:
        raise RuntimeError('nobody could say which programs are left: ' + done.stderr.strip()[:300])
    return [line.strip() for line in done.stdout.splitlines() if line.strip()]


def terminal_window():
    """The window of Windows Terminal on this program's own desktop: the hidden one has a single one."""
    found = []

    @ctypes.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
    def each(window, _):
        name = ctypes.create_unicode_buffer(100)
        user.GetClassNameW(w.HWND(window), name, 100)
        if name.value == 'CASCADIA_HOSTING_WINDOW_CLASS':
            found.append(window)
        return True

    user.EnumWindows(each, 0)
    if len(found) != 1:
        raise RuntimeError(f'{len(found)} terminal windows on this desktop, not one')
    return w.HWND(found[0])


def picture(window, path):
    """Saves the window as a PNG, without the invisible border that Windows keeps round it."""
    user.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
    whole, seen = w.RECT(), w.RECT()
    must(user.GetWindowRect(window, ctypes.byref(whole)))
    if ctypes.WinDLL('dwmapi').DwmGetWindowAttribute(window, 9, ctypes.byref(seen), ctypes.sizeof(seen)) != 0:
        seen = whole
    width, height = whole.right - whole.left, whole.bottom - whole.top
    source = w.HANDLE(must(user.GetWindowDC(window)))
    memory = w.HANDLE(must(gdi.CreateCompatibleDC(source)))
    bitmap = w.HANDLE(must(gdi.CreateCompatibleBitmap(source, width, height)))
    before = w.HANDLE(gdi.SelectObject(memory, bitmap))
    try:
        must(user.PrintWindow(window, memory, 2))  # with what the graphics card draws
        head = ctypes.create_string_buffer(struct.pack('<IiiHHIIiiII', 40, width, -height, 1, 32, 0, 0, 0, 0, 0, 0), 44)
        pixels = ctypes.create_string_buffer(width * height * 4)
        gdi.SelectObject(memory, before)
        must(gdi.GetDIBits(memory, bitmap, 0, height, pixels, head, 0))
    finally:
        gdi.DeleteObject(bitmap)
        gdi.DeleteDC(memory)
        user.ReleaseDC(window, source)
    rows = []
    for y in range(seen.top - whole.top, seen.bottom - whole.top):
        line = pixels.raw[(y * width + seen.left - whole.left) * 4:(y * width + seen.right - whole.left) * 4]
        rgb = bytearray(len(line) // 4 * 3)
        rgb[0::3], rgb[1::3], rgb[2::3] = line[2::4], line[1::4], line[0::4]
        rows.append(b'\0' + bytes(rgb))
    if len(set(rows)) < 3:
        raise RuntimeError('the picture is empty')
    part = lambda name, data: struct.pack('>I', len(data)) + name + data + struct.pack('>I', zlib.crc32(name + data))
    size = struct.pack('>IIBBBBB', seen.right - seen.left, len(rows), 8, 2, 0, 0, 0)
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + part(b'IHDR', size) + part(b'IDAT', zlib.compress(b''.join(rows), 9)) + part(b'IEND', b''))
