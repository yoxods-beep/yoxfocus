#!/usr/bin/env python3
"""Habla con el navegador visible del agente por CDP: abrir una dirección y leer la página."""
import json, sys, time, urllib.request, urllib.parse
import websocket

CDP = "http://127.0.0.1:9222"
READ = """(() => {
  const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 };
  const links = [...document.querySelectorAll('a[href]')].filter(vis)
    .map(a => [a.innerText.trim().replace(/\\s+/g, ' ').slice(0, 80), a.href]).filter(l => l[0]).slice(0, 60);
  return { title: document.title, url: location.href,
           text: (document.body ? document.body.innerText : '').replace(/\\n{3,}/g, '\\n\\n'), links };
})()"""


def http(path, method="GET"):
    req = urllib.request.Request(CDP + path, method=method)
    return json.load(urllib.request.urlopen(req, timeout=5))


def tab():
    pages = [t for t in http("/json") if t["type"] == "page" and not t["url"].startswith("devtools:")]
    return pages[0] if pages else http("/json/new?about:blank", "PUT")


class Session:
    def __init__(self, t):
        self.ws = websocket.create_connection(t["webSocketDebuggerUrl"], timeout=20, suppress_origin=True)
        self.n = 0

    def call(self, method, **params):
        self.n += 1
        self.ws.send(json.dumps({"id": self.n, "method": method, "params": params}))
        while True:
            msg = json.loads(self.ws.recv())
            if msg.get("id") == self.n:
                if "error" in msg:
                    raise RuntimeError(msg["error"]["message"])
                return msg["result"]


def evaluate(s, code):
    return s.call("Runtime.evaluate", expression=code, returnByValue=True)["result"].get("value")


def main():
    action = sys.argv[1]
    s = Session(tab())
    if action == "open":
        s.call("Page.bringToFront")
        err = s.call("Page.navigate", url=sys.argv[2]).get("errorText")
        if err:
            print(json.dumps({"error": err}))
            return
        end = time.time() + 12
        while time.time() < end:
            time.sleep(0.25)
            try:
                if evaluate(s, "document.readyState") in ("interactive", "complete"):
                    break
            except RuntimeError:
                pass
        time.sleep(0.4)
    limit = int(sys.argv[3]) if len(sys.argv) > 3 else 12000
    page = evaluate(s, READ) or {}
    text = page.get("text", "")
    page["text"] = text[:limit]
    page["truncated"] = len(text) > limit
    print(json.dumps(page, ensure_ascii=False))


main()
