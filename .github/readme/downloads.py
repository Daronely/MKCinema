"""Total downloads: GitHub release downloads plus downloads served by the website (mkcinema.app/download/).

python3 downloads.py <out_dir>

- GitHub: every release asset's download count, leaving out checksum and update-info files.
- Website: the files mkcinema.app serves itself (status 200). Files the website hands on to a GitHub release
  (a 302 redirect) are already in the GitHub count, so they are not counted twice. Scripts, bots and
  checks (curl, wget, python, headless browsers, no user agent) are left out.
  The website part is a running total kept in downloads.json on the readme-assets branch: each run adds the whole
  UTC days since the last one, from Cloudflare's analytics. It needs the CF_API_TOKEN secret (a token with
  "Zone > Analytics > Read" for mkcinema.app) and the CF_ZONE_ID variable; without them the last total is kept.

Writes downloads.json (the numbers) and downloads-badge.json (a shields.io endpoint badge).
Standard library only."""
import datetime as dt, json, os, re, sys, urllib.request

REPO = os.environ.get("GITHUB_REPOSITORY", "itbelikethatbruh/MKCinema")
OUT = sys.argv[1] if len(sys.argv) > 1 else "."
# Website downloads from 2026-11-06 (when the zone's analytics start) to the end of 2026-11-28 UTC: 2,861
SEED = {"site": 2861, "site_until": "2026-11-28"}
SKIP_ASSET = re.compile(r"(SHA256SUMS|\.sha256$|\.sig$|\.intoto\.jsonl$|release\.json$|version\.json$)", re.I)
SKIP_PATH = re.compile(r"(SHA256SUMS|\.json$|\.png$)", re.I)
SKIP_UA = re.compile(r"curl|wget|python|go-http|bot|crawler|spider|github|headless", re.I)


def get(url, headers=None, data=None):
    req = urllib.request.Request(url, data=data, headers={"User-Agent": "mkcinema-readme", **(headers or {})})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode())


def github_total():
    h = {"Accept": "application/vnd.github+json"}
    if os.environ.get("GITHUB_TOKEN"):
        h["Authorization"] = f"Bearer {os.environ['GITHUB_TOKEN']}"
    total, page = 0, 1
    while True:
        rel = get(f"https://api.github.com/repos/{REPO}/releases?per_page=100&page={page}", h)
        if not rel:
            return total
        total += sum(a.get("download_count", 0) for r in rel for a in r.get("assets", []) if not SKIP_ASSET.search(a.get("name", "")))
        page += 1


def site_day(token, zone, day):
    q = ('query($z:String!,$a:Time!,$b:Time!){viewer{zones(filter:{zoneTag:$z}){httpRequestsAdaptiveGroups(limit:5000,'
         'filter:{datetime_geq:$a,datetime_lt:$b,clientRequestPath_like:"/download/%",'
         'clientRequestHTTPHost_in:["mkcinema.app","www.mkcinema.app"],edgeResponseStatus:200})'
         '{count dimensions{clientRequestPath userAgent}}}}}')
    nxt = day + dt.timedelta(days=1)
    body = json.dumps({"query": q, "variables": {"z": zone, "a": f"{day}T00:00:00Z", "b": f"{nxt}T00:00:00Z"}}).encode()
    j = get("https://api.cloudflare.com/client/v4/graphql", {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}, body)
    if j.get("errors"):
        raise RuntimeError(j["errors"][0].get("message", "GraphQL error"))
    n = 0
    for x in j["data"]["viewer"]["zones"][0]["httpRequestsAdaptiveGroups"]:
        d = x["dimensions"]
        if SKIP_PATH.search(d["clientRequestPath"] or "") or not d.get("userAgent") or SKIP_UA.search(d["userAgent"]):
            continue
        n += x["count"]
    return n


def short(n):
    return f"{n / 1e6:.1f}M" if n >= 1e6 else f"{n / 1e3:.1f}k".replace(".0k", "k") if n >= 1e4 else f"{n:,}"


def main():
    try:
        prev = get(f"https://raw.githubusercontent.com/{REPO}/readme-assets/downloads.json")
        if not isinstance(prev.get("site"), int) or not re.match(r"^\d{4}-\d\d-\d\d$", str(prev.get("site_until", ""))):
            prev = dict(SEED)
    except Exception:
        prev = dict(SEED)
    site, until = prev["site"], dt.date.fromisoformat(prev["site_until"])
    token, zone = os.environ.get("CF_API_TOKEN", ""), os.environ.get("CF_ZONE_ID", "")
    yesterday = dt.datetime.now(dt.timezone.utc).date() - dt.timedelta(days=1)
    if token and zone:
        day = until + dt.timedelta(days=1)
        while day <= yesterday:
            try:
                site += site_day(token, zone, day)
                until = day
            except Exception as e:  # keep what was counted; the next run carries on from here
                print(f"::warning::website downloads for {day} not counted yet: {e}")
                break
            day += dt.timedelta(days=1)
    else:
        print("::notice::CF_API_TOKEN or CF_ZONE_ID not set: the website count stays at its last total")
    gh = github_total()
    total = gh + site
    now = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ")
    os.makedirs(OUT, exist_ok=True)
    json.dump({"total": total, "github": gh, "site": site, "site_until": until.isoformat(), "updated": now},
              open(os.path.join(OUT, "downloads.json"), "w"), indent=1)
    json.dump({"schemaVersion": 1, "label": "downloads", "message": short(total), "color": "2ea44f",
               "cacheSeconds": 3600}, open(os.path.join(OUT, "downloads-badge.json"), "w"))
    print(f"downloads total={total} github={gh} site={site} (website counted to {until})")


if __name__ == "__main__":
    main()
