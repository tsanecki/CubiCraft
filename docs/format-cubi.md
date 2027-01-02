# Format projektu CubiCraft (.cubi)

## Archiwum

Plik `.cubi` jest standardowym archiwum ZIP z wpisem `project.json` w katalogu głównym. JSON jest zakodowany w UTF-8. Wpisy mogą być zapisane bez kompresji (Store) albo skompresowane metodą Deflate. Archiwum jest nieszyfrowane. CubiCraft przy odczycie sprawdza sumę CRC-32 każdego wpisu.

CubiCraft przyjmuje archiwa do 1 MiB i pliki `project.json` do 256 KiB po dekompresji. Wersja 31 obsługuje dodatkowe wpisy z siatkami do 64 MiB łącznie po dekompresji oraz archiwa do 65 MiB.

## Dane projektu

CubiCraft dobiera wersję zapisu od 30 do 68 w zależności od użytych funkcji. Pole `unit` określa jednostkę długości, pozycji, współrzędnych, grubości i głębokości, także w zagnieżdżonych obróbkach oraz wyposażeniu szafek. Ustawienia programu oferują `mm` (domyślnie), `cm` i `m`.

```json
{
  "format": "cubicraft",
  "version": 30,
  "unit": "mm",
  "objects": [
    { "type": "dimension", "a": [0, 0, 0], "b": [600, 0, 0] }
  ]
}
```

Wymiary projektu, położenie obiektów i wymiary formatek mają dokładność 0,1 mm (0,01 cm lub 0,0001 m). Przy odczycie i zapisie pola długości są zaokrąglane do tej dokładności. Połówki kroku zaokrąglają się od zera. Obrót, wektory kierunku i punkty pomiarowe zachowują pełną precyzję, aby po wczytaniu projektu nie zmieniły się mierzone kąty i odległości.

W CUBI 30 odsunięcie linii wymiarowej zapisuje się w polu `offset` w jednostce pliku. Wielkości stylu podane w pikselach, kwaterniony, liczniki i symbole katalogowe zachowują swoje znaczenie. Wersje 1–29 są odczytywane według ich pierwotnych schematów, których dotyczy poniższy opis zakresów w cm i mm.

Przykład archiwalny w wersji 9.

```json
{
  "format": "cubicraft",
  "version": 9,
  "objects": [
    {
      "type": "room",
      "dimensions": {
        "length": 500,
        "width": 350,
        "height": 270,
        "wallThickness": 10,
        "floorThickness": 8
      },
      "hiddenWalls": ["south"]
    },
    {
      "type": "cabinet",
      "dimensions": { "width": 60, "height": 82, "depth": 60 },
      "legHeight": 10,
      "boardThickness": 1.8,
      "floorSides": { "left": true, "right": false },
      "joints": { "topLeft": "miter", "topRight": "panel", "bottomLeft": "side", "bottomRight": "side" },
      "front": {
        "thickness": 1.8,
        "margins": { "top": 0.2, "bottom": 0.2, "left": 0.2, "right": 0.2 },
        "bodyGap": 0.3,
        "innerGap": 0.2,
        "direction": "vertical",
        "sizes": [10, "*", "*"],
        "toFloor": true
      },
      "interior": {
        "margins": { "top": 0, "bottom": 0, "left": 0.1, "right": 0.1, "front": 1, "rear": 0 },
        "items": [{
          "type": "division",
          "axis": "horizontal",
          "mode": "equal",
          "count": 2,
          "margins": { "top": 0, "bottom": 0, "left": 0, "right": 0, "front": 0, "rear": 0 },
          "cells": [[{ "type": "shelves", "mode": "manual", "thickness": 1.6, "gaps": [10, "*", "*"] }], []]
        }]
      },
      "top": {
        "type": "rail",
        "front": { "width": 10, "orientation": "vertical" },
        "rear": { "width": 10, "orientation": "horizontal" }
      },
      "bottom": { "type": "full" },
      "back": {
        "type": "overlay",
        "thickness": 0.3,
        "margins": { "top": 0, "bottom": 0.2, "left": 0, "right": 0 },
        "toFloor": true
      },
      "position": { "x": 50, "z": -25 }
    }
  ]
}
```

| Pole | Typ | Znaczenie |
|---|---|---|
| `format` | string | Identyfikator formatu o wartości `"cubicraft"`. |
| `version` | integer | Obsługiwane są wersje od `1` do `46`. |
| `unit` | string | Wymagana od wersji 30. Dopuszczalne wartości to `mm`, `cm` i `m`. |
| `objects` | array | Lista obiektów. W wersji 1 zawiera co najwyżej jeden obiekt `"room"`. Wersje 2–9 dopuszczają dodatkowo dowolną liczbę obiektów `"cabinet"` mieszczącą się w limicie rozmiaru pliku. Pomieszczenie jest opcjonalne. |

Wszystkie pola w schemacie właściwym dla danego typu obiektu, wieńca lub pleców są wymagane. Czytnik odrzuca nieznane pola i typy obiektów oraz nieobsługiwane wersje formatu. Pusty projekt zapisuje się jako `"objects": []`.

### Obiekt `room`

Wymiary są liczbami w centymetrach i mogą zawierać część ułamkową. Wartości graniczne w tabeli są włącznie.

Pomieszczenie dowolne w CUBI 25 zawiera `outline`, listę kolejnych narożników `[x, z]` wewnętrznego obrysu w cm. Ostatni narożnik łączy się z pierwszym. Można zapisać obrys wypukły lub wklęsły, w obu kierunkach, z prostymi i skośnymi ścianami. `dimensions` zawiera wtedy `height`, `wallThickness` i `floorThickness`. Ściany mają identyfikatory `edge1`, `edge2` itd. w kolejności obrysu. Identyfikatory są używane w `hiddenWalls` i w kluczach materiałów `walls/edge1` itd.

| Pole | Zakres | Znaczenie |
|---|---:|---|
| `dimensions.length` | 1–2000 | Wewnętrzna długość pomieszczenia wzdłuż osi X. |
| `dimensions.width`, `height`, `depth` | Wymiary brutto w osiach X, Y i Z, od 1 do 2000 cm każdy. Obejmują całą konstrukcję, wraz z frontem, plecami i nóżkami. |
| `boardThickness` | Grubość płyty korpusu, od 0,1 do 200 cm. |
| `legHeight` | Od 0,1 do 2000 cm dla czterech nóżek. Wartość `0` oznacza szafkę bez nóżek. Dolny wieniec zaczyna się na tym poziomie. |
| `legInsets` | Opcjonalne pole od CUBI 24. Wartości `front` i `rear` podają w cm odległości od płaszczyzn korpusu do najbliższych krawędzi nóżek. Nowo włączone nóżki domyślnie mają po 5 cm z przodu i z tyłu. Starsze zapisane szafki z nóżkami zachowują dotychczasowe odsunięcia. |
| `floorSides.left`, `floorSides.right` | Wartości logiczne. Przy włączonych nóżkach i dolnym połączeniu typu `"side"` dany bok może sięgać podłogi. |
| `joints.topLeft`, `topRight`, `bottomLeft`, `bottomRight` | Konstrukcja każdego narożnika widzianego od przodu. `"side"` oznacza bok zasłaniający wieniec, `"panel"` oznacza wieniec zasłaniający bok, `"miter"` oznacza połączenie pod kątem 45°. |
| `front`, `top`, `bottom`, `back`, `interior` | Konstrukcja frontów, wieńca górnego, wieńca dolnego i pleców oraz wyposażenie wnętrza. |
| `position.x`, `position.z` | Środek rzutu szafki, od −10 000 do 10 000 cm. Szafka stoi na Y = 0, z frontem skierowanym ku dodatniej osi Z. |

**Fronty.** `front.thickness` to ich wspólna grubość od 0,1 do 200 cm. `front.bodyGap` to nieujemny luz w osi Z między tylną powierzchnią frontu a korpusem. Jego wartość odejmuje się od głębokości korpusu, zachowując położenie zewnętrznej powierzchni frontu i głębokość brutto. W szafce z nóżkami `front.toFloor: true` przenosi dolną krawędź obszaru podziału na Y = 0.

W CUBI 22 `front.division` przechowuje nadrzędny obiekt **Podział Frontu**. Każdy podział ma `type: "frontDivision"`, identyfikator `id`, kierunek `direction`, wymiary pól `sizes`, odstęp `gap`, cztery marginesy `margins` i listę pól `cells`. Pole może zawierać front `{ "type": "front", "id": "0" }`, kolejny podział lub `null`. Identyfikatory podziałów i frontów są unikalne w szafce.

Kierunek `"horizontal"` dzieli obszar od lewej do prawej, a `"vertical"` od góry do dołu. Wymiary pól zapisuje się w cm. Wszystkie `"*"` dzielą po równo miejsce pozostałe po uwzględnieniu stałych wymiarów i odstępów. Zapis `100,*,*` w edytorze oznacza `[10, "*", "*"]` w JSON. Ujemne marginesy rozszerzają obszar podziału poza przydzielony prostokąt, w tym poza obrys szafki.

Starsze pliki zapisują podział bezpośrednio w polach `front.direction`, `front.sizes`, `front.innerGap` i `front.margins`. Każde dotychczasowe pole otwiera się jako osobny front w nadrzędnym podziale.

**Wieńce.** Pełny wieniec ma postać `{ "type": "full" }`. Wieniec `"rail"` zawiera `front` i `rear`. Każda trawersa ma dodatnią `width` oraz `orientation` równą `"horizontal"` albo `"vertical"`. Szerokość trawersy biegnie wzdłuż Z przy ułożeniu poziomym, a wzdłuż Y przy pionowym. Grubość drugiego przekroju odpowiada `boardThickness`.

Przy plecach wewnętrznych tylna trawersa każdego wieńca zaczyna się na wewnętrznej powierzchni pleców. Jest odsunięta od tylnej krawędzi korpusu o grubość pleców. Walidacja odstępu między przednią a tylną trawersą uwzględnia to odsunięcie.

**Plecy.** `{ "type": "none" }` oznacza brak pleców. Plecy `"overlay"` zawierają `thickness`, zewnętrzne `margins` jak dla frontu i wartość logiczną `toFloor`. Przy włączonych nóżkach `toFloor: true` ustawia dolną krawędź pleców na Y = 0. Zapisany dolny margines obowiązuje przy `toFloor: false`. Głębokość boków i wieńców to głębokość brutto pomniejszona o grubość frontu, odstęp frontu od korpusu oraz grubość pleców nakładanych. Plecy `"inset"` zawierają tylko `thickness` i zajmują tylną część otworu między bokami i wieńcami. Ich grubość mieści się w korpusie. Dopuszczalna grubość pleców to 0,1–200 cm.

**Wnętrze.** `interior.margins` zawiera sześć nieujemnych odległości `top`, `bottom`, `left`, `right`, `front` i `rear`. Zmniejszają one przestrzeń netto wewnątrz boków i wieńców, za przednią krawędzią korpusu i przed wewnętrzną powierzchnią pleców. Plecy wewnętrzne zmniejszają głębokość netto o swoją grubość. Górna i dolna granica wynikają z wieńców lub trawers wchodzących w zakres głębokości wyposażenia.

`interior.items` jest tablicą wyposażenia. Jedna przestrzeń mieści co najwyżej jeden wpis, np. zestaw półek `"shelves"`, podział `"division"` albo płytę `"panel"`. Półki zajmują dostępną szerokość i głębokość. Pole `thickness` określa ich wspólną grubość od 0,1 do 200 cm. Dane zestawu zależą od trybu:

- `{ "type": "shelves", "mode": "equal", "count": 1, "thickness": 1.8 }` dzieli wolną wysokość na `count + 1` równych prześwitów po odjęciu grubości wszystkich półek.
- `{ "type": "shelves", "mode": "manual", "gaps": [10, "*", "*"], "thickness": 1.8 }` opisuje prześwity od dołu do góry, z odstępem pod pierwszą i nad ostatnią półką. Liczba półek to liczba prześwitów pomniejszona o jeden. Wszystkie gwiazdki dostają równą część miejsca, które zostaje po odjęciu grubości półek i stałych odstępów. Wymiary w oknie edycji podaje się w mm, a w pliku zapisuje w cm.

Podział `"division"` pomniejsza przydzieloną przestrzeń o sześć `margins` i dzieli ją wzdłuż `axis`. Wartość `"horizontal"` oznacza podział od lewej do prawej, `"vertical"` od góry do dołu, a `"depth"` od frontu do tyłu. Tryb `"equal"` wymaga pola `count` z liczbą równych części. Tryb `"manual"` wymaga listy `sizes` ze stałymi wymiarami lub gwiazdkami dzielącymi pozostałe miejsce po równo. Podział ma co najmniej dwie części. Tablica `cells` zawiera po jednej tablicy wyposażenia na część, w kolejności zgodnej z osią. Pusta część ma wartość `[]`. Każda część może zawierać półki lub kolejny podział. Granice podziału mają zerową grubość i są wyświetlane jako półprzezroczyste przerywane linie.

**Projekty w wersji 8.** Półki przyjmują dotychczasową grubość płyty korpusu jako domyślną wartość `thickness`.

**Płyta we wnętrzu.** Płyta umieszczona bezpośrednio we wnętrzu (CUBI 47) ma pola `axis`, `offset`, `thickness` i `grainRotated`. W podziale (CUBI 48) płyta zajmuje całą wybraną część. Zapisuje `grainRotated`, a grubość i położenie wynikają z granic części. Kierunek `horizontal` wyznacza grubość na osi X, `vertical` na osi Y, a `depth` na osi Z. Podczas otwierania CUBI 47 z płytą w podziale zastępowane są jej stare wartości grubości i odsunięcia.

**Szuflada na prowadnicach kulkowych GTV (CUBI 49).** Wpis `ballBearing` ma pola `mechanism`, `slideThickness`, `thickness`, `height` i `nominalLength`. Wartości wymiarów są w mm przed konwersją do jednostki pliku. Mechanizmy to `standard` (H45 PRO), `soft` (Versalite PLUS+), `push` (H45 GX) i `pushSoft` (Versalite PRO). Zewnętrzną szerokość skrzynki wyznacza szerokość wnęki pomniejszona o dwie grubości prowadnicy, domyślnie po 12,7 mm. Dno mieści się między bokami i podpiera przód oraz tył skrzynki. Jego spód pokrywa się z dolną krawędzią boków. Modele Push to open pozostawiają 3,5 mm zapasu głębokości za zamkniętą skrzynką. Ta wartość pochodzi ze specyfikacji Versalite PRO i jest również stosowana jako założenie modelu H45 GX. Szczelinę frontu względem korpusu ustawia się w konfiguracji frontu szafki. [Oferta Stolmet](https://stolmet.pl/pl/c/Prowadnice-kulkowe/6) · [Katalog prowadnic GTV](https://www.gtv.com.pl/wp-content/uploads/2024/04/GTV-Prowadnice.pdf#page=3)

CUBI 50 dodaje do `ballBearing` opcjonalne pole `frontWall`. Wartość `false` usuwa przednią ściankę skrzynki z modelu i rozkroju. Przy przednich końcach boków widać wtedy poglądowe mimośrody do mocowania frontu meblowego. Brak pola oznacza skrzynkę z przednią ścianką.

**Projekty w wersjach 2–7.** Wnętrza są odczytywane bez wyposażenia i z zerowymi marginesami wewnętrznymi.

**Projekty w wersjach 3–6.** Lista `front.widths` staje się listą `front.sizes` z kierunkiem `"horizontal"`, zachowując układ części. W wersjach 3–5 dotychczasowy `front.gap` staje się marginesem wewnętrznym `front.innerGap`, a odstęp frontu od korpusu `front.bodyGap` przyjmuje wartość 0.

**Projekty w wersjach 3 i 4.** Fronty są odczytywane z domyślną wartością `toFloor: false`. W wersji 3 dotyczy to również pleców nakładanych.

**Projekty w wersji 2.** Przy odczycie `frontThickness` staje się grubością jednego frontu bez marginesów. Jeden parametr szerokości wieńca typu `"rail"` staje się szerokością obu poziomych trawers. Plecy `"full"` i `"hdf"` stają się nakładane, odpowiednio o grubości płyty i 0,3 cm. Plecy `"none"` pozostają pominięte. Wszystkie narożniki przyjmują dotychczasowe połączenie `"side"`.

CubiCraft odtwarza geometrię z danych projektu. Zaznaczenie obiektu i ustawienie kamery należą do bieżącej sesji i są ustawiane od nowa przy odczycie.

### Obiekt `plinth`

CUBI 23 zapisuje cokół jako osobny obiekt. `dimensions.length` jest całkowitą długością, `dimensions.height` szerokością płyty w pionie, a `dimensions.depth` jej grubością. Tablica `segments` zawiera długości kolejnych odcinków od lewej do prawej w osi lokalnej. Wszystkie wymiary są w cm. Długość odcinka może wynosić najwyżej 280 cm, a suma odcinków odpowiada całkowitej długości cokołu.

`position` określa środek dolnej powierzchni cokołu w scenie, a `rotation` jego obrót. Poszczególne płyty mają stabilne klucze `segments/0`, `segments/1` itd. dla widoczności, materiałów i oklejania. Każdy odcinek trafia do rozkroju jako osobna formatka.

### Obiekt `basicBoard`

CUBI 26 zapisuje płytę podstawową jako osobny obiekt. `dimensions.length`, `width` i `thickness` są podane w cm w osiach lokalnych X, Z i Y. `position` określa środek dolnej powierzchni, a `rotation` jest kwaternionem. Płyta trafia do rozkroju jako jedna formatka. Klucz `panel` służy do przypisywania materiału, widoczności i oklejania.

CUBI 27 dodaje opcjonalną tablicę `machining`. Każda operacja ma pola `type`, `face` (`A` od góry, `B` od spodu) i `depth` (głębokość w cm albo `null` dla obróbki na wylot). Pary współrzędnych `[x, z]` są liczone od narożnika formatki w tej samej lokalnej osi na obu stronach. Wymiary operacji są podane w cm.

| `type` | Dodatkowe pola |
| --- | --- |
| `circle` | `center`, `diameter` |
| `rectangle` | `corner`, `width` w osi X, `height` w osi Z |
| `polygon` | `points` w kolejności dookoła obrysu, bez powtórzenia pierwszego punktu na końcu |
| `groove` | `start`, `end`, `width`, `count`, `spacing`. Powtórzenia są przesunięte od pierwszego rowka w kierunku prostopadłym `[-Δz, Δx]`. Dla jednego rowka `spacing` wynosi `0`. |

Obróbka może wychodzić poza krawędź formatki. Geometria uwzględnia część operacji wspólną z płytą. Wynik musi pozostać jedną częścią. Rozkrój używa wymiarów formatki sprzed obróbki.

CUBI 28 dodaje opcjonalną tablicę `booleanMachining`. Operacje są wykonywane w kolejności zapisu, po wykonaniu wszystkich operacji z `machining`. Każdy wpis zawiera:

- `mode` o wartości `subtract` (odjęcie) lub `intersect` (część wspólna).
- `label` z nazwą narzędzia wyświetlaną w edytorze.
- `position` i `rotation` narzędzia względem lokalnego układu płyty. Współrzędne są w cm, a obrót jest zapisany jako kwaternion.
- `tool` z kopią geometrii narzędzia. Dla `basicShape` zawiera `type`, `shape` i `dimensions`. Dla `basicBoard` zawiera `type`, `dimensions` oraz istniejące tablice `machining` i `booleanMachining`.

Kopia pozwala odtworzyć wynik po zmianie położenia, edycji lub usunięciu narzędzia ze sceny. Operacja wymaga wspólnej objętości obu brył. Wynik płyty musi pozostać jedną częścią, a cała definicja płyty może zawierać do 100 operacji boolowskich wraz z obróbkami zagnieżdżonych narzędzi.

### Obiekt `basicShape`

CUBI 28 zapisuje kształt podstawowy z polami `type` o wartości `basicShape`, `shape`, `dimensions`, `position`, `rotation` i `hiddenParts`. Wymiary są podane w cm. Punkt lokalny `[0, 0, 0]` leży pośrodku podstawy, a dla kuli w jej najniższym punkcie. Klucze sceny `root` i `shape` służą do przypisywania materiałów i widoczności. Kształty podstawowe nie są formatkami rozkroju.

| `shape` | `dimensions` |
| --- | --- |
| `box` | `length` w osi X, `width` w osi Z, `height` w osi Y |
| `sphere` | `diameter` |
| `cylinder` | `diameter`, `height` w osi Y |
| `cone` | `diameter` podstawy, `height` w osi Y |

### Usunięte części

CUBI 29 dodaje opcjonalne pole `removedParts` do obiektów `room`, `cabinet` i `plinth`. Zawiera unikalne klucze usuniętych części sceny, np. `walls/north`, `body/left` lub `segments/0`. Usunięcie grupy usuwa całą jej zawartość. Części z tej listy znikają z drzewa, widoków i rozkroju po odtworzeniu projektu.

### Obiekt `externalObject`

CUBI 31 zapisuje importowane modele DAE i OBJ jako statyczne siatki. Rekord zawiera `type`, `name`, `assetId`, `size`, `position`, `rotation` i `hiddenParts`. `size` to największy wymiar siatki w jednostce `unit`. Punktem odniesienia pozycji jest środek podstawy modelu. Materiały sceny można przypisać do klucza `root` lub `mesh`.

Siatka znajduje się w osobnym wpisie `models/<assetId>.bin`. Identyfikator składa się z 32 małych znaków szesnastkowych. Wpis zawiera trzy równej długości bloki liczb Float32 w porządku little-endian. Są to kolejno znormalizowane pozycje XYZ, normalne XYZ i kolory RGB w liniowej przestrzeni barw. Każde trzy kolejne wierzchołki tworzą trójkąt. Pozycje używają zakresów X i Z od −0,5 do 0,5 oraz Y od 0 do 1. Ich przemnożenie przez `size` daje lokalne współrzędne w jednostce projektu. Odtworzenie projektu korzysta z osadzonej siatki, także po przeniesieniu archiwum.

### Obrót usłojenia

CUBI 45 dodaje opcjonalne pole `rotatedGrain` w obiektach `cabinet`, `basicBoard`, `countertop` i `plinth`. Pole zawiera unikalne klucze płyt z usłojeniem obróconym o 90° względem kierunku domyślnego, np. `fronts/0`, `panel`, `board` lub `segments/0`. Obrót wpływa na mapowanie tekstury i kolejność wymiarów formatki w rozkroju.

### Otwory, drzwi i okna

CUBI 46 zapisuje elementy ścian w opcjonalnej tablicy `room.wallOpenings`. Po usunięciu ostatniego elementu zapis pomija to pole. Każdy element ma unikalne w pomieszczeniu `id`, identyfikator ściany `wallId`, typ `opening`, `door` lub `window` oraz cztery długości w jednostce pliku. Pole `offset` mierzy odległość od lewej krawędzi wewnętrznego lica ściany, `sill` odległość od podłogi, a `width` i `height` określają wymiary wycięcia. Elementy mogą się stykać, ale muszą mieścić się w ścianie i nie mogą na siebie nachodzić.

Drzwi i okna mają dodatkowo pola `hinge` (`left` lub `right`) oraz `swing` (`in` lub `out`). Stronę określa się od środka pomieszczenia. Klucz w drzewie, w przypisaniach materiałów i w `hiddenParts` ma postać `walls/<wallId>/openings/<id>`. Geometrię ściany i skrzydeł aplikacja odtwarza z tych danych.

CUBI 51 dodaje opcjonalne pole `opening` w ustawieniach płyty `frontBoards["fronts/<id>"]`. Wartości `left` i `right` oznaczają stronę zawiasów frontu, a `up` i `down` odpowiednio klapę otwieraną w górę i w dół. Brak pola oznacza brak oznaczenia.

### Wersja 54

Wyposażenie `tandem` może zawierać opcjonalne pole logiczne `frontWall`. Brak pola oznacza przednią ściankę skrzynki; `false` oznacza mocowanie boków do frontu na mimośrody. Automatyczne obróbki nie są zapisywane w archiwum.

### Wersja 68 — systemy narożne

Element `cabinet.interior.items[0]` może mieć typ `cornerSystem`:

```json
{ "type": "cornerSystem", "modelId": "trigon-2024-450-right", "upperShelfHeight": "auto" }
```

`modelId` jest stabilnym identyfikatorem wariantu i rewizji katalogu (strona otworu widziana od przodu, nie strona zawiasu). `upperShelfHeight` to `"auto"` albo długość od dna wnętrza w jednostce `unit`. Pole reguluje wyłącznie wizualizację, nie stanowi nastawy montażowej. Nie zapisuje się siatki ani współrzędnych osi: są wyliczane z modelu i aktualnego korpusu. Typ wymaga całego, niepodzielonego wnętrza bez marginesów. Starsze projekty nie wymagają migracji; CUBI 68 jest wybierane tylko przy użyciu tego typu. Zob. [Systemy narożne](corner-systems.md).
