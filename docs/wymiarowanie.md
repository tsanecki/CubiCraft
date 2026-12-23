# Wymiarowanie

Wybierz ikonę dwustronnej strzałki w lewym pasku narzędzi lub naciśnij **D**. Wymiar powstaje w trzech krokach.

1. Kliknij punkt początkowy.
2. Kliknij punkt końcowy. Długość pomiaru jest teraz ustalona.
3. Przesuń mysz w jedną lub drugą stronę prostopadle do strzałki. Linie pomocnicze połączą strzałkę z końcami pomiaru. Kliknij ponownie, aby zatwierdzić położenie. Możesz też nacisnąć **Enter**, od razu po drugim kliknięciu, aby pozostawić wymiar bez odsunięcia.

Zielony kwadrat sygnalizuje przyciągnięcie do narożnika. Przytrzymaj **Alt**, aby wskazać punkt bez przyciągania. **Esc** anuluje rozpoczęty pomiar, a bez rozpoczętego pomiaru wraca do zaznaczania.

Przytrzymaj **Alt**, aby rozpocząć nowy pomiar na linii istniejącego wymiaru.

W rzucie 2D odległość jest mierzona w płaszczyźnie rzutu przechodzącej przez pierwszy punkt. W widoku 3D i aksonometrii jest to odległość przestrzenna. Poza geometrią kursor wskazuje punkt w płaszczyźnie równoległej do ekranu przechodzącej przez początek pomiaru lub, przed pierwszym kliknięciem, cel kamery.

Wymiar zapamiętuje dwie stałe współrzędne sceny. Przesunięcie lub zmiana wymiarów mebla nie przesuwa tych punktów.

## Pasek narzędzia

Po włączeniu wymiarowania u dołu pojawiają się opcje tworzenia nowych pomiarów.

- **Twórz tylko w bieżącym widoku** jest domyślnie włączone. Wymiar należy do okna, w którym wskazano pierwszy punkt. Zakończ pomiar w tym samym oknie. Zmiana kamery nie zmienia numeru okna. Po powrocie do układu z większą liczbą okien wrócą również ich wymiary.
- Wyłącz opcję, aby nowy wymiar był widoczny we wszystkich oknach, w których jego końce nie pokrywają się w rzucie.
- **Styl wymiarowania** określa wygląd podglądu i gotowego wymiaru. Zmiana wyboru nie modyfikuje istniejących pomiarów.

## Edycja wymiaru

Wybierz wymiar z listy **Obiekty** w inspektorze, aby zobaczyć jego pomiar automatyczny, styl i zakres widoczności. Edytor otworzysz dwuklikiem na podpisie lub linii wymiaru w widoku projektu. W inspektorze możesz użyć przycisku **Edytuj wymiar**, dwukliku na pozycji listy lub klawisza **F2**. Wybierz styl z listy i dostosuj jego ustawienia dla zaznaczonego wymiaru.

W polu **Opis na wymiarze** możesz wpisać własną wartość, np. `600 mm`, lub tekst, np. `Do sprawdzenia`. Podpis jest wyświetlany w podanej postaci. Wyczyść pole i kliknij **Zastosuj**, aby przywrócić pomiar automatyczny.

Przycisk **Odsuń** pozwala ponownie ustawić strzałkę. Przesuń kursor w oknie wymiaru i kliknij, aby zapisać nowe położenie. **Esc** przywraca poprzednie. Przycisk **Usuń wymiar** usuwa pomiar z projektu.

## Style

Wybierz **Plik → Ustawienia** albo **Edytuj style…** na pasku. Na początek dostępne są style Standardowy, Architektoniczny i Pomocniczy. **+ Nowy** kopiuje ustawienia wybranego stylu. Nadaj mu unikalną nazwę i dostosuj niezależnie linię wymiarową i linie pomocnicze (ciągłe, kreskowe, kropkowane lub kreskowo-punktowe), groty, rozmiar i położenie opisu oraz jednostkę. Przy krawędzi okna podpis może pojawić się po przeciwnej stronie, jeśli inaczej byłby ucięty.

Odznacz **Pokazuj jednostkę**, aby wyświetlać przy strzałce samą liczbę. Wartość nadal jest przeliczana według wybranej jednostki.

Rozmiar czcionki w stylu odpowiada widokowi po użyciu **Dopasuj widok**. Podpisy rosną przy przybliżaniu i maleją przy oddalaniu w każdym widoku.

**Zastosuj** zapisuje zmiany lokalnie dla wszystkich projektów i wybiera edytowany styl na pasku. **Anuluj** odrzuca zmiany z całego okna ustawień. Edycja lub usunięcie stylu nie zmienia istniejących wymiarów.

## Pliki projektu

CUBI 19 zapisuje odsunięcie oraz rodzaj linii pomocniczych. Odsunięcie skaluje się z powiększeniem. Każde okno rysuje linie prostopadle do rzutu odcinka. Starsze wymiary otwierają się bez odsunięcia i domyślnie używają ciągłych linii pomocniczych.

Tak jak CUBI 18, nowy format przechowuje numer okna lub widoczność we wszystkich oknach oraz kopię nazwy i parametrów stylu każdego wymiaru. Nie trzeba przenosić lokalnych ustawień na drugi komputer. Wymiary z CUBI 17 pozostają widoczne we wszystkich widokach i otrzymują poprzednie ustawienia wymiarowania, jeśli te są dostępne. Zapis projektu bez wymiarów nadal używa wersji odpowiedniej dla pozostałych elementów.

CUBI 20 zapisuje ustawienie widoczności jednostki w polu `style.showUnit`. Przy braku tego pola jednostka jest widoczna.

CUBI 21 zapisuje własny opis w opcjonalnym polu `labelOverride`. Punkty pomiaru pozostają zapisane i służą do obliczania wartości automatycznej.
