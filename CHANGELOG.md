# Změny

Přehled změn aplikace Tréninková podložka. Formát vychází z [Keep a Changelog](https://keepachangelog.com/cs/1.1.0/), verze se řídí značkami (tagy) v repozitáři.

## Nevydáno

## 1.7.1 – 2026-12-26

### Přidáno
- Web: v prohlížeči je na výběru hráče tlačítko Celá obrazovka. V aplikaci pro Android a v nainstalované webové aplikaci se neukazuje.

### Opraveno
- Trénink: ukázku před cvikem jde přeskočit rovnou na odpočet, tlačítkem Přeskočit ukázku dole nebo v pauze (ovladač: OK a Přeskočit ukázku).

## 1.7.0 – 2026-12-14

### Změněno
- Android TV: ukázka cviku (z katalogu, ze zápasu i z pauzy) má jen tři tlačítka Krok vzad, Start/Stop a Krok vpřed. Šipky doleva a doprava přesouvají výběr, OK vybrané tlačítko stiskne a Zpět ukázku opustí. Krokovat jde oběma směry dokola i u cviků bez práce nohou. Na telefonu a při běžném tréninku se nic nemění.

### Opraveno
- Ovladač na obrazovce Domů: z Tréninku šipka dolů vede na kartu Tento týden (dřív skočila na Karty), z ní nahoru zpět na Trénink, doprava na Výzvu dne a z Výzvy dne doleva zpět na Tento týden.

## 1.6.1 – 2026-12-14

### Změněno
- Aktualizace: po potvrzení stažení aplikace poradí, co dělat, když se stahování nespustí.

### Opraveno
- Vydávání: verze 1.6.0 se na GitHubu nevytvořila, protože postup nepřečetl otisk podpisu z nové verze nástroje apksigner. Verze 1.6.1 je tak první vydání s aktualizacemi v Rodičích.

## 1.6.0 – 2026-12-14

### Přidáno
- Aktualizace v Rodičích: aplikace se nejvýše jednou denně zeptá GitHubu, jestli vyšlo novější stabilní vydání. Na výběru hráčů se ukáže jen tečka u tlačítka Rodiče, podrobnosti (běžící a nová verze, stručné novinky) jsou až za PINem. Trénink tím nic neruší a bez připojení aplikace funguje dál. Kontrolu jde pustit ručně nebo vypnout, připomenutí odložit o tři dny.
- Android telefon a tablet: po potvrzení rodičem se oficiální APK stáhne v prohlížeči a instalaci potvrdí Android; předtím se nabídne záloha. Nabídne se jen stabilní vydání se stejným balíčkem a podpisem a vyšší verzí, jinak aplikace vysvětlí proč ne a nikdy neradí odinstalovat.
- Android TV: QR kód na stránku konkrétního vydání pro telefon a adresa APK pro Downloader, vše ovladačem.
- Web (PWA): nová verze, která už čeká stažená, se zapne na přání rodiče v Rodičích. Když je aplikace otevřená ještě v jiném okně, nezapne se.

### Změněno
- Aplikace poprvé posílá dotaz do internetu: jeden anonymní dotaz na poslední vydání, bez údajů o hráčích a zařízení. Jde vypnout v Rodiče → Aktualizace.
- Vydávání: ladicí sestavení z CI má jiný název souboru a je označené jako předběžné, takže se nikomu nenabídne. Údaje o balíčku, verzi a podpisu se čtou ze skutečného APK a při nesouladu se vydání nevytvoří.

## 1.5.0 – 2026-12-14

### Přidáno
- Trenér čte kroky v katalogu a v nápovědě z pauzy. Při tréninku si je poslechneš při zpomalení nebo krokování. Hlas ukázky lze ztišit samostatně.
- Práce nohou v ukázce před cvikem: u 22 cviků s míčem (dotyky podrážkou, boční tlak, šikmo, dopředu a zpět, přitažení, přihraj a přitáhni, z boku na bok, přední rohy, dokola, cik-cak, kombinace a přešlap) jsou v ukázce vidět obě nohy shora (levá modrá s L, pravá žlutá s P), která stojí a která se hýbe, kudy jde a kterou částí boty se dotkne míče. U přešlapu je kolem míče kruh „bez dotyku“. Rozlišuje se podrážka, vnitřní strana, vnější strana a nárt. Kde technika na podložce nesedí, zůstává dosavadní ukázka; tu mají zatím i cviky Kolem levé nohy a Kolem pravé nohy.
- Ukázku práce nohou jde pustit pomalu, znovu, zastavit a krokovat: tlačítky na obrazovce nebo šipkami na ovladači (↑ pomalu, ← znovu, ↓ stop/hrát, → krok). OK zůstává pauza tréninku. Ostatní cviky mají dosavadní ukázku.

- Tlačítko „Ukaž mi cvik“ v pauze: kdykoli během tréninku jde znovu pustit ukázku právě běžícího cviku, i pomalu a po krocích. Trénink mezitím stojí; Zpět do pauzy nebo Pokračovat naváže na stejném cviku se stejným zbývajícím časem.
- Tlačítko „Vyzkoušet cvik“ v katalogu cviků: pod každým dostupným cvikem otevře jeho ukázku hned, i bez vybraných cviků, a výběr nemění. Ukázka běží dokola bez časového limitu, jde zpomalit a pustit znovu, u cviků s prací nohou i zastavit a krokovat. Nespouští rozcvičku, odpočet ani trénink a nic nezapisuje do historie, statistik a odměn. Zavřít, OK i Zpět vrátí katalog na stejné místo se stejným filtrem a výběrem.
- Zápas má před každou částí úvod: kdo hraje, co se bude dít, jak se boduje, kdo potvrzuje výsledek a kam vrátit míč. U cviku na čas je popis, vysvětlení jednoho opakování, osobní rekord a „Vyzkoušet cvik“ s animací a hlasem trenéra. V Kombinaci se nejdřív vysvětlí Kola a cvik se ukáže až před časovou částí.
- Zápas: po „Jsem připraven“ běží 5 sekund přípravy s hlasovým odpočtem; čas kola (8 s) i cviku (30 s) se měří až po startu.
- Zápas: volba „Potvrzuju si sám“ nebo „Mám rozhodčího“. Bez rozhodčího se v Kolech hodnotí jen přesnost (trefa 2 body, bez limitu), s rozhodčím a ve dvou jsou body za rychlost. Ve dvou mají oba hráči stejná čísla i stejný cvik.
- Zápas: pauza tlačítkem Zpět a při odchodu aplikace na pozadí (čas stojí), ukončení zápasu se potvrzuje. Pro dotyk je v úvodu i během hry tlačítko Pauza; pod pauzou ani pod kartou odměny nejde nic ovládat. Skóre Kol se ukazuje vůči maximu (10 bez rozhodčího, 15 s rozhodčím). Výsledek ukazuje části zvlášť: zásahy a úspěšnost v Kolech, opakování a porovnání s rekordem u cviku. „Odveta“ zopakuje stejné zadání.

### Opraveno
- Zápas: opakovaný nebo držený stisk OK už nepřipíše body (dřív šlo hned po startu získat +3), tlačítka reagují až chvíli po zavolání čísla.
- Zápas: karta po výsledku už nepřekryje novou nabídku, když hráč hned zvolí další hru; ukáže se před odchodem z výsledku. XP, rekord a karta se za zápas připíšou jen jednou.
- Nákres cviku na podložkách bez čísel (Barevné puky, CitySports) ukazoval jen míč bez šipek; teď bere polohy zón stejně jako velká podložka.
- Zápas: úvodní obrazovka před částí se vejde na telefon na šířku i na televizi (dřív byl oříznutý nadpis a tlačítko).
- Podložky bez čísel (Barevné puky, CitySports): hlas u cviků se směrem hlásil vždy „šikmo vpravo dozadu“, protože aplikace neznala polohu jejich zón. Teď hlásí skutečný směr a správně určuje i pracovní nohu.
- Barevné puky: Šikmo vpravo a Šikmo střídavě míří do zóny 4 vpravo vpředu. Dřív šly do zóny 5, která leží skoro vodorovně vpravo.

### Změněno
- Automatický trénink se pořád losuje, ale má řád:
  - cviky na jednu nohu chodí vždy v páru, nejdřív silnější noha a hned po ní slabší, takže obě dostanou stejně (dřív slabší noha často nepřišla vůbec),
  - trénink má vždy aspoň jeden takový pár a delší trénink i přeskok nebo krokový cvik,
  - cviky z posledních tréninků se losují méně, dlouho necvičené víc,
  - pořadí jde od nejlehčího cviku po nejtěžší na konci.

## 1.4.0 – 2026-12-14

### Přidáno
- Můj pokrok: klepnutím na kartu „Tento týden“ se otevře měsíční přehled s kalendářem, součty (tréninkové dny, tréninky, čas cviků) a detailem každého dne. Měsíci jde listovat.
- Obrázková nápověda „Jak to funguje?“ nabízí 12 témat a 11 zvětšitelných snímků. Z výběru hráče se dostanete k návodům od prvního tréninku po instalaci do televize.

### Opraveno
- Karta „Tento týden“ píše „1 ze 3 dnů“ místo „1 z 3 tréninků“. Počítala vždy dny s tréninkem, jen to špatně pojmenovala.

### Změněno
- Ukázkový hráč (`?demo`) má historii tréninků za dva měsíce, aby šel vidět měsíční přehled.

## 1.3.0 – 2026-12-13

### Opraveno
- Odkaz s `?shot=…` (vývojová pomůcka na snímky obrazovek) už v sestavené aplikaci nic nedělá. Dřív smazal všechny hráče, historii i nastavení v prohlížeči, kde se otevřel.

### Přidáno
- Týdenní report pro trenéra (Rodiče → Data a zabezpečení): obrázek se součty jednoho hráče za týden, který rodič sám pošle nebo uloží. Aplikace nic neodesílá.
- Hudbu jde vypnout a zapnout přímo v pauze tréninku. Volba se uloží i pro příští tréninky.

### Změněno
- Hudba k tréninku je svižnější a sportovnější: stadionový rytmus (buben, tlesknutí, běžící bas, krátké akordy) ve 124 úderech za minutu místo klidné smyčky.

## 1.2.1 – 2026-12-13

První vydání s ostrým APK podepsaným stálým klíčem. Přes starší verzi ho je potřeba nainstalovat po odinstalaci (data předtím zálohujte v Rodiče → Data a zabezpečení); další verze už půjdou instalovat přes sebe.

### Vývoj
- Vydání na GitHubu staví ostrou variantu APK (release), když je nastavený podpisový klíč; bez něj zůstává ladicí.

## 1.2.0 – 2026-12-13

### Změněno
- Výzva dne se už nesplní jedním klepnutím: karta otevře detail a splnění se zapíše až po potvrzení „Splnil jsem“.

### Opraveno
- Trenér už v rychlejším tempu nevynechává každé druhé číslo zóny. Když předchozí číslo ještě doznívá, usekne se mu konec a nové zazní včas. Chybu zhoršil převod hlasů do MP3, který nahrávky o pár desítek milisekund prodloužil.
- Výzvy dne se střídají popořadě i přes konec měsíce (dřív se na přelomu měsíce jedna zopakovala).
- Po rychlém otočení telefonu už obrazovka nezůstane posunutá do strany s uříznutou podložkou.
- Po splnění výzvy dne se na obrazovce hráče hned přepočítají XP, lišta postupu i body zbývající k další odměně (dřív až po znovunačtení).
- Když prohlížeč zablokuje přehrání zvukového efektu, aplikace už zbytečně nehledá neexistující soubor MP3.

### Přidáno
- Časovač u výzev dne na čas: po „Spustit časovač“ je 5 sekund na přípravu (Připravit, Pozor, Start!), pak běží celá doba výzvy s hlasovým odpočtem a zvukem na konci.
- Trénink se sám pozastaví, když aplikace zmizí na pozadí (jiná aplikace, zamčený displej, jiná záložka). Hlas i hudba ztichnou a po návratu je ticho, dokud hráč nezvolí „Pokračovat“.

## 1.1.0 – 2026-12-13

### Přidáno
- Číslo verze, datum sestavení a commit jsou vidět v Rodiče → O aplikaci. Verze webu i Android aplikace se bere z jednoho místa (`package.json`).
- Obrazovka při tréninku, rozcvičce a během hry v zápasu nezhasne (v nabídce zápasu a na jeho výsledku se chová běžně). V prohlížeči se používá Screen Wake Lock, v Android aplikaci nativní plugin `KeepAwake`.
- Hudba na pozadí tréninku: klidná smyčka `assets/audio/music/bg_main.wav`, kterou syntetizuje `scripts/make-music.mjs`.

- Webová verze je instalovatelná aplikace (PWA): jde přidat na plochu na iPadu, iPhonu, Androidu i počítači a běží bez internetu. Základ aplikace se uloží hned, hlasy Trenéra se dotáhnou na pozadí, fotky karet a loga klubů při prvním zobrazení.
- Na telefonu drženém na výšku se místo nečitelně malého rozhraní zobrazí výzva k otočení. Android aplikace i nainstalovaná webová aplikace se spouštějí rovnou na šířku.
- Záloha a obnova dat v Rodiče → Data a zabezpečení. Záloha uloží hráče, historii a vlastní tréninky do souboru; obnova je sloučí s daty v zařízení a nic nesmaže, takže jde spojit postup ze dvou zařízení. PIN a nastavení zařízení se nezálohují.

### Změněno
- Aplikace je zhruba čtyřikrát menší (assety 77 → 17 MB): hlasy Trenéra jsou v MP3 místo WAV, fotky karet a loga klubů ve WebP. Web se poprvé načte rychleji, APK je menší a hlasy pro provoz offline se stáhnou za zlomek času.

### Vývoj
- Android aplikaci lze podepisovat stálým klíčem (lokálně i na GitHubu), takže novou verzi jde nainstalovat přes starou. Návod je v `docs/ANDROID.md`.
- Automatické testy (Vitest, `npm test`): odměny, skládání tréninku, XP a kontrola, že každý cvik a hláška má nahrávku a každá karta fotku. Testy běží v CI před sestavením webu i APK. Pokrývají i service worker, zámek displeje a slučování dat při obnově ze zálohy.

### Opraveno
- Posuvník „Hudba“ v nastavení pro rodiče dosud nic neovládal, protože hudební soubor v aplikaci chyběl.
- Odměna „Mistr cviků“ se odemykala už za 36 cviků z 37. Práh je nově počet cviků, které jdou zacvičit na zvolené podložce (37 na běžných podložkách, 19 na podložce Color Dots, kde byla odměna dřív nedosažitelná).

## 1.0.0 – 2026-11-12

První veřejné vydání: web na GitHub Pages a APK pro Android a Android TV.

### Trénink
- Přehrávač s ukázkou cviku (dvakrát, na přání i pomalu), odpočtem 3‑2‑1 a hlasovými povely Trenéra podle zón podložky.
- 37 cviků ve čtyřech úrovních včetně přeskoků a kroků po číslech; čtyři jednoduché cviky jednoho směru pro začátečníky.
- Tempo podle úrovně hráče, hlavní noha dostává většinu cviků a slabší jen občas.
- Nohy v kopačkách přímo na podložce: pracovní a opěrná noha, klepání špičkou, přísuny podle skutečné velikosti podložky.
- Volitelná rozcvička jednou denně, méně hlášek během cviku, režim jen s pípnutím nebo bez hlasu.
- Větší podložka v přehrávači a popisek cviku v záhlaví, rozložení i pro velké televize.

### Hráč a motivace
- Profily hráčů s dresem oblíbeného klubu a číslem, nebo s jedním z 24 avatarů.
- XP, 75 odměn v bronzu, stříbře, zlatě a diamantu, týdenní lišta a výzva dne.
- 169 sběratelských karet ve čtyřech vzácnostech s vlastními popisy hráčů a zajímavostí na rubu.
- Zápas: kola podle hlasu, cvik na čas s rekordy, sám nebo ve dvou.

### Podložky a vzhled
- Osm podložek s detailní simulací a barevnými variantami, další lze přidat jedním souborem JSON.
- Nová grafika: neonové ikony, odměny, štíty úrovní, avatary, rámečky karet, úvod a pozadí se zeleným akcentem.
- Kluby a ligy pro sezónu 2026/27.

### Rodiče
- Nastavení úrovně, tempa, délky tréninku, podložky, hlasu a hlasitosti; vlastní tréninky z vybraných cviků po úrovních.
- PIN se vytváří při prvním vstupu do sekce Rodiče a jde obnovit kontrolním příkladem.

### Ostatní
- Ovládání dálkovým ovladačem (D‑pad), dotykem i myší.
- Odkaz `?demo` vytvoří ukázkového hráče Jakuba pro vyzkoušení webové verze.
- Všechna data zůstávají jen v zařízení, bez účtů a cloudu.
