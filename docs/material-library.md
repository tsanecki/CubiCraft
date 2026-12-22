# Biblioteka materiałów

Biblioteka znajduje się na prawo od inspektora. Rozwija się strzałką i domyślnie zajmuje 36 px szerokości. Pole wyszukiwania filtruje nazwy (także kody dekorów) i grupy, bez rozróżniania wielkości liter ani polskich znaków. Ołówek otwiera edytor, a „+ Dodaj materiał” tworzy nowy wpis.

## Dane materiału

- Nazwa, grupa: materiały płyt, materiały blatów, kolory jednolite, inne.
- Kolor RGB. Bez grafiki jest kolorem powierzchni, przy grafice działa jako barwa mnożąca (biały pozostawia skan bez zmiany).
- Przezroczystość 0–100%; 0 oznacza materiał nieprzezroczysty, 100 oznacza całkowicie przezroczysty.
- Opcjonalna tekstura z pliku PNG, JPEG lub WebP lub skan wybranego dekoru EGGER.
- Szerokość i wysokość jednego powtórzenia tekstury, w mm, niezależne od rozdzielczości obrazu. Domyślna skala prostokąta odpowiada dłuższemu bokowi 2800 mm i zachowuje proporcje. Dla kwadratu 1 px odpowiada 1 mm. Można zmienić oba wymiary niezależnie i przywrócić skalę domyślną.

Podgląd edytora reprezentuje powierzchnię 600 × 400 mm. Tekstura powtarza się zgodnie ze skalą, a szachownica pozwala ocenić przezroczystość. Nie ma ustawień metaliczności, połysku, odbić ani innych parametrów PBR. Lustro ma poglądowy kolor, nie odbija sceny.

## Zapis i źródła

Biblioteka jest globalna dla instalacji CubiCraft, niezależna od aktualnego projektu. Nadpisania materiałów katalogowych oraz własne materiały (łącznie z obrazem) zapisywane są atomowo w katalogu `material-library/records` pod ścieżką Electron `app.getPath('userData')`. Zapis własnego materiału nie modyfikuje źródłowej grafiki. Limity: 8 MiB na grafikę, maksymalnie 8192 px na bok i 32 Mi pikseli; maksymalnie 500 zapisanych rekordów i 128 MiB łącznie w katalogu rekordów. Podglądy są generowane w mniejszej rozdzielczości; skala domyślna wynika z oryginalnego rozmiaru grafiki.

Wbudowane wpisy EGGER wskazują oficjalne adresy skanów katalogowych, zebrane w `src/material-data.mjs` (również odnośniki do stron dekorów). Skan jest pobierany z `cdn.egger.com` przy pierwszym wyświetleniu w liście lub edytorze, następnie zapisywany w `material-library/egger-cache`. Żądania sieciowe są ograniczone do zdefiniowanych adresów katalogowych. Jeśli skan jest niedostępny, lista pokazuje przybliżony kolor i odpowiednią informację; można spróbować pobrania ponownie lub wgrać własny plik. Nie są to skalibrowane próbki koloru ani pełny katalog EGGER; dobór dekoru warto zweryfikować na fizycznej próbce. Patch nie dystrybuuje plików graficznych EGGER.

## Zakres tej zmiany

Biblioteka i edytor materiałów są gotowe do późniejszego przypisywania materiałów do elementów sceny. Ta zmiana nie wprowadza jeszcze przypisania materiału do płyty/obiektu ani zapisu tych przypisań w CUBI i eksporcie rozkroju. Format projektu pozostaje niezmieniony.

## Testy

`node --test tests/material-library.test.mjs`
