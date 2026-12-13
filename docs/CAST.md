# Castování na televizi (Google Cast)

Trénink se spustí z tabletu a běží na televizi. Tablet zůstane jako ovladač (pauza, pomalá ukázka, konec) a jen na něm se ukládá postup. Televize nic neukládá.

Castování je vypnuté, dokud v `src/config/cast.json` není ID aplikace z Google Cast konzole. Bez něj se tlačítko neukáže a nic se nenačítá.

## Co je potřeba

- Televize s Chromecastem nebo Google TV, ve stejné Wi-Fi jako tablet.
- Na tabletu **prohlížeč Chrome** (Android) a webová verze aplikace, klidně přidaná na plochu. Z nainstalované Android aplikace (APK) a z iPadu castovat nejde.
- Webová verze musí být na internetu přes HTTPS (GitHub Pages stačí), protože si ji televize načítá sama.

## Zapnutí (jednou)

1. Přihlaste se do [Google Cast SDK Developer Console](https://cast.google.com/publish). Registrace vývojáře je za jednorázový poplatek (v době psaní 5 USD).
2. **Add New Application → Custom Receiver.** Jako adresu zadejte web aplikace s `?cast` na konci, například `https://<účet>.github.io/treninkova-podlozka/?cast`.
3. Konzole vydá **Application ID** (osm znaků). Zapište ho do `src/config/cast.json`:
   ```json
   { "appId": "ABCD1234" }
   ```
4. Dokud aplikace není zveřejněná, funguje jen na televizích, které v konzoli zaregistrujete: **Add New Device** a sériové číslo zařízení. Potom televizi restartujte; podle Googlu může trvat i čtvrt hodiny, než se změna projeví.
5. Nasaďte web (push do `master`) a na tabletu otevřete webovou verzi v Chromu.

Aby castování fungovalo i kamarádům, je potřeba buď zaregistrovat i jejich televize, nebo aplikaci v konzoli zveřejnit (**Publish**).

## Použití

1. Na obrazovce hráče klepněte vpravo nahoře na **Televize** a vyberte zařízení. Tlačítko je vidět, jen když Chrome nějakou televizi v síti najde.
2. Spusťte trénink jako obvykle. Rozcvička proběhne na tabletu, trénink na televizi.
3. Tablet nechte zapnutý. Po tréninku se na něm ukáže výsledek a uloží se XP.
4. Spojení ukončíte stejným tlačítkem (**Vysílá se na TV**).

Když se spojení přeruší, televize cvičení dohraje a tablet nabídne uložit to, co se do té doby stihlo.

## Zkoušení bez televize

Dvě záložky jednoho prohlížeče se propojí místo Google Cast přes `BroadcastChannel`:

- „televize“: adresa aplikace s `?cast&castdev`
- „tablet“: adresa aplikace s `?castdev` (hodí se i `?demo&castdev`)

Na tabletu pak klepněte na **Televize**. Záložka na pozadí běží v prohlížeči zpomaleně, proto mějte obě okna vedle sebe.

## Jak to funguje

| Soubor | Co dělá |
|---|---|
| `src/cast/protocol.js` | zprávy mezi tabletem a televizí |
| `src/cast/transport.js` | spojení: Google Cast a zkušební spojení dvou záložek |
| `src/cast/sender.js` | tablet: stav spojení, posílání zpráv |
| `src/cast/receiver.js` | televize: spustí přehrávač podle zprávy, hlásí průběh a výsledek |
| `src/screens/castRemote.js` | ovladač na tabletu |
| `src/screens/castIdle.js` | čekací obrazovka na televizi |

Tablet pošle zprávou `start` jen jméno a dres hráče, seznam cviků, podložku, tempo a hlasitosti. Postup, PIN ani fotka se neposílají.

## Co ještě chybí

- Castování z nainstalované Android aplikace (vyžaduje nativní doplněk).
- Zápas a rozcvička na televizi; castuje se jen trénink.
- Ověření na skutečném zařízení. Spojení přes Google Cast je napsané podle dokumentace a vyzkoušené jen ve zkušebním režimu dvou záložek.
