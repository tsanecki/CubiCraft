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

## Wyrównywanie

Zaznacz przynajmniej dwa ruchome obiekty lub grupy. Na scenie przytrzymaj **Shift** i klikaj kolejne obiekty. W drzewie użyj **Ctrl** do zaznaczania pojedynczych obiektów lub **Shift** do zaznaczenia zakresu.

W inspektorze pod pozycją zaznaczenia wybierz **Wyrównaj względem**.

- **Najbardziej wystającego obiektu** – domyślnie po wybraniu kierunku program wyszukuje skrajną krawędź całego zaznaczenia. Przykładowo **Wyrównaj do góry** ustawia górne krawędzie na wysokości najwyższej z nich w aktywnym widoku.
- **Pierwszego zaznaczonego** lub **Ostatniego zaznaczonego** – wskazany obiekt pozostaje na miejscu. Jego nazwę widać pod listą. Kolejność zaznaczania ma znaczenie także przy wyborze zakresu od dołu drzewa.

Kierunek zależy od kamery aktywnego widoku w chwili kliknięcia. Najedź na ikonę, aby zobaczyć podpowiedź.

- Pierwsze cztery ikony wyrównują lewe, prawe, górne i dolne krawędzie na ekranie. W widoku perspektywicznym program uwzględnia odległość od kamery.
- Dwie ikony sześcianu wyrównują najbliższe lub najdalsze względem kamery powierzchnie. Na rzucie z góry odpowiadają górze i spodowi obiektów.

Przy pochylonej kamerze ruch w pionie ekranu lub w głąb widoku może zmienić wysokość obiektów nad podłogą. Wyrównanie uwzględnia obrót, kształt i ukryte części obiektów. Grupa przesuwa się jako całość. Jeśli choć jeden obiekt przekroczyłby dozwolony zakres położenia, wszystkie pozostają na miejscu. **Ctrl+Z** cofa całe wyrównanie.
