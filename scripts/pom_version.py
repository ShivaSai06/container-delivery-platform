#!/usr/bin/env python3
"""Print the project version from a Maven POM. Usage: pom_version.py <pom.xml>"""

import sys
import xml.etree.ElementTree as ElementTree

version = ElementTree.parse(sys.argv[1]).getroot().findtext("{http://maven.apache.org/POM/4.0.0}version")
if not version:
    sys.exit("No version in the POM")
print(version)
