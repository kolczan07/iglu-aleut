import asyncio
from datetime import timedelta
import logging

from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .const import CONF_SCAN, CONF_SLAVE, DEFAULT_SCAN, DOMAIN
from .modbus import build_client, read_all, write_register

_LOGGER = logging.getLogger(__name__)


class IgluCoordinator(DataUpdateCoordinator[dict[int, int]]):
    def __init__(self, hass, entry) -> None:
        self.cfg = {**entry.data, **entry.options}
        super().__init__(
            hass, _LOGGER, config_entry=entry, name=DOMAIN,
            update_interval=timedelta(seconds=self.cfg.get(CONF_SCAN, DEFAULT_SCAN)),
        )
        self.client = build_client(self.cfg)
        self._lock = asyncio.Lock()  # odczyt i zapis nie mogą się przeplatać

    async def _async_update_data(self) -> dict[int, int]:
        try:
            async with self._lock:
                return await read_all(self.client, int(self.cfg[CONF_SLAVE]))
        except (ConnectionError, OSError, TimeoutError) as err:
            self.client.close()
            raise UpdateFailed(str(err)) from err

    async def async_write(self, address: int, value: int) -> None:
        try:
            async with self._lock:
                await write_register(
                    self.client, int(self.cfg[CONF_SLAVE]), address, value
                )
        except (ConnectionError, OSError, TimeoutError) as err:
            raise HomeAssistantError(f"Nie udało się zapisać: {err}") from err
        await self.async_refresh()
