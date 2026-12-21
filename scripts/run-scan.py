"""The linked hourly job supplies private Site access on stdin. No browser session needed."""
import hashlib
import hmac
import json
import sys
import time
import urllib.error
import urllib.request

ORIGIN = "https://grot-signal-desk-mio.kh-ng-gian-l-2274.chatgpt.site"
class SameOrigin(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def call(path, method, token):
    stamp = str(int(time.time()))
    key = hashlib.sha256(("grot-job-key/v1/" + token).encode()).digest()
    proof = hmac.new(key, (stamp + "\n" + method + "\n" + path).encode(), hashlib.sha256).hexdigest()
    req = urllib.request.Request(ORIGIN + path, method=method, data=b"{}" if method == "POST" else None, headers={
        "OAI-Sites-Authorization": "Bearer " + token, "X-Grot-Time": stamp, "X-Grot-Proof": proof,
        "Content-Type": "application/json", "Accept": "application/json"
    })
    try:
        with urllib.request.build_opener(SameOrigin()).open(req, timeout=120) as response:
            return json.load(response)
    except urllib.error.HTTPError as exc:
        raise RuntimeError("Site request returned HTTP " + str(exc.code)) from None

if __name__ == "__main__":
    token = json.loads(sys.stdin.readline())["token"]
    receipt = call("/api/jobs/scan", "POST", token)
    check = call("/api/jobs/status", "GET", token)
    if check.get("checked", 0) < receipt["checked"]:
        raise RuntimeError("Scheduled scan receipt was not persisted")
    print(json.dumps({"run": receipt, "confirmed": check["checked"]}, ensure_ascii=False))
