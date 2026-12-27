#!/usr/bin/env bash
# Fabrique l'APK signé à partir de dist/index.html, sans Gradle ni SDK Google :
# seulement les paquets Debian/Ubuntu aapt, apksigner, zipalign, dalvik-exchange, android-sdk-platform-23.
set -euo pipefail
cd "$(dirname "$0")"
source ./projet.conf   # NOM, PAQUET, VERSION, CODE, FICHIER

SDK=/usr/lib/android-sdk/platforms/android-23/android.jar
CLE=${CLE:-./signature.jks}
MDP_FICHIER=${MDP_FICHIER:-./signature.mdp}
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT

[ -f ../dist/index.html ] || { echo "dist/index.html absent : lancer d'abord la compilation du jeu"; exit 1; }

# Clé de signature : créée une seule fois. Sans elle, une mise à jour ne pourra pas remplacer l'app installée.
if [ ! -f "$CLE" ]; then
  head -c 24 /dev/urandom | base64 | tr -d '/+=\n' > "$MDP_FICHIER"
  keytool -genkeypair -keystore "$CLE" -storepass:file "$MDP_FICHIER" -alias jeu \
    -keyalg RSA -keysize 4096 -validity 20000 -dname "CN=$NOM"
fi

mkdir -p "$T/res" "$T/classes" "$T/assets"
cp -r res/. "$T/res/"; cp -r ../dist/. "$T/assets/"
printf '<?xml version="1.0" encoding="utf-8"?>\n<resources><string name="nom">%s</string></resources>\n' "$NOM" > "$T/res/values/nom.xml"
sed -e "s/@PAQUET@/$PAQUET/" -e "s/@CODE@/$CODE/" -e "s/@VERSION@/$VERSION/" AndroidManifest.xml > "$T/AndroidManifest.xml"

find src -name '*.java' > "$T/sources"
mkdir -p "$T/souches"   # classes postérieures au SDK 23 : pour compiler seulement, hors de l'APK
javac -nowarn -Xlint:-options -encoding UTF-8 -source 8 -target 8 -bootclasspath "$SDK" \
  -d "$T/souches" $(find souches -name '*.java')
javac -nowarn -Xlint:-options -encoding UTF-8 -source 8 -target 8 \
  -classpath "$T/souches" -bootclasspath "$SDK" -d "$T/classes" @"$T/sources"
(cd "$T/classes" && dalvik-exchange --dex --min-sdk-version=26 --output="$T/classes.dex" .)

aapt package -f -M "$T/AndroidManifest.xml" -S "$T/res" -A "$T/assets" -I "$SDK" -0 arsc -F "$T/brut.apk"
(cd "$T" && aapt add brut.apk classes.dex > /dev/null)
zipalign -f -p 4 "$T/brut.apk" "$T/aligne.apk"
mkdir -p ../livraison
apksigner sign --ks "$CLE" --ks-pass "file:$MDP_FICHIER" --out "../livraison/$FICHIER" "$T/aligne.apk"
rm -f "../livraison/$FICHIER.idsig"
apksigner verify --verbose "../livraison/$FICHIER" | grep -E '^Verifie(s|d using v[23])'
aapt dump badging "../livraison/$FICHIER" | grep -E '^(package|application:|uses-permission|sdkVersion|targetSdk)'
