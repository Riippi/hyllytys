#!/bin/sh
# Hakee Porin kartta-aineiston OpenStreetMapista (Overpass). © OpenStreetMap contributors, ODbL.
set -e
cd "$(dirname "$0")/.."
mkdir -p data/raw
BB="61.443,21.728,61.506,21.857"
q() {
  echo "-> $1"
  curl -sS --fail -m 200 -A "map-research/1.0" --data-urlencode "data=[out:json][timeout:180];$2" \
    https://overpass-api.de/api/interpreter -o "data/raw/$1.json"
  sleep 5
}
q buildings "(way[building]($BB);relation[building][type=multipolygon]($BB););out body geom;"
q roads "way[highway]($BB);out body geom;"
q areas "(way[natural~'^(water|wood|scrub|wetland|beach)\$']($BB);relation[natural~'^(water|wood)\$']($BB);way[landuse]($BB);relation[landuse~'^(forest|residential|industrial|farmland|meadow)\$']($BB);way[leisure~'^(park|pitch|garden|golf_course|track)\$']($BB);way[amenity=parking]($BB);way[waterway=riverbank]($BB););out body geom;"
q rail "way[railway=rail]($BB);out body geom;"
q pois "(nwr[shop~'^(supermarket|convenience)\$']($BB);nwr[amenity=charging_station]($BB);node[natural=tree]($BB););out center tags;"
