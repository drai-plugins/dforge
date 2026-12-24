"""Holds one session of Claude Code in a terminal, plays the steps and saves the screens. drive.py starts it: terminal.py <config.json>.

A step is an object with one of these names (README.md, "Steps"): type, key, click, wheel, resize, until, gone, quiet, wait, snap, run.
"""
import ctypes, json, os, pathlib, re, subprocess, sys, threading, time
import pyte
from winpty import PtyProcess
import windows

KEYS = {'esc': '\x1b', 'enter': '\r', 'tab': '\t', 'shift-tab': '\x1b[Z', 'backspace': '\x7f', 'ctrl-c': '\x03', 'ctrl-x': '\x18', 'ctrl-a': '\x01',
        'up': '\x1b[A', 'down': '\x1b[B', 'right': '\x1b[C', 'left': '\x1b[D', 'pgup': '\x1b[5~', 'pgdn': '\x1b[6~'}

asked = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8'))
out, limit = pathlib.Path(asked['out']), asked['limit']
log = open(out / 'drive.log', 'w', encoding='utf-8', newline='\n')
screen = pyte.Screen(asked['columns'], asked['rows'])
stream, lock, drawn = pyte.Stream(screen), threading.Lock(), time.time()
KEYBOARD = re.compile(r'\x1b\[[<>=][\d;]*u')  # asks for finer keys; pyte does not know it and would draw the u
CUT = re.compile(r'\x1b(?:\[[<>=?\d;]*)?$')


class Missed(Exception):
    pass


def say(words):
    log.write(f'{time.strftime("%H:%M:%S")} {words}\n')
    log.flush()


def end_by_itself():
    time.sleep(limit)
    say(f'ended by its own limit of {limit} s')
    save('at-the-limit')
    os._exit(3)


def read():
    global drawn
    rest = ''
    while True:
        try:
            data = program.read(65536)
        except EOFError:
            return
        if asked['isWindow']:
            sys.stdout.buffer.write(data.encode())
            sys.stdout.buffer.flush()
        data = rest + data
        rest = found.group() if (found := CUT.search(data)) else ''
        with lock:
            stream.feed(KEYBOARD.sub('', data.removesuffix(rest)))
            drawn = time.time()


def save(name):
    """The screen as <name>.txt, and each coloured character in <name>.colours.txt as `row,column character fg bg`."""
    with lock:
        lines = [line.rstrip() for line in screen.display]
        cells = [(y, x, screen.buffer[y][x]) for y in range(screen.lines) for x in range(screen.columns)]
        colours = [f'{y},{x} {one.data} fg={one.fg} bg={one.bg}' + ''.join(f' {how}' for how in ['bold', 'underscore', 'reverse'] if getattr(one, how))
                   for y, x, one in cells if one.data.strip() and (one.fg, one.bg, one.reverse) != ('default', 'default', False)]
    (out / f'{name}.txt').write_text('\n'.join(lines) + '\n', encoding='utf-8', newline='\n')
    (out / f'{name}.colours.txt').write_text('\n'.join(colours) + '\n', encoding='utf-8', newline='\n')


def spots(text):
    """Where the text stands on the screen, each as the column and the row of its middle, counted from 1."""
    with lock:
        # A wide character has an empty cell behind it, which no text has: the place is found cell by cell.
        rows = [[screen.buffer[y][x].data for x in range(screen.columns)] for y in range(screen.lines)]
    found = []
    for y, cells in enumerate(rows):
        for x in range(len(cells)):
            words, end = '', x
            while cells[x] and end < len(cells) and len(words) < len(text):
                words, end = words + cells[end], end + 1
            if words == text:
                found.append(((x + end) // 2 + 1, y + 1))
    return found


def shows(texts):
    return any(spots(one) for one in ([texts] if isinstance(texts, str) else texts))


def wait_for(happens, seconds):
    end = time.time() + seconds
    while not happens():
        if time.time() > end:
            return False
        time.sleep(0.2)
    return True


is_quiet = lambda seconds: time.time() - drawn > seconds


def place(step, text):
    found = spots(text)
    if len(found) < step.get('nth', 1):
        raise Missed(f'"{text}" is not on the screen')
    return found[step.get('nth', 1) - 1]


def type_(step, text):
    for one in text:
        program.write(one)
        time.sleep(0.02)
    if step.get('enter'):
        time.sleep(1)
        program.write(KEYS['enter'])


def click(step, text):
    x, y = place(step, text)
    program.write(f'\x1b[<0;{x};{y}M')
    time.sleep(0.1)
    program.write(f'\x1b[<0;{x};{y}m')


def wheel(step, text):
    x, y = place(step, text)
    for _ in range(step.get('times', 1)):
        program.write(f'\x1b[<{64 if step.get("up") else 65};{x};{y}M')
        time.sleep(0.1)


def resize(step, size):
    if asked['isWindow']:
        raise Missed('a window keeps its size: take a picture at another one in a drive of its own')
    with lock:
        screen.resize(size[1], size[0])
    program.setwinsize(size[1], size[0])


def until(step, texts):
    if not wait_for(lambda: shows(texts), step.get('limit', 20)):
        raise Missed(f'never saw {texts}')


def gone(step, texts):
    if not wait_for(lambda: not shows(texts), step.get('limit', 20)):
        raise Missed(f'still there: {texts}')


def quiet(step, seconds):
    if not wait_for(lambda: is_quiet(seconds), step.get('limit', 30)):
        raise Missed(f'never quiet for {seconds} s')


def snap(step, name):
    wait_for(lambda: is_quiet(0.5), 3)
    save(name)
    if asked['isWindow']:
        with lock:
            text = ' '.join(screen.display)
        for one in asked['private']:
            if re.search(rf'\b{re.escape(one)}\b', text, re.I):
                raise Missed(f'no picture of {name}: it would show "{one}", your name on this machine; --at gives the toy another place')
        time.sleep(0.4)
        windows.picture(windows.terminal_window(), out / f'{name}.png')


def run(step, command):
    done = subprocess.run(command, cwd=asked['cwd'], env=asked['env'], capture_output=True, text=True, encoding='utf-8', timeout=30, creationflags=0x08000000)
    say(f'ended with {done.returncode}: {(done.stdout + done.stderr).strip()}')


DOES = {'type': type_, 'key': lambda step, name: program.write(KEYS[name]), 'click': click, 'wheel': wheel, 'resize': resize, 'until': until,
        'gone': gone, 'quiet': quiet, 'wait': lambda step, seconds: time.sleep(seconds), 'snap': snap, 'run': run}
INPUT = {'type', 'key', 'click', 'wheel', 'resize'}


def play(step):
    global drawn
    name = next((one for one in DOES if one in step), None)
    if name is None:
        raise Missed(f'no such step: {step}')
    if 'if' in step and not shows(step['if']):
        return
    say(f'{name} {step[name]}')
    try:
        DOES[name](step, step[name])
    except Missed as missed:
        if not step.get('soft'):
            raise
        say(f'  {missed}')
    if name in INPUT:
        drawn = time.time()  # what answers it is still to be drawn: `quiet` and `snap` wait from here


if asked['isWindow']:
    # The window passes on what Claude Code draws, byte by byte, and does not echo what the terminal answers to it.
    console = ctypes.WinDLL('kernel32')
    console.GetStdHandle.restype = ctypes.c_void_p
    console.SetConsoleOutputCP(65001)
    console.SetConsoleMode(ctypes.c_void_p(console.GetStdHandle(-10)), 0x200)
    console.SetConsoleMode(ctypes.c_void_p(console.GetStdHandle(-11)), 0x1 | 0x4 | 0x8)
    if tuple(os.get_terminal_size()) != (asked['columns'], asked['rows']):
        say(f'the window has {tuple(os.get_terminal_size())} columns and rows, not {asked["columns"], asked["rows"]}')
        sys.exit(1)

threading.Thread(target=end_by_itself, daemon=True).start()
program = PtyProcess.spawn(asked['command'], dimensions=(asked['rows'], asked['columns']), cwd=asked['cwd'], env=asked['env'])
threading.Thread(target=read, daemon=True).start()
code = 0
try:
    for one in asked['steps']:
        play(one)
    say('all steps are done')
except Exception as error:
    say(f'stopped: {error}' if isinstance(error, Missed) else f'stopped: {type(error).__name__}: {error}')
    save('stopped')
    code = 1
for _ in range(12):
    try:
        program.write(KEYS['ctrl-c'])
    except Exception:
        pass  # it has closed already
    if wait_for(lambda: not program.isalive(), 0.5):
        break
say('Claude Code has closed' if not program.isalive() else 'Claude Code did not close by itself')
save('closing')
log.close()
os._exit(code)
