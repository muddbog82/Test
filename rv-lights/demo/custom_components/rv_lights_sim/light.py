from homeassistant.components.light import ColorMode, LightEntity

from . import LIGHTS
from .entity import SimRelay


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([SimLight(hass, *l) for l in LIGHTS])


class SimLight(SimRelay, LightEntity):
    _attr_color_mode = ColorMode.ONOFF
    _attr_supported_color_modes = {ColorMode.ONOFF}

    def __init__(self, hass, device, device_area, name, area):
        self.setup(hass, "light", device, device_area, name, area)
