from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import CONF_WORD_ORDER, DOMAIN, LOW_FIRST
from .modbus import decode
from .registers import Reg


class IgluEntity(CoordinatorEntity):
    _attr_has_entity_name = True

    def __init__(self, coordinator, key: str, name: str) -> None:
        super().__init__(coordinator)
        entry_id = coordinator.config_entry.entry_id
        self._attr_unique_id = f"{entry_id}_{key}"
        self._attr_name = name
        self._attr_translation_key = key
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry_id)}, name="Iglu Aleut",
            manufacturer="Iglu", model="Aleut (Danfoss)",
        )


class IgluRegisterEntity(IgluEntity):
    def __init__(self, coordinator, reg: Reg, prefix: str = "") -> None:
        super().__init__(coordinator, prefix + reg.key, reg.name)
        self.reg = reg
        # po tym kluczu karta Lovelace rozpoznaje encje, także po zmianie nazwy
        self._attr_translation_key = prefix + reg.key
        self._attr_entity_registry_enabled_default = reg.enabled

    @property
    def value(self):
        order = self.coordinator.cfg.get(CONF_WORD_ORDER, LOW_FIRST)
        return decode(self.reg, self.coordinator.data, order)

    @property
    def available(self) -> bool:
        return super().available and self.value is not None
