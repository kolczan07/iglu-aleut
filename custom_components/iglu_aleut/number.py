"""Nastawy temperatur i krzywa grzewcza (zapis do sterownika)."""
from homeassistant.components.number import (
    NumberDeviceClass, NumberEntity, NumberMode,
)

from .entity import IgluRegisterEntity
from .registers import REGISTERS

# klucz: (minimum, maksimum) z listy Modbus
LIMITS = {"hot_water_sp": (35, 65), "indoor_sp": (18, 25)}
LIMITS["curve_offset"] = (-10, 10)
LIMITS.update({r.key: (20, 50) for r in REGISTERS if r.key.startswith("curve_") and r.key != "curve_offset"})


async def async_setup_entry(hass, entry, async_add_entities) -> None:
    async_add_entities(
        IgluNumber(entry.runtime_data, r) for r in REGISTERS if r.key in LIMITS
    )


class IgluNumber(IgluRegisterEntity, NumberEntity):
    _attr_device_class = NumberDeviceClass.TEMPERATURE
    _attr_native_unit_of_measurement = "°C"
    _attr_native_step = 0.5
    _attr_mode = NumberMode.BOX

    def __init__(self, coordinator, reg) -> None:
        super().__init__(coordinator, reg, prefix="set_")
        self._attr_native_min_value, self._attr_native_max_value = LIMITS[reg.key]

    @property
    def native_value(self):
        return self.value

    async def async_set_native_value(self, value: float) -> None:
        await self.coordinator.async_write(self.reg.address, round(value / self.reg.scale))
