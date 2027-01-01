"""Starts the real Claude Code with this checkout's dforge on a toy project, plays steps and saves the screens. README.md says how.

    python tools/drive/drive.py <case> [--window <WindowsTerminal.exe>] [--size 120x40] [--theme dark] [--out <folder>] …
"""
import argparse, importlib.util, json, os, pathlib, shutil, sys, tempfile, threading, time
import cases, windows
from model import Model

HERE = pathlib.Path(__file__).resolve().parent
KEY = 'sk-ant-api03-this-is-no-key-of-anybody-0000000000'
FONT, WINDOW = 'Cascadia Mono', '{6d5f0f5e-0000-4000-8000-000000000001}'


def arguments():
    parser = argparse.ArgumentParser(prog='drive.py', formatter_class=argparse.RawDescriptionHelpFormatter,
                                     epilog='cases:\n' + '\n'.join(f'  {name:7} {one.says}' for name, one in cases.CASES.items()))
    parser.add_argument('case', choices=cases.CASES, metavar='case')
    parser.add_argument('--steps', type=pathlib.Path, help='a JSON file with other steps than those of the case')
    parser.add_argument('--answers', type=pathlib.Path, help='a Python file whose answers(shop) gives other answers of the stand-in')
    parser.add_argument('--window', type=pathlib.Path, help="draw in Windows Terminal, whose portable WindowsTerminal.exe this is, and save each screen as a picture too")
    parser.add_argument('--size', default=None, help='columns x rows, such as 120x40')
    parser.add_argument('--font', type=int, default=12, help='points of the letters in the window: more give a finer picture')
    parser.add_argument('--theme', choices=['dark', 'light'], default='dark')
    parser.add_argument('--limits', default='38,61', help='percent used of the 5 hours and the 7 days of the made-up account, or "none" for a key without an account')
    parser.add_argument('--limit', type=int, default=150, help='seconds after which everything is ended')
    parser.add_argument('--out', type=pathlib.Path, help='where the screens go')
    parser.add_argument('--at', type=pathlib.Path, help='a folder that is not there yet, for the toy and its home, in place of one among the temporary files; the cockpit shows its path')
    parser.add_argument('--claude', default=os.environ.get('CLAUDE') or shutil.which('claude'), help='the Claude Code to start')
    parser.add_argument('--plugin', type=pathlib.Path, default=HERE.parents[1] / 'plugins/dforge', help='the dforge to load')
    parser.add_argument('--keep', action='store_true', help='leave the toy and its home behind')
    asked = parser.parse_args()
    if not asked.claude:
        parser.error('Claude Code is not installed: give its program with --claude')
    if not 20 <= asked.limit <= 600:
        parser.error('--limit is 20 to 600 seconds')
    if asked.at and (asked.at.exists() or not asked.at.resolve().parent.is_dir()):
        parser.error(f'--at names a new folder in one that is there, for it is deleted at the end: {asked.at}')
    if asked.window and not (asked.window.parent / '.portable').exists():
        parser.error(f'{asked.window.parent} has no file .portable: only a portable Windows Terminal leaves your own one alone')
    return asked


def profile(home, shop, theme, has_account):
    """A home whose owner has met Claude Code before, trusts the toy and is asked nothing in it."""
    config = home / '.claude'
    config.mkdir(parents=True)
    known = {'hasCompletedOnboarding': True, 'lastOnboardingVersion': '99.0.0', 'numStartups': 20, 'theme': theme, 'autoUpdates': False, 'hasSeenAutoDefaultNudge': True,
             'projects': {shop.as_posix(): {'hasTrustDialogAccepted': True, 'hasCompletedProjectOnboarding': True, 'projectOnboardingSeenCount': 9, 'allowedTools': []}}}
    if has_account:
        known['oauthAccount'] = {'accountUuid': '00000000-0000-4000-8000-000000000001', 'organizationUuid': '00000000-0000-4000-8000-000000000002', 'emailAddress': 'you@example.com',
                                 'displayName': 'Demo', 'organizationName': 'Demo', 'organizationRole': 'admin', 'billingType': 'stripe_subscription', 'planDisplayName': 'Max'}
    else:
        known['customApiKeyResponses'] = {'approved': [KEY[-20:]], 'rejected': []}
    (config / '.claude.json').write_text(json.dumps(known, indent=2), encoding='utf-8')
    (config / 'settings.json').write_text(json.dumps({'theme': theme, 'spinnerTipsEnabled': False, 'showTurnDuration': False, 'spinnerVerbs': {'mode': 'replace', 'verbs': ['Working']}, 'permissions': {'defaultMode': 'acceptEdits', 'allow': ['Bash', 'Read', 'Edit', 'Write', 'Skill']}}, indent=2), encoding='utf-8')


def environment(home, port, has_account):
    """This one without a word of Claude Code or of dforge in it, and with every address but the stand-in's refused."""
    env = {name: value for name, value in os.environ.items() if not name.upper().startswith(('CLAUDE', 'ANTHROPIC', 'DFORGE', 'CODEX', 'GIT_'))}
    address = f'http://127.0.0.1:{port}'
    env |= {name: str(home) for name in ['HOME', 'USERPROFILE']}
    env |= {'CLAUDE_CONFIG_DIR': str(home / '.claude'), 'APPDATA': str(home / 'AppData/Roaming'), 'LOCALAPPDATA': str(home / 'AppData/Local'), 'TEMP': str(home / 'tmp'), 'TMP': str(home / 'tmp'),
            'GIT_CONFIG_GLOBAL': str(home / '.gitconfig'), 'GIT_CONFIG_NOSYSTEM': '1', 'GIT_TERMINAL_PROMPT': '0',
            'ANTHROPIC_BASE_URL': address, 'HTTPS_PROXY': address, 'HTTP_PROXY': address, 'NO_PROXY': '127.0.0.1',
            'CLAUDE_CODE_NO_FLICKER': '1', 'CLAUDE_CODE_MAX_RETRIES': '0', 'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC': '1', 'DISABLE_AUTOUPDATER': '1', 'DISABLE_TELEMETRY': '1', 'DISABLE_ERROR_REPORTING': '1'}
    # Words that open nothing: a login is asked for before the first request, and the stand-in lets anybody in.
    env |= {'CLAUDE_CODE_OAUTH_TOKEN': 'no-token-of-anybody', 'CLAUDE_CODE_SUBSCRIPTION_TYPE': 'max'} if has_account else {'ANTHROPIC_API_KEY': KEY}
    for one in ['tmp', 'AppData/Roaming', 'AppData/Local']:
        (home / one).mkdir(parents=True)
    return env


def in_window(terminal, theme, points):
    """The settings of the portable Windows Terminal, beside its program: they are no other's."""
    scheme = {'dark': 'Campbell', 'light': 'One Half Light'}[theme]
    settings = {'theme': theme, 'defaultProfile': WINDOW, 'alwaysShowTabs': False, 'showTabsInTitlebar': False, 'confirmCloseAllTabs': False,
                'disabledProfileSources': [f'Windows.Terminal.{one}' for one in ['Wsl', 'Azure', 'PowershellCore', 'SSH', 'VisualStudio']],
                'profiles': {'defaults': {'scrollbarState': 'hidden', 'colorScheme': scheme, 'cursorShape': 'filledBox', 'font': {'face': FONT, 'size': points}},
                             'list': [{'guid': WINDOW, 'name': 'Claude Code', 'commandline': 'cmd.exe /c exit'}]}}
    folder = terminal.parent / 'settings'
    folder.mkdir(exist_ok=True)
    (folder / 'settings.json').write_text(json.dumps(settings, indent=2), encoding='utf-8')


def answers_of(asked, shop):
    if asked.answers is None:
        return cases.CASES[asked.case].answers(shop)
    found = importlib.util.spec_from_file_location('answers', asked.answers)
    module = importlib.util.module_from_spec(found)
    found.loader.exec_module(module)
    return module.answers(cases.Shop(shop))


def main():
    asked = arguments()
    sys.stdout.reconfigure(encoding='utf-8')
    case = cases.CASES[asked.case]
    columns, rows = map(int, (asked.size or case.size).split('x'))
    work = asked.at.resolve() if asked.at else pathlib.Path(tempfile.mkdtemp(prefix='dforge-drive-')).resolve()
    home, shop = work / 'home', work / 'home/shop'
    out = (asked.out or pathlib.Path(tempfile.gettempdir()) / 'dforge-screens' / asked.case).resolve()
    out.mkdir(parents=True, exist_ok=True)
    has_account = asked.limits != 'none'
    job, desktop, model, code = windows.Job(), None, None, 1

    # Three ends, each behind the last: terminal.py's own, the job's here, and this program's, with which Windows closes the job.
    for seconds, does in [(asked.limit, job.end), (asked.limit + 90, lambda: os._exit(3))]:
        end = threading.Timer(seconds, does)
        end.daemon = True
        end.start()
    try:
        profile(home, shop, asked.theme, has_account)
        case.lay(shop)
        # A copy: a session lays types into the folder from which it loads a mod.
        shutil.copytree(asked.plugin, home / asked.plugin.name, ignore=shutil.ignore_patterns('types'))
        model = Model(answers_of(asked, shop), out / 'model.log', [int(one) for one in asked.limits.split(',')] if has_account else None, asked.limit)
        steps = json.loads(asked.steps.read_text(encoding='utf-8')) if asked.steps else case.steps
        config = {'columns': columns, 'rows': rows, 'out': str(out), 'steps': steps, 'limit': asked.limit - 15, 'isWindow': bool(asked.window), 'private': sorted({one for one in [os.environ.get('USERNAME', ''), pathlib.Path.home().name] if len(one) > 2}), 'cwd': str(shop),
                  'command': [asked.claude, '--no-chrome', '--plugin-dir', str(home / asked.plugin.name)], 'env': environment(home, model.port, has_account)}
        (work / 'config.json').write_text(json.dumps(config), encoding='utf-8')
        command = [sys.executable, str(HERE / 'terminal.py'), str(work / 'config.json')]
        if asked.window:
            in_window(asked.window, asked.theme, asked.font)
            desktop = windows.Desktop(f'dforge-drive-{os.getpid()}')
            command = [str(asked.window.resolve()), '--size', f'{columns},{rows}', *command]
        log = out / 'drive.log'
        log.unlink(missing_ok=True)
        job.start(command, work, desktop and desktop.name)
        # The first program that is ours to wait for is terminal.py: it writes the last line of its log, and ends.
        while job.pids() and not (log.exists() and is_over(log)):
            time.sleep(0.3)
        text = log.read_text(encoding='utf-8') if log.exists() else 'the terminal did not start: a portable Windows Terminal draws one drive at a time\n'
        print(text, end='')
        code = 0 if 'all steps are done' in text else 1
        time.sleep(1.5)
    finally:
        still = [name for name in map(windows.name_of, job.pids()) if name]
        own = {'WindowsTerminal.exe', 'OpenConsole.exe', 'conhost.exe', pathlib.Path(sys.executable).name, 'python.exe'}
        print('still ran when Claude Code had closed: ' + (', '.join(sorted(one for one in still if one not in own)) or 'nothing'))
        job.end()
        ended = time.time() + 10
        while job.pids() and time.time() < ended:
            time.sleep(0.1)
        if model:
            model.close()
        if desktop:
            desktop.close()
        left = [f'{pid} {windows.name_of(pid)}' for pid in job.pids()] + windows.naming(work)
        print(f'programs left: {len(left)}' + ''.join(f'\n  {one}' for one in left))
        if asked.keep:
            print(f'the toy: {shop}')
        else:
            remove(work)
        print(f'the screens: {out}')
    return 1 if left else code


def remove(folder):
    """Git's objects are read-only, and a file of a program that has just ended can be held for a moment."""
    for _ in range(20):
        shutil.rmtree(folder, onexc=lambda does, path, _: (os.chmod(path, 0o700), does(path)) if does is os.unlink and not os.access(path, os.W_OK) else None)
        if not folder.exists():
            return
        time.sleep(0.5)
    print(f'could not be deleted: {folder}')


def is_over(log):
    return 'Claude Code has closed' in (text := log.read_text(encoding='utf-8')) or 'did not close by itself' in text or 'ended by its own limit' in text


if __name__ == '__main__':
    sys.exit(main())
