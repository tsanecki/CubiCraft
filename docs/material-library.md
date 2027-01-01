# Biblioteka materiałów

Biblioteka znajduje się na prawo od inspektora. Rozwija się strzałką i domyślnie zajmuje 36 px szerokości. Pole wyszukiwania filtruje nazwy (także kody dekorów) i grupy, bez rozróżniania wielkości liter ani polskich znaków. Ołówek otwiera edytor, a „+ Dodaj materiał” tworzy nowy wpis.

## Dane materiału

- Nazwa i grupa materiału. Dostępne grupy to płyty laminowane, płyty akrylowe, materiały blatów, materiały ścian, kolory jednolite, kolory RAL, kolory NCS i inne.
- Kolor RGB. Bez grafiki jest kolorem powierzchni, przy grafice działa jako barwa mnożąca (biały pozostawia skan bez zmiany).
- Przezroczystość 0–100%; 0 oznacza materiał nieprzezroczysty, 100 oznacza całkowicie przezroczysty.
- Opcjonalna tekstura z pliku PNG, JPEG lub WebP, skan dekoru EGGER albo jedna z wbudowanych tekstur ściennych.
- Szerokość i wysokość jednego powtórzenia tekstury, w mm, niezależne od rozdzielczości obrazu. Domyślna skala prostokąta odpowiada dłuższemu bokowi 2800 mm i zachowuje proporcje. Dla kwadratu 1 px odpowiada 1 mm. Można zmienić oba wymiary niezależnie i przywrócić skalę domyślną.

Podgląd edytora reprezentuje powierzchnię 600 × 400 mm. Tekstura powtarza się zgodnie ze skalą, a szachownica pozwala ocenić przezroczystość. Edytor udostępnia kolor i przezroczystość. Katalogowe płyty akrylowe mają również parametr chropowatości powierzchni używany w renderingu 3D. Lustro ma poglądowy kolor, nie odbija sceny.

## Zapis i źródła

Biblioteka jest globalna dla instalacji CubiCraft, niezależna od aktualnego projektu. Nadpisania materiałów katalogowych oraz własne materiały (łącznie z obrazem) zapisywane są atomowo w katalogu `material-library/records` pod ścieżką Electron `app.getPath('userData')`. Zapis własnego materiału nie modyfikuje źródłowej grafiki. Limity: 8 MiB na grafikę, maksymalnie 8192 px na bok i 32 Mi pikseli; maksymalnie 500 zapisanych rekordów i 128 MiB łącznie w katalogu rekordów. Podglądy są generowane w mniejszej rozdzielczości; skala domyślna wynika z oryginalnego rozmiaru grafiki.

Wbudowane wpisy EGGER wskazują oficjalne adresy skanów katalogowych, zebrane w `src/material-data.mjs` (również odnośniki do stron dekorów). Skan jest pobierany z `cdn.egger.com` przy pierwszym wyświetleniu na liście, w edytorze lub w widoku sceny, następnie zapisywany w `material-library/egger-cache`. Żądania sieciowe są ograniczone do zdefiniowanych adresów katalogowych. Jeśli skan jest niedostępny, lista pokazuje przybliżony kolor i odpowiednią informację; można spróbować pobrania ponownie lub wgrać własny plik. Nie są to skalibrowane próbki koloru ani pełny katalog EGGER; dobór dekoru warto zweryfikować na fizycznej próbce. Patch nie dystrybuuje plików graficznych EGGER.

Grupa **Płyty akrylowe** zawiera dekory REHAU RAUVISIO brilliant noble matt i brilliant oraz akrylowe palety Hubertus Design Super Połysk i Super Mat. Wyszukiwanie obsługuje nazwy i kody producentów. Kolory RGB oraz wygląd matu i połysku są poglądowe i dostępne bez sieci. [Katalog REHAU](https://interior.rehau.com/downloads/1748646/powierzchnie-rauvisio.pdf) · [Hubertus Design Super Połysk](https://hubertus-design.pl/plyty-meblowe-super-polysk/) · [Hubertus Design Super Mat](https://hubertus-design.pl/plyty-meblowe-super-mat/)

Grupy **Kolory RAL** i **Kolory NCS** zawierają odpowiednio 216 pozycji RAL CLASSIC oraz 2050 pozycji NCS Index. Wszystkie próbki są wbudowane, działają offline i nie mają tekstur. Kody można wyszukiwać np. jako `RAL 7016`, `RAL7016`, `NCS S 0502-Y` lub `S0502Y`. Duże grupy wyświetlają po 100 pasujących pozycji na stronie; wyszukiwanie obejmuje całą bibliotekę. Wartości RGB są nieoficjalnymi przybliżeniami ekranowymi, a odcienie NCS dodane w 2022 r. wyliczono przez interpolację sąsiednich próbek. Barwy metaliczne i fluorescencyjne RAL nie odwzorowują efektów optycznych oryginału. Szczegóły źródeł i licencji znajdują się w `src/standard-colors.NOTICE.txt`. Do zamawiania lakierów należy używać fizycznych wzorników RAL i NCS.

## Przypisywanie materiałów w inspektorze

Przeciągnij próbkę lub nazwę materiału z biblioteki na wiersz w sekcji **Obiekty**. Upuszczenie na grupę zastępuje materiał całej gałęzi, również ukrytych części. Na przykład **Korpus** nie obejmuje frontów. Po rozwinięciu korpusu możesz nadać lewemu bokowi inny dekor. Symbol ↳ oznacza materiał odziedziczony. Przycisk × usuwa przypisanie w danym wierszu, zachowując osobne przypisania niżej.

W trybie **Kolory** widać barwę materiału lub kolor zastępczy skanu. W trybach **Tekstury** i **Fotorealistyka** przypisania mają pierwszeństwo przed materiałami podglądu. Rzuty druciane pozostają bez wypełnienia.

Na wiersz ściany przeciągnij materiał z grupy **Materiały ścian**, **Kolory jednolite**, **Kolory RAL** lub **Kolory NCS**. Tynk wapienny, beton architektoniczny, cegła licowa i białe płytki są dostępne bez połączenia z internetem. Przypisana tekstura ściany jest widoczna również w trybie **Kolory**.

Projekt przechowuje identyfikatory materiałów według kluczy węzłów obiektu. Nie zawiera kopii grafik. Na innym komputerze potrzebna jest biblioteka z tymi samymi identyfikatorami. Brakujący wpis jest oznaczony w drzewie.

W edycji konkretnej płyty można obrócić usłojenie o 90°. Rozkrój ODS używa tego samego kierunku co podgląd 3D. **Wysokość** biegnie wzdłuż słojów, a **Szerokość** w poprzek. Kolumna **Materiał** pokazuje nazwę przypisanego lub odziedziczonego materiału z biblioteki.

## Materiały podglądu

W bibliotece rozwiń **Materiały podglądu**. Wybierz wpis katalogowy, własny materiał albo kolor obiektu osobno dla korpusów, frontów, blatów, ścian i podłogi. Początkowo korpusy korzystają z H1180, fronty z U702, a blaty z F186. Ściany i podłoga zachowują kolor obiektu.

Wybór dotyczy wszystkich projektów na tym profilu użytkownika. Aplikacja zapamiętuje lokalnie identyfikatory materiałów. Nie zapisuje ich w CUBI ani w rozkroju. Tryby **Tekstury** i **Fotorealistyka** korzystają ze skali i przezroczystości z biblioteki. Przy braku skanu EGGER stosowany jest kolor zastępczy. Bez przypisania w inspektorze tryb **Kolory** pokazuje oryginalne kolory obiektów.

## Widoki

Po aktualizacji zależności przez `npm ci` uruchom aplikację przez `npm start`. W prawym górnym rogu wybierz jedno okno, trzy (duże po lewej i dwa po prawej) lub cztery. W podzielonym układzie przeciągnij separator, aby zmienić proporcje okien. Na zaznaczonym separatorze działają również klawisze strzałek. Przycisk **Zmaksymalizuj widok** przełącza na jedną kamerę z ustawieniami wybranego okna. Przycisk układu 3 lub 4 przywraca podzielony układ i jego ostatnie proporcje.

Każde okno ma osobne ustawienia widoku, kamery i szczegółowości. Rzuty 2D oferują kamery ścian pomieszczenia oraz widok z góry. Tryb druciany pozwala pominąć zasłonięte krawędzie lub pokazać je linią przerywaną.

**Widok → Ściany RTG** włącza półprzezroczystość ścian we wszystkich widokach z wypełnieniem. Po odznaczeniu przełącznika ściany korzystają z przezroczystości ustawionej w materiale.

Fotorealistyka w 3D i aksonometrii wykorzystuje three-gpu-pathtracer. Obraz jest stopniowo dopracowywany do 128 próbek. Przy braku obsługi renderowania zmiennoprzecinkowego aplikacja pokazuje komunikat i widok tekstur.

## Testy

`node --test tests/*.test.mjs`
