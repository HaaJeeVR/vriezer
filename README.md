# Vriezer

Gedeelde vriezervoorraad voor HJ en Dian: meal prep-gerechten en losse ingrediënten. Een web-app voor het iPhone-beginscherm, met de data in een Google Sheet.

## Uitgangspunten
- **Gemak boven alles.** Dian moet het zonder uitleg kunnen gebruiken. Geen accounts, geen login, geen extra app uit de App Store.
- **Eruit halen moet sneller dan erin zetten.** Afstrepen is waar zo'n lijst op stukloopt, dus dat is één veeg.
- **Alles is ongedaan te maken.** Na elke actie volgt een toast met "Ongedaan maken"; er zijn geen bevestigingsvragen.
- **Foto's lopen buiten de app om.** HJ laat Claude een foto omzetten naar tekstregels en plakt die in de snelle invoer. De app zelf doet niets met foto's.
- Bewust weggelaten: barcodes, houdbaarheidsmeldingen, boodschappenlijst, meerdere vriezers.

## Architectuur
```
iPhone (index.html, GitHub Pages)  ⇄  Apps Script Web app (Code.gs)  ⇄  Google Sheet, tabblad "Vriezer"
```
- `index.html`: de hele app in één bestand: HTML, CSS en JS, zonder framework en zonder build-stap.
- `sw.js`: service worker, zodat de app ook zonder internet opent. Eigen bestanden komen uit de cache en worden op de achtergrond ververst; een nieuwe versie zie je dus pas bij de tweede keer openen. Verander je `FILES`, verhoog dan `CACHE`.
- `manifest.json`, `icon-180.png`, `icon-512.png`: zorgen voor een eigen icoon en een schermvullende weergave op het beginscherm.
- `Code.gs`: backend in Google Apps Script. **Staat niet in deze repo** (zie `.gitignore`); hij leeft in de Apps Script-editor van de Sheet.

### Koppeling
- De Apps Script-URL en het geheime woord (`KEY`) staan **niet** in de code. Elke telefoon slaat ze lokaal op (`localStorage["vz_link"]`) via de knop **Koppelen**.
- Koppelcode = `<Web app URL>#<KEY>`.
- Zonder koppeling draait de app in **demomodus**: met voorbeelddata, alleen lokaal (`vz_demo`).

### Sync
- Wijzigingen worden eerst direct lokaal doorgevoerd (optimistisch) en komen in een wachtrij (`vz_queue`). `flush()` stuurt de wachtrij als één POST.
- De server past de operaties toe en geeft de complete lijst terug. De client neemt die over en past daarna wat nog in de wachtrij staat opnieuw toe.
- De app haalt nieuwe data op elke 20 seconden zolang hij zichtbaar is, bij terugkeren naar de app, en zodra er weer internet is.
- De POST gaat zonder `Content-Type`-header (`text/plain`), zodat er geen CORS-preflight nodig is. Dat is nodig voor Apps Script.
- De bolletjeskleur naast de titel toont de status: groen = in sync, oranje = bezig, rood = fout.
- Lukt syncen niet (twee keer achter elkaar, of er wachten wijzigingen), dan verschijnt bovenaan een balk met uitleg en een knop **Opnieuw**. Klopt het geheime woord niet meer, dan biedt de balk **Koppelen** aan.
- Elke operatie krijgt `t` (tijdstip) en `wie` mee; ongedaan maken stuurt `undo: true`, een laatste exemplaar wegvegen stuurt `why: "op"`. De server gebruikt die alleen voor het logboek.

### Operaties (client en server hebben dezelfde semantiek)
| op | velden | effect |
|---|---|---|
| `add` | `item` | toevoegen als het `id` nog niet bestaat |
| `adjust` | `id`, `delta` | aantal ophogen of verlagen (veegbewegingen; veilig bij gelijktijdig gebruik) |
| `update` | `id`, `item` | alleen de meegestuurde velden overschrijven (wijzigscherm stuurt alleen wat veranderd is; een ander aantal gaat als `adjust`) |
| `delete` | `id` | verwijderen |

Een item met `aantal <= 0` wordt verwijderd. Een leeg (onbekend) aantal blijft staan; `adjust` met een negatieve delta haalt het weg, een positieve laat het onbekend. De server gebruikt `LockService` en schrijft na elke batch het hele tabblad opnieuw weg. Dat is prima bij een paar honderd regels.

### Datamodel (kolommen in de Sheet)
`id`, `naam`, `aantal` (leeg = onbekend, bijv. een open pak), `categorie` (`mp` of `ing`), `lade` (1–6 of leeg; 1 = bovenste, 6 = onderste), `datum` (ingevroren op, `yyyy-mm-dd` als tekst; leeg = onbekend), `gewijzigd` (ms-timestamp), `personen` (portiegrootte 1–8 of leeg).

Tabblad `Log`: `tijd`, `wie`, `actie` (`erin`, `eruit`, `verwijderd`, `gewijzigd`), `naam`, `aantal`, `id`, `undo`. De app haalt de laatste 300 regels op met `?log=1`; een actie die ongedaan is gemaakt valt in de app weg tegen de undo-regel.

Back-up: `installeerBackup()` één keer uitvoeren in de Apps Script-editor. Daarna maakt `backup()` elke nacht een verborgen tabblad `Backup jjjj-mm-dd`; de laatste 14 blijven bewaard.

## Gedrag in de app
- **Snelle invoer**: één of meer regels, gescheiden door een enter, komma of puntkomma. Een komma tussen twee cijfers splitst niet (`gehakt 0,5 kg`). Een live preview toont hoe de app ze leest; tik op een pil om de soort te wisselen (de app zet dan `mp` of `ing` in de regel). De +-knop is vaag zolang er niets geldigs staat.
  - Aantal vooraan of achteraan: `3x bolognese`, `3 bolognese`, `bolognese 3x`
  - Lade: `lade 2`, `l2`, `bovenste lade` of `onderste lade`
  - Portie: `2p`, `2 pers` of `voor 2`
  - Aantal onbekend: `? bladerdeeg` (badge toont `?`; naar links vegen = op)
  - Datum: `19-02-2026` of `2026-02-19` zet de invriesdatum; `geen datum` laat hem leeg. Zonder datum wordt het vandaag.
  - Soort afdwingen: `mp` / `meal prep` of `ing` / `ingrediënt`; anders neemt de app de soort over van een bekende naam, en anders raadt hij met `MP_WORDS` (soep, curry, bolognese, …)
  - Tijdens het typen verschijnen suggesties uit namen die in de vriezer zitten of ooit zijn ingevoerd (`vz_names`). Tik erop om de naam over te nemen.
  - Eenheden worden weggefilterd: `2 zakken spinazie` → Spinazie ×2
- **Samenvoegen**: een item met onbekend aantal wordt nooit samengevoegd. Verder: dezelfde naam in dezelfde lade met dezelfde portiegrootte, minder dan 7 dagen geleden ingevroren, wordt opgeteld. Anders komt er een nieuwe regel, zodat oudere porties zichtbaar blijven.
- **Vegen**: naar links = −1 (bij 1 of `?` verdwijnt het item en staat er "Op!"; bij meer veert de rij terug), naar rechts = +1. De drempel ligt op 28% van de breedte; het label groeit zodra je eroverheen bent.
- **Tikken**: opent het wijzigscherm met naam, aantal, soort, portie, lade (als vriezer van boven naar onder, met hoeveel er al in elke lade zit) en invriesdatum ("Vandaag" of "Onbekend"), plus verwijderen. "Weet ik niet" zet het aantal op `?`. Portie 1–6 (een 7 of 8 uit de snelle invoer krijgt een eigen knop).
- **Sheets**: de kop met Annuleer/Bewaar blijft bovenin staan; veeg de kop naar beneden om te sluiten.
- **Weergave**: per soort of per lade, met filterchips (per lade compact `Alle`, `1`–`6`; lege lades lichter). Binnen een groep staat het oudste item bovenaan. Na 90 dagen kleurt een item oranje, na 180 dagen rood. Zoeken gaat via het vergrootglas. Elke lade toont een mini-vriezer met de positie gemarkeerd.
- **Kopiëren**: onderaan de lijst kopieert een knop de hele voorraad als platte tekst (per soort, oudste eerst, met aantal, portie, lade en invriesdatum), om in een chat te plakken en er een gerecht mee te bedenken.
- **Wie**: bij de eerste keer vraagt de app wie de telefoon gebruikt (HJ of Dian, `vz_wie`). Dat gaat mee in het logboek.
- **Geschiedenis** (klokje): wat erin en eruit ging, per dag, met wie en hoe laat, plus de vijf meest gegeten dingen van de laatste 90 dagen. Tik erop om het gerecht in de snelle invoer te zetten.

## Wijzigen
- Houd `index.html` één zelfstandig bestand, zonder build-stap en zonder externe libraries.
- Teksten in de interface zijn Nederlands, in zinsvorm (geen hoofdletters aan het begin van elk woord).
- Doelapparaat is een iPhone in Safari als beginscherm-app. Gebruik inputs van minimaal 16px (anders zoomt iOS in), houd rekening met safe-area-insets en maak tikdoelen minstens 44px.
- Verander je de semantiek van een operatie, pas dan zowel `applyLocal()` in `index.html` als `doPost()` in `Code.gs` aan.
- Na een wijziging in `Code.gs`: **Deploy → Manage deployments → Edit → Version: New version → Deploy**. Zo blijft de URL gelijk en hoeft niemand opnieuw te koppelen.
- Bestaande `localStorage`-sleutels (`vz_link`, `vz_items`, `vz_queue`, `vz_view`, `vz_demo`, `vz_wie`, `vz_names`, `vz_demo_log`) niet hernoemen, anders zijn de koppeling en de lokale data op de telefoons weg.

## Ideeën voor later
- Spraakinvoer via het dicteer-toetsenbord van iOS (werkt nu al in het invoerveld).
- `MP_WORDS` uitbreiden met de gerechten die jullie echt maken.
