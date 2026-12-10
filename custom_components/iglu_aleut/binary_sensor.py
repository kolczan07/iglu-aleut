from homeassistant.components.binary_sensor import (
    BinarySensorDeviceClass, BinarySensorEntity,
)

from .entity import IgluRegisterEntity
from .registers import REGISTERS


async def async_setup_entry(hass, entry, async_add_entities) -> None:
    async_add_entities(
        IgluBinary(entry.runtime_data, r) for r in REGISTERS if r.bit is not None
    )


class IgluBinary(IgluRegisterEntity, BinarySensorEntity):
    def __init__(self, coordinator, reg) -> None:
        super().__init__(coordinator, reg)
        if reg.key in ("alarm", "warning"):
            self._attr_device_class = BinarySensorDeviceClass.PROBLEM

    @property
    def is_on(self):
        return self.value
