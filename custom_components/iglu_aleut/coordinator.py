from datetime import timedelta
import logging

from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .const import CONF_SCAN, CONF_SLAVE, DEFAULT_SCAN, DOMAIN
from .modbus import build_client, read_all

_LOGGER = logging.getLogger(__name__)


class IgluCoordinator(DataUpdateCoordinator[dict[int, int]]):
    def __init__(self, hass, entry) -> None:
        self.cfg = {**entry.data, **entry.options}
        super().__init__(
            hass, _LOGGER, config_entry=entry, name=DOMAIN,
            update_interval=timedelta(seconds=self.cfg.get(CONF_SCAN, DEFAULT_SCAN)),
        )
        self.client = build_client(self.cfg)

    async def _async_update_data(self) -> dict[int, int]:
        try:
            return await read_all(self.client, int(self.cfg[CONF_SLAVE]))
        except (ConnectionError, OSError, TimeoutError) as err:
            self.client.close()
            raise UpdateFailed(str(err)) from err
