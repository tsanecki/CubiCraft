# Format projektu CubiCraft (.cubi)

## Archiwum

Plik `.cubi` jest standardowym archiwum ZIP z jednym wpisem `project.json` w katalogu głównym. JSON jest zakodowany w UTF-8. Wpis może być zapisany bez kompresji (Store) albo skompresowany metodą Deflate. Archiwum jest nieszyfrowane. CubiCraft przy odczycie sprawdza sumę CRC-32 wpisu.

CubiCraft przyjmuje archiwa do 1 MiB i pliki `project.json` do 256 KiB po dekompresji (limity włącznie).

## Dane projektu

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
| `version` | integer | Numer wersji formatu od `1` do `26`. Zapisywana wersja zależy od danych projektu. |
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

`interior.items` jest tablicą wyposażenia. Jedna przestrzeń mieści co najwyżej jeden zestaw półek `"shelves"` albo jeden podział `"division"`. Półki zajmują dostępną szerokość i głębokość. Pole `thickness` określa ich wspólną grubość od 0,1 do 200 cm. Dane zestawu zależą od trybu:

- `{ "type": "shelves", "mode": "equal", "count": 1, "thickness": 1.8 }` dzieli wolną wysokość na `count + 1` równych prześwitów po odjęciu grubości wszystkich półek.
- `{ "type": "shelves", "mode": "manual", "gaps": [10, "*", "*"], "thickness": 1.8 }` opisuje prześwity od dołu do góry, z odstępem pod pierwszą i nad ostatnią półką. Liczba półek to liczba prześwitów pomniejszona o jeden. Wszystkie gwiazdki dostają równą część miejsca, które zostaje po odjęciu grubości półek i stałych odstępów. Wymiary w oknie edycji podaje się w mm, a w pliku zapisuje w cm.

Podział `"division"` pomniejsza przydzieloną przestrzeń o sześć `margins` i dzieli ją wzdłuż `axis`. Wartość `"horizontal"` oznacza podział od lewej do prawej, `"vertical"` od góry do dołu, a `"depth"` od frontu do tyłu. Tryb `"equal"` wymaga pola `count` z liczbą równych części. Tryb `"manual"` wymaga listy `sizes` ze stałymi wymiarami lub gwiazdkami dzielącymi pozostałe miejsce po równo. Podział ma co najmniej dwie części. Tablica `cells` zawiera po jednej tablicy wyposażenia na część, w kolejności zgodnej z osią. Pusta część ma wartość `[]`. Każda część może zawierać półki lub kolejny podział. Granice podziału mają zerową grubość i są wyświetlane jako półprzezroczyste przerywane linie.

**Projekty w wersji 8.** Półki przyjmują dotychczasową grubość płyty korpusu jako domyślną wartość `thickness`.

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
