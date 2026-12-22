# Blaty i obrót obiektów — CUBI v12

Wstaw → Blat… tworzy niezależny obiekt. Domyślne wymiary: 60 × 60 cm,
grubość 38 mm, R = 0 mm. R dotyczy górnej i dolnej krawędzi przedniej
(lokalna oś +Z), a nie narożników rzutu z góry. Maksymalny promień to
mniejsza z wartości: połowa grubości i głębokość.

Strzałka (V) służy do zaznaczania i przesuwania. Obrót (R) używa pierścieni
X, Y i Z w osiach świata; Shift zaokrągla przyrost kąta do wielokrotności 45°.
Punkt obrotu to środek podstawy obiektu. Pozycja Y opisuje ten punkt, a nie
najniższy punkt obróconej geometrii. Pomieszczenie nie podlega obrotowi.
Nie ma automatycznego wykrywania kolizji podczas ręcznego przesuwania/obrotu.

Przykładowy obiekt w tablicy `objects` projektu wersji 12 (cm):

```json
{
  "type": "countertop",
  "dimensions": { "length": 120, "depth": 60, "thickness": 3.8, "frontRadius": 0.5 },
  "position": { "x": 0, "y": 90, "z": 0 },
  "rotation": { "x": 0, "y": 0, "z": 0, "w": 1 },
  "hiddenParts": []
}
```

Szafki także otrzymują wymagane pole `rotation` (kwaternion jednostkowy).
Przy odczycie wersji 1–11 dotychczasowe szafki otrzymują obrót identycznościowy;
pozycja z wersji 11 jest zachowywana, a wersje 2–10 migrowane zgodnie z poprzednią
regułą do Y = 0. Zapis zawsze używa wersji 12. Schemat pomieszczenia bez zmian.
