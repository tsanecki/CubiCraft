# Built-in appliance catalogue (stage 4a)

The 24 models in `src/built-in-appliance-models.mjs` use product dimensions (width × height × depth) in centimetres, taken from manufacturer product pages or catalogues. Geometry is original simplified procedural geometry, not manufacturer CAD. The rear envelope (`mountingDimensions`) is an approximate geometric body, not the manufacturer's required installation niche: it does not certify clearances, ventilation, fastening, handle projection, or fit with adjacent doors. Do not use the figures as a substitute for the installation drawing when manufacturing a cabinet. The bottom of the simulated body and fascia are aligned; all front geometry beyond the mounting plane is intentionally excluded from interior fit checks. Old models without this attribute continue to use full dimensions. No automatic cabinet-front removal is performed.

## Reference sources

- Samsung NV7B42205AK: https://www.samsung.com/uk/business/cooking-appliances/ovens/nv7000b-4series-dual-cook-nv7b42205ak-u4/
- Samsung NV7B5645TAK: https://www.samsung.com/pl/cooking-appliances/ovens/nv7000b-5series-dual-cook-simple-steam-dual-cook-steam-natural-steam-modernized-design-bespoke-design-nv7b5645tak-u2/
- Samsung NV7B56508CB and MG22T8284AB: https://www.samsung.com/se/cooking-appliances/ovens/nv7b56508cb-mg22t8284ab-f-nv7mg22/
- Samsung MG22M8074AT and MG22M8054AK: https://images.samsung.com/is/content/samsung/p5/pl/built-in/Katalog_ZABUDOWA.pdf (microwave table, p. 65).
- Whirlpool AKZ9 9480 IX, 6220 IX and 9480 NB: https://www.whirlpool.be/static_assets/pdf/BE/Whirlpool_Inbouwapparaten_Collectie2023_2024_nl_BE.pdf (installation drawings, p. 188). Total depth 564 mm follows the Polish product specifications.
- Whirlpool AMW 440/IX: https://www.whirlpool.pl/kuchenka-mikrofalowa-do-zabudowy-whirlpool-kolor-stal-nierdzewna-amw-440ix-858744029900/p
- Whirlpool AMW 442/IX: https://www.whirlpool.pl/kuchenka-mikrofalowa-do-zabudowy-whirlpool-kolor-stal-nierdzewna-amw-442ix-858744229900/p
- Whirlpool AMW 730/IX: https://www.whirlpool.pl/kuchenka-mikrofalowa-do-zabudowy-whirlpool-kolor-stal-nierdzewna-amw-730ix-858773001900/p
- Bosch HBA534ES3, HBA534EB3, HBG578EB7: Bosch PL product specifications, https://www.bosch-home.com/pl/pl/product/gotowanie-i-pieczenie/piekarniki/piekarniki-do-zabudowy/HBA534ES3 (replace the final model identifier for the other two).
- Bosch BFL520MB0: https://www.bosch-home.com/pl/pl/product/gotowanie-i-pieczenie/kuchenki-mikrofalowe/kuchenki-mikrofalowe-do-zabudowy/BFL520MB0
- Bosch BFL524MS0: https://media3.bosch-home.com/Documents/specsheet/en-XN/BFL524MS0.pdf
- Bosch BFL634GB1: https://media3.bosch-home.com/Documents/specsheet/en-XN/BFL634GB1.pdf
- Electrolux EOF3H40X, EOD5C70X, EOB7S31Z: https://www.electrolux.pl/kitchen/cooking/ovens/oven/eof3h40x/ (replace the final model identifier with the lower-case model name for the other two).
- Electrolux LMS2203EMK, LMS2203EMX, LMS4253TMK: https://www.electrolux.pl/kitchen/cooking/microwaves/microwave-oven/lms2203emk/ (replace the final model identifier with the lower-case model name for the other two).
