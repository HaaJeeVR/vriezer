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

### Operaties (client en server hebben dezelfde semantiek)
| op | velden | effect |
|---|---|---|
| `add` | `item` | toevoegen als het `id` nog niet bestaat |
| `adjust` | `id`, `delta` | aantal ophogen of verlagen (veegbewegingen; veilig bij gelijktijdig gebruik) |
| `update` | `id`, `item` | velden overschrijven (wijzigscherm) |
| `delete` | `id` | verwijderen |

Een item met `aantal <= 0` wordt verwijderd. De server gebruikt `LockService` en schrijft na elke batch het hele tabblad opnieuw weg. Dat is prima bij een paar honderd regels.

### Datamodel (kolommen in de Sheet)
`id`, `naam`, `aantal`, `categorie` (`mp` of `ing`), `lade` (1–5 of leeg), `datum` (ingevroren op, `yyyy-mm-dd` als tekst), `gewijzigd` (ms-timestamp).

## Gedrag in de app
- **Snelle invoer**: één of meer regels, gescheiden door een enter, komma of puntkomma. Een live preview toont hoe de app ze leest.
  - Aantal vooraan of achteraan: `3x bolognese`, `3 bolognese`, `bolognese 3x`
  - Lade: `lade 2` of `l2`
  - Soort afdwingen: `mp` / `meal prep` of `ing` / `ingrediënt`; anders wordt het geraden met `MP_WORDS` (soep, curry, bolognese, …)
  - Eenheden worden weggefilterd: `2 zakken spinazie` → Spinazie ×2
- **Samenvoegen**: dezelfde naam in dezelfde lade, minder dan 7 dagen geleden ingevroren, wordt opgeteld. Anders komt er een nieuwe regel, zodat oudere porties zichtbaar blijven.
- **Vegen**: naar links = −1 (bij 1 verdwijnt het item), naar rechts = +1. De drempel ligt op 28% van de breedte.
- **Tikken**: opent het wijzigscherm met naam, aantal, soort, lade en invriesdatum ("Vandaag" zet de datum op vandaag), plus verwijderen.
- **Weergave**: per soort of per lade, met filterchips. Binnen een groep staat het oudste item bovenaan. Na 90 dagen kleurt een item oranje, na 180 dagen rood. Zoeken gaat via het vergrootglas.

## Wijzigen
- Houd `index.html` één zelfstandig bestand, zonder build-stap en zonder externe libraries.
- Teksten in de interface zijn Nederlands, in zinsvorm (geen hoofdletters aan het begin van elk woord).
- Doelapparaat is een iPhone in Safari als beginscherm-app. Gebruik inputs van minimaal 16px (anders zoomt iOS in), houd rekening met safe-area-insets en maak tikdoelen minstens 44px.
- Verander je de semantiek van een operatie, pas dan zowel `applyLocal()` in `index.html` als `doPost()` in `Code.gs` aan.
- Na een wijziging in `Code.gs`: **Deploy → Manage deployments → Edit → Version: New version → Deploy**. Zo blijft de URL gelijk en hoeft niemand opnieuw te koppelen.
- Bestaande `localStorage`-sleutels (`vz_link`, `vz_items`, `vz_queue`, `vz_view`, `vz_demo`) niet hernoemen, anders zijn de koppeling en de lokale data op de telefoons weg.

## Ideeën voor later
- Bij het toevoegen kiezen wie het deed (HJ/Dian) en een activiteitenlog.
- Spraakinvoer via het dicteer-toetsenbord van iOS (werkt nu al in het invoerveld).
- `MP_WORDS` uitbreiden met de gerechten die jullie echt maken.
