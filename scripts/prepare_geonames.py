#!/usr/bin/env python3
"""Cut the GeoNames U.S. dump down to the rows section 3 needs.

Input : US.zip from https://download.geonames.org/export/dump/ (about 70 MB, not kept in the repository)
Output: data/geo/geonames_us_places.tsv.gz  (populated places and townships only)

Usage: python3 scripts/prepare_geonames.py /path/to/US.zip
"""
import gzip
import io
import sys
import zipfile

src = sys.argv[1]
kept = total = 0
with zipfile.ZipFile(src) as z, gzip.GzipFile('data/geo/geonames_us_places.tsv.gz', 'wb', mtime=0) as out:
    out.write('geonameid\tname\tasciiname\tlat\tlon\tfeature_class\tfeature_code\tstate\tcounty_fips3\tpopulation\n'.encode())
    with z.open('US.txt') as f:
        for line in io.TextIOWrapper(f, encoding='utf8'):
            p = line.rstrip('\n').split('\t')
            total += 1
            # P = populated place; A/ADM3 = township or other county subdivision
            if p[6] == 'P' or (p[6] == 'A' and p[7] == 'ADM3'):
                out.write(('\t'.join([p[0], p[1], p[2], p[4], p[5], p[6], p[7], p[10], p[11], p[14]]) + '\n').encode())
                kept += 1
print(f'kept {kept} of {total} GeoNames rows')
