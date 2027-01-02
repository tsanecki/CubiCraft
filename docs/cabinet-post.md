# Słupek montażowy korpusu

W zakładce Układ można włączyć jeden pionowy słupek montażowy, np. pod zawiasy szafki ze ślepym narożnikiem. Nie tworzy podziału wnętrza. Pozycja oznacza odległość lewej płaszczyzny słupka od wewnętrznej powierzchni lewego boku; głębokość jest mierzona do tyłu, a cofnięcie od przedniej płaszczyzny przestrzeni za frontem. Wymiary wewnętrzne modelu są w cm, w interfejsie i pliku obowiązuje wybrana jednostka.

Słupek ma klucz `body/post`, oś grubości X i wysokość wynikającą z wieńców/trawers przecinających jego zakres głębokości. Musi mieć kontakt z górnym i dolnym elementem korpusu. Domyślna grubość to grubość korpusu, z możliwością indywidualnej edycji płyty. Okleina domyślnie na przedniej i tylnej pionowej krawędzi. W rozkroju i obróbkach jest zwykłą formatką korpusu. Nie są generowane automatyczne otwory pod zawiasy ani prowadnice.

Słupek jest niezależny od marginesów i podziału wyposażenia. Dla płyt i półek sprawdzane są ich rzeczywiste prostopadłościany, dla pozostałego wyposażenia konserwatywnie cała zajęta komora. To nie jest kontrola kinematyki systemu narożnego: przyszły walidator nerki powinien użyć `cabinetPostBounds` i własnej obwiedni ruchu. Minimalna powierzchnia mocowania, nośność i dobór zawiasów pozostają do sprawdzenia według instrukcji okuć.

Projekty ze słupkiem wymagają CUBI 65. Szafki bez słupka zachowują poprzedni format. Front stały oraz modele nerek nie należą do tego etapu.
