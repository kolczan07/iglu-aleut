"""Połączenie Modbus i dekodowanie rejestrów (bez zależności od HA)."""
import inspect

from pymodbus import FramerType
from pymodbus.client import AsyncModbusSerialClient, AsyncModbusTcpClient
from pymodbus.exceptions import ModbusException

from .const import (
    ADDRESS_OFFSET, CONF_BAUDRATE, CONF_PARITY, CONF_SLAVE, CONF_STOPBITS, CONF_TYPE,
    HIGH_FIRST, TYPE_RTU_TCP, TYPE_SERIAL,
)
from .registers import ALARMS, REGISTERS, Reg

MAX_BLOCK = 60


def build_client(cfg: dict):
    if cfg[CONF_TYPE] == TYPE_SERIAL:
        return AsyncModbusSerialClient(
            port=cfg["port"], baudrate=int(cfg[CONF_BAUDRATE]),
            parity=cfg[CONF_PARITY], stopbits=int(cfg[CONF_STOPBITS]), timeout=3,
        )
    framer = FramerType.RTU if cfg[CONF_TYPE] == TYPE_RTU_TCP else FramerType.SOCKET
    return AsyncModbusTcpClient(
        cfg["host"], port=int(cfg["port"]), framer=framer, timeout=3
    )


def blocks() -> list[tuple[int, int]]:
    """Ciągłe bloki adresów; dziur nie czytamy, bo sterownik może je odrzucać."""
    used: set[int] = set()
    for reg in REGISTERS:
        used.add(reg.address)
        if reg.wide:
            used.add(reg.address + 1)
    used.update(alarm[0] for alarm in ALARMS)

    result: list[tuple[int, int]] = []
    for address in sorted(used):
        if result:
            start, count = result[-1]
            if address == start + count and count < MAX_BLOCK:
                result[-1] = (start, count + 1)
                continue
        result.append((address, 1))
    return result


def _unit(client, method: str, slave: int) -> dict[str, int]:
    # pymodbus 3.10 zmienił nazwę argumentu slave na device_id
    params = inspect.signature(getattr(client, method)).parameters
    return {"device_id" if "device_id" in params else "slave": slave}


async def read_all(client, slave: int) -> dict[int, int]:
    """Zwraca {adres z listy: surowe słowo}. Odrzucone bloki są pomijane."""
    if not client.connected and not await client.connect():
        raise ConnectionError("Brak połączenia Modbus")

    unit = _unit(client, "read_holding_registers", slave)

    words: dict[int, int] = {}
    for start, count in blocks():
        try:
            reply = await client.read_holding_registers(
                start + ADDRESS_OFFSET, count=count, **unit
            )
        except ModbusException as err:
            raise ConnectionError(str(err)) from err
        if not reply.isError():
            words.update(enumerate(reply.registers, start))
    if not words:
        raise ConnectionError("Sterownik odrzucił wszystkie odczyty")
    return words


async def write_register(client, slave: int, address: int, value: int) -> None:
    """Zapis jednego rejestru (adres z listy Danfossa)."""
    if not client.connected and not await client.connect():
        raise ConnectionError("Brak połączenia Modbus")
    try:
        reply = await client.write_register(
            address + ADDRESS_OFFSET, value & 0xFFFF, **_unit(client, "write_register", slave)
        )
    except ModbusException as err:
        raise ConnectionError(str(err)) from err
    if reply.isError():
        raise ConnectionError(f"Sterownik odrzucił zapis: {reply}")


def decode(reg: Reg, words: dict[int, int], word_order: str):
    raw = words.get(reg.address)
    if raw is None:
        return None
    if reg.bit is not None:
        return bool(raw >> reg.bit & 1)
    if reg.wide:
        second = words.get(reg.address + 1)
        if second is None:
            return None
        high, low = (raw, second) if word_order == HIGH_FIRST else (second, raw)
        raw = (high << 16) | low
    elif raw >= 0x8000:
        raw -= 0x10000
    if reg.options:
        return reg.options[raw] if 0 <= raw < len(reg.options) else None
    if reg.scale == 1:
        return raw
    return round(raw * reg.scale, 4)


def active_alarms(words: dict[int, int]) -> list[str]:
    return [
        f"{text} [{level}]"
        for address, bit, _key, text, level in ALARMS
        if words.get(address, 0) >> bit & 1
    ]
