# Blaty i obrót obiektów — CUBI v12

Wstaw → Blat… tworzy niezależny obiekt. Domyślne wymiary: 60 × 60 cm,
grubość 38 mm, R = 0 mm. R dotyczy górnej i dolnej krawędzi przedniej
(lokalna oś +Z), a nie narożników rzutu z góry. Maksymalny promień to
mniejsza z wartości: połowa grubości i głębokość.

Strzałka (V) służy do zaznaczania, a narzędzie przesuwania (G) pozwala przeciągnąć obiekt za narożnik. W obu trybach przekształcenia (G i R) pola ΔX, ΔY i ΔZ dodają podane przesunięcie do bieżącej pozycji. Obrót (R) używa pierścieni X, Y i Z w osiach świata. Shift włącza kroki co 45°.

Trzy przełączniki na górnym pasku niezależnie włączają przyciąganie do narożników, krawędzi oraz ścian i podłogi. Przytrzymanie Alt tymczasowo wyłącza przyciąganie podczas przeciągania. Ściana lub podłoga przyciąga najbliższą część geometrii obiektu. Punkt obrotu pozostaje w środku podstawy.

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
