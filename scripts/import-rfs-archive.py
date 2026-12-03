"""Build daily snapshots from a full checkout of beyondtracks/nsw-rfs-majorincidents-archive."""
import json
import re
import subprocess
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo


def main(repository):
    git = ["git", "-C", repository]
    shallow = subprocess.check_output([*git, "rev-parse", "--is-shallow-repository"], text=True)
    if shallow.strip() != "false":
        raise ValueError("The RFS archive must include its complete Git history")

    commits = subprocess.check_output(
        [*git, "log", "--format=%cI %H", "--", "majorIncidents.json"], text=True
    )
    sydney = ZoneInfo("Australia/Sydney")
    council = re.compile(r"COUNCIL AREA:\s*([^<]*)", re.IGNORECASE)
    days = {}
    with subprocess.Popen(
        [*git, "cat-file", "--batch"], stdin=subprocess.PIPE, stdout=subprocess.PIPE
    ) as objects:
        for line in commits.splitlines():
            stamp, commit = line.split()
            captured = datetime.fromisoformat(stamp)
            day = captured.astimezone(sydney).date().isoformat()
            if day in days:
                continue

            objects.stdin.write(f"{commit}:majorIncidents.json\n".encode())
            objects.stdin.flush()
            header = objects.stdout.readline().split()
            if len(header) != 3 or header[1] != b"blob":
                continue
            payload = objects.stdout.read(int(header[2]))
            objects.stdout.read(1)
            try:
                features = json.loads(payload)["features"]
                descriptions = [feature["properties"]["description"] for feature in features]
            except (ValueError, TypeError, KeyError):
                continue
            if not isinstance(features, list) or any(not isinstance(d, str) for d in descriptions):
                continue
            councils = [council.search(description) for description in descriptions]
            narromine = (
                sum(match[1].strip().casefold() == "narromine" for match in councils)
                if all(match and match[1].strip() for match in councils)
                else None
            )
            days[day] = {"day": day, "statewide": len(features), "narromine": narromine}

    if len(days) < 2:
        raise ValueError("Insufficient valid RFS feed snapshots")
    revision = subprocess.check_output([*git, "rev-parse", "HEAD"], text=True).strip()
    Path("scripts/rfs-archive.json").write_text(
        json.dumps({"revision": revision, "snapshots": [days[day] for day in sorted(days)]},
                   separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    print(f"RFS archive: {len(days)} snapshot days, {min(days)} to {max(days)}")


if __name__ == "__main__":
    main(sys.argv[1])
