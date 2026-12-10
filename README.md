# Iglu Aleut (Modbus) dla Home Assistant

Nieoficjalna integracja pompy ciepła Iglu Aleut ze sterownikiem **Danfoss**, po lokalnym Modbusie, bez chmury.
Wersja 0.1.1: **tylko odczyt**.

## Instalacja (HACS)

1. HACS → ⋮ → Custom repositories → adres tego repo, typ **Integration**.
2. Zainstaluj i zrestartuj Home Assistant.
3. Ustawienia → Urządzenia i usługi → Dodaj integrację → **Iglu Aleut**.

Ręcznie: skopiuj `custom_components/iglu_aleut` do `config/custom_components/`.

## Uwagi

- Jeżeli pompa jest już czytana przez `modbus:` w YAML, na RS485 usuń lub wyłącz tamten blok: port może mieć tylko jednego mastera.
- Wartości z sąsiedniego rejestru: domyślne przesunięcie adresów to -1, można je zmienić w opcjach.
- Nierealne liczniki energii lub godzin: w opcjach zmień kolejność słów 32-bit.
- Część encji (parametry serwisowe, ciśnienia) jest domyślnie wyłączona.
