# Elementy ściany, kopiowanie i wyrównywanie obiektów

Zaznacz ścianę na scenie lub w drzewie obiektów. W inspektorze wybierz **+ Otwór**, **+ Drzwi** lub **+ Okno**. Ustaw odległość od lewej krawędzi i od podłogi oraz wymiary wycięcia. Patrz na ścianę od środka pomieszczenia, również przy wyborze strony zawiasów.

Dwuklik otwiera edycję elementu. Możesz też wybrać go w drzewie i nacisnąć **F2**. Ukrycie skrzydła z ramą pozostawia wycięcie. **Delete** usuwa element razem z wycięciem. Usunięcie ściany usuwa również jej elementy.

## Kopiowanie

Polecenia znajdują się w menu **Obiekt** i **Edycja** oraz pod prawym przyciskiem myszy w drzewie obiektów. Na macOS zamiast Ctrl użyj ⌘.

- **Ctrl+C** kopiuje bieżący stan elementu ściany, całego obiektu ruchomego, grupy lub zaznaczenia wielu obiektów do schowka aplikacji.
- **Ctrl+V** wkleja kopię. Aby wkleić otwór, drzwi lub okno na innej ścianie, zaznacz ją przed wklejeniem. W formularzu możesz zmienić położenie i wymiary. Dla obiektów ruchomych pojawi się podgląd.
- **Ctrl+D** pokazuje półprzezroczystą kopię przesuniętą w prawo o szerokość zaznaczenia. Strzałki na klawiaturze lub w panelu zmieniają kierunek względem oryginału. Możesz wpisać własny odstęp między pozycjami albo użyć **Dosuń do krawędzi**, aby dopasować przesunięcie do wymiaru w wybranym kierunku.
- **Enter** wstawia kopię. **Esc** zamyka podgląd bez zmian. Czerwony podgląd wskazuje niedozwoloną pozycję. **Ctrl+Z** cofa całe wstawienie.

**Szafki** powielają się wzdłuż korpusu. Strzałki **←** i **→** odpowiadają lewej i prawej stronie ekranu w widoku aktywnym przy wywołaniu polecenia. Gdy patrzysz na szafkę od tyłu, **→** nadal umieszcza kopię po prawej stronie ekranu. Jeśli patrzysz dokładnie wzdłuż osi szerokości, kierunek jest taki jak od frontu szafki.

W lewo i w prawo przesunięcie odpowiada szerokości szafki, a w górę i w dół jej wysokości. Przykładowo szafka o szerokości 600 mm i głębokości 350 mm po obrocie o 90° nadal przesuwa się w bok o 600 mm. Zasada dotyczy też zaznaczenia szafek o jednakowym obrocie. Wpisane ręcznie przesunięcie obowiązuje do użycia przycisku **Dosuń do krawędzi**.

Elementy ścian powielają się w płaszczyźnie swojej ściany. Dla pozostałych obiektów i zaznaczeń mieszanych w widoku 3D strzałki działają w osiach X i Y. Na rzucie z góry działają w płaszczyźnie podłogi, a na rzucie ściany wzdłuż tej ściany i w pionie.

## Wyrównaj i Rozmieść

Zaznacz co najmniej dwa ruchome obiekty lub grupy. Na scenie przytrzymaj **Shift** i klikaj kolejne obiekty. W drzewie użyj **Ctrl** do zaznaczania pojedynczych obiektów lub **Shift** do zaznaczenia zakresu.

Po prawej pojawi się panel **Wyrównaj i Rozmieść**. Możesz go zwinąć niezależnie od inspektora. Gdy zostanie zaznaczony tylko jeden obiekt lub wyczyścisz zaznaczenie, panel zniknie. W układzie kilku widoków użyj wybranej kamery przed kliknięciem narzędzia. Sam przejazd kursorem przez sąsiedni widok nie zmienia kierunku.

### Wyrównanie krawędzi

Wybierz odniesienie z listy **Wyrównaj względem**.

- **Najbardziej wystającego obiektu** – program wybiera skrajną krawędź w danym kierunku.
- **Pierwszego zaznaczonego** lub **Ostatniego zaznaczonego** – wskazany obiekt pozostaje na miejscu. Jego nazwę widać pod listą. Kolejność zaznaczania ma znaczenie także przy wyborze zakresu od dołu drzewa.

Kamera określa stronę, a program mierzy rzeczywiste krawędzie. **Wyrównaj do prawej** zrównuje prawe krawędzie wszystkich obiektów, **Wyrównaj do lewej** – lewe. Po przejściu za szafki strony się zamieniają. Dla równoległych szafek widzianych ukośnie od frontu lub z tyłu przesunięcie w bok biegnie wzdłuż szerokości korpusu. Szafki zachowują głębokość ustawienia i wysokość. Przy różnej odległości od kamery wyrównane krawędzie mogą wyglądać na przesunięte w perspektywie.

Na rzucie bocznym kierunek poziomy odpowiada głębokości, a na rzucie z góry głębokość odpowiada kierunkowi pionowemu. Przy różnych orientacjach obiektów program wybiera osie projektu najlepiej odpowiadające kierunkom w widoku. Dwie ikony sześcianu wyrównują bliższe lub dalsze powierzchnie.

### Rozmieszczanie

Przy co najmniej trzech obiektach wybierz ikonę poziomą lub pionową w jednym z dwóch wierszy. Obiekty są porządkowane według położenia ich środków w wybranym kierunku. Dwa skrajne pozostają na miejscu niezależnie od ustawienia listy **Wyrównaj względem**.

- **Środki obiektów** – odległości między kolejnymi środkami są równe. Przy różnych szerokościach lub wysokościach odstępy między krawędziami mogą się różnić.
- **Równe odstępy** – wolna przestrzeń między sąsiednimi krawędziami jest taka sama. Jeśli brakuje miejsca, rozsuń skrajne obiekty i spróbuj ponownie.

Obie operacje uwzględniają obrót, kształt i ukryte części. Grupa porusza się w całości. Pozycje są zapisywane z dokładnością do 0,1 mm. Jeśli położenie któregokolwiek obiektu przekroczyłoby zakres projektu, cała operacja zostaje anulowana. **Ctrl+Z** cofa ostatnią operację.
