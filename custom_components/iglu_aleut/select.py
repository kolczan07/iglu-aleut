"""Tryb ogrzewania (zapis do sterownika)."""
from homeassistant.components.select import SelectEntity

from .entity import IgluRegisterEntity
from .registers import REGISTERS


async def async_setup_entry(hass, entry, async_add_entities) -> None:
    async_add_entities(
        IgluSelect(entry.runtime_data, r) for r in REGISTERS if r.key == "mode"
    )


class IgluSelect(IgluRegisterEntity, SelectEntity):
    def __init__(self, coordinator, reg) -> None:
        super().__init__(coordinator, reg, prefix="set_")
        self._attr_options = list(reg.options)

    @property
    def current_option(self):
        return self.value

    async def async_select_option(self, option: str) -> None:
        await self.coordinator.async_write(self.reg.address, self.reg.options.index(option))
