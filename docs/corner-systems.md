# Systemy narożne: Häfele Trigon i Peka LeMans II

## Wstawianie

Wybierz szafkę prostokątną narożną z jednym lub kilkoma frontami stałymi (blendami) i jednym
frontem lewym/prawym, z zawiasem po stronie najbliższej blendy. Wypełnij parametry zawiasu.
Dla montażu standardowego włącz słupek, dla równoległego wyłącz go. Wnętrze
musi być puste, bez dodatkowych podziałów i marginesów.

`Wnętrze → Obiekt z biblioteki (do zabudowy)` pozwala wyszukać Trigon lub
LeMans II i zaznaczyć „Pokaż tylko pasujące obiekty”. Alternatywnie wybierz
szafkę na scenie i w Bibliotece obiektów przejdź do `Wyposażenie meblowe →
Systemy narożne → Häfele / Peka`. Wybór z biblioteki bocznej wstawia system
bezpośrednio do pustego wnętrza zaznaczonej szafki; edycję i wymianę wykonuje
się w zwykłym edytorze wyposażenia. Model sprzętu nie trafia do rozkroju.

Są łącznie 14 modeli (3 + 4 rozmiary, dwie strony). L/P przy nazwie oznacza
**położenie otworu patrząc na szafkę od przodu**, a nie stronę zawiasu.
Model z otworem P wymaga frontu lewego. Filtrowanie rozpoznaje tę stronę
z faktycznego podziału frontów; nie odwraca siatki wybranego produktu wbrew
jego identyfikatorowi. Przed zamówieniem sprawdź nazewnictwo stron i numer
artykułu u dostawcy (zwłaszcza Peka, której SKU nie mapujemy automatycznie).

## Dane źródłowe (mm)

### Trigon — wersja katalogowa 05/2024

| Front nominalny | Min. szerokość zewn. | Min. B w świetle | Min. A ze słupkiem | Min. A bez słupka |
|---:|---:|---:|---:|---:|
|450|900|862|412|433|
|500|1000|962|462|483|
|600|1000|962|562|583|

Prospekt Häfele: min. wysokość w świetle 611, min. głębokość 490 ze słupkiem
przy blendzie nakładanej / 510 przy wpuszczanej / 505 bez słupka z zawiasem
równoległym. W wersji ze słupkiem zawias 110°. Rysunek Ninka z 12.08.2024:
boki 16–19, głębokość boków 550–580, słupek 32–38 × 60–80, wartości A/B z tabeli.
Przyjęto czoło słupka przy przedniej krawędzi wnętrza (2 mm tolerancji modelu).
CubiCraft ma wspólny sposób montażu frontów, nie osobny dla blendy; wariant
frontów wpuszczanych sprawdzamy konserwatywnie wg głębokości 510.

- [Prospekt Häfele Polska, 05/2024, str. 3](https://mebleconsulta.pl/wp-content/uploads/2025/04/Prospekt-system-narozny-Trigon-Hafele.pdf)
- [Ninka — TRIGON Downloads](https://www.ninka.com/en/TRIGON_Downloads.html), rysunki „Minimum dimensions - cabinet with post” oraz „without post” (240812).

### LeMans II — MA 405519 0000 / 2022

| Front nominalny | A ze słupkiem | Min. C w świetle | Min. zewn. wg Peka | X osi |
|---:|---:|---:|---:|---:|
|400|361–368|764|800|426|
|450|411–418|800|900|476|
|500|461–468|910|1000|526|
|600|561–568|960|1000|626|

Min. głębokość 500, min. kąt otwarcia 85°, min. grubość boku 16. Długości
osi odpowiadają światłu wysokości 600–750, 650–800, 720–900. Oś główna w
rysunku MA 402118: X od zewnętrznej krawędzi po stronie otworu, 53 od
przedniej krawędzi korpusu. Kontrola uwzględnia poziomy element górny
co najmniej 60 mm i obecność dolnego podparcia. Dla słupka sprawdzane są
maksymalne wymiary 65 × 70. Oddzielny schemat montażu równoległego podaje
min. głębokość 500, ale nie osobny zakres A. W takim wariancie sprawdzamy
wyłącznie dolną granicę A z tabeli jako wstępne kryterium modelu; nie
przypisujemy katalogowego górnego limitu dla innej konstrukcji.

- [Kesseböhmer / Peka, MA 405519 0000, Rev. 000-2022-06-07, str. 3](https://peka.pl/do/file/item/05.7087.KPL_S/instructionFile/Instrukcja_montazu_LeMansII.pdf)
- [Kesseböhmer MA 402118 0000, 08.05.2012, str. 3 i 5](https://sklep-art-meb.pl/userdata/public/assets/Instrukcja_montazu_LE_MANS_II%20%281%29.pdf)
- [Peka — montaż z zawiasem równoległym](https://peka.pl/do/file/item/005.401.KPL_A/instructionFile/Montaz_z_zawiasem_rownoleglym.pdf)
- [Peka — systemy i akcesoria meblowe, str. 29](https://images.peka.pl/pdf/ulotki/PEKA_Systemy_i_akcesoria_meblowe.pdf)

## Walidacja a model poglądowy

Wartość A jest obliczana od wewnętrznego boku po stronie otworu do
krawędzi słupka (standard) lub blendy (równoległy), a nie od obrysu
otwartego frontu. Nie odejmujemy ponownie utraty światła zawiasu od A.
Obok A pokazujemy osobne światło wynikające z `cornerOpening()`. Nominalny
front rozpoznajemy z tolerancją modelu 0–5 mm na szczeliny; wymagamy
jednej jednoznacznej pary front ruchomy–najbliższa blenda i pełnej wysokości dostępu.
Blenda nie musi sięgać boku korpusu: może być poprzedzona kolejnymi
frontami stałymi (np. płytą niewidoczną i blendą dekoracyjną). Inne
fronty nie mogą zasłaniać otworu konstrukcyjnego A.

Przykład Trigon 450: szafka 900 × 820 × 600, boki 18, nóżki 100,
fronty ok. 449, szczelina 2, słupek 36 × 70, ustawienie automatyczne,
zawias 110°. Dla LeMans II ze słupkiem automatyczne położenie ogólne
może dać A większe niż katalogowe 411–418; wówczas należy przesunąć
słupek ręcznie w stronę otworu. Przykład LeMans II 450 w tej samej
szafce: słupek 25 × 70, A 415, odsunięcie słupka od wewnętrznego
lewego boku 424 mm przy otworze po prawej. Zawias i faktyczne światło
należy zweryfikować wg użytego okucia.

Modele 3D są autorskimi, uproszczonymi sylwetkami dwóch półek, relingów
i osi. Mają stały referencyjny obrys dla wariantu, nie rozciągają się wraz
z większą szafką. Górna półka ma opcję automatycznej wysokości lub
ręcznej wysokości od dna, ograniczonej do modelowanej przestrzeni. Nie
jest to zweryfikowany zakres mechanicznej regulacji. Oś Trigon i kontury
obu półek są poglądowe; oś LeMans ma udokumentowane współrzędne, lecz
nie modelujemy dokładnych łożysk, ramion i ograniczników.

Kontrolujemy kolizje poglądowego obrysu i osi ze słupkiem, wymiary
korpusu, typ frontów i zawiasu oraz dostęp do osi. Nie jest to kontrola
rzeczywistej siatki CAD, ruchu półek ani sąsiednich szafek. Stan „Wstępnie
zgodne” oznacza zgodność sprawdzonych wymiarów, nie gwarancję montażu.
Łączony wariant słupek + zawias równoległy, podzielone wnętrza i fizycznie
usunięte części korpusu/frontów są odrzucane. Ukrywanie wizualne pozostaje
dozwolone. Nie ma automatycznych nawiertów. Nie obejmujemy GTV Movimento
ani późniejszych rewizji produktów bez ponownego potwierdzenia dokumentacji.

## Testy

`node --test tests/corner-system.test.mjs tests/corner-opening.test.mjs tests/automatic-post-position.test.mjs`

Po instalacji zależności: `node --test tests/corner-system-integration.test.mjs tests/corner-system-render.test.mjs`.
