"""The stand-in for the model: it answers Claude Code's requests on this machine from a list, so that a drive costs nothing.

An answer is a dict: `text`, `tools` as [(name, input)], `after` in seconds that it thinks first, `tokens` that the context
holds from then on, `out` that the answer has, and `on`, words that the request has to hold. A function gives such a dict when it is asked.
Any other address that Claude Code calls comes here too, as to a proxy, and is refused: no word leaves the machine.
"""
import json, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def words_of(content):
    if isinstance(content, str):
        return content
    return '\n'.join(one.get('text') or words_of(one.get('content') or '') for one in content or [])


class Model:
    """Listens from the start until `close`, or for `limit` seconds."""

    def __init__(self, answers, log, limits, limit):
        self.answers, self.limits, self.count, self.tokens, self.lock = list(answers), limits, 0, 20_000, threading.Lock()
        self.log = open(log, 'w', encoding='utf-8', newline='\n')
        model = self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = 'HTTP/1.1'
            log_message = lambda *_: None

            def do_CONNECT(self):
                model.say(f'refused {self.path}')
                self.send_error(403)

            def give(self, kind, data, headers={}):
                self.send_response(200)
                for name, value in {'content-length': str(len(data)), 'content-type': kind, **headers}.items():
                    self.send_header(name, value)
                self.end_headers()
                self.wfile.write(data)

            def do_GET(self):
                self.do_POST()

            def do_POST(self):
                body = self.rfile.read(int(self.headers.get('content-length') or 0))
                if self.path.startswith('http'):
                    model.say(f'refused {self.path.split("?")[0]}')
                    return self.send_error(403)
                if not self.path.startswith('/v1/messages') or 'count_tokens' in self.path:
                    return self.give('application/json', b'{"input_tokens": 1000}' if 'count_tokens' in self.path else b'{}')
                asked = json.loads(body)
                given, tokens, number = model.answer(asked)
                time.sleep(given.get('after', 0.4))
                message, events = shape(asked, given, tokens, number)
                if asked.get('stream'):
                    data, kind = ''.join(f'event: {one["type"]}\ndata: {json.dumps(one)}\n\n' for one in events).encode(), 'text/event-stream'
                else:
                    data, kind = json.dumps(message).encode(), 'application/json'
                try:
                    self.give(kind, data, model.usage())
                except OSError:
                    model.say('nobody waited for that answer')

        self.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        self.server.daemon_threads = True
        self.server.handle_error = lambda *_: None  # Claude Code drops connections as it closes
        self.port = self.server.server_address[1]
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        end = threading.Timer(limit, self.close)
        end.daemon = True
        end.start()

    def say(self, words):
        with self.lock:
            if not self.log.closed:
                self.log.write(f'{time.strftime("%H:%M:%S")} {words}\n')
                self.log.flush()

    def answer(self, asked):
        """What the list has for the main conversation; "ok" for the small requests beside it, which bring few tools."""
        if len(asked.get('tools') or []) < 6:
            return {'text': 'ok'}, 1000, 0
        messages = asked['messages']
        last = max((i for i, one in enumerate(messages) if one['role'] == 'assistant'), default=-1)
        heard = '\n'.join(words_of(one['content']) for one in messages[last + 1:])
        with self.lock:
            self.count += 1
            number, given = self.count, self.answers[0] if self.answers else {'text': 'The script of this drive ends here.'}
            given = given() if callable(given) else given
            if given.get('on', '') not in heard:
                given = {'text': f'The script waits for "{given["on"]}" and did not hear it.'}
            elif self.answers:
                self.answers.pop(0)
            self.tokens = given.get('tokens', self.tokens + 900)
        self.say(f'{number} heard {json.dumps(heard[-1500:], ensure_ascii=False)}\n  said {json.dumps(given, ensure_ascii=False)}')
        return given, self.tokens, number

    def usage(self):
        """How much of its limits the made-up account has used, in the headers from which Claude Code reads it."""
        if self.limits is None:
            return {}
        now, head = int(time.time()), 'anthropic-ratelimit-unified-'
        found = {head + 'status': 'allowed', head + 'representative-claim': 'five_hour'}
        for name, percent, left in zip(['5h', '7d'], self.limits, [2.2 * 3600, 3.4 * 86400]):
            found |= {f'{head}{name}-status': 'allowed', f'{head}{name}-utilization': str(percent / 100), f'{head}{name}-reset': str(int(now + left))}
        return found

    def close(self):
        self.server.shutdown()
        self.server.server_close()
        with self.lock:
            self.log.close()


def shape(asked, given, tokens, number):
    """The answer as one message and as the events of a stream, in the form of the Messages API."""
    name = f'msg_{time.time_ns()}_{number}'
    blocks = [{'type': 'text', 'text': given['text']}] if given.get('text') else []
    blocks += [{'type': 'tool_use', 'id': f'toolu_{name}_{i}', 'name': tool, 'input': value} for i, (tool, value) in enumerate(given.get('tools', []))]
    usage = {'input_tokens': 1000, 'cache_creation_input_tokens': 0, 'cache_read_input_tokens': max(0, tokens - 1000), 'output_tokens': given.get('out', 10)}
    why = {'stop_reason': 'tool_use' if given.get('tools') else 'end_turn', 'stop_sequence': None}
    message = {'id': name, 'type': 'message', 'role': 'assistant', 'model': asked['model'], 'content': blocks, **why, 'usage': usage}
    events = [{'type': 'message_start', 'message': {**message, 'content': [], 'stop_reason': None}}]
    for index, one in enumerate(blocks):
        is_text = one['type'] == 'text'
        delta = {'type': 'text_delta', 'text': one['text']} if is_text else {'type': 'input_json_delta', 'partial_json': json.dumps(one['input'])}
        events += [{'type': 'content_block_start', 'index': index, 'content_block': {**one, **({'text': ''} if is_text else {'input': {}})}},
                   {'type': 'content_block_delta', 'index': index, 'delta': delta}, {'type': 'content_block_stop', 'index': index}]
    return message, [*events, {'type': 'message_delta', 'delta': why, 'usage': {'output_tokens': given.get('out', 10)}}, {'type': 'message_stop'}]
