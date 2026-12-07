#!/usr/bin/env python3
"""Download a Drive file with a service account, so the file need not be link-shared.

Usage: drive_download.py FILE_ID OUT_PATH
Reads the service-account JSON key from env GOOGLE_SA_JSON. Share the Drive file
with the service account's client_email (Viewer) and set General access to Restricted.
"""
import base64, json, os, sys, time, urllib.parse, urllib.request
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding

def b64(b): return base64.urlsafe_b64encode(b).rstrip(b"=")

def token(sa):
    now = int(time.time())
    head = b64(json.dumps({"alg": "RS256", "typ": "JWT"}).encode())
    claim = b64(json.dumps({"iss": sa["client_email"], "scope": "https://www.googleapis.com/auth/drive.readonly",
                            "aud": sa["token_uri"], "iat": now, "exp": now + 3600}).encode())
    key = serialization.load_pem_private_key(sa["private_key"].encode(), password=None)
    sig = b64(key.sign(head + b"." + claim, padding.PKCS1v15(), hashes.SHA256()))
    body = urllib.parse.urlencode({"grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
                                   "assertion": (head + b"." + claim + b"." + sig).decode()}).encode()
    with urllib.request.urlopen(urllib.request.Request(sa["token_uri"], data=body), timeout=60) as r:
        return json.load(r)["access_token"]

def main(file_id, out):
    sa = json.loads(os.environ["GOOGLE_SA_JSON"])
    req = urllib.request.Request(f"https://www.googleapis.com/drive/v3/files/{file_id}?alt=media&supportsAllDrives=true",
                                 headers={"Authorization": "Bearer " + token(sa)})
    with urllib.request.urlopen(req, timeout=600) as r, open(out, "wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
