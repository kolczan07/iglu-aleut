from homeassistant.components.sensor import (
    SensorDeviceClass, SensorEntity, SensorStateClass,
)

from .entity import IgluEntity, IgluRegisterEntity
from .modbus import active_alarms
from .registers import REGISTERS

CLASSES = {
    "°C": SensorDeviceClass.TEMPERATURE,
    "bar": SensorDeviceClass.PRESSURE,
    "kW": SensorDeviceClass.POWER,
    "kWh": SensorDeviceClass.ENERGY,
    "h": SensorDeviceClass.DURATION,
    "V": SensorDeviceClass.VOLTAGE,
    "A": SensorDeviceClass.CURRENT,
}


async def async_setup_entry(hass, entry, async_add_entities) -> None:
    coordinator = entry.runtime_data
    entities = [IgluSensor(coordinator, r) for r in REGISTERS if r.bit is None]
    async_add_entities([*entities, IgluAlarms(coordinator)])


class IgluSensor(IgluRegisterEntity, SensorEntity):
    def __init__(self, coordinator, reg) -> None:
        super().__init__(coordinator, reg)
        self._attr_native_unit_of_measurement = reg.unit
        self._attr_device_class = CLASSES.get(reg.unit)
        if reg.key == "disinfection_hour":  # godzina zegarowa, nie czas trwania
            self._attr_device_class = None
        if reg.options:
            self._attr_device_class = SensorDeviceClass.ENUM
            self._attr_options = list(reg.options)
        elif reg.wide or reg.key == "compressor_cycles":
            self._attr_state_class = SensorStateClass.TOTAL_INCREASING
        elif reg.key not in ("sw_version", "disinfection_hour"):
            self._attr_state_class = SensorStateClass.MEASUREMENT

    @property
    def native_value(self):
        return self.value


class IgluAlarms(IgluEntity, SensorEntity):
    """Liczba aktywnych alarmów, ich lista w atrybutach."""

    def __init__(self, coordinator) -> None:
        super().__init__(coordinator, "active_alarms", "Aktywne alarmy")

    @property
    def native_value(self) -> int:
        return len(active_alarms(self.coordinator.data))

    @property
    def extra_state_attributes(self) -> dict:
        return {"alarmy": active_alarms(self.coordinator.data)}
