"""Extract the two published Dubbo & Western NSW total series from a JSA workbook."""
import argparse
import io
import json
import math
import posixpath
import re
import sys
from datetime import date, timedelta
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit
from urllib.request import urlopen
from xml.etree import ElementTree as ET
from zipfile import ZipFile

PAGE = "https://www.jobsandskills.gov.au/data/internet-vacancy-index"
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
REGION = "Dubbo & Western NSW"
HEADER = ["Level", "State", "region", "ANZSCO_CODE", "ANZSCO_TITLE"]


class Downloads(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = set()

    def handle_starttag(self, tag, attrs):
        if tag != "a":
            return
        url = urljoin(PAGE, dict(attrs).get("href") or "")
        parts = urlsplit(url)
        if (parts.scheme == "https" and parts.netloc == "www.jobsandskills.gov.au"
                and re.fullmatch(r"/sites/default/files/\d{4}-\d{2}/internet_vacancies_anzsco2_occupations_ivi_regions_-_[a-z]+_\d{4}\.xlsx",
                                 parts.path, re.IGNORECASE)):
            self.urls.add(url)


def download(url, limit):
    with urlopen(url, timeout=15) as response:
        if urlsplit(response.url).netloc != "www.jobsandskills.gov.au":
            raise ValueError("Unexpected JSA download host")
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError("JSA download exceeds size limit")
    return data


def latest():
    parser = Downloads()
    parser.feed(download(PAGE, 4_000_000).decode("utf-8"))
    if not parser.urls:
        raise ValueError("Regional workbook link missing on JSA release page")
    return io.BytesIO(download(max(parser.urls), 18_000_000))


def extract(source):
    series = {}
    with ZipFile(source) as book:
        def xml(path):
            if book.getinfo(path).file_size > 60_000_000:
                raise ValueError("Oversized workbook component")
            return ET.fromstring(book.read(path))

        workbook = xml("xl/workbook.xml")
        settings = workbook.find(NS + "workbookPr")
        if settings is not None and settings.get("date1904") in ("1", "true"):
            raise ValueError("Unexpected workbook date epoch")
        sheets = {sheet.get("name"): sheet.get(REL + "id")
                  for sheet in workbook.find(NS + "sheets")}
        relations = {rel.get("Id"): rel.get("Target") for rel in xml("xl/_rels/workbook.xml.rels")}
        strings = ["".join(text.text or "" for text in item.iter(NS + "t"))
                   for item in xml("xl/sharedStrings.xml")]

        def row_cells(row):
            cells = {}
            for cell in row.findall(NS + "c"):
                column = cell.get("r").rstrip("0123456789")
                value = cell.findtext(NS + "v")
                if value is not None:
                    cells[column] = strings[int(value)] if cell.get("t") == "s" else value
            return cells

        for sheet_name, key in (("Averaged", "ivi-ads"), ("Indexed", "ivi-index")):
            target = relations[sheets[sheet_name]]
            path = target.lstrip("/") if target.startswith("/") else posixpath.join("xl", target)
            rows = iter(xml(path).find(NS + "sheetData"))
            fields = row_cells(next(rows))
            if [fields.pop(column, None) for column in "ABCDE"] != HEADER:
                raise ValueError("Unexpected IVI column headings")
            totals = []
            for row in rows:
                cells = row_cells(row)
                if [cells.get(column) for column in "ABCDE"] == ["1", "NSW", REGION, "0", REGION + " TOTAL"]:
                    totals.append(cells)
            if len(totals) != 1:
                raise ValueError("Expected one Dubbo & Western NSW total")
            points = []
            for column, serial in fields.items():
                day = date(1899, 12, 30) + timedelta(days=int(serial))
                if day.day != 1 or day < date(2010, 5, 1) or day > date.today():
                    raise ValueError("Unexpected IVI month")
                raw = totals[0].get(column)
                value = float(raw) if raw not in (None, "", "np", "n.p.", "..") else None
                if value is not None and (not math.isfinite(value) or not 0 <= value <= 1_000_000):
                    raise ValueError("Unexpected IVI value")
                points.append({"at": (day - date(1970, 1, 1)).days * 86400000, "n": value})
            if len(points) < 12 or points[-1]["n"] is None:
                raise ValueError("Incomplete IVI series")
            if any(a["at"] >= b["at"] for a, b in zip(points, points[1:])):
                raise ValueError("Unordered IVI months")
            series[key] = points
    if [p["at"] for p in series["ivi-ads"]] != [p["at"] for p in series["ivi-index"]]:
        raise ValueError("IVI sheet month mismatch")
    return series


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", nargs="?", help="Use a local workbook; omit to fetch the latest release")
    args = parser.parse_args()
    try:
        print(json.dumps(extract(args.workbook or latest()), separators=(",", ":")))
    except (OSError, ValueError, KeyError, AttributeError, StopIteration) as error:
        sys.exit(f"IVI import failed: {error}")
