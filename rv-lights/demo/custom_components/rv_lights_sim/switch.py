from homeassistant.components.switch import SwitchEntity

from . import SWITCHES
from .entity import SimRelay


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([SimSwitch(hass, *s) for s in SWITCHES])


class SimSwitch(SimRelay, SwitchEntity):
    def __init__(self, hass, device, device_area, name, area):
        self.setup(hass, "switch", device, device_area, name, area)
