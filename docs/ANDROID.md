# Sestavení Android / Android TV aplikace

Aplikace je webová (Vite) zabalená do Androidu přes Capacitor. Stejný kód běží i v prohlížeči.

## Postup

```bash
npm install
npm run cap:sync                 # build webu a kopie do android/
cd android
./gradlew assembleDebug          # Windows: .\gradlew.bat assembleDebug
```

Totéž jedním příkazem: `npm run android:debug` na Windows, `npm run android:debug-mac` na macOS a Linuxu.

APK najdete v `android/app/build/outputs/apk/debug/app-debug.apk`. Do televize se dá nahrát přes ADB (`adb install app-debug.apk`) nebo z USB.

## Stálý podpisový klíč

Android dovolí nainstalovat novou verzi přes starou jen tehdy, když jsou obě podepsané stejným klíčem. Bez nastavení se APK podepíše ladicím klíčem počítače, na kterém vzniklo, a ten je na GitHubu při každém sestavení jiný. Klíč stačí vytvořit jednou:

```bash
cd android
keytool -genkeypair -v -keystore podlozka.keystore -alias podlozka -keyalg RSA -keysize 2048 -validity 10000
```

Soubor `podlozka.keystore` a heslo si dobře uschovejte mimo repozitář. Bez nich už aplikaci nepůjde aktualizovat.

**Sestavení na vlastním počítači:** vedle klíče vytvořte `android/keystore.properties` (není v gitu):

```properties
storeFile=podlozka.keystore
storePassword=…
keyAlias=podlozka
keyPassword=…
```

S klíčem jde na vlastním počítači sestavit i ostrá varianta: `cd android && ./gradlew assembleRelease`, APK je pak v `android/app/build/outputs/apk/release/app-release.apk`. Bez klíče by vzniklo nepodepsané APK, které nejde nainstalovat.

**Sestavení na GitHubu:** v repozitáři v Settings → Secrets and variables → Actions přidejte čtyři tajné hodnoty:

| Název | Hodnota |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | výstup `base64 -i podlozka.keystore` |
| `ANDROID_KEYSTORE_PASSWORD` | heslo k souboru |
| `ANDROID_KEY_ALIAS` | `podlozka` |
| `ANDROID_KEY_PASSWORD` | heslo ke klíči (obvykle stejné) |

S těmito hodnotami GitHub při vydání staví ostrou variantu (release). Bez nich jen ladicí (debug) podepsanou náhodným klíčem.

Kdo má nainstalovanou verzi podepsanou jiným klíčem, musí ji jednou odinstalovat. Postup si předtím uloží v Rodiče → Data a zabezpečení → Zálohovat do souboru.

## Aktualizace z aplikace

Aplikace v Rodiče → Aktualizace nabízí novější stabilní vydání z GitHubu. Aby se APK nabídlo ke stažení přes nainstalovanou aplikaci, musí sedět:

- vydání není koncept ani předběžné a jeho značka má tvar `vX.Y.Z`,
- příloha se jmenuje přesně `treninkova-podlozka.apk` (ladicí sestavení má `treninkova-podlozka-debug.apk` a vydání je předběžné),
- popis vydání končí řádkem `<!-- update: {...} -->` s balíčkem, číslem verze, variantou a otiskem podpisu. Řádek píše CI (`scripts/release-notes.mjs`) z údajů přečtených ze skutečného APK (`aapt2 dump badging`, `apksigner verify --print-certs`); když nesedí s verzí nebo značkou, vydání se nevytvoří,
- nainstalovaná aplikace má stejný balíček a stejný otisk podpisu, není ladicí a má nižší číslo verze.

Je to předběžná kontrola, aby rodič nestahoval soubor, který nepůjde nainstalovat. Samotný soubor ověří Android při instalaci: jiný podpis nebo nižší verzi odmítne a stávající aplikaci i data nechá být. Aplikace sama nic neinstaluje a nemá oprávnění instalovat balíčky; stažení předá prohlížeči.

Vydání starší než tato funkce (do 1.5.0 včetně) řádek v popisu nemají, takže se z nich přímé stažení nenabídne.

## Windows a diakritika v cestě

Gradle neumí cesty s diakritikou. Pomůže ASCII alias disku:

```bat
subst X: "C:\cesta\k\projektu"
cd X:\android
.\gradlew.bat assembleDebug
```

## Požadavky

- JDK 17 nebo novější
- Android SDK (platforma 34, build tools)
- Node.js 18 nebo novější

## Ovládání na televizi

Aplikace je určená pro D‑pad: šipky mění výběr, OK potvrzuje a tlačítko Zpět se vrací. Při tréninku OK pozastaví a šipka nahoru zopakuje ukázku pomalu. V ukázce cviku z katalogu, ze zápasu a z pauzy jsou na televizi tři tlačítka (Krok vzad, Start/Stop, Krok vpřed): šipky doleva a doprava mezi nimi přesouvají výběr, OK vybrané stiskne a Zpět ukázku opustí.
