"""Kasowanie alarmów sterownika."""
from homeassistant.components.button import ButtonEntity

from .entity import IgluEntity

# Reset_Alm: rejestr 4010, bit 0 (adres z listy Danfossa)
RESET_REGISTER = 4010


async def async_setup_entry(hass, entry, async_add_entities) -> None:
    async_add_entities([IgluResetAlarms(entry.runtime_data)])


class IgluResetAlarms(IgluEntity, ButtonEntity):
    def __init__(self, coordinator) -> None:
        super().__init__(coordinator, "reset_alarms", "Kasuj alarmy")

    async def async_press(self) -> None:
        await self.coordinator.async_write(RESET_REGISTER, 1)
