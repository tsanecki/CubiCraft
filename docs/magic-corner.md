# Magic Corner — pierwsza implementacja poglądowa

## Instalacja i dane projektu

Wymaga obsługi `opening: 'pullout'` (patch pullout-front-v3, CUBI 69), oraz
wcześniejszej poprawki kategorii `cornerSystems` w `objectCategories`.
Wykorzystuje istniejący `cornerSystem` z polami `modelId`, `upperShelfHeight`
i `type`, a więc nie zmienia formatu projektu. Zapis CUBI 68 dla frontów na
zawiasach i CUBI 69 dla frontów wyciąganych; starsze wydania bez nowych ID
nie rozpoznają nowych modeli, nawet jeśli obsługują dany numer CUBI.

Wybór: wyposażenie wnętrza szafki → obiekt do zabudowy → system narożny.
Front stały i jeden front ruchomy z jednoznaczną sąsiednią blendą są wymagane.
Wariant L/P oznacza położenie otworu patrząc na szafkę, nie kod handlowy
strony mocowania producenta. Przed zamówieniem sprawdzić konkretny indeks.

## Źródła i parametry (mm)

| Rodzina / moduł | Wnętrze, szerokość | Głębokość | Wysokość | Minimalne światło* | Front |
|---|---:|---:|---:|---:|---|
| Peka Standard 900/400 | 860–971 | 500 | 540 | 350 | wyciągany 400 |
| Peka Standard 900/450 | 860–971 | 500 | 540 | 395 | wyciągany 450 |
| Peka Standard 950/500 | 930–971 | 500 | 540 | 445 | wyciągany 500 |
| Peka Standard 1000/500 | 960–1071 | 500 | 540 | 445 | wyciągany 500 |
| Peka Standard 1000/600 | 960–1071 | 500 | 540 | 490 | wyciągany 600 |
| Peka Comfort 900/450 | 862–971 | 500 | 545 | 394 | zawias 450 |
| Peka Comfort 900/500 | 862–971 | 500 | 545 | 444 | zawias 500 |
| Peka Comfort 1000/550–600 | 962–1171 | 500 | 545 | 494 | zawias 550–600 |
| GTV KO-WMC450-01 | 764 | 540 | 590 | 423 | oba, min. 450 |
| GTV KO-WMC500-01 | 864 | 540 | 590 | nieustalone | oba, min. 500 |
| GTV KO-UMC450-60 | 856 | 517 | 520 | nieustalone | wyciągany, min. 450 |
| REJS Corner Comfort Classic 800 | 664 | 510 / 540 | 654 | 370 | zawias |
| REJS Corner Comfort Classic 1000 | 750 | 510 / 540 | 654 | 445 | zawias |
| REJS Corner Comfort Classic 1200 | 950 | 510 / 540 | 654 | 520 | zawias |
| REJS Corner Space Classic 900–1000 | 860–970 | 490 | 590 | 375 | oba; mocowanie opcjonalne, front 400–500 |
| REJS Corner Space Classic 1100–1200 | 1060–1170 | 490 | 590 | 520 | zawias |
| REJS Corner Front EVO 900 | 830 | 500 | 610–860 | 368 | wyciągany |

* Kontrola zachowawcza: światło mierzone przez `cornerOpening` (z utratą
światła przez zawias) jest porównywane także z wymiarami konstrukcyjnymi A/LM
z katalogów. Może odrzucić poprawny montaż. Dla GTV 450 wymiar 423 dotyczy
opcji zawiasowej; zastosowano go także do wariantu z frontem wyciąganym jako
zachowawczą granicę. Dla dwóch GTV bez potwierdzonego światła program sprawdza
jedynie obrys kosza i nominalny front; UI informuje o braku tej danej.
Wartości szerokości pojedynczych GTV i wysokości korpusu traktujemy jako
minimalne wymiary wnętrza w kontroli wstępnej, nie potwierdzony zakres
regulacji. WMC500: producent podaje 519 i 540 mm głębokości, wybrano 540.

### Dokumentacja producentów

- Peka Standard, rysunek planistyczny 950.0838.PH, strony 1–2:
  https://peka.pl/do/file/instructionFile/PEKA_Magic_Corner_Standard_wymiary_dla_wszystkich_linii.pdf
- Peka 950/500, aktualne zestawienie wymiarów wariantu:
  https://peka.pl/jak-dobrac-system-narozny-do-wymiarow-szafki
- Peka Comfort, instrukcja 950.0523.MA Rev. j, 19.01.2023, str. 2:
  https://peka.pl/do/file/instructionFile/Instrukcja_montazu_Magic_Corner_Comfort_Peka.pdf
- GTV WMC450, karta produktu i instrukcja 14.11.2024, str. 3 i 9:
  https://gtv.com.pl/produkt/KO-WMC450-01/
  https://files.gtv.com.pl/resource/assets/attachments/karta_techniczna/2.MovixPRO_Magic_corner_KO-WMC450_instrukcja%202024.11.14%20updated_2.pdf
- GTV WMC500: https://gtv.com.pl/produkt/KO-WMC500-01/
- GTV UMC450: https://gtv.com.pl/produkt/KO-UMC450-60/
- REJS Corner Comfort Maxima Classic i katalog, str. 73: rozróżnienie
  zawiasu standardowego ze słupkiem (540) oraz równoległego (510).
  https://www.rejs.eu/pl/produkty/corner-comfort-maxima-classic/
  https://e-rejs.eu/media/wysiwyg/Katalog_www.pdf#page=75
- REJS Corner Front EVO, katalog 2022, str. 46, oraz karta produktu:
  https://www.rejs.eu/wp-content/uploads/2022/04/1-kuchnia.pdf#page=25
  https://www.rejs.eu/produkty/corner-front-linia-maxima-evo/
- REJS Corner Space Classic, ulotka str. 10–11 i instrukcja KSPZ00000000172,
  27.09.2023, str. 2 i 4 (rysunki wymiarowe):
  https://www.rejs.eu/pl/produkty/corner-space-maxima-classic/
  https://api.rejs.eu/uploads/Corner_Space_Corner_Space_Plus_ulotka_PL_71ff8ba82b.pdf
  https://sklep.mebloart.eu/file/90329/_.pdf

## Zakres i ograniczenia

- 17 konfiguracji katalogowych × 2 orientacje = 34 nowe ID. Wersje GTV
  wysuwane i REJS Space 900–1000 obsługują dwa rodzaje mocowania frontu.
  W REJS Space mocowanie frontu jest osobnym opcjonalnym kompletem.
- Modele proceduralne Three.js w pozycji zamkniętej: cztery kosze, ramy,
  prowadnica poglądowa i wsporniki frontu tylko w trybie `pullout`.
  Wymiary koszy pochodzą z dostępnych tabel Peka i REJS Space; ich orientacja,
  stelaże oraz pozostałe kosze są przybliżone. Modele CAD nie zostały użyte.
  Wymiary koszy nie skalują się z wymiarami szafki. Górne dwa kosze mają
  wspólną, poglądową regulację wysokości, nie niezależną regulację każdego kosza.
- Sprawdzane są wymiary wnętrza, front, strona blendy, światło, pełne dno,
  statyczna kolizja obrysu ze słupkiem; REJS Corner Front wymaga również
  pełnego podparcia górnego. Wymóg pełnego dna i niektóre kontrole kąta są
  dodatkową konserwatywną polityką programu, nie uniwersalnym wymogiem producenta.
- Pozycjonowanie i reguły nie certyfikują fizycznych punktów zamocowania,
  wytrzymałości, przestrzeni obok mebla ani ruchu. Nie generujemy nawiertów
  ani automatycznego wykazu zamówieniowego. Przy niektórych słupkach lub
  układach zawiasów model poglądowy może odrzucić prawidłowy montaż.
- Nowa generacja Peka Magic Corner II oraz pozostałe warianty kolorystyczne
  i modele spoza tabeli nie są wdrożone. Wymagają osobnych danych.
- Testy nerek pozostają wydzielone i zachowują dotychczasowe asercje.
