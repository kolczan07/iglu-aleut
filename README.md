# Iglu Aleut (Modbus) dla Home Assistant

Nieoficjalna integracja pompy ciepła Iglu Aleut ze sterownikiem **Danfoss**, po lokalnym Modbusie, bez chmury.
Wersja 0.5.1. Zapis do sterownika: temperatura w domu, temperatura wody, tryb ogrzewania, krzywa grzewcza i kasowanie alarmów; reszta tylko do odczytu.

## Instalacja (HACS)

1. HACS → ⋮ → Custom repositories → adres tego repo, typ **Integration**.
2. Zainstaluj i zrestartuj Home Assistant.
3. Ustawienia → Urządzenia i usługi → Dodaj integrację → **Iglu Aleut**.

Ręcznie: skopiuj `custom_components/iglu_aleut` do `config/custom_components/`.

## Karta

Po aktualizacji zrestartuj HA i odśwież przeglądarkę lub wyczyść pamięć podręczną aplikacji. Potem: Dodaj kartę → **Iglu Aleut**.

```yaml
type: custom:iglu-aleut-card
name: Dom        # opcjonalnie, nazwa w nagłówku
```

Krzywa grzewcza z edycją i statystyki to osobna karta:

```yaml
type: custom:iglu-aleut-extra-card
```

Statystyki liczą się od dnia dodania integracji.

## Automatyzacje (blueprinty)

Ustawienia → Automatyzacje i sceny → Schematy (Blueprints) → **Importuj schemat** i wklej adres:

- CWU z nadwyżki PV:
  `https://github.com/kolczan07/iglu-aleut/blob/main/blueprints/automation/iglu_aleut/cwu_pv.yaml`
- Powiadomienie o alarmie (wymaga aplikacji mobilnej HA):
  `https://github.com/kolczan07/iglu-aleut/blob/main/blueprints/automation/iglu_aleut/alarm_powiadomienie.yaml`

## Uwagi

- Jeżeli pompa jest już czytana przez `modbus:` w YAML, na RS485 usuń lub wyłącz tamten blok: port może mieć tylko jednego mastera.
- Adresy są na stałe przesunięte o -1 względem listy Danfossa.
- Nierealne liczniki energii lub godzin: w opcjach zmień kolejność słów 32-bit.
- Część encji (parametry serwisowe, ciśnienia) jest domyślnie wyłączona.
