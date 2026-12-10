"""Pompa ciepła Iglu Aleut po lokalnym Modbusie."""
from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv, entity_registry as er
from homeassistant.loader import async_get_integration

from .const import DOMAIN
from .coordinator import IgluCoordinator
from .registers import REGISTERS

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
CARD_URL = f"/{DOMAIN}/iglu-aleut-card.js"

PLATFORMS = [
    Platform.SENSOR, Platform.BINARY_SENSOR, Platform.NUMBER, Platform.SELECT, Platform.BUTTON,
]


async def async_setup(hass: HomeAssistant, config) -> bool:
    """Udostępnia kartę Lovelace dołączoną do integracji."""
    path = Path(__file__).parent / "www" / "iglu-aleut-card.js"
    await hass.http.async_register_static_paths(
        [StaticPathConfig(CARD_URL, str(path), False)]
    )
    integration = await async_get_integration(hass, DOMAIN)
    add_extra_js_url(hass, f"{CARD_URL}?v={integration.version}")
    return True


def _enable_new_defaults(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Włącza encje, które kiedyś były domyślnie wyłączone, a karta ich używa."""
    registry = er.async_get(hass)
    wanted = {f"{entry.entry_id}_{reg.key}" for reg in REGISTERS if reg.enabled}
    for item in er.async_entries_for_config_entry(registry, entry.entry_id):
        if (
            item.unique_id in wanted
            and item.disabled_by is er.RegistryEntryDisabler.INTEGRATION
        ):
            registry.async_update_entity(item.entity_id, disabled_by=None)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    coordinator = IgluCoordinator(hass, entry)
    try:
        await coordinator.async_config_entry_first_refresh()
    except Exception:
        coordinator.client.close()
        raise
    entry.runtime_data = coordinator
    _enable_new_defaults(hass, entry)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    if unloaded := await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        entry.runtime_data.client.close()
    return unloaded
