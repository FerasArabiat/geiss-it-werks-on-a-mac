#!/usr/bin/env python3
"""
The folder for Glasshouse's community catalog: ../geiss without "My mix", which only
the mixer page can fill.

    python3 glasshouse/catalog.py <catalog checkout>/packages/screensavers/geiss

Raise "version" in saver.json first, or no one is offered the update.
"""
import json
import os
import re
import shutil
import sys

SAVER = os.path.join(os.path.dirname(os.path.abspath(__file__)), "geiss")

if len(sys.argv) != 2 or os.path.basename(os.path.normpath(sys.argv[1])) != "geiss":
    sys.exit(__doc__.strip())
to = sys.argv[1]
with open(os.path.join(SAVER, "saver.json"), encoding="utf-8") as f:
    text = f.read()
# The last of the options, so the one before it loses its comma.
packed, count = re.subn(r',\n +\{ "id": "mix",.*\n', "\n", text)
whole, rest = json.loads(text), json.loads(packed)
whole["choices"]["options"] = [option for option in whole["choices"]["options"] if option["id"] != "mix"]
if count != 1 or whole != rest:
    sys.exit("saver.json is not laid out as expected, so nothing was written.")
if os.path.isdir(to):
    shutil.rmtree(to)
shutil.copytree(SAVER, to, ignore=shutil.ignore_patterns(".*"))
with open(os.path.join(to, "saver.json"), "w", encoding="utf-8") as f:
    f.write(packed)
print("Geiss %s, %d options, %d files in %s" % (rest["version"], len(rest["choices"]["options"]), len(os.listdir(to)), to))
