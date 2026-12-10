import voluptuous as vol

from homeassistant.config_entries import SOURCE_RECONFIGURE, ConfigFlow, OptionsFlowWithReload
from homeassistant.core import callback

from .const import (
    CONF_BAUDRATE, CONF_OFFSET, CONF_PARITY, CONF_SCAN, CONF_SLAVE, CONF_STOPBITS,
    CONF_TYPE, CONF_WORD_ORDER, DEFAULT_OFFSET, DEFAULT_SCAN, DOMAIN, HIGH_FIRST, LOW_FIRST,
    TYPE_RTU_TCP, TYPE_SERIAL, TYPE_TCP,
)
from .modbus import build_client, read_all

SLAVE = vol.All(vol.Coerce(int), vol.Range(min=1, max=247))
OFFSET = vol.All(vol.Coerce(int), vol.Range(min=-1, max=1))


class IgluConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input=None):
        return self.async_show_menu(
            step_id="user", menu_options=[TYPE_TCP, TYPE_RTU_TCP, TYPE_SERIAL]
        )

    async def async_step_tcp(self, user_input=None):
        return await self._step(TYPE_TCP, user_input)

    async def async_step_rtu_over_tcp(self, user_input=None):
        return await self._step(TYPE_RTU_TCP, user_input)

    async def async_step_serial(self, user_input=None):
        return await self._step(TYPE_SERIAL, user_input)

    async def async_step_reconfigure(self, user_input=None):
        return await self.async_step_user()

    async def _step(self, kind, user_input):
        errors = {}
        entry = (
            self._get_reconfigure_entry() if self.source == SOURCE_RECONFIGURE else None
        )
        if user_input is not None:
            data = {**user_input, CONF_TYPE: kind}
            target = data.get("host", data["port"])
            await self.async_set_unique_id(f"{target}:{data['port']}:{data[CONF_SLAVE]}")
            if entry is None:
                self._abort_if_unique_id_configured()
            elif any(
                other.unique_id == self.unique_id and other.entry_id != entry.entry_id
                for other in self._async_current_entries()
            ):
                return self.async_abort(reason="already_configured")
            client = build_client(data)
            try:
                await read_all(client, data[CONF_SLAVE], data[CONF_OFFSET])
            except (ConnectionError, OSError, TimeoutError):
                errors["base"] = "cannot_connect"
            else:
                if entry is None:
                    return self.async_create_entry(title="Iglu Aleut", data=data)
                # przesunięcie z opcji nie może przykryć nowo wpisanego
                options = {k: v for k, v in entry.options.items() if k != CONF_OFFSET}
                return self.async_update_reload_and_abort(
                    entry, unique_id=self.unique_id, data=data, options=options
                )
            finally:
                client.close()

        if kind == TYPE_SERIAL:
            fields = {
                vol.Required("port", default="/dev/ttyUSB0"): str,
                vol.Required(CONF_BAUDRATE, default=19200): vol.In(
                    [9600, 19200, 38400, 57600, 115200]
                ),
                vol.Required(CONF_PARITY, default="N"): vol.In(["N", "E", "O"]),
                vol.Required(CONF_STOPBITS, default=1): vol.In([1, 2]),
            }
        else:
            fields = {
                vol.Required("host"): str,
                vol.Required("port", default=502): vol.Coerce(int),
            }
        fields[vol.Required(CONF_SLAVE, default=1)] = SLAVE
        fields[vol.Required(CONF_OFFSET, default=DEFAULT_OFFSET)] = OFFSET
        suggested = user_input
        if suggested is None and entry is not None:
            suggested = {**entry.data, **entry.options}
        schema = self.add_suggested_values_to_schema(vol.Schema(fields), suggested)
        return self.async_show_form(step_id=kind, data_schema=schema, errors=errors)

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return IgluOptionsFlow()


class IgluOptionsFlow(OptionsFlowWithReload):
    async def async_step_init(self, user_input=None):
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        cfg = {**self.config_entry.data, **self.config_entry.options}
        schema = vol.Schema({
            vol.Required(CONF_SCAN, default=cfg.get(CONF_SCAN, DEFAULT_SCAN)): vol.All(
                vol.Coerce(int), vol.Range(min=5, max=600)
            ),
            vol.Required(CONF_OFFSET, default=cfg.get(CONF_OFFSET, DEFAULT_OFFSET)): OFFSET,
            vol.Required(
                CONF_WORD_ORDER, default=cfg.get(CONF_WORD_ORDER, LOW_FIRST)
            ): vol.In([LOW_FIRST, HIGH_FIRST]),
        })
        return self.async_show_form(step_id="init", data_schema=schema)
